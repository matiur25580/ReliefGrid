import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { Membership } from "../models/Membership.js";
import { Organization } from "../models/Organization.js";
import { User } from "../models/User.js";
import { HttpError, asyncHandler } from "../utils/http.js";

type AccessClaims = { sub: string; org: string; membership: string; typ: "access" };

export const authenticate = asyncHandler(async (req, _res, next) => {
  const header = req.header("authorization");
  if (!header?.startsWith("Bearer ")) throw new HttpError(401, "AUTH_REQUIRED", "A valid access token is required.");
  let claims: AccessClaims;
  try {
    const decoded = jwt.verify(header.slice(7), env.JWT_ACCESS_SECRET);
    if (typeof decoded === "string" || decoded.typ !== "access") throw new Error("Invalid token type");
    claims = decoded as AccessClaims;
  } catch {
    throw new HttpError(401, "INVALID_ACCESS_TOKEN", "Your session is invalid or has expired.");
  }

  const [user, membership, organization] = await Promise.all([
    User.findById(claims.sub).select("name email status"),
    Membership.findOne({ _id: claims.membership, userId: claims.sub, organizationId: claims.org, status: "active" }),
    Organization.findOne({ _id: claims.org, status: "active" }),
  ]);
  if (!user || user.status !== "active" || !membership || !organization) {
    throw new HttpError(401, "SESSION_NO_LONGER_VALID", "Your account or organization access is no longer active.");
  }
  req.auth = {
    userId: String(user._id),
    organizationId: String(organization._id),
    membershipId: String(membership._id),
    role: membership.role,
    userName: user.name,
    email: user.email,
  };
  next();
});
