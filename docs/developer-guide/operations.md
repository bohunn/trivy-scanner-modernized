# Operations Guide

This guide covers day-to-day operations, monitoring, maintenance, and troubleshooting for Trivy Scanner.

## Health Monitoring

### API Health Check

```bash
# Check API health
curl http://localhost:3001/health

# Expected response
{"status":"ok"}
```

### Service Status

**Kubernetes:**
```bash
# Check all pods
kubectl get pods -n trivy-scanner

# Check pod details
kubectl describe pod -n trivy-scanner <pod-name>

# Check recent events
kubectl get events -n trivy-scanner --sort-by='.lastTimestamp'
```

**Docker Compose:**
```bash
# Check service status
docker-compose ps

# Check resource usage
docker stats
```

### Database Health

```bash
# Check PostgreSQL connectivity
kubectl exec -n trivy-scanner deploy/trivy-api -- \
  psql $DATABASE_URL -c "SELECT 1"

# Check database size
kubectl exec -n trivy-scanner deploy/trivy-postgres -- \
  psql -U trivy -d trivy_scanner -c "\l+"
```

## Logging

### Log Levels

| Level | Description |
|-------|-------------|
| error | Errors only |
| warn | Warnings and errors |
| info | General operations (recommended) |
| debug | Detailed debugging |

Set via environment variable:
```bash
LOG_LEVEL=info
```

### Viewing Logs

**Kubernetes:**
```bash
# API logs
kubectl logs -n trivy-scanner -l app=trivy-api -f

# Scanner logs
kubectl logs -n trivy-scanner -l app=trivy-scanner -f

# All logs
kubectl logs -n trivy-scanner -l app=trivy-scanner --all-containers -f
```

**Docker Compose:**
```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f trivy-api
```

### Log Format

Logs are JSON formatted:
```json
{
  "level": "info",
  "message": "Scan completed",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "namespace": "production",
  "duration": 120
}
```

### Log Aggregation

For production, consider:
- ELK Stack (Elasticsearch, Logstash, Kibana)
- Loki + Grafana
- CloudWatch Logs (AWS)
- Stackdriver (GCP)

## Database Maintenance

### Backup

**Manual backup:**
```bash
# Kubernetes
kubectl exec -n trivy-scanner deploy/trivy-postgres -- \
  pg_dump -U trivy trivy_scanner > backup_$(date +%Y%m%d).sql

# Docker Compose
docker-compose exec trivy-postgres \
  pg_dump -U trivy trivy_scanner > backup_$(date +%Y%m%d).sql
```

**Automated backup (CronJob):**
```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: postgres-backup
  namespace: trivy-scanner
spec:
  schedule: "0 2 * * *"  # Daily at 2 AM
  jobTemplate:
    spec:
      template:
        spec:
          containers:
          - name: backup
            image: postgres:15-alpine
            command:
            - /bin/sh
            - -c
            - |
              pg_dump -h trivy-postgres -U trivy trivy_scanner | \
              gzip > /backup/trivy_$(date +%Y%m%d).sql.gz
            volumeMounts:
            - name: backup
              mountPath: /backup
          volumes:
          - name: backup
            persistentVolumeClaim:
              claimName: backup-pvc
          restartPolicy: OnFailure
```

### Restore

```bash
# Restore from backup
psql -h localhost -U trivy trivy_scanner < backup.sql

# Or with compressed backup
gunzip -c backup.sql.gz | psql -h localhost -U trivy trivy_scanner
```

### Database Cleanup

**Remove old scan data:**
```sql
-- Delete scans older than 90 days
DELETE FROM scans WHERE started_at < NOW() - INTERVAL '90 days';

-- Delete orphaned workloads
DELETE FROM workloads w
WHERE NOT EXISTS (
  SELECT 1 FROM scans s WHERE s.id = w.scan_id
);
```

**Vacuum and analyze:**
```sql
-- Reclaim space and update statistics
VACUUM ANALYZE;

-- Full vacuum (requires exclusive lock)
VACUUM FULL;
```

### Database Sizing

Monitor database growth:
```sql
-- Table sizes
SELECT
  schemaname,
  tablename,
  pg_size_pretty(pg_total_relation_size(schemaname || '.' || tablename)) AS size
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname || '.' || tablename) DESC;

-- Total database size
SELECT pg_size_pretty(pg_database_size('trivy_scanner'));
```

## Scaling

### Horizontal Scaling

**API Service:**
```yaml
# Increase replicas
spec:
  replicas: 3
```

With load balancer:
```yaml
apiVersion: v1
kind: Service
metadata:
  name: trivy-api
spec:
  type: LoadBalancer  # or ClusterIP with Ingress
  selector:
    app: trivy-api
  ports:
  - port: 3001
```

**Dashboard:**
```yaml
spec:
  replicas: 2
```

**Scanner:**
- Scanner should typically run as single instance
- Multiple instances may cause duplicate scans

### Vertical Scaling

Adjust resource limits:
```yaml
resources:
  requests:
    memory: "512Mi"
    cpu: "250m"
  limits:
    memory: "2Gi"
    cpu: "1000m"
```

### Database Scaling

**Connection pooling (PgBouncer):**
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: pgbouncer
spec:
  template:
    spec:
      containers:
      - name: pgbouncer
        image: pgbouncer/pgbouncer
        env:
        - name: DATABASE_URL
          value: postgresql://trivy:pass@trivy-postgres:5432/trivy_scanner
        - name: POOL_MODE
          value: transaction
        - name: MAX_CLIENT_CONN
          value: "100"
```

## Upgrades

### Rolling Updates

**Kubernetes:**
```bash
# Update image tag
kubectl set image deployment/trivy-api \
  api=your-registry/trivy-scanner-api:v2.0.0 \
  -n trivy-scanner

# Watch rollout
kubectl rollout status deployment/trivy-api -n trivy-scanner

# Rollback if needed
kubectl rollout undo deployment/trivy-api -n trivy-scanner
```

### Database Migrations

Before upgrading API:
1. Backup database
2. Apply migrations
3. Deploy new API version

```bash
# Apply migrations
kubectl exec -n trivy-scanner deploy/trivy-api -- \
  npm run migrate

# Or manually
psql -h localhost -U trivy -d trivy_scanner \
  -f database/migrations/005_new_feature.sql
```

### Version Compatibility

| API Version | Database Schema | Scanner Version |
|-------------|-----------------|-----------------|
| 1.0.x | v1 | 1.0.x |
| 1.1.x | v2 | 1.0.x - 1.1.x |
| 2.0.x | v3 | 2.0.x |

## Disaster Recovery

### Recovery Procedures

**Complete Cluster Failure:**

1. Provision new cluster
2. Deploy PostgreSQL
3. Restore database from backup
4. Deploy API, Dashboard, Scanner
5. Verify connectivity

**Database Corruption:**

1. Stop API and Scanner
2. Restore from last known good backup
3. Restart services
4. Trigger full scan to update data

**Single Service Failure:**

```bash
# Restart failed service
kubectl rollout restart deployment/<service> -n trivy-scanner

# Check new pod status
kubectl get pods -n trivy-scanner -w
```

### Recovery Time Objectives

| Scenario | RTO | RPO |
|----------|-----|-----|
| Pod restart | < 5 min | 0 |
| Node failure | < 15 min | 0 |
| AZ failure | < 30 min | < 1 hour |
| Region failure | < 4 hours | < 24 hours |

## Security Operations

### Secret Rotation

**Database password:**
```bash
# 1. Create new secret
kubectl create secret generic trivy-postgres-secret-new \
  --from-literal=POSTGRES_PASSWORD=new_password

# 2. Update deployments to use new secret
# 3. Verify connectivity
# 4. Delete old secret
kubectl delete secret trivy-postgres-secret
```

**Registry credentials:**
```bash
# Update registry auth secret
kubectl create secret generic trivy-registry-auth \
  --from-file=credentials=/path/to/new/credentials \
  --dry-run=client -o yaml | kubectl apply -f -

# Restart scanner to pick up new credentials
kubectl rollout restart deployment/trivy-scanner -n trivy-scanner
```

### Audit Logging

Enable audit logging for compliance:

```yaml
# API configuration
LOG_AUDIT=true
```

Audit log format:
```json
{
  "type": "audit",
  "action": "vulnerability.status_update",
  "user": "alice",
  "resource_id": 123,
  "old_value": "open",
  "new_value": "resolved",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

## Troubleshooting

### Common Issues

**API not responding:**
```bash
# Check pod status
kubectl get pods -n trivy-scanner -l app=trivy-api

# Check logs for errors
kubectl logs -n trivy-scanner -l app=trivy-api --tail=100

# Check database connectivity
kubectl exec -n trivy-scanner deploy/trivy-api -- \
  psql $DATABASE_URL -c "SELECT 1"
```

**Scanner not finding vulnerabilities:**
```bash
# Check scanner logs
kubectl logs -n trivy-scanner -l app=trivy-scanner --tail=100

# Verify Trivy database is updated
kubectl exec -n trivy-scanner deploy/trivy-scanner -- \
  trivy image --download-db-only

# Test manual scan
kubectl exec -n trivy-scanner deploy/trivy-scanner -- \
  trivy image nginx:latest
```

**Dashboard not loading:**
```bash
# Check dashboard pod
kubectl logs -n trivy-scanner -l app=trivy-dashboard

# Verify API URL configuration
kubectl exec -n trivy-scanner deploy/trivy-dashboard -- \
  env | grep VITE_API_URL

# Test API from dashboard pod
kubectl exec -n trivy-scanner deploy/trivy-dashboard -- \
  curl -s http://trivy-api:3001/health
```

### Debug Mode

Enable debug logging:
```bash
# Set log level
kubectl set env deployment/trivy-api LOG_LEVEL=debug -n trivy-scanner

# View debug logs
kubectl logs -n trivy-scanner -l app=trivy-api -f

# Reset to info level
kubectl set env deployment/trivy-api LOG_LEVEL=info -n trivy-scanner
```

### Performance Issues

**Slow API responses:**
```bash
# Check database query performance
kubectl exec -n trivy-scanner deploy/trivy-postgres -- \
  psql -U trivy -d trivy_scanner -c "
    SELECT query, calls, mean_time
    FROM pg_stat_statements
    ORDER BY mean_time DESC
    LIMIT 10;
  "

# Add missing indexes
kubectl exec -n trivy-scanner deploy/trivy-postgres -- \
  psql -U trivy -d trivy_scanner -c "
    CREATE INDEX CONCURRENTLY idx_vuln_severity
    ON vulnerabilities(severity);
  "
```

**High memory usage:**
```bash
# Check memory usage
kubectl top pods -n trivy-scanner

# Adjust limits if needed
kubectl set resources deployment/trivy-api \
  --limits=memory=1Gi \
  -n trivy-scanner
```

## Monitoring Checklist

### Daily

- [ ] Check all pods are running
- [ ] Review error logs
- [ ] Verify recent scans completed

### Weekly

- [ ] Check database size growth
- [ ] Review SLA compliance
- [ ] Check resource utilization
- [ ] Verify backups are working

### Monthly

- [ ] Review and rotate secrets
- [ ] Check for available updates
- [ ] Review access logs
- [ ] Database maintenance (vacuum)
- [ ] Capacity planning review
