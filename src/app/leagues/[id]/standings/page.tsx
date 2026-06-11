import Link from "next/link";

const STANDINGS = [
  { rank: 1, team: "Team Alpha", w: 1, l: 0, t: 0, pf: 87, pa: 72 },
  { rank: 2, team: "Team Beta", w: 0, l: 1, t: 0, pf: 72, pa: 87 },
  { rank: 3, team: "Team Gamma", w: 1, l: 0, t: 0, pf: 95, pa: 68 },
  { rank: 4, team: "Team Delta", w: 0, l: 1, t: 0, pf: 68, pa: 95 },
];

export default async function StandingsPage({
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
      <h1 className="mt-2 mb-6 text-3xl font-bold">Standings</h1>

      <div className="glass overflow-hidden rounded-2xl">
        <table className="w-full text-sm">
          <thead className="border-b border-white/10 bg-white/5">
            <tr>
              <th className="px-4 py-3 text-left">#</th>
              <th className="px-4 py-3 text-left">Team</th>
              <th className="px-4 py-3 text-center">W</th>
              <th className="px-4 py-3 text-center">L</th>
              <th className="px-4 py-3 text-center">T</th>
              <th className="px-4 py-3 text-right">PF</th>
              <th className="px-4 py-3 text-right">PA</th>
            </tr>
          </thead>
          <tbody>
            {STANDINGS.map((row) => (
              <tr key={row.rank} className="border-b border-white/5">
                <td className="px-4 py-3 font-mono text-wc-gold">{row.rank}</td>
                <td className="px-4 py-3 font-medium">{row.team}</td>
                <td className="px-4 py-3 text-center">{row.w}</td>
                <td className="px-4 py-3 text-center">{row.l}</td>
                <td className="px-4 py-3 text-center">{row.t}</td>
                <td className="px-4 py-3 text-right font-mono">{row.pf}</td>
                <td className="px-4 py-3 text-right font-mono text-zinc-500">{row.pa}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
