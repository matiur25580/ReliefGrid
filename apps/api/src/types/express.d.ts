import type { MembershipRole } from "../models/Membership.js";

declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: string;
        organizationId: string;
        membershipId: string;
        role: MembershipRole;
        userName: string;
        email: string;
      };
    }
  }
}
export {};
