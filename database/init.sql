-- Core vulnerability tracking
CREATE TABLE scans (
    id SERIAL PRIMARY KEY,
    namespace VARCHAR(255) NOT NULL,
    scan_label VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL, -- 'running', 'completed', 'failed'
    started_at TIMESTAMP DEFAULT NOW(),
    completed_at TIMESTAMP,
    trivy_version VARCHAR(50),
    scan_config JSONB
);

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
    last_seen TIMESTAMP DEFAULT NOW(),
    UNIQUE(cve_id, package_name, package_version, scanner_type)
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
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(vulnerability_id, workload_id)
);

-- Triage and escalation
CREATE TABLE comments (
    id SERIAL PRIMARY KEY,
    vulnerability_id INTEGER REFERENCES vulnerabilities(id),
    author VARCHAR(255) NOT NULL,
    comment TEXT NOT NULL,
    comment_type VARCHAR(50) DEFAULT 'triage', -- 'triage', 'escalation', 'resolution'
    created_at TIMESTAMP DEFAULT NOW()
);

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

-- Configuration and notifications
CREATE TABLE notification_settings (
    id SERIAL PRIMARY KEY,
    setting_name VARCHAR(100) UNIQUE NOT NULL,
    setting_value JSONB NOT NULL,
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_vulns_cve ON vulnerabilities(cve_id);
CREATE INDEX idx_vulns_severity ON vulnerabilities(severity);
CREATE INDEX idx_vulns_first_detected ON vulnerabilities(first_detected);
CREATE INDEX idx_instances_status ON vulnerability_instances(status);
CREATE INDEX idx_escalations_status ON escalations(status);
CREATE INDEX idx_scans_status ON scans(status);
CREATE INDEX idx_scans_started_at ON scans(started_at);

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
]');