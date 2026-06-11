export interface MatchupPair {
  homeMemberId: string;
  awayMemberId: string | "GHOST";
}

/**
 * Circle-method round-robin H2H scheduling.
 * Fix member at index 0; rotate the rest each gameweek.
 */
export function generateH2HSchedule(
  memberIds: string[],
  gameweeks: number[]
): Map<number, MatchupPair[]> {
  const n = memberIds.length;
  if (n < 2) throw new Error("Need at least 2 members");

  const schedule = new Map<number, MatchupPair[]>();
  const fixed = memberIds[0];
  let rotatable = memberIds.slice(1);

  for (let round = 0; round < gameweeks.length; round++) {
    const gw = gameweeks[round];
    const pairs: MatchupPair[] = [];
    const order = [fixed, ...rotatable];

    if (n % 2 === 0) {
      for (let i = 0; i < n / 2; i++) {
        const home = order[i];
        const away = order[n - 1 - i];
        pairs.push({ homeMemberId: home, awayMemberId: away });
      }
    } else {
      const mid = Math.floor(n / 2);
      for (let i = 0; i < mid; i++) {
        pairs.push({
          homeMemberId: order[i],
          awayMemberId: order[n - 1 - i],
        });
      }
      pairs.push({ homeMemberId: order[mid], awayMemberId: "GHOST" });
    }

    schedule.set(gw, pairs);
    rotatable = [rotatable[rotatable.length - 1], ...rotatable.slice(0, -1)];
  }

  return schedule;
}

export function leagueGameweeks(startGameweek: number): number[] {
  const weeks: number[] = [];
  for (let gw = startGameweek; gw <= 8; gw++) weeks.push(gw);
  return weeks;
}

export function resolveGhostResult(
  memberPoints: number,
  medianPoints: number
): "win" | "loss" | "tie" {
  if (memberPoints > medianPoints) return "win";
  if (memberPoints < medianPoints) return "loss";
  return "tie";
}
