import type { PlayerMatchStatsInput, Position } from "../types";

export interface Captaincy {
  isCaptain: boolean;
}

export function playerScore(
  stats: PlayerMatchStatsInput,
  position: Position,
  captaincy: Captaincy = { isCaptain: false }
): number {
  if (stats.minutes <= 0) return 0;

  let total = 0;

  total += stats.minutes >= 60 ? 2 : 1;

  const goalPoints: Record<Position, number> = { GK: 6, DEF: 6, MID: 5, FWD: 4 };
  total += stats.goals * goalPoints[position];
  total += stats.assists * 3;

  if (stats.cleanSheet && stats.minutes >= 60) {
    const csPoints: Record<Position, number> = { GK: 5, DEF: 10, MID: 0, FWD: 0 };
    total += csPoints[position];
  }

  if (position === "GK") {
    total += Math.floor(stats.saves / 3);
    total += stats.pensSaved * 5;
  }

  total += stats.pensMissed * -2;

  if (position === "DEF" || position === "MID") {
    total += Math.floor(stats.tackles / 2);
    total += Math.floor(stats.interceptions / 2);
  }

  total += stats.yellows * -1;
  total += stats.reds * -3;

  if (captaincy.isCaptain) {
    total *= 2;
  }

  return total;
}
