import { Schema, model } from "mongoose";

export const shelterTypes = ["community", "school", "healthcare", "temporary", "other"] as const;
export const shelterStatuses = ["open", "full", "closed", "maintenance"] as const;

const occupancyEventSchema = new Schema({
  eventId: { type: String, required: true, immutable: true },
  delta: { type: Number, required: true, immutable: true },
  reason: { type: String, trim: true, maxlength: 240, default: "", immutable: true },
  actorMembershipId: { type: Schema.Types.ObjectId, ref: "Membership", required: true, immutable: true },
  occurredAt: { type: Date, required: true, immutable: true },
}, { _id: true });

const shelterSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, immutable: true, index: true },
  code: { type: String, required: true, trim: true, uppercase: true, minlength: 3, maxlength: 24, immutable: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 140 },
  type: { type: String, enum: shelterTypes, required: true },
  area: { type: String, required: true, trim: true, maxlength: 160 },
  address: { type: String, trim: true, maxlength: 240, default: "" },
  latitude: { type: Number, min: -90, max: 90 },
  longitude: { type: Number, min: -180, max: 180 },
  capacity: { type: Number, required: true, min: 1, max: 100000 },
  occupied: { type: Number, required: true, min: 0, default: 0 },
  status: { type: String, enum: shelterStatuses, required: true, default: "open" },
  notes: { type: String, trim: true, maxlength: 500, default: "" },
  occupancyEvents: { type: [occupancyEventSchema], default: [] },
}, { timestamps: true, optimisticConcurrency: true });

shelterSchema.index({ organizationId: 1, code: 1 }, { unique: true });
shelterSchema.index({ organizationId: 1, status: 1, type: 1, updatedAt: -1 });
export const Shelter = model("Shelter", shelterSchema);
