import { readFileSync } from "fs";
import { resolve } from "path";
import postgres from "postgres";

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
    ALTER TABLE leagues ADD COLUMN IF NOT EXISTS draft_started_at TIMESTAMPTZ;
    ALTER TABLE leagues ADD COLUMN IF NOT EXISTS pick_deadline_at TIMESTAMPTZ;
    DO $$ BEGIN
      ALTER TABLE leagues ADD COLUMN pick_timer_seconds INT NOT NULL DEFAULT 90;
    EXCEPTION WHEN duplicate_column THEN NULL;
    END $$;
    ALTER TABLE players ADD COLUMN IF NOT EXISTS position_rank INT;
    ALTER TABLE nations ADD COLUMN IF NOT EXISTS draft_rank INT;
    CREATE TABLE IF NOT EXISTS draft_presence (
      league_id UUID NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
      member_id UUID NOT NULL REFERENCES league_members(id) ON DELETE CASCADE,
      last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (league_id, member_id)
    );
    CREATE INDEX IF NOT EXISTS idx_draft_presence_league ON draft_presence(league_id);
  `);

  const schemaPath = resolve(__dirname, "../supabase/schema.sql");
  const schema = readFileSync(schemaPath, "utf8");

  console.log("Applying schema…");
  await sql.unsafe(schema);

  const nationCount = await sql<{ count: string }[]>`SELECT COUNT(*)::text AS count FROM nations`;
  const playerCount = await sql<{ count: string }[]>`SELECT COUNT(*)::text AS count FROM players`;
  console.log(`Schema ready. ${nationCount[0].count} nations, ${playerCount[0].count} players.`);
  console.log("Run npm run db:seed-squads to load all World Cup squads from ESPN.");

  await sql.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
