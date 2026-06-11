import { readFileSync } from "fs";
import { resolve } from "path";
import postgres from "postgres";

const NATIONS = [
  { code: "BRA", name: "Brazil", group: "D" },
  { code: "FRA", name: "France", group: "E" },
  { code: "ARG", name: "Argentina", group: "J" },
  { code: "ENG", name: "England", group: "C" },
  { code: "ESP", name: "Spain", group: "B" },
  { code: "GER", name: "Germany", group: "A" },
  { code: "POR", name: "Portugal", group: "F" },
  { code: "NED", name: "Netherlands", group: "G" },
  { code: "USA", name: "United States", group: "H" },
  { code: "MEX", name: "Mexico", group: "I" },
  { code: "MAR", name: "Morocco", group: "K" },
  { code: "JPN", name: "Japan", group: "L" },
];

const PLAYERS: { nation: string; name: string; position: "GK" | "DEF" | "MID" | "FWD" }[] = [
  { nation: "BRA", name: "Alisson", position: "GK" },
  { nation: "BRA", name: "Marquinhos", position: "DEF" },
  { nation: "BRA", name: "Vinícius Jr.", position: "FWD" },
  { nation: "FRA", name: "Kylian Mbappé", position: "FWD" },
  { nation: "FRA", name: "Antoine Griezmann", position: "FWD" },
  { nation: "FRA", name: "William Saliba", position: "DEF" },
  { nation: "ARG", name: "Lionel Messi", position: "FWD" },
  { nation: "ARG", name: "Emiliano Martínez", position: "GK" },
  { nation: "ARG", name: "Lautaro Martínez", position: "FWD" },
  { nation: "ENG", name: "Harry Kane", position: "FWD" },
  { nation: "ENG", name: "Jude Bellingham", position: "MID" },
  { nation: "ENG", name: "Bukayo Saka", position: "FWD" },
  { nation: "ESP", name: "Rodri", position: "MID" },
  { nation: "ESP", name: "Pedri", position: "MID" },
  { nation: "ESP", name: "Álvaro Morata", position: "FWD" },
  { nation: "GER", name: "Jamal Musiala", position: "MID" },
  { nation: "GER", name: "Florian Wirtz", position: "MID" },
  { nation: "GER", name: "Manuel Neuer", position: "GK" },
  { nation: "POR", name: "Cristiano Ronaldo", position: "FWD" },
  { nation: "POR", name: "Bruno Fernandes", position: "MID" },
  { nation: "NED", name: "Virgil van Dijk", position: "DEF" },
  { nation: "NED", name: "Memphis Depay", position: "FWD" },
  { nation: "USA", name: "Christian Pulisic", position: "FWD" },
  { nation: "MEX", name: "Hirving Lozano", position: "FWD" },
  { nation: "MAR", name: "Achraf Hakimi", position: "DEF" },
  { nation: "JPN", name: "Takefusa Kubo", position: "MID" },
];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }

  const sql = postgres(url, { prepare: false, ssl: "require", max: 1 });

  console.log("Migrating users to username-based auth…");
  await sql.unsafe(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT;
    ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
    UPDATE users
    SET username = lower(regexp_replace(split_part(email, '@', 1), '[^a-zA-Z0-9_-]', '', 'g'))
    WHERE username IS NULL AND email IS NOT NULL;
    UPDATE users
    SET username = lower(regexp_replace(display_name, '[^a-zA-Z0-9_-]', '', 'g'))
    WHERE username IS NULL OR username = '';
    UPDATE users SET username = 'user_' || substr(id::text, 1, 8)
    WHERE username IS NULL OR username = '';
    UPDATE users SET display_name = username WHERE display_name IS NULL OR display_name = '';
    CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_idx ON users (lower(username));
  `);

  const schemaPath = resolve(__dirname, "../supabase/schema.sql");
  const schema = readFileSync(schemaPath, "utf8");

  console.log("Applying schema…");
  await sql.unsafe(schema);

  console.log("Seeding nations…");
  for (const nation of NATIONS) {
    await sql`
      INSERT INTO nations (fifa_code, name, "group")
      VALUES (${nation.code}, ${nation.name}, ${nation.group})
      ON CONFLICT (fifa_code) DO UPDATE SET name = EXCLUDED.name
    `;
  }

  console.log("Seeding players…");
  for (const player of PLAYERS) {
    const nationRows = await sql<{ id: string }[]>`
      SELECT id FROM nations WHERE fifa_code = ${player.nation} LIMIT 1
    `;
    const nationId = nationRows[0]?.id;
    if (!nationId) continue;

    const existing = await sql<{ id: string }[]>`
      SELECT id FROM players WHERE name = ${player.name} AND nation_id = ${nationId}::uuid LIMIT 1
    `;
    if (!existing[0]) {
      await sql`
        INSERT INTO players (nation_id, name, position)
        VALUES (${nationId}::uuid, ${player.name}, ${player.position})
      `;
    }
  }

  const nationCount = await sql<{ count: string }[]>`SELECT COUNT(*)::text AS count FROM nations`;
  const playerCount = await sql<{ count: string }[]>`SELECT COUNT(*)::text AS count FROM players`;
  console.log(`Done. ${nationCount[0].count} nations, ${playerCount[0].count} players.`);

  await sql.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
