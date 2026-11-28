import { randomUUID } from "node:crypto";
import { Router } from "express";
import { isValidObjectId } from "mongoose";
import { z } from "zod";

import { authenticate } from "../middleware/authenticate.js";
import { Incident, incidentCategories, incidentSeverities, incidentStatuses, type IncidentStatus } from "../models/Incident.js";
import { OfflineSubmission } from "../models/OfflineSubmission.js";
import { fingerprintSubmission, isValidIdempotencyKey } from "../services/submission-idempotency.js";
import { Membership } from "../models/Membership.js";
import { requirePermission } from "../security/permissions.js";
import { assertAssignmentAllowed, assertAssignmentBeforeDispatch, assertIncidentTransition } from "../services/incident-lifecycle.js";
import { asyncHandler, HttpError } from "../utils/http.js";
import { publishOrganizationNotification } from "../services/notifications.js";

export const incidentsRouter = Router();
incidentsRouter.use(authenticate);

const locationSchema = z.object({
  area: z.string().trim().min(2).max(160),
  address: z.string().trim().max(240).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
}).strict().refine((value) => (value.latitude === undefined) === (value.longitude === undefined), "Latitude and longitude must be supplied together.");

const createSchema = z.object({
  title: z.string().trim().min(4).max(160),
  description: z.string().trim().max(4000).optional().default(""),
  category: z.enum(incidentCategories),
  severity: z.enum(incidentSeverities),
  location: locationSchema,
}).strict();

const updateSchema = z.object({
  title: z.string().trim().min(4).max(160).optional(),
  description: z.string().trim().max(4000).optional(),
  category: z.enum(incidentCategories).optional(),
  severity: z.enum(incidentSeverities).optional(),
  location: locationSchema.optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Provide at least one incident field to update.");

const querySchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(incidentStatuses).optional(),
  severity: z.enum(incidentSeverities).optional(),
  category: z.enum(incidentCategories).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const incidentId = (value: string | undefined) => {
  if (!value || !isValidObjectId(value)) throw new HttpError(400, "INVALID_INCIDENT_ID", "The incident identifier is invalid.");
};

const historyEvent = (actorId: string, eventType: string, summary: string, extra: Record<string, unknown> = {}) => ({
  eventId: randomUUID(),
  eventType,
  actorId,
  summary,
  createdAt: new Date(),
  ...extra,
});

incidentsRouter.get("/", requirePermission("incidents:read"), asyncHandler(async (req, res) => {
  const parsed = querySchema.safeParse(req.query);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", "Incident filters are invalid.");
  const { search, status, severity, category, page, limit } = parsed.data;
  const filter: Record<string, unknown> = { organizationId: req.auth!.organizationId };
  if (status) filter.status = status;
  if (severity) filter.severity = severity;
  if (category) filter.category = category;
  if (search) {
    const escaped = search.replace(/[.*+?^$()|[\]\\]/g, "\\$&");
    filter.$or = [
      { incidentNumber: { $regex: escaped, $options: "i" } },
      { title: { $regex: escaped, $options: "i" } },
      { "location.area": { $regex: escaped, $options: "i" } },
    ];
  }
  const [total, items] = await Promise.all([
    Incident.countDocuments(filter),
    Incident.find(filter).sort({ createdAt: -1, _id: 1 }).skip((page - 1) * limit).limit(limit)
      .populate({ path: "assignedMembershipId", select: "role userId", populate: { path: "userId", select: "name email" } })
      .populate({ path: "reportedBy", select: "name email" }).lean(),
  ]);
  res.json({ data: { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } } });
}));

incidentsRouter.post("/", requirePermission("incidents:write"), asyncHandler(async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Incident details are invalid.");

  const organizationId = req.auth!.organizationId;
  const idempotencyKey = req.header("Idempotency-Key");
  let reservation: InstanceType<typeof OfflineSubmission> | null = null;
  if (idempotencyKey !== undefined) {
    if (!isValidIdempotencyKey(idempotencyKey)) throw new HttpError(400, "INVALID_IDEMPOTENCY_KEY", "The Idempotency-Key header must contain 16–128 safe characters.");
    const payloadHash = fingerprintSubmission(parsed.data);
    try {
      reservation = await OfflineSubmission.create({ organizationId, idempotencyKey, payloadHash, status: "processing" });
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
      const existing = await OfflineSubmission.findOne({ organizationId, idempotencyKey });
      if (!existing || existing.payloadHash !== payloadHash) throw new HttpError(409, "IDEMPOTENCY_KEY_REUSED", "This submission key was already used for a different incident payload. Review the local draft before creating a new submission.");
      if (existing.status === "completed" && existing.incidentId) {
        const existingIncident = await Incident.findOne({ _id: existing.incidentId, organizationId });
        if (!existingIncident) throw new HttpError(409, "IDEMPOTENCY_RESULT_UNAVAILABLE", "The original submission exists but its incident record is unavailable. Contact an administrator before retrying.");
        res.status(200).json({ data: { incident: existingIncident }, replayed: true });
        return;
      }
      throw new HttpError(409, "SUBMISSION_IN_PROGRESS", "An earlier request with this key is still being processed. Wait and retry the same draft.");
    }
  }

  let incident;
  try {
    const now = new Date();
    incident = await Incident.create({
      ...parsed.data, organizationId,
      incidentNumber: "RG-" + now.toISOString().slice(0, 10).replace(/-/g, "") + "-" + randomUUID().slice(0, 8).toUpperCase(),
      reportedBy: req.auth!.userId, reportedAt: now, status: "reported",
      history: [historyEvent(req.auth!.userId, "created", "Incident reported")],
    });
    if (reservation) {
      reservation.status = "completed";
      reservation.incidentId = incident._id;
      reservation.completedAt = new Date();
      await reservation.save();
    }
  } catch (error) {
    if (reservation && !incident) await OfflineSubmission.deleteOne({ _id: reservation._id, status: "processing" });
    throw error;
  }
  await publishOrganizationNotification({ organizationId, actorMembershipId: req.auth!.membershipId, type: "incident_created", category: "incidents", title: "New incident reported", message: incident.incidentNumber + " · " + incident.title + " · " + incident.severity, resourceType: "incident", resourceId: String(incident._id) });
  res.status(201).json({ data: { incident } });
}));

incidentsRouter.get("/:incidentId", requirePermission("incidents:read"), asyncHandler(async (req, res) => {
  incidentId(req.params.incidentId);
  const incident = await Incident.findOne({ _id: req.params.incidentId, organizationId: req.auth!.organizationId })
    .populate({ path: "assignedMembershipId", select: "role userId", populate: { path: "userId", select: "name email" } })
    .populate({ path: "reportedBy", select: "name email" })
    .populate({ path: "history.actorId", select: "name email" });
  if (!incident) throw new HttpError(404, "INCIDENT_NOT_FOUND", "The incident could not be found in this organization.");
  res.json({ data: { incident } });
}));

incidentsRouter.patch("/:incidentId", requirePermission("incidents:write"), asyncHandler(async (req, res) => {
  incidentId(req.params.incidentId);
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Incident details are invalid.");
  const incident = await Incident.findOneAndUpdate(
    { _id: req.params.incidentId, organizationId: req.auth!.organizationId },
    { $set: parsed.data, $push: { history: historyEvent(req.auth!.userId, "details_updated", "Incident details updated") } },
    { new: true, runValidators: true },
  );
  if (!incident) throw new HttpError(404, "INCIDENT_NOT_FOUND", "The incident could not be found in this organization.");
  res.json({ data: { incident } });
}));

incidentsRouter.post("/:incidentId/transitions", requirePermission("incidents:write"), asyncHandler(async (req, res) => {
  incidentId(req.params.incidentId);
  const parsed = z.object({ toStatus: z.enum(incidentStatuses), note: z.string().trim().max(500).optional() }).strict().safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", "The requested status transition is invalid.");
  const current = await Incident.findOne({ _id: req.params.incidentId, organizationId: req.auth!.organizationId }).select("status assignedMembershipId");
  if (!current) throw new HttpError(404, "INCIDENT_NOT_FOUND", "The incident could not be found in this organization.");
  const fromStatus = current.status as IncidentStatus;
  assertIncidentTransition(fromStatus, parsed.data.toStatus);
  assertAssignmentBeforeDispatch(parsed.data.toStatus, Boolean(current.assignedMembershipId));
  const now = new Date();
  const summary = parsed.data.note || ("Status changed from " + fromStatus + " to " + parsed.data.toStatus.replace(/_/g, " "));
  const set: Record<string, unknown> = { status: parsed.data.toStatus };
  if (parsed.data.toStatus === "resolved") set.resolvedAt = now;
  if (parsed.data.toStatus === "in_progress" && fromStatus === "resolved") set.resolvedAt = null;
  if (parsed.data.toStatus === "closed") set.closedAt = now;
  const updated = await Incident.findOneAndUpdate(
    { _id: req.params.incidentId, organizationId: req.auth!.organizationId, status: fromStatus, assignedMembershipId: current.assignedMembershipId ?? null },
    { $set: set, $push: { history: historyEvent(req.auth!.userId, "status_changed", summary, { fromStatus, toStatus: parsed.data.toStatus }) } },
    { new: true, runValidators: true },
  );
  if (!updated) throw new HttpError(409, "INCIDENT_CHANGED", "The incident changed while this update was being applied. Reload and try again.");
  await publishOrganizationNotification({ organizationId: req.auth!.organizationId, actorMembershipId: req.auth!.membershipId, type: "incident_status_changed", category: "incidents", title: "Incident status updated", message: updated.incidentNumber + " · " + fromStatus.replace(/_/g, " ") + " → " + updated.status.replace(/_/g, " "), resourceType: "incident", resourceId: String(updated._id) });
  res.json({ data: { incident: updated } });
}));

incidentsRouter.patch("/:incidentId/assignment", requirePermission("incidents:assign"), asyncHandler(async (req, res) => {
  incidentId(req.params.incidentId);
  const parsed = z.object({ membershipId: z.string().nullable() }).strict().safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", "Provide a valid membership identifier or null to unassign.");
  const targetMembershipId = parsed.data.membershipId;
  if (targetMembershipId) {
    if (!isValidObjectId(targetMembershipId)) throw new HttpError(400, "INVALID_MEMBERSHIP_ID", "The membership identifier is invalid.");
    const membership = await Membership.findOne({ _id: targetMembershipId, organizationId: req.auth!.organizationId, status: "active" }).select("_id");
    if (!membership) throw new HttpError(404, "MEMBERSHIP_NOT_FOUND", "The active membership could not be found in this organization.");
  }
  const current = await Incident.findOne({ _id: req.params.incidentId, organizationId: req.auth!.organizationId }).select("status assignedMembershipId");
  if (!current) throw new HttpError(404, "INCIDENT_NOT_FOUND", "The incident could not be found in this organization.");
  assertAssignmentAllowed(current.status as IncidentStatus);
  const fromAssigneeId = current.assignedMembershipId ? String(current.assignedMembershipId) : undefined;
  const eventType = targetMembershipId ? "assigned" : "unassigned";
  const summary = targetMembershipId ? "Incident assigned to an organization member" : "Incident assignment cleared";
  const updated = await Incident.findOneAndUpdate(
    { _id: req.params.incidentId, organizationId: req.auth!.organizationId, status: current.status, assignedMembershipId: current.assignedMembershipId ?? null },
    {
      $set: { assignedMembershipId: targetMembershipId },
      $push: { history: historyEvent(req.auth!.userId, eventType, summary, { fromAssigneeId, toAssigneeId: targetMembershipId ?? undefined }) },
    },
    { new: true, runValidators: true },
  );
  if (!updated) throw new HttpError(409, "INCIDENT_CHANGED", "The incident changed while this update was being applied. Reload and try again.");
  await publishOrganizationNotification({ organizationId: req.auth!.organizationId, actorMembershipId: req.auth!.membershipId, type: "incident_assigned", category: "incidents", title: targetMembershipId ? "Incident assignment changed" : "Incident unassigned", message: updated.incidentNumber + " · " + (targetMembershipId ? "A response owner was assigned" : "The response owner was cleared"), resourceType: "incident", resourceId: String(updated._id) });
  res.json({ data: { incident: updated } });
}));
