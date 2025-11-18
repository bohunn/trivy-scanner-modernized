#!/bin/sh
set -e

# Set default API URL if not provided
: ${API_URL:=http://trivy-api:3001}

echo "Configuring nginx with API_URL: ${API_URL}"

# Write config to /tmp (writable by non-root user)
envsubst '${API_URL}' < /etc/nginx/nginx.conf.template > /tmp/nginx.conf

# Verify the configuration
if ! nginx -t -c /tmp/nginx.conf; then
    echo "ERROR: nginx configuration test failed!"
    exit 1
fi

echo "nginx configuration validated successfully"

# Start nginx with custom config location
exec nginx -c /tmp/nginx.conf -g 'daemon off;'
