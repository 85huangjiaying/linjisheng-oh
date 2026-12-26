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
  const [uploadKey, setUploadKey] = useState(0);
  const [files, setFiles] = useState<Record<UploadSlot, File | null>>({ front: null, side: null, back: null, packagingFront: null, packagingBack: null });
  const [price, setPrice] = useState("");
  const [positioning, setPositioning] = useState("");
  const [creative, setCreative] = useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [id,setId]=useState("");
  const [claims,setClaims]=useState<Claim[]>([]);
  const [selected,setSelected]=useState<string[]>([]);
  const [pending,setPending]=useState<string[]>([]);
  const [excluded,setExcluded]=useState<string[]>([]);
  const [extra,setExtra]=useState("");
  const [scripts,setScripts]=useState<Script[]>([]);
  type Entry={creative:string;positioning:string;scripts:Script[]};
  const [history,setHistory]=useState<Entry[]>(()=>{
    try{return JSON.parse(localStorage.getItem("oral.history")||"[]")}catch{return []}
  });
  const count=[files.front,files.side,files.back].filter(Boolean).length;
  const additions=extra.split(/[，,；;\n]/).map(x=>x.trim()).filter(Boolean);
  const facts=Array.from(new Set([...claims.filter(c=>selected.includes(c.id) && c.category!=="color").map(c=>c.text),...additions]));
  function reset(){setId("");setClaims([]);setExtra("");setScripts([]);setMessage("");}
  async function submit(){
    if(!count) return setMessage("请至少选择一张产品图，包装图仅作补充。");
    reset();setBusy(true);
    try{
      setMessage("正在分析产品图片…");
      const form = new FormData();
      const images = await Promise.all((Object.keys(files) as UploadSlot[])
        .filter((slot) => files[slot])
        .map(async (slot) => [slot, await optimizeImageForUpload(files[slot]!)] as const));
      images.forEach(([slot, image]) => form.append(slot, image));
      const analysis = await postJson<{ pending:string[];excluded:string[];retakeHints:string[];analysisId?: string; claims?: Claim[]; message?: string }>(apiUrl("/api/analyze"), form);
      if (!analysis.analysisId) throw new Error(analysis.message);
      setId(analysis.analysisId);
      setClaims(analysis.claims??[]);
      setSelected(analysis.claims?.filter(c=>c.category!=="color").map(c=>c.id)??[]);
      setPending(analysis.pending??[]);setExcluded(analysis.excluded??[]);
      setMessage("请核对下方卖点，再生成口播。"+(analysis.retakeHints??[]).join(" "));
    }catch(e){setMessage(String((e as Error).message))}finally{setBusy(false)}
  }
  async function generate(){
    if(!positioning||!facts.length)return setMessage("请选择定位，并保留或补充至少一条真实卖点。");
    if(price&&(!/^\d+(\.\d{1,2})?$/.test(price)||Number(price)<=0))return setMessage("请填大于零的价格，最多两位小数，也可以留空。");
    setBusy(true);
    try{
      const day=new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Shanghai"});
      const usage=JSON.parse(localStorage.getItem("oral.usage")||"{}");
      const n=usage.day===day?usage.n:0;
      if(n>=10)return setMessage("今天的 10 次生成已用完，明天再试。");
      localStorage.setItem("oral.usage",JSON.stringify({day,n:n+1}));
      setMessage("正在生成并复查卖点…");
      const data=await postJson<{scripts:Script[]}>(apiUrl("/api/generate"),JSON.stringify({analysisId:id,selected,extra:additions,price:price?Number(price):undefined,positioning,creativeDirection:creative}),"application/json");
      setScripts(data.scripts);
      setMessage((data.scripts.length<8?"部分口播未通过核查，仅展示通过的结果。":"")+"已生成 "+data.scripts.length+" 条。本浏览器今日还可生成 "+(9-n)+" 次。"+(facts.length<3?"卖点较少，部分口播会缩短或共用卖点。":""));
      const next=[{creative,positioning,scripts:data.scripts},...history].slice(0,10);
      setHistory(next);localStorage.setItem("oral.history",JSON.stringify(next));
    } catch(e){setMessage((e as Error).message)}finally{setBusy(false)}
  }
  return <main>
    <header><h1>林继生哦哦</h1><p>牙刷带货口播 · 上传图片，核对卖点，挑选拍摄脚本</p></header>
    <fieldset disabled={busy} onChange={()=>setScripts([])}>
    <section className="upload-card"><h2>1. 上传产品图 · {count===3?"三面交叉核验":"基础分析"}</h2>
    <p>任选 1–2 张产品图即可开始。正面、侧面、背面齐全时交叉核验，包装图用来补充参数。</p>
    <div className="slots" key={uploadKey}>{(Object.keys(labels) as UploadSlot[]).map(slot=><label key={slot}>{labels[slot]}
      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const f=e.target.files?.[0]??null; reset();setFiles({...files,[slot]:f})}}/>
      <b>{files[slot]?.name}</b></label>)}</div>
    <button onClick={submit}>{id?"重新分析图片":"提取并核验卖点"}</button></section>
    <section className="form-card"><h2>2. 设置口播方向</h2>
    <input aria-label="到手价" inputMode="decimal" placeholder="真实到手价（可选），例如 9.9" value={price} onChange={e=>setPrice(e.target.value)}/>
    <select aria-label="产品定位" value={positioning} onChange={e=>setPositioning(e.target.value)}><option value="">选择产品定位</option><option value="low_price">低价 · 日常实用与性价比</option><option value="quality">品质 · 设计细节与使用场景</option></select>
    <p className="price-hint">留空不报价。填写后，低价型每条自然带出真实价格，品质型只在合适时提及该金额。</p>
    <textarea placeholder="创意方向（可选），如开学季、宿舍换新" maxLength={80} value={creative} onChange={e=>setCreative(e.target.value)}/></section>
    <pre role="status">{message||"先分析产品图，再勾选要写进文案的卖点。"}</pre>
    {id&&<section className="evidence-card"><h2>3. 核对卖点 · 已选 {facts.length} 项</h2>
    {claims.filter(c=>c.category!=="color").map(c=><label className="fact" key={c.id}><input type="checkbox" checked={selected.includes(c.id)} onChange={e=>setSelected(e.target.checked?[...selected,c.id]:selected.filter(i=>i!==c.id))}/>{c.text}<small>{c.source==="image_text"?"包装文字":"外观"}</small></label>)}
    {!!pending.length&&<p className="pending">待核实，默认不用。核实后可在下方补充。{pending.join("、")}</p>}
    {!!excluded.length&&<p className="pending">描述冲突，已排除。{excluded.join("、")}</p>}
    <textarea value={extra} onChange={e=>setExtra(e.target.value)} placeholder="补充已亲自核实的卖点，每行一条，2–24 个汉字，如刷柄有弧度"/>
    <p className="price-hint">{facts.length<3 && "可用卖点较少，部分口播可能缩短或共用卖点。"}每浏览器每天最多发起 10 次生成。卖点不足时允许短稿。</p>
    <button onClick={generate}>按所选卖点生成口播（最多 8 条）</button></section>}
    </fieldset>
    <section className="results">{scripts.map((s,i)=>{
      const used=facts.filter(f=>s.text.includes(f));
      const shared=scripts.flatMap((v,j)=>j!==i&&used.some(f=>v.text.includes(f))?[j+1]:[]);
      return <article key={s.id}><b>{i+1}. {s.angle} · 约 {s.durationSeconds} 秒</b>
      <p>{s.text}</p><details><summary>开场钩子与拍摄提示</summary>
      <p>前 3 秒建议突出「{s.text.split(/[，。！？：]/)[0].slice(0,13)}」</p>
      {used.map(f=><p key={f}>{/柄/.test(f)?"手持近景":/毛|丝/.test(f)?"侧光微距":/装/.test(f)?"包装全景":"产品特写"} · {f}</p>)}</details>
      {!!shared.length&&<p className="price-hint">{used.map(f=>{const ids=shared.filter(j=>scripts[j-1].text.includes(f));return ids.length?<span key={f}>{f} · 与第 {ids.join("、")} 条共用<br/></span>:null})}</p>}
      <button className="copy" onClick={()=>navigator.clipboard.writeText(s.text)}>复制口播</button></article>
    })}</section>
    {!!history.length&&<details><summary>本机生成历史 · 最近 {history.length} 批</summary>
    {history.map((h,i)=><details key={i}><summary>{h.creative||"日常推荐"} · {h.positioning==="low_price"?"低价":"品质"}</summary>
    <button disabled={busy} onClick={()=>{reset();setUploadKey(k=>k+1);setFiles({front:null,side:null,back:null,packagingFront:null,packagingBack:null});setCreative(h.creative);setPositioning(h.positioning);setPrice("");setMessage("已复用定位和创意，请选择新产品图片。");window.scrollTo(0,0)}}>复用定位和创意</button>
    {h.scripts.map(v=><p key={v.id}>{v.angle} · {v.text}</p>)}</details>)}
    <button className="copy" onClick={()=>{localStorage.removeItem("oral.history");setHistory([])}}>清空本机历史</button></details>}
  </main>;
}
