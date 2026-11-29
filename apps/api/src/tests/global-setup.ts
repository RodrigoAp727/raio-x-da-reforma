import { execSync } from 'node:child_process';

/** Recria o schema do banco de teste antes da suíte. */
export default function setup(): void {
  const url = process.env.DATABASE_URL_TEST ?? 'postgresql://raiox:raiox@localhost:5433/raiox_test';
  execSync('npx prisma db push --force-reset --skip-generate', {
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'ignore',
  });
}
