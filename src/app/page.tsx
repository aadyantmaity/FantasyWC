import Link from "next/link";
import { Calendar, Shield, Swords, Users, Zap } from "lucide-react";
import { GAMEWEEKS } from "@/lib/types";

const features = [
  {
    icon: Users,
    title: "Private Leagues",
    desc: "5–8 managers, snake draft, exclusive ownership.",
  },
  {
    icon: Swords,
    title: "Weekly H2H",
    desc: "Circle-method round-robin pairings every gameweek.",
  },
  {
    icon: Shield,
    title: "Players + Teams",
    desc: "Draft 19 players and 3 national team units (D/ST-style).",
  },
  {
    icon: Zap,
    title: "Live Scoring",
    desc: "ESPN data polled every 60s during live matches.",
  },
];

export default function HomePage() {
  return (
    <div>
      <section className="relative overflow-hidden px-4 py-20 text-center">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(0,166,81,0.15),transparent_60%)]" />
        <div className="relative mx-auto max-w-3xl">
          <p className="mb-3 text-sm font-medium uppercase tracking-widest text-wc-green">
            FIFA World Cup 2026
          </p>
          <h1 className="mb-4 text-4xl font-bold tracking-tight sm:text-5xl">
            Draft. Compete. Win.
          </h1>
          <p className="mb-8 text-lg text-zinc-400">
            Snake-draft fantasy for the 2026 World Cup. 48 nations, 8 scoring rounds,
            weekly head-to-head matchups in private leagues.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              href="/leagues"
              className="rounded-xl bg-wc-green px-6 py-3 font-semibold text-black transition hover:bg-emerald-400"
            >
              Create a League
            </Link>
            <Link
              href="/rules"
              className="rounded-xl border border-white/20 px-6 py-3 font-semibold transition hover:bg-white/10"
            >
              Read the Rules
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="glass rounded-2xl p-5">
              <Icon className="mb-3 h-6 w-6 text-wc-green" />
              <h3 className="mb-1 font-semibold">{title}</h3>
              <p className="text-sm text-zinc-400">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12">
        <div className="mb-6 flex items-center gap-2">
          <Calendar className="h-5 w-5 text-wc-gold" />
          <h2 className="text-xl font-bold">Gameweek Schedule</h2>
        </div>
        <div className="glass overflow-hidden rounded-2xl">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 bg-white/5">
              <tr>
                <th className="px-4 py-3 font-medium">GW</th>
                <th className="px-4 py-3 font-medium">Round</th>
                <th className="px-4 py-3 font-medium">Dates</th>
                <th className="px-4 py-3 font-medium hidden sm:table-cell">Teams</th>
                <th className="px-4 py-3 font-medium hidden md:table-cell">Note</th>
              </tr>
            </thead>
            <tbody>
              {GAMEWEEKS.map((gw) => (
                <tr key={gw.gameweek} className="border-b border-white/5 hover:bg-white/5">
                  <td className="px-4 py-3 font-mono text-wc-gold">{gw.gameweek}</td>
                  <td className="px-4 py-3">{gw.round}</td>
                  <td className="px-4 py-3 text-zinc-400">{gw.dates}</td>
                  <td className="px-4 py-3 hidden sm:table-cell">{gw.teams}</td>
                  <td className="px-4 py-3 text-zinc-500 hidden md:table-cell">{gw.note ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
