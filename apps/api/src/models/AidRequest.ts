import { Schema, model } from "mongoose";

export const aidCategories = ["food", "water", "medical", "shelter", "hygiene", "clothing", "other"] as const;
export const aidPriorities = ["low", "normal", "high", "urgent"] as const;
export const aidStatuses = ["submitted", "under_review", "approved", "rejected", "partially_fulfilled", "fulfilled", "cancelled"] as const;
export type AidStatus = typeof aidStatuses[number];

const requestLineSchema = new Schema({
  itemName: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  category: { type: String, enum: aidCategories, required: true },
  quantity: { type: Number, required: true, min: 1, max: 1000000 },
  unit: { type: String, required: true, trim: true, lowercase: true, maxlength: 24 },
  inventoryItemId: { type: Schema.Types.ObjectId, ref: "InventoryItem", default: null },
}, { _id: true });

const distributionSchema = new Schema({
  eventId: { type: String, required: true, immutable: true },
  lineId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  quantity: { type: Number, required: true, min: 1, immutable: true },
  warehouseId: { type: Schema.Types.ObjectId, ref: "Warehouse", required: true, immutable: true },
  inventoryItemId: { type: Schema.Types.ObjectId, ref: "InventoryItem", default: null, immutable: true },
  inventoryMovementReference: { type: String, required: true, trim: true, maxlength: 80, immutable: true },
  notes: { type: String, trim: true, maxlength: 300, default: "", immutable: true },
  actorMembershipId: { type: Schema.Types.ObjectId, ref: "Membership", required: true, immutable: true },
  occurredAt: { type: Date, required: true, immutable: true },
}, { _id: false });

const historySchema = new Schema({
  eventId: { type: String, required: true, immutable: true },
  fromStatus: { type: String, enum: aidStatuses, default: null, immutable: true },
  toStatus: { type: String, enum: aidStatuses, required: true, immutable: true },
  note: { type: String, trim: true, maxlength: 500, default: "", immutable: true },
  actorMembershipId: { type: Schema.Types.ObjectId, ref: "Membership", required: true, immutable: true },
  occurredAt: { type: Date, required: true, immutable: true },
}, { _id: false });

const aidRequestSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, immutable: true, index: true },
  requestNumber: { type: String, required: true, immutable: true },
  title: { type: String, required: true, trim: true, minlength: 4, maxlength: 160 },
  description: { type: String, trim: true, maxlength: 2000, default: "" },
  incidentId: { type: Schema.Types.ObjectId, ref: "Incident", default: null },
  location: {
    area: { type: String, required: true, trim: true, maxlength: 160 },
    address: { type: String, trim: true, maxlength: 240, default: "" },
  },
  priority: { type: String, enum: aidPriorities, required: true, default: "normal", index: true },
  status: { type: String, enum: aidStatuses, required: true, default: "submitted", index: true },
  lines: { type: [requestLineSchema], required: true, validate: (v: unknown[]) => v.length > 0 && v.length <= 30 },
  distributions: { type: [distributionSchema], default: [] },
  history: { type: [historySchema], default: [] },
  requestedByMembershipId: { type: Schema.Types.ObjectId, ref: "Membership", required: true, immutable: true },
  reviewedByMembershipId: { type: Schema.Types.ObjectId, ref: "Membership", default: null },
  reviewedAt: { type: Date, default: null },
}, { timestamps: true, optimisticConcurrency: true });

aidRequestSchema.index({ organizationId: 1, requestNumber: 1 }, { unique: true });
aidRequestSchema.index({ organizationId: 1, status: 1, priority: 1, createdAt: -1 });
aidRequestSchema.index({ organizationId: 1, "location.area": 1, createdAt: -1 });
aidRequestSchema.index({ organizationId: 1, "distributions.inventoryMovementReference": 1 }, { unique: true, partialFilterExpression: { "distributions.0": { $exists: true } } });
export const AidRequest = model("AidRequest", aidRequestSchema);
