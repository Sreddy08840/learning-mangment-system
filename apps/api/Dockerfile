# syntax=docker/dockerfile:1
# Avigenx LMS API — build from REPO ROOT context:
#   docker build -f apps/api/Dockerfile -t avigenx-api .
FROM node:22-slim AS base
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile \
 && pnpm --filter @avigenx/shared build \
 && pnpm --filter @avigenx/api build \
 && pnpm prisma:generate

FROM node:22-slim AS runner
RUN corepack enable
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app /app
EXPOSE 4000
CMD ["node", "apps/api/dist/server.js"]
