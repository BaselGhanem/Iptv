(() => {
"use strict";
const baseline=/*__BASE__*/;
function runBaseline(){/*__APP__*/}
const key="mawja:verified-ui:v1";
const origin="https://raw.githubusercontent.com/BaselGhanem/Iptv/main/releases/";
const semver=/^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const hash=/^[a-f0-9]{64}$/;
let active=baseline;
function newer(a,b){
 if(!semver.test(a)||!semver.test(b))return false;
 const x=a.split(".").map(Number),y=b.split(".").map(Number);
 return (x[0]*1e6+x[1]*1e3+x[2])>(y[0]*1e6+y[1]*1e3+y[2]);
}
async function retrieve(path,limit){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
 try{
  const resp=await fetch(origin+path,{signal:ctrl.signal,cache:"no-store",referrerPolicy:"no-referrer",credentials:"omit",redirect:"error"});
  if(!resp.ok)throw Error("Update unavailable");
  const text=await resp.text();if(text.length>limit)throw Error("Too large");
  return text;
 }finally{clearTimeout(timer)}
}
async function checked(text,expected,version){
 if(typeof text!=="string"||text.length>500000||!hash.test(expected)||!semver.test(version)||!crypto.subtle)throw Error("Invalid update");
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
 const hex=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
 if(hex!==expected)throw Error("Update integrity mismatch");
 const p=JSON.parse(text);
 if(p.schema!==1||p.version!==version||typeof p.markup!=="string"||typeof p.styles!=="string"||typeof p.code!=="string")throw Error("Unsupported update format");
 return p;
}
async function check(){
 const m=JSON.parse(await retrieve("latest.json",3000));
 if(m.schema!==1||!semver.test(m.version)||!hash.test(m.sha256))throw Error("Invalid manifest");
 return newer(m.version,active.version)?{version:m.version,sha256:m.sha256}:null;
}
async function apply(offer){
 if(!offer||!newer(offer.version,active.version)||!hash.test(offer.sha256))throw Error("Invalid update");
 const text=await retrieve("ui-"+offer.version+".json",500000);
 await checked(text,offer.sha256,offer.version);
 localStorage.setItem(key,JSON.stringify({version:offer.version,sha256:offer.sha256,text}));
 location.reload();
}
window.MawjaUpdates={get version(){return active.version},check,apply};
function mount(p){
 active=p;
 document.getElementById("mawja-theme").textContent=p.styles;
 document.body.className="";
 document.body.innerHTML=p.markup;
 window.MawjaAppReady=false;
}
function fallback(){
 try{localStorage.removeItem(key)}catch{}
 mount(baseline);runBaseline();
}
async function boot(){
 let cached=null;
 try{cached=JSON.parse(localStorage.getItem(key))}catch{}
 if(!cached||!newer(cached.version,baseline.version)){mount(baseline);runBaseline();return}
 try{
  const updated=await checked(cached.text,cached.sha256,cached.version);
  mount(updated);
  const blob=URL.createObjectURL(new Blob([updated.code],{type:"text/javascript"}));
  const script=document.createElement("script");script.src=blob;
  script.onload=()=>{URL.revokeObjectURL(blob);if(!window.MawjaAppReady)fallback()};
  script.onerror=()=>{URL.revokeObjectURL(blob);fallback()};
  document.head.append(script);
 }catch{fallback()}
}
void boot();
})();
