-- Lobby readiness and lightweight presence timestamps.
ALTER TABLE group_members
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS quiz_ready_states (
  quiz_id  UUID NOT NULL REFERENCES quiz_sessions(id) ON DELETE CASCADE,
  user_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ready_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (quiz_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_quiz_ready_states_quiz
  ON quiz_ready_states (quiz_id);