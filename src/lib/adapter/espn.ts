/**
 * Defensive adapter for the public ESPN soccer API.
 * Poll interval must be exactly 60 seconds during live matches.
 */

const ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer";

export interface NormalizedPlayerStats {
  espnPlayerId: string;
  name: string;
  position: string;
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

export interface NormalizedTeamStats {
  espnTeamId: string;
  name: string;
  possession: number;
  goalsFor: number;
  goalsAgainst: number;
  cleanSheet: boolean;
  ownGoals: number;
  result: "W" | "D" | "L";
  advanced: boolean;
}

export interface NormalizedMatch {
  espnEventId: string;
  status: "scheduled" | "live" | "final";
  kickoffUtc: string;
  homeTeam: { espnId: string; name: string; score: number };
  awayTeam: { espnId: string; name: string; score: number };
  playerStats: NormalizedPlayerStats[];
  teamStats: NormalizedTeamStats[];
}

function safeNum(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function safeStr(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function extractStat(stats: Record<string, unknown>[], key: string): number {
  const entry = stats.find((s) => s.name === key || s.abbreviation === key);
  return safeNum(entry?.value ?? entry?.displayValue);
}

function mapPosition(raw: string): string {
  const upper = raw.toUpperCase();
  if (upper.includes("GOAL")) return "GK";
  if (upper.includes("DEF")) return "DEF";
  if (upper.includes("MID")) return "MID";
  if (upper.includes("FOR") || upper.includes("FWD")) return "FWD";
  return "MID";
}

function mapMatchStatus(state: string): NormalizedMatch["status"] {
  if (state === "pre") return "scheduled";
  if (state === "in") return "live";
  return "final";
}

function parsePlayerBoxscore(athlete: Record<string, unknown>): NormalizedPlayerStats | null {
  try {
    const statsArr = (athlete.stats as Record<string, unknown>[]) ?? [];
    const minutes = extractStat(statsArr, "minutes") || extractStat(statsArr, "MIN");
    const goals = extractStat(statsArr, "goals") || extractStat(statsArr, "G");
    const assists = extractStat(statsArr, "assists") || extractStat(statsArr, "A");

    const positionObj = athlete.position as Record<string, unknown> | undefined;
    return {
      espnPlayerId: safeStr(athlete.id),
      name: safeStr(athlete.displayName ?? athlete.fullName),
      position: mapPosition(
        safeStr(positionObj?.abbreviation ?? positionObj?.name)
      ),
      minutes,
      goals,
      assists,
      cleanSheet: extractStat(statsArr, "cleanSheets") > 0,
      saves: extractStat(statsArr, "saves") || extractStat(statsArr, "SV"),
      pensSaved: extractStat(statsArr, "penaltySaves"),
      pensMissed: extractStat(statsArr, "penaltyMisses"),
      tackles: extractStat(statsArr, "tackles") || extractStat(statsArr, "TCK"),
      interceptions: extractStat(statsArr, "interceptions") || extractStat(statsArr, "INT"),
      yellows: extractStat(statsArr, "yellowCards") || extractStat(statsArr, "YC"),
      reds: extractStat(statsArr, "redCards") || extractStat(statsArr, "RC"),
    };
  } catch {
    return null;
  }
}

function parseTeamStats(
  team: Record<string, unknown>,
  opponentScore: number,
  result: "W" | "D" | "L"
): NormalizedTeamStats {
  const statsArr = (team.statistics as Record<string, unknown>[]) ?? [];
  const possession =
    extractStat(statsArr, "possessionPct") ||
    extractStat(statsArr, "possession") ||
    50;
  const goalsFor = safeNum(team.score, 0);
  const ownGoals = extractStat(statsArr, "ownGoals");

  return {
    espnTeamId: safeStr(team.id),
    name: safeStr(team.displayName ?? team.name),
    possession,
    goalsFor,
    goalsAgainst: opponentScore,
    cleanSheet: opponentScore === 0 && goalsFor >= 0,
    ownGoals,
    result,
    advanced: false,
  };
}

export async function fetchScoreboard(leagueSlug = "fifa.world"): Promise<NormalizedMatch[]> {
  const url = `${ESPN_BASE}/${leagueSlug}/scoreboard`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    next: { revalidate: 0 },
  });

  if (!res.ok) {
    throw new Error(`ESPN scoreboard failed: ${res.status}`);
  }

  const data = (await res.json()) as Record<string, unknown>;
  const events = (data.events as Record<string, unknown>[]) ?? [];

  return events.map(parseEvent).filter((m): m is NormalizedMatch => m !== null);
}

export async function fetchEventSummary(
  eventId: string,
  leagueSlug = "fifa.world"
): Promise<NormalizedMatch | null> {
  const url = `${ESPN_BASE}/${leagueSlug}/summary?event=${eventId}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    next: { revalidate: 0 },
  });

  if (!res.ok) return null;

  const data = (await res.json()) as Record<string, unknown>;
  const header = data.header as Record<string, unknown> | undefined;
  if (!header) return null;

  return parseEvent(header);
}

function parseEvent(event: Record<string, unknown>): NormalizedMatch | null {
  try {
    const competitions = (event.competitions as Record<string, unknown>[]) ?? [];
    const comp = competitions[0];
    if (!comp) return null;

    const competitors = (comp.competitors as Record<string, unknown>[]) ?? [];
    const home = competitors.find((c) => c.homeAway === "home");
    const away = competitors.find((c) => c.homeAway === "away");
    if (!home || !away) return null;

    const homeScore = safeNum(home.score);
    const awayScore = safeNum(away.score);
    const statusObj = comp.status as Record<string, unknown> | undefined;
    const typeObj = statusObj?.type as Record<string, unknown> | undefined;
    const state = safeStr(typeObj?.state, "post");

    let homeResult: "W" | "D" | "L" = "D";
    if (homeScore > awayScore) homeResult = "W";
    else if (homeScore < awayScore) homeResult = "L";

    const playerStats: NormalizedPlayerStats[] = [];
    const boxscore = event.boxscore as Record<string, unknown> | undefined;
    const players = (boxscore?.players as Record<string, unknown>[]) ?? [];

    for (const teamBox of players) {
      const statistics = (teamBox.statistics as Record<string, unknown>[]) ?? [];
      for (const statGroup of statistics) {
        const athletes = (statGroup.athletes as Record<string, unknown>[]) ?? [];
        for (const entry of athletes) {
          const athlete = entry.athlete as Record<string, unknown>;
          if (!athlete) continue;
          const parsed = parsePlayerBoxscore({ ...athlete, stats: entry.stats });
          if (parsed) playerStats.push(parsed);
        }
      }
    }

    const homeTeamData = home.team as Record<string, unknown> | undefined;
    const awayTeamData = away.team as Record<string, unknown> | undefined;

    const teamStats: NormalizedTeamStats[] = [
      parseTeamStats(
        { ...home, id: homeTeamData?.id, displayName: homeTeamData?.displayName, score: homeScore },
        awayScore,
        homeResult
      ),
      parseTeamStats(
        { ...away, id: awayTeamData?.id, displayName: awayTeamData?.displayName, score: awayScore },
        homeScore,
        homeResult === "W" ? "L" : homeResult === "L" ? "W" : "D"
      ),
    ];

    const dateStr = safeStr(comp.date ?? event.date);

    return {
      espnEventId: safeStr(event.id),
      status: mapMatchStatus(state),
      kickoffUtc: dateStr,
      homeTeam: {
        espnId: safeStr(homeTeamData?.id),
        name: safeStr(homeTeamData?.displayName),
        score: homeScore,
      },
      awayTeam: {
        espnId: safeStr(awayTeamData?.id),
        name: safeStr(awayTeamData?.displayName),
        score: awayScore,
      },
      playerStats,
      teamStats,
    };
  } catch {
    return null;
  }
}

export function hasLiveMatches(matches: NormalizedMatch[]): boolean {
  return matches.some((m) => m.status === "live");
}
