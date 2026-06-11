import type postgres from "postgres";
import type { Position } from "@/lib/types";
import { rankForNation, rankForPlayer } from "@/lib/draft/player-rankings";

export async function assignDraftRanks(
  sql: ReturnType<typeof postgres>
): Promise<{ players: number; nations: number }> {
  const players = await sql<{ id: string; name: string; position: Position }[]>`
    SELECT id, name, position FROM players
  `;

  for (const player of players) {
    const rank = rankForPlayer(player.name, player.position);
    await sql`
      UPDATE players SET position_rank = ${rank} WHERE id = ${player.id}::uuid
    `;
  }

  const nations = await sql<{ id: string; fifa_code: string }[]>`
    SELECT id, fifa_code FROM nations
  `;

  for (const nation of nations) {
    const rank = rankForNation(nation.fifa_code);
    await sql`
      UPDATE nations SET draft_rank = ${rank} WHERE id = ${nation.id}::uuid
    `;
  }

  return { players: players.length, nations: nations.length };
}
