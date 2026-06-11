import { playerScore } from "@/lib/scoring/player-score";
import { teamScore } from "@/lib/scoring/team-score";
import type { Position } from "@/lib/types";

const PLAYER_RULES: { event: string; gk: string; def: string; mid: string; fwd: string }[] = [
  { event: "1–59 min", gk: "+1", def: "+1", mid: "+1", fwd: "+1" },
  { event: "60+ min", gk: "+2", def: "+2", mid: "+2", fwd: "+2" },
  { event: "Goal", gk: "+6", def: "+6", mid: "+5", fwd: "+4" },
  { event: "Assist", gk: "+3", def: "+3", mid: "+3", fwd: "+3" },
  { event: "Clean sheet (60+)", gk: "+5", def: "+10", mid: "0", fwd: "0" },
  { event: "Per 3 saves", gk: "+1", def: "—", mid: "—", fwd: "—" },
  { event: "Penalty save", gk: "+5", def: "—", mid: "—", fwd: "—" },
  { event: "Penalty miss", gk: "−2", def: "−2", mid: "−2", fwd: "−2" },
  { event: "Tackle won (per 2)", gk: "—", def: "+1", mid: "+1", fwd: "—" },
  { event: "Interception (per 2)", gk: "—", def: "+1", mid: "+1", fwd: "—" },
  { event: "Yellow", gk: "−1", def: "−1", mid: "−1", fwd: "−1" },
  { event: "Red", gk: "−3", def: "−3", mid: "−3", fwd: "−3" },
];

const TEAM_RULES = [
  { event: "Possession", pts: "+1 per full 10% above 50% (70% → +2; 40% → −1)" },
  { event: "Clean sheet", pts: "+5" },
  { event: "Per 2 goals conceded", pts: "−1" },
  { event: "Team goal (per 2)", pts: "+1" },
  { event: "Win / Draw", pts: "+3 / +1" },
  { event: "Own goal", pts: "−2" },
  { event: "Advance knockout round", pts: "+5" },
];

const EXAMPLES = [
  {
    label: "Striker hat-trick, 90 min, captain",
    fn: () =>
      playerScore(
        {
          minutes: 90,
          goals: 3,
          assists: 0,
          cleanSheet: false,
          saves: 0,
          pensSaved: 0,
          pensMissed: 0,
          tackles: 0,
          interceptions: 0,
          yellows: 0,
          reds: 0,
        },
        "FWD" as Position,
        { isCaptain: true }
      ),
  },
  {
    label: "DEF clean sheet + goal",
    fn: () =>
      playerScore(
        {
          minutes: 90,
          goals: 1,
          assists: 0,
          cleanSheet: true,
          saves: 0,
          pensSaved: 0,
          pensMissed: 0,
          tackles: 4,
          interceptions: 0,
          yellows: 0,
          reds: 0,
        },
        "DEF" as Position
      ),
  },
  {
    label: "Team unit: win, CS, 62% poss, 2 goals",
    fn: () =>
      teamScore({
        possession: 62,
        goalsFor: 2,
        goalsAgainst: 0,
        cleanSheet: true,
        ownGoals: 0,
        result: "W",
        advanced: false,
      }),
  },
];

export default function ScoringPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="mb-2 text-3xl font-bold">Scoring</h1>
      <p className="mb-8 text-zinc-400">
        Pure, idempotent scoring engines — re-run on stat corrections.
      </p>

      <section className="mb-10">
        <h2 className="mb-4 text-xl font-semibold">Player Scoring (per match)</h2>
        <div className="glass overflow-hidden rounded-2xl">
          <table className="w-full text-sm">
            <thead className="border-b border-white/10 bg-white/5">
              <tr>
                <th className="px-4 py-3 text-left">Event</th>
                <th className="px-4 py-3 text-center">GK</th>
                <th className="px-4 py-3 text-center">DEF</th>
                <th className="px-4 py-3 text-center">MID</th>
                <th className="px-4 py-3 text-center">FWD</th>
              </tr>
            </thead>
            <tbody>
              {PLAYER_RULES.map((row) => (
                <tr key={row.event} className="border-b border-white/5">
                  <td className="px-4 py-2">{row.event}</td>
                  <td className="px-4 py-2 text-center font-mono">{row.gk}</td>
                  <td className="px-4 py-2 text-center font-mono">{row.def}</td>
                  <td className="px-4 py-2 text-center font-mono">{row.mid}</td>
                  <td className="px-4 py-2 text-center font-mono">{row.fwd}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          Captain doubles match total. Own goals hit the team unit, not the player.
        </p>
      </section>

      <section className="mb-10">
        <h2 className="mb-4 text-xl font-semibold">Team Unit Scoring (per match)</h2>
        <div className="glass overflow-hidden rounded-2xl">
          <table className="w-full text-sm">
            <thead className="border-b border-white/10 bg-white/5">
              <tr>
                <th className="px-4 py-3 text-left">Event</th>
                <th className="px-4 py-3 text-right">Pts</th>
              </tr>
            </thead>
            <tbody>
              {TEAM_RULES.map((row) => (
                <tr key={row.event} className="border-b border-white/5">
                  <td className="px-4 py-2">{row.event}</td>
                  <td className="px-4 py-2 text-right font-mono">{row.pts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-semibold">Live Examples</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {EXAMPLES.map((ex) => (
            <div key={ex.label} className="glass rounded-xl p-4">
              <p className="mb-2 text-sm text-zinc-400">{ex.label}</p>
              <p className="text-3xl font-bold text-wc-green">{ex.fn()} pts</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
