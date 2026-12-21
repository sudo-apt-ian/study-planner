import { spawnSync } from 'node:child_process';
import { Pool } from 'pg';
import { describe, expect, it } from 'vitest';

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDatabase)('database migrations', () => {
  it('applies migrations and enables RLS on quiz_teams', async () => {
    const migrate = spawnSync(
      process.execPath,
      ['--import', 'tsx', 'src/db/migrate.ts'],
      { cwd: process.cwd(), encoding: 'utf8' },
    );

    expect(migrate.status, migrate.stderr ?? migrate.stdout).toBe(0);
    expect(migrate.stdout).toContain('All migrations up to date.');

    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      const { rows: migrationRows } = await pool.query<{ filename: string }>(
        'SELECT filename FROM schema_migrations ORDER BY filename',
      );
      const filenames = migrationRows.map((row) => row.filename);
      expect(filenames).toContain('011_enable_rls_quiz_teams.sql');
      expect(filenames).toContain('012_user_roles.sql');

      const { rows: roleRows } = await pool.query<{
        column_name: string;
        is_nullable: string;
        column_default: string | null;
      }>(
        `SELECT column_name, is_nullable, column_default
         FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'role'`,
      );
      expect(roleRows).toHaveLength(1);
      expect(roleRows[0]?.is_nullable).toBe('NO');
      expect(roleRows[0]?.column_default).toContain('member');

      const { rows: tableRows } = await pool.query<{ relrowsecurity: boolean }>(
        `SELECT relrowsecurity
         FROM pg_class
         WHERE relname = 'quiz_teams'`,
      );
      expect(tableRows).toHaveLength(1);
      expect(tableRows[0]?.relrowsecurity).toBe(true);
    } finally {
      await pool.end();
    }
  }, 30000);
});