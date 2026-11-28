# Local development

Prerequisites: Node.js 20.11+, pnpm 9+, Docker (recommended).

1. Copy `.env.example` to `.env`.
2. Set `JWT_ACCESS_SECRET` to a random secret of at least 32 characters.
3. Start dependencies: `docker compose up -d mongodb redis`.
4. Install: `pnpm install`.
5. Start apps: `pnpm dev`.

The API uses port 4000 and the Vite app port 5173. Validate with `pnpm typecheck`, `pnpm test` and `pnpm build`. API startup requires MongoDB; liveness does not, while readiness checks database connectivity.
