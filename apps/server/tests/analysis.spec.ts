import { describe, expect, it, vi } from "vitest";
import { analyzeProduct } from "../src/analysis.js";

const threeViews = {
  front: { buffer: Buffer.from("front"), mimetype: "image/jpeg" },
  side: { buffer: Buffer.from("side"), mimetype: "image/jpeg" },
  back: { buffer: Buffer.from("back"), mimetype: "image/jpeg" }
};

describe("analyzeProduct", () => {
  it("keeps only visible structural claims", async () => {
    const ark = {
      complete: vi.fn().mockResolvedValue(JSON.stringify({
        claims: [
          { text: "刷头为长方形", category: "shape", source: "image_visible" },
          { text: "手柄为绿色", category: "color", source: "image_visible" },
          { text: "硅胶手柄", category: "material", source: "image_visible" },
          { text: "细软刷毛", category: "softness", source: "image_visible" },
          { text: "护龈", category: "effect", source: "image_visible" }
        ],
        retakeHints: []
      }))
    };

    await expect(analyzeProduct(threeViews, ark)).resolves.toEqual({
      claims: [
        { id: expect.any(String), text: "刷头为长方形", category: "shape", source: "image_visible" },
        { id: expect.any(String), text: "手柄为绿色", category: "color", source: "image_visible" }
      ],
      retakeHints: []
    });
  });

  it("turns non-visible and unsupported claims into retake guidance", async () => {
    const ark = {
      complete: vi.fn().mockResolvedValue(JSON.stringify({
        claims: [{ text: "FDA批准", category: "certification", source: "needs_confirmation" }],
        retakeHints: ["请拍清包装文字"]
      }))
    };

    await expect(analyzeProduct(threeViews, ark)).resolves.toEqual({
      claims: [],
      retakeHints: ["请拍清包装文字"]
    });
  });

  it("sends three labeled images without an API key in messages", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({ claims: [], retakeHints: [] })) };
    await analyzeProduct(threeViews, ark);
    expect(ark.complete).toHaveBeenCalledWith(expect.stringContaining("正面"), expect.any(Array));
    expect(ark.complete).toHaveBeenCalledWith(expect.not.stringMatching(/ARK_API_KEY|test-key|sk-/), expect.any(Array));
  });
});
