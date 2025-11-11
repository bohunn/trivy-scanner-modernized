-- Trivy Scanner Modernized - Complete Database Schema
-- This file contains the complete database structure for the vulnerability management system

-- Core scan tracking
CREATE TABLE scans (
    id SERIAL PRIMARY KEY,
    namespace VARCHAR(255) NOT NULL,
    scan_label VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL, -- 'running', 'completed', 'failed'
    started_at TIMESTAMP DEFAULT NOW(),
    completed_at TIMESTAMP,
    trivy_version VARCHAR(50),
    scan_config JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Core vulnerability tracking
CREATE TABLE vulnerabilities (
    id SERIAL PRIMARY KEY,
    cve_id VARCHAR(50) NOT NULL,
    package_name VARCHAR(255) NOT NULL,
    package_version VARCHAR(100),
    severity VARCHAR(20) NOT NULL, -- 'CRITICAL', 'HIGH', etc.
    title TEXT,
    description TEXT,
    primary_url VARCHAR(500),
    published_date TIMESTAMP,
    fixed_version VARCHAR(100),
    scanner_type VARCHAR(100), -- 'os/alpine', 'library/npm', etc.
    first_detected TIMESTAMP DEFAULT NOW(),
    last_seen TIMESTAMP DEFAULT NOW()
);

-- Workload/resource tracking
CREATE TABLE workloads (
    id SERIAL PRIMARY KEY,
    scan_id INTEGER REFERENCES scans(id),
    namespace VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    kind VARCHAR(50) NOT NULL, -- 'Deployment', 'StatefulSet', etc.
    image_name VARCHAR(500),
    image_created TIMESTAMP,
    base_image_created TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Vulnerability instances (many-to-many)
CREATE TABLE vulnerability_instances (
    id SERIAL PRIMARY KEY,
    vulnerability_id INTEGER REFERENCES vulnerabilities(id),
    workload_id INTEGER REFERENCES workloads(id),
    scan_id INTEGER REFERENCES scans(id),
    status VARCHAR(50) DEFAULT 'open', -- 'open', 'resolved', 'false_positive', 'accepted_risk'
    created_at TIMESTAMP DEFAULT NOW()
);

-- Triage and escalation comments
CREATE TABLE comments (
    id SERIAL PRIMARY KEY,
    vulnerability_id INTEGER REFERENCES vulnerabilities(id),
    author VARCHAR(255) NOT NULL,
    comment TEXT NOT NULL,
    comment_type VARCHAR(50) DEFAULT 'triage', -- 'triage', 'escalation', 'resolution'
    created_at TIMESTAMP DEFAULT NOW()
);

-- Escalations tracking
CREATE TABLE escalations (
    id SERIAL PRIMARY KEY,
    vulnerability_id INTEGER REFERENCES vulnerabilities(id),
    escalation_level INTEGER DEFAULT 1, -- 1=first, 2=second, etc.
    escalated_at TIMESTAMP DEFAULT NOW(),
    escalated_by VARCHAR(255),
    reason TEXT,
    ms_teams_message_id VARCHAR(255), -- Track Teams message for updates
    status VARCHAR(50) DEFAULT 'pending' -- 'pending', 'acknowledged', 'resolved'
);

-- Triage sessions tracking
CREATE TABLE triage_sessions (
    id SERIAL PRIMARY KEY,
    session_date DATE NOT NULL,
    attendees TEXT[], -- Array of attendee names/emails
    status VARCHAR(20) DEFAULT 'active', -- 'active', 'completed', 'cancelled'
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Triage decisions per vulnerability
CREATE TABLE triage_decisions (
    id SERIAL PRIMARY KEY,
    session_id INTEGER REFERENCES triage_sessions(id) ON DELETE CASCADE,
    vulnerability_id INTEGER REFERENCES vulnerabilities(id),
    decision VARCHAR(50), -- 'accept_risk', 'escalate', 'remediate', 'false_positive'
    assigned_to VARCHAR(100),
    target_date DATE,
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Configuration and notifications
CREATE TABLE notification_settings (
    id SERIAL PRIMARY KEY,
    setting_name VARCHAR(100) UNIQUE NOT NULL,
    setting_value JSONB NOT NULL,
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Constraints for data integrity
ALTER TABLE vulnerabilities ADD CONSTRAINT unique_vulnerability
    UNIQUE(cve_id, package_name, package_version, scanner_type);

ALTER TABLE vulnerability_instances ADD CONSTRAINT unique_vuln_workload
    UNIQUE(vulnerability_id, workload_id);

-- Indexes for performance
CREATE INDEX idx_vulns_cve ON vulnerabilities(cve_id);
CREATE INDEX idx_vulns_severity ON vulnerabilities(severity);
CREATE INDEX idx_vulns_first_detected ON vulnerabilities(first_detected);
CREATE INDEX idx_instances_status ON vulnerability_instances(status);
CREATE INDEX idx_escalations_status ON escalations(status);
CREATE INDEX idx_scans_status ON scans(status);
CREATE INDEX idx_scans_started_at ON scans(started_at);
CREATE INDEX idx_triage_sessions_date ON triage_sessions(session_date);
CREATE INDEX idx_triage_sessions_status ON triage_sessions(status);
CREATE INDEX idx_triage_decisions_session ON triage_decisions(session_id);
CREATE INDEX idx_triage_decisions_vuln ON triage_decisions(vulnerability_id);
CREATE INDEX idx_triage_decisions_decision ON triage_decisions(decision);

-- Insert default notification settings
INSERT INTO notification_settings (setting_name, setting_value) VALUES
('teams_webhook_url', '""'),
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
]'::jsonb);

-- Create a function to update last_seen on vulnerabilities
CREATE OR REPLACE FUNCTION update_vulnerability_last_seen()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE vulnerabilities
    SET last_seen = NOW()
    WHERE id = NEW.vulnerability_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to automatically update last_seen when vulnerability_instance is created
CREATE TRIGGER trigger_update_vulnerability_last_seen
    AFTER INSERT ON vulnerability_instances
    FOR EACH ROW
    EXECUTE FUNCTION update_vulnerability_last_seen();

-- Create a function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers to automatically update updated_at on various tables
CREATE TRIGGER update_scans_updated_at BEFORE UPDATE ON scans
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_workloads_updated_at BEFORE UPDATE ON workloads
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_vulnerabilities_updated_at BEFORE UPDATE ON vulnerabilities
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_comments_updated_at BEFORE UPDATE ON comments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_escalations_updated_at BEFORE UPDATE ON escalations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();