import { NextResponse } from "next/server";
import { pollAndRescore } from "@/lib/ingestion/poll";

export const maxDuration = 60;

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await pollAndRescore();
    return NextResponse.json({
      ok: true,
      ...result,
      polledAt: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Poll failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
