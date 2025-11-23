FROM node:22-alpine AS base
WORKDIR /app

RUN apk add --no-cache \
    curl \
    ca-certificates \
    docker-cli \
    && rm -rf /var/cache/apk/*

# Install Trivy
ARG TRIVY_VERSION=0.56.1
RUN curl -sfL https://raw.githubusercontent.com/aquasecurity/trivy/main/contrib/install.sh | sh -s -- -b /usr/local/bin v${TRIVY_VERSION}

# Install kubectl for Kubernetes authentication (legacy-style)
RUN curl -LO "https://dl.k8s.io/release/$(curl -L -s https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl" \
    && chmod +x kubectl \
    && mv kubectl /usr/local/bin/kubectl

FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/scanner/package.json ./packages/scanner/
COPY packages/types/package.json ./packages/types/
RUN npm ci --only=production && npm cache clean --force

FROM base AS build
COPY package.json package-lock.json ./
COPY packages/scanner/package.json ./packages/scanner/
COPY packages/types/package.json ./packages/types/
RUN npm ci

COPY tsconfig.json ./
# Copy types package (needed for TypeScript compilation)
COPY packages/types/ ./packages/types/
# Copy scanner source
COPY packages/scanner/src ./packages/scanner/src
COPY packages/scanner/tsconfig.json ./packages/scanner/
RUN cd packages/scanner && npx tsc --build && echo "Build completed" && ls -la dist/

FROM base AS runtime
RUN addgroup -g 1001 -S nodejs
RUN adduser -S trivy -u 1001

COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/packages/scanner/dist ./packages/scanner/dist
COPY packages/scanner/package.json ./packages/scanner/

USER trivy

EXPOSE 3002

CMD ["node", "packages/scanner/dist/index.js"]