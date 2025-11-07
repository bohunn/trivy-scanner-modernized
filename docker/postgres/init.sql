-- Database initialization script for Trivy Scanner
-- This script creates the necessary tables and indexes for the vulnerability management system

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Scans table - tracks scan executions (created first as it's referenced by workloads)
CREATE TABLE IF NOT EXISTS scans (
    id SERIAL PRIMARY KEY,
    namespace VARCHAR(255),
    scan_label VARCHAR(255),
    status VARCHAR(50) NOT NULL DEFAULT 'running',
    vulnerabilities_found INTEGER DEFAULT 0,
    started_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    trivy_version VARCHAR(50),
    scan_config JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Workloads table - represents Kubernetes workloads being scanned
CREATE TABLE IF NOT EXISTS workloads (
    id SERIAL PRIMARY KEY,
    scan_id INTEGER NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
    namespace VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    kind VARCHAR(100) NOT NULL,
    image_name VARCHAR(500),
    image_tag VARCHAR(255),
    image_created TIMESTAMP WITH TIME ZONE,
    base_image_created TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Vulnerabilities table - stores unique vulnerability information
CREATE TABLE IF NOT EXISTS vulnerabilities (
    id SERIAL PRIMARY KEY,
    cve_id VARCHAR(255) NOT NULL,
    package_name VARCHAR(255) NOT NULL,
    package_version VARCHAR(255),
    severity VARCHAR(50) NOT NULL,
    title TEXT,
    description TEXT,
    primary_url TEXT,
    published_date TIMESTAMP WITH TIME ZONE,
    fixed_version VARCHAR(255),
    scanner_type VARCHAR(100) NOT NULL,
    first_detected TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_seen TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(cve_id, package_name, package_version, scanner_type)
);

-- Vulnerability instances table - links vulnerabilities to workloads for each scan
CREATE TABLE IF NOT EXISTS vulnerability_instances (
    id SERIAL PRIMARY KEY,
    vulnerability_id INTEGER NOT NULL REFERENCES vulnerabilities(id) ON DELETE CASCADE,
    workload_id INTEGER NOT NULL REFERENCES workloads(id) ON DELETE CASCADE,
    scan_id INTEGER NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
    status VARCHAR(50) DEFAULT 'open',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP WITH TIME ZONE,
    resolution_type VARCHAR(20),
    resolution_reason TEXT,
    resolved_by_scan_id INTEGER REFERENCES scans(id),
    UNIQUE(vulnerability_id, workload_id)
);

-- Comments table - stores triage comments and notes
CREATE TABLE IF NOT EXISTS comments (
    id SERIAL PRIMARY KEY,
    vulnerability_id INTEGER NOT NULL REFERENCES vulnerabilities(id) ON DELETE CASCADE,
    author VARCHAR(255) NOT NULL,
    comment TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Escalations table - tracks escalated vulnerabilities
CREATE TABLE IF NOT EXISTS escalations (
    id SERIAL PRIMARY KEY,
    vulnerability_id INTEGER NOT NULL REFERENCES vulnerabilities(id) ON DELETE CASCADE,
    escalated_by VARCHAR(255) NOT NULL,
    escalated_to VARCHAR(255) NOT NULL,
    reason TEXT NOT NULL,
    priority VARCHAR(50) DEFAULT 'medium',
    status VARCHAR(50) DEFAULT 'open',
    due_date TIMESTAMP WITH TIME ZONE,
    resolved_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_scans_namespace ON scans(namespace);
CREATE INDEX IF NOT EXISTS idx_scans_status ON scans(status);
CREATE INDEX IF NOT EXISTS idx_scans_started_at ON scans(started_at);

CREATE INDEX IF NOT EXISTS idx_workloads_scan_id ON workloads(scan_id);
CREATE INDEX IF NOT EXISTS idx_workloads_namespace ON workloads(namespace);
CREATE INDEX IF NOT EXISTS idx_workloads_kind ON workloads(kind);

CREATE INDEX IF NOT EXISTS idx_vulnerabilities_cve_id ON vulnerabilities(cve_id);
CREATE INDEX IF NOT EXISTS idx_vulnerabilities_severity ON vulnerabilities(severity);
CREATE INDEX IF NOT EXISTS idx_vulnerabilities_package_name ON vulnerabilities(package_name);
CREATE INDEX IF NOT EXISTS idx_vulnerabilities_scanner_type ON vulnerabilities(scanner_type);
CREATE INDEX IF NOT EXISTS idx_vulnerabilities_last_seen ON vulnerabilities(last_seen);

CREATE INDEX IF NOT EXISTS idx_vulnerability_instances_vulnerability_id ON vulnerability_instances(vulnerability_id);
CREATE INDEX IF NOT EXISTS idx_vulnerability_instances_workload_id ON vulnerability_instances(workload_id);
CREATE INDEX IF NOT EXISTS idx_vulnerability_instances_scan_id ON vulnerability_instances(scan_id);
CREATE INDEX IF NOT EXISTS idx_vulnerability_instances_status ON vulnerability_instances(status);
CREATE INDEX IF NOT EXISTS idx_instances_resolved_at ON vulnerability_instances(resolved_at);
CREATE INDEX IF NOT EXISTS idx_instances_resolution_type ON vulnerability_instances(resolution_type);

CREATE INDEX IF NOT EXISTS idx_comments_vulnerability_id ON comments(vulnerability_id);
CREATE INDEX IF NOT EXISTS idx_comments_created_at ON comments(created_at);

CREATE INDEX IF NOT EXISTS idx_escalations_vulnerability_id ON escalations(vulnerability_id);
CREATE INDEX IF NOT EXISTS idx_escalations_status ON escalations(status);

-- Create indexes only if the columns exist
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'escalations'
        AND column_name = 'priority'
    ) THEN
        CREATE INDEX IF NOT EXISTS idx_escalations_priority ON escalations(priority);
    END IF;

    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'escalations'
        AND column_name = 'due_date'
    ) THEN
        CREATE INDEX IF NOT EXISTS idx_escalations_due_date ON escalations(due_date);
    END IF;
END $$;

-- Create a function to automatically update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Create triggers to automatically update updated_at timestamps
CREATE TRIGGER update_scans_updated_at BEFORE UPDATE ON scans
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_comments_updated_at BEFORE UPDATE ON comments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_escalations_updated_at BEFORE UPDATE ON escalations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Triage sessions tracking
CREATE TABLE IF NOT EXISTS triage_sessions (
    id SERIAL PRIMARY KEY,
    session_date DATE NOT NULL,
    attendees TEXT[],
    status VARCHAR(20) DEFAULT 'active',
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Triage decisions per vulnerability
CREATE TABLE IF NOT EXISTS triage_decisions (
    id SERIAL PRIMARY KEY,
    session_id INTEGER REFERENCES triage_sessions(id) ON DELETE CASCADE,
    vulnerability_id INTEGER REFERENCES vulnerabilities(id),
    decision VARCHAR(50),
    assigned_to VARCHAR(100),
    target_date DATE,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Configuration and notifications
CREATE TABLE IF NOT EXISTS notification_settings (
    id SERIAL PRIMARY KEY,
    setting_name VARCHAR(100) UNIQUE NOT NULL,
    setting_value JSONB NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Additional indexes
CREATE INDEX IF NOT EXISTS idx_triage_sessions_date ON triage_sessions(session_date);
CREATE INDEX IF NOT EXISTS idx_triage_sessions_status ON triage_sessions(status);
CREATE INDEX IF NOT EXISTS idx_triage_decisions_session ON triage_decisions(session_id);
CREATE INDEX IF NOT EXISTS idx_triage_decisions_vuln ON triage_decisions(vulnerability_id);
CREATE INDEX IF NOT EXISTS idx_triage_decisions_decision ON triage_decisions(decision);

-- Insert default notification settings
INSERT INTO notification_settings (setting_name, setting_value)
VALUES
('teams_webhook_url', '""'::jsonb),
('escalation_rules', '[
  {
    "name": "Critical vulnerabilities older than 7 days",
    "condition": {"severity": "CRITICAL", "age_days": 7},
    "escalation_level": 1
  },
  {
    "name": "High vulnerabilities older than 30 days",
    "condition": {"severity": "HIGH", "age_days": 30},
    "escalation_level": 1
  }
]'::jsonb)
ON CONFLICT (setting_name) DO NOTHING;