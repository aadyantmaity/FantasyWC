import Link from "next/link";
import { fetchMatchup } from "@/app/actions/leagues";
import { LivePollStatus } from "@/components/live-poll-status";

export default async function MatchupPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const matchup = await fetchMatchup(id, 1);

  const diff = matchup.home.points - matchup.away.points;
  const statusText =
    diff === 0
      ? "Tied"
      : diff > 0
        ? `${matchup.home.name} leads by ${diff} pts`
        : `${matchup.away.name} leads by ${Math.abs(diff)} pts`;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <Link href={`/leagues/${id}`} className="text-sm text-zinc-400 hover:text-white">
        ← Back to league
      </Link>
      <h1 className="mt-2 mb-6 text-3xl font-bold">GW{matchup.gameweek} Matchup</h1>

      <div className="glass rounded-2xl p-8">
        <div className="flex items-center justify-between">
          <div className="flex-1 text-center">
            <p className="text-sm text-zinc-400">{matchup.home.name}</p>
            <p className="text-4xl font-bold text-wc-green">{matchup.home.points}</p>
          </div>
          <div className="px-6 text-2xl font-bold text-zinc-600">vs</div>
          <div className="flex-1 text-center">
            <p className="text-sm text-zinc-400">{matchup.away.name}</p>
            <p className="text-4xl font-bold">{matchup.away.points}</p>
          </div>
        </div>
        <p className="mt-6 text-center font-semibold text-emerald-400">{statusText}</p>
      </div>

      <div className="mt-6 glass rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Live Scores (60s refresh)</h2>
          <LivePollStatus />
        </div>
        <p className="text-sm text-zinc-500">
          Scores update from Supabase once matches are live and stats are ingested.
        </p>
      </div>
    </div>
  );
}
