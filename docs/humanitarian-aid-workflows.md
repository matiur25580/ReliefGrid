# Humanitarian aid workflows

Milestone 09 adds organization-scoped aid request intake, approval and inventory-linked distribution records.

## API

All endpoints require a valid access token. Organization scope and acting membership are derived from the authenticated context; client-supplied organization identifiers are rejected by strict request schemas.

- `GET /api/aid?status=submitted&priority=urgent&page=1&limit=20` — searchable, paginated request register and summary.
- `POST /api/aid` — submit an aid request with an operational title, location, priority, optional same-tenant incident link and one or more supply lines.
- `GET /api/aid/:requestId` — retrieve request details, review attribution and distribution ledger.
- `POST /api/aid/:requestId/transitions` — move a request through review, approval, rejection or cancellation.
- `POST /api/aid/:requestId/distributions` — record a supply distribution against a verified inventory issue.

## Workflow

`submitted → under_review → approved → partially_fulfilled → fulfilled`

Requests may be rejected during review or cancelled before completion. Rejected, fulfilled and cancelled requests are terminal. Approval and rejection are limited to owner, admin and dispatcher roles. Field coordinators may submit requests and record distributions but cannot approve or reject them. Analysts and viewers have read-only access.

Every status change records the acting membership, timestamp and optional note. Optimistic version checks reject stale concurrent transitions and distributions. Requested line quantities cannot be exceeded.

## Inventory reconciliation

Before a distribution can be recorded, an operator must post an `issue` movement in the existing inventory module. The aid API verifies:
- the inventory item and active warehouse belong to the current organization;
- the stock movement is an issue from that warehouse;
- the movement reference matches and its quantity equals the distribution quantity;
- the inventory item name and category match the requested line; and
- the movement reference has not already been claimed by another aid request.

The inventory movement remains the stock source of truth. The aid ledger links to it and does not decrement stock a second time. The reference is organization-unique through a database index.

## Roles

- Owner / admin / dispatcher: read, submit, approve, reject and record distributions.
- Field coordinator: read, submit and record distributions; no approval authority.
- Analyst / viewer: read-only.

## Privacy and operational limits

Use aggregate operational details only. Do not store beneficiary names, phone numbers, identity documents, household details or medical information. Distribution records show an inventory issue and operator-entered handover metadata; they do not prove that a beneficiary physically received supplies. This is demonstration software, not a live humanitarian dispatch system or emergency service.
