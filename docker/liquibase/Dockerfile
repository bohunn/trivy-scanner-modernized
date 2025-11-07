# Liquibase Init Container for Trivy Scanner
# This container runs database migrations before the application starts

FROM liquibase/liquibase:4.33-alpine

# Set working directory
WORKDIR /liquibase

# Copy changelog files
COPY database/liquibase/ /liquibase/
COPY database/migrations/ /liquibase/migrations/
COPY docker/postgres/init.sql /liquibase/init.sql

# Copy PostgreSQL JDBC driver (already included in liquibase image)
# The liquibase/liquibase image already has postgresql driver

# Copy entrypoint script to handle URL transformation
COPY docker/liquibase/entrypoint.sh /liquibase/entrypoint.sh

# Set entrypoint
ENTRYPOINT ["/liquibase/entrypoint.sh"]

# Set default command to run update
# Environment variables will be provided by Kubernetes:
# - DB_URL (postgresql:// format, will be transformed to jdbc:postgresql://)
# - DB_USER
# - DB_PASSWORD
# Note: We don't use --defaults-file because it doesn't support env var substitution
# The entrypoint script will pass the URL, user, and password as command-line args
CMD ["--changelog-file=changelog-master.xml", "--log-level=INFO", "update"]
