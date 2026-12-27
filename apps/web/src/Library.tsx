import {useEffect,useState} from "react";

type Asset={key:string;name:string;files:Record<string,File|null>};
async function access(action:"list"|"save"|"remove",item?:Asset):Promise<Asset[]>{
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open("oral.assets",1);
  req.onupgradeneeded=()=>req.result.createObjectStore("products",{keyPath:"key"});
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
    const db=req.result;
    const tx=db.transaction("products",action==="list"?"readonly":"readwrite");
    const store=tx.objectStore("products");
    if(item&&action==="save")store.put(item);
    if(item&&action==="remove")store.delete(item.key);
    const result=store.getAll();
    tx.oncomplete=()=>{db.close();resolve(result.result)};
    tx.onabort=()=>{db.close();reject(tx.error)};
  };
 });
}
export function Library({files,name,load}:{files:Asset["files"];name:string;load:(item:Asset)=>void}){
 const [items,setItems]=useState<Asset[]>([]);
 const [info,setInfo]=useState("");
 async function perform(action:"save"|"list"|"remove",item?:Asset){
  try{
    if(action==="save"&&!name.trim())return setInfo("先在商品备注里给素材命名。");
    setItems(await access(action,item));
    setInfo(action==="save"?"已保存到此浏览器。":action==="remove"?"已移除本机素材。":"");
  }catch{setInfo("浏览器本机存储不可用或空间不足，仍可直接上传。")}
 }
 useEffect(()=>{void perform("list")},[]);
 return <details id="library"><summary><span><b>本机商品素材库</b><small>{items.length} 组 · 仅保存在本机浏览器</small></span><span className="copy">保存 / 载入素材</span></summary>
 <p className="price-hint">点保存后，这组原图会占用本机空间。载入时需重新分析，旧价格及活动将清空。</p>
 <button className="copy" disabled={!files.front&&!files.side&&!files.back} onClick={()=>perform("save",{key:String(Date.now()),name:name.trim(),files})}>保存当前图片组</button>
 <p role="status">{info}</p>
 {items.map(item=><div className="review" key={item.key}><div>{item.name} · {Object.values(item.files).filter(Boolean).length} 张</div><div className="tools"><button onClick={()=>load(item)}>载入图片</button><button onClick={()=>perform("remove",item)}>移除</button></div></div>)}</details>
}
