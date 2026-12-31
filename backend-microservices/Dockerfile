FROM node:22-alpine AS builder
WORKDIR /app

# Prisma detects the OpenSSL ABI while generating its native query engines.
# Alpine images do not include OpenSSL by default, which makes Prisma fall
# back to the obsolete 1.1 ABI and fail at runtime on current Alpine releases.
RUN apk add --no-cache openssl python3 make g++

COPY package*.json .npmrc nx.json tsconfig*.json ./
RUN npm ci --no-audit --no-fund

COPY libs ./libs
COPY apps ./apps
COPY scripts/seed.ts ./scripts/seed.ts

RUN npm run prisma:generate:all

ARG SERVICE_NAME=all
ENV NX_DAEMON=false
RUN if [ "$SERVICE_NAME" = all ]; then npm run build:all -- --parallel=2; \
    else npx nx build "$SERVICE_NAME"; fi

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

# The generated Prisma engines need the same OpenSSL ABI at runtime.
RUN apk add --no-cache openssl

ARG SERVICE_NAME
ENV SERVICE_NAME=${SERVICE_NAME}

COPY --from=builder /app/package*.json /app/.npmrc ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist

COPY scripts/migrate.cjs ./scripts/migrate.cjs
COPY infra ./infra
COPY scripts/register-built.cjs ./scripts/register-built.cjs

CMD ["sh", "-c", "exec node -r ./scripts/register-built.cjs dist/apps/${SERVICE_NAME}/apps/${SERVICE_NAME}/src/main.js"]
