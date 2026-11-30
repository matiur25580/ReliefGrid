import { randomUUID } from "node:crypto";
import { Router } from "express";
import { isValidObjectId, Types } from "mongoose";
import { z } from "zod";
import { authenticate } from "../middleware/authenticate.js";
import { AidRequest, aidCategories, aidPriorities, aidStatuses, type AidStatus } from "../models/AidRequest.js";
import { Incident } from "../models/Incident.js";
import { InventoryItem } from "../models/InventoryItem.js";
import { Warehouse } from "../models/Warehouse.js";
import { requirePermission } from "../security/permissions.js";
import { calculateAidStatus, calculateRemainingQuantity, canTransitionAidRequest } from "../services/aid-workflow.js";
import { asyncHandler, HttpError } from "../utils/http.js";
import { publishOrganizationNotification } from "../services/notifications.js";

export const aidRouter = Router();
aidRouter.use(authenticate);

const lineSchema = z.object({
  itemName: z.string().trim().min(2).max(120),
  category: z.enum(aidCategories),
  quantity: z.number().int().min(1).max(1000000),
  unit: z.string().trim().toLowerCase().min(1).max(24),
  inventoryItemId: z.string().optional(),
}).strict();

const createSchema = z.object({
  title: z.string().trim().min(4).max(160),
  description: z.string().trim().max(2000).default(""),
  incidentId: z.string().optional(),
  location: z.object({ area: z.string().trim().min(2).max(160), address: z.string().trim().max(240).default("") }).strict(),
  priority: z.enum(aidPriorities).default("normal"),
  lines: z.array(lineSchema).min(1).max(30),
}).strict();

const querySchema = z.object({
  search: z.string().trim().max(80).optional(),
  status: z.enum(aidStatuses).optional(),
  priority: z.enum(aidPriorities).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const ensureId = (id: string | undefined, label: string) => {
  if (!id || !isValidObjectId(id)) throw new HttpError(400, "INVALID_IDENTIFIER", `The ${label} identifier is invalid.`);
};

const remainingForLine = (request: { lines: Array<{ _id: Types.ObjectId; quantity: number; itemName: string; category: typeof aidCategories[number]; unit: string; inventoryItemId?: Types.ObjectId | null }>; distributions: Array<{ lineId: Types.ObjectId; quantity: number }> }, lineId: string) => {
  const line = request.lines.find(item => String(item._id) === lineId);
  if (!line) throw new HttpError(404, "AID_LINE_NOT_FOUND", "The requested aid line was not found.");
  const distributed = request.distributions.filter(item => String(item.lineId) === lineId).reduce((sum, item) => sum + item.quantity, 0);
  const remaining = calculateRemainingQuantity(line.quantity, distributed);
  if (remaining === null) throw new HttpError(409, "AID_QUANTITY_INCONSISTENT", "The recorded distribution exceeds the requested quantity.");
  return { line, remaining, distributed };
};

aidRouter.get("/", requirePermission("aid:read"), asyncHandler(async (req, res) => {
  const parsed = querySchema.safeParse(req.query);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", "Aid request filters are invalid.");
  const { search, status, priority, page, limit } = parsed.data;
  const filter: Record<string, unknown> = { organizationId: req.auth!.organizationId };
  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [{ requestNumber: { $regex: escaped, $options: "i" } }, { title: { $regex: escaped, $options: "i" } }, { "location.area": { $regex: escaped, $options: "i" } }];
  }
  const [items, total] = await Promise.all([
    AidRequest.find(filter).sort({ createdAt: -1, _id: 1 }).skip((page - 1) * limit).limit(limit)
      .populate({ path: "distributions.warehouseId", select: "code name" })
      .populate({ path: "distributions.inventoryItemId", select: "sku name" }).lean(),
    AidRequest.countDocuments(filter),
  ]);
  const summary = await AidRequest.aggregate([
    { $match: { organizationId: new Types.ObjectId(req.auth!.organizationId) } },
    { $group: { _id: null, total: { $sum: 1 }, awaitingReview: { $sum: { $cond: [{ $in: ["$status", ["submitted", "under_review"]] }, 1, 0] } }, approved: { $sum: { $cond: [{ $in: ["$status", ["approved", "partially_fulfilled"]] }, 1, 0] } }, fulfilled: { $sum: { $cond: [{ $eq: ["$status", "fulfilled"] }, 1, 0] } } } },
  ]);
  res.json({ data: { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) }, summary: summary[0] ?? { total: 0, awaitingReview: 0, approved: 0, fulfilled: 0 } } });
}));

aidRouter.post("/", requirePermission("aid:write"), asyncHandler(async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Aid request details are invalid.");
  const organizationId = req.auth!.organizationId;
  if (parsed.data.incidentId) {
    ensureId(parsed.data.incidentId, "incident");
    const incident = await Incident.exists({ _id: parsed.data.incidentId, organizationId });
    if (!incident) throw new HttpError(404, "INCIDENT_NOT_FOUND", "The linked incident was not found in this organization.");
  }
  for (const line of parsed.data.lines) {
    if (line.inventoryItemId) {
      ensureId(line.inventoryItemId, "inventory item");
      const item = await InventoryItem.exists({ _id: line.inventoryItemId, organizationId });
      if (!item) throw new HttpError(404, "INVENTORY_ITEM_NOT_FOUND", "A linked inventory item was not found in this organization.");
    }
  }
  const now = new Date();
  const request = await AidRequest.create({
    ...parsed.data,
    organizationId,
    incidentId: parsed.data.incidentId ?? null,
    requestNumber: "AID-" + now.toISOString().slice(0, 10).replace(/-/g, "") + "-" + randomUUID().slice(0, 8).toUpperCase(),
    status: "submitted",
    requestedByMembershipId: req.auth!.membershipId,
    history: [{ eventId: randomUUID(), fromStatus: null, toStatus: "submitted", note: "Aid request submitted", actorMembershipId: req.auth!.membershipId, occurredAt: now }],
  });
  await publishOrganizationNotification({ organizationId, actorMembershipId: req.auth!.membershipId, type: "aid_request_submitted", category: "aid", title: "New aid request submitted", message: request.requestNumber + " · " + request.title + " · " + request.priority, resourceType: "aid_request", resourceId: String(request._id) });
  res.status(201).json({ data: { request } });
}));

aidRouter.get("/:requestId", requirePermission("aid:read"), asyncHandler(async (req, res) => {
  ensureId(req.params.requestId, "aid request");
  const request = await AidRequest.findOne({ _id: req.params.requestId, organizationId: req.auth!.organizationId })
    .populate({ path: "requestedByMembershipId", select: "role userId", populate: { path: "userId", select: "name email" } })
    .populate({ path: "reviewedByMembershipId", select: "role userId", populate: { path: "userId", select: "name email" } })
    .populate({ path: "distributions.warehouseId", select: "code name" })
    .populate({ path: "distributions.inventoryItemId", select: "sku name" });
  if (!request) throw new HttpError(404, "AID_REQUEST_NOT_FOUND", "The aid request was not found in this organization.");
  res.json({ data: { request } });
}));

aidRouter.post("/:requestId/transitions", requirePermission("aid:write"), asyncHandler(async (req, res) => {
  ensureId(req.params.requestId, "aid request");
  const parsed = z.object({ toStatus: z.enum(["under_review", "approved", "rejected", "cancelled"]), note: z.string().trim().max(500).default("") }).strict().safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", "The requested aid status transition is invalid.");
  const toStatus = parsed.data.toStatus as AidStatus;
  if (toStatus === "approved" || toStatus === "rejected") {
    if (!["owner", "admin", "dispatcher"].includes(req.auth!.role)) throw new HttpError(403, "FORBIDDEN", "Only an owner, administrator or dispatcher can approve or reject aid requests.");
  }
  const current = await AidRequest.findOne({ _id: req.params.requestId, organizationId: req.auth!.organizationId }).select("status __v");
  if (!current) throw new HttpError(404, "AID_REQUEST_NOT_FOUND", "The aid request was not found in this organization.");
  const fromStatus = current.status as AidStatus;
  if (!canTransitionAidRequest(fromStatus, toStatus)) throw new HttpError(409, "INVALID_AID_TRANSITION", `Cannot move an aid request from ${fromStatus} to ${toStatus}.`);
  const now = new Date();
  const set: Record<string, unknown> = { status: toStatus };
  if (toStatus === "approved" || toStatus === "rejected") { set.reviewedByMembershipId = req.auth!.membershipId; set.reviewedAt = now; }
  const updated = await AidRequest.findOneAndUpdate(
    { _id: req.params.requestId, organizationId: req.auth!.organizationId, status: fromStatus, __v: current.get("__v") },
    { $set: set, $inc: { __v: 1 }, $push: { history: { eventId: randomUUID(), fromStatus, toStatus, note: parsed.data.note, actorMembershipId: req.auth!.membershipId, occurredAt: now } } },
    { new: true, runValidators: true },
  );
  if (!updated) throw new HttpError(409, "AID_REQUEST_CHANGED", "The aid request changed while this transition was being applied. Reload and try again.");
  await publishOrganizationNotification({ organizationId: req.auth!.organizationId, actorMembershipId: req.auth!.membershipId, type: "aid_request_reviewed", category: "aid", title: "Aid request status updated", message: updated.requestNumber + " · " + fromStatus.replace(/_/g, " ") + " → " + toStatus.replace(/_/g, " "), resourceType: "aid_request", resourceId: String(updated._id) });
  res.json({ data: { request: updated } });
}));

aidRouter.post("/:requestId/distributions", requirePermission("aid:distribute"), asyncHandler(async (req, res) => {
  ensureId(req.params.requestId, "aid request");
  const parsed = z.object({
    lineId: z.string(),
    quantity: z.number().int().min(1).max(1000000),
    warehouseId: z.string(),
    inventoryItemId: z.string(),
    inventoryMovementReference: z.string().trim().min(3).max(80),
    notes: z.string().trim().max(300).default(""),
  }).strict().safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Distribution details are invalid.");
  ensureId(parsed.data.lineId, "aid line");
  ensureId(parsed.data.warehouseId, "warehouse");
  ensureId(parsed.data.inventoryItemId, "inventory item");
  const organizationId = req.auth!.organizationId;
  const [warehouse, inventoryItem] = await Promise.all([
    Warehouse.findOne({ _id: parsed.data.warehouseId, organizationId, active: true }).select("_id"),
    InventoryItem.findOne({ _id: parsed.data.inventoryItemId, organizationId }).select("sku name category movements"),
  ]);
  if (!warehouse) throw new HttpError(404, "WAREHOUSE_NOT_FOUND", "An active warehouse in this organization is required.");
  if (!inventoryItem) throw new HttpError(404, "INVENTORY_ITEM_NOT_FOUND", "The inventory item was not found in this organization.");
  const movement = inventoryItem.movements.find(item =>
    item.type === "issue" &&
    String(item.fromWarehouseId) === parsed.data.warehouseId &&
    item.reference === parsed.data.inventoryMovementReference &&
    item.quantity === parsed.data.quantity
  );
  if (!movement) throw new HttpError(409, "INVENTORY_ISSUE_NOT_FOUND", "Record a matching stock issue in Inventory first, using this warehouse, item, quantity and movement reference.");
  const alreadyClaimed = await AidRequest.exists({ organizationId, "distributions.inventoryMovementReference": parsed.data.inventoryMovementReference });
  if (alreadyClaimed) throw new HttpError(409, "INVENTORY_MOVEMENT_ALREADY_LINKED", "This inventory movement reference has already been linked to an aid distribution.");
  const current = await AidRequest.findOne({ _id: req.params.requestId, organizationId });
  if (!current) throw new HttpError(404, "AID_REQUEST_NOT_FOUND", "The aid request was not found in this organization.");
  if (current.status !== "approved" && current.status !== "partially_fulfilled") throw new HttpError(409, "AID_NOT_APPROVED", "Only approved aid requests can receive distribution records.");
  const { line, remaining } = remainingForLine(current, parsed.data.lineId);
  if (parsed.data.quantity > remaining) throw new HttpError(409, "AID_QUANTITY_EXCEEDED", "The distribution quantity exceeds the remaining requested quantity.");
  if (line.inventoryItemId && String(line.inventoryItemId) !== parsed.data.inventoryItemId) throw new HttpError(409, "AID_ITEM_MISMATCH", "The distribution inventory item does not match the requested line.");
  if (inventoryItem.category !== line.category || inventoryItem.name.trim().toLowerCase() !== line.itemName.trim().toLowerCase()) throw new HttpError(409, "AID_ITEM_MISMATCH", "The selected inventory SKU name and category must match the requested aid line.");
  const now = new Date();
  const event = {
    eventId: randomUUID(),
    lineId: line._id,
    quantity: parsed.data.quantity,
    warehouseId: warehouse._id,
    inventoryItemId: inventoryItem._id,
    inventoryMovementReference: parsed.data.inventoryMovementReference,
    notes: parsed.data.notes,
    actorMembershipId: new Types.ObjectId(req.auth!.membershipId),
    occurredAt: now,
  };
  const projected = current.distributions.map(item => ({ lineId: String(item.lineId), quantity: item.quantity }));
  projected.push({ lineId: parsed.data.lineId, quantity: parsed.data.quantity });
  const totals = current.lines.map(item => ({
    quantity: item.quantity,
    distributed: projected.filter(distribution => distribution.lineId === String(item._id)).reduce((sum, distribution) => sum + distribution.quantity, 0),
  }));
  const nextStatus = calculateAidStatus(totals);
  let updated;
  try {
    updated = await AidRequest.findOneAndUpdate(
      { _id: current._id, organizationId, __v: current.get("__v"), status: current.status },
      {
        $push: {
          distributions: event,
          history: { eventId: randomUUID(), fromStatus: current.status, toStatus: nextStatus, note: "Distribution recorded: " + parsed.data.quantity + " " + line.unit, actorMembershipId: req.auth!.membershipId, occurredAt: now },
        },
        $set: { status: nextStatus },
        $inc: { __v: 1 },
      },
      { new: true, runValidators: true },
    );
  } catch (error) {
    if ((error as { code?: number }).code === 11000) throw new HttpError(409, "INVENTORY_MOVEMENT_ALREADY_LINKED", "This inventory movement reference has already been claimed by another aid request.");
    throw error;
  }
  if (!updated) throw new HttpError(409, "AID_REQUEST_CHANGED", "The request changed while this distribution was being recorded. Refresh and retry.");
  await publishOrganizationNotification({ organizationId, actorMembershipId: req.auth!.membershipId, type: "aid_distribution_recorded", category: "aid", title: "Aid distribution recorded", message: updated.requestNumber + " · " + parsed.data.quantity + " " + line.unit + " · " + updated.status.replace(/_/g, " "), resourceType: "aid_request", resourceId: String(updated._id) });
  res.status(201).json({ data: { request: updated, distribution: event } });
}));

export default aidRouter;
