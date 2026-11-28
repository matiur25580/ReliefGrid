# Collaboration and notifications

Milestone 10 adds an organization-scoped in-app inbox and near-real-time activity updates.

## API

All routes require a valid access token. The active organization and membership are derived from the verified access token and current database membership. A client cannot select another recipient or tenant.

- `GET /api/notifications?limit=20&unreadOnly=false` — newest notifications for the signed-in membership and current organization, plus the unread count.
- `PATCH /api/notifications/:notificationId/read` — mark one of the caller's notifications as read.
- `POST /api/notifications/read-all` — mark all of the caller's unread notifications as read.
- `GET /api/notifications/preferences` — retrieve this membership's delivery preferences.
- `PATCH /api/notifications/preferences` — update the complete preference object.

Preference payload:

```json
{
  "inApp": true,
  "incidents": true,
  "aid": true
}
```

Unknown fields are rejected. Preferences belong to an organization membership, not the global user, so a user can choose different settings in different workspaces.

## Published activity

- Incident created, assigned / unassigned, and status changed.
- Aid request submitted, reviewed / approved / rejected / cancelled, and distribution recorded.

Notifications are fanned out to active organization memberships other than the actor. Per-membership preferences are applied before delivery. The notification record stores a concise event summary, resource type and resource ID; it does not copy sensitive operational detail.

## Client behavior

The React command header displays an unread badge and a team activity panel. It polls the inbox every 15 seconds, supports individual and bulk read state, and navigates to the relevant incident or aid workspace. This is polling-based near-real-time in-app delivery, not a WebSocket connection.

## Security and delivery guarantees

Every list, read and bulk update is scoped by both `organizationId` and `recipientMembershipId` from authenticated context. A member cannot read or acknowledge another member's notification, including another member in the same organization. Organization switching changes the active membership scope.

Notification fan-out is best-effort after the domain operation commits. If inbox delivery fails, the primary incident or aid operation remains successful and the API emits a structured warning. This avoids reporting a committed domain write as failed merely because a secondary notification write failed. It is not a durable message queue and does not guarantee delivery.

Email, SMS, mobile push, external chat integrations, notification scheduling and guaranteed WebSocket delivery are not included in this milestone.
