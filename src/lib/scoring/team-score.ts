import type { TeamMatchStatsInput } from "../types";

export function teamScore(stats: TeamMatchStatsInput): number {
  let total = 0;

  const possessionDelta = stats.possession - 50;
  if (possessionDelta >= 0) {
    total += Math.floor(possessionDelta / 10);
  } else {
    total += Math.ceil(possessionDelta / 10);
  }

  if (stats.cleanSheet) total += 5;
  total += Math.floor(stats.goalsAgainst / 2) * -1;
  total += Math.floor(stats.goalsFor / 2);
  total += stats.result === "W" ? 3 : stats.result === "D" ? 1 : 0;
  total += stats.ownGoals * -2;
  if (stats.advanced) total += 5;

  return total;
}
