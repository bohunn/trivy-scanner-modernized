FROM node:22-alpine AS base
WORKDIR /app

RUN apk add --no-cache \
    ca-certificates \
    && rm -rf /var/cache/apk/*

FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/dashboard/package.json ./packages/dashboard/
COPY packages/types/package.json ./packages/types/
RUN npm ci --only=production && npm cache clean --force

FROM base AS build
COPY package.json package-lock.json ./
COPY packages/dashboard/package.json ./packages/dashboard/
COPY packages/types/package.json ./packages/types/
RUN npm ci

COPY tsconfig.json ./
# Copy types package (needed for TypeScript compilation)
COPY packages/types/ ./packages/types/
# Copy dashboard source
COPY packages/dashboard/ ./packages/dashboard/
RUN cd packages/dashboard && npm run build

FROM nginx:alpine AS runtime

# Create non-root user and set up writable directories for OpenShift compatibility
RUN adduser -S -u 1001 -G nginx nginxuser && \
    mkdir -p /tmp/client_temp /tmp/proxy_temp_path /tmp/fastcgi_temp \
             /tmp/uwsgi_temp /tmp/scgi_temp \
             /var/cache/nginx/client_temp /var/cache/nginx/proxy_temp \
             /var/cache/nginx/fastcgi_temp /var/cache/nginx/uwsgi_temp \
             /var/cache/nginx/scgi_temp && \
    chown -R 1001:nginx /tmp/client_temp /tmp/proxy_temp_path /tmp/fastcgi_temp \
                        /tmp/uwsgi_temp /tmp/scgi_temp \
                        /var/cache/nginx /var/log/nginx /usr/share/nginx/html && \
    chmod -R 755 /tmp/client_temp /tmp/proxy_temp_path /tmp/fastcgi_temp \
                  /tmp/uwsgi_temp /tmp/scgi_temp /var/cache/nginx

COPY --from=build /app/packages/dashboard/dist /usr/share/nginx/html
COPY docker/dashboard/nginx.conf /etc/nginx/nginx.conf.template
COPY docker/dashboard/entrypoint.sh /entrypoint.sh

# Fix permissions after copying and disable problematic entrypoint scripts
RUN chown -R 1001:nginx /usr/share/nginx/html && \
    rm -f /docker-entrypoint.d/10-listen-on-ipv6-by-default.sh && \
    rm -f /docker-entrypoint.d/20-envsubst-on-templates.sh && \
    chmod +x /entrypoint.sh && \
    chown 1001:nginx /etc/nginx/nginx.conf.template

# Switch to non-root user
USER 1001

EXPOSE 8080

# Set default API URL (can be overridden at runtime)
ENV API_URL=http://trivy-api:3001

ENTRYPOINT ["/entrypoint.sh"]