"use server";

import { revalidatePath } from "next/cache";
import { getOrCreateUser, getSessionUser } from "@/lib/auth/session";
import {
  createLeagueRecord,
  getLeagueById,
  getLeagueByInviteCode,
  getLeaguesForUser,
  joinLeagueRecord,
  getLeagueMembers,
  getMemberForUser,
} from "@/lib/db/queries/leagues";
import {
  getDraftPicks,
  getAvailableAssets,
  makeDraftPick,
  getOnClockMember,
} from "@/lib/db/queries/draft";
import { getRoster, saveLineup, getLineup } from "@/lib/db/queries/roster";
import { generateH2HSchedule, leagueGameweeks } from "@/lib/schedule/h2h";
import { getDb } from "@/lib/db/client";

export type { LeagueRow as League } from "@/lib/db/queries/leagues";

export async function getLeagues() {
  const user = await getSessionUser();
  if (!user) return [];
  return getLeaguesForUser(user.id);
}

export async function getLeague(id: string) {
  return getLeagueById(id);
}

export async function createLeague(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const teamName = String(formData.get("teamName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const displayName = String(formData.get("displayName") ?? teamName).trim();

  if (!name || !teamName || !email) {
    return { error: "League name, team name, and email are required" };
  }

  try {
    const user = await getOrCreateUser(email, displayName);
    const league = await createLeagueRecord(name, user.id, teamName);
    revalidatePath("/leagues");
    return { success: true, leagueId: league.id };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to create league" };
  }
}

export async function joinLeague(formData: FormData) {
  const inviteCode = String(formData.get("inviteCode") ?? "").trim().toLowerCase();
  const teamName = String(formData.get("teamName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const displayName = String(formData.get("displayName") ?? teamName).trim();

  if (!inviteCode || !teamName || !email) {
    return { error: "Invite code, team name, and email are required" };
  }

  try {
    const leagueId = await getLeagueByInviteCode(inviteCode);
    if (!leagueId) return { error: "Invalid invite code" };

    const user = await getOrCreateUser(email, displayName);
    await joinLeagueRecord(leagueId, user.id, teamName);
    revalidatePath("/leagues");
    return { success: true, leagueId };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to join league" };
  }
}

export async function fetchDraftRoom(leagueId: string) {
  const [picks, available, onClock, members] = await Promise.all([
    getDraftPicks(leagueId),
    getAvailableAssets(leagueId),
    getOnClockMember(leagueId),
    getLeagueMembers(leagueId),
  ]);

  const user = await getSessionUser();
  const myMember = user ? await getMemberForUser(leagueId, user.id) : null;

  return { picks, available, onClock, members, myMemberId: myMember?.id ?? null };
}

export async function submitDraftPick(
  leagueId: string,
  assetId: string,
  kind: "player" | "team"
) {
  const user = await getSessionUser();
  if (!user) return { error: "Sign in with your email first" };

  const member = await getMemberForUser(leagueId, user.id);
  if (!member) return { error: "You are not in this league" };

  try {
    const pick = await makeDraftPick(leagueId, member.id, assetId, kind);
    revalidatePath(`/leagues/${leagueId}/draft`);
    return { success: true, pick };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Pick failed" };
  }
}

export async function fetchRoster(leagueId: string, gameweek = 1) {
  const user = await getSessionUser();
  if (!user) return { roster: [], lineup: { captainId: null, starterIds: [] as string[] } };

  const member = await getMemberForUser(leagueId, user.id);
  if (!member) return { roster: [], lineup: { captainId: null, starterIds: [] as string[] } };

  const [roster, lineup] = await Promise.all([
    getRoster(member.id),
    getLineup(member.id, gameweek),
  ]);

  return { roster, lineup, memberId: member.id };
}

export async function submitLineup(
  leagueId: string,
  starterIds: string[],
  captainRosterId: string | null,
  gameweek = 1
) {
  const user = await getSessionUser();
  if (!user) return { error: "Sign in with your email first" };

  const member = await getMemberForUser(leagueId, user.id);
  if (!member) return { error: "You are not in this league" };

  const roster = await getRoster(member.id);
  const captainSlot = roster.find((r) => r.id === captainRosterId);
  const captainPlayerId =
    captainSlot?.slotKind === "player" ? captainSlot.playerId : null;

  try {
    await saveLineup(member.id, gameweek, starterIds, captainPlayerId);
    revalidatePath(`/leagues/${leagueId}/lineup`);
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to save lineup" };
  }
}

export async function fetchStandings(leagueId: string) {
  const members = await getLeagueMembers(leagueId);
  return members
    .sort((a, b) => {
      const aRecord = a.wins * 3 + a.ties;
      const bRecord = b.wins * 3 + b.ties;
      if (bRecord !== aRecord) return bRecord - aRecord;
      return b.pointsFor - a.pointsFor;
    })
    .map((m, i) => ({
      rank: i + 1,
      team: m.teamName,
      w: m.wins,
      l: m.losses,
      t: m.ties,
      pf: m.pointsFor,
      pa: m.pointsAgainst,
    }));
}

export async function fetchMatchup(leagueId: string, gameweek = 1) {
  const sql = getDb();
  const user = await getSessionUser();
  const myMember = user ? await getMemberForUser(leagueId, user.id) : null;

  const rows = await sql<
    {
      id: string;
      home_member_id: string;
      away_member_id: string;
      home_points: number | null;
      away_points: number | null;
      home_team: string;
      away_team: string;
    }[]
  >`
    SELECT
      m.id,
      m.home_member_id,
      m.away_member_id,
      m.home_points,
      m.away_points,
      hm.team_name AS home_team,
      COALESCE(am.team_name, 'League Median') AS away_team
    FROM matchups m
    INNER JOIN league_members hm ON hm.id = m.home_member_id
    LEFT JOIN league_members am ON am.id::text = m.away_member_id
    WHERE m.league_id = ${leagueId}::uuid AND m.gameweek = ${gameweek}
    LIMIT 20
  `;

  const matchup = rows.find(
    (r) =>
      myMember &&
      (r.home_member_id === myMember.id || r.away_member_id === myMember.id)
  );

  if (!matchup && myMember) {
    return {
      gameweek,
      home: { name: myMember.teamName, points: 0 },
      away: { name: "No matchup scheduled", points: 0 },
      isUserHome: true,
    };
  }

  if (!matchup) {
    return {
      gameweek,
      home: { name: "—", points: 0 },
      away: { name: "—", points: 0 },
      isUserHome: true,
    };
  }

  const isUserHome = myMember?.id === matchup.home_member_id;
  return {
    gameweek,
    home: {
      name: matchup.home_team,
      points: matchup.home_points ?? 0,
    },
    away: {
      name: matchup.away_team,
      points: matchup.away_points ?? 0,
    },
    isUserHome,
  };
}

export async function generateScheduleForLeague(
  memberIds: string[],
  startGameweek: number
) {
  const gws = leagueGameweeks(startGameweek);
  return generateH2HSchedule(memberIds, gws);
}
