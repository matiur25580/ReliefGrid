import type { MembershipRole } from "../models/Membership.js";
import { HttpError } from "../utils/http.js";

type MemberChange = {
  actorRole: MembershipRole;
  actorMembershipId: string;
  targetMembershipId: string;
  targetRole: MembershipRole;
  nextRole?: MembershipRole;
  nextStatus?: "active" | "suspended";
  activeOwnerCount: number;
};

export const assertMemberChangeAllowed = ({
  actorRole,
  actorMembershipId,
  targetMembershipId,
  targetRole,
  nextRole,
  nextStatus,
  activeOwnerCount,
}: MemberChange) => {
  if (actorMembershipId === targetMembershipId) {
    throw new HttpError(400, "SELF_MEMBERSHIP_CHANGE", "You cannot change your own organization membership.");
  }

  if (actorRole !== "owner") {
    const touchesPrivilegedMembership = targetRole === "owner" || targetRole === "admin" || nextRole === "owner" || nextRole === "admin";
    if (touchesPrivilegedMembership) {
      throw new HttpError(403, "OWNER_REQUIRED", "Only an organization owner can manage owner or admin memberships.");
    }
  }

  const removesActiveOwner = targetRole === "owner" && (nextRole !== undefined && nextRole !== "owner" || nextStatus === "suspended");
  if (removesActiveOwner && activeOwnerCount <= 1) {
    throw new HttpError(409, "LAST_ACTIVE_OWNER", "An organization must retain at least one active owner.");
  }
};
