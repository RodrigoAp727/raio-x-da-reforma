import { PrismaClient } from '@prisma/client';
import { DEMO_PASSWORD, seedDemo } from '../src/seed-data';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  // Recria tudo do zero: o seed é só para demonstração.
  await prisma.office.deleteMany();
  await seedDemo(prisma);
  console.log('Dados de exemplo criados. Logins (senha ' + DEMO_PASSWORD + '):');
  console.log('  admin@exemplo.com     admin do escritório');
  console.log('  contador@exemplo.com  contador (vê 5 clientes)');
  console.log('  ana@exemplo.com       cliente: psicóloga PF');
  console.log('  clinica@exemplo.com   cliente: clínica de TEA');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
