#!/bin/sh
set -e

# Transform postgresql://user:pass@host:port/db to jdbc:postgresql://host:port/db
# The username and password will be passed separately
if echo "$DB_URL" | grep -q "^postgresql://"; then
  # Remove postgresql:// prefix
  URL_WITHOUT_SCHEME="${DB_URL#postgresql://}"

  # Remove username:password@ if present (we pass those separately)
  if echo "$URL_WITHOUT_SCHEME" | grep -q "@"; then
    HOST_DB_PART="${URL_WITHOUT_SCHEME#*@}"
    JDBC_URL="jdbc:postgresql://${HOST_DB_PART}"
  else
    JDBC_URL="jdbc:postgresql://${URL_WITHOUT_SCHEME}"
  fi
else
  JDBC_URL="$DB_URL"
fi

echo "Starting Liquibase migrations..."
echo "JDBC URL: $JDBC_URL"
echo "DB USER: $DB_USER"

# Run Liquibase with connection parameters passed as command-line args
exec /liquibase/docker-entrypoint.sh \
  --url="$JDBC_URL" \
  --username="$DB_USER" \
  --password="$DB_PASSWORD" \
  "$@"
