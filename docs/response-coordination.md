# Response team and resource coordination

Milestone 06 introduces tenant-scoped operational registries for response teams and response resources.

## API

All endpoints require a valid access token and derive the organization from the authenticated server-side membership.

- `GET /api/coordination/teams` — list up to 100 teams.
- `POST /api/coordination/teams` — create a team with a unique organization-scoped code.
- `PATCH /api/coordination/teams/:teamId` — update team details, readiness state and active member roster.
- `GET /api/coordination/resources` — list up to 100 resources.
- `POST /api/coordination/resources` — register a resource with a unique organization-scoped asset code.
- `PATCH /api/coordination/resources/:resourceId` — update resource details, quantity, availability and optional team assignment.

Team members must be active memberships in the authenticated organization. A resource can only be assigned to a team in the same organization that is not marked unavailable. Codes are unique per organization; IDs supplied by clients never select a tenant. Reads and mutations include the authenticated organization predicate.

## States

Teams: `ready`, `deployed`, `unavailable`.

Resources: `available`, `reserved`, `deployed`, `maintenance`, `retired`.

## Authorization

Owner, admin, dispatcher and field coordinator can manage coordination records. Owner, admin, dispatcher, field coordinator, analyst and viewer can read them.

## Boundaries

This is a registry and coordination workflow demonstration. It does not dispatch people or vehicles, verify inventory, track GPS, integrate radio/telemetry, guarantee resource availability, or connect to emergency services. Resource quantities and statuses are operator-entered. Do not use it for live emergency operations or store sensitive personal/medical information.
