import Link from "next/link";
import { fetchStandings } from "@/app/actions/leagues";

export default async function StandingsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const standings = await fetchStandings(id);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <Link href={`/leagues/${id}`} className="text-sm text-zinc-400 hover:text-white">
        ← Back to league
      </Link>
      <h1 className="mt-2 mb-6 text-3xl font-bold">Standings</h1>

      {standings.length === 0 ? (
        <p className="text-zinc-400">No managers in this league yet.</p>
      ) : (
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
              {standings.map((row) => (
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
      )}
    </div>
  );
}
