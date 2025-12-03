-- Migration 008: Migrate triage decision and session status values
-- This migration updates existing data to match the new API schema
--
-- Changes:
-- 1. triage_decisions.decision: accept_risk -> accepted_risk, remediate -> needs_remediation, escalate -> needs_remediation
-- 2. triage_sessions.status: active -> ACTIVE, completed -> COMPLETED, cancelled -> CANCELLED

-- Step 1: Migrate triage_decisions.decision values
-- Update accept_risk to accepted_risk
UPDATE triage_decisions
SET decision = 'accepted_risk'
WHERE decision = 'accept_risk';

-- Update remediate to needs_remediation
UPDATE triage_decisions
SET decision = 'needs_remediation'
WHERE decision = 'remediate';

-- Update escalate to needs_remediation (escalated items now tracked as needing remediation)
UPDATE triage_decisions
SET decision = 'needs_remediation'
WHERE decision = 'escalate';

-- Step 2: Migrate triage_sessions.status values to uppercase
UPDATE triage_sessions
SET status = 'ACTIVE'
WHERE status = 'active';

UPDATE triage_sessions
SET status = 'COMPLETED'
WHERE status = 'completed';

UPDATE triage_sessions
SET status = 'CANCELLED'
WHERE status = 'cancelled';

-- Step 3: Verification queries (for manual review after migration)
-- SELECT decision, COUNT(*) FROM triage_decisions GROUP BY decision;
-- SELECT status, COUNT(*) FROM triage_sessions GROUP BY status;
