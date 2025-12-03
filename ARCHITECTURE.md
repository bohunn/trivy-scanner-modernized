# Trivy Scanner Modernized - Architecture Guide

## Overview

Trivy Scanner Modernized is an enterprise-ready vulnerability management platform built on Trivy scanner. It follows a microservices architecture with a monorepo structure using npm workspaces.

## Project Structure

```
trivy-scanner-modernized/
├── packages/
│   ├── types/          # Shared TypeScript types (NEW)
│   ├── api/            # Express REST API service
│   ├── dashboard/      # React frontend application
│   └── scanner/        # Trivy scanner service
├── database/           # Database migrations and scripts
├── docker/            # Docker configurations
└── kubernetes/        # Kubernetes manifests
```

## Architecture Principles

### 1. Separation of Concerns
- Each package has a single responsibility
- Business logic is separated from presentation
- Data access is isolated from business logic

### 2. Shared Types Strategy
All packages use shared type definitions from `@trivy-scanner/types`:
- Ensures consistency across API boundaries
- Uses ISO 8601 string format for dates
- Provides type guards for runtime validation

### 3. Repository Pattern (Planned)
The API service will be refactored to use the repository pattern:
```typescript
// Instead of one monolithic database.ts file:
VulnerabilityRepository
TriageRepository
RemediationRepository
ReportService
MetricsService
```

### 4. Service Layer Pattern
Frontend services are organized by domain:
```typescript
services/
├── vulnerabilities.service.ts
├── triage/
│   ├── sessions.service.ts
│   ├── decisions.service.ts
│   └── preparations.service.ts
├── escalations.service.ts
└── reports.service.ts
```

## Package Details

### @trivy-scanner/types
**Purpose:** Centralized type definitions shared across all packages

**Key Features:**
- Single source of truth for all interfaces
- Type guards for runtime validation
- Date handling utilities
- Consistent enums for status values

### @trivy-scanner/api
**Purpose:** REST API service handling all business logic

**Architecture:**
- Express.js with TypeScript
- PostgreSQL database
- Repository pattern for data access
- Service layer for business logic
- Middleware for validation and error handling

**Key Directories:**
```
src/
├── routes/         # API endpoint definitions
├── services/       # Business logic layer
├── repositories/   # Data access layer (planned)
├── middleware/     # Express middleware
└── utils/         # Helper functions
```

### @trivy-scanner/dashboard
**Purpose:** React frontend application

**Architecture:**
- React 18 with TypeScript
- Vite for build tooling
- TanStack Query for data fetching
- Tailwind CSS for styling

**Key Directories:**
```
src/
├── pages/          # Route components
├── components/     # Reusable UI components
├── services/       # API client services
├── hooks/          # Custom React hooks
├── constants/      # Shared constants
└── utils/          # Helper functions
```

### @trivy-scanner/scanner
**Purpose:** Trivy scanner integration service

**Architecture:**
- Node.js service wrapping Trivy CLI
- Cron jobs for scheduled scans
- Direct database integration
- Kubernetes API integration

## Data Flow

```mermaid
graph LR
    A[Scanner] -->|Scan Results| B[PostgreSQL]
    B -->|Query| C[API Service]
    C -->|REST API| D[Dashboard]
    D -->|User Actions| C
    C -->|Updates| B
```

## Database Schema

The PostgreSQL database uses the following key tables:
- `vulnerabilities` - CVE data and metadata
- `scans` - Scan execution records
- `workloads` - Kubernetes workload information
- `triage_sessions` - Triage meeting records
- `triage_decisions` - Vulnerability assessment decisions
- `remediations` - Remediation tracking
- `escalations` - Escalation management

## API Design

### RESTful Endpoints
- `GET /api/vulnerabilities` - List vulnerabilities with filtering
- `GET /api/dashboard/metrics` - Dashboard statistics
- `POST /api/triage/sessions` - Create triage session
- `PUT /api/vulnerabilities/:id/remediation` - Update remediation

### Response Format
All API responses follow a consistent format:
```json
{
  "data": [...],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "total_pages": 5
  }
}
```

## Component Architecture

### Smart vs Presentational Components
- **Smart Components:** Handle data fetching and business logic
- **Presentational Components:** Focus on UI rendering

### Component Composition Pattern
Large components are broken down into smaller, focused components:
```
TriagePage/
├── TriageSessionManager.tsx
├── TriagePreparationSection.tsx
├── TriageBulkPlanSection.tsx
└── TriageDecisionTable.tsx
```

## State Management

### Frontend State
- **Server State:** TanStack Query for caching and synchronization
- **UI State:** React useState and useReducer
- **Form State:** Controlled components with validation

### Backend State
- **Database:** PostgreSQL as single source of truth
- **Cache:** Query result caching at database level
- **Session:** Stateless API design

## Error Handling

### API Error Handling
- Custom error classes for different error types
- Centralized error middleware
- Consistent error response format

### Frontend Error Handling
- Error boundaries for component errors
- Query error handling with retry logic
- User-friendly error messages

## Security Considerations

### Authentication & Authorization
- API key-based authentication (planned)
- Role-based access control (planned)

### Data Validation
- Joi schemas for API input validation
- TypeScript types for compile-time safety
- SQL injection prevention via parameterized queries

## Performance Optimizations

### Frontend
- Code splitting with React.lazy
- Query result caching
- Optimistic updates for better UX

### Backend
- Database query optimization
- Connection pooling
- Response compression

## Development Workflow

### Local Development
```bash
npm run dev:api       # Start API service
npm run dev:dashboard # Start dashboard
npm run dev:scanner   # Start scanner service
```

### Type Safety
```bash
npm run build:types   # Build shared types
npm run type-check    # Check all packages
```

### Testing Strategy
- Unit tests for business logic
- Integration tests for API endpoints
- Component tests for critical UI flows

## Deployment Architecture

### Docker Deployment
Each service has its own container:
- `trivy-scanner-api`
- `trivy-scanner-dashboard`
- `trivy-scanner-scanner`
- `postgres` database

### Kubernetes Deployment
- Deployments for each service
- Services for internal communication
- Ingress for external access
- ConfigMaps for configuration
- Secrets for sensitive data

## Best Practices

### Code Organization
1. Keep files small and focused (< 300 lines)
2. Use barrel exports for cleaner imports
3. Group related functionality together

### Type Safety
1. Avoid `any` types
2. Use strict TypeScript configuration
3. Define explicit return types

### Component Design
1. Single Responsibility Principle
2. Prefer composition over inheritance
3. Extract custom hooks for reusable logic

### API Design
1. RESTful conventions
2. Consistent naming patterns
3. Comprehensive error responses

## Migration Guide

### For New Developers
1. Start by understanding the shared types package
2. Review the API routes to understand available endpoints
3. Examine the dashboard services for API integration patterns
4. Follow existing patterns in the codebase

### Current Refactoring Efforts
1. **Shared Types:** Migrating to centralized type definitions
2. **Repository Pattern:** Splitting monolithic database class
3. **Service Layer:** Creating domain-specific services
4. **Component Decomposition:** Breaking down large components

## Troubleshooting

### Common Issues
1. **Type Mismatches:** Check shared types package is built
2. **API Errors:** Verify database connection and migrations
3. **Build Failures:** Ensure all dependencies are installed

### Debug Tools
- API: Winston logger with configurable levels
- Dashboard: Browser DevTools and React DevTools
- Database: pgAdmin or psql CLI

## Future Improvements

### Planned Enhancements
1. GraphQL API option
2. Real-time updates with WebSockets
3. Advanced caching strategies
4. Microservices orchestration

### Technical Debt
1. Reduce component sizes (target < 300 lines)
2. Improve test coverage
3. Eliminate `any` types
4. Standardize error handling

## Resources

### Documentation
- [Trivy Documentation](https://aquasecurity.github.io/trivy/)
- [React Documentation](https://react.dev/)
- [Express Documentation](https://expressjs.com/)

### Internal Guides
- `INTERNAL.md` - Project guidelines for AI assistance
- `README.md` - Setup and installation guide
- `CONTRIBUTING.md` - Contribution guidelines (planned)