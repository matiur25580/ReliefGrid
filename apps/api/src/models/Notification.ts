import { Schema, model } from "mongoose";

export const notificationTypes = [
  "incident_created",
  "incident_status_changed",
  "incident_assigned",
  "aid_request_submitted",
  "aid_request_reviewed",
  "aid_distribution_recorded",
] as const;
export type NotificationType = typeof notificationTypes[number];
export type NotificationCategory = "incidents" | "aid";

const notificationSchema = new Schema({
  eventId: { type: String, required: true, immutable: true },
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, immutable: true },
  recipientMembershipId: { type: Schema.Types.ObjectId, ref: "Membership", required: true, immutable: true },
  actorMembershipId: { type: Schema.Types.ObjectId, ref: "Membership", required: true, immutable: true },
  type: { type: String, enum: notificationTypes, required: true, immutable: true },
  category: { type: String, enum: ["incidents", "aid"], required: true, immutable: true },
  title: { type: String, required: true, trim: true, maxlength: 120, immutable: true },
  message: { type: String, required: true, trim: true, maxlength: 240, immutable: true },
  resourceType: { type: String, enum: ["incident", "aid_request"], required: true, immutable: true },
  resourceId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  readAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now, immutable: true },
}, { versionKey: false });

notificationSchema.index({ organizationId: 1, recipientMembershipId: 1, createdAt: -1 });
notificationSchema.index({ recipientMembershipId: 1, eventId: 1 }, { unique: true });
export const Notification = model("Notification", notificationSchema);
