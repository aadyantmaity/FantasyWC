import { getDb } from "@/lib/db/client";
import { snakeSlot, totalDraftPicks } from "@/lib/draft/snake";
import { SQUAD_LIMITS } from "@/lib/types";
import { getAvailableAssets, makeDraftPick } from "./draft";

const DEFAULT_TIMER_SECONDS = 90;

export async function isLeagueCommissioner(
  leagueId: string,
  userId: string
): Promise<boolean> {
  const sql = getDb();
  const rows = await sql<{ commissioner_id: string | null }[]>`
    SELECT commissioner_id FROM leagues WHERE id = ${leagueId}::uuid LIMIT 1
  `;
  return rows[0]?.commissioner_id === userId;
}

async function setPickDeadline(leagueId: string, seconds: number) {
  const sql = getDb();
  await sql`
    UPDATE leagues
    SET pick_deadline_at = NOW() + (${seconds}::int * INTERVAL '1 second')
    WHERE id = ${leagueId}::uuid
  `;
}

export async function startDraft(leagueId: string): Promise<void> {
  const sql = getDb();
  const members = await sql<{ count: string }[]>`
    SELECT COUNT(*)::text AS count FROM league_members WHERE league_id = ${leagueId}::uuid
  `;
  const count = Number(members[0]?.count ?? 0);
  if (count < 2) throw new Error("Need at least 2 managers to start the draft");

  const league = await sql<{ pick_timer_seconds: number | null }[]>`
    SELECT pick_timer_seconds FROM leagues WHERE id = ${leagueId}::uuid LIMIT 1
  `;
  const timer = league[0]?.pick_timer_seconds ?? DEFAULT_TIMER_SECONDS;

  await sql`
    UPDATE leagues
    SET draft_status = 'live', draft_started_at = NOW(), pick_deadline_at = NOW() + (${timer}::int * INTERVAL '1 second')
    WHERE id = ${leagueId}::uuid
  `;
}

export async function restartDraft(leagueId: string): Promise<void> {
  const sql = getDb();
  const memberIds = await sql<{ id: string }[]>`
    SELECT id FROM league_members WHERE league_id = ${leagueId}::uuid
  `;

  await sql`DELETE FROM draft_picks WHERE league_id = ${leagueId}::uuid`;

  for (const m of memberIds) {
    await sql`DELETE FROM lineup_slots WHERE lineup_id IN (SELECT id FROM lineups WHERE member_id = ${m.id}::uuid)`;
    await sql`DELETE FROM lineups WHERE member_id = ${m.id}::uuid`;
    await sql`DELETE FROM roster_slots WHERE member_id = ${m.id}::uuid`;
  }

  await sql`
    UPDATE leagues
    SET draft_status = 'pending', draft_at = NULL, draft_started_at = NULL, pick_deadline_at = NULL
    WHERE id = ${leagueId}::uuid
  `;
}

export async function resetLeague(leagueId: string): Promise<void> {
  const sql = getDb();
  await restartDraft(leagueId);

  await sql`DELETE FROM matchups WHERE league_id = ${leagueId}::uuid`;
  await sql`DELETE FROM transactions WHERE league_id = ${leagueId}::uuid`;
  await sql`DELETE FROM gameweek_scores WHERE member_id IN (SELECT id FROM league_members WHERE league_id = ${leagueId}::uuid)`;

  await sql`
    UPDATE league_members
    SET wins = 0, losses = 0, ties = 0, points_for = 0, points_against = 0
    WHERE league_id = ${leagueId}::uuid
  `;
}

export async function getAllTeamRosters(leagueId: string) {
  const sql = getDb();
  const rows = await sql<
    {
      member_id: string;
      team_name: string;
      draft_slot: number | null;
      slot_kind: "player" | "team";
      name: string;
      position: string;
      nation_code: string;
    }[]
  >`
    SELECT
      lm.id AS member_id,
      lm.team_name,
      lm.draft_slot,
      rs.slot_kind,
      COALESCE(p.name, n.name) AS name,
      COALESCE(p.position, 'TEAM') AS position,
      COALESCE(pn.fifa_code, n.fifa_code) AS nation_code
    FROM league_members lm
    LEFT JOIN roster_slots rs ON rs.member_id = lm.id
    LEFT JOIN players p ON p.id = rs.player_id
    LEFT JOIN nations pn ON pn.id = p.nation_id
    LEFT JOIN nations n ON n.id = rs.nation_id
    WHERE lm.league_id = ${leagueId}::uuid
    ORDER BY lm.draft_slot NULLS LAST, rs.created_at ASC
  `;

  const byMember = new Map<
    string,
    {
      teamName: string;
      draftSlot: number | null;
      players: { name: string; position: string; nationCode: string }[];
      teams: { name: string; nationCode: string }[];
    }
  >();

  for (const row of rows) {
    if (!byMember.has(row.member_id)) {
      byMember.set(row.member_id, {
        teamName: row.team_name,
        draftSlot: row.draft_slot,
        players: [],
        teams: [],
      });
    }
    if (!row.name) continue;
    const entry = byMember.get(row.member_id)!;
    if (row.slot_kind === "team") {
      entry.teams.push({ name: row.name, nationCode: row.nation_code });
    } else {
      entry.players.push({
        name: row.name,
        position: row.position,
        nationCode: row.nation_code,
      });
    }
  }

  return [...byMember.values()].sort(
    (a, b) => (a.draftSlot ?? 99) - (b.draftSlot ?? 99)
  );
}

export async function autopickIfExpired(leagueId: string): Promise<boolean> {
  const sql = getDb();

  const league = await sql<
    {
      draft_status: string;
      pick_deadline_at: Date | null;
      pick_timer_seconds: number | null;
    }[]
  >`
    SELECT draft_status, pick_deadline_at, pick_timer_seconds
    FROM leagues WHERE id = ${leagueId}::uuid LIMIT 1
  `;

  const row = league[0];
  if (!row || row.draft_status !== "live" || !row.pick_deadline_at) return false;
  if (new Date(row.pick_deadline_at) > new Date()) return false;

  const members = await sql<{ id: string; draft_slot: number | null }[]>`
    SELECT id, draft_slot FROM league_members
    WHERE league_id = ${leagueId}::uuid ORDER BY draft_slot NULLS LAST
  `;

  const picks = await sql<{ count: string }[]>`
    SELECT COUNT(*)::text AS count FROM draft_picks WHERE league_id = ${leagueId}::uuid
  `;

  const pickNumber = Number(picks[0]?.count ?? 0) + 1;
  const memberCount = members.length;
  if (pickNumber > totalDraftPicks(memberCount)) return false;

  const onClockSlot = snakeSlot(memberCount, pickNumber);
  const onClockMember = members.find((m) => m.draft_slot === onClockSlot);
  if (!onClockMember) return false;

  const asset = await pickBestAvailable(leagueId, onClockMember.id);
  if (!asset) {
    await sql`UPDATE leagues SET draft_status = 'complete', draft_at = NOW() WHERE id = ${leagueId}::uuid`;
    return false;
  }

  await makeDraftPick(leagueId, onClockMember.id, asset.id, asset.kind);

  const timer = row.pick_timer_seconds ?? DEFAULT_TIMER_SECONDS;
  const remaining = await sql<{ count: string }[]>`
    SELECT COUNT(*)::text AS count FROM draft_picks WHERE league_id = ${leagueId}::uuid
  `;
  const done = Number(remaining[0]?.count ?? 0) >= totalDraftPicks(memberCount);
  if (!done) {
    await setPickDeadline(leagueId, timer);
  }

  return true;
}

async function pickBestAvailable(
  leagueId: string,
  memberId: string
): Promise<{ id: string; kind: "player" | "team" } | null> {
  const sql = getDb();
  const counts = await sql<{ slot_kind: string; count: string }[]>`
    SELECT slot_kind, COUNT(*)::text AS count
    FROM roster_slots WHERE member_id = ${memberId}::uuid
    GROUP BY slot_kind
  `;

  const playerCount = Number(counts.find((c) => c.slot_kind === "player")?.count ?? 0);
  const teamCount = Number(counts.find((c) => c.slot_kind === "team")?.count ?? 0);

  const available = await getAvailableAssets(leagueId);
  const players = available.filter((a) => a.kind === "player");
  const teams = available.filter((a) => a.kind === "team");

  if (playerCount < SQUAD_LIMITS.totalPlayers && players.length > 0) {
    const posCounts = await sql<{ position: string; count: string }[]>`
      SELECT p.position, COUNT(*)::text AS count
      FROM roster_slots rs
      INNER JOIN players p ON p.id = rs.player_id
      WHERE rs.member_id = ${memberId}::uuid
      GROUP BY p.position
    `;
    const need = (pos: string, max: number) =>
      max - Number(posCounts.find((c) => c.position === pos)?.count ?? 0);

    const priority: ("GK" | "DEF" | "MID" | "FWD")[] = ["GK", "DEF", "MID", "FWD"];
    const limits = {
      GK: SQUAD_LIMITS.gk,
      DEF: SQUAD_LIMITS.def,
      MID: SQUAD_LIMITS.mid,
      FWD: SQUAD_LIMITS.fwd,
    };

    for (const pos of priority) {
      if (need(pos, limits[pos]) > 0) {
        const match = players.find((p) => p.position === pos);
        if (match) return { id: match.id, kind: "player" };
      }
    }
    return { id: players[0].id, kind: "player" };
  }

  if (teamCount < SQUAD_LIMITS.team && teams.length > 0) {
    return { id: teams[0].id, kind: "team" };
  }

  if (players.length > 0) return { id: players[0].id, kind: "player" };
  if (teams.length > 0) return { id: teams[0].id, kind: "team" };
  return null;
}
