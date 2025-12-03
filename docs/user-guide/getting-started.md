# Getting Started

This guide will help you navigate the Trivy Scanner dashboard and understand its core features.

## Accessing the Dashboard

The dashboard is accessible via your web browser at the configured URL (typically `https://trivy-scanner.your-domain.com`).

<!-- TODO: Add screenshot of login page if authentication is configured -->

## Dashboard Overview

Upon logging in, you'll see the main dashboard with key metrics and navigation options.

### Navigation Menu

The left sidebar provides access to all major sections:

| Section | Description |
|---------|-------------|
| **Dashboard** | Overview metrics, charts, and trends |
| **Vulnerabilities** | Full vulnerability list with filtering |
| **Triage** | Triage session management |
| **Escalations** | View and manage escalations |
| **Reports** | Generate and export reports |

### Dashboard Home

The main dashboard displays:

<!-- TODO: Add screenshot of main dashboard -->

#### Metrics Cards

- **Total Vulnerabilities** - Count of active (non-resolved) vulnerabilities
- **By Severity** - Breakdown of CRITICAL, HIGH, MEDIUM, LOW, UNKNOWN
- **By Status** - Distribution across Open, Triaged, Resolved, etc.
- **Recent Scans** - Number of scans in the last 7 days

#### Severity Distribution Chart

Visual representation of vulnerability distribution by severity level.

<!-- TODO: Add screenshot of severity chart -->

#### Trend Chart

Shows vulnerability count over time (default: 30 days), helping identify:
- New vulnerability discovery rate
- Resolution progress
- Emerging patterns

<!-- TODO: Add screenshot of trend chart -->

#### Namespace Overview

Quick view of vulnerability counts per Kubernetes namespace, sorted by risk (critical count).

## Understanding the Interface

### Color Coding

The interface uses consistent color coding:

| Color | Meaning |
|-------|---------|
| Red | Critical severity / Open status |
| Orange | High severity |
| Yellow | Medium severity / Accepted Risk |
| Blue | Low severity / False Positive |
| Green | Resolved |
| Purple | Triaged |
| Gray | Unknown severity |

### Badges and Indicators

- **Severity Badge** - Shows vulnerability severity (CRITICAL, HIGH, etc.)
- **Status Badge** - Shows current workflow status (Open, Triaged, etc.)
- **Age Indicator** - Shows how long a vulnerability has been open
- **Workload Count** - Number of affected workloads

### Tables and Lists

Most data views feature:

- **Sorting** - Click column headers to sort
- **Filtering** - Use filter dropdowns to narrow results
- **Pagination** - Navigate through large datasets
- **Search** - Free-text search by CVE ID, package name, or title

## Next Steps

- Learn how to [manage vulnerabilities](./vulnerability-management.md)
- Understand the [triage workflow](./triage-workflow.md)
- Explore [reports and analytics](./reports-analytics.md)
