# GitHub Actions Workflows

Due to token permissions, the GitHub Actions workflow files need to be added manually to enable CI/CD.

## Files to Add

Copy the following workflow files to `.github/workflows/` directory:

### 1. `.github/workflows/ci.yml`
- Continuous integration with Node.js 22
- Runs tests, linting, and TypeScript checks
- Security scanning with npm audit and Trivy
- PostgreSQL service for integration testing

### 2. `.github/workflows/docker.yml`
- Multi-platform Docker image builds (amd64, arm64)
- Automatic tagging based on git refs
- Pushes to GitHub Container Registry
- Builds all three services (scanner, api, dashboard)

### 3. `.github/workflows/release.yml`
- Automated release creation on version tags
- Builds deployment artifacts
- Creates release packages with documentation

## How to Add

1. Create `.github/workflows/` directory in your repository
2. Copy the workflow files from the local `/.github/workflows/` directory
3. Commit and push to enable automated CI/CD

## Required Repository Settings

After adding workflows, configure these repository settings:
- Enable GitHub Actions in repository settings
- Set up branch protection rules for main branch
- Configure required status checks for CI workflow
- Enable GitHub Container Registry for Docker images

## Security

The workflows include:
- Dependency vulnerability scanning
- Container security scanning with Trivy
- SARIF upload to GitHub Security tab
- No secrets exposure in workflows