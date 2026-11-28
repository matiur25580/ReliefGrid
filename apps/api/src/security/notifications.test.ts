import { describe, expect, it } from "vitest";
import { hasPermission } from "./permissions.js";

describe("notification access boundaries", () => {
  it("allows every active organization role to read and manage its own notification preferences and intelligence", () => {
    for (const role of ["owner", "admin", "dispatcher", "field_coordinator", "analyst", "viewer"] as const) {
      expect(hasPermission(role, "notifications:read")).toBe(true);
      expect(hasPermission(role, "notifications:manage")).toBe(true);
      expect(hasPermission(role, "intelligence:read")).toBe(true);
    }
  });
});
