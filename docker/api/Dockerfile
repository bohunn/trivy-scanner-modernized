FROM node:22-alpine AS base
WORKDIR /app

RUN apk add --no-cache \
    curl \
    ca-certificates \
    && rm -rf /var/cache/apk/*

FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/api/package.json ./packages/api/
COPY packages/types/package.json ./packages/types/
RUN npm ci --only=production && npm cache clean --force

FROM base AS build
COPY package.json package-lock.json ./
COPY packages/api/package.json ./packages/api/
COPY packages/types/package.json ./packages/types/
RUN npm ci

COPY tsconfig.json ./
# Copy types package (needed for TypeScript compilation)
COPY packages/types/ ./packages/types/
# Copy API source
COPY packages/api/ ./packages/api/
# Build types first since API depends on it, then build API
RUN cd packages/api && npx tsc

FROM base AS runtime
RUN addgroup -g 1001 -S nodejs
RUN adduser -S trivy -u 1001

COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/packages/api/dist ./packages/api/dist
COPY packages/api/package.json ./packages/api/
COPY database/ ./database/

USER trivy

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:3001/health || exit 1

CMD ["node", "packages/api/dist/index.js"]