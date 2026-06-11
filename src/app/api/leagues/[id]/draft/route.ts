import { NextResponse } from "next/server";
import {
  getDraftPicks,
  getAvailableAssets,
  getDraftClockState,
} from "@/lib/db/queries/draft";
import { getAllTeamRosters, processAbsentPickers } from "@/lib/db/queries/draft-admin";
import { getLeagueMembers } from "@/lib/db/queries/leagues";
import { getDraftPresence, getDraftReadiness } from "@/lib/db/queries/draft-presence";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    await processAbsentPickers(id);

    const [picks, available, clock, members, rosters, presence, readiness] =
      await Promise.all([
        getDraftPicks(id),
        getAvailableAssets(id),
        getDraftClockState(id),
        getLeagueMembers(id),
        getAllTeamRosters(id),
        getDraftPresence(id),
        getDraftReadiness(id),
      ]);

    return NextResponse.json({ picks, available, clock, members, rosters, presence, readiness });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load draft";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
