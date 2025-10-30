# Trivy Scanner Modernized - Feature Roadmap

## Document Version
- **Version**: 1.0
- **Date**: 2025-10-30
- **Status**: Planning Phase

---

## Table of Contents
1. [Overview](#overview)
2. [Current State](#current-state)
3. [Phase 1: SBOM Export](#phase-1-sbom-export)
4. [Phase 1b: Misconfiguration Scanning](#phase-1b-misconfiguration-scanning-separate-branch)
5. [Phase 2: Image Layer Analysis](#phase-2-image-layer-analysis)
6. [Future: Vulnerability Reachability (VEX)](#future-vulnerability-reachability-vex)
7. [Future: Infrastructure-as-Code Scanning](#future-infrastructure-as-code-scanning)
8. [Implementation Timeline](#implementation-timeline)

---

## Overview

This roadmap outlines planned extensions to the Trivy Scanner Modernized platform, focusing on enhanced security visibility, cost optimization, and shift-left security practices.

### Goals
- **Enhanced Compliance**: SBOM generation for supply chain transparency
- **Proactive Security**: Detect misconfigurations before they reach production
- **Cost Optimization**: Identify and eliminate container image bloat
- **Risk Prioritization**: Focus on exploitable vulnerabilities
- **Shift-Left Security**: Catch issues in development phase

---

## Current State

### Implemented Features
- ✅ Kubernetes cluster vulnerability scanning (`trivy k8s`)
- ✅ Vulnerability management and triage workflows
- ✅ Auto-resolve/reopen functionality
- ✅ Remediation tracking
- ✅ Dashboard with metrics and trends
- ✅ Comprehensive reporting (executive, compliance, SLA)
- ✅ Escalation system with MS Teams integration
- ✅ Workload deduplication
- ✅ Namespace-based organization

### Current Trivy Configuration
```yaml
Scanner Mode: trivy k8s
Scanners: vuln (vulnerabilities only)
Severity Filter: CRITICAL, HIGH
Output Format: JSON
Scan Targets: Kubernetes workloads (Deployments, StatefulSets, Pods, CronJobs)
```

---

## Phase 1: SBOM Export

**Priority**: P1
**Estimated Duration**: 2-3 weeks
**Status**: Planned

### Description
Implement Software Bill of Materials (SBOM) generation and export capabilities to provide comprehensive dependency visibility and enable supply chain security compliance.

### Business Value
- **Compliance**: Meet regulatory requirements (Executive Order 14028, NTIA guidelines)
- **Transparency**: Provide customers/auditors with complete dependency inventory
- **Risk Management**: Track all components and their vulnerabilities
- **License Compliance**: Foundation for license tracking and auditing
- **Vendor Risk**: Assess third-party component risks

### Technical Specifications

#### Scanner Changes
```bash
# Current scan
trivy k8s --scanners vuln --include-namespaces=production

# Extended functionality
# For each unique image discovered, generate SBOM:
trivy image <image-name> --format cyclonedx --output <workload-id>.json
trivy image <image-name> --format spdx --output <workload-id>.json
```

#### Database Schema

```sql
-- Option 1: Store complete SBOM documents
CREATE TABLE sbom_documents (
  id SERIAL PRIMARY KEY,
  workload_id INTEGER REFERENCES workloads(id) ON DELETE CASCADE,
  image_name VARCHAR(500) NOT NULL,
  image_tag VARCHAR(255),
  format VARCHAR(20) NOT NULL,  -- 'cyclonedx' or 'spdx'
  spec_version VARCHAR(10),     -- '1.5', '2.3', etc.
  sbom_data JSONB NOT NULL,     -- Complete SBOM document
  file_hash VARCHAR(64),        -- SHA256 of SBOM content
  generated_at TIMESTAMP DEFAULT NOW(),

  UNIQUE(workload_id, format)
);

-- Option 2: Normalized component storage (recommended)
CREATE TABLE sbom_components (
  id SERIAL PRIMARY KEY,
  workload_id INTEGER REFERENCES workloads(id) ON DELETE CASCADE,

  -- Component identification
  component_name VARCHAR(255) NOT NULL,
  component_version VARCHAR(100) NOT NULL,
  component_type VARCHAR(50),   -- 'library', 'application', 'framework', 'os-package'

  -- Package identifiers
  purl VARCHAR(500),            -- Package URL (unique identifier)
  cpe VARCHAR(500),             -- Common Platform Enumeration

  -- Additional metadata
  license VARCHAR(100),
  supplier VARCHAR(255),
  description TEXT,
  homepage_url VARCHAR(500),

  -- Hashes for integrity
  sha256 VARCHAR(64),

  -- Tracking
  first_detected TIMESTAMP DEFAULT NOW(),
  last_seen TIMESTAMP DEFAULT NOW(),

  UNIQUE(workload_id, purl)
);

CREATE INDEX idx_sbom_components_workload ON sbom_components(workload_id);
CREATE INDEX idx_sbom_components_name ON sbom_components(component_name);
CREATE INDEX idx_sbom_components_license ON sbom_components(license);

-- Link vulnerabilities to SBOM components
ALTER TABLE vulnerabilities
  ADD COLUMN sbom_component_id INTEGER REFERENCES sbom_components(id);

CREATE INDEX idx_vulnerabilities_sbom_component ON vulnerabilities(sbom_component_id);
```

#### API Endpoints

```typescript
// Export SBOM for namespace(s)
GET /api/v1/sbom/export
  Query Parameters:
    - namespaces: string[] (comma-separated or array)
    - format: 'cyclonedx' | 'spdx' | 'csv'
    - includeVulnerabilities: boolean (default: false)
  Response: File download (JSON, XML, or ZIP)

// Get SBOM for specific workload
GET /api/v1/workloads/:id/sbom
  Query Parameters:
    - format: 'cyclonedx' | 'spdx' (default: 'cyclonedx')
  Response: SBOM document (JSON)

// Get consolidated SBOM for namespace
GET /api/v1/namespaces/:name/sbom
  Query Parameters:
    - format: 'cyclonedx' | 'spdx'
    - consolidate: boolean (merge all workloads)
  Response: SBOM document (JSON)

// Component inventory
GET /api/v1/sbom/components
  Query Parameters:
    - namespaces: string[]
    - license: string
    - search: string (component name search)
    - page: number
    - limit: number
  Response: Paginated component list

// Component usage across workloads
GET /api/v1/sbom/components/:purl/usage
  Response: List of workloads using this component
```

#### SBOM Formats

**CycloneDX (Recommended)**
```json
{
  "bomFormat": "CycloneDX",
  "specVersion": "1.5",
  "version": 1,
  "metadata": {
    "timestamp": "2025-10-30T20:00:00Z",
    "component": {
      "type": "container",
      "name": "api-service",
      "version": "v1.0.0",
      "bom-ref": "pkg:k8s/production/deployment/api-service@v1.0.0"
    }
  },
  "components": [
    {
      "type": "library",
      "name": "express",
      "version": "4.18.2",
      "purl": "pkg:npm/express@4.18.2",
      "licenses": [
        {"license": {"id": "MIT"}}
      ],
      "hashes": [
        {"alg": "SHA-256", "content": "abc123..."}
      ]
    }
  ],
  "vulnerabilities": [
    {
      "id": "CVE-2024-1234",
      "source": {"name": "NVD"},
      "ratings": [
        {"severity": "high", "score": 7.5, "method": "CVSSv3"}
      ],
      "affects": [
        {"ref": "pkg:npm/express@4.18.2"}
      ]
    }
  ]
}
```

**SPDX**
```json
{
  "spdxVersion": "SPDX-2.3",
  "dataLicense": "CC0-1.0",
  "SPDXID": "SPDXRef-DOCUMENT",
  "name": "api-service-v1.0.0",
  "documentNamespace": "https://company.com/spdx/api-service-v1.0.0",
  "creationInfo": {
    "created": "2025-10-30T20:00:00Z",
    "creators": ["Tool: Trivy Scanner Modernized"]
  },
  "packages": [
    {
      "SPDXID": "SPDXRef-Package-express",
      "name": "express",
      "versionInfo": "4.18.2",
      "downloadLocation": "https://registry.npmjs.org/express/-/express-4.18.2.tgz",
      "licenseConcluded": "MIT",
      "copyrightText": "Copyright (c) Express Contributors"
    }
  ]
}
```

#### Dashboard Features

**New Page: `/sbom`**

Features:
- Namespace selector (all, production, staging)
- Export buttons (CycloneDX, SPDX, CSV)
- Component inventory table with:
  - Package name and version
  - License type
  - Used in (workload count)
  - Known vulnerabilities
  - Supplier information
- Filters:
  - By license type
  - By package name (search)
  - By workload
  - By vulnerability presence
- Component detail view:
  - Full metadata
  - Vulnerability mapping
  - Usage across workloads
  - License information

#### Implementation Tasks

1. **Scanner Service** (Week 1)
   - [ ] Add SBOM generation per unique image
   - [ ] Store SBOM data to database
   - [ ] Parse and normalize component information
   - [ ] Extract license information
   - [ ] Link components to vulnerabilities

2. **API Service** (Week 1-2)
   - [ ] Implement SBOM export endpoints
   - [ ] Add format conversion (CycloneDX ↔ SPDX)
   - [ ] Create CSV export functionality
   - [ ] Implement component search/filtering
   - [ ] Add component usage tracking

3. **Dashboard** (Week 2-3)
   - [ ] Create SBOM page UI
   - [ ] Implement component inventory table
   - [ ] Add export functionality
   - [ ] Create component detail view
   - [ ] Add filtering and search

4. **Testing & Documentation** (Week 3)
   - [ ] Unit tests for SBOM generation
   - [ ] API endpoint tests
   - [ ] Integration tests
   - [ ] User documentation
   - [ ] API documentation

### Success Criteria
- ✅ SBOM generated for all scanned workloads
- ✅ Export in both CycloneDX and SPDX formats
- ✅ Namespace-filtered exports working
- ✅ Component inventory searchable and filterable
- ✅ Vulnerabilities linked to components
- ✅ Documentation complete

---

## Phase 1b: Misconfiguration Scanning (Separate Branch)

**Priority**: P1 (Parallel Development)
**Estimated Duration**: 3-4 weeks
**Status**: Planned
**Branch**: `feature/misconfiguration-scanning`

### Description
Extend scanning capabilities to detect Kubernetes security misconfigurations, insecure configurations, and policy violations in running workloads.

### Business Value
- **Prevent Attacks**: Block container escapes, privilege escalation
- **Compliance**: CIS Kubernetes Benchmark, NSA/CISA guidelines
- **Cost Control**: Resource limits enforcement
- **Security Posture**: Comprehensive cluster security visibility
- **Incident Prevention**: Catch misconfigurations before exploitation

### Technical Specifications

#### Scanner Changes
```bash
# Current
trivy k8s --scanners vuln --include-namespaces=production

# Extended
trivy k8s --scanners vuln,misconfig --include-namespaces=production
```

#### What Gets Detected

**Security Misconfigurations**
- Container running as root (UID 0)
- Missing security contexts
- Privilege escalation enabled
- Dangerous capabilities (SYS_ADMIN, NET_ADMIN)
- Host network/PID/IPC access
- Insecure volume mounts

**Resource Misconfigurations**
- Missing CPU limits
- Missing memory limits
- Missing CPU requests
- Missing memory requests
- QoS class issues

**Secret Exposure**
- Hardcoded secrets in environment variables
- Secrets in ConfigMaps (should use Secrets)
- Exposed sensitive data

**Network Security**
- Missing NetworkPolicies
- Overly permissive policies
- Public service exposure

**Pod Security**
- Missing Pod Security Standards
- Non-compliant with restricted profile
- Unnecessary privileges

#### Database Schema

```sql
CREATE TABLE misconfigurations (
  id SERIAL PRIMARY KEY,
  workload_id INTEGER REFERENCES workloads(id) ON DELETE CASCADE,
  scan_id INTEGER REFERENCES scans(id) ON DELETE CASCADE,

  -- Misconfiguration details
  check_id VARCHAR(100) NOT NULL,      -- 'KSV001', 'KSV012', 'AVD-KSV-0001'
  title VARCHAR(255) NOT NULL,         -- 'Container running as root'
  severity VARCHAR(20) NOT NULL,       -- 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'
  category VARCHAR(50) NOT NULL,       -- 'Security', 'Resources', 'Network', 'General'

  -- Context
  resource_type VARCHAR(50),           -- 'Deployment', 'Pod', 'ConfigMap'
  container_name VARCHAR(255),
  message TEXT NOT NULL,               -- Detailed explanation
  remediation TEXT,                    -- How to fix

  -- Code reference (if available)
  line_number INTEGER,
  code_snippet TEXT,

  -- Status tracking
  status VARCHAR(20) DEFAULT 'open',   -- 'open', 'accepted', 'fixed'
  false_positive BOOLEAN DEFAULT FALSE,
  acceptance_reason TEXT,
  accepted_by VARCHAR(100),
  accepted_at TIMESTAMP,

  -- Audit
  first_detected TIMESTAMP DEFAULT NOW(),
  last_seen TIMESTAMP DEFAULT NOW(),
  resolved_at TIMESTAMP,
  resolved_by_scan_id INTEGER REFERENCES scans(id),

  UNIQUE(workload_id, check_id, container_name)
);

CREATE INDEX idx_misconfig_status ON misconfigurations(status);
CREATE INDEX idx_misconfig_severity ON misconfigurations(severity);
CREATE INDEX idx_misconfig_category ON misconfigurations(category);
CREATE INDEX idx_misconfig_workload ON misconfigurations(workload_id);
CREATE INDEX idx_misconfig_scan ON misconfigurations(scan_id);

-- Comments for misconfigurations
CREATE TABLE misconfiguration_comments (
  id SERIAL PRIMARY KEY,
  misconfiguration_id INTEGER REFERENCES misconfigurations(id) ON DELETE CASCADE,
  author VARCHAR(100) NOT NULL,
  comment TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);
```

#### API Endpoints

```typescript
// List misconfigurations
GET /api/v1/misconfigurations
  Query Parameters:
    - severity: string[] (CRITICAL, HIGH, MEDIUM, LOW)
    - category: string[] (Security, Resources, Network, General)
    - namespace: string
    - status: string (open, accepted, fixed)
    - workload_id: number
    - page: number
    - limit: number
  Response: Paginated misconfiguration list

// Get specific misconfiguration
GET /api/v1/misconfigurations/:id
  Response: Misconfiguration details with history

// Update misconfiguration status
PATCH /api/v1/misconfigurations/:id/status
  Body: {
    status: 'accepted' | 'fixed',
    reason?: string,
    accepted_by?: string
  }
  Response: Success message

// Mark as false positive
POST /api/v1/misconfigurations/:id/false-positive
  Body: {
    reason: string
  }
  Response: Success message

// Bulk operations
POST /api/v1/misconfigurations/bulk-accept
  Body: {
    ids: number[],
    reason: string,
    accepted_by: string
  }
  Response: Affected count

// Dashboard metrics
GET /api/v1/dashboard/security-posture
  Query Parameters:
    - namespace?: string
  Response: {
    total_issues: number,
    by_severity: {CRITICAL: n, HIGH: n, ...},
    by_category: {Security: n, Resources: n, ...},
    by_status: {open: n, accepted: n, fixed: n},
    top_issues: [{check_id, count, title}],
    trend: {last_7_days: n, last_30_days: n}
  }

// Namespace comparison
GET /api/v1/misconfigurations/by-namespace
  Response: Array of {namespace, critical, high, medium, low, total}

// Check-specific statistics
GET /api/v1/misconfigurations/checks/:check_id/stats
  Response: {
    check_id, title, severity,
    affected_workloads: number,
    namespaces: string[],
    fix_rate: percentage
  }
```

#### Dashboard Features

**New Page: `/security-posture`**

Components:
1. **Overview Cards**
   - Critical/High/Medium/Low counts
   - Trend indicators (↑↓)
   - Top 3 most common issues

2. **Category Breakdown**
   - Security Issues
   - Resource Issues
   - Network Issues
   - General Issues
   - Visual progress bars

3. **Namespace Comparison Table**
   - Namespace | Critical | High | Medium | Total
   - Sortable columns
   - Click to filter

4. **Detailed Findings List**
   - Filterable by severity, category, status
   - Expandable details with:
     - Full description
     - Remediation steps
     - Code snippet (if available)
     - Related workload info
   - Actions: Accept Risk, Mark Fixed, False Positive

5. **Workload Security Score**
   - Per-workload security grade (A-F)
   - Based on number and severity of issues
   - Trend over time

#### Auto-Resolution Logic

Similar to vulnerability auto-resolve:
- If misconfiguration no longer detected in scan → auto-resolve
- If previously resolved misconfiguration reappears → auto-reopen
- System comments for audit trail

#### Implementation Tasks

1. **Scanner Service** (Week 1)
   - [ ] Add `--scanners misconfig` flag
   - [ ] Parse misconfiguration results
   - [ ] Store to database
   - [ ] Implement auto-resolve logic

2. **API Service** (Week 1-2)
   - [ ] Create misconfiguration endpoints
   - [ ] Implement filtering and search
   - [ ] Add status management
   - [ ] Create security posture metrics

3. **Database** (Week 1)
   - [ ] Run migration for new tables
   - [ ] Create indexes
   - [ ] Test constraints

4. **Dashboard** (Week 2-3)
   - [ ] Create security posture page
   - [ ] Build overview cards
   - [ ] Implement findings table
   - [ ] Add filtering UI
   - [ ] Create remediation view

5. **Testing & Documentation** (Week 3-4)
   - [ ] Unit tests
   - [ ] Integration tests
   - [ ] User documentation
   - [ ] Remediation playbooks

### Success Criteria
- ✅ Misconfigurations detected and stored
- ✅ Security posture dashboard functional
- ✅ Status management working
- ✅ Auto-resolve/reopen functioning
- ✅ Namespace filtering working
- ✅ Remediation guidance clear

---

## Phase 2: Image Layer Analysis

**Priority**: P2
**Estimated Duration**: 3-4 weeks
**Status**: Planned

### Description
Analyze container image layers to identify bloat, unnecessary packages, and optimization opportunities. Provide actionable recommendations to reduce image size, attack surface, and costs.

### Business Value
- **Cost Reduction**: Registry storage, bandwidth, deployment time
- **Security**: Smaller attack surface (fewer packages = fewer vulnerabilities)
- **Performance**: Faster image pulls, faster pod startup
- **Best Practices**: Encourage multi-stage builds and optimization
- **Sustainability**: Reduced resource consumption and carbon footprint

### Technical Specifications

#### Scanner Changes
```bash
# Trivy provides layer info in JSON output
trivy image myapp:v1.0 --format json

# Response includes layer analysis
{
  "Metadata": {
    "ImageID": "sha256:abc123...",
    "DiffIDs": ["sha256:layer1", "sha256:layer2"],
    "ImageConfig": {
      "history": [
        {
          "created": "2025-10-30T10:00:00Z",
          "created_by": "/bin/sh -c apt-get update && apt-get install -y gcc",
          "size": 320000000
        }
      ]
    }
  }
}
```

#### What Gets Analyzed

**Bloat Detection**
- Build tools left in production images (gcc, make, etc.)
- Package manager caches (apt, yum, npm)
- Temporary files (/tmp)
- Documentation and man pages
- Development dependencies
- Unnecessary base image packages

**Security Surface**
- Unnecessary packages that increase vulnerability count
- Tools that shouldn't be in production (curl, wget, vim)
- Multiple package managers present
- Outdated base images

**Optimization Opportunities**
- Multi-stage build recommendations
- Slimmer base image alternatives (alpine, distroless)
- Layer consolidation opportunities
- Cache clearing recommendations

#### Database Schema

```sql
CREATE TABLE image_layer_analysis (
  id SERIAL PRIMARY KEY,
  workload_id INTEGER REFERENCES workloads(id) ON DELETE CASCADE,

  -- Image identification
  image_name VARCHAR(500) NOT NULL,
  image_tag VARCHAR(255),
  image_id VARCHAR(100),         -- sha256 hash

  -- Size metrics
  total_size_bytes BIGINT NOT NULL,
  layer_count INTEGER NOT NULL,
  base_image_size_bytes BIGINT,

  -- Analysis results
  layers JSONB NOT NULL,         -- Array of layer details
  bloat_detected_bytes BIGINT DEFAULT 0,
  optimization_potential_bytes BIGINT DEFAULT 0,
  optimization_percentage INTEGER DEFAULT 0,

  -- Findings
  unnecessary_packages TEXT[],
  cache_files_found BOOLEAN DEFAULT FALSE,
  build_tools_found BOOLEAN DEFAULT FALSE,
  temp_files_found BOOLEAN DEFAULT FALSE,
  multi_stage_recommended BOOLEAN DEFAULT FALSE,

  -- Recommendations
  recommended_base_image VARCHAR(255),
  estimated_optimized_size_bytes BIGINT,

  -- Tracking
  analyzed_at TIMESTAMP DEFAULT NOW(),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_layer_analysis_workload ON image_layer_analysis(workload_id);
CREATE INDEX idx_layer_analysis_image ON image_layer_analysis(image_name, image_tag);
CREATE INDEX idx_layer_analysis_bloat ON image_layer_analysis(optimization_percentage);

CREATE TABLE layer_recommendations (
  id SERIAL PRIMARY KEY,
  image_layer_analysis_id INTEGER REFERENCES image_layer_analysis(id) ON DELETE CASCADE,

  -- Recommendation details
  recommendation_type VARCHAR(50) NOT NULL,  -- 'remove_package', 'clear_cache', 'multi_stage', 'change_base'
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  estimated_savings_bytes BIGINT,
  priority VARCHAR(20) NOT NULL,            -- 'high', 'medium', 'low'

  -- Implementation guidance
  dockerfile_snippet TEXT,                   -- Example Dockerfile improvement
  implementation_effort VARCHAR(20),         -- 'low', 'medium', 'high'

  -- Status
  status VARCHAR(20) DEFAULT 'open',         -- 'open', 'implemented', 'wont_fix'
  implemented_at TIMESTAMP,

  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_recommendations_analysis ON layer_recommendations(image_layer_analysis_id);
CREATE INDEX idx_recommendations_priority ON layer_recommendations(priority);
CREATE INDEX idx_recommendations_status ON layer_recommendations(status);
```

#### API Endpoints

```typescript
// Get layer analysis for workload
GET /api/v1/workloads/:id/layer-analysis
  Response: Layer analysis with recommendations

// Get layer analysis for image
GET /api/v1/images/layer-analysis
  Query Parameters:
    - image_name: string
    - image_tag: string
  Response: Layer analysis details

// Cluster-wide optimization metrics
GET /api/v1/dashboard/image-optimization
  Response: {
    total_images: number,
    total_size_gb: number,
    total_bloat_gb: number,
    potential_savings_gb: number,
    estimated_cost_savings_monthly: number,
    top_bloated_images: Array<{name, size, bloat, percentage}>
  }

// Top recommendations across cluster
GET /api/v1/images/top-recommendations
  Query Parameters:
    - limit: number (default: 10)
    - namespace?: string
  Response: Array of most impactful recommendations

// Recommendation details
GET /api/v1/images/recommendations/:id
  Response: Full recommendation with implementation guide

// Mark recommendation as implemented
PATCH /api/v1/images/recommendations/:id/implement
  Body: {
    notes?: string
  }
  Response: Success message

// Namespace comparison
GET /api/v1/images/optimization-by-namespace
  Response: Array of {namespace, total_size, bloat, percentage}
```

#### Dashboard Features

**New Page: `/image-optimization`**

Components:
1. **Cluster-Wide Impact**
   - Total storage used
   - Bloat detected
   - Potential savings (GB and $/month)
   - Deployment time impact

2. **Top Bloated Images Table**
   - Image name and tag
   - Current size
   - Bloat amount
   - Optimization potential
   - Affected workloads count
   - Action buttons

3. **Optimization Recommendations**
   - Grouped by type
   - Estimated savings
   - Implementation effort
   - Number of affected images
   - Priority indicators

4. **Image Detail View**
   - Layer-by-layer breakdown
   - Size visualization
   - Bloat highlights
   - Specific recommendations
   - Example Dockerfile improvements

5. **Progress Tracking**
   - Optimization over time
   - Before/after comparisons
   - Implemented recommendations
   - Cost savings achieved

#### Cost Calculation

```typescript
interface CostCalculation {
  // Storage costs
  registry_storage_cost: number;  // $0.10/GB/month

  // Transfer costs
  deployment_count_monthly: number;
  image_pull_cost: number;        // $0.12/GB egress

  // Compute costs
  faster_startup_seconds: number;
  pod_count: number;
  deploy_frequency_monthly: number;
  compute_cost_per_hour: number;

  // Total
  monthly_savings: number;
}
```

#### Implementation Tasks

1. **Scanner Service** (Week 1)
   - [ ] Extract layer information from Trivy
   - [ ] Implement bloat detection logic
   - [ ] Identify unnecessary packages
   - [ ] Store analysis to database

2. **Analysis Engine** (Week 1-2)
   - [ ] Build tool detection
   - [ ] Cache file detection
   - [ ] Package manager analysis
   - [ ] Multi-stage build detection
   - [ ] Base image recommendations

3. **API Service** (Week 2)
   - [ ] Create layer analysis endpoints
   - [ ] Implement cost calculations
   - [ ] Build recommendation engine
   - [ ] Create aggregation queries

4. **Dashboard** (Week 2-3)
   - [ ] Create optimization page
   - [ ] Build impact metrics
   - [ ] Implement image detail view
   - [ ] Create recommendation cards
   - [ ] Add progress tracking

5. **Testing & Documentation** (Week 3-4)
   - [ ] Unit tests for detection logic
   - [ ] Cost calculation tests
   - [ ] Integration tests
   - [ ] Optimization guides
   - [ ] Best practices documentation

### Success Criteria
- ✅ Layer analysis running for all images
- ✅ Bloat detection accurate
- ✅ Recommendations actionable
- ✅ Cost calculations reasonable
- ✅ Dashboard showing optimization metrics
- ✅ Documentation for implementing recommendations

---

## Future: Vulnerability Reachability (VEX)

**Priority**: P3 (Research Phase)
**Estimated Duration**: TBD
**Status**: Future Consideration

### Description
Implement Vulnerability Exploitability eXchange (VEX) to determine if detected vulnerabilities are actually exploitable in the context of how the code is used. Reduces false positives and enables risk-based prioritization.

### Business Value
- **Reduced Alert Fatigue**: Focus only on exploitable vulnerabilities
- **Better Prioritization**: Fix what matters
- **Resource Optimization**: Don't waste time on non-exploitable issues
- **Accurate Risk Assessment**: True security posture

### Technical Approach

**VEX Analysis**
- Static analysis of code paths
- Determines if vulnerable function is reachable
- Classifies vulnerabilities:
  - `exploitable`: Vulnerable code is called
  - `not_affected`: Vulnerable code exists but not used
  - `under_investigation`: Analysis incomplete

**Example**
```
CVE-2024-1234 in lodash v4.17.21
Vulnerable function: _.template()
Analysis: This function is never called in your codebase
Status: not_affected
Recommendation: Still update when convenient, but not urgent
```

### Research Tasks
- [ ] Evaluate Trivy VEX support maturity
- [ ] Test accuracy of reachability analysis
- [ ] Define integration approach
- [ ] Assess performance impact
- [ ] Create POC implementation

---

## Future: Infrastructure-as-Code Scanning

**Priority**: P3
**Estimated Duration**: 4-5 weeks
**Status**: Future Consideration

### Description
Scan Kustomize manifests, Helm charts, and Kubernetes YAML files BEFORE deployment to catch misconfigurations and security issues in the development phase. Shift-left security approach.

### Business Value
- **Shift-Left Security**: Catch issues before production
- **Developer Feedback**: Immediate feedback in development workflow
- **Policy Enforcement**: Enforce security standards automatically
- **Compliance**: Audit trail of IaC security
- **Incident Prevention**: Block insecure deployments

### What Gets Scanned

**Kustomize Structure**
```
k8s/
├── base/
│   ├── deployment.yaml      # Scanned
│   ├── service.yaml          # Scanned
│   └── kustomization.yaml
├── overlays/
│   ├── production/
│   │   ├── kustomization.yaml
│   │   ├── replicas.yaml    # Scanned
│   │   └── resources.yaml   # Scanned
│   └── staging/
│       └── ...
```

**Scan Commands**
```bash
# Scan base manifests
trivy config k8s/base/ --severity CRITICAL,HIGH

# Scan specific overlay
trivy config k8s/overlays/production/

# Build and scan (what would be deployed)
kubectl kustomize k8s/overlays/production | trivy config --stdin
```

### Integration Points

**1. Pre-Commit Hook**
```bash
#!/bin/bash
# Scan before commit
trivy config k8s/ --exit-code 1 --severity CRITICAL,HIGH
```

**2. CI/CD Pipeline**
```yaml
# GitHub Actions
- name: Scan IaC
  uses: aquasecurity/trivy-action@master
  with:
    scan-type: 'config'
    scan-ref: 'k8s/'
    exit-code: '1'
```

**3. GitOps Integration**
- ArgoCD PreSync hook
- Flux admission webhook
- Block deployment if critical findings

### Technical Specifications

#### Database Schema
```sql
CREATE TABLE iac_scan_results (
  id SERIAL PRIMARY KEY,

  -- Source context
  repository VARCHAR(255),
  branch VARCHAR(100),
  commit_sha VARCHAR(40),
  file_path VARCHAR(500),

  -- Finding details
  check_id VARCHAR(100),
  title VARCHAR(255),
  severity VARCHAR(20),
  category VARCHAR(50),
  message TEXT,
  remediation TEXT,

  -- Code location
  line_start INTEGER,
  line_end INTEGER,
  code_snippet TEXT,

  -- Status
  status VARCHAR(20) DEFAULT 'open',
  false_positive BOOLEAN DEFAULT FALSE,
  suppression_reason TEXT,

  -- Tracking
  scanned_at TIMESTAMP DEFAULT NOW(),
  fixed_in_commit VARCHAR(40),
  fixed_at TIMESTAMP
);
```

#### Dashboard: `/iac-security`

Features:
- Scan results by repository/branch
- File-level findings
- Remediation guidance
- Trend: Are we improving?
- Fix tracking

### Implementation Tasks
- [ ] Scanner integration (trivy config)
- [ ] CI/CD templates
- [ ] Pre-commit hook examples
- [ ] GitOps integration guides
- [ ] Dashboard implementation
- [ ] Policy definition
- [ ] Documentation

---

## Implementation Timeline

### Q1 2025 (January - March)

**Sprint 1-2 (Weeks 1-4): SBOM Export**
- Week 1: Scanner changes + database schema
- Week 2: API endpoints
- Week 3: Dashboard UI
- Week 4: Testing + documentation

**Sprint 3-4 (Weeks 5-8): Misconfiguration Scanning (Parallel)**
- Week 5: Scanner changes + database
- Week 6: API endpoints
- Week 7-8: Security posture dashboard
- Week 8: Testing + documentation

### Q2 2025 (April - June)

**Sprint 5-7 (Weeks 9-12): Image Layer Analysis**
- Week 9: Layer extraction + bloat detection
- Week 10: Analysis engine + recommendations
- Week 11: API endpoints + cost calculations
- Week 12: Dashboard + documentation

**Sprint 8 (Weeks 13-14): Buffer & Refinement**
- Bug fixes
- Performance optimization
- User feedback incorporation

### Q3 2025 (July - September)

**Research & Planning**
- VEX/Reachability evaluation
- IaC scanning design
- User feedback analysis
- Roadmap refinement

**Sprint 9-10 (If prioritized): VEX Implementation**
- Depends on research results

### Q4 2025 (October - December)

**Sprint 11-12 (If prioritized): IaC Scanning**
- Scanner integration
- CI/CD templates
- Dashboard
- Documentation

---

## Success Metrics

### SBOM Export
- [ ] 100% of scanned workloads have SBOM generated
- [ ] Export response time < 5 seconds for namespace
- [ ] User adoption: Used by 80% of teams within 1 month
- [ ] Compliance: Pass audit requirements

### Misconfiguration Scanning
- [ ] Detection rate: >90% of known misconfigurations caught
- [ ] False positive rate: <5%
- [ ] Resolution time: Average 7 days for HIGH severity
- [ ] Adoption: 100% of namespaces scanned

### Image Layer Analysis
- [ ] Cost savings: >$100/month demonstrated
- [ ] Image size reduction: 30% average across cluster
- [ ] Recommendations implemented: >50% within 3 months
- [ ] Developer engagement: 70% view optimization reports

---

## Dependencies

### Technical
- Trivy CLI v0.48.0+ (for latest features)
- PostgreSQL 14+ (JSONB support)
- Kubernetes API access
- Storage for SBOM documents

### Team
- 1 Backend Developer (Scanner + API)
- 1 Frontend Developer (Dashboard)
- 1 DevOps Engineer (Integration)
- QA support

### Infrastructure
- Development environment
- Staging environment (testing)
- CI/CD pipeline
- Registry access for image scanning

---

## Risks & Mitigations

### Risk: Performance Impact
- **Mitigation**: Incremental scanning, caching, async processing

### Risk: Storage Growth
- **Mitigation**: SBOM retention policy, compression, archival

### Risk: False Positives (Misconfiguration)
- **Mitigation**: Tunable policies, false positive marking, policy customization

### Risk: User Adoption
- **Mitigation**: Clear documentation, training, visible ROI demonstration

### Risk: Integration Complexity
- **Mitigation**: Phased rollout, comprehensive testing, rollback plan

---

## Review & Updates

This roadmap will be reviewed quarterly and updated based on:
- User feedback
- Security landscape changes
- Technology advancements
- Business priorities
- Resource availability

**Next Review Date**: 2025-01-30

---

## Appendix

### References
- [Trivy Documentation](https://aquasecurity.github.io/trivy/)
- [CycloneDX Specification](https://cyclonedx.org/)
- [SPDX Specification](https://spdx.dev/)
- [Kubernetes Security Best Practices](https://kubernetes.io/docs/concepts/security/)
- [NIST SBOM Guidelines](https://www.nist.gov/itl/executive-order-improving-nations-cybersecurity/software-security-supply-chains)

### Change Log
- 2025-10-30: Initial roadmap created (v1.0)
