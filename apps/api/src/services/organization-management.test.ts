import { describe, expect, it } from "vitest";
import { assertMemberChangeAllowed } from "./organization-management.js";

const base = {
  actorRole: "owner" as const,
  actorMembershipId: "actor-1",
  targetMembershipId: "member-2",
  targetRole: "dispatcher" as const,
  activeOwnerCount: 1,
};

describe("organization membership safeguards", () => {
  it("rejects self membership changes", () => {
    expect(() => assertMemberChangeAllowed({ ...base, targetMembershipId: "actor-1" }))
      .toThrowError(/own organization membership/i);
  });

  it("prevents admins from changing privileged memberships", () => {
    expect(() => assertMemberChangeAllowed({ ...base, actorRole: "admin", targetRole: "admin", nextRole: "dispatcher" }))
      .toThrowError(/Only an organization owner/i);
  });

  it("prevents admins from promoting members to admin", () => {
    expect(() => assertMemberChangeAllowed({ ...base, actorRole: "admin", nextRole: "admin" }))
      .toThrowError(/Only an organization owner/i);
  });

  it("prevents demoting the last active owner", () => {
    expect(() => assertMemberChangeAllowed({ ...base, targetRole: "owner", nextRole: "admin" }))
      .toThrowError(/at least one active owner/i);
  });

  it("prevents suspending the last active owner", () => {
    expect(() => assertMemberChangeAllowed({ ...base, targetRole: "owner", nextStatus: "suspended" }))
      .toThrowError(/at least one active owner/i);
  });

  it("allows an owner to manage a non-owner membership", () => {
    expect(() => assertMemberChangeAllowed({ ...base, nextRole: "analyst", nextStatus: "suspended" })).not.toThrow();
  });

  it("allows an owner to demote one owner when another active owner exists", () => {
    expect(() => assertMemberChangeAllowed({ ...base, targetRole: "owner", nextRole: "admin", activeOwnerCount: 2 })).not.toThrow();
  });

  it("allows an admin to manage an ordinary operational role", () => {
    expect(() => assertMemberChangeAllowed({ ...base, actorRole: "admin", nextRole: "analyst" })).not.toThrow();
  });
});
