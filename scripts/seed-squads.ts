import postgres from "postgres";
import { assignDraftRanks } from "../src/lib/ingestion/assign-ranks";
import { seedWorldCupSquads } from "../src/lib/ingestion/seed-squads";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }

  console.log("Fetching all 2026 World Cup squads from ESPN…");
  const result = await seedWorldCupSquads();
  console.log(
    `Done. ${result.nations} nations, ${result.players} players in the draft pool.`
  );

  const sql = postgres(url, { prepare: false, ssl: "require", max: 1 });

  console.log("Assigning draft ranks…");
  const ranks = await assignDraftRanks(sql);
  console.log(`Ranked ${ranks.players} players and ${ranks.nations} nations.`);

  const breakdown = await sql<
    { fifa_code: string; name: string; count: string }[]
  >`
    SELECT n.fifa_code, n.name, COUNT(p.id)::text AS count
    FROM nations n
    LEFT JOIN players p ON p.nation_id = n.id
    GROUP BY n.id, n.fifa_code, n.name
    ORDER BY n.name
  `;
  await sql.end();

  console.log("\nSquad sizes:");
  for (const row of breakdown) {
    console.log(`  ${row.fifa_code.padEnd(4)} ${row.name.padEnd(24)} ${row.count} players`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
