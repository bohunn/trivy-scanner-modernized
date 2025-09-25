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
  // Triage sessions tracking
  pgm.createTable('triage_sessions', {
    id: 'id',
    session_date: { type: 'date', notNull: true },
    attendees: 'text[]',
    status: { type: 'varchar(20)', default: 'active' }, // active, completed, cancelled
    notes: 'text',
    created_at: { type: 'timestamp', default: pgm.func('NOW()') }
  });

  // Triage decisions per vulnerability
  pgm.createTable('triage_decisions', {
    id: 'id',
    session_id: {
      type: 'integer',
      references: 'triage_sessions(id)',
      onDelete: 'CASCADE'
    },
    vulnerability_id: {
      type: 'integer',
      references: 'vulnerabilities(id)'
    },
    decision: 'varchar(50)', // accept_risk, escalate, remediate, false_positive
    assigned_to: 'varchar(100)',
    target_date: 'date',
    notes: 'text',
    created_at: { type: 'timestamp', default: pgm.func('NOW()') }
  });

  // Indexes for performance
  pgm.createIndex('triage_sessions', 'session_date');
  pgm.createIndex('triage_sessions', 'status');
  pgm.createIndex('triage_decisions', 'session_id');
  pgm.createIndex('triage_decisions', 'vulnerability_id');
  pgm.createIndex('triage_decisions', 'decision');
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
exports.down = (pgm) => {
  pgm.dropTable('triage_decisions');
  pgm.dropTable('triage_sessions');
};
