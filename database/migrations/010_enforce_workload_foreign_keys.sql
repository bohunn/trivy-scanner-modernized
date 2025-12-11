-- Migration: Enforce NOT NULL on vulnerability_instances foreign keys
-- This migration ensures data integrity by requiring workload associations
--
-- PREREQUISITE: Run data cleanup first to remove orphaned records
-- Use DataMaintenanceService.runFullCleanup(dryRun: false) before applying this migration

-- Step 1: Clean up any orphaned vulnerability_instances (safety check)
-- Delete instances with NULL workload_id
DELETE FROM vulnerability_instances WHERE workload_id IS NULL;

-- Delete instances referencing non-existent workloads
DELETE FROM vulnerability_instances vi
WHERE NOT EXISTS (
    SELECT 1 FROM workloads w WHERE w.id = vi.workload_id
);

-- Delete instances referencing non-existent vulnerabilities
DELETE FROM vulnerability_instances vi
WHERE NOT EXISTS (
    SELECT 1 FROM vulnerabilities v WHERE v.id = vi.vulnerability_id
);

-- Step 2: Clean up orphaned vulnerabilities (no instances)
DELETE FROM vulnerabilities v
WHERE NOT EXISTS (
    SELECT 1 FROM vulnerability_instances vi WHERE vi.vulnerability_id = v.id
);

-- Step 3: Add NOT NULL constraints to foreign keys
ALTER TABLE vulnerability_instances
    ALTER COLUMN vulnerability_id SET NOT NULL,
    ALTER COLUMN workload_id SET NOT NULL;

-- Step 4: Add index for better join performance
CREATE INDEX IF NOT EXISTS idx_vuln_instances_workload
    ON vulnerability_instances(workload_id);

CREATE INDEX IF NOT EXISTS idx_vuln_instances_vulnerability
    ON vulnerability_instances(vulnerability_id);

-- Verify constraints are in place
DO $$
BEGIN
    -- Check vulnerability_id NOT NULL
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'vulnerability_instances'
        AND column_name = 'vulnerability_id'
        AND is_nullable = 'YES'
    ) THEN
        RAISE EXCEPTION 'vulnerability_id constraint not applied';
    END IF;

    -- Check workload_id NOT NULL
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'vulnerability_instances'
        AND column_name = 'workload_id'
        AND is_nullable = 'YES'
    ) THEN
        RAISE EXCEPTION 'workload_id constraint not applied';
    END IF;

    RAISE NOTICE 'Migration 010 completed: NOT NULL constraints enforced on vulnerability_instances';
END $$;
