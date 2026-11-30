# ReliefGrid

**Enterprise Emergency Response & Disaster Intelligence Platform**

ReliefGrid is a multi-organization operations platform concept for coordinating incident reporting, response teams, relief resources, shelters and humanitarian aid through a shared operational picture.

> **Safety notice:** This repository is an engineering demonstration. It is not connected to emergency services, verified hazard feeds, dispatch networks or live GIS data. It must not be used to coordinate real emergencies. Do not enter sensitive personal or medical information.

## Technology

- Frontend: React, TypeScript, Vite and Lucide.
- Backend: Node.js, Express, TypeScript, Zod, Pino and Mongoose.
- Identity: bcrypt password hashing, short-lived JWT access tokens, rotating opaque refresh sessions and tenant-aware RBAC.
- Data: MongoDB; Redis reserved for future caching and distributed workloads.
- Engineering: pnpm workspaces, Docker, GitHub Actions, Vitest and Supertest.

## Delivered milestones

### 01 — Enterprise foundation
- TypeScript monorepo, environment validation, API security baseline and health endpoints.
- Responsive command-center demonstration interface.
- Docker Compose development dependencies and CI workflow.

### 02 — Authentication and multi-tenancy
- Organization registration, global user identity and tenant membership.
- Password hashing, short-lived access tokens and rotating HttpOnly refresh cookies.
- Server-validated tenant context, organization switching and centralized role permissions.

### 03 — Organization and access management
- Tenant-scoped organization profile updates and member directory with search and pagination.
- Role and membership status administration with owner-only privileged changes.
- Self-edit prevention and last-active-owner safeguards.
- Responsive organization access management workspace.

### 04 — Incident lifecycle management
- Tenant-scoped incident register with classification, severity, location and human-readable incident references.
- Search, filters, pagination, detail view and validated status transitions.
- Active organization-member assignment with dedicated permission checks.
- Append-only incident history embedded atomically with each domain change.
- Responsive incident operations workspace and lifecycle tests.

### 05 — Geospatial command center
- Tenant-scoped coordinate exploration using authenticated incident records and user-entered coordinate pairs.
- Severity, status and text filters, coordinate coverage metrics and incident drill-through.
- Relative coordinate visualization only; no live GIS, basemap, routing or geocoding.

### 06 — Response team and resource coordination
- Tenant-scoped response team registry with organization-unique codes, capability, readiness state and active-member validation.
- Tenant-scoped resource register with unique asset codes, type, quantity, location and availability state.
- Role-protected APIs and organization-bound membership/team validation.
- Responsive operator-maintained response coordination workspace.

### 07 — Resource inventory and warehouse operations
- Tenant-scoped warehouse directory and SKU catalog with organization-unique codes.
- Atomic stock receipt, issue, adjustment and inter-warehouse transfer operations.
- Append-only movement ledger, per-warehouse balances and configurable low-stock thresholds.
- Role-protected APIs and responsive inventory operations workspace.

### 08 — Shelter and evacuation management
- Tenant-scoped shelter registry with organization-unique codes, type, location metadata and capacity.
- Aggregate occupancy updates with capacity bounds, concurrent-update protection and append-only event history.
- Availability states for open, full, closed and maintenance shelters.
- Role-protected APIs and a responsive shelter operations workspace.
- No individual evacuee records or sensitive personal/medical data are collected.

### 09 — Humanitarian aid workflows
- Tenant-scoped aid request intake with priority, location, incident association and catalog-linked supply lines.
- Explicit review, approval, rejection and cancellation transitions with membership-attributed history.
- Distribution ledger with line-level quantity bounds and verified links to prior inventory issue movements.
- Role-based intake, review and distribution permissions with organization isolation.
- Responsive aid request register, review controls and distribution workspace.
- Aggregate operational data only; no beneficiary identities or sensitive personal records.

### 10 — Realtime collaboration and notifications
- Persistent, organization-scoped in-app inbox addressed to active memberships; the actor does not receive a duplicate of their own event.
- Notifications for incident creation, assignment and lifecycle changes, plus aid request submission, review and distribution.
- Per-membership preferences for the in-app master switch and incident / aid update categories.
- Unread counts, individual read state and mark-all-read controls.
- Polling-based inbox refresh every 15 seconds with links back to the related incident or aid request.
- Strict tenant and recipient filters on every read / write; no email, push or WebSocket delivery is claimed.

### 12 — Offline-aware field operations
- Browser-local incident drafts scoped to the authenticated organization and membership.
- Explicit queue review and user-triggered sync after connectivity returns; no background dispatch is claimed.
- Stable idempotency keys and organization-scoped server reservations prevent duplicate incident creation on retries.
- Payload fingerprint checks reject accidental reuse of a key for changed content.
- Per-draft queued, syncing, synced and needs-attention states with visible retry/error feedback.
- Local storage limitations and privacy boundaries are documented; no beneficiary or medical information is collected.

### 11 — Explainable prioritization and operational intelligence
- Deterministic, versioned incident priority scoring with factor-by-factor explanations for severity, workflow state, age, category and assignment coverage.
- Organization-scoped operational overview for incident severity/status, pending aid, shelter utilization, response resource readiness and low-stock inventory.
- Rule-based operational review recommendations with explicit evidence and suggested next actions.
- Read-only intelligence permission for all organization roles; tenant context is derived from authenticated membership.
- Coverage limits and decision-support disclaimers are included; no predictive AI, external hazard feeds or automated dispatch are claimed.

## Incident workflow

reported → triaged → assigned → in_progress → resolved → closed

Permitted reassessment and cancellation transitions are documented in the incident lifecycle guide. Closed and cancelled incidents are terminal.

## Documentation

- Architecture: docs/architecture.md
- Authentication and tenancy: docs/authentication-and-tenancy.md
- Incident lifecycle and API: docs/incident-lifecycle.md
- Development guide: docs/development.md
- Inventory and warehouse operations: docs/inventory-warehouse-operations.md
- Shelter and evacuation management: docs/shelter-evacuation-management.md
- Humanitarian aid workflows: docs/humanitarian-aid-workflows.md
- Collaboration and notifications: docs/collaboration-notifications.md
- Operational intelligence and scoring: docs/operational-intelligence.md
- Offline-aware field operations: docs/offline-field-operations.md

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
