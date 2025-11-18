#!/bin/sh
set -e

# Set default API URL if not provided
: ${API_URL:=http://trivy-api:3001}

echo "Configuring nginx with API_URL: ${API_URL}"

# Substitute environment variables in nginx config
# We need to escape $ signs that are nginx variables, not env vars
envsubst '${API_URL}' < /etc/nginx/nginx.conf.template > /etc/nginx/nginx.conf

# Verify the configuration
if ! nginx -t; then
    echo "ERROR: nginx configuration test failed!"
    exit 1
fi

echo "nginx configuration validated successfully"

# Start nginx
exec nginx -g 'daemon off;'
