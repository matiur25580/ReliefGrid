import { Router } from "express";
import { authenticate } from "../middleware/authenticate.js";
import { requirePermission } from "../security/permissions.js";
import { Organization } from "../models/Organization.js";
import { Membership } from "../models/Membership.js";
import { asyncHandler } from "../utils/http.js";

export const organizationsRouter = Router();
organizationsRouter.use(authenticate);
organizationsRouter.get("/current", requirePermission("organization:read"), asyncHandler(async (req, res) => {
  const [organization, members] = await Promise.all([
    Organization.findById(req.auth!.organizationId).select("name slug status createdAt"),
    Membership.countDocuments({ organizationId: req.auth!.organizationId, status: "active" }),
  ]);
  res.json({ data: { organization, activeMembers: members, currentRole: req.auth!.role } });
}));
