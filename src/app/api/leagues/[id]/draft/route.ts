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
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const scope = new URL(request.url).searchParams.get("scope");

  try {
    await processAbsentPickers(id);

    if (scope === "state") {
      const [picks, clock, rosters, presence, readiness] = await Promise.all([
        getDraftPicks(id),
        getDraftClockState(id),
        getAllTeamRosters(id),
        getDraftPresence(id),
        getDraftReadiness(id),
      ]);

      return NextResponse.json(
        { picks, clock, rosters, presence, readiness },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (scope === "available") {
      const available = await getAvailableAssets(id);
      return NextResponse.json(
        { available },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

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

    return NextResponse.json(
      { picks, available, clock, members, rosters, presence, readiness },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load draft";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
