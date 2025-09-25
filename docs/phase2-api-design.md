# Phase 2: Cluster Security Posture Management API Design

## Overview

This document defines the API endpoints for Phase 2 cluster security posture management capabilities, extending the existing vulnerability-focused API with configuration scanning, compliance monitoring, and risk assessment features.

## New API Endpoints

### Configuration Scanning

#### POST /api/v1/posture/scan
Trigger a new configuration posture scan

**Request Body:**
```json
{
  "namespace": "string|null", // null for cluster-wide scan
  "scan_type": "config|rbac|network-policy|pod-security",
  "policy_framework": "cis-k8s|nist-sp-800-190|pod-security-standards",
  "scan_config": {
    "include_namespaces": ["default", "kube-system"],
    "exclude_namespaces": ["kube-public"],
    "resource_types": ["Deployment", "Service", "ConfigMap"],
    "severity_filter": ["CRITICAL", "HIGH"]
  }
}
```

**Response:**
```json
{
  "scan_id": 123,
  "status": "running",
  "message": "Configuration scan started successfully"
}
```

#### GET /api/v1/posture/scans
List configuration scans with filtering

**Query Parameters:**
- `status`: running|completed|failed
- `scan_type`: config|rbac|network-policy|pod-security
- `namespace`: string
- `limit`: number (default: 50)
- `offset`: number (default: 0)

**Response:**
```json
{
  "scans": [
    {
      "id": 123,
      "namespace": "production",
      "scan_label": "scheduled-config-scan",
      "scan_type": "config",
      "status": "completed",
      "started_at": "2025-01-15T10:00:00Z",
      "completed_at": "2025-01-15T10:15:00Z",
      "policy_framework": "cis-k8s",
      "total_checks": 45,
      "passed_checks": 38,
      "failed_checks": 7,
      "risk_score": 2.3
    }
  ],
  "total": 156,
  "limit": 50,
  "offset": 0
}
```

#### GET /api/v1/posture/scans/{id}
Get detailed scan results

**Response:**
```json
{
  "scan": {
    "id": 123,
    "namespace": "production",
    "scan_type": "config",
    "status": "completed",
    "risk_score": 2.3,
    "findings_summary": {
      "CRITICAL": 2,
      "HIGH": 5,
      "MEDIUM": 12,
      "LOW": 8
    }
  },
  "findings": [
    {
      "id": 456,
      "policy": {
        "id": "CIS-1.2.1",
        "name": "Ensure that anonymous auth is not enabled",
        "framework": "cis-k8s",
        "severity": "CRITICAL"
      },
      "resource": {
        "namespace": "production",
        "name": "api-deployment",
        "kind": "Deployment"
      },
      "status": "open",
      "message": "Anonymous authentication is enabled on API server",
      "current_value": {"anonymous-auth": true},
      "expected_value": {"anonymous-auth": false},
      "first_detected": "2025-01-15T10:05:00Z"
    }
  ]
}
```

### Configuration Findings Management

#### GET /api/v1/posture/findings
List configuration findings with filtering

**Query Parameters:**
- `status`: open|resolved|accepted_risk|false_positive
- `severity`: CRITICAL|HIGH|MEDIUM|LOW
- `namespace`: string
- `resource_kind`: Deployment|Service|ConfigMap|etc
- `policy_framework`: cis-k8s|nist-sp-800-190|pod-security-standards
- `limit`: number
- `offset`: number

#### PUT /api/v1/posture/findings/{id}
Update finding status

**Request Body:**
```json
{
  "status": "resolved|accepted_risk|false_positive",
  "resolution_comment": "Fixed by updating deployment configuration",
  "resolved_by": "security-team@company.com"
}
```

#### GET /api/v1/posture/findings/{id}/history
Get finding history and status changes

### RBAC Analysis

#### GET /api/v1/posture/rbac/analysis
Get RBAC analysis results

**Query Parameters:**
- `namespace`: string
- `risk_level`: CRITICAL|HIGH|MEDIUM|LOW
- `subject_type`: User|ServiceAccount|Group

**Response:**
```json
{
  "analysis": [
    {
      "id": 789,
      "subject": {
        "kind": "ServiceAccount",
        "name": "admin-sa",
        "namespace": "kube-system"
      },
      "role": {
        "kind": "ClusterRole",
        "name": "cluster-admin"
      },
      "risk_level": "CRITICAL",
      "risk_reason": "Service account has cluster-admin privileges",
      "is_excessive": true,
      "is_privileged": true,
      "permissions": [
        {
          "apiGroups": ["*"],
          "resources": ["*"],
          "verbs": ["*"]
        }
      ]
    }
  ]
}
```

#### GET /api/v1/posture/rbac/recommendations
Get RBAC privilege reduction recommendations

### Network Policy Analysis

#### GET /api/v1/posture/network-policies
Get network policy analysis

**Response:**
```json
{
  "findings": [
    {
      "id": 101,
      "namespace": "production",
      "finding_type": "missing-network-policy",
      "risk_level": "HIGH",
      "description": "Pods in production namespace have no network restrictions",
      "affected_pods": [
        {"name": "api-pod-1", "labels": {"app": "api"}},
        {"name": "api-pod-2", "labels": {"app": "api"}}
      ],
      "recommended_policy": {
        "apiVersion": "networking.k8s.io/v1",
        "kind": "NetworkPolicy",
        "metadata": {"name": "api-network-policy"},
        "spec": {
          "podSelector": {"matchLabels": {"app": "api"}},
          "policyTypes": ["Ingress", "Egress"]
        }
      }
    }
  ]
}
```

### Compliance Reports

#### GET /api/v1/posture/compliance
Get compliance assessment results

**Query Parameters:**
- `framework`: cis-k8s|nist-sp-800-190|pci-dss
- `namespace`: string
- `date_from`: ISO date
- `date_to`: ISO date

**Response:**
```json
{
  "assessments": [
    {
      "id": 202,
      "framework": "cis-k8s",
      "namespace": "production",
      "assessment_date": "2025-01-15T10:00:00Z",
      "overall_score": 8.2,
      "compliance_percentage": 82.0,
      "total_controls": 50,
      "passed_controls": 41,
      "failed_controls": 9,
      "findings_summary": {
        "CRITICAL": 2,
        "HIGH": 3,
        "MEDIUM": 4,
        "LOW": 0
      }
    }
  ]
}
```

#### POST /api/v1/posture/compliance/assess
Trigger new compliance assessment

**Request Body:**
```json
{
  "framework": "cis-k8s",
  "namespace": "production",
  "assessment_config": {
    "include_controls": ["1.2.1", "1.2.2"],
    "exclude_controls": ["4.1.1"]
  }
}
```

### Baselines and Drift Detection

#### POST /api/v1/posture/baselines
Create or update resource baseline

**Request Body:**
```json
{
  "namespace": "production",
  "resource_name": "api-deployment",
  "resource_kind": "Deployment",
  "baseline_config": {
    "spec": {
      "replicas": 3,
      "template": {
        "spec": {
          "securityContext": {
            "runAsNonRoot": true,
            "runAsUser": 1000
          }
        }
      }
    }
  }
}
```

#### GET /api/v1/posture/drift
Get configuration drift analysis

**Query Parameters:**
- `namespace`: string
- `resource_kind`: string
- `risk_impact`: CRITICAL|HIGH|MEDIUM|LOW|INFO
- `days`: number (default: 7)

**Response:**
```json
{
  "drift_analysis": [
    {
      "id": 303,
      "resource": {
        "namespace": "production",
        "name": "api-deployment",
        "kind": "Deployment"
      },
      "drift_type": "modified",
      "field_path": "spec.template.spec.securityContext.runAsUser",
      "baseline_value": 1000,
      "current_value": 0,
      "risk_impact": "HIGH",
      "detected_at": "2025-01-15T14:30:00Z"
    }
  ]
}
```

### Risk Assessment

#### GET /api/v1/posture/risk-assessment
Get comprehensive security posture risk assessment

**Response:**
```json
{
  "risk_assessment": {
    "overall_risk_score": 6.8,
    "risk_level": "MEDIUM",
    "assessment_date": "2025-01-15T15:00:00Z",
    "categories": {
      "configuration": {
        "score": 7.2,
        "critical_issues": 3,
        "high_issues": 8
      },
      "rbac": {
        "score": 5.4,
        "critical_issues": 1,
        "high_issues": 4
      },
      "network_security": {
        "score": 8.1,
        "critical_issues": 0,
        "high_issues": 2
      },
      "pod_security": {
        "score": 6.9,
        "critical_issues": 2,
        "high_issues": 6
      }
    },
    "trending": {
      "direction": "improving",
      "change_percentage": 12.5,
      "days_analyzed": 30
    }
  }
}
```

### Remediation and Actions

#### POST /api/v1/posture/remediate
Generate remediation scripts or apply fixes

**Request Body:**
```json
{
  "finding_ids": [456, 789, 101],
  "action": "generate_yaml|generate_script|apply_fix",
  "dry_run": true
}
```

**Response:**
```json
{
  "remediation": {
    "action": "generate_yaml",
    "dry_run": true,
    "scripts": [
      {
        "finding_id": 456,
        "resource": "Deployment/api-deployment",
        "yaml": "apiVersion: apps/v1\nkind: Deployment\n..."
      }
    ],
    "estimated_impact": {
      "pods_affected": 6,
      "services_affected": 2,
      "downtime_minutes": 0
    }
  }
}
```

### Dashboard and Metrics

#### GET /api/v1/posture/dashboard
Get posture dashboard metrics

**Response:**
```json
{
  "dashboard": {
    "summary": {
      "total_resources": 1250,
      "compliant_resources": 1008,
      "non_compliant_resources": 242,
      "compliance_percentage": 80.6
    },
    "severity_breakdown": {
      "CRITICAL": 12,
      "HIGH": 48,
      "MEDIUM": 126,
      "LOW": 56
    },
    "trends": {
      "weekly_change": -15,
      "monthly_change": -67
    },
    "top_violations": [
      {
        "policy_id": "CIS-4.1.1",
        "policy_name": "Service account tokens mounted unnecessarily",
        "violation_count": 23
      }
    ]
  }
}
```

## Error Handling

All endpoints follow the existing API error response format:

```json
{
  "error": "Bad Request",
  "message": "Invalid scan configuration: missing policy_framework",
  "details": {
    "field": "policy_framework",
    "code": "VALIDATION_ERROR"
  }
}
```

## Authentication and Authorization

All posture management endpoints require authentication and appropriate RBAC permissions:

- `posture:scan:create` - Trigger configuration scans
- `posture:scan:read` - View scan results
- `posture:findings:read` - View configuration findings
- `posture:findings:update` - Update finding status
- `posture:compliance:read` - View compliance reports
- `posture:baseline:create` - Create/update baselines
- `posture:remediate:execute` - Execute remediation actions

## Rate Limiting

Configuration scanning endpoints are subject to rate limiting:
- Scan trigger: 10 requests per hour per user
- Data retrieval: 1000 requests per hour per user
- Remediation actions: 50 requests per hour per user