# API Reference

Complete REST API documentation for Trivy Scanner.

## Base URL

```
http://localhost:3001/api/v1
```

## Authentication

Currently, the API does not require authentication. See [Roadmap](./roadmap.md) for planned OAuth2 integration.

## Response Format

All responses are JSON formatted:

```json
{
  "data": [...],
  "pagination": {
    "page": 1,
    "limit": 50,
    "total": 100,
    "total_pages": 2,
    "has_next": true,
    "has_prev": false
  }
}
```

Error responses:

```json
{
  "error": "Error message",
  "details": ["Validation error details"]
}
```

---

## Health Check

### GET /health

Check API health status.

**Response:**
```json
{
  "status": "ok"
}
```

---

## Vulnerabilities

### GET /vulnerabilities

List vulnerabilities with filtering and pagination.

**Query Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `severity` | string[] | Filter by severity (CRITICAL, HIGH, MEDIUM, LOW, UNKNOWN) |
| `status` | string[] | Filter by status (open, triaged, resolved, false_positive, accepted_risk) |
| `namespace` | string | Filter by Kubernetes namespace |
| `scanner_type` | string | Filter by scanner type |
| `search` | string | Search CVE ID, package name, or title |
| `page` | number | Page number (default: 1) |
| `limit` | number | Items per page (default: 50, max: 100) |
| `sort_by` | string | Sort field (severity, first_detected, last_seen, cve_id) |
| `sort_order` | string | Sort order (asc, desc) |

**Example:**
```bash
curl "http://localhost:3001/api/v1/vulnerabilities?severity=CRITICAL&status=open&page=1&limit=25"
```

**Response:**
```json
{
  "data": [
    {
      "id": 1,
      "cve_id": "CVE-2024-1234",
      "package_name": "openssl",
      "package_version": "1.1.1",
      "severity": "CRITICAL",
      "title": "Buffer overflow in OpenSSL",
      "description": "...",
      "primary_url": "https://nvd.nist.gov/vuln/detail/CVE-2024-1234",
      "fixed_version": "1.1.2",
      "first_detected": "2024-01-15T10:00:00Z",
      "last_seen": "2024-01-20T10:00:00Z",
      "status": "open",
      "affected_workloads": 5,
      "image_names": "nginx:1.21, myapp:latest"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 25,
    "total": 150,
    "total_pages": 6,
    "has_next": true,
    "has_prev": false
  }
}
```

### GET /vulnerabilities/:id

Get vulnerability details with affected workloads.

**Response:**
```json
{
  "id": 1,
  "cve_id": "CVE-2024-1234",
  "package_name": "openssl",
  "package_version": "1.1.1",
  "severity": "CRITICAL",
  "title": "Buffer overflow in OpenSSL",
  "description": "A buffer overflow vulnerability...",
  "primary_url": "https://nvd.nist.gov/vuln/detail/CVE-2024-1234",
  "published_date": "2024-01-10T00:00:00Z",
  "fixed_version": "1.1.2",
  "cvss_score": 9.8,
  "first_detected": "2024-01-15T10:00:00Z",
  "last_seen": "2024-01-20T10:00:00Z",
  "workloads": [
    {
      "id": 1,
      "namespace": "production",
      "name": "web-server",
      "kind": "Deployment",
      "image_name": "nginx",
      "image_tag": "1.21",
      "instance_status": "open"
    }
  ]
}
```

### PATCH /vulnerabilities/:id/status

Update vulnerability status.

**Request Body:**
```json
{
  "status": "resolved"
}
```

**Valid status values:** `open`, `triaged`, `resolved`, `false_positive`, `accepted_risk`

**Response:**
```json
{
  "message": "Status updated successfully"
}
```

### GET /vulnerabilities/:id/triage-info

Get triage information for a vulnerability.

**Response:**
```json
{
  "decision_id": 1,
  "triage_status": "needs_remediation",
  "triage_notes": "Needs urgent fix",
  "assigned_to": "dev-team",
  "target_date": "2024-02-01",
  "decision_date": "2024-01-15T10:00:00Z",
  "session_date": "2024-01-15",
  "attendees": ["alice", "bob"],
  "remediation_id": 1,
  "remediation_status": "in_progress",
  "remediation_priority": "high"
}
```

### POST /vulnerabilities/auto-resolve

Trigger auto-resolution of old vulnerabilities.

**Request Body:**
```json
{
  "grace_period_days": 30,
  "dry_run": true
}
```

**Response:**
```json
{
  "resolved": 0,
  "candidates": [
    {
      "id": 1,
      "cve_id": "CVE-2024-1234",
      "package_name": "openssl",
      "last_seen": "2023-12-01T10:00:00Z"
    }
  ]
}
```

### POST /vulnerabilities/:id/reopen

Reopen an auto-resolved vulnerability.

**Response:**
```json
{
  "message": "Vulnerability reopened successfully"
}
```

---

## Comments

### GET /vulnerabilities/:id/comments

Get comments for a vulnerability.

**Response:**
```json
{
  "data": [
    {
      "id": 1,
      "vulnerability_id": 1,
      "author": "security-team",
      "comment": "Reviewed in triage session",
      "comment_type": "triage",
      "created_at": "2024-01-15T10:00:00Z"
    }
  ]
}
```

### POST /vulnerabilities/:id/comments

Add a comment to a vulnerability.

**Request Body:**
```json
{
  "comment": "Fix scheduled for next sprint",
  "comment_type": "triage",
  "author": "alice"
}
```

**Valid comment_type values:** `triage`, `escalation`, `resolution`

**Response:**
```json
{
  "id": 2,
  "vulnerability_id": 1,
  "author": "alice",
  "comment": "Fix scheduled for next sprint",
  "comment_type": "triage",
  "created_at": "2024-01-16T10:00:00Z"
}
```

### DELETE /vulnerabilities/:id/comments/:commentId

Delete a comment.

**Response:**
```json
{
  "message": "Comment deleted successfully"
}
```

---

## Triage Sessions

### GET /triage/sessions

List all triage sessions.

**Response:**
```json
{
  "data": [
    {
      "id": 1,
      "session_date": "2024-01-15",
      "attendees": ["alice", "bob"],
      "status": "COMPLETED",
      "notes": "Weekly triage meeting",
      "prep_lead": "alice",
      "created_at": "2024-01-15T09:00:00Z"
    }
  ]
}
```

### GET /triage/sessions/:id

Get triage session with decisions.

**Response:**
```json
{
  "id": 1,
  "session_date": "2024-01-15",
  "attendees": ["alice", "bob"],
  "status": "COMPLETED",
  "notes": "Weekly triage meeting",
  "prep_lead": "alice",
  "prep_notes": "Focus on critical items",
  "decisions": [
    {
      "id": 1,
      "vulnerability_id": 1,
      "status": "needs_remediation",
      "assigned_to": "dev-team",
      "target_date": "2024-02-01",
      "priority": "high",
      "notes": "Urgent fix required"
    }
  ],
  "created_at": "2024-01-15T09:00:00Z"
}
```

### POST /triage/sessions

Create a new triage session.

**Request Body:**
```json
{
  "session_date": "2024-01-22",
  "attendees": ["alice", "bob", "charlie"],
  "prep_lead": "alice",
  "prep_notes": "Review new critical vulnerabilities",
  "notes": "Weekly security triage"
}
```

**Response:**
```json
{
  "id": 2,
  "session_date": "2024-01-22",
  "attendees": ["alice", "bob", "charlie"],
  "status": "PREPARING",
  "prep_lead": "alice",
  "created_at": "2024-01-20T10:00:00Z"
}
```

### PATCH /triage/sessions/:id

Update triage session.

**Request Body:**
```json
{
  "attendees": ["alice", "bob", "charlie", "dave"],
  "notes": "Updated notes"
}
```

### PATCH /triage/sessions/:id/status

Update session status.

**Request Body:**
```json
{
  "status": "ACTIVE"
}
```

**Valid status values:** `PREPARING`, `ACTIVE`, `COMPLETED`, `CANCELLED`

### DELETE /triage/sessions/:id

Delete a triage session.

### POST /triage/sessions/:id/complete

Complete a triage session.

**Response:**
```json
{
  "message": "Session completed",
  "metrics": {
    "total_reviewed": 25,
    "needs_remediation": 10,
    "accepted_risk": 5,
    "false_positive": 3,
    "duration_minutes": 45
  }
}
```

---

## Triage Decisions

### GET /triage/sessions/:id/decisions

Get decisions for a session.

### POST /triage/decisions

Create a triage decision.

**Request Body:**
```json
{
  "session_id": 1,
  "vulnerability_id": 1,
  "status": "needs_remediation",
  "assigned_to": "dev-team",
  "target_date": "2024-02-01",
  "priority": "high",
  "notes": "Critical fix needed"
}
```

**Valid status values:** `accepted_risk`, `false_positive`, `needs_remediation`, `duplicate`

---

## Triage Preparations

### GET /triage/sessions/:id/preparations

Get preparations for a session.

### POST /triage/preparations

Create a preparation.

**Request Body:**
```json
{
  "triage_session_id": 1,
  "vulnerability_id": 1,
  "reason": "New critical CVE",
  "priority": "high",
  "suggested_action": "needs_remediation"
}
```

### DELETE /triage/preparations/:id

Delete a preparation.

---

## Bulk Operations

### GET /triage/sessions/:id/bulk-plans

Get bulk plans for a session.

### POST /triage/bulk-plans

Create a bulk plan.

**Request Body:**
```json
{
  "triage_session_id": 1,
  "action_type": "accepted_risk",
  "criteria": {
    "severity": "LOW",
    "namespace": "development"
  }
}
```

### POST /triage/bulk-plans/:planId/execute

Execute a bulk plan.

---

## Triage Reports

### GET /triage/report

Get triage report for preparation.

**Query Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `days` | number | Days to look back (default: 30) |
| `namespace` | string | Filter by namespace |

---

## Remediations

### GET /remediations/vulnerability/:vulnerabilityId

Get remediation history for a vulnerability.

### GET /remediations/:id

Get specific remediation with comments.

### PATCH /remediations/:id

Update remediation.

**Request Body:**
```json
{
  "status": "in_progress",
  "assigned_to": "alice",
  "target_date": "2024-02-15",
  "priority": "critical",
  "notes": "Working on fix"
}
```

**Valid status values:** `planned`, `in_progress`, `completed`, `abandoned`

### GET /remediations/:id/comments

Get remediation comments.

### POST /remediations/:id/comments

Add remediation comment.

**Request Body:**
```json
{
  "author": "alice",
  "comment": "PR submitted for review"
}
```

### GET /remediations/statistics

Get remediation statistics.

**Response:**
```json
{
  "total_active": 25,
  "by_status": {
    "planned": 10,
    "in_progress": 15,
    "completed": 50,
    "abandoned": 5
  },
  "by_priority": {
    "critical": 5,
    "high": 10,
    "medium": 8,
    "low": 2
  },
  "avg_resolution_days": 12.5
}
```

### GET /remediations/overdue

Get overdue remediations.

---

## Escalations

### GET /escalations

List all escalations.

### POST /escalations

Create an escalation.

**Request Body:**
```json
{
  "vulnerability_id": 1,
  "escalation_level": 2,
  "escalated_by": "alice",
  "reason": "Blocked on vendor fix"
}
```

### PATCH /escalations/:id

Update escalation.

**Request Body:**
```json
{
  "status": "resolved"
}
```

---

## Dashboard & Metrics

### GET /dashboard/metrics

Get dashboard metrics.

**Response:**
```json
{
  "total_vulnerabilities": 500,
  "total_active_vulnerabilities": 350,
  "by_severity": {
    "CRITICAL": 25,
    "HIGH": 75,
    "MEDIUM": 150,
    "LOW": 100,
    "UNKNOWN": 0
  },
  "by_status": {
    "open": 200,
    "triaged": 100,
    "resolved": 150,
    "false_positive": 25,
    "accepted_risk": 25
  },
  "recent_scans": 168,
  "active_escalations": 5,
  "avg_resolution_time_days": 14,
  "auto_resolved_last_7_days": 10,
  "manually_resolved_last_7_days": 25
}
```

### GET /dashboard/trends

Get vulnerability trends.

**Query Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `days` | number | Number of days (default: 30) |

**Response:**
```json
{
  "data": [
    {
      "date": "2024-01-15",
      "total": 500,
      "critical": 25,
      "high": 75,
      "medium": 150,
      "low": 100
    }
  ]
}
```

### GET /dashboard/sla

Get SLA metrics.

**Response:**
```json
{
  "critical_sla_compliance": 85.5,
  "high_sla_compliance": 92.3,
  "overdue_critical": 3,
  "overdue_high": 7,
  "avg_time_to_triage": 24,
  "escalation_rate": 5
}
```

### GET /dashboard/namespaces

Get list of all namespaces.

**Response:**
```json
{
  "data": ["production", "staging", "development", "default"]
}
```

---

## Reports

### GET /reports/executive-summary

Get executive summary report.

### GET /reports/vulnerabilities

Get vulnerability report.

**Query Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `startDate` | date | Start date (ISO 8601) |
| `endDate` | date | End date (ISO 8601) |
| `severities` | string[] | Filter by severities |
| `namespaces` | string[] | Filter by namespaces |
| `format` | string | Output format (json, csv) |

### GET /reports/trends

Get trends report.

**Query Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `days` | number | Number of days |
| `granularity` | string | daily, weekly, monthly |
| `namespace` | string | Filter by namespace |

### GET /reports/compliance

Get compliance report.

### GET /reports/risk-assessment

Get risk assessment report.

### GET /reports/sla-performance

Get SLA performance report.

### GET /reports/namespace-comparison

Get namespace comparison report.

---

## Scans

### GET /scans

List recent scans.

### GET /scans/:id

Get scan details.

### POST /scans/ingest

Ingest scan results (used by scanner service).

**Request Body:**
```json
{
  "namespace": "production",
  "workloads": [
    {
      "name": "web-server",
      "kind": "Deployment",
      "namespace": "production",
      "image_name": "nginx",
      "image_tag": "1.21",
      "vulnerabilities": [
        {
          "cve_id": "CVE-2024-1234",
          "package_name": "openssl",
          "package_version": "1.1.1",
          "severity": "CRITICAL",
          "title": "Buffer overflow",
          "fixed_version": "1.1.2",
          "status": "open"
        }
      ]
    }
  ],
  "trivy_version": "0.48.0"
}
```

---

## Error Codes

| Status | Description |
|--------|-------------|
| 200 | Success |
| 201 | Created |
| 400 | Bad Request (validation error) |
| 404 | Not Found |
| 500 | Internal Server Error |

## Rate Limiting

Currently no rate limiting is implemented. See [Roadmap](./roadmap.md) for planned features.
