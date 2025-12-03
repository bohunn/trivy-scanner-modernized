# Installation Guide

This guide covers deploying Trivy Scanner in various environments.

## Prerequisites

### Required Software

| Software | Version | Purpose |
|----------|---------|---------|
| Docker | 24.x+ | Container runtime |
| Docker Compose | 2.x+ | Local development |
| Node.js | 20.x LTS | Build and development |
| kubectl | 1.25+ | Kubernetes deployment |
| Helm | 3.x | (Optional) Kubernetes deployment |

### Required Access

- Kubernetes cluster with workloads to scan
- Container registry credentials (for private images)
- PostgreSQL database (or use included container)

## Local Development (Docker Compose)

### 1. Clone Repository

```bash
git clone https://github.com/your-org/trivy-scanner-modernized.git
cd trivy-scanner-modernized
```

### 2. Configure Environment

Create `.env` file in project root:

```bash
# Database
POSTGRES_DB=trivy_scanner
POSTGRES_USER=trivy
POSTGRES_PASSWORD=your_secure_password

# API
DATABASE_URL=postgresql://trivy:your_secure_password@trivy-postgres:5432/trivy_scanner
NODE_ENV=development
PORT=3001

# Dashboard
VITE_API_URL=http://localhost:3001/api/v1

# Scanner (optional for local dev)
SCANNER_CONFIG_PATH=/app/config/config.yaml
SCHEDULE=0 * * * *
```

### 3. Start Services

```bash
docker-compose up -d
```

### 4. Verify Deployment

```bash
# Check service status
docker-compose ps

# View logs
docker-compose logs -f

# Test API
curl http://localhost:3001/health
```

### 5. Access Dashboard

Open http://localhost:3000 in your browser.

## Kubernetes Deployment

### 1. Create Namespace

```bash
kubectl create namespace trivy-scanner
```

### 2. Create Secrets

```bash
# Database credentials
kubectl create secret generic trivy-postgres-secret \
  --namespace trivy-scanner \
  --from-literal=POSTGRES_USER=trivy \
  --from-literal=POSTGRES_PASSWORD=your_secure_password \
  --from-literal=POSTGRES_DB=trivy_scanner

# Application secrets
kubectl create secret generic trivy-app-secret \
  --namespace trivy-scanner \
  --from-literal=DATABASE_URL=postgresql://trivy:your_secure_password@trivy-postgres:5432/trivy_scanner

# Registry authentication (if using private registries)
kubectl create secret generic trivy-registry-auth \
  --namespace trivy-scanner \
  --from-file=credentials=/path/to/registry/credentials
```

### 3. Create ConfigMap

```bash
kubectl create configmap scanner-config \
  --namespace trivy-scanner \
  --from-file=config.yaml=/path/to/scanner/config.yaml
```

### 4. Deploy PostgreSQL

```yaml
# postgres-deployment.yaml
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: trivy-postgres
  namespace: trivy-scanner
spec:
  serviceName: trivy-postgres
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
        ports:
        - containerPort: 5432
        envFrom:
        - secretRef:
            name: trivy-postgres-secret
        volumeMounts:
        - name: postgres-data
          mountPath: /var/lib/postgresql/data
        livenessProbe:
          exec:
            command: ["pg_isready", "-U", "trivy"]
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          exec:
            command: ["pg_isready", "-U", "trivy"]
          initialDelaySeconds: 5
          periodSeconds: 5
  volumeClaimTemplates:
  - metadata:
      name: postgres-data
    spec:
      accessModes: ["ReadWriteOnce"]
      resources:
        requests:
          storage: 10Gi
---
apiVersion: v1
kind: Service
metadata:
  name: trivy-postgres
  namespace: trivy-scanner
spec:
  selector:
    app: trivy-postgres
  ports:
  - port: 5432
    targetPort: 5432
```

```bash
kubectl apply -f postgres-deployment.yaml
```

### 5. Deploy API Service

```yaml
# api-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: trivy-api
  namespace: trivy-scanner
spec:
  replicas: 1
  selector:
    matchLabels:
      app: trivy-api
  template:
    metadata:
      labels:
        app: trivy-api
    spec:
      containers:
      - name: api
        image: your-registry/trivy-scanner-api:latest
        ports:
        - containerPort: 3001
        env:
        - name: NODE_ENV
          value: "production"
        - name: PORT
          value: "3001"
        envFrom:
        - secretRef:
            name: trivy-app-secret
        livenessProbe:
          httpGet:
            path: /health
            port: 3001
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /health
            port: 3001
          initialDelaySeconds: 5
          periodSeconds: 5
        resources:
          requests:
            memory: "256Mi"
            cpu: "100m"
          limits:
            memory: "512Mi"
            cpu: "500m"
---
apiVersion: v1
kind: Service
metadata:
  name: trivy-api
  namespace: trivy-scanner
spec:
  selector:
    app: trivy-api
  ports:
  - port: 3001
    targetPort: 3001
```

```bash
kubectl apply -f api-deployment.yaml
```

### 6. Deploy Dashboard

```yaml
# dashboard-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: trivy-dashboard
  namespace: trivy-scanner
spec:
  replicas: 1
  selector:
    matchLabels:
      app: trivy-dashboard
  template:
    metadata:
      labels:
        app: trivy-dashboard
    spec:
      containers:
      - name: dashboard
        image: your-registry/trivy-scanner-dashboard:latest
        ports:
        - containerPort: 8080
        resources:
          requests:
            memory: "128Mi"
            cpu: "50m"
          limits:
            memory: "256Mi"
            cpu: "200m"
---
apiVersion: v1
kind: Service
metadata:
  name: trivy-dashboard
  namespace: trivy-scanner
spec:
  selector:
    app: trivy-dashboard
  ports:
  - port: 8080
    targetPort: 8080
```

```bash
kubectl apply -f dashboard-deployment.yaml
```

### 7. Deploy Scanner

```yaml
# scanner-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: trivy-scanner
  namespace: trivy-scanner
spec:
  replicas: 1
  selector:
    matchLabels:
      app: trivy-scanner
  template:
    metadata:
      labels:
        app: trivy-scanner
    spec:
      serviceAccountName: trivy-scanner
      containers:
      - name: scanner
        image: your-registry/trivy-scanner-scanner:latest
        env:
        - name: API_URL
          value: "http://trivy-api:3001"
        - name: API_ENABLED
          value: "true"
        - name: SCHEDULE
          value: "0 * * * *"
        - name: SCANNER_CONFIG_PATH
          value: "/app/config/config.yaml"
        envFrom:
        - secretRef:
            name: trivy-app-secret
        volumeMounts:
        - name: scanner-config
          mountPath: /app/config
        - name: trivy-cache
          mountPath: /root/.cache/trivy
        - name: registry-auth
          mountPath: /app/registry-auth
          readOnly: true
        resources:
          requests:
            memory: "1Gi"
            cpu: "500m"
          limits:
            memory: "2Gi"
            cpu: "2000m"
      volumes:
      - name: scanner-config
        configMap:
          name: scanner-config
      - name: trivy-cache
        emptyDir: {}
      - name: registry-auth
        secret:
          secretName: trivy-registry-auth
          optional: true
```

```bash
kubectl apply -f scanner-deployment.yaml
```

### 8. Configure Ingress

```yaml
# ingress.yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: trivy-scanner
  namespace: trivy-scanner
  annotations:
    nginx.ingress.kubernetes.io/rewrite-target: /
spec:
  rules:
  - host: trivy-scanner.your-domain.com
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: trivy-dashboard
            port:
              number: 8080
      - path: /api
        pathType: Prefix
        backend:
          service:
            name: trivy-api
            port:
              number: 3001
```

```bash
kubectl apply -f ingress.yaml
```

## Building from Source

### 1. Install Dependencies

```bash
npm install
```

### 2. Build All Packages

```bash
npm run build
```

### 3. Build Docker Images

```bash
# API
docker build -t trivy-scanner-api:latest -f packages/api/Dockerfile .

# Dashboard
docker build -t trivy-scanner-dashboard:latest -f packages/dashboard/Dockerfile .

# Scanner
docker build -t trivy-scanner-scanner:latest -f packages/scanner/Dockerfile .
```

### 4. Push to Registry

```bash
docker tag trivy-scanner-api:latest your-registry/trivy-scanner-api:latest
docker push your-registry/trivy-scanner-api:latest

# Repeat for dashboard and scanner
```

## Database Initialization

The database schema is automatically initialized on first API startup. For manual initialization:

```bash
# Connect to PostgreSQL
psql -h localhost -U trivy -d trivy_scanner

# Run init script
\i database/init.sql
```

## Verification

### Check All Services Running

```bash
# Kubernetes
kubectl get pods -n trivy-scanner

# Docker Compose
docker-compose ps
```

### Verify API Health

```bash
curl http://localhost:3001/health
# Expected: {"status":"ok"}
```

### Verify Dashboard Loads

Open http://localhost:3000 (or your configured URL)

### Verify Scanner Running

```bash
# Check scanner logs
kubectl logs -n trivy-scanner -l app=trivy-scanner

# Or Docker Compose
docker-compose logs trivy-scanner
```

## Troubleshooting

### Database Connection Issues

```bash
# Check PostgreSQL is running
kubectl get pods -n trivy-scanner -l app=trivy-postgres

# Check connection string
kubectl get secret trivy-app-secret -n trivy-scanner -o jsonpath='{.data.DATABASE_URL}' | base64 -d
```

### Scanner Not Finding Workloads

```bash
# Check scanner has Kubernetes access
kubectl auth can-i list pods --as=system:serviceaccount:trivy-scanner:trivy-scanner

# Check scanner config
kubectl get configmap scanner-config -n trivy-scanner -o yaml
```

### API Not Starting

```bash
# Check API logs
kubectl logs -n trivy-scanner -l app=trivy-api

# Common issues:
# - Database not ready (wait for postgres)
# - Invalid DATABASE_URL
# - Port conflict
```

## Next Steps

- [Configure the scanner](./configuration.md)
- [Set up registry authentication](./scanner-integration.md)
- [Review API reference](./api-reference.md)
