# Versioning Strategy

This document outlines the semantic versioning strategy for Trivy Scanner Modernized.

## 📋 Semantic Versioning

We follow [Semantic Versioning 2.0.0](https://semver.org/) principles:

```
MAJOR.MINOR.PATCH[-PRERELEASE][+BUILD]
```

### Version Types

- **MAJOR** (`X.0.0`): Breaking changes, incompatible API changes
- **MINOR** (`1.X.0`): New features, backwards compatible
- **PATCH** (`1.0.X`): Bug fixes, backwards compatible
- **PRERELEASE** (`1.0.0-alpha.1`): Pre-release versions
- **BUILD** (`1.0.0+20241224`): Build metadata

### Examples

- `v1.0.0` - First stable release
- `v1.1.0` - New feature release
- `v1.1.1` - Bug fix release
- `v2.0.0` - Major version with breaking changes
- `v1.2.0-beta.1` - Pre-release version
- `v1.2.0-rc.1` - Release candidate

## 🚀 Release Process

### 1. Prepare Release

```bash
# Update version in package.json files
npm version major|minor|patch --no-git-tag-version

# Update CHANGELOG.md with new features/fixes
# Update documentation if needed
```

### 2. Create Release Tag

```bash
# Create and push tag
git tag v1.0.0
git push origin v1.0.0
```

### 3. Automated Release

The GitHub Actions workflow will automatically:
- Build and push Docker images with version tags
- Create GitHub release with auto-generated notes
- Deploy release artifacts

## 🐳 Docker Image Tagging

Each service gets tagged with multiple versions:

### Tag Examples
```bash
# For release v1.2.3
bohunn/trivy-scanner-modernized-scanner:1.2.3     # Exact version
bohunn/trivy-scanner-modernized-scanner:1.2       # Minor version
bohunn/trivy-scanner-modernized-scanner:1         # Major version
bohunn/trivy-scanner-modernized-scanner:latest    # Latest stable
bohunn/trivy-scanner-modernized-scanner:main      # Main branch
bohunn/trivy-scanner-modernized-scanner:sha-abc123 # Git SHA
```

### Pre-release Tags
```bash
# For release v1.3.0-beta.1
bohunn/trivy-scanner-modernized-scanner:1.3.0-beta.1
bohunn/trivy-scanner-modernized-scanner:beta       # Latest beta
```

## 🏷️ Version Management Tools

### Update Image Tags Script
```bash
# Update all K8s manifests to specific version
./scripts/update-image-tags.sh v1.0.0

# Update to latest
./scripts/update-image-tags.sh latest
```

### Check Current Versions
```bash
# Check versions in manifests
grep -r "image.*bohunn/trivy-scanner-modernized" k8s/

# Check running versions in cluster
kubectl get pods -n trivy-scanner -o jsonpath='{.items[*].spec.containers[*].image}'
```

## 📦 Production Deployment

### Stable Releases (Recommended)
```bash
# Use specific version tags
./scripts/update-image-tags.sh v1.0.0
kubectl apply -f k8s/
```

### Rolling Updates
```bash
# Update to newer version
./scripts/update-image-tags.sh v1.1.0
kubectl apply -f k8s/

# Monitor rollout
kubectl rollout status deployment/trivy-scanner -n trivy-scanner
```

### Rollback if Needed
```bash
# Rollback to previous version
kubectl rollout undo deployment/trivy-scanner -n trivy-scanner

# Or update to specific stable version
./scripts/update-image-tags.sh v1.0.0
kubectl apply -f k8s/
```

## 🔄 Development Workflow

### Feature Development
- Work on feature branches
- Use development images tagged with branch names
- Test thoroughly before merging

### Release Candidates
```bash
# Create release candidate
git tag v1.1.0-rc.1
git push origin v1.1.0-rc.1

# Deploy for testing
./scripts/update-image-tags.sh v1.1.0-rc.1
kubectl apply -f k8s/ --dry-run=client
```

### Hotfixes
```bash
# Create hotfix from main branch
git checkout -b hotfix/v1.0.1
# Make fix
git tag v1.0.1
git push origin v1.0.1
```

## 🏗️ Breaking Changes

When introducing breaking changes (major version bump):

### What Constitutes Breaking Changes
- API endpoint changes
- Database schema changes requiring migration
- Configuration format changes
- Kubernetes manifest changes requiring manual intervention

### Migration Guide
- Document all breaking changes
- Provide migration scripts
- Update deployment documentation
- Test upgrade path thoroughly

## 📊 Version History

| Version | Release Date | Type | Description |
|---------|-------------|------|-------------|
| `v1.0.0` | TBD | Major | Initial production release with legacy deployment |
| `v0.9.x` | Previous | Beta | Pre-production versions |

## 🎯 Best Practices

### For Developers
- Always use semantic versioning
- Document breaking changes in CHANGELOG.md
- Tag releases from main branch only
- Test release candidates thoroughly

### For Operators
- Pin to specific versions in production
- Test upgrades in staging first
- Monitor rollouts carefully
- Keep rollback plan ready

### For CI/CD
- Automated builds on tag push
- Multi-architecture builds (amd64, arm64)
- Security scanning of release images
- Automated testing before release

## 🔒 Security Releases

For security vulnerabilities:
- Use PATCH version increment
- Include "Security" in release notes
- Expedite release process
- Notify users of critical updates

Example: `v1.0.1` - Security fix for CVE-2024-XXXX