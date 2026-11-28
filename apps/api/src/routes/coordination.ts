import { Router } from "express";
import { isValidObjectId } from "mongoose";
import { z } from "zod";
import { authenticate } from "../middleware/authenticate.js";
import { Membership } from "../models/Membership.js";
import { ResponseResource, responseResourceStatuses, responseResourceTypes } from "../models/ResponseResource.js";
import { ResponseTeam, responseTeamStatuses } from "../models/ResponseTeam.js";
import { requirePermission } from "../security/permissions.js";
import { asyncHandler, HttpError } from "../utils/http.js";

export const coordinationRouter = Router();
coordinationRouter.use(authenticate);

const teamCreate = z.object({
  code: z.string().trim().toUpperCase().min(3).max(24).regex(/^[A-Z0-9-]+$/),
  name: z.string().trim().min(2).max(120),
  capability: z.string().trim().min(2).max(120),
  memberIds: z.array(z.string()).max(30).default([]),
  notes: z.string().trim().max(500).optional().default(""),
}).strict();
const teamUpdate = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  capability: z.string().trim().min(2).max(120).optional(),
  status: z.enum(responseTeamStatuses).optional(),
  memberIds: z.array(z.string()).max(30).optional(),
  notes: z.string().trim().max(500).optional(),
}).strict().refine(v => Object.keys(v).length > 0, "Provide at least one field to update.");
const resourceCreate = z.object({
  assetCode: z.string().trim().toUpperCase().min(3).max(32).regex(/^[A-Z0-9-]+$/),
  name: z.string().trim().min(2).max(120),
  type: z.enum(responseResourceTypes),
  quantity: z.number().int().min(1).max(100000).default(1),
  location: z.string().trim().max(160).optional().default(""),
  notes: z.string().trim().max(500).optional().default(""),
}).strict();
const resourceUpdate = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  type: z.enum(responseResourceTypes).optional(),
  status: z.enum(responseResourceStatuses).optional(),
  quantity: z.number().int().min(1).max(100000).optional(),
  location: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(500).optional(),
  assignedTeamId: z.string().nullable().optional(),
}).strict().refine(v => Object.keys(v).length > 0, "Provide at least one field to update.");

const validateMembers = async (ids: string[], organizationId: string) => {
  if (ids.some(id => !isValidObjectId(id))) throw new HttpError(400, "INVALID_MEMBER_ID", "One or more membership identifiers are invalid.");
  const unique = [...new Set(ids)];
  const count = await Membership.countDocuments({ _id: { $in: unique }, organizationId, status: "active" });
  if (count !== unique.length) throw new HttpError(400, "INVALID_TEAM_MEMBERS", "Every response-team member must be an active membership in this organization.");
  return unique;
};

coordinationRouter.get("/teams", requirePermission("resources:read"), asyncHandler(async (req, res) => {
  const items = await ResponseTeam.find({ organizationId: req.auth!.organizationId }).sort({ updatedAt: -1 }).limit(100)
    .populate({ path: "memberIds", select: "role userId", populate: { path: "userId", select: "name email" } }).lean();
  res.json({ data: { items } });
}));
coordinationRouter.post("/teams", requirePermission("resources:write"), asyncHandler(async (req, res) => {
  const parsed = teamCreate.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Response team details are invalid.");
  const memberIds = await validateMembers(parsed.data.memberIds, req.auth!.organizationId);
  try {
    const team = await ResponseTeam.create({ ...parsed.data, memberIds, organizationId: req.auth!.organizationId });
    res.status(201).json({ data: { team } });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) throw new HttpError(409, "TEAM_CODE_TAKEN", "That team code is already used in this organization.");
    throw error;
  }
}));
coordinationRouter.patch("/teams/:teamId", requirePermission("resources:write"), asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.teamId)) throw new HttpError(400, "INVALID_TEAM_ID", "The team identifier is invalid.");
  const parsed = teamUpdate.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Response team update is invalid.");
  const update: Record<string, unknown> = { ...parsed.data };
  if (parsed.data.memberIds) update.memberIds = await validateMembers(parsed.data.memberIds, req.auth!.organizationId);
  const team = await ResponseTeam.findOneAndUpdate({ _id: req.params.teamId, organizationId: req.auth!.organizationId }, { $set: update }, { new: true, runValidators: true });
  if (!team) throw new HttpError(404, "TEAM_NOT_FOUND", "The response team was not found in this organization.");
  res.json({ data: { team } });
}));

coordinationRouter.get("/resources", requirePermission("resources:read"), asyncHandler(async (req, res) => {
  const items = await ResponseResource.find({ organizationId: req.auth!.organizationId }).sort({ updatedAt: -1 }).limit(100)
    .populate({ path: "assignedTeamId", select: "code name status" }).lean();
  res.json({ data: { items } });
}));
coordinationRouter.post("/resources", requirePermission("resources:write"), asyncHandler(async (req, res) => {
  const parsed = resourceCreate.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Resource details are invalid.");
  try {
    const resource = await ResponseResource.create({ ...parsed.data, organizationId: req.auth!.organizationId });
    res.status(201).json({ data: { resource } });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) throw new HttpError(409, "ASSET_CODE_TAKEN", "That resource code is already used in this organization.");
    throw error;
  }
}));
coordinationRouter.patch("/resources/:resourceId", requirePermission("resources:write"), asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.resourceId)) throw new HttpError(400, "INVALID_RESOURCE_ID", "The resource identifier is invalid.");
  const parsed = resourceUpdate.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Resource update is invalid.");
  const update: Record<string, unknown> = { ...parsed.data };
  if (parsed.data.assignedTeamId !== undefined && parsed.data.assignedTeamId !== null) {
    if (!isValidObjectId(parsed.data.assignedTeamId)) throw new HttpError(400, "INVALID_TEAM_ID", "The assigned team identifier is invalid.");
    const team = await ResponseTeam.findOne({ _id: parsed.data.assignedTeamId, organizationId: req.auth!.organizationId, status: { $ne: "unavailable" } }).select("_id");
    if (!team) throw new HttpError(404, "TEAM_NOT_FOUND", "An available response team in this organization is required.");
  }
  const resource = await ResponseResource.findOneAndUpdate({ _id: req.params.resourceId, organizationId: req.auth!.organizationId }, { $set: update }, { new: true, runValidators: true });
  if (!resource) throw new HttpError(404, "RESOURCE_NOT_FOUND", "The resource was not found in this organization.");
  res.json({ data: { resource } });
}));
