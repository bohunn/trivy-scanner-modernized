FROM node:22-alpine AS base
WORKDIR /app

RUN apk add --no-cache \
    ca-certificates \
    && rm -rf /var/cache/apk/*

FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/dashboard/package.json ./packages/dashboard/
RUN npm ci --only=production && npm cache clean --force

FROM base AS build
COPY package.json package-lock.json ./
COPY packages/dashboard/package.json ./packages/dashboard/
RUN npm ci

COPY packages/dashboard/ ./packages/dashboard/
RUN npm run build:dashboard

FROM nginx:alpine AS runtime
RUN addgroup -g 1001 -S nodejs
RUN adduser -S trivy -u 1001

COPY --from=build /app/packages/dashboard/dist /usr/share/nginx/html
COPY docker/dashboard/nginx.conf /etc/nginx/nginx.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]