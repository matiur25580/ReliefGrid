# Architecture

ReliefGrid is a TypeScript-first MERN monorepo. `apps/web` contains the React/Vite command-center and operational workspaces; `apps/api` contains the Express API, runtime environment validation, security middleware, structured request logging and domain routes. MongoDB is the system of record; Redis is reserved for future caching, queues and distributed coordination.

## Tenant and identity boundary

Tenant context is derived from the verified access token and active server-side membership. Domain routes never accept a client-supplied organization identifier as tenant authority. Every incident read, update, assignment and count is scoped by `req.auth.organizationId`. Assignees are validated as active memberships of that same organization.

## Incident domain

The incident aggregate stores classification, severity, workflow status, location metadata, reporter, optional assigned membership, lifecycle timestamps and an append-only history array. History events are pushed in the same MongoDB document update as the corresponding change, avoiding a two-document partial-write window. History entries are immutable at the schema-path level and there are no history mutation routes.

Status changes use an explicit transition graph and an optimistic current-status predicate. Concurrent stale updates receive a conflict response rather than silently overwriting a newer state. Incident identifiers are generated with a date prefix and random suffix; a compound organization/identifier index enforces tenant-scoped uniqueness.

## Authorization

- `incidents:read`: owner, admin, dispatcher, field coordinator, analyst and viewer.
- `incidents:write`: owner, admin, dispatcher and field coordinator.
- `incidents:assign`: owner, admin and dispatcher.
- Assignment targets must be active memberships in the authenticated organization.

## Demonstration boundary

The command dashboard and incident workflow are software demonstrations. They do not connect to emergency services, dispatch providers, verified hazard feeds or live GIS data. Do not use the application for real emergency coordination or enter sensitive personal or medical information.

## Geospatial command center

The Milestone 05 workspace reuses the tenant-scoped incident list API and plots only user-entered latitude/longitude pairs. The browser receives the latest 100 records and applies presentation filters locally. No client-supplied organization identifier is used. This is a relative coordinate visualization without a basemap, geocoding, routing, live GPS, verified location provenance or external GIS provider; see `docs/geospatial-command-center.md` for operational limits.

## Response coordination

Milestone 06 adds organization-scoped response team and resource registries. Team and resource codes have compound unique indexes with `organizationId`. Team rosters are validated against active memberships in the authenticated organization; resource-team assignments resolve only to a team in that same organization. All list and mutation queries are scoped by the server-derived organization ID. The feature records operator-entered readiness and quantity metadata only; it is not dispatch, telemetry, GPS tracking or verified inventory.

## Inventory and warehouse operations

Milestone 07 adds tenant-scoped warehouse and SKU registries. Warehouse codes and SKU values are unique within an organization. Inventory balances are stored as a warehouse-keyed map on the SKU aggregate. A stock movement updates the balance map and appends its immutable event in one MongoDB document update, so the balance and ledger entry share an atomic write boundary. Issue, negative adjustment and transfer operations include a source-balance predicate to prevent negative stock under concurrent requests. The movement API accepts only active warehouses belonging to the authenticated organization; organization and actor identifiers are derived from verified request context.

The inventory API supports paginated SKU search, category filtering, warehouse listing, receipts, issues, signed adjustments and transfers. Low-stock status is a deterministic comparison of total recorded quantity against the SKU reorder threshold. Owner, admin, dispatcher and field coordinator can manage inventory; analyst and viewer roles are read-only.

The inventory ledger is operator-maintained, not verified physical stock. It does not connect to suppliers, procurement, deliveries, barcode scanners or emergency services. The embedded movement array is appropriate for this demonstration; a high-volume production deployment should archive or partition ledger events and add reconciliation and retention controls.

## Shelter and evacuation operations

Milestone 08 adds a tenant-scoped shelter registry with organization-unique shelter codes, capacity and aggregate occupancy. Shelter records retain location descriptions and optional coordinate pairs, but do not contain individual evacuee identities or medical data. Occupancy changes append an immutable actor/timestamp event in the same document update as the new count. A compare-and-set predicate protects against stale concurrent updates; counts are bounded between zero and capacity. Arrivals are accepted only for open shelters, and full/open transitions are derived from capacity. Closed and maintenance states remain operator-controlled.

The API derives organization and actor membership identifiers from verified authentication context. Owner, admin, dispatcher and field coordinator can manage shelters; analyst and viewer are read-only. The feature is an operator-maintained demonstration ledger, not a live shelter availability feed, evacuation routing system or emergency-service integration.

## Humanitarian aid workflows

Milestone 09 adds an organization-scoped aid request register. Requests contain an operational title, location, priority and catalog-linked item quantities; they may optionally reference an incident in the same tenant. The workflow enforces submitted → under review → approved/rejected, then approved → partially fulfilled → fulfilled. Status changes and distribution events record the acting membership and timestamp. Optimistic version checks prevent concurrent updates from silently overwriting each other.

A distribution is recorded only after a matching stock issue exists in the tenant's inventory ledger for the same item, active warehouse, exact quantity and movement reference. A unique organization-scoped index prevents one inventory movement reference from being claimed by multiple aid requests. The aid ledger does not itself decrement stock; the stock issue is the inventory source of truth and must be posted first. It does not prove physical handover or beneficiary receipt.

The feature stores aggregate operational details only. Do not enter beneficiary names, phone numbers, identity documents or medical information. It is demonstration software and is not connected to real relief agencies or dispatch systems.

## Collaboration and notifications

Milestone 10 adds a persistent in-app notification inbox scoped to the authenticated organization and active membership. Notifications are fanned out to other active memberships in the same organization; the actor is excluded to avoid self-notification. Every inbox query and read-state mutation includes both the server-derived organization ID and the recipient membership ID. Clients cannot supply or override either value.

Incident creation, assignment and lifecycle transitions publish activity updates. Aid request submission, review transitions and distribution records publish corresponding updates. Delivery fan-out respects each recipient membership's in-app master switch and incident / aid category preferences. Notification fan-out is best-effort and does not roll back an already-committed domain operation if inbox delivery fails; the API logs the delivery failure.

The React inbox polls the authenticated API every 15 seconds, shows unread counts, supports individual and bulk read state, and navigates to the related incident or aid workspace. Preferences are stored on the user's organization membership, so settings remain distinct when a person belongs to multiple organizations. Existing memberships default to enabled preferences.

This milestone is polling-based near-real-time in-app collaboration, not a WebSocket transport. Email, mobile push, SMS, external chat integrations and guaranteed durable delivery queues are not implemented. Notifications contain operational references and concise summaries only; no beneficiary or sensitive personal information is copied into notification payloads.

## Explainable prioritization and operational intelligence

Milestone 11 adds a read-only `GET /api/intelligence/overview` endpoint. Organization scope comes from the authenticated active membership; the API does not accept a client-supplied tenant identifier. The endpoint combines incident and aid status/severity aggregates with shelter capacity, response resource status and inventory reorder thresholds.

Incident scoring is deterministic and versioned (`1.0.0`). It adds configured points for reported severity, active workflow state, elapsed open time, selected priority categories (medical, fire and flood), and absence of an assigned response owner. The final score is capped at 100 and mapped to standard, elevated, high or critical bands. Every score includes the contributing factors, point values and plain-language explanations. The score is a triage aid over operator-entered metadata; it is not a prediction, verified hazard assessment, medical triage or dispatch instruction.

Operational recommendations are generated from explicit rules: active critical incidents, unassigned high/critical incidents, urgent aid requests awaiting review, low-stock catalog items, shelter utilization at or above 85%, and absence of resources marked available. Each recommendation includes the observed count or threshold, rationale and a suggested human review action. The API never assigns responders, changes stock, alters shelter occupancy or approves aid automatically.

For bounded response size, the prioritized incident list and pending aid list are capped at 500 each, while inventory and response-resource detail checks are capped at 1,000 and shelter detail checks at 500. Aggregate counts and shelter capacity totals are computed over the full organization dataset. The API returns coverage metadata so clients can distinguish full aggregates from bounded detail lists. A high-volume production deployment should move prioritization to indexed aggregation/materialized summaries and define freshness/retention SLAs.

The React intelligence workspace shows scores, factor explanations, operational recommendations, resource/shelter posture and low-stock items. Access is read-only for all organization roles. The dashboard is decision support for the demonstration platform and must not be used as a real emergency command or dispatch authority.


## Offline-aware field operations

Milestone 12 adds browser-local incident drafts for field operators working through intermittent connectivity. Drafts are stored in localStorage under a key scoped to the authenticated organization and membership, and the form captures only the existing incident schema operational fields. The queue is device-local; it is not shared across browsers or devices and can be cleared by browser storage policies.

Synchronization is explicit and requires an authenticated online session. Each draft carries a stable client-generated idempotency key. The API reserves that key under the server-derived organization ID with a unique compound index and stores a canonical SHA-256 fingerprint of the validated payload. A completed retry returns the original incident rather than creating a duplicate; reuse of the same key with changed content or a still-processing request returns a conflict. Reservation records are retained as a retry guard and are not automatically expired.

The interface exposes queued, syncing, synced and needs-attention states. Network/server failures remain queued for retry; validation and conflict responses require operator review. No background synchronization, cross-device replication, encrypted-at-rest guarantee, service-worker cache, or live dispatch integration is claimed. Local drafts may be lost if browser storage is cleared. Do not store beneficiary identity, contact details or medical information. This remains demonstration software, not an emergency communications channel.
