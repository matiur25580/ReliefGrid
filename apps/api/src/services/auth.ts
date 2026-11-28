import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { Membership, type MembershipRole } from "../models/Membership.js";
import { Organization } from "../models/Organization.js";
import { RefreshSession } from "../models/RefreshSession.js";
import { User } from "../models/User.js";
import { HttpError } from "../utils/http.js";

const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const slugify = (value: string) => value.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);

export type SessionContext = { userId: string; organizationId: string; membershipId: string; role: MembershipRole; name: string; email: string };
export type TokenPair = { accessToken: string; refreshToken: string; expiresIn: number; user: { id: string; name: string; email: string }; organization: { id: string; name: string; slug: string; role: MembershipRole } };

export const issueSession = async (context: SessionContext, metadata: { userAgent?: string; ipAddress?: string } = {}): Promise<TokenPair> => {
  const organization = await Organization.findOne({ _id: context.organizationId, status: "active" }).select("name slug");
  if (!organization) throw new HttpError(401, "ORGANIZATION_UNAVAILABLE", "The selected organization is unavailable.");
  const accessToken = jwt.sign({ sub: context.userId, org: context.organizationId, membership: context.membershipId, typ: "access" }, env.JWT_ACCESS_SECRET, { expiresIn: ACCESS_TTL_SECONDS });
  const refreshToken = randomBytes(48).toString("base64url");
  await RefreshSession.create({
    userId: context.userId, organizationId: context.organizationId, membershipId: context.membershipId,
    tokenHash: hashToken(refreshToken), expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    userAgent: metadata.userAgent, ipAddress: metadata.ipAddress,
  });
  return {
    accessToken, refreshToken, expiresIn: ACCESS_TTL_SECONDS,
    user: { id: context.userId, name: context.name, email: context.email },
    organization: { id: context.organizationId, name: organization.name, slug: organization.slug, role: context.role },
  };
};

export const registerOrganization = async (input: { name: string; email: string; password: string; organizationName: string }, metadata: { userAgent?: string; ipAddress?: string }) => {
  const email = input.email.trim().toLowerCase();
  if (await User.exists({ email })) throw new HttpError(409, "EMAIL_ALREADY_REGISTERED", "An account with this email already exists.");
  const baseSlug = slugify(input.organizationName);
  if (!baseSlug) throw new HttpError(400, "INVALID_ORGANIZATION_NAME", "Choose a valid organization name.");
  let organizationId: string | undefined;
  let userId: string | undefined;
  try {
    const organization = await Organization.create({ name: input.organizationName.trim(), slug: baseSlug });
    organizationId = String(organization._id);
    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await User.create({ name: input.name.trim(), email, passwordHash });
    userId = String(user._id);
    const membership = await Membership.create({ userId, organizationId, role: "owner", status: "active" });
    return await issueSession({ userId, organizationId, membershipId: String(membership._id), role: membership.role as MembershipRole, name: user.name, email: user.email }, metadata);
  } catch (error) {
    if (userId) await User.findByIdAndDelete(userId);
    if (organizationId) await Organization.findByIdAndDelete(organizationId);
    const duplicate = error as { code?: number; keyPattern?: Record<string, number> };
    if (duplicate.code === 11000 && duplicate.keyPattern?.email) throw new HttpError(409, "EMAIL_ALREADY_REGISTERED", "An account with this email already exists.");
    if (duplicate.code === 11000) throw new HttpError(409, "ORGANIZATION_SLUG_TAKEN", "That organization name is already in use. Choose a more specific name.");
    throw error;
  }
};

export const login = async (input: { email: string; password: string; organizationSlug: string }, metadata: { userAgent?: string; ipAddress?: string }) => {
  const organization = await Organization.findOne({ slug: input.organizationSlug.trim().toLowerCase(), status: "active" });
  const user = await User.findOne({ email: input.email.trim().toLowerCase(), status: "active" }).select("+passwordHash name email status");
  if (!organization || !user || !(await bcrypt.compare(input.password, user.passwordHash))) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "Email, password, or organization is incorrect.");
  }
  const membership = await Membership.findOne({ userId: user._id, organizationId: organization._id, status: "active" });
  if (!membership) throw new HttpError(403, "NO_ORGANIZATION_ACCESS", "This account does not have active access to that organization.");
  user.lastLoginAt = new Date();
  await user.save();
  return issueSession({ userId: String(user._id), organizationId: String(organization._id), membershipId: String(membership._id), role: membership.role as MembershipRole, name: user.name, email: user.email }, metadata);
};

export const rotateRefreshToken = async (token: string, metadata: { userAgent?: string; ipAddress?: string }) => {
  const tokenHash = hashToken(token);
  const session = await RefreshSession.findOne({ tokenHash }).select("+tokenHash +replacedByTokenHash");
  if (!session) throw new HttpError(401, "INVALID_REFRESH_TOKEN", "Your session has expired. Please sign in again.");
  if (session.revokedAt || session.replacedByTokenHash || session.expiresAt.getTime() <= Date.now()) {
    await RefreshSession.updateMany({ userId: session.userId, revokedAt: { $exists: false } }, { $set: { revokedAt: new Date() } });
    throw new HttpError(401, "REFRESH_TOKEN_REUSE", "Session reuse was detected. All sessions have been revoked; please sign in again.");
  }
  const [user, organization, membership] = await Promise.all([
    User.findOne({ _id: session.userId, status: "active" }),
    Organization.findOne({ _id: session.organizationId, status: "active" }),
    Membership.findOne({ _id: session.membershipId, userId: session.userId, organizationId: session.organizationId, status: "active" }),
  ]);
  if (!user || !organization || !membership) {
    await RefreshSession.updateOne({ _id: session._id, revokedAt: { $exists: false } }, { $set: { revokedAt: new Date() } });
    throw new HttpError(401, "SESSION_NO_LONGER_VALID", "Your organization access is no longer active.");
  }
  const next = await issueSession({ userId: String(user._id), organizationId: String(organization._id), membershipId: String(membership._id), role: membership.role as MembershipRole, name: user.name, email: user.email }, metadata);
  const rotated = await RefreshSession.findOneAndUpdate(
    { _id: session._id, revokedAt: { $exists: false }, replacedByTokenHash: { $exists: false } },
    { $set: { revokedAt: new Date(), replacedByTokenHash: hashToken(next.refreshToken) } },
    { new: true },
  );
  if (!rotated) {
    await revokeRefreshToken(next.refreshToken);
    await RefreshSession.updateMany({ userId: session.userId, revokedAt: { $exists: false } }, { $set: { revokedAt: new Date() } });
    throw new HttpError(401, "REFRESH_TOKEN_REUSE", "A concurrent refresh was detected. All sessions have been revoked; please sign in again.");
  }
  return next;
};

export const revokeRefreshToken = async (token?: string) => {
  if (token) await RefreshSession.updateOne({ tokenHash: hashToken(token), revokedAt: { $exists: false } }, { $set: { revokedAt: new Date() } });
};

export const getUserOrganizations = async (userId: string) => {
  const memberships = await Membership.find({ userId, status: "active" }).populate("organizationId", "name slug status").lean();
  return memberships.filter((m) => m.organizationId && typeof m.organizationId === "object" && "status" in m.organizationId && m.organizationId.status === "active").map((m) => {
    const org = m.organizationId as unknown as { _id: { toString(): string }; name: string; slug: string };
    return { id: org._id.toString(), name: org.name, slug: org.slug, role: m.role, membershipId: m._id.toString() };
  });
};
