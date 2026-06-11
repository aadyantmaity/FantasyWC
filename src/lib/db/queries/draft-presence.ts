import { getDb } from "@/lib/db/client";
import { MIN_LEAGUE_MEMBERS } from "@/lib/types";

const PRESENCE_TTL_SECONDS = 30;

export async function upsertDraftPresence(leagueId: string, memberId: string): Promise<void> {
  const sql = getDb();
  await sql`
    INSERT INTO draft_presence (league_id, member_id, last_seen_at)
    VALUES (${leagueId}::uuid, ${memberId}::uuid, NOW())
    ON CONFLICT (league_id, member_id)
    DO UPDATE SET last_seen_at = NOW()
  `;
}

export async function clearDraftPresence(leagueId: string, memberId: string): Promise<void> {
  const sql = getDb();
  await sql`
    DELETE FROM draft_presence
    WHERE league_id = ${leagueId}::uuid AND member_id = ${memberId}::uuid
  `;
}

export async function getDraftPresence(leagueId: string) {
  const sql = getDb();
  const rows = await sql<
    { member_id: string; team_name: string; last_seen_at: Date }[]
  >`
    SELECT dp.member_id, lm.team_name, dp.last_seen_at
    FROM draft_presence dp
    INNER JOIN league_members lm ON lm.id = dp.member_id
    WHERE dp.league_id = ${leagueId}::uuid
      AND dp.last_seen_at > NOW() - (${PRESENCE_TTL_SECONDS}::int * INTERVAL '1 second')
    ORDER BY lm.draft_slot NULLS LAST
  `;

  return rows.map((r) => ({
    memberId: r.member_id,
    teamName: r.team_name,
    lastSeenAt: r.last_seen_at.toISOString(),
  }));
}

export async function allMembersInDraftRoom(leagueId: string): Promise<{
  allPresent: boolean;
  presentCount: number;
  totalCount: number;
  missing: string[];
}> {
  const sql = getDb();
  const members = await sql<{ id: string; team_name: string }[]>`
    SELECT id, team_name FROM league_members WHERE league_id = ${leagueId}::uuid
  `;

  const present = await getDraftPresence(leagueId);
  const presentIds = new Set(present.map((p) => p.memberId));
  const missing = members.filter((m) => !presentIds.has(m.id)).map((m) => m.team_name);

  return {
    allPresent: missing.length === 0 && members.length > 0,
    presentCount: present.length,
    totalCount: members.length,
    missing,
  };
}

export async function getDraftReadiness(leagueId: string) {
  const sql = getDb();
  const members = await sql<{ count: string }[]>`
    SELECT COUNT(*)::text AS count FROM league_members WHERE league_id = ${leagueId}::uuid
  `;
  const memberCount = Number(members[0]?.count ?? 0);
  const presence = await allMembersInDraftRoom(leagueId);

  return {
    minMembers: MIN_LEAGUE_MEMBERS,
    memberCount,
    minMembersMet: memberCount >= MIN_LEAGUE_MEMBERS,
    canEnterDraftRoom: memberCount >= MIN_LEAGUE_MEMBERS,
    canStartDraft:
      memberCount >= MIN_LEAGUE_MEMBERS && presence.allPresent,
    ...presence,
  };
}
