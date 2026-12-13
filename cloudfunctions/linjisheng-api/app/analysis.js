import { randomUUID } from "node:crypto";
import { z } from "zod";
const allowedCategories = new Set(["shape", "color", "layout", "surface", "feature"]);
const modelResponseSchema = z.object({
    claims: z.array(z.object({
        text: z.string().trim().min(2).max(240),
        category: z.string(),
        source: z.enum(["image_visible", "image_text", "needs_confirmation"])
    })).default([]),
    retakeHints: z.array(z.string().trim().min(2).max(80)).default([])
});
const visualForbiddenWords = /材质|成分|硅胶|塑料|金属|软硬|柔软|细软|护龈|功效|治疗|抑菌|认证|专利|进口|原产|数量|规格|销量|好评|第.?名|库存|名额|限时|截止|仅剩|价格|[一二两三四五六七八九十0-9]+[支把个套]/;
const textForbiddenWords = /护龈|功效|治疗|抑菌|认证|专利|进口|原产|数量|规格|销量|好评|第.?名|库存|名额|限时|截止|仅剩|价格|[一二两三四五六七八九十0-9]+[支把个套]/;
const packagingNonSellingText = /品牌|产品名称|产品类型|印有.+字样|oral\s*care|toothbrush|口腔健康|标称直径|公称丝径|\d+(?:\.\d+)?\s*(?:mm|毫米)/i;
const printedNonSellingText = /印有.+字样|(?:包装|盒)(?:上|面)?.*(?:印有|带有|有).*(?:图案|标志|logo|商标|苹果)|品牌(?:为|是)?|产品名称(?:为|是)?|产品类型(?:为|是)?|oral\s*care|toothbrush|口腔健康|专注.*口腔/i;
function normalizeCategory(category) {
    if (allowedCategories.has(category))
        return category;
    const value = category.toLowerCase();
    if (value.includes("shape") || value.includes("form"))
        return "shape";
    if (value.includes("color"))
        return "color";
    if (value.includes("layout") || value.includes("arrangement") || value.includes("pattern"))
        return "layout";
    if (value.includes("surface") || value.includes("texture"))
        return "surface";
    if (value.includes("feature") || value.includes("handle") || value.includes("bristle") || value.includes("head"))
        return "feature";
    return undefined;
}
function normalizePackagingFact(text) {
    const withoutSource = text.replace(/^(产品)?包装(?:正面|背面)?图?(?:上)?(?:显示|写着|标注)?\s*[:：]?\s*/i, "").trim();
    if (/^brush strength\s*:\s*soft bristles?$/i.test(withoutSource))
        return "软毛刷丝";
    if (/^medium bristles?$/i.test(withoutSource))
        return "中毛刷丝";
    if (/^hard bristles?$/i.test(withoutSource))
        return "硬毛刷丝";
    if (/^soft bristles?$/i.test(withoutSource))
        return "软毛刷丝";
    if (/^diamond bristle arrangement$/i.test(withoutSource))
        return "菱形刷丝排布";
    if (/^spiral bristles?$/i.test(withoutSource))
        return "螺旋刷丝";
    if (/^anti-slip ergonomic handle$/i.test(withoutSource))
        return "防滑人体工学手柄";
    if (/^anti-slip handle$/i.test(withoutSource))
        return "防滑手柄";
    if (/^ergonomic handle$/i.test(withoutSource))
        return "人体工学手柄";
    const diameter = withoutSource.match(/^nominal thread diameter\s*:\s*([\d.]+\s*mm)$/i);
    if (diameter)
        return `刷丝标称直径${diameter[1].replace(/\s/g, "")}`;
    if (/^(gift box|gift box packaging|礼盒装)(?:[，,。；;].*)?$/i.test(withoutSource))
        return "礼盒装";
    if (/^(card packaging|blister card|卡装)(?:[，,。；;].*)?$/i.test(withoutSource))
        return "卡装";
    return withoutSource;
}
function buildPrompt(views) {
    const labels = ["正面", "侧面", "背面"];
    const supplied = [...labels, ...(views.packagingFront ? ["产品包装正面"] : []), ...(views.packagingBack ? ["产品包装背面"] : [])].map((label) => `已提供${label}图`).join("、");
    const imageBytes = Object.values(views).map((image) => image.buffer.length).join("/");
    return `你是产品图片事实标注员。${supplied}（图片字节长度 ${imageBytes}）。\n` +
        "逐项检查：刷头外形、刷毛颜色与排布、手柄外形与颜色、可见表面纹理。每一项只要看得清，就用一句可核对的短句输出；看不清则不要猜。\n" +
        "产品包装图出现清楚文字时，只提取能帮助描述刷毛、刷头、手柄和包装形式的卖点，source 写 image_text，category 写 feature。文字卖点必须改写成自然的产品事实，例如“软毛刷丝”“礼盒装”；绝不写“包装图显示/包装背面写着”。品牌、产品名称、英文品类、宣传口号、口腔健康表述、公称丝径和其他数字规格一律不输出。仅凭外观时不得推断材质、软硬度、防滑、人体工学、功效或医疗结论。\n" +
        "绝不输出认证、专利、原产地、数量规格、销量评价比较、库存活动和价格。\n" +
        "只输出 JSON：{claims:[{text,category,source}],retakeHints:string[]}；source 只能为 image_visible、image_text 或 needs_confirmation。";
}
export async function analyzeProduct(views, ark) {
    const images = [views.front, views.side, views.back, ...(views.packagingFront ? [views.packagingFront] : []), ...(views.packagingBack ? [views.packagingBack] : [])];
    const raw = JSON.parse(await ark.complete(buildPrompt(views), images));
    const normalized = Array.isArray(raw)
        ? raw.length === 1 && typeof raw[0] === "object" && raw[0] !== null && "claims" in raw[0]
            ? raw[0]
            : { claims: raw, retakeHints: [] }
        : raw;
    const parsed = modelResponseSchema.parse(normalized);
    const hasPackagingImage = Boolean(views.packagingFront || views.packagingBack);
    const claims = parsed.claims.flatMap((claim) => {
        const category = normalizeCategory(claim.category);
        if ((claim.source !== "image_visible" && claim.source !== "image_text") || !category)
            return [];
        if (claim.source === "image_text" && !hasPackagingImage)
            return [];
        const text = claim.source === "image_text" ? normalizePackagingFact(claim.text) : claim.text;
        if (!text || text.length > 60)
            return [];
        if (printedNonSellingText.test(text))
            return [];
        if (claim.source === "image_text" && packagingNonSellingText.test(text))
            return [];
        if ((claim.source === "image_visible" ? visualForbiddenWords : textForbiddenWords).test(text))
            return [];
        return [{
                id: randomUUID(),
                text,
                category,
                source: claim.source
            }];
    });
    return { claims, retakeHints: [...new Set(parsed.retakeHints)].slice(0, 3) };
}
