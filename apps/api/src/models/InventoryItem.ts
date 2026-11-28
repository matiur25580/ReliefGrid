import { Schema, model } from "mongoose";

export const inventoryCategories = ["food", "water", "medical", "shelter", "hygiene", "fuel", "equipment", "other"] as const;
export const inventoryMovementTypes = ["receipt", "issue", "adjustment", "transfer"] as const;

const movementSchema = new Schema({
  type: { type: String, enum: inventoryMovementTypes, required: true, immutable: true },
  quantity: { type: Number, required: true, immutable: true },
  fromWarehouseId: { type: Schema.Types.ObjectId, ref: "Warehouse", default: null, immutable: true },
  toWarehouseId: { type: Schema.Types.ObjectId, ref: "Warehouse", default: null, immutable: true },
  reference: { type: String, trim: true, maxlength: 80, default: "", immutable: true },
  notes: { type: String, trim: true, maxlength: 500, default: "", immutable: true },
  actorMembershipId: { type: Schema.Types.ObjectId, ref: "Membership", required: true, immutable: true },
  occurredAt: { type: Date, required: true, immutable: true },
}, { _id: true });

const inventoryItemSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, immutable: true, index: true },
  sku: { type: String, required: true, trim: true, uppercase: true, minlength: 3, maxlength: 32, immutable: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  category: { type: String, enum: inventoryCategories, required: true, index: true },
  unit: { type: String, required: true, trim: true, lowercase: true, maxlength: 24 },
  reorderLevel: { type: Number, required: true, min: 0, max: 10000000, default: 0 },
  balances: { type: Map, of: { type: Number, min: 0, max: 10000000 }, default: {} },
  movements: { type: [movementSchema], default: [] },
}, { timestamps: true, optimisticConcurrency: true });
inventoryItemSchema.index({ organizationId: 1, sku: 1 }, { unique: true });
inventoryItemSchema.index({ organizationId: 1, category: 1, updatedAt: -1 });
export const InventoryItem = model("InventoryItem", inventoryItemSchema);
