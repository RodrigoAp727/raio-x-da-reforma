# Build a partir da raiz do monorepo: docker compose build api
FROM node:22-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace apps/api --no-audit --no-fund
COPY apps/api apps/api
RUN cd apps/api && npx prisma generate && npm run build

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/apps/api apps/api
WORKDIR /app/apps/api
ENV NODE_ENV=production PORT=3333
EXPOSE 3333
# Aplica as migrações e sobe a API (o seed roda sozinho se o banco estiver vazio).
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/server.js"]
