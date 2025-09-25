# Trivy Scanner Modernized - Feature Guide & How-To

## Overview

The Trivy Scanner Modernized is a comprehensive Kubernetes vulnerability management platform built around Aqua Security's Trivy scanner. This system provides automated vulnerability detection, intelligent triage, escalation management, and enterprise reporting capabilities for OpenShift/Kubernetes environments.

## Architecture

The platform consists of three main components:
- **Scanner Service** - Automated vulnerability scanning using Trivy
- **API Service** - REST API for vulnerability management and reporting
- **Dashboard** - Web interface for visualization and management

## Core Functionalities

### 1. Vulnerability Scanning

#### Purpose
Continuously scan Kubernetes workloads for security vulnerabilities using Trivy's industry-leading detection capabilities.

#### Features
- **Automated Scheduling**: Configurable cron-based scanning (default: hourly)
- **Multi-Namespace Support**: Scan specific namespaces or cluster-wide
- **Workload Coverage**: Supports Deployments, StatefulSets, Pods, and CronJobs
- **Severity Filtering**: Focus on CRITICAL and HIGH severity vulnerabilities
- **Database Integration**: Persistent storage of scan results with deduplication

#### How to Use

**Configure Scanner Environment**:
```bash
# Scanner configuration
export SCHEDULE="0 0 * * * *"  # Hourly scans
export TIMEZONE="Europe/Zurich"
export NAMESPACES="production,staging,development"

# Trivy configuration
export TRIVY="/usr/local/bin/trivy"
export SCANDIR="/tmp/trivy/scans"
export CACHEDIR="/tmp/trivy/cache"
```

**Manual Scan Trigger**:
```bash
curl -X POST http://api:3001/api/v1/scans \
  -H "Content-Type: application/json" \
  -d '{"scan_type": "manual", "namespaces": ["production"]}'
```

**View Scan Results**:
```bash
# List all scans
curl http://api:3001/api/v1/scans

# Get specific scan details
curl http://api:3001/api/v1/scans/123
```

### 2. Vulnerability Management

#### Purpose
Centralized vulnerability tracking, status management, and lifecycle handling for discovered security issues.

#### Features
- **Vulnerability Database**: Persistent storage of CVE details with enriched metadata
- **Status Tracking**: Open, resolved, false positive, accepted risk states
- **Deduplication**: Smart handling of repeated vulnerabilities across scans
- **Filtering & Search**: Advanced filtering by severity, namespace, workload type
- **Historical Tracking**: First detected and last seen timestamps

#### How to Use

**List Vulnerabilities**:
```bash
# All vulnerabilities
curl "http://api:3001/api/v1/vulnerabilities"

# Filter by severity
curl "http://api:3001/api/v1/vulnerabilities?severity=CRITICAL&severity=HIGH"

# Filter by namespace
curl "http://api:3001/api/v1/vulnerabilities?namespace=production"

# Filter by status
curl "http://api:3001/api/v1/vulnerabilities?status=open"
```

**Update Vulnerability Status**:
```bash
curl -X PUT http://api:3001/api/v1/vulnerabilities/456 \
  -H "Content-Type: application/json" \
  -d '{
    "status": "resolved",
    "resolution_comment": "Fixed in latest deployment",
    "resolved_by": "security-team@company.com"
  }'
```

**Get Vulnerability Details**:
```bash
curl http://api:3001/api/v1/vulnerabilities/456
```

### 3. Triage Management

#### Purpose
Structured vulnerability triage process with session management, decision tracking, and assignment capabilities.

#### Features
- **Triage Sessions**: Formal triage meetings with attendee tracking
- **Decision Recording**: Document triage decisions (accept, escalate, remediate, false positive)
- **Assignment Management**: Assign vulnerabilities to team members with target dates
- **Triage Reports**: Generate reports showing triage progress and backlogs
- **Historical Tracking**: Maintain audit trail of all triage decisions

#### How to Use

**Create Triage Session**:
```bash
curl -X POST http://api:3001/api/v1/triage/sessions \
  -H "Content-Type: application/json" \
  -d '{
    "session_date": "2025-01-15T10:00:00Z",
    "attendees": ["alice@company.com", "bob@company.com"],
    "notes": "Weekly security triage meeting"
  }'
```

**Record Triage Decision**:
```bash
curl -X POST http://api:3001/api/v1/triage/decisions \
  -H "Content-Type: application/json" \
  -d '{
    "session_id": 123,
    "vulnerability_id": 456,
    "decision": "remediate",
    "assigned_to": "dev-team@company.com",
    "target_date": "2025-01-30T00:00:00Z",
    "notes": "Upgrade to patched version available"
  }'
```

**Generate Triage Report**:
```bash
# 7-day triage report
curl "http://api:3001/api/v1/triage/report?days=7"

# Namespace-specific report
curl "http://api:3001/api/v1/triage/report?days=30&namespace=production"
```

### 4. Escalation System

#### Purpose
Automated and manual escalation of critical vulnerabilities with Microsoft Teams integration and SLA monitoring.

#### Features
- **Automated Escalation Rules**: Time-based escalation for critical/high severity issues
- **Microsoft Teams Integration**: Send escalation notifications to Teams channels
- **Multi-Level Escalation**: Progressive escalation levels with different urgency
- **SLA Monitoring**: Track resolution times against defined service levels
- **Escalation Tracking**: Monitor escalation status and acknowledgment

#### How to Use

**Configure Teams Webhook**:
```bash
curl -X PUT http://api:3001/api/v1/settings \
  -H "Content-Type: application/json" \
  -d '{
    "teams_webhook_url": "https://your-org.webhook.office.com/webhookb2/..."
  }'
```

**Manual Escalation**:
```bash
curl -X POST http://api:3001/api/v1/escalations \
  -H "Content-Type: application/json" \
  -d '{
    "vulnerability_id": 456,
    "escalation_level": 2,
    "escalated_by": "security-team@company.com",
    "reason": "Critical vulnerability not addressed within SLA"
  }'
```

**Test Teams Integration**:
```bash
curl -X POST http://api:3001/api/v1/teams/test \
  -H "Content-Type: application/json" \
  -d '{"message": "Testing Teams integration"}'
```

**View Escalations**:
```bash
# All escalations
curl http://api:3001/api/v1/escalations

# Update escalation status
curl -X PATCH http://api:3001/api/v1/escalations/789 \
  -H "Content-Type: application/json" \
  -d '{"status": "acknowledged"}'
```

### 5. Enterprise Reporting

#### Purpose
Comprehensive reporting capabilities for management, compliance, and security metrics with multiple export formats.

#### Features
- **Executive Summary**: High-level security posture overview
- **Detailed Vulnerability Reports**: Comprehensive vulnerability listings with metadata
- **Trend Analysis**: Vulnerability trends over time with configurable periods
- **Compliance Reports**: Framework-specific compliance assessments
- **Risk Assessment**: Business-aligned risk scoring and impact analysis
- **SLA Performance**: Service level agreement tracking and performance metrics
- **Multiple Formats**: JSON, CSV, and PDF export capabilities

#### How to Use

**Executive Summary Report**:
```bash
# Last 30 days
curl "http://api:3001/api/v1/reports/executive-summary"

# Custom date range
curl "http://api:3001/api/v1/reports/executive-summary?start_date=2025-01-01&end_date=2025-01-15"
```

**Detailed Vulnerability Report**:
```bash
# JSON format
curl "http://api:3001/api/v1/reports/vulnerabilities?severity=CRITICAL&severity=HIGH"

# CSV export
curl "http://api:3001/api/v1/reports/vulnerabilities?format=csv" \
  -H "Accept: text/csv" \
  -o vulnerability-report.csv
```

**Trends Analysis**:
```bash
# 30-day trends with daily granularity
curl "http://api:3001/api/v1/reports/trends?days=30&granularity=daily"

# Weekly trends for specific namespace
curl "http://api:3001/api/v1/reports/trends?days=90&granularity=weekly&namespace=production"
```

**Risk Assessment Report**:
```bash
curl "http://api:3001/api/v1/reports/risk-assessment?namespace=production"
```

**SLA Performance Report**:
```bash
curl "http://api:3001/api/v1/reports/sla-performance?start_date=2025-01-01"
```

### 6. Dashboard & Metrics

#### Purpose
Real-time visibility into security posture with interactive dashboards and key performance indicators.

#### Features
- **Security Metrics Dashboard**: Key metrics like vulnerability counts, severity distribution
- **Trend Visualizations**: Charts showing vulnerability trends over time
- **SLA Status**: Real-time SLA compliance monitoring
- **Namespace Comparison**: Compare security posture across different namespaces
- **Alert Thresholds**: Configurable alerts for metric thresholds

#### How to Use

**Dashboard Metrics**:
```bash
# Current security metrics
curl http://api:3001/api/v1/dashboard/metrics

# Vulnerability trends
curl "http://api:3001/api/v1/dashboard/trends?days=30"

# SLA status
curl http://api:3001/api/v1/dashboard/sla
```

**Access Web Dashboard**:
```bash
# Open dashboard in browser
open http://dashboard:8080
```

### 7. Microsoft Teams Integration

#### Purpose
Seamless integration with Microsoft Teams for real-time notifications and collaborative vulnerability management.

#### Features
- **Vulnerability Alerts**: Automatic notifications for critical vulnerabilities
- **Escalation Notifications**: Teams messages for escalated issues
- **Interactive Cards**: Rich message cards with vulnerability details
- **Test Functionality**: Verify Teams integration is working correctly

#### How to Use

**Send Vulnerability Alert**:
```bash
curl -X POST http://api:3001/api/v1/teams/notify/vulnerability/456
```

**Test Integration**:
```bash
curl -X POST http://api:3001/api/v1/teams/test \
  -H "Content-Type: application/json" \
  -d '{"message": "Testing Teams notification system"}'
```

## Configuration Management

### Environment Variables

**Scanner Service**:
```bash
# Scheduling
SCHEDULE="0 0 * * * *"          # Cron pattern (hourly)
TIMEZONE="Europe/Zurich"        # Timezone for scheduling

# Kubernetes
NAMESPACES="prod,staging,dev"   # Namespaces to scan
KUBECONFIG="/path/to/kubeconfig"

# Trivy Configuration
TRIVY="/usr/local/bin/trivy"
SCANDIR="/tmp/trivy/scans"
CACHEDIR="/tmp/trivy/cache"
DB_REPO="custom-trivy-db-repo"
JAVA_DB_REPO="custom-java-db-repo"

# Database
DATABASE_URL="postgresql://user:pass@host:5432/db"

# API Integration
API_BASE_URL="http://api:3001"
API_TIMEOUT="30000"
```

**API Service**:
```bash
# Server
PORT="3001"
NODE_ENV="production"

# Database
DATABASE_URL="postgresql://user:pass@host:5432/db"

# Teams Integration
TEAMS_WEBHOOK_URL="https://outlook.webhook.url"

# Authentication (if implemented)
JWT_SECRET="your-jwt-secret"
```

**Dashboard**:
```bash
# API Backend
VITE_API_URL="http://api:3001"

# Server
PORT="8080"
```

### Database Schema

The platform uses PostgreSQL with the following key tables:
- `scans` - Scan execution records
- `vulnerabilities` - CVE database with metadata
- `workloads` - Kubernetes workloads being scanned
- `vulnerability_instances` - Links vulnerabilities to workloads
- `escalations` - Escalation tracking and management
- `comments` - Triage comments and notes
- `notification_settings` - Configuration for Teams integration

## Deployment Options

### Docker Compose (Recommended)
```bash
# Start all services
docker compose up -d

# View logs
docker compose logs -f

# Scale services
docker compose up -d --scale scanner=2
```

### Kubernetes Deployment
```bash
# Apply manifests
kubectl apply -f k8s/

# Check status
kubectl get pods -n trivy-scanner

# Port forward for testing
kubectl port-forward svc/trivy-api 3001:3001
kubectl port-forward svc/trivy-dashboard 8080:8080
```

### Individual Services
```bash
# Scanner service
cd packages/scanner && npm start

# API service
cd packages/api && npm start

# Dashboard
cd packages/dashboard && npm run build && npm start
```

## Monitoring & Troubleshooting

### Health Checks
```bash
# API health
curl http://api:3001/health

# Scanner status
curl http://api:3001/api/v1/scans?limit=1

# Database connectivity
curl http://api:3001/api/v1/vulnerabilities?limit=1
```

### Common Issues

**Scanner Not Running**:
- Check Trivy binary installation and permissions
- Verify Kubernetes connectivity and RBAC
- Check namespace configuration and access

**Teams Integration Failed**:
- Verify webhook URL is correctly configured
- Test with simple message first
- Check Teams channel permissions

**Database Connection Issues**:
- Verify DATABASE_URL format and credentials
- Check database server accessibility
- Run database migrations if needed

### Logs
```bash
# Docker Compose logs
docker compose logs scanner
docker compose logs api
docker compose logs dashboard

# Kubernetes logs
kubectl logs -l app=trivy-scanner -n trivy-scanner
```

## Security Considerations

- Store sensitive configuration (database passwords, webhook URLs) in secrets
- Use read-only service accounts where possible
- Enable HTTPS in production deployments
- Regularly update Trivy databases
- Monitor and rotate API keys/tokens
- Implement proper RBAC for Kubernetes access

## Integration Examples

### CI/CD Pipeline Integration
```yaml
# GitLab CI example
security_scan:
  script:
    - curl -X POST $TRIVY_API/api/v1/scans
    - sleep 300  # Wait for scan completion
    - curl "$TRIVY_API/api/v1/reports/vulnerabilities?severity=CRITICAL" | jq '.vulnerabilities | length'
```

### Prometheus Metrics
```bash
# Custom metrics endpoint (if implemented)
curl http://api:3001/metrics
```

### Webhook Integration
```bash
# Configure external webhooks for notifications
curl -X POST http://api:3001/api/v1/webhooks \
  -d '{"url": "https://your-system.com/vulnerability-webhook", "events": ["vulnerability.found", "escalation.created"]}'
```

This comprehensive platform provides enterprise-grade vulnerability management for Kubernetes environments with automated scanning, intelligent triage, and seamless team collaboration capabilities.