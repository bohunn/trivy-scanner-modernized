# SLA Guidelines

This document outlines the Service Level Agreement (SLA) targets for vulnerability remediation and the processes for managing compliance.

## Remediation Timeframes

### Standard SLA Targets

| Severity | Target Resolution Time | Escalation Trigger |
|----------|----------------------|-------------------|
| **CRITICAL** | 7 days | After 5 days |
| **HIGH** | 30 days | After 21 days |
| **MEDIUM** | 90 days | After 60 days |
| **LOW** | Best effort | No escalation |
| **UNKNOWN** | Review within 7 days | After 5 days |

### Measuring SLA Compliance

SLA clock starts when:
- Vulnerability is first detected by scanner

SLA clock stops when:
- Status changes to **Resolved**
- Status changes to **False Positive**
- Status changes to **Accepted Risk** (with documented justification)

### Compliance Calculation

```
SLA Compliance % = (Resolved within target / Total resolved) × 100
```

## Severity Definitions

### CRITICAL (CVSS 9.0-10.0)

**Characteristics:**
- Remote code execution possible
- No authentication required
- High impact on confidentiality, integrity, or availability
- Active exploitation in the wild

**Expected Response:**
- Immediate triage (same day)
- Remediation plan within 24 hours
- Fix deployed within 7 days
- Escalation if blocked

### HIGH (CVSS 7.0-8.9)

**Characteristics:**
- Significant security impact
- May require some conditions to exploit
- Could lead to data breach or system compromise

**Expected Response:**
- Triage within 3 days
- Remediation plan within 1 week
- Fix deployed within 30 days

### MEDIUM (CVSS 4.0-6.9)

**Characteristics:**
- Moderate security impact
- Exploitation requires specific conditions
- Limited scope of impact

**Expected Response:**
- Triage within 1 week
- Plan and prioritize in regular sprint
- Fix deployed within 90 days

### LOW (CVSS 0.1-3.9)

**Characteristics:**
- Minor security impact
- Difficult to exploit
- Limited practical risk

**Expected Response:**
- Review in regular triage
- Fix as part of normal maintenance
- No strict deadline

### UNKNOWN

**Characteristics:**
- CVSS score not available
- New or unusual vulnerability
- Requires manual assessment

**Expected Response:**
- Manual severity assessment within 7 days
- Treat as HIGH until assessed
- Document assessment reasoning

## Auto-Resolution

### How It Works

Vulnerabilities are automatically resolved when:

1. Not detected in scans for the grace period (default: 30 days)
2. Current status is **Open** or **Triaged**
3. Not marked as False Positive or Accepted Risk

### Grace Period Rationale

The 30-day grace period accounts for:
- Image rebuild cycles
- Deployment rollout time
- Scanning schedule variations
- Temporary scan failures

### Auto-Resolution Behavior

When auto-resolved:
- Status changes to **Resolved**
- Resolution type marked as "auto"
- Reason includes: "Not detected for X days since [last_seen_date]"

### Reopening

If a vulnerability reappears in scans after auto-resolution:
- Automatically reopened
- Status set to **Open**
- Original first_detected date preserved

## Handling Overdue Items

### Identifying Overdue Vulnerabilities

Vulnerabilities are overdue when:
- Open or Triaged status
- First detected date + SLA target < Current date

Access overdue items via:
- Dashboard SLA metrics
- Reports → SLA Performance
- API: `/api/v1/remediations/overdue`

### Escalation Process

1. **Automated Detection** - System identifies overdue items
2. **Review** - Security team reviews blockers
3. **Escalation** - Create escalation record with reason
4. **Resolution** - Work with teams to unblock

### Valid Reasons for Extension

| Reason | Action Required |
|--------|----------------|
| **No fix available** | Document, monitor upstream |
| **Breaking change** | Plan migration, extend with approval |
| **Resource constraints** | Escalate for prioritization |
| **Testing requirements** | Adjust timeline, document |
| **Deployment freeze** | Extend to next deployment window |

### Documenting Extensions

When extending SLA:
1. Update remediation target date
2. Add comment explaining reason
3. Get appropriate approval
4. Track new deadline

## Accepted Risk Process

### When to Accept Risk

Consider accepting risk when:
- No fix available from vendor
- Fix introduces breaking changes
- Compensating controls exist
- Vulnerability not exploitable in context
- Cost of fix exceeds risk

### Acceptance Requirements

1. **Document justification** - Clear reasoning
2. **Identify compensating controls** - What mitigates the risk
3. **Set review date** - When to reassess
4. **Get approval** - Appropriate authority sign-off

### Acceptance Levels

| Severity | Approval Required |
|----------|------------------|
| CRITICAL | Security Lead + Management |
| HIGH | Security Lead |
| MEDIUM | Security Team |
| LOW | Security Analyst |

### Review Cadence

Accepted risks should be reviewed:
- CRITICAL: Monthly
- HIGH: Quarterly
- MEDIUM: Semi-annually
- LOW: Annually

## SLA Reporting

### Key Metrics to Track

| Metric | Description | Target |
|--------|-------------|--------|
| **Critical SLA %** | CRITICAL resolved within 7 days | >90% |
| **High SLA %** | HIGH resolved within 30 days | >85% |
| **Overdue Count** | Items past deadline | Minimize |
| **Avg Resolution Time** | Mean time to fix | Below target |
| **Escalation Rate** | % requiring escalation | <10% |

### Reporting Frequency

| Report | Frequency | Audience |
|--------|-----------|----------|
| SLA Dashboard | Real-time | Security Team |
| Weekly Summary | Weekly | Team Leads |
| Monthly Report | Monthly | Management |
| Quarterly Review | Quarterly | Executives |

## Best Practices

### Meeting SLA Targets

1. **Prioritize effectively** - CRITICAL first, always
2. **Triage promptly** - Don't let items age before review
3. **Assign immediately** - Every item needs an owner
4. **Track blockers** - Escalate early, not late
5. **Automate where possible** - Reduce manual overhead

### Improving SLA Performance

1. **Analyze trends** - Identify recurring issues
2. **Address root causes** - Fix process, not just symptoms
3. **Build relationships** - Work with dev teams proactively
4. **Celebrate success** - Recognize good performance
5. **Learn from misses** - Post-mortem on SLA breaches

### Common Pitfalls

| Pitfall | Solution |
|---------|----------|
| Items languishing untriaged | Regular triage cadence |
| Unclear ownership | Assign in triage session |
| Unrealistic deadlines | Consider team capacity |
| Silent failures | Regular overdue reviews |
| Excessive exceptions | Review acceptance criteria |

## Next Steps

- Review [triage workflow](./triage-workflow.md) for timely processing
- See [remediation tracking](./remediation-tracking.md) for managing fixes
- Check [reports and analytics](./reports-analytics.md) for SLA reporting
