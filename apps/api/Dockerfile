FROM node:26-bookworm-slim AS base

# Node 25 and later no longer ship Corepack: install the pnpm version of package.json.
RUN npm install --global pnpm@11.10.0

WORKDIR /app

ENV HUSKY=0

FROM base AS dependencies

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY tooling tooling

RUN pnpm install \
  --frozen-lockfile \
  --filter api... \
  --prod \
  --ignore-scripts

FROM base AS builder

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY tooling tooling

RUN pnpm install \
  --frozen-lockfile \
  --filter api...

COPY apps/api apps/api

RUN pnpm --filter api build

FROM node:26-bookworm-slim AS runner

ENV NODE_ENV=production
ENV PORT=3000

WORKDIR /app

COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/api/package.json ./apps/api/package.json

USER node

EXPOSE 3000

CMD ["node", "apps/api/dist/main.js"]
