-- Migration: Fix updated_at triggers
-- Remove triggers from tables that don't have updated_at column
-- Add trigger for workloads which gets updated_at via migration 002

DROP TRIGGER IF EXISTS update_vulnerabilities_updated_at ON vulnerabilities;
DROP TRIGGER IF EXISTS update_comments_updated_at ON comments;
DROP TRIGGER IF EXISTS update_escalations_updated_at ON escalations;

-- Add trigger for workloads (which now has updated_at from migration 002)
CREATE TRIGGER IF NOT EXISTS update_workloads_updated_at BEFORE UPDATE ON workloads
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
