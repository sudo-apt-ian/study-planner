-- 012_user_roles.sql
-- Add the first-class user role used by the admin dashboard.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'member';

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS users_role_check;

ALTER TABLE users
  ADD CONSTRAINT users_role_check CHECK (role IN ('member', 'admin'));

CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);