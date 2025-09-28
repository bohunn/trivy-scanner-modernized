-- Enhanced Triage System Migration
-- This migration adds support for three-phase triage workflow with preparation phase

-- First, add missing image_tag column to workloads (if not exists)
ALTER TABLE workloads ADD COLUMN IF NOT EXISTS image_tag VARCHAR(255);

-- Enhance triage_sessions table for three-phase workflow
ALTER TABLE triage_sessions
  ADD COLUMN IF NOT EXISTS prep_completed_at TIMESTAMP,
  ADD COLUMN IF NOT EXISTS session_started_at TIMESTAMP,
  ADD COLUMN IF NOT EXISTS prep_lead VARCHAR(255),
  ADD COLUMN IF NOT EXISTS prep_notes TEXT,
  ADD COLUMN IF NOT EXISTS vulnerabilities_reviewed INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS vulnerabilities_flagged INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bulk_operations_planned INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS session_duration_minutes INTEGER,
  ADD COLUMN IF NOT EXISTS prep_duration_minutes INTEGER,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP;

-- Update status enum to include new phases
-- Note: In PostgreSQL, we need to handle enum updates carefully
-- For now, we'll use VARCHAR which is already in place

-- Create table for tracking vulnerability preparation during prep phase
CREATE TABLE IF NOT EXISTS triage_preparations (
  id SERIAL PRIMARY KEY,
  session_id INTEGER REFERENCES triage_sessions(id) ON DELETE CASCADE,
  vulnerability_id INTEGER REFERENCES vulnerabilities(id) ON DELETE CASCADE,
  prep_status VARCHAR(50) NOT NULL DEFAULT 'pending', -- 'pending', 'reviewed', 'flagged', 'bulk_candidate', 'needs_discussion'
  prep_notes TEXT,
  preliminary_decision VARCHAR(50), -- 'accept_risk', 'escalate', 'remediate', 'false_positive'
  priority_flag VARCHAR(20) DEFAULT 'medium', -- 'low', 'medium', 'high', 'critical'
  prep_by VARCHAR(255) NOT NULL,
  prep_at TIMESTAMP DEFAULT NOW(),

  CONSTRAINT unique_prep_vuln_session UNIQUE(session_id, vulnerability_id)
);

-- Create table for bulk operation planning
CREATE TABLE IF NOT EXISTS triage_bulk_plans (
  id SERIAL PRIMARY KEY,
  session_id INTEGER REFERENCES triage_sessions(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  filters JSONB NOT NULL, -- Stores filter criteria (severity, namespace, etc.)
  estimated_count INTEGER DEFAULT 0,
  actual_count INTEGER DEFAULT 0,
  status VARCHAR(50) DEFAULT 'planned', -- 'planned', 'ready', 'executed', 'cancelled'
  action VARCHAR(50) NOT NULL, -- 'accept_risk', 'escalate', 'remediate', 'false_positive'
  metadata JSONB, -- Additional data like reason, assigned_to, target_date
  created_during_prep BOOLEAN DEFAULT true,
  executed_at TIMESTAMP,
  executed_by VARCHAR(255),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Create table for tracking bulk operation execution
CREATE TABLE IF NOT EXISTS triage_bulk_operations (
  id SERIAL PRIMARY KEY,
  session_id INTEGER REFERENCES triage_sessions(id) ON DELETE CASCADE,
  bulk_plan_id INTEGER REFERENCES triage_bulk_plans(id) ON DELETE CASCADE,
  vulnerability_ids INTEGER[], -- Array of affected vulnerability IDs
  operation_type VARCHAR(50) NOT NULL,
  metadata JSONB,
  executed_by VARCHAR(255) NOT NULL,
  executed_at TIMESTAMP DEFAULT NOW()
);

-- Create table for session metrics and analytics
CREATE TABLE IF NOT EXISTS triage_session_metrics (
  session_id INTEGER PRIMARY KEY REFERENCES triage_sessions(id) ON DELETE CASCADE,
  total_vulnerabilities INTEGER NOT NULL DEFAULT 0,
  decisions_made INTEGER NOT NULL DEFAULT 0,
  bulk_operations_count INTEGER DEFAULT 0,
  individual_decisions_count INTEGER DEFAULT 0,
  prep_duration_minutes INTEGER,
  session_duration_minutes INTEGER,
  efficiency_score DECIMAL(5,2), -- decisions per minute
  prep_completion_rate DECIMAL(5,2), -- percentage of vulnerabilities reviewed in prep
  decision_breakdown JSONB, -- Count by decision type
  calculated_at TIMESTAMP DEFAULT NOW()
);

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_triage_preparations_session ON triage_preparations(session_id);
CREATE INDEX IF NOT EXISTS idx_triage_preparations_vuln ON triage_preparations(vulnerability_id);
CREATE INDEX IF NOT EXISTS idx_triage_preparations_status ON triage_preparations(prep_status);
CREATE INDEX IF NOT EXISTS idx_triage_preparations_priority ON triage_preparations(priority_flag);

CREATE INDEX IF NOT EXISTS idx_triage_bulk_plans_session ON triage_bulk_plans(session_id);
CREATE INDEX IF NOT EXISTS idx_triage_bulk_plans_status ON triage_bulk_plans(status);

CREATE INDEX IF NOT EXISTS idx_triage_bulk_operations_session ON triage_bulk_operations(session_id);
CREATE INDEX IF NOT EXISTS idx_triage_bulk_operations_plan ON triage_bulk_operations(bulk_plan_id);

-- Create function to automatically update session metrics
CREATE OR REPLACE FUNCTION update_triage_session_metrics(session_id_param INTEGER)
RETURNS VOID AS $$
DECLARE
  total_vulns INTEGER;
  decisions_count INTEGER;
  bulk_ops_count INTEGER;
  individual_decisions INTEGER;
  decision_stats JSONB;
BEGIN
  -- Count total vulnerabilities in session
  SELECT COUNT(*) INTO total_vulns
  FROM triage_preparations
  WHERE session_id = session_id_param;

  -- Count decisions made
  SELECT COUNT(*) INTO decisions_count
  FROM triage_decisions
  WHERE session_id = session_id_param;

  -- Count bulk operations
  SELECT COUNT(*) INTO bulk_ops_count
  FROM triage_bulk_operations
  WHERE session_id = session_id_param;

  -- Calculate individual decisions (non-bulk)
  individual_decisions := decisions_count - COALESCE(
    (SELECT SUM(array_length(vulnerability_ids, 1))
     FROM triage_bulk_operations
     WHERE session_id = session_id_param), 0
  );

  -- Get decision breakdown
  SELECT jsonb_object_agg(decision, count) INTO decision_stats
  FROM (
    SELECT decision, COUNT(*) as count
    FROM triage_decisions
    WHERE session_id = session_id_param
    GROUP BY decision
  ) stats;

  -- Upsert metrics
  INSERT INTO triage_session_metrics (
    session_id, total_vulnerabilities, decisions_made,
    bulk_operations_count, individual_decisions_count, decision_breakdown
  )
  VALUES (
    session_id_param, total_vulns, decisions_count,
    bulk_ops_count, individual_decisions, decision_stats
  )
  ON CONFLICT (session_id) DO UPDATE SET
    total_vulnerabilities = EXCLUDED.total_vulnerabilities,
    decisions_made = EXCLUDED.decisions_made,
    bulk_operations_count = EXCLUDED.bulk_operations_count,
    individual_decisions_count = EXCLUDED.individual_decisions_count,
    decision_breakdown = EXCLUDED.decision_breakdown,
    calculated_at = NOW();
END;
$$ LANGUAGE plpgsql;

-- Create trigger to update metrics when decisions are made
CREATE OR REPLACE FUNCTION trigger_update_session_metrics()
RETURNS TRIGGER AS $$
BEGIN
  PERFORM update_triage_session_metrics(NEW.session_id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Drop existing trigger if it exists and create new one
DROP TRIGGER IF EXISTS trigger_update_metrics_on_decision ON triage_decisions;
CREATE TRIGGER trigger_update_metrics_on_decision
  AFTER INSERT OR UPDATE OR DELETE ON triage_decisions
  FOR EACH ROW
  EXECUTE FUNCTION trigger_update_session_metrics();

-- Sample data comment (not executed, just for reference)
/*
Example usage:

-- Create a new triage session in PREPARING state
INSERT INTO triage_sessions (session_date, status, prep_lead, notes)
VALUES ('2024-09-30', 'PREPARING', 'alice@company.com', 'Weekly triage preparation');

-- Add preparation records during prep phase
INSERT INTO triage_preparations (session_id, vulnerability_id, prep_status, prep_notes, priority_flag, prep_by)
VALUES (1, 123, 'flagged', 'Critical vulnerability in production nginx', 'critical', 'alice@company.com');

-- Create bulk operation plan
INSERT INTO triage_bulk_plans (session_id, name, filters, action, metadata)
VALUES (1, 'Accept MEDIUM in dev environments',
        '{"severity": ["MEDIUM"], "namespaces": ["dev", "staging"]}',
        'accept_risk',
        '{"reason": "Development environments have acceptable risk tolerance"}');
*/