-- Insert sample scan data
INSERT INTO scans (namespace, scan_label, status, started_at, completed_at) VALUES
('production', 'nginx-deployment-scan', 'completed', NOW() - INTERVAL '2 hours', NOW() - INTERVAL '1 hour'),
('staging', 'api-service-scan', 'completed', NOW() - INTERVAL '1 day', NOW() - INTERVAL '23 hours');

-- Insert sample vulnerability data
INSERT INTO vulnerabilities (cve_id, package_name, package_version, severity, title, description, scanner_type, first_detected, last_seen) VALUES
('CVE-2024-1234', 'nginx', '1.20.1', 'CRITICAL', 'Remote Code Execution in Nginx', 'A critical vulnerability that allows remote code execution through malformed HTTP headers.', 'os/alpine', NOW() - INTERVAL '3 days', NOW() - INTERVAL '1 hour'),
('CVE-2024-5678', 'openssl', '1.1.1f', 'HIGH', 'Buffer Overflow in OpenSSL', 'High severity buffer overflow vulnerability in OpenSSL library.', 'os/alpine', NOW() - INTERVAL '7 days', NOW() - INTERVAL '2 hours'),
('CVE-2024-9101', 'curl', '7.68.0', 'MEDIUM', 'Information Disclosure in cURL', 'Medium severity information disclosure vulnerability.', 'os/alpine', NOW() - INTERVAL '5 days', NOW() - INTERVAL '3 hours');

-- Insert sample workloads
INSERT INTO workloads (scan_id, namespace, name, kind, image_name, created_at) VALUES
(1, 'production', 'nginx-deployment', 'Deployment', 'nginx:1.20.1-alpine', NOW() - INTERVAL '2 hours'),
(2, 'staging', 'api-service', 'Deployment', 'node:16-alpine', NOW() - INTERVAL '1 day');

-- Insert vulnerability instances
INSERT INTO vulnerability_instances (vulnerability_id, workload_id, scan_id, status) VALUES
(1, 1, 1, 'open'),
(2, 1, 1, 'open'),
(3, 2, 2, 'resolved');

-- Insert sample escalations
INSERT INTO escalations (vulnerability_id, escalation_level, escalated_by, reason, status, escalated_at) VALUES
(1, 1, 'security-team@company.com', 'Critical vulnerability in production environment requires immediate attention', 'pending', NOW() - INTERVAL '1 day'),
(2, 2, 'john.doe@company.com', 'High severity vulnerability affecting multiple services, escalating to senior management', 'acknowledged', NOW() - INTERVAL '3 days'),
(1, 3, 'security-team@company.com', 'Critical RCE vulnerability still not resolved after 3 days, escalating to C-level', 'pending', NOW() - INTERVAL '6 hours');

-- Insert sample comments
INSERT INTO comments (vulnerability_id, author, comment, comment_type) VALUES
(1, 'security-analyst@company.com', 'Initial triage completed. This is indeed a critical RCE vulnerability.', 'triage'),
(1, 'dev-team-lead@company.com', 'Working on patch deployment. ETA: 2 hours', 'resolution'),
(2, 'security-team@company.com', 'Escalating due to potential impact on customer data.', 'escalation');