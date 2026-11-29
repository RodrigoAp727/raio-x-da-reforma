import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Os testes de API usam o mesmo banco de teste: um arquivo por vez.
    fileParallelism: false,
    setupFiles: ['src/tests/setup-env.ts'],
    globalSetup: ['src/tests/global-setup.ts'],
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
