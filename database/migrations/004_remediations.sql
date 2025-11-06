-- Migration: Add Remediations Tracking
-- This migration creates a separate remediations table to track remediation lifecycle
-- while keeping vulnerability_instances.status as 'open' until actually fixed

-- Step 1: Create remediations table
CREATE TABLE IF NOT EXISTS remediations (
    id SERIAL PRIMARY KEY,
    vulnerability_id INTEGER NOT NULL REFERENCES vulnerabilities(id) ON DELETE CASCADE,
    triage_decision_id INTEGER REFERENCES triage_decisions(id) ON DELETE SET NULL,

    -- Assignment & Planning
    assigned_to VARCHAR(255),
    target_date DATE,
    priority VARCHAR(20) CHECK (priority IN ('critical', 'high', 'medium', 'low')),

    -- Status Tracking
    status VARCHAR(50) DEFAULT 'planned' CHECK (status IN ('planned', 'in_progress', 'completed', 'abandoned')),

    -- Completion Details
    completed_at TIMESTAMP,
    completion_method VARCHAR(50), -- 'auto_resolved', 'manual', 'version_upgrade'
    completed_by VARCHAR(255),

    -- Metadata
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Step 2: Create indexes for performance
CREATE INDEX idx_remediations_vuln ON remediations(vulnerability_id);
CREATE INDEX idx_remediations_status ON remediations(status);
CREATE INDEX idx_remediations_assigned ON remediations(assigned_to);
CREATE INDEX idx_remediations_target_date ON remediations(target_date);
CREATE INDEX idx_remediations_triage_decision ON remediations(triage_decision_id);

-- Step 3: Add comments for documentation
COMMENT ON TABLE remediations IS 'Tracks remediation lifecycle for vulnerabilities that were triaged with decision=remediate';
COMMENT ON COLUMN remediations.status IS 'Remediation status: planned (assigned but not started), in_progress (actively working), completed (fixed), abandoned (will not fix)';
COMMENT ON COLUMN remediations.completion_method IS 'How remediation was completed: auto_resolved (detected by scanner), manual (marked by user), version_upgrade (library update)';
COMMENT ON COLUMN remediations.triage_decision_id IS 'Links back to the original triage decision for full audit trail';

-- Step 4: Migrate existing triage decisions where decision = 'remediate'
-- This preserves your existing 17 decisions and creates remediation tracking for any that were 'remediate'
INSERT INTO remediations (
    vulnerability_id,
    triage_decision_id,
    assigned_to,
    target_date,
    status,
    priority,
    notes,
    created_at,
    updated_at
)
SELECT
    td.vulnerability_id,
    td.id as triage_decision_id,
    td.assigned_to,
    td.target_date,
    -- Determine status based on current vulnerability state
    CASE
        -- Check if ALL instances of this vulnerability are resolved
        WHEN (
            SELECT COUNT(*)
            FROM vulnerability_instances vi
            WHERE vi.vulnerability_id = td.vulnerability_id
            AND vi.status = 'open'
        ) = 0
        AND (
            SELECT COUNT(*)
            FROM vulnerability_instances vi
            WHERE vi.vulnerability_id = td.vulnerability_id
            AND vi.status = 'resolved'
        ) > 0
        THEN 'completed'
        ELSE 'planned'
    END as status,
    -- Set priority based on CVE severity
    CASE v.severity
        WHEN 'CRITICAL' THEN 'critical'
        WHEN 'HIGH' THEN 'high'
        WHEN 'MEDIUM' THEN 'medium'
        ELSE 'low'
    END as priority,
    td.notes,
    td.created_at,
    td.created_at as updated_at
FROM triage_decisions td
JOIN vulnerabilities v ON td.vulnerability_id = v.id
WHERE td.decision = 'remediate'
-- Avoid duplicates if migration is run multiple times
AND NOT EXISTS (
    SELECT 1 FROM remediations r
    WHERE r.triage_decision_id = td.id
);

-- Step 5: Update completed remediations with completion details
-- If a remediation's vulnerability is resolved, set completion timestamp
UPDATE remediations r
SET
    completed_at = (
        SELECT MIN(vi.resolved_at)
        FROM vulnerability_instances vi
        WHERE vi.vulnerability_id = r.vulnerability_id
        AND vi.status = 'resolved'
    ),
    completion_method = 'auto_resolved',
    updated_at = NOW()
WHERE r.status = 'completed'
AND r.completed_at IS NULL;

-- Step 6: Add trigger to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_remediations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_remediations_updated_at
    BEFORE UPDATE ON remediations
    FOR EACH ROW
    EXECUTE FUNCTION update_remediations_updated_at();

-- Step 7: Verification queries (commented out, run manually if needed)
-- SELECT COUNT(*) as total_remediations FROM remediations;
-- SELECT status, COUNT(*) FROM remediations GROUP BY status;
-- SELECT priority, COUNT(*) FROM remediations GROUP BY priority;
--
-- -- Show migrated remediations with their original triage decisions
-- SELECT
--     r.id as remediation_id,
--     v.cve_id,
--     v.severity,
--     r.status,
--     r.assigned_to,
--     r.target_date,
--     td.id as triage_decision_id,
--     ts.session_date
-- FROM remediations r
-- JOIN vulnerabilities v ON r.vulnerability_id = v.id
-- JOIN triage_decisions td ON r.triage_decision_id = td.id
-- JOIN triage_sessions ts ON td.session_id = ts.id
-- ORDER BY ts.session_date DESC, v.severity DESC;
