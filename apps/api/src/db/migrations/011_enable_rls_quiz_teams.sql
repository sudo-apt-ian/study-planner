-- Enable RLS on the persisted team table so Supabase's Data API cannot read
-- team membership directly. The Express API connects with a role that bypasses
-- RLS and enforces membership in its own queries.
ALTER TABLE quiz_teams ENABLE ROW LEVEL SECURITY;