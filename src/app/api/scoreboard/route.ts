import { NextResponse } from "next/server";
import { fetchScoreboard } from "@/lib/adapter/espn";

export async function GET() {
  try {
    const matches = await fetchScoreboard();
    return NextResponse.json({ matches, count: matches.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
