# syntax=docker/dockerfile:1
# Avigenx LMS Web (student portal on :3000) — build from REPO ROOT context:
#   docker build -f apps/web/Dockerfile -t avigenx-web .
#
# Optional build args (usually leave empty — the app falls back to
# same-origin /api and socket.io on the public origin):
#   NEXT_PUBLIC_API_URL, NEXT_PUBLIC_SOCKET_URL, NEXT_PUBLIC_APP_NAME,
#   NEXT_PUBLIC_INSTITUTION_NAME, NEXT_PUBLIC_RAZORPAY_KEY_ID
FROM node:22-slim AS base
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY . .
ARG NEXT_PUBLIC_API_URL=""
ARG NEXT_PUBLIC_SOCKET_URL=""
ARG NEXT_PUBLIC_APP_NAME=""
ARG NEXT_PUBLIC_INSTITUTION_NAME=""
ARG NEXT_PUBLIC_RAZORPAY_KEY_ID=""
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_SOCKET_URL=$NEXT_PUBLIC_SOCKET_URL \
    NEXT_PUBLIC_APP_NAME=$NEXT_PUBLIC_APP_NAME \
    NEXT_PUBLIC_INSTITUTION_NAME=$NEXT_PUBLIC_INSTITUTION_NAME \
    NEXT_PUBLIC_RAZORPAY_KEY_ID=$NEXT_PUBLIC_RAZORPAY_KEY_ID
RUN pnpm install --frozen-lockfile \
 && pnpm --filter @avigenx/shared build \
 && pnpm --filter @avigenx/web build

FROM node:22-slim AS runner
RUN corepack enable
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000
COPY --from=build /app /app
EXPOSE 3000
CMD ["pnpm", "--filter", "@avigenx/web", "start:student"]
