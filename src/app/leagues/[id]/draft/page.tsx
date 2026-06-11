"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";

interface DraftPick {
  id: string;
  pick_number: number;
  round: number;
  slot_kind: "player" | "team";
  member_name: string;
  asset_name: string;
}

const DEMO_PICKS: DraftPick[] = [
  { id: "1", pick_number: 1, round: 1, slot_kind: "player", member_name: "Alice", asset_name: "Kylian Mbappé" },
  { id: "2", pick_number: 2, round: 1, slot_kind: "player", member_name: "Bob", asset_name: "Erling Haaland" },
  { id: "3", pick_number: 3, round: 1, slot_kind: "team", member_name: "Carol", asset_name: "🇧🇷 Brazil" },
  { id: "4", pick_number: 4, round: 1, slot_kind: "player", member_name: "Dave", asset_name: "Vinícius Jr." },
];

const AVAILABLE = [
  { name: "Lionel Messi", kind: "player", pos: "FWD" },
  { name: "Rodri", kind: "player", pos: "MID" },
  { name: "🇫🇷 France", kind: "team", pos: "TEAM" },
  { name: "Alisson", kind: "player", pos: "GK" },
  { name: "🇪🇸 Spain", kind: "team", pos: "TEAM" },
];

export default function DraftRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: leagueId } = use(params);
  const [picks, setPicks] = useState<DraftPick[]>(DEMO_PICKS);
  const [onClock, setOnClock] = useState("Eve");

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!url || url.includes("your-project")) return;

    const supabase = createClient();
    const channel = supabase
      .channel(`draft-${leagueId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "draft_picks", filter: `league_id=eq.${leagueId}` },
        (payload) => {
          const row = payload.new as Record<string, unknown>;
          setPicks((prev) => [
            ...prev,
            {
              id: String(row.id),
              pick_number: Number(row.pick_number),
              round: Number(row.round),
              slot_kind: row.slot_kind as "player" | "team",
              member_name: "Manager",
              asset_name: "New pick",
            },
          ]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [leagueId]);

  function makePick(name: string) {
    const nextPick = picks.length + 1;
    setPicks((prev) => [
      ...prev,
      {
        id: String(nextPick),
        pick_number: nextPick,
        round: Math.ceil(nextPick / 6),
        slot_kind: name.includes("�") ? "team" : "player",
        member_name: onClock,
        asset_name: name,
      },
    ]);
    setOnClock(onClock === "Eve" ? "Frank" : "Eve");
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Link href={`/leagues/${leagueId}`} className="text-sm text-zinc-400 hover:text-white">
        ← Back to league
      </Link>
      <div className="mb-6 mt-2 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Draft Room</h1>
          <p className="text-zinc-400">Snake draft · Realtime via Supabase</p>
        </div>
        <div className="rounded-xl bg-amber-500/20 px-4 py-2 text-center">
          <p className="text-xs text-amber-300">On the clock</p>
          <p className="font-bold text-amber-400">{onClock}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="glass rounded-2xl p-4 lg:col-span-2">
          <h2 className="mb-3 font-semibold">Draft Board</h2>
          <div className="max-h-96 space-y-1 overflow-y-auto">
            {picks.map((pick) => (
              <div
                key={pick.id}
                className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-sm"
              >
                <span className="font-mono text-zinc-500">#{pick.pick_number}</span>
                <span className="flex-1 px-3">{pick.asset_name}</span>
                <span className="text-zinc-400">{pick.member_name}</span>
                <span
                  className={`ml-2 rounded px-1.5 py-0.5 text-xs ${
                    pick.slot_kind === "team" ? "bg-blue-500/20 text-blue-300" : "bg-zinc-500/20"
                  }`}
                >
                  {pick.slot_kind}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass rounded-2xl p-4">
          <h2 className="mb-3 font-semibold">Available</h2>
          <div className="space-y-2">
            {AVAILABLE.filter(
              (a) => !picks.some((p) => p.asset_name === a.name)
            ).map((asset) => (
              <button
                key={asset.name}
                onClick={() => makePick(asset.name)}
                className="flex w-full items-center justify-between rounded-lg border border-white/10 px-3 py-2 text-sm transition hover:border-wc-green/40 hover:bg-white/5"
              >
                <span>{asset.name}</span>
                <span className="text-xs text-zinc-500">{asset.pos}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
