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

# Create non-root user and set up writable directories for OpenShift compatibility
RUN addgroup -g 1001 -S nginx && \
    adduser -S -u 1001 -G nginx nginx && \
    mkdir -p /tmp/client_temp /tmp/proxy_temp_path /tmp/fastcgi_temp \
             /tmp/uwsgi_temp /tmp/scgi_temp /var/cache/nginx && \
    chown -R 1001:1001 /tmp/client_temp /tmp/proxy_temp_path /tmp/fastcgi_temp \
                       /tmp/uwsgi_temp /tmp/scgi_temp /var/cache/nginx \
                       /usr/share/nginx/html /var/log/nginx && \
    chmod -R 755 /tmp/client_temp /tmp/proxy_temp_path /tmp/fastcgi_temp \
                  /tmp/uwsgi_temp /tmp/scgi_temp /var/cache/nginx

COPY --from=build /app/packages/dashboard/dist /usr/share/nginx/html
COPY docker/dashboard/nginx.conf /etc/nginx/nginx.conf

# Fix permissions after copying
RUN chown -R 1001:1001 /usr/share/nginx/html

# Switch to non-root user
USER 1001

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]