-- Phase 2: Cluster Security Posture Management Schema
-- Extends the existing vulnerability-focused schema with configuration and compliance management

-- Configuration scan results
CREATE TABLE configuration_scans (
    id SERIAL PRIMARY KEY,
    namespace VARCHAR(255) NOT NULL,
    scan_label VARCHAR(255) NOT NULL,
    scan_type VARCHAR(50) NOT NULL, -- 'config', 'rbac', 'network-policy', 'pod-security'
    status VARCHAR(50) NOT NULL, -- 'running', 'completed', 'failed'
    started_at TIMESTAMP DEFAULT NOW(),
    completed_at TIMESTAMP,
    trivy_version VARCHAR(50),
    scan_config JSONB,
    policy_framework VARCHAR(50), -- 'cis-k8s', 'nist-sp-800-190', 'pod-security-standards'
    total_checks INTEGER DEFAULT 0,
    passed_checks INTEGER DEFAULT 0,
    failed_checks INTEGER DEFAULT 0,
    risk_score DECIMAL(5,2) DEFAULT 0.00
);

-- Policy definitions and compliance frameworks
CREATE TABLE security_policies (
    id SERIAL PRIMARY KEY,
    policy_id VARCHAR(100) UNIQUE NOT NULL, -- e.g., 'CIS-1.2.1', 'PSS-restricted-1'
    policy_name VARCHAR(255) NOT NULL,
    framework VARCHAR(50) NOT NULL, -- 'cis-k8s', 'nist', 'pod-security-standards'
    category VARCHAR(100) NOT NULL, -- 'master-node-config', 'worker-node-config', 'rbac-and-service-accounts'
    severity VARCHAR(20) NOT NULL, -- 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'
    description TEXT,
    remediation TEXT,
    cve_references TEXT[], -- Related CVEs if applicable
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Configuration misconfigurations/findings
CREATE TABLE configuration_findings (
    id SERIAL PRIMARY KEY,
    config_scan_id INTEGER REFERENCES configuration_scans(id),
    policy_id INTEGER REFERENCES security_policies(id),
    resource_namespace VARCHAR(255) NOT NULL,
    resource_name VARCHAR(255) NOT NULL,
    resource_kind VARCHAR(100) NOT NULL, -- 'Deployment', 'Service', 'ConfigMap', 'Secret', etc.
    resource_api_version VARCHAR(50),
    finding_type VARCHAR(50) NOT NULL, -- 'misconfiguration', 'policy-violation', 'compliance-gap'
    status VARCHAR(50) DEFAULT 'open', -- 'open', 'resolved', 'accepted_risk', 'false_positive'
    severity VARCHAR(20) NOT NULL,
    message TEXT NOT NULL,
    current_value JSONB, -- What was found
    expected_value JSONB, -- What should be
    resource_yaml TEXT, -- Full resource definition for context
    first_detected TIMESTAMP DEFAULT NOW(),
    last_seen TIMESTAMP DEFAULT NOW(),
    resolved_at TIMESTAMP,
    resolved_by VARCHAR(255)
);

-- RBAC analysis results
CREATE TABLE rbac_findings (
    id SERIAL PRIMARY KEY,
    config_scan_id INTEGER REFERENCES configuration_scans(id),
    namespace VARCHAR(255) NOT NULL,
    subject_kind VARCHAR(50) NOT NULL, -- 'User', 'ServiceAccount', 'Group'
    subject_name VARCHAR(255) NOT NULL,
    role_kind VARCHAR(50) NOT NULL, -- 'Role', 'ClusterRole'
    role_name VARCHAR(255) NOT NULL,
    binding_type VARCHAR(50) NOT NULL, -- 'RoleBinding', 'ClusterRoleBinding'
    permissions JSONB NOT NULL, -- Array of {apiGroups, resources, verbs}
    risk_level VARCHAR(20) NOT NULL, -- 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'
    risk_reason TEXT NOT NULL, -- Why this is risky
    is_excessive BOOLEAN DEFAULT FALSE,
    is_privileged BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Network policy analysis
CREATE TABLE network_policy_findings (
    id SERIAL PRIMARY KEY,
    config_scan_id INTEGER REFERENCES configuration_scans(id),
    namespace VARCHAR(255) NOT NULL,
    finding_type VARCHAR(50) NOT NULL, -- 'missing-network-policy', 'overly-permissive', 'ingress-exposed'
    affected_pods JSONB NOT NULL, -- Array of {name, labels}
    current_policy JSONB, -- Current NetworkPolicy if exists
    recommended_policy JSONB, -- Recommended NetworkPolicy
    risk_level VARCHAR(20) NOT NULL,
    description TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Resource baselines for drift detection
CREATE TABLE resource_baselines (
    id SERIAL PRIMARY KEY,
    namespace VARCHAR(255) NOT NULL,
    resource_name VARCHAR(255) NOT NULL,
    resource_kind VARCHAR(100) NOT NULL,
    baseline_config JSONB NOT NULL, -- Expected configuration
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    created_by VARCHAR(255),
    UNIQUE(namespace, resource_name, resource_kind)
);

-- Configuration drift tracking
CREATE TABLE configuration_drift (
    id SERIAL PRIMARY KEY,
    baseline_id INTEGER REFERENCES resource_baselines(id),
    config_scan_id INTEGER REFERENCES configuration_scans(id),
    drift_type VARCHAR(50) NOT NULL, -- 'added', 'modified', 'removed'
    field_path VARCHAR(500) NOT NULL, -- JSON path to the changed field
    baseline_value JSONB,
    current_value JSONB,
    risk_impact VARCHAR(20), -- 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'
    detected_at TIMESTAMP DEFAULT NOW()
);

-- Compliance assessments
CREATE TABLE compliance_assessments (
    id SERIAL PRIMARY KEY,
    namespace VARCHAR(255),
    framework VARCHAR(50) NOT NULL, -- 'cis-k8s', 'nist-sp-800-190', 'pci-dss'
    assessment_date TIMESTAMP DEFAULT NOW(),
    total_controls INTEGER NOT NULL,
    passed_controls INTEGER NOT NULL,
    failed_controls INTEGER NOT NULL,
    not_applicable_controls INTEGER DEFAULT 0,
    overall_score DECIMAL(5,2) NOT NULL,
    compliance_percentage DECIMAL(5,2) NOT NULL,
    findings_summary JSONB, -- Summary by severity
    created_by VARCHAR(255)
);

-- SLA definitions for posture management
CREATE TABLE posture_slas (
    id SERIAL PRIMARY KEY,
    sla_name VARCHAR(100) UNIQUE NOT NULL,
    description TEXT,
    target_frameworks VARCHAR(100)[], -- Which frameworks this applies to
    critical_finding_sla_hours INTEGER DEFAULT 24, -- Max time to address critical findings
    high_finding_sla_hours INTEGER DEFAULT 168, -- 7 days for high findings
    medium_finding_sla_hours INTEGER DEFAULT 720, -- 30 days for medium findings
    compliance_threshold_percentage DECIMAL(5,2) DEFAULT 80.00, -- Min compliance percentage
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    is_active BOOLEAN DEFAULT TRUE
);

-- Indexes for performance
CREATE INDEX idx_config_scans_status ON configuration_scans(status);
CREATE INDEX idx_config_scans_namespace ON configuration_scans(namespace);
CREATE INDEX idx_config_scans_started_at ON configuration_scans(started_at);
CREATE INDEX idx_config_findings_status ON configuration_findings(status);
CREATE INDEX idx_config_findings_severity ON configuration_findings(severity);
CREATE INDEX idx_config_findings_resource ON configuration_findings(resource_namespace, resource_name, resource_kind);
CREATE INDEX idx_rbac_findings_risk ON rbac_findings(risk_level);
CREATE INDEX idx_rbac_findings_subject ON rbac_findings(subject_kind, subject_name);
CREATE INDEX idx_network_findings_namespace ON network_policy_findings(namespace);
CREATE INDEX idx_drift_detected_at ON configuration_drift(detected_at);
CREATE INDEX idx_compliance_framework ON compliance_assessments(framework);
CREATE INDEX idx_compliance_date ON compliance_assessments(assessment_date);

-- Insert default security policies (CIS Kubernetes Benchmark samples)
INSERT INTO security_policies (policy_id, policy_name, framework, category, severity, description, remediation) VALUES
('CIS-1.1.1', 'Ensure API server is not accessible from outside the cluster', 'cis-k8s', 'master-node-config', 'HIGH', 'The API server should not be accessible from outside the cluster network', 'Configure network policies to restrict API server access'),
('CIS-1.2.1', 'Ensure that anonymous auth is not enabled', 'cis-k8s', 'master-node-config', 'CRITICAL', 'Anonymous authentication should be disabled on the API server', 'Set --anonymous-auth=false in API server configuration'),
('CIS-1.2.2', 'Ensure that basic auth file is not used', 'cis-k8s', 'master-node-config', 'HIGH', 'Basic authentication should not be used', 'Remove --basic-auth-file parameter from API server'),
('CIS-4.1.1', 'Ensure that service account tokens are only mounted where necessary', 'cis-k8s', 'pod-security', 'MEDIUM', 'Service account tokens should only be mounted when required', 'Set automountServiceAccountToken: false in pod specs'),
('CIS-5.1.1', 'Ensure that RBAC is enabled', 'cis-k8s', 'rbac-and-service-accounts', 'CRITICAL', 'Role-based access control should be enabled', 'Enable RBAC with --authorization-mode=RBAC'),
('CIS-5.1.3', 'Minimize wildcard use in Roles and ClusterRoles', 'cis-k8s', 'rbac-and-service-accounts', 'HIGH', 'Avoid using wildcards in RBAC permissions', 'Replace wildcards with specific resource permissions'),
('PSS-baseline-1', 'Disallow privileged containers', 'pod-security-standards', 'pod-security', 'CRITICAL', 'Privileged containers should not be allowed', 'Set privileged: false in security context'),
('PSS-baseline-2', 'Disallow containers running as root', 'pod-security-standards', 'pod-security', 'HIGH', 'Containers should not run as root user', 'Set runAsNonRoot: true and specify runAsUser'),
('PSS-restricted-1', 'Require non-root containers with read-only root filesystem', 'pod-security-standards', 'pod-security', 'MEDIUM', 'Containers should use read-only root filesystem', 'Set readOnlyRootFilesystem: true');

-- Insert default SLA configuration
INSERT INTO posture_slas (sla_name, description, target_frameworks) VALUES
('default-enterprise-sla', 'Default enterprise security posture SLA', ARRAY['cis-k8s', 'pod-security-standards']),
('compliance-strict-sla', 'Strict compliance SLA for regulated environments', ARRAY['cis-k8s', 'nist-sp-800-190', 'pci-dss']);