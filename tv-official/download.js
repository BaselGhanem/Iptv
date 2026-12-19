"use strict";
const button=document.getElementById("download"),save=document.getElementById("ready"),status=document.getElementById("status");
let objectURL;
async function load(url) {
 const r=await fetch(url,{credentials:"omit",referrerPolicy:"no-referrer"});
 if(!r.ok)throw new Error("download");
 return r;
}
button.onclick=async()=>{
 if(button.disabled)return;
 button.disabled=true;save.hidden=true;status.textContent="جار تجهيز ملف التثبيت…";
 if(objectURL){URL.revokeObjectURL(objectURL);objectURL=null}
 try{
  const m=await (await load("latest.json")).json(), out=new Uint8Array(m.size),parts=[];
  if(!/^\d+\.\d+\.\d+$/.test(m.version))throw new Error("version");
  const patch=new Uint8Array(await (await load("patch-"+m.version+".bin")).arrayBuffer());
  if(patch.length!==m.patchSize)throw new Error("patch size");
  const count=Math.ceil(m.baseBytes/m.baseChunk),needed=new Set();
  for(const [type,off,len] of m.ops)if(type===0)
   for(let i=Math.floor(off/m.baseChunk);i<=Math.floor((off+len-1)/m.baseChunk);i++)needed.add(i);
  const indices=[...needed];let job=0,done=0;
  const source=`https://raw.githubusercontent.com/BaselGhanem/Iptv/${m.baseRef}/tv/parts/`;
  await Promise.all(Array.from({length:6},async()=>{
   while(job<indices.length){
    const i=indices[job++], part=new Uint8Array(await (await load(source+String(i).padStart(2,"0")+".bin")).arrayBuffer());
    if(i>=count||part.length!==Math.min(m.baseChunk,m.baseBytes-i*m.baseChunk))throw new Error("source size");
    parts[i]=part;status.textContent="جار التنزيل والتحقق… "+Math.round(++done/indices.length*100)+"%";
   }
  }));
  let dest=0;
  for(const [type,off,len] of m.ops){
   if(type===1){out.set(patch.subarray(off,off+len),dest);dest+=len;continue}
   let src=off,left=len;
   while(left){
    const i=Math.floor(src/m.baseChunk),at=src%m.baseChunk,n=Math.min(left,parts[i].length-at);
    if(n<=0)throw new Error("bad recipe");
    out.set(parts[i].subarray(at,at+n),dest);src+=n;dest+=n;left-=n;
   }
  }
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",out)),n=>n.toString(16).padStart(2,"0")).join("");
  if(dest!==m.size||digest!==m.sha256)throw new Error("integrity");
  objectURL=URL.createObjectURL(new Blob([out],{type:"application/vnd.android.package-archive"}));
  save.href=objectURL;save.download="Basel-Flix-Xiaomi-TV-1.4.45.apk";save.hidden=false;save.focus();save.click();
  status.textContent="الملف جاهز. إذا ما بدأ التنزيل تلقائيا اضغط حفظ APK.";
 }catch{status.textContent="ما اكتمل تنزيل الملف. جرّب مرة ثانية من Chrome."}
 finally{button.disabled=false}
};
