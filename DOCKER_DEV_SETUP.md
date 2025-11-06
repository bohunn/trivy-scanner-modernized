# Docker Development Setup

This guide explains how to run the Trivy Scanner Modernized platform locally using Docker for development.

## Quick Start

```bash
# Build and start all services
npm run docker:dev:build
npm run docker:dev:up

# Or use the one-liner to rebuild everything
npm run docker:dev:rebuild
```

## Available Services

- **PostgreSQL**: Database (port 5433)
- **API**: REST API service (port 3001)
- **Scanner**: Trivy scanner service (no exposed port)
- **Dashboard**: Web UI (port 3000)

## Access Points

- **Dashboard**: http://localhost:3000
- **API**: http://localhost:3001
- **API Health Check**: http://localhost:3001/health
- **PostgreSQL**: localhost:5433 (user: trivy, password: trivy_dev_pass)

## Development Commands

### Basic Operations

```bash
# Start services (with logs)
npm run docker:dev:up

# Start services (detached)
npm run docker:dev:up:detached

# Stop services
npm run docker:dev:down

# View logs
npm run docker:dev:logs

# Restart services
npm run docker:dev:restart
```

### Building and Rebuilding

```bash
# Build images
npm run docker:dev:build

# Rebuild and restart everything
npm run docker:dev:rebuild
```

### Database Management

```bash
# Reset database (delete all data)
npm run docker:dev:db:reset

# Clean everything (including volumes)
npm run docker:dev:clean
```

## Features

### Hot Reloading

All services support hot reloading in development mode:
- **API**: Changes to `/packages/api/src` automatically restart the server
- **Scanner**: Changes to `/packages/scanner/src` automatically restart the scanner
- **Dashboard**: Changes to `/packages/dashboard` trigger instant updates (Vite HMR)

### Debug Ports

- **API**: Port 9229 for Node.js debugging
- **Scanner**: Port 9230 for Node.js debugging

### Volume Mounts

Source code is mounted as read-only volumes to prevent accidental modifications from within containers:
- API source: `/packages/api/src`
- Scanner source: `/packages/scanner/src`
- Dashboard source: `/packages/dashboard`

Node modules are stored in named volumes to improve performance.

## Configuration

### Scanner Configuration

Edit `config/scanner-dev.yaml` to configure:
- Namespaces to scan
- Scan intervals
- Trivy settings

### Environment Variables

Create a `.env` file in the root directory to override default settings:

```env
# Optional: Teams webhook for notifications
TEAMS_WEBHOOK_URL=https://your-teams-webhook-url

# Database settings (defaults shown)
DB_HOST=postgres
DB_PORT=5432
DB_NAME=trivy_scanner
DB_USER=trivy
DB_PASSWORD=trivy_dev_pass
```

## Troubleshooting

### Container won't start

```bash
# Check logs
npm run docker:dev:logs

# Rebuild from scratch
npm run docker:dev:clean
npm run docker:dev:rebuild
```

### Database issues

```bash
# Reset database
npm run docker:dev:db:reset

# Or clean everything
npm run docker:dev:clean
```

### Port conflicts

If ports are already in use, modify `docker-compose.dev.yml`:
- Change `3000:3000` to `[your-port]:3000` for dashboard
- Change `3001:3001` to `[your-port]:3001` for API
- Change `5433:5432` to `[your-port]:5432` for PostgreSQL

### Debugging

To attach a debugger:

1. **VS Code**: Use the "Docker: Attach to Node" configuration
2. **Chrome DevTools**:
   - API: chrome://inspect -> localhost:9229
   - Scanner: chrome://inspect -> localhost:9230

## Architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  Dashboard  │────▶│     API     │────▶│  PostgreSQL │
│  Port 3000  │     │  Port 3001  │     │  Port 5433  │
└─────────────┘     └─────────────┘     └─────────────┘
                           ▲
                           │
                    ┌─────────────┐
                    │   Scanner   │
                    │  (Internal)  │
                    └─────────────┘
```

## Development Workflow

1. Make changes to the source code
2. Services automatically reload (hot reload)
3. Test changes in the dashboard at http://localhost:3000
4. Check logs if needed: `npm run docker:dev:logs`
5. Commit changes when satisfied

## Notes

- The scanner runs every 5 minutes in development mode
- Database is persisted in Docker volumes
- Trivy cache is stored in a separate volume
- All services run as non-root users for security