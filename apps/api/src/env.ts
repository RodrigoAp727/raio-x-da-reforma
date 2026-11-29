const required = (name: string, fallback?: string): string => {
  const value = process.env[name] ?? fallback;
  if (!value) throw new Error(`Variável de ambiente ${name} não definida`);
  return value;
};

const isProd = process.env.NODE_ENV === 'production';

export const env = {
  isTest: process.env.NODE_ENV === 'test',
  isProd,
  port: Number(process.env.PORT ?? 3333),
  databaseUrl: required('DATABASE_URL'),
  // Em produção os segredos são obrigatórios; em desenvolvimento há um padrão.
  accessSecret: required('JWT_ACCESS_SECRET', isProd ? undefined : 'dev-access-secret'),
  refreshSecret: required('JWT_REFRESH_SECRET', isProd ? undefined : 'dev-refresh-secret'),
  /** Cookie só por HTTPS em produção; COOKIE_SECURE=false permite testar em http na rede local. */
  cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : isProd,
  corsOrigin: (process.env.CORS_ORIGIN ?? 'http://localhost:5173').split(','),
  accessTtlSeconds: 15 * 60,
  refreshTtlDays: 7,
  bcryptRounds: process.env.NODE_ENV === 'test' ? 4 : 11,
  loginRateLimit: Number(process.env.LOGIN_RATE_LIMIT ?? (process.env.NODE_ENV === 'test' ? 1000 : 10)),
};
