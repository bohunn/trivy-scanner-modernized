# Liquibase Database Migrations

This directory contains Liquibase changelogs for managing database schema changes in the Trivy Scanner application.

## Architecture

The migration system uses Liquibase with a separate init container approach for maximum security and reliability:

- **Liquibase Init Container**: Runs migrations before the application starts
- **Separate Docker Image**: `bohunn/trivy-scanner-modernized-liquibase`
- **Idempotent Migrations**: Safe to run multiple times, handles existing schemas
- **Single Source of Truth**: All schema changes (fresh installs and upgrades) managed by Liquibase

## Directory Structure

```
database/liquibase/
├── changelog-master.xml          # Master changelog orchestrating all migrations
├── liquibase.properties          # Liquibase configuration
├── changelogs/                   # Individual changelog files
│   ├── 000-initial-schema.xml    # Base schema (from init.sql)
│   ├── 001-enhanced-triage.xml   # Enhanced triage system
│   ├── 002-workload-deduplication.xml
│   ├── 003-auto-resolution-tracking.xml
│   ├── 004-remediations.xml
│   └── 005-escalations-columns.xml
└── README.md
```

## How It Works

### Fresh Installation
1. Init container starts before API pod
2. Liquibase checks `databasechangelog` table (creates if missing)
3. Runs all changelogs from 000 onwards
4. Creates complete schema
5. API pod starts with fully initialized database

### Existing Database (Upgrade)
1. Init container starts
2. Liquibase reads `databasechangelog` to see what's been run
3. Runs only new/missing migrations
4. Preconditions ensure idempotency (safe for already-applied changes)
5. API pod starts with upgraded schema

## Preconditions & Idempotency

Each changelog has preconditions that check if the migration is needed:

```xml
<preConditions onFail="MARK_RAN">
    <not>
        <tableExists tableName="remediations"/>
    </not>
</preConditions>
```

- If table already exists → Migration marked as run, skip execution
- If table doesn't exist → Run the migration
- **Perfect for environments where migrations were run manually**

## Building the Liquibase Image

```bash
# Build the Liquibase init container image
docker build -f docker/liquibase/Dockerfile -t bohunn/trivy-scanner-modernized-liquibase:latest .

# Push to registry
docker push bohunn/trivy-scanner-modernized-liquibase:latest
```

## Environment Variables

The init container requires these environment variables (provided by Kubernetes):

- `DB_URL`: PostgreSQL connection URL (from `DATABASE_URL` secret)
- `DB_USER`: Database user (default: `trivy`)
- `DB_PASSWORD`: Database password (from secret)

## Adding New Migrations

1. Create SQL file in `database/migrations/`
   ```sql
   -- 006_new_feature.sql
   ALTER TABLE scans ADD COLUMN new_field VARCHAR(255);
   ```

2. Create corresponding changelog XML in `database/liquibase/changelogs/`
   ```xml
   <changeSet id="006-new-feature" author="your-name">
       <preConditions onFail="MARK_RAN">
           <not>
               <columnExists tableName="scans" columnName="new_field"/>
           </not>
       </preConditions>
       <sqlFile path="../../migrations/006_new_feature.sql" .../>
   </changeSet>
   ```

3. Include in `changelog-master.xml`
   ```xml
   <include file="changelogs/006-new-feature.xml" .../>
   ```

4. Rebuild Liquibase image and deploy

## Kubernetes Deployment

The init container is configured in `k8s/api.yaml`:

```yaml
initContainers:
- name: liquibase-migrations
  image: bohunn/trivy-scanner-modernized-liquibase:latest
  env:
  - name: DB_URL
    valueFrom:
      secretKeyRef:
        name: trivy-app-secret
        key: DATABASE_URL
  # ... other env vars
```

## Rollback

Each changelog includes rollback SQL for emergency situations:

```bash
# Rollback last changeset
kubectl exec -it deployment/trivy-api -c liquibase-migrations -- \
  liquibase --defaults-file=/liquibase/liquibase.properties rollback-count 1
```

## Troubleshooting

### Check Migration Status

```bash
kubectl logs deployment/trivy-api -c liquibase-migrations
```

### View Applied Migrations

```bash
kubectl exec -it deployment/trivy-postgres -- \
  psql -U trivy -d trivy_scanner -c "SELECT * FROM databasechangelog ORDER BY dateexecuted DESC;"
```

### Manual Migration Run

```bash
kubectl run liquibase-manual --rm -it --restart=Never \
  --image=bohunn/trivy-scanner-modernized-liquibase:latest \
  --env="DB_URL=<your-url>" \
  --env="DB_USER=trivy" \
  --env="DB_PASSWORD=<password>" \
  -- --defaults-file=/liquibase/liquibase.properties update
```

## Security Considerations

- ✅ Separate image from application (reduced attack surface)
- ✅ Init container pattern (migrations before app starts)
- ✅ No migration tools in production pods
- ✅ Credentials from Kubernetes secrets
- ✅ Read-only file system (changelogs are immutable)

## References

- [Liquibase Documentation](https://docs.liquibase.com/)
- [Liquibase Best Practices](https://docs.liquibase.com/concepts/bestpractices.html)
- [Kubernetes Init Containers](https://kubernetes.io/docs/concepts/workloads/pods/init-containers/)
