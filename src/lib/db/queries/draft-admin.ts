import { getDb } from "@/lib/db/client";
import { makeAutopick, getDraftClockState } from "@/lib/db/queries/draft";
import { getDraftPresence } from "@/lib/db/queries/draft-presence";
import { MIN_LEAGUE_MEMBERS } from "@/lib/types";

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

export async function startDraft(leagueId: string): Promise<void> {
  const sql = getDb();
  const members = await sql<{ count: string }[]>`
    SELECT COUNT(*)::text AS count FROM league_members WHERE league_id = ${leagueId}::uuid
  `;
  const count = Number(members[0]?.count ?? 0);
  if (count < MIN_LEAGUE_MEMBERS) {
    throw new Error(`Need at least ${MIN_LEAGUE_MEMBERS} managers to start the draft`);
  }

  await sql`
    UPDATE leagues
    SET draft_status = 'live', draft_started_at = NOW()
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
    SET draft_status = 'pending', draft_at = NULL, draft_started_at = NULL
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

export async function skipCurrentPick(leagueId: string) {
  const clock = await getDraftClockState(leagueId);
  if (clock.draftStatus !== "live") throw new Error("Draft is not live");
  if (!clock.memberId) throw new Error("No pick on the clock");
  return makeAutopick(leagueId, clock.memberId);
}

/** Autopick for managers on the clock who are not in the draft room. */
export async function processAbsentPickers(
  leagueId: string,
  maxPicks = 1
): Promise<number> {
  let picksMade = 0;
  const present = await getDraftPresence(leagueId);
  const presentIds = new Set(present.map((p) => p.memberId));

  for (let i = 0; i < maxPicks; i++) {
    const clock = await getDraftClockState(leagueId);
    if (clock.draftStatus !== "live" || !clock.memberId) break;
    if (presentIds.has(clock.memberId)) break;

    try {
      await makeAutopick(leagueId, clock.memberId);
      picksMade++;
    } catch {
      break;
    }
  }

  return picksMade;
}
