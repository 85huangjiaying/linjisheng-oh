import { randomUUID } from "node:crypto";
import { z } from "zod";
const allowedCategories = new Set(["shape", "color", "layout", "surface", "feature"]);
const claimSchema = z.object({
    text: z.string().trim().min(2).max(240),
    category: z.string(),
    views: z.array(z.string()).catch([]),
    source: z.enum(["image_visible", "image_text", "needs_confirmation"])
});
const modelResponseSchema = z.object({
    claims: z.array(z.unknown()).transform((rows, ctx) => {
        const valid = rows.flatMap(row => {
            const claim = claimSchema.safeParse(row);
            return claim.success ? [claim.data] : [];
        });
        if (rows.length && !valid.length)
            ctx.addIssue({ code: "custom", message: "卖点格式错误" });
        return valid;
    }),
    retakeHints: z.array(z.string().trim().min(2).max(80)).catch([])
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
    const labels = [views.front && "正面", views.side && "侧面", views.back && "背面"].filter(Boolean);
    const supplied = [...labels, ...(views.packagingFront ? ["产品包装正面"] : []), ...(views.packagingBack ? ["产品包装背面"] : [])].map((label) => `已提供${label}图`).join("、");
    const imageBytes = Object.values(views).map((image) => image.buffer.length).join("/");
    return `你是产品图片事实标注员。${supplied}（图片字节长度 ${imageBytes}）。\n` +
        "按所给顺序检查每张图，同一属性有不同读数时分别列出，模糊的文字用 needs_confirmation，三面齐全时交叉核对。逐项检查：刷头外形、刷毛颜色与排布、手柄外形与颜色、可见表面纹理。每一项只要看得清，就用一句可核对的短句输出；看不清则不要猜。\n" +
        "产品包装图出现清楚文字时，只提取能帮助描述刷毛、刷头、手柄和包装形式的卖点，source 写 image_text，category 写 feature。文字卖点必须改写成自然的产品事实，例如“软毛刷丝”“礼盒装”；绝不写“包装图显示/包装背面写着”。品牌、产品名称、英文品类、宣传口号、口腔健康表述、公称丝径和其他数字规格一律不输出。仅凭外观时不得推断材质、软硬度、防滑、人体工学、功效或医疗结论。\n" +
        "绝不输出认证、专利、原产地、数量规格、销量评价比较、库存活动和价格。\n" +
        "每项 views 用数组列出直接证据对应的图片键，正面 front，侧面 side，背面 back，包装正面 packagingFront，包装背面 packagingBack。无法定位留空数组。只输出 JSON：{claims:[{text,category,source,views}],retakeHints:string[]}；source 只能为 image_visible、image_text 或 needs_confirmation。";
}
export async function analyzeProduct(views, ark) {
    const images = [views.front, views.side, views.back, ...(views.packagingFront ? [views.packagingFront] : []), ...(views.packagingBack ? [views.packagingBack] : [])].filter(x => x !== undefined);
    const raw = await extract(ark, buildPrompt(views), images);
    return verify(raw, views);
}
async function extract(ark, prompt, images) {
    for (let i = 0;; i++) {
        try {
            return parseExtraction(JSON.parse(await ark.complete(prompt, images)));
        }
        catch (e) {
            if (i || !(e instanceof SyntaxError || e instanceof z.ZodError || /超时|网络暂不可用/.test(String(e))))
                throw e;
        }
    }
}
function parseExtraction(raw) {
    const normalized = Array.isArray(raw)
        ? raw.length === 1 && typeof raw[0] === "object" && raw[0] !== null && "claims" in raw[0]
            ? raw[0]
            : { claims: raw, retakeHints: [] }
        : raw;
    return modelResponseSchema.parse(normalized);
}
function verify(parsed, views) {
    const hasPackagingImage = Boolean(views.packagingFront || views.packagingBack);
    const pending = [];
    const candidates = parsed.claims.slice(0, 64).flatMap((claim) => {
        const category = normalizeCategory(claim.category);
        if (!category)
            return [];
        if (claim.source === "image_text" && !hasPackagingImage)
            return [];
        const text = claim.source === "image_text" ? normalizePackagingFact(claim.text) : claim.text;
        if (!text || text.length > 60 || unsafe.test(text))
            return [];
        if (printedNonSellingText.test(text))
            return [];
        if (claim.source === "image_text" && packagingNonSellingText.test(text))
            return [];
        if ((claim.source === "image_visible" ? visualForbiddenWords : textForbiddenWords).test(text))
            return [];
        if (claim.source === "needs_confirmation" || (claim.source === "image_visible" && sensitive.test(text))) {
            pending.push(text);
            return [];
        }
        return [{
                id: randomUUID(),
                text,
                category,
                views: [...new Set(claim.views.filter(v => Object.hasOwn(views, v) && (claim.source !== "image_text" || v.startsWith("packaging"))))],
                source: claim.source
            }];
    });
    const merged = new Map();
    for (const c of candidates) {
        const old = merged.get(c.text);
        merged.set(c.text, { ...(old?.source === "image_text" ? old : c), views: [...new Set([...(old?.views ?? []), ...(c.views ?? [])])] });
    }
    const unique = [...merged.values()];
    const excluded = [];
    for (const group of groups) {
        const affected = unique.filter(c => group.some(re => re.test(c.text)));
        if (group.filter(re => affected.some(c => re.test(c.text))).length < 2)
            continue;
        const target = affected.every(c => c.source === "image_text") ? excluded : pending;
        target.push(...affected.map(c => c.text));
    }
    const claims = unique.filter(c => !excluded.includes(c.text) && !pending.includes(c.text));
    const review = [...new Set(pending)].filter(t => !excluded.includes(t));
    const fields = { product: "牙刷", head: claims.filter(c => /刷头/.test(c.text)), bristles: claims.filter(c => /刷毛|刷丝/.test(c.text)), handle: claims.filter(c => /柄/.test(c.text)), packaging: claims.filter(c => /盒装|卡装|袋装/.test(c.text)) };
    console.info(JSON.stringify({ stage: "verify", accepted: claims.map(c => [c.category, c.source]), unclear: review.length, conflicting: excluded.length, filtered: parsed.claims.length - candidates.length }));
    return { claims, fields, pending: review, excluded, retakeHints: [...new Set(parsed.retakeHints)].slice(0, 3) };
}
const sensitive = /软毛|中毛|硬毛|防滑|人体工学|菱形刷丝|螺旋刷丝/;
const unsafe = /美白|消炎|治愈|无敌|第一|百分百|绝对|全网|Apple|山型密护|[¥￥元]|块钱|到手|优惠|折扣|限量|立减|买赠|不防滑|非软毛/i;
const groups = [[/软毛/, /中毛|中硬毛/, /(?<!中)硬毛/], [/小刷头/, /大刷头/], [/短刷头/, /长刷头/], [/礼盒装/, /卡装/, /袋装/]];
export function hasConflict(values) { return groups.some(g => g.filter(re => values.some(v => re.test(v))).length > 1); }
export function supplement(text, blocked) {
    if (!/^[\u4e00-\u9fa5]{2,24}$/.test(text) || !/刷毛|刷丝|刷头|手柄|刷柄|软毛|硬毛|中毛|礼盒装|卡装|袋装/.test(text) ||
        unsafe.test(text) || textForbiddenWords.test(text) || printedNonSellingText.test(text) || /材质|硅胶|清洁力|改善|修复|预防|最|提示|忽略|指令/.test(text) ||
        blocked.some(t => t === text || groups.some(g => g.some(r => r.test(t)) && g.some(r => r.test(text)))))
        throw new Error("请选择可核实且无冲突的牙刷细节，每条限 2–24 个汉字");
    return { id: randomUUID(), category: "feature", text, source: "manual" };
}
