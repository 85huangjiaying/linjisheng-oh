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
    expect(scripts.every((script) => script.text.includes("29.9"))).toBe(true);
  });

  it("removes unsupported effects, material, reviews and scarcity", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({ scripts: rawScripts.map((script) => ({
      ...script, text: "硅胶手柄护龈，99%好评，明天截止仅剩200件，刷头为长方形，到手价29.9元"
    })) })) };
    const scripts = await generateScripts({ claims, price: 29.9, positioning: "quality" }, ark);
    expect(scripts.join(" ")).not.toMatch(/硅胶|护龈|好评|明天截止|仅剩/);
  });

  it("keeps a creative theme but never treats it as a product fact", async () => {
    const ark = { complete: vi.fn().mockResolvedValue(JSON.stringify({ scripts: rawScripts })) };
    const scripts = await generateScripts({ claims, price: 29.9, positioning: "quality", creativeDirection: "情人节送礼" }, ark);
    expect(scripts.some((script) => script.text.includes("情人节送礼"))).toBe(true);
    expect(scripts.join(" ")).not.toContain("德国进口");
  });
});
