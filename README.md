# ReliefGrid

**Enterprise Emergency Response & Disaster Intelligence Platform**

ReliefGrid is a multi-organization operations platform concept for coordinating incident reporting, emergency response teams, relief resources, shelters and humanitarian aid through a shared operational picture.

> **Safety notice:** This repository is an engineering demonstration. It is not connected to emergency services, verified hazard feeds, dispatch networks or live GIS data. It must not be used to coordinate real emergencies.

## Technology
- Frontend: React, TypeScript, Vite and Lucide.
- Backend: Node.js, Express, TypeScript, Zod, Pino and Mongoose.
- Identity: bcrypt password hashing, short-lived JWT access tokens, rotating opaque refresh sessions and tenant-aware RBAC.
- Data: MongoDB; Redis reserved for future caching and distributed workloads.
- Engineering: pnpm workspaces, Docker, GitHub Actions, Vitest and Supertest.

## Milestone 01 — Foundation
- TypeScript monorepo, environment validation, API security baseline and health endpoints.
- Responsive command-center demonstration interface.
- Docker Compose development dependencies and CI workflow.

## Milestone 02 — Authentication and multi-tenancy
- Organization registration, global user identity and tenant membership.
- Password hashing, short-lived access tokens and rotating HttpOnly refresh cookies.
- Server-validated tenant context, organization switching and centralized role permissions.
- Authenticated organization summary API and permission tests.

See [authentication and tenancy](docs/authentication-and-tenancy.md), [development guide](docs/development.md) and [architecture](docs/architecture.md).

### Milestone 02 validation

The pull-request CI workflow runs `pnpm install --no-frozen-lockfile`, `pnpm typecheck`, `pnpm test` and `pnpm build` on Node.js 22. The identity milestone uses synthetic test data only; organization registration and tenant-aware authorization do not connect this demonstration to live emergency services.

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
