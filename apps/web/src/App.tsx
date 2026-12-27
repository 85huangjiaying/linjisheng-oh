import {Library} from "./Library.js";
import { useState } from "react";
import { optimizeImageForUpload } from "./image-utils.js";
import { postJson } from "./request.js";

type RequiredView = "front" | "side" | "back";
type UploadSlot = RequiredView | "packagingFront" | "packagingBack";
type Claim = { views?:UploadSlot[]; id: string; text: string; category: string; source: "image_visible" | "image_text" };
import {Photo,outline,Board,ScriptTools,exportCsv,angles,type Script} from "./Studio.js";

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

const emptyBrief={count:8,seconds:32,angles:[] as string[],structure:[] as string[],audience:"",pain:"",usage:"",scene:"",activity:"",deadline:"",stock:"",pricing:"some"};
type Brief=typeof emptyBrief;
type Entry={product?:string;creative:string;positioning:string;scripts:Script[];brief?:Brief;price?:string;reviewId?:string;facts?:string[];time?:number};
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
const paths={
 mic:"M8 6a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0ZM5 10v2a7 7 0 0 0 14 0v-2M12 19v3M9 22h6M2 9v4m20-4v4",
 doc:"M5 3h14v18H5zM8 8h8m-8 4h8m-8 4h5",
 clock:"M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 6v6l4 2",
 shield:"M12 2 3.5 5v6c0 6 5 9 8.5 11 3.5-2 8.5-5 8.5-11V5ZM8 12l3 3 5-6",
 image:"M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M15 9h.1",
 folder:"M2 6a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v10H2ZM2 10h20",
 spark:"M10 4q0 8 8 8-8 0-8 9 0-9-8-9 8 0 8-8ZM19 2v6m-3-3h6",
 check:"M21 11v9H4V4h12M9 11l3 3 9-10",
 search:"M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6M7 10h6m-3-3v6",
 copy:"M9 9h12v12H9zM5 15H3V3h12v2",
 arrow:"M3 12h18m-7-7 7 7-7 7",
 people:"M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21v-2a7 6 0 0 1 14 0v2m0-17a4 4 0 0 1 0 7m2 3q4 1 4 7",
 gift:"M3 9h18v4H3zM5 13v8h14v-8M12 9v12M12 9C0 9 6-4 12 9c12 0 6-13 0 0Z",
 sort:"M3 6h18M3 12h18M3 18h18M7 4v4m9 2v4m-7 2v4"
};
function Icon({name}:{name:keyof typeof paths}){
 return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>
}
function jump(key:string){
 const el=document.getElementById(key);
 if(el instanceof HTMLDetailsElement)el.open=true;
 el?.scrollIntoView({block:"start"});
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

  const [remaining,setRemaining]=useState(()=>{
    try{const u=JSON.parse(localStorage.getItem("oral.usage")||"{}");return u.day===new Date(Date.now()+28800000).toISOString().slice(0,10)?10-u.n:10}catch{return 10}
  });
  const [product,setProduct]=useState("");
  const [search,setSearch]=useState("");
  const [refText,setRefText]=useState("");
  const [mode,setMode]=useState("口播");
  const [favorites,setFavorites]=useState(false);
  const [compare,setCompare]=useState<Script[]>([]);
  function mark(entry:Entry,v:Script,patch:Partial<Script>){
    const modify=(h:Entry)=>h===entry||h.time!==undefined&&h.time===entry.time?{...h,scripts:h.scripts.map(t=>t.id===v.id?{...t,...patch}:t)}:h;
    const next=history.map(modify);
    setHistory(next);
    if(batch)setBatch(modify(batch));
    try{localStorage.setItem("oral.history",JSON.stringify(next))}catch{setMessage("本机存储空间不足，进度仅本次有效。")}
  }
  const count=[files.front,files.side,files.back].filter(Boolean).length;
  const checked=rows.filter(r=>r.confirmed&&!r.editing);
  const facts=Array.from(new Set(checked.map(r=>r.text)));
  const quality=brief.scene==="礼赠场景"||facts.some(f=>/刷丝|刷毛|防滑|弧度|人体工学|礼盒/.test(f));
  const suggest=quality||(!price&&brief.scene!=="换新提醒")?"quality":"low_price";
  function reset(){setRemoved([]);setCurrent(undefined);setId("");setRows([]);setBatch(undefined);setMessage("");}
  function change(key:keyof Brief,value:string){setBrief({...brief,[key]:value});}
  function update(row:Row,patch:Partial<Row>){setBatch(undefined);setRows(rows.map(r=>r===row?{...r,...patch}:r))}
  function save(entry:Entry){
    const next=[entry,...history].slice(0,10);
    setBatch(entry);setHistory(next);setMode("口播");setFavorites(false);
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
      setId(a.analysisId);requestAnimationFrame(()=>jump("gate"));
      setRows((a.claims??[]).filter(c=>c.category!=="color").map(c=>({...c,original:c.text,confirmed:false,editing:false})));
      setPending(a.pending??[]);setExcluded(a.excluded??[]);
      setMessage("请在 10 分钟内逐条确认卖点并生成。系统仅使用已确认的信息。"+(a.retakeHints??[]).join(" "));
    }catch(e){setMessage((e as Error).message)}finally{setBusy(false)}
  }
  async function generate(){
    if(brief.count===1&&brief.seconds===15&&brief.deadline&&brief.stock&&brief.activity&&brief.pricing!=="none"&&price)return setMessage("活动信息和价格较多，请选更长时长或精简活动信息。");
    if(!positioning||!facts.length)return setMessage("请选择定位，并确认至少一条真实卖点。");
    if(price&&(!/^\d+(\.\d{1,2})?$/.test(price)||Number(price)<=0||Number(price)>99999999))return setMessage("请填写有效到手价，最多两位小数，也可以留空。");
    if(brief.stock&&!/^[1-9]\d{0,6}$/.test(brief.stock))return setMessage("剩余库存请填写 1 至 9999999 的整数。");
    if(brief.deadline&&brief.deadline<new Date(Date.now()+28800000).toISOString().slice(0,10))return setMessage("活动已过期，请更新截止日期或清空。");
    setBusy(true);
    try{
      const left=countRequest();setRemaining(left);
      setMessage("正在按已确认的卖点生成口播…");
      const selected=checked.filter(r=>r.original===r.text).map(r=>r.id);
      const extra=checked.filter(r=>r.original!==r.text).map(r=>r.text);
      const data=await postJson<{scripts:Script[];reviewId:string}>(apiUrl("/api/generate"),JSON.stringify({analysisId:id,selected,extra,price:price?Number(price):undefined,positioning,creativeDirection:creative,brief}),"application/json");
      setMessage((data.scripts.length<brief.count?"仅展示通过复核的口播。":"")+"已生成 "+data.scripts.length+" 条，今日还可发起 "+left+" 次。");
      const entry={product,creative,positioning,price,brief,facts,...data,time:Date.now()};setCurrent(entry);save(entry);
    }catch(e){setMessage((e as Error).message)}finally{setBusy(false)}
  }
  async function rewrite(h:Entry,v:Script,kind:"expand"|"angle"){
    if(!h.reviewId||!h.brief)return;
    const b=h.brief;
    if(b.deadline&&b.deadline<new Date(Date.now()+28800000).toISOString().slice(0,10))return window.alert("该批次活动已过期，请换品复用方向，重新核实活动信息。");
    if((h.price||b.activity||b.deadline||b.stock)&&!window.confirm("请核对本批次信息仍然有效。\n"+[h.price&&h.price+"元",b.activity,b.deadline,b.stock&&b.stock+"件"].filter(Boolean).join(" · ")+"\n继续改写这一条？"))return;
    setBusy(true);
    try{
      const left=countRequest();setRemaining(left);
      setMessage("正在单独改写这条口播…");
      const index=Number(v.id.split("-")[1])-1;
      const data=await postJson<{scripts:Script[]}>(apiUrl("/api/generate"),JSON.stringify({analysisId:h.reviewId,brief:b,price:h.price||undefined,positioning:h.positioning,creativeDirection:h.creative,revision:{kind,index,angle:v.angle,original:v.text}}),"application/json");
      if(data.scripts.length!==1||data.scripts[0].id!==v.id)throw new Error("改写未完成，原稿已保留。");
      setMessage("单条改写完成，原稿保留在历史中。今日还可发起 "+left+" 次。");
      save({...h,scripts:data.scripts,time:Date.now()});
    }catch(e){setMessage((e as Error).message);window.alert((e as Error).message)}finally{setBusy(false)}
  }
  function actions(h:Entry,v:Script){
    return <><ScriptTools s={v} update={patch=>mark(h,v,patch)} edit={text=>save({...h,time:Date.now(),scripts:[{id:v.id,text,angle:v.angle,durationSeconds:Math.round(text.length/4.2),edited:true}]})}/>
    <div className="tools"><button onClick={()=>setCompare(compare.some(c=>c.text===v.text)?compare.filter(c=>c.text!==v.text):[...compare.slice(-1),v])}>{compare.some(c=>c.text===v.text)?"取消对比":"加入对比"}</button><button className="copy" onClick={()=>copyText(v.text)}>复制口播</button>
      {h.reviewId&&<><button disabled={busy} onClick={()=>rewrite(h,v,"expand")}>扩写这条</button>
      <button disabled={busy} onClick={()=>rewrite(h,v,"angle")}>换个角度</button></>}</div></>
  }
  function field(key:keyof Brief,label:string,hint:string,maxLength=40){
    return <label>{label}<input value={String(brief[key])} maxLength={maxLength} placeholder={hint} inputMode={key==="stock"?"numeric":"text"} onChange={e=>change(key,e.target.value)}/></label>
  }
  function toggleAngle(a:string){setBatch(undefined);setBrief({...brief,angles:brief.angles.includes(a)?brief.angles.filter(x=>x!==a):[...brief.angles,a]})}
  const [removed,setRemoved]=useState<{text:string;reason:string}[]>([]);
  const [notice,setNotice]=useState("");
  const [current,setCurrent]=useState<Entry>();
  const [tab,setTab]=useState("工作台");
  async function copyText(text:string){
    try{await navigator.clipboard.writeText(text);setNotice("已复制到剪贴板")}
    catch{setNotice("复制失败，请选中文字手动复制")}
    setTimeout(()=>setNotice(""),2400)
  }
  function confirmRow(r:Row){
    if((r.manual||r.text!==r.original)&&!/^[\u4e00-\u9fa5]{2,24}$/.test(r.text))return setMessage("补充或修改的卖点请用 2–24 个汉字。");
    update(r,{confirmed:!r.confirmed,editing:false});
  }
  const duration=brief.seconds===32?"30–35":brief.seconds;
  const step=batch?3:id?2:1;
  const group=[1,3,5,8];
  const pos=group.indexOf(brief.count);
  const ordered=[...new Set([...brief.angles,...angles])].slice(0,brief.count);
  const promo=[brief.activity,brief.deadline&&"截至 "+brief.deadline,brief.stock&&"剩余 "+brief.stock+" 件"].filter(Boolean);
  function nav(label:string,key:string){setTab(label);jump(key)}
  return <>
    <nav><div className="nav-inner"><button className="brand" onClick={()=>nav("工作台","top")}><i><Icon name="mic"/></i>口播工坊</button><span className="pill">AI 带货口播</span>
    <div className="links">{[["工作台","top"],["我的素材","library"],["生成记录","history"]].map(([t,k])=><button key={k} aria-current={tab===t?"page":undefined} onClick={()=>nav(t,k)}>{t}</button>)}</div>
    <span className="trust"><Icon name="shield"/>先核实，再生成</span></div></nav>
    {notice&&<div role="status" className="toast">{notice}</div>}
    <main id="top">
    <header><div className="eyebrow"><span className="pill"><Icon name="spark"/>AI 带货口播 · 电商短视频脚本</span><aside><span><Icon name="shield"/>卖点有依据</span><span><Icon name="doc"/>留空不补写</span><span><Icon name="check"/>冲突项不采用</span></aside></div>
    <h1>上传产品图，生成<em>{brief.count}条</em><wbr/><u>只写可验证卖点</u>的带货口播</h1>
    <p>AI 先分析产品图，由你逐条确认卖点后再生成口播。图片看不出的不编，包装与实物冲突的信息不写入。</p></header>
    <div className="metrics panel">
    <div><i><Icon name="doc"/></i><div><b>{brief.count} 条不同角度</b><small>本批计划生成</small></div></div>
    <div><i><Icon name="clock"/></i><div><b>每条 {duration} 秒</b><small>目标口播时长</small></div></div>
    <div><i><Icon name="shield"/></i><div><b>卖点逐条溯源</b><small>确认后才写入</small></div></div>
    <div className="progress">{["上传与设置","确认卖点","生成口播"].map((t,i)=><span key={t} className={step>=i+1?"on":""}><strong>{i+1}</strong>{t}</span>)}</div></div>
    <fieldset disabled={busy} onChange={()=>setBatch(undefined)}>
    <div className="workspace">
    <section className="panel upload"><div className="cap"><i>1</i><div><h2>上传产品图</h2><small>{count===3?"三面交叉核验":"基础分析"}</small></div><small>支持 JPG / PNG / WEBP · 最多 5 张</small></div>
    <div className="pad">
    <div className="slots" key={uploadKey}>{(Object.keys(labels) as UploadSlot[]).map((slot,index)=><div className="slot" key={slot} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(busy)return;const file=e.dataTransfer.files[0];if(!file||!/^image\/(jpeg|png|webp)$/.test(file.type))return setMessage("请拖入 JPG、PNG 或 WebP 图片。");reset();setFiles({...files,[slot]:file})}}>
      <div className={files[slot]?"drop filled":"drop"}>
      {files[slot]&&<><Photo file={files[slot]!} label="查看原图"/><button aria-label={"移除"+labels[slot]} className="erase" onClick={()=>{reset();setFiles({...files,[slot]:null})}}>×</button></>}
      <label><input aria-label={labels[slot]} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const file=e.target.files?.[0];if(!file)return;reset();setFiles({...files,[slot]:file});e.target.value=""}}/>
      {files[slot]?"更换图片":<><i><Icon name="image"/></i>＋ 点击上传<small>或拖入图片</small></>}</label></div>
      <b>{["正面图","侧面图","背面图","包装正面","包装背面"][index]}</b><small>{files[slot]?"已上传":index===0?"建议上传":"可选"}</small></div>)}</div>
    <label className="note">商品备注<input value={product} onChange={e=>setProduct(e.target.value)} maxLength={50} placeholder="例如 手动软毛牙刷（仅本机检索）"/></label>
    <div className="analysis"><div><h3><Icon name="search"/>基础分析</h3><p>任选 1–2 张产品图即可开始，正侧背齐全时交叉核验。</p><small>✓ 外观结构　 ✓ 刷毛排布　 ✓ 包装文字</small></div>
    <div>{[["刷头",/刷头/],["刷毛与刷丝",/刷毛|刷丝|软毛|硬毛/],["手柄",/柄/],["包装形式",/盒装|卡装|袋装/]].map(([t,re])=><div key={String(t)}>{String(t)}<small>{id?rows.filter(r=>(re as RegExp).test(r.original)).length+" 项":"待分析"}</small></div>)}</div></div>
    </div>
    <Library files={files} name={product} load={item=>{reset();setFiles(item.files as typeof files);setProduct(item.name);setBrief(emptyBrief);setRefText("");setCreative("");setPrice("");setPositioning("");setMessage("已载入本机商品，请重新核验图片。")}}/>

    </section>
    <section className="panel direction" id="direction"><div className="cap"><i>2</i><div><h2>设置口播方向</h2><small>明确方向，生成更准确</small></div><small>带 * 为必填项</small></div>
    <div className="pad">
    <label>产品定位 <em>*</em><select value={positioning} onChange={e=>setPositioning(e.target.value)}><option value="">请选择产品定位</option><option value="low_price">低价 · 实用与性价比</option><option value="quality">品质 · 结构和设计细节</option></select></label>
    <label>真实到手价 <small>可选</small><div className="price">¥<input inputMode="decimal" placeholder="填写真实金额，留空不报价" value={price} onChange={e=>setPrice(e.target.value)}/>元</div></label>
    <div>价格表达<div className="segment">{[["none","本批次不出现价格"],["some","部分报价"],["all","每条报价"]].map(([v,t])=><button key={v} aria-pressed={(price?brief.pricing:"none")===v} disabled={!price&&v!=="none"} onClick={()=>{setBatch(undefined);change("pricing",v)}}>{t}</button>)}</div>
    <p className="tip">ⓘ　{!price||brief.pricing==="none"?"本批次不出现价格，不主动补写金额。":brief.pricing==="all"?"每条自然带出一次填写的真实金额。":"部分口播自然带出金额，单条模式会报价。"}</p></div>
    <div className="fields"><div>计划条数<div className="counter"><button aria-label="减少条数" disabled={!pos} onClick={()=>{setBrief({...brief,count:group[pos-1]});setBatch(undefined)}}>−</button>{brief.count} 条<button aria-label="增加条数" disabled={pos===3} onClick={()=>{setBrief({...brief,count:group[pos+1]});setBatch(undefined)}}>＋</button></div></div>
    <div>目标时长<div className="segment">{[15,32,45].map(n=><button key={n} aria-pressed={brief.seconds===n} onClick={()=>{setBrief({...brief,seconds:n});setBatch(undefined)}}>{n===32?"30–35":n} 秒</button>)}</div></div></div>
        <details><summary><Icon name="people"/>人群与场景（可选）</summary>
    <p className="price-hint">留空的内容不主动补写。营销场景决定讲述方向，使用场景描述具体情境。</p>
    <div className="fields"><label>营销场景<select value={brief.scene} onChange={e=>change("scene",e.target.value)}>{["","日常种草","换新提醒","礼赠场景","短视频带货"].map(x=><option key={x} value={x}>{x||"不指定"}</option>)}</select></label>
    {field("audience","适用人群","如住校学生")}{field("pain","用户痛点","如挑牙刷时分不清刷头大小")}{field("usage","使用场景","如开学整理宿舍洗漱用品")}</div>
    <label>创意方向（可选）<textarea placeholder="如用朋友间聊天的语气开场" maxLength={80} value={creative} onChange={e=>setCreative(e.target.value)}/></label>
    </details>
    <details id="preferences"><summary><Icon name="sort"/>偏好角度与参考文案（可选）</summary><p className="price-hint">按点击顺序优先采用，剩余角度自动分配。</p>
    <div className="tools">{angles.map(a=><button className="copy" aria-pressed={brief.angles.includes(a)} key={a} onClick={()=>(setBatch(undefined),setBrief({...brief,angles:brief.angles.includes(a)?brief.angles.filter(x=>x!==a):[...brief.angles,a]}))}>{brief.angles.includes(a)?(brief.angles.indexOf(a)+1)+" · ":""}{a}</button>)}</div>
    <textarea value={refText} placeholder="粘贴参考文案，按句识别讲述结构，原文仅在本机处理" maxLength={1800} onChange={e=>{setRefText(e.target.value);setBrief({...brief,structure:outline(e.target.value)})}}/>
    <p>{brief.structure.join(" → ")}</p></details>
    <details id="campaign"><summary><Icon name="gift"/>真实活动信息（可选）{(brief.activity||brief.deadline||brief.stock)?" · 已填写":""}</summary>
    <p className="price-hint">只填已核实的信息，最多在两条口播中提及。活动名仅填名称，不含折扣或价格。</p>
    <div className="fields">{field("activity","活动名称","如开学季焕新",24)}<label>截止日期<input type="date" value={brief.deadline} onChange={e=>change("deadline",e.target.value)}/></label>{field("stock","剩余库存（件）","如 200",7)}</div></details>

    </div></section></div>
    <section className="gate panel" id="gate"><i><Icon name="check"/></i><div><h2>卖点确认 <span className="pill">关键步骤</span></h2><b>先分析产品图，再确认要写进文案的卖点</b><p role="status">{message||"只能写入你确认的卖点，缺少依据的内容自动跳过。"}</p></div>
    <div className="trail"><Icon name="image"/>上传产品图　→　<Icon name="search"/>基础分析　→　<Icon name="check"/>确认卖点</div>
    <button className="primary" onClick={submit}>{busy?"处理中…":id?"重新分析图片":"先分析产品图"}<Icon name="arrow"/></button></section>
    {id&&<section className="panel review-area" id="review">
    <div className="cap"><Icon name="check"/><div><h2>卖点确认区</h2><small>仅勾选已核实的内容。修改后需重新确认。</small></div><button onClick={()=>jump("top")}>↑ 回到顶部</button></div>
    <div className="columns"><div><h3><Icon name="check"/>保留卖点 <small>已选 {checked.length} / {rows.length}</small></h3>
    {rows.map(r=><div className={"fact "+(r.confirmed?"selected":"")} key={r.id}>
    <input type="checkbox" aria-label={"确认"+r.text} checked={r.confirmed} onChange={()=>confirmRow(r)}/>
    <div>{r.editing?<input aria-label="修改卖点" maxLength={24} placeholder="如刷柄有弧度" value={r.text} onChange={e=>update(r,{text:e.target.value,confirmed:false})}/>:<b>{r.text}</b>}
    <small>来源 · {r.manual?"手动补充":r.source==="image_text"?"包装文字":"产品外观"}{!r.manual&&r.text!==r.original?" · 人工修改，原文 "+r.original:""}</small>
    {!r.manual&&<span className="proof">{r.views?.length?r.views.map(k=>files[k]&&<Photo key={k} file={files[k]!} label={labels[k]}/>):"未定位图片，请对照原图"}</span>}</div>
    <button onClick={()=>r.editing?confirmRow(r):update(r,{editing:true,confirmed:false})}>{r.editing?"确认":"修改"}</button>
    <button onClick={()=>{setBatch(undefined);setRows(rows.filter(x=>x!==r));if(r.text)setRemoved([...removed,{text:r.text,reason:"手动移除"}])}}>移除</button></div>)}
    <button className="copy" onClick={()=>setRows([...rows,{id:"manual-"+Date.now(),original:"",text:"",category:"feature",source:"image_visible",manual:true,editing:true,confirmed:false}])}>＋ 补充真实卖点</button>

    <h4>已排除与待核实</h4>
    {!removed.length&&!excluded.length&&!pending.length&&<small>暂无排除项，未勾选的卖点不会写入。</small>}
    {pending.map(t=><p key={t}>{t} · 依据不足或疑似冲突，核实后可补充</p>)}
    {excluded.map(t=><p key={t}>{t} · 信息冲突，已排除</p>)}
    {removed.map((v,i)=><label key={i}>{v.text}<input aria-label={"排除原因"+v.text} value={v.reason} placeholder="填写本次排除原因" onChange={e=>setRemoved(removed.map((x,j)=>i===j?{...x,reason:e.target.value}:x))}/></label>)}
    </div>
    <div><h3><Icon name="sort"/>偏好角度</h3><p>按点击顺序优先采用，其余自动分配。</p>
    {ordered.map((a,i)=><button className={"rank "+(brief.angles.includes(a)?"chosen":"")} key={a} onClick={()=>toggleAngle(a)}><strong>{i+1}</strong>{a}<small>{brief.angles.includes(a)?"优先":"自动"}</small></button>)}
    <button className="link" onClick={()=>jump("preferences")}>调整偏好与参考文案 ↗</button></div>
    <div><h3><Icon name="gift"/>真实活动信息 <small>最多 2 条口播</small></h3>
    {promo.length?promo.map(t=><p className="promo" key={t}>✓　{t}</p>):<p>本批未填写活动，不生成活动信息。</p>}
    <p className="tip">仅填写已核实的信息，留空不补写。</p><button className="link" onClick={()=>jump("campaign")}>编辑活动信息 ↗</button>
    {facts.length>0&&<div className="rule"><b>策略建议 · {suggest==="quality"?"品质型":"低价型"}</b><p>{quality?"已选结构细节或礼赠方向，适合用实物特写解释选择理由。":suggest==="low_price"?"已提供报价或选择换新提醒，适合从日常替换需求切入。":"缺少报价依据，建议优先展示已确认的实物细节。"}</p>
    <button className="copy" onClick={()=>{setBatch(undefined);setPositioning(suggest);setBrief({...brief,angles:suggest==="quality"?["细节特写","设计解读","观察顺序"]:["提问开场","挑选思路","简短推荐"]})}}>采用定位与推荐角度</button>
    {facts.length<3&&brief.count>3&&<button className="copy" onClick={()=>{setBatch(undefined);(setBatch(undefined),setBrief({...brief,count:3}))}}>卖点较少，改为 3 条</button>}</div>}

    </div></div>
    <footer><small>{facts.length<3&&"卖点较少，可能缩短或共用卖点。"}本浏览器今日还可生成 {remaining} 次，单条改写计一次。</small>
    <button className="primary" disabled={!facts.length} onClick={()=>positioning?generate():jump("direction")}>{!positioning?"请选择产品定位":!facts.length?"请勾选真实卖点":"确认卖点，生成 "+brief.count+" 条口播"}<Icon name="arrow"/></button></footer>
    </section>}
    </fieldset>
    {!!compare.length&&<section className="evidence-card"><h2>版本对比 · {compare.length} / 2</h2><div className="fields">{compare.map(t=><div key={t.text}><b>{t.angle} · {t.durationSeconds} 秒</b><p>{t.text}</p></div>)}</div><button className="copy" onClick={()=>setCompare([])}>清空对比</button></section>}

    {batch&&<section id="results" className="results"><div className="result-head"><i><Icon name="doc"/></i><div><h2>已生成口播（{batch.scripts.length} 条）</h2><small>角度 · 秒数 · 钩子已加粗 · 每条可单独复制</small></div>
    <div className="tools">{["口播","分镜"].map(x=><button key={x} aria-pressed={mode===x} onClick={()=>setMode(x)}>{x}</button>)}
    <button aria-pressed={favorites} onClick={()=>setFavorites(!favorites)}>只看收藏</button>
    <button disabled={busy} onClick={()=>{if(current?.time===batch.time&&id&&positioning&&facts.length)generate();else{setNotice("请先重新核验该商品，再生成整批");setTimeout(()=>setNotice(""),2400);jump("top")}}}>↻ 重新生成</button>
    <button className="primary" onClick={()=>copyText(batch.scripts.map(v=>v.text).join("\n\n"))}><Icon name="copy"/>全部复制</button></div></div>
    {favorites&&!batch.scripts.some(s=>s.favorite)&&<p>本批暂无收藏。</p>}
    <div className={"grid "+(mode==="分镜"?"story":"")}>{batch.scripts.map((s,i)=>{
      if(favorites&&!s.favorite)return null;
      const used=batch.facts?.filter(f=>s.text.includes(f))??[];
      const hook=s.text.match(/^[^。！？!?\n]+[。！？!?]?/)?.[0]||s.text;
      return <article key={s.id}><div className="meta"><b>{s.angle}</b><Icon name="clock"/>约 {s.durationSeconds} 秒<small>{String(i+1).padStart(2,"0")}</small></div>
      {s.edited&&<small>人工稿，需复核</small>}
      {mode==="分镜"?<Board s={s}/>:<p className="script"><b>{hook}</b>{s.text.slice(hook.length)}</p>}
      <div className="match">匹配卖点 · {used.join("、")||"请人工核对"}</div>
      <footer><details><summary>更多操作</summary>
      {used.map(f=>{const ids=batch.scripts.flatMap((v,j)=>i!==j&&v.text.includes(f)?[j+1]:[]);return ids.length?<p key={f}>{f} · 与第 {ids.join("、")} 条共用</p>:null})}
      {actions(batch,s)}</details><button className="copy" onClick={()=>copyText(s.text)}><Icon name="copy"/>复制</button></footer></article>
    })}</div>
    <footer>共 {batch.scripts.length} 条 · 平均约 {Math.round(batch.scripts.reduce((a,v)=>a+v.durationSeconds,0)/batch.scripts.length)} 秒<button className="copy" onClick={()=>exportCsv(batch.scripts)}>导出整批 CSV</button></footer></section>}
    {<details className="panel" id="history"><summary>本机生成历史 · 最近 {history.length} 批</summary>
    {!history.length&&<p>生成后会在这里保留最近 10 批。</p>}<p>新记录从首次确认起 30 天内可单条改写，使用原批次的卖点和设置。旧版记录仅供查看、复制或复用方向。</p>
    <input placeholder="搜索商品、方向或口播正文" value={search} onChange={e=>setSearch(e.target.value)}/>
    <p>已采用或进入拍摄 {history.flatMap(h=>h.scripts).filter(s=>s.stage&&s.stage!=="待选").length} 条 · 已发布 {history.flatMap(h=>h.scripts).filter(s=>s.stage==="已发布").length} 条</p>
    {history.map((h,i)=>[h.product,h.creative,h.brief?.scene,...h.scripts.map(v=>v.text+v.angle)].join(" ").includes(search.trim())&&<details key={h.time??i}><summary>{h.product||"未命名商品"} · {h.time?new Date(h.time).toLocaleString()+" · ":""}{h.brief?.scene||h.creative||"未指定场景"} · {h.positioning==="low_price"?"低价":"品质"} · {h.scripts.length} 条</summary>
    <button className="copy" onClick={()=>{setBatch(h);setMode("口播");setFavorites(false);requestAnimationFrame(()=>document.getElementById("results")?.scrollIntoView())}}>打开本批口播</button>
    <button disabled={busy} onClick={()=>{reset();setProduct("");setRefText("");setUploadKey(k=>k+1);setFiles(blankFiles);setBrief({...emptyBrief,scene:h.brief?.scene??""});setCreative(h.creative);setPositioning(h.positioning);setPrice("");setMessage("已复用定位、营销场景和创意，请选择新产品图片。");window.scrollTo(0,0)}}>换品复用方向</button>
    {h.scripts.map(v=><article key={v.id}><p>{v.angle} · {v.text}</p>{actions(h,v)}</article>)}</details>)}
    <button disabled={busy} className="copy" onClick={()=>{localStorage.removeItem("oral.history");setHistory([]);setCompare([]);setBatch(undefined)}}>清空本机历史</button></details>}

  </main></>
}