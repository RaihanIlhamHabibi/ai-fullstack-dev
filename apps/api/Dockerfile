# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Backend (Hono + Drizzle + PostgreSQL). Runs the TypeScript sources
# directly with `tsx`, matching the local dev workflow.
# Build context is the repository root so the pnpm workspace resolves.
# ---------------------------------------------------------------------------

FROM node:22-bookworm-slim AS base
ENV CI=true
RUN npm install -g pnpm@10.5.2
WORKDIR /app

# --- Install workspace dependencies ----------------------------------------
FROM base AS deps
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --frozen-lockfile

# --- Runtime image ---------------------------------------------------------
FROM base AS runtime
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/api/node_modules ./apps/api/node_modules

# Workspace descriptors + backend sources + dataset used by the seed script.
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json tsconfig.base.json ./
COPY apps/api ./apps/api
COPY dataset ./dataset

ENV NODE_ENV=production \
    PORT=8787 \
    RESUME_STORAGE_PROVIDER=local \
    RESUME_STORAGE_PATH=/app/data/resumes
VOLUME ["/app/data/resumes"]
EXPOSE 8787

WORKDIR /app/apps/api
# Seed the two example jobs (idempotent) on first boot, then start the API.
CMD ["sh", "-c", "pnpm seed && pnpm start"]
