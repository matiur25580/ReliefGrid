import { Schema, model } from "mongoose";

export const incidentCategories = ["weather", "flood", "fire", "medical", "infrastructure", "security", "other"] as const;
export type IncidentCategory = typeof incidentCategories[number];
export const incidentSeverities = ["low", "moderate", "high", "critical"] as const;
export type IncidentSeverity = typeof incidentSeverities[number];
export const incidentStatuses = ["reported", "triaged", "assigned", "in_progress", "resolved", "closed", "cancelled"] as const;
export type IncidentStatus = typeof incidentStatuses[number];

const locationSchema = new Schema({
  area: { type: String, required: true, trim: true, maxlength: 160 },
  address: { type: String, trim: true, maxlength: 240 },
  latitude: { type: Number, min: -90, max: 90 },
  longitude: { type: Number, min: -180, max: 180 },
}, { _id: false });

const historySchema = new Schema({
  eventId: { type: String, required: true, immutable: true },
  eventType: { type: String, enum: ["created", "details_updated", "status_changed", "assigned", "unassigned"], required: true, immutable: true },
  actorId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  summary: { type: String, required: true, maxlength: 500, immutable: true },
  fromStatus: { type: String, enum: incidentStatuses, immutable: true },
  toStatus: { type: String, enum: incidentStatuses, immutable: true },
  fromAssigneeId: { type: Schema.Types.ObjectId, ref: "Membership", immutable: true },
  toAssigneeId: { type: Schema.Types.ObjectId, ref: "Membership", immutable: true },
  createdAt: { type: Date, required: true, immutable: true },
}, { _id: false });

const incidentSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, immutable: true, index: true },
  incidentNumber: { type: String, required: true, immutable: true },
  title: { type: String, required: true, trim: true, minlength: 4, maxlength: 160 },
  description: { type: String, trim: true, maxlength: 4000, default: "" },
  category: { type: String, enum: incidentCategories, required: true, index: true },
  severity: { type: String, enum: incidentSeverities, required: true, index: true },
  status: { type: String, enum: incidentStatuses, required: true, default: "reported", index: true },
  location: { type: locationSchema, required: true },
  reportedBy: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  assignedMembershipId: { type: Schema.Types.ObjectId, ref: "Membership", default: null, index: true },
  reportedAt: { type: Date, required: true, default: Date.now, immutable: true },
  resolvedAt: { type: Date, default: null },
  closedAt: { type: Date, default: null },
  history: { type: [historySchema], default: [] },
}, { timestamps: true, optimisticConcurrency: true });

incidentSchema.index({ organizationId: 1, incidentNumber: 1 }, { unique: true });
incidentSchema.index({ organizationId: 1, createdAt: -1 });
incidentSchema.index({ organizationId: 1, status: 1, severity: 1, createdAt: -1 });
incidentSchema.index({ organizationId: 1, category: 1, createdAt: -1 });

export const Incident = model("Incident", incidentSchema);
