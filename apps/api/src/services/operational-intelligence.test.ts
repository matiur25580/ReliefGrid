import { describe, expect, it } from "vitest";
import { buildOperationalRecommendations, scoreIncident } from "./operational-intelligence.js";

describe("explainable incident prioritization", () => {
  const now = new Date("2026-11-28T12:00:00.000Z");

  it("returns a deterministic score and factor explanations for a critical unassigned incident", () => {
    const result = scoreIncident({
      severity: "critical", category: "flood", status: "reported",
      reportedAt: "2026-11-24T12:00:00.000Z", assignedMembershipId: null,
    }, now);
    expect(result.score).toBe(95);
    expect(result.band).toBe("critical");
    expect(result.factors.map(factor => factor.key)).toEqual(["severity", "workflow", "age", "hazard", "unassigned"]);
    expect(result.factors.reduce((sum, factor) => sum + factor.points, 0)).toBe(result.score);
    expect(result.factors.every(factor => factor.explanation.length > 0)).toBe(true);
  });

  it("does not add active-workflow age or unassigned points to a resolved incident", () => {
    const result = scoreIncident({
      severity: "low", category: "other", status: "resolved",
      reportedAt: "2026-11-20T12:00:00.000Z", assignedMembershipId: null,
    }, now);
    expect(result.score).toBe(8);
    expect(result.factors.map(factor => factor.key)).toEqual(["severity"]);
  });

  it("caps scores and bands standard records predictably", () => {
    const standard = scoreIncident({
      severity: "low", category: "other", status: "in_progress",
      reportedAt: "2026-11-28T11:00:00.000Z", assignedMembershipId: "member",
    }, now);
    expect(standard).toMatchObject({ score: 11, band: "standard" });
  });
});

describe("operational recommendations", () => {
  it("returns evidence-based recommendations for configured pressure points", () => {
    const result = buildOperationalRecommendations({
      criticalIncidents: 2, unassignedHighPriority: 3, pendingUrgentAid: 1,
      lowStockItems: 4, shelterUtilizationPercent: 91, availableResources: 0, totalResources: 5,
    });
    expect(result.map(item => item.key)).toEqual([
      "critical-incidents", "unassigned-incidents", "urgent-aid", "low-stock", "shelter-capacity", "resource-readiness",
    ]);
  });

  it("returns a routine review recommendation when no thresholds are met", () => {
    expect(buildOperationalRecommendations({
      criticalIncidents: 0, unassignedHighPriority: 0, pendingUrgentAid: 0,
      lowStockItems: 0, shelterUtilizationPercent: 0, availableResources: 2, totalResources: 2,
    })[0]?.key).toBe("routine-review");
  });
});
