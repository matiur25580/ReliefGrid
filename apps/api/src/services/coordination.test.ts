import { describe, expect, it } from "vitest";
import { hasPermission } from "../security/permissions.js";

describe("response coordination authorization", () => {
  it("allows dispatchers and field coordinators to manage operational resources", () => {
    expect(hasPermission("dispatcher", "resources:write")).toBe(true);
    expect(hasPermission("field_coordinator", "resources:write")).toBe(true);
  });
  it("keeps analysts and viewers read-only", () => {
    expect(hasPermission("analyst", "resources:read")).toBe(true);
    expect(hasPermission("analyst", "resources:write")).toBe(false);
    expect(hasPermission("viewer", "resources:write")).toBe(false);
  });
  it("does not grant incident assignment permission to field coordinators", () => {
    expect(hasPermission("field_coordinator", "incidents:assign")).toBe(false);
  });
});
