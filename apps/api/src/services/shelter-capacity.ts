export type ShelterAvailability = "open" | "full" | "closed" | "maintenance";

export type OccupancyChange = {
  occupied: number;
  status: ShelterAvailability;
};

/**
 * Calculates a bounded occupancy update. Returns null when the requested
 * change would exceed capacity, go below zero, or add people to a closed site.
 */
export function calculateOccupancyChange(
  current: number,
  capacity: number,
  delta: number,
  status: ShelterAvailability,
): OccupancyChange | null {
  if (!Number.isInteger(current) || !Number.isInteger(capacity) || !Number.isInteger(delta)) return null;
  if (capacity < 1 || current < 0 || current > capacity || delta === 0) return null;
  if (delta > 0 && status !== "open") return null;
  const occupied = current + delta;
  if (occupied < 0 || occupied > capacity) return null;
  const nextStatus = status === "closed" || status === "maintenance"
    ? status
    : occupied === capacity ? "full" : "open";
  return { occupied, status: nextStatus };
}
