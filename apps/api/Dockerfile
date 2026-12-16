FROM node:26-bookworm-slim AS base

# Node 25 and later no longer ship Corepack: install the pnpm version of package.json.
RUN npm install --global pnpm@11.10.0

WORKDIR /app

ENV HUSKY=0

FROM base AS dependencies

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY packages/ingestion-contract/package.json packages/ingestion-contract/package.json
COPY packages/simulation/package.json packages/simulation/package.json
COPY tooling tooling
COPY patches patches

RUN pnpm install \
  --frozen-lockfile \
  --filter api... \
  --prod \
  --ignore-scripts

FROM base AS builder

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY packages/ingestion-contract/package.json packages/ingestion-contract/package.json
COPY packages/simulation/package.json packages/simulation/package.json
COPY tooling tooling
COPY patches patches

RUN pnpm install \
  --frozen-lockfile \
  --filter api...

COPY packages packages
COPY apps/api apps/api

# Builds the API and the workspace packages it depends on, in order.
RUN pnpm --filter "api..." build

FROM node:26-bookworm-slim AS runner

ENV NODE_ENV=production
ENV PORT=3000

WORKDIR /app

COPY --from=dependencies /app/node_modules ./node_modules
# pnpm links workspace packages next to the app that depends on them.
COPY --from=dependencies /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder /app/apps/api/drizzle ./apps/api/drizzle
COPY --from=builder /app/packages/ingestion-contract/package.json ./packages/ingestion-contract/package.json
COPY --from=builder /app/packages/ingestion-contract/dist ./packages/ingestion-contract/dist
COPY --from=builder /app/packages/simulation/package.json ./packages/simulation/package.json
COPY --from=builder /app/packages/simulation/dist ./packages/simulation/dist

USER node

EXPOSE 3000

# Applies the migrations, then replaces the shell with the API so that it receives SIGTERM directly.
# Render's free plan has no pre-deploy command: they run when the container starts.
CMD ["sh", "-c", "node apps/api/dist/shared/infrastructure/database/migrate.js && exec node apps/api/dist/main.js"]
