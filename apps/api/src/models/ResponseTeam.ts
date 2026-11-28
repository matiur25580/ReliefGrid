import { Schema, model } from "mongoose";

export const responseTeamStatuses = ["ready", "deployed", "unavailable"] as const;
export type ResponseTeamStatus = typeof responseTeamStatuses[number];

const responseTeamSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, immutable: true, index: true },
  code: { type: String, required: true, trim: true, uppercase: true, minlength: 3, maxlength: 24, immutable: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  capability: { type: String, required: true, trim: true, maxlength: 120 },
  status: { type: String, enum: responseTeamStatuses, required: true, default: "ready", index: true },
  memberIds: [{ type: Schema.Types.ObjectId, ref: "Membership" }],
  notes: { type: String, trim: true, maxlength: 500, default: "" },
}, { timestamps: true, optimisticConcurrency: true });
responseTeamSchema.index({ organizationId: 1, code: 1 }, { unique: true });
responseTeamSchema.index({ organizationId: 1, status: 1, updatedAt: -1 });
export const ResponseTeam = model("ResponseTeam", responseTeamSchema);
