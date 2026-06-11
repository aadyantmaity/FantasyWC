"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  submitDraftPick,
  submitAutopick,
  skipOnClockPicker,
  startLeagueDraft,
  restartLeagueDraft,
  heartbeatDraftPresence,
  leaveDraftPresence,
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

interface DraftPresence {
  memberId: string;
  teamName: string;
  lastSeenAt: string;
}

interface DraftReadiness {
  minMembers: number;
  memberCount: number;
  minMembersMet: boolean;
  canEnterDraftRoom: boolean;
  canStartDraft: boolean;
  allPresent: boolean;
  presentCount: number;
  totalCount: number;
  missing: string[];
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
  initialPresence: DraftPresence[];
  initialReadiness: DraftReadiness;
}

const POSITIONS = ["ALL", "GK", "DEF", "MID", "FWD", "TEAM"] as const;
const POS_COLORS: Record<string, string> = {
  GK: "bg-yellow-500/20 text-yellow-300",
  DEF: "bg-blue-500/20 text-blue-300",
  MID: "bg-emerald-500/20 text-emerald-300",
  FWD: "bg-red-500/20 text-red-300",
  TEAM: "bg-purple-500/20 text-purple-300",
};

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
  initialPresence,
  initialReadiness,
}: DraftRoomProps) {
  const [picks, setPicks] = useState(initialPicks);
  const [available, setAvailable] = useState(initialAvailable);
  const [clock, setClock] = useState(initialClock);
  const [rosters, setRosters] = useState(initialRosters);
  const [draftStatus, setDraftStatus] = useState(initialDraftStatus);
  const [presence, setPresence] = useState(initialPresence);
  const [readiness, setReadiness] = useState(initialReadiness);
  const [tab, setTab] = useState<Tab>("players");
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [position, setPosition] = useState<(typeof POSITIONS)[number]>("ALL");
  const [pending, startTransition] = useTransition();
  const [isPicking, setIsPicking] = useState(false);

  const isMyTurn = clock.memberId === myMemberId && draftStatus === "live";
  const presentIds = useMemo(() => new Set(presence.map((p) => p.memberId)), [presence]);
  const canStartDraft = readiness.canStartDraft && draftStatus === "pending";
  const sortedMembers = useMemo(
    () => [...members].sort((a, b) => (a.draftSlot ?? 99) - (b.draftSlot ?? 99)),
    [members]
  );

  const pickCountRef = useRef(initialPicks.length);

  const refreshAvailable = useCallback(async () => {
    const res = await fetch(`/api/leagues/${leagueId}/draft?scope=available`, {
      cache: "no-store",
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data.available) setAvailable(data.available);
  }, [leagueId]);

  const refreshState = useCallback(
    async (opts?: { skipAbsent?: boolean }) => {
      const absent = opts?.skipAbsent ? "0" : "1";
      const res = await fetch(
        `/api/leagues/${leagueId}/draft?scope=state&absent=${absent}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      setPicks(data.picks);
      setClock(data.clock);
      setRosters(data.rosters);
      if (data.clock.draftStatus) setDraftStatus(data.clock.draftStatus);
      if (data.presence) setPresence(data.presence);
      if (data.readiness) setReadiness(data.readiness);

      if (data.picks.length !== pickCountRef.current) {
        pickCountRef.current = data.picks.length;
        void refreshAvailable();
      }
    },
    [leagueId, refreshAvailable]
  );

  const afterPickRefresh = useCallback(
    (pick: DraftPickRow) => {
      setPicks((prev) => {
        if (prev.some((p) => p.pickNumber === pick.pickNumber)) return prev;
        const next = [...prev, pick].sort((a, b) => a.pickNumber - b.pickNumber);
        pickCountRef.current = next.length;
        return next;
      });
      void refreshState({ skipAbsent: true });
      void refreshAvailable();
    },
    [refreshState, refreshAvailable]
  );

  const refresh = useCallback(async () => {
    await refreshState();
    await refreshAvailable();
  }, [refreshState, refreshAvailable]);

  async function runPickAction(
    action: () => Promise<{ error?: string; pick?: DraftPickRow }>
  ) {
    setError(null);
    setIsPicking(true);
    try {
      const result = await action();
      if (result.error) {
        setError(result.error);
      } else if (result.pick) {
        afterPickRefresh(result.pick);
      } else {
        void refreshState({ skipAbsent: true });
      }
    } finally {
      setIsPicking(false);
    }
  }

  useEffect(() => {
    const ms = draftStatus === "live" ? 800 : 2000;
    const id = setInterval(refreshState, ms);
    return () => clearInterval(id);
  }, [refreshState, draftStatus]);

  useEffect(() => {
    if (!myMemberId) return;

    const heartbeat = () => {
      heartbeatDraftPresence(leagueId).then(() => refreshState());
    };

    heartbeat();
    const id = setInterval(heartbeat, 10000);
    return () => {
      clearInterval(id);
      leaveDraftPresence(leagueId);
    };
  }, [leagueId, myMemberId]);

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
    void runPickAction(() => submitDraftPick(leagueId, asset.id, asset.kind));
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

            <div className="flex items-center gap-2">
              {isMyTurn && (
                <button
                  type="button"
                  disabled={isPicking}
                  onClick={() => void runPickAction(() => submitAutopick(leagueId))}
                  className="rounded-lg border border-wc-green/50 bg-wc-green/10 px-3 py-1 text-xs font-bold text-wc-green disabled:opacity-50"
                >
                  {isPicking ? "Picking…" : "Autopick"}
                </button>
              )}
              {isCommissioner && draftStatus === "live" && !isMyTurn && clock.memberId && (
                <button
                  type="button"
                  disabled={isPicking}
                  onClick={() => {
                    if (!window.confirm(`Skip ${clock.teamName} and autopick for them?`)) return;
                    void runPickAction(() => skipOnClockPicker(leagueId));
                  }}
                  className="rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-300 disabled:opacity-50"
                >
                  Skip pick
                </button>
              )}
              {isMyTurn && (
                <span className="rounded-full bg-wc-green px-3 py-1 text-xs font-bold text-black">
                  YOUR PICK
                </span>
              )}
            </div>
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
          <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-6">
            <p className="mb-2 text-center text-lg font-semibold">Draft has not started</p>
            <p className="mb-4 text-center text-sm text-zinc-400">
              {isCommissioner
                ? "Start when ready — managers not in the room will be autopicked on their turn."
                : "Waiting for the commissioner to start the draft…"}
            </p>

            <div className="mb-4 rounded-lg border border-white/10 bg-black/20 p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                In draft room ({readiness.presentCount}/{readiness.totalCount})
              </p>
              <ul className="grid gap-1 sm:grid-cols-2">
                {sortedMembers.map((m) => {
                  const inRoom = presentIds.has(m.id);
                  return (
                    <li
                      key={m.id}
                      className={`flex items-center gap-2 text-sm ${
                        inRoom ? "text-emerald-400" : "text-zinc-500"
                      }`}
                    >
                      <span
                        className={`inline-block h-2 w-2 rounded-full ${
                          inRoom ? "bg-emerald-400" : "bg-zinc-600"
                        }`}
                      />
                      {m.teamName}
                      {!inRoom && <span className="text-xs text-zinc-600">(not in room)</span>}
                    </li>
                  );
                })}
              </ul>
              {readiness.missing.length > 0 && (
                <p className="mt-2 text-xs text-amber-400/80">
                  Will autopick for: {readiness.missing.join(", ")}
                </p>
              )}
            </div>

            {isCommissioner && (
              <div className="text-center">
                <button
                  type="button"
                  disabled={pending || !canStartDraft}
                  onClick={() => commissionerAction(() => startLeagueDraft(leagueId))}
                  className="rounded-lg bg-[#c41230] px-6 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Start Draft
                </button>
                {!canStartDraft && (
                  <p className="mt-2 text-xs text-zinc-500">
                    Need {readiness.minMembers} managers ({readiness.memberCount} joined).
                  </p>
                )}
              </div>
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
                          disabled={isPicking || !isMyTurn || draftStatus !== "live"}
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
