import { z } from "zod";
import type { ArkClient, VisibleClaim } from "./types.js";

const angleNames = ["可见细节", "使用场景", "问题切入", "到手价", "品质定位", "送礼", "选择", "收束行动"] as const;
const forbidden = /硅胶|材质|成分|软硬|柔软|细软|护龈|治疗|抑菌|认证|专利|进口|原产|销量|好评|第.?名|库存|名额|限时|截止|仅剩|对比|领先/g;
const modelSchema = z.object({ scripts: z.array(z.object({ angle: z.string(), text: z.string().min(1) })) });

export type Script = { id: string; angle: string; durationSeconds: number; text: string };
export type GenerateInput = {
  claims: VisibleClaim[];
  price: number;
  positioning: "low_price" | "quality";
  creativeDirection?: string;
};

export async function generateScripts(input: GenerateInput, ark: ArkClient): Promise<Script[]> {
  if (!Number.isFinite(input.price) || input.price <= 0) throw new Error("到手价必须大于 0");
  if (input.claims.length === 0) throw new Error("没有可用于文案的图片可见事实，请重新拍摄产品图");
  const facts = input.claims.map((claim) => claim.text);
  const prompt = `只使用这些图片可见事实：${facts.join("；")}。到手价：${input.price}元。定位：${input.positioning}。` +
    `创意方向：${input.creativeDirection ?? "无"}。生成8条 JSON 文案，角度依次为：${angleNames.join("、")}。` +
    "禁止材质、功效、认证、销量评价、比较、库存、限时限量等无依据内容。";
  const parsed = modelSchema.parse(JSON.parse(await ark.complete(prompt)));
  if (parsed.scripts.length !== 8) throw new Error("模型未生成完整 8 条文案，请重试");

  return angleNames.map((angle, index) => {
    const source = parsed.scripts[index]?.text ?? "";
    const text = normalizeText(source, facts, input.price, angle, input.positioning, input.creativeDirection);
    return { id: `script-${index + 1}`, angle, text, durationSeconds: estimateSeconds(text) };
  });
}

function normalizeText(source: string, facts: string[], price: number, angle: string, positioning: GenerateInput["positioning"], creativeDirection?: string): string {
  const safeFacts = facts.join("，");
  const cleaned = source.replace(forbidden, "").replace(/\s+/g, " ").trim();
  const allowedFactPresent = facts.some((fact) => cleaned.includes(fact));
  const base = allowedFactPresent ? cleaned : `${safeFacts}，到手价${price}元。`;
  const leading = positioning === "low_price" ? `到手价${price}元，` : `${facts[0]}，`;
  const themed = angle === "送礼" && creativeDirection ? `${creativeDirection}场景下，${base}` : base;
  return `${leading}${themed}`.replace(/(到手价\d+(?:\.\d+)?元，){2}/, `到手价${price}元，`);
}

function estimateSeconds(text: string): number {
  return Math.max(30, Math.min(45, Math.round(text.replace(/\s/g, "").length / 4.2)));
}
