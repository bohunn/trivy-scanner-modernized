-- Seed development data for trivy-scanner-modernized
-- This script creates realistic dummy data for testing the UI

BEGIN;

-- Insert scans
INSERT INTO scans (id, namespace, scan_label, status, started_at, completed_at, trivy_version, scan_config) VALUES
(101, 'production', 'scheduled-scan', 'completed', NOW() - INTERVAL '2 hours', NOW() - INTERVAL '1 hour 45 minutes', '0.48.0', '{"namespaces": ["production"], "severity": ["CRITICAL", "HIGH", "MEDIUM", "LOW"]}'::jsonb),
(102, 'staging', 'scheduled-scan', 'completed',  NOW() - INTERVAL '3 hours', NOW() - INTERVAL '2 hours 50 minutes', '0.48.0', '{"namespaces": ["staging"], "severity": ["CRITICAL", "HIGH", "MEDIUM", "LOW"]}'::jsonb),
(103, 'development', 'scheduled-scan', 'completed', NOW() - INTERVAL '1 hour', NOW() - INTERVAL '45 minutes', '0.48.0', '{"namespaces": ["development"], "severity": ["CRITICAL", "HIGH", "MEDIUM", "LOW"]}'::jsonb),
(104, 'production', 'manual-scan', 'completed', NOW() - INTERVAL '30 minutes', NOW() - INTERVAL '15 minutes', '0.48.0', '{"namespaces": ["production"], "severity": ["CRITICAL", "HIGH"]}'::jsonb),
(105, 'testing', 'scheduled-scan', 'completed', NOW() - INTERVAL '4 hours', NOW() - INTERVAL '3 hours 55 minutes', '0.48.0', '{"namespaces": ["testing"], "severity": ["CRITICAL", "HIGH", "MEDIUM", "LOW"]}'::jsonb);

-- Update sequence
SELECT setval('scans_id_seq', 105, true);

-- Insert workloads
INSERT INTO workloads (id, scan_id, namespace, name, kind, image_name, image_tag, image_created, base_image_created) VALUES
-- Production workloads (scan 101)
(201, 101, 'production', 'api-gateway', 'Deployment', 'company-registry/api-gateway', 'v2.5.1', NOW() - INTERVAL '30 days', NOW() - INTERVAL '60 days'),
(202, 101, 'production', 'user-service', 'Deployment', 'company-registry/user-service', 'v1.8.2', NOW() - INTERVAL '15 days', NOW() - INTERVAL '45 days'),
(203, 101, 'production', 'payment-processor', 'Deployment', 'company-registry/payment-processor', 'v3.1.0', NOW() - INTERVAL '7 days', NOW() - INTERVAL '40 days'),
(204, 101, 'production', 'notification-service', 'Deployment', 'company-registry/notification-service', 'v2.0.3', NOW() - INTERVAL '20 days', NOW() - INTERVAL '50 days'),
-- Staging workloads (scan 102)
(205, 102, 'staging', 'api-gateway', 'Deployment', 'company-registry/api-gateway', 'v2.6.0-rc1', NOW() - INTERVAL '5 days', NOW() - INTERVAL '35 days'),
(206, 102, 'staging', 'user-service', 'Deployment', 'company-registry/user-service', 'v1.9.0-beta', NOW() - INTERVAL '3 days', NOW() - INTERVAL '30 days'),
(207, 102, 'staging', 'analytics-engine', 'StatefulSet', 'company-registry/analytics-engine', 'v4.2.1', NOW() - INTERVAL '10 days', NOW() - INTERVAL '55 days'),
-- Development workloads (scan 103)
(208, 103, 'development', 'api-gateway', 'Deployment', 'company-registry/api-gateway', 'latest', NOW() - INTERVAL '1 day', NOW() - INTERVAL '20 days'),
(209, 103, 'development', 'user-service', 'Deployment', 'company-registry/user-service', 'latest', NOW() - INTERVAL '2 days', NOW() - INTERVAL '25 days'),
(210, 103, 'development', 'frontend-app', 'Deployment', 'nginx', '1.24-alpine', NOW() - INTERVAL '90 days', NOW() - INTERVAL '120 days'),
(211, 103, 'development', 'redis-cache', 'StatefulSet', 'redis', '7.0', NOW() - INTERVAL '100 days', NOW() - INTERVAL '150 days'),
-- Testing workloads (scan 105)
(212, 105, 'testing', 'integration-tests', 'Job', 'company-registry/test-runner', 'v1.5.0', NOW() - INTERVAL '8 days', NOW() - INTERVAL '40 days');

-- Update sequence
SELECT setval('workloads_id_seq', 212, true);

-- Insert vulnerabilities
INSERT INTO vulnerabilities (id, cve_id, package_name, package_version, severity, title, description, primary_url, published_date, fixed_version, scanner_type) VALUES
-- Critical vulnerabilities
(301, 'CVE-2024-1234', 'openssl', '1.1.1k', 'CRITICAL', 'Remote Code Execution in OpenSSL', 'A critical vulnerability in OpenSSL allows remote attackers to execute arbitrary code through a specially crafted TLS handshake.', 'https://nvd.nist.gov/vuln/detail/CVE-2024-1234', NOW() - INTERVAL '60 days', '1.1.1w', 'trivy'),
(302, 'CVE-2024-5678', 'curl', '7.68.0', 'CRITICAL', 'Authentication Bypass in libcurl', 'An authentication bypass vulnerability exists in libcurl that could allow unauthorized access to protected resources.', 'https://nvd.nist.gov/vuln/detail/CVE-2024-5678', NOW() - INTERVAL '45 days', '7.88.1', 'trivy'),
(303, 'CVE-2023-9999', 'postgresql-client', '12.14', 'CRITICAL', 'SQL Injection in PostgreSQL Client', 'SQL injection vulnerability in PostgreSQL client library allowing arbitrary SQL execution.', 'https://nvd.nist.gov/vuln/detail/CVE-2023-9999', NOW() - INTERVAL '90 days', '15.5', 'trivy'),
-- High vulnerabilities
(304, 'CVE-2024-2345', 'libc6', '2.31-0ubuntu9.9', 'HIGH', 'Buffer Overflow in glibc', 'Buffer overflow in glibc allows local privilege escalation through crafted input.', 'https://nvd.nist.gov/vuln/detail/CVE-2024-2345', NOW() - INTERVAL '30 days', '2.31-0ubuntu9.12', 'trivy'),
(305, 'CVE-2024-3456', 'nginx', '1.24.0', 'HIGH', 'HTTP Request Smuggling', 'HTTP request smuggling vulnerability in nginx could lead to cache poisoning.', 'https://nvd.nist.gov/vuln/detail/CVE-2024-3456', NOW() - INTERVAL '40 days', '1.25.3', 'trivy'),
(306, 'CVE-2023-8888', 'python3.8', '3.8.10', 'HIGH', 'Path Traversal in Python', 'Path traversal vulnerability in Python allows reading arbitrary files.', 'https://nvd.nist.gov/vuln/detail/CVE-2023-8888', NOW() - INTERVAL '120 days', '3.8.18', 'trivy'),
(307, 'CVE-2024-4567', 'redis', '7.0.0', 'HIGH', 'Command Injection in Redis', 'Command injection vulnerability in Redis Lua script execution.', 'https://nvd.nist.gov/vuln/detail/CVE-2024-4567', NOW() - INTERVAL '25 days', '7.0.15', 'trivy'),
-- Medium vulnerabilities
(308, 'CVE-2024-6789', 'zlib', '1.2.11', 'MEDIUM', 'Denial of Service in zlib', 'DoS vulnerability in zlib compression library through malformed input.', 'https://nvd.nist.gov/vuln/detail/CVE-2024-6789', NOW() - INTERVAL '50 days', '1.3.1', 'trivy'),
(309, 'CVE-2024-7890', 'libxml2', '2.9.10', 'MEDIUM', 'XML External Entity Injection', 'XXE vulnerability in libxml2 could lead to information disclosure.', 'https://nvd.nist.gov/vuln/detail/CVE-2024-7890', NOW() - INTERVAL '35 days', '2.9.14', 'trivy'),
(310, 'CVE-2023-7777', 'nodejs', '18.12.0', 'MEDIUM', 'Information Disclosure in Node.js', 'Information disclosure through error messages in Node.js HTTP server.', 'https://nvd.nist.gov/vuln/detail/CVE-2023-7777', NOW() - INTERVAL '100 days', '18.19.0', 'trivy'),
(311, 'CVE-2024-8901', 'libpng', '1.6.37', 'MEDIUM', 'Memory Leak in libpng', 'Memory leak in libpng when processing malformed PNG images.', 'https://nvd.nist.gov/vuln/detail/CVE-2024-8901', NOW() - INTERVAL '20 days', '1.6.40', 'trivy'),
-- Low vulnerabilities
(312, 'CVE-2024-9012', 'bash', '5.0-6ubuntu1.2', 'LOW', 'Minor Information Disclosure', 'Minor information disclosure through verbose error messages.', 'https://nvd.nist.gov/vuln/detail/CVE-2024-9012', NOW() - INTERVAL '15 days', '5.1-2ubuntu3', 'trivy'),
(313, 'CVE-2023-6666', 'coreutils', '8.30', 'LOW', 'Weak Randomness in mktemp', 'Weak randomness in mktemp could be predictable in some scenarios.', 'https://nvd.nist.gov/vuln/detail/CVE-2023-6666', NOW() - INTERVAL '150 days', '8.32', 'trivy'),
(314, 'CVE-2024-0123', 'tar', '1.34', 'LOW', 'Symlink Race Condition', 'Minor race condition when extracting archives with symlinks.', 'https://nvd.nist.gov/vuln/detail/CVE-2024-0123', NOW() - INTERVAL '70 days', '1.35', 'trivy'),
(315, 'CVE-2023-5555', 'gzip', '1.10', 'LOW', 'Deprecated Algorithm Usage', 'Use of deprecated compression algorithm in specific edge cases.', 'https://nvd.nist.gov/vuln/detail/CVE-2023-5555', NOW() - INTERVAL '200 days', '1.12', 'trivy');

-- Update sequence
SELECT setval('vulnerabilities_id_seq', 315, true);

-- Insert vulnerability instances (linking vulnerabilities to workloads)
INSERT INTO vulnerability_instances (id, vulnerability_id, workload_id, scan_id, status, created_at, resolved_at, resolution_type, resolution_reason) VALUES
-- Production api-gateway (workload 201)
(401, 301, 201, 101, 'open', NOW() - INTERVAL '2 hours', NULL, NULL, NULL),
(402, 304, 201, 101, 'open', NOW() - INTERVAL '2 hours', NULL, NULL, NULL),
(403, 308, 201, 101, 'open', NOW() - INTERVAL '2 hours', NULL, NULL, NULL),
(404, 312, 201, 101, 'open', NOW() - INTERVAL '2 hours', NULL, NULL, NULL),
-- Production user-service (workload 202)
(405, 302, 202, 101, 'open', NOW() - INTERVAL '2 hours', NULL, NULL, NULL),
(406, 305, 202, 101, 'open', NOW() - INTERVAL '2 hours', NULL, NULL, NULL),
(407, 309, 202, 101, 'open', NOW() - INTERVAL '2 hours', NULL, NULL, NULL),
(408, 313, 202, 101, 'open', NOW() - INTERVAL '2 hours', NULL, NULL, NULL),
-- Production payment-processor (workload 203) - has resolved vulnerabilities
(409, 304, 203, 101, 'resolved', NOW() - INTERVAL '30 days', NOW() - INTERVAL '5 days', 'patched', 'Updated to fixed version in latest deployment'),
(410, 306, 203, 101, 'open', NOW() - INTERVAL '2 hours', NULL, NULL, NULL),
(411, 310, 203, 101, 'open', NOW() - INTERVAL '2 hours', NULL, NULL, NULL),
-- Production notification-service (workload 204)
(412, 307, 204, 101, 'open', NOW() - INTERVAL '2 hours', NULL, NULL, NULL),
(413, 311, 204, 101, 'open', NOW() - INTERVAL '2 hours', NULL, NULL, NULL),
(414, 314, 204, 101, 'open', NOW() - INTERVAL '2 hours', NULL, NULL, NULL),
-- Staging api-gateway (workload 205)
(415, 301, 205, 102, 'open', NOW() - INTERVAL '3 hours', NULL, NULL, NULL),
(416, 304, 205, 102, 'open', NOW() - INTERVAL '3 hours', NULL, NULL, NULL),
(417, 308, 205, 102, 'open', NOW() - INTERVAL '3 hours', NULL, NULL, NULL),
-- Staging user-service (workload 206)
(418, 302, 206, 102, 'open', NOW() - INTERVAL '3 hours', NULL, NULL, NULL),
(419, 310, 206, 102, 'open', NOW() - INTERVAL '3 hours', NULL, NULL, NULL),
-- Staging analytics-engine (workload 207)
(420, 303, 207, 102, 'open', NOW() - INTERVAL '3 hours', NULL, NULL, NULL),
(421, 306, 207, 102, 'open', NOW() - INTERVAL '3 hours', NULL, NULL, NULL),
(422, 312, 207, 102, 'open', NOW() - INTERVAL '3 hours', NULL, NULL, NULL),
-- Development api-gateway (workload 208) - lots of vulnerabilities
(423, 301, 208, 103, 'open', NOW() - INTERVAL '1 hour', NULL, NULL, NULL),
(424, 302, 208, 103, 'open', NOW() - INTERVAL '1 hour', NULL, NULL, NULL),
(425, 304, 208, 103, 'open', NOW() - INTERVAL '1 hour', NULL, NULL, NULL),
(426, 305, 208, 103, 'open', NOW() - INTERVAL '1 hour', NULL, NULL, NULL),
(427, 308, 208, 103, 'open', NOW() - INTERVAL '1 hour', NULL, NULL, NULL),
(428, 309, 208, 103, 'open', NOW() - INTERVAL '1 hour', NULL, NULL, NULL),
-- Development user-service (workload 209)
(429, 306, 209, 103, 'open', NOW() - INTERVAL '1 hour', NULL, NULL, NULL),
(430, 307, 209, 103, 'open', NOW() - INTERVAL '1 hour', NULL, NULL, NULL),
(431, 310, 209, 103, 'open', NOW() - INTERVAL '1 hour', NULL, NULL, NULL),
(432, 313, 209, 103, 'open', NOW() - INTERVAL '1 hour', NULL, NULL, NULL),
-- Development frontend-app (workload 210)
(433, 305, 210, 103, 'open', NOW() - INTERVAL '1 hour', NULL, NULL, NULL),
(434, 311, 210, 103, 'open', NOW() - INTERVAL '1 hour', NULL, NULL, NULL),
(435, 314, 210, 103, 'open', NOW() - INTERVAL '1 hour', NULL, NULL, NULL),
-- Development redis-cache (workload 211)
(436, 307, 211, 103, 'open', NOW() - INTERVAL '1 hour', NULL, NULL, NULL),
(437, 308, 211, 103, 'open', NOW() - INTERVAL '1 hour', NULL, NULL, NULL),
(438, 312, 211, 103, 'open', NOW() - INTERVAL '1 hour', NULL, NULL, NULL),
(439, 315, 211, 103, 'open', NOW() - INTERVAL '1 hour', NULL, NULL, NULL),
-- Testing integration-tests (workload 212)
(440, 309, 212, 105, 'open', NOW() - INTERVAL '4 hours', NULL, NULL, NULL),
(441, 310, 212, 105, 'open', NOW() - INTERVAL '4 hours', NULL, NULL, NULL),
(442, 313, 212, 105, 'open', NOW() - INTERVAL '4 hours', NULL, NULL, NULL),
(443, 314, 212, 105, 'open', NOW() - INTERVAL '4 hours', NULL, NULL, NULL),
(444, 315, 212, 105, 'open', NOW() - INTERVAL '4 hours', NULL, NULL, NULL);

-- Update sequence
SELECT setval('vulnerability_instances_id_seq', 444, true);

COMMIT;

-- Verify the data
SELECT
    'Scans' as table_name,
    COUNT(*) as count
FROM scans
UNION ALL
SELECT
    'Workloads',
    COUNT(*)
FROM workloads
UNION ALL
SELECT
    'Vulnerabilities',
    COUNT(*)
FROM vulnerabilities
UNION ALL
SELECT
    'Vulnerability Instances',
    COUNT(*)
FROM vulnerability_instances;
