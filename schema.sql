-- Chess 3D - schema.sql | Rodar em: npx 【entity-wrangler¦canonical_name=Wrangler】 d1 execute chess3d-db --file=./schema.sql
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  email TEXT UNIQUE,
  password_hash TEXT,
  avatar_url TEXT,
  elo INTEGER NOT NULL DEFAULT 1200,
  games_played INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  draws INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  best_elo INTEGER NOT NULL DEFAULT 1200,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_users_elo ON users(elo DESC);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);

CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  white_id TEXT,
  black_id TEXT,
  white_name TEXT NOT NULL,
  black_name TEXT NOT NULL,
  time_control TEXT NOT NULL DEFAULT '5+0',
  mode TEXT NOT NULL DEFAULT 'online',
  status TEXT NOT NULL DEFAULT 'waiting',
  result TEXT,
  result_reason TEXT,
  fen TEXT NOT NULL,
  pgn TEXT NOT NULL DEFAULT '',
  move_count INTEGER NOT NULL DEFAULT 0,
  white_time_ms INTEGER NOT NULL DEFAULT 300000,
  black_time_ms INTEGER NOT NULL DEFAULT 300000,
  increment_ms INTEGER NOT NULL DEFAULT 0,
  started_at INTEGER,
  finished_at INTEGER,
  replay_key TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_games_status ON games(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_games_white ON games(white_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_games_black ON games(black_id, created_at DESC);

CREATE TABLE IF NOT EXISTS moves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  ply INTEGER NOT NULL,
  uci TEXT NOT NULL,
  san TEXT NOT NULL,
  fen_after TEXT NOT NULL,
  time_spent_ms INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_moves_game ON moves(game_id, ply);

CREATE TABLE IF NOT EXISTS leaderboard_cache (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  payload TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Matchmaking rápida por faixa de ELO
CREATE TABLE IF NOT EXISTS queue (
  user_id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  elo INTEGER NOT NULL,
  time_control TEXT NOT NULL,
  enqueued_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_queue_tc_elo ON queue(time_control, elo);
