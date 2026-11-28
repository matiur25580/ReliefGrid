import type { IncidentStatus } from "../models/Incident.js";
import { HttpError } from "../utils/http.js";

export const incidentTransitions: Record<IncidentStatus, IncidentStatus[]> = {
  reported: ["triaged", "cancelled"],
  triaged: ["assigned", "in_progress", "cancelled"],
  assigned: ["in_progress", "triaged", "cancelled"],
  in_progress: ["resolved", "triaged"],
  resolved: ["closed", "in_progress"],
  closed: [],
  cancelled: [],
};

export const assertIncidentTransition = (from: IncidentStatus, to: IncidentStatus) => {
  if (!incidentTransitions[from].includes(to)) {
    throw new HttpError(409, "INVALID_INCIDENT_TRANSITION", "This incident cannot move from " + from + " to " + to + ".");
  }
};
