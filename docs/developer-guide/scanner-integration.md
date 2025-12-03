# Scanner Integration

This guide covers how the Trivy scanner component works, configuration options, and troubleshooting.

## How Scanning Works

### Scan Flow

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│  Scheduler   │────▶│  K8s Client  │────▶│    Trivy     │────▶│  API Ingest  │
│              │     │              │     │              │     │              │
│  Cron-based  │     │  List pods   │     │  Scan image  │     │  Store data  │
│  triggering  │     │  Extract     │     │  Parse JSON  │     │  Deduplicate │
│              │     │  images      │     │  results     │     │              │
└──────────────┘     └──────────────┘     └──────────────┘     └──────────────┘
```

### Detailed Process

1. **Scheduler Triggers Scan**
   - Cron expression triggers scan (default: hourly)
   - Can also be triggered manually via API

2. **Kubernetes Discovery**
   - Connect to K8s API (kubeconfig or in-cluster)
   - List workloads in configured namespaces
   - Extract container images from pod specs

3. **Trivy Execution**
   - For each unique image, run Trivy scan
   - Parse JSON output for vulnerabilities
   - Handle registry authentication

4. **Data Ingestion**
   - POST scan results to API `/scans/ingest`
   - API deduplicates vulnerabilities
   - Updates first_detected / last_seen timestamps

## Scanner Configuration

### Environment Variables

```bash
# Required
DATABASE_URL=postgresql://user:pass@host:5432/db

# API Integration
API_ENABLED=true
API_URL=http://trivy-api:3001

# Scheduling
SCHEDULE=0 * * * *        # Cron expression
TIMEZONE=Europe/Warsaw     # Timezone for scheduler

# Scanner Config
SCANNER_CONFIG_PATH=/app/config/config.yaml
TRIVY=/usr/local/bin/trivy

# Registry Authentication
REGISTRY_AUTH_PATH=/app/registry-auth

# Trivy Database
DB_REPO=ghcr.io/aquasecurity/trivy-db
JAVA_DB_REPO=ghcr.io/aquasecurity/trivy-java-db

# Logging
LOG_LEVEL=info
```

### Configuration File (config.yaml)

```yaml
# Namespaces to scan
namespaces:
  - production
  - staging
  - development

# Registry authentication
registries:
  - name: gitlab
    pattern: "registry.gitlab.com/*"
    auth:
      type: env
      username_var: GITLAB_USER
      password_var: GITLAB_PASSWORD

  - name: ecr
    pattern: "*.dkr.ecr.*.amazonaws.com/*"
    auth:
      type: env
      username_var: AWS_ACCESS_KEY_ID
      password_var: AWS_SECRET_ACCESS_KEY

# Scan settings
scan:
  severities:
    - CRITICAL
    - HIGH
    - MEDIUM
    - LOW
  workload_types:
    - Deployment
    - StatefulSet
    - DaemonSet
    - CronJob
  timeout: 600
  concurrency: 3
  exclude_images:
    - "*/pause:*"
```

## Registry Authentication

### Supported Registries

| Registry | Auth Type | Notes |
|----------|-----------|-------|
| Docker Hub | env / none | Public images don't need auth |
| GitLab Container Registry | env | Username + access token |
| AWS ECR | env | Access key + secret key |
| Google Container Registry | file | Service account JSON |
| Azure Container Registry | env | Service principal |
| Harbor | env | Username + password |
| Private registries | env / file | Depends on registry |

### Environment Variable Authentication

Set credentials via environment variables:

```yaml
# config.yaml
registries:
  - name: my-registry
    pattern: "registry.example.com/*"
    auth:
      type: env
      username_var: REGISTRY_USER
      password_var: REGISTRY_PASSWORD
```

```bash
# Environment
REGISTRY_USER=myuser
REGISTRY_PASSWORD=mypassword
```

### File-Based Authentication

Mount credentials as files (useful for service accounts):

```yaml
# config.yaml
registries:
  - name: gcr
    pattern: "gcr.io/*"
    auth:
      type: file
      path: /app/registry-auth/gcr-key.json
```

```yaml
# Kubernetes deployment
volumes:
  - name: registry-auth
    secret:
      secretName: gcr-credentials
volumeMounts:
  - name: registry-auth
    mountPath: /app/registry-auth
    readOnly: true
```

### AWS ECR Authentication

For AWS ECR, the scanner uses AWS credentials to get temporary tokens:

```yaml
registries:
  - name: ecr
    pattern: "*.dkr.ecr.*.amazonaws.com/*"
    auth:
      type: env
      username_var: AWS_ACCESS_KEY_ID
      password_var: AWS_SECRET_ACCESS_KEY
```

**Required IAM permissions:**
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "ecr:GetAuthorizationToken",
        "ecr:BatchCheckLayerAvailability",
        "ecr:GetDownloadUrlForLayer",
        "ecr:BatchGetImage"
      ],
      "Resource": "*"
    }
  ]
}
```

### Multiple Registries

Configure multiple registries with different auth methods:

```yaml
registries:
  # Public Docker Hub
  - name: dockerhub
    pattern: "docker.io/*"
    auth:
      type: none

  # Private GitLab
  - name: gitlab
    pattern: "registry.gitlab.com/myorg/*"
    auth:
      type: env
      username_var: GITLAB_USER
      password_var: GITLAB_TOKEN

  # AWS ECR
  - name: aws-ecr
    pattern: "*.dkr.ecr.eu-west-1.amazonaws.com/*"
    auth:
      type: env
      username_var: AWS_ACCESS_KEY_ID
      password_var: AWS_SECRET_ACCESS_KEY
```

## Kubernetes Access

### In-Cluster Configuration

When running inside Kubernetes, the scanner uses the pod's service account:

```yaml
# deployment.yaml
spec:
  serviceAccountName: trivy-scanner
```

```yaml
# serviceaccount.yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: trivy-scanner
  namespace: trivy-scanner
```

### RBAC Permissions

Required permissions for workload discovery:

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: trivy-scanner
rules:
- apiGroups: [""]
  resources: ["pods", "namespaces"]
  verbs: ["get", "list"]
- apiGroups: ["apps"]
  resources: ["deployments", "statefulsets", "daemonsets", "replicasets"]
  verbs: ["get", "list"]
- apiGroups: ["batch"]
  resources: ["cronjobs", "jobs"]
  verbs: ["get", "list"]
```

### Kubeconfig (External Access)

For scanning from outside the cluster:

```yaml
# Mount kubeconfig as secret
volumes:
  - name: kubeconfig
    secret:
      secretName: scanner-kubeconfig
volumeMounts:
  - name: kubeconfig
    mountPath: /root/.kube
```

Create kubeconfig secret:

```bash
kubectl create secret generic scanner-kubeconfig \
  --from-file=config=/path/to/kubeconfig \
  -n trivy-scanner
```

## Trivy Configuration

### Database Updates

Trivy maintains vulnerability databases that need periodic updates:

```bash
# Manual update
trivy image --download-db-only

# Custom DB repository
DB_REPO=ghcr.io/aquasecurity/trivy-db
JAVA_DB_REPO=ghcr.io/aquasecurity/trivy-java-db
```

### Cache Management

Trivy caches scan results and databases:

```yaml
# Kubernetes - ephemeral cache
volumes:
  - name: trivy-cache
    emptyDir: {}
volumeMounts:
  - name: trivy-cache
    mountPath: /root/.cache/trivy
```

For persistent cache (faster restarts):

```yaml
volumes:
  - name: trivy-cache
    persistentVolumeClaim:
      claimName: trivy-cache-pvc
```

### Scan Options

Trivy command-line options used by scanner:

```bash
trivy image \
  --format json \
  --severity CRITICAL,HIGH,MEDIUM,LOW \
  --timeout 10m \
  --no-progress \
  ${IMAGE}
```

## Scheduling

### Cron Expression

```bash
# Every hour
SCHEDULE=0 * * * *

# Every 6 hours
SCHEDULE=0 */6 * * *

# Daily at 2 AM
SCHEDULE=0 2 * * *

# Monday-Friday at 9 AM
SCHEDULE=0 9 * * 1-5
```

### Timezone

Set the timezone for the scheduler:

```bash
TIMEZONE=Europe/Warsaw
TIMEZONE=America/New_York
TIMEZONE=UTC
```

### Manual Trigger

Trigger a scan manually via API (if implemented):

```bash
curl -X POST http://localhost:3001/api/v1/scans/trigger
```

Or restart the scanner pod:

```bash
kubectl rollout restart deployment/trivy-scanner -n trivy-scanner
```

## Troubleshooting

### Scanner Not Starting

**Check logs:**
```bash
kubectl logs -n trivy-scanner -l app=trivy-scanner
```

**Common issues:**
- Missing environment variables
- Invalid kubeconfig
- Database connection failed

### No Workloads Found

**Verify RBAC:**
```bash
kubectl auth can-i list pods --as=system:serviceaccount:trivy-scanner:trivy-scanner
```

**Check namespace config:**
```bash
kubectl get configmap scanner-config -n trivy-scanner -o yaml
```

**Verify workloads exist:**
```bash
kubectl get deployments -n production
```

### Registry Authentication Failures

**Symptoms:**
- `unauthorized: authentication required`
- `denied: requested access to the resource is denied`

**Debug steps:**

1. Check credentials are set:
```bash
kubectl exec -n trivy-scanner deploy/trivy-scanner -- env | grep -i registry
```

2. Test authentication manually:
```bash
docker login registry.example.com
```

3. Verify pattern matching:
```yaml
# Ensure pattern matches image
pattern: "registry.example.com/*"  # Matches registry.example.com/myimage:tag
```

### Scan Timeouts

**Symptoms:**
- Large images failing
- `context deadline exceeded`

**Solutions:**

1. Increase timeout in config:
```yaml
scan:
  timeout: 1200  # 20 minutes
```

2. Reduce concurrency:
```yaml
scan:
  concurrency: 1
```

3. Check network/bandwidth

### Database Not Updating

**Symptoms:**
- Old CVEs not detected
- `database not found`

**Solutions:**

1. Manual database update:
```bash
kubectl exec -n trivy-scanner deploy/trivy-scanner -- trivy image --download-db-only
```

2. Check internet connectivity:
```bash
kubectl exec -n trivy-scanner deploy/trivy-scanner -- wget -O- https://ghcr.io/v2/
```

3. Clear cache:
```bash
kubectl exec -n trivy-scanner deploy/trivy-scanner -- rm -rf /root/.cache/trivy
```

### High Memory Usage

**Symptoms:**
- OOMKilled pods
- Slow scans

**Solutions:**

1. Increase memory limits:
```yaml
resources:
  limits:
    memory: 4Gi
```

2. Reduce concurrency:
```yaml
scan:
  concurrency: 1
```

3. Add swap (not recommended for production)

## Performance Tuning

### Concurrency

Balance between speed and resource usage:

| Concurrency | Use Case |
|-------------|----------|
| 1 | Limited resources, many large images |
| 3 | Default, balanced |
| 5+ | High resources, many small images |

### Scan Frequency

Choose based on your needs:

| Frequency | Use Case |
|-----------|----------|
| Hourly | Production environments |
| Every 6 hours | Development environments |
| Daily | Low-change environments |

### Image Exclusions

Exclude known-safe or system images:

```yaml
scan:
  exclude_images:
    - "*/pause:*"
    - "*/kube-proxy:*"
    - "gcr.io/google-containers/*"
```

## Monitoring

### Health Checks

The scanner logs scan status:

```json
{
  "level": "info",
  "message": "Scan completed",
  "namespace": "production",
  "workloads_scanned": 25,
  "vulnerabilities_found": 150,
  "duration_seconds": 120
}
```

### Metrics to Monitor

- Scan success/failure rate
- Scan duration
- Vulnerabilities per scan
- Memory usage

### Alerting

Set up alerts for:
- Scanner pod restarts
- Scan failures
- Unusually high vulnerability counts
