"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { submitDraftPick } from "@/app/actions/leagues";
import { createClient } from "@/lib/supabase/browser";
import type { DraftPickRow, DraftableAsset } from "@/lib/db/queries/draft";

interface DraftRoomProps {
  leagueId: string;
  initialPicks: DraftPickRow[];
  initialAvailable: DraftableAsset[];
  onClock: string | null;
  myMemberId: string | null;
}

const POSITIONS = ["ALL", "GK", "DEF", "MID", "FWD", "TEAM"] as const;

export function DraftRoom({
  leagueId,
  initialPicks,
  initialAvailable,
  onClock,
  myMemberId,
}: DraftRoomProps) {
  const [picks, setPicks] = useState(initialPicks);
  const [available, setAvailable] = useState(initialAvailable);
  const [clock, setClock] = useState(onClock);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [position, setPosition] = useState<(typeof POSITIONS)[number]>("ALL");
  const [pending, startTransition] = useTransition();

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/leagues/${leagueId}/draft`);
    if (!res.ok) return;
    const data = await res.json();
    setPicks(data.picks);
    setAvailable(data.available);
    setClock(data.onClock);
  }, [leagueId]);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey || url.includes("your-project")) {
      const id = setInterval(refresh, 5000);
      return () => clearInterval(id);
    }

    const supabase = createClient();
    const channel = supabase
      .channel(`draft-${leagueId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "draft_picks",
          filter: `league_id=eq.${leagueId}`,
        },
        () => refresh()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [leagueId, refresh]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return available.filter((asset) => {
      if (position !== "ALL" && asset.position !== position) return false;
      if (!q) return true;
      return (
        asset.name.toLowerCase().includes(q) ||
        asset.nationCode.toLowerCase().includes(q)
      );
    });
  }, [available, search, position]);

  function handlePick(asset: DraftableAsset) {
    setError(null);
    startTransition(async () => {
      const result = await submitDraftPick(leagueId, asset.id, asset.kind);
      if (result.error) {
        setError(result.error);
        return;
      }
      await refresh();
    });
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Link href={`/leagues/${leagueId}`} className="text-sm text-zinc-400 hover:text-white">
        ← Back to league
      </Link>
      <div className="mb-6 mt-2 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Draft Room</h1>
          <p className="text-zinc-400">
            {available.length} assets available · all 48 World Cup squads
          </p>
        </div>
        <div className="rounded-xl bg-amber-500/20 px-4 py-2 text-center">
          <p className="text-xs text-amber-300">On the clock</p>
          <p className="font-bold text-amber-400">{clock ?? "—"}</p>
        </div>
      </div>

      {error && (
        <p className="mb-4 rounded-lg bg-red-500/10 px-4 py-2 text-sm text-red-400">{error}</p>
      )}

      {!myMemberId && (
        <p className="mb-4 text-sm text-amber-400">
          Join this league with your username to make picks.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="glass rounded-2xl p-4 lg:col-span-2">
          <h2 className="mb-3 font-semibold">Draft Board</h2>
          <div className="max-h-96 space-y-1 overflow-y-auto">
            {picks.length === 0 && (
              <p className="text-sm text-zinc-500">No picks yet — draft will begin when managers join.</p>
            )}
            {picks.map((pick) => (
              <div
                key={pick.id}
                className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-sm"
              >
                <span className="font-mono text-zinc-500">#{pick.pickNumber}</span>
                <span className="flex-1 px-3">{pick.assetName}</span>
                <span className="text-zinc-400">{pick.memberName}</span>
                <span
                  className={`ml-2 rounded px-1.5 py-0.5 text-xs ${
                    pick.slotKind === "team" ? "bg-blue-500/20 text-blue-300" : "bg-zinc-500/20"
                  }`}
                >
                  {pick.slotKind}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass rounded-2xl p-4">
          <h2 className="mb-3 font-semibold">Available ({filtered.length})</h2>
          <input
            type="search"
            placeholder="Search player or nation…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="mb-2 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm outline-none focus:border-wc-green"
          />
          <div className="mb-2 flex flex-wrap gap-1">
            {POSITIONS.map((pos) => (
              <button
                key={pos}
                type="button"
                onClick={() => setPosition(pos)}
                className={`rounded px-2 py-0.5 text-xs ${
                  position === pos
                    ? "bg-wc-green text-black"
                    : "bg-white/10 text-zinc-400 hover:bg-white/20"
                }`}
              >
                {pos}
              </button>
            ))}
          </div>
          <div className="max-h-80 space-y-2 overflow-y-auto">
            {filtered.map((asset) => (
              <button
                key={`${asset.kind}-${asset.id}`}
                onClick={() => handlePick(asset)}
                disabled={pending || !myMemberId}
                className="flex w-full items-center justify-between rounded-lg border border-white/10 px-3 py-2 text-sm transition hover:border-wc-green/40 hover:bg-white/5 disabled:opacity-50"
              >
                <span className="truncate text-left">{asset.name}</span>
                <span className="ml-2 shrink-0 text-xs text-zinc-500">
                  {asset.position} · {asset.nationCode}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
