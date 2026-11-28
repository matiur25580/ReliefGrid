import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { authenticate } from "../middleware/authenticate.js";
import { Membership } from "../models/Membership.js";
import { Organization } from "../models/Organization.js";
import { User } from "../models/User.js";
import { getUserOrganizations, issueSession, login, registerOrganization, revokeRefreshToken, rotateRefreshToken } from "../services/auth.js";
import { HttpError, asyncHandler } from "../utils/http.js";

export const authRouter = Router();
const registerSchema = z.object({ name: z.string().trim().min(2).max(120), email: z.string().email().max(254), password: z.string().min(12).max(128), organizationName: z.string().trim().min(2).max(120) });
const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1).max(128), organizationSlug: z.string().min(2).max(60).regex(/^[a-z0-9-]+$/) });
const refreshCookie = "rg_refresh";
const cookieOptions = () => ({ httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "strict" as const, path: "/api/auth", maxAge: 30 * 24 * 60 * 60 * 1000 });

type RequestMetadata = { get?: (name: string) => string | undefined; ip?: string };
type CookieResponse = {
  cookie: (name: string, value: string, options: ReturnType<typeof cookieOptions>) => unknown;
  clearCookie: (name: string, options: object) => unknown;
};
const metadata = (req: unknown) => {
  const request = req as RequestMetadata;
  return { userAgent: request.get?.("user-agent")?.slice(0, 500), ipAddress: request.ip };
};
const setSessionCookie = (res: unknown, token: string) => (res as CookieResponse).cookie(refreshCookie, token, cookieOptions());
const clearSessionCookie = (res: unknown) => (res as CookieResponse).clearCookie(refreshCookie, { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "strict", path: "/api/auth" });
const publicSession = ({ refreshToken: _refreshToken, ...session }: Awaited<ReturnType<typeof login>>) => session;

authRouter.post("/register", asyncHandler(async (req, res) => {
  const input = registerSchema.parse(req.body);
  const session = await registerOrganization(input, metadata(req));
  setSessionCookie(res, session.refreshToken);
  res.status(201).json({ data: publicSession(session) });
}));

authRouter.post("/login", asyncHandler(async (req, res) => {
  const input = loginSchema.parse(req.body);
  const session = await login(input, metadata(req));
  setSessionCookie(res, session.refreshToken);
  res.json({ data: publicSession(session) });
}));

authRouter.post("/refresh", asyncHandler(async (req, res) => {
  const token = req.cookies?.[refreshCookie] as string | undefined;
  if (!token) throw new HttpError(401, "REFRESH_TOKEN_REQUIRED", "Your session has expired. Please sign in again.");
  const session = await rotateRefreshToken(token, metadata(req));
  setSessionCookie(res, session.refreshToken);
  res.json({ data: publicSession(session) });
}));

authRouter.post("/logout", asyncHandler(async (req, res) => {
  await revokeRefreshToken(req.cookies?.[refreshCookie]);
  clearSessionCookie(res);
  res.status(204).end();
}));

authRouter.get("/me", authenticate, asyncHandler(async (req, res) => {
  const auth = req.auth!;
  const organizations = await getUserOrganizations(auth.userId);
  res.json({ data: { user: { id: auth.userId, name: auth.userName, email: auth.email }, organization: { id: auth.organizationId, role: auth.role }, organizations } });
}));

authRouter.post("/switch-organization", authenticate, asyncHandler(async (req, res) => {
  const input = z.object({ membershipId: z.string().regex(/^[a-f\d]{24}$/i) }).parse(req.body);
  const membership = await Membership.findOne({ _id: input.membershipId, userId: req.auth!.userId, status: "active" });
  if (!membership) throw new HttpError(403, "NO_ORGANIZATION_ACCESS", "You do not have active access to that organization.");
  const organization = await Organization.findOne({ _id: membership.organizationId, status: "active" });
  const user = await User.findOne({ _id: req.auth!.userId, status: "active" });
  if (!organization || !user) throw new HttpError(401, "SESSION_NO_LONGER_VALID", "Your account or organization is unavailable.");
  const session = await issueSession({ userId: String(user._id), organizationId: String(organization._id), membershipId: String(membership._id), role: membership.role, name: user.name, email: user.email }, metadata(req));
  await revokeRefreshToken(req.cookies?.[refreshCookie]);
  setSessionCookie(res, session.refreshToken);
  res.json({ data: publicSession(session) });
}));
