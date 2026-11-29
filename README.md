# ReliefGrid

**Multi-Tenant Emergency Response, Disaster Coordination & Humanitarian Operations Platform**

ReliefGrid is an enterprise-style coordination platform concept for government agencies, emergency services, NGOs, hospitals, rescue teams, and humanitarian organizations. Its intended domain spans incident reporting, response-team coordination, relief inventory, shelters and evacuation, humanitarian aid, field collaboration, and operational intelligence.

> **Critical safety notice:** ReliefGrid is a software engineering demonstration, not an emergency service. It is not connected to emergency dispatch, verified hazard feeds, live GIS, public warning systems, hospitals, or field response networks. Its dashboard uses synthetic data. Do not use this repository to report, assess, prioritize, dispatch, evacuate, triage, or coordinate a real emergency. In an emergency, contact the relevant local emergency services and follow official instructions.

## Current implementation status

As of November 29, 2026:

- **M1 — MERN TypeScript foundation:** integrated into `main`.
- **M2 — Authentication and multi-tenancy:** integrated into `main`.
- **M3 — Organization and access management:** integrated into `main`.
- **M4–M8 — Incident lifecycle, geospatial command center, response coordination, inventory/warehouse operations, and shelter/evacuation management:** their PRs #4–#8 were merged into successive milestone feature branches, **not into `main`**. These capabilities are not part of the default branch.
- **M9–M12 — Humanitarian aid workflows, realtime collaboration/notifications, explainable prioritization/analytics, and offline-aware field operations:** remain in stacked open draft PRs #9–#12 and are not integrated into `main`.

The default branch currently contains M1–M3 only. The feature branch chain is dependency-ordered; do not treat a milestone PR merged into its feature-branch parent as merged into `main`.

## Who the platform is designed for

- Emergency management agencies and incident coordinators
- NGO and humanitarian program operations teams
- Rescue, medical-support, logistics, and field coordination teams
- Relief warehouse and inventory managers
- Shelter operators and evacuation coordinators
- Organization administrators responsible for membership and access

These are intended user groups, not claims of real-world deployment or adoption.

## Dashboard concept gallery

The 12 original SVGs below are **illustrative dashboard mockups**, not screenshots of a live or deployed application. All counts, incident IDs, district names, team names, locations, percentages, and statuses are synthetic examples. Mockups for M4–M12 are future-facing concepts associated with the feature branch chain and open draft PRs; they are not capabilities on `main`.

### 01. Emergency Operations Overview

Illustrative multi-agency view of incidents, response teams, relief resources, and shelter capacity.

<img src="docs/readme-dashboard/01-emergency-operations-overview.svg" alt="ReliefGrid illustrative emergency operations overview dashboard" width="100%" />

### 02. Incident Intake & Lifecycle

Concept for structured incident reporting, triage, assignment, status transitions, and closure review. Incident management is proposed in M4 and is not on `main`.

<img src="docs/readme-dashboard/02-incident-intake-and-lifecycle.svg" alt="ReliefGrid illustrative incident intake and lifecycle dashboard" width="100%" />

### 03. Geospatial Situation Awareness

Conceptual map workspace with synthetic operational zones and layer controls. It is not connected to live GIS or hazard feeds.

<img src="docs/readme-dashboard/03-geospatial-situation-awareness.svg" alt="ReliefGrid illustrative geospatial situation awareness dashboard" width="100%" />

### 04. Response Team Coordination

Proposed team roster, assignment, availability, and handover workspace.

<img src="docs/readme-dashboard/04-response-team-coordination.svg" alt="ReliefGrid illustrative response team coordination dashboard" width="100%" />

### 05. Resource Inventory & Warehouses

Proposed stock visibility, warehouse records, low-stock review, and resource movement workspace.

<img src="docs/readme-dashboard/05-resource-inventory-and-warehouses.svg" alt="ReliefGrid illustrative resource inventory and warehouse dashboard" width="100%" />

### 06. Shelter & Evacuation Management

Proposed shelter records, capacity tracking, occupancy entries, and transfer coordination. It is not a certified occupancy or evacuation safety tool.

<img src="docs/readme-dashboard/06-shelter-and-evacuation-management.svg" alt="ReliefGrid illustrative shelter and evacuation management dashboard" width="100%" />

### 07. Humanitarian Aid Workflows

M9 concept for aid request intake, review, allocation, and fulfillment tracking.

<img src="docs/readme-dashboard/07-humanitarian-aid-workflows.svg" alt="ReliefGrid illustrative humanitarian aid workflow dashboard" width="100%" />

### 08. Realtime Collaboration & Notifications

M10 concept for notifications, acknowledgements, escalations, and cross-team updates.

<img src="docs/readme-dashboard/08-realtime-collaboration-notifications.svg" alt="ReliefGrid illustrative realtime collaboration and notifications dashboard" width="100%" />

### 09. Explainable Prioritization Intelligence

M11 concept for deterministic priority factors, visible data confidence, and human review. It is not an automated life-safety or medical triage system.

<img src="docs/readme-dashboard/09-explainable-prioritization-intelligence.svg" alt="ReliefGrid illustrative explainable prioritization intelligence dashboard" width="100%" />

### 10. Offline-Aware Field Operations

M12 concept for local drafts, queued submissions, synchronization acknowledgements, and conflict review.

<img src="docs/readme-dashboard/10-offline-aware-field-operations.svg" alt="ReliefGrid illustrative offline-aware field operations dashboard" width="100%" />

### 11. Audit & Operational Governance

Roadmap concept for actor attribution, access reviews, policy checks, and operational governance.

<img src="docs/readme-dashboard/11-audit-and-operational-governance.svg" alt="ReliefGrid illustrative audit and operational governance dashboard" width="100%" />

### 12. Integrations & Platform Resilience

Roadmap concept for provider adapters, service health, backup, and recovery planning. Provider integrations are not represented as live.

<img src="docs/readme-dashboard/12-integrations-and-platform-resilience.svg" alt="ReliefGrid illustrative integrations and platform resilience dashboard" width="100%" />

## Implemented capabilities on main

### M1 — MERN TypeScript foundation

- pnpm workspace monorepo with separate API and web applications
- React, TypeScript, Vite, Lucide, and Recharts frontend dependencies
- Node.js, Express, TypeScript, Mongoose, and MongoDB backend
- Zod environment validation and centralized API error handling
- Helmet, explicit credentialed CORS, bounded JSON/urlencoded request bodies, and cookie parsing
- Pino request logging and API/auth rate limiting
- Docker Compose definitions for MongoDB, Redis, API, and web services
- Dockerfiles for API and web applications
- Vitest and Supertest test tooling
- GitHub Actions CI for typecheck, tests, and build

### M2 — Authentication and multi-tenancy

- Global user identity and organization tenant records
- Organization registration and membership creation
- bcrypt password hashing
- Short-lived JWT access tokens
- Opaque refresh tokens stored as SHA-256 hashes
- HttpOnly, SameSite=Strict refresh cookie; Secure in production
- Refresh-token rotation and logout revocation
- Organization switching restricted to active memberships of the authenticated user
- Server-side membership and organization status re-checks on authenticated requests
- Tenant-aware role permissions

### M3 — Organization and access management

- Tenant-scoped organization profile and slug updates
- Searchable, paginated organization member directory
- Membership role and active/suspended status management
- Owner-only privileged role changes
- Prevention of self-editing and last-active-owner removal
- Centralized permission middleware and focused permission/service tests
- Responsive organization access workspace connected to the implemented organization APIs

## Main-branch API surface

The current API uses the `/api` prefix.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/` | API identity and health route reference |
| GET | `/api/health` | Health endpoint |
| POST | `/api/auth/register` | Create user, organization, and owner membership |
| POST | `/api/auth/login` | Authenticate with email, password, and organization slug |
| POST | `/api/auth/refresh` | Rotate refresh session |
| POST | `/api/auth/logout` | Revoke current refresh session |
| GET | `/api/auth/me` | Read current user, organization role, and memberships |
| POST | `/api/auth/switch-organization` | Switch to another active membership owned by the user |
| GET | `/api/organizations/current` | Read current tenant summary and member counts |
| PATCH | `/api/organizations/current` | Update current tenant name/slug (permission-gated) |
| GET | `/api/organizations/members` | Search and paginate tenant member directory |
| PATCH | `/api/organizations/members/:membershipId` | Update permitted member role/status |

Tenant endpoints require a valid access token and active membership. The API derives the organization context from verified identity and database membership rather than trusting a client-supplied organization identifier.

## Milestone feature chain

The following PRs are stacked in dependency order. PRs #4–#8 are merged into their respective feature-branch parents; they have not been merged into `main`. PRs #9–#12 remain open drafts.

| Milestone | Capability | Current GitHub state |
| --- | --- | --- |
| M4 | Incident lifecycle management | PR #4 merged into M3 feature branch |
| M5 | Geospatial command center | PR #5 merged into M4 feature branch |
| M6 | Response team & resource coordination | PR #6 merged into M5 feature branch |
| M7 | Resource inventory & warehouse operations | PR #7 merged into M6 feature branch |
| M8 | Shelter & evacuation management | PR #8 merged into M7 feature branch |
| M9 | Humanitarian aid workflows | [Open draft PR #9](https://github.com/matiur25580/ReliefGrid/pull/9) |
| M10 | Realtime collaboration & notifications | [Open draft PR #10](https://github.com/matiur25580/ReliefGrid/pull/10) |
| M11 | Explainable prioritization & operational intelligence | [Open draft PR #11](https://github.com/matiur25580/ReliefGrid/pull/11) |
| M12 | Offline-aware field operations | [Open draft PR #12](https://github.com/matiur25580/ReliefGrid/pull/12) |

The latest observed CI run for M12 head `963c935` completed successfully. This is a result for that feature-branch commit, not a validation of `main` or of a merged release. Check each PR's exact current head and checks before relying on its status.

## Technology stack on main

| Layer | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Vite, Lucide, Recharts |
| Backend | Node.js, Express, TypeScript |
| Database | MongoDB, Mongoose |
| Validation | Zod |
| Authentication | bcryptjs, jsonwebtoken, opaque refresh sessions |
| Security | Helmet, CORS, express-rate-limit, HttpOnly cookies |
| Logging | Pino |
| Workspace | pnpm 9 |
| Testing | Vitest, Supertest |
| Infrastructure | Docker, Docker Compose |
| CI | GitHub Actions |

Redis is included in local infrastructure/environment configuration for future caching and distributed workloads; the M1–M3 main-branch domain features do not claim a production Redis-backed queue or realtime delivery service.

## Local development

### Prerequisites

- Node.js 20.11+
- pnpm 9+
- Docker (recommended for local MongoDB and Redis)

### Setup

```bash
git clone https://github.com/matiur25580/ReliefGrid.git
cd ReliefGrid
cp .env.example .env
```

Set `JWT_ACCESS_SECRET` to a unique random secret containing at least 32 characters. Then:

```bash
docker compose up -d mongodb redis
pnpm install
pnpm dev
```

### Environment variables

| Variable | Purpose | Example/default |
| --- | --- | --- |
| `NODE_ENV` | Runtime environment | `development` |
| `PORT` | API port | `4000` |
| `CLIENT_ORIGIN` | Allowed browser origin | `http://localhost:5173` |
| `MONGODB_URI` | MongoDB connection | `mongodb://localhost:27017/reliefgrid` |
| `JWT_ACCESS_SECRET` | Access-token signing secret | Replace with a random secret of 32+ characters |
| `REDIS_URL` | Redis connection | `redis://localhost:6379` |

The Vite frontend defaults its API URL to `http://localhost:4000`; set `VITE_API_URL` in the web environment when using a different API origin.

### Local endpoints

- Web development server: `http://localhost:5173`
- API: `http://localhost:4000`
- API health: `http://localhost:4000/api/health`
- Docker web service: `http://localhost:8080` (when running the full Compose stack)

### Quality checks

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm lint
pnpm format:check
```

The GitHub Actions CI workflow runs typecheck, tests, and build. Review the exact commit's workflow run before treating a branch as validated.

## Security and operational safety boundaries

- Derive tenant identity from verified tokens and active database membership; never authorize based only on a client-provided organization ID.
- Scope membership administration to the authenticated tenant.
- Keep role changes behind centralized permission checks and owner safeguards.
- Validate environment and request data at application boundaries.
- Keep refresh tokens opaque, hashed at rest, rotated, and revocable.
- Do not present synthetic dashboard values, sample incident locations, or illustrative readiness percentages as live operational intelligence.
- Do not use mock incident severity, prioritization concepts, or shelter capacity examples for real dispatch, evacuation, medical triage, or public safety decisions.
- Future GIS, SMS/email, dispatch, hospital, and other provider integrations require explicit adapters, authentication, privacy review, and operational validation.

Before any real deployment, the project would need security review, transactional registration, audit durability, privacy and retention policies, backups and restore drills, disaster recovery, monitoring, provider integration testing, accessibility review, and domain-specific operational validation.

## Documentation

- [Architecture](docs/architecture.md)
- [Authentication and tenancy](docs/authentication-and-tenancy.md)
- [Development guide](docs/development.md)
- [Operational intelligence notes](docs/operational-intelligence.md)

## Contributing

ReliefGrid uses dependency-ordered milestone branches. Keep feature work based on its correct parent branch, preserve the stacked PR order, document API/security changes, and verify tests and checks for the exact head commit before integration. Do not bypass emergency-safety, tenant-isolation, or data-provenance boundaries.

## License

No license has been selected in the current repository. All rights remain with the repository owner unless a license is added.
