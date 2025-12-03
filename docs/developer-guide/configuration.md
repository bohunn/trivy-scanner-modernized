# Configuration Guide

This guide covers all configuration options for Trivy Scanner components.

## Environment Variables

### API Service

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DATABASE_URL` | Yes | - | PostgreSQL connection string |
| `NODE_ENV` | No | `development` | Environment (development/production) |
| `PORT` | No | `3001` | API server port |
| `ALLOWED_ORIGINS` | No | `*` | CORS allowed origins (comma-separated) |
| `LOG_LEVEL` | No | `info` | Logging level (debug/info/warn/error) |
| `DASHBOARD_URL` | No | - | Dashboard URL for links in responses |

**Example:**
```bash
DATABASE_URL=postgresql://trivy:password@localhost:5432/trivy_scanner
NODE_ENV=production
PORT=3001
ALLOWED_ORIGINS=https://trivy.example.com
LOG_LEVEL=info
```

### Dashboard Service

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `VITE_API_URL` | Yes | - | API base URL |
| `VITE_REFRESH_INTERVAL` | No | `30000` | Auto-refresh interval (ms) |

**Example:**
```bash
VITE_API_URL=https://trivy-api.example.com/api/v1
VITE_REFRESH_INTERVAL=30000
```

### Scanner Service

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DATABASE_URL` | Yes | - | PostgreSQL connection string |
| `API_ENABLED` | No | `false` | Enable API integration |
| `API_URL` | Conditional | - | API URL (required if API_ENABLED) |
| `SCANNER_CONFIG_PATH` | No | `./config.yaml` | Path to scanner config |
| `SCHEDULE` | No | `0 * * * *` | Cron schedule for scans |
| `TIMEZONE` | No | `UTC` | Timezone for scheduler |
| `SCAN_INTERVAL` | No | - | Interval between scans (ms) |
| `LOG_LEVEL` | No | `info` | Logging level |
| `TRIVY` | No | `trivy` | Path to Trivy binary |
| `REGISTRY_AUTH_PATH` | No | - | Path to registry credentials |
| `DB_REPO` | No | - | Trivy vulnerability DB repository |
| `JAVA_DB_REPO` | No | - | Trivy Java DB repository |

**Example:**
```bash
DATABASE_URL=postgresql://trivy:password@trivy-postgres:5432/trivy_scanner
API_ENABLED=true
API_URL=http://trivy-api:3001
SCANNER_CONFIG_PATH=/app/config/config.yaml
SCHEDULE=0 * * * *
TIMEZONE=Europe/Warsaw
LOG_LEVEL=info
```

### PostgreSQL

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `POSTGRES_USER` | Yes | - | Database user |
| `POSTGRES_PASSWORD` | Yes | - | Database password |
| `POSTGRES_DB` | Yes | - | Database name |

## Scanner Configuration File

The scanner uses a YAML configuration file for namespace and registry settings.

### File Location

Default: `./config.yaml` or set via `SCANNER_CONFIG_PATH`

### Configuration Structure

```yaml
# config.yaml

# Namespaces to scan
namespaces:
  - production
  - staging
  - default

# Or scan all namespaces (except system namespaces)
# namespaces: []  # Empty array = all namespaces

# Registry configurations
registries:
  # GitLab Container Registry
  - name: gitlab
    pattern: "registry.gitlab.com/*"
    auth:
      type: env
      username_var: GITLAB_REGISTRY_USER
      password_var: GITLAB_REGISTRY_PASSWORD

  # AWS ECR
  - name: aws-ecr
    pattern: "*.dkr.ecr.*.amazonaws.com/*"
    auth:
      type: env
      username_var: AWS_ACCESS_KEY_ID
      password_var: AWS_SECRET_ACCESS_KEY

  # Docker Hub (public)
  - name: dockerhub
    pattern: "docker.io/*"
    auth:
      type: none

  # Private registry with file-based auth
  - name: private
    pattern: "registry.internal.com/*"
    auth:
      type: file
      path: /app/registry-auth/credentials

# Scan settings
scan:
  # Severity levels to report
  severities:
    - CRITICAL
    - HIGH
    - MEDIUM
    - LOW
    - UNKNOWN

  # Workload types to scan
  workload_types:
    - Deployment
    - StatefulSet
    - DaemonSet
    - CronJob
    - Pod

  # Skip these images
  exclude_images:
    - "*/pause:*"
    - "*/kube-proxy:*"

  # Timeout per image scan (seconds)
  timeout: 600

  # Number of concurrent scans
  concurrency: 3
```

### Namespace Configuration

**Scan specific namespaces:**
```yaml
namespaces:
  - production
  - staging
  - development
```

**Scan all namespaces:**
```yaml
namespaces: []
```

**Exclude system namespaces (automatic):**
- `kube-system`
- `kube-public`
- `kube-node-lease`

### Registry Authentication

#### Environment Variable Authentication

```yaml
registries:
  - name: my-registry
    pattern: "registry.example.com/*"
    auth:
      type: env
      username_var: MY_REGISTRY_USER
      password_var: MY_REGISTRY_PASSWORD
```

Set the corresponding environment variables:
```bash
MY_REGISTRY_USER=username
MY_REGISTRY_PASSWORD=password
```

#### File-Based Authentication

```yaml
registries:
  - name: my-registry
    pattern: "registry.example.com/*"
    auth:
      type: file
      path: /app/registry-auth/my-registry.json
```

Credentials file format:
```json
{
  "username": "user",
  "password": "password"
}
```

Or Docker config format:
```json
{
  "auths": {
    "registry.example.com": {
      "auth": "base64-encoded-user:password"
    }
  }
}
```

#### No Authentication (Public Registry)

```yaml
registries:
  - name: public-registry
    pattern: "docker.io/*"
    auth:
      type: none
```

### Pattern Matching

Registry patterns support wildcards:

| Pattern | Matches |
|---------|---------|
| `registry.example.com/*` | Any image from registry.example.com |
| `*.dkr.ecr.*.amazonaws.com/*` | Any AWS ECR registry |
| `ghcr.io/myorg/*` | GitHub Container Registry for specific org |

## Kubernetes Configuration

### Service Account

The scanner requires a service account with permissions to list workloads:

```yaml
# serviceaccount.yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: trivy-scanner
  namespace: trivy-scanner
```

### RBAC (if using in-cluster config)

```yaml
# rbac.yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: trivy-scanner
rules:
- apiGroups: [""]
  resources: ["pods", "namespaces"]
  verbs: ["get", "list"]
- apiGroups: ["apps"]
  resources: ["deployments", "statefulsets", "daemonsets"]
  verbs: ["get", "list"]
- apiGroups: ["batch"]
  resources: ["cronjobs"]
  verbs: ["get", "list"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRoleBinding
metadata:
  name: trivy-scanner
subjects:
- kind: ServiceAccount
  name: trivy-scanner
  namespace: trivy-scanner
roleRef:
  kind: ClusterRole
  name: trivy-scanner
  apiGroup: rbac.authorization.k8s.io
```

### Kubeconfig (alternative to RBAC)

Mount a kubeconfig file instead of using in-cluster config:

```yaml
volumes:
- name: kubeconfig
  secret:
    secretName: scanner-kubeconfig
volumeMounts:
- name: kubeconfig
  mountPath: /root/.kube
  readOnly: true
```

## SLA Configuration

SLA targets are currently configured in code. Default values:

| Severity | Target Days |
|----------|-------------|
| CRITICAL | 7 |
| HIGH | 30 |
| MEDIUM | 90 |
| LOW | N/A |

Auto-resolution grace period: 30 days

## Logging Configuration

### Log Levels

| Level | Description |
|-------|-------------|
| `error` | Errors only |
| `warn` | Warnings and errors |
| `info` | General information (recommended) |
| `debug` | Detailed debugging information |

### Log Format

Logs are output in JSON format for production:

```json
{
  "level": "info",
  "message": "Scan completed",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "namespace": "production",
  "workloads": 25,
  "vulnerabilities": 150
}
```

## Docker Compose Configuration

### Full Example

```yaml
# docker-compose.yaml
version: '3.8'

services:
  trivy-postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_USER: trivy
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: trivy_scanner
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./database/init.sql:/docker-entrypoint-initdb.d/init.sql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U trivy"]
      interval: 10s
      timeout: 5s
      retries: 5

  trivy-api:
    build:
      context: .
      dockerfile: packages/api/Dockerfile
    environment:
      DATABASE_URL: postgresql://trivy:${POSTGRES_PASSWORD}@trivy-postgres:5432/trivy_scanner
      NODE_ENV: production
      PORT: 3001
    ports:
      - "3001:3001"
    depends_on:
      trivy-postgres:
        condition: service_healthy

  trivy-dashboard:
    build:
      context: .
      dockerfile: packages/dashboard/Dockerfile
    environment:
      VITE_API_URL: http://localhost:3001/api/v1
    ports:
      - "3000:8080"
    depends_on:
      - trivy-api

  trivy-scanner:
    build:
      context: .
      dockerfile: packages/scanner/Dockerfile
    environment:
      DATABASE_URL: postgresql://trivy:${POSTGRES_PASSWORD}@trivy-postgres:5432/trivy_scanner
      API_ENABLED: "true"
      API_URL: http://trivy-api:3001
      SCANNER_CONFIG_PATH: /app/config/config.yaml
      SCHEDULE: "0 * * * *"
    volumes:
      - ./config:/app/config
      - trivy_cache:/root/.cache/trivy
    depends_on:
      trivy-postgres:
        condition: service_healthy
      trivy-api:
        condition: service_started

volumes:
  postgres_data:
  trivy_cache:
```

## Configuration Best Practices

1. **Use environment variables for secrets** - Never commit passwords
2. **Separate configs per environment** - dev/staging/production
3. **Limit namespace scope** - Don't scan unnecessary namespaces
4. **Set appropriate timeouts** - Large images need more time
5. **Configure concurrency** - Balance speed vs resource usage
6. **Use specific image tags** - Avoid `latest` in production

## Next Steps

- [Set up registry authentication](./scanner-integration.md)
- [Review API endpoints](./api-reference.md)
- [Configure monitoring](./operations.md)
