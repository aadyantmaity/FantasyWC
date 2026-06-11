export type Position = "GK" | "DEF" | "MID" | "FWD";
export type SlotKind = "player" | "team";
export type NationStatus = "active" | "eliminated";
export type MatchResult = "W" | "D" | "L";
export type DraftStatus = "pending" | "live" | "complete";
export type MatchupResult = "home" | "away" | "tie" | null;

export interface PlayerMatchStatsInput {
  minutes: number;
  goals: number;
  assists: number;
  cleanSheet: boolean;
  saves: number;
  pensSaved: number;
  pensMissed: number;
  tackles: number;
  interceptions: number;
  yellows: number;
  reds: number;
}

export interface TeamMatchStatsInput {
  possession: number;
  goalsFor: number;
  goalsAgainst: number;
  cleanSheet: boolean;
  ownGoals: number;
  result: MatchResult;
  advanced: boolean;
}

export interface GameweekInfo {
  gameweek: number;
  round: string;
  dates: string;
  teams: number;
  note?: string;
}

export const GAMEWEEKS: GameweekInfo[] = [
  { gameweek: 1, round: "Group MD1", dates: "Jun 11–17", teams: 48, note: "draft window open" },
  { gameweek: 2, round: "Group MD2", dates: "Jun 18–23", teams: 48, note: "latest draft / start" },
  { gameweek: 3, round: "Group MD3", dates: "Jun 24–27", teams: 48, note: "16 teams eliminated after" },
  { gameweek: 4, round: "Round of 32", dates: "Jun 28–Jul 3", teams: 32, note: "waiver window opens" },
  { gameweek: 5, round: "Round of 16", dates: "Jul 4–7", teams: 16 },
  { gameweek: 6, round: "Quarterfinals", dates: "Jul 9, 11", teams: 8 },
  { gameweek: 7, round: "Semifinals", dates: "Jul 14, 15", teams: 4 },
  { gameweek: 8, round: "Final + 3rd", dates: "Jul 18, 19", teams: 4 },
];

export const MIN_LEAGUE_MEMBERS = 5;
export const MAX_LEAGUE_MEMBERS = 8;

export const SQUAD_LIMITS = {
  gk: 2,
  def: 6,
  mid: 6,
  fwd: 5,
  team: 3,
  totalPlayers: 19,
  total: 22,
} as const;

export const LINEUP_RULES = {
  gk: { min: 1, max: 1 },
  def: { min: 3, max: 5 },
  mid: { min: 2, max: 5 },
  fwd: { min: 1, max: 3 },
  team: { min: 1, max: 1 },
  starters: 12,
} as const;
