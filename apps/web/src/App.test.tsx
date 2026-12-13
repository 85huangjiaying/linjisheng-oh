import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { App, apiUrl, pendingSummary, resolveApiOrigin } from "./App.js";

describe("App", () => {
  it("shows an optional packaging upload and evidence checklist", () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain("产品包装正面图（可选）");
    expect(html).toContain("产品包装背面图（可选）");
    expect(html).toContain("已确认卖点");
    expect(html).toContain("待确认：刷毛软硬、刷丝形状、防滑/人体工学、包装形式与规格");
  });

  it("removes packaging-confirmed details from the pending checklist", () => {
    expect(pendingSummary([
      { id: "1", text: "软毛刷丝", category: "feature", source: "image_text" },
      { id: "2", text: "礼盒装", category: "feature", source: "image_text" }
    ])).toBe("待确认：刷丝形状、防滑/人体工学");
  });

  it("uses the configured server API origin without exposing a key", () => {
    expect(apiUrl("/api/analyze", "https://demo.app.tcloudbase.com")).toBe("https://demo.app.tcloudbase.com/api/analyze");
  });

  it("keeps the deployed API origin when a mobile CloudBase runtime value is malformed", () => {
    expect(resolveApiOrigin("https://api.example.com", "https://https://broken.example.com")).toBe("https://api.example.com");
  });
});
