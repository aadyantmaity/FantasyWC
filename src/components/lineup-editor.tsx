"use client";

import { use, useState, useTransition } from "react";
import Link from "next/link";
import { submitLineup } from "@/app/actions/leagues";
import type { RosterSlotRow } from "@/lib/db/queries/roster";

interface LineupEditorProps {
  leagueId: string;
  gameweek: number;
  roster: RosterSlotRow[];
  initialStarters: string[];
  initialCaptainId: string | null;
}

export function LineupEditor({
  leagueId,
  gameweek,
  roster,
  initialStarters,
  initialCaptainId,
}: LineupEditorProps) {
  const [starters, setStarters] = useState<Set<string>>(new Set(initialStarters));
  const [captain, setCaptain] = useState<string | null>(initialCaptainId);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggleStarter(id: string) {
    setStarters((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < 12) next.add(id);
      return next;
    });
  }

  function handleSave() {
    setMessage(null);
    startTransition(async () => {
      const result = await submitLineup(leagueId, [...starters], captain, gameweek);
      if (result.error) setMessage(result.error);
      else setMessage("Lineup saved");
    });
  }

  if (roster.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10">
        <Link href={`/leagues/${leagueId}`} className="text-sm text-zinc-400 hover:text-white">
          ← Back to league
        </Link>
        <h1 className="mt-2 mb-4 text-3xl font-bold">Set Lineup — GW{gameweek}</h1>
        <p className="text-zinc-400">Draft players first — your roster is empty.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <Link href={`/leagues/${leagueId}`} className="text-sm text-zinc-400 hover:text-white">
        ← Back to league
      </Link>
      <h1 className="mt-2 mb-6 text-3xl font-bold">Set Lineup — GW{gameweek}</h1>

      <p className="mb-4 text-sm text-zinc-400">
        XI players (1 GK, 3–5 DEF, 2–5 MID, 1–3 FWD) + 1 team unit. Per-match lock at kickoff.
      </p>

      <div className="glass rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Starters ({starters.size}/12)</h2>
          <button
            onClick={handleSave}
            disabled={pending}
            className="rounded-lg bg-wc-green px-4 py-1.5 text-sm font-semibold text-black disabled:opacity-50"
          >
            {pending ? "Saving…" : "Save Lineup"}
          </button>
        </div>
        {message && (
          <p className={`mb-3 text-sm ${message.includes("saved") ? "text-emerald-400" : "text-red-400"}`}>
            {message}
          </p>
        )}
        <div className="space-y-2">
          {roster.map((slot) => {
            const isStarter = starters.has(slot.id);
            const isTeam = slot.slotKind === "team";
            const captainKey = slot.playerId ?? slot.id;
            return (
              <div
                key={slot.id}
                className={`flex items-center justify-between rounded-lg px-3 py-2 ${
                  isStarter ? "border border-wc-green/30 bg-wc-green/10" : "bg-white/5"
                }`}
              >
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => toggleStarter(slot.id)}
                    className={`h-5 w-5 rounded border ${
                      isStarter ? "border-wc-green bg-wc-green" : "border-zinc-600"
                    }`}
                  />
                  <span>{slot.name}</span>
                  <span className="text-xs text-zinc-500">{slot.nationCode}</span>
                  {isTeam && (
                    <span className="rounded bg-blue-500/20 px-1 text-xs text-blue-300">TEAM</span>
                  )}
                </div>
                {!isTeam && (
                  <button
                    type="button"
                    onClick={() => setCaptain(captainKey)}
                    className={`text-xs font-bold ${
                      captain === captainKey ? "text-wc-gold" : "text-zinc-600 hover:text-wc-gold"
                    }`}
                  >
                    {captain === captainKey ? "© C" : "C"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function LineupPageClient({
  params,
  gameweek,
  roster,
  lineup,
}: {
  params: Promise<{ id: string }>;
  gameweek: number;
  roster: RosterSlotRow[];
  lineup: { captainId: string | null; starterIds: string[] };
}) {
  const { id: leagueId } = use(params);
  return (
    <LineupEditor
      leagueId={leagueId}
      gameweek={gameweek}
      roster={roster}
      initialStarters={lineup.starterIds}
      initialCaptainId={lineup.captainId}
    />
  );
}
