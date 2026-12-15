-- Study Planner — Initial PostgreSQL Schema (Supabase-compatible)
-- Uses gen_random_uuid() (built-in since PostgreSQL 13)

-- Trigger helper to keep updated_at fresh on UPDATE
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (lower(email));

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2. Decks
CREATE TABLE IF NOT EXISTS decks (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  description TEXT CHECK (description IS NULL OR char_length(description) <= 500),
  color       TEXT NOT NULL DEFAULT '#1B6B52' CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_decks_user_id ON decks (user_id);

DROP TRIGGER IF EXISTS trg_decks_updated_at ON decks;
CREATE TRIGGER trg_decks_updated_at
  BEFORE UPDATE ON decks
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3. Cards (stores SM-2 scheduling state directly on the card for O(1) due queries)
CREATE TABLE IF NOT EXISTS cards (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deck_id       UUID NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
  front         TEXT NOT NULL CHECK (char_length(trim(front)) BETWEEN 1 AND 4000),
  back          TEXT NOT NULL CHECK (char_length(trim(back)) BETWEEN 1 AND 4000),
  tags          TEXT[] NOT NULL DEFAULT '{}',
  interval_days INTEGER NOT NULL DEFAULT 0 CHECK (interval_days >= 0),
  ease_factor   DOUBLE PRECISION NOT NULL DEFAULT 2.5 CHECK (ease_factor >= 1.3),
  repetitions   INTEGER NOT NULL DEFAULT 0 CHECK (repetitions >= 0),
  due_date      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Hot query: daily review queue & deck due/new/learning counts
CREATE INDEX IF NOT EXISTS idx_cards_deck_due ON cards (deck_id, due_date);
-- Tag filtering via @> or ANY
CREATE INDEX IF NOT EXISTS idx_cards_tags_gin ON cards USING GIN (tags);

DROP TRIGGER IF EXISTS trg_cards_updated_at ON cards;
CREATE TRIGGER trg_cards_updated_at
  BEFORE UPDATE ON cards
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 4. Reviews (append-only audit log of every rating — powers accuracy, streaks, heatmap)
CREATE TABLE IF NOT EXISTS reviews (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  card_id           UUID NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating            SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 4),
  previous_interval INTEGER NOT NULL CHECK (previous_interval >= 0),
  new_interval      INTEGER NOT NULL CHECK (new_interval >= 0),
  previous_ease     DOUBLE PRECISION NOT NULL CHECK (previous_ease >= 1.3),
  new_ease          DOUBLE PRECISION NOT NULL CHECK (new_ease >= 1.3),
  reviewed_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reviews_card_id ON reviews (card_id);
CREATE INDEX IF NOT EXISTS idx_reviews_user_reviewed_at ON reviews (user_id, reviewed_at DESC);

-- 5. Study Sessions (Pomodoro logs; SET NULL on deck delete preserves historical study time)
CREATE TABLE IF NOT EXISTS study_sessions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  deck_id          UUID REFERENCES decks(id) ON DELETE SET NULL,
  started_at       TIMESTAMPTZ NOT NULL,
  duration_seconds INTEGER NOT NULL CHECK (duration_seconds > 0 AND duration_seconds <= 14400),
  mode             TEXT NOT NULL DEFAULT 'focus' CHECK (mode IN ('focus', 'short_break', 'long_break')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_study_sessions_user_started_at ON study_sessions (user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_study_sessions_deck_id ON study_sessions (deck_id);
