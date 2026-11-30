import { describe, expect, it } from "vitest";
import { calculateAidStatus, calculateRemainingQuantity, canTransitionAidRequest } from "./aid-workflow.js";

describe("humanitarian aid workflow", () => {
  it("enforces the review and approval sequence", () => {
    expect(canTransitionAidRequest("submitted", "under_review")).toBe(true);
    expect(canTransitionAidRequest("submitted", "approved")).toBe(false);
    expect(canTransitionAidRequest("under_review", "approved")).toBe(true);
    expect(canTransitionAidRequest("under_review", "rejected")).toBe(true);
  });
  it("keeps terminal states terminal", () => {
    expect(canTransitionAidRequest("fulfilled", "cancelled")).toBe(false);
    expect(canTransitionAidRequest("rejected", "approved")).toBe(false);
    expect(canTransitionAidRequest("cancelled", "under_review")).toBe(false);
  });
  it("calculates remaining quantities without allowing over-distribution", () => {
    expect(calculateRemainingQuantity(12, 5)).toBe(7);
    expect(calculateRemainingQuantity(12, 12)).toBe(0);
    expect(calculateRemainingQuantity(12, 13)).toBeNull();
    expect(calculateRemainingQuantity(12, -1)).toBeNull();
  });
  it("derives request fulfillment status from line-level distribution", () => {
    expect(calculateAidStatus([{ quantity: 10, distributed: 0 }])).toBe("approved");
    expect(calculateAidStatus([{ quantity: 10, distributed: 4 }])).toBe("partially_fulfilled");
    expect(calculateAidStatus([{ quantity: 10, distributed: 10 }])).toBe("fulfilled");
    expect(calculateAidStatus([{ quantity: 5, distributed: 5 }, { quantity: 5, distributed: 2 }])).toBe("partially_fulfilled");
  });
});
