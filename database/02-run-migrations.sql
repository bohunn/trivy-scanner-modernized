-- Run all migrations in order
\i /docker-entrypoint-initdb.d/migrations/001_enhanced_triage.sql
\i /docker-entrypoint-initdb.d/migrations/002_workload_deduplication.sql
\i /docker-entrypoint-initdb.d/migrations/003_auto_resolution_tracking.sql
\i /docker-entrypoint-initdb.d/migrations/004_remediations.sql
\i /docker-entrypoint-initdb.d/migrations/005_add_escalations_priority.sql
\i /docker-entrypoint-initdb.d/migrations/007_fix_updated_at_triggers.sql
\i /docker-entrypoint-initdb.d/migrations/008_remediation_comments.sql
