import { Router } from "express";
import { isValidObjectId } from "mongoose";
import { z } from "zod";
import { authenticate } from "../middleware/authenticate.js";
import { Membership } from "../models/Membership.js";
import { Notification } from "../models/Notification.js";
import { requirePermission } from "../security/permissions.js";
import { asyncHandler, HttpError } from "../utils/http.js";

export const notificationsRouter = Router();
notificationsRouter.use(authenticate);

const preferencesSchema = z.object({
  inApp: z.boolean(),
  incidents: z.boolean(),
  aid: z.boolean(),
}).strict();

notificationsRouter.get("/preferences", requirePermission("notifications:read"), asyncHandler(async (req, res) => {
  const membership = await Membership.findOne({ _id: req.auth!.membershipId, organizationId: req.auth!.organizationId, status: "active" }).select("notificationPreferences").lean();
  if (!membership) throw new HttpError(404, "MEMBERSHIP_NOT_FOUND", "The active organization membership was not found.");
  const preferences = (membership.notificationPreferences as { inApp?: boolean; incidents?: boolean; aid?: boolean } | undefined) ?? {};
  res.json({ data: { preferences: { inApp: preferences.inApp !== false, incidents: preferences.incidents !== false, aid: preferences.aid !== false } } });
}));

notificationsRouter.patch("/preferences", requirePermission("notifications:manage"), asyncHandler(async (req, res) => {
  const parsed = preferencesSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", "Notification preferences are invalid.");
  const membership = await Membership.findOneAndUpdate(
    { _id: req.auth!.membershipId, organizationId: req.auth!.organizationId, status: "active" },
    { $set: { notificationPreferences: parsed.data } },
    { new: true, runValidators: true },
  ).select("notificationPreferences");
  if (!membership) throw new HttpError(404, "MEMBERSHIP_NOT_FOUND", "The active organization membership was not found.");
  res.json({ data: { preferences: membership.notificationPreferences } });
}));

notificationsRouter.get("/", requirePermission("notifications:read"), asyncHandler(async (req, res) => {
  const parsed = z.object({ limit: z.coerce.number().int().min(1).max(50).default(20), unreadOnly: z.enum(["true", "false"]).default("false") }).safeParse(req.query);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", "Notification filters are invalid.");
  const filter: Record<string, unknown> = { organizationId: req.auth!.organizationId, recipientMembershipId: req.auth!.membershipId };
  if (parsed.data.unreadOnly === "true") filter.readAt = null;
  const [items, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1, _id: -1 }).limit(parsed.data.limit)
      .populate({ path: "actorMembershipId", select: "userId", populate: { path: "userId", select: "name" } }).lean(),
    Notification.countDocuments({ organizationId: req.auth!.organizationId, recipientMembershipId: req.auth!.membershipId, readAt: null }),
  ]);
  res.json({ data: { items, unreadCount } });
}));

notificationsRouter.patch("/:notificationId/read", requirePermission("notifications:manage"), asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.notificationId)) throw new HttpError(400, "INVALID_NOTIFICATION_ID", "The notification identifier is invalid.");
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.notificationId, organizationId: req.auth!.organizationId, recipientMembershipId: req.auth!.membershipId },
    { $set: { readAt: new Date() } },
    { new: true },
  );
  if (!notification) throw new HttpError(404, "NOTIFICATION_NOT_FOUND", "The notification was not found in this workspace.");
  res.json({ data: { notification } });
}));

notificationsRouter.post("/read-all", requirePermission("notifications:manage"), asyncHandler(async (req, res) => {
  const result = await Notification.updateMany(
    { organizationId: req.auth!.organizationId, recipientMembershipId: req.auth!.membershipId, readAt: null },
    { $set: { readAt: new Date() } },
  );
  res.json({ data: { updated: result.modifiedCount } });
}));
