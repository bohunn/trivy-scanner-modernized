# Docker Build Configuration

This directory contains optimized Docker builds for all services.

## Structure

```
docker/
├── api/
│   └── Dockerfile          # API service with Node.js runtime
├── dashboard/
│   ├── Dockerfile          # Dashboard with nginx (OpenShift compatible)
│   └── nginx.conf          # Nginx configuration
└── scanner/
    └── Dockerfile          # Scanner service with Trivy binary
```

## Build Process

All images are built using multi-stage builds for optimization:

1. **Base stage**: Common dependencies and security tools
2. **Dependencies stage**: Production npm dependencies only
3. **Build stage**: TypeScript compilation
4. **Runtime stage**: Minimal runtime with non-root user

## OpenShift Compatibility

All images are designed to run as non-root user (UID 1001) for OpenShift compatibility:

- API and Scanner: Run as `trivy` user
- Dashboard: Run as `nginxuser` with writable temp directories

## Automated Builds

Images are automatically built and pushed via GitHub Actions:

- **Trigger**: Push to main branch or version tags
- **Registry**: Docker Hub (`bohunn/trivy-scanner-modernized-*`)
- **Platforms**: linux/amd64, linux/arm64
- **Caching**: GitHub Actions cache for faster builds