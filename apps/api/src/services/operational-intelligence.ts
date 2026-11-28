export type IncidentScoringInput = {
  severity: "low" | "moderate" | "high" | "critical";
  category: string;
  status: string;
  reportedAt: Date | string;
  assignedMembershipId?: unknown | null;
};

export type ScoreFactor = { key: string; label: string; points: number; explanation: string };
export type IncidentScore = {
  score: number;
  band: "critical" | "high" | "elevated" | "standard";
  factors: ScoreFactor[];
};

const severityPoints = { low: 8, moderate: 18, high: 32, critical: 45 } as const;
const statusPoints: Record<string, number> = {
  reported: 14,
  triaged: 10,
  assigned: 5,
  in_progress: 3,
};

export function scoreIncident(input: IncidentScoringInput, now = new Date()): IncidentScore {
  const factors: ScoreFactor[] = [];
  const severity = severityPoints[input.severity] ?? 8;
  factors.push({ key: "severity", label: "Reported severity", points: severity, explanation: input.severity + " severity contributes " + severity + " points." });

  const workflow = statusPoints[input.status] ?? 0;
  if (workflow > 0) factors.push({ key: "workflow", label: "Workflow urgency", points: workflow, explanation: "An incident in " + input.status.replace(/_/g, " ") + " state receives " + workflow + " urgency points." });

  const ageHours = Math.max(0, (now.getTime() - new Date(input.reportedAt).getTime()) / 3_600_000);
  const isActive = !["resolved", "closed", "cancelled"].includes(input.status);
  const age = isActive ? ageHours >= 72 ? 18 : ageHours >= 24 ? 12 : ageHours >= 6 ? 6 : 0 : 0;
  if (age > 0) factors.push({ key: "age", label: "Time awaiting resolution", points: age, explanation: "Open for " + Math.floor(ageHours) + " hours; age adds " + age + " points." });

  if (["medical", "fire", "flood"].includes(input.category)) {
    factors.push({ key: "hazard", label: "Priority category", points: 8, explanation: input.category + " is in the configured priority category group (+8)." });
  }

  if (!input.assignedMembershipId && !["resolved", "closed", "cancelled"].includes(input.status)) {
    factors.push({ key: "unassigned", label: "No response owner", points: 10, explanation: "No active response owner is recorded (+10)." });
  }

  const score = Math.min(100, factors.reduce((sum, factor) => sum + factor.points, 0));
  const band = score >= 80 ? "critical" : score >= 60 ? "high" : score >= 40 ? "elevated" : "standard";
  return { score, band, factors };
}

export function buildOperationalRecommendations(input: {
  criticalIncidents: number;
  unassignedHighPriority: number;
  pendingUrgentAid: number;
  lowStockItems: number;
  shelterUtilizationPercent: number;
  availableResources: number;
  totalResources: number;
}) {
  const recommendations: Array<{ key: string; priority: "high" | "medium" | "low"; title: string; rationale: string; suggestedAction: string }> = [];
  if (input.criticalIncidents > 0) recommendations.push({
    key: "critical-incidents", priority: "high", title: "Review critical incidents",
    rationale: input.criticalIncidents + " active critical-severity incident(s) are recorded.",
    suggestedAction: "Review the incident register and confirm an authorized response owner and next action.",
  });
  if (input.unassignedHighPriority > 0) recommendations.push({
    key: "unassigned-incidents", priority: "high", title: "Assign unowned high-priority incidents",
    rationale: input.unassignedHighPriority + " active high or critical incident(s) have no assigned membership.",
    suggestedAction: "Review assignment eligibility and allocate an available response owner.",
  });
  if (input.pendingUrgentAid > 0) recommendations.push({
    key: "urgent-aid", priority: "high", title: "Review urgent aid requests",
    rationale: input.pendingUrgentAid + " urgent aid request(s) are awaiting review.",
    suggestedAction: "Open the aid workspace and review the pending requests against available stock.",
  });
  if (input.lowStockItems > 0) recommendations.push({
    key: "low-stock", priority: "medium", title: "Check low-stock catalog items",
    rationale: input.lowStockItems + " inventory item(s) are at or below their configured reorder level.",
    suggestedAction: "Review warehouse balances and record replenishment only after verifying physical stock.",
  });
  if (input.shelterUtilizationPercent >= 85) recommendations.push({
    key: "shelter-capacity", priority: "medium", title: "Review shelter capacity",
    rationale: "Recorded shelter occupancy is " + input.shelterUtilizationPercent + "% of aggregate capacity.",
    suggestedAction: "Review open shelters and confirm capacity figures before making allocation decisions.",
  });
  if (input.totalResources > 0 && input.availableResources === 0) recommendations.push({
    key: "resource-readiness", priority: "medium", title: "Review response resource readiness",
    rationale: "No registered response resources are currently marked available.",
    suggestedAction: "Verify operator-maintained resource statuses and maintenance records.",
  });
  if (!recommendations.length) recommendations.push({
    key: "routine-review", priority: "low", title: "Continue routine operational review",
    rationale: "No configured threshold currently requires attention.",
    suggestedAction: "Keep incident, aid, stock and shelter records current; this view is decision support, not dispatch authority.",
  });
  return recommendations;
}
