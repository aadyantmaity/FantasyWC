/**
 * Fetch World Cup squads from the public ESPN soccer API.
 */

const ESPN_SITE = "https://site.api.espn.com/apis/site/v2/sports/soccer/fifa.world";
const ESPN_STANDINGS = "https://site.api.espn.com/apis/v2/sports/soccer/fifa.world/standings";

export interface EspnTeam {
  espnTeamId: string;
  fifaCode: string;
  name: string;
  group: string | null;
}

export interface EspnRosterPlayer {
  espnPlayerId: string;
  name: string;
  position: "GK" | "DEF" | "MID" | "FWD";
}

function safeStr(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function mapPosition(abbreviation: string, name: string): EspnRosterPlayer["position"] {
  const abbr = abbreviation.toUpperCase();
  if (abbr === "G" || name.toLowerCase().includes("goal")) return "GK";
  if (abbr === "D" || name.toLowerCase().includes("def")) return "DEF";
  if (abbr === "F" || name.toLowerCase().includes("for")) return "FWD";
  return "MID";
}

async function fetchJson(url: string): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`ESPN request failed (${res.status}): ${url}`);
  }
  return (await res.json()) as Record<string, unknown>;
}

export async function fetchWorldCupTeams(): Promise<EspnTeam[]> {
  const data = await fetchJson(`${ESPN_SITE}/teams?limit=100`);
  const sports = (data.sports as Record<string, unknown>[]) ?? [];
  const leagues = (sports[0]?.leagues as Record<string, unknown>[]) ?? [];
  const teamEntries = (leagues[0]?.teams as Record<string, unknown>[]) ?? [];

  const groupByTeamId = await fetchGroupMap();

  return teamEntries.map((entry) => {
    const team = entry.team as Record<string, unknown>;
    const espnTeamId = safeStr(team?.id);
    return {
      espnTeamId,
      fifaCode: safeStr(team?.abbreviation),
      name: safeStr(team?.displayName ?? team?.name),
      group: groupByTeamId.get(espnTeamId) ?? null,
    };
  });
}

async function fetchGroupMap(): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  try {
    const data = await fetchJson(ESPN_STANDINGS);
    const children = (data.children as Record<string, unknown>[]) ?? [];
    for (const group of children) {
      const groupName = safeStr(group.name);
      const letter = groupName.replace(/^Group\s+/i, "").trim() || null;
      const standings = group.standings as Record<string, unknown> | undefined;
      const entries = (standings?.entries as Record<string, unknown>[]) ?? [];
      for (const entry of entries) {
        const team = entry.team as Record<string, unknown> | undefined;
        const teamId = safeStr(team?.id);
        if (teamId && letter) map.set(teamId, letter);
      }
    }
  } catch {
    // Groups are optional — squads still load without them
  }
  return map;
}

export async function fetchTeamRoster(espnTeamId: string): Promise<EspnRosterPlayer[]> {
  const data = await fetchJson(`${ESPN_SITE}/teams/${espnTeamId}/roster`);
  const athletes = (data.athletes as Record<string, unknown>[]) ?? [];

  return athletes
    .map((athlete) => {
      const positionObj = athlete.position as Record<string, unknown> | undefined;
      const abbreviation = safeStr(positionObj?.abbreviation);
      const positionName = safeStr(positionObj?.name);
      return {
        espnPlayerId: safeStr(athlete.id),
        name: safeStr(athlete.displayName ?? athlete.fullName),
        position: mapPosition(abbreviation, positionName),
      };
    })
    .filter((p) => p.espnPlayerId && p.name);
}

export async function fetchAllWorldCupSquads(options?: {
  delayMs?: number;
  onProgress?: (done: number, total: number, team: string) => void;
}): Promise<{ teams: EspnTeam[]; squads: Map<string, EspnRosterPlayer[]> }> {
  const delayMs = options?.delayMs ?? 250;
  const teams = await fetchWorldCupTeams();
  const squads = new Map<string, EspnRosterPlayer[]>();

  for (let i = 0; i < teams.length; i++) {
    const team = teams[i];
    options?.onProgress?.(i + 1, teams.length, team.name);
    const roster = await fetchTeamRoster(team.espnTeamId);
    squads.set(team.espnTeamId, roster);
    if (i < teams.length - 1 && delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }

  return { teams, squads };
}
