import type { AidStatus } from "../models/AidRequest.js";

const transitions: Record<AidStatus, AidStatus[]> = {
  submitted: ["under_review", "cancelled"],
  under_review: ["approved", "rejected", "cancelled"],
  approved: ["partially_fulfilled", "fulfilled", "cancelled"],
  rejected: [],
  partially_fulfilled: ["fulfilled", "cancelled"],
  fulfilled: [],
  cancelled: [],
};

export function canTransitionAidRequest(from: AidStatus, to: AidStatus): boolean {
  return transitions[from].includes(to);
}

export function calculateRemainingQuantity(requested: number, alreadyDistributed: number): number | null {
  if (!Number.isInteger(requested) || !Number.isInteger(alreadyDistributed) || requested < 1 || alreadyDistributed < 0 || alreadyDistributed > requested) return null;
  return requested - alreadyDistributed;
}

export function calculateAidStatus(lines: Array<{ quantity: number; distributed: number }>): "approved" | "partially_fulfilled" | "fulfilled" {
  const totalRequested = lines.reduce((sum, line) => sum + line.quantity, 0);
  const totalDistributed = lines.reduce((sum, line) => sum + line.distributed, 0);
  if (totalDistributed === totalRequested) return "fulfilled";
  if (totalDistributed > 0) return "partially_fulfilled";
  return "approved";
}
