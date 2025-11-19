-- Migration: Fix updated_at triggers
-- Remove triggers from tables that don't have updated_at column
-- Ensure trigger for workloads exists (which gets updated_at via migration 002)

-- Drop triggers for tables that don't have updated_at column
DROP TRIGGER IF EXISTS update_vulnerabilities_updated_at ON vulnerabilities;
DROP TRIGGER IF EXISTS update_comments_updated_at ON comments;
DROP TRIGGER IF EXISTS update_escalations_updated_at ON escalations;

-- Ensure trigger for workloads exists (workloads gets updated_at in migration 002)
-- PostgreSQL doesn't support IF NOT EXISTS for CREATE TRIGGER, so drop first
DROP TRIGGER IF EXISTS update_workloads_updated_at ON workloads;
CREATE TRIGGER update_workloads_updated_at
    BEFORE UPDATE ON workloads
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
