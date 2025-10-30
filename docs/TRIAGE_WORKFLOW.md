# Triage Workflow - Sequence & Decision Flows

## Document Overview
This document provides comprehensive sequence flow diagrams for the vulnerability triage process, including all decision paths, state transitions, and integration points.

**Version**: 1.0
**Date**: 2025-10-30
**Status**: Active

---

## Table of Contents
1. [High-Level Overview](#high-level-overview)
2. [Detailed Workflow](#detailed-workflow)
3. [Session States](#session-states)
4. [Decision Flows](#decision-flows)
5. [Remediation Lifecycle](#remediation-lifecycle)
6. [Bulk Operations](#bulk-operations)
7. [Auto-Resolution Integration](#auto-resolution-integration)

---

## High-Level Overview

```mermaid
flowchart TB
    Start([Scan Discovers Vulnerabilities])
    Start --> VulnDB[(Vulnerabilities in DB<br/>Status: open)]

    VulnDB --> CreateSession[Create Triage Session<br/>Status: PREPARING]
    CreateSession --> PrepPhase{Preparation Phase}

    PrepPhase --> Review[Review Vulnerabilities]
    Review --> Flag[Flag for Discussion]
    Review --> BulkPlan[Create Bulk Plans]
    Review --> Prelim[Preliminary Decisions]

    Flag --> StartSession
    BulkPlan --> StartSession
    Prelim --> StartSession

    StartSession[Start Session<br/>Status: ACTIVE]
    StartSession --> MakeDecisions{Make Triage Decisions}

    MakeDecisions --> AcceptRisk[Accept Risk]
    MakeDecisions --> Escalate[Escalate]
    MakeDecisions --> Remediate[Remediate]
    MakeDecisions --> FalsePos[False Positive]

    AcceptRisk --> UpdateStatus1[Update Vulnerability<br/>Status: accepted_risk]
    Escalate --> CreateEscalation[Create Escalation]
    Remediate --> CreateRemediation[Create Remediation<br/>Status: planned]
    FalsePos --> UpdateStatus2[Update Vulnerability<br/>Status: false_positive]

    CreateRemediation --> TrackWork[Track Remediation Work]
    TrackWork --> CheckFixed{Vulnerability<br/>Fixed?}
    CheckFixed -->|Yes| AutoResolve[Auto-Resolve on Next Scan]
    CheckFixed -->|No| TrackWork

    UpdateStatus1 --> Complete
    CreateEscalation --> Complete
    AutoResolve --> Complete
    UpdateStatus2 --> Complete

    Complete[Complete Session<br/>Status: COMPLETED]
    Complete --> End([Session Complete])

    style Start fill:#e1f5e1
    style End fill:#e1f5e1
    style MakeDecisions fill:#fff3cd
    style AcceptRisk fill:#f8d7da
    style Escalate fill:#d1ecf1
    style Remediate fill:#d4edda
    style FalsePos fill:#e2e3e5
```

---

## Detailed Workflow

### Phase 1: Session Creation

```mermaid
sequenceDiagram
    actor User as Security Team
    participant Dashboard
    participant API
    participant DB

    User->>Dashboard: Create New Triage Session
    Dashboard->>API: POST /api/v1/triage/sessions
    activate API

    Note over API: Validate session_date,<br/>prep_lead, attendees

    API->>DB: INSERT INTO triage_sessions
    activate DB
    DB-->>API: session_id
    deactivate DB

    API->>DB: INSERT INTO triage_session_metrics
    activate DB
    DB-->>API: metrics created
    deactivate DB

    API-->>Dashboard: {id: session_id, status: PREPARING}
    deactivate API

    Dashboard-->>User: Session Created<br/>Status: PREPARING
```

### Phase 2: Preparation Phase

```mermaid
sequenceDiagram
    actor PrepLead as Prep Lead
    participant Dashboard
    participant API
    participant DB

    Note over PrepLead,DB: Session Status: PREPARING

    PrepLead->>Dashboard: View Untriaged Vulnerabilities
    Dashboard->>API: GET /api/v1/vulnerabilities?status=open
    API->>DB: Query open vulnerabilities
    DB-->>API: vulnerability_list
    API-->>Dashboard: vulnerabilities
    Dashboard-->>PrepLead: Display List

    rect rgb(200, 220, 255)
        Note over PrepLead: Review Each Vulnerability

        PrepLead->>Dashboard: Add Preparation Entry
        Dashboard->>API: POST /api/v1/triage/preparations
        activate API

        Note over API: {<br/>session_id,<br/>vulnerability_id,<br/>prep_status: "reviewed",<br/>preliminary_decision: "remediate",<br/>priority_flag: "high",<br/>prep_notes: "Critical issue"<br/>}

        API->>DB: INSERT INTO triage_preparations
        DB-->>API: prep_id
        API-->>Dashboard: Success
        deactivate API
        Dashboard-->>PrepLead: Preparation Saved
    end

    rect rgb(255, 220, 200)
        Note over PrepLead: Create Bulk Plan (Optional)

        PrepLead->>Dashboard: Define Bulk Action
        Dashboard->>API: POST /api/v1/triage/bulk-plans
        activate API

        Note over API: {<br/>name: "Accept All LOW npm",<br/>filters: {severity: ["LOW"],<br/>package_name: ["npm"]},<br/>action: "accept_risk"<br/>}

        API->>DB: INSERT INTO triage_bulk_plans
        DB-->>API: plan_id

        API->>DB: Query matching vulnerabilities
        DB-->>API: estimated_count

        API->>DB: UPDATE plan with count

        API-->>Dashboard: {id, estimated_count}
        deactivate API
        Dashboard-->>PrepLead: Bulk Plan Created
    end

    PrepLead->>Dashboard: Mark Preparation Complete
    Dashboard->>API: PATCH /api/v1/triage/sessions/:id/status
    activate API

    Note over API: {status: "ACTIVE"}

    API->>DB: UPDATE triage_sessions<br/>SET status = 'ACTIVE'
    API->>DB: UPDATE triage_session_metrics<br/>SET prep_completed_at = NOW()

    API-->>Dashboard: Success
    deactivate API
    Dashboard-->>PrepLead: Session Now ACTIVE
```

### Phase 3: Triage Session (Active)

```mermaid
sequenceDiagram
    actor Team as Triage Team
    participant Dashboard
    participant API
    participant DB
    participant Teams as MS Teams

    Note over Team,Teams: Session Status: ACTIVE

    Team->>Dashboard: Review Vulnerability
    Dashboard->>API: GET /api/v1/vulnerabilities/:id
    API->>DB: Query vulnerability details
    DB-->>API: vuln_data + affected_workloads
    API-->>Dashboard: Full vulnerability context
    Dashboard-->>Team: Display Details

    rect rgb(255, 250, 205)
        Note over Team: Decision: Make Choice

        Team->>Dashboard: Make Triage Decision
        Dashboard->>API: POST /api/v1/triage/decisions
        activate API

        Note over API: {<br/>session_id,<br/>vulnerability_id,<br/>decision: "remediate",<br/>assigned_to: "dev-team",<br/>target_date: "2025-11-15",<br/>notes: "Critical fix needed"<br/>}

        API->>DB: BEGIN TRANSACTION

        API->>DB: INSERT INTO triage_decisions
        DB-->>API: decision_id

        alt Decision: remediate
            API->>DB: INSERT INTO remediations
            Note over DB: status: 'planned'<br/>priority: based on severity<br/>triage_decision_id: decision_id
            DB-->>API: remediation_id
        else Decision: escalate
            API->>DB: INSERT INTO escalations
            Note over DB: status: 'pending'<br/>escalation_level: based on severity
            DB-->>API: escalation_id

            API->>Teams: POST webhook
            Teams-->>API: message_id

            API->>DB: UPDATE escalations<br/>SET ms_teams_message_id
        else Decision: accept_risk
            API->>DB: UPDATE vulnerability_instances<br/>SET status = 'accepted_risk'
            API->>DB: INSERT INTO comments
            Note over DB: type: 'triage'<br/>comment: decision notes
        else Decision: false_positive
            API->>DB: UPDATE vulnerability_instances<br/>SET status = 'false_positive'
            API->>DB: INSERT INTO comments
            Note over DB: type: 'triage'<br/>comment: "Marked as false positive"
        end

        API->>DB: UPDATE triage_session_metrics
        Note over DB: Increment decision counts

        API->>DB: COMMIT

        API-->>Dashboard: Success
        deactivate API
        Dashboard-->>Team: Decision Recorded
    end

    Team->>Dashboard: More Vulnerabilities?

    alt More to Triage
        Dashboard->>Team: Next Vulnerability
    else Session Complete
        Team->>Dashboard: Complete Session
        Dashboard->>API: POST /api/v1/triage/sessions/:id/complete
        activate API

        API->>DB: UPDATE triage_sessions<br/>SET status = 'COMPLETED'
        API->>DB: UPDATE triage_session_metrics<br/>SET session_completed_at = NOW()
        API->>DB: Calculate final metrics

        API-->>Dashboard: {<br/>decisions_made,<br/>remediate_count,<br/>escalate_count,<br/>accept_risk_count<br/>}
        deactivate API

        Dashboard-->>Team: Session Complete<br/>Summary Displayed
    end
```

---

## Session States

```mermaid
stateDiagram-v2
    [*] --> PREPARING: Create Session

    PREPARING --> ACTIVE: Start Session<br/>(Preparation Complete)
    PREPARING --> CANCELLED: Cancel Session

    ACTIVE --> COMPLETED: Complete Session<br/>(All Decisions Made)
    ACTIVE --> CANCELLED: Cancel Session

    COMPLETED --> [*]
    CANCELLED --> [*]

    note right of PREPARING
        Prep lead reviews vulnerabilities
        Creates preparations
        Defines bulk plans
        Assigns priority flags
    end note

    note right of ACTIVE
        Team makes decisions
        Records accept_risk, escalate,
        remediate, false_positive
        Updates metrics
    end note

    note right of COMPLETED
        Session locked
        Metrics finalized
        Audit trail complete
    end note
```

---

## Decision Flows

### Decision 1: Accept Risk

```mermaid
flowchart TB
    Start([Triage Decision:<br/>Accept Risk])
    Start --> ValidateInput{Validate Input}
    ValidateInput -->|Invalid| Error[Return Error]
    ValidateInput -->|Valid| BeginTx[BEGIN TRANSACTION]

    BeginTx --> CreateDecision[INSERT INTO<br/>triage_decisions]
    CreateDecision --> UpdateInstances[UPDATE vulnerability_instances<br/>SET status = 'accepted_risk'<br/>WHERE vulnerability_id = X]

    UpdateInstances --> AddComment[INSERT INTO comments<br/>type: 'triage'<br/>comment: decision notes]

    AddComment --> UpdateMetrics[UPDATE triage_session_metrics<br/>INCREMENT accept_risk_count]

    UpdateMetrics --> Commit[COMMIT TRANSACTION]
    Commit --> Success([Decision Recorded])

    Error --> End([Failed])
    Success --> End

    style Start fill:#f8d7da
    style Success fill:#d4edda
    style Error fill:#f8d7da
```

### Decision 2: Escalate

```mermaid
flowchart TB
    Start([Triage Decision:<br/>Escalate])
    Start --> ValidateInput{Validate Input}
    ValidateInput -->|Invalid| Error[Return Error]
    ValidateInput -->|Valid| BeginTx[BEGIN TRANSACTION]

    BeginTx --> CreateDecision[INSERT INTO<br/>triage_decisions]
    CreateDecision --> DetermineLevel{Determine<br/>Escalation Level}

    DetermineLevel -->|CRITICAL| Level1[Level 1:<br/>Immediate]
    DetermineLevel -->|HIGH| Level2[Level 2:<br/>Urgent]
    DetermineLevel -->|Other| Level3[Level 3:<br/>Standard]

    Level1 --> CreateEscalation
    Level2 --> CreateEscalation
    Level3 --> CreateEscalation

    CreateEscalation[INSERT INTO escalations<br/>status: 'pending'<br/>escalation_level<br/>escalated_by<br/>reason]

    CreateEscalation --> TeamsNotify{MS Teams<br/>Enabled?}

    TeamsNotify -->|Yes| SendTeams[POST to Teams Webhook]
    TeamsNotify -->|No| UpdateMetrics

    SendTeams --> StoreMessageId[UPDATE escalations<br/>SET ms_teams_message_id]
    StoreMessageId --> UpdateMetrics

    UpdateMetrics[UPDATE triage_session_metrics<br/>INCREMENT escalate_count]

    UpdateMetrics --> Commit[COMMIT TRANSACTION]
    Commit --> Success([Escalation Created])

    Error --> End([Failed])
    Success --> End

    style Start fill:#d1ecf1
    style Success fill:#d4edda
    style Error fill:#f8d7da
```

### Decision 3: Remediate

```mermaid
flowchart TB
    Start([Triage Decision:<br/>Remediate])
    Start --> ValidateInput{Validate Input}
    ValidateInput -->|Invalid| Error[Return Error]
    ValidateInput -->|Valid| BeginTx[BEGIN TRANSACTION]

    BeginTx --> CreateDecision[INSERT INTO<br/>triage_decisions<br/>assigned_to<br/>target_date<br/>notes]

    CreateDecision --> DeterminePriority{Determine Priority<br/>from Severity}

    DeterminePriority -->|CRITICAL| PrioCritical[Priority: critical]
    DeterminePriority -->|HIGH| PrioHigh[Priority: high]
    DeterminePriority -->|MEDIUM| PrioMedium[Priority: medium]
    DeterminePriority -->|LOW| PrioLow[Priority: low]

    PrioCritical --> CreateRemediation
    PrioHigh --> CreateRemediation
    PrioMedium --> CreateRemediation
    PrioLow --> CreateRemediation

    CreateRemediation[INSERT INTO remediations<br/>vulnerability_id<br/>triage_decision_id<br/>assigned_to<br/>target_date<br/>priority<br/>status: 'planned']

    CreateRemediation --> AddComment[INSERT INTO comments<br/>type: 'triage'<br/>comment: Assignment details]

    AddComment --> UpdateMetrics[UPDATE triage_session_metrics<br/>INCREMENT remediate_count]

    UpdateMetrics --> Commit[COMMIT TRANSACTION]
    Commit --> Success([Remediation Created])

    Success --> TrackingPhase([Enter Remediation<br/>Tracking Phase])

    Error --> End([Failed])
    TrackingPhase --> End

    style Start fill:#d4edda
    style Success fill:#d4edda
    style Error fill:#f8d7da
    style TrackingPhase fill:#fff3cd
```

### Decision 4: False Positive

```mermaid
flowchart TB
    Start([Triage Decision:<br/>False Positive])
    Start --> ValidateInput{Validate Input}
    ValidateInput -->|Invalid| Error[Return Error]
    ValidateInput -->|Valid| BeginTx[BEGIN TRANSACTION]

    BeginTx --> CreateDecision[INSERT INTO<br/>triage_decisions]
    CreateDecision --> UpdateInstances[UPDATE vulnerability_instances<br/>SET status = 'false_positive'<br/>WHERE vulnerability_id = X]

    UpdateInstances --> AddComment[INSERT INTO comments<br/>type: 'triage'<br/>comment: 'Marked as false positive'<br/>+ decision notes]

    AddComment --> UpdateMetrics[UPDATE triage_session_metrics<br/>INCREMENT false_positive_count]

    UpdateMetrics --> Commit[COMMIT TRANSACTION]
    Commit --> Success([Marked as False Positive])

    Error --> End([Failed])
    Success --> End

    style Start fill:#e2e3e5
    style Success fill:#d4edda
    style Error fill:#f8d7da
```

---

## Remediation Lifecycle

```mermaid
stateDiagram-v2
    [*] --> planned: Triage Decision: Remediate<br/>(INSERT INTO remediations)

    planned --> in_progress: Developer Starts Work<br/>(PATCH /api/v1/triage/remediations/:id)

    in_progress --> in_progress: Progress Updates<br/>(notes updated)
    in_progress --> completed: Work Complete +<br/>Vulnerability Auto-Resolved<br/>(completion_method: 'auto_resolved')
    in_progress --> completed: Manually Marked Complete<br/>(completion_method: 'manual')
    in_progress --> abandoned: Will Not Fix<br/>(Rare)

    completed --> [*]
    abandoned --> [*]

    note right of planned
        Status: planned
        assigned_to: developer
        target_date: set
        priority: from severity
    end note

    note right of in_progress
        Active development
        Notes tracked
        SLA monitoring
    end note

    note right of completed
        completed_at: timestamp
        completed_by: user or system
        completion_method:
        - auto_resolved (scan)
        - manual (user marked)
        - version_upgrade
    end note
```

### Remediation Auto-Completion Flow

```mermaid
sequenceDiagram
    participant Scanner
    participant API
    participant DB
    participant Dashboard

    Note over Scanner,Dashboard: Developer fixes vulnerability<br/>New image deployed

    Scanner->>API: POST /api/v1/scans/ingest
    activate API
    Note over API: Process scan results

    API->>DB: Query open vulnerability_instances<br/>for this workload
    DB-->>API: List of current open vulns

    API->>API: Compare: DB vulns vs Scan vulns
    Note over API: If vuln in DB but NOT in scan<br/>→ Auto-resolve

    API->>DB: BEGIN TRANSACTION

    rect rgb(200, 255, 200)
        Note over API,DB: Auto-Resolve Logic

        API->>DB: UPDATE vulnerability_instances<br/>SET status = 'resolved'<br/>resolution_type = 'auto'<br/>resolved_at = NOW()<br/>resolved_by_scan_id = scan_id

        API->>DB: INSERT INTO comments<br/>type: 'resolution'<br/>author: 'System'<br/>comment: 'Auto-resolved: no longer detected'

        API->>DB: Query active remediations<br/>for this vulnerability
        DB-->>API: active_remediation_list

        loop For each active remediation
            API->>DB: UPDATE remediations<br/>SET status = 'completed'<br/>completed_at = NOW()<br/>completion_method = 'auto_resolved'<br/>completed_by = 'System'
        end
    end

    API->>DB: COMMIT TRANSACTION
    API-->>Scanner: Success
    deactivate API

    Note over Dashboard: Next time user views remediation

    Dashboard->>API: GET /api/v1/triage/remediations/:id
    API->>DB: Query remediation
    DB-->>API: {<br/>status: 'completed',<br/>completion_method: 'auto_resolved'<br/>}
    API-->>Dashboard: Remediation data
    Dashboard->>Dashboard: Show completion badge
```

---

## Bulk Operations

```mermaid
sequenceDiagram
    actor User as Triage Team
    participant Dashboard
    participant API
    participant DB

    Note over User,DB: During Preparation or Active Session

    User->>Dashboard: Define Bulk Plan
    Dashboard->>User: Select Filters<br/>(severity, namespace, package)

    User->>Dashboard: Choose Action<br/>(accept_risk/remediate/etc)

    Dashboard->>API: POST /api/v1/triage/bulk-plans
    activate API

    Note over API: {<br/>name: "Accept All LOW npm",<br/>filters: {<br/>  severity: ["LOW"],<br/>  package_name: ["npm"]<br/>},<br/>action: "accept_risk",<br/>metadata: {reason: "Low risk"}

    API->>DB: BEGIN TRANSACTION

    API->>DB: INSERT INTO triage_bulk_plans
    DB-->>API: plan_id

    API->>DB: SELECT COUNT(*)<br/>FROM vulnerabilities<br/>WHERE matches filters
    DB-->>API: estimated_count

    API->>DB: UPDATE plan<br/>SET estimated_count

    API->>DB: COMMIT
    API-->>Dashboard: {id, estimated_count}
    deactivate API

    Dashboard-->>User: Plan Created<br/>Will affect N vulnerabilities

    rect rgb(255, 220, 220)
        Note over User: Review and Confirm

        User->>Dashboard: Execute Bulk Plan
        Dashboard->>API: POST /api/v1/triage/bulk-plans/:id/execute
        activate API

        Note over API: {executed_by: "user@company.com"}

        API->>DB: BEGIN TRANSACTION

        API->>DB: SELECT vulnerabilities<br/>WHERE matches plan filters
        DB-->>API: affected_vulns[]

        loop For each vulnerability
            alt action: accept_risk
                API->>DB: INSERT INTO triage_decisions<br/>(decision: 'accept_risk')
                API->>DB: UPDATE vulnerability_instances<br/>SET status = 'accepted_risk'
            else action: remediate
                API->>DB: INSERT INTO triage_decisions<br/>(decision: 'remediate')
                API->>DB: INSERT INTO remediations
            else action: escalate
                API->>DB: INSERT INTO triage_decisions<br/>(decision: 'escalate')
                API->>DB: INSERT INTO escalations
            else action: false_positive
                API->>DB: INSERT INTO triage_decisions<br/>(decision: 'false_positive')
                API->>DB: UPDATE vulnerability_instances<br/>SET status = 'false_positive'
            end
        end

        API->>DB: INSERT INTO triage_bulk_operations<br/>plan_id, executed_by, affected_count

        API->>DB: UPDATE triage_bulk_plans<br/>SET executed_at = NOW()

        API->>DB: COMMIT TRANSACTION

        API-->>Dashboard: {affected_count: N}
        deactivate API

        Dashboard-->>User: Bulk Action Complete<br/>N vulnerabilities processed
    end
```

---

## Auto-Resolution Integration

### Vulnerability Lifecycle with Auto-Resolution

```mermaid
stateDiagram-v2
    [*] --> open: Scan Detects Vulnerability

    open --> accepted_risk: Triage: Accept Risk
    open --> false_positive: Triage: False Positive
    open --> resolved: Auto-Resolve<br/>(Not in Scan)
    open --> resolved: Manual Resolve

    resolved --> open: Re-opened<br/>(Reappears in Scan)

    accepted_risk --> [*]
    false_positive --> [*]
    resolved --> [*]

    note right of open
        vulnerability_instances.status = 'open'
        Can be triaged
        Tracked in metrics
    end note

    note right of resolved
        resolution_type: 'auto' or 'manual'
        resolved_at: timestamp
        resolved_by_scan_id: scan that triggered

        If linked remediation exists:
        → Auto-complete remediation
    end note

    note left of accepted_risk
        Excluded from SLA tracking
        Documented in triage decision
    end note
```

### Auto-Resolution with Remediation

```mermaid
flowchart TB
    Start([Scan Completes])
    Start --> ProcessScan[Process Scan Results<br/>for Workload]

    ProcessScan --> QueryDB[Query: Open Vulnerabilities<br/>for this Workload]
    QueryDB --> CompareVulns{Compare:<br/>DB Vulns vs<br/>Scan Vulns}

    CompareVulns -->|Vuln in Scan| StillOpen[Keep Status: open]
    CompareVulns -->|Vuln NOT in Scan| AutoResolve[Auto-Resolve]

    AutoResolve --> UpdateInstance[UPDATE vulnerability_instances<br/>status = 'resolved'<br/>resolution_type = 'auto'<br/>resolved_at = NOW()<br/>resolved_by_scan_id = scan_id]

    UpdateInstance --> AddComment[INSERT comment<br/>'Auto-resolved: no longer detected']

    AddComment --> CheckRemediation{Active Remediation<br/>Exists?}

    CheckRemediation -->|Yes| CompleteRemediation[UPDATE remediations<br/>status = 'completed'<br/>completion_method = 'auto_resolved'<br/>completed_at = NOW()]
    CheckRemediation -->|No| Done

    CompleteRemediation --> Done([Vulnerability<br/>Auto-Resolved])
    StillOpen --> Done

    style Start fill:#e1f5e1
    style AutoResolve fill:#d4edda
    style Done fill:#e1f5e1
```

---

## Complete Triage Flow Summary

```mermaid
graph TB
    subgraph "1. Discovery"
        A[Scan Discovers<br/>Vulnerabilities]
        B[(vulnerability_instances<br/>status: open)]
        A --> B
    end

    subgraph "2. Preparation"
        C[Create Triage Session<br/>Status: PREPARING]
        D[Prep Lead Reviews]
        E[Create Preparations]
        F[Define Bulk Plans]
        G[Flag Priority Items]

        B --> C
        C --> D
        D --> E
        D --> F
        D --> G
    end

    subgraph "3. Session"
        H[Activate Session<br/>Status: ACTIVE]
        I[Team Makes Decisions]

        E --> H
        F --> H
        G --> H
        H --> I
    end

    subgraph "4. Decision Paths"
        J1[Accept Risk]
        J2[Escalate]
        J3[Remediate]
        J4[False Positive]

        I --> J1
        I --> J2
        I --> J3
        I --> J4

        J1 --> K1[Status: accepted_risk]
        J2 --> K2[Create Escalation<br/>Notify Teams]
        J3 --> K3[Create Remediation<br/>Status: planned]
        J4 --> K4[Status: false_positive]
    end

    subgraph "5. Remediation Tracking"
        L[Developer Works]
        M[Status: in_progress]
        N{Fixed?}
        O[Auto-Resolve on Scan]
        P[Status: completed]

        K3 --> L
        L --> M
        M --> N
        N -->|Yes| O
        N -->|No| M
        O --> P
    end

    subgraph "6. Completion"
        Q[Complete Session<br/>Status: COMPLETED]
        R[Metrics Finalized]
        S[Audit Trail Complete]

        K1 --> Q
        K2 --> Q
        P --> Q
        K4 --> Q

        Q --> R
        R --> S
    end

    style A fill:#e1f5e1
    style J1 fill:#f8d7da
    style J2 fill:#d1ecf1
    style J3 fill:#d4edda
    style J4 fill:#e2e3e5
    style S fill:#e1f5e1
```

---

## Database State Transitions

### Triage Session States

| State | Description | Next Possible States | Triggered By |
|-------|-------------|---------------------|--------------|
| `PREPARING` | Initial state, preparation phase | `ACTIVE`, `CANCELLED` | Session creation |
| `ACTIVE` | Live triage session in progress | `COMPLETED`, `CANCELLED` | Prep lead activates |
| `COMPLETED` | Session finished, all decisions made | None (terminal) | Completion API call |
| `CANCELLED` | Session cancelled | None (terminal) | Manual cancellation |

### Vulnerability Instance States

| State | Description | How Reached | Auto-Resolve Eligible |
|-------|-------------|-------------|---------------------|
| `open` | Active vulnerability, needs triage | Initial scan detection | Yes |
| `accepted_risk` | Risk accepted by team | Triage decision | No |
| `false_positive` | Scanner false positive | Triage decision | No |
| `resolved` | Vulnerability fixed | Auto-resolve or manual | N/A (already resolved) |

### Remediation States

| State | Description | Next Possible States | Completion Methods |
|-------|-------------|---------------------|-------------------|
| `planned` | Assigned but not started | `in_progress`, `abandoned` | N/A |
| `in_progress` | Actively being worked on | `completed`, `abandoned` | N/A |
| `completed` | Work finished | None (terminal) | `auto_resolved`, `manual`, `version_upgrade` |
| `abandoned` | Will not be fixed | None (terminal) | N/A |

### Escalation States

| State | Description | Next Possible States |
|-------|-------------|---------------------|
| `pending` | Escalation created, awaiting response | `acknowledged`, `resolved` |
| `acknowledged` | Team aware, investigating | `resolved` |
| `resolved` | Escalation closed | None (terminal) |

---

## API Endpoint Reference

### Session Management
- `POST /api/v1/triage/sessions` - Create session
- `GET /api/v1/triage/sessions` - List all sessions
- `GET /api/v1/triage/sessions/:id` - Get session details
- `PATCH /api/v1/triage/sessions/:id` - Update session
- `PATCH /api/v1/triage/sessions/:id/status` - Change status
- `POST /api/v1/triage/sessions/:id/complete` - Complete session
- `DELETE /api/v1/triage/sessions/:id` - Delete session

### Preparation Phase
- `GET /api/v1/triage/sessions/:id/preparations` - List preparations
- `POST /api/v1/triage/preparations` - Create preparation
- `PATCH /api/v1/triage/preparations/:id` - Update preparation
- `DELETE /api/v1/triage/preparations/:id` - Delete preparation

### Decision Making
- `POST /api/v1/triage/decisions` - Record decision

### Bulk Operations
- `GET /api/v1/triage/sessions/:id/bulk-plans` - List bulk plans
- `POST /api/v1/triage/bulk-plans` - Create bulk plan
- `POST /api/v1/triage/bulk-plans/:id/execute` - Execute bulk plan

### Remediation Tracking
- `GET /api/v1/triage/remediations` - List remediations
- `GET /api/v1/triage/remediations/:id` - Get remediation details
- `PATCH /api/v1/triage/remediations/:id` - Update remediation

### Metrics & Reporting
- `GET /api/v1/triage/report` - Generate triage report
- `GET /api/v1/triage/sessions/:id/metrics` - Session metrics
- `GET /api/v1/triage/overdue` - Overdue remediations

---

## Best Practices

### Session Planning
1. **Schedule Regular Sessions**: Weekly or bi-weekly triage sessions
2. **Prepare Thoroughly**: Use preparation phase to review vulnerabilities
3. **Set Clear Goals**: Target number of decisions per session
4. **Time-box Sessions**: Keep sessions focused (1-2 hours max)

### Decision Making
1. **Be Consistent**: Use same criteria across team
2. **Document Decisions**: Always add meaningful notes
3. **Set Realistic Dates**: Target dates should be achievable
4. **Follow Up**: Track remediations to completion

### Bulk Operations
1. **Review Before Execute**: Double-check filters
2. **Start Small**: Test with conservative filters first
3. **Document Rationale**: Explain why bulk action was taken
4. **Monitor Results**: Check affected vulnerabilities

### Remediation Tracking
1. **Assign Clearly**: Specify exact person/team
2. **Prioritize**: Focus on critical/high first
3. **Track Progress**: Regular status updates
4. **Celebrate Wins**: Acknowledge auto-resolved items

---

## Troubleshooting

### Common Issues

**Issue**: Remediation not auto-completing when vulnerability is fixed
- **Check**: Is vulnerability actually resolved in scan?
- **Check**: Is there a newer scan after the fix?
- **Check**: Is the workload still being scanned?

**Issue**: Bulk operation affected wrong vulnerabilities
- **Solution**: Review filters before execution
- **Solution**: Use preparation phase to flag candidates first
- **Prevention**: Test filters with read-only query first

**Issue**: Session stuck in PREPARING state
- **Solution**: Update status to ACTIVE manually
- **Check**: Are preparations incomplete?

**Issue**: Cannot complete session
- **Check**: Are there required decisions pending?
- **Check**: Session status is ACTIVE?

---

## Change Log

- **2025-10-30**: Initial version created (v1.0)
  - Complete workflow diagrams
  - All decision flows
  - Auto-resolution integration
  - Bulk operations
  - API reference

---

## Related Documentation

- [Feature Roadmap](FEATURE_ROADMAP.md)
- [API Documentation](api-reference.md)
- [Database Schema](../database/migrations/)
- [Deployment Guide](deployment.md)
