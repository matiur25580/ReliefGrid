# Inventory and warehouse operations

Milestone 07 adds a tenant-scoped warehouse directory, SKU catalog and stock movement ledger.

## API

All endpoints require an access token. The organization is derived from the active server-side membership; client-supplied tenant identifiers are rejected by strict request schemas.

- `GET /api/inventory/warehouses` — list up to 100 organization warehouses.
- `POST /api/inventory/warehouses` — create a warehouse with an organization-unique code.
- `GET /api/inventory/items?page=1&limit=50&search=water&category=water` — paginated SKU search and optional category filter. Each result includes consolidated quantity and low-stock status.
- `POST /api/inventory/items` — create a SKU with unit and reorder threshold.
- `GET /api/inventory/items/:itemId/movements` — read the item's movement history.
- `POST /api/inventory/items/:itemId/movements` — post a stock movement.

## Movement contracts

- Receipt: `{ "type": "receipt", "quantity": 25, "toWarehouseId": "...", "reference": "GRN-01" }`
- Issue: `{ "type": "issue", "quantity": 4, "fromWarehouseId": "..." }`
- Adjustment: `{ "type": "adjustment", "quantity": -2, "warehouseId": "..." }` (signed delta)
- Transfer: `{ "type": "transfer", "quantity": 8, "fromWarehouseId": "...", "toWarehouseId": "..." }`

Quantities are integer units. Negative resulting balances are rejected. Transfer source and destination must be distinct active warehouses in the same organization. Stock balance changes and the corresponding movement event are written atomically to the same inventory-item document. The movement API has no edit or delete operation; each event records the acting membership and timestamp.

Low-stock status is true only when a positive reorder threshold is configured and the sum of warehouse balances is at or below that threshold.

## Authorization

Owner, admin, dispatcher and field coordinator can read and manage inventory. Analyst and viewer roles are read-only. All warehouse, SKU and movement queries include the authenticated organization scope. Warehouse IDs are independently resolved against the same organization before a movement is accepted.

## Limits

This is an operator-maintained inventory ledger, not a verified physical inventory system. It does not integrate suppliers, purchase orders, invoices, deliveries, barcode scanners, fleet telemetry or external emergency services. Stock counts and movement references are user-entered. The embedded movement array is suitable for this demonstration; a high-volume production deployment should archive/partition ledger events and introduce operational reconciliation and retention controls.
