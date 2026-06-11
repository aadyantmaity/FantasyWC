import Link from "next/link";
import { LivePollStatus } from "@/components/live-poll-status";

export default async function MatchupPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <Link href={`/leagues/${id}`} className="text-sm text-zinc-400 hover:text-white">
        ← Back to league
      </Link>
      <h1 className="mt-2 mb-6 text-3xl font-bold">GW1 Matchup</h1>

      <div className="glass rounded-2xl p-8">
        <div className="flex items-center justify-between">
          <div className="text-center flex-1">
            <p className="text-sm text-zinc-400">You</p>
            <p className="text-4xl font-bold text-wc-green">87</p>
            <p className="text-sm text-zinc-500">Team Alpha</p>
          </div>
          <div className="px-6 text-2xl font-bold text-zinc-600">vs</div>
          <div className="text-center flex-1">
            <p className="text-sm text-zinc-400">Opponent</p>
            <p className="text-4xl font-bold">72</p>
            <p className="text-sm text-zinc-500">Team Beta</p>
          </div>
        </div>
        <p className="mt-6 text-center text-emerald-400 font-semibold">Winning by 15 pts</p>
      </div>

      <div className="mt-6 glass rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Live Scores (60s refresh)</h2>
          <LivePollStatus />
        </div>
        <div className="space-y-2 text-sm">
          {[
            { name: "Mbappé ©", pts: 14, event: "1G, 60+ min" },
            { name: "🇧🇷 Brazil", pts: 8, event: "W, 58% poss" },
            { name: "Rodri", pts: 5, event: "CS, 90 min" },
          ].map((row) => (
            <div key={row.name} className="flex justify-between rounded-lg bg-white/5 px-3 py-2">
              <span>{row.name}</span>
              <span className="text-zinc-400">{row.event}</span>
              <span className="font-mono text-wc-green">+{row.pts}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
