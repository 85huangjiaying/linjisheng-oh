import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { AnalysisSessionStore } from "../src/analysis-session.js";

const scripts = Array.from({ length: 8 }, (_, index) => ({ angle: `角度${index + 1}`, text: "刷头为长方形，到手价29.9元" }));

it("generates from an analysis id instead of browser supplied claims", async () => {
  const sessions = new AnalysisSessionStore("a".repeat(32));
  const analysisId = sessions.create([{ id: "fact", text: "刷头为长方形", category: "shape", source: "image_visible" }]);
  const app = createApp({ ark: { complete: vi.fn().mockResolvedValue(JSON.stringify({ scripts })) }, sessions });
  const response = await request(app).post("/api/generate").send({
    analysisId, price: 29.9, positioning: "low_price", claims: [{ text: "德国进口" }]
  });
  expect(response.status).toBe(200);
  expect(response.body.scripts).toHaveLength(8);
  expect(JSON.stringify(response.body)).not.toContain("德国进口");
});

it("rejects an invented analysis id", async () => {
  const app = createApp({ ark: { complete: vi.fn() }, sessions: new AnalysisSessionStore("a".repeat(32)) });
  const response = await request(app).post("/api/generate").send({ analysisId: "fake", price: 29.9, positioning: "quality" });
  expect(response.status).toBe(400);
  expect(response.body.message).toContain("分析已失效");
});
