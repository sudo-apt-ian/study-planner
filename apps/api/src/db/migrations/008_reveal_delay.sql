ALTER TABLE quiz_answers
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_quiz_answers_quiz_created
  ON quiz_answers (quiz_session_id, created_at DESC);