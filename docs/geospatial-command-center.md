# Geospatial command center

Milestone 05 adds a tenant-scoped coordinate exploration workspace for incident records. It uses the existing authenticated incident-list API and does not introduce an external map provider or new location data source.

## Data behavior

- The workspace requests the latest 100 incidents available to the authenticated organization.
- It plots only records with both latitude and longitude; records without coordinates remain visible in the incident list and are counted separately.
- Latitude and longitude are displayed as stored on the incident. The client does not geocode addresses or infer coordinates.
- Search, severity and status filters are applied to the loaded record set.
- Selecting a plotted point highlights its incident and links to the incident-management record.

## Authorization and tenancy

The workspace calls the existing `GET /api/incidents` route with the current access token. That route derives organization scope from verified server-side membership and enforces `incidents:read`. No organization ID is accepted from the client.

## Demonstration limits

The visualization is a relative coordinate plot, not a geographic basemap. It does not display roads, boundaries, terrain, hazard layers, routes, travel distances or responder positions. There is no live GPS, geocoding, reverse geocoding, external GIS integration, dispatch, notifications or verified hazard feed. Coordinates are user-entered incident metadata and must not be treated as verified. Do not use this software for real emergency coordination or enter sensitive personal or medical information.

The current view is intentionally limited to the latest 100 incident records returned by the existing API. Server-side geospatial querying, map tiles, spatial clustering, location provenance and coordinate validation workflows remain future work.
