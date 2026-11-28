import { describe, expect, it } from "vitest";
import { assertIncidentTransition, incidentTransitions } from "./incident-lifecycle.js";

describe("incident lifecycle transitions", () => {
  it("allows the documented forward workflow", () => {
    expect(() => assertIncidentTransition("reported", "triaged")).not.toThrow();
    expect(() => assertIncidentTransition("triaged", "assigned")).not.toThrow();
    expect(() => assertIncidentTransition("assigned", "in_progress")).not.toThrow();
    expect(() => assertIncidentTransition("in_progress", "resolved")).not.toThrow();
    expect(() => assertIncidentTransition("resolved", "closed")).not.toThrow();
  });

  it("allows reassessment from active or resolved work", () => {
    expect(() => assertIncidentTransition("assigned", "triaged")).not.toThrow();
    expect(() => assertIncidentTransition("in_progress", "triaged")).not.toThrow();
    expect(() => assertIncidentTransition("resolved", "in_progress")).not.toThrow();
  });

  it("keeps terminal states closed to further transitions", () => {
    expect(incidentTransitions.closed).toEqual([]);
    expect(incidentTransitions.cancelled).toEqual([]);
    expect(() => assertIncidentTransition("closed", "in_progress")).toThrowError(/cannot move/i);
    expect(() => assertIncidentTransition("cancelled", "triaged")).toThrowError(/cannot move/i);
  });

  it("rejects skipping required workflow stages", () => {
    expect(() => assertIncidentTransition("reported", "resolved")).toThrowError(/cannot move/i);
    expect(() => assertIncidentTransition("triaged", "closed")).toThrowError(/cannot move/i);
  });

  it("rejects a no-op transition", () => {
    expect(() => assertIncidentTransition("reported", "reported")).toThrowError(/cannot move/i);
  });
});
