import { Router } from "express";
import { Types } from "mongoose";
import { authenticate } from "../middleware/authenticate.js";
import { Incident, incidentStatuses } from "../models/Incident.js";
import { AidRequest, aidStatuses } from "../models/AidRequest.js";
import { Shelter } from "../models/Shelter.js";
import { InventoryItem } from "../models/InventoryItem.js";
import { ResponseResource } from "../models/ResponseResource.js";
import { requirePermission } from "../security/permissions.js";
import { buildOperationalRecommendations, scoreIncident } from "../services/operational-intelligence.js";
import { asyncHandler } from "../utils/http.js";

export const intelligenceRouter = Router();
intelligenceRouter.use(authenticate);

intelligenceRouter.get("/overview", requirePermission("intelligence:read"), asyncHandler(async (req, res) => {
  const organizationId = new Types.ObjectId(req.auth!.organizationId);
  const now = new Date();
  const activeStatuses = incidentStatuses.filter(status => !["resolved", "closed", "cancelled"].includes(status));
  const pendingAidStatuses = ["submitted", "under_review"];
  const [incidentGroups, aidGroups, shelterSummary, resourceGroups, incidents, aidRequests, shelters, inventory, resources] = await Promise.all([
    Incident.aggregate([
      { $match: { organizationId } },
      { $facet: {
        byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        bySeverity: [{ $match: { status: { $in: activeStatuses } } }, { $group: { _id: "$severity", count: { $sum: 1 } } }],
      } },
    ]),
    AidRequest.aggregate([
      { $match: { organizationId } },
      { $facet: {
        byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        byPriority: [{ $match: { status: { $in: pendingAidStatuses } } }, { $group: { _id: "$priority", count: { $sum: 1 } } }],
      } },
    ]),
    Shelter.aggregate([{ $match: { organizationId } }, { $group: {
      _id: null, total: { $sum: 1 }, capacity: { $sum: "$capacity" }, occupied: { $sum: "$occupied" },
      open: { $sum: { $cond: [{ $eq: ["$status", "open"] }, 1, 0] } },
      full: { $sum: { $cond: [{ $eq: ["$status", "full"] }, 1, 0] } },
    } }]),
    ResponseResource.aggregate([{ $match: { organizationId } }, { $group: { _id: "$status", count: { $sum: "$quantity" } } }]),
    Incident.find({ organizationId, status: { $in: activeStatuses } }).select("incidentNumber title category severity status reportedAt assignedMembershipId location.area").sort({ reportedAt: 1 }).limit(500).lean(),
    AidRequest.find({ organizationId, status: { $in: pendingAidStatuses } }).select("requestNumber title priority status location.area createdAt").sort({ createdAt: 1 }).limit(500).lean(),
    Shelter.find({ organizationId }).select("name code status capacity occupied area").sort({ updatedAt: -1 }).limit(500).lean(),
    InventoryItem.find({ organizationId }).select("sku name category reorderLevel balances").sort({ updatedAt: -1 }).limit(1000).lean(),
    ResponseResource.find({ organizationId }).select("assetCode name type status quantity location").sort({ updatedAt: -1 }).limit(1000).lean(),
  ]);

  const incidentFacet = incidentGroups[0] ?? { byStatus: [], bySeverity: [] };
  const aidFacet = aidGroups[0] ?? { byStatus: [], byPriority: [] };
  const countMap = (rows: Array<{ _id: string; count: number }>) => Object.fromEntries(rows.map(row => [row._id, row.count]));
  const incidentByStatus = countMap(incidentFacet.byStatus);
  const incidentBySeverity = countMap(incidentFacet.bySeverity);
  const aidByStatus = countMap(aidFacet.byStatus);
  const aidByPriority = countMap(aidFacet.byPriority);

  const scoredIncidents = incidents.map(incident => ({
    incidentNumber: incident.incidentNumber,
    title: incident.title,
    category: incident.category,
    severity: incident.severity,
    status: incident.status,
    area: incident.location?.area ?? "Unspecified area",
    reportedAt: incident.reportedAt,
    ...scoreIncident({
      severity: incident.severity,
      category: incident.category,
      status: incident.status,
      reportedAt: incident.reportedAt,
      assignedMembershipId: incident.assignedMembershipId,
    }, now),
  })).sort((a, b) => b.score - a.score || new Date(a.reportedAt).getTime() - new Date(b.reportedAt).getTime());

  const shelter = shelterSummary[0] ?? { total: 0, capacity: 0, occupied: 0, open: 0, full: 0 };
  const shelterUtilizationPercent = shelter.capacity > 0 ? Math.round((shelter.occupied / shelter.capacity) * 100) : 0;
  const resourceCounts = countMap(resourceGroups);
  const totalResources = resources.reduce((sum, item) => sum + item.quantity, 0);
  const availableResources = resources.filter(item => item.status === "available").reduce((sum, item) => sum + item.quantity, 0);
  const lowStockItems = inventory.filter(item => {
    const balances = item.balances instanceof Map ? Array.from(item.balances.values()) : Object.values(item.balances ?? {});
    const total = balances.reduce((sum, value) => sum + Number(value ?? 0), 0);
    return total <= item.reorderLevel;
  }).map(item => ({ sku: item.sku, name: item.name, category: item.category, reorderLevel: item.reorderLevel }));

  const criticalIncidents = incidentBySeverity.critical ?? 0;
  const unassignedHighPriority = scoredIncidents.filter(item => ["high", "critical"].includes(item.severity) && !item.factors.some(factor => factor.key === "unassigned") === false).length;
  const pendingUrgentAid = aidByPriority.urgent ?? 0;
  const recommendations = buildOperationalRecommendations({
    criticalIncidents,
    unassignedHighPriority,
    pendingUrgentAid,
    lowStockItems: lowStockItems.length,
    shelterUtilizationPercent,
    availableResources,
    totalResources,
  });

  res.json({ data: {
    generatedAt: now.toISOString(),
    methodology: { version: "1.0.0", note: "Deterministic decision-support score from operator-entered records. It is not a prediction, verified hazard assessment or dispatch instruction." },
    coverage: { activeIncidentsScored: scoredIncidents.length, incidentScoringLimit: 500, pendingAidRequestsListed: aidRequests.length, aidListingLimit: 500, inventoryItemsChecked: inventory.length, inventoryCheckLimit: 1000, resourcesChecked: resources.length, resourceCheckLimit: 1000, sheltersChecked: shelters.length, shelterCheckLimit: 500 },
    incidents: { activeTotal: activeStatuses.reduce((sum, status) => sum + (incidentByStatus[status] ?? 0), 0), byStatus: incidentByStatus, bySeverity: incidentBySeverity, prioritized: scoredIncidents.slice(0, 10) },
    aid: { pendingTotal: pendingAidStatuses.reduce((sum, status) => sum + (aidByStatus[status] ?? 0), 0), byStatus: aidByStatus, pendingByPriority: aidByPriority, oldestPending: aidRequests.slice(0, 5) },
    shelters: { total: shelter.total, open: shelter.open, full: shelter.full, capacity: shelter.capacity, occupied: shelter.occupied, utilizationPercent: shelterUtilizationPercent },
    resources: { totalQuantity: totalResources, availableQuantity: availableResources, byStatus: resourceCounts },
    inventory: { catalogItemsChecked: inventory.length, lowStockItems: lowStockItems.slice(0, 10), lowStockCount: lowStockItems.length },
    recommendations,
  } });
}));
