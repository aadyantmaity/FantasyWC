import { getDb } from "@/lib/db/client";
import { SQUAD_LIMITS, type Position } from "@/lib/types";
import { getDraftedAssetIds } from "@/lib/db/queries/draft";

const POSITION_LIMITS: Record<Position, number> = {
  GK: SQUAD_LIMITS.gk,
  DEF: SQUAD_LIMITS.def,
  MID: SQUAD_LIMITS.mid,
  FWD: SQUAD_LIMITS.fwd,
};

export async function pickBestAvailable(
  leagueId: string,
  memberId: string
): Promise<{ id: string; kind: "player" | "team" } | null> {
  const sql = getDb();

  const posCounts = await sql<{ position: string; count: string }[]>`
    SELECT p.position, COUNT(*)::text AS count
    FROM roster_slots rs
    INNER JOIN players p ON p.id = rs.player_id
    WHERE rs.member_id = ${memberId}::uuid
    GROUP BY p.position
  `;

  const teamCountRows = await sql<{ count: string }[]>`
    SELECT COUNT(*)::text AS count
    FROM roster_slots
    WHERE member_id = ${memberId}::uuid AND slot_kind = 'team'
  `;

  const playerCount = posCounts.reduce((sum, r) => sum + Number(r.count), 0);
  const teamCount = Number(teamCountRows[0]?.count ?? 0);

  const need = (pos: Position) =>
    POSITION_LIMITS[pos] - Number(posCounts.find((c) => c.position === pos)?.count ?? 0);

  const drafted = await getDraftedAssetIds(leagueId);

  const rankedPlayers =
    drafted.playerIds.length > 0
      ? await sql<
          { id: string; position: Position; position_rank: number | null }[]
        >`
          SELECT p.id, p.position, p.position_rank
          FROM players p
          INNER JOIN nations n ON n.id = p.nation_id
          WHERE n.status = 'active'
            AND NOT (p.id = ANY(${drafted.playerIds}::uuid[]))
          ORDER BY p.position_rank NULLS LAST, p.name ASC
        `
      : await sql<
          { id: string; position: Position; position_rank: number | null }[]
        >`
          SELECT p.id, p.position, p.position_rank
          FROM players p
          INNER JOIN nations n ON n.id = p.nation_id
          WHERE n.status = 'active'
          ORDER BY p.position_rank NULLS LAST, p.name ASC
        `;

  const rankedNations =
    drafted.nationIds.length > 0
      ? await sql<{ id: string; draft_rank: number | null }[]>`
          SELECT id, draft_rank
          FROM nations
          WHERE status = 'active'
            AND NOT (id = ANY(${drafted.nationIds}::uuid[]))
          ORDER BY draft_rank NULLS LAST, name ASC
        `
      : await sql<{ id: string; draft_rank: number | null }[]>`
          SELECT id, draft_rank
          FROM nations
          WHERE status = 'active'
          ORDER BY draft_rank NULLS LAST, name ASC
        `;

  if (playerCount < SQUAD_LIMITS.totalPlayers && rankedPlayers.length > 0) {
    const positions: Position[] = ["GK", "DEF", "MID", "FWD"];
    const deficits = positions
      .map((pos) => ({ pos, deficit: need(pos) }))
      .filter((x) => x.deficit > 0)
      .sort((a, b) => b.deficit - a.deficit);

    const byRank = (a: { position_rank: number | null }, b: { position_rank: number | null }) =>
      (a.position_rank ?? 9999) - (b.position_rank ?? 9999);

    for (const { pos } of deficits) {
      const pool = rankedPlayers.filter((p) => p.position === pos).sort(byRank);
      if (pool[0]) return { id: pool[0].id, kind: "player" };
    }

    const best = [...rankedPlayers].sort(byRank)[0];
    if (best) return { id: best.id, kind: "player" };
  }

  if (teamCount < SQUAD_LIMITS.team && rankedNations.length > 0) {
    const bestTeam = [...rankedNations].sort(
      (a, b) => (a.draft_rank ?? 9999) - (b.draft_rank ?? 9999)
    )[0];
    return { id: bestTeam.id, kind: "team" };
  }

  const fallbackPlayer = [...rankedPlayers].sort(
    (a, b) => (a.position_rank ?? 9999) - (b.position_rank ?? 9999)
  )[0];
  if (fallbackPlayer) return { id: fallbackPlayer.id, kind: "player" };
  const fallbackTeam = [...rankedNations].sort(
    (a, b) => (a.draft_rank ?? 9999) - (b.draft_rank ?? 9999)
  )[0];
  if (fallbackTeam) return { id: fallbackTeam.id, kind: "team" };

  return null;
}
