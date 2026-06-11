import type { Position } from "../types";
import { playerScore } from "../scoring/player-score";
import { teamScore } from "../scoring/team-score";

interface RescoreContext {
  captainId?: string | null;
  viceId?: string | null;
  nationEliminated: Set<string>;
  draftLockedAt?: Date | null;
  matchKickoff: Date;
}

export function computePlayerFantasyPoints(
  stats: {
    minutes: number;
    goals: number;
    assists: number;
    clean_sheet: boolean;
    saves: number;
    pens_saved: number;
    pens_missed: number;
    tackles: number;
    interceptions: number;
    yellows: number;
    reds: number;
  },
  position: Position,
  playerId: string,
  nationId: string,
  ctx: RescoreContext
): number {
  if (ctx.draftLockedAt && ctx.matchKickoff < ctx.draftLockedAt) return 0;
  if (ctx.nationEliminated.has(nationId)) return 0;

  const isCaptain = ctx.captainId === playerId;
  return playerScore(
    {
      minutes: stats.minutes,
      goals: stats.goals,
      assists: stats.assists,
      cleanSheet: stats.clean_sheet,
      saves: stats.saves,
      pensSaved: stats.pens_saved,
      pensMissed: stats.pens_missed,
      tackles: stats.tackles,
      interceptions: stats.interceptions,
      yellows: stats.yellows,
      reds: stats.reds,
    },
    position,
    { isCaptain }
  );
}

export function computeTeamFantasyPoints(
  stats: {
    possession: number;
    goals_for: number;
    goals_against: number;
    clean_sheet: boolean;
    own_goals: number;
    result: "W" | "D" | "L" | null;
    advanced: boolean;
  },
  nationId: string,
  ctx: RescoreContext
): number {
  if (ctx.draftLockedAt && ctx.matchKickoff < ctx.draftLockedAt) return 0;
  if (ctx.nationEliminated.has(nationId)) return 0;

  return teamScore({
    possession: Number(stats.possession),
    goalsFor: stats.goals_for,
    goalsAgainst: stats.goals_against,
    cleanSheet: stats.clean_sheet,
    ownGoals: stats.own_goals,
    result: stats.result ?? "D",
    advanced: stats.advanced,
  });
}
