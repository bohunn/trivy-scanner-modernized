# Roadmap

This document outlines planned features and improvements for Trivy Scanner.

## Current Status

**Version:** 1.x
**Status:** Production Ready

### Implemented Features

- Automated vulnerability scanning via Trivy
- Kubernetes workload discovery
- Multi-registry authentication support
- Vulnerability status management
- Triage workflow with sessions and decisions
- Remediation tracking
- Report generation (JSON, CSV)
- Dashboard with metrics and trends
- SLA tracking and compliance
- Auto-resolution of old vulnerabilities
- Escalation tracking

---

## Phase 1: Authentication & User Management

### OpenShift OAuth2 Proxy Integration

**Priority:** High
**Status:** Planned

Integrate with OpenShift OAuth2 proxy for authentication and user session management.

**Features:**
- Login via OpenShift credentials
- User session management
- Automatic author population for comments and decisions
- User identity in audit logs

**Technical Approach:**
```
┌─────────────┐     ┌─────────────────┐     ┌─────────────┐
│   Browser   │────▶│  OAuth2 Proxy   │────▶│  Dashboard  │
│             │     │                 │     │             │
│             │     │  - Auth check   │     │  - User     │
│             │     │  - Token valid  │     │    context  │
│             │     │  - Headers      │     │  - API      │
└─────────────┘     └─────────────────┘     └─────────────┘
                            │
                            ▼
                    ┌─────────────┐
                    │     API     │
                    │             │
                    │  X-User     │
                    │  X-Email    │
                    │  X-Groups   │
                    └─────────────┘
```

**Implementation Tasks:**
- [ ] Add OAuth2 proxy deployment configuration
- [ ] Implement user context middleware in API
- [ ] Update dashboard to read user headers
- [ ] Auto-populate author fields
- [ ] Add user info to audit logs
- [ ] Document OpenShift integration

**Benefits:**
- Single sign-on with existing OpenShift credentials
- Automatic user identification for all actions
- No separate user management needed
- Audit trail with real user identities

---

## Phase 1b: Enhanced Scanning

### SBOM Export

**Priority:** High
**Status:** Planned

Generate Software Bill of Materials (SBOM) for scanned images.

**Features:**
- CycloneDX format support
- SPDX format support
- Per-image SBOM generation
- SBOM storage and retrieval
- Export API endpoints

**Use Cases:**
- Supply chain transparency
- License compliance
- Dependency tracking
- Regulatory requirements

**API Endpoints:**
```
GET /api/v1/workloads/:id/sbom?format=cyclonedx
GET /api/v1/workloads/:id/sbom?format=spdx
GET /api/v1/images/:name/sbom
```

### Misconfiguration Scanning

**Priority:** Medium
**Status:** Planned

Extend scanning beyond vulnerabilities to include configuration issues.

**Features:**
- Kubernetes manifest scanning
- RBAC analysis
- Network policy validation
- Pod security policy checks
- Compliance framework mapping (CIS, NIST, PCI-DSS)

**Technical Approach:**
- Leverage Trivy's misconfiguration scanning
- Separate database tables for misconfigs
- Different severity mapping
- Compliance report integration

**Scan Types:**
```yaml
scan:
  types:
    - vulnerability  # Current
    - misconfiguration  # New
    - secret  # New (detect exposed secrets)
```

### Ad-Hoc Code Repository Scanning

**Priority:** Medium
**Status:** Planned

Webhook/controller extension to trigger on-demand Trivy scans for code repositories.

**Features:**
- Webhook endpoint to trigger repository scans
- Support for Git repository URLs (GitHub, GitLab, Bitbucket)
- Trivy filesystem/repository scanning mode
- Scan results storage and tracking
- Integration with existing vulnerability management

**Architecture:**
```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   CI/CD        │     │   Webhook       │     │   Scanner       │
│   Pipeline     │────▶│   Controller    │────▶│   Worker        │
│                │     │                 │     │                 │
│   - PR trigger │     │   - Validate    │     │   - Clone repo  │
│   - Manual     │     │   - Queue scan  │     │   - Run Trivy   │
│   - Scheduled  │     │   - Auth check  │     │   - Parse       │
└─────────────────┘     └─────────────────┘     └─────────────────┘
                                                        │
                                                        ▼
                                                ┌─────────────────┐
                                                │   API / DB      │
                                                │                 │
                                                │   - Store       │
                                                │   - Dedupe      │
                                                │   - Track       │
                                                └─────────────────┘
```

**API Endpoints:**
```
POST /api/v1/scans/repository
{
  "repository_url": "https://github.com/org/repo",
  "branch": "main",
  "scan_types": ["vulnerability", "secret", "misconfiguration"],
  "callback_url": "https://ci.example.com/webhook/results"  // Optional
}

GET /api/v1/scans/repository/:scanId
GET /api/v1/scans/repository/:scanId/results
```

**Feedback Mechanisms (TBD):**
- **Callback webhook** - POST results to provided URL
- **GitHub/GitLab PR comments** - Post summary as PR comment
- **Status checks** - Update commit status (pass/fail)
- **Dashboard view** - View results in UI
- **API polling** - Poll for scan completion

**Use Cases:**
- Pre-merge security checks in CI/CD
- Ad-hoc developer security scans
- Periodic repository audits
- Third-party dependency review

**Implementation Tasks:**
- [ ] Design webhook controller service
- [ ] Implement repository clone/checkout logic
- [ ] Add Trivy filesystem scanning support
- [ ] Create scan queue mechanism (Redis/DB)
- [ ] Design feedback/callback system
- [ ] Add authentication for webhook endpoint
- [ ] Create dashboard view for repo scans
- [ ] Document CI/CD integration examples

---

## Phase 2: Advanced Analysis

### Image Layer Analysis

**Priority:** Medium
**Status:** Future

Analyze vulnerabilities by container image layer.

**Features:**
- Layer-by-layer vulnerability breakdown
- Identify which layer introduced vulnerability
- Base image vs application layer distinction
- Image optimization recommendations

**Benefits:**
- Better remediation guidance
- Identify problematic base images
- Reduce image bloat
- Faster vulnerability resolution

**UI Mockup:**
```
Image: myapp:1.0
├── Layer 1 (base) - ubuntu:22.04
│   ├── CVE-2024-001 (CRITICAL)
│   └── CVE-2024-002 (HIGH)
├── Layer 2 - apt install nginx
│   └── CVE-2024-003 (MEDIUM)
└── Layer 3 - app code
    └── (no vulnerabilities)

Recommendation: Update base image to ubuntu:22.04.1
```

### Vulnerability Reachability

**Priority:** Low
**Status:** Future

Analyze whether vulnerabilities are actually reachable/exploitable.

**Features:**
- VEX (Vulnerability Exploitability eXchange) support
- Call graph analysis
- Actual exploitability scoring
- Risk-based prioritization

**Benefits:**
- Reduce false positive noise
- Focus on truly exploitable vulnerabilities
- Better prioritization
- Reduced remediation workload

---

## Phase 3: Enterprise Features

### Multi-Cluster Support

**Priority:** Medium
**Status:** Future

Scan and manage vulnerabilities across multiple Kubernetes clusters.

**Features:**
- Cluster registration and management
- Cross-cluster vulnerability view
- Cluster comparison reports
- Centralized policy management

**Architecture:**
```
┌─────────────┐  ┌─────────────┐  ┌─────────────┐
│  Cluster A  │  │  Cluster B  │  │  Cluster C  │
│   Scanner   │  │   Scanner   │  │   Scanner   │
└──────┬──────┘  └──────┬──────┘  └──────┬──────┘
       │                │                │
       └────────────────┼────────────────┘
                        ▼
               ┌─────────────────┐
               │   Central API   │
               │   & Dashboard   │
               └─────────────────┘
```

### Role-Based Access Control

**Priority:** Medium
**Status:** Future

Implement granular permissions system.

**Roles:**
- **Viewer** - Read-only access to vulnerabilities and reports
- **Analyst** - Can triage and comment
- **Remediator** - Can manage remediations
- **Admin** - Full access including configuration

**Permissions Matrix:**
| Action | Viewer | Analyst | Remediator | Admin |
|--------|--------|---------|------------|-------|
| View vulnerabilities | ✓ | ✓ | ✓ | ✓ |
| Add comments | ✗ | ✓ | ✓ | ✓ |
| Create triage sessions | ✗ | ✓ | ✓ | ✓ |
| Manage remediations | ✗ | ✗ | ✓ | ✓ |
| System configuration | ✗ | ✗ | ✗ | ✓ |

### Advanced Notifications

**Priority:** Low
**Status:** Future

Enhanced notification and alerting system.

**Channels:**
- Email notifications
- Slack integration
- Microsoft Teams integration
- Webhook support
- PagerDuty integration

**Triggers:**
- New critical vulnerability discovered
- SLA breach imminent
- Scan failure
- Bulk vulnerability outbreak

---

## Phase 4: Intelligence & Automation

### Threat Intelligence Integration

**Priority:** Low
**Status:** Future

Integrate external threat intelligence feeds.

**Features:**
- EPSS (Exploit Prediction Scoring System) integration
- KEV (Known Exploited Vulnerabilities) tracking
- Threat actor association
- Active exploitation alerts

### Automated Remediation

**Priority:** Low
**Status:** Future

Automate common remediation actions.

**Features:**
- Auto-create PRs for dependency updates
- Integration with Dependabot/Renovate
- Automated rollback on vulnerability detection
- Policy-based auto-acceptance

---

## Technical Debt

### Planned Improvements

- [ ] Add comprehensive unit tests
- [ ] Implement API rate limiting
- [ ] Add request tracing (OpenTelemetry)
- [ ] Improve error handling consistency
- [ ] Database query optimization
- [ ] Add API versioning strategy
- [ ] Implement caching layer (Redis)
- [ ] Add health check endpoints for all services

### Performance Improvements

- [ ] Implement pagination cursor-based (vs offset)
- [ ] Add database connection pooling
- [ ] Optimize large report generation
- [ ] Add response compression
- [ ] Implement query result caching

---

## Contributing

We welcome contributions! Areas where help is needed:

1. **Documentation** - Improve existing docs, add examples
2. **Testing** - Add unit and integration tests
3. **UI/UX** - Dashboard improvements
4. **Integrations** - New registry types, notification channels

### How to Contribute

1. Check existing issues for planned work
2. Open an issue to discuss new features
3. Fork the repository
4. Create a feature branch
5. Submit a pull request

---

## Feedback

Have ideas for new features? Found a bug?

- Open an issue on GitHub
- Join our community discussions
- Contact the maintainers

---

*Last updated: January 2025*
