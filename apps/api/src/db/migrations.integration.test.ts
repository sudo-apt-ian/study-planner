import { spawnSync } from 'node:child_process';
import { Pool } from 'pg';
import { describe, expect, it } from 'vitest';

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDatabase)('database migrations', () => {
  it('applies migrations and enables RLS on quiz_teams', async () => {
    const migrate = spawnSync(
      'npx',
      ['tsx', 'src/db/migrate.ts'],
      { cwd: process.cwd(), encoding: 'utf8' },
    );

    expect(migrate.status).toBe(0);
    expect(migrate.stdout).toContain('All migrations up to date.');

    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      const { rows: migrationRows } = await pool.query<{ filename: string }>(
        'SELECT filename FROM schema_migrations ORDER BY filename',
      );
      const filenames = migrationRows.map((row) => row.filename);
      expect(filenames).toContain('011_enable_rls_quiz_teams.sql');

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
  });
});