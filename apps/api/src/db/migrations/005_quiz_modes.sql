-- Quiz mode settings: per-question timer, shuffling, and leaderboard visibility.
ALTER TABLE quiz_sessions
  ADD COLUMN IF NOT EXISTS settings JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE quiz_templates
  ADD COLUMN IF NOT EXISTS settings JSONB NOT NULL DEFAULT '{}'::jsonb;