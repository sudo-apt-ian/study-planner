-- Persist the authoritative team composition chosen when a team quiz starts.
CREATE TABLE IF NOT EXISTS quiz_teams (
  quiz_session_id UUID NOT NULL REFERENCES quiz_sessions(id) ON DELETE CASCADE,
  team_key        TEXT NOT NULL,
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (quiz_session_id, user_id),
  UNIQUE (quiz_session_id, team_key)
);

CREATE INDEX IF NOT EXISTS idx_quiz_teams_session
  ON quiz_teams (quiz_session_id, team_key);