import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { AnalysisSessionStore } from "../src/analysis-session.js";

const makeApp = () => createApp({
  ark: { complete: vi.fn().mockResolvedValue(JSON.stringify({
    claims: [{ text: "刷头为长方形", category: "shape", source: "image_visible" }], retakeHints: []
  })) },
  sessions: new AnalysisSessionStore("a".repeat(32))
});

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);

describe("POST /api/analyze", () => {
  it("does not duplicate the CloudBase gateway CORS header", async () => {
    const response = await request(makeApp()).options("/api/analyze");
    expect(response.status).toBe(200);
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("requires front side and back images", async () => {
    const response = await request(makeApp()).post("/api/analyze")
      .attach("front", jpeg, "front.jpg");
    expect(response.status).toBe(400);
    expect(response.body.message).toContain("正面、侧面、背面");
  });

  it("returns an opaque analysis id and visible claims", async () => {
    const response = await request(makeApp()).post("/api/analyze")
      .attach("front", jpeg, "front.jpg")
      .attach("side", jpeg, "side.jpg")
      .attach("back", jpeg, "back.jpg");
    expect(response.status).toBe(200);
    expect(response.body.analysisId).toMatch(/^[A-Za-z0-9_-]{20,}$/);
    expect(response.body.claims).toEqual([expect.objectContaining({ text: "刷头为长方形", source: "image_visible" })]);
    expect(response.body).not.toHaveProperty("signingSecret");
  });

  it("accepts optional front and back packaging images with the three required views", async () => {
    const response = await request(makeApp()).post("/api/analyze")
      .attach("front", jpeg, "front.jpg")
      .attach("side", jpeg, "side.jpg")
      .attach("back", jpeg, "back.jpg")
      .attach("packagingFront", jpeg, "packaging-front.jpg")
      .attach("packagingBack", jpeg, "packaging-back.jpg");

    expect(response.status).toBe(200);
    expect(response.body.analysisId).toMatch(/^[A-Za-z0-9_-]{20,}$/);
  });
});
