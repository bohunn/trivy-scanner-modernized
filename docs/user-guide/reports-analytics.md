# Reports & Analytics

Trivy Scanner provides comprehensive reporting capabilities to help you understand your security posture, track progress, and meet compliance requirements.

## Accessing Reports

Navigate to **Reports** in the sidebar to access the reporting interface.

<!-- TODO: Add screenshot of reports page -->

## Available Report Types

### Executive Summary

High-level overview for management and stakeholders.

**Contents:**
- Total vulnerability counts
- Severity distribution
- Compliance status
- Key risk indicators
- Trend summary (7 days)
- SLA compliance metrics

**Use Case:** Weekly security briefings, management updates

<!-- TODO: Add screenshot of executive summary -->

### Vulnerability Report

Detailed listing of vulnerabilities with full metadata.

**Filters:**
- Date range (start/end date)
- Severity levels (multi-select)
- Namespaces (multi-select)

**Output Fields:**
- CVE ID, Package, Version
- Severity, Title
- First detected, Last seen
- Status, Workload details
- Namespace, Image name

**Export Formats:** JSON, CSV

**Use Case:** Detailed analysis, compliance audits, team assignments

### Trend Analysis

Vulnerability discovery and resolution trends over time.

**Parameters:**
- Time period (1-365 days)
- Granularity (daily, weekly, monthly)
- Namespace filter (optional)

**Metrics Shown:**
- New vulnerabilities discovered
- Vulnerabilities resolved
- Counts by severity over time
- Running totals

**Use Case:** Progress tracking, capacity planning, trend identification

<!-- TODO: Add screenshot of trend chart -->

### Compliance Report

Framework-based compliance assessment.

**Contents:**
- Total vulnerabilities assessed
- Resolution status breakdown
- Open critical/high counts
- Compliance percentage
- Framework-specific findings

**Use Case:** Audit preparation, compliance certification

### Risk Assessment

Detailed risk analysis and prioritization.

**Parameters:**
- Namespace filter
- Date range

**Contents:**
- Risk distribution by severity and CVSS
- Affected workloads and namespaces
- Average vulnerability age
- Top 10 highest risk items
- Remediation priority matrix

**Use Case:** Risk-based prioritization, resource allocation

### SLA Performance

Service Level Agreement compliance tracking.

**Parameters:**
- Namespace filter
- Date range

**Metrics:**
- Critical SLA compliance (% within 7 days)
- High SLA compliance (% within 30 days)
- Average resolution time by severity
- Overdue counts

**Use Case:** SLA monitoring, performance reviews

### Namespace Comparison

Cross-namespace vulnerability comparison.

**Contents:**
- Vulnerability counts per namespace
- Severity breakdown per namespace
- Resolution rates per namespace
- Average resolution time per namespace

**Use Case:** Team comparisons, identifying problem areas

## Generating Reports

### Basic Report Generation

1. Select report type
2. Configure filters (if applicable)
3. Click **Generate Report**
4. View results in dashboard

### Exporting Reports

1. Generate the report
2. Select export format:
   - **JSON** - Machine-readable, full data
   - **CSV** - Spreadsheet-compatible
3. Click **Export**
4. File downloads automatically

<!-- TODO: Add screenshot of export options -->

## Report Filters

### Date Range Filtering

Many reports support date filtering:

| Filter | Description |
|--------|-------------|
| **Start Date** | Beginning of period |
| **End Date** | End of period |
| **Days** | Quick selection (7, 30, 90 days) |

### Severity Filtering

Select which severities to include:
- CRITICAL
- HIGH
- MEDIUM
- LOW
- UNKNOWN

### Namespace Filtering

Filter by Kubernetes namespace:
- Single namespace selection
- Multiple namespace selection
- All namespaces (default)

## Understanding Metrics

### Vulnerability Counts

| Metric | Definition |
|--------|------------|
| **Total** | All active vulnerabilities |
| **Open** | Requiring attention |
| **Triaged** | Reviewed, pending action |
| **Resolved** | Fixed or auto-resolved |
| **False Positive** | Incorrect findings |
| **Accepted Risk** | Business decision to accept |

### SLA Metrics

| Metric | Definition |
|--------|------------|
| **SLA Compliance %** | Percentage resolved within target |
| **Overdue Count** | Past SLA deadline |
| **Avg Resolution Time** | Mean days to resolve |

### Trend Metrics

| Metric | Definition |
|--------|------------|
| **New** | Discovered in period |
| **Resolved** | Fixed in period |
| **Net Change** | New minus Resolved |
| **Running Total** | Cumulative count |

## Scheduled Reports

Currently, reports are generated on-demand. For automated reporting:

1. Use the API endpoints directly
2. Schedule via external tools (cron, CI/CD)
3. Integrate with monitoring systems

### API Endpoints for Automation

```
GET /api/v1/reports/executive-summary
GET /api/v1/reports/vulnerabilities?format=csv
GET /api/v1/reports/trends?days=30&granularity=weekly
GET /api/v1/reports/compliance
GET /api/v1/reports/risk-assessment
GET /api/v1/reports/sla-performance
GET /api/v1/reports/namespace-comparison
```

See [API Reference](../developer-guide/api-reference.md) for details.

## Dashboard Analytics

### Real-time Metrics

The dashboard home page shows live metrics:
- Updated on page load
- Auto-refresh available (configurable)

### Interactive Charts

Charts on the dashboard are interactive:
- Hover for details
- Click to filter (where supported)
- Zoom on trend charts

## Best Practices

### Report Frequency

| Report | Recommended Frequency |
|--------|----------------------|
| Executive Summary | Weekly |
| Vulnerability Detail | As needed |
| Trend Analysis | Weekly/Monthly |
| Compliance | Before audits |
| SLA Performance | Weekly |
| Namespace Comparison | Monthly |

### Effective Reporting

1. **Know your audience** - Executive vs technical detail
2. **Focus on trends** - Changes matter more than absolutes
3. **Highlight action items** - What needs attention
4. **Provide context** - Explain anomalies
5. **Track over time** - Build historical baseline

### Compliance Preparation

1. Generate comprehensive vulnerability report
2. Export evidence of triage sessions
3. Document accepted risks with justification
4. Show remediation completion rates
5. Demonstrate SLA compliance trends

## Next Steps

- Review [SLA guidelines](./sla-guidelines.md) for compliance targets
- See [best practices](./best-practices.md) for workflow optimization
- Check [API reference](../developer-guide/api-reference.md) for automation
