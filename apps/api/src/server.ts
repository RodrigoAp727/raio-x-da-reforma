import './load-env';
import { createApp } from './app';
import { prisma } from './db';
import { env } from './env';
import { seedDemo } from './seed-data';

async function main(): Promise<void> {
  // No docker compose, popula o banco com os dados de exemplo na primeira subida.
  if (process.env.SEED_ON_START === 'true' && (await prisma.office.count()) === 0) {
    console.log('Banco vazio: criando dados de exemplo...');
    await seedDemo(prisma);
  }
  createApp().listen(env.port, () => {
    console.log(`API do Raio-X da Reforma em http://localhost:${env.port}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
