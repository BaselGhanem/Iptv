"use strict";
const total=43577540, chunk=737280, count=Math.ceil(total/chunk);
const sha="da91fa41aa1c73c2f1f3c25d1c33ccf316e2307414035254f30ecf86a196036e";
const button=document.querySelector("#download"), save=document.querySelector("#save"), status=document.querySelector("#status");
let previous=null;
button.addEventListener("click",async()=>{
  button.disabled=true; save.hidden=true; status.textContent="جار تجهيز ملف التنزيل…";
  try {
    const bytes=new Uint8Array(total); let next=0,finished=0;
    await Promise.all(Array.from({length:5},async()=>{
      while(next<count){
        const i=next++, offset=i*chunk;
        const res=await fetch("mobile/2.0.0/"+String(i).padStart(2,"0")+".bin");
        if(!res.ok) throw Error("download");
        const b=new Uint8Array(await res.arrayBuffer());
        if(b.length!==Math.min(chunk,total-offset)) throw Error("length");
        bytes.set(b,offset);
        status.textContent="جار التنزيل… "+Math.round(++finished/count*100)+"%";
      }
    }));
    const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
    if(Array.from(digest,n=>n.toString(16).padStart(2,"0")).join("")!==sha) throw Error("checksum");
    if(previous) URL.revokeObjectURL(previous);
    previous=URL.createObjectURL(new Blob([bytes],{type:"application/vnd.android.package-archive"}));
    save.href=previous; save.download="Basel-Flix-Mobile-2.0.0.apk";
    save.hidden=false;status.textContent="الملف جاهز. اذا ما بدا التنزيل، اكبس احفظ الملف.";
    save.click();
  }catch(err){status.textContent="ما اكتمل تنزيل الملف. جرب مرة ثانية."}
  finally{button.disabled=false}
});
