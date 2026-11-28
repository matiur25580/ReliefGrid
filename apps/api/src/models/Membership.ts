import { Schema, model } from "mongoose";

export const membershipRoles = ["owner", "admin", "dispatcher", "field_coordinator", "analyst", "viewer"] as const;
export type MembershipRole = typeof membershipRoles[number];

const membershipSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  role: { type: String, enum: membershipRoles, required: true, default: "viewer" },
  status: { type: String, enum: ["active", "suspended"], default: "active", index: true },
  notificationPreferences: {
    inApp: { type: Boolean, default: true },
    incidents: { type: Boolean, default: true },
    aid: { type: Boolean, default: true },
  },
  invitedBy: { type: Schema.Types.ObjectId, ref: "User" },
  joinedAt: { type: Date, default: Date.now },
}, { timestamps: true });

membershipSchema.index({ userId: 1, organizationId: 1 }, { unique: true });
export const Membership = model("Membership", membershipSchema);
