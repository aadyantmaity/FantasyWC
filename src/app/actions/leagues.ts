"use server";

import { revalidatePath } from "next/cache";
import { generateH2HSchedule, leagueGameweeks } from "@/lib/schedule/h2h";

export interface DemoLeague {
  id: string;
  name: string;
  inviteCode: string;
  draftStatus: "pending" | "live" | "complete";
  startGameweek: number;
  memberCount: number;
}

const demoLeagues: DemoLeague[] = [
  {
    id: "demo-1",
    name: "Office World Cup",
    inviteCode: "wc2026a",
    draftStatus: "pending",
    startGameweek: 1,
    memberCount: 6,
  },
  {
    id: "demo-2",
    name: "Friends League",
    inviteCode: "wc2026b",
    draftStatus: "complete",
    startGameweek: 1,
    memberCount: 8,
  },
];

export async function getLeagues(): Promise<DemoLeague[]> {
  return demoLeagues;
}

export async function createLeague(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const teamName = String(formData.get("teamName") ?? "").trim();

  if (!name || !teamName) {
    return { error: "League name and team name are required" };
  }

  const league: DemoLeague = {
    id: `demo-${Date.now()}`,
    name,
    inviteCode: Math.random().toString(36).slice(2, 8),
    draftStatus: "pending",
    startGameweek: 1,
    memberCount: 1,
  };

  demoLeagues.push(league);
  revalidatePath("/leagues");
  return { success: true, league };
}

export async function joinLeague(formData: FormData) {
  const inviteCode = String(formData.get("inviteCode") ?? "").trim().toLowerCase();
  const league = demoLeagues.find((l) => l.inviteCode === inviteCode);

  if (!league) {
    return { error: "Invalid invite code" };
  }

  league.memberCount += 1;
  revalidatePath("/leagues");
  return { success: true, league };
}

export async function generateScheduleForLeague(
  memberIds: string[],
  startGameweek: number
) {
  const gws = leagueGameweeks(startGameweek);
  return generateH2HSchedule(memberIds, gws);
}
