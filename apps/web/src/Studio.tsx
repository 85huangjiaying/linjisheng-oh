import { useEffect, useState } from "react";

export type Script={id:string;angle:string;durationSeconds:number;text:string;favorite?:boolean;stage?:string;plays?:string;orders?:string;edited?:boolean};
export const angles=["细节特写","提问开场","挑选思路","观察顺序","偏好切入","设计解读","反差开场","简短推荐"];
export function Photo({file,label}:{file:File;label:string}){
 const [src,setSrc]=useState("");
 useEffect(()=>{const url=URL.createObjectURL(file);setSrc(url);return ()=>URL.revokeObjectURL(url)},[file]);
 return <a className="photo" title={label} href={src} target="_blank" rel="noreferrer"><img src={src} alt={label}/>{label} ↗</a>
}
export function outline(text:string){
 return text.split(/(?<=[。！？!?；])/).filter(s=>s.trim()).slice(0,12).map(s=>
 /[？?]/.test(s)?"提问":/下单|试试|看看|选它/.test(s)?"行动建议":/元|块|到手/.test(s)?"价格切入":/没想到|居然|竟然|别看/.test(s)?"反差":/刷头|刷丝|手柄|刷毛|刷柄/.test(s)?"细节展示":/早上|出门|宿舍|旅行|时候/.test(s)?"场景":"口语开场");
}
function shots(s:Script){
 const lines=s.text.match(/[^。！？；]+[。！？；]*/g)??[s.text];
 let offset=0;
 return lines.map((line,i)=>{
   const from=Math.round(offset/s.text.length*s.durationSeconds);
   offset+=line.length;
   const to=i===lines.length-1?s.durationSeconds:Math.round(offset/s.text.length*s.durationSeconds);
   const shot=/元|活动|库存|截至/.test(line)?"商品全景 · 核对字幕":/刷毛|刷丝/.test(line)?"侧光微距 · 刷丝排列":/柄/.test(line)?"手持近景 · 转动刷柄":/刷头/.test(line)?"刷头特写 · 正侧切换":/礼盒|卡装/.test(line)?"包装正面 · 缓慢推近":i===0?"真人出镜 · 举起牙刷":"中景 · 展示整支牙刷";
   return {from,to,shot,line};
 });
}
export function exportCsv(scripts:Script[]){
 const rows=[["角度","起始秒","结束秒","镜头","口播","状态","播放量","订单数"],...scripts.flatMap(s=>shots(s).map(p=>[s.angle,p.from,p.to,p.shot,p.line,s.stage||"待选",s.plays||"",s.orders||""]))];
 const csv=rows.map(row=>row.map(v=>'"'+String(v).replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"').join(",")).join("\r\n");
 const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
 const a=document.createElement("a");a.href=url;a.download="牙刷口播分镜.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function ScriptTools({s,update,edit}:{s:Script;update:(change:Partial<Script>)=>void;edit:(value:string)=>void}){
 const [draft,setDraft]=useState(s.text);
 const [open,setOpen]=useState(false);
 useEffect(()=>{setDraft(s.text);setOpen(false)},[s.text]);
 return <>
 <div className="tools">
 <button className="copy" onClick={()=>update({favorite:!s.favorite})}>{s.favorite?"★ 已收藏":"☆ 收藏"}</button>
 <button onClick={()=>{setOpen(!open);setDraft(s.text)}}>{open?"放弃修改":"编辑口播"}</button>
 <select aria-label="制作进度" value={s.stage||"待选"} onChange={e=>update({stage:e.target.value})}>{["待选","已采用","已拍摄","已发布"].map(x=><option key={x}>{x}</option>)}</select></div>
 {open&&<div><textarea aria-label="编辑正文" maxLength={550} value={draft} onChange={e=>setDraft(e.target.value)}/><p className="price-hint">手动修改不经过自动核验。请核对卖点和活动，保存为独立版本。</p><button disabled={!draft.trim()||draft.trim()===s.text} onClick={()=>edit(draft.trim())}>另存人工稿</button></div>}
 {s.stage==="已发布"&&<div className="fields">{(["plays","orders"] as const).map(k=><label key={k}>{k==="plays"?"播放量":"订单数"}<input type="number" min="0" value={s[k]||""} onChange={e=>{if(/^\d*$/.test(e.target.value))update({[k]:e.target.value})}}/></label>)}</div>}
 </>
}
export function Board({s}:{s:Script}){
 return <div className="board">{shots(s).map((p,i)=><div key={i}><b>{p.from}–{p.to} 秒</b><div><small>{p.shot}</small><p>{p.line}</p></div></div>)}<small>按字数估算时间，拍摄时以实际语速为准。</small></div>
}
