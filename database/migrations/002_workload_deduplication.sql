-- Workload Deduplication Migration
-- This migration adds proper deduplication for workloads by natural key (namespace, name, kind)

-- First, ensure image_tag column exists (was added in enhanced triage but not in base schema)
ALTER TABLE workloads ADD COLUMN IF NOT EXISTS image_tag VARCHAR(255);

-- Add last_scan_id to track the most recent scan that found this workload
ALTER TABLE workloads ADD COLUMN IF NOT EXISTS last_scan_id INTEGER REFERENCES scans(id);

-- Update last_scan_id to match scan_id for existing records
UPDATE workloads SET last_scan_id = scan_id WHERE last_scan_id IS NULL;

-- Add updated_at timestamp to track when workload was last seen
ALTER TABLE workloads ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW();

-- Update updated_at to match created_at for existing records
UPDATE workloads SET updated_at = created_at WHERE updated_at IS NULL;

-- Add unique constraint on workload natural key
-- Note: We need to handle duplicates first
DO $$
BEGIN
  -- Check if constraint already exists
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'unique_workload_identity'
  ) THEN
    -- Create unique constraint
    ALTER TABLE workloads ADD CONSTRAINT unique_workload_identity
      UNIQUE(namespace, name, kind);
  END IF;
END $$;

-- Create index for performance on workload lookups
CREATE INDEX IF NOT EXISTS idx_workloads_identity ON workloads(namespace, name, kind);
CREATE INDEX IF NOT EXISTS idx_workloads_last_scan ON workloads(last_scan_id);

-- Update vulnerability_instances to ensure scan_id is properly tracked
-- The scan_id in vulnerability_instances tracks when the vulnerability was detected
-- No changes needed to vulnerability_instances structure

COMMENT ON COLUMN workloads.scan_id IS 'The scan that first discovered this workload';
COMMENT ON COLUMN workloads.last_scan_id IS 'The most recent scan that found this workload';
COMMENT ON COLUMN workloads.updated_at IS 'Timestamp when workload was last seen in a scan';
COMMENT ON CONSTRAINT unique_workload_identity ON workloads IS 'Ensures workloads are deduplicated by their Kubernetes identity';
