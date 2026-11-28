# Operational intelligence and explainable prioritization

Milestone 11 provides read-only, tenant-scoped decision support based on the operator-maintained records already present in ReliefGrid.

## Endpoint

`GET /api/intelligence/overview`

Requires an access token and the `intelligence:read` permission. All organization roles receive this read-only permission. The organization identifier is derived from the authenticated active membership; callers cannot request another tenant's data.

The response includes:
- Active incident counts by workflow status and severity.
- The ten highest-scoring active incidents with their score factors.
- Pending aid counts by status and priority, plus a bounded oldest-pending list.
- Aggregate shelter capacity, occupancy and utilization.
- Response resource quantities by recorded status.
- Inventory items at or below their configured reorder level.
- Rule-based operational review recommendations.
- Methodology version, generation time and detail-query coverage limits.

## Scoring methodology v1.0.0

The score is the sum of the following deterministic factors, capped at 100:

| Factor | Rule | Points |
|---|---|---:|
| Reported severity | low / moderate / high / critical | 8 / 18 / 32 / 45 |
| Workflow urgency | reported / triaged / assigned / in progress | 14 / 10 / 5 / 3 |
| Age | open at least 6 / 24 / 72 hours | 6 / 12 / 18 |
| Priority category | medical, fire or flood | 8 |
| Assignment gap | no response owner on an active incident | 10 |

Bands: critical (80–100), high (60–79), elevated (40–59), standard (0–39). Every incident response includes the factors that contributed to its score and an explanation for each. Factors that do not apply are omitted rather than shown as zero.

The scoring rules are a transparent triage heuristic, not a calibrated probability or prediction. They do not infer hazard severity from free text, assess patients, use weather feeds, or replace professional judgment.

## Recommendation rules

Recommendations are raised when:
- Active critical-severity incidents exist.
- High or critical active incidents have no assigned response owner.
- Urgent aid requests are awaiting review.
- Inventory items are at or below their configured reorder threshold.
- Aggregate shelter utilization reaches 85%.
- Registered response resources exist but none are marked available.

Each recommendation states the observed evidence and a suggested human review action. No recommendation triggers an automatic assignment, dispatch, stock movement, shelter occupancy update or aid approval.

## Coverage and freshness

Incident and pending aid detail lists are capped at 500 each. Inventory and response-resource detail checks are capped at 1,000 records each; shelter detail checks are capped at 500. Aggregate counts and shelter capacity totals are calculated across the full organization dataset. The response includes the exact detail coverage values and limits.

The endpoint calculates on request from current MongoDB records. It is not a streaming feed or a guaranteed real-time operational picture. A production deployment should add a materialized analytics layer, freshness SLAs, index/scale testing and independent validation of scoring policy.

## Safety boundary

ReliefGrid is demonstration software, not an emergency service. These scores and recommendations must not be used as emergency dispatch instructions, verified hazard assessments or medical triage. Operational source records are operator-maintained and may be incomplete or stale.
