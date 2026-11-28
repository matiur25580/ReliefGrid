import { describe, expect, it } from "vitest";
import { hasPermission } from "./permissions.js";

describe("shelter permissions", () => {
  it("allows operational roles to manage shelter capacity", () => {
    for (const role of ["owner", "admin", "dispatcher", "field_coordinator"] as const) {
      expect(hasPermission(role, "shelters:read")).toBe(true);
      expect(hasPermission(role, "shelters:write")).toBe(true);
    }
  });
  it("keeps analyst and viewer roles read-only", () => {
    for (const role of ["analyst", "viewer"] as const) {
      expect(hasPermission(role, "shelters:read")).toBe(true);
      expect(hasPermission(role, "shelters:write")).toBe(false);
    }
  });
});
