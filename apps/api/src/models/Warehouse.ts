import { Schema, model } from "mongoose";

export const warehouseTypes = ["central", "regional", "field", "shelter", "other"] as const;

const warehouseSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, immutable: true, index: true },
  code: { type: String, required: true, trim: true, uppercase: true, minlength: 3, maxlength: 24, immutable: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  type: { type: String, enum: warehouseTypes, required: true, default: "regional" },
  address: { type: String, trim: true, maxlength: 240, default: "" },
  notes: { type: String, trim: true, maxlength: 500, default: "" },
  active: { type: Boolean, default: true, index: true },
}, { timestamps: true });
warehouseSchema.index({ organizationId: 1, code: 1 }, { unique: true });
warehouseSchema.index({ organizationId: 1, active: 1, type: 1 });
export const Warehouse = model("Warehouse", warehouseSchema);
