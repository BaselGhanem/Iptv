(() => {
 "use strict";
 const gate=document.getElementById("android-update-gate");
 if(!gate||!window.BaselAndroid)return;
 const action=document.getElementById("android-update-action"),
       release=document.getElementById("android-update-release"),
       progress=document.getElementById("android-update-progress"),
       button=document.getElementById("settings-refresh"),
       settings=document.getElementById("settings-dialog");
 let pending=false,lastCheck=0,busy=false,required=0;
 function lock(m){
   if(m.versionCode<required)return;
   required=m.versionCode;
   release.textContent="الإصدار "+m.version+" جاهز للتثبيت.";
   if(!gate.open){
     window.BaselTabletKeyboardClose?.();
     if(settings.open)settings.close();
     window.BaselAndroidPause?.();
     gate.showModal();
     action.focus();
   }
 }
 gate.addEventListener("cancel",event=>event.preventDefault());
 gate.addEventListener("keydown",event=>{
   if(event.key==="Escape"||event.key==="Backspace"){event.preventDefault();event.stopPropagation()}
 },true);
 document.addEventListener("keydown",event=>{
   if(gate.open&&event.target!==action){event.preventDefault();event.stopImmediatePropagation()}
 },true);
 action.addEventListener("click",event=>{if(busy){event.preventDefault();return}
   progress.textContent="جارٍ تجهيز التحديث…";
 });
 window.BaselUpdaterNative=(state)=>{
   busy=state==="downloading";
   action.setAttribute("aria-disabled",String(busy));
   progress.textContent=({
     downloading:"جارٍ تنزيل التحديث والتحقق من الملف…",
     permission:"إذا طلب أندرويد، اسمح لـ Basel Flix بتثبيت تحديثه، وبعدين ارجع.",
     installer:"كمّل من شاشة أندرويد واضغط «تحديث». إذا رجعت بدون تثبيت، اكبس تحديث مرة ثانية.",
     error:"ما قدرنا نجهّز التحديث. شيّك اتصالك واكبس تحديث مرة ثانية."
   })[state]||"";
 };
 const label=button.querySelector("small");
 const showNote=text=>{if(label)label.textContent=text};
 async function check(manual=false){
   if(pending||(!manual&&Date.now()-lastCheck<30000))return;
   pending=true;lastCheck=Date.now();
   if(manual)showNote("جارٍ التحقق…");
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),14500);
   try{
     const res=await fetch("/__flix_update/manifest.json?fresh="+Date.now(),{cache:"no-store",signal:controller.signal});
     if(!res.ok)throw Error("Unavailable");
     const m=await res.json();
     if(m.schema!==1||!Number.isSafeInteger(m.installedCode)||m.installedCode<1||
       !Number.isSafeInteger(m.versionCode)||m.versionCode<1||!/^\d{1,3}(\.\d{1,3}){2}$/.test(m.version)||
       !/^[a-f0-9]{64}$/.test(m.sha256)||!Number.isSafeInteger(m.size)||m.size<1||m.size>26214400)
       throw Error("Invalid manifest");
     if(m.versionCode>m.installedCode)lock(m);else if(manual)showNote("أنت على آخر نسخة");
   }catch{if(manual)showNote("ما قدرنا نتحقق. جرّب مرة ثانية.")}
   finally{clearTimeout(timer);pending=false;}
 }
 button.hidden=false;
 button.onclick=()=>void check(true);
 window.addEventListener("online",()=>void check());
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)void check()});
 setInterval(()=>{if(!document.hidden)void check()},300000);
 void check();
})();
