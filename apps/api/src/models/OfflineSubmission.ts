import { Schema, model } from "mongoose";

const offlineSubmissionSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, immutable: true },
  idempotencyKey: { type: String, required: true, immutable: true, maxlength: 128 },
  payloadHash: { type: String, required: true, immutable: true, match: /^[a-f0-9]{64}$/ },
  status: { type: String, enum: ["processing", "completed"], required: true, default: "processing" },
  incidentId: { type: Schema.Types.ObjectId, ref: "Incident", default: null },
  completedAt: { type: Date, default: null },
}, { timestamps: true });

offlineSubmissionSchema.index({ organizationId: 1, idempotencyKey: 1 }, { unique: true });
offlineSubmissionSchema.index({ organizationId: 1, createdAt: -1 });

export const OfflineSubmission = model("OfflineSubmission", offlineSubmissionSchema);
