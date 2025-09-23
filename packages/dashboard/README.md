# Trivy Scanner Dashboard

A modern React dashboard for vulnerability management and triage workflows.

## Features

- **Dashboard Overview** - Key metrics, trends, and SLA compliance
- **Vulnerability Management** - Search, filter, and view detailed vulnerability information
- **Triage Workflows** - Status management, comments, and escalation workflows
- **Real-time Data** - Live updates from the API service
- **Responsive Design** - Works on desktop and mobile devices

## Technology Stack

- **React 18** with TypeScript
- **Vite** for fast development and building
- **Tailwind CSS** for styling
- **React Query** for data fetching and caching
- **React Router** for navigation
- **Recharts** for data visualization
- **Lucide React** for icons

## Development

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Run tests
npm test
```

## Configuration

The dashboard connects to the API service via proxy configuration in `vite.config.ts`.

For production deployment, ensure the API service is running and accessible.

## Available Pages

- `/` - Dashboard overview with metrics and charts
- `/vulnerabilities` - Vulnerability list with filtering
- `/vulnerabilities/:id` - Detailed vulnerability view with triage tools
- `/escalations` - Escalation management (coming soon)
- `/reports` - Reporting and analytics (coming soon)
- `/scans` - Scan history and status (coming soon)
- `/settings` - Configuration options (coming soon)

## Key Components

- **VulnerabilityTable** - Sortable, filterable vulnerability list
- **VulnerabilityFilters** - Advanced search and filtering
- **SeverityBadge** - Color-coded severity indicators
- **StatusBadge** - Status display with proper formatting
- **Pagination** - Efficient navigation through large datasets

## Deployment

The dashboard can be deployed as a static site. Build artifacts are generated in the `dist/` directory.

For API integration, ensure the API service is running and accessible at the configured endpoint.