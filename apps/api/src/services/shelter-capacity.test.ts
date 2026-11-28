import { describe, expect, it } from "vitest";
import { calculateOccupancyChange } from "./shelter-capacity.js";

describe("shelter occupancy", () => {
  it("accepts an arrival within capacity", () => {
    expect(calculateOccupancyChange(20, 40, 5, "open")).toEqual({ occupied: 25, status: "open" });
  });
  it("marks a shelter full at its exact capacity", () => {
    expect(calculateOccupancyChange(39, 40, 1, "open")).toEqual({ occupied: 40, status: "full" });
  });
  it("reopens a full shelter when people depart", () => {
    expect(calculateOccupancyChange(40, 40, -3, "full")).toEqual({ occupied: 37, status: "open" });
  });
  it("rejects arrivals that exceed capacity or target a closed shelter", () => {
    expect(calculateOccupancyChange(39, 40, 2, "open")).toBeNull();
    expect(calculateOccupancyChange(10, 40, 1, "closed")).toBeNull();
  });
  it("rejects negative occupancy, zero deltas and fractional counts", () => {
    expect(calculateOccupancyChange(1, 40, -2, "open")).toBeNull();
    expect(calculateOccupancyChange(1, 40, 0, "open")).toBeNull();
    expect(calculateOccupancyChange(1, 40, 0.5, "open")).toBeNull();
  });
  it("does not change closed or maintenance status on departures", () => {
    expect(calculateOccupancyChange(10, 40, -2, "maintenance")).toEqual({ occupied: 8, status: "maintenance" });
  });
});
