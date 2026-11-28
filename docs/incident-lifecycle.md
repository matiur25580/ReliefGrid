# Incident lifecycle

Milestone 04 introduces a tenant-scoped incident register. The feature is a workflow demonstration only; it does not dispatch responders or contact emergency services.

## Data and tenant boundary

Each incident stores an organization ID, generated incident number, title, description, category, severity, status, area/address and optional coordinate pair, reporter, optional assigned membership, lifecycle timestamps and history. The organization ID and reporter are always derived from the authenticated server-side session, never accepted from the request body.

Incident numbers use RG-YYYYMMDD-RANDOM and are unique within an organization. The compound index on organizationId + incidentNumber enforces this boundary. Search, filters, pagination, detail reads and writes all include the authenticated organization ID.

Coordinates are optional and must be provided as a latitude/longitude pair. Latitude is bounded to -90..90 and longitude to -180..180. Location data is metadata only; no geocoding or map provider is connected.

## Categories and severity

Categories: weather, flood, fire, medical, infrastructure, security, other.

Severity: low, moderate, high, critical.

## State machine

| Current state | Allowed next states |
| --- | --- |
| reported | triaged, cancelled |
| triaged | assigned, in_progress, cancelled |
| assigned | in_progress, triaged, cancelled |
| in_progress | resolved, triaged |
| resolved | closed, in_progress |
| closed | none (terminal) |
| cancelled | none (terminal) |

The API rejects no-op, skipped and terminal-state transitions. A conditional update on the previous status prevents stale concurrent transitions. Moving to resolved and closed records the corresponding timestamp.

## History

Creation, details updates, status changes, assignment and unassignment append an event to the incident's embedded history array. The event is pushed in the same MongoDB document write as the corresponding domain mutation. Events record an event ID, event type, actor, summary, optional from/to state or assignee, and timestamp. There are no API operations to edit or delete history entries.

## Permissions

| Permission | Roles |
| --- | --- |
| incidents:read | owner, admin, dispatcher, field_coordinator, analyst, viewer |
| incidents:write | owner, admin, dispatcher, field_coordinator |
| incidents:assign | owner, admin, dispatcher |

Assignment accepts only an active membership whose organizationId matches the authenticated organization. Suspended and cross-tenant memberships cannot be assigned.

## API

All routes require a valid bearer access token. JSON responses use the existing data envelope and errors use the shared error/code/message envelope.

| Method | Route | Permission | Purpose |
| --- | --- | --- | --- |
| GET | /api/incidents | incidents:read | Search, filter and paginate incidents |
| POST | /api/incidents | incidents:write | Create a report |
| GET | /api/incidents/:incidentId | incidents:read | Fetch tenant-scoped detail and history |
| PATCH | /api/incidents/:incidentId | incidents:write | Update title, description, category, severity or location |
| POST | /api/incidents/:incidentId/transitions | incidents:write | Apply a validated status transition |
| PATCH | /api/incidents/:incidentId/assignment | incidents:assign | Assign an active tenant member or clear assignment |

### Create example

    {
      "title": "River level reported above local threshold",
      "description": "Illustrative report for workflow testing.",
      "category": "flood",
      "severity": "high",
      "location": {
        "area": "North District",
        "address": "Sector 04"
      }
    }

The request must not contain organizationId, reportedBy, status, incidentNumber or history fields; strict request validation rejects unknown fields.

### Transition example

    { "toStatus": "triaged", "note": "Reviewed by the operations desk." }

### Assignment example

    { "membershipId": "ACTIVE_MEMBERSHIP_OBJECT_ID" }

Send membershipId: null to unassign.

## Operational limits

- Pagination limit is capped at 100.
- Search is bounded to 100 characters and treats input as a literal regular-expression search.
- Incident history is embedded in one document for atomic appends. Very long-lived/high-volume records may eventually need an archival strategy.
- No real-time notifications, external dispatch, verified geospatial data, attachment storage, medical data capture or emergency integrations are included.
- Do not enter sensitive personal or medical information.
