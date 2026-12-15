-- Enable Row-Level Security on all public tables so Supabase's Data API
-- cannot read or mutate rows anonymously. The Express backend connects via
-- the postgres role (BYPASSRLS) and enforces user scoping in SQL queries.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE decks ENABLE ROW LEVEL SECURITY;
ALTER TABLE cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE study_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE schema_migrations ENABLE ROW LEVEL SECURITY;
