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
  makeAutopick,
  getDraftClockState,
} from "@/lib/db/queries/draft";
import {
  startDraft,
  restartDraft,
  resetLeague,
  getAllTeamRosters,
  isLeagueCommissioner,
  skipCurrentPick,
  processAbsentPickers,
} from "@/lib/db/queries/draft-admin";
import {
  upsertDraftPresence,
  clearDraftPresence,
  getDraftPresence,
  getDraftReadiness,
} from "@/lib/db/queries/draft-presence";
import { MIN_LEAGUE_MEMBERS } from "@/lib/types";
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
  const username = String(formData.get("username") ?? "").trim();

  if (!name || !teamName || !username) {
    return { error: "League name, team name, and username are required" };
  }

  try {
    const user = await getOrCreateUser(username);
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
  const username = String(formData.get("username") ?? "").trim();

  if (!inviteCode || !teamName || !username) {
    return { error: "Invite code, team name, and username are required" };
  }

  try {
    const leagueId = await getLeagueByInviteCode(inviteCode);
    if (!leagueId) return { error: "Invalid invite code" };

    const user = await getOrCreateUser(username);
    await joinLeagueRecord(leagueId, user.id, teamName);
    revalidatePath("/leagues");
    return { success: true, leagueId };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to join league" };
  }
}

export async function fetchDraftRoom(leagueId: string) {
  const user = await getSessionUser();
  const myMember = user ? await getMemberForUser(leagueId, user.id) : null;
  if (myMember) {
    await upsertDraftPresence(leagueId, myMember.id);
  }

  await processAbsentPickers(leagueId);

  const [picks, available, clock, members, rosters, presence, readiness] =
    await Promise.all([
      getDraftPicks(leagueId),
      getAvailableAssets(leagueId),
      getDraftClockState(leagueId),
      getLeagueMembers(leagueId),
      getAllTeamRosters(leagueId),
      getDraftPresence(leagueId),
      getDraftReadiness(leagueId),
    ]);

  const league = await getLeagueById(leagueId);
  const isCommissioner =
    user && league?.commissionerId ? user.id === league.commissionerId : false;

  return {
    picks,
    available,
    clock,
    members,
    rosters,
    presence,
    readiness,
    myMemberId: myMember?.id ?? null,
    isCommissioner,
    draftStatus: league?.draftStatus ?? "pending",
    leagueName: league?.name ?? "League",
    minLeagueMembers: MIN_LEAGUE_MEMBERS,
  };
}

export async function heartbeatDraftPresence(leagueId: string) {
  const user = await getSessionUser();
  if (!user) return { error: "Sign in with your username" };

  const member = await getMemberForUser(leagueId, user.id);
  if (!member) return { error: "You are not in this league" };

  await upsertDraftPresence(leagueId, member.id);
  await processAbsentPickers(leagueId);
  const [presence, readiness] = await Promise.all([
    getDraftPresence(leagueId),
    getDraftReadiness(leagueId),
  ]);
  return { success: true, presence, readiness };
}

export async function leaveDraftPresence(leagueId: string) {
  const user = await getSessionUser();
  if (!user) return { success: true };

  const member = await getMemberForUser(leagueId, user.id);
  if (member) await clearDraftPresence(leagueId, member.id);
  return { success: true };
}

export async function submitAutopick(leagueId: string) {
  const user = await getSessionUser();
  if (!user) return { error: "Enter your username to make picks" };

  const member = await getMemberForUser(leagueId, user.id);
  if (!member) return { error: "You are not in this league" };

  const league = await getLeagueById(leagueId);
  if (league?.draftStatus !== "live") {
    return { error: "Draft is not in progress" };
  }

  const clock = await getDraftClockState(leagueId);
  if (clock.memberId !== member.id) {
    return { error: "It is not your turn to pick" };
  }

  try {
    const pick = await makeAutopick(leagueId, member.id);
    revalidatePath(`/leagues/${leagueId}/draft`);
    return { success: true, pick };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Autopick failed" };
  }
}

export async function skipOnClockPicker(leagueId: string) {
  const user = await getSessionUser();
  if (!user) return { error: "Sign in with your username" };
  if (!(await isLeagueCommissioner(leagueId, user.id))) {
    return { error: "Only the commissioner can skip a pick" };
  }

  try {
    const pick = await skipCurrentPick(leagueId);
    revalidatePath(`/leagues/${leagueId}/draft`);
    return { success: true, pick };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Skip failed" };
  }
}

export async function submitDraftPick(
  leagueId: string,
  assetId: string,
  kind: "player" | "team"
) {
  const user = await getSessionUser();
  if (!user) return { error: "Enter your username to make picks" };

  const member = await getMemberForUser(leagueId, user.id);
  if (!member) return { error: "You are not in this league" };

  const league = await getLeagueById(leagueId);
  if (league?.draftStatus === "pending") {
    return { error: "Draft has not started yet" };
  }
  if (league?.draftStatus === "complete") {
    return { error: "Draft is complete" };
  }

  try {
    const pick = await makeDraftPick(leagueId, member.id, assetId, kind);
    revalidatePath(`/leagues/${leagueId}/draft`);
    return { success: true, pick };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Pick failed" };
  }
}

export async function startLeagueDraft(leagueId: string) {
  const user = await getSessionUser();
  if (!user) return { error: "Sign in with your username" };
  if (!(await isLeagueCommissioner(leagueId, user.id))) {
    return { error: "Only the league commissioner can start the draft" };
  }
  try {
    await startDraft(leagueId);
    await processAbsentPickers(leagueId, 25);
    revalidatePath(`/leagues/${leagueId}/draft`);
    revalidatePath(`/leagues/${leagueId}`);
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to start draft" };
  }
}

export async function restartLeagueDraft(leagueId: string) {
  const user = await getSessionUser();
  if (!user) return { error: "Sign in with your username" };
  if (!(await isLeagueCommissioner(leagueId, user.id))) {
    return { error: "Only the league commissioner can restart the draft" };
  }
  try {
    await restartDraft(leagueId);
    revalidatePath(`/leagues/${leagueId}/draft`);
    revalidatePath(`/leagues/${leagueId}`);
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to restart draft" };
  }
}

export async function resetLeagueAction(leagueId: string) {
  const user = await getSessionUser();
  if (!user) return { error: "Sign in with your username" };
  if (!(await isLeagueCommissioner(leagueId, user.id))) {
    return { error: "Only the league commissioner can reset the league" };
  }
  try {
    await resetLeague(leagueId);
    revalidatePath(`/leagues/${leagueId}`);
    revalidatePath(`/leagues/${leagueId}/draft`);
    revalidatePath(`/leagues/${leagueId}/standings`);
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to reset league" };
  }
}

export async function fetchLeagueHub(leagueId: string) {
  const league = await getLeagueById(leagueId);
  if (!league) return null;
  const user = await getSessionUser();
  const members = await getLeagueMembers(leagueId);
  const isCommissioner = user?.id === league.commissionerId;
  return { league, members, isCommissioner, userId: user?.id ?? null };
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
  if (!user) return { error: "Enter your username to make picks" };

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
