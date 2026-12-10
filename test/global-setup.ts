import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { config } from 'dotenv';
import { Client } from 'pg';

const PROJECT_ROOT = resolve(__dirname, '..');

function parseDatabaseName(connectionString: string): string {
  const name = new URL(connectionString).pathname.replace(/^\//, '');

  if (!/^[a-z0-9_]+_test$/.test(name)) {
    throw new Error(
      `E2E chỉ được chạy trên database có tên kết thúc bằng "_test", nhưng nhận được "${name}"`,
    );
  }

  return name;
}

async function ensureDatabaseExists(connectionString: string): Promise<void> {
  const name = parseDatabaseName(connectionString);
  const adminUrl = new URL(connectionString);
  adminUrl.pathname = '/postgres';
  adminUrl.search = '';

  const client = new Client({ connectionString: adminUrl.toString() });
  await client.connect();

  try {
    const found = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [name],
    );
    if (found.rowCount === 0) {
      await client.query(`CREATE DATABASE "${name}"`);
    }
  } finally {
    await client.end();
  }
}

export default async function globalSetup(): Promise<void> {
  config({
    path: resolve(PROJECT_ROOT, '.env.test'),
    override: true,
    quiet: true,
  });

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('Thiếu DATABASE_URL trong .env.test');
  }

  await ensureDatabaseExists(connectionString);

  if (process.env.SKIP_DB_MIGRATE !== '1') {
    execSync('pnpm exec prisma migrate deploy', {
      cwd: PROJECT_ROOT,
      stdio: 'inherit',
      env: process.env,
    });
  }
}
