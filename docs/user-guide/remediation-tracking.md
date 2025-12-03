# Remediation Tracking

Remediation tracking helps you manage the lifecycle of vulnerability fixes from identification through resolution.

## Overview

When a vulnerability is triaged with **Needs Remediation** decision, a remediation task is automatically created. This task tracks the fix through completion.

### Remediation Lifecycle

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   PLANNED   │ ──▶ │ IN_PROGRESS │ ──▶ │  COMPLETED  │     │  ABANDONED  │
│             │     │             │     │             │     │             │
│ Task        │     │ Work        │     │ Fix         │     │ No longer   │
│ created     │     │ started     │     │ deployed    │     │ relevant    │
└─────────────┘     └─────────────┘     └─────────────┘     └─────────────┘
```

## Remediation States

| State | Description |
|-------|-------------|
| **Planned** | Task created, not yet started |
| **In Progress** | Actively being worked on |
| **Completed** | Fix has been deployed |
| **Abandoned** | Task cancelled (no longer needed) |

## Viewing Remediations

### From Vulnerability Detail

1. Navigate to a vulnerability's detail page
2. View the **Remediation** section
3. See current remediation status and history

### Remediation Statistics

Access remediation statistics via Reports or API:

- Total active remediations
- Overdue remediations
- Completion rates by priority
- Average time to remediate

## Remediation Details

Each remediation task includes:

| Field | Description |
|-------|-------------|
| **Vulnerability** | Link to the related CVE |
| **Triage Decision** | Reference to the triage decision |
| **Assigned To** | Person responsible for the fix |
| **Target Date** | Deadline for completion |
| **Priority** | Critical, High, Medium, Low |
| **Status** | Current state (Planned, In Progress, etc.) |
| **Notes** | Additional context or instructions |

<!-- TODO: Add screenshot of remediation detail -->

## Managing Remediations

### Updating Status

1. Open the remediation detail
2. Change the status:
   - **Planned** → **In Progress** when work begins
   - **In Progress** → **Completed** when fix is deployed
   - Any state → **Abandoned** if no longer needed
3. Add notes explaining the change

### Updating Assignment

1. Open the remediation detail
2. Update **Assigned To** field
3. Optionally adjust target date if needed

### Adjusting Target Date

1. Open the remediation detail
2. Update **Target Date**
3. Add a comment explaining the change

### Changing Priority

Priorities can be adjusted if risk assessment changes:

| Priority | Typical Target |
|----------|---------------|
| **Critical** | 7 days |
| **High** | 30 days |
| **Medium** | 90 days |
| **Low** | Best effort |

## Remediation Comments

### Adding Comments

Track progress and communication with comments:

1. Open remediation detail
2. Scroll to Comments section
3. Add comment with:
   - **Author** - Your name
   - **Comment** - Update or information

<!-- TODO: Add screenshot of remediation comments -->

### Comment Use Cases

- Status updates ("PR submitted for review")
- Blockers ("Waiting on upstream fix")
- Questions ("Is this workload still in production?")
- Resolution notes ("Deployed in release v2.3.1")

## Completing a Remediation

### Marking Complete

1. Verify the fix has been deployed
2. Confirm vulnerability no longer appears in scans
3. Update remediation status to **Completed**
4. Add completion details:
   - **Completion Method** - How it was fixed
   - **Completed By** - Who completed the work

### Completion Methods

| Method | Description |
|--------|-------------|
| **Upgrade** | Package was upgraded to fixed version |
| **Patch** | Security patch was applied |
| **Remove** | Affected component was removed |
| **Workaround** | Mitigating control was implemented |
| **Not Applicable** | Vulnerability doesn't affect this deployment |

## Overdue Remediations

### Identifying Overdue Items

Remediations are overdue when:
- Current date is past Target Date
- Status is still Planned or In Progress

Access overdue remediations via:
- Reports → SLA Performance
- API endpoint `/api/v1/remediations/overdue`

### Handling Overdue Items

1. Review the blocker or delay reason
2. Options:
   - Extend target date with justification
   - Escalate if additional resources needed
   - Re-prioritize based on current risk

## Abandoned Remediations

### When to Abandon

Mark remediation as **Abandoned** when:
- Vulnerability was re-assessed as False Positive
- Affected workload was decommissioned
- Risk was accepted after further review
- Duplicate of another remediation

### Abandoning a Remediation

1. Update status to **Abandoned**
2. Add notes explaining why
3. Update related vulnerability status if needed

## Integration with Triage

### Automatic Creation

When a triage decision is **Needs Remediation**:
- Remediation task is automatically created
- Assignment and target date come from decision
- Priority is inherited from decision

### Linking

Each remediation links back to:
- The vulnerability being fixed
- The triage decision that created it
- The triage session where decision was made

## Reporting on Remediations

### Available Metrics

| Metric | Description |
|--------|-------------|
| **Active Count** | Remediations in Planned or In Progress |
| **Overdue Count** | Past target date |
| **Avg Time to Remediate** | Mean days from creation to completion |
| **Completion Rate** | Percentage completed vs created |

### Remediation Statistics Endpoint

```
GET /api/v1/remediations/statistics
```

Returns aggregated remediation metrics.

## Best Practices

### For Assignees

1. **Acknowledge promptly** - Move to In Progress when starting
2. **Update regularly** - Add comments on progress
3. **Flag blockers early** - Don't wait until deadline
4. **Verify fixes** - Confirm vulnerability is resolved in scans

### For Managers

1. **Review overdue weekly** - Address blockers quickly
2. **Balance workload** - Distribute remediations fairly
3. **Track trends** - Monitor completion rates over time
4. **Celebrate wins** - Recognize remediation achievements

### For the Team

1. **Consistent prioritization** - Align on what Critical means
2. **Reasonable deadlines** - Set achievable target dates
3. **Clear ownership** - Every remediation has one owner
4. **Document everything** - Future reference and auditing

## Next Steps

- Review [SLA guidelines](./sla-guidelines.md) for target timeframes
- See [reports and analytics](./reports-analytics.md) for remediation reporting
- Check [best practices](./best-practices.md) for workflow optimization
