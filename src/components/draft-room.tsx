"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  submitDraftPick,
  startLeagueDraft,
  restartLeagueDraft,
} from "@/app/actions/leagues";
import { createClient } from "@/lib/supabase/browser";
import type { DraftPickRow, DraftableAsset, DraftClockState } from "@/lib/db/queries/draft";
import type { LeagueMemberRow } from "@/lib/db/queries/leagues";
import { snakeSlot } from "@/lib/draft/snake";

type Tab = "players" | "rosters" | "board";

interface TeamRoster {
  teamName: string;
  draftSlot: number | null;
  players: { name: string; position: string; nationCode: string }[];
  teams: { name: string; nationCode: string }[];
}

interface DraftRoomProps {
  leagueId: string;
  leagueName: string;
  initialPicks: DraftPickRow[];
  initialAvailable: DraftableAsset[];
  initialClock: DraftClockState;
  members: LeagueMemberRow[];
  rosters: TeamRoster[];
  myMemberId: string | null;
  isCommissioner: boolean;
  draftStatus: "pending" | "live" | "complete";
}

const POSITIONS = ["ALL", "GK", "DEF", "MID", "FWD", "TEAM"] as const;
const POS_COLORS: Record<string, string> = {
  GK: "bg-yellow-500/20 text-yellow-300",
  DEF: "bg-blue-500/20 text-blue-300",
  MID: "bg-emerald-500/20 text-emerald-300",
  FWD: "bg-red-500/20 text-red-300",
  TEAM: "bg-purple-500/20 text-purple-300",
};

function useCountdown(deadlineAt: string | null, draftStatus: string) {
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (draftStatus !== "live" || !deadlineAt) {
      setSecondsLeft(0);
      return;
    }

    function tick() {
      const diff = Math.max(0, Math.floor((new Date(deadlineAt!).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
    }

    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [deadlineAt, draftStatus]);

  return secondsLeft;
}

export function DraftRoom({
  leagueId,
  leagueName,
  initialPicks,
  initialAvailable,
  initialClock,
  members,
  rosters: initialRosters,
  myMemberId,
  isCommissioner,
  draftStatus: initialDraftStatus,
}: DraftRoomProps) {
  const [picks, setPicks] = useState(initialPicks);
  const [available, setAvailable] = useState(initialAvailable);
  const [clock, setClock] = useState(initialClock);
  const [rosters, setRosters] = useState(initialRosters);
  const [draftStatus, setDraftStatus] = useState(initialDraftStatus);
  const [tab, setTab] = useState<Tab>("players");
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [position, setPosition] = useState<(typeof POSITIONS)[number]>("ALL");
  const [pending, startTransition] = useTransition();

  const secondsLeft = useCountdown(clock.deadlineAt, draftStatus);
  const isMyTurn = clock.memberId === myMemberId && draftStatus === "live";
  const sortedMembers = useMemo(
    () => [...members].sort((a, b) => (a.draftSlot ?? 99) - (b.draftSlot ?? 99)),
    [members]
  );

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/leagues/${leagueId}/draft`);
    if (!res.ok) return;
    const data = await res.json();
    setPicks(data.picks);
    setAvailable(data.available);
    setClock(data.clock);
    setRosters(data.rosters);
    if (data.clock.draftStatus) setDraftStatus(data.clock.draftStatus);
  }, [leagueId]);

  useEffect(() => {
    const id = setInterval(refresh, 2000);
    return () => clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    if (secondsLeft === 0 && draftStatus === "live" && clock.deadlineAt) {
      refresh();
    }
  }, [secondsLeft, draftStatus, clock.deadlineAt, refresh]);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey || url.includes("your-project")) return;

    const supabase = createClient();
    const channel = supabase
      .channel(`draft-${leagueId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "draft_picks", filter: `league_id=eq.${leagueId}` },
        () => refresh()
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [leagueId, refresh]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return available.filter((a) => {
      if (position !== "ALL" && a.position !== position) return false;
      if (!q) return true;
      return a.name.toLowerCase().includes(q) || a.nationCode.toLowerCase().includes(q);
    });
  }, [available, search, position]);

  const pickGrid = useMemo(() => {
    const grid: { pickNumber: number; memberId: string; teamName: string; pick?: DraftPickRow }[] = [];
    const memberCount = sortedMembers.length;
    for (let i = 1; i <= clock.totalPicks; i++) {
      const slot = snakeSlot(memberCount, i);
      const member = sortedMembers.find((m) => m.draftSlot === slot);
      if (!member) continue;
      grid.push({
        pickNumber: i,
        memberId: member.id,
        teamName: member.teamName,
        pick: picks.find((p) => p.pickNumber === i),
      });
    }
    return grid;
  }, [sortedMembers, picks, clock.totalPicks]);

  function handlePick(asset: DraftableAsset) {
    setError(null);
    startTransition(async () => {
      const result = await submitDraftPick(leagueId, asset.id, asset.kind);
      if (result.error) setError(result.error);
      else await refresh();
    });
  }

  function commissionerAction(
    action: () => Promise<{ error?: string; success?: boolean }>,
    confirmMsg?: string
  ) {
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else await refresh();
    });
  }

  const timerUrgent = secondsLeft <= 10 && draftStatus === "live";

  return (
    <div className="min-h-screen bg-[#0a0a0a]">
      {/* ESPN-style header */}
      <div className="border-b border-[#c41230] bg-[#1a1a1a]">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between px-4 py-3">
          <div className="flex items-center gap-4">
            <Link href={`/leagues/${leagueId}`} className="text-sm text-zinc-400 hover:text-white">
              ← League
            </Link>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#c41230]">Live Draft</p>
              <h1 className="text-lg font-bold text-white">{leagueName}</h1>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <div className="hidden text-right sm:block">
              <p className="text-xs text-zinc-500">
                Round {clock.round} · Pick {clock.pickNumber} of {clock.totalPicks}
              </p>
              <p className="text-sm font-semibold text-white">
                {draftStatus === "complete"
                  ? "Draft complete"
                  : draftStatus === "pending"
                    ? "Waiting to start"
                    : `On the clock: ${clock.teamName ?? "—"}`}
              </p>
            </div>

            {draftStatus === "live" && (
              <div
                className={`flex h-16 w-16 flex-col items-center justify-center rounded-full border-4 ${
                  timerUrgent ? "border-red-500 bg-red-500/20 animate-pulse" : "border-[#c41230] bg-[#c41230]/10"
                }`}
              >
                <span className={`text-2xl font-bold tabular-nums ${timerUrgent ? "text-red-400" : "text-white"}`}>
                  {secondsLeft}
                </span>
                <span className="text-[10px] text-zinc-400">sec</span>
              </div>
            )}

            {isMyTurn && (
              <span className="rounded-full bg-wc-green px-3 py-1 text-xs font-bold text-black">
                YOUR PICK
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Pick ticker */}
      <div className="border-b border-white/10 bg-[#111]">
        <div className="mx-auto flex max-w-[1400px] gap-2 overflow-x-auto px-4 py-2">
          {pickGrid.slice(Math.max(0, clock.pickNumber - 8), clock.pickNumber + 4).map((cell) => {
            const isCurrent = cell.pickNumber === clock.pickNumber && draftStatus === "live";
            const isPast = cell.pickNumber < clock.pickNumber;
            return (
              <div
                key={cell.pickNumber}
                className={`min-w-[120px] shrink-0 rounded-lg border px-2 py-1.5 ${
                  isCurrent
                    ? "border-[#c41230] bg-[#c41230]/20"
                    : isPast
                      ? "border-white/10 bg-white/5"
                      : "border-white/5 bg-transparent opacity-50"
                }`}
              >
                <p className="text-[10px] text-zinc-500">
                  {cell.pickNumber}. {cell.teamName}
                </p>
                <p className="truncate text-xs font-medium text-white">
                  {cell.pick?.assetName ?? (isCurrent ? "Picking…" : "—")}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-white/10 bg-[#111]">
        <div className="mx-auto flex max-w-[1400px] gap-1 px-4">
          {(
            [
              ["players", "Players"],
              ["rosters", "Team Rosters"],
              ["board", "Draft Board"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`border-b-2 px-4 py-3 text-sm font-semibold transition ${
                tab === key
                  ? "border-[#c41230] text-white"
                  : "border-transparent text-zinc-500 hover:text-zinc-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mx-auto max-w-[1400px] px-4 py-4">
        {error && (
          <p className="mb-4 rounded-lg bg-red-500/10 px-4 py-2 text-sm text-red-400">{error}</p>
        )}

        {draftStatus === "pending" && (
          <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-6 text-center">
            <p className="mb-2 text-lg font-semibold">Draft has not started</p>
            <p className="mb-4 text-sm text-zinc-400">
              {isCommissioner
                ? "Start the draft when all managers have joined. Each pick gets a 90-second timer."
                : "Waiting for the commissioner to start the draft…"}
            </p>
            {isCommissioner && (
              <button
                type="button"
                disabled={pending}
                onClick={() => commissionerAction(() => startLeagueDraft(leagueId))}
                className="rounded-lg bg-[#c41230] px-6 py-2 font-semibold text-white disabled:opacity-50"
              >
                Start Draft
              </button>
            )}
          </div>
        )}

        {tab === "players" && (
          <div className="rounded-xl border border-white/10 bg-[#111]">
            <div className="flex flex-wrap items-center gap-2 border-b border-white/10 p-3">
              <input
                type="search"
                placeholder="Search players…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="flex-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm outline-none focus:border-[#c41230]"
              />
              {POSITIONS.map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => setPosition(pos)}
                  className={`rounded px-2 py-1 text-xs font-medium ${
                    position === pos ? "bg-[#c41230] text-white" : "bg-white/10 text-zinc-400"
                  }`}
                >
                  {pos}
                </button>
              ))}
            </div>
            <div className="max-h-[520px] overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-[#1a1a1a] text-left text-xs text-zinc-500">
                  <tr>
                    <th className="px-4 py-2 w-16">Pos</th>
                    <th className="px-4 py-2">Player</th>
                    <th className="px-4 py-2 w-16">Nat</th>
                    <th className="px-4 py-2 w-24" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, 200).map((asset) => (
                    <tr key={`${asset.kind}-${asset.id}`} className="border-t border-white/5 hover:bg-white/5">
                      <td className="px-4 py-2">
                        <span className={`rounded px-1.5 py-0.5 text-xs font-bold ${POS_COLORS[asset.position] ?? ""}`}>
                          {asset.position}
                        </span>
                      </td>
                      <td className="px-4 py-2 font-medium text-white">{asset.name}</td>
                      <td className="px-4 py-2 text-zinc-500">{asset.nationCode}</td>
                      <td className="px-4 py-2">
                        <button
                          type="button"
                          onClick={() => handlePick(asset)}
                          disabled={pending || !isMyTurn || draftStatus !== "live"}
                          className="rounded bg-[#c41230] px-3 py-1 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          Draft
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filtered.length > 200 && (
                <p className="p-3 text-center text-xs text-zinc-500">
                  Showing 200 of {filtered.length} — narrow your search
                </p>
              )}
            </div>
          </div>
        )}

        {tab === "rosters" && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {rosters.map((team) => (
              <div key={team.teamName} className="rounded-xl border border-white/10 bg-[#111] p-3">
                <h3 className="mb-2 border-b border-white/10 pb-2 font-semibold text-white">
                  {team.teamName}
                  <span className="ml-2 text-xs font-normal text-zinc-500">
                    {team.players.length + team.teams.length}/22
                  </span>
                </h3>
                {(["GK", "DEF", "MID", "FWD"] as const).map((pos) => {
                  const group = team.players.filter((p) => p.position === pos);
                  if (group.length === 0) return null;
                  return (
                    <div key={pos} className="mb-2">
                      <p className="mb-1 text-[10px] font-bold uppercase text-zinc-500">{pos}</p>
                      {group.map((p) => (
                        <p key={p.name} className="truncate text-xs text-zinc-300">
                          {p.name} <span className="text-zinc-600">{p.nationCode}</span>
                        </p>
                      ))}
                    </div>
                  );
                })}
                {team.teams.length > 0 && (
                  <div>
                    <p className="mb-1 text-[10px] font-bold uppercase text-zinc-500">Teams</p>
                    {team.teams.map((t) => (
                      <p key={t.name} className="truncate text-xs text-purple-300">{t.name}</p>
                    ))}
                  </div>
                )}
                {team.players.length === 0 && team.teams.length === 0 && (
                  <p className="text-xs text-zinc-600">No picks yet</p>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === "board" && (
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#111]">
            <table className="w-full min-w-[800px] text-sm">
              <thead>
                <tr className="border-b border-white/10 bg-[#1a1a1a]">
                  <th className="px-3 py-2 text-left text-xs text-zinc-500">Round</th>
                  {sortedMembers.map((m) => (
                    <th key={m.id} className="px-3 py-2 text-left text-xs font-semibold text-white">
                      {m.teamName}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from(
                  { length: Math.ceil(clock.totalPicks / Math.max(sortedMembers.length, 1)) },
                  (_, roundIdx) => {
                    const round = roundIdx + 1;
                    const n = sortedMembers.length;
                    return (
                      <tr key={round} className="border-t border-white/5">
                        <td className="px-3 py-2 text-xs text-zinc-500">R{round}</td>
                        {sortedMembers.map((m) => {
                          const slot = m.draftSlot ?? 0;
                          const pickNumber =
                            round % 2 === 1
                              ? (round - 1) * n + slot
                              : (round - 1) * n + (n - slot + 1);
                          const pick = picks.find((p) => p.pickNumber === pickNumber);
                          const isCurrent =
                            pickNumber === clock.pickNumber && draftStatus === "live";
                          return (
                            <td
                              key={m.id}
                              className={`px-3 py-2 ${isCurrent ? "bg-[#c41230]/20" : ""}`}
                            >
                              {pick ? (
                                <div>
                                  <p className="truncate text-xs font-medium text-white">
                                    {pick.assetName}
                                  </p>
                                  <p className="text-[10px] text-zinc-600 uppercase">
                                    {pick.slotKind === "team" ? "TEAM" : "player"}
                                  </p>
                                </div>
                              ) : isCurrent ? (
                                <span className="text-xs text-[#c41230]">On clock</span>
                              ) : (
                                <span className="text-zinc-700">—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  }
                )}
              </tbody>
            </table>
          </div>
        )}

        {isCommissioner && draftStatus !== "pending" && (
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                commissionerAction(
                  () => restartLeagueDraft(leagueId),
                  "Restart draft? All picks will be cleared."
                )
              }
              className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50"
            >
              Restart Draft
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
