(() => {
"use strict";
const by=id=>document.getElementById(id), video=by("video"), panel=by("source-dialog"), channels=by("channels"), api=window.MawjaProvider;
const storage="mawja:account:v1", pageSize=45, version=window.MawjaUpdates?.version||"1.1.0";
const titles={live:"القنوات",movies:"الأفلام",series:"المسلسلات",episodes:"الحلقات"};
const itemKey=item=>(item.kind||"live")+":"+item.id;
const oldKey=value=>String(value).includes(":")?String(value):"live:"+String(value);
const demo={id:"demo",name:"اختبار الفيديو المدمج",group:"تجربة المشغّل",demo:true};
const sample="./preview.mp4";
const number=new Intl.NumberFormat("ar-JO",{useGrouping:false});
const packaged=location.protocol==="file:";
let section="live",catalogues={live:[]},seriesItem=null,libraryRequest=null,libraryBusy=false,libraryError="",hudTimer=0,lastLive=null;
let config=null, catalogue=[], fav=new Set(), page=0, favoritesOnly=false,current=null,activeController=null,statusTimer=0,format="m3u8",base="",pendingRestore=null;
const read=()=>{try{return JSON.parse(localStorage.getItem(storage))}catch{return null}};
function forget(){try{localStorage.removeItem(storage)}catch{}}
function save(){
 if(!config?.remember)return;
 try{localStorage.setItem(storage,JSON.stringify({config,favorites:[...fav].slice(0,15000),last:lastLive}))}
 catch{status("ما قدرنا نحفظ الاشتراك محليًا.")}
}
function status(text="",modal=false){by(modal?"source-status":"status").textContent=text}
function focus(el){if(!el)return;el.focus({preventScroll:true});if(channels.contains(el))el.scrollIntoView({block:"nearest",inline:"nearest"})}
function openSources(){
 if(by("update-dialog").open)by("update-dialog").close();
 status("",true);
 if(!panel.open){try{panel.showModal()}catch{panel.setAttribute("open","")}focus(by("profile"))}
 by("reset").hidden=!config&&!read();
}
function closeSources(){if(panel.close)panel.close();else{panel.removeAttribute("open");focus(by("sources"))}}
panel.addEventListener("close",()=>focus(by("home-screen").hidden?by("sources"):by("home-screen").querySelector("button")));
function stop(){
 clearTimeout(statusTimer);video.pause();video.hidden=true;video.removeAttribute("src");video.load();current=null;
 paintPlayback();by("stage").hidden=false;
}
function showStage(title,note){by("stage-title").textContent=title;by("stage-note").textContent=note;by("stage").hidden=false}
function paintPlayback(){
 const running=!!current&&!video.paused&&!video.ended;
 by("play").disabled=!current;
 by("play").textContent=running?"Ⅱ":"▶";
 by("play").setAttribute("aria-label",running?"إيقاف مؤقت":"تشغيل");
 const isFav=!!current&&fav.has(itemKey(current));
 by("star").disabled=!current||!!current.demo;
 by("star").setAttribute("aria-pressed",String(isFav));by("star").textContent=isFav?"★":"☆";
 by("track").textContent=current?.name||"اختار قناة";by("track-group").textContent=current?.group||"المشغّل";
 for(const row of channels.querySelectorAll("button[data-id]")){
  if(current&&row.dataset.id===itemKey(current))row.setAttribute("aria-current","true");else row.removeAttribute("aria-current");
 }
}
function togglePlay(){
 if(!current)return;
 if(video.paused){video.hidden=false;video.play().catch(()=>status("تعذّر تشغيل البث. جرّب رابطًا مدعومًا من مزوّدك."))}
 else video.pause();
}
function selectChannel(item){
 if(!item)return;
 showLibrary();
 if(current&&itemKey(current)===itemKey(item)&&video.getAttribute("src")&&!video.error&&!video.ended){togglePlay();return}
 let url;
 try{url=item.demo?sample:api.streamURL(base,config.user,config.pass,item.id,item.ext||format,item.kind||"live")}catch(e){status(e.message);return}
 clearTimeout(statusTimer);
 current=item;if(item.kind==="live")lastLive=itemKey(item);video.hidden=false;video.src=url;by("stage").hidden=true;status("جارٍ الاتصال بالبث…");
 paintPlayback();paintSeek();save();
 video.play().catch(()=>{if(current===item)status("تعذّر بدء البث. جرّب تشغيله مجددًا أو تأكد من دعم صيغة البث.")});
 statusTimer=setTimeout(()=>{if(current===item&&video.readyState<2)status("البث أخذ وقتًا. شيّك اتصال المزوّد أو جرّب قناة ثانية.")},12000);
}
for(const event of ["playing","pause","ended","waiting","error","durationchange"]){
 video.addEventListener(event,()=>{
  paintPlayback();paintSeek();
  if(event==="playing"){clearTimeout(statusTimer);by("stage").hidden=true;status("")}
  if(event==="waiting"&&current)status("جارٍ تحميل البث…");
  if(event==="error"&&current){clearTimeout(statusTimer);video.hidden=true;showStage("تعذّر تشغيل الفيديو",current.demo?"تعذّر تشغيل المقطع المدمج على هذا الجهاز.":"قائمة القنوات موجودة. جرّب قناة ثانية أو شيّك صيغة البث.");status("المشغّل لم يتمكّن من فتح مصدر الفيديو.")}
 });
}
function stamp(seconds){const n=Math.max(0,Math.floor(seconds));return Math.floor(n/60)+":"+String(n%60).padStart(2,"0")}
function paintSeek(){
 const seekable=!!current&&!current.demo&&current.kind!=="live"&&Number.isFinite(video.duration)&&video.duration>0;
 by("seekbar").hidden=!seekable;if(!seekable)return;
 by("played").textContent=stamp(video.currentTime);by("length").textContent=stamp(video.duration);
 by("seek").value=Math.round(video.currentTime/video.duration*1000);
}
video.addEventListener("timeupdate",paintSeek);
by("seek").addEventListener("input",()=>{if(Number.isFinite(video.duration))video.currentTime=video.duration*Number(by("seek").value)/1000});
function normalize(value){return String(value).normalize("NFKC").replace(/[\u064B-\u065Fـ]/g,"").replace(/[أإآ]/g,"ا").toLowerCase().trim()}
function visibleList(){
 const q=normalize(by("search").value),group=by("groups").value;
 return catalogue.filter(i=>(!favoritesOnly||fav.has(itemKey(i)))&&(!group||group===i.group)&&(!q||normalize(i.name).includes(q)));
}
function groups(){
 const el=by("groups"),val=el.value;el.textContent="";
 el.add(new Option("الكل",""));
 for(const group of [...new Set(catalogue.map(x=>x.group))].sort((x,y)=>x.localeCompare(y,"ar")))el.add(new Option(group,group));
 if([...el.options].some(o=>o.value===val))el.value=val;
}
function list(){
 const filtered=visibleList(),pages=Math.max(1,Math.ceil(filtered.length/pageSize));
 page=Math.min(pages-1,Math.max(0,page));
 channels.textContent="";channels.scrollTop=0;
 const heading=section==="episodes"?(seriesItem?.name||titles.episodes):titles[section];
 by("rail-title").textContent=favoritesOnly?"المفضلة · "+heading:heading;
 by("back-series").hidden=section!=="episodes";
 for(const [name,id] of [["live","browse"],["movies","movies"],["series","series"]])by(id).setAttribute("aria-pressed",String(section===name||(section==="episodes"&&name==="series")));
 by("search").placeholder=section==="live"?"ابحث عن قناة":"ابحث عن عنوان";
 by("favorites").setAttribute("aria-pressed",String(favoritesOnly));
 by("count").textContent=number.format(filtered.length)+(section==="live"?" قناة":" عنوان");
 by("paging").hidden=pages<=1;by("page-prev").disabled=page===0;by("page-next").disabled=page>=pages-1;by("page-count").textContent=number.format(page+1)+" / "+number.format(pages);
 if(!filtered.length){
  const msg=document.createElement("p");msg.className="empty";
  msg.textContent=libraryBusy?"جارٍ التحميل من مزوّدك…":libraryError||(!config?"أضف اشتراكك لعرض المحتوى.":favoritesOnly?"ما في عناصر مفضلة مطابقة.":!catalogue.length?"المزوّد ما أرسل محتوى لهذا القسم.":"ما في نتائج مطابقة.");
  channels.append(msg);return;
 }
 const f=document.createDocumentFragment();
 filtered.slice(page*pageSize,(page+1)*pageSize).forEach((item,i)=>{
  const b=document.createElement("button");b.type="button";b.className="channel";b.dataset.id=itemKey(item);
  if(current&&itemKey(item)===itemKey(current))b.setAttribute("aria-current","true");
  const n=document.createElement("span");n.className="ch-index";n.textContent=number.format(page*pageSize+i+1);
  const d=document.createElement("div"),name=document.createElement("strong"),g=document.createElement("small");name.textContent=item.name;g.textContent=item.group;d.append(name,g);b.append(n,d);
  const star=document.createElement("span");star.className="ch-star";star.textContent="★";star.hidden=!fav.has(itemKey(item));b.append(star);f.append(b);
 });
 channels.append(f);
}
function favorites(){
 showLibrary();
 favoritesOnly=!favoritesOnly;page=0;by("groups").value="";by("search").value="";list();
 if(document.body.classList.contains("theater"))theater(false);
 focus(channels.querySelector("button")||by("favorites"));
}
function toggleStar(){
 if(!current||current.demo)return;
 if(fav.has(itemKey(current)))fav.delete(itemKey(current));else fav.add(itemKey(current));
 const row=channels.querySelector('[data-id="'+itemKey(current)+'"]');
 if(row)row.querySelector(".ch-star").hidden=!fav.has(itemKey(current));
 if(favoritesOnly)list();paintPlayback();save();
 status(fav.has(itemKey(current))?"انضافت للمفضلة.":"انشالت من المفضلة.");
}
function showHUD(){
 if(!document.body.classList.contains("theater"))return;
 document.body.classList.remove("hud-quiet");clearTimeout(hudTimer);
 hudTimer=setTimeout(()=>document.body.classList.add("hud-quiet"),3200);
}
function theater(enabled){
 document.body.classList.toggle("theater",enabled);document.body.classList.remove("hud-quiet");
 by("wide").setAttribute("aria-pressed",String(enabled));by("wide").setAttribute("aria-label",enabled?"خروج من ملء الشاشة":"ملء الشاشة");
 clearTimeout(hudTimer);if(enabled){focus(by("wide"));showHUD()}
}
function showLibrary(){by("home-screen").hidden=true;by("library-layout").hidden=false}
function goHome(){theater(false);if(!video.paused)video.pause();by("library-layout").hidden=true;by("home-screen").hidden=false;focus(by("home-screen").querySelector("button"))}
function browse(){if(panel.open)closeSources();showLibrary();theater(false);focus(channels.querySelector('[aria-current=true]')||channels.querySelector("button")||by("sources"))}
function libraryRender(){
 by("search").value="";by("groups").value="";page=0;favoritesOnly=false;groups();list();
}
async function openLibrary(target,series=null){
 if(panel.open)closeSources();theater(false);if(!config){openSources();return}
 showLibrary();
 if(libraryRequest){libraryRequest.abort();libraryRequest=null}
 section=target;seriesItem=series;libraryError="";
 if(target!=="episodes"&&Object.prototype.hasOwnProperty.call(catalogues,target)){
  catalogue=catalogues[target];libraryBusy=false;libraryRender();browse();return;
 }
 const ac=new AbortController();libraryRequest=ac;const timeout=setTimeout(()=>ac.abort(),20000);
 catalogue=[];libraryBusy=true;libraryRender();
 try{
  const found=target==="episodes"?await api.episodes(config,series,ac.signal):await api.library(config,target,ac.signal);
  if(libraryRequest!==ac)return;
  if(target!=="episodes")catalogues[target]=found;
  catalogue=found;
 }catch(e){if(libraryRequest===ac)libraryError=e.name==="AbortError"?"المزوّد تأخر. جرّب تفتح القسم مرة ثانية.":e.message}
 finally{
  clearTimeout(timeout);
  if(libraryRequest===ac){libraryRequest=null;libraryBusy=false;libraryRender();browse()}
 }
}
function liveShortcut(){if(section==="live"&&config)browse();else void openLibrary("live")}
for(const name of ["pointermove","pointerdown"])document.addEventListener(name,showHUD,{passive:true});

function renderAccountState(){
 const r=read();by("reset").hidden=!config&&!r;by("http-choice").hidden=!packaged;
 by("http-warning").hidden=!packaged||!by("allow-http").checked;
 by("sources").textContent=config?(config.name||"الاشتراك"):"إضافة اشتراك ＋";
}
async function signin(proposed,restoring=false){
 if(activeController)activeController.abort();
 const c=new AbortController();activeController=c;
 const time=setTimeout(()=>c.abort(),18000);
 by("signin").disabled=true;status("بنتصل بمزوّدك…",true);if(restoring)status("جارٍ استعادة الاشتراك…");
 try{
  const result=await api.connect(proposed,c.signal);
  if(activeController!==c)return;
  if(!restoring){pendingRestore=null;fav=new Set()}
  stop();if(libraryRequest){libraryRequest.abort();libraryRequest=null}config={...proposed,server:result.base};base=result.base;format=result.format;catalogue=result.items;catalogues={live:catalogue};section="live";seriesItem=null;libraryBusy=false;libraryError="";
  if(!config.remember)forget();
  by("search").value="";by("groups").value="";favoritesOnly=false;page=0;
  const last=pendingRestore?.last;lastLive=last?oldKey(last):null;
  if(last){const item=catalogue.find(x=>itemKey(x)===oldKey(last));if(item){current=item;video.src=api.streamURL(base,config.user,config.pass,item.id,format);showStage(item.name,"اضغط تشغيل للرجوع لآخر قناة.")}}
  pendingRestore=null;
  groups();list();paintPlayback();save();renderAccountState();
  status("اتصل الاشتراك · "+number.format(catalogue.length)+" قناة");
  if(panel.open)closeSources();setTimeout(goHome,0);
  by("password").value="";
 }catch(e){
  if(activeController!==c)return;
  const msg=e.name==="AbortError"?"الاتصال أخذ وقتًا طويلًا. جرّب مرة ثانية.":e.message;
  if(restoring){status(msg);showStage("تعذّر استعادة الاشتراك","افتح الاشتراك وحاول مرة ثانية.");}
  else status(msg,true);
 }finally{clearTimeout(time);if(activeController===c){activeController=null;by("signin").disabled=false}}
}
by("account-form").addEventListener("submit",e=>{
 e.preventDefault();const user=by("username").value.trim(),pass=by("password").value;
 if(!user||!pass){status("اكتب اسم المستخدم وكلمة السر.",true);return}
 void signin({name:by("profile").value.trim(),user,pass,server:by("server").value.trim(),remember:by("remember").checked,allowHttp:packaged&&by("allow-http").checked});
});
by("reset").onclick=()=>{
 if(activeController){activeController.abort();activeController=null}
 by("signin").disabled=false;forget();stop();config=null;pendingRestore=null;lastLive=null;base="";catalogue=[];catalogues={live:[]};section="live";seriesItem=null;libraryBusy=false;libraryError="";if(libraryRequest){libraryRequest.abort();libraryRequest=null}fav=new Set();page=0;favoritesOnly=false;by("groups").value="";by("search").value="";HTMLFormElement.prototype.reset.call(by("account-form"));
 groups();list();renderAccountState();showStage("قنواتك في مكان واحد","ابدأ بإضافة اشتراكك، أو جرّب البث التجريبي.");status("انشال الاشتراك المحفوظ من الجهاز.",true);
};
by("allow-http").onchange=renderAccountState;
by("home").onclick=goHome;for(const tile of document.querySelectorAll("[data-pick]"))tile.addEventListener("click",()=>openLibrary(tile.dataset.pick));
by("browse").onclick=liveShortcut;by("movies").onclick=()=>openLibrary("movies");by("series").onclick=()=>openLibrary("series");by("back-series").onclick=()=>openLibrary("series");by("favorites").onclick=favorites;by("sources").onclick=openSources;by("close").onclick=closeSources;
by("demo").onclick=()=>selectChannel(demo);by("demo-sign").onclick=()=>{closeSources();selectChannel(demo)};by("play").onclick=()=>{if(current&&!video.getAttribute("src"))selectChannel(current);else togglePlay()};by("star").onclick=toggleStar;
by("wide").onclick=()=>theater(!document.body.classList.contains("theater"));
by("search").oninput=()=>{page=0;list()};by("groups").onchange=()=>{page=0;list()};
by("page-prev").onclick=()=>{page--;list();focus(channels.querySelector("button"))};
by("page-next").onclick=()=>{page++;list();focus(channels.querySelector("button"))};
channels.addEventListener("click",e=>{const id=e.target.closest("button[data-id]")?.dataset.id;if(id){const item=catalogue.find(x=>itemKey(x)===id);if(item?.kind==="series")void openLibrary("episodes",item);else selectChannel(item)}});
function move(direction){
 const els=[...(document.querySelector("dialog[open]")||document).querySelectorAll("button:not(:disabled),input:not(:disabled),select,a[href]")].filter(el=>el.getClientRects().length&&getComputedStyle(el).visibility!=="hidden");
 const active=document.activeElement;
 if(!els.includes(active)){focus(els[0]);return}
 if(active.classList.contains("channel")&&(direction==="up"||direction==="down")){
  const s=direction==="up"?active.previousElementSibling:active.nextElementSibling;
  if(s?.tagName==="BUTTON"){focus(s);return}
 }
 const r=active.getBoundingClientRect(),ax=r.x+r.width/2,ay=r.y+r.height/2,isV=direction==="up"||direction==="down", sign=direction==="up"||direction==="left"?-1:1;
 let best=null,min=Infinity;
 for(const el of els){
  if(el===active)continue;
  const t=el.getBoundingClientRect(),dx=t.x+t.width/2-ax,dy=t.y+t.height/2-ay;
  if(channels.contains(el)){
   const l=channels.getBoundingClientRect();if(t.bottom<=l.top||t.top>=l.bottom)continue;
  }
  const along=sign*(isV?dy:dx),across=Math.abs(isV?dx:dy);
  if(along<=5)continue;
  const cost=along+across*2.2;
  if(cost<min){min=cost;best=el}
 }
 focus(best);
}
const dirs={ArrowLeft:"left",ArrowRight:"right",ArrowUp:"up",ArrowDown:"down",37:"left",38:"up",39:"right",40:"down"};
const colored={403:liveShortcut,404:()=>{if(current)by("play").click()},405:()=>{if(!panel.open)favorites()},406:()=>panel.open?closeSources():openSources(),ColorF0Red:liveShortcut,ColorF1Green:()=>{if(current)by("play").click()},ColorF2Yellow:()=>{if(!panel.open)favorites()},ColorF3Blue:()=>panel.open?closeSources():openSources()};
document.addEventListener("keydown",e=>{
 if(e.defaultPrevented||e.ctrlKey||e.metaKey)return;
 showHUD();
 const hot=colored[e.key]||colored[e.keyCode];
 if(hot){e.preventDefault();if(!e.repeat)hot();return}
 if(e.key==="Escape"||e.keyCode===461){
  if(by("update-dialog").open){e.preventDefault();by("update-dialog").close();return}
  if(by("settings-dialog").open){e.preventDefault();by("settings-dialog").close();return}
  if(panel.open){e.preventDefault();closeSources();return}
  if(document.body.classList.contains("theater")){e.preventDefault();browse();return}
  if(section==="episodes"&&!by("library-layout").hidden){e.preventDefault();void openLibrary("series");return}
  if(!by("library-layout").hidden&&config){e.preventDefault();goHome();return}
 }
 const dir=dirs[e.key]||dirs[e.keyCode];
 if(!dir||(document.activeElement.tagName==="INPUT"&&document.activeElement.type!=="checkbox"&&(dir==="left"||dir==="right")))return;
 e.preventDefault();move(dir);
});
const updatePanel=by("update-dialog"),settingsPanel=by("settings-dialog");
let currentOffer=null;
by("version").textContent=version;
by("settings").onclick=()=>{if(!settingsPanel.open)settingsPanel.showModal();focus(by("settings-account"))};
by("settings-close").onclick=()=>settingsPanel.close();
settingsPanel.addEventListener("close",()=>focus(by("settings")));
by("settings-account").onclick=()=>{settingsPanel.close();openSources()};
by("settings-refresh").onclick=()=>{settingsPanel.close();by("updates").click()};
by("updates").onclick=async()=>{
 if(!updatePanel.open)updatePanel.showModal();
 focus(by("update-close"));
 const msg=by("update-status"),link=by("update-download"),apply=by("update-apply");
 msg.textContent="جارٍ فحص أحدث نسخة…";link.hidden=true;apply.hidden=true;currentOffer=null;
 try{
  if(!window.MawjaUpdates)throw Error("التحديث المباشر متاح من النسخة المثبتة.");
  currentOffer=await MawjaUpdates.check();
  if(currentOffer){
   msg.textContent="نسخة "+currentOffer.version+" متاحة. اضغط تحديث الآن.";
   apply.hidden=false;focus(apply);
  }else msg.textContent="أنت على آخر نسخة متاحة.";
 }catch{msg.textContent="تعذّر فحص التحديث. شيّك الإنترنت أو افتح صفحة الإصدارات.";link.hidden=false}
};
by("update-apply").onclick=async()=>{
 if(!currentOffer)return;
 const control=by("update-apply"),msg=by("update-status");
 control.disabled=true;msg.textContent="جارٍ تنزيل التحديث والتحقق منه…";
 try{await MawjaUpdates.apply(currentOffer)}
 catch{msg.textContent="ما قدرنا نثبّت التحديث داخل التطبيق. نسختك الحالية كما هي.";by("update-download").hidden=false;control.disabled=false}
};
by("update-close").onclick=()=>updatePanel.close();
updatePanel.addEventListener("close",()=>focus(by("updates")));
const remembered=read();renderAccountState();list();
if(remembered?.config?.remember){
 const cfg=remembered.config;
 by("profile").value=cfg.name||"";by("username").value=cfg.user||"";by("server").value=cfg.server||"";by("remember").checked=true;by("allow-http").checked=!!cfg.allowHttp;
 fav=new Set(Array.isArray(remembered.favorites)?remembered.favorites.map(oldKey):[]);pendingRestore=remembered;
 void signin({...cfg,allowHttp:packaged&&!!cfg.allowHttp},true);
} else {goHome();openSources()}
window.MawjaAppReady=true;
})();
