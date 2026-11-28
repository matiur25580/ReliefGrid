# Authentication and multi-tenancy (Milestone 02)

## Identity model
- A user account is global and identified by a normalized, unique email address.
- An organization is a tenant with a unique slug and an active/suspended lifecycle.
- Membership joins one user to one organization, has a tenant-scoped role, and is uniquely indexed by `userId + organizationId`.
- Refresh sessions are stored as SHA-256 token hashes, never as plaintext refresh tokens.

## Session lifecycle
- Passwords are hashed with bcrypt (12 rounds); passwords are never returned by an API.
- Access tokens are short-lived JWTs (15 minutes). The browser keeps them in memory and sends them as Bearer tokens.
- Refresh tokens are opaque, random 48-byte values in an HttpOnly, SameSite=Strict cookie scoped to `/api/auth`; production cookies are Secure.
- Refresh requests rotate the token. Reuse of a rotated/revoked token revokes the user's active refresh sessions.
- Logout revokes the presented refresh session and clears the cookie.
- Authenticated requests re-check the user, membership and organization status in MongoDB. Tenant identity is derived from verified claims plus the database membership; request-body organization IDs are not used to establish tenant context.

## Roles and permissions
| Role | Intended scope |
| --- | --- |
| owner | Full tenant administration and operational permissions |
| admin | Tenant and member administration |
| dispatcher | Incident and resource coordination |
| field_coordinator | Field incident and resource updates |
| analyst | Read operations and audit views |
| viewer | Read-only operational visibility |

Permission checks are centralized in `security/permissions.ts`. Domain routes should call `authenticate` and the relevant `requirePermission` middleware rather than implementing ad hoc role checks.

## API
- `POST /api/auth/register` — create organization, owner account and membership.
- `POST /api/auth/login` — authenticate using email, password and organization slug.
- `POST /api/auth/refresh` — rotate refresh token.
- `POST /api/auth/logout` — revoke current refresh token.
- `GET /api/auth/me` — current user, active tenant role and memberships.
- `POST /api/auth/switch-organization` — switch only to an active membership owned by the authenticated user.
- `GET /api/organizations/current` — tenant-scoped organization summary and member counts.\n- `PATCH /api/organizations/current` — update the current tenant name and sign-in slug (owner/admin).\n- `GET /api/organizations/members` — paginated, searchable tenant member directory.\n- `PATCH /api/organizations/members/:membershipId` — change a member role or active/suspended state (owner/admin).\n\nMember administration always scopes the target membership by the authenticated organization. An administrator cannot manage owner/admin memberships or grant admin/owner roles; those changes require an owner. Members cannot modify their own membership. The API prevents demoting or suspending the last active owner.

## Security notes and follow-up
Registration creates several MongoDB documents and performs compensating cleanup if a later step fails. Production deployments should use a replica set and a transaction-backed registration workflow before accepting significant signup volume. Add email verification, password reset, MFA, invite workflows, device/session management and a durable audit event stream in later milestones. Configure a strong secret of at least 32 characters outside source control. Never use illustrative dashboard values for emergency operations.
