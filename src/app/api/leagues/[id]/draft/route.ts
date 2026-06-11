import { NextResponse } from "next/server";
import {
  getDraftPicks,
  getAvailableAssets,
  getDraftClockState,
} from "@/lib/db/queries/draft";
import { getAllTeamRosters, processAbsentPickers } from "@/lib/db/queries/draft-admin";
import { getLeagueMembers } from "@/lib/db/queries/leagues";
import { getDraftPresence, getDraftReadiness } from "@/lib/db/queries/draft-presence";

const NO_STORE = { headers: { "Cache-Control": "no-store" } };

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const scope = searchParams.get("scope");
  const skipAbsent = searchParams.get("absent") === "0";

  try {
    if (!skipAbsent) {
      const maxAbsent =
        scope === "state" ? 1 : scope === "available" ? 0 : 25;
      if (maxAbsent > 0) await processAbsentPickers(id, maxAbsent);
    }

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
        NO_STORE
      );
    }

    if (scope === "available") {
      const available = await getAvailableAssets(id);
      return NextResponse.json({ available }, NO_STORE);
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
      NO_STORE
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load draft";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
