import { NextResponse } from "next/server";
import {
  getDraftPicks,
  getAvailableAssets,
  getOnClockMember,
} from "@/lib/db/queries/draft";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const [picks, available, onClock] = await Promise.all([
      getDraftPicks(id),
      getAvailableAssets(id),
      getOnClockMember(id),
    ]);

    return NextResponse.json({ picks, available, onClock });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load draft";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
