# Database Schema

PostgreSQL database schema documentation for Trivy Scanner.

## Entity Relationship Diagram

```
┌─────────────────┐       ┌─────────────────────────┐       ┌─────────────────┐
│     scans       │       │    vulnerabilities      │       │    workloads    │
├─────────────────┤       ├─────────────────────────┤       ├─────────────────┤
│ id (PK)         │       │ id (PK)                 │       │ id (PK)         │
│ namespace       │       │ cve_id                  │       │ scan_id (FK)    │
│ scan_label      │       │ package_name            │       │ namespace       │
│ status          │       │ package_version         │       │ name            │
│ started_at      │       │ severity                │       │ kind            │
│ completed_at    │       │ title                   │       │ image_name      │
│ trivy_version   │       │ description             │       │ image_tag       │
│ scan_config     │       │ primary_url             │       │ created_at      │
│ created_at      │       │ published_date          │       └────────┬────────┘
└─────────────────┘       │ fixed_version           │                │
                          │ cvss_score              │                │
                          │ scanner_type            │                │
                          │ first_detected          │                │
                          │ last_seen               │                │
                          │ created_at              │                │
                          └────────────┬────────────┘                │
                                       │                              │
                                       │                              │
                          ┌────────────┴──────────────────────────────┴───┐
                          │          vulnerability_instances              │
                          ├───────────────────────────────────────────────┤
                          │ id (PK)                                       │
                          │ vulnerability_id (FK)                         │
                          │ workload_id (FK)                              │
                          │ scan_id (FK)                                  │
                          │ status                                        │
                          │ resolved_at                                   │
                          │ resolution_type                               │
                          │ resolution_reason                             │
                          │ created_at                                    │
                          │ updated_at                                    │
                          └───────────────────────────────────────────────┘
```

## Core Tables

### scans

Tracks individual scan executions.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | SERIAL | No | auto | Primary key |
| namespace | VARCHAR(255) | Yes | - | Scanned namespace |
| scan_label | VARCHAR(255) | Yes | - | Human-readable label |
| status | VARCHAR(50) | Yes | 'running' | running, completed, failed |
| started_at | TIMESTAMP | Yes | NOW() | Scan start time |
| completed_at | TIMESTAMP | Yes | - | Scan completion time |
| trivy_version | VARCHAR(50) | Yes | - | Trivy version used |
| scan_config | JSONB | Yes | - | Scan configuration |
| created_at | TIMESTAMP | Yes | NOW() | Record creation time |
| updated_at | TIMESTAMP | Yes | - | Last update time |

**Indexes:**
- Primary key on `id`

### vulnerabilities

Stores unique vulnerability definitions (CVEs).

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | SERIAL | No | auto | Primary key |
| cve_id | VARCHAR(50) | No | - | CVE identifier |
| package_name | VARCHAR(255) | No | - | Affected package |
| package_version | VARCHAR(100) | Yes | - | Affected version |
| severity | VARCHAR(20) | No | - | CRITICAL/HIGH/MEDIUM/LOW/UNKNOWN |
| title | TEXT | Yes | - | Short description |
| description | TEXT | Yes | - | Full description |
| primary_url | TEXT | Yes | - | Reference URL |
| published_date | TIMESTAMP | Yes | - | CVE publish date |
| fixed_version | VARCHAR(100) | Yes | - | Version with fix |
| cvss_score | DECIMAL(3,1) | Yes | - | CVSS score |
| scanner_type | VARCHAR(50) | Yes | 'trivy' | Scanner that found it |
| first_detected | TIMESTAMP | Yes | NOW() | First seen in scans |
| last_seen | TIMESTAMP | Yes | NOW() | Last seen in scans |
| created_at | TIMESTAMP | Yes | NOW() | Record creation time |
| updated_at | TIMESTAMP | Yes | - | Last update time |

**Indexes:**
- Primary key on `id`
- Unique on `(cve_id, package_name, package_version)`

### workloads

Stores Kubernetes workload information.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | SERIAL | No | auto | Primary key |
| scan_id | INTEGER | Yes | - | FK to scans |
| namespace | VARCHAR(255) | No | - | K8s namespace |
| name | VARCHAR(255) | No | - | Workload name |
| kind | VARCHAR(50) | No | - | Deployment/StatefulSet/etc |
| image_name | VARCHAR(500) | Yes | - | Container image |
| image_tag | VARCHAR(255) | Yes | - | Image tag |
| image_created | TIMESTAMP | Yes | - | Image creation date |
| base_image_created | TIMESTAMP | Yes | - | Base image date |
| created_at | TIMESTAMP | Yes | NOW() | Record creation time |

**Indexes:**
- Primary key on `id`
- FK on `scan_id` references `scans(id)`

### vulnerability_instances

Links vulnerabilities to workloads with status tracking.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | SERIAL | No | auto | Primary key |
| vulnerability_id | INTEGER | No | - | FK to vulnerabilities |
| workload_id | INTEGER | No | - | FK to workloads |
| scan_id | INTEGER | Yes | - | FK to scans |
| status | VARCHAR(50) | Yes | 'open' | open/triaged/resolved/false_positive/accepted_risk |
| resolved_at | TIMESTAMP | Yes | - | Resolution timestamp |
| resolution_type | VARCHAR(50) | Yes | - | auto/manual |
| resolution_reason | TEXT | Yes | - | Reason for resolution |
| created_at | TIMESTAMP | Yes | NOW() | Record creation time |
| updated_at | TIMESTAMP | Yes | - | Last update time |

**Indexes:**
- Primary key on `id`
- FK on `vulnerability_id` references `vulnerabilities(id)`
- FK on `workload_id` references `workloads(id)`
- FK on `scan_id` references `scans(id)`

### comments

Stores comments on vulnerabilities.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | SERIAL | No | auto | Primary key |
| vulnerability_id | INTEGER | No | - | FK to vulnerabilities |
| author | VARCHAR(100) | No | - | Comment author |
| comment | TEXT | No | - | Comment text |
| comment_type | VARCHAR(50) | No | - | triage/escalation/resolution |
| created_at | TIMESTAMP | Yes | NOW() | Record creation time |

**Indexes:**
- Primary key on `id`
- FK on `vulnerability_id` references `vulnerabilities(id)`

### escalations

Tracks escalated vulnerabilities.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | SERIAL | No | auto | Primary key |
| vulnerability_id | INTEGER | No | - | FK to vulnerabilities |
| escalation_level | INTEGER | No | - | 1-5 escalation level |
| escalated_by | VARCHAR(100) | Yes | - | Who escalated |
| reason | VARCHAR(500) | Yes | - | Escalation reason |
| status | VARCHAR(50) | Yes | 'open' | Escalation status |
| escalated_at | TIMESTAMP | Yes | NOW() | Escalation time |
| created_at | TIMESTAMP | Yes | NOW() | Record creation time |

**Indexes:**
- Primary key on `id`
- FK on `vulnerability_id` references `vulnerabilities(id)`

## Triage Tables

### triage_sessions

Stores triage meeting sessions.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | SERIAL | No | auto | Primary key |
| session_date | DATE | No | - | Session date |
| attendees | TEXT[] | Yes | - | List of attendees |
| status | VARCHAR(50) | Yes | 'PREPARING' | PREPARING/ACTIVE/COMPLETED/CANCELLED |
| notes | TEXT | Yes | - | Session notes |
| prep_lead | VARCHAR(100) | Yes | - | Preparation lead |
| prep_notes | TEXT | Yes | - | Preparation notes |
| created_at | TIMESTAMP | Yes | NOW() | Record creation time |

**Indexes:**
- Primary key on `id`

### triage_decisions

Stores decisions made during triage sessions.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | SERIAL | No | auto | Primary key |
| session_id | INTEGER | No | - | FK to triage_sessions |
| vulnerability_id | INTEGER | No | - | FK to vulnerabilities |
| status | VARCHAR(50) | No | - | accepted_risk/false_positive/needs_remediation/duplicate |
| assigned_to | VARCHAR(100) | Yes | - | Assignee |
| target_date | DATE | Yes | - | Target completion |
| notes | TEXT | Yes | - | Decision notes |
| priority | VARCHAR(20) | Yes | - | critical/high/medium/low |
| created_at | TIMESTAMP | Yes | NOW() | Record creation time |

**Indexes:**
- Primary key on `id`
- FK on `session_id` references `triage_sessions(id)`
- FK on `vulnerability_id` references `vulnerabilities(id)`

### triage_preparations

Stores preparation work for triage sessions.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | SERIAL | No | auto | Primary key |
| triage_session_id | INTEGER | No | - | FK to triage_sessions |
| vulnerability_id | INTEGER | No | - | FK to vulnerabilities |
| reason | TEXT | Yes | - | Why flagged |
| priority | VARCHAR(20) | Yes | - | Suggested priority |
| suggested_action | VARCHAR(50) | Yes | - | Suggested decision |
| created_at | TIMESTAMP | Yes | NOW() | Record creation time |

**Indexes:**
- Primary key on `id`
- FK on `triage_session_id` references `triage_sessions(id)`
- FK on `vulnerability_id` references `vulnerabilities(id)`

### triage_bulk_plans

Stores bulk operation plans.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | SERIAL | No | auto | Primary key |
| triage_session_id | INTEGER | No | - | FK to triage_sessions |
| action_type | VARCHAR(50) | No | - | Bulk action type |
| criteria | JSONB | No | - | Selection criteria |
| affected_count | INTEGER | Yes | - | Items affected |
| executed | BOOLEAN | Yes | false | Was plan executed |
| executed_at | TIMESTAMP | Yes | - | Execution time |
| created_at | TIMESTAMP | Yes | NOW() | Record creation time |

**Indexes:**
- Primary key on `id`
- FK on `triage_session_id` references `triage_sessions(id)`

### triage_session_metrics

Stores metrics for completed sessions.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | SERIAL | No | auto | Primary key |
| session_id | INTEGER | No | - | FK to triage_sessions |
| total_reviewed | INTEGER | Yes | - | Items reviewed |
| decisions_made | INTEGER | Yes | - | Decisions count |
| needs_remediation_count | INTEGER | Yes | - | Remediation decisions |
| accepted_risk_count | INTEGER | Yes | - | Accepted risk count |
| false_positive_count | INTEGER | Yes | - | False positives |
| duration_minutes | INTEGER | Yes | - | Session duration |
| created_at | TIMESTAMP | Yes | NOW() | Record creation time |

## Remediation Tables

### remediations

Tracks remediation tasks.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | SERIAL | No | auto | Primary key |
| vulnerability_id | INTEGER | No | - | FK to vulnerabilities |
| triage_decision_id | INTEGER | Yes | - | FK to triage_decisions |
| assigned_to | VARCHAR(100) | Yes | - | Assignee |
| target_date | DATE | Yes | - | Deadline |
| priority | VARCHAR(20) | Yes | - | Priority level |
| status | VARCHAR(50) | Yes | 'planned' | planned/in_progress/completed/abandoned |
| notes | TEXT | Yes | - | Notes |
| completion_method | VARCHAR(100) | Yes | - | How it was fixed |
| completed_by | VARCHAR(100) | Yes | - | Who completed |
| created_at | TIMESTAMP | Yes | NOW() | Record creation time |
| updated_at | TIMESTAMP | Yes | - | Last update |
| completed_at | TIMESTAMP | Yes | - | Completion time |

**Indexes:**
- Primary key on `id`
- FK on `vulnerability_id` references `vulnerabilities(id)`
- FK on `triage_decision_id` references `triage_decisions(id)`

### remediation_comments

Comments on remediations.

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| id | SERIAL | No | auto | Primary key |
| remediation_id | INTEGER | No | - | FK to remediations |
| author | VARCHAR(100) | No | - | Comment author |
| comment | TEXT | No | - | Comment text |
| created_at | TIMESTAMP | Yes | NOW() | Record creation time |

**Indexes:**
- Primary key on `id`
- FK on `remediation_id` references `remediations(id)`

## Enumerations

### Vulnerability Status

| Value | Description |
|-------|-------------|
| `open` | New, needs attention |
| `triaged` | Reviewed, pending action |
| `resolved` | Fixed |
| `false_positive` | Incorrect finding |
| `accepted_risk` | Risk accepted |

### Severity Levels

| Value | CVSS Range |
|-------|------------|
| `CRITICAL` | 9.0 - 10.0 |
| `HIGH` | 7.0 - 8.9 |
| `MEDIUM` | 4.0 - 6.9 |
| `LOW` | 0.1 - 3.9 |
| `UNKNOWN` | N/A |

### Triage Session Status

| Value | Description |
|-------|-------------|
| `PREPARING` | Session created, prep in progress |
| `ACTIVE` | Meeting in progress |
| `COMPLETED` | Session finished |
| `CANCELLED` | Session abandoned |

### Triage Decision Status

| Value | Description |
|-------|-------------|
| `accepted_risk` | Risk accepted |
| `false_positive` | Not a real vulnerability |
| `needs_remediation` | Must be fixed |
| `duplicate` | Already tracked |

### Remediation Status

| Value | Description |
|-------|-------------|
| `planned` | Task created |
| `in_progress` | Work started |
| `completed` | Fix deployed |
| `abandoned` | Cancelled |

## Database Migrations

Migrations are located in `database/migrations/`:

| File | Description |
|------|-------------|
| `001_initial_schema.sql` | Core tables |
| `002_triage_tables.sql` | Triage workflow tables |
| `003_escalations.sql` | Escalation tracking |
| `004_remediations.sql` | Remediation tracking |

### Running Migrations

```bash
# Using psql
psql -h localhost -U trivy -d trivy_scanner -f database/migrations/001_initial_schema.sql

# Or using Liquibase (if configured)
liquibase update
```

## Performance Considerations

### Recommended Indexes

```sql
-- Frequent query patterns
CREATE INDEX idx_vuln_instances_status ON vulnerability_instances(status);
CREATE INDEX idx_vuln_instances_vuln_id ON vulnerability_instances(vulnerability_id);
CREATE INDEX idx_vulnerabilities_severity ON vulnerabilities(severity);
CREATE INDEX idx_vulnerabilities_first_detected ON vulnerabilities(first_detected);
CREATE INDEX idx_workloads_namespace ON workloads(namespace);
```

### Partitioning (Optional)

For large deployments, consider partitioning:

```sql
-- Partition scans by date
CREATE TABLE scans (
    ...
) PARTITION BY RANGE (started_at);

CREATE TABLE scans_2024_q1 PARTITION OF scans
    FOR VALUES FROM ('2024-01-01') TO ('2024-04-01');
```

## Backup and Recovery

### Backup

```bash
pg_dump -h localhost -U trivy trivy_scanner > backup.sql
```

### Restore

```bash
psql -h localhost -U trivy trivy_scanner < backup.sql
```
