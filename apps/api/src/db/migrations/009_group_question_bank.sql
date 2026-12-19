-- Shared group question bank.
CREATE TABLE IF NOT EXISTS group_question_bank (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id       UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  created_by     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  prompt         TEXT NOT NULL CHECK (char_length(trim(prompt)) BETWEEN 1 AND 500),
  options        JSONB NOT NULL CHECK (jsonb_array_length(options) = 4),
  correct_option INTEGER NOT NULL CHECK (correct_option BETWEEN 0 AND 3),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_group_question_bank_group
  ON group_question_bank (group_id, created_at DESC);

ALTER TABLE group_question_bank ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF to_regprocedure('auth.uid()') IS NOT NULL THEN
    DROP POLICY IF EXISTS group_question_bank_member_read ON group_question_bank;
    CREATE POLICY group_question_bank_member_read ON group_question_bank
      FOR SELECT USING (
        EXISTS (
          SELECT 1 FROM group_members gm
          WHERE gm.group_id = group_question_bank.group_id
            AND gm.user_id = auth.uid()
        )
      );

    DROP POLICY IF EXISTS group_question_bank_owner_write ON group_question_bank;
    CREATE POLICY group_question_bank_owner_write ON group_question_bank
      FOR ALL USING (
        EXISTS (
          SELECT 1 FROM groups g
          WHERE g.id = group_question_bank.group_id
            AND g.created_by = auth.uid()
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM groups g
          WHERE g.id = group_question_bank.group_id
            AND g.created_by = auth.uid()
        )
      );
  END IF;
END $$;