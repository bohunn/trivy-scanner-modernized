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

# Set default command to run update
# Environment variables will be provided by Kubernetes:
# - DB_URL
# - DB_USER
# - DB_PASSWORD
CMD ["--defaults-file=/liquibase/liquibase.properties", "update"]
