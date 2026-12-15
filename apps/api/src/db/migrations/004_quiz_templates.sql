-- Host-authored questions and reusable quiz templates.
ALTER TABLE quiz_questions
  ADD COLUMN IF NOT EXISTS source_type TEXT NOT NULL DEFAULT 'card'
  CHECK (source_type IN ('card', 'custom'));

CREATE TABLE IF NOT EXISTS quiz_templates (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  questions  JSONB NOT NULL CHECK (jsonb_typeof(questions) = 'array'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quiz_templates_creator
  ON quiz_templates (created_by, created_at DESC);

ALTER TABLE quiz_templates ENABLE ROW LEVEL SECURITY;