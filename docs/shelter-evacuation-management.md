# Shelter and evacuation management

Milestone 08 adds a tenant-scoped shelter directory and an aggregate occupancy ledger.

## API

All endpoints require a valid access token. Tenant scope is derived from the authenticated active membership; request schemas reject client-supplied organization identifiers.

- `GET /api/shelters?status=open&type=community&search=north&page=1&limit=50` — paginated directory and organization-level capacity summary.
- `POST /api/shelters` — register a shelter with a unique organization-scoped code, type, area, optional address, and capacity.
- `PATCH /api/shelters/:shelterId` — update shelter metadata, capacity, notes or operational status.
- `POST /api/shelters/:shelterId/occupancy` — post an aggregate whole-person delta. Positive values represent arrivals; negative values represent departures.
- `GET /api/shelters/:shelterId/occupancy-history` — read append-only occupancy events.

## Capacity and status rules

- Occupancy is an integer between zero and the configured capacity.
- Arrivals are accepted only while the shelter is open and cannot exceed capacity.
- A shelter automatically becomes full at capacity and returns to open when departures create space.
- Closed and maintenance shelters retain their manual status when departures are recorded; new arrivals are rejected.
- Capacity cannot be reduced below the current recorded occupancy.
- Updates use the previously observed occupancy and status as a compare-and-set predicate. Concurrent stale requests receive a conflict instead of overwriting a newer count.
- Each successful change appends its delta, actor membership and timestamp in the same document update as the occupancy change.

## Authorization

Owner, admin, dispatcher and field coordinator roles can read and manage shelter records. Analyst and viewer roles are read-only. Every read and write includes the authenticated organization ID. Actor membership IDs are derived from the verified request context.

## Privacy and operational limits

This milestone stores aggregate counts only. It does not store evacuee names, contact details, health information, individual bed assignments or household records. It does not verify physical shelter conditions, provide live occupancy feeds, optimize evacuation routes, or integrate with emergency services. Data is operator-entered and is suitable only for demonstration and controlled testing, not real emergency operations.
