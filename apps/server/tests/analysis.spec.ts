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
          { text: "护龈", category: "effect", source: "image_visible" },
          { text: "两支牙刷并排摆放", category: "layout", source: "image_visible" }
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

  it("accepts a single object wrapped in a model JSON array", async () => {
    const ark = {
      complete: vi.fn().mockResolvedValue(JSON.stringify([{
        claims: [{ text: "刷头为椭圆形", category: "shape", source: "image_visible" }],
        retakeHints: []
      }]))
    };

    await expect(analyzeProduct(threeViews, ark)).resolves.toEqual({
      claims: [{ id: expect.any(String), text: "刷头为椭圆形", category: "shape", source: "image_visible" }],
      retakeHints: []
    });
  });

  it("accepts a direct model array of visible claims", async () => {
    const ark = {
      complete: vi.fn().mockResolvedValue(JSON.stringify([
        { text: "手柄为白色", category: "color", source: "image_visible" },
        { text: "护龈刷毛", category: "effect", source: "image_visible" }
      ]))
    };

    await expect(analyzeProduct(threeViews, ark)).resolves.toEqual({
      claims: [{ id: expect.any(String), text: "手柄为白色", category: "color", source: "image_visible" }],
      retakeHints: []
    });
  });

  it("keeps a brush feature only when a packaging image confirms it", async () => {
    const ark = {
      complete: vi.fn().mockResolvedValue(JSON.stringify({
        claims: [{ text: "中硬毛刷丝", category: "feature", source: "image_text" }],
        retakeHints: []
      }))
    };

    await expect(analyzeProduct({ ...threeViews, packagingFront: { buffer: Buffer.from("package"), mimetype: "image/jpeg" } }, ark)).resolves.toEqual({
      claims: [{ id: expect.any(String), text: "中硬毛刷丝", category: "feature", source: "image_text" }],
      retakeHints: []
    });
  });

  it("turns packaging OCR into a natural product fact without exposing the image source", async () => {
    const ark = {
      complete: vi.fn().mockResolvedValue(JSON.stringify({
        claims: [
          { text: "产品包装背面图显示 Brush strength: soft bristles", category: "feature", source: "image_text" },
          { text: "产品包装背面图显示 Nominal thread diameter: 0.15mm", category: "feature", source: "image_text" }
        ], retakeHints: []
      }))
    };

    await expect(analyzeProduct({ ...threeViews, packagingBack: { buffer: Buffer.from("package"), mimetype: "image/jpeg" } }, ark)).resolves.toMatchObject({
      claims: [{ text: "软毛刷丝", source: "image_text" }]
    });
  });

  it("uses packaging text to confirm natural bristle and handle details", async () => {
    const ark = {
      complete: vi.fn().mockResolvedValue(JSON.stringify({
        claims: [
          { text: "Medium bristles", category: "feature", source: "image_text" },
          { text: "Diamond bristle arrangement", category: "feature", source: "image_text" },
          { text: "Spiral bristles", category: "feature", source: "image_text" },
          { text: "Anti-slip ergonomic handle", category: "feature", source: "image_text" },
          { text: "Gift box packaging", category: "feature", source: "image_text" }
        ], retakeHints: []
      }))
    };

    await expect(analyzeProduct({ ...threeViews, packagingFront: { buffer: Buffer.from("package"), mimetype: "image/jpeg" } }, ark)).resolves.toMatchObject({
      claims: [
        { text: "中毛刷丝" },
        { text: "菱形刷丝排布" },
        { text: "螺旋刷丝" },
        { text: "防滑人体工学手柄" },
        { text: "礼盒装" }
      ]
    });
  });

  it("drops brands names slogans categories and numeric packaging specifications", async () => {
    const ark = {
      complete: vi.fn().mockResolvedValue(JSON.stringify({
        claims: [
          { text: "品牌为 Apple", category: "feature", source: "image_text" },
          { text: "产品名称为 山型密护", category: "feature", source: "image_text" },
          { text: "产品类型为 ORAL CARE TOOTHBRUSH", category: "feature", source: "image_text" },
          { text: "专注呵护口腔健康！", category: "feature", source: "image_text" },
          { text: "刷丝标称直径0.15mm", category: "feature", source: "image_text" },
          { text: "软毛刷丝", category: "feature", source: "image_text" }
        ], retakeHints: []
      }))
    };

    await expect(analyzeProduct({ ...threeViews, packagingBack: { buffer: Buffer.from("package"), mimetype: "image/jpeg" } }, ark)).resolves.toMatchObject({
      claims: [{ text: "软毛刷丝" }]
    });
  });

  it("drops packaging text written as printed brand or product-name wording", async () => {
    const ark = {
      complete: vi.fn().mockResolvedValue(JSON.stringify({
        claims: [
          { text: "印有“Apple”字样", category: "feature", source: "image_text" },
          { text: "印有“山型密护”字样", category: "feature", source: "image_text" },
          { text: "礼盒装，精致又高端", category: "feature", source: "image_text" },
          { text: "中毛刷丝", category: "feature", source: "image_text" }
        ], retakeHints: []
      }))
    };

    await expect(analyzeProduct({ ...threeViews, packagingFront: { buffer: Buffer.from("package"), mimetype: "image/jpeg" } }, ark)).resolves.toMatchObject({
      claims: [{ text: "礼盒装" }, { text: "中毛刷丝" }]
    });
  });

  it("drops text recognized from a product-image background when packaging is absent", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({
      claims: [{ text: "Ctrl+Alt+2 全部解除锁定", category: "feature", source: "image_text" }], retakeHints: []
    })) };

    await expect(analyzeProduct(threeViews, ark)).resolves.toMatchObject({ claims: [] });
  });

  it("drops printed marketing text even when the model labels it as image-visible", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({
      claims: [
        { text: "印有 Apple 字样", category: "feature", source: "image_visible" },
        { text: "刷头为圆角长方形", category: "shape", source: "image_visible" }
      ], retakeHints: []
    })) };

    await expect(analyzeProduct(threeViews, ark)).resolves.toMatchObject({
      claims: [{ text: "刷头为圆角长方形" }]
    });
  });

  it("drops packaging logos and printed patterns from visible claims", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({
      claims: [
        { text: "盒上印有苹果图案", category: "feature", source: "image_visible" },
        { text: "手柄中部有收窄弧度", category: "shape", source: "image_visible" }
      ], retakeHints: []
    })) };

    await expect(analyzeProduct(threeViews, ark)).resolves.toMatchObject({
      claims: [{ text: "手柄中部有收窄弧度" }]
    });
  });

  it("skips an overlong model claim without discarding the other confirmed claims", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({
      claims: [
        { text: "刷头为圆角长方形", category: "shape", source: "image_visible" },
        { text: "这是一段超过原有长度限制的包装说明文字，用来模拟模型把整段包装文案错误地当成单条卖点返回时的情况，页面不能因此显示内部校验代码", category: "feature", source: "image_text" }
      ], retakeHints: []
    })) };

    await expect(analyzeProduct({ ...threeViews, packagingFront: { buffer: Buffer.from("package"), mimetype: "image/jpeg" } }, ark)).resolves.toMatchObject({
      claims: [{ text: "刷头为圆角长方形", category: "shape" }]
    });
  });

  it("normalizes detailed model categories into the safe visible categories", async () => {
    const ark = {
      complete: vi.fn().mockResolvedValue(JSON.stringify({
        claims: [
          { text: "刷头外形为长方形", category: "brush_head_shape", source: "image_visible" },
          { text: "刷毛颜色为紫色和蓝色", category: "bristle_color", source: "image_visible" },
          { text: "刷毛排布为多簇排列", category: "bristle_arrangement", source: "image_visible" },
          { text: "手柄上有圆形凸起", category: "handle_features", source: "image_visible" }
        ], retakeHints: []
      }))
    };

    await expect(analyzeProduct(threeViews, ark)).resolves.toMatchObject({
      claims: [
        { text: "刷头外形为长方形", category: "shape" },
        { text: "刷毛颜色为紫色和蓝色", category: "color" },
        { text: "刷毛排布为多簇排列", category: "layout" },
        { text: "手柄上有圆形凸起", category: "feature" }
      ]
    });
  });

  it("sends three labeled images without an API key in messages", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({ claims: [], retakeHints: [] })) };
    await analyzeProduct(threeViews, ark);
    expect(ark.complete).toHaveBeenCalledWith(expect.stringContaining("正面"), expect.any(Array));
    expect(ark.complete).toHaveBeenCalledWith(expect.not.stringMatching(/ARK_API_KEY|test-key|sk-/), expect.any(Array));
  });

  it("tells the model to inspect packaging front and back as separate evidence sources", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({ claims: [], retakeHints: [] })) };
    await analyzeProduct({ ...threeViews, packagingFront: { buffer: Buffer.from("packaging-front"), mimetype: "image/jpeg" }, packagingBack: { buffer: Buffer.from("packaging-back"), mimetype: "image/jpeg" } }, ark);

    expect(ark.complete).toHaveBeenCalledWith(expect.stringContaining("产品包装正面图、已提供产品包装背面图"), expect.arrayContaining([expect.objectContaining({ buffer: Buffer.from("packaging-front") }), expect.objectContaining({ buffer: Buffer.from("packaging-back") })]));
  });
});
