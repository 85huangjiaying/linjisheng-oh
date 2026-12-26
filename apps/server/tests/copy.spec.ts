import { describe, expect, it, vi } from "vitest";
import { generateScripts } from "../src/copy.js";

const claims = [
  { id: "1", text: "刷头为长方形", category: "shape" as const, source: "image_visible" as const },
  { id: "2", text: "手柄为绿色", category: "color" as const, source: "image_visible" as const }
];

const rawScripts = Array.from({ length: 8 }, (_, index) => ({
  angle: ["可见细节", "使用场景", "问题切入", "到手价", "品质定位", "送礼", "选择", "收束行动"][index],
  text: `第${index + 1}条：刷头为长方形，手柄为绿色，到手价29.9元。`
}));

describe("generateScripts", () => {
  it("returns exactly eight distinct compliant scripts", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({ scripts: rawScripts })) };
    const scripts = await generateScripts({ claims, price: 29.9, positioning: "low_price" }, ark);
    expect(scripts).toHaveLength(8);
    expect(new Set(scripts.map((script) => script.angle)).size).toBe(8);
    expect(scripts.every((script) => script.text.includes("29.9元"))).toBe(true);
  });

  it("labels each script with a different life scene instead of a price template", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({ scripts: rawScripts })) };
    const scripts = await generateScripts({ claims, price: 29.9, positioning: "low_price" }, ark);

    expect(scripts.map((script) => script.angle)).toEqual([
      "新奇细节", "晨起清洁", "换新提醒", "实惠选择",
      "社交准备", "细节安心", "反差种草", "实在推荐"
    ]);
  });

  it("accepts a direct model array of eight scripts", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify(rawScripts)) };
    await expect(generateScripts({ claims, price: 29.9, positioning: "low_price" }, ark)).resolves.toHaveLength(8);
  });

  it("requires the exact entered price in all low-price scripts without using one repeated opener", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({
      scripts: rawScripts.map((script) => ({ ...script, text: "内容过短" }))
    })) };
    const scripts = await generateScripts({ claims, price: 14.9, positioning: "low_price" }, ark);
    const pricePositions = scripts.map((script) => {
      const ratio = script.text.indexOf("14.9元") / script.text.length;
      return ratio < 0.34 ? "opening" : ratio > 0.66 ? "ending" : "middle";
    });

    expect(scripts.every((script) => script.text.includes("14.9元"))).toBe(true);
    expect(scripts.map((script) => script.text.split("。")[0]).filter((opening) => opening.includes("14.9元")).length).toBeLessThan(8);
    expect(new Set(pricePositions).size).toBeGreaterThan(1);
  });

  it("falls back to the entered price when the model omits or changes it", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({
      scripts: rawScripts.map((script) => ({ ...script, text: "我先说清楚，到手价19.9元。刷头为长方形，手柄为绿色。" }))
    })) };
    const scripts = await generateScripts({ claims, price: 14.9, positioning: "low_price" }, ark);

    expect(scripts.every((script) => script.text.includes("14.9元"))).toBe(true);
    expect(scripts.join(" ")).not.toContain("19.9元");
  });

  it("accepts a model response that calls the script body content", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({
      scripts: rawScripts.map(({ text, ...script }) => ({ ...script, content: text }))
    })) };

    await expect(generateScripts({ claims, price: 29.9, positioning: "low_price" }, ark)).resolves.toHaveLength(8);
  });

  it("replaces generic duplicate model text with distinct fact-grounded scripts", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({
      scripts: rawScripts.map((script) => ({ ...script, text: "这款很不错，快来看看。" }))
    })) };
    const scripts = await generateScripts({ claims, price: 29.9, positioning: "low_price" }, ark);
    expect(new Set(scripts.map((script) => script.text)).size).toBe(8);
    expect(scripts.every((script) => script.text.includes("刷头为长方形") || script.text.includes("手柄为绿色"))).toBe(true);
    expect(scripts.every((script) => script.text.includes("29.9元"))).toBe(true);
  });

  it("builds concise 30 to 35 second host-style scripts when the model response is too short", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({
      scripts: rawScripts.map((script) => ({ ...script, text: "这个不错。" }))
    })) };
    const scripts = await generateScripts({ claims, price: 29.9, positioning: "low_price" }, ark);
    expect(scripts.every((script) => script.text.length >= 120 && script.text.length <= 155)).toBe(true);
    expect(scripts.every((script) => script.durationSeconds >= 30 && script.durationSeconds <= 35)).toBe(true);
    expect(scripts.every((script) => script.text.includes("刷头为长方形") && script.text.includes("手柄为绿色"))).toBe(true);
    expect(scripts.join(" ")).not.toMatch(/治疗|护龈|材质|最好|百分百|保证|仅剩|截止/);
  });

  it("asks the model to cite a visible fact in each distinct angle", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({ scripts: rawScripts })) };
    await generateScripts({ claims, price: 29.9, positioning: "low_price" }, ark);
    expect(ark.complete).toHaveBeenCalledWith(expect.stringContaining("每条必须逐字引用至少三条图片可见事实"));
  });

  it("uses a concise douyin sales rhythm without copying creator wording", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({ scripts: rawScripts })) };
    await generateScripts({ claims, price: 29.9, positioning: "low_price" }, ark);

    expect(ark.complete).toHaveBeenCalledWith(expect.stringContaining("每条的生活场景、开头、细节顺序和收尾必须不同"));
  });

  it("uses four original toothbrush sales structures without unsupported effects", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({ scripts: rawScripts })) };
    await generateScripts({ claims, price: 29.9, positioning: "low_price" }, ark);

    expect(ark.complete).toHaveBeenCalledWith(expect.stringContaining("新奇细节、换新提醒、社交准备、反差种草"));
    expect(ark.complete).toHaveBeenCalledWith(expect.stringContaining("不得承诺清洁、护龈或其他功效"));
  });

  it("removes unsupported effects, material, reviews and scarcity", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({ scripts: rawScripts.map((script, index) => index === 0 ? {
      ...script, text: "硅胶手柄护龈，99%好评，明天截止仅剩200件，定位：low_price，买一支牙刷，刷头为长方形，到手价29.9元"
    } : script) })) };
    const scripts = await generateScripts({ claims, price: 29.9, positioning: "quality" }, ark);
    expect(scripts.join(" ")).not.toMatch(/硅胶|护龈|好评|明天截止|仅剩|一支|low_price|定位：/);
  });

  it("keeps a creative theme but never treats it as a product fact", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({ scripts: rawScripts })) };
    const scripts = await generateScripts({ claims, price: 29.9, positioning: "quality", creativeDirection: "情人节送礼" }, ark);
    expect(scripts.some((script) => script.text.includes("情人节送礼"))).toBe(true);
    expect(scripts.join(" ")).not.toContain("德国进口");
  });

  it("does not use decorative color facts when three structural facts are available", async () => {
    const structuralClaims = [
      { id: "1", text: "刷头为圆角长方形", category: "shape" as const, source: "image_visible" as const },
      { id: "2", text: "刷毛为多簇排布", category: "layout" as const, source: "image_visible" as const },
      { id: "3", text: "手柄中部有收窄弧度", category: "shape" as const, source: "image_visible" as const },
      { id: "4", text: "手柄为粉色", category: "color" as const, source: "image_visible" as const }
    ];
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({ scripts: rawScripts.map((script) => ({ ...script, text: "内容过短" })) })) };
    const scripts = await generateScripts({ claims: structuralClaims, price: 29.9, positioning: "quality" }, ark);

    expect(scripts.join(" ")).not.toContain("手柄为粉色");
    expect(ark.complete).toHaveBeenCalledWith(expect.not.stringContaining("手柄为粉色"));
  });

  it("keeps a gift-box claim auxiliary when product details are already confirmed", async () => {
    const productClaims = [
      { id: "1", text: "刷头为圆角长方形", category: "shape" as const, source: "image_visible" as const },
      { id: "2", text: "刷毛为多簇排布", category: "layout" as const, source: "image_visible" as const },
      { id: "3", text: "手柄中部有收窄弧度", category: "shape" as const, source: "image_visible" as const },
      { id: "4", text: "礼盒装", category: "feature" as const, source: "image_text" as const }
    ];
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({ scripts: rawScripts.map((script) => ({ ...script, text: "内容过短" })) })) };
    const scripts = await generateScripts({ claims: productClaims, price: 29.9, positioning: "quality" }, ark);

    expect(scripts.join(" ")).not.toContain("礼盒装");
    expect(ark.complete).toHaveBeenCalledWith(expect.not.stringContaining("礼盒装"));
  });

  it("never exposes evidence-analysis wording in the spoken script", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({ scripts: rawScripts.map((script) => ({ ...script, text: "内容过短" })) })) };
    const scripts = await generateScripts({ claims, price: 29.9, positioning: "quality" }, ark);

    expect(scripts.map((script) => script.text).join(" ")).not.toMatch(/图上能确认|镜头里能|图片可见|包装.*显示|包装.*写着/);
  });

  it("uses a warm first-person voice in every spoken script", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({ scripts: rawScripts.map((script) => ({ ...script, text: "内容过短" })) })) };
    const scripts = await generateScripts({ claims, price: 29.9, positioning: "quality" }, ark);

    expect(scripts.every((script) => script.text.includes("我"))).toBe(true);
    expect(scripts.map((script) => script.text).join(" ")).not.toContain("主播");
  });

  it("gives fallback scripts distinct life-scene openings and varied price placement", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({ scripts: rawScripts.map((script) => ({ ...script, text: "内容过短" })) })) };
    const scripts = await generateScripts({ claims, price: 29.9, positioning: "low_price" }, ark);

    const openings = scripts.map((script) => script.text.split("。")[0]);
    expect(new Set(openings).size).toBe(8);
    expect(scripts.map((script) => script.text).join(" ")).not.toMatch(/我不听太多花哨说法/);
    expect(scripts.every((script) => script.text.includes("29.9元"))).toBe(true);
    expect(new Set(scripts.map((script) => script.text.indexOf("29.9元") < script.text.length * 0.34 ? "opening" : script.text.indexOf("29.9元") > script.text.length * 0.66 ? "ending" : "middle")).size).toBeGreaterThan(1);
    expect(scripts.map((script) => script.text).join(" ")).toMatch(/晨起|饭后|出差|闺蜜|换牙刷/);
  });

  it("does not reuse the same bridge wording across fallback scripts", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({ scripts: rawScripts.map((script) => ({ ...script, text: "内容过短" })) })) };
    const scripts = await generateScripts({ claims, price: 29.9, positioning: "quality" }, ark);
    const allText = scripts.map((script) => script.text).join(" ");

    expect(allText).not.toMatch(/我会重点看|不是只听一句“好用”就算了|我觉得这款的重点是/);
    expect(scripts.every((script) => script.text.includes("刷头为长方形") || script.text.includes("手柄为绿色"))).toBe(true);
  });
});
