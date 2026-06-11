-- World Cup Fantasy schema
-- Run in Supabase SQL editor

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE nations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  fifa_code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  "group" TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'eliminated')),
  espn_team_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE players (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nation_id UUID NOT NULL REFERENCES nations(id),
  name TEXT NOT NULL,
  position TEXT NOT NULL CHECK (position IN ('GK', 'DEF', 'MID', 'FWD')),
  espn_player_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE leagues (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  invite_code TEXT UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(6), 'hex'),
  scoring_mode TEXT NOT NULL DEFAULT 'h2h',
  playoff_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  draft_status TEXT NOT NULL DEFAULT 'pending' CHECK (draft_status IN ('pending', 'live', 'complete')),
  draft_at TIMESTAMPTZ,
  start_gameweek INT NOT NULL DEFAULT 1 CHECK (start_gameweek IN (1, 2)),
  commissioner_id UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE league_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  league_id UUID NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id),
  team_name TEXT NOT NULL,
  draft_slot INT,
  wins INT NOT NULL DEFAULT 0,
  losses INT NOT NULL DEFAULT 0,
  ties INT NOT NULL DEFAULT 0,
  points_for INT NOT NULL DEFAULT 0,
  points_against INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (league_id, user_id)
);

CREATE TABLE matches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  gameweek INT NOT NULL CHECK (gameweek BETWEEN 1 AND 8),
  round TEXT NOT NULL,
  home_nation_id UUID NOT NULL REFERENCES nations(id),
  away_nation_id UUID NOT NULL REFERENCES nations(id),
  kickoff_utc TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'final')),
  espn_event_id TEXT UNIQUE,
  home_score INT,
  away_score INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE player_match_stats (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES players(id),
  minutes INT NOT NULL DEFAULT 0,
  goals INT NOT NULL DEFAULT 0,
  assists INT NOT NULL DEFAULT 0,
  clean_sheet BOOLEAN NOT NULL DEFAULT FALSE,
  saves INT NOT NULL DEFAULT 0,
  pens_saved INT NOT NULL DEFAULT 0,
  pens_missed INT NOT NULL DEFAULT 0,
  tackles INT NOT NULL DEFAULT 0,
  interceptions INT NOT NULL DEFAULT 0,
  yellows INT NOT NULL DEFAULT 0,
  reds INT NOT NULL DEFAULT 0,
  fantasy_points INT NOT NULL DEFAULT 0,
  corrected_at TIMESTAMPTZ,
  UNIQUE (match_id, player_id)
);

CREATE TABLE team_match_stats (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  nation_id UUID NOT NULL REFERENCES nations(id),
  possession NUMERIC(5,2) NOT NULL DEFAULT 50,
  goals_for INT NOT NULL DEFAULT 0,
  goals_against INT NOT NULL DEFAULT 0,
  clean_sheet BOOLEAN NOT NULL DEFAULT FALSE,
  own_goals INT NOT NULL DEFAULT 0,
  result TEXT CHECK (result IN ('W', 'D', 'L')),
  advanced BOOLEAN NOT NULL DEFAULT FALSE,
  fantasy_points INT NOT NULL DEFAULT 0,
  corrected_at TIMESTAMPTZ,
  UNIQUE (match_id, nation_id)
);

CREATE TABLE draft_picks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  league_id UUID NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
  pick_number INT NOT NULL,
  round INT NOT NULL,
  member_id UUID NOT NULL REFERENCES league_members(id),
  slot_kind TEXT NOT NULL CHECK (slot_kind IN ('player', 'team')),
  player_id UUID REFERENCES players(id),
  nation_id UUID REFERENCES nations(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (league_id, pick_number)
);

CREATE TABLE roster_slots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  member_id UUID NOT NULL REFERENCES league_members(id) ON DELETE CASCADE,
  slot_kind TEXT NOT NULL CHECK (slot_kind IN ('player', 'team')),
  player_id UUID REFERENCES players(id),
  nation_id UUID REFERENCES nations(id),
  acquired_via TEXT NOT NULL DEFAULT 'draft' CHECK (acquired_via IN ('draft', 'waiver', 'trade')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE lineups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  member_id UUID NOT NULL REFERENCES league_members(id) ON DELETE CASCADE,
  gameweek INT NOT NULL CHECK (gameweek BETWEEN 1 AND 8),
  captain_id UUID REFERENCES players(id),
  vice_id UUID REFERENCES players(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (member_id, gameweek)
);

CREATE TABLE lineup_slots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  lineup_id UUID NOT NULL REFERENCES lineups(id) ON DELETE CASCADE,
  slot_kind TEXT NOT NULL CHECK (slot_kind IN ('player', 'team')),
  player_id UUID REFERENCES players(id),
  nation_id UUID REFERENCES nations(id),
  is_starter BOOLEAN NOT NULL DEFAULT FALSE,
  bench_order INT,
  locked_at TIMESTAMPTZ
);

CREATE TABLE gameweek_scores (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  member_id UUID NOT NULL REFERENCES league_members(id) ON DELETE CASCADE,
  gameweek INT NOT NULL CHECK (gameweek BETWEEN 1 AND 8),
  points INT NOT NULL DEFAULT 0,
  UNIQUE (member_id, gameweek)
);

CREATE TABLE matchups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  league_id UUID NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
  gameweek INT NOT NULL CHECK (gameweek BETWEEN 1 AND 8),
  home_member_id UUID NOT NULL REFERENCES league_members(id),
  away_member_id TEXT NOT NULL,
  home_points INT,
  away_points INT,
  result TEXT CHECK (result IN ('home', 'away', 'tie')),
  is_playoff BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (league_id, gameweek, home_member_id)
);

CREATE TABLE transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  league_id UUID NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('waiver', 'trade', 'drop')),
  payload JSONB NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_matches_gameweek ON matches(gameweek);
CREATE INDEX idx_matches_kickoff ON matches(kickoff_utc);
CREATE INDEX idx_player_stats_match ON player_match_stats(match_id);
CREATE INDEX idx_team_stats_match ON team_match_stats(match_id);
CREATE INDEX idx_draft_picks_league ON draft_picks(league_id);
CREATE INDEX idx_lineups_member_gw ON lineups(member_id, gameweek);
CREATE INDEX idx_matchups_league_gw ON matchups(league_id, gameweek);

-- Enable Realtime for draft + scores
ALTER PUBLICATION supabase_realtime ADD TABLE draft_picks;
ALTER PUBLICATION supabase_realtime ADD TABLE gameweek_scores;
ALTER PUBLICATION supabase_realtime ADD TABLE player_match_stats;
ALTER PUBLICATION supabase_realtime ADD TABLE team_match_stats;
