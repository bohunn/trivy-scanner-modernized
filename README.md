# Trivy Scanner Modernized

A modernized, enterprise-ready vulnerability management platform built on Trivy scanner with microservices architecture, comprehensive triage workflows, and real-time dashboards.

## 🚀 Features

- **Automated Vulnerability Scanning** - Kubernetes namespace scanning with Trivy CLI
- **Microservices Architecture** - Scanner, API, and Dashboard services
- **Enterprise Triage Workflows** - Status management, commenting, and escalation systems
- **Real-time Dashboards** - Interactive charts, metrics, and SLA tracking
- **Teams Integration** - Automated notifications for critical vulnerabilities
- **PostgreSQL Persistence** - Centralized vulnerability data storage
- **Modern Tech Stack** - TypeScript, React, Express, PostgreSQL

## 🏗️ Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Scanner       │    │   API Service   │    │   Dashboard     │
│   Service       │────│   (Express)     │────│   (React)       │
│   (Node.js)     │    │                 │    │                 │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         └───────────────────────┼───────────────────────┘
                                 │
                    ┌─────────────────┐
                    │   PostgreSQL    │
                    │   Database      │
                    └─────────────────┘
```

### Services Overview

- **Scanner Service** - Performs Trivy scans, processes results, integrates with API
- **API Service** - REST endpoints, triage workflows, Teams integration
- **Dashboard** - React frontend for vulnerability management and visualization

## 📦 Quick Start

### Prerequisites

- Node.js 22+ LTS
- PostgreSQL 14+
- Trivy CLI installed
- npm 10+

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd trivy-scanner-modernized
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Setup database**
   ```bash
   # Create PostgreSQL database
   createdb trivy_scanner

   # Run migrations (see Database Setup section)
   ```

4. **Configure environment**
   ```bash
   # Copy environment files
   cp packages/scanner/.env.example packages/scanner/.env
   cp packages/api/.env.example packages/api/.env

   # Edit configuration as needed
   ```

5. **Start services**
   ```bash
   # Terminal 1 - API Service
   cd packages/api
   npm run dev

   # Terminal 2 - Scanner Service
   cd packages/scanner
   npm run dev

   # Terminal 3 - Dashboard
   cd packages/dashboard
   npm run dev
   ```

6. **Access the dashboard**
   - Dashboard: http://localhost:3000
   - API: http://localhost:3001
   - Health check: http://localhost:3001/health

## 🛠️ Development

### Project Structure

```
trivy-scanner-modernized/
├── packages/
│   ├── scanner/          # Trivy scanner service
│   │   ├── src/
│   │   ├── package.json
│   │   └── README.md
│   ├── api/              # REST API service
│   │   ├── src/
│   │   ├── package.json
│   │   └── README.md
│   └── dashboard/        # React dashboard
│       ├── src/
│       ├── package.json
│       └── README.md
├── docs/                 # Additional documentation
├── docker/               # Docker configuration
├── scripts/              # Utility scripts
└── README.md
```

### Testing

```bash
# Run all tests
npm test

# Test specific service
cd packages/scanner && npm test
cd packages/api && npm test
cd packages/dashboard && npm test

# With coverage
npm run test:coverage
```

### Linting and Type Checking

```bash
# Lint all packages
npm run lint

# Fix linting issues
npm run lint:fix

# Type checking
npm run type-check
```

## 🗄️ Database Setup

### Schema Migration

The database schema is automatically created by the scanner service on first run. For manual setup:

```sql
-- Create database
CREATE DATABASE trivy_scanner;

-- Connect to database and run schema
\c trivy_scanner;

-- Tables will be created automatically by the services
-- See packages/scanner/src/migrations/ for manual schema
```

### Environment Variables

Key configuration options:

```bash
# Database
DATABASE_URL=postgresql://trivy:password@localhost:5432/trivy_scanner

# Scanner Service
TRIVY=/usr/local/bin/trivy
SCAN_CONFIG=/path/to/scan_config.yaml
SCHEDULE=0 0 * * * *

# API Service
PORT=3001
TEAMS_WEBHOOK_URL=https://outlook.office.com/webhook/...

# Dashboard
VITE_API_URL=http://localhost:3001
```

## 📊 Usage

### Vulnerability Management Workflow

1. **Automated Scanning** - Scanner runs on schedule, discovers vulnerabilities
2. **Data Aggregation** - Results stored in PostgreSQL, sent to API service
3. **Triage Process** - Security teams review vulnerabilities in dashboard
4. **Status Management** - Mark as resolved, false positive, or accepted risk
5. **Escalation** - Critical issues escalated with Teams notifications
6. **Reporting** - SLA compliance and trend analysis

### API Endpoints

```bash
# Vulnerabilities
GET    /api/v1/vulnerabilities
GET    /api/v1/vulnerabilities/:id
PATCH  /api/v1/vulnerabilities/:id/status
POST   /api/v1/vulnerabilities/:id/comments

# Dashboard
GET    /api/v1/dashboard/metrics
GET    /api/v1/dashboard/trends
GET    /api/v1/dashboard/sla

# Escalations
GET    /api/v1/escalations
POST   /api/v1/escalations
PATCH  /api/v1/escalations/:id

# Teams Integration
POST   /api/v1/teams/test
POST   /api/v1/teams/notify/vulnerability/:id
```

## 🔧 Configuration

### Scan Configuration

Configure scanning targets in `scan_config.yaml`:

```yaml
namespaces:
  production: "prod-*"
  staging: "staging-*"

registries:
  "registry.company.com": "username"

auths:
  "registry.company.com": "password"
```

### Teams Integration

Setup Microsoft Teams webhooks for notifications:

1. Create Teams webhook in your channel
2. Add webhook URL to API service environment
3. Configure notification triggers

### SLA Configuration

SLA compliance rules (configurable in API service):

- **Critical vulnerabilities**: 7 days to triage
- **High vulnerabilities**: 30 days to triage
- **Escalation triggers**: Automatic for overdue items

## 🚀 Deployment

### Docker Deployment

```bash
# Build all services
docker-compose build

# Start services
docker-compose up -d

# View logs
docker-compose logs -f
```

### Production Deployment

See individual service READMEs for detailed deployment instructions:

- [Scanner Service Deployment](packages/scanner/README.md)
- [API Service Deployment](packages/api/README.md)
- [Dashboard Deployment](packages/dashboard/README.md)

### Kubernetes Deployment

**⚠️ Important: Legacy-Style Deployment (No ClusterRole Required)**

This deployment uses kubectl context authentication instead of ServiceAccount RBAC, making it suitable for environments where ClusterRole creation is restricted.

```bash
# 1. Create kubeconfig secret (uses your current kubectl context)
./k8s/create-kubeconfig-secret.sh trivy-scanner

# 2. Deploy services
kubectl apply -f k8s/

# 3. Verify deployment
kubectl get pods -n trivy-scanner
```

**📚 For detailed deployment instructions, see:**
- [Legacy Deployment Guide](docs/LEGACY_DEPLOYMENT.md) - No ClusterRole approach
- [Test Deployment](./k8s/test-legacy-deployment.sh) - Validation script
- [Versioning Strategy](docs/VERSIONING.md) - Release management

### Production Deployments

For production, use specific version tags instead of `latest`:

```bash
# Update to specific version (recommended)
./scripts/update-image-tags.sh v1.0.0
kubectl apply -f k8s/

# Check current versions
kubectl get pods -n trivy-scanner -o jsonpath='{.items[*].spec.containers[*].image}'
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Development Guidelines

- Follow TypeScript best practices
- Write focused unit tests for business logic
- Use conventional commit messages
- Update documentation for new features
- Ensure all tests pass before submitting

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🔒 Security

This tool is designed for defensive security purposes only. Please use responsibly and in accordance with your organization's security policies.

### Reporting Security Issues

Please report security vulnerabilities to [security@company.com](mailto:security@company.com).

## 📚 Documentation

- [Scanner Service Documentation](packages/scanner/README.md)
- [API Service Documentation](packages/api/README.md)
- [Dashboard Documentation](packages/dashboard/README.md)
- [Triage Workflow](docs/TRIAGE_WORKFLOW.md) - Complete triage process and decision flows
- [Usability Improvements](docs/USABILITY_IMPROVEMENTS.md) - UX enhancements and keyboard shortcuts
- [Feature Roadmap](docs/FEATURE_ROADMAP.md) - Planned features and development timeline
- [Integration Guide](INTEGRATION.md)
- [Deployment Guide](docs/deployment.md)
- [API Reference](docs/api-reference.md)

## 🌟 Acknowledgments

- [Trivy](https://github.com/aquasecurity/trivy) - Vulnerability scanner
- [React](https://reactjs.org/) - Frontend framework
- [Express](https://expressjs.com/) - Backend framework
- [PostgreSQL](https://www.postgresql.org/) - Database
- [Tailwind CSS](https://tailwindcss.com/) - Styling framework