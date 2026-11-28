# ReliefGrid

**Enterprise Emergency Response & Disaster Intelligence Platform**

ReliefGrid is a multi-organization operations platform concept for coordinating incident reporting, emergency response teams, relief resources, shelters and humanitarian aid through a shared operational picture.

> **Safety notice:** This repository currently contains an engineering foundation and an illustrative command-center dashboard only. It is not connected to emergency services, verified hazard feeds, dispatch networks or live GIS data. It must not be used to coordinate real emergencies.

## Technology

- Frontend: React, TypeScript, Vite and Lucide.
- Backend: Node.js, Express, TypeScript, Zod and Pino.
- Data: MongoDB/Mongoose; Redis reserved for future distributed workloads.
- Engineering: pnpm workspaces, Docker, GitHub Actions, Vitest and Supertest.

## Repository structure

- `apps/api` — Express API, environment validation, security middleware and health checks.
- `apps/web` — React command-center demonstration UI.
- `docs` — architecture and local development guidance.

## Milestone 01 scope

- TypeScript monorepo foundation.
- Validated environment configuration.
- Express security middleware, request logging and centralized errors.
- Liveness and readiness endpoints.
- Responsive command-center demonstration interface.
- Docker Compose development dependencies and CI workflow.

See [development guide](docs/development.md) and [architecture](docs/architecture.md).

## Roadmap

1. Enterprise foundation.
2. Authentication and multi-tenancy.
3. Organization and access management.
4. Incident lifecycle management.
5. Geospatial command center.
6. Response workforce coordination.
7. Resource and warehouse operations.
8. Shelter and evacuation management.
9. Humanitarian aid workflows.
10. Realtime collaboration and notifications.
11. Explainable prioritization and analytics.
12. Offline-aware field operations.
13. Audit and governance.
14. Integrations and scalability.
15. Security hardening and release readiness.

License selection is deferred until distribution and contribution expectations are defined.
