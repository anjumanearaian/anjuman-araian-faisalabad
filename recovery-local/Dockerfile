# AEA-BK-02 GOV-01/05/09/11. Build from a clean, reviewed checkout.
FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /site
FROM base AS build
COPY package*.json ./
COPY backend/prisma/schema.prisma backend/prisma/
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && ./node_modules/.bin/prisma migrate diff --from-empty --to-schema-datamodel backend/prisma/schema.prisma --script > /tmp/schema.sql
FROM postgres:17-bookworm AS db
COPY --from=build /tmp/schema.sql /docker-entrypoint-initdb.d/01-schema.sql
COPY recovery-local/drill.sh /opt/drill.sh
FROM base AS preview
COPY package.json ./
ENV NODE_ENV=production
COPY --from=build /site/node_modules ./node_modules
COPY --from=build /site/dist ./dist
COPY --from=build /site/backend/dist ./backend/dist
COPY backend/package.json backend/
COPY api/ ./api/
COPY recovery-local/*.mjs ./recovery-local/
USER node
CMD ["node","--experimental-strip-types","recovery-local/server.mjs"]
