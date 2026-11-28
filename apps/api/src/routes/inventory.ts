import { Router } from "express";
import { isValidObjectId, Types } from "mongoose";
import { z } from "zod";
import { authenticate } from "../middleware/authenticate.js";
import { InventoryItem, inventoryCategories } from "../models/InventoryItem.js";
import { Warehouse, warehouseTypes } from "../models/Warehouse.js";
import { requirePermission } from "../security/permissions.js";
import { asyncHandler, HttpError } from "../utils/http.js";

export const inventoryRouter = Router();
inventoryRouter.use(authenticate);

const warehouseCreate = z.object({
  code: z.string().trim().toUpperCase().min(3).max(24).regex(/^[A-Z0-9-]+$/),
  name: z.string().trim().min(2).max(120),
  type: z.enum(warehouseTypes).default("regional"),
  address: z.string().trim().max(240).default(""),
  notes: z.string().trim().max(500).default(""),
}).strict();

const itemCreate = z.object({
  sku: z.string().trim().toUpperCase().min(3).max(32).regex(/^[A-Z0-9-]+$/),
  name: z.string().trim().min(2).max(120),
  category: z.enum(inventoryCategories),
  unit: z.string().trim().toLowerCase().min(1).max(24),
  reorderLevel: z.number().int().min(0).max(10000000).default(0),
}).strict();

const movementCreate = z.discriminatedUnion("type", [
  z.object({ type: z.literal("receipt"), quantity: z.number().int().min(1).max(1000000), toWarehouseId: z.string(), reference: z.string().trim().max(80).default(""), notes: z.string().trim().max(500).default("") }).strict(),
  z.object({ type: z.literal("issue"), quantity: z.number().int().min(1).max(1000000), fromWarehouseId: z.string(), reference: z.string().trim().max(80).default(""), notes: z.string().trim().max(500).default("") }).strict(),
  z.object({ type: z.literal("adjustment"), quantity: z.number().int().min(-1000000).max(1000000).refine(v => v !== 0), warehouseId: z.string(), reference: z.string().trim().max(80).default(""), notes: z.string().trim().max(500).default("") }).strict(),
  z.object({ type: z.literal("transfer"), quantity: z.number().int().min(1).max(1000000), fromWarehouseId: z.string(), toWarehouseId: z.string(), reference: z.string().trim().max(80).default(""), notes: z.string().trim().max(500).default("") }).strict(),
]);

const ensureWarehouse = async (id: string, organizationId: string) => {
  if (!isValidObjectId(id)) throw new HttpError(400, "INVALID_WAREHOUSE_ID", "A warehouse identifier is invalid.");
  const warehouse = await Warehouse.findOne({ _id: id, organizationId, active: true }).select("_id");
  if (!warehouse) throw new HttpError(404, "WAREHOUSE_NOT_FOUND", "An active warehouse in this organization is required.");
  return String(warehouse._id);
};

const totalFor = (balances: Record<string, number> | Map<string, number> | undefined) => {
  const values = balances instanceof Map ? [...balances.values()] : Object.values(balances ?? {});
  return values.reduce((sum, value) => sum + Number(value || 0), 0);
};

inventoryRouter.get("/warehouses", requirePermission("inventory:read"), asyncHandler(async (req, res) => {
  const items = await Warehouse.find({ organizationId: req.auth!.organizationId }).sort({ name: 1 }).limit(100).lean();
  res.json({ data: { items } });
}));

inventoryRouter.post("/warehouses", requirePermission("inventory:write"), asyncHandler(async (req, res) => {
  const parsed = warehouseCreate.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Warehouse details are invalid.");
  try {
    const warehouse = await Warehouse.create({ ...parsed.data, organizationId: req.auth!.organizationId });
    res.status(201).json({ data: { warehouse } });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) throw new HttpError(409, "WAREHOUSE_CODE_TAKEN", "That warehouse code is already used in this organization.");
    throw error;
  }
}));

inventoryRouter.get("/items", requirePermission("inventory:read"), asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 80) : "";
  const category = typeof req.query.category === "string" && (inventoryCategories as readonly string[]).includes(req.query.category) ? req.query.category : undefined;
  const filter = { organizationId: req.auth!.organizationId, ...(category ? { category } : {}), ...(search ? { $or: [{ sku: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } }, { name: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } }] } : {}) };
  const [items, total] = await Promise.all([
    InventoryItem.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    InventoryItem.countDocuments(filter),
  ]);
  res.json({ data: { items: items.map(item => ({ ...item, totalQuantity: totalFor(item.balances as Record<string, number>), lowStock: item.reorderLevel > 0 && totalFor(item.balances as Record<string, number>) <= item.reorderLevel })), page, limit, total, pages: Math.ceil(total / limit) } });
}));

inventoryRouter.post("/items", requirePermission("inventory:write"), asyncHandler(async (req, res) => {
  const parsed = itemCreate.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Inventory item details are invalid.");
  try {
    const item = await InventoryItem.create({ ...parsed.data, organizationId: req.auth!.organizationId, balances: {}, movements: [] });
    res.status(201).json({ data: { item } });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) throw new HttpError(409, "SKU_TAKEN", "That SKU is already registered in this organization.");
    throw error;
  }
}));

inventoryRouter.get("/items/:itemId/movements", requirePermission("inventory:read"), asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.itemId)) throw new HttpError(400, "INVALID_ITEM_ID", "The inventory item identifier is invalid.");
  const item = await InventoryItem.findOne({ _id: req.params.itemId, organizationId: req.auth!.organizationId }).select("sku name movements").lean();
  if (!item) throw new HttpError(404, "ITEM_NOT_FOUND", "The inventory item was not found in this organization.");
  res.json({ data: { movements: [...item.movements].reverse() } });
}));

inventoryRouter.post("/items/:itemId/movements", requirePermission("inventory:write"), asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.itemId)) throw new HttpError(400, "INVALID_ITEM_ID", "The inventory item identifier is invalid.");
  const parsed = movementCreate.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Stock movement details are invalid.");
  const organizationId = req.auth!.organizationId;
  const input = parsed.data;
  let fromWarehouseId: string | null = null;
  let toWarehouseId: string | null = null;
  if (input.type === "receipt") toWarehouseId = await ensureWarehouse(input.toWarehouseId, organizationId);
  if (input.type === "issue") fromWarehouseId = await ensureWarehouse(input.fromWarehouseId, organizationId);
  if (input.type === "adjustment") {
    fromWarehouseId = await ensureWarehouse(input.warehouseId, organizationId);
    toWarehouseId = fromWarehouseId;
  }
  if (input.type === "transfer") {
    fromWarehouseId = await ensureWarehouse(input.fromWarehouseId, organizationId);
    toWarehouseId = await ensureWarehouse(input.toWarehouseId, organizationId);
    if (fromWarehouseId === toWarehouseId) throw new HttpError(400, "SAME_WAREHOUSE", "Choose two different warehouses for a transfer.");
  }

  const itemExists = await InventoryItem.exists({ _id: req.params.itemId, organizationId });
  if (!itemExists) throw new HttpError(404, "ITEM_NOT_FOUND", "The inventory item was not found in this organization.");

  const quantity = input.quantity;
  const delta = input.type === "issue" ? -quantity : input.type === "adjustment" ? quantity : quantity;
  const movement = {
    type: input.type,
    quantity,
    fromWarehouseId: input.type === "receipt" ? null : new Types.ObjectId(fromWarehouseId!),
    toWarehouseId: input.type === "issue" ? null : new Types.ObjectId(toWarehouseId!),
    reference: input.reference,
    notes: input.notes,
    actorMembershipId: new Types.ObjectId(req.auth!.membershipId),
    occurredAt: new Date(),
  };
  const balanceUpdates: Record<string, unknown> = {};
  const filter: Record<string, unknown> = { _id: req.params.itemId, organizationId };
  if (input.type === "receipt") {
    balanceUpdates[toWarehouseId!] = { $add: [{ $ifNull: [`$balances.${toWarehouseId}`, 0] }, quantity] };
  } else if (input.type === "issue") {
    filter[`balances.${fromWarehouseId}`] = { $gte: quantity };
    balanceUpdates[fromWarehouseId!] = { $subtract: [{ $ifNull: [`$balances.${fromWarehouseId}`, 0] }, quantity] };
  } else if (input.type === "adjustment") {
    if (delta < 0) filter[`balances.${fromWarehouseId}`] = { $gte: Math.abs(delta) };
    balanceUpdates[fromWarehouseId!] = { $add: [{ $ifNull: [`$balances.${fromWarehouseId}`, 0] }, delta] };
  } else {
    filter[`balances.${fromWarehouseId}`] = { $gte: quantity };
    balanceUpdates[fromWarehouseId!] = { $subtract: [{ $ifNull: [`$balances.${fromWarehouseId}`, 0] }, quantity] };
    balanceUpdates[toWarehouseId!] = { $add: [{ $ifNull: [`$balances.${toWarehouseId}`, 0] }, quantity] };
  }

  const updated = await InventoryItem.findOneAndUpdate(filter, [{
    $set: {
      balances: { $mergeObjects: [{ $ifNull: ["$balances", {}] }, balanceUpdates] },
      movements: { $concatArrays: [{ $ifNull: ["$movements", []] }, [movement]] },
      updatedAt: new Date(),
    },
  }], { new: true });
  if (!updated) throw new HttpError(409, "INSUFFICIENT_STOCK_OR_CONCURRENT_UPDATE", "The source warehouse does not have enough stock, or the item changed concurrently. Refresh and try again.");
  res.status(201).json({ data: { item: updated, movement } });
}));
