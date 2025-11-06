-- Migration: Add auto-resolution tracking fields to vulnerability_instances
-- This enables automatic detection and tracking of vulnerabilities that are resolved between scans

-- Add new columns to vulnerability_instances table
ALTER TABLE vulnerability_instances
ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMP,
ADD COLUMN IF NOT EXISTS resolution_type VARCHAR(20), -- 'manual' or 'auto'
ADD COLUMN IF NOT EXISTS resolution_reason TEXT,
ADD COLUMN IF NOT EXISTS resolved_by_scan_id INTEGER REFERENCES scans(id);

-- Create index for faster queries on resolved vulnerabilities
CREATE INDEX IF NOT EXISTS idx_instances_resolved_at ON vulnerability_instances(resolved_at);
CREATE INDEX IF NOT EXISTS idx_instances_resolution_type ON vulnerability_instances(resolution_type);

-- Update existing resolved instances to have resolution_type = 'manual'
UPDATE vulnerability_instances
SET resolution_type = 'manual'
WHERE status IN ('resolved', 'false_positive', 'accepted_risk')
AND resolution_type IS NULL;

-- Add comment explaining the new fields
COMMENT ON COLUMN vulnerability_instances.resolved_at IS 'Timestamp when the vulnerability instance was marked as resolved';
COMMENT ON COLUMN vulnerability_instances.resolution_type IS 'How the vulnerability was resolved: manual (user action) or auto (not found in scan)';
COMMENT ON COLUMN vulnerability_instances.resolution_reason IS 'Detailed reason or description of the resolution';
COMMENT ON COLUMN vulnerability_instances.resolved_by_scan_id IS 'Scan ID that triggered auto-resolution (NULL for manual resolutions)';
