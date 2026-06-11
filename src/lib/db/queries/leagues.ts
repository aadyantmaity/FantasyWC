import { getDb } from "@/lib/db/client";

export interface LeagueRow {
  id: string;
  name: string;
  inviteCode: string;
  draftStatus: "pending" | "live" | "complete";
  startGameweek: number;
  memberCount: number;
  commissionerId: string | null;
}

export interface LeagueMemberRow {
  id: string;
  leagueId: string;
  userId: string;
  teamName: string;
  draftSlot: number | null;
  wins: number;
  losses: number;
  ties: number;
  pointsFor: number;
  pointsAgainst: number;
}

export async function getLeaguesForUser(userId: string): Promise<LeagueRow[]> {
  const sql = getDb();
  const rows = await sql<
    {
      id: string;
      name: string;
      invite_code: string;
      draft_status: "pending" | "live" | "complete";
      start_gameweek: number;
      member_count: string;
      commissioner_id: string | null;
    }[]
  >`
    SELECT
      l.id,
      l.name,
      l.invite_code,
      l.draft_status,
      l.start_gameweek,
      l.commissioner_id,
      COUNT(lm.id)::text AS member_count
    FROM leagues l
    INNER JOIN league_members lm ON lm.league_id = l.id
    WHERE lm.user_id = ${userId}::uuid
    GROUP BY l.id
    ORDER BY l.created_at DESC
  `;

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    inviteCode: row.invite_code,
    draftStatus: row.draft_status,
    startGameweek: row.start_gameweek,
    memberCount: Number(row.member_count),
    commissionerId: row.commissioner_id,
  }));
}

export async function getLeagueById(leagueId: string): Promise<LeagueRow | null> {
  const sql = getDb();
  const rows = await sql<
    {
      id: string;
      name: string;
      invite_code: string;
      draft_status: "pending" | "live" | "complete";
      start_gameweek: number;
      member_count: string;
      commissioner_id: string | null;
    }[]
  >`
    SELECT
      l.id,
      l.name,
      l.invite_code,
      l.draft_status,
      l.start_gameweek,
      l.commissioner_id,
      COUNT(lm.id)::text AS member_count
    FROM leagues l
    LEFT JOIN league_members lm ON lm.league_id = l.id
    WHERE l.id = ${leagueId}::uuid
    GROUP BY l.id
    LIMIT 1
  `;

  const row = rows[0];
  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    inviteCode: row.invite_code,
    draftStatus: row.draft_status,
    startGameweek: row.start_gameweek,
    memberCount: Number(row.member_count),
    commissionerId: row.commissioner_id,
  };
}

export async function getLeagueByInviteCode(inviteCode: string) {
  const sql = getDb();
  const rows = await sql<{ id: string }[]>`
    SELECT id FROM leagues WHERE invite_code = ${inviteCode.toLowerCase()} LIMIT 1
  `;
  return rows[0]?.id ?? null;
}

export async function createLeagueRecord(
  name: string,
  userId: string,
  teamName: string
): Promise<LeagueRow> {
  const sql = getDb();

  const leagues = await sql<
    {
      id: string;
      name: string;
      invite_code: string;
      draft_status: "pending" | "live" | "complete";
      start_gameweek: number;
    }[]
  >`
    INSERT INTO leagues (name, commissioner_id)
    VALUES (${name}, ${userId}::uuid)
    RETURNING id, name, invite_code, draft_status, start_gameweek
  `;

  const league = leagues[0];

  await sql`
    INSERT INTO league_members (league_id, user_id, team_name, draft_slot)
    VALUES (${league.id}::uuid, ${userId}::uuid, ${teamName}, 1)
  `;

  return {
    id: league.id,
    name: league.name,
    inviteCode: league.invite_code,
    draftStatus: league.draft_status,
    startGameweek: league.start_gameweek,
    memberCount: 1,
    commissionerId: userId,
  };
}

export async function joinLeagueRecord(
  leagueId: string,
  userId: string,
  teamName: string
): Promise<void> {
  const sql = getDb();

  const members = await sql<{ count: string }[]>`
    SELECT COUNT(*)::text AS count FROM league_members WHERE league_id = ${leagueId}::uuid
  `;
  const count = Number(members[0]?.count ?? 0);
  if (count >= 8) {
    throw new Error("League is full (max 8 managers)");
  }

  await sql`
    INSERT INTO league_members (league_id, user_id, team_name, draft_slot)
    VALUES (${leagueId}::uuid, ${userId}::uuid, ${teamName}, ${count + 1})
    ON CONFLICT (league_id, user_id) DO UPDATE SET team_name = EXCLUDED.team_name
  `;
}

export async function getLeagueMembers(leagueId: string): Promise<LeagueMemberRow[]> {
  const sql = getDb();
  const rows = await sql<
    {
      id: string;
      league_id: string;
      user_id: string;
      team_name: string;
      draft_slot: number | null;
      wins: number;
      losses: number;
      ties: number;
      points_for: number;
      points_against: number;
    }[]
  >`
    SELECT id, league_id, user_id, team_name, draft_slot, wins, losses, ties, points_for, points_against
    FROM league_members
    WHERE league_id = ${leagueId}::uuid
    ORDER BY draft_slot NULLS LAST, created_at ASC
  `;

  return rows.map((row) => ({
    id: row.id,
    leagueId: row.league_id,
    userId: row.user_id,
    teamName: row.team_name,
    draftSlot: row.draft_slot,
    wins: row.wins,
    losses: row.losses,
    ties: row.ties,
    pointsFor: row.points_for,
    pointsAgainst: row.points_against,
  }));
}

export async function getMemberForUser(
  leagueId: string,
  userId: string
): Promise<LeagueMemberRow | null> {
  const sql = getDb();
  const rows = await sql<
    {
      id: string;
      league_id: string;
      user_id: string;
      team_name: string;
      draft_slot: number | null;
      wins: number;
      losses: number;
      ties: number;
      points_for: number;
      points_against: number;
    }[]
  >`
    SELECT id, league_id, user_id, team_name, draft_slot, wins, losses, ties, points_for, points_against
    FROM league_members
    WHERE league_id = ${leagueId}::uuid AND user_id = ${userId}::uuid
    LIMIT 1
  `;

  const row = rows[0];
  if (!row) return null;

  return {
    id: row.id,
    leagueId: row.league_id,
    userId: row.user_id,
    teamName: row.team_name,
    draftSlot: row.draft_slot,
    wins: row.wins,
    losses: row.losses,
    ties: row.ties,
    pointsFor: row.points_for,
    pointsAgainst: row.points_against,
  };
}
