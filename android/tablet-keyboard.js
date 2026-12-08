(() => {
 "use strict";
 if(!window.BaselAndroid)return;
 const get=id=>document.getElementById(id);
 const pane=get("tablet-kbd"), editor=get("tk-editor"), keys=get("tk-rows");
 const ids=["search","category-query","profile","username","password","server"];
 const fields=ids.map(get).filter(Boolean);
 const originalMode=new Map(fields.map(f=>[f,f.getAttribute("inputmode")]));
 const tablet=()=>Math.min(screen.width,screen.height)>=560||
   (innerWidth>=560&&innerHeight>=530);
 const rows={
  ar:["ض ص ث ق ف غ ع ه خ ح ج","ش س ي ب ل ا ت ن م ك ط","ئ ء ؤ ر لا ى ة و ز ظ ذ","أ إ آ د ـ ؟ . ،"],
  en:["q w e r t y u i o p","a s d f g h j k l","z x c v b n m . - _"],
  symbols:["1 2 3 4 5 6 7 8 9 0","@ # $ % & * ( ) ! ?","- _ + = . , : ; / \\","< > [ ] { } ~ ^ | ' \" `"]
 };
 let field=null,systemFor=null,lang="ar",symbols=false,shift=false;
 function restoreMode(f){
   const mode=originalMode.get(f);if(mode===null)f.removeAttribute("inputmode");else f.setAttribute("inputmode",mode);
 }
 function refresh(){
   for(const f of fields){if(tablet()&&f!==systemFor)f.setAttribute("inputmode","none");else restoreMode(f)}
 }
 refresh();window.addEventListener("resize",refresh);
 function sync(){
   if(!field||field.value===editor.value)return;
   const before=field.value;
   field.value=editor.value;
   if(field.value!==editor.value)editor.value=field.value;
   if(field.value!==before)field.dispatchEvent(new Event("input",{bubbles:true}));
 }
 function edit(value,erase=false){
   const a=editor.selectionStart??editor.value.length,b=editor.selectionEnd??a;
   const previous=Array.from(editor.value.slice(0,a)).pop()||"";
   const start=erase&&a===b?a-previous.length:a;
   const limit=editor.maxLength;
   if(limit>=0&&editor.value.length-(b-start)+value.length>limit)return;
   editor.setRangeText(value,start,b,"end");
   sync();editor.focus({preventScroll:true});
 }
 function render(){
   editor.dir=field&&["server","username","password"].includes(field.id)?"ltr":lang==="ar"?"rtl":"ltr";
   keys.dir=!symbols&&lang==="ar"?"rtl":"ltr";
   keys.replaceChildren();
   for(const list of rows[symbols?"symbols":lang]){
     const line=document.createElement("div");line.className="tk-row";
     for(const key of list.split(" ")){
       const value=shift&&lang==="en"&&!symbols?key.toUpperCase():key;
       const btn=document.createElement("button");btn.type="button";btn.textContent=value;
       btn.addEventListener("click",()=>edit(value));line.append(btn);
     }
     keys.append(line);
   }
   if(lang==="en"&&!symbols){
     const key=document.createElement("button");key.type="button";key.textContent="⇧";
     key.setAttribute("aria-label","أحرف كبيرة");key.setAttribute("aria-pressed",String(shift));
     key.addEventListener("click",()=>{shift=!shift;render();editor.focus({preventScroll:true})});
     keys.lastElementChild.prepend(key);
   }
   get("tk-lang").textContent=lang==="ar"?"English":"عربي";
   get("tk-mode").textContent=symbols?(lang==="ar"?"أ ب ت":"ABC"):"123";
 }
 function close(){
   if(!pane.open)return false;
   sync(); const previous=field;field=null;pane.close();editor.value="";
   if(previous?.isConnected&&previous.getClientRects().length)previous.focus({preventScroll:true});
   return true;
 }
 function open(f){
   if(!tablet()||systemFor===f||get("android-update-gate")?.open)return;
   field=f;shift=false;symbols=false;
   lang=["server","username","password"].includes(f.id)?"en":"ar";
   editor.type=f.id==="password"?"password":"text";
   editor.maxLength=f.maxLength>0?f.maxLength:32767;
   editor.value=f.value;
   get("tablet-kbd-title").textContent=f.getAttribute("aria-label")||({
     search:"البحث", "category-query":"البحث في التصنيفات",profile:"اسم الملف",
     username:"اسم المستخدم",password:"كلمة السر",server:"رابط المزود"
   })[f.id];
   const start=f.selectionStart??editor.value.length,end=f.selectionEnd??start;
   render();if(!pane.open)pane.showModal();
   editor.focus({preventScroll:true});editor.setSelectionRange(start,end);
 }
 for(const f of fields){
   f.addEventListener("click",()=>open(f));
   f.addEventListener("keydown",e=>{if(e.key==="Enter"&&tablet()&&systemFor!==f){
     e.preventDefault();e.stopPropagation();open(f);
   }});
   f.addEventListener("blur",()=>{if(systemFor===f){systemFor=null;refresh()}});
 }
 editor.addEventListener("input",sync);
 pane.addEventListener("pointerdown",e=>{if(e.target.closest("#tk-rows button,.tk-controls button"))e.preventDefault()});
 pane.addEventListener("cancel",e=>{e.preventDefault();close()});
 pane.addEventListener("keydown",e=>{
   if(e.key==="Enter"&&e.target===editor){e.preventDefault();e.stopPropagation();close()}
   else if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close()}
 });
 get("tk-done").addEventListener("click",close);
 get("tk-space").addEventListener("click",()=>edit(" "));
 get("tk-erase").addEventListener("click",()=>edit("",true));
 get("tk-lang").addEventListener("click",()=>{lang=lang==="ar"?"en":"ar";symbols=false;shift=false;render();editor.focus({preventScroll:true})});
 get("tk-mode").addEventListener("click",()=>{symbols=!symbols;render();editor.focus({preventScroll:true})});
 get("tk-system").addEventListener("click",()=>{
   const f=field;
   if(!f)return;
   close();f.blur();systemFor=f;restoreMode(f);f.focus({preventScroll:true});
 });
 window.BaselTabletKeyboardClose=close;
})();
