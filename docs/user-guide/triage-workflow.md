# Triage Workflow

The triage workflow provides a structured approach for reviewing vulnerabilities as a team and making decisions about their disposition.

## Overview

Triage sessions are periodic meetings (typically weekly) where the security team reviews new and outstanding vulnerabilities and decides on appropriate actions.

### Triage Process Flow

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  PREPARING  │ ──▶ │   ACTIVE    │ ──▶ │  COMPLETED  │     │  CANCELLED  │
│             │     │             │     │             │     │             │
│ Flag vulns  │     │ Make        │     │ Session     │     │ Session     │
│ Add notes   │     │ decisions   │     │ archived    │     │ abandoned   │
└─────────────┘     └─────────────┘     └─────────────┘     └─────────────┘
```

## Session States

| State | Description |
|-------|-------------|
| **PREPARING** | Session created, preparation work in progress |
| **ACTIVE** | Triage meeting in progress, decisions being made |
| **COMPLETED** | Session finished, all decisions recorded |
| **CANCELLED** | Session abandoned |

## Creating a Triage Session

Navigate to **Triage** in the sidebar.

<!-- TODO: Add screenshot of triage page -->

### New Session Form

1. Click **New Session**
2. Fill in session details:
   - **Session Date** - Date of the triage meeting
   - **Attendees** - List of participants
   - **Prep Lead** - Person responsible for preparation
   - **Prep Notes** - Initial notes or agenda
3. Click **Create Session**

The session is created in **PREPARING** status.

## Preparation Phase

The preparation phase allows you to flag vulnerabilities for discussion before the triage meeting.

### Viewing Untriaged Vulnerabilities

The triage report shows vulnerabilities that need review:

- New vulnerabilities discovered since last session
- Outstanding vulnerabilities from previous sessions
- Filtered by namespace (optional)
- Filtered by age (e.g., last 30 days)

<!-- TODO: Add screenshot of triage report -->

### Flagging Vulnerabilities

For each vulnerability you want to discuss:

1. Click **Prepare** or **Flag for Review**
2. Add preparation details:
   - **Priority** - How urgent is this for discussion
   - **Reason** - Why this needs triage attention
   - **Suggested Action** - Preliminary recommendation
3. Save the preparation

### Preparation Best Practices

- Review CVE details and severity
- Check affected workloads and exposure
- Research available fixes
- Note any context (compensating controls, planned changes)
- Suggest initial disposition

## Running a Triage Session

### Starting the Session

1. Change session status to **ACTIVE**
2. Session timer begins (optional tracking)
3. Review prepared vulnerabilities

### Making Decisions

For each vulnerability discussed:

1. Review the vulnerability details
2. Discuss with attendees
3. Record the decision:

| Decision | Meaning | Next Steps |
|----------|---------|------------|
| **Needs Remediation** | Must be fixed | Creates remediation task |
| **Accept Risk** | Accept as business decision | Document justification |
| **False Positive** | Incorrect finding | Mark and exclude |
| **Duplicate** | Already tracked elsewhere | Link to existing |

### Decision Form Fields

| Field | Description |
|-------|-------------|
| **Status** | Decision type (above) |
| **Assigned To** | Person responsible (for remediation) |
| **Target Date** | Deadline for action |
| **Priority** | Critical, High, Medium, Low |
| **Notes** | Justification and context |

<!-- TODO: Add screenshot of decision form -->

### Bulk Operations

For multiple vulnerabilities with the same disposition:

1. Go to **Bulk Operations** tab
2. Create a bulk plan:
   - **Action Type** - The decision to apply
   - **Criteria** - Which vulnerabilities to include
   - **Affected Count** - Preview of affected items
3. Review the plan
4. Execute the bulk action

Use cases for bulk operations:
- Mark all LOW severity in test namespace as Accepted Risk
- Mark all resolved CVEs as False Positive
- Assign all CRITICAL to security team lead

## Completing a Triage Session

### Session Review

Before completing, review:

- All flagged vulnerabilities have decisions
- Assignments are correct
- Target dates are set for remediations

### Session Metrics

The completion summary shows:

| Metric | Description |
|--------|-------------|
| **Total Reviewed** | Vulnerabilities discussed |
| **Needs Remediation** | Items requiring fixes |
| **Accepted Risk** | Items accepted |
| **False Positives** | Incorrect findings |
| **Session Duration** | Time spent |

### Completing the Session

1. Click **Complete Session**
2. Review the summary
3. Confirm completion

Session status changes to **COMPLETED** and becomes read-only.

## Viewing Session History

### Past Sessions

The triage page lists all sessions with:

- Session date
- Attendees
- Status
- Decision counts

### Session Details

Click a session to view:

- Full session details
- All decisions made
- Preparations that were flagged
- Bulk plans executed

## Triage Decisions Impact

Decisions made during triage affect vulnerability status:

| Decision | Vulnerability Status | Additional Actions |
|----------|---------------------|-------------------|
| Needs Remediation | Triaged | Creates remediation task |
| Accept Risk | Accepted Risk | Documents acceptance |
| False Positive | False Positive | Excludes from active counts |
| Duplicate | (Linked) | References existing item |

## Best Practices

### Before the Session

1. **Prepare thoroughly** - Flag all relevant vulnerabilities
2. **Research context** - Understand workload exposure
3. **Check for fixes** - Know if patches are available
4. **Prioritize agenda** - Critical items first

### During the Session

1. **Time-box discussions** - Don't spend too long on one item
2. **Document decisions** - Record justification immediately
3. **Assign clearly** - Every remediation needs an owner
4. **Set realistic dates** - Consider team capacity

### After the Session

1. **Review metrics** - Track triage efficiency
2. **Follow up** - Ensure remediation tasks are started
3. **Communicate** - Share outcomes with stakeholders

## Next Steps

- Learn about [remediation tracking](./remediation-tracking.md)
- Review [SLA guidelines](./sla-guidelines.md) for target dates
- See [best practices](./best-practices.md) for workflow optimization
