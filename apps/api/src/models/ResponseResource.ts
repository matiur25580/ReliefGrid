import { Schema, model } from "mongoose";

export const responseResourceTypes = ["vehicle", "medical_kit", "communications", "equipment", "supply", "other"] as const;
export const responseResourceStatuses = ["available", "reserved", "deployed", "maintenance", "retired"] as const;

const responseResourceSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, immutable: true, index: true },
  assetCode: { type: String, required: true, trim: true, uppercase: true, minlength: 3, maxlength: 32, immutable: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  type: { type: String, enum: responseResourceTypes, required: true, index: true },
  status: { type: String, enum: responseResourceStatuses, required: true, default: "available", index: true },
  quantity: { type: Number, required: true, min: 1, max: 100000, default: 1 },
  location: { type: String, trim: true, maxlength: 160, default: "" },
  notes: { type: String, trim: true, maxlength: 500, default: "" },
  assignedTeamId: { type: Schema.Types.ObjectId, ref: "ResponseTeam", default: null },
}, { timestamps: true, optimisticConcurrency: true });
responseResourceSchema.index({ organizationId: 1, assetCode: 1 }, { unique: true });
responseResourceSchema.index({ organizationId: 1, type: 1, status: 1, updatedAt: -1 });
export const ResponseResource = model("ResponseResource", responseResourceSchema);
