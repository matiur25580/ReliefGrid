import { describe, expect, it } from "vitest";
import { fingerprintSubmission, isValidIdempotencyKey } from "./submission-idempotency.js";

describe("offline submission idempotency helpers", () => {
  it("accepts opaque stable client keys and rejects malformed or oversized keys", () => {
    expect(isValidIdempotencyKey("2e4c9f35-83d8-4d41-a0d8-1f3b4d8a0e91")).toBe(true);
    expect(isValidIdempotencyKey("short")).toBe(false);
    expect(isValidIdempotencyKey("x".repeat(129))).toBe(false);
    expect(isValidIdempotencyKey(undefined)).toBe(false);
  });
  it("fingerprints equivalent JSON objects independent of property order", () => {
    expect(fingerprintSubmission({ title: "Flood", location: { area: "North", address: "Bridge" } }))
      .toBe(fingerprintSubmission({ location: { address: "Bridge", area: "North" }, title: "Flood" }));
  });
  it("changes the fingerprint when the submitted payload changes", () => {
    expect(fingerprintSubmission({ title: "Flood" })).not.toBe(fingerprintSubmission({ title: "Fire" }));
  });
});
