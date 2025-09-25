# Database Migrations

This project uses `node-pg-migrate` for database schema management, similar to Liquibase for Java.

## Configuration

The migration system uses the `DATABASE_URL` environment variable or individual environment variables:

**Option 1: DATABASE_URL**
```bash
DATABASE_URL=postgres://username:password@host:port/database
```

**Option 2: Individual Variables**
```bash
DB_HOST=localhost
DB_PORT=5432
DB_NAME=trivy_scanner
DB_USER=postgres
DB_PASSWORD=postgres
```

The system will automatically construct the DATABASE_URL from individual variables if not provided.

## Usage

### Create a New Migration

```bash
npm run migrate:create -- add-new-feature
```

This creates a new migration file in the `migrations/` directory.

### Run Migrations (Apply)

```bash
npm run migrate:up
```

Applies all pending migrations to bring your database up to date.

### Rollback Migrations

```bash
npm run migrate:down
```

Rolls back the last applied migration.

### Check Migration Status

```bash
npm run migrate:status
```

Shows which migrations have been applied and which are pending.

### Reset Database (Development Only)

```bash
npm run migrate:reset
```

Rolls back all migrations and reapplies them.

## Automatic Migration on Startup

The API server automatically runs migrations on startup via `MigrationService.runMigrations()` in `src/index.ts`. This ensures your database schema is always current when the application starts.

## Migration Files

Migration files are located in `migrations/` and follow the pattern:
- `TIMESTAMP_migration-name.js`

Each migration exports:
- `up(pgm)` function: Apply the migration
- `down(pgm)` function: Rollback the migration

## node-pg-migrate Standards

Following the official `node-pg-migrate` patterns:

1. **Environment Variables**: Uses `DATABASE_URL` as the primary connection method
2. **Migration Directory**: Specified with `-m migrations` flag
3. **CommonJS Modules**: Uses `exports.up` and `exports.down` syntax
4. **Migration State**: Tracked in `pgmigrations` table automatically

## Example Migration

```javascript
exports.up = (pgm) => {
  pgm.createTable('example_table', {
    id: 'id',
    name: { type: 'varchar(100)', notNull: true },
    created_at: { type: 'timestamp', default: pgm.func('NOW()') }
  });

  pgm.createIndex('example_table', 'name');
};

exports.down = (pgm) => {
  pgm.dropTable('example_table');
};
```

## Best Practices

1. **Test migrations**: Test both up and down migrations thoroughly
2. **Small migrations**: One logical change per migration
3. **Descriptive names**: Make migration purpose clear from filename
4. **Production safety**: Always backup production data before migrations
5. **Sequential execution**: Ensure migrations work in order
6. **Rollback planning**: Always implement proper down() functions

## Troubleshooting

- **Connection issues**: Verify DATABASE_URL or individual DB_* variables
- **Permission errors**: Ensure database user has schema modification rights
- **Migration conflicts**: Check if manual schema changes conflict with migrations
- **Startup failures**: Check logs for detailed migration error messages