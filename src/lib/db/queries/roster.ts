import { getDb } from "@/lib/db/client";

export interface RosterSlotRow {
  id: string;
  slotKind: "player" | "team";
  playerId: string | null;
  nationId: string | null;
  name: string;
  position: string;
  nationCode: string;
}

export async function getRoster(memberId: string): Promise<RosterSlotRow[]> {
  const sql = getDb();
  const rows = await sql<
    {
      id: string;
      slot_kind: "player" | "team";
      player_id: string | null;
      nation_id: string | null;
      name: string;
      position: string;
      nation_code: string;
    }[]
  >`
    SELECT
      rs.id,
      rs.slot_kind,
      rs.player_id,
      rs.nation_id,
      COALESCE(p.name, n.name) AS name,
      COALESCE(p.position, 'TEAM') AS position,
      COALESCE(pn.fifa_code, n.fifa_code) AS nation_code
    FROM roster_slots rs
    LEFT JOIN players p ON p.id = rs.player_id
    LEFT JOIN nations pn ON pn.id = p.nation_id
    LEFT JOIN nations n ON n.id = rs.nation_id
    WHERE rs.member_id = ${memberId}::uuid
    ORDER BY rs.slot_kind DESC, rs.created_at ASC
  `;

  return rows.map((row) => ({
    id: row.id,
    slotKind: row.slot_kind,
    playerId: row.player_id,
    nationId: row.nation_id,
    name: row.name,
    position: row.position,
    nationCode: row.nation_code,
  }));
}

export async function saveLineup(
  memberId: string,
  gameweek: number,
  starterIds: string[],
  captainPlayerId: string | null
): Promise<void> {
  const sql = getDb();
  const roster = await getRoster(memberId);

  const lineupRows = await sql<{ id: string }[]>`
    INSERT INTO lineups (member_id, gameweek, captain_id)
    VALUES (${memberId}::uuid, ${gameweek}, ${captainPlayerId}::uuid)
    ON CONFLICT (member_id, gameweek)
    DO UPDATE SET captain_id = EXCLUDED.captain_id
    RETURNING id
  `;

  const lineupId = lineupRows[0].id;

  await sql`DELETE FROM lineup_slots WHERE lineup_id = ${lineupId}::uuid`;

  let benchOrder = 1;
  for (const slot of roster) {
    const isStarter = starterIds.includes(slot.id);
    await sql`
      INSERT INTO lineup_slots (lineup_id, slot_kind, player_id, nation_id, is_starter, bench_order)
      VALUES (
        ${lineupId}::uuid,
        ${slot.slotKind},
        ${slot.playerId}::uuid,
        ${slot.nationId}::uuid,
        ${isStarter},
        ${isStarter ? null : benchOrder}
      )
    `;
    if (!isStarter) benchOrder += 1;
  }
}

export async function getLineup(memberId: string, gameweek: number) {
  const sql = getDb();
  const lineups = await sql<{ id: string; captain_id: string | null }[]>`
    SELECT id, captain_id FROM lineups
    WHERE member_id = ${memberId}::uuid AND gameweek = ${gameweek}
    LIMIT 1
  `;

  if (!lineups[0]) return { captainId: null, starterIds: [] as string[] };

  const slots = await sql<{ roster_slot_id: string; is_starter: boolean }[]>`
    SELECT rs.id AS roster_slot_id, ls.is_starter
    FROM lineup_slots ls
    INNER JOIN roster_slots rs ON (
      (ls.player_id IS NOT NULL AND rs.player_id = ls.player_id) OR
      (ls.nation_id IS NOT NULL AND rs.nation_id = ls.nation_id)
    )
    WHERE ls.lineup_id = ${lineups[0].id}::uuid AND rs.member_id = ${memberId}::uuid
  `;

  return {
    captainId: lineups[0].captain_id,
    starterIds: slots.filter((s) => s.is_starter).map((s) => s.roster_slot_id),
  };
}
