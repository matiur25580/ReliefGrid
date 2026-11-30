# Offline-aware field operations

## Purpose
Milestone 12 provides a local-first incident capture workflow for field operators who may temporarily lose connectivity. It does not attempt to make the entire application available offline.

## Field workflow
1. Open Offline field operations while signed in.
2. Enter an incident title, operational area, optional non-sensitive landmark, category, reported severity and operational description.
3. Save the draft. The browser stores it locally, scoped to the current organization and membership.
4. When a connection is available, review the queue and select Sync queued.
5. The client sends each draft to the authenticated incident API with its stable Idempotency-Key.
6. The API reserves that key within the authenticated organization. A successful first submission creates one incident; a retry with the same key and same payload returns that original incident.
7. A changed payload under the same key or an in-progress reservation returns a conflict and requires operator review.

## Queue states
- queued — saved locally and waiting for an explicit sync attempt.
- syncing — the current browser is submitting the draft.
- synced — the API confirmed an incident record; the incident number is shown.
- needs attention — the server rejected the draft or reported a conflict; review is required before a new submission is created.

Transient network and server errors remain queued. The queue is not automatically submitted in the background.

## API contract
POST /api/incidents accepts the existing validated incident payload. Offline clients additionally send an Idempotency-Key header containing 16–128 safe characters. The key is unique per organization. The server stores a SHA-256 fingerprint of the parsed payload and the resulting incident reference. The tenant identifier is always derived from authenticated membership; the client cannot select the organization.

- First valid request: 201 Created.
- Same key and same payload after completion: 200 OK with the original incident and replayed=true.
- Same key with different payload: 409 IDEMPOTENCY_KEY_REUSED.
- Same key while an earlier request is processing: 409 SUBMISSION_IN_PROGRESS.
- Invalid key: 400 INVALID_IDEMPOTENCY_KEY.

Requests without an idempotency header retain the existing incident creation behavior.

## Privacy and limitations
The local draft contains only the existing incident operational fields. Do not enter names, phone numbers, beneficiary details, identity documents or medical information. Browser localStorage is not encrypted-at-rest storage and may be cleared by the user, browser settings or device policy. Drafts do not roam between devices. This milestone does not include service-worker caching, offline login, background sync, attachments, conflict merge, GPS capture, guaranteed delivery or external emergency integrations.

ReliefGrid is a demonstration platform. This workflow is not a verified emergency reporting or dispatch channel and must not be relied upon for real-world emergency response.
