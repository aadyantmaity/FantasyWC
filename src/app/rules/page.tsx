import { GAMEWEEKS, LINEUP_RULES, SQUAD_LIMITS } from "@/lib/types";

export default function RulesPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 prose prose-invert prose-zinc max-w-none">
      <h1 className="text-3xl font-bold not-prose mb-2">Rules & Spec</h1>
      <p className="text-zinc-400 not-prose mb-8">
        Draft-based fantasy for the 2026 World Cup. Snake draft, weekly H2H, private leagues of 5–8 managers.
      </p>

      <section className="glass rounded-2xl p-6 mb-6 not-prose">
        <h2 className="text-xl font-semibold mb-3">Core Decisions</h2>
        <ul className="space-y-2 text-sm text-zinc-300">
          <li><strong>Ownership:</strong> Snake draft — each player/team owned by one manager.</li>
          <li><strong>Roster mix:</strong> {SQUAD_LIMITS.totalPlayers} individual players + {SQUAD_LIMITS.team} national team units.</li>
          <li><strong>Standings:</strong> Weekly head-to-head matchups.</li>
        </ul>
      </section>

      <section className="glass rounded-2xl p-6 mb-6 not-prose">
        <h2 className="text-xl font-semibold mb-3">Squad & Lineup</h2>
        <ul className="space-y-2 text-sm text-zinc-300">
          <li>Squad: {SQUAD_LIMITS.gk} GK, {SQUAD_LIMITS.def} DEF, {SQUAD_LIMITS.mid} MID, {SQUAD_LIMITS.fwd} FWD + {SQUAD_LIMITS.team} teams = {SQUAD_LIMITS.total} total</li>
          <li>Starting XI: {LINEUP_RULES.gk.min} GK, {LINEUP_RULES.def.min}–{LINEUP_RULES.def.max} DEF, {LINEUP_RULES.mid.min}–{LINEUP_RULES.mid.max} MID, {LINEUP_RULES.fwd.min}–{LINEUP_RULES.fwd.max} FWD + {LINEUP_RULES.team.min} team unit</li>
          <li>Captain (player only) scores 2×. No auto-substitution.</li>
          <li>Per-match lock at kickoff.</li>
        </ul>
      </section>

      <section className="glass rounded-2xl p-6 mb-6 not-prose">
        <h2 className="text-xl font-semibold mb-3">Gameweeks</h2>
        <ul className="space-y-1 text-sm text-zinc-400">
          {GAMEWEEKS.map((gw) => (
            <li key={gw.gameweek}>
              GW{gw.gameweek}: {gw.round} ({gw.dates}){gw.note ? ` — ${gw.note}` : ""}
            </li>
          ))}
        </ul>
      </section>

      <section className="glass rounded-2xl p-6 mb-6 not-prose">
        <h2 className="text-xl font-semibold mb-3">Draft & Start</h2>
        <ul className="space-y-2 text-sm text-zinc-300">
          <li>Draft during GW1 or GW2. Start GW = GW in progress when draft completes.</li>
          <li>Prospective scoring: only matches after draft lock count.</li>
          <li>After GW3, eliminated nations score 0. Waiver window opens GW3→GW4.</li>
        </ul>
      </section>

      <section className="glass rounded-2xl p-6 not-prose">
        <h2 className="text-xl font-semibold mb-3">H2H Scheduling</h2>
        <ul className="space-y-2 text-sm text-zinc-300">
          <li>Circle-method round-robin over league span (start GW → 8).</li>
          <li>Odd leagues (5, 7): bye manager plays league median (GHOST).</li>
          <li>Tiebreakers: record → total points → H2H → points against → coin flip.</li>
        </ul>
      </section>
    </div>
  );
}
