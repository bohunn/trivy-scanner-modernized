# Trivy Scanner - Developer Guide

## Architecture Overview

Trivy Scanner is a microservices-based vulnerability management platform built with modern web technologies.

## System Components

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           Kubernetes Cluster                             │
│                                                                          │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────────────────┐  │
│  │   Scanner    │    │     API      │    │       Dashboard          │  │
│  │   Service    │───▶│   Service    │◀───│       (React SPA)        │  │
│  │              │    │              │    │                          │  │
│  │  - Trivy     │    │  - Express   │    │  - React 18              │  │
│  │  - K8s API   │    │  - REST API  │    │  - TanStack Query        │  │
│  │  - Scheduler │    │  - Postgres  │    │  - Tailwind CSS          │  │
│  └──────────────┘    └──────────────┘    └──────────────────────────┘  │
│         │                   │                                           │
│         │                   ▼                                           │
│         │            ┌──────────────┐                                   │
│         └───────────▶│  PostgreSQL  │                                   │
│                      │   Database   │                                   │
│                      └──────────────┘                                   │
└─────────────────────────────────────────────────────────────────────────┘
```

### Scanner Service

**Purpose:** Discovers and scans container images in the Kubernetes cluster

**Technology:**
- Node.js / TypeScript
- Trivy (container vulnerability scanner)
- Kubernetes client (kubeconfig-based)
- Node-cron for scheduling

**Responsibilities:**
- Enumerate workloads across namespaces
- Extract container images from workload specs
- Execute Trivy scans against images
- Submit findings to API service
- Handle registry authentication

### API Service

**Purpose:** Central backend providing REST API and business logic

**Technology:**
- Node.js / TypeScript
- Express.js framework
- PostgreSQL database
- Joi validation

**Responsibilities:**
- Vulnerability CRUD operations
- Triage workflow management
- Remediation tracking
- Report generation
- Metrics calculation
- Scan data ingestion

### Dashboard Service

**Purpose:** Web-based user interface

**Technology:**
- React 18 with TypeScript
- Vite build tool
- TanStack Query (data fetching)
- Tailwind CSS (styling)
- Recharts (visualization)

**Responsibilities:**
- Vulnerability browsing and filtering
- Triage session management
- Report generation UI
- Metrics visualization

### PostgreSQL Database

**Purpose:** Persistent data storage

**Technology:**
- PostgreSQL 15
- Liquibase migrations (optional)

**Data Stored:**
- Vulnerabilities and instances
- Workload information
- Scan history
- Triage sessions and decisions
- Remediations and comments
- Escalations

## Technology Stack

| Layer | Technology | Version |
|-------|------------|---------|
| **Runtime** | Node.js | 20.x LTS |
| **Language** | TypeScript | 5.x |
| **API Framework** | Express.js | 4.x |
| **Frontend Framework** | React | 18.x |
| **Build Tool** | Vite | 6.x |
| **Database** | PostgreSQL | 15.x |
| **Scanner** | Trivy | Latest |
| **Styling** | Tailwind CSS | 3.x |
| **Data Fetching** | TanStack Query | 5.x |
| **Validation** | Joi | 17.x |
| **Container Runtime** | Docker | 24.x+ |
| **Orchestration** | Kubernetes | 1.25+ |

## Project Structure

```
trivy-scanner-modernized/
├── packages/
│   ├── api/                 # API service
│   │   ├── src/
│   │   │   ├── routes/      # Express route handlers
│   │   │   ├── repositories/# Database access layer
│   │   │   ├── services/    # Business logic
│   │   │   ├── middleware/  # Express middleware
│   │   │   └── utils/       # Utilities
│   │   └── package.json
│   │
│   ├── dashboard/           # React frontend
│   │   ├── src/
│   │   │   ├── components/  # React components
│   │   │   ├── pages/       # Page components
│   │   │   ├── services/    # API client services
│   │   │   ├── hooks/       # Custom React hooks
│   │   │   └── utils/       # Utilities
│   │   └── package.json
│   │
│   ├── scanner/             # Scanner service
│   │   ├── src/
│   │   │   ├── scanner.ts   # Main scanner logic
│   │   │   ├── kubernetes.ts# K8s client
│   │   │   └── types/       # Type definitions
│   │   └── package.json
│   │
│   └── types/               # Shared TypeScript types
│       └── src/
│           └── index.ts     # Type definitions
│
├── database/
│   ├── init.sql             # Database initialization
│   └── migrations/          # Schema migrations
│
├── k8s/                     # Kubernetes manifests
│   ├── deployment.yaml
│   ├── service.yaml
│   └── configmap.yaml
│
├── docker-compose.yaml      # Local development
├── package.json             # Root package (workspaces)
└── tsconfig.json            # TypeScript config
```

## Data Flow

### Scan Flow

```
1. Scanner enumerates workloads via K8s API
2. For each workload, extract container images
3. Execute Trivy scan for each image
4. Parse scan results into vulnerability format
5. POST results to API /scans/ingest endpoint
6. API deduplicates and stores findings
7. Dashboard queries API for updated data
```

### Triage Flow

```
1. User creates triage session via Dashboard
2. Session enters PREPARING state
3. User flags vulnerabilities for discussion
4. Session moves to ACTIVE state
5. Decisions recorded via API
6. Remediations auto-created for "needs_remediation"
7. Session COMPLETED, metrics calculated
```

## Documentation Contents

1. [Installation](./installation.md) - Deployment guides
2. [Configuration](./configuration.md) - Environment variables and settings
3. [API Reference](./api-reference.md) - REST API documentation
4. [Database Schema](./database-schema.md) - Data model documentation
5. [Scanner Integration](./scanner-integration.md) - Scanner setup and troubleshooting
6. [Operations](./operations.md) - Maintenance and monitoring
7. [Roadmap](./roadmap.md) - Future features and plans

## Quick Links

- [User Guide](../user-guide/README.md) - End-user documentation
- [GitHub Repository](https://github.com/your-org/trivy-scanner-modernized)
