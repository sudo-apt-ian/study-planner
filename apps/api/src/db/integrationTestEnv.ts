/**
 * Database-backed tests are opt-in. They must never run against the placeholder
 * Supabase URL in apps/api/.env, because that would try to mutate a remote project.
 */
const databaseUrl = process.env.DATABASE_URL;

export const databaseTestsEnabled =
  process.env.INTEGRATION_TEST_DB === '1' &&
  databaseUrl !== undefined &&
  !databaseUrl.includes('YOUR_PROJECT_REF') &&
  !databaseUrl.includes('your_project_ref');