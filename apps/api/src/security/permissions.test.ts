import { describe, expect, it } from "vitest";
import { hasPermission } from "./permissions.js";

describe("organization role permissions", () => {
  it("allows owners to manage members and organization settings", () => {
    expect(hasPermission("owner", "members:manage")).toBe(true);
    expect(hasPermission("owner", "organization:manage")).toBe(true);
  });
  it("keeps viewers read-only", () => {
    expect(hasPermission("viewer", "incidents:read")).toBe(true);
    expect(hasPermission("viewer", "incidents:write")).toBe(false);
    expect(hasPermission("viewer", "resources:write")).toBe(false);
  });
  it("does not grant audit access to field coordinators", () => {
    expect(hasPermission("field_coordinator", "audit:read")).toBe(false);
  });
});
