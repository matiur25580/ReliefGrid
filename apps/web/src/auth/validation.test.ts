import { describe, expect, it } from "vitest";
import { isOrganizationSlug, isStrongPassword } from "./validation.js";

describe("authentication form validation", () => {
  it("accepts normalized organization slugs", () => {
    expect(isOrganizationSlug("north-district-response")).toBe(true);
  });
  it("rejects client-entered slug formats outside the API contract", () => {
    expect(isOrganizationSlug("North District")).toBe(false);
    expect(isOrganizationSlug("a")).toBe(false);
    expect(isOrganizationSlug("north--district")).toBe(false);
  });
  it("requires a password of at least twelve characters", () => {
    expect(isStrongPassword("correct-horse-44")).toBe(true);
    expect(isStrongPassword("short")).toBe(false);
  });
});
