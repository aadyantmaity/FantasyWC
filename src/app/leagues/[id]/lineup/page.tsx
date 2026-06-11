"use client";

import { use, useState } from "react";
import Link from "next/link";

const ROSTER = {
  gk: [{ id: "1", name: "Alisson", nation: "BRA" }],
  def: [
    { id: "2", name: "Marquinhos", nation: "BRA" },
    { id: "3", name: "Van Dijk", nation: "NED" },
    { id: "4", name: "Hakimi", nation: "MAR" },
  ],
  mid: [
    { id: "5", name: "Rodri", nation: "ESP" },
    { id: "6", name: "Bellingham", nation: "ENG" },
  ],
  fwd: [{ id: "7", name: "Mbappé", nation: "FRA" }],
  teams: [{ id: "t1", name: "🇧🇷 Brazil", nation: "BRA" }],
};

export default function LineupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: leagueId } = use(params);
  const [starters, setStarters] = useState<Set<string>>(
    new Set(["1", "2", "3", "4", "5", "6", "7", "t1"])
  );
  const [captain, setCaptain] = useState("7");

  function toggleStarter(id: string) {
    setStarters((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < 12) next.add(id);
      return next;
    });
  }

  const allPlayers = [
    ...ROSTER.gk,
    ...ROSTER.def,
    ...ROSTER.mid,
    ...ROSTER.fwd,
    ...ROSTER.teams,
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <Link href={`/leagues/${leagueId}`} className="text-sm text-zinc-400 hover:text-white">
        ← Back to league
      </Link>
      <h1 className="mt-2 mb-6 text-3xl font-bold">Set Lineup — GW1</h1>

      <p className="mb-4 text-sm text-zinc-400">
        XI players (1 GK, 3–5 DEF, 2–5 MID, 1–3 FWD) + 1 team unit. Per-match lock at kickoff.
      </p>

      <div className="glass rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Starters ({starters.size}/12)</h2>
          <button className="rounded-lg bg-wc-green px-4 py-1.5 text-sm font-semibold text-black">
            Save Lineup
          </button>
        </div>
        <div className="space-y-2">
          {allPlayers.map((p) => {
            const isStarter = starters.has(p.id);
            const isTeam = "teams" in ROSTER && ROSTER.teams.some((t) => t.id === p.id);
            return (
              <div
                key={p.id}
                className={`flex items-center justify-between rounded-lg px-3 py-2 ${
                  isStarter ? "bg-wc-green/10 border border-wc-green/30" : "bg-white/5"
                }`}
              >
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => toggleStarter(p.id)}
                    className={`h-5 w-5 rounded border ${
                      isStarter ? "border-wc-green bg-wc-green" : "border-zinc-600"
                    }`}
                  />
                  <span>{p.name}</span>
                  <span className="text-xs text-zinc-500">{p.nation}</span>
                  {isTeam && (
                    <span className="rounded bg-blue-500/20 px-1 text-xs text-blue-300">TEAM</span>
                  )}
                </div>
                <button
                  onClick={() => setCaptain(p.id)}
                  className={`text-xs font-bold ${
                    captain === p.id ? "text-wc-gold" : "text-zinc-600 hover:text-wc-gold"
                  }`}
                >
                  {captain === p.id ? "© C" : "C"}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
