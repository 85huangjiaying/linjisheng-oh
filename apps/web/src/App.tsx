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

const emptyBrief={audience:"",pain:"",usage:"",scene:"",activity:"",deadline:"",stock:"",pricing:"some"};
type Brief=typeof emptyBrief;
type Entry={creative:string;positioning:string;scripts:Script[];brief?:Brief;price?:string;reviewId?:string;facts?:string[];time?:number};
const blankFiles:Record<UploadSlot,File|null>={front:null,side:null,back:null,packagingFront:null,packagingBack:null};
type Row=Claim & {original:string;confirmed:boolean;editing:boolean;manual?:boolean};
function initialHistory():Entry[]{
  try{return JSON.parse(localStorage.getItem("oral.history")||"[]")}catch{return []}
}
function countRequest(){
  const day=new Date(Date.now()+28800000).toISOString().slice(0,10);
  const usage=JSON.parse(localStorage.getItem("oral.usage")||"{}");
  const n=usage.day===day?usage.n:0;
  if(n>=10)throw new Error("今天的 10 次生成已用完，明天再试。");
  localStorage.setItem("oral.usage",JSON.stringify({day,n:n+1}));
  return 9-n;
}
export function App(){
  const [files,setFiles]=useState(blankFiles);
  const [uploadKey,setUploadKey]=useState(0);
  const [price,setPrice]=useState("");
  const [positioning,setPositioning]=useState("");
  const [creative,setCreative]=useState("");
  const [brief,setBrief]=useState(emptyBrief);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [id,setId]=useState("");
  const [rows,setRows]=useState<Row[]>([]);
  const [pending,setPending]=useState<string[]>([]);
  const [excluded,setExcluded]=useState<string[]>([]);
  const [batch,setBatch]=useState<Entry>();
  const [history,setHistory]=useState<Entry[]>(initialHistory);
  const count=[files.front,files.side,files.back].filter(Boolean).length;
  const checked=rows.filter(r=>r.confirmed&&!r.editing);
  const facts=Array.from(new Set(checked.map(r=>r.text)));
  function reset(){setId("");setRows([]);setBatch(undefined);setMessage("");}
  function change(key:keyof Brief,value:string){setBrief({...brief,[key]:value});}
  function update(row:Row,patch:Partial<Row>){setRows(rows.map(r=>r===row?{...r,...patch}:r))}
  function save(entry:Entry){
    const next=[entry,...history].slice(0,10);
    setBatch(entry);setHistory(next);
    try{localStorage.setItem("oral.history",JSON.stringify(next))}
    catch{setMessage("已生成，浏览器存储空间不足，请及时复制文案。")}
    requestAnimationFrame(()=>document.getElementById("results")?.scrollIntoView({block:"start"}));
  }
  async function submit(){
    if(!count)return setMessage("请至少选择一张产品图，包装图仅作补充。");
    reset();setBusy(true);
    try{
      setMessage("正在分析产品图片…");
      const form=new FormData();
      const images=await Promise.all((Object.keys(files) as UploadSlot[]).filter(slot=>files[slot]).map(async slot=>[slot,await optimizeImageForUpload(files[slot]!)] as const));
      images.forEach(([slot,image])=>form.append(slot,image));
      const a=await postJson<{pending:string[];excluded:string[];retakeHints:string[];analysisId:string;claims:Claim[];message?:string}>(apiUrl("/api/analyze"),form);
      if(!a.analysisId)throw new Error(a.message);
      setId(a.analysisId);
      setRows((a.claims??[]).filter(c=>c.category!=="color").map(c=>({...c,original:c.text,confirmed:false,editing:false})));
      setPending(a.pending??[]);setExcluded(a.excluded??[]);
      setMessage("请在 10 分钟内逐条确认卖点并生成。系统仅使用已确认的信息。"+(a.retakeHints??[]).join(" "));
    }catch(e){setMessage((e as Error).message)}finally{setBusy(false)}
  }
  async function generate(){
    if(!positioning||!facts.length)return setMessage("请选择定位，并确认至少一条真实卖点。");
    if(price&&(!/^\d+(\.\d{1,2})?$/.test(price)||Number(price)<=0||Number(price)>99999999))return setMessage("请填写有效到手价，最多两位小数，也可以留空。");
    if(brief.stock&&!/^[1-9]\d{0,6}$/.test(brief.stock))return setMessage("剩余库存请填写 1 至 9999999 的整数。");
    if(brief.deadline&&brief.deadline<new Date(Date.now()+28800000).toISOString().slice(0,10))return setMessage("活动已过期，请更新截止日期或清空。");
    setBusy(true);
    try{
      const left=countRequest();
      setMessage("正在按已确认的卖点生成口播…");
      const selected=checked.filter(r=>r.original===r.text).map(r=>r.id);
      const extra=checked.filter(r=>r.original!==r.text).map(r=>r.text);
      const data=await postJson<{scripts:Script[];reviewId:string}>(apiUrl("/api/generate"),JSON.stringify({analysisId:id,selected,extra,price:price?Number(price):undefined,positioning,creativeDirection:creative,brief}),"application/json");
      setMessage((data.scripts.length<8?"仅展示通过复核的口播。":"")+"已生成 "+data.scripts.length+" 条，今日还可发起 "+left+" 次。");
      save({creative,positioning,price,brief,facts,...data,time:Date.now()});
    }catch(e){setMessage((e as Error).message)}finally{setBusy(false)}
  }
  async function rewrite(h:Entry,v:Script,kind:"expand"|"angle"){
    if(!h.reviewId||!h.brief)return;
    const b=h.brief;
    if(b.deadline&&b.deadline<new Date(Date.now()+28800000).toISOString().slice(0,10))return window.alert("该批次活动已过期，请换品复用方向，重新核实活动信息。");
    if((h.price||b.activity||b.deadline||b.stock)&&!window.confirm("请核对本批次信息仍然有效。\n"+[h.price&&h.price+"元",b.activity,b.deadline,b.stock&&b.stock+"件"].filter(Boolean).join(" · ")+"\n继续改写这一条？"))return;
    setBusy(true);
    try{
      const left=countRequest();
      setMessage("正在单独改写这条口播…");
      const index=Number(v.id.split("-")[1])-1;
      const data=await postJson<{scripts:Script[]}>(apiUrl("/api/generate"),JSON.stringify({analysisId:h.reviewId,brief:b,price:h.price||undefined,positioning:h.positioning,creativeDirection:h.creative,revision:{kind,index,angle:v.angle,original:v.text}}),"application/json");
      if(data.scripts.length!==1||data.scripts[0].id!==v.id)throw new Error("改写未完成，原稿已保留。");
      setMessage("单条改写完成，原稿保留在历史中。今日还可发起 "+left+" 次。");
      save({...h,scripts:data.scripts,time:Date.now()});
    }catch(e){setMessage((e as Error).message);window.alert((e as Error).message)}finally{setBusy(false)}
  }
  function actions(h:Entry,v:Script){
    return <div className="tools"><button className="copy" onClick={()=>navigator.clipboard.writeText(v.text)}>复制口播</button>
      {h.reviewId&&<><button disabled={busy} onClick={()=>rewrite(h,v,"expand")}>扩写这条</button>
      <button disabled={busy} onClick={()=>rewrite(h,v,"angle")}>换个角度</button></>}</div>
  }
  function field(key:keyof Brief,label:string,hint:string,maxLength=40){
    return <label>{label}<input value={brief[key]} maxLength={maxLength} placeholder={hint} inputMode={key==="stock"?"numeric":"text"} onChange={e=>change(key,e.target.value)}/></label>
  }
  return <main>
    <header><h1>林继生哦哦</h1><p>牙刷带货口播 · 先核对产品事实，再选择讲给谁听、怎么讲。</p></header>
    <fieldset disabled={busy} onChange={()=>setBatch(undefined)}>
    <section className="upload-card"><h2>1. 上传产品图 · {count===3?"三面交叉核验":"基础分析"}</h2>
    <p>任选 1–2 张产品图即可开始。正面、侧面、背面齐全时交叉核验，包装图用于补充参数。</p>
    <div className="slots" key={uploadKey}>{(Object.keys(labels) as UploadSlot[]).map(slot=><label key={slot}>{labels[slot]}
      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{reset();setFiles({...files,[slot]:e.target.files?.[0]??null})}}/>
      <b>{files[slot]?.name}</b></label>)}</div>
    <button onClick={submit}>{id?"重新分析图片":"提取并核验卖点"}</button></section>
    <section className="form-card"><h2>2. 设置口播方向</h2>
    <label>产品定位（必选）<select value={positioning} onChange={e=>setPositioning(e.target.value)}><option value="">选择产品定位</option><option value="low_price">低价 · 实用与性价比</option><option value="quality">品质 · 结构和设计细节</option></select></label>
    <div className="fields"><label>真实到手价（元，可选）<input inputMode="decimal" placeholder="如 9.9" value={price} onChange={e=>setPrice(e.target.value)}/></label>
    <label>价格表达<select disabled={!price} value={price?brief.pricing:"none"} onChange={e=>change("pricing",e.target.value)}><option value="some">部分报价</option><option value="none">不报价</option><option value="all">每条报价</option></select></label></div>
    <p className="price-hint">{!price||brief.pricing==="none"?"本批次不出现价格。":brief.pricing==="all"?"每条自然带出一次真实金额。":"完整 8 条中，低价型 3 条、品质型 2 条会带出价格。"}</p>
    <h3>人群与场景（可选）</h3>
    <p className="price-hint">留空的内容不主动补写。营销场景决定讲述方向，使用场景描述具体情境。</p>
    <div className="fields"><label>营销场景<select value={brief.scene} onChange={e=>change("scene",e.target.value)}>{["","日常种草","换新提醒","礼赠场景","短视频带货"].map(x=><option key={x} value={x}>{x||"不指定"}</option>)}</select></label>
    {field("audience","适用人群","如住校学生")}{field("pain","用户痛点","如挑牙刷时分不清刷头大小")}{field("usage","使用场景","如开学整理宿舍洗漱用品")}</div>
    <label>创意方向（可选）<textarea placeholder="如用朋友间聊天的语气开场" maxLength={80} value={creative} onChange={e=>setCreative(e.target.value)}/></label>
    <details><summary>真实活动信息（可选）{(brief.activity||brief.deadline||brief.stock)?" · 已填写":""}</summary>
    <p className="price-hint">只填已核实的信息，最多在两条口播中提及。活动名仅填名称，不含折扣或价格。</p>
    <div className="fields">{field("activity","活动名称","如开学季焕新",24)}<label>截止日期<input type="date" value={brief.deadline} onChange={e=>change("deadline",e.target.value)}/></label>{field("stock","剩余库存（件）","如 200",7)}</div></details>
    </section>
    <pre role="status">{message||"先分析产品图，再确认要写进文案的卖点。"}</pre>
    {id&&<section className="evidence-card"><h2>3. 逐条核对卖点 · 已确认 {facts.length} 项</h2>
    <p className="price-hint">仅使用已确认的内容。修改后请重新确认，未确认的内容会跳过。</p>
    {rows.map(r=><div className="review" key={r.id}>
      <div><small>{r.manual?"手动补充":r.source==="image_text"?"包装文字":"产品外观"}{!r.manual&&r.text!==r.original?" · 人工修改":""}</small>
      {r.editing?<input aria-label="修改卖点" maxLength={24} placeholder="2–24 个汉字，如刷柄有弧度" value={r.text} onChange={e=>update(r,{text:e.target.value,confirmed:false})}/>:<p>{r.text}</p>}</div>
      <div className="tools"><button className={r.confirmed?"confirmed":""} onClick={()=>{
        if((r.manual||r.text!==r.original)&&!/^[\u4e00-\u9fa5]{2,24}$/.test(r.text))return setMessage("补充或修改的卖点请用 2–24 个汉字。");
        update(r,{confirmed:!r.confirmed,editing:false});
      }}>{r.confirmed?"✓ 已确认":"确认"}</button>
      {!r.editing&&<button onClick={()=>update(r,{editing:true,confirmed:false})}>修改</button>}
      <button onClick={()=>setRows(rows.filter(x=>x!==r))}>移除</button></div></div>)}
    {!!pending.length&&<p className="pending">待核实，默认不用。核实后可手动补充。{pending.join("、")}</p>}
    {!!excluded.length&&<p className="pending">描述冲突，已排除。{excluded.join("、")}</p>}
    <button className="copy" onClick={()=>setRows([...rows,{id:"manual-"+Date.now(),original:"",text:"",category:"feature",source:"image_visible",manual:true,editing:true,confirmed:false}])}>＋ 补充真实卖点</button>
    <p className="price-hint">{facts.length<3&&"卖点较少，部分口播可能缩短或共用卖点。"}本浏览器每天最多发起 10 次生成，单条改写也计一次。</p>
    <button disabled={!facts.length||!positioning} onClick={generate}>{!positioning?"请先选择产品定位":!facts.length?"请先确认至少一项卖点":"生成口播（最多 8 条）"}</button></section>}
    </fieldset>
    {batch&&<section id="results" className="results"><h2>本次结果 · {batch.scripts.length} 条</h2>
    {batch.scripts.map((s,i)=>{
      const used=batch.facts?.filter(f=>s.text.includes(f))??[];
      return <article key={s.id}><b>{i+1}. {s.angle} · 约 {s.durationSeconds} 秒</b>
      <p>{s.text}</p><details><summary>开场钩子与拍摄提示</summary>
      <p>前 3 秒建议突出「{s.text.split(/[，。！？：]/)[0].slice(0,13)}」</p>
      {used.map(f=><p key={f}>{/柄/.test(f)?"手持近景":/毛|丝/.test(f)?"侧光微距":/装/.test(f)?"包装全景":"产品特写"} · {f}</p>)}</details>
      {used.map(f=>{const ids=batch.scripts.flatMap((v,j)=>i!==j&&v.text.includes(f)?[j+1]:[]);return ids.length?<p className="price-hint" key={f}>{f} · 与第 {ids.join("、")} 条共用</p>:null})}
      {actions(batch,s)}</article>
    })}</section>}
    {!!history.length&&<details><summary>本机生成历史 · 最近 {history.length} 批</summary>
    <p>新记录从首次确认起 30 天内可单条改写，使用原批次的卖点和设置。旧版记录仅供查看、复制或复用方向。</p>
    {history.map((h,i)=><details key={h.time??i}><summary>{h.time?new Date(h.time).toLocaleString()+" · ":""}{h.brief?.scene||h.creative||"未指定场景"} · {h.positioning==="low_price"?"低价":"品质"} · {h.scripts.length} 条</summary>
    <button disabled={busy} onClick={()=>{reset();setUploadKey(k=>k+1);setFiles(blankFiles);setBrief({...emptyBrief,scene:h.brief?.scene??""});setCreative(h.creative);setPositioning(h.positioning);setPrice("");setMessage("已复用定位、营销场景和创意，请选择新产品图片。");window.scrollTo(0,0)}}>换品复用方向</button>
    {h.scripts.map(v=><article key={v.id}><p>{v.angle} · {v.text}</p>{actions(h,v)}</article>)}</details>)}
    <button disabled={busy} className="copy" onClick={()=>{localStorage.removeItem("oral.history");setHistory([])}}>清空本机历史</button></details>}
  </main>
}