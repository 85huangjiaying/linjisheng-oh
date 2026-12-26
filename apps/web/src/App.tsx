import { useState } from "react";
import { optimizeImageForUpload } from "./image-utils.js";
import { postJson } from "./request.js";

type RequiredView = "front" | "side" | "back";
type UploadSlot = RequiredView | "packagingFront" | "packagingBack";
type Claim = { id: string; text: string; category: string; source: "image_visible" | "image_text" };
type Script = { id: string; angle: string; durationSeconds: number; text: string };

export function resolveApiOrigin(configuredOrigin: string | undefined, _mobileRuntimeDomain?: string): string {
  return configuredOrigin ?? "https://linjisheng-test-d4f7yq2t23153dbb-1472795753.ap-shanghai.app.tcloudbase.com";
}

function runtimeApiOrigin(): string {
  return resolveApiOrigin(import.meta.env.VITE_API_ORIGIN);
}

export function apiUrl(path: string, origin = runtimeApiOrigin()): string {
  return `${origin.replace(/\/$/, "")}${path}`;
}

const labels: Record<UploadSlot, string> = { front: "正面图", side: "侧面图", back: "背面图", packagingFront: "产品包装正面图（可选）", packagingBack: "产品包装背面图（可选）" };
const confirmationRules = [
  { label: "刷毛软硬", pattern: /软毛|中毛|硬毛|刷毛软硬/ },
  { label: "刷丝形状", pattern: /菱形|螺旋|刷丝形状/ },
  { label: "防滑/人体工学", pattern: /防滑|人体工学/ },
  { label: "包装形式与规格", pattern: /礼盒装|卡装|袋装|\d+(?:支|把|个|套)/ }
];

export function pendingSummary(claims: Claim[]): string {
  const text = claims.map((claim) => claim.text).join("；");
  const missing = confirmationRules.filter((rule) => !rule.pattern.test(text)).map((rule) => rule.label);
  return missing.length ? `待确认：${missing.join("、")}` : "关键包装参数已确认";
}

export function App() {
  const [files, setFiles] = useState<Record<UploadSlot, File | null>>({ front: null, side: null, back: null, packagingFront: null, packagingBack: null });
  const [price, setPrice] = useState("");
  const [positioning, setPositioning] = useState("");
  const [creative, setCreative] = useState("");
  const [message, setMessage] = useState("上传正面、侧面、背面三张产品图；包装正面和背面图可选。");
  const [claims, setClaims] = useState<Claim[]>([]);
  const [scripts, setScripts] = useState<Script[]>([]);

  async function submit() {
    const missing = (["front", "side", "back"] as RequiredView[]).some((view) => !files[view]);
    if (missing || !Number(price) || !positioning) { setMessage("请上传正面、侧面、背面图片，并填写真实到手价和定位。"); return; }
    try {
      setScripts([]); setClaims([]); setMessage("正在核对图片可见外观与包装文字…");
      const form = new FormData();
      const images = await Promise.all((Object.keys(files) as UploadSlot[])
        .filter((slot) => files[slot])
        .map(async (slot) => [slot, await optimizeImageForUpload(files[slot]!)] as const));
      images.forEach(([slot, image]) => form.append(slot, image));
      const analysis = await postJson<{ analysisId?: string; claims?: Claim[]; message?: string }>(apiUrl("/api/analyze"), form);
      if (!analysis.analysisId) throw new Error(analysis.message);
      setClaims(analysis.claims ?? []);
      setMessage("卖点已核对，正在基于已确认内容生成 8 条文案…");
      const generated = await postJson<{ scripts?: Script[]; message?: string }>(apiUrl("/api/generate"), JSON.stringify({ analysisId: analysis.analysisId, price: Number(price), positioning, creativeDirection: creative }), "application/json");
      if (!generated.scripts) throw new Error(generated.message);
      setScripts(generated.scripts); setMessage("已生成 8 条：只采用已确认卖点，不会补写待确认参数。");
    } catch (error) { setMessage(error instanceof Error ? error.message : "请求失败，请重试"); }
  }

  return <main>
    <header><h1>林继生哦哦</h1><p>高密度抖音带货口播生成器 · 主播种草口吻 · 只写可核对事实</p></header>
    <section className="upload-card" aria-label="产品图片上传"><h2>1. 上传产品图片</h2><p>正面、侧面、背面必传；包装正面和背面用于核实规格、礼盒/卡装和包装文字。</p><div className="slots">{(Object.keys(labels) as UploadSlot[]).map((slot) => <label key={slot} className={slot.startsWith("packaging") ? "optional" : ""}>{labels[slot]}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setFiles((current) => ({ ...current, [slot]: event.target.files?.[0] ?? null }))}/><b>{files[slot]?.name ?? (slot.startsWith("packaging") ? "可不上传" : "请选择图片")}</b></label>)}</div></section>
    <section className="form-card" aria-label="文案设置"><h2>2. 文案设置</h2><input aria-label="到手价" placeholder="真实到手价，例如 9.9" value={price} onChange={(event) => setPrice(event.target.value)}/><select aria-label="产品定位" value={positioning} onChange={(event) => setPositioning(event.target.value)}><option value="">选择产品定位</option><option value="low_price">低价：价格自然穿插 + 价值说明</option><option value="quality">品质：细节开头 + 品质理由</option></select><p className="price-hint">低价型的8条都会准确带出填写的价格，但开头、中段、结尾会错开；品质型优先讲细节，不强制提价。</p><textarea placeholder="创意方向（可选，例如：情人节送礼、宝妈家庭）" value={creative} onChange={(event) => setCreative(event.target.value)}/><button onClick={submit}>分析图片并生成 8 条文案</button></section>
    <section className="evidence-card" aria-label="卖点核对"><h2>3. 卖点核对</h2><p className="rule">图片外观只能确认形状、颜色、排布与可见结构；包装文字可确认规格参数。未确认内容不会写进文案。</p><h3>已确认卖点</h3>{claims.length === 0 ? <p className="empty">分析后会在这里显示已确认的刷头、刷毛、手柄、颜色和包装文字卖点。</p> : <ul className="claims">{claims.map((claim) => <li key={claim.id}><span>{claim.text}</span><em>{claim.source === "image_text" ? "包装文字确认" : "图片外观确认"}</em></li>)}</ul>}<p className="pending">{pendingSummary(claims)}</p></section>
    <pre aria-live="polite">{message}</pre>
    <section className="results" aria-label="生成文案">{scripts.map((script, index) => <article key={script.id}><b>{index + 1}. {script.angle} · 约 {script.durationSeconds} 秒</b><p>{script.text}</p><button className="copy" onClick={() => navigator.clipboard.writeText(script.text)}>复制这条</button></article>)}</section>
  </main>;
}
