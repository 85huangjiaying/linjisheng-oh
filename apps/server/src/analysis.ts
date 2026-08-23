import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { ArkClient, ThreeViews, VisibleCategory, VisibleClaim } from "./types.js";

const allowedCategories = new Set<VisibleCategory>(["shape", "color", "layout", "surface"]);

const modelResponseSchema = z.object({
  claims: z.array(z.object({
    text: z.string().trim().min(2).max(60),
    category: z.string(),
    source: z.enum(["image_visible", "needs_confirmation"])
  })).default([]),
  retakeHints: z.array(z.string().trim().min(2).max(80)).default([])
});

const forbiddenWords = /材质|成分|硅胶|塑料|金属|软硬|柔软|细软|护龈|功效|治疗|抑菌|认证|专利|进口|原产|数量|规格|销量|好评|第.?名|库存|名额|限时|截止|仅剩|价格/;

function buildPrompt(views: ThreeViews): string {
  const labels = ["正面", "侧面", "背面"];
  const supplied = labels.map((label) => `已提供${label}图`).join("、");
  const imageBytes = Object.values(views).map((image) => image.buffer.length).join("/");
  return `你是产品图片事实标注员。${supplied}（图片字节长度 ${imageBytes}）。\n` +
    "只提取肉眼能直接看见的形状、颜色、结构排布、表面视觉细节。\n" +
    "绝不推断材质、软硬度、功效或医疗结论、认证、专利、原产地、数量规格、销量评价比较、库存活动和价格。\n" +
    "只输出 JSON：{claims:[{text,category,source}],retakeHints:string[]}；source 只能为 image_visible 或 needs_confirmation。";
}

export async function analyzeProduct(
  views: ThreeViews,
  ark: ArkClient
): Promise<{ claims: VisibleClaim[]; retakeHints: string[] }> {
  const parsed = modelResponseSchema.parse(JSON.parse(await ark.complete(buildPrompt(views), [views.front, views.side, views.back])));
  const claims = parsed.claims.flatMap((claim): VisibleClaim[] => {
    if (claim.source !== "image_visible" || !allowedCategories.has(claim.category as VisibleCategory)) return [];
    if (forbiddenWords.test(claim.text)) return [];
    return [{
      id: randomUUID(),
      text: claim.text,
      category: claim.category as VisibleCategory,
      source: "image_visible"
    }];
  });

  return { claims, retakeHints: [...new Set(parsed.retakeHints)].slice(0, 3) };
}
