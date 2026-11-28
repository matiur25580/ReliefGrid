import { randomUUID } from "node:crypto";
import { Router } from "express";
import { isValidObjectId, Types } from "mongoose";
import { z } from "zod";
import { authenticate } from "../middleware/authenticate.js";
import { Shelter, shelterStatuses, shelterTypes } from "../models/Shelter.js";
import { requirePermission } from "../security/permissions.js";
import { calculateOccupancyChange } from "../services/shelter-capacity.js";
import { asyncHandler, HttpError } from "../utils/http.js";

export const sheltersRouter = Router();
sheltersRouter.use(authenticate);

const locationSchema = z.object({
  area: z.string().trim().min(2).max(160),
  address: z.string().trim().max(240).default(""),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
}).strict().refine(v => (v.latitude === undefined) === (v.longitude === undefined), "Latitude and longitude must be supplied together.");

const createSchema = z.object({
  code: z.string().trim().toUpperCase().min(3).max(24).regex(/^[A-Z0-9-]+$/),
  name: z.string().trim().min(2).max(140),
  type: z.enum(shelterTypes),
  location: locationSchema,
  capacity: z.number().int().min(1).max(100000),
  notes: z.string().trim().max(500).default(""),
}).strict();

const updateSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  type: z.enum(shelterTypes).optional(),
  area: z.string().trim().min(2).max(160).optional(),
  address: z.string().trim().max(240).optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  capacity: z.number().int().min(1).max(100000).optional(),
  status: z.enum(shelterStatuses).optional(),
  notes: z.string().trim().max(500).optional(),
}).strict().refine(v => Object.keys(v).length > 0, "Provide at least one shelter field to update.");

const parseId = (id: string | undefined) => {
  if (!id || !isValidObjectId(id)) throw new HttpError(400, "INVALID_SHELTER_ID", "The shelter identifier is invalid.");
};

sheltersRouter.get("/", requirePermission("shelters:read"), asyncHandler(async (req, res) => {
  const query = z.object({
    search: z.string().trim().max(80).optional(),
    status: z.enum(shelterStatuses).optional(),
    type: z.enum(shelterTypes).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  }).safeParse(req.query);
  if (!query.success) throw new HttpError(400, "VALIDATION_ERROR", "Shelter filters are invalid.");
  const { search, status, type, page, limit } = query.data;
  const filter: Record<string, unknown> = { organizationId: req.auth!.organizationId };
  if (status) filter.status = status;
  if (type) filter.type = type;
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [{ code: { $regex: escaped, $options: "i" } }, { name: { $regex: escaped, $options: "i" } }, { area: { $regex: escaped, $options: "i" } }];
  }
  const [items, total] = await Promise.all([
    Shelter.find(filter).sort({ updatedAt: -1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Shelter.countDocuments(filter),
  ]);
  const summary = await Shelter.aggregate([
    { $match: { organizationId: new Types.ObjectId(req.auth!.organizationId) } },
    { $group: { _id: null, shelters: { $sum: 1 }, capacity: { $sum: "$capacity" }, occupied: { $sum: "$occupied" }, open: { $sum: { $cond: [{ $eq: ["$status", "open"] }, 1, 0] } }, full: { $sum: { $cond: [{ $eq: ["$status", "full"] }, 1, 0] } } } },
  ]);
  res.json({ data: { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) }, summary: summary[0] ?? { shelters: 0, capacity: 0, occupied: 0, open: 0, full: 0 } } });
}));

sheltersRouter.post("/", requirePermission("shelters:write"), asyncHandler(async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Shelter details are invalid.");
  const { location, ...details } = parsed.data;
  try {
    const shelter = await Shelter.create({ ...details, ...location, organizationId: req.auth!.organizationId, occupied: 0, status: "open", occupancyEvents: [] });
    res.status(201).json({ data: { shelter } });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) throw new HttpError(409, "SHELTER_CODE_TAKEN", "That shelter code is already registered in this organization.");
    throw error;
  }
}));

sheltersRouter.patch("/:shelterId", requirePermission("shelters:write"), asyncHandler(async (req, res) => {
  parseId(req.params.shelterId);
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Shelter update is invalid.");
  const current = await Shelter.findOne({ _id: req.params.shelterId, organizationId: req.auth!.organizationId }).select("occupied capacity");
  if (!current) throw new HttpError(404, "SHELTER_NOT_FOUND", "The shelter was not found in this organization.");
  if (parsed.data.capacity !== undefined && parsed.data.capacity < current.occupied) {
    throw new HttpError(409, "CAPACITY_BELOW_OCCUPANCY", "Capacity cannot be reduced below the current recorded occupancy.");
  }
  const updated = await Shelter.findOneAndUpdate(
    { _id: req.params.shelterId, organizationId: req.auth!.organizationId, occupied: current.occupied },
    { $set: parsed.data },
    { new: true, runValidators: true },
  );
  if (!updated) throw new HttpError(409, "SHELTER_CHANGED", "The shelter changed while this update was being applied. Reload and try again.");
  res.json({ data: { shelter: updated } });
}));

sheltersRouter.post("/:shelterId/occupancy", requirePermission("shelters:write"), asyncHandler(async (req, res) => {
  parseId(req.params.shelterId);
  const parsed = z.object({ delta: z.number().int().min(-100000).max(100000).refine(v => v !== 0), reason: z.string().trim().max(240).default("") }).strict().safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", "Provide a non-zero whole-person occupancy change and an optional reason.");
  const organizationId = req.auth!.organizationId;
  const current = await Shelter.findOne({ _id: req.params.shelterId, organizationId }).select("occupied capacity status");
  if (!current) throw new HttpError(404, "SHELTER_NOT_FOUND", "The shelter was not found in this organization.");
  const next = calculateOccupancyChange(current.occupied, current.capacity, parsed.data.delta, current.status);
  if (!next) throw new HttpError(409, "OCCUPANCY_LIMIT_REACHED", "The occupancy change is not allowed for the current shelter capacity or status.");
  const event = { eventId: randomUUID(), delta: parsed.data.delta, reason: parsed.data.reason, actorMembershipId: req.auth!.membershipId, occurredAt: new Date() };
  const updated = await Shelter.findOneAndUpdate(
    { _id: req.params.shelterId, organizationId, occupied: current.occupied, status: current.status },
    { $set: { occupied: next.occupied, status: next.status }, $push: { occupancyEvents: event } },
    { new: true, runValidators: true },
  );
  if (!updated) throw new HttpError(409, "SHELTER_CHANGED", "The shelter changed while this update was being applied. Reload and try again.");
  res.status(201).json({ data: { shelter: updated, event } });
}));

sheltersRouter.get("/:shelterId/occupancy-history", requirePermission("shelters:read"), asyncHandler(async (req, res) => {
  parseId(req.params.shelterId);
  const shelter = await Shelter.findOne({ _id: req.params.shelterId, organizationId: req.auth!.organizationId }).select("code name occupancyEvents").lean();
  if (!shelter) throw new HttpError(404, "SHELTER_NOT_FOUND", "The shelter was not found in this organization.");
  res.json({ data: { events: [...shelter.occupancyEvents].reverse() } });
}));
