# Architecture

Milestone 01 establishes a TypeScript-first MERN monorepo. `apps/web` contains the React/Vite command-center shell; `apps/api` contains the Express API, runtime environment validation, security middleware, structured request logging and health endpoints. MongoDB is the system of record; Redis is reserved for future caching, queues and distributed coordination.

Tenant context must be derived from verified server-side identity and membership, never trusted from a client-supplied organization identifier. Domain modules will be introduced in later milestones. The current dashboard uses illustrative data only and is not connected to emergency services, verified hazard feeds, dispatch providers or live GIS data.
