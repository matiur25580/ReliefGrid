import { describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "./app.js";

describe("API foundation", () => {
  it("returns service metadata", async () => {
    const response = await request(app).get("/");
    expect(response.status).toBe(200);
    expect(response.body.name).toBe("ReliefGrid API");
  });
  it("exposes liveness without a database", async () => {
    const response = await request(app).get("/api/health/live");
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("alive");
  });
  it("uses a consistent not-found envelope", async () => {
    const response = await request(app).get("/api/missing");
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("ROUTE_NOT_FOUND");
  });
  it("protects inventory endpoints with authentication", async () => {
    const response = await request(app).get("/api/inventory/warehouses");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("REQUEST_ERROR");
    expect(response.body.error.message).toContain("access token is required");
  });
});
