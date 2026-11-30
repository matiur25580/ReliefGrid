import { describe, expect, it } from "vitest";
import { hasPermission } from "./permissions.js";

describe("humanitarian aid permissions", () => {
  it("allows owners, admins and dispatchers to review and approve aid requests", () => {
    for (const role of ["owner", "admin", "dispatcher"] as const) {
      expect(hasPermission(role, "aid:read")).toBe(true);
      expect(hasPermission(role, "aid:write")).toBe(true);
      expect(hasPermission(role, "aid:approve")).toBe(true);
      expect(hasPermission(role, "aid:distribute")).toBe(true);
    }
  });
  it("allows field coordinators to submit and record distributions without approving", () => {
    expect(hasPermission("field_coordinator", "aid:write")).toBe(true);
    expect(hasPermission("field_coordinator", "aid:distribute")).toBe(true);
    expect(hasPermission("field_coordinator", "aid:approve")).toBe(false);
  });
  it("keeps analysts and viewers read-only", () => {
    for (const role of ["analyst", "viewer"] as const) {
      expect(hasPermission(role, "aid:read")).toBe(true);
      expect(hasPermission(role, "aid:write")).toBe(false);
      expect(hasPermission(role, "aid:approve")).toBe(false);
      expect(hasPermission(role, "aid:distribute")).toBe(false);
    }
  });
});
