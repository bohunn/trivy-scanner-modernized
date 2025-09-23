# Scanner-API Integration

## Overview

The scanner and API services are integrated to provide a complete vulnerability management workflow:

1. **Scanner Service** performs Trivy scans and stores results locally
2. **API Service** receives scan data and provides REST endpoints for triage
3. **Teams Integration** automatically notifies on high-severity vulnerabilities

## Configuration

### Scanner Service (.env)
```bash
# Enable API integration
API_ENABLED=true
API_URL=http://localhost:3001

# Database (shared with API)
DATABASE_URL=postgresql://trivy:trivy_dev_pass@localhost:5432/trivy_scanner
```

### API Service (.env)
```bash
# Database (shared with scanner)
DATABASE_URL=postgresql://trivy:trivy_dev_pass@localhost:5432/trivy_scanner

# Teams notifications (optional)
TEAMS_WEBHOOK_URL=https://outlook.office.com/webhook/...
DASHBOARD_URL=http://localhost:3000
```

## Data Flow

### 1. Scan Execution
- Scanner performs Trivy scans on Kubernetes namespaces
- Results stored in local PostgreSQL database
- Scan marked as completed

### 2. API Integration
- Scanner sends scan data to API service via POST `/api/v1/scans/ingest`
- Payload includes: scan metadata, workloads, vulnerabilities, instances
- API service stores data in centralized database

### 3. Notifications
- High-severity vulnerabilities (CRITICAL/HIGH) trigger Teams notifications
- API service calls Teams webhook with vulnerability details
- Notifications include links to dashboard for triage

## API Endpoints

### Scan Ingestion
```
POST /api/v1/scans/ingest
Content-Type: application/json

{
  "scan": {
    "namespace": "production",
    "scan_label": "nightly-scan",
    "status": "completed",
    "started_at": "2023-01-15T10:00:00Z",
    "trivy_version": "0.35.0"
  },
  "workloads": [...],
  "vulnerability_instances": [...]
}
```

### Vulnerability Management
```
GET /api/v1/vulnerabilities?severity=CRITICAL&status=open
PATCH /api/v1/vulnerabilities/{id}/status
POST /api/v1/vulnerabilities/{id}/comments
```

### Dashboard Metrics
```
GET /api/v1/dashboard/metrics
GET /api/v1/dashboard/trends?days=30
GET /api/v1/dashboard/sla
```

## Error Handling

- API integration failures don't stop scan completion
- Scanner logs warnings for API errors but continues operation
- Teams notification failures are logged but don't affect scan processing
- Both services can operate independently if needed

## Deployment

### Development
```bash
# Start API service
cd packages/api
npm run dev

# Start scanner service
cd packages/scanner
npm run dev
```

### Production
```bash
# Build both services
npm run build

# Start with PM2 or Docker
pm2 start packages/api/dist/index.js --name trivy-api
pm2 start packages/scanner/dist/index.js --name trivy-scanner
```

## Monitoring

- API health check: `GET /health`
- Scanner logs scan progress and API integration status
- API logs all requests and errors
- Teams notifications provide real-time alerts for critical issues