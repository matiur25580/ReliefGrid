import { Router } from "express";
import { isValidObjectId } from "mongoose";
import { z } from "zod";

import { authenticate } from "../middleware/authenticate.js";
import { Membership, membershipRoles } from "../models/Membership.js";
import { Organization } from "../models/Organization.js";
import { User } from "../models/User.js";
import { requirePermission } from "../security/permissions.js";
import { assertMemberChangeAllowed } from "../services/organization-management.js";
import { asyncHandler, HttpError } from "../utils/http.js";

export const organizationsRouter = Router();
organizationsRouter.use(authenticate);

const organizationUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  slug: z.string().trim().toLowerCase().min(3).max(48).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
}).refine((value) => Object.keys(value).length > 0, "Provide at least one organization field.");

const memberUpdateSchema = z.object({
  role: z.enum(membershipRoles).optional(),
  status: z.enum(["active", "suspended"]).optional(),
}).refine((value) => Object.keys(value).length > 0, "Provide a role or status to update.");

organizationsRouter.get("/current", requirePermission("organization:read"), asyncHandler(async (req, res) => {
  const [organization, activeMembers, suspendedMembers] = await Promise.all([
    Organization.findById(req.auth!.organizationId).select("name slug status createdAt updatedAt"),
    Membership.countDocuments({ organizationId: req.auth!.organizationId, status: "active" }),
    Membership.countDocuments({ organizationId: req.auth!.organizationId, status: "suspended" }),
  ]);
  if (!organization) throw new HttpError(404, "ORGANIZATION_NOT_FOUND", "The organization could not be found.");
  res.json({ data: { organization, activeMembers, suspendedMembers, currentRole: req.auth!.role } });
}));

organizationsRouter.patch("/current", requirePermission("organization:manage"), asyncHandler(async (req, res) => {
  const parsed = organizationUpdateSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid organization details.");
  try {
    const organization = await Organization.findByIdAndUpdate(
      req.auth!.organizationId,
      { $set: parsed.data },
      { new: true, runValidators: true, projection: "name slug status createdAt updatedAt" },
    );
    if (!organization) throw new HttpError(404, "ORGANIZATION_NOT_FOUND", "The organization could not be found.");
    res.json({ data: { organization } });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) throw new HttpError(409, "ORGANIZATION_SLUG_TAKEN", "That organization slug is already in use.");
    throw error;
  }
}));

organizationsRouter.get("/members", requirePermission("members:read"), asyncHandler(async (req, res) => {
  const querySchema = z.object({
    search: z.string().trim().max(100).optional(),
    role: z.enum(membershipRoles).optional(),
    status: z.enum(["active", "suspended"]).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  });
  const parsed = querySchema.safeParse(req.query);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", "Member filters are invalid.");
  const { search, role, status, page, limit } = parsed.data;
  const filter: Record<string, unknown> = { organizationId: req.auth!.organizationId };
  if (role) filter.role = role;
  if (status) filter.status = status;

  if (search) {
    const escaped = search.replace(/[.*+?^\${}()|[\]\\]/g, "\\$&");
    const tenantMemberships = await Membership.find({ organizationId: req.auth!.organizationId }).select("userId").lean();
    const tenantUserIds = tenantMemberships.map((membership) => membership.userId);
    const matchingUsers = await User.find({
      _id: { $in: tenantUserIds },
      $or: [{ name: { $regex: escaped, $options: "i" } }, { email: { $regex: escaped, $options: "i" } }],
    }).select("_id").lean();
    filter.userId = { $in: matchingUsers.map((user) => user._id) };
  }

  const [total, memberships] = await Promise.all([
    Membership.countDocuments(filter),
    Membership.find(filter)
      .sort({ createdAt: -1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate({ path: "userId", select: "name email status lastLoginAt" })
      .lean(),
  ]);

  res.json({
    data: {
      items: memberships.map((membership) => {
        const user = membership.userId as unknown as { _id: { toString(): string }; name: string; email: string; status: string; lastLoginAt?: Date };
        return {
          id: String(membership._id),
          user: { id: user._id.toString(), name: user.name, email: user.email, status: user.status, lastLoginAt: user.lastLoginAt ?? null },
          role: membership.role,
          status: membership.status,
          joinedAt: membership.joinedAt,
          updatedAt: membership.updatedAt,
        };
      }),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
}));

organizationsRouter.patch("/members/:membershipId", requirePermission("members:manage"), asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.membershipId)) throw new HttpError(400, "INVALID_MEMBERSHIP_ID", "The membership identifier is invalid.");
  const parsed = memberUpdateSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid membership update.");

  const membership = await Membership.findOne({ _id: req.params.membershipId, organizationId: req.auth!.organizationId });
  if (!membership) throw new HttpError(404, "MEMBERSHIP_NOT_FOUND", "The organization membership could not be found.");

  const activeOwnerCount = await Membership.countDocuments({ organizationId: req.auth!.organizationId, role: "owner", status: "active" });
  assertMemberChangeAllowed({
    actorRole: req.auth!.role,
    actorMembershipId: req.auth!.membershipId,
    targetMembershipId: String(membership._id),
    targetRole: membership.role,
    nextRole: parsed.data.role,
    nextStatus: parsed.data.status,
    activeOwnerCount,
  });

  if (parsed.data.role) membership.role = parsed.data.role;
  if (parsed.data.status) membership.status = parsed.data.status;
  await membership.save();

  res.json({ data: { membership: { id: String(membership._id), role: membership.role, status: membership.status, updatedAt: membership.updatedAt } } });
}));
