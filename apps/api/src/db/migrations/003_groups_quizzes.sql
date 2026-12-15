-- Group study: groups, memberships, quiz sessions, quiz questions, answers.
-- The Express backend connects as the postgres role (BYPASSRLS) and enforces
-- membership/scoping in SQL. RLS still protects the Supabase Data API.

CREATE TABLE IF NOT EXISTS groups (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  invite_code TEXT NOT NULL UNIQUE CHECK (char_length(invite_code) = 8),
  created_by  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_groups_created_by ON groups (created_by);

CREATE TABLE IF NOT EXISTS group_members (
  group_id  UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role      TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (group_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_group_members_user ON group_members (user_id);

CREATE TABLE IF NOT EXISTS quiz_sessions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id         UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  created_by       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  deck_id          UUID REFERENCES decks(id) ON DELETE SET NULL,
  title            TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 120),
  question_count   INTEGER NOT NULL CHECK (question_count BETWEEN 1 AND 20),
  status           TEXT NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby', 'active', 'finished')),
  current_question INTEGER NOT NULL DEFAULT 0 CHECK (current_question >= 0),
  started_at       TIMESTAMPTZ,
  finished_at      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quiz_sessions_group ON quiz_sessions (group_id);

CREATE TABLE IF NOT EXISTS quiz_questions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_session_id UUID NOT NULL REFERENCES quiz_sessions(id) ON DELETE CASCADE,
  question_index  INTEGER NOT NULL CHECK (question_index >= 0),
  prompt          TEXT NOT NULL,
  correct_answer  TEXT NOT NULL,
  options         TEXT[] NOT NULL CHECK (array_length(options, 1) = 4),
  correct_option  INTEGER NOT NULL CHECK (correct_option BETWEEN 0 AND 3),
  card_id         UUID REFERENCES cards(id) ON DELETE SET NULL,
  opens_at        TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (quiz_session_id, question_index)
);

CREATE INDEX IF NOT EXISTS idx_quiz_questions_session ON quiz_questions (quiz_session_id);

CREATE TABLE IF NOT EXISTS quiz_answers (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_session_id  UUID NOT NULL REFERENCES quiz_sessions(id) ON DELETE CASCADE,
  question_id      UUID NOT NULL REFERENCES quiz_questions(id) ON DELETE CASCADE,
  user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  selected_option  INTEGER NOT NULL CHECK (selected_option BETWEEN 0 AND 3),
  is_correct       BOOLEAN NOT NULL,
  response_time_ms INTEGER NOT NULL CHECK (response_time_ms >= 0),
  points           INTEGER NOT NULL CHECK (points >= 0),
  answered_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (question_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_quiz_answers_session ON quiz_answers (quiz_session_id);
CREATE INDEX IF NOT EXISTS idx_quiz_answers_user ON quiz_answers (user_id);

ALTER TABLE groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_answers ENABLE ROW LEVEL SECURITY;