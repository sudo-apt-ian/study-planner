-- Enable Row-Level Security on tables added in migrations 006 and 007
ALTER TABLE quiz_ready_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
