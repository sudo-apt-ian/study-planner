import 'dotenv/config';
import { query, closePool } from '../db/pool.js';
import { hashPassword } from '../lib/auth.js';

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || email?.split('@')[0] || 'Admin';

  if (!email || !password) {
    console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD before running this script.');
    process.exitCode = 1;
    return;
  }

  const passwordHash = await hashPassword(password);
  const { rows } = await query<{ id: string; email: string; name: string; role: string }>(
    `INSERT INTO users (email, name, password_hash, role)
     VALUES ($1, $2, $3, 'admin')
     ON CONFLICT (email) DO UPDATE
       SET name = EXCLUDED.name,
           password_hash = EXCLUDED.password_hash,
           role = 'admin'
     RETURNING id, email, name, role`,
    [email, name, passwordHash],
  );

  const admin = rows[0];
  if (!admin) {
    throw new Error('Admin account was not created');
  }
  console.log(`Admin ready: ${admin.email} (${admin.role})`);
}

main()
  .catch((err) => {
    console.error('Failed to create admin:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });