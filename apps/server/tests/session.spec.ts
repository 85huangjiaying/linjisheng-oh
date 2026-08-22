import { describe, expect, it, vi } from "vitest";
import { AnalysisSessionStore } from "../src/analysis-session.js";

const claims = [{ id: "claim-1", text: "刷头为长方形", category: "shape" as const, source: "image_visible" as const }];

describe("AnalysisSessionStore", () => {
  it("reads claims only through a signed opaque analysis id", () => {
    const store = new AnalysisSessionStore("a".repeat(32));
    const id = store.create(claims);
    expect(id).toMatch(/^[A-Za-z0-9_-]{20,}$/);
    expect(store.read(id)).toEqual(claims);
  });

  it("rejects browser-invented or expired analysis ids", () => {
    const now = vi.fn().mockReturnValue(0);
    const store = new AnalysisSessionStore("a".repeat(32), now);
    const id = store.create(claims);
    now.mockReturnValue(10 * 60 * 1000 + 1);
    expect(() => store.read(id)).toThrow("分析已失效");
    expect(() => store.read("browser-invented-id")).toThrow("分析已失效");
  });
});
