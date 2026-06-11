import { fetchAllWorldCupSquads } from "@/lib/adapter/espn-rosters";
import { getDb } from "@/lib/db/client";

export interface SeedSquadsResult {
  nations: number;
  players: number;
  teamsFetched: number;
}

export async function seedWorldCupSquads(): Promise<SeedSquadsResult> {
  const sql = getDb();

  await sql.unsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS nations_espn_team_id_idx
      ON nations (espn_team_id) WHERE espn_team_id IS NOT NULL;
    DO $$ BEGIN
      ALTER TABLE players ADD CONSTRAINT players_espn_player_id_unique UNIQUE (espn_player_id);
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `);

  await sql`DELETE FROM players WHERE espn_player_id IS NULL`;

  const { teams, squads } = await fetchAllWorldCupSquads({
    delayMs: 200,
    onProgress: (done, total, team) => {
      console.log(`  [${done}/${total}] ${team}`);
    },
  });

  let playerCount = 0;

  for (const team of teams) {
    const nationRows = await sql<{ id: string }[]>`
      INSERT INTO nations (fifa_code, name, "group", espn_team_id, status)
      VALUES (${team.fifaCode}, ${team.name}, ${team.group}, ${team.espnTeamId}, 'active')
      ON CONFLICT (fifa_code) DO UPDATE SET
        name = EXCLUDED.name,
        "group" = EXCLUDED."group",
        espn_team_id = EXCLUDED.espn_team_id
      RETURNING id
    `;

    const nationId = nationRows[0].id;
    const roster = squads.get(team.espnTeamId) ?? [];
    if (roster.length === 0) continue;

    const names = roster.map((p) => p.name);
    const positions = roster.map((p) => p.position);
    const espnIds = roster.map((p) => p.espnPlayerId);

    await sql`
      INSERT INTO players (nation_id, name, position, espn_player_id)
      SELECT ${nationId}::uuid, name, position, espn_id
      FROM unnest(
        ${sql.array(names)},
        ${sql.array(positions)},
        ${sql.array(espnIds)}
      ) AS t(name, position, espn_id)
      ON CONFLICT (espn_player_id) DO UPDATE SET
        nation_id = EXCLUDED.nation_id,
        name = EXCLUDED.name,
        position = EXCLUDED.position
    `;

    playerCount += roster.length;
  }

  return {
    nations: teams.length,
    players: playerCount,
    teamsFetched: teams.length,
  };
}
