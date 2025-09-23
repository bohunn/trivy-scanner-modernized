# Deployment Guide

This guide covers various deployment options for the Trivy Scanner Modernized platform.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Docker Compose Deployment](#docker-compose-deployment)
- [Kubernetes Deployment](#kubernetes-deployment)
- [Environment Configuration](#environment-configuration)
- [Troubleshooting](#troubleshooting)

## Prerequisites

- Docker 24.0+ and Docker Compose 2.0+
- At least 4GB RAM and 2 CPU cores
- 20GB+ available disk space
- Network access to container registries
- For Kubernetes: kubectl access to target cluster

## Docker Compose Deployment

### Quick Start

1. Clone the repository:
```bash
git clone <repository-url>
cd trivy-scanner-modernized
```

2. Configure environment variables:
```bash
cp .env.example .env
# Edit .env with your configuration
```

3. Start the platform:
```bash
docker-compose up -d
```

4. Access the dashboard:
```
http://localhost:3000
```

### Configuration

Create a `.env` file in the root directory:

```env
# Database Configuration
POSTGRES_DB=trivy_scanner
POSTGRES_USER=trivy
POSTGRES_PASSWORD=your_secure_password_here

# API Configuration
DATABASE_URL=postgresql://trivy:your_secure_password_here@postgres:5432/trivy_scanner
NODE_ENV=production
PORT=3001

# Scanner Configuration
API_ENABLED=true
API_URL=http://api:3001
SCAN_INTERVAL=3600000

# Teams Integration (Optional)
TEAMS_WEBHOOK_URL=https://your-organization.webhook.office.com/...

# Dashboard Configuration
DASHBOARD_URL=http://localhost:3000
```

### Service Health Checks

Verify all services are running:

```bash
# Check service status
docker-compose ps

# Check service logs
docker-compose logs -f api
docker-compose logs -f scanner
docker-compose logs -f dashboard

# Health check endpoints
curl http://localhost:3001/health  # API health
curl http://localhost:3000         # Dashboard
```

## Kubernetes Deployment

### Prerequisites

- Kubernetes cluster 1.28+
- kubectl configured
- Helm 3.0+ (optional)

### Manual Deployment

1. Create namespace:
```bash
kubectl create namespace trivy-scanner
```

2. Create secrets:
```bash
kubectl create secret generic trivy-postgres-secret \
  --from-literal=POSTGRES_PASSWORD=your_secure_password \
  --namespace=trivy-scanner

kubectl create secret generic trivy-app-secret \
  --from-literal=DATABASE_URL=postgresql://trivy:your_secure_password@trivy-postgres:5432/trivy_scanner \
  --from-literal=TEAMS_WEBHOOK_URL=your_teams_webhook_url \
  --namespace=trivy-scanner

# Create registry authentication secrets
# You can use ANY registry names - not limited to specific registries
kubectl create secret generic trivy-registry-auth \
  --from-literal=my-gitlab=your-gitlab-token \
  --from-literal=company-registry=your-company-password \
  --from-literal=backup-registry=your-backup-token \
  --from-literal=docker-hub=your-dockerhub-password \
  --namespace=trivy-scanner
```

3. Apply manifests:
```bash
# Apply configuration and secrets first
kubectl apply -f k8s/scanner-config.yaml -n trivy-scanner

# Then apply all other manifests
kubectl apply -f k8s/ -n trivy-scanner
```

### Registry Configuration

The scanner supports authentication with **ANY container registries** - you are not limited to specific registry providers. Configure registries in the `trivy-scanner-config` ConfigMap using any names you choose:

```yaml
namespaces:
  production: "prod"
  staging: "staging"
registries:
  # Use ANY registry names - these are just examples
  "my-gitlab": "gitlab-ci-token"
  "company-nexus": "service-account"
  "aws-ecr-prod": "AWS"
  "harbor-registry": "admin"
  "custom-registry": "my-username"
```

Registry passwords/tokens are stored in the `trivy-registry-auth` Secret using flexible environment variable patterns. The scanner automatically tries multiple naming patterns:

1. **Direct name** (normalized): `MY_GITLAB`, `COMPANY_NEXUS`
2. **Prefixed**: `REGISTRY_AUTH_MY_GITLAB`, `REGISTRY_AUTH_COMPANY_NEXUS`
3. **Base64 encoded**: `REGISTRY_<base64_name>`
4. **Exact match**: `my-gitlab`, `company-nexus`

To update registry credentials:

```bash
# Update any registry password using the registry name
kubectl patch secret trivy-registry-auth -n trivy-scanner \
  --type='json' \
  -p='[{"op": "replace", "path": "/data/my-gitlab", "value":"'$(echo -n "new-token" | base64)'"}]'

# Or using normalized name pattern
kubectl patch secret trivy-registry-auth -n trivy-scanner \
  --type='json' \
  -p='[{"op": "replace", "path": "/data/MY_GITLAB", "value":"'$(echo -n "new-token" | base64)'"}]'
```

### Kubernetes Manifests

Create `k8s/postgres.yaml`:
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: trivy-postgres
spec:
  replicas: 1
  selector:
    matchLabels:
      app: trivy-postgres
  template:
    metadata:
      labels:
        app: trivy-postgres
    spec:
      containers:
      - name: postgres
        image: postgres:15-alpine
        env:
        - name: POSTGRES_DB
          value: trivy_scanner
        - name: POSTGRES_USER
          value: trivy
        - name: POSTGRES_PASSWORD
          valueFrom:
            secretKeyRef:
              name: trivy-postgres-secret
              key: POSTGRES_PASSWORD
        ports:
        - containerPort: 5432
        volumeMounts:
        - name: postgres-data
          mountPath: /var/lib/postgresql/data
      volumes:
      - name: postgres-data
        persistentVolumeClaim:
          claimName: postgres-pvc
---
apiVersion: v1
kind: Service
metadata:
  name: trivy-postgres
spec:
  selector:
    app: trivy-postgres
  ports:
  - port: 5432
    targetPort: 5432
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: postgres-pvc
spec:
  accessModes:
  - ReadWriteOnce
  resources:
    requests:
      storage: 10Gi
```

### Scaling Considerations

For production deployments:

- **Database**: Use managed PostgreSQL service (AWS RDS, Google Cloud SQL, Azure Database)
- **API**: Scale horizontally with 2-3 replicas
- **Scanner**: Single replica per cluster (uses leader election)
- **Dashboard**: Scale based on user load

## Environment Configuration

### Scanner Service

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | Required |
| `API_ENABLED` | Enable API integration | `false` |
| `API_URL` | API service URL | `http://localhost:3001` |
| `SCAN_INTERVAL` | Scan interval in milliseconds | `3600000` |
| `TRIVY` | Path to trivy binary | `/usr/local/bin/trivy` |
| `LOG_LEVEL` | Logging level | `info` |

### API Service

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | Required |
| `PORT` | Server port | `3001` |
| `NODE_ENV` | Environment mode | `development` |
| `TEAMS_WEBHOOK_URL` | MS Teams webhook URL | Optional |
| `DASHBOARD_URL` | Dashboard URL for notifications | `http://localhost:3000` |

### Dashboard Service

| Variable | Description | Default |
|----------|-------------|---------|
| `VITE_API_URL` | API service URL | `http://localhost:3001` |
| `VITE_REFRESH_INTERVAL` | Data refresh interval (ms) | `30000` |

## Troubleshooting

### Common Issues

#### Database Connection Errors

**Problem**: Scanner/API cannot connect to PostgreSQL
```
Error: connect ECONNREFUSED 127.0.0.1:5432
```

**Solution**:
1. Verify PostgreSQL is running: `docker-compose ps postgres`
2. Check database credentials in environment variables
3. Ensure database URL uses correct hostname (use `postgres` in Docker Compose)

#### Trivy Binary Not Found

**Problem**: Scanner service cannot find trivy binary
```
Error: spawn trivy ENOENT
```

**Solution**:
1. Verify trivy is installed in container: `docker-compose exec scanner which trivy`
2. Check TRIVY environment variable path
3. Rebuild scanner image if needed

#### Teams Notifications Not Working

**Problem**: Teams webhook requests fail
```
Error: Request failed with status code 400
```

**Solution**:
1. Verify webhook URL is correct and active
2. Check Teams connector configuration
3. Test webhook manually with curl

#### High Memory Usage

**Problem**: Scanner uses excessive memory during scans

**Solution**:
1. Increase container memory limits
2. Reduce scan concurrency
3. Clear trivy cache periodically

### Monitoring

#### Health Checks

```bash
# API health endpoint
curl -f http://localhost:3001/health

# Database connectivity
docker-compose exec postgres pg_isready -U trivy -d trivy_scanner

# Scanner logs
docker-compose logs scanner | grep -i error
```

#### Performance Monitoring

```bash
# Container resource usage
docker stats

# Database performance
docker-compose exec postgres psql -U trivy -d trivy_scanner -c "
SELECT schemaname,tablename,attname,n_distinct,correlation
FROM pg_stats WHERE tablename IN ('vulnerabilities','workloads');
"
```

### Backup and Recovery

#### Database Backup

```bash
# Create backup
docker-compose exec postgres pg_dump -U trivy trivy_scanner > backup.sql

# Restore backup
docker-compose exec -T postgres psql -U trivy trivy_scanner < backup.sql
```

#### Volume Backup

```bash
# Backup PostgreSQL data
docker run --rm -v trivy-scanner-modernized_postgres_data:/data -v $(pwd):/backup ubuntu tar czf /backup/postgres_backup.tar.gz -C /data .

# Restore PostgreSQL data
docker run --rm -v trivy-scanner-modernized_postgres_data:/data -v $(pwd):/backup ubuntu tar xzf /backup/postgres_backup.tar.gz -C /data
```

## Security Considerations

- Use strong passwords for database access
- Enable TLS/SSL for external connections
- Implement network policies in Kubernetes
- Regularly update base images and dependencies
- Monitor and audit access logs
- Use secrets management for sensitive configuration

## Performance Tuning

### Database Optimization

```sql
-- Optimize database for better performance
ALTER SYSTEM SET shared_buffers = '256MB';
ALTER SYSTEM SET effective_cache_size = '1GB';
ALTER SYSTEM SET maintenance_work_mem = '64MB';
ALTER SYSTEM SET checkpoint_completion_target = 0.9;
ALTER SYSTEM SET wal_buffers = '16MB';
ALTER SYSTEM SET random_page_cost = 1.1;
SELECT pg_reload_conf();
```

### Scanner Optimization

- Adjust scan intervals based on cluster size
- Use trivy cache mounting for faster subsequent scans
- Consider running scanner on dedicated nodes in large clusters