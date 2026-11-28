import type { NextFunction, Request, Response } from "express";
import type { MembershipRole } from "../models/Membership.js";
import { HttpError } from "../utils/http.js";

export type Permission =
  | "organization:read" | "organization:manage"
  | "members:read" | "members:manage"
  | "incidents:read" | "incidents:write" | "incidents:assign"
  | "resources:read" | "resources:write"
  | "inventory:read" | "inventory:write"
  | "shelters:read" | "shelters:write"
  | "aid:read" | "aid:write" | "aid:approve" | "aid:distribute"
  | "audit:read"
  | "notifications:read" | "notifications:manage";

const rolePermissions: Record<MembershipRole, Permission[]> = {
  owner: ["organization:read", "organization:manage", "members:read", "members:manage", "incidents:read", "incidents:write", "incidents:assign", "resources:read", "resources:write", "inventory:read", "inventory:write", "shelters:read", "shelters:write", "aid:read", "aid:write", "aid:approve", "aid:distribute", "audit:read", "notifications:read", "notifications:manage"],
  admin: ["organization:read", "organization:manage", "members:read", "members:manage", "incidents:read", "incidents:write", "incidents:assign", "resources:read", "resources:write", "inventory:read", "inventory:write", "shelters:read", "shelters:write", "aid:read", "aid:write", "aid:approve", "aid:distribute", "audit:read"],
  dispatcher: ["organization:read", "members:read", "incidents:read", "incidents:write", "incidents:assign", "resources:read", "resources:write", "inventory:read", "inventory:write", "shelters:read", "shelters:write", "aid:read", "aid:write", "aid:approve", "aid:distribute", "notifications:read", "notifications:manage"],
  field_coordinator: ["organization:read", "incidents:read", "incidents:write", "resources:read", "resources:write", "inventory:read", "inventory:write", "shelters:read", "shelters:write", "aid:read", "aid:write", "aid:distribute", "notifications:read", "notifications:manage"],
  analyst: ["organization:read", "members:read", "incidents:read", "resources:read", "inventory:read", "shelters:read", "aid:read", "audit:read"],
  viewer: ["organization:read", "incidents:read", "resources:read", "inventory:read", "shelters:read", "aid:read", "notifications:read", "notifications:manage"],
};

export const hasPermission = (role: MembershipRole, permission: Permission) => rolePermissions[role].includes(permission);
export const requirePermission = (permission: Permission) => (req: Request, _res: Response, next: NextFunction) => {
  if (!req.auth) return next(new HttpError(401, "AUTH_REQUIRED", "Authentication is required."));
  if (!hasPermission(req.auth.role, permission)) return next(new HttpError(403, "FORBIDDEN", "Your organization role does not allow this action."));
  next();
};
