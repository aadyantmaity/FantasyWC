import Link from "next/link";
import { notFound } from "next/navigation";
import { getLeagues } from "@/app/actions/leagues";
import { GAMEWEEKS, SQUAD_LIMITS } from "@/lib/types";

export default async function LeagueDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const leagues = await getLeagues();
  const league = leagues.find((l) => l.id === id);

  if (!league) notFound();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-8">
        <Link href="/leagues" className="text-sm text-zinc-400 hover:text-white">
          ← Back to leagues
        </Link>
        <h1 className="mt-2 text-3xl font-bold">{league.name}</h1>
        <p className="text-zinc-400">
          {league.memberCount} managers · Invite code:{" "}
          <span className="font-mono text-wc-gold">{league.inviteCode}</span>
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="glass rounded-2xl p-6 lg:col-span-2">
          <h2 className="mb-4 text-lg font-semibold">League Hub</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Link
              href={`/leagues/${id}/draft`}
              className="rounded-xl border border-white/10 p-4 transition hover:border-wc-green/40 hover:bg-white/5"
            >
              <p className="font-semibold">Draft Room</p>
              <p className="text-sm text-zinc-400">Snake draft — players & team units</p>
            </Link>
            <Link
              href={`/leagues/${id}/lineup`}
              className="rounded-xl border border-white/10 p-4 transition hover:border-wc-green/40 hover:bg-white/5"
            >
              <p className="font-semibold">Set Lineup</p>
              <p className="text-sm text-zinc-400">XI + 1 team unit, captain & vice</p>
            </Link>
            <Link
              href={`/leagues/${id}/matchup`}
              className="rounded-xl border border-white/10 p-4 transition hover:border-wc-green/40 hover:bg-white/5"
            >
              <p className="font-semibold">Matchup</p>
              <p className="text-sm text-zinc-400">Weekly H2H scoreboard</p>
            </Link>
            <Link
              href={`/leagues/${id}/standings`}
              className="rounded-xl border border-white/10 p-4 transition hover:border-wc-green/40 hover:bg-white/5"
            >
              <p className="font-semibold">Standings</p>
              <p className="text-sm text-zinc-400">W-L-T record & points</p>
            </Link>
          </div>
        </div>

        <div className="glass rounded-2xl p-6">
          <h2 className="mb-4 text-lg font-semibold">Squad Rules</h2>
          <ul className="space-y-2 text-sm text-zinc-400">
            <li>{SQUAD_LIMITS.total} total slots</li>
            <li>
              {SQUAD_LIMITS.gk} GK · {SQUAD_LIMITS.def} DEF · {SQUAD_LIMITS.mid} MID ·{" "}
              {SQUAD_LIMITS.fwd} FWD
            </li>
            <li>{SQUAD_LIMITS.team} national team units</li>
            <li>Start GW{league.startGameweek} → {9 - league.startGameweek} gameweeks</li>
          </ul>
          <h3 className="mb-2 mt-6 text-sm font-semibold text-zinc-300">Schedule</h3>
          <ul className="space-y-1 text-xs text-zinc-500">
            {GAMEWEEKS.filter((gw) => gw.gameweek >= league.startGameweek).map((gw) => (
              <li key={gw.gameweek}>
                GW{gw.gameweek}: {gw.round}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
