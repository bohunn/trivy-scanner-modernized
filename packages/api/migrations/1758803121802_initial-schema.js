/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
exports.shorthands = undefined;

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
exports.up = (pgm) => {
  // Core scan tracking
  pgm.createTable('scans', {
    id: 'id',
    namespace: { type: 'varchar(255)', notNull: true },
    scan_label: { type: 'varchar(255)', notNull: true },
    status: { type: 'varchar(50)', notNull: true },
    started_at: { type: 'timestamp', default: pgm.func('NOW()') },
    completed_at: 'timestamp',
    trivy_version: 'varchar(50)',
    scan_config: 'jsonb'
  });

  // Core vulnerability tracking
  pgm.createTable('vulnerabilities', {
    id: 'id',
    cve_id: { type: 'varchar(50)', notNull: true },
    package_name: { type: 'varchar(255)', notNull: true },
    package_version: 'varchar(100)',
    severity: { type: 'varchar(20)', notNull: true },
    title: 'text',
    description: 'text',
    primary_url: 'varchar(500)',
    published_date: 'timestamp',
    fixed_version: 'varchar(100)',
    scanner_type: 'varchar(100)',
    first_detected: { type: 'timestamp', default: pgm.func('NOW()') },
    last_seen: { type: 'timestamp', default: pgm.func('NOW()') }
  });

  // Workload/resource tracking
  pgm.createTable('workloads', {
    id: 'id',
    scan_id: {
      type: 'integer',
      references: 'scans(id)'
    },
    namespace: { type: 'varchar(255)', notNull: true },
    name: { type: 'varchar(255)', notNull: true },
    kind: { type: 'varchar(50)', notNull: true },
    image_name: 'varchar(500)',
    image_created: 'timestamp',
    base_image_created: 'timestamp',
    created_at: { type: 'timestamp', default: pgm.func('NOW()') }
  });

  // Vulnerability instances (many-to-many)
  pgm.createTable('vulnerability_instances', {
    id: 'id',
    vulnerability_id: {
      type: 'integer',
      references: 'vulnerabilities(id)'
    },
    workload_id: {
      type: 'integer',
      references: 'workloads(id)'
    },
    scan_id: {
      type: 'integer',
      references: 'scans(id)'
    },
    status: { type: 'varchar(50)', default: 'open' },
    created_at: { type: 'timestamp', default: pgm.func('NOW()') }
  });

  // Triage and escalation
  pgm.createTable('comments', {
    id: 'id',
    vulnerability_id: {
      type: 'integer',
      references: 'vulnerabilities(id)'
    },
    author: { type: 'varchar(255)', notNull: true },
    comment: { type: 'text', notNull: true },
    comment_type: { type: 'varchar(50)', default: 'triage' },
    created_at: { type: 'timestamp', default: pgm.func('NOW()') }
  });

  pgm.createTable('escalations', {
    id: 'id',
    vulnerability_id: {
      type: 'integer',
      references: 'vulnerabilities(id)'
    },
    escalation_level: { type: 'integer', default: 1 },
    escalated_at: { type: 'timestamp', default: pgm.func('NOW()') },
    escalated_by: 'varchar(255)',
    reason: 'text',
    ms_teams_message_id: 'varchar(255)',
    status: { type: 'varchar(50)', default: 'pending' }
  });

  // Configuration and notifications
  pgm.createTable('notification_settings', {
    id: 'id',
    setting_name: { type: 'varchar(100)', unique: true, notNull: true },
    setting_value: { type: 'jsonb', notNull: true },
    updated_at: { type: 'timestamp', default: pgm.func('NOW()') }
  });

  // Constraints
  pgm.addConstraint('vulnerabilities', 'unique_vulnerability',
    'UNIQUE(cve_id, package_name, package_version, scanner_type)');
  pgm.addConstraint('vulnerability_instances', 'unique_vuln_workload',
    'UNIQUE(vulnerability_id, workload_id)');

  // Indexes
  pgm.createIndex('vulnerabilities', 'cve_id');
  pgm.createIndex('vulnerabilities', 'severity');
  pgm.createIndex('vulnerabilities', 'first_detected');
  pgm.createIndex('vulnerability_instances', 'status');
  pgm.createIndex('escalations', 'status');
  pgm.createIndex('scans', 'status');
  pgm.createIndex('scans', 'started_at');

  // Initial data
  pgm.sql(`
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
    ]')
  `);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
exports.down = (pgm) => {
  pgm.dropTable('notification_settings');
  pgm.dropTable('escalations');
  pgm.dropTable('comments');
  pgm.dropTable('vulnerability_instances');
  pgm.dropTable('workloads');
  pgm.dropTable('vulnerabilities');
  pgm.dropTable('scans');
};
