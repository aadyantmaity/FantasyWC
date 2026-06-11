import { getDb } from "@/lib/db/client";
import { snakeSlot, totalDraftPicks } from "@/lib/draft/snake";

export interface DraftPickRow {
  id: string;
  pickNumber: number;
  round: number;
  slotKind: "player" | "team";
  memberId: string;
  memberName: string;
  assetName: string;
  playerId: string | null;
  nationId: string | null;
}

export interface DraftableAsset {
  id: string;
  kind: "player" | "team";
  name: string;
  position: string;
  nationCode: string;
}

export async function getDraftPicks(leagueId: string): Promise<DraftPickRow[]> {
  const sql = getDb();
  const rows = await sql<
    {
      id: string;
      pick_number: number;
      round: number;
      slot_kind: "player" | "team";
      member_id: string;
      member_name: string;
      asset_name: string;
      player_id: string | null;
      nation_id: string | null;
    }[]
  >`
    SELECT
      dp.id,
      dp.pick_number,
      dp.round,
      dp.slot_kind,
      dp.member_id,
      lm.team_name AS member_name,
      COALESCE(p.name, n.name) AS asset_name,
      dp.player_id,
      dp.nation_id
    FROM draft_picks dp
    INNER JOIN league_members lm ON lm.id = dp.member_id
    LEFT JOIN players p ON p.id = dp.player_id
    LEFT JOIN nations n ON n.id = dp.nation_id
    WHERE dp.league_id = ${leagueId}::uuid
    ORDER BY dp.pick_number ASC
  `;

  return rows.map((row) => ({
    id: row.id,
    pickNumber: row.pick_number,
    round: row.round,
    slotKind: row.slot_kind,
    memberId: row.member_id,
    memberName: row.member_name,
    assetName: row.asset_name,
    playerId: row.player_id,
    nationId: row.nation_id,
  }));
}

export async function getDraftedAssetIds(leagueId: string) {
  const sql = getDb();
  const rows = await sql<{ player_id: string | null; nation_id: string | null }[]>`
    SELECT player_id, nation_id
    FROM draft_picks
    WHERE league_id = ${leagueId}::uuid
  `;

  return {
    playerIds: rows.map((r) => r.player_id).filter(Boolean) as string[],
    nationIds: rows.map((r) => r.nation_id).filter(Boolean) as string[],
  };
}

export async function getAvailableAssets(leagueId: string): Promise<DraftableAsset[]> {
  const sql = getDb();
  const drafted = await getDraftedAssetIds(leagueId);

  const players = await sql<
    { id: string; name: string; position: string; fifa_code: string }[]
  >`
    SELECT p.id, p.name, p.position, n.fifa_code
    FROM players p
    INNER JOIN nations n ON n.id = p.nation_id
    WHERE n.status = 'active'
    ORDER BY n.name ASC, p.position ASC, p.name ASC
  `;

  const nations = await sql<{ id: string; name: string; fifa_code: string }[]>`
    SELECT id, name, fifa_code
    FROM nations
    WHERE status = 'active'
    ORDER BY name ASC
  `;

  const playerAssets: DraftableAsset[] = players
    .filter((p) => !drafted.playerIds.includes(p.id))
    .map((p) => ({
      id: p.id,
      kind: "player",
      name: p.name,
      position: p.position,
      nationCode: p.fifa_code,
    }));

  const teamAssets: DraftableAsset[] = nations
    .filter((n) => !drafted.nationIds.includes(n.id))
    .map((n) => ({
      id: n.id,
      kind: "team",
      name: n.name,
      position: "TEAM",
      nationCode: n.fifa_code,
    }));

  return [...playerAssets, ...teamAssets];
}

function snakePickOrder(memberCount: number, pickNumber: number): number {
  return snakeSlot(memberCount, pickNumber);
}

async function advancePickTimer(leagueId: string) {
  const sql = getDb();
  const league = await sql<{ pick_timer_seconds: number | null }[]>`
    SELECT pick_timer_seconds FROM leagues WHERE id = ${leagueId}::uuid LIMIT 1
  `;
  const timer = league[0]?.pick_timer_seconds ?? 90;
  await sql`
    UPDATE leagues
    SET pick_deadline_at = NOW() + (${timer}::int * INTERVAL '1 second')
    WHERE id = ${leagueId}::uuid
  `;
}

export async function makeDraftPick(
  leagueId: string,
  memberId: string,
  assetId: string,
  kind: "player" | "team"
): Promise<DraftPickRow> {
  const sql = getDb();

  const leagueRows = await sql<{ draft_status: string }[]>`
    SELECT draft_status FROM leagues WHERE id = ${leagueId}::uuid LIMIT 1
  `;
  if (leagueRows[0]?.draft_status !== "live") {
    throw new Error("Draft is not in progress");
  }

  const members = await sql<{ id: string; draft_slot: number | null }[]>`
    SELECT id, draft_slot
    FROM league_members
    WHERE league_id = ${leagueId}::uuid
    ORDER BY draft_slot NULLS LAST
  `;

  const picks = await sql<{ count: string }[]>`
    SELECT COUNT(*)::text AS count FROM draft_picks WHERE league_id = ${leagueId}::uuid
  `;

  const pickNumber = Number(picks[0]?.count ?? 0) + 1;
  const memberCount = members.length;
  const onClockSlot = snakePickOrder(memberCount, pickNumber);
  const onClockMember = members.find((m) => m.draft_slot === onClockSlot);

  if (!onClockMember || onClockMember.id !== memberId) {
    throw new Error("It is not your turn to pick");
  }

  const round = Math.ceil(pickNumber / memberCount);

  const inserted = await sql<
    {
      id: string;
      pick_number: number;
      round: number;
      slot_kind: "player" | "team";
      member_id: string;
    }[]
  >`
    INSERT INTO draft_picks (league_id, pick_number, round, member_id, slot_kind, player_id, nation_id)
    VALUES (
      ${leagueId}::uuid,
      ${pickNumber},
      ${round},
      ${memberId}::uuid,
      ${kind},
      ${kind === "player" ? assetId : null}::uuid,
      ${kind === "team" ? assetId : null}::uuid
    )
    RETURNING id, pick_number, round, slot_kind, member_id
  `;

  const pick = inserted[0];

  await sql`
    INSERT INTO roster_slots (member_id, slot_kind, player_id, nation_id, acquired_via)
    VALUES (
      ${memberId}::uuid,
      ${kind},
      ${kind === "player" ? assetId : null}::uuid,
      ${kind === "team" ? assetId : null}::uuid,
      'draft'
    )
  `;

  if (pickNumber === 1) {
    await sql`
      UPDATE leagues SET draft_started_at = COALESCE(draft_started_at, NOW())
      WHERE id = ${leagueId}::uuid
    `;
  }

  const totalPicks = totalDraftPicks(memberCount);
  if (pickNumber >= totalPicks) {
    await sql`
      UPDATE leagues SET draft_status = 'complete', draft_at = NOW(), pick_deadline_at = NULL
      WHERE id = ${leagueId}::uuid
    `;
  } else {
    await advancePickTimer(leagueId);
  }

  const memberRows = await sql<{ team_name: string }[]>`
    SELECT team_name FROM league_members WHERE id = ${memberId}::uuid LIMIT 1
  `;

  let assetName = "Unknown";
  if (kind === "player") {
    const playerRows = await sql<{ name: string }[]>`
      SELECT name FROM players WHERE id = ${assetId}::uuid LIMIT 1
    `;
    assetName = playerRows[0]?.name ?? assetName;
  } else {
    const nationRows = await sql<{ name: string }[]>`
      SELECT name FROM nations WHERE id = ${assetId}::uuid LIMIT 1
    `;
    assetName = nationRows[0]?.name ?? assetName;
  }

  return {
    id: pick.id,
    pickNumber: pick.pick_number,
    round: pick.round,
    slotKind: pick.slot_kind,
    memberId: pick.member_id,
    memberName: memberRows[0]?.team_name ?? "Manager",
    assetName,
    playerId: kind === "player" ? assetId : null,
    nationId: kind === "team" ? assetId : null,
  };
}

export interface DraftClockState {
  memberId: string | null;
  teamName: string | null;
  pickNumber: number;
  round: number;
  totalPicks: number;
  deadlineAt: string | null;
  timerSeconds: number;
  draftStatus: "pending" | "live" | "complete";
}

export async function getDraftClockState(leagueId: string): Promise<DraftClockState> {
  const sql = getDb();
  const league = await sql<
    {
      draft_status: "pending" | "live" | "complete";
      pick_deadline_at: Date | null;
      pick_timer_seconds: number | null;
    }[]
  >`
    SELECT draft_status, pick_deadline_at, pick_timer_seconds
    FROM leagues WHERE id = ${leagueId}::uuid LIMIT 1
  `;

  const members = await sql<{ id: string; draft_slot: number | null; team_name: string }[]>`
    SELECT id, draft_slot, team_name
    FROM league_members
    WHERE league_id = ${leagueId}::uuid
    ORDER BY draft_slot NULLS LAST
  `;

  const picks = await sql<{ count: string }[]>`
    SELECT COUNT(*)::text AS count FROM draft_picks WHERE league_id = ${leagueId}::uuid
  `;

  const pickNumber = Number(picks[0]?.count ?? 0) + 1;
  const memberCount = members.length;
  const totalPicks = totalDraftPicks(memberCount);
  const onClockSlot = memberCount > 0 ? snakePickOrder(memberCount, pickNumber) : 0;
  const onClock = members.find((m) => m.draft_slot === onClockSlot);

  const l = league[0];
  return {
    memberId: onClock?.id ?? null,
    teamName: onClock?.team_name ?? null,
    pickNumber: Math.min(pickNumber, totalPicks),
    round: memberCount > 0 ? Math.ceil(pickNumber / memberCount) : 1,
    totalPicks,
    deadlineAt: l?.pick_deadline_at?.toISOString() ?? null,
    timerSeconds: l?.pick_timer_seconds ?? 90,
    draftStatus: l?.draft_status ?? "pending",
  };
}

export async function getOnClockMember(leagueId: string): Promise<string | null> {
  const state = await getDraftClockState(leagueId);
  return state.teamName;
}
