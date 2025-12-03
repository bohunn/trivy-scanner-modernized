# Trivy Scanner - User Guide

## Introduction

Trivy Scanner is a comprehensive vulnerability management platform designed to help IT Security teams discover, track, and remediate vulnerabilities in containerized workloads running on Kubernetes clusters.

## What Does Trivy Scanner Do?

The platform provides:

- **Automated Vulnerability Scanning** - Continuously scans container images across your Kubernetes cluster using Trivy
- **Centralized Dashboard** - Single pane of glass for all vulnerability data across namespaces and workloads
- **Triage Workflow** - Structured process for reviewing and making decisions on vulnerabilities
- **Remediation Tracking** - Track remediation progress with assignments, deadlines, and status updates
- **Reporting & Analytics** - Generate reports for compliance, executive summaries, and trend analysis
- **SLA Management** - Monitor resolution timeframes and identify overdue vulnerabilities

## Key Concepts

### Vulnerability Lifecycle

Vulnerabilities flow through the following statuses:

| Status | Description |
|--------|-------------|
| **Open** | Newly discovered vulnerability requiring attention |
| **Triaged** | Vulnerability has been reviewed in a triage session |
| **Resolved** | Vulnerability has been fixed (manually or auto-resolved) |
| **False Positive** | Vulnerability was incorrectly identified |
| **Accepted Risk** | Risk acknowledged and accepted as business decision |

### Severity Levels

Vulnerabilities are classified by severity based on CVSS scores:

| Severity | CVSS Score | Typical SLA |
|----------|------------|-------------|
| **CRITICAL** | 9.0 - 10.0 | 7 days |
| **HIGH** | 7.0 - 8.9 | 30 days |
| **MEDIUM** | 4.0 - 6.9 | 90 days |
| **LOW** | 0.1 - 3.9 | Best effort |
| **UNKNOWN** | N/A | Review required |

## Documentation Contents

1. [Getting Started](./getting-started.md) - Dashboard access and navigation
2. [Vulnerability Management](./vulnerability-management.md) - Viewing, filtering, and managing vulnerabilities
3. [Triage Workflow](./triage-workflow.md) - Running triage sessions and recording decisions
4. [Remediation Tracking](./remediation-tracking.md) - Managing remediation tasks
5. [Reports & Analytics](./reports-analytics.md) - Generating reports and analyzing trends
6. [SLA Guidelines](./sla-guidelines.md) - Understanding resolution timeframes
7. [Best Practices](./best-practices.md) - Recommended workflows and tips

## Quick Links

- [Developer Documentation](../developer-guide/README.md) - Technical documentation for developers
- [API Reference](../developer-guide/api-reference.md) - REST API documentation
