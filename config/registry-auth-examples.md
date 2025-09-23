# Registry Authentication Configuration Examples

This document provides examples of how to configure registry authentication for the Trivy Scanner using the flexible registry system.

## Overview

The scanner supports **ANY registry names** you choose. You are not limited to specific registry providers. The authentication system tries multiple environment variable patterns automatically.

## Configuration Methods

### Method 1: Environment Variables (Docker Compose)

Add registry authentication to your `.env` file:

```bash
# Example 1: GitLab Container Registry
MY_GITLAB=glpat-xxxxxxxxxxxxxxxxxxxx

# Example 2: AWS ECR
AWS_ECR_PROD=your-aws-ecr-token

# Example 3: Google Container Registry
GCR_PRODUCTION={"type":"service_account","project_id":"my-project",...}

# Example 4: Docker Hub
DOCKERHUB=your-dockerhub-password

# Example 5: Harbor Registry
HARBOR_REGISTRY=Harbor12345

# Example 6: Azure Container Registry
ACR_PROD=your-acr-password

# Example 7: Any custom registry
COMPANY_NEXUS=nexus-password
BACKUP_REGISTRY=backup-pass
LEGACY_REGISTRY=legacy-token
```

### Method 2: Mounted Secrets (Kubernetes)

Create a secret with registry credentials:

```bash
kubectl create secret generic trivy-registry-auth \
  --from-literal=my-gitlab=glpat-xxxxxxxxxxxxxxxxxxxx \
  --from-literal=aws-ecr-prod=your-aws-ecr-token \
  --from-literal=gcr-production='{"type":"service_account",...}' \
  --from-literal=dockerhub=your-dockerhub-password \
  --from-literal=harbor-registry=Harbor12345 \
  --from-literal=company-nexus=nexus-password \
  --namespace=trivy-scanner
```

## Configuration File Examples

### config.yaml - Registry Configuration

```yaml
registries:
  # Use ANY names you want - these are just examples
  "my-gitlab": "gitlab-ci-token"
  "aws-ecr-prod": "AWS"
  "gcr-production": "_json_key"
  "dockerhub": "my-username"
  "harbor-registry": "admin"
  "company-nexus": "service-account"
  "backup-registry": "backup-user"
  "legacy-registry": "legacy-service"
```

## Environment Variable Patterns

For each registry name, the scanner automatically tries these patterns:

1. **Normalized name**: `MY_GITLAB`, `AWS_ECR_PROD`
2. **With prefix**: `REGISTRY_AUTH_MY_GITLAB`, `REGISTRY_AUTH_AWS_ECR_PROD`
3. **Base64 encoded**: `REGISTRY_<base64_name>`
4. **Exact match**: `my-gitlab`, `aws-ecr-prod`

## Real-World Examples

### GitLab CI/CD Integration

```yaml
# config.yaml
registries:
  "project-registry": "gitlab-ci-token"
```

```bash
# .env
PROJECT_REGISTRY=${CI_JOB_TOKEN}
```

### Multi-Environment AWS ECR

```yaml
# config.yaml
registries:
  "ecr-prod": "AWS"
  "ecr-staging": "AWS"
  "ecr-dev": "AWS"
```

```bash
# .env
ECR_PROD=your-prod-ecr-token
ECR_STAGING=your-staging-ecr-token
ECR_DEV=your-dev-ecr-token
```

### Harbor Registry with Projects

```yaml
# config.yaml
registries:
  "harbor-library": "admin"
  "harbor-security": "security-scanner"
  "harbor-infra": "infrastructure"
```

```bash
# .env
HARBOR_LIBRARY=admin-password
HARBOR_SECURITY=scanner-password
HARBOR_INFRA=infra-password
```

### Corporate Multi-Registry Setup

```yaml
# config.yaml
registries:
  "corporate-nexus": "service-account"
  "vendor-registry": "vendor-user"
  "backup-artifactory": "backup-service"
  "legacy-registry": "legacy-account"
```

```bash
# .env
CORPORATE_NEXUS=service-account-token
VENDOR_REGISTRY=vendor-password
BACKUP_ARTIFACTORY=backup-token
LEGACY_REGISTRY=legacy-password
```

## Docker Compose Integration

Update your `docker-compose.yml` to pass the environment variables:

```yaml
services:
  scanner:
    image: bohunn/trivy-scanner-modernized-scanner:latest
    environment:
      # Load all environment variables from .env file
      - DATABASE_URL=${DATABASE_URL}
      - API_URL=${API_URL}
      # Registry auth variables are automatically loaded
      - MY_GITLAB=${MY_GITLAB}
      - AWS_ECR_PROD=${AWS_ECR_PROD}
      - GCR_PRODUCTION=${GCR_PRODUCTION}
      - DOCKERHUB=${DOCKERHUB}
      - HARBOR_REGISTRY=${HARBOR_REGISTRY}
      - COMPANY_NEXUS=${COMPANY_NEXUS}
    volumes:
      - ./config:/app/config
```

## Kubernetes Integration

Mount the secret as a volume for automatic file-based authentication:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: trivy-scanner
spec:
  template:
    spec:
      containers:
      - name: scanner
        env:
        - name: REGISTRY_AUTH_PATH
          value: "/app/secrets/registry-auth"
        volumeMounts:
        - name: registry-auth
          mountPath: /app/secrets/registry-auth
          readOnly: true
      volumes:
      - name: registry-auth
        secret:
          secretName: trivy-registry-auth
```

## Security Best Practices

1. **Use strong passwords/tokens**: Generate unique, complex credentials for each registry
2. **Rotate credentials regularly**: Update registry tokens/passwords periodically
3. **Limit permissions**: Use service accounts with minimal required permissions
4. **Secure storage**: Store credentials in Kubernetes secrets or secure environment management
5. **Monitor access**: Track registry authentication attempts and failures

## Troubleshooting

### Authentication Issues

Check the scanner logs for authentication patterns tried:

```bash
docker logs trivy-scanner | grep "Found auth for"
# or
kubectl logs deployment/trivy-scanner | grep "Found auth for"
```

### Registry Not Found

Verify the registry name matches between `config.yaml` and environment variables:

```yaml
# config.yaml
registries:
  "my-registry": "my-username"
```

```bash
# Environment variable (any of these patterns work)
MY_REGISTRY=my-password
REGISTRY_AUTH_MY_REGISTRY=my-password
my-registry=my-password
```

### Missing Credentials

Check if credentials are properly set:

```bash
# Docker Compose
docker-compose exec scanner env | grep -i registry

# Kubernetes
kubectl exec deployment/trivy-scanner -- env | grep -i registry
```