import { describe, expect, it } from "vitest";
import { hasPermission } from "../security/permissions.js";

describe("inventory authorization", () => {
  it("allows operational roles to read and manage warehouse stock", () => {
    for (const role of ["owner", "admin", "dispatcher", "field_coordinator"] as const) {
      expect(hasPermission(role, "inventory:read")).toBe(true);
      expect(hasPermission(role, "inventory:write")).toBe(true);
    }
  });
  it("keeps analysts and viewers read-only", () => {
    expect(hasPermission("analyst", "inventory:read")).toBe(true);
    expect(hasPermission("analyst", "inventory:write")).toBe(false);
    expect(hasPermission("viewer", "inventory:read")).toBe(true);
    expect(hasPermission("viewer", "inventory:write")).toBe(false);
  });
  it("does not grant inventory access to an unknown permission", () => {
    expect(hasPermission("viewer", "incidents:assign")).toBe(false);
  });
});
