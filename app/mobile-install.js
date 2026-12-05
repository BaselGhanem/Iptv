(() => {
 "use strict";
 if(location.protocol!=="https:"||!document.body.classList.contains("mobile-flix"))return;
 const button=document.getElementById("mobile-install");
 const help=document.getElementById("mobile-install-help");
 let pending=null;
 const isStandalone=()=>navigator.standalone===true||window.matchMedia("(display-mode: standalone)").matches;
 const sync=()=>{button.hidden=isStandalone()};
 window.addEventListener("beforeinstallprompt",event=>{
  event.preventDefault();pending=event;sync();
 });
 window.addEventListener("appinstalled",()=>{pending=null;button.hidden=true});
 document.getElementById("install-help-close").onclick=()=>help.close();
 button.onclick=async()=>{
  if(pending){
   const prompt=pending;pending=null;
   try{await prompt.prompt();const result=await prompt.userChoice;if(result?.outcome==="accepted")button.hidden=true;return}catch{}
  }
  document.getElementById("install-help-text").textContent=/iphone|ipad|ipod|macintosh/i.test(navigator.userAgent)
   ?"من سفاري، اكبس مشاركة ثم «إضافة إلى الشاشة الرئيسية». إذا ظهر خيار «فتح كتطبيق ويب»، فعّله."
   :"من قائمة المتصفح ⋮ اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».";
  if(!help.open)help.showModal();
 };
 sync();
 if("serviceWorker" in navigator)void navigator.serviceWorker.register("./mobile-sw.js").catch(()=>{});
})();
