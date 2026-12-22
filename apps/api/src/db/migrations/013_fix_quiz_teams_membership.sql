-- A team can contain multiple members. The original unique key only allowed
-- one user per team, which made starting any team quiz with 2+ members fail.
ALTER TABLE quiz_teams
  DROP CONSTRAINT IF EXISTS quiz_teams_quiz_session_id_team_key_key;

ALTER TABLE quiz_teams
  ADD CONSTRAINT quiz_teams_session_team_user_key
  UNIQUE (quiz_session_id, team_key, user_id);