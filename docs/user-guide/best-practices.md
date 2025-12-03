# Best Practices

This guide provides recommendations for effectively using Trivy Scanner to manage your vulnerability program.

## Vulnerability Management

### Daily Operations

1. **Check dashboard daily**
   - Review new CRITICAL and HIGH vulnerabilities
   - Check for any SLA breaches
   - Monitor scan health

2. **Prioritize by context**
   - Internet-facing workloads first
   - Production over development
   - Consider actual exploitability

3. **Don't ignore LOW severity**
   - They can be chained for larger attacks
   - Address during regular maintenance
   - Include in quarterly cleanup

### Effective Filtering

**Finding what matters:**
```
Severity: CRITICAL, HIGH
Status: Open
Namespace: production
Sort: First Detected (oldest first)
```

**Identifying quick wins:**
```
Status: Open
Fixed Version: (exists)
Sort: Affected Workloads (highest first)
```

**Cleanup candidates:**
```
Severity: LOW
Status: Open
First Detected: > 90 days ago
```

### Status Management

| Situation | Recommended Status |
|-----------|-------------------|
| New vulnerability, needs review | Open |
| Reviewed in triage, fix planned | Triaged |
| Fix deployed and verified | Resolved |
| Scanner error, not real | False Positive |
| Business decision to accept | Accepted Risk |

### Comments Best Practices

**Good comments include:**
- Decision reasoning
- Links to related tickets/PRs
- Timeline expectations
- Contact information for questions

**Example good comment:**
```
Reviewed in triage 2024-01-15. Upgrade blocked by breaking
API change in v2.0. Planning migration in Q2. Compensating
control: WAF rule #1234 blocks known exploit patterns.
Contact: @security-team
```

## Triage Workflow

### Session Preparation

1. **Before the meeting:**
   - Generate triage report (last 7 days)
   - Flag high-priority items
   - Research fixes for CRITICAL items
   - Prepare suggested actions

2. **Preparation checklist:**
   - [ ] All new CRITICAL/HIGH flagged
   - [ ] Fix availability researched
   - [ ] Affected workloads identified
   - [ ] Previous decisions reviewed

### Running Effective Sessions

1. **Time management**
   - 5 minutes max per CRITICAL
   - 2-3 minutes per HIGH
   - Batch similar items
   - Park complex discussions

2. **Decision making**
   - Decide, don't defer
   - Assign owner immediately
   - Set realistic deadlines
   - Document reasoning

3. **Bulk operations**
   - Group by package/CVE family
   - Apply consistent decisions
   - Verify counts before executing

### Post-Session Actions

1. **Immediate (same day):**
   - Complete session in system
   - Notify assignees
   - Create tracking tickets if needed

2. **Follow-up (next day):**
   - Verify remediations created
   - Check for any missed items
   - Share session summary

## Remediation Management

### Assigning Remediations

**Good assignment:**
- Specific person, not team
- Has authority to make changes
- Understands the workload
- Available within timeline

**Include in assignment:**
- Clear vulnerability details
- Affected workloads list
- Suggested fix approach
- Deadline and priority

### Tracking Progress

1. **Weekly check-ins:**
   - Review all In Progress items
   - Identify blockers early
   - Adjust timelines if needed

2. **Escalation triggers:**
   - No update in 1 week
   - Blocker without resolution plan
   - Approaching SLA deadline

### Verifying Fixes

Before marking complete:
1. Check vulnerability no longer appears in latest scan
2. Verify fix in all affected workloads
3. Confirm no regression in functionality
4. Document what was changed

## Reporting

### Report Scheduling

| Report | When | Why |
|--------|------|-----|
| Executive Summary | Monday AM | Week planning |
| SLA Performance | Friday PM | Week review |
| Trend Analysis | Month end | Progress tracking |
| Compliance | Before audits | Evidence gathering |

### Effective Reporting

1. **Know your audience**
   - Executives: High-level metrics, trends
   - Managers: SLA compliance, blockers
   - Engineers: Specific CVEs, fix guidance

2. **Tell a story**
   - Where we were (baseline)
   - What we did (actions)
   - Where we are (current state)
   - What's next (plan)

3. **Highlight wins**
   - Vulnerabilities resolved
   - SLA improvements
   - Risk reduction achieved

## Operational Excellence

### Maintaining Data Quality

1. **Regular cleanup:**
   - Review False Positives quarterly
   - Reassess Accepted Risks per schedule
   - Archive completed sessions

2. **Consistency:**
   - Use standard terminology
   - Follow naming conventions
   - Document decisions uniformly

### Integration with Development

1. **Shift left:**
   - Share vulnerability data with dev teams
   - Include in CI/CD pipelines
   - Provide fix guidance proactively

2. **Build relationships:**
   - Regular sync with dev leads
   - Celebrate successful remediations
   - Make security a partner, not blocker

### Continuous Improvement

1. **Track metrics over time:**
   - Mean time to remediate
   - SLA compliance trends
   - Vulnerability discovery rate

2. **Regular retrospectives:**
   - What's working well?
   - What could be better?
   - What should we start/stop?

3. **Process refinement:**
   - Adjust SLA targets based on data
   - Improve triage efficiency
   - Automate repetitive tasks

## Common Scenarios

### Handling a Critical CVE Outbreak

1. **Immediate (0-4 hours):**
   - Filter for affected CVE
   - Identify all affected workloads
   - Assess actual exposure

2. **Short-term (4-24 hours):**
   - Create emergency triage session
   - Assign all affected items
   - Communicate to stakeholders

3. **Resolution (1-7 days):**
   - Track remediation progress daily
   - Escalate blockers immediately
   - Verify complete resolution

### Managing Vulnerability Debt

1. **Assessment:**
   - Export all Open items
   - Categorize by fixability
   - Identify quick wins

2. **Planning:**
   - Set realistic reduction targets
   - Allocate dedicated time
   - Prioritize by risk

3. **Execution:**
   - Sprint-based cleanup
   - Track progress weekly
   - Celebrate milestones

### Preparing for Audits

1. **Gather evidence:**
   - Export vulnerability reports
   - Document triage sessions
   - Show remediation tracking

2. **Demonstrate process:**
   - SLA definitions and compliance
   - Risk acceptance procedures
   - Escalation workflows

3. **Show improvement:**
   - Trend charts over time
   - Reduced vulnerability counts
   - Improved resolution times

## Checklist: Weekly Routine

- [ ] Review dashboard for new CRITICAL/HIGH
- [ ] Check SLA compliance status
- [ ] Follow up on In Progress remediations
- [ ] Prepare for upcoming triage session
- [ ] Generate weekly summary report
- [ ] Update stakeholders on status
- [ ] Review and close completed items
- [ ] Plan next week's priorities
