import { z } from "zod";
import type { ArkClient, VisibleClaim } from "./types.js";

const angleNames = ["新奇细节", "晨起清洁", "换新提醒", "实惠选择", "社交准备", "细节安心", "反差种草", "实在推荐"] as const;
const forbidden = /硅胶|材质|成分|软硬|柔软|细软|护龈|治疗|抑菌|消毒|认证|专利|进口|原产|销量|好评|第.?名|库存|名额|限时|截止|仅剩|对比|领先|最好|最强|第一|百分百|百分之|保证|永久|绝对|全网|闭眼入|[一二两三四五六七八九十0-9]+[支把个套]|low_price|quality/g;
const analysisWording = /图上能确认|镜头里能(?:看到|确认)|图片可见|包装(?:正面|背面)?图?(?:上)?(?:显示|写着|标注)/g;
const modelScriptSchema = z.object({
  angle: z.string(),
  text: z.string().optional(),
  content: z.string().optional(),
  copy: z.string().optional()
}).transform((script) => ({ ...script, text: script.text ?? script.content ?? script.copy ?? "" }));


export type Script = { id: string; angle: string; durationSeconds: number; text: string };
export type GenerateInput = {
  claims: VisibleClaim[];
  price?: number;
  excluded?: string[];
  positioning: "low_price" | "quality";
  creativeDirection?: string;
};

function formatPrice(price: number): string {
  return new Intl.NumberFormat("zh-CN", { useGrouping: false, maximumFractionDigits: 2 }).format(price);
}

function selectNarrativeFacts(claims: VisibleClaim[]): string[] {
  const productDetails = claims.filter((claim) =>
    claim.category !== "color" && claim.category !== "surface" && !/^(礼盒装|卡装|袋装)$/.test(claim.text)
  );
  const structural = claims.filter((claim) => claim.category !== "color" && claim.category !== "surface");
  return (productDetails.length >= 2 ? productDetails : structural.length >= 2 ? structural : claims).map((claim) => claim.text);
}

export async function generateScripts(input: GenerateInput, ark: ArkClient): Promise<Script[]> {
  if (input.price !== undefined && (!Number.isFinite(input.price) || input.price <= 0 || Number(input.price.toFixed(2))!==input.price)) throw new Error("到手价必须大于 0");
  if (input.claims.length === 0) throw new Error("没有可用于文案的图片可见事实，请重新拍摄产品图");
  const facts = [...new Set(selectNarrativeFacts(input.claims.filter(c=>c.category!=="color")))];
  if (!facts.length) throw new Error("没有可用于文案的结构卖点，请补充刷头或手柄细节");
  const priceText = input.price ? formatPrice(input.price) : "";
  const priceRule = !priceText ? "未填价格，不写金额、价格句或优惠，定位仅影响语气。" : input.positioning === "low_price"
    ? `低价型价格规则：8条每条都必须自然出现准确金额“${priceText}元”，不得省略或改成其他价格；价格可放在开头、中段或结尾，句式和位置都要错开，不得8条统一用“到手价”开头。`
    : `品质型价格规则：优先讲已确认的品质细节，不要求每条出现价格；如需提价格，只能准确写“${priceText}元”，不得出现其他金额。`;
  const prompt = `只使用这些图片可见事实：${facts.join("；")}。真实价格：${priceText ? priceText+"元":"未提供"}。定位：${input.positioning}。` +
    `创意方向：${input.creativeDirection ?? "无"}。生成8条 JSON 文案，角度依次为：${angleNames.join("、")}。` +
    "证据充足时每条写120到145个中文字符，约30到35秒；使用亲切第一人称种草口吻。8条围绕四种原创成交结构各做两条：新奇细节、换新提醒、社交准备、反差种草；每条的生活场景、开头、细节顺序和收尾必须不同。可以写晨起、饭后、出差、合租、闺蜜互相种草、定期更换等情境，但不得虚构我、家人或顾客的使用反馈。可以提醒按巴氏刷牙法刷牙，但不得称为消毒法，也不得承诺清洁、护龈或其他功效。不得照抄任何达人原句，不得出现“主播”一词。" +
    priceRule +
    "每条逐字引用最多三项已选事实，不足三项可复用，宁可缩短也不要凑字数，首句为三秒钩子，八条正文不得重复，不得使用未给定的产品事实；颜色和普通外观不作为凑字数内容，除非创意方向明确要求配色、送礼或分款。" +
    "禁止材质、功效、认证、绝对化承诺、销量评价、比较、库存、限时限量等无依据内容。返回 JSON {scripts:[{angle,text}]}。";
  let rows:unknown[]=[];
  for(let attempt=0;attempt<2;attempt++){
    try {
      const raw=JSON.parse(await ark.complete(prompt));
      rows=Array.isArray(raw)?raw:raw?.scripts;
      if(!Array.isArray(rows)||!rows.some(row=>modelScriptSchema.safeParse(row).data?.text.trim())) throw new SyntaxError();
      break;
    } catch(e) {
      if(!(e instanceof SyntaxError || /暂不可用|超时/.test(String(e))&&!/权限|额度/.test(String(e)))) throw e;
      rows=[];
    }
  }
  const parsed={scripts:rows.slice(0,8).map(row=>modelScriptSchema.safeParse(row).data)};
  const theme = input.creativeDirection?.match(/开学季|情人节|出差|旅行|送礼|家庭|宿舍/)?.[0];
  function valid(text:string) {
    const rest=input.price?text.replaceAll(formatPrice(input.price)+"元",""):text;
    return !input.excluded?.some(t=>text.includes(t)) && !text.match(forbidden) &&
      !/美白|治愈|消炎|修复|牙龈出血|全网|最低|限量|优惠|打折|原价|买一送|印有|苹果图案|Apple|山型密护|公称丝径|[0-9¥￥元]|块钱|[一二三四五六七八九十两]+块/i.test(rest) &&
      (input.price!==undefined || !/价格|便宜|到手|划算|低价|预算|性价比|实惠|省钱|不贵|价位|价钱|折扣|特价|售价|几块|十几块|超值|物美价廉/.test(text)) &&
      !(text.match(/中硬毛|软毛|中毛|硬毛|菱形|螺旋|防滑|人体工学|礼盒|卡装|袋装|加长|加宽|磨圆|小刷头|大刷头|长刷头|密毛|竹炭|纳米|尼龙|高密|波浪形/g)??[]).some(t=>!facts.some(f=>f.includes(t)));
  }

  const usedTexts = new Set<string>();
  const placementCounts = { opening: 0, middle: 0, ending: 0 };
  const results = angleNames.map((angle, index) => {
    const source = parsed.scripts[index]?.text ?? "";
    const fact = facts[index % facts.length];
    let text = normalizeText(valid(source)?source:"", facts, fact, input.price, angle, input.positioning, theme);
    if (input.price && input.positioning === "low_price") {
      let placement = pricePlacement(text, input.price);
      if (placementCounts[placement] >= 3) {
        text = fallbackText(fact, input.price, angle, input.positioning, theme, facts, leastUsedPlacement(placementCounts));
        placement = pricePlacement(text, input.price);
      }
      if (usedTexts.has(text)) {
        text = fallbackText(fact, input.price, angle, input.positioning, theme, facts, leastUsedPlacement(placementCounts));
        placement = pricePlacement(text, input.price);
      }
      placementCounts[placement]++;
    }
    if ((!input.price || input.positioning !== "low_price") && usedTexts.has(text)) {
      text = fallbackText(fact, input.price, angle, input.positioning, theme, facts);
    }
    if(!valid(text)) text=fallbackText(fact,input.price,angle,input.positioning,undefined,facts);
    if(!valid(text)||usedTexts.has(text)||!facts.some(f=>text.includes(f))||(input.price&&input.positioning==="low_price"&&!text.includes(formatPrice(input.price)+"元"))) return null;
    usedTexts.add(text);
    return { id: `script-${index + 1}`, angle, text, durationSeconds: estimateSeconds(text) };
  }).filter(s=>s!==null);
  if(!results.length) throw new Error("没有可用于文案的安全卖点，请重新核对");
  return results;
}

function normalizeText(source: string, facts: string[], fallbackFact: string, price: number | undefined, angle: string, positioning: GenerateInput["positioning"], creativeDirection?: string): string {
  const cleaned = source.replace(forbidden, "").replace(analysisWording, "").replace(/定位\s*[:：]\s*(?=[，。；、]|$)/g, "").replace(/\s+/g, " ").trim();
  const visibleFactCount = facts.filter((fact) => cleaned.includes(fact)).length;
  const requiredFacts = Math.min(2, facts.length);
  const expectedPrice = price ? formatPrice(price)+"元" : "";
  const mentionsExpectedPrice = !expectedPrice || cleaned.includes(expectedPrice);
  const moneyMentions = cleaned.match(/(?:￥|¥)?\s*\d+(?:\.\d{1,2})?\s*(?:元|块(?:钱)?)/g) ?? [];
  const hasUnexpectedPrice = moneyMentions.some((mention) => {
    const amount = mention.match(/\d+(?:\.\d{1,2})?/);
    return !amount || Number(amount[0]) !== price;
  });
  const priceValid = !hasUnexpectedPrice && (positioning !== "low_price" || mentionsExpectedPrice);
  if (cleaned.length < (facts.length < 3 ? 45 : 120) || cleaned.length > 155 || visibleFactCount < requiredFacts || !cleaned.includes("我") || !priceValid) return fallbackText(fallbackFact, price, angle, positioning, creativeDirection, facts);
  return cleaned;
}

type PricePlacement = "opening" | "middle" | "ending";

function pricePlacement(text: string, price: number): PricePlacement {
  const index = text.indexOf(`${formatPrice(price)}元`);
  const ratio = index / Math.max(text.length, 1);
  return ratio < 0.34 ? "opening" : ratio > 0.66 ? "ending" : "middle";
}

function leastUsedPlacement(counts: Record<PricePlacement, number>): PricePlacement {
  return (["opening", "middle", "ending"] as const).reduce((least, placement) => counts[placement] < counts[least] ? placement : least, "opening");
}

function fallbackText(fact: string, price: number | undefined, angle: string, positioning: GenerateInput["positioning"], creativeDirection?: string, facts: string[] = [fact], requestedPlacement?: PricePlacement): string {
  const scenes: Record<string, { hook: string; detailLead: string; reason: string; support: string; ending: string }> = {
    "新奇细节": { hook: "我早上赶着出门时，最怕刷牙这件小事还要磨蹭", detailLead: "像这种每天都碰到的东西，细节我更愿意直接摊开说：", reason: "这些结构搭在一起，早上拿起来不会觉得手忙脚乱", support: "东西不一定要说得多厉害，早晚拿起来顺不顺手，自己最有感觉", ending: "每天顺手的小东西，选对细节才省心" },
    "晨起清洁": { hook: "我早起收拾好再出门，会特别在意随手用的东西顺不顺手", detailLead: "这支我先注意到的是：", reason: "刷牙的几分钟里，刷头和手柄的配合会直接影响我拿着是否自然", support: "放在洗手台上天天都能碰到，简单、好拿、好操作才会让我愿意一直用", ending: "用起来舒服，才是我愿意一直留在洗手台上的原因" },
    "换新提醒": { hook: "我定期换牙刷时，会顺手看看有没有更适合自己习惯的款", detailLead: "我会把这几个地方放在一起比较：", reason: "我平时刷牙会按巴氏刷牙法慢慢刷，所以握着顺不顺手对我很重要", support: "选牙刷不用把简单的事情搞复杂，自己手里拿着舒服，刷牙的过程自然就更愿意认真做", ending: "不用刻意追求复杂，合适自己的才容易坚持" },
    "实惠选择": { hook: "我跟室友一起住过才知道，洗手台上的日用品越简单越要挑对", detailLead: "别看它是个小件，真正天天用到的是这些地方：", reason: "刷头、刷毛和手柄各有自己的作用，搭在一起才是日常顺不顺手", support: "尤其是早晚都要接触的牙刷，外观之外，手上和嘴里接触到的体验更不能忽略", ending: "把日常步骤做得轻松一点，我觉得就很值" },
    "社交准备": { hook: "我和朋友约饭前，总会把洗漱这些小事收拾得利索一点", detailLead: "这一支从外形到手柄，我留意的是：", reason: "早上准备出门时，顺手的设计能少一点来回调整的感觉", support: "不是为了听别人夸什么，而是自己出门前把细节安排妥当，心里会更从容", ending: "细节合适，忙起来也不会觉得别扭" },
    "细节安心": { hook: "我以前买牙刷总是随手拿，后来才发现刷头和手柄的感觉差很多", detailLead: "所以现在挑的时候，我会把产品本身拆开看：", reason: "刷头的轮廓、刷毛的排列和手柄的形状，都是握上手就能感受到的差别", support: "早晚这几分钟不用着急把话说满，关键是自己拿着、用着觉得自然舒服", ending: "这类每天两次都要碰到的东西，舒服自然比复杂更重要" },
    "反差种草": { hook: "闺蜜问我牙刷怎么选，我会把细节放大给她看", detailLead: "比如这支牙刷：", reason: "产品把刷头、刷毛和手柄做到位，日常用起来才不会只是看着好看", support: "真正会让人记住的，往往是每天用的时候不费劲，而不是听到一串漂亮形容词", ending: "像这种实用小物，聊到细节才是真的会种草" },
    "实在推荐": { hook: "我给你说句实在的，牙刷不是贵一点就一定更适合", detailLead: "我更在意的是它实际做了哪些细节：", reason: "这些地方不是摆设，早晚刷牙时拿在手上、用在嘴里的感觉都会不一样", support: "日用品挑得再多，最后还是回到自己的刷牙习惯和手感上，别为了营销词给自己增加负担", ending: "把自己在意的几点对上，再决定要不要试就行" }
  };
  const start = Math.max(0, angleNames.indexOf(angle as typeof angleNames[number]));
  const requiredFacts = Math.min(3, facts.length);
  const details = Array.from({ length: requiredFacts }, (_, index) => facts[(start + index) % facts.length]).join("；");
  const scene = scenes[angle] ?? scenes["可见细节"];
  const theme = angle === "反差种草" && creativeDirection ? `放在${creativeDirection}这个时候，` : "";
  const parts = [!price && start===7 ? "我挑日用品有个小习惯，先想想自己怎么用" : scene.hook, `${theme}${scene.detailLead}${details}`, scene.reason, scene.support, scene.ending];
  const conciseSupports = [
    "日常用品，顺手更重要",
    "按自己的习惯选就好",
    "定期换新，挑合适自己的",
    "把日常用品选合适就好",
    "出门前顺手就好",
    "细节合适，用着更自然",
    "实用细节比夸张话更重要",
    "把在意的细节对上就好"
  ];
  if (price && positioning === "low_price") {
    const priceSentences = [
      `这支牙刷到手${formatPrice(price)}元`,
      `价格也说清楚，这款${formatPrice(price)}元`,
      `这款实际到手${formatPrice(price)}元`,
      `预算先摆出来，${formatPrice(price)}元`,
      `现在这款是${formatPrice(price)}元`,
      `我看中的价格是${formatPrice(price)}元`,
      `按这个价格，${formatPrice(price)}元`,
      `最后把价格交代一下：${formatPrice(price)}元`
    ];
    const insertionIndexes: Record<PricePlacement, number> = { opening: 0, middle: 2, ending: parts.length - 1 };
    const placement = requestedPlacement ?? (["opening", "middle", "ending", "opening", "ending", "opening", "middle", "ending"] as const)[start];
    parts.splice(insertionIndexes[placement], 0, priceSentences[start]);
  }
  if (facts.length<3 || parts.join("。").length>154) parts.splice(parts.indexOf(scene.support),1);
  if(parts.join("。").length>154) parts.splice(parts.indexOf(scene.reason),1);
  return `${parts.join("。")}。`;
}

function estimateSeconds(text: string): number {
  return Math.round(text.replace(/\s/g, "").length / 4.2);
}
