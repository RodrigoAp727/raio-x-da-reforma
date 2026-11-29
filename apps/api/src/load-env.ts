// Em desenvolvimento lê apps/api/.env; no Docker as variáveis já vêm do compose.
try {
  process.loadEnvFile('.env');
} catch {
  // sem arquivo .env: segue com o ambiente atual
}
