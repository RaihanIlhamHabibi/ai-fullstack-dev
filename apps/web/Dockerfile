# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Frontend (Next.js App Router). Build context is the repository root so the
# pnpm workspace resolves. The browser only ever talks to this app's own
# /api/backend proxy; API_URL is read at runtime from the environment.
# ---------------------------------------------------------------------------

FROM node:22-bookworm-slim AS base
ENV CI=true
RUN npm install -g pnpm@10.5.2
WORKDIR /app

# --- Install workspace deps and build the Next.js app ----------------------
FROM base AS build
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --frozen-lockfile
COPY tsconfig.base.json ./
COPY apps/api ./apps/api
COPY apps/web ./apps/web
RUN pnpm --filter @ats/api build \
  && pnpm --filter @ats/web build

# --- Runtime image ---------------------------------------------------------
FROM base AS runtime
COPY --from=build /app ./

ENV NODE_ENV=production \
    PORT=3000
EXPOSE 3000

WORKDIR /app/apps/web
CMD ["pnpm", "start"]
