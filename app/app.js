(() => {
"use strict";
const by=id=>document.getElementById(id), video=by("video"), panel=by("source-dialog"), channels=by("channels"), api=window.MawjaProvider;
const storage="mawja:account:v1", pageSize=45, version=window.MawjaUpdates?.version||"1.4.42";
const titles={live:"القنوات",movies:"الأفلام",series:"المسلسلات",episodes:"الحلقات"};
const itemKey=item=>(item.kind||"live")+":"+item.id;
const oldKey=value=>String(value).includes(":")?String(value):"live:"+String(value);
const number=new Intl.NumberFormat("ar-JO",{useGrouping:false});
const localFile=location.protocol==="file:",desktopMode=localFile&&document.documentElement.dataset.edition==="desktop",packaged=localFile&&!desktopMode;
let desktopDownload=null;
document.body.classList.toggle("tv-package",packaged);
document.body.classList.toggle("desktop-flix",desktopMode);
const customDesignEnabled=true;
const mobileMode=!localFile&&/android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent)&&!/web[o0]s|netcast|smart[- ]?tv|tizen|hbbtv/i.test(navigator.userAgent);
document.body.classList.toggle("mobile-flix",mobileMode);
if(mobileMode)by("home-description").textContent="قنواتك، مسلسلاتك وأفلامك بمكان واحد.";

if(desktopMode)by("remember-text").textContent="تذكّر الاشتراك في هذا المتصفح";
const tvFields=new Map();
let editingField=null,keyboardSeen=false,keyboardClose=0;
function paintTvField(field){
 const item=tvFields.get(field);if(!item)return;
 const label=field.getAttribute("aria-label")||item.label;
 item.button.setAttribute("aria-label",label+"، اضغط موافق للكتابة");
 item.text.textContent=field.value?(field.type==="password"?"••••••":field.value):field.placeholder||label;
 item.button.classList.toggle("has-value",!!field.value);
}
function endTvEdit(restore=false){
 if(!editingField)return false;
 const field=editingField,item=tvFields.get(field);editingField=null;keyboardSeen=false;clearTimeout(keyboardClose);
 if(document.activeElement===field)field.blur();
 field.hidden=true;item.button.hidden=false;paintTvField(field);
 if(restore)focus(item.button);
 return true;
}
function initTvFields(){
 if(!packaged&&!/web[o0]s|netcast/i.test(navigator.userAgent))return;
 for(const field of document.querySelectorAll('input:not([type]),input[type="text"],input[type="search"],input[type="password"],input[type="url"],input[type="email"],input[type="number"],input[type="tel"],textarea')){
  const button=document.createElement("button"),text=document.createElement("span"),hint=document.createElement("span");
  const label=field.labels?.[0]?.textContent.trim()||field.placeholder||"حقل النص";
  button.type="button";button.className="tv-text-entry";button.id="tv-"+field.id;
  button.setAttribute("aria-controls",field.id);
  text.className="tv-text-value";hint.className="tv-text-ok";hint.textContent="موافق";hint.setAttribute("aria-hidden","true");
  if(field.dir)text.dir=field.dir;else text.dir="auto";
  button.append(text,hint);field.after(button);field.hidden=true;field.tabIndex=-1;field.required=false;
  tvFields.set(field,{button,text,label});paintTvField(field);
  button.onclick=()=>{
   endTvEdit(false);editingField=field;keyboardSeen=false;button.hidden=true;field.hidden=false;
   field.focus({preventScroll:true})
  };
  field.addEventListener("input",()=>paintTvField(field));
  field.addEventListener("blur",()=>{if(editingField===field)endTvEdit(false)});
  field.addEventListener("keydown",event=>{
   if(event.isComposing)return;
   if(event.key==="Enter"||event.keyCode===13){event.preventDefault();event.stopPropagation();if(field.id==="search"&&searchTimer)applySearch();endTvEdit(true)}
  });
 }
 document.addEventListener("keyboardStateChange",e=>{
  if(!editingField)return;
  clearTimeout(keyboardClose);
  if(e.detail?.visibility===true){keyboardSeen=true;return}
  if(e.detail?.visibility===false&&keyboardSeen){
   const field=editingField;
   keyboardClose=setTimeout(()=>{if(editingField===field)endTvEdit(true)},420);
  }
 });
}
let section="live",catalogues={},seriesItem=null,libraryRequest=null,libraryBusy=false,libraryError="",hudTimer=0,lastLive=null;
let config=null, catalogue=[], fav=new Set(), page=0, favoritesOnly=false,current=null,activeController=null,statusTimer=0,format="m3u8",base="";
let routeTarget=null,routeVideoTimer=0,manualRefresh=null;
let subscriptionKnown=false,subscriptionExpires=0,subscriptionReference=null,subscriptionCheckFailed=false;
const subscriptionDay=86400000;
function rememberSubscription(response){
 subscriptionKnown=true;subscriptionExpires=response.expiresAt||0;subscriptionCheckFailed=false;
 subscriptionReference=response.providerNow?{at:performance.now(),epoch:response.providerNow}:null;
 paintSubscription();
}
function paintSubscription(){
 const container=by("subscription-duration"),left=by("subscription-remaining"),date=by("subscription-expiry");
 container.hidden=!config;if(!config)return;
 date.hidden=!subscriptionExpires;
 if(!subscriptionKnown){left.textContent=subscriptionCheckFailed?"تعذّر التحقق من المزوّد":"جارٍ التحقق من المزوّد…";return}
 if(!subscriptionExpires){left.textContent="المزوّد ما أرسل تاريخ انتهاء";return}
 const now=subscriptionReference?subscriptionReference.epoch+performance.now()-subscriptionReference.at:Date.now();
 const diff=subscriptionExpires-now,days=Math.ceil(diff/subscriptionDay);
 left.textContent=diff<=0?"انتهى الاشتراك":diff<subscriptionDay?"باقي أقل من يوم":days===1?"باقي يوم واحد":days===2?"باقي يومين":"باقي "+number.format(days)+(days<=10?" أيام":" يوم");
 let expiry;
 try{expiry=new Intl.DateTimeFormat("ar-JO",{timeZone:"Asia/Amman",day:"numeric",month:"long",year:"numeric"}).format(subscriptionExpires)}
 catch{expiry=new Date(subscriptionExpires).toISOString().slice(0,10)}
 date.textContent="تاريخ الانتهاء: "+expiry;
}
function showSubscription(){
 paintSubscription();
 if(!config||subscriptionKnown)return;
 const active=config;subscriptionCheckFailed=false;paintSubscription();
 void ensureSession().catch(()=>{if(config===active){subscriptionCheckFailed=true;paintSubscription()}});
}
function setPasswordVisible(visible){
 const input=by("password"),eye=by("password-visibility"),label=visible?"إخفاء كلمة السر":"إظهار كلمة السر";
 input.type=visible?"text":"password";
 eye.setAttribute("aria-label",label);eye.setAttribute("title",label);eye.setAttribute("aria-pressed",String(visible));
 eye.querySelector(".eye-slash").toggleAttribute("hidden",!visible);
 paintTvField(input);
}
let playTheaterOrigin=null;
let episodeReturn=null,sessionReady=false,sessionRequest=null,sessionAbort=null,searchTimer=0;
function clearSession(){
 if(manualRefresh){manualRefresh.abort();manualRefresh=null}
 if(sessionAbort)sessionAbort.abort();
 sessionAbort=null;sessionRequest=null;sessionReady=false;
}
function ensureSession(){
 if(sessionReady)return Promise.resolve();
 if(sessionRequest)return sessionRequest;
 const active=config,c=new AbortController();sessionAbort=c;
 const timer=setTimeout(()=>c.abort(),13000);
 const pending=(async()=>{
  const data=await api.authenticate(active,c.signal);
  if(config!==active||sessionAbort!==c)throw new DOMException("cancelled","AbortError");
  base=data.base;format=data.format;sessionReady=true;rememberSubscription(data);save();
 })();
 sessionRequest=pending;
 void pending.catch(()=>{}).finally(()=>{
  clearTimeout(timer);
  if(sessionRequest===pending){sessionRequest=null;sessionAbort=null}
 });
 return pending;
}
function restoreLivePreview(){
 if(section!=="live"||current||!lastLive)return;
 const item=catalogue.find(x=>itemKey(x)===lastLive);
 if(item){current=item;showStage(channelName(item),"اضغط تشغيل للرجوع لآخر قناة.");paintPlayback()}
}
function applySearch(){
 clearTimeout(searchTimer);searchTimer=0;page=0;list();
}
let historyKey="",watchHistory={},episodeProgress={},resumeSeek=null,hasPlayed=false,lastProgressWrite=0,resumeIntent=0;
const watchable=i=>i?.kind==="movie"||i?.kind==="episode";
const serial=i=>i?{id:i.id,kind:i.kind,name:i.name,group:i.group,ext:i.ext,season:i.season,episode:i.episode,intro:i.intro}:null;
function localScope(c){
 const scope=c.server+"\n"+c.user;
 let a=2166136261,b=0x72ab468e;
 for(let i=0;i<scope.length;i++){const code=scope.charCodeAt(i);a=Math.imul(a^code,16777619);b=Math.imul(b+code,0x45d9f3b)}
 return "mawja:continue:v1:"+(a>>>0).toString(36)+"-"+(b>>>0).toString(36);
}
function loadWatchHistory(){
 historyKey=config?localScope(config):"";
 loadListOrders();
 try{const saved=historyKey?JSON.parse(localStorage.getItem(historyKey)):null;watchHistory=saved&&typeof saved==="object"&&!Array.isArray(saved)?saved:{}}catch{watchHistory={}}
 episodeProgress={};
 try{
  const saved=historyKey?JSON.parse(localStorage.getItem(historyKey+":episodes")):null;
  if(saved&&typeof saved==="object"&&!Array.isArray(saved))episodeProgress=saved;
 }catch{}
 for(const [key,entry] of Object.entries(watchHistory)){
  if(key.startsWith("series:")&&entry?.item?.id)episodeProgress[key+":"+itemKey(entry.item)]??=entry;
 }
 paintResumeShelf();
}
function watchKey(item,series=seriesItem){
 if(item?.kind==="movie")return itemKey(item);
 if(item?.kind==="episode"&&series?.id)return "series:"+series.id;
 return "";
}
function checkpointKey(item){return item?.kind==="episode"&&seriesItem?watchKey(item)+":"+itemKey(item):""}
function checkpointFor(item){
 const entry=item?.kind==="episode"?episodeProgress[checkpointKey(item)]:watchHistory[watchKey(item)];
 return entry?.item?.id===item?.id?entry:null;
}
function storeCheckpoints(){
 if(!historyKey)return;
 try{localStorage.setItem(historyKey,JSON.stringify(watchHistory));
  localStorage.setItem(historyKey+":episodes",JSON.stringify(episodeProgress))}catch{}
}
function updateCardProgress(row,item){
 if(!row||!watchable(item))return;
 const mark=row.querySelector(".watch-mark"), checkpoint=checkpointFor(item);
 const visible=checkpoint&&(checkpoint.finished||checkpoint.position>=.9);
 mark.hidden=!visible;
 if(!visible)return;
 mark.lastElementChild.textContent=checkpoint.finished?"تمت المشاهدة":"كمّل من "+stamp(checkpoint.position);
 const progress=mark.firstElementChild;
 progress.hidden=!(checkpoint.length>0);
 if(!progress.hidden){progress.max=checkpoint.length;progress.value=checkpoint.finished?checkpoint.length:Math.min(checkpoint.position,checkpoint.length)}
}
function saveProgress(force=false,finished=false){
 if(!historyKey||!hasPlayed||!watchable(current)||resumeSeek||video.error||(!force&&video.seeking))return;
 const seconds=Number(video.currentTime),max=Number(video.duration),now=Date.now();
 if(!Number.isFinite(seconds)||(!finished&&seconds<0.9)||(!force&&now-lastProgressWrite<4500))return;
 const key=watchKey(current);if(!key)return;
 const old=checkpointFor(current);
 if(old&&watchHistory[key]?.item?.id===current.id&&old.finished===finished&&Math.abs(old.position-seconds)<.25)return;
 lastProgressWrite=now;
 watchHistory[key]={item:serial(current),series:current.kind==="episode"?serial(seriesItem):null,position:seconds,
  length:Number.isFinite(max)?max:0,updated:now,finished:finished||video.ended,next:null,dismissed:!!watchHistory[key]?.dismissed};
 if(watchHistory[key].finished&&current.kind==="episode"){
  const i=catalogue.findIndex(x=>itemKey(x)===itemKey(current));
  if(i>=0)watchHistory[key].next=serial(catalogue[i+1]);
 }
 const episodeKey=checkpointKey(current);
 if(episodeKey){
  episodeProgress[episodeKey]=watchHistory[key];
  if(Object.keys(episodeProgress).length>1200){
   const oldest=Object.entries(episodeProgress).reduce((a,b)=>a[1].updated<b[1].updated?a:b);delete episodeProgress[oldest[0]];
  }
 }
 updateCardProgress(renderedRows.get(itemKey(current)),current);
 const recent=Object.entries(watchHistory).sort((a,b)=>b[1].updated-a[1].updated).slice(0,30);
 watchHistory=Object.fromEntries(recent);
 storeCheckpoints();
 if(inGrid()&&!by("library-layout").hidden&&!document.body.classList.contains("theater"))paintResumeShelf();
}
function applyResume(){
 if(!resumeSeek||!current||resumeSeek.id!==itemKey(current)||video.readyState<1)return;
 const saved=resumeSeek;
 if(Number.isFinite(video.duration)&&saved.position>=video.duration){resumeSeek=null;return}
 try{video.currentTime=saved.position;if(Math.abs(video.currentTime-saved.position)<.75)resumeSeek=null}catch{}
}
const resumePanel=by("resume-shelf"),resumeToggle=by("resume-toggle"),resumeItems=by("resume-items");
let resumeArtObserver=null,lastDismissed=null;
function resumeEntries(){
 const scope=section==="movies"?"movie":section==="series"?"episode":"";
 return scope?applyListOrder(Object.entries(watchHistory).filter(([,entry])=>entry?.item?.kind===scope&&!entry.dismissed&&(!entry.finished||entry.next))
  .sort((a,b)=>b[1].updated-a[1].updated),"resume:"+section,x=>x[0]):[];
}
function paintResumeShelf(){
 const entries=resumeEntries();
 resumeToggle.hidden=!entries.length;
 if(customDesignEnabled&&by("design-hero").getAttribute("data-active")==="yes")renderDesignHero();
}
function openResumePanel(){
 if(!resumeEntries().length||!resumePanel.hidden)return;
 lastDismissed=null;by("resume-undo").hidden=true;
 resumePanel.hidden=false;document.body.classList.add("resume-view");resumeToggle.setAttribute("aria-expanded","true");
 drawResumeCards();resumeItems.scrollTop=0;
 focus(resumeItems.querySelector(".resume-card")||by("resume-close"));
}
function drawResumeCards(){
 if(resumeArtObserver){resumeArtObserver.disconnect();resumeArtObserver=null}
 const entries=resumeEntries();resumeItems.textContent="";
 const note=by("resume-feedback");
 note.hidden=!!entries.length;note.textContent=entries.length?"":"ما في عناوين بقائمة كمّل المشاهدة.";
 if(!entries.length)return;
 const artByKey=new Map(entries.map(([,entry])=>[itemKey(entry.series||entry.item),""]));
 for(const item of catalogue){const key=itemKey(item);if(artByKey.has(key)){artByKey.set(key,item.poster||descriptions.get(key)?.poster);}}
 const fallback=section==="movies"?"◇":"▤";
 if(typeof IntersectionObserver==="function")resumeArtObserver=new IntersectionObserver((entries,observer)=>{
  for(const e of entries)if(e.isIntersecting){observer.unobserve(e.target);queuePoster(e.target.querySelector("img"),e.target.dataset.poster)}
 },{root:resumeItems,rootMargin:"80px"});
 by("resume-title").textContent=section==="movies"?"كمّل مشاهدة الأفلام":"كمّل مشاهدة المسلسلات";
 for(const [key,entry] of entries){
  const button=document.createElement("button"),title=document.createElement("strong"),detail=document.createElement("small");
  const target=entry.finished?entry.next:entry.item;
  button.type="button";button.className="resume-card";button.dataset.resumeKey=key;
  title.textContent=arabicTitle(entry.series?.name||entry.item.name);
  const episode=target.kind==="episode"?"موسم "+number.format(target.season||1)+" · حلقة "+number.format(target.episode||1)+" · ":"";
  detail.textContent=episode+(entry.finished?"الحلقة التالية":"من "+stamp(entry.position));
  const media=document.createElement("span"),img=document.createElement("img"),icon=document.createElement("span");
  media.className="resume-art";img.alt="";img.hidden=true;icon.textContent=fallback;icon.setAttribute("aria-hidden","true");media.append(icon,img);
  const caption=document.createElement("span");caption.className="resume-caption";caption.append(title,detail);
  button.append(media,caption);
  const art=artByKey.get(itemKey(entry.series||entry.item));
  if(art){img.dataset.poster=art;if(resumeArtObserver)resumeArtObserver.observe(media);else queuePoster(img,art);media.dataset.poster=art;}
  if(!entry.finished&&entry.length>0){
   const progress=document.createElement("progress");progress.max=entry.length;progress.value=Math.min(entry.position,entry.length);
   progress.setAttribute("aria-label","تقدّم المشاهدة");button.append(progress);
  }
  button.onclick=()=>{closeResumePage(false);void resumeFrom(entry)};
  const remove=document.createElement("button"),tile=document.createElement("article");
  tile.className="resume-entry";tile.dataset.orderId=key;remove.className="resume-remove";remove.type="button";
  remove.setAttribute("aria-label","إزالة "+title.textContent+" من كمّل المشاهدة");
  remove.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7h16m-10 0V4h4v3m4 0-.7 13H6.7L6 7m4 4v5m4-5v5"/></svg><span>إزالة</span>';
  remove.onclick=()=>dismissResume(key,tile);
  tile.append(button,remove);resumeItems.append(tile);
 }
}
function dismissResume(key,tile){
 const entry=watchHistory[key];if(!entry||entry.dismissed)return;
 const i=Array.from(resumeItems.children).indexOf(tile),scroll=resumeItems.scrollTop;
 entry.dismissed=true;lastDismissed=key;storeCheckpoints();paintResumeShelf();
 by("resume-undo").hidden=false;
 drawResumeCards();resumeItems.scrollTop=scroll;
 const next=resumeItems.children[Math.min(i,resumeItems.children.length-1)];
 focus(next?.querySelector(".resume-card")||by("resume-undo"));
}
by("resume-undo").onclick=()=>{
 const key=lastDismissed,entry=key&&watchHistory[key];
 if(entry){entry.dismissed=false;storeCheckpoints();paintResumeShelf()}
 lastDismissed=null;by("resume-undo").hidden=true;
 drawResumeCards();
 focus([...resumeItems.querySelectorAll(".resume-card")].find(b=>b.dataset.resumeKey===key)||by("resume-close"));
};
resumeToggle.onclick=openResumePanel;
by("resume-close").onclick=()=>closeResumePage();
function closeResumePage(restore=true){
 if(resumePanel.hidden)return;
 if(orderDrag?.parent===resumeItems)finishListMove(false);
 resumePanel.hidden=true;document.body.classList.remove("resume-view");
 if(resumeArtObserver){resumeArtObserver.disconnect();resumeArtObserver=null}
 resumeItems.textContent="";
 resumeToggle.setAttribute("aria-expanded","false");
 if(restore&&!by("library-layout").hidden)focus(!resumeToggle.hidden?resumeToggle:channels.querySelector("button")||by("category-toggle"));
}
async function resumeFrom(entry){
 if(!config)return;
 const ticket=++resumeIntent,account=config,target=entry.finished?entry.next:entry.item;
 if(!target)return;
 by("resume-feedback").textContent="";
 if(entry.series){
  await openLibrary("episodes",entry.series,true);
  if(ticket!==resumeIntent||config!==account||section!=="episodes")return;
  const found=catalogue.find(x=>itemKey(x)===itemKey(target));
  if(!found){await openLibrary("series");routeIndicator(null,"ما قدرنا نفتح الحلقة المحفوظة. جرّب تفتح المسلسل من المكتبة.");return}
  selectChannel(found);
 }else{
  await openLibrary("movies",null,true);
  if(ticket!==resumeIntent||config!==account||section!=="movies")return;
  selectChannel(catalogue.find(x=>itemKey(x)===itemKey(target))||target);
 }
 if(current&&itemKey(current)===itemKey(target))focus(by("play"));
}
const covers=new Map(),descriptions=new Map(),episodeCache=new Map();
const renderedItems=new Map(),renderedRows=new Map();
let lastPlayingRow=null, continuousItems=[], renderedCount=0;
function ensureCard(id){
 if(!id)return null;
 if(!renderedRows.has(id)&&inVOD()){
  const i=continuousItems.findIndex(x=>itemKey(x)===id);
  if(i>=renderedCount)appendCards(continuousItems,i<0?renderedCount:Math.ceil((i+1)/pageSize)*pageSize);
 }
 return renderedRows.get(id)||null;
}
let previewTimer=0,posterJobs=[],posterActive=0;
function pumpPosters(){
 while(posterActive<3&&posterJobs.length){
  const next=posterJobs.shift();if(!next.img?.isConnected)continue;
  posterActive++;
  void Promise.resolve(next.logo?setChannelLogo(next.img,next.logo):setCover(next.img,next.url)).finally(()=>{posterActive--;pumpPosters()});
 }
}
function queuePoster(img,url,logo=null){if(!img||(!url&&!logo))return;posterJobs.push({img,url,logo});pumpPosters()}
let highlighted=null,detailTimer=0,detailRequest=null,posterObserver=null, returnToSeries=null;
const inVOD=()=>section==="movies"||section==="series"||section==="episodes";
const inGrid=()=>section==="movies"||section==="series";
function trimCache(cache,max){while(cache.size>max)cache.delete(cache.keys().next().value)}
function cancelDetails(){clearTimeout(detailTimer);detailTimer=0;if(detailRequest)detailRequest.abort();detailRequest=null}
function resetPresentation(){languagesBySection.clear();yearsBySection.clear();clearTimeout(previewTimer);cancelDetails();highlighted=null;returnToSeries=null;covers.clear();logoResults.clear();descriptions.clear();episodeCache.clear();posterJobs=[]}
function requestCover(url,timeout=9000){
 if(!covers.has(url)){
  covers.set(url,(async()=>{
   if(/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(url))return url;
   const owner=config,generation=cacheGeneration,slot=artSlot(url);
   const cached=owner?.remember?await readCatalog(owner,slot):null;
   if(cached?.url===url&&typeof cached.source==="string"&&cached.source.startsWith("data:image/"))return cached.source;
   if(owner!==config)return "";
   const c=new AbortController(),timer=setTimeout(()=>c.abort(),timeout);
   try{
    const res=await fetch(url,{signal:c.signal,credentials:"omit",referrerPolicy:"no-referrer",redirect:"error"});
    let type=(res.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
    if(type==="image/jpg")type="image/jpeg";
    if(type==="image/x-png")type="image/png";
    const types=["image/jpeg","image/png","image/webp","image/gif","image/avif"];
    if(!res.ok||(!types.includes(type)&&type!==""&&type!=="application/octet-stream")||Number(res.headers.get("content-length"))>2500000)return "";
    let blob=await res.blob();if(!blob.size||blob.size>2500000)return "";
    if(!types.includes(type)){
     const h=new Uint8Array(await blob.slice(0,12).arrayBuffer());
     if(h[0]===137&&h[1]===80&&h[2]===78&&h[3]===71)type="image/png";
     else if(h[0]===255&&h[1]===216&&h[2]===255)type="image/jpeg";
     else if(h[0]===71&&h[1]===73&&h[2]===70)type="image/gif";
     else if(String.fromCharCode(...h.slice(0,4))==="RIFF"&&String.fromCharCode(...h.slice(8,12))==="WEBP")type="image/webp";
     else return "";
    }
    if(blob.type!==type)blob=new Blob([blob],{type});
    const source=await new Promise(resolve=>{const r=new FileReader();r.onerror=()=>resolve("");r.onload=()=>resolve(String(r.result||""));r.readAsDataURL(blob)});
    if(owner===config&&generation===cacheGeneration&&source&&blob.size<=220000)void writeCatalog(owner,slot,{url,source});
    return source;
   }catch{return ""}
   finally{clearTimeout(timer)}
  })());
  trimCache(covers,32);
 }
 return covers.get(url);
}
function setCover(img,url){
 const old=img.dataset.art||"";
 if(old===url&&(img.hasAttribute("src")||img.dataset.loading==="yes"))return;
 img.dataset.art=url;img.dataset.loading=url?"yes":"";img.hidden=true;img.removeAttribute("src");
 if(!url)return;
 return requestCover(url).then(source=>{
  if(img.dataset.art!==url)return;
  img.dataset.loading="";
  if(source){img.onerror=()=>{img.hidden=true};img.src=source;img.hidden=false}
 });
}
const logoResults=new Map(), directoryVersion="logo-directory-v1";
let directoryPromise=null,directoryReady=null,directoryRetryAt=0;
function normalizeLogoName(name){
 return String(name).normalize("NFKC").toLowerCase().replace(/[\u064b-\u065f\u0640]/g,"")
  .replace(/[أإآٱ]/g,"ا").replace(/[٠-٩۰-۹]/g,x=>String("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹".indexOf(x)%10))
  .replace(/[^a-z0-9\u0621-\u064a]/g,"");
}
function publicLogoCandidates(name){
 const original=String(name||"").trim();
 // EPG IDs commonly use an IPTV-org style suffix (AlJazeera.qa).
 const undotted=original.replace(/\.[a-z]{2,3}$/i,"");
 const clean=undotted.replace(/[\[(](?:[a-z]{2,3}|fhd|uhd|4k|hd|sd|hevc|1080p|720p|eng(?:lish)?\s*subs?|arabic)[\])]/gi," ")
  .replace(/(?:^|[\s|·:_-])(?:fhd|uhd|4k|8k|h[.]?d|sd|1080p|720p|hevc|h265|h264)(?=$|[\s|·:_-])/gi," ");
 const parts=clean.split(/[|·:]/).map(x=>x.trim()).filter(Boolean);
 return [...new Set([normalizeLogoName(clean),normalizeLogoName(undotted),...parts.reverse().map(normalizeLogoName)])].filter(x=>x.length>=4);
}
function originalLogoKeys(item){
 const names=Array.isArray(item.logoNames)?item.logoNames:[];
 // item.name is still the provider's raw value; channelName() is presentation only.
 return [...new Set([...names,item.name].flatMap(publicLogoCandidates))];
}
function logoDirectory(owner){
 if(directoryReady)return Promise.resolve(directoryReady);
 if(directoryPromise)return directoryPromise;
 if(performance.now()<directoryRetryAt)return Promise.resolve(null);
 directoryPromise=(async()=>{
  const stored=owner?.remember?await readCatalog(owner,directoryVersion):null;
  if(stored?.version===1&&stored.logos)return directoryReady=stored.logos;
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),6500);
  try{
   const response=await fetch("https://raw.githubusercontent.com/BaselGhanem/Iptv/main/releases/channel-logos-v1.json",{signal:ctrl.signal,credentials:"omit",referrerPolicy:"no-referrer",redirect:"error"});
   if(!response.ok)throw Error("Directory");
   const raw=await response.text();if(raw.length>950000)throw Error("Directory size");
   const data=JSON.parse(raw);if(data.version!==1||!data.logos||typeof data.logos!=="object"||Array.isArray(data.logos))throw Error("Directory format");
   directoryReady=data.logos;
   if(config===owner)void writeCatalog(owner,directoryVersion,data);
   return directoryReady;
  }catch{directoryRetryAt=performance.now()+60000;return null}
  finally{clearTimeout(timer)}
 })().finally(()=>{directoryPromise=null});
 return directoryPromise;
}
function logoRaster(source){
 if(!source)return Promise.resolve("");
 return new Promise(resolve=>{
  const image=new Image();
  image.onload=()=>{
   try{
    const ratio=Math.min(1,120/image.naturalWidth,82/image.naturalHeight),canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
    canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
    resolve(canvas.toDataURL("image/png"));
   }catch{resolve("")}
  };
  image.onerror=()=>resolve("");image.src=source;
 });
}
function channelLogo(item){
 const owner=config,urls=[...new Set([item.poster,...(Array.isArray(item.logos)?item.logos:[])].filter(Boolean))];
 const signature=[item.id,item.name,...urls].join("\n"),id="channel-logo:"+(Number(item.id.slice(-8))%900);
 const keys=originalLogoKeys(item),aliasStamp="original-v2:"+keys.join("|"),jobKey=signature+"\n"+aliasStamp;
 if(!logoResults.has(jobKey)){
  const job=(async()=>{
   const cached=owner?.remember?await readCatalog(owner,id):null;
   if(cached?.signature===signature){
    if(cached.image)return cached.image;
    if(cached.aliasStamp===aliasStamp&&cached.retryAt>Date.now())return "";
   }
   if(owner!==config)return "";
   let image="";
   for(const url of urls.slice(0,3)){
    image=await logoRaster(await requestCover(url,3300));if(image)break;
   }
   if(!image&&owner===config){
    const aliases=await logoDirectory(owner);
    if(aliases){
     const candidates=[...new Set(keys.map(k=>Object.prototype.hasOwnProperty.call(aliases,k)?aliases[k]:""))]
      .filter(v=>typeof v==="string"&&/^https:\/\/(?:upload\.wikimedia\.org|i\.imgur\.com|images\.pluto\.tv)\//i.test(v)&&!urls.includes(v));
     for(const url of candidates.slice(0,3)){
      image=await logoRaster(await requestCover(url,3300));
      if(image)break;
     }
    }
   }
   if(owner===config&&(image||directoryReady))void writeCatalog(owner,id,{signature,aliasStamp,image,retryAt:Date.now()+900000});
   if(!image)setTimeout(()=>{if(logoResults.get(jobKey)===job)logoResults.delete(jobKey)},900000);
   return image;
  })();
  logoResults.set(jobKey,job);trimCache(logoResults,900);
 }
 return logoResults.get(jobKey);
}
async function setChannelLogo(img,item){
 const image=await channelLogo(item);
 if(img.isConnected&&image){img.src=image;img.hidden=false}
}

function spotInfo(item){
 const info=Object.assign({},item||{});
 const detail=item&&descriptions.get(itemKey(item));
 for(const k of Object.keys(detail||{}))if(detail[k])info[k]=detail[k];
 return info;
}
function downloadableVideo(item){
 return watchable(item)&&["mp4","m4v","mov","mkv","webm"].includes(item.ext);
}
function downloadName(item,series){
 const raw=item.kind==="episode"?[series?.name,"S"+(item.season||1)+"E"+(item.episode||1),item.name].filter(Boolean).join(" - "):item.name;
 return (String(raw||"Basel Flix").replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g," ").replace(/[. ]+$/g,"").trim().slice(0,140).replace(/[. ]+$/g,"")||"Basel Flix")+"."+item.ext;
}
function videoFileSignature(bytes,ext){
 if(ext==="mkv"||ext==="webm")return bytes[0]===26&&bytes[1]===69&&bytes[2]===223&&bytes[3]===163;
 return bytes[4]===102&&bytes[5]===116&&bytes[6]===121&&bytes[7]===112;
}
function paintDownload(id,item){
 const b=by(id);if(!b)return;
 b.hidden=!desktopMode||(!desktopDownload&&!downloadableVideo(item));
 b.textContent=desktopDownload?"إلغاء التنزيل":item?.kind==="episode"?"تنزيل الحلقة":"تنزيل الفيلم";
}
function desktopDownloadStatus(message){
 for(const id of ["spot-download-status","video-download-status"]){const el=by(id);if(el)el.textContent=message}
}
async function downloadDesktopVideo(item){
 if(!desktopMode)return;
 if(desktopDownload){desktopDownload.abort();return}
 if(!config||!downloadableVideo(item))return;
 if(typeof window.showSaveFilePicker!=="function"){desktopDownloadStatus("افتح Basel Flix بمتصفح Chrome أو Edge لتنزيل الفيديو.");return}
 const owner=config,ac=new AbortController();
 let reader=null,writer=null,timer=0;
 desktopDownload=ac;paintDownload("spot-download",highlighted);paintDownload("video-download",current);
 try{
  const name=downloadName(item,seriesItem);
  const handle=await window.showSaveFilePicker({suggestedName:name});
  if(ac.signal.aborted||config!==owner)throw new DOMException("Cancelled","AbortError");
  const address=api.streamURL(base,owner.user,owner.pass,item.id,item.ext,item.kind);
  desktopDownloadStatus("جارٍ الاتصال بالمزوّد…");
  timer=setTimeout(()=>ac.abort(),20000);
  const response=await fetch(address,{signal:ac.signal,credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",cache:"no-store"});
  if(response.status!==200||!response.body)throw Error("provider");
  const type=(response.headers.get("Content-Type")||"").split(";")[0].trim().toLowerCase();
  if(type&&!type.startsWith("video/")&&!["application/octet-stream","binary/octet-stream","application/mp4","application/force-download","application/x-download","application/download"].includes(type))throw Error("provider");
  reader=response.body.getReader();
  const header=new Uint8Array(8),pending=[];let filled=0;
  while(filled<header.length){
   const chunk=await reader.read();if(chunk.done)throw Error("provider");
   pending.push(chunk.value);const slice=chunk.value.subarray(0,header.length-filled);header.set(slice,filled);filled+=slice.length;
  }
  if(!videoFileSignature(header,item.ext))throw Error("provider");
  clearTimeout(timer);
  writer=await handle.createWritable();
  let saved=0,last=0;
  desktopDownloadStatus("جارٍ تنزيل الفيديو…");
  const write=async chunk=>{
   if(ac.signal.aborted||config!==owner)throw new DOMException("Cancelled","AbortError");
   await writer.write(chunk);saved+=chunk.byteLength;
   if(Date.now()-last>700){last=Date.now();desktopDownloadStatus("جارٍ التنزيل: "+Math.floor(saved/1048576)+" MB")}
  };
  for(const chunk of pending)await write(chunk);
  while(true){const chunk=await reader.read();if(chunk.done)break;await write(chunk.value)}
  if(ac.signal.aborted||config!==owner)throw new DOMException("Cancelled","AbortError");
  await writer.close();writer=null;
  desktopDownloadStatus("تم تنزيل الفيديو.");
 }catch(error){
  if(writer)await writer.abort().catch(()=>{});
  desktopDownloadStatus(error?.name==="AbortError"?"توقف التنزيل.":"ما قدرنا ننزّل الملف من المزوّد. التشغيل يبقى متاح.");
 }finally{
  clearTimeout(timer);if(reader)void reader.cancel().catch(()=>{});
  ac.abort();desktopDownload=null;paintDownload("spot-download",highlighted);paintDownload("video-download",current);
 }
}

let episodeArtRequest=null;
function paintEpisodeArt(img,urls){
 const choices=[...new Set(urls.filter(Boolean))];
 const key=JSON.stringify(choices);
 if(episodeArtRequest?.key===key)return;
 const request={key};episodeArtRequest=request;
 img.hidden=true;img.removeAttribute("src");img.dataset.art="";
 void (async()=>{
  for(const url of choices){
   const source=await requestCover(url);
   if(episodeArtRequest!==request)return;
   if(!source)continue;
   const probe=new Image();probe.src=source;
   try{if(probe.decode)await probe.decode();else await new Promise((ok,no)=>{if(probe.complete){probe.naturalWidth?ok():no();return}probe.onload=ok;probe.onerror=no;})}catch{continue}
   if(episodeArtRequest!==request)return;
   img.src=source;img.hidden=false;return;
  }
 })();
}
function paintSpot(item,loading=false){
 const slot=by("spotlight"),active=inVOD()&&!current;
 slot.hidden=!active;document.body.classList.toggle("show-spot",active);
 if(!active)return;
 const info=spotInfo(item);
 by("spot-label").textContent=item?section==="episodes"?(seriesItem?.name||"المسلسل"):item.kind==="series"?"مسلسل":"فيلم":"مكتبة Basel Flix";
 by("spot-title").textContent=item?.kind==="episode"?episodeLabel(item).title:channelName(item)||titles[section];
 const meta=[info.year,naturalGenre(info.genre)||(item?.group?groupName(item.group):""),info.rating,info.duration].filter(x=>x&&x!=="بدون تصنيف").join("  ·  ");
 by("spot-meta").textContent=meta;by("spot-meta").hidden=!meta;
 by("spot-plot").textContent=info.plot||(item?(loading?"جاري جلب النبذة…":(item.kind==="movie"||item.kind==="series"?"افتح التفاصيل لعرض النبذة أو البحث عنها.":"ما في نبذة للحلقة.")):"اختار عنوان من المكتبة لمعاينته.");
 paintDownload("spot-download",item);
 by("spot-actions").hidden=!item;by("spot-more").hidden=!(info.plot||info.cast||info.director||item?.kind==="movie"||item?.kind==="series");
 const img=by("spot-img"),parent=spotInfo(seriesItem);
 if(item?.kind==="episode")paintEpisodeArt(img,[info.poster,info.seriesPoster,parent.poster,info.seriesBackdrop,parent.backdrop,info.backdrop]);
 else{
  if(episodeArtRequest){episodeArtRequest=null;img.removeAttribute("src");img.dataset.art="";}
  setCover(img,info.backdrop||info.poster||"");
 }
 if(item){
  by("spot-open").textContent=item.kind==="series"?"عرض الحلقات ‹":"▶ تشغيل";
  const marked=fav.has(itemKey(item));
  by("spot-star").textContent=marked?"★":"☆";by("spot-star").setAttribute("aria-pressed",String(marked));
  by("spot-star").setAttribute("aria-label",marked?"إزالة من المفضلة":"إضافة للمفضلة");
 }
}
function choosePreview(item){
 if(item===highlighted&&item)return;
 highlighted=item;
 if(!current)paintSpot(item);
}
const internetSynopsisCache=new Map();
async function loadSynopsis(item,signal){
 const existing=spotInfo(item);
 if(!config||existing.plot||!["movie","series"].includes(item?.kind))return existing;
 const active=config,key=itemKey(item),c=new AbortController(),abort=()=>c.abort();
 const timer=setTimeout(abort,2800);
 if(signal?.aborted)abort();else signal?.addEventListener("abort",abort,{once:true});
 try{
  if(!descriptions.has(key)){
   const info=await api.details(active,item,c.signal);
   if(config===active&&!signal?.aborted){descriptions.set(key,info);trimCache(descriptions,95)}
  }
 }catch{}
 finally{clearTimeout(timer);signal?.removeEventListener("abort",abort)}
 const info=spotInfo(item);
 if(info.plot||signal?.aborted||active!==config)return info;
 const year=info.year||vodYear(item),lookup={kind:item.kind,title:item.name,alternate:channelName(item),year};
 const signature=JSON.stringify([lookup.kind,lookup.title,lookup.alternate,lookup.year]);
 let external=internetSynopsisCache.get(signature);
 if(!external){
  external=await api.lookupPublicSynopsis(lookup,signal);
  if(external&&!signal?.aborted){internetSynopsisCache.set(signature,external);trimCache(internetSynopsisCache,96)}
 }
 return external&&!signal?.aborted&&config===active?{...info,...external}:info;
}
function openItem(item){
 if(!item)return;
 if(libraryRequest)cancelRoute();
 if(item.kind==="series"){
  returnToSeries={id:itemKey(item),page,query:by("search").value,group:by("groups").value,favoritesOnly,scroll:channels.scrollTop};
  void openLibrary("episodes",item);return;
 }
 if(item.kind==="episode"&&section==="episodes"){
  episodeReturn={series:seriesItem?.id,id:itemKey(item),scroll:channels.scrollTop,view:snapshotBrowse()};
 }
 if(current&&itemKey(current)===itemKey(item)&&
    !video.hidden&&mediaSource()&&!video.error&&!video.ended){
  playTheaterOrigin=itemKey(item);theater(true);return;
 }
 selectChannel(item);
}
function backToSeries(){
 const prior=returnToSeries;
 void openLibrary("series").then(()=>{
  if(!prior||section!=="series")return;
  by("search").value=prior.query;by("groups").value=prior.group;
  page=prior.page;favoritesOnly=prior.favoritesOnly;list();
  const row=ensureCard(prior.id);channels.scrollTop=prior.scroll||0;
  focus(row||channels.querySelector("button")||by("series"));
 });
}
const read=()=>{try{return JSON.parse(localStorage.getItem(storage))}catch{return null}};
function forget(){try{localStorage.removeItem(storage)}catch{}}
function save(){
 if(!config?.remember)return;
 try{localStorage.setItem(storage,JSON.stringify({config,favorites:[...fav].slice(0,15000),last:lastLive,format,subscriptionKnown,subscriptionExpires}))}
 catch{status("ما قدرنا نحفظ الاشتراك محليًا.")}
}
function status(text="",modal=false){by(modal?"source-status":"status").textContent=text}
function canFocus(el){
 if(!el||!el.isConnected||el.matches(":disabled,[aria-disabled=true]")||el.closest("[inert]")||!el.getClientRects().length)return false;
 const visibility=getComputedStyle(el).visibility;
 return visibility!=="hidden"&&visibility!=="collapse";
}
function focus(el){
 if(tvFields.has(el)&&editingField!==el)el=tvFields.get(el).button;
 if(!canFocus(el))return false;
 if(el===document.activeElement)return true;
 el.focus({preventScroll:true});
 if(el!==document.activeElement)return false;
 const groups=by("category-options"),side=by("live-group-options"),scroller=channels.contains(el)?channels:groups.contains(el)?groups:side.contains(el)?side:resumeItems.contains(el)?resumeItems:null;
 if(customDesignEnabled&&el.closest("#design-options"))el.scrollIntoView({block:"nearest"});
 if(!scroller)return true;
 const r=el.getBoundingClientRect(),box=scroller.getBoundingClientRect();
 if(r.bottom>box.bottom-3)scroller.scrollTop+=r.bottom-box.bottom+4;
 else if(r.top<box.top+3)scroller.scrollTop-=box.top-r.top+4;
 return true;
}
function openSources(){
 setPasswordVisible(false);
 if(by("update-dialog").open)by("update-dialog").close();
 status("",true);
 if(!panel.open){try{panel.showModal()}catch{panel.setAttribute("open","")}focus(by("profile"))}
 by("reset").hidden=!config&&!read();
}
function closeSources(){if(panel.close)panel.close();else{panel.removeAttribute("open");focus(by("settings"))}}
panel.addEventListener("close",()=>{setPasswordVisible(false);if(settingsFrom==="settings-account"){returnToSettings(settingsFrom);return}settingsFrom="";if(!by("home-screen").hidden&&homeCards.contains(document.activeElement))return;focus(by("home-screen").hidden?by("settings"):by("home-screen").querySelector("button"))});
let desktopStream=null;
function mediaSource(){return desktopStream?.url||video.getAttribute("src")}
function destroyDesktopStream(){
 const mode=desktopStream;desktopStream=null;
 if(mode)mode.hls.destroy();
}
const playbackError=by("playback-error"), playbackErrorArt=by("playback-error-art");
let failedPlayback=null;
function sizePlaybackError(){
 const frame=by("playback-error-frame");
 if(document.documentElement.classList.contains("fx-states")){frame.style.width="";frame.style.height="";return}
 if(playbackError.hidden||playbackErrorArt.hidden)return;
 const width=Math.min(playbackError.clientWidth,playbackError.clientHeight*1672/941);
 by("playback-error-frame").style.width=width+"px";
 by("playback-error-frame").style.height=width*941/1672+"px";
}
window.addEventListener("resize",sizePlaybackError);
if(typeof ResizeObserver==="function")new ResizeObserver(sizePlaybackError).observe(playbackError.parentElement);
playbackErrorArt.addEventListener("load",()=>{
 playbackErrorArt.hidden=false;playbackError.classList.add("has-art");sizePlaybackError();
});
function clearPlaybackError(){
 failedPlayback=null;playbackError.hidden=true;playbackError.closest(".player").classList.remove("playback-error-visible");
}
function showPlaybackError(item){
 if(!item||current!==item||by("library-layout").hidden||failedPlayback===item)return;
 clearTimeout(statusTimer);
 failedPlayback=item;video.hidden=true;paintPlayback();
 showStage("تعذّر تشغيل الفيديو","");
 playbackError.hidden=false;playbackError.closest(".player").classList.add("playback-error-visible");sizePlaybackError();
 if(!playbackErrorArt.getAttribute("src")&&playbackErrorArt.dataset.src)playbackErrorArt.src=playbackErrorArt.dataset.src;
 status("تعذّر تشغيل الفيديو");
 if(!mobileMode&&(document.body.classList.contains("theater")||[by("play"),by("wide"),by("video-surface")].includes(document.activeElement)))focus(by("playback-retry"));
}
by("playback-retry").addEventListener("click",()=>{
 const item=failedPlayback;
 if(!item||item!==current)return;
 focus(by("play"));selectChannel(item);
});
by("playback-home").addEventListener("click",()=>{stop();status("");goHome()});
function playMedia(item){
 video.play().catch(error=>{if(error?.name!=="AbortError")showPlaybackError(item)});
}
function mountMedia(url,item){
 destroyDesktopStream();
 const Hls=window.Hls;
 if(desktopMode&&/\.m3u8(?:[?#]|$)/i.test(url)&&!video.canPlayType("application/vnd.apple.mpegurl")&&Hls?.isSupported()){
  const hls=new Hls({enableWorker:false,lowLatencyMode:false});
  desktopStream={hls,url};
  hls.on(Hls.Events.MANIFEST_PARSED,()=>{if(desktopStream?.hls===hls&&current===item)playMedia(item)});
  hls.on(Hls.Events.ERROR,(_,data)=>{
   if(!data.fatal||desktopStream?.hls!==hls||current!==item)return;
   destroyDesktopStream();showPlaybackError(item);
  });
  hls.attachMedia(video);hls.loadSource(url);
 }else{video.src=url;playMedia(item)}
}
function stop(){
 if(failedPlayback)showStage("قنواتك في مكان واحد","");clearPlaybackError();
 clearTimeout(routeVideoTimer);
 saveProgress(true,video.ended);hasPlayed=false;resumeSeek=null;
 clearTimeout(statusTimer);video.pause();destroyDesktopStream();video.hidden=true;video.removeAttribute("src");video.load();current=null;
 paintPlayback();by("stage").hidden=false;
}
function showStage(title,note){by("stage-title").textContent=title;by("stage-note").textContent=note;by("stage").hidden=false}
function neighborEpisode(delta){
 if(current?.kind!=="episode"||section!=="episodes")return null;
 const pos=catalogue.findIndex(x=>itemKey(x)===itemKey(current));
 return pos<0?null:catalogue[pos+delta]||null;
}
function zapChannel(delta){
 if(section!=="live"||current?.kind!=="live"||!config)return false;
 let pool=visibleList(),pos=pool.findIndex(i=>i.id===current.id);
 if(pos<0){pool=catalogues.live||[];pos=pool.findIndex(i=>i.id===current.id)}
 if(pos>=0&&pool.length>1)selectChannel(pool[(pos+delta+pool.length)%pool.length]);
 else if(pool.length<2)status("ما في قناة ثانية ضمن هالقائمة.");
 showHUD();return true;
}
function paintVideoFocus(){
 by("zap-hint").hidden=current?.kind!=="live"||!document.body.classList.contains("theater");
 by("wide").hidden=by("video-surface").hidden=!current||video.hidden||document.body.classList.contains("theater");
 by("mobile-exit-theater").hidden=!mobileMode||!document.body.classList.contains("theater");
}
function paintDesktopPiP(){
 const button=by("desktop-pip");
 if(!desktopMode||!document.pictureInPictureEnabled||typeof video.requestPictureInPicture!=="function"){button.hidden=true;return}
 const active=document.pictureInPictureElement===video;
 button.hidden=!current||video.hidden||document.body.classList.contains("theater");
 button.disabled=!active&&(video.readyState<1||!video.videoWidth);
 const label=active?"إغلاق صورة داخل صورة":"صورة داخل صورة";
 button.title=label;button.setAttribute("aria-label",label);button.setAttribute("aria-pressed",String(active));
}
function paintPlayback(){
 paintDownload("video-download",current);
 paintVideoFocus();paintDesktopPiP();
 const running=!!current&&!video.paused&&!video.ended;
 by("play").disabled=!current;
 by("play").textContent=running?"Ⅱ":"▶";
 by("play").title=running?"إيقاف مؤقت":"تشغيل";
 by("play").setAttribute("aria-label",running?"إيقاف مؤقت":"تشغيل");
 const episodes=current?.kind==="episode"&&section==="episodes";
 for(const [id,delta] of [["episode-prev",-1],["episode-next",1]]){
  by(id).hidden=!episodes||(tvTimeline&&!neighborEpisode(delta));
  by(id).disabled=!episodes||!neighborEpisode(delta);
 }
 by("restart").hidden=!watchable(current);
 const isFav=!!current&&fav.has(itemKey(current));
 by("star").disabled=!current;
 by("star").setAttribute("aria-pressed",String(isFav));by("star").textContent=isFav?"★":"☆";
 by("track").textContent=current?.kind==="episode"?[arabicTitle(seriesItem?.name),episodeLabel(current).title].filter(Boolean).join(" · "):channelName(current)||"اختار قناة";by("track-group").textContent=current?.group?groupName(current.group):"المشغّل";
 const selected=current&&renderedRows.get(itemKey(current));
 if(lastPlayingRow!==selected){lastPlayingRow?.removeAttribute("aria-current");lastPlayingRow=selected}
 selected?.setAttribute("aria-current","true");
}
function togglePlay(){
 if(!current)return;
 if(failedPlayback===current){selectChannel(current);return}
 if(video.paused){video.hidden=false;playMedia(current)}
 else video.pause();
}
function selectChannel(item,restart=false){
 if(!item)return;
 clearTimeout(routeVideoTimer);
 cancelTimeline();
 showLibrary();
 if(!restart&&current&&itemKey(current)===itemKey(item)&&!video.hidden&&mediaSource()&&!video.error&&!video.ended){
  if(video.paused)togglePlay();else video.pause();return
 }
 let url;
 try{url=api.streamURL(base,config.user,config.pass,item.id,item.ext||format,item.kind||"live")}catch(e){status(e.message);return}
 saveProgress(true,video.ended);hasPlayed=false;lastProgressWrite=0;
 const seen=watchHistory[watchKey(item)];
 if(seen?.dismissed){seen.dismissed=false;storeCheckpoints();paintResumeShelf()}
 const checkpoint=checkpointFor(item);
 if(restart&&checkpoint?.item?.id===item.id){
  checkpoint.position=0;checkpoint.finished=false;checkpoint.next=null;checkpoint.updated=Date.now();
  storeCheckpoints();updateCardProgress(renderedRows.get(itemKey(item)),item);
 }
 resumeSeek=!restart&&watchable(item)&&checkpoint?.item?.id===item.id&&!checkpoint.finished&&checkpoint.position>0
  ?{id:itemKey(item),position:checkpoint.position}:null;
 clearTimeout(statusTimer);
 clearPlaybackError();current=item;paintSpot(highlighted);if(item.kind==="live")lastLive=itemKey(item);video.hidden=false;by("stage").hidden=true;status("جارٍ الاتصال بالبث…");
 mountMedia(url,item);paintPlayback();paintSeek();save();
 statusTimer=setTimeout(()=>{if(current===item&&video.readyState<2)status("البث أخذ وقتًا. شيّك اتصال المزوّد أو جرّب قناة ثانية.")},12000);
}
for(const event of ["playing","pause","ended","waiting","error","durationchange"]){
 video.addEventListener(event,()=>{
  paintPlayback();paintSeek();
  if(event==="playing"){clearPlaybackError();hasPlayed=true;applyResume();clearTimeout(statusTimer);by("stage").hidden=true;status("");if(mobileMode)syncMobileRotation()}
  if(event==="pause")saveProgress(true,video.ended);
  if(event==="ended"&&video.ended){
   saveProgress(true,true);
   if(!by("library-layout").hidden&&!libraryRequest){
    const next=neighborEpisode(1);
    if(next)selectChannel(next);
   }
  }
  if(event==="waiting"&&current)status("جارٍ تحميل البث…");
  if(event==="error"&&current)showPlaybackError(current);
 });
}
const tvTimeline=packaged||!!window.BaselTV||/web[o0]s|netcast/i.test(navigator.userAgent);
if(tvTimeline)document.documentElement.classList.add("tv-timeline");
let previewPosition=null, repeatDirection=0, repeatCount=0, lastSeekKey=0, menuOwner=null;
function stamp(seconds){
 const n=Math.max(0,Math.floor(Number(seconds)||0)),h=Math.floor(n/3600),m=Math.floor(n/60)%60;
 return (h?h+":"+String(m).padStart(2,"0"):String(m))+":"+String(n%60).padStart(2,"0");
}
function cancelTimeline(){
 previewPosition=null;repeatDirection=0;repeatCount=0;lastSeekKey=0;
 by("seek-preview").hidden=true;
}
function setPosition(seconds){
 if(!watchable(current)||video.hidden||!Number.isFinite(video.duration)||video.duration<=0)return;
 resumeSeek=null;
 try{video.currentTime=Math.min(Math.max(seconds,0),video.duration)}catch{}
}
function stagedSeek(direction,repeat){
 const now=Date.now();
 repeatCount=(repeat&&repeatDirection===direction&&now-lastSeekKey<450)?repeatCount+1:0;
 repeatDirection=direction;lastSeekKey=now;
 const step=repeatCount>=12?60:repeatCount>=5?30:10;
 previewPosition=Math.max(0,Math.min(video.duration,(previewPosition??video.currentTime)+direction*step));
 paintSeek();focus(by("seek"));showHUD();
}
function trackEntries(list){return Array.from(list||[])}
function trackOptions(){
 return {audio:trackEntries(video.audioTracks), captions:trackEntries(video.textTracks).filter(t=>t.kind==="subtitles"||t.kind==="captions")};
}
function paintSeek(){
 const seekable=!!current&&current.kind!=="live"&&!video.hidden&&Number.isFinite(video.duration)&&video.duration>0;
 const bar=by("seekbar"),slider=by("seek"),preview=by("seek-preview");
 bar.hidden=!seekable;
 const intro=current?.kind==="episode"?current.intro:null;
 by("skip-intro").hidden=!(tvTimeline&&seekable&&intro&&intro.end<video.duration&&video.currentTime>=intro.start&&video.currentTime<intro.end);
 // A track button must reflect real runtime choices, never dummy options.
 const {audio,captions}=tvTimeline&&seekable?trackOptions():{audio:[],captions:[]};
 by("playback-tracks").hidden=audio.length<2&&!captions.length;
 if(!seekable){cancelTimeline();return}
 const played=stamp(video.currentTime), length=stamp(video.duration), pos=previewPosition??video.currentTime;
 const pct=Math.max(0,Math.min(100,(pos/video.duration)*100));
 by("played").textContent=played;by("length").textContent=length;
 slider.value=Math.round(pct*10);slider.setAttribute("aria-valuetext",stamp(pos)+" / "+length);
 bar.style.setProperty("--seek-pos",pct+"%");
 preview.hidden=previewPosition==null;
 if(!preview.hidden)preview.textContent=stamp(previewPosition)+" · OK";
}
function openTrackMenu(owner){
 const dialog=by("player-menu"),items=by("player-menu-items");items.replaceChildren();
 function row(label,action,selected){
  const b=document.createElement("button");b.type="button";b.textContent=label;
  if(typeof selected==="boolean")b.setAttribute("aria-pressed",String(selected));
  b.onclick=()=>{action();dialog.close()};items.append(b);
 }
 const {audio,captions}=trackOptions();
 if(audio.length>1)audio.forEach((t,i)=>row("الصوت · "+(t.label||t.language||i+1),()=>audio.forEach(a=>{a.enabled=a===t}),t.enabled));
 if(captions.length){
  row("الترجمة · إيقاف",()=>captions.forEach(t=>{t.mode="disabled"}),!captions.some(t=>t.mode==="showing"));
  captions.forEach((t,i)=>row("الترجمة · "+(t.label||t.language||i+1),()=>captions.forEach(c=>{c.mode=c===t?"showing":"disabled"}),t.mode==="showing"));
 }
 if(!items.childElementCount)return;
 menuOwner=owner;dialog.showModal();showHUD();focus(items.firstElementChild);
}
by("playback-tracks").onclick=()=>openTrackMenu(by("playback-tracks"));
by("player-menu-close").onclick=()=>by("player-menu").close();
by("player-menu").addEventListener("close",()=>{showHUD();focus(menuOwner&&!menuOwner.hidden?menuOwner:by("play"));menuOwner=null});
by("skip-intro").onclick=()=>{
 const intro=current?.intro;
 if(!by("skip-intro").hidden&&intro){cancelTimeline();setPosition(intro.end);focus(by("play"));showHUD()}
};
for(const list of [video.audioTracks,video.textTracks])for(const name of ["addtrack","removetrack"])list?.addEventListener?.(name,paintSeek);
video.addEventListener("timeupdate",()=>{paintSeek();saveProgress()});
video.addEventListener("loadedmetadata",()=>{applyResume();paintSeek()});
video.addEventListener("durationchange",paintSeek);
video.addEventListener("canplay",applyResume);
video.addEventListener("seeked",()=>{if(resumeSeek&&!video.seeking&&Math.abs(video.currentTime-resumeSeek.position)<.75)resumeSeek=null;saveProgress(true,video.ended)});
document.addEventListener("visibilitychange",()=>{if(document.hidden)saveProgress(true,video.ended)});
window.addEventListener("pagehide",()=>saveProgress(true,video.ended));
by("seek").addEventListener("input",()=>{if(Number.isFinite(video.duration)){const t=video.duration*Number(by("seek").value)/1000;cancelTimeline();setPosition(t)}});
function normalize(value){return String(value).normalize("NFKC").replace(/[\u064B-\u065Fـ]/g,"").replace(/[أإآ]/g,"ا").toLowerCase().trim()}
const groupLabels=new Map();
const exactGroups={
 "EDUCATIONA FOR CHILDREN":"تعليم الأطفال","EDUCATIONAL FOR CHILDREN":"تعليم الأطفال","EDUCATION FOR CHILDREN":"تعليم الأطفال",
 "MANAHIJ DIRASIA":"مناهج دراسية","MASRAHYAT ARABIC":"مسرحيات عربية","MAVEN FOOD":"مافن للطبخ",
 "AL SHARAWY":"الشعراوي","AL SHAARAWY":"الشعراوي","FAWAZEER RAMADEN":"فوازير رمضان","FAWAZEER RAMADAN":"فوازير رمضان",
 "INDIA CAMERA":"الكاميرا الهندية","QURAN KAREEM":"القرآن الكريم","BEIN SPORTS":"بي إن سبورت","NEWS":"الأخبار",
 "SAHARAT CLASSIC":"سهرات كلاسيكية","CLASSIC SAHARAT":"سهرات كلاسيكية",
 "RECENTLY ADDED":"المضافة حديثًا","ALL":"الكل","FAVORITES":"المفضلة","FAVOURITES":"المفضلة"
};
const groupWords={
 ALGERIA:"جزائرية",ALGERIAN:"جزائرية",JORDAN:"أردنية",JORDANIAN:"أردنية",EGYPT:"مصرية",EGYPTIAN:"مصرية",ARABIC:"عربية",
 ENGLISH:"إنجليزية",ASIAN:"آسيوية",ASIA:"آسيوية",TURKEY:"تركية",TURKISH:"تركية",SYRIA:"سورية",SYRIAN:"سورية",
 IRAQ:"عراقية",IRAQI:"عراقية",LEBANON:"لبنانية",LEBANESE:"لبنانية",MOROCCO:"مغربية",MOROCCAN:"مغربية",
 KUWAIT:"كويتية",KUWAITI:"كويتية",PALESTINE:"فلسطينية",PALESTINIAN:"فلسطينية",PORTUGAL:"برتغالية",PORTUGUESE:"برتغالية",QATAR:"قطرية",QATARI:"قطرية",
 TUNISIA:"تونسية",TUNISIAN:"تونسية",GULF:"خليجية",KHALIJI:"خليجية",SAUDI:"سعودية",SAUDIA:"سعودية",
 INDIA:"هندية",INDIAN:"هندية",PAKISTAN:"باكستانية",PAKISTANI:"باكستانية",IRAN:"إيرانية",IRANIAN:"إيرانية",
 KOREAN:"كورية",KOREA:"كورية",CHINA:"صينية",CHINESE:"صينية",JAPAN:"يابانية",JAPANESE:"يابانية",
 FRANCE:"فرنسية",FRENCH:"فرنسية",GERMANY:"ألمانية",GERMAN:"ألمانية",ITALIAN:"إيطالية",ITALY:"إيطالية",
 SPAIN:"إسبانية",SPANISH:"إسبانية",RUSSIA:"روسية",RUSSIAN:"روسية",LATINO:"لاتينية",
 FOREIGN:"أجنبية",INTERNATIONAL:"عالمية",CLASSIC:"كلاسيكية",CLASSICS:"كلاسيكية",ISLAMIC:"إسلامية",
 HISTORICAL:"تاريخية",HISTORY:"تاريخية",DOCUMENTARY:"وثائقية",DOCUMENTARIES:"وثائقية",COMEDY:"كوميدية",
 ACTION:"أكشن",DRAMA:"دراما",HORROR:"رعب",ROMANCE:"رومانسية",FAMILY:"عائلية",KIDS:"أطفال",CARTOON:"كرتون",
 ANIME:"أنمي",RELIGIOUS:"دينية",SPORTS:"رياضية",NEWS:"إخبارية",COLLECTION:"مختارات",COLLECTIONS:"مختارات",
 MIX:"متنوعة",MIXED:"متنوعة",NEW:"جديدة",LATEST:"حديثة",DUBBED:"مدبلجة",SUBBED:"مترجمة",SUB:"مترجمة",
 CAM:"تصوير سينما"
};
const arabicTokens={
 APPLE:"آبل",NETFLIX:"نتفليكس",DISNEY:"ديزني",AMAZON:"أمازون",PRIME:"برايم",HBO:"إتش بي أو",TV:"تلفزيون",VOD:"حسب الطلب",
 HD:"عالية الدقة",FHD:"عالية الدقة بالكامل",UHD:"فائقة الدقة",SD:"دقة عادية",VIP:"مميزة",K:"كيه",CAM:"تصوير سينما",
 EPISODE:"الحلقة",SEASON:"الموسم",SERIES:"مسلسلات",MOVIES:"أفلام",CHANNELS:"قنوات",EDUCATION:"تعليم",CHILDREN:"الأطفال",
 MANAHIJ:"مناهج",DIRASIA:"دراسية",MASRAHYAT:"مسرحيات",FOOD:"طبخ",MAVEN:"مافن",RAMADAN:"رمضان",MAGICAL:"سحري",EXPLORER:"مستكشف",
 RANMA:"رانما",COLLECTOR:"جامع",THE:"",AND:"و",DUB:"مدبلج",MULTISUB:"ترجمة متعددة"
};
const exactTitles={"MAGICAL EXPLORER":"المستكشف السحري","THE QUILLER MEMORANDUM":"مذكرة كويلر","KYOUFU COLLECTOR":"كيوفو كوليكتور"};
const qualityLabels={SD:"دقة عادية",HD:"دقة عالية",FHD:"دقة عالية كاملة",UHD:"دقة فائقة","4K":"دقة 4 كيه","8K":"دقة 8 كيه",HEVC:"ترميز عالي الكفاءة","720P":"720 بكسل","1080P":"1080 بكسل"};
const naturalPhrases={
 "ACTION & ADVENTURE":"أكشن ومغامرات","SCI-FI & FANTASY":"خيال علمي وفانتازيا","SCI FI":"خيال علمي",
 "SCIENCE FICTION":"خيال علمي","REALITY TV":"تلفزيون الواقع","TALK SHOW":"برامج حوارية","KIDS & FAMILY":"للأطفال والعائلة",
 "WAR & POLITICS":"حرب وسياسة","SPORTS NEWS":"أخبار الرياضة","TV MOVIE":"فيلم تلفزيوني",
 "MUSIC":"موسيقى","THRILLER":"إثارة","MYSTERY":"غموض","CRIME":"جريمة","SOAP":"دراما يومية",
 "DOCUMENTARY":"وثائقي","DRAMA":"دراما","COMEDY":"كوميديا","ANIMATION":"رسوم متحركة","ROMANCE":"رومانسي",
 "HORROR":"رعب","ACTION":"أكشن","FAMILY":"عائلي"
};
function arabicScript(text){
 return String(text||"").normalize("NFC").replace(/\b(?:APPLE TV|PRIME VIDEO|[48]K|[A-Z]+)\b/gi,token=>{
  const upper=token.toUpperCase();
  if(upper==="APPLE TV")return "آبل تي في";
  if(upper==="PRIME VIDEO")return "برايم فيديو";
  if(Object.prototype.hasOwnProperty.call(qualityLabels,upper))return qualityLabels[upper];
  return Object.prototype.hasOwnProperty.call(arabicTokens,upper)?arabicTokens[upper]:token;
 }).replace(/\s{2,}/g," ").trim();
}
function naturalGenre(value){
 const full=String(value||"").trim();
 if(Object.prototype.hasOwnProperty.call(naturalPhrases,full.toUpperCase()))return naturalPhrases[full.toUpperCase()];
 return full.split(/\s*[,،|]\s*/).map(term=>Object.prototype.hasOwnProperty.call(naturalPhrases,term.toUpperCase())?naturalPhrases[term.toUpperCase()]:term).filter(Boolean).join("، ");
}
function arabicTitle(raw){
 const s=String(raw||"").normalize("NFC").trim();
 const match=s.match(/^(.*?)(\s*\(?(?:19|20)\d{2}\)?)?$/);
 const key=(match?.[1]||s).trim().toUpperCase();
 if(Object.prototype.hasOwnProperty.call(exactTitles,key))return exactTitles[key]+(match?.[2]?" "+match[2].trim():"");
 if(/[\u0600-\u06ff]/.test(s))return s.replace(/\b(?:HD|FHD|SD|UHD|4K)\b/gi,v=>qualityLabels[v.toUpperCase()]);
 return s;
}
function groupName(raw){
 if(!raw)return "الكل";
 if(groupLabels.has(raw))return groupLabels.get(raw);
 const upper=raw.trim().toUpperCase().replace(/\s+/g," ");
 const flat=upper.replace(/[^A-Z0-9]+/g," ").trim();
 let text=Object.prototype.hasOwnProperty.call(exactGroups,upper)?exactGroups[upper]:"";
 if(!text){
  const networks=[
   [/^(?:A D|AD|ABU DHABI|ABUDHABI) SPORTS(?: TV)?\b/,"أبوظبي الرياضية"],
   [/^(?:ART|A R T)(?: TV)?$/,"شبكة راديو وتلفزيون العرب"],
   [/^(?:AL )?FAJ(?:ER|R)(?: TV)?$/,"قنوات الفجر"],
   [/^(?:AL ?)?MAJD(?: TV)?$/,"شبكة المجد"],
   [/^(?:EX ?YU|EX YUGOSLAVIA)(?: TV)?$/,"قنوات يوغوسلافيا السابقة"],
   [/^(?:ESPAN|ESPANA|ESPAÑA|SPAIN|SPANISH)(?: TV)?$/,"قنوات إسبانية"],
   [/^(?:ESPAN|ESPANA|SPAIN|SPANISH) (?:PK|PACK|PACKAGE)(?: TV)?$/,"باقة القنوات الإسبانية"]
  ];
  const match=networks.find(([re])=>re.test(flat));
  if(match){
   const formats=[...new Set(flat.split(" ").map(x=>qualityLabels[x]).filter(Boolean))];
   text=match[1]+(formats.length===1?" · "+formats[0]:"");
  }
 }
 if(!text){
  const ramadan=upper.match(/^RAMADAN\s+(ARABIC|EGYPT(?:IAN)?|PROGRAMS?(?:\s*(?:&|AND)\s*ANIME)?|SERIES|ANIME)\s+(20\d{2})$/);
  if(ramadan){
   const [,kind,year]=ramadan;
   const base=kind==="ARABIC"?"أعمال رمضان العربية":kind.startsWith("EGYPT")?"أعمال رمضان المصرية":kind==="SERIES"?"مسلسلات رمضان":kind==="ANIME"?"أنمي رمضان":kind.includes("ANIME")?"برامج وأنمي رمضان":"برامج رمضان";
   text=base+" "+year;
  }
 }
 if(!text){
  const rest=upper.replace(/\b(?:MULTI?|MULT)(?:I)?[ _-]+SUB(?:TITLES?)?\b/g,"MULTISUB")
    .replace(/\b(?:TV SERIES|SERIES TV|TV SHOWS)\b/g,"SERIES")
    .replace(/\b(?:TV PROGRAMS|PROGRAMS TV)\b/g,"PROGRAMS");
  const words=rest.split(/[^A-Z0-9+]+/).filter(Boolean);
  const types={MOVIE:"أفلام",MOVIES:"أفلام",FILM:"أفلام",FILMS:"أفلام",SERIES:"مسلسلات",PROGRAM:"برامج",PROGRAMS:"برامج",CHANNEL:"قنوات",CHANNELS:"قنوات",COURSE:"دورات",COURSES:"دورات",COURESE:"دورات",COURS:"دورات"};
  const services={APPLE:"Apple TV",NETFLIX:"Netflix",DISNEY:"Disney",AMAZON:"Amazon",PRIME:"Prime",HBO:"HBO",SHAHID:"شاهد"};
  const type=words.find(w=>Object.prototype.hasOwnProperty.call(types,w));
  const known=w=>Object.prototype.hasOwnProperty.call(groupWords,w)||Object.prototype.hasOwnProperty.call(types,w)||Object.prototype.hasOwnProperty.call(services,w)||/^(?:MULTISUB|TV|VOD|4K|8K|FHD|UHD|HD|SD|VIP|19\d{2}|20\d{2})$/.test(w);
  if(words.length&&(type||words.some(w=>Object.prototype.hasOwnProperty.call(groupWords,w)))&&words.every(known)&&!/[^\x00-\x7F]/.test(raw)){
   const descriptors=words.filter(w=>w!=="TV"&&!Object.prototype.hasOwnProperty.call(types,w)).map(w=>w==="MULTISUB"?"ترجمة متعددة":groupWords[w]||services[w]||w);
   text=[type?types[type]:"",...new Set(descriptors)].filter(Boolean).join(" ");
  }
 }
 if(groupLabels.size>=1000)groupLabels.clear();
 const display=(text?arabicScript(text):raw.trim())||"تصنيف";groupLabels.set(raw,display);return display;
}
const recentOrder=new WeakMap();
let groupStats=new Map();
const category=by("category-dialog"),categoryList=by("category-options"),categoryQuery=by("category-query");
const drawerLanguage=by("category-language"),drawerYear=by("category-year");
let drawerFacet="";
let closingCategoryToList=false,drawerFromResults=null,categoryRestore=null,categoryOrigin=null;
let settingsFrom="",liveFilterResults=false;
const categoryTrail=new Map();
const contextKey=()=>section==="episodes"?"episodes:"+String(seriesItem?.id||""):section;
function snapshotBrowse(){
 return {group:by("groups").value,query:by("search").value,page,favoritesOnly,id:highlighted&&itemKey(highlighted)};
}
function restoreBrowse(prev){
 if(!prev)return;
 by("groups").value=prev.group;
 if(by("groups").selectedIndex<0)by("groups").value="";
 by("search").value=prev.query;page=prev.page;favoritesOnly=prev.favoritesOnly;list();
}
function returnToSettings(origin){
 if(!origin)return false;
 settingsFrom="";
 if(!settingsPanel.open)settingsPanel.showModal();
 focus(by(origin));return true;
}
function newestCatalog(){
 if(!recentOrder.has(catalogue)){
  const hasDates=catalogue.some(i=>i.addedAt>0);
  recentOrder.set(catalogue,{hasDates,items:hasDates?[...catalogue].sort((a,b)=>(b.addedAt||0)-(a.addedAt||0)):catalogue});
 }
 return recentOrder.get(catalogue);
}
const localChannelNames=[
 [/^maher (?:al ?)?(?:muaiqly|mua(i)?q(l|l)y|muayqili|moaiqly|muaqili|muaiqili)(?: tv)?$/,"ماهر المعيقلي"],
 [/^yass?er (?:al ?)?(?:dosari|dosary|dawsari|dossari)(?: tv)?$/,"ياسر الدوسري"],
 [/^sa[ae]?d (?:al ?)?(?:ghamdi|ghamdy)(?: tv)?$/,"سعد الغامدي"],
 [/^ali (?:al ?)?(?:huthaifi|huthaify|hudhaify|hudhaifi|hozaifi|hozaify)(?: tv)?$/,"علي الحذيفي"],
 [/^abd(?:ul|el|al|u)? ?rahman (?:al ?)?(?:sudais|soudais|sudays|sodais)(?: tv)?$/,"عبد الرحمن السديس"],
 [/^m[iue]shar[iy](?: rash[ei]d)? (?:al ?)?(?:afasi|afasy|afasey)(?: tv)?$/,"مشاري راشد العفاسي"],
 [/^m(?:o|u)ha(?:m)?m?[ae]d (?:al ?)?ghazal[iy](?: tv)?$/,"محمد الغزالي"],
 [/^abd(?:ul|el)? ?bas(?:e|i)t(?: abd(?:ul|el)? ?samad)?$/,"عبد الباسط عبد الصمد"],
 [/^(?:ad|abu dhabi|abudhabi) sports(?: (\d+))?$/,"أبوظبي الرياضية $1"],
 [/^(?:jordan tv|jordan television|jrtv|jordan)$/,"التلفزيون الأردني"],
 [/^(?:al )?yarmo(?:u|o)?k(?: tv)?$/,"اليرموك"],
 [/^(?:a one|a1|one)(?: tv)?$/,"وان الأردنية"],
 [/^(?:al )?haqi(?:qa|qa[h]?) dawli(?:a|ya|ah)(?: tv)?$/,"الحقيقة الدولية"],
 [/^(?:al )?jale(?:ya|ia)(?: tv)?$/,"الجالية"],
 [/^(?:al ?mamlaka|mamlaka)(?: tv)?$/,"المملكة"],
 [/^(?:amman tv|amman)$/,"عمان تي في"],
 [/^atv$/,"إيه تي في"],
 [/^kaifa(?: tv)?$/,"كيف"],
 [/^(?:roya|ro ya)(?: tv)?$/,"رؤيا"],
 [/^(?:roya|ro ya) news$/,"أخبار رؤيا"],
 [/^(?:roya|ro ya) sham(?: tv)?$/,"رؤيا الشام"],
 [/^sama(?: tv)?$/,"سما"],
 [/^alordon alyoom(?: tv)?$/,"الأردن اليوم"],
 [/^(?:al ?jazeera|jazeera)(?: arabic)?$/,"الجزيرة"],
 [/^(?:al ?jazeera|jazeera) mubasher$/,"الجزيرة مباشر"],
 [/^(?:al ?arabiya|arabiya)$/,"العربية"],
 [/^(?:al ?hadath|hadath)$/,"الحدث"],
 [/^(?:al ?quran al ?kareem|quran kareem)$/,"القرآن الكريم"],
 [/^(?:al ?sunnah|sunna tv|sunnah tv)$/,"السنة النبوية"],
 [/^(?:al ?sunnah|sunna tv|sunnah tv) madinah$/,"السنة النبوية من المدينة"],
 [/^egypt quran kareem$/,"القرآن الكريم من مصر"],
 [/^iqraa quran$/,"اقرأ قرآن"],
 [/^(?:al ?majd|almajd) quran$/,"المجد للقرآن الكريم"],
 [/^bahrain quran$/,"البحرين للقرآن الكريم"],
 [/^makkah tv$/,"مكة تي في"],
 [/^(?:al ?kass|alkass) (\d+)$/,"الكأس $1"],
 [/^bein sports(?: premium)?( \d+)?$/,"بي إن سبورت$1"]
];
function channelName(item){
 if(item?.kind!=="live")return item?(item.arabicTitle??=(arabicTitle(item.name)||"عنوان")):"";
 if(item.localName!==undefined)return item.localName;
 const original=item.name;
 if(/[\u0600-\u06ff]/.test(original)){item.localName=arabicTitle(original);return item.localName}
 const hasSubs=/\(\s*(?:eng(?:lish)?\s*(?:subs?|subtitles?))\s*\)/i.test(original);
 const match=original.toLowerCase().replace(/\(\s*(?:eng(?:lish)?\s*(?:subs?|subtitles?))\s*\)/ig," ").replace(/[|:_-]+/g," ").replace(/\s+/g," ").trim();
 const tags=match.match(/(?:\s+(?:uhd|fhd|h\.?d|sd|4k|8k|hevc|720p|1080p))+$|^$/)?.[0]||"";
 const naked=tags?match.slice(0,-tags.length):match;
 for(const [pattern,label] of localChannelNames){
  for(const key of [naked,naked.replace(/^(?:(?:jo|jordan)\s+)+/,"")]){
   if(pattern.test(key)){item.localName=key.replace(pattern,label).trim()+(tags?" · "+tags.trim().toUpperCase().split(/\s+/).map(t=>qualityLabels[t.replace(/\./g,"")]||t).join(" / "):"")+(hasSubs?" · ترجمة إنجليزية":"");return item.localName}
  }
 }
 item.localName=arabicTitle(original);return item.localName;
}
const groupIndex=new WeakMap();
let viewCache=null;
const languagesBySection=new Map();
const currentLanguage=()=>inGrid()?languagesBySection.get(section)||"":"";
const yearsBySection=new Map();
const currentYear=()=>inGrid()?yearsBySection.get(section)||"":"";
const yearCache=new WeakMap(),catalogYearCache=new WeakMap();
const westernDigits=text=>String(text||"").normalize("NFKC").replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c<="٩"?0x660:0x6f0)));
function vodYear(item){
 if(yearCache.has(item))return yearCache.get(item);
 const name=westernDigits(item.name),group=westernDigits(item.group);
 const tagged=name.match(/[(\[]\s*((?:18|19|20|21)\d{2})\s*[)\]]/)?.[1]||"";
 const ramadanYear=text=>{
  if(!ramadanLabel.test(text))return "";
  const years=[...new Set(text.match(/\b(?:18|19|20|21)\d{2}\b/g)||[])];
  return years.length===1?years[0]:"";
 };
 const provided=westernDigits(item.year);
 const year=/^(?:18|19|20|21)\d{2}$/.test(provided)?provided:tagged||ramadanYear(name)||ramadanYear(group);
 yearCache.set(item,year);
 return year;
}
function catalogYears(){
 if(!catalogYearCache.has(catalogue)){
  catalogYearCache.set(catalogue,[...new Set(catalogue.map(vodYear).filter(Boolean))].sort((a,b)=>Number(b)-Number(a)));
 }
 return catalogYearCache.get(catalogue);
}
const matchesCatalogFilters=(item,language,year)=>(!language||vodLanguage(item)===language)&&(!year||vodYear(item)===year);
function catalogueGroups(){
 if(!groupIndex.has(catalogue)){
  const map=new Map();
  for(const item of catalogue){let list=map.get(item.group);if(!list){list=[];map.set(item.group,list)}list.push(item)}
  groupIndex.set(catalogue,map);
 }
 return groupIndex.get(catalogue);
}
let listOrders={},orderPress=null,orderDrag=null;
function loadListOrders(){
 try{const saved=historyKey&&JSON.parse(localStorage.getItem(historyKey+":ordering"));
  listOrders=saved&&typeof saved==="object"&&!Array.isArray(saved)?saved:{};
 }catch{listOrders={}}
}
function browseOrderScope(){return "items:"+JSON.stringify([contextKey(),by("groups").value,favoritesOnly])}
function applyListOrder(items,scope,getId){
 const moves=listOrders[scope];
 if(!Array.isArray(moves)||!moves.length||items.length<2)return items;
 // Use a linked order so restoring a preference stays linear for very large catalogs.
 const lookup=new Map(),head={},tail={};head.next=tail;tail.prev=head;
 const insert=(node,after)=>{node.prev=after;node.next=after.next;after.next.prev=node;after.next=node};
 for(const item of items){const node={item};lookup.set(getId(item),node);insert(node,tail.prev)}
 for(const change of moves){
  if(!Array.isArray(change))continue;
  const [id,anchor,before]=change,node=lookup.get(id),other=lookup.get(anchor);
  if(!node||!other||node===other)continue;
  node.prev.next=node.next;node.next.prev=node.prev;
  insert(node,before?other.prev:other);
 }
 const out=[];
 for(let node=head.next;node!==tail;node=node.next)out.push(node.item);
 return out;
}
function orderTarget(active){
 if(!active||document.body.classList.contains("theater"))return null;
 let item=active,parent,scope;
 if(active.matches(".channel[data-id]")&&active.parentNode===channels){
  parent=channels;scope=browseOrderScope();
 }else if(active.matches(".category-row")&&category.open){
  parent=categoryList;scope="filters:"+contextKey();
 }else if(active.matches(".live-filter")){
  parent=by("live-group-options");scope="filters:live";
 }else if(active.matches(".resume-card")&&!resumePanel.hidden){
  item=active.closest(".resume-entry");parent=resumeItems;scope="resume:"+section;
 }else return null;
 return {button:active,item,parent,scope};
}
function orderId(item){return item.dataset.id??item.dataset.group??item.dataset.orderId}
function startListMove(entry){
 if(!entry.button.isConnected||document.activeElement!==entry.button||entry.parent.children.length<2)return;
 if(entry.scope==="filters:live"&&entry.item.dataset.group==="")return;
 const hint=document.createElement("div");
 hint.className="order-hint";hint.setAttribute("role","status");hint.textContent="حرّك بالأسهم · OK حفظ · Back إلغاء";
 (entry.item.closest("dialog")||document.body).append(hint);
 orderDrag={...entry,origin:entry.item.nextElementSibling,previous:entry.item.previousElementSibling,hint};
 entry.item.classList.add("being-ordered");clearTimeout(previewTimer);
}
function moveListEntry(dir){
 const drag=orderDrag;if(!drag)return;
 const {item,parent,button}=drag;
 let entries=Array.from(parent.children),i=entries.indexOf(item);if(i<0){finishListMove(false);return}
 const grid=parent===resumeItems||(parent===channels&&inGrid());
 const cols=grid?Math.max(1,getComputedStyle(parent).gridTemplateColumns.split(" ").length):1;
 const offset=dir==="left"?(grid?1:0):dir==="right"?(grid?-1:0):dir==="down"?cols:-cols;
 if(!offset)return;
 let pos=i+offset;
 if(grid&&(dir==="left"||dir==="right")&&Math.floor(pos/cols)!==Math.floor(i/cols))return;
 if(pos>=entries.length&&parent===channels&&inVOD()){
  appendCards(continuousItems,renderedCount+pageSize);entries=Array.from(parent.children);
 }
 pos=Math.min(pos,entries.length-1);
 if(pos<0||pos===i)return;
 let target=entries[pos];
 // All is a fixed action, but user order can cross the automatic language priority.
 if(drag.scope==="filters:live"&&target.dataset.group==="")return;
 const grouping=parent===channels&&section!=="episodes"?e=>arabicItem(renderedItems.get(e.dataset.id)):
  parent===categoryList&&section!=="episodes"&&drag.scope!=="filters:live"?e=>e.dataset.group===""?2:Number(arabicGroup(e.dataset.group)):null;
 if(grouping){
  const rank=grouping(item);
  if(grouping(target)!==rank){
   const inc=pos>i?1:-1;
   while(pos!==i&&grouping(entries[pos])!==rank)pos-=inc;
   if(pos===i)return;
   target=entries[pos];
  }
 }
 parent.insertBefore(item,pos>i?target.nextElementSibling:target);
 focus(button);
 if(drag.scope==="filters:live")button.scrollIntoView({block:"nearest",inline:"nearest"});
}
function finishListMove(saveMove){
 const drag=orderDrag;if(!drag)return false;
 orderDrag=null;
 const {item,parent,button,origin,previous,scope,hint}=drag;
 hint.remove();item.classList.remove("being-ordered");
 if(item.parentNode!==parent)return true;
 if(!saveMove){
  parent.insertBefore(item,origin?.parentNode===parent?origin:previous?.parentNode===parent?previous.nextSibling:parent.firstChild);
 }else if(item.nextElementSibling!==origin){
  const adjacent=item.nextElementSibling||item.previousElementSibling;
  if(adjacent&&orderId(adjacent)!==undefined){
   const prior=Array.isArray(listOrders[scope])?listOrders[scope]:[];
   delete listOrders[scope];listOrders[scope]=[...prior,[orderId(item),orderId(adjacent),!!item.nextElementSibling]].slice(-160);
   const keys=Object.keys(listOrders);if(keys.length>80)delete listOrders[keys[0]];
   try{if(historyKey)localStorage.setItem(historyKey+":ordering",JSON.stringify(listOrders))}catch{}
   viewCache=null;
  }
 }
 if(parent===channels&&section==="live")
  Array.from(channels.children).forEach((row,i)=>{const n=row.querySelector(".ch-index");if(n)n.textContent=number.format(page*pageSize+i+1)});
 focus(button);return true;
}
function isRemoteOK(e){return e.key==="Enter"||e.keyCode===13}
document.addEventListener("keydown",e=>{
 if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||!by("flix-intro").hidden)return;
 if(orderDrag){
  const dir=dirs[e.key]||dirs[e.keyCode];
  if(dir){e.preventDefault();e.stopImmediatePropagation();moveListEntry(dir);return}
  if(isRemoteOK(e)&&!orderPress&&!e.repeat){
   e.preventDefault();e.stopImmediatePropagation();
   orderPress={consumed:true};finishListMove(true);return;
  }
  if(isRemoteOK(e)){e.preventDefault();e.stopImmediatePropagation();return}
  if(e.key==="Escape"||e.key==="BrowserBack"||e.keyCode===461){
   e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)finishListMove(false);return;
  }
  if(colored[e.key]||colored[e.keyCode]){e.preventDefault();e.stopImmediatePropagation()}
  return;
 }
 if(!isRemoteOK(e))return;
 const entry=orderTarget(document.activeElement);
 if(!entry&&!orderPress)return;
 e.preventDefault();e.stopImmediatePropagation();
 if(orderPress||e.repeat)return;
 const press={button:entry.button,consumed:false,timer:0};
 orderPress=press;press.timer=setTimeout(()=>{
  if(orderPress===press){startListMove(entry);press.consumed=!!orderDrag}
 },650);
},true);
document.addEventListener("keyup",e=>{
 if(!orderPress||!isRemoteOK(e))return;
 const press=orderPress;clearTimeout(press.timer);orderPress=null;
 e.preventDefault();e.stopImmediatePropagation();
 if(!press.consumed&&press.button?.isConnected&&document.activeElement===press.button){
  if(!enterSeriesActions(press.button))press.button.click();
 }
},true);
window.addEventListener("blur",()=>{
 clearTimeout(orderPress?.timer);orderPress=null;
 if(orderDrag)finishListMove(false);
});
document.addEventListener("click",e=>{
 if(orderDrag){e.preventDefault();e.stopImmediatePropagation();finishListMove(false)}
},true);

const arabicRankCache=new WeakMap();
const arabicLabel=/(?:^|[^a-z0-9])(?:ar|ara|arb|arabic|ar[-_][a-z]{2}|arab)(?=$|[^a-z0-9])|(?:عربي[هة]?|عربى|العرب|بالعربي[هة])/i;
const menaLabel=/(?:^|[^a-z])(?:jordan(?:ian)?|leban(?:on|ese)|saudi|egypt(?:ian)?|iraq(?:i)?|syria(?:n)?|kuwait(?:i)?|oman(?:i)?|bahrain(?:i)?|qatar(?:i)?|palestin(?:e|ian)|algeri(?:a|an)|morocc(?:o|an)|tunisi(?:a|an)|liby(?:a|an)|yemen(?:i)?|mena)(?=$|[^a-z])|(?:اردن|الاردن|الاردني|لبنان|سعودي|مصري|مصر|عراقي|العراق|سوري|سوريا|فلسطين|كويت|عماني|سلطنه عمان|امارات|الامارات|قطر|بحرين|ليبي|جزائر|مغربي|تونس|خليج|يمن|رمضان)/i;
const explicitOther=/(?:^|[^a-z0-9])(?:en|fr|de|it|es|tr|fa|ur|hi|english|french|german|italian|spanish|turkish|persian|hindi|urdu|korean|japanese|chinese|indian|russian|foreign)(?=$|[^a-z0-9])|(?:اجنبي|انجليزي|فرنسي|الماني|ايطالي|اسباني|تركي|فارسي|هندي|باكستاني|كوري|ياباني|صيني|روسي|اسي[و]?ي|مترجم)/i;
const ramadanLabel=/(?:^|[^a-z])rama(?:d|dh|z)an(?=$|[^a-z])|رمضان/i;
const mixedShelf=/(?:^|[^a-z])(?:mixed|international|worldwide|multi[- ]?(?:audio|language))(?=$|[^a-z])|عالمي|منوعات|متنوع|متعدد اللغات/i;
// Translated dialogue and subtitle-only tags do not make a foreign title an Arabic original.
const dubbingLabel=/(?:^|[^a-z])(?:dub(?:bed|bing|s)?|voice[- ]?over)(?=$|[^a-z])|دبلج/i;
const subtitleLabel=/(?:^|[^a-z])(?:subtitled|subtitles?|subbed|subbed[- ]?ar)(?=$|[^a-z])|مترجم|ترجمه/i;
const arabicRegionTag=/(?:^|[^a-z0-9])(?:uae|gcc|gulf|khaleeji|levant)(?=$|[^a-z0-9])/i;
const languageNames={
 ar:"العربية",en:"الإنجليزية",tr:"التركية",hi:"الهندية",ur:"الأردية",fa:"الفارسية",fr:"الفرنسية",es:"الإسبانية",de:"الألمانية",
 it:"الإيطالية",pt:"البرتغالية",ko:"الكورية",ja:"اليابانية",zh:"الصينية",ru:"الروسية",ta:"التاميلية",te:"التيلوغو",ml:"المالايالامية",
 bn:"البنغالية",pa:"البنجابية",el:"اليونانية",nl:"الهولندية",pl:"البولندية",id:"الإندونيسية",ms:"الملايوية",th:"التايلاندية",
 vi:"الفيتنامية",tl:"الفلبينية",sv:"السويدية",da:"الدنماركية",no:"النرويجية",uk:"الأوكرانية",he:"العبرية",ku:"الكردية",und:"غير محددة"
};
const languageAliasPatterns={
 ar:"arabic|عربي[هة]?|العربي[هة]?|العرب|عربى",en:"english|الانجليزي[هة]?|انجليزي[هة]?",tr:"turkish|turkce|التركي[هة]?|تركي[هة]?",
 hi:"hindi|هندي[هة]?|الهندي[هة]?",ur:"urdu|اردي[هة]?|الاردي[هة]?|اوردو",fa:"persian|farsi|فارسي[هة]?|الفارسي[هة]?",
 fr:"french|francais|فرنسي[هة]?|الفرنسي[هة]?",es:"spanish|espanol|اسباني[هة]?|الاسباني[هة]?",de:"german|deutsch|الماني[هة]?|الالماني[هة]?",
 it:"italian|italiano|ايطالي[هة]?|الايطالي[هة]?",pt:"portuguese|portugues|برتغالي[هة]?|البرتغالي[هة]?",ko:"korean|كوري[هة]?|الكوري[هة]?",
 ja:"japanese|ياباني[هة]?|الياباني[هة]?",zh:"chinese|mandarin|cantonese|صيني[هة]?|الصيني[هة]?",ru:"russian|روسي[هة]?|الروسي[هة]?",
 ta:"tamil|تاميل",te:"telugu|تيلوغو",ml:"malayalam|مالايالام",bn:"bengali|bangla|بنغالي[هة]?",pa:"punjabi|بنجابي[هة]?",
 el:"greek|يوناني[هة]?",nl:"dutch|هولندي[هة]?",pl:"polish|بولندي[هة]?",id:"indonesian|اندونيسي[هة]?",ms:"malay|ملايو",
 th:"thai|تايلاندي[هة]?",vi:"vietnamese|فيتنامي[هة]?",tl:"tagalog|filipino|فلبيني[هة]?",sv:"swedish|سويدي[هة]?",
 da:"danish|دنماركي[هة]?",no:"norwegian|نرويجي[هة]?",uk:"ukrainian|اوكراني[هة]?",he:"hebrew|عبري[هة]?",ku:"kurdish|كردي[هة]?"
};
const languageCodes={ara:"ar",arb:"ar",eng:"en",tur:"tr",hin:"hi",urd:"ur",fas:"fa",per:"fa",fra:"fr",fre:"fr",spa:"es",
 deu:"de",ger:"de",ita:"it",por:"pt",kor:"ko",jpn:"ja",zho:"zh",chi:"zh",cmn:"zh",rus:"ru",tam:"ta",tel:"te",mal:"ml",
 ben:"bn",pan:"pa",ell:"el",gre:"el",nld:"nl",dut:"nl",pol:"pl",ind:"id",msa:"ms",may:"ms",tha:"th",vie:"vi",tgl:"tl",
 fil:"tl",swe:"sv",dan:"da",nor:"no",ukr:"uk",heb:"he",kur:"ku"};
const languagePatterns=Object.entries(languageAliasPatterns).map(([code,alias])=>[code,new RegExp("(?:^|[^a-z0-9\\u0621-\\u064a])(?:"+alias+")(?=$|[^a-z0-9\\u0621-\\u064a])","i")]);
const languageCache=new WeakMap(),languageHintsCache=new Map();
function languageHints(text,metadata=false){
 const key=(metadata?"m:":"s:")+text;
 if(languageHintsCache.has(key))return languageHintsCache.get(key);
 const hints=new Set();
 for(const [code,pattern] of languagePatterns)if(pattern.test(text))hints.add(code);
 // Read two/three-letter language codes only as standalone tokens, not words in a title.
 if(metadata){
  for(const value of text.split(/[\s|,;/+]+/)){
   const code=value.match(/^([a-z]{2,3})(?:[-_][a-z]{2,4})?$/)?.[1];
   if(code&&code!=="und"&&(languageNames[code]||languageCodes[code]))hints.add(languageCodes[code]||code);
  }
 }else{
  const prefix=text.match(/^[[\s]*(ar|ara|en|eng|tr|tur|fr|fra|es|spa|hi|hin|ko|kor|ja|jpn|zh|zho)[\])\s]*[|:\-]/)?.[1];
  if(prefix)hints.add(languageCodes[prefix]||prefix);
 }
 const result=hints.size===1?[...hints][0]:hints.size>1?"und":"";
 if(languageHintsCache.size>=2500)languageHintsCache.clear();
 languageHintsCache.set(key,result);return result;
}
function vodLanguage(item){
 if(languageCache.has(item))return languageCache.get(item);
 const original=normalize(item.originalLanguage||""),language=normalize(item.language||""),
  name=normalize(item.name||""),group=normalize(item.group||""),region=normalize(item.region||"");
 const dubbed=[name,group,language,original].some(label=>dubbingLabel.test(label));
 const subtitled=[name,group,language].some(label=>subtitleLabel.test(label));
 const explicit=languageHints(original,true);
 let result=explicit;
 if(dubbed&&(!explicit||explicit==="ar"))result="und";
 if(!result&&!dubbed){
  const audio=languageHints(language,true),groupHint=mixedShelf.test(group)?"":languageHints(group),tags=(name.match(/^[^|]{1,16}[|:]|[[\(][^\])]{1,20}[\])]/g)||[]).join(" ");
  const itemHint=languageHints(tags.replace(/[\[\]()]/g,""),true);
  if(audio&&(!subtitled||audio!=="ar"))result=audio;
  else if(itemHint&&(!subtitled||itemHint!=="ar"))result=itemHint;
  else if(!subtitled&&ramadanLabel.test(name)&&!explicitOther.test(name)&&(!groupHint||groupHint==="ar"))result="ar";
  else if(!subtitled&&groupHint)result=groupHint;
  else if(!subtitled&&!mixedShelf.test(group)){
   const localOrigin=localityCode.test(region)||menaLabel.test(region)||arabicRegionTag.test(region);
   const localShelf=arabicGroup(group)||arabicRegionTag.test(group);
   const arabicLetters=name.match(/[\u0621-\u064a]/g)?.length||0,latinLetters=name.match(/[a-z]/g)?.length||0;
   if(!explicitOther.test(name)&&(!explicitOther.test(group))&&(localOrigin||localShelf||ramadanLabel.test(name)||(arabicLetters>=3&&arabicLetters>latinLetters*1.25)))result="ar";
   else if(/^(?:turkey|turkiye|tr|تركيا)$/.test(region))result="tr";
   else if(/^(?:south korea|kr|كوريا الجنوبيه)$/.test(region))result="ko";
   else if(/^(?:japan|jp|اليابان)$/.test(region))result="ja";
   else if(/^(?:iran|ir|ايران)$/.test(region))result="fa";
  }
 }
 result=result||"und";languageCache.set(item,result);return result;
}
const localityCode=/^(?:jo|ps|sa|qa|ae|kw|om|bh|eg|lb|sy|iq|ma|dz|tn|ly|sd|ye)$/i;
const sourceArabicChannels=/^(?:aljazeera(?:mubasher|documentary|arabic)?|alarabiy(?:a|ah)|alhadath|alikhbariy(?:a|ah)|jordan(?:ian)?tv|almamlaka(?:tv)?|royatv|mayadeen|almanar|annahar(?:tv)?|alhayat(?:tv)?|mbc[145]|mbcmasr[12]?|rotana(?:cinema|classic|drama)|beinsports(?:arabic)?[0-9]+)$/i;
function arabicGroup(group){
 const text=normalize(group||"");return !!text&&(arabicLabel.test(text)||(!explicitOther.test(text)&&(menaLabel.test(text)||ramadanLabel.test(text))));
}
function arabicItem(item){
 if(!item)return false;
 if(arabicRankCache.has(item))return arabicRankCache.get(item);
 const group=normalize(item.group||""),name=normalize(item.name||""),language=normalize(item.language||""),region=normalize(item.region||"");
 const explicitlyDubbed=/(?:مدبلج[هة]?.{0,14}عربي|عربي[هة]?.{0,14}مدبلج|arabic.{0,14}dubbed|dubbed.{0,14}arabic)/i.test(group+" "+name);
 let isArabic=arabicLabel.test(language)||explicitlyDubbed||(!explicitOther.test(language)&&(arabicLabel.test(group)||arabicLabel.test(name)));
 if(!isArabic&&!explicitOther.test(language)&&!explicitOther.test(group)){
  const tag=publicLogoCandidates(item.name).some(v=>sourceArabicChannels.test(v));
  const arabicLetters=name.match(/[\u0621-\u064a]/g)?.length||0,latinLetters=name.match(/[a-z]/g)?.length||0;
  isArabic=arabicGroup(group)||(!explicitOther.test(name)&&(menaLabel.test(region)||localityCode.test(region)||
   (item.kind==="live"&&tag)||(arabicLetters>=3&&arabicLetters>latinLetters*1.25)));
 }
 arabicRankCache.set(item,!!isArabic);return !!isArabic;
}
function arabicFirst(items,test){
 const first=[],rest=[];
 for(const item of items)(test(item)?first:rest).push(item);
 return first.length&&rest.length?first.concat(rest):items;
}
function priorityGroups(options,scope){
 const all=options.filter(x=>!x[0]),groups=options.filter(x=>x[0]);
 if(scope==="filters:live")return all.concat(applyListOrder(arabicFirst(groups,x=>arabicGroup(x[0])),scope,x=>x[0]));
 return all.concat(arabicFirst(applyListOrder(groups,scope,x=>x[0]),x=>arabicGroup(x[0])));
}
function matchesKeyword(item,keyword,marked){
 return (!marked||fav.has(itemKey(item)))&&(!keyword||(item.searchName||(item.searchName=normalize(item.name+" "+channelName(item)))).includes(keyword));
}
function visibleList(){
 const q=by("search").value,group=by("groups").value,marked=favoritesOnly,language=currentLanguage(),year=currentYear();
 if(viewCache?.catalogue===catalogue&&viewCache.q===q&&viewCache.group===group&&viewCache.marked===marked&&viewCache.language===language&&viewCache.year===year)return viewCache.items;
 const keyword=normalize(q),source=group?catalogueGroups().get(group)||[]:inGrid()?newestCatalog().items:catalogue;
 const matching=!marked&&!keyword&&!language&&!year?source:source.filter(i=>matchesCatalogFilters(i,language,year)&&matchesKeyword(i,keyword,marked));
 const ordered=applyListOrder(matching,browseOrderScope(),itemKey);
 const items=section==="episodes"?ordered:arabicFirst(ordered,arabicItem);
 viewCache={catalogue,q,group,marked,language,year,items};return items;
}
function groups(){
 const el=by("groups"),val=el.value;el.textContent="";
 el.add(new Option("الكل",""));
 groupStats=new Map([...catalogueGroups()].map(([name,items])=>[name,items.length]));
 const names=[...groupStats.keys()].sort((x,y)=>section==="episodes"?x.localeCompare(y,"ar",{numeric:true}):groupName(x).localeCompare(groupName(y),"ar",{numeric:true}));
 for(const group of names)el.add(new Option(group,group));
 if(groupStats.has(val))el.value=val;
 if(section==="live")paintLiveGroups(names);
}
function paintLiveGroups(names){
 const side=by("live-group-options");side.textContent="";
 for(const [value,count] of priorityGroups([["",catalogue.length],...names.map(name=>[name,groupStats.get(name)])],"filters:live")){
  const b=document.createElement("button"),caption=document.createElement("span"),n=document.createElement("small");
  b.type="button";b.className="live-filter";b.dataset.group=value;
  caption.textContent=groupName(value);n.textContent=number.format(count||0);b.append(caption,n);
  b.addEventListener("click",()=>{liveFilterResults=!!value;by("groups").value=value;page=0;list()});side.append(b);
 }
}
let facetCache=null;
function catalogFacets(){
 const language=currentLanguage(),year=currentYear(),group=by("groups").value,keyword=normalize(by("search").value),marked=favoritesOnly;
 if(!marked&&facetCache?.catalogue===catalogue&&facetCache.language===language&&facetCache.year===year&&facetCache.group===group&&facetCache.keyword===keyword)return facetCache;
 const counts=new Map(),yearCounts=new Map(),languageCounts=new Map();let total=0,yearTotal=0,languageTotal=0;
 for(const item of catalogue){
  if(!matchesKeyword(item,keyword,marked))continue;
  const inCategory=!group||item.group===group,itemYear=vodYear(item),inYear=!year||year===itemYear,code=vodLanguage(item);
  if(inCategory&&inYear){languageTotal++;languageCounts.set(code,(languageCounts.get(code)||0)+1)}
  if(language&&code!==language)continue;
  if(inYear){total++;counts.set(item.group,(counts.get(item.group)||0)+1)}
  if(inCategory){yearTotal++;if(itemYear)yearCounts.set(itemYear,(yearCounts.get(itemYear)||0)+1)}
 }
 const result={catalogue,language,year,group,keyword,counts,total,yearCounts,yearTotal,languageCounts,languageTotal};
 if(!marked)facetCache=result;
 return result;
}
function syncLanguageShortcut(){
 const button=by("language-filter"),language=currentLanguage();
 button.textContent=language?languageNames[language]:"اللغة";
 button.dataset.filtered=String(!!language);
}
function paintCategory(){
 const filterable=inGrid(),year=currentYear(),language=currentLanguage(),years=filterable?catalogYears():[],facets=filterable?catalogFacets():null;
 const filters=by("category-filters");
 filters.hidden=!filterable;category.classList.toggle("with-catalog-filters",filterable);
 drawerYear.hidden=!years.length;
 drawerYear.textContent="السنة: "+(year?number.format(Number(year)):"الكل");
 drawerLanguage.textContent="اللغة: "+(language?languageNames[language]:"الكل");
 drawerYear.setAttribute("aria-expanded",String(drawerFacet==="year"));
 drawerLanguage.setAttribute("aria-expanded",String(drawerFacet==="language"));
 categoryList.setAttribute("aria-label",drawerFacet==="year"?"خيارات السنة":drawerFacet==="language"?"خيارات اللغة":"خيارات التصنيف");
 if(drawerFacet){
  const isYear=drawerFacet==="year",selection=isYear?year:language;
  const counts=isYear?facets.yearCounts:facets.languageCounts;
  const choices=isYear?years:[...new Set([...counts.keys(),selection].filter(Boolean))].sort((a,b)=>a==="ar"?-1:b==="ar"?1:a==="und"?1:b==="und"?-1:languageNames[a].localeCompare(languageNames[b],"ar"));
  categoryList.textContent="";categoryList.scrollTop=0;
  for(const value of ["",...choices.filter(value=>counts.has(value)||value===selection)]){
   const button=document.createElement("button");
   button.type="button";button.className="category-row";button.dataset[drawerFacet]=value;
   button.setAttribute("aria-pressed",String(selection===value));
   const label=document.createElement("span"),count=document.createElement("small");
   label.textContent=value?(isYear?number.format(Number(value)):languageNames[value]):isYear?"كل السنوات":"كل اللغات";
   count.textContent=number.format(value?counts.get(value)||0:isYear?facets.yearTotal:facets.languageTotal);
   button.append(label,count);
   button.onclick=()=>{
    const selections=isYear?yearsBySection:languagesBySection;
    if(value)selections.set(section,value);else selections.delete(section);
    page=0;list();closeFacetOptions();
   };
   categoryList.append(button);
  }
  return;
 }
 const selected=by("groups").value,q=normalize(categoryQuery.value);
 categoryList.textContent="";categoryList.scrollTop=0;
 const counts=facets?.counts||groupStats;
 const options=[["",facets?.total??catalogue.length],...[...by("groups").options].slice(1).map(o=>[o.value,counts.get(o.value)||0]).filter(x=>x[1]>0||x[0]===selected)];
 for(const [name,count] of section==="episodes"?applyListOrder(options,"filters:"+contextKey(),x=>x[0]):priorityGroups(options,"filters:"+contextKey())){
  const label=groupName(name);if(q&&!normalize(label).includes(q)&&!normalize(name).includes(q))continue;
  const button=document.createElement("button"),text=document.createElement("span"),n=document.createElement("small");
  button.className="category-row";button.type="button";button.dataset.group=name;button.setAttribute("aria-pressed",String(selected===name));
  text.textContent=label;n.textContent=number.format(count||0);
  button.append(text,n);button.onclick=()=>{
   const key=contextKey(),before=snapshotBrowse(),prior=drawerFromResults;
   if(name!==before.group||prior){
    if(name===(prior?.before.group??before.group))categoryTrail.delete(key);
    else categoryTrail.set(key,{before:prior?.before||before,selected:name,drawerQuery:categoryQuery.value});
   }
   drawerFromResults=null;
   by("groups").value=name;page=0;list();closingCategoryToList=true;category.close()
  };
  categoryList.append(button);
 }
 if(!categoryList.children.length){const message=document.createElement("p");message.className="empty";message.textContent="ما في تصنيف مطابق.";categoryList.append(message)}
}
function openCategory(prior=null,origin=null,facet=""){
 if(category.open)return;
 drawerFromResults=prior;categoryRestore=null;closingCategoryToList=false;categoryOrigin=origin;drawerFacet=facet;
 by("category-title").textContent=section==="episodes"?"اختيار الموسم":"التصنيفات";
 categoryQuery.value=prior?.drawerQuery||"";paintTvField(categoryQuery);paintCategory();category.showModal();
 for(const id of ["category-toggle","language-filter"])by(id).setAttribute("aria-expanded","true");
 focus(categoryList.querySelector('[aria-pressed="true"]')||categoryList.querySelector("button")||by("category-close"));
}
by("category-toggle").onclick=()=>openCategory();
by("language-filter").onclick=()=>{if(inGrid())openCategory(null,by("language-filter"),"language")};
function closeFacetOptions(){
 const control=drawerFacet==="year"?drawerYear:drawerLanguage;
 drawerFacet="";paintCategory();focus(control);
}
function openFacetOptions(facet){
 if(drawerFacet===facet){closeFacetOptions();return}
 drawerFacet=facet;paintCategory();
 focus(categoryList.querySelector('[aria-pressed="true"]')||categoryList.querySelector("button"));
}
drawerLanguage.onclick=()=>openFacetOptions("language");
drawerYear.onclick=()=>openFacetOptions("year");
categoryQuery.oninput=paintCategory;
by("category-close").onclick=()=>category.close();
category.addEventListener("close",()=>{
 if(orderDrag?.parent===categoryList)finishListMove(false);
 drawerFacet="";
 for(const id of ["category-toggle","language-filter"])by(id).setAttribute("aria-expanded","false");
 const prior=categoryRestore;categoryRestore=null;drawerFromResults=null;
 if(prior){restoreBrowse(prior);focus(ensureCard(prior.id)||by("category-toggle"))}
 else focus(closingCategoryToList?channels.querySelector("button")||by("category-toggle"):categoryOrigin?.isConnected?categoryOrigin:by("category-toggle"));
 closingCategoryToList=false;categoryOrigin=null;
});
function episodeLabel(item){
 const series=seriesItem?.name||"";
 let text=item.name.replace(/\bS\d{1,3}\s*E\d{1,4}\b/gi," ").replace(/\bEpisode\s*#?\s*\d+\b/gi," ");
 if(series&&text.includes(series))text=text.replace(series," ");
 text=text.replace(/^[\s:|#·–—-]+|[\s:|#·–—-]+$/g,"").replace(/\s{2,}/g," ");
 if(/^الحلقة\s*[٠-٩0-9]+$/.test(text))text="";
 const episode=item.episode>0?"الحلقة "+number.format(item.episode):"الحلقة";
 return {title:(text?arabicTitle(text):"")||episode,detail:text?episode+(item.season?" · "+item.group:""):item.season?item.group:""};
}
function list(){
 if(orderDrag?.parent===channels)finishListMove(false);
 paintResumeShelf();
 const filtered=visibleList(),pages=inVOD()?1:Math.max(1,Math.ceil(filtered.length/pageSize));
 page=Math.min(pages-1,Math.max(0,page));
 clearTimeout(previewTimer);posterJobs=[];renderedItems.clear();renderedRows.clear();lastPlayingRow=null;
 continuousItems=inVOD()?filtered:[];renderedCount=inVOD()?0:page*pageSize;
 if(posterObserver)posterObserver.disconnect();
 channels.textContent="";channels.scrollTop=0;
 document.body.classList.toggle("live-shelf",section==="live");
 by("live-groups").hidden=section!=="live";by("category-toggle").hidden=section==="live";
 by("category-toggle").parentElement.hidden=section==="live";
 by("language-filter").hidden=!inGrid();
 syncLanguageShortcut();
 if(section==="live"){
  const selected=by("groups").value;
  for(const b of by("live-group-options").children)b.setAttribute("aria-pressed",String(b.dataset.group===selected));
 }
 document.body.classList.toggle("series-actions-layout",section==="series");
 document.body.classList.toggle("episode-layout",section==="episodes");document.body.classList.toggle("vod-layout",inVOD());document.body.classList.toggle("poster-layout",inGrid());
 by("catalog").setAttribute("aria-label",titles[section]);
 const heading=section==="episodes"?(arabicTitle(seriesItem?.name)||titles.episodes):titles[section];
 by("rail-title").textContent=favoritesOnly?"المفضلة · "+heading:heading;
 by("back-series").hidden=section!=="episodes";
 for(const [name,id] of [["live","browse"],["movies","movies"],["series","series"]])by(id).setAttribute("aria-pressed",String(section===name||(section==="episodes"&&name==="series")));
 const search=by("search"),label=section==="live"?"ابحث عن قناة":section==="episodes"?"ابحث عن حلقة":"ابحث عن عنوان";
 search.placeholder=label;search.setAttribute("aria-label",label);paintTvField(search);by("group-label").textContent=section==="episodes"?"الموسم":"التصنيفات";
 by("current-group").textContent=groupName(by("groups").value);
 const order=by("catalog-order");order.hidden=!inGrid()||!!by("groups").value||!catalogue.length;
 if(!order.hidden)order.textContent=newestCatalog().hasDates?"الأحدث أولًا":"ترتيب المزوّد";
 by("favorites").setAttribute("aria-pressed",String(favoritesOnly));
 by("count").textContent=number.format(filtered.length)+(section==="live"?" قناة":" عنوان");
 by("paging").hidden=pages<=1;by("page-prev").disabled=page===0;by("page-next").disabled=page>=pages-1;by("page-count").textContent=number.format(page+1)+" / "+number.format(pages);
 if(!filtered.length){
  const msg=document.createElement("p");msg.className="empty";
  msg.textContent=libraryBusy?"جارٍ التحميل من مزوّدك…":libraryError||(!config?"أضف اشتراكك لعرض المحتوى.":favoritesOnly?"ما في عناصر مفضلة مطابقة.":!catalogue.length?"المزوّد ما أرسل محتوى لهذا القسم.":"ما في نتائج مطابقة.");
  channels.append(msg);choosePreview(null);return;
 }
 if(typeof IntersectionObserver==="function")posterObserver=new IntersectionObserver((entries,observer)=>{
  for(const entry of entries)if(entry.isIntersecting){
   const target=entry.target;observer.unobserve(target);
   queuePoster(target.tagName==="IMG"?target:target.querySelector("img"),target.dataset.poster||"",renderedItems.get(target.dataset.logoFor));
  }
 },{root:channels,rootMargin:"45px"});else posterObserver=null;
 appendCards(filtered,renderedCount+pageSize);
 if(inVOD())choosePreview(filtered[0]);else {cancelDetails();highlighted=null;paintSpot(null)}
}
function appendCards(items,end){
 const start=renderedCount,limit=Math.min(items.length,end);
 if(limit<=start)return;
 const f=document.createDocumentFragment(),posters=inGrid(),deferred=[];
 items.slice(start,limit).forEach((item,i)=>{
  const b=document.createElement("button");b.type="button";b.className="channel";b.dataset.id=itemKey(item);renderedItems.set(b.dataset.id,item);renderedRows.set(b.dataset.id,b);
  if(current&&itemKey(item)===itemKey(current)){b.setAttribute("aria-current","true");lastPlayingRow=b}
  const n=document.createElement("span");n.className="ch-index";n.textContent=number.format(start+i+1);
  const d=document.createElement("div"),name=document.createElement("strong"),g=document.createElement("small");name.textContent=channelName(item);g.textContent=groupName(item.group);d.className="ch-copy";d.append(name,g);
  if(item.kind==="episode"){
   const label=episodeLabel(item);
   n.textContent="▶";n.setAttribute("aria-hidden","true");
   name.textContent=label.title;g.textContent=label.detail;g.hidden=!label.detail;
  }
  if(posters){
   if(customDesignEnabled){g.classList.add("design-card-category");const year=vodYear(item);if(year){const row=document.createElement("small");row.className="design-card-year";row.textContent=year;d.append(row)}}
   const art=document.createElement("span"),img=document.createElement("img"),mark=document.createElement("span");
   art.className="poster-art";img.alt="";img.hidden=true;img.dataset.poster=item.poster||"";
   mark.className="poster-glyph";mark.setAttribute("aria-hidden","true");mark.textContent=item.kind==="movie"?"◇":"▤";
   art.append(mark,img);b.append(art,d);b.setAttribute("aria-label",name.textContent);if(item.poster)deferred.push([img,art,item.poster]);
  }else {
   if(item.kind==="live"){
    const logo=document.createElement("span"),fallback=document.createElement("span");
    logo.className="logo-slot";logo.dataset.tone=String(Number(item.id.slice(-3))%5);logo.setAttribute("aria-hidden","true");
    fallback.className="logo-initial";
    const token=channelName(item).split(" · ")[0].replace(/^ال/,"").trim();
    const words=token.split(/\s+/);fallback.textContent=(words.length>1?words.slice(0,2).map(w=>w.charAt(0)).join(""):token.slice(0,2)).toUpperCase()||"TV";
    logo.append(fallback);b.append(logo);
    const img=document.createElement("img");img.alt="";img.hidden=true;img.className="channel-logo";logo.prepend(img);
    logo.dataset.logoFor=itemKey(item);deferred.push([img,logo,item.poster||"",item]);
   }
   b.append(n,d);
  }
  if(watchable(item)){
   const mark=document.createElement("span"),progress=document.createElement("progress"),label=document.createElement("small");
   mark.className="watch-mark";progress.setAttribute("aria-label","تقدّم المشاهدة");mark.append(progress,label);d.append(mark);updateCardProgress(b,item);
  }
  const star=document.createElement("span");star.className="ch-star";star.textContent="★";star.hidden=!fav.has(itemKey(item));b.append(star);f.append(b);
 });
 channels.append(f);renderedCount=limit;
 for(const [img,art,url,logo] of deferred){
  if(posterObserver){art.dataset.poster=url;posterObserver.observe(art)}else queuePoster(img,url,logo);
 }
}
let scrollQueued=false;
channels.addEventListener("scroll",()=>{
 if(scrollQueued||renderedCount>=continuousItems.length)return;
 scrollQueued=true;requestAnimationFrame(()=>{
  scrollQueued=false;
  if(inVOD()&&channels.scrollHeight-channels.scrollTop-channels.clientHeight<channels.clientHeight*.7)
   appendCards(continuousItems,renderedCount+pageSize);
 });
},{passive:true});
function favorites(){
 if(!config){openSources();return}
 if(section==="live"&&!Object.prototype.hasOwnProperty.call(catalogues,"live")){
  const active=config;
  void openLibrary("live").then(()=>{if(config===active&&section==="live"&&!by("library-layout").hidden&&Object.prototype.hasOwnProperty.call(catalogues,"live"))favorites()});
  return
 }
 showLibrary();
 favoritesOnly=!favoritesOnly;page=0;by("groups").value="";by("search").value="";list();
 if(document.body.classList.contains("theater"))theater(false);
 focus(channels.querySelector("button")||by("favorites"));
}
function toggleStar(){
 if(!current)return;
 if(fav.has(itemKey(current)))fav.delete(itemKey(current));else fav.add(itemKey(current));
 viewCache=null;
 const row=channels.querySelector('[data-id="'+itemKey(current)+'"]');
 if(row)row.querySelector(".ch-star").hidden=!fav.has(itemKey(current));
 if(favoritesOnly)list();paintPlayback();save();
 status(fav.has(itemKey(current))?"انضافت للمفضلة.":"انشالت من المفضلة.");
}
function showHUD(){
 if(!document.body.classList.contains("theater"))return;
 document.body.classList.remove("hud-quiet");clearTimeout(hudTimer);
 hudTimer=setTimeout(()=>{
  if(tvTimeline&&watchable(current)){
   if(previewPosition!=null){cancelTimeline();paintSeek()}
   if(video.paused||by("player-menu").open)return;
  }
  document.body.classList.add("hud-quiet");
 },tvTimeline&&watchable(current)?4300:(customDesignEnabled&&designOn("player")?2700:3200));
}
function theater(enabled,requestNative=true){
 const entering=enabled&&!document.body.classList.contains("theater");
 document.body.classList.toggle("theater",enabled);document.body.classList.remove("hud-quiet");
 clearTimeout(hudTimer);if(!enabled)cancelTimeline();paintVideoFocus();paintDesktopPiP();
 if((desktopMode||mobileMode)&&requestNative&&entering&&document.documentElement.requestFullscreen&&!document.fullscreenElement){
  if(document.pictureInPictureElement===video)void document.exitPictureInPicture().catch(()=>{});
  void document.documentElement.requestFullscreen().catch(()=>{});
 }
 if((desktopMode||mobileMode)&&!enabled&&document.fullscreenElement===document.documentElement)
  void document.exitFullscreen().catch(()=>{});
 if(enabled){if(tvTimeline&&!by("seekbar").hidden)focus(by("seek"));else if(!by("play").disabled)focus(by("play"));showHUD()}
}
function showLibrary(){document.body.classList.remove("on-home");by("home-screen").hidden=true;by("library-layout").hidden=false}
function goHome(){closeResumePage(false);playTheaterOrigin=null;cancelRoute();clearTimeout(searchTimer);searchTimer=0;episodeReturn=null;resumeIntent++;categoryTrail.clear();liveFilterResults=false;saveProgress(true,video.ended);cancelDetails();if(libraryRequest){libraryRequest.abort();libraryRequest=null}theater(false);if(!video.paused)video.pause();by("library-layout").hidden=true;by("home-screen").hidden=false;document.body.classList.add("on-home");paintResumeShelf();focus(customDesignEnabled&&designOn("hero")?(!by("design-hero-resume").hidden?by("design-hero-resume"):by("home-cards").querySelector("button")):by("home-screen").querySelector("button"))}
function browse(){if(panel.open)closeSources();showLibrary();theater(false);focus(channels.querySelector('[aria-current=true]')||channels.querySelector("button")||by("settings"))}
function libraryRender(){
 clearTimeout(searchTimer);searchTimer=0;viewCache=null;by("search").value="";by("groups").value="";page=0;favoritesOnly=false;groups();list();
}
const routeIds={live:"browse",series:"series",movies:"movies",episodes:"series"};
function routeIndicator(target,message=""){
 const el=by("route-status");el.textContent=message;el.hidden=!message;
 for(const id of ["browse","series","movies"])by(id).classList.toggle("route-target",!!target&&routeIds[target]===id);
}
function cancelRoute(){
 if(libraryRequest){libraryRequest.abort();libraryRequest=null}
 routeTarget=null;routeIndicator(null);
}
let cacheDatabase=null,cacheGeneration=0;
function catalogDb(){
 if(!cacheDatabase)cacheDatabase=new Promise(resolve=>{
  try{
   const request=indexedDB.open("mawja-catalog-cache-v1",1);
   request.onupgradeneeded=()=>request.result.createObjectStore("catalogs");
   request.onsuccess=()=>resolve(request.result);
   request.onerror=request.onblocked=()=>resolve(null);
  }catch{resolve(null)}
 });
 return cacheDatabase;
}
function catalogScope(owner){return localScope(owner)+":catalog:"}
function artSlot(url){
 let hash=2166136261;
 for(let i=0;i<url.length;i++)hash=Math.imul(hash^url.charCodeAt(i),16777619);
 return "art:"+((hash>>>0)%128);
}
async function catalogStorage(owner,mode,operation){
 if(!owner?.remember)return null;
 const db=await catalogDb();
 if(!db)return null;
 return new Promise(resolve=>{
  try{
   let value=null;
   const tx=db.transaction("catalogs",mode);
   tx.oncomplete=()=>resolve(value);tx.onerror=tx.onabort=()=>resolve(null);
   operation(tx.objectStore("catalogs"),catalogScope(owner),v=>{value=v});
  }catch{resolve(null)}
 });
}
const readCatalog=(owner,key)=>catalogStorage(owner,"readonly",(store,prefix,result)=>{
 const request=store.get(prefix+key);request.onsuccess=()=>result(request.result);
});
const writeCatalog=(owner,key,items)=>catalogStorage(owner,"readwrite",(store,prefix)=>store.put(items,prefix+key));
const replaceCatalogs=(owner,fresh)=>catalogStorage(owner,"readwrite",(store,prefix)=>{
 if(Object.keys(fresh).length){
  store.delete(IDBKeyRange.bound(prefix+"episode:",prefix+"episode:\uffff"));
 }else store.delete(IDBKeyRange.bound(prefix,prefix+"\uffff"));
 for(const [key,items] of Object.entries(fresh))store.put(items,prefix+key);
});
function loadCatalog(owner,target,series,signal){
 return target==="live"?api.live(owner,signal):target==="episodes"?api.episodes(owner,series,signal):api.library(owner,target,signal);
}
async function refreshCatalogs(){
 const control=by("settings-catalogs"),note=by("catalog-refresh-status");
 if(manualRefresh)return;
 const owner=config;
 if(!owner){note.textContent="أضف اشتراكك أولًا.";return}
 const ac=new AbortController();manualRefresh=ac;control.disabled=true;note.textContent="جارٍ تحديث القنوات والأفلام والمسلسلات…";
 const timer=setTimeout(()=>ac.abort(),25000);
 try{
  await ensureSession();
  if(config!==owner||ac.signal.aborted)return;
  const sections=["live","movies","series"];
  const fresh=Object.fromEntries(await Promise.all(sections.map(async key=>[key,key==="live"&&!format?[]:await loadCatalog(owner,key,null,ac.signal)])));
  if(config!==owner||ac.signal.aborted)return;
  cancelRoute();cacheGeneration++;catalogues=fresh;episodeCache.clear();descriptions.clear();covers.clear();
  const persisted=replaceCatalogs(owner,fresh);
  if(!by("library-layout").hidden&&section!=="episodes"){
   const scroll=channels.scrollTop,group=by("groups").value;
   catalogue=fresh[section];viewCache=null;groups();
   if(Array.from(by("groups").options).some(o=>o.value===group))by("groups").value=group;
   list();channels.scrollTop=scroll;
  }
  await persisted;
  if(config===owner&&manualRefresh===ac)note.textContent="تحدّثت القوائم. حلقات كل مسلسل بتتحدّث لما تفتحه.";
 }catch{if(config===owner)note.textContent="ما قدرنا نحدّث القوائم. النسخة المحفوظة زي ما هي."}
 finally{clearTimeout(timer);if(manualRefresh===ac){manualRefresh=null;control.disabled=false}}
}
function releaseVideoAfterPaint(){
 const source=mediaSource();if(!source)return;
 clearTimeout(routeVideoTimer);
 routeVideoTimer=setTimeout(()=>{
  if(mediaSource()===source&&video.hidden){destroyDesktopStream();video.removeAttribute("src");video.load()}
 },200);
}
function commitLibrary(target,series,items){
 const changed=target!==section||target==="episodes";
 closeResumePage(false);
 if(changed){
  if(failedPlayback)showStage("قنواتك في مكان واحد","");clearPlaybackError();
  playTheaterOrigin=null;episodeReturn=null;
  saveProgress(true,video.ended);hasPlayed=false;resumeSeek=null;current=null;
  clearTimeout(statusTimer);video.pause();video.hidden=true;by("stage").hidden=false;
 }
 clearTimeout(previewTimer);cancelDetails();highlighted=null;
 section=target;seriesItem=series;catalogue=items;libraryBusy=false;libraryError="";
 theater(false);showLibrary();libraryRender();restoreLivePreview();
 if(changed){paintPlayback();paintSeek();status("");releaseVideoAfterPaint()}
 if(!document.querySelector("dialog[open]"))browse();

}
async function openLibrary(target,series=null,fromResume=false){
 if(!fromResume)resumeIntent++;
 if(panel.open)closeSources();
 if(!config){openSources();return}
 cancelRoute();
 if(target!=="episodes"&&Object.prototype.hasOwnProperty.call(catalogues,target)){
  if(section===target&&catalogue===catalogues[target]&&!seriesItem){if(!document.querySelector("dialog[open]"))browse();return}
  commitLibrary(target,series,catalogues[target]);return;
 }
 const cached=target==="episodes"?episodeCache.get(series?.id):null;
 if(cached){commitLibrary(target,series,cached.items);return}
 const ac=new AbortController(),owner=config,generation=cacheGeneration;
 const key=target==="episodes"?"episode:"+series.id:target;
 libraryRequest=ac;routeTarget=target;
 syncBackGuard();
 const timeout=setTimeout(()=>ac.abort(),20000);
 const valid=()=>libraryRequest===ac&&!ac.signal.aborted&&config===owner&&generation===cacheGeneration;
 try{
  let items=await readCatalog(owner,key);
  if(!valid())return;
  if(!Array.isArray(items)){
   routeIndicator(target,"جارٍ تحميل "+titles[target]+" لأول مرة…");
   await ensureSession();
   if(!valid())return;
   if(target==="live"&&!format)throw Error("المزوّد ما يدعم بث القنوات بصيغة متوافقة.");
   items=await loadCatalog(owner,target,series,ac.signal);
   if(!valid())return;
   void writeCatalog(owner,key,items);
  }
  if(target!=="episodes")catalogues[target]=items;
  else episodeCache.set(series.id,{items});
  commitLibrary(target,series,items);
 }catch(e){
  if(libraryRequest===ac){
   if(!by("library-layout").hidden)status(e.name==="AbortError"?"المزوّد تأخر. جرّب تفتح القسم مرة ثانية.":e.message);
   routeIndicator(null,"تعذّر فتح "+titles[target]+". جرّب مرة ثانية.");
  }
 }finally{
  clearTimeout(timeout);
  if(libraryRequest===ac){libraryRequest=null;routeTarget=null;
   if(!by("route-status").textContent.startsWith("تعذّر"))routeIndicator(null);
   syncBackGuard();
  }
 }
}
function liveShortcut(){
 if(section==="live"&&config&&Object.prototype.hasOwnProperty.call(catalogues,"live")){cancelRoute();browse()}
 else if(routeTarget!=="live")void openLibrary("live");
}
for(const name of ["pointermove","pointerdown"])document.addEventListener(name,showHUD,{passive:true});

function renderAccountState(){
 for(const field of tvFields.keys())paintTvField(field);
 const r=read();by("reset").hidden=!config&&!r;by("http-choice").hidden=!localFile;
 by("http-warning").hidden=!localFile||!by("allow-http").checked;
 paintSubscription();

}
async function signin(proposed){
 if(activeController)activeController.abort();
 const c=new AbortController();activeController=c;
 const time=setTimeout(()=>c.abort(),13000);
 by("signin").disabled=true;setPasswordVisible(false);status("بنتصل بمزوّدك…",true);
 try{
  const result=await api.authenticate(proposed,c.signal);
  if(activeController!==c)return;
  cancelRoute();
  clearSession();resetPresentation();stop();fav=new Set();lastLive=null;viewCache=null;
  config={...proposed,server:result.base};loadWatchHistory();base=result.base;format=result.format;sessionReady=true;rememberSubscription(result);
  catalogue=[];catalogues={};section="live";seriesItem=null;libraryBusy=false;libraryError="";
  if(!config.remember){void replaceCatalogs({...config,remember:true},{});forget()}
  by("search").value="";by("groups").value="";favoritesOnly=false;page=0;
  save();renderAccountState();status("");
  settingsFrom="";if(panel.open)closeSources();goHome();
  by("password").value="";paintTvField(by("password"));
 }catch(e){
  if(activeController!==c)return;
  status(e.name==="AbortError"?"الاتصال أخذ وقتًا طويلًا. جرّب مرة ثانية.":e.message,true);
 }finally{clearTimeout(time);if(activeController===c){activeController=null;by("signin").disabled=false}}
}
by("account-form").addEventListener("submit",e=>{
 e.preventDefault();const user=by("username").value.trim(),pass=by("password").value;
 if(!user||!pass){status("اكتب اسم المستخدم وكلمة السر.",true);return}
 void signin({name:by("profile").value.trim(),user,pass,server:by("server").value.trim(),remember:by("remember").checked,allowHttp:localFile&&by("allow-http").checked});
});
by("reset").onclick=()=>{
 cancelRoute();
 if(activeController){activeController.abort();activeController=null}
 by("signin").disabled=false;if(config)void replaceCatalogs({...config,remember:true},{});forget();resetPresentation();stop();if(historyKey){try{localStorage.removeItem(historyKey);localStorage.removeItem(historyKey+":episodes");localStorage.removeItem(historyKey+":ordering")}catch{}}config=null;clearSession();subscriptionKnown=false;subscriptionExpires=0;subscriptionReference=null;subscriptionCheckFailed=false;setPasswordVisible(false);viewCache=null;loadWatchHistory();lastLive=null;base="";catalogue=[];catalogues={};section="live";seriesItem=null;libraryBusy=false;libraryError="";if(libraryRequest){libraryRequest.abort();libraryRequest=null}fav=new Set();page=0;favoritesOnly=false;by("groups").value="";by("search").value="";HTMLFormElement.prototype.reset.call(by("account-form"));
 groups();list();renderAccountState();showStage("قنواتك في مكان واحد","أضف اشتراكك من المزوّد لعرض القنوات.");status("انشال الاشتراك المحفوظ من الجهاز.",true);
};
by("allow-http").onchange=renderAccountState;
by("password-visibility").onclick=()=>setPasswordVisible(by("password").type==="password");
by("home").onclick=goHome;for(const tile of document.querySelectorAll("[data-pick]"))tile.addEventListener("click",()=>openLibrary(tile.dataset.pick));
by("browse").onclick=liveShortcut;by("movies").onclick=()=>openLibrary("movies");by("series").onclick=()=>openLibrary("series");by("back-series").onclick=backToSeries;by("favorites").onclick=favorites;by("close").onclick=closeSources;
by("play").onclick=()=>{if(current&&(video.hidden||!mediaSource()))selectChannel(current);else togglePlay()};by("star").onclick=toggleStar;
function leaveTheater(){
 const origin=playTheaterOrigin;playTheaterOrigin=null;theater(false);
 const row=origin?[...channels.querySelectorAll("button[data-id]")].find(b=>b.dataset.id===origin):null;
 focus(row||(!by("video-surface").hidden?by("video-surface"):by("play")));
}
function expandVideo(){if(!by("video-surface").hidden)theater(true)}
by("video-surface").onclick=by("wide").onclick=expandVideo;
if(desktopMode||mobileMode){
 let wasNativeFullscreen=false;
 document.addEventListener("fullscreenchange",()=>{
  const active=document.fullscreenElement===document.documentElement;
  if(!active&&wasNativeFullscreen&&document.body.classList.contains("theater"))leaveTheater();
  wasNativeFullscreen=active;
 });
}
if(desktopMode){
 by("desktop-pip").onclick=async()=>{
  try{
   if(document.pictureInPictureElement===video)await document.exitPictureInPicture();
   else if(video.readyState>=1&&video.videoWidth)await video.requestPictureInPicture();
  }catch{status("ما قدرنا نفتح نافذة الفيديو. جرّب بعد ما يبدأ البث.")}
 };
 for(const e of ["loadedmetadata","enterpictureinpicture","leavepictureinpicture"])video.addEventListener(e,paintDesktopPiP);
}
const mobileLandscape=window.matchMedia("(orientation: landscape)");
let mobileRotateExit=false,mobileRotationTheater=false,mobilePauseTimer=0;
function syncMobileRotation(){
 if(!mobileMode)return;
 if(!mobileLandscape.matches){
  mobileRotateExit=false;
  if(mobileRotationTheater&&document.body.classList.contains("theater"))theater(false);
  mobileRotationTheater=false;return;
 }
 if(mobileRotateExit||!current||video.paused||video.hidden||by("library-layout").hidden||
    document.querySelector("dialog[open]")||document.body.classList.contains("theater"))return;
 mobileRotationTheater=true;theater(true,false);
}
function pauseForMobileInterruption(){
 if(!mobileMode||!current||video.paused||video.ended)return;
 saveProgress(true,video.ended);video.pause();
 status("توقّف مؤقتاً. اكبس تشغيل لما ترجع.");
}
if(mobileMode){
 if(mobileLandscape.addEventListener)mobileLandscape.addEventListener("change",syncMobileRotation);
 else if(mobileLandscape.addListener)mobileLandscape.addListener(syncMobileRotation);
 by("mobile-exit-theater").onclick=()=>{
  mobileRotateExit=true;mobileRotationTheater=false;leaveTheater();
 };
 document.addEventListener("visibilitychange",()=>{
  if(document.hidden)pauseForMobileInterruption();
 });
 window.addEventListener("pagehide",pauseForMobileInterruption);
 window.addEventListener("blur",()=>{
  clearTimeout(mobilePauseTimer);
  mobilePauseTimer=setTimeout(()=>{if(document.hidden||!document.hasFocus())pauseForMobileInterruption()},145);
 });
 window.addEventListener("focus",()=>clearTimeout(mobilePauseTimer));
}
for(const [id,delta] of [["episode-prev",-1],["episode-next",1]])by(id).onclick=()=>{
 const item=neighborEpisode(delta);if(!item)return;
 choosePreview(item);selectChannel(item);showHUD();
 if(by(id).disabled)focus(by("play"));
};
by("restart").onclick=()=>{if(watchable(current)){selectChannel(current,true);showHUD()}};
let synopsisJob=null;
by("spot-more").onclick=async()=>{
 const item=highlighted,d=by("synopsis"),body=by("synopsis-body"),p=by("synopsis-text");
 if(!item)return;
 synopsisJob?.abort();
 const job=new AbortController();synopsisJob=job;
 by("synopsis-title").textContent=channelName(item)||"التفاصيل";
 body.scrollTop=0;p.removeAttribute("lang");p.textContent="جارٍ جلب النبذة…";
 by("synopsis-source").hidden=true;
 by("synopsis-source-link").removeAttribute("href");
 for(const field of ["director","cast"])by("synopsis-"+field).hidden=true;
 if(!d.open)d.showModal();focus(by("synopsis-close"));
 if(customDesignEnabled&&designOn("details"))paintDesignSynopsis(spotInfo(item));
 const info=await loadSynopsis(item,job.signal);if(!d.open||synopsisJob!==job||job.signal.aborted)return;
 if(customDesignEnabled&&designOn("details"))paintDesignSynopsis(info);
 p.textContent=info.plot||"ما لقينا نبذة موثوقة مطابقة لهذا العنوان.";
 if(info.sourceURL){
  p.lang=info.sourceLang;
  const link=by("synopsis-source-link");link.textContent="المصدر: "+info.sourceName;link.href=info.sourceURL;
  by("synopsis-source").hidden=false;by("synopsis-license").hidden=!info.sourceLicense;
 }
 for(const field of ["director","cast"]){const el=by("synopsis-"+field);el.hidden=!info[field];el.textContent=(field==="director"?"الإخراج: ":"البطولة: ")+(info[field]||"")}
};
function closeSynopsis(){
 const dialog=by("synopsis");if(!dialog.open)return false;
 synopsisJob?.abort();synopsisJob=null;dialog.close();focus(by("spot-more"));
 return true;
}
by("synopsis-close").onclick=closeSynopsis;
by("synopsis").addEventListener("close",()=>{
 const dialog=by("synopsis");if(dialog.open||!synopsisJob)return;
 synopsisJob.abort();synopsisJob=null;
 if(document.activeElement===document.body||dialog.contains(document.activeElement))focus(by("spot-more"));
});
by("synopsis").addEventListener("keydown",e=>{
 const vertical=e.key==="ArrowDown"||e.key==="ArrowUp"||e.keyCode===40||e.keyCode===38;
 if(!vertical)return;
 const down=e.key==="ArrowDown"||e.keyCode===40,body=by("synopsis-body"),active=document.activeElement;
 if(active===by("synopsis-close")&&down){e.preventDefault();focus(body);return}
 if(active!==body)return;
 e.preventDefault();
 if(!down&&body.scrollTop<=1){focus(by("synopsis-close"));return}
 if(down&&body.scrollTop+body.clientHeight>=body.scrollHeight-2&&!by("synopsis-source").hidden){focus(by("synopsis-source-link"));return}
 body.scrollTop+=down?Math.max(36,body.clientHeight/4):-Math.max(36,body.clientHeight/4);
});
if(by("spot-download"))by("spot-download").onclick=()=>void downloadDesktopVideo(highlighted);
if(by("video-download"))by("video-download").onclick=()=>void downloadDesktopVideo(current);
by("spot-open").onclick=()=>{const item=highlighted;openItem(item);if(item?.kind!=="series"&&current===item&&!document.body.classList.contains("theater"))focus(by("play"))};
by("spot-star").onclick=()=>{
 if(!highlighted)return;
 const selected=highlighted,key=itemKey(selected), marked=!fav.has(key);if(marked)fav.add(key);else fav.delete(key);viewCache=null;
 if(favoritesOnly){list();focus(channels.querySelector("button")||by("favorites"))}
 else{
  const tile=[...channels.querySelectorAll("button[data-id]")].find(b=>b.dataset.id===key);
  if(tile)tile.querySelector(".ch-star").hidden=!marked;
  paintSpot(selected);
 }
 save();
};
by("search").oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(applySearch,110)};by("groups").onchange=()=>{page=0;list()};
by("page-prev").onclick=()=>{page--;list();focus(channels.querySelector("button"))};
by("page-next").onclick=()=>{page++;list();focus(channels.querySelector("button"))};
channels.addEventListener("focusin",e=>{
 if(!inVOD())return;
 const id=e.target.closest("button[data-id]")?.dataset.id;
 if(!id)return;
 const item=renderedItems.get(id);
 clearTimeout(previewTimer);
 if(current){choosePreview(item);return}
 if(item!==highlighted){
  previewTimer=setTimeout(()=>{if(channels.contains(document.activeElement)&&document.activeElement.dataset.id===id)choosePreview(item)},110);
 }
});
channels.addEventListener("click",e=>{const id=e.target.closest("button[data-id]")?.dataset.id;if(id)openItem(renderedItems.get(id))});
let returnCard=null,seriesActionOrigin=null;
const seriesActionIds=["spot-open","spot-more","spot-star"];
function enterSeriesActions(card){
 if(section!=="series"||!card||!channels.contains(card))return false;
 const item=renderedItems.get(card.dataset.id);
 if(item?.kind!=="series")return false;
 clearTimeout(previewTimer);choosePreview(item);
 if(!focus(by("spot-open")))return false;
 seriesActionOrigin=card;
 return true;
}
function isSeriesAction(button=document.activeElement){
 return section==="series"&&seriesActionOrigin?.isConnected&&seriesActionIds.includes(button?.id);
}
function leaveSeriesActions(){
 if(!isSeriesAction())return false;
 const origin=seriesActionOrigin;seriesActionOrigin=null;
 return focus(origin);
}
function sideNeighbor(from,direction){
 if(!inGrid())return null;
 const sibling=direction==="left"?from.nextElementSibling:from.previousElementSibling;
 if(!sibling?.matches("button[data-id]"))return null;
 const a=from.getBoundingClientRect(),b=sibling.getBoundingClientRect();
 if(Math.abs(a.top-b.top)>3||(direction==="left"?b.left>=a.left:b.left<=a.left))return null;
 return sibling;
}
function focusSibling(active,forward,selector){
 const step=forward?"nextElementSibling":"previousElementSibling";
 for(let next=active[step];next;next=next[step]){
  if(next.matches(selector)&&focus(next))return true;
 }
 return false;
}
function move(direction){
 const active=document.activeElement;
 if(isSeriesAction(active)){
  const index=seriesActionIds.indexOf(active.id);
  if(direction==="right"&&index===0){leaveSeriesActions();return}
  if(direction==="left"||direction==="right"){
   const next=seriesActionIds[index+(direction==="left"?1:-1)];
   if(next)focus(by(next));
  }
  return;
 }
 if(active.matches(".home-tile")&&(direction==="left"||direction==="right")){
  focusSibling(active,direction==="left",".home-tile");
  return;
 }
 if(!resumePanel.hidden&&!document.querySelector("dialog[open]")){
  const cards=resumeItems.children,tile=active.closest(".resume-entry"),i=[...cards].indexOf(tile);
  if(i<0){
   if(direction==="down")focus(cards[0]?.querySelector(".resume-card"));
   if(direction==="left"&&active===by("resume-undo"))focus(by("resume-close"));
   if(direction==="right"&&active===by("resume-close")&&!by("resume-undo").hidden)focus(by("resume-undo"));
   return;
  }
  const removing=active.matches(".resume-remove");
  if(direction==="down"&&!removing){focus(tile.querySelector(".resume-remove"));return}
  if(direction==="up"&&removing){focus(tile.querySelector(".resume-card"));return}
  const cols=getComputedStyle(resumeItems).gridTemplateColumns.split(" ").length;
  const offset={left:1,right:-1,up:-cols,down:cols}[direction],next=i+offset;
  if(direction==="up"&&next<0){focus(by("resume-close"));return}
  if((direction==="left"||direction==="right")&&Math.floor(i/cols)!==Math.floor(next/cols))return;
  if(cards[next])focus(cards[next].querySelector(removing&&(direction==="left"||direction==="right")?".resume-remove":".resume-card"));
  return;
 }
 const liveGroups=by("live-group-options");
 if(section==="live"&&liveGroups.contains(active)){
  if(direction==="left"){focus(channels.querySelector('button[data-id]')||by("search"));return}
  if(direction==="down"||direction==="up"){
   if(focusSibling(active,direction==="down","button"))return;
  }
 }
 if(section==="live"&&direction==="right"&&(channels.contains(active)||active===tvFields.get(by("search"))?.button)){
  focus(liveGroups.querySelector('[aria-pressed=true]')||liveGroups.firstElementChild);return
 }
 if((direction==="left"||direction==="right")&&active.matches(".top nav button")){
  // The button for the current section is display:none. Continue to the next visible control.
  focusSibling(active,direction==="left","button");
  return;
 }
 if(categoryList.contains(active)&&(direction==="up"||direction==="down")){
  if(focusSibling(active,direction==="down","button"))return;
  if(direction==="up"){focus(drawerFacet==="year"?drawerYear:inGrid()?drawerLanguage:categoryQuery);return}
 }
 if(category.open&&(active===drawerLanguage||active===drawerYear)){
  if(direction==="up"){focus(categoryQuery);return}
  if(direction==="down"){focus(categoryList.querySelector('[aria-pressed="true"]')||categoryList.querySelector("button"));return}
 }
 if(category.open&&direction==="down"&&(active===categoryQuery||active===tvFields.get(categoryQuery)?.button)){
  focus(inGrid()?drawerLanguage:categoryList.querySelector("button"));return;
 }
 if(channels.contains(active)&&active.matches("button[data-id]")&&(direction==="left"||direction==="right")){
  const beside=sideNeighbor(active,direction);if(focus(beside))return;
  if(direction==="right"&&inGrid()&&!category.open){openCategory(null,active);return}
  const surface=by("video-surface");
  if(direction==="left"&&!surface.hidden){returnCard=active;focus(surface);return}
  if(direction==="left"&&enterSeriesActions(active))return;
  if(direction==="left"&&by("spot-open").getClientRects().length){returnCard=active;focus(by("spot-open"));return}
 }
 if((active===by("video-surface")||active===by("spot-open"))&&direction==="right"){
  const back=returnCard?.isConnected?returnCard:channels.querySelector('[aria-current=true]')||channels.querySelector('button[data-id]');
  if(focus(back))return;
 }
 if(active===by("video-surface")&&direction==="left"&&focus(by("wide")))return;
 if(active===by("wide")&&direction==="right"&&focus(by("video-surface")))return;

 if(active.classList.contains("channel")&&(direction==="up"||direction==="down")){
  if(inGrid()){
   const col=getComputedStyle(channels).gridTemplateColumns.split(" ").length;
   let target=active;
   for(let i=0;i<col&&target;i++){
    if(direction==="down"&&!target.nextElementSibling)appendCards(continuousItems,renderedCount+pageSize);
    target=direction==="up"?target.previousElementSibling:target.nextElementSibling;
   }
   if(focus(target))return;
   if(direction==="down"&&!by("paging").hidden){focus(by("page-next").disabled?by("page-prev"):by("page-next"));return}
  }
  if(section==="episodes"&&direction==="down"&&!active.nextElementSibling)appendCards(continuousItems,renderedCount+pageSize);
  if(!inGrid()&&focusSibling(active,direction==="down","button"))return;
 }
 const root=document.querySelector("dialog[open]")||document;
 const els=root.querySelectorAll("button:not(:disabled),input:not(:disabled),a[href]");
 const inTheater=document.body.classList.contains("theater"),channelBounds=channels.getBoundingClientRect();
 const visible=el=>el!==by("video-surface")&&!(inTheater&&el.closest(".top,.foot"))&&canFocus(el);
 if(!canFocus(active)||!(root===document||root.contains(active))){focus([...els].find(visible));return}
 const r=active.getBoundingClientRect(),ax=r.x+r.width/2,ay=r.y+r.height/2,isV=direction==="up"||direction==="down", sign=direction==="up"||direction==="left"?-1:1;
 let best=null,min=Infinity;
 for(const el of els){
  if(el===active||!visible(el))continue;
  const t=el.getBoundingClientRect(),dx=t.x+t.width/2-ax,dy=t.y+t.height/2-ay;
  if(channels.contains(el)){
   if(t.bottom<=channelBounds.top||t.top>=channelBounds.bottom)continue;
  }
  const along=sign*(isV?dy:dx),across=Math.abs(isV?dx:dy);
  if(along<=5)continue;
  const cost=along+across*2.2;
  if(cost<min){min=cost;best=el}
 }
 focus(best);
}
const dirs={ArrowLeft:"left",ArrowRight:"right",ArrowUp:"up",ArrowDown:"down",37:"left",38:"up",39:"right",40:"down"};
const seriesShortcut=()=>{if(!document.querySelector("dialog[open]"))void openLibrary("series")};
const colored=desktopMode||mobileMode?{}:{403:liveShortcut,404:()=>{if(current)by("play").click()},405:()=>{if(!panel.open)favorites()},406:seriesShortcut,ColorF0Red:liveShortcut,ColorF1Green:()=>{if(current)by("play").click()},ColorF2Yellow:()=>{if(!panel.open)favorites()},ColorF3Blue:seriesShortcut};
function canGoBack(){
 return !!libraryRequest||!!document.querySelector("dialog[open]")||document.body.classList.contains("theater")||(!by("library-layout").hidden&&!!config);
}
function restoreEpisodeSpot(){
 const origin=episodeReturn;
 if(!origin||section!=="episodes"||origin.series!==seriesItem?.id)return false;
 episodeReturn=null;playTheaterOrigin=null;
 if(document.body.classList.contains("theater"))theater(false);
 stop();
 if(by("groups").value!==origin.view.group||by("search").value!==origin.view.query||page!==origin.view.page)restoreBrowse(origin.view);
 const row=ensureCard(origin.id);
 highlighted=null;choosePreview(row?renderedItems.get(origin.id):null);
 channels.scrollTop=origin.scroll;
 focus(row||channels.querySelector("button")||by("category-toggle"));
 return true;
}
function backOne(){
 if(by("player-menu").open){by("player-menu").close();return true}
 if(previewPosition!=null){cancelTimeline();paintSeek();showHUD();return true}
 if(orderDrag){finishListMove(false);return true}
 if(endTvEdit(true))return true;
 if(!resumePanel.hidden){closeResumePage();return true}
 if(category.open){
  if(drawerFacet){closeFacetOptions();return true}
  if(drawerFromResults){categoryRestore=drawerFromResults.before;categoryTrail.delete(contextKey())}
  category.close();return true
 }
 if(closeSynopsis())return true;
 if(by("update-dialog").open){by("update-dialog").close();return true}
 if(by("design-dialog").open){by("design-dialog").close();return true}
 if(by("settings-dialog").open){by("settings-dialog").close();return true}
 if(panel.open){closeSources();return true}
 if(libraryRequest){cancelRoute();return true}
 if(leaveSeriesActions())return true;
 if(document.body.classList.contains("theater")){leaveTheater();return true}
 if(restoreEpisodeSpot())return true;
 if(inVOD()&&current&&!by("library-layout").hidden){
  const selected=renderedItems.get(itemKey(current))||highlighted;stop();highlighted=null;choosePreview(selected);
  focus([...channels.querySelectorAll("button[data-id]")].find(b=>highlighted&&b.dataset.id===itemKey(highlighted))||channels.querySelector("button")||by("home"));return true
 }
 if(!by("library-layout").hidden&&config){
  if(document.activeElement===by("video-surface")&&section==="live"){
   focus(channels.querySelector('[aria-current="true"]')||channels.querySelector("button")||by("search"));return true
  }
  const trail=categoryTrail.get(contextKey());
  if(trail&&trail.selected===by("groups").value){openCategory(trail);return true}
  if(section==="live"&&liveFilterResults&&by("groups").value){
   liveFilterResults=false;focus(by("live-group-options").querySelector('[aria-pressed="true"]'));return true
  }
 }
 if(section==="episodes"&&!by("library-layout").hidden){backToSeries();return true}
 if(!by("library-layout").hidden&&config){goHome();return true}
 return false;
}
// Standard webOS Back is a history traversal, not necessarily a key event.
let releasingGuard=false;
const backMarker="mawjaBackV1";
function syncBackGuard(){
 if(releasingGuard)return;
 try{
  if(canGoBack()&&!history.state?.[backMarker])history.pushState({[backMarker]:true},"");
  else if(!canGoBack()&&history.state?.[backMarker]){releasingGuard=true;history.back()}
 }catch{releasingGuard=false}
}
window.addEventListener("popstate",()=>{
 if(releasingGuard){releasingGuard=false;syncBackGuard();return}
 backOne();syncBackGuard();
});
const backObserver=new MutationObserver(syncBackGuard);
backObserver.observe(by("library-layout"),{attributes:true,attributeFilter:["hidden"]});
for(const dlg of document.querySelectorAll("dialog"))backObserver.observe(dlg,{attributes:true,attributeFilter:["open"]});
let categoryExitRepeat=false;
document.addEventListener("keydown",e=>{
 if(e.defaultPrevented||e.ctrlKey||e.metaKey)return;
 if(e.repeat&&(e.key==="Enter"||e.keyCode===13)&&document.activeElement?.matches(".channel[data-id],#resume-shelf button")){e.preventDefault();return}
 if(document.activeElement?.matches(".tv-text-entry")&&(e.key==="Enter"||e.key===" "||e.keyCode===13)){
  e.preventDefault();if(!e.repeat)document.activeElement.click();return;
 }
 const quiet=document.body.classList.contains("hud-quiet");
 showHUD();
 const activate=isRemoteOK(e)||e.key===" ";
 const surface=by("video-surface"),seek=by("seek"),control=document.activeElement;
 const seekDir=dirs[e.key]||dirs[e.keyCode];
 const transport=by("transport"),row=transport.querySelector(".controls"),onButton=row.contains(control);
 if(tvTimeline&&by("player-menu").open&&seekDir){
  const buttons=[...by("player-menu").querySelectorAll("button")].filter(canFocus);
  const i=buttons.indexOf(control),step=(seekDir==="up"||seekDir==="left")?-1:1;
  if(buttons.length){e.preventDefault();focus(buttons[Math.max(0,Math.min(buttons.length-1,i+step))]);return}
 }
 if(tvTimeline&&!by("seekbar").hidden&&!document.querySelector("dialog[open]")){
  if(activate&&previewPosition!=null){
   e.preventDefault();if(!e.repeat){const t=previewPosition;cancelTimeline();setPosition(t);paintSeek();showHUD()}return;
  }
  const full=document.body.classList.contains("theater");
  if(seekDir==="down"&&(control===seek||full&&(quiet||!transport.contains(control)))){
   e.preventDefault();cancelTimeline();paintSeek();
   focus(by("play"));return;
  }
  if(seekDir==="up"&&(onButton||full&&(quiet||!transport.contains(control)))){
   e.preventDefault();focus(seek);return;
  }
  if((seekDir==="left"||seekDir==="right")&&onButton){
   e.preventDefault();
   const buttons=[...row.querySelectorAll("button")].filter(canFocus).sort((a,b)=>{const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();return Math.abs(x.top-y.top)>5?x.top-y.top:x.left-y.left});
   const i=buttons.indexOf(control);
   if(i>=0)focus(buttons[Math.max(0,Math.min(buttons.length-1,i+(seekDir==="right"?1:-1)))]);
   return;
  }
  if((seekDir==="left"||seekDir==="right")&&(control===seek||quiet||control===surface||full&&!transport.contains(control))){
   e.preventDefault();stagedSeek(seekDir==="right"?1:-1,e.repeat);return;
  }
  if(activate&&onButton){e.preventDefault();if(!e.repeat)control.click();return}
  if(previewPosition!=null&&seekDir==="up"){cancelTimeline();paintSeek();return}
 }
 if(activate&&(control===surface||control===by("wide"))&&!control.hidden){e.preventDefault();if(!e.repeat)control.click();return}
 // OK toggles playback on the timeline; the native range still handles left/right seeking.
 if(activate&&control===seek&&!(quiet&&customDesignEnabled&&designOn("player"))&&!by("seekbar").hidden){
  e.preventDefault();if(!e.repeat)by("play").click();return;
 }
 if(quiet&&activate){
  e.preventDefault();
  if(customDesignEnabled&&designOn("player")&&!by("play").disabled)focus(by("play"));
  return;
 }
 const hot=colored[e.key]||colored[e.keyCode];
 if(hot){e.preventDefault();if(!e.repeat)hot();return}
 if(e.key==="Escape"||e.key==="BrowserBack"||e.keyCode===461){
  if(e.repeat){if(canGoBack())e.preventDefault();return}
  if(backOne()){e.preventDefault();syncBackGuard();return}
 }
 const dir=dirs[e.key]||dirs[e.keyCode];
 if(!dir)return;
 if(!e.repeat)categoryExitRepeat=false;
 if(dir==="left"&&e.repeat&&categoryExitRepeat){e.preventDefault();return}
 if(dir==="left"&&category.open&&editingField!==categoryQuery&&category.contains(document.activeElement)){
  e.preventDefault();categoryExitRepeat=true;
  if(document.activeElement===drawerLanguage&&!drawerYear.hidden){focus(drawerYear);return}
  if(drawerFacet){closeFacetOptions();return}
  category.close();return;
 }
 if(dir==="right"&&category.open&&document.activeElement===drawerYear){e.preventDefault();focus(drawerLanguage);return}
 if((dir==="up"||dir==="down")&&current?.kind==="live"&&section==="live"&&
    (document.body.classList.contains("theater")||document.activeElement===by("video-surface"))&&!document.querySelector("dialog[open]")){
  e.preventDefault();if(!e.repeat)zapChannel(dir==="up"?-1:1);return;
 }
 const active=document.activeElement,search=by("search"),categoryToggle=by("category-toggle"),videoSurface=by("video-surface"),spot=by("spot-open");
 if(dir==="left"&&active===tvFields.get(search)?.button&&!categoryToggle.hidden){e.preventDefault();focus(categoryToggle);return}
 if(dir==="left"&&active===search){
  const rtl=getComputedStyle(search).direction==="rtl";
  const atEdge=!search.value||(search.selectionStart===search.selectionEnd&&search.selectionEnd===(rtl?search.value.length:0));
  if(atEdge&&!categoryToggle.hidden){e.preventDefault();focus(categoryToggle);return}
 }
 if(dir==="right"&&active===categoryToggle){e.preventDefault();focus(search);return}
 const languageToggle=by("language-filter");
 if(!languageToggle.hidden&&!languageToggle.disabled&&dir==="left"&&active===categoryToggle){e.preventDefault();focus(languageToggle);return}
 if(dir==="right"&&active===languageToggle){e.preventDefault();focus(categoryToggle);return}
 if(dir==="left"&&(active===categoryToggle||active===languageToggle)){
  const target=!videoSurface.hidden?videoSurface:spot.getClientRects().length?spot:null;
  if(target){e.preventDefault();returnCard=active;focus(target);return}
 }
 if(!document.querySelector("dialog[open]")&&!by("seekbar").hidden){
  if(dir==="up"&&active.closest("#transport .controls")){e.preventDefault();focus(seek);return}
  if(dir==="down"&&active===seek){e.preventDefault();focus(by("play"));return}
 }
 if(active?.tagName==="INPUT"&&active.type!=="checkbox"&&(dir==="left"||dir==="right"))return;
 e.preventDefault();move(dir);
});
const publicRepo="BaselGhanem/Iptv";
const rawReleaseOrigin="https://raw.githubusercontent.com/"+publicRepo+"/";
const releaseVersion=/^\d{1,3}\.\d{1,3}\.\d{1,3}$/,releaseCommit=/^[a-f0-9]{40}$/,releaseHash=/^[a-f0-9]{64}$/;
const releaseScore=v=>v.split(".").reduce((sum,x)=>sum*1000+Number(x),0);
async function fetchReleaseText(url,max,ms){
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),ms);
 try{
  const res=await fetch(url,{signal:c.signal,cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",redirect:"error"});
  if(!res.ok||Number(res.headers.get("content-length"))>max*4)throw Error("Release unavailable");
  const text=await res.text();if(text.length>max)throw Error("Release too large");
  return text;
 }finally{clearTimeout(timer)}
}
function parseOffer(raw,commit=""){
 const m=JSON.parse(raw);
 if(m.schema!==1||typeof m.version!=="string"||!releaseVersion.test(m.version)||!releaseHash.test(m.sha256))throw Error("Invalid update");
 return releaseScore(m.version)>releaseScore(version)?{version:m.version,sha256:m.sha256,commit}:null;
}
async function checkFreshVersion(){
 const check="?check="+Math.random().toString(36).slice(2);
 try{
  const ref=JSON.parse(await fetchReleaseText("https://api.github.com/repos/"+publicRepo+"/git/ref/heads/main"+check,5000,3000));
  const commit=ref.ref==="refs/heads/main"&&ref.object?.type==="commit"?ref.object.sha:"";
  if(!releaseCommit.test(commit))throw Error("Invalid release reference");
  return parseOffer(await fetchReleaseText(rawReleaseOrigin+commit+"/releases/latest.json",3000,4000),commit);
 }catch{
  try{return parseOffer(await fetchReleaseText(rawReleaseOrigin+"main/releases/latest.json"+check,3000,4500))}
  catch{return MawjaUpdates.check()}
 }
}
async function applyRelease(offer){
 if(!offer.commit)return MawjaUpdates.apply(offer);
 if(!releaseCommit.test(offer.commit)||!releaseVersion.test(offer.version)||!releaseHash.test(offer.sha256)||releaseScore(offer.version)<=releaseScore(version)||!window.crypto?.subtle)throw Error("Invalid update");
 const text=await fetchReleaseText(rawReleaseOrigin+offer.commit+"/releases/ui-"+offer.version+".json",500000,12000);
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
 const hex=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("");
 const payload=JSON.parse(text);
 if(hex!==offer.sha256||payload.schema!==1||payload.version!==offer.version||typeof payload.markup!=="string"||typeof payload.styles!=="string"||typeof payload.code!=="string")throw Error("Update integrity mismatch");
 localStorage.setItem("mawja:verified-ui:v1",JSON.stringify({version:offer.version,sha256:offer.sha256,text}));
 location.reload();
}
const updatePanel=by("update-dialog"),settingsPanel=by("settings-dialog");
let currentOffer=null,updateProbe=null;
function probeUpdate(){
 if(!updateProbe){
  updateProbe=checkFreshVersion().then(offer=>{
   const button=by("updates");
   by("update-badge").hidden=!offer;
   button.setAttribute("aria-label",offer?"تحديث التطبيق، تحديث واحد متاح":"تحديث التطبيق");
   return offer;
  }).finally(()=>{updateProbe=null});
 }
 return updateProbe;
}
function refreshUpdateBadge(){
 if(window.MawjaUpdates&&!document.hidden&&by("flix-intro").hidden)void probeUpdate().catch(()=>{});
}
setInterval(refreshUpdateBadge,600000);
window.addEventListener("online",refreshUpdateBadge);
by("version").textContent=version;
by("settings").onclick=()=>{if(!settingsPanel.open)settingsPanel.showModal();showSubscription();if(!manualRefresh)by("settings-catalogs").disabled=false;focus(by("settings-account"))};
// Catalog export: use the same account-scoped catalogs as the library, without opening players.
function catalogTitlesText(movies,series){
 const order=new Intl.Collator("ar",{numeric:true,sensitivity:"base"});
 const tidy=value=>String(value??"").replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g," ").trim();
 const section=(heading,items)=>{
  const buckets=new Map();
  for(const item of items){
   const title=tidy(item?.name), group=tidy(item?.group)||"بدون تصنيف";
   if(!title)continue;
   if(!buckets.has(group))buckets.set(group,new Set());
   buckets.get(group).add(title);
  }
  const groups=[...buckets.keys()].sort(order.compare).map(group=>
   "["+group+"]\r\n"+[...buckets.get(group)].sort(order.compare).map(title=>"- "+title).join("\r\n"));
  return heading+"\r\n"+(groups.length?groups.join("\r\n\r\n"):"لا توجد عناوين");
 };
 return "\ufeffBasel Flix | قائمة الأفلام والمسلسلات\r\n\r\n"+section("الأفلام",movies)+"\r\n\r\n"+section("المسلسلات",series)+"\r\n";
}
async function downloadCatalogTitles(){
 const control=by("settings-export-titles"),note=by("catalog-export-status"),owner=config;
 if(!(mobileMode||desktopMode)||control.disabled)return;
 if(!owner){note.textContent="أضف اشتراكك أولاً.";return}
 control.disabled=true;note.textContent="جارٍ تجهيز القائمة…";
 const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),25000);
 try{
  const lists=await Promise.all(["movies","series"].map(async key=>{
   const cached=catalogues[key]??await readCatalog(owner,key);
   if(Array.isArray(cached))return cached;
   if(config!==owner||ac.signal.aborted)throw Error();
   await ensureSession();
   if(config!==owner||ac.signal.aborted)throw Error();
   const items=await loadCatalog(owner,key,null,ac.signal);
   if(config!==owner||ac.signal.aborted)throw Error();
   catalogues[key]=items;
   void writeCatalog(owner,key,items);
   return items;
  }));
  if(config!==owner){note.textContent="تغيّر الاشتراك. جرّب مرة ثانية.";return}
  if(ac.signal.aborted)throw Error();
  if(!lists.some(items=>items.some(item=>String(item?.name??"").trim()))){
   note.textContent="ما في أفلام أو مسلسلات للتنزيل.";return;
  }
  const url=URL.createObjectURL(new Blob([catalogTitlesText(...lists)],{type:"text/plain;charset=utf-8"}));
  const anchor=document.createElement("a");
  anchor.href=url;anchor.download="Basel-Flix-Titles.txt";anchor.hidden=true;
  document.body.appendChild(anchor);
  try{anchor.click()}finally{anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
  note.textContent="القائمة جاهزة. شوف التنزيلات على جهازك.";
 }catch{note.textContent=config===owner?"تعذّر تجهيز القائمة. تأكّد من الاتصال وجرّب مرة ثانية.":"تغيّر الاشتراك. جرّب مرة ثانية."}
 finally{clearTimeout(timer);control.disabled=false}
}
by("settings-catalogs").onclick=refreshCatalogs;
if(mobileMode||desktopMode){
 const control=by("settings-export-titles");
 if(control){control.hidden=false;control.onclick=downloadCatalogTitles}
}
by("settings-close").onclick=()=>settingsPanel.close();
settingsPanel.addEventListener("close",()=>{if(!panel.open&&!updatePanel.open)focus(by("settings"))});
by("settings-account").onclick=()=>{settingsFrom="settings-account";settingsPanel.close();openSources()};
by("settings-refresh").onclick=()=>{settingsFrom="settings-refresh";settingsPanel.close();by("updates").click()};
by("updates").onclick=async()=>{
 if(!updatePanel.open)updatePanel.showModal();
 focus(by("update-close"));
 const msg=by("update-status"),link=by("update-download"),apply=by("update-apply");
 msg.textContent="جارٍ فحص أحدث نسخة…";link.hidden=true;apply.hidden=true;currentOffer=null;
 try{
  if(!window.MawjaUpdates)throw Error("التحديث المباشر متاح من النسخة المثبتة.");
  currentOffer=await probeUpdate();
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
 try{await applyRelease(currentOffer)}
 catch{msg.textContent="ما قدرنا نثبّت التحديث داخل التطبيق. نسختك الحالية كما هي.";by("update-download").hidden=false;control.disabled=false}
};
by("update-close").onclick=()=>updatePanel.close();
updatePanel.addEventListener("close",()=>{if(settingsFrom==="settings-refresh"){returnToSettings(settingsFrom);return}focus(by("updates"))});
const homeCards=by("home-cards"),homeGlow=by("home-glow");
function moveHomeGlow(){
 const tile=document.activeElement;
 if(!homeCards.contains(tile)||!tile.matches(".home-tile")||by("home-screen").hidden){
  homeCards.classList.remove("has-glow","glow-ready");return;
 }
 const rect=tile.getBoundingClientRect(),root=homeCards.getBoundingClientRect();
 const offset=rect.left-root.left+(rect.width-homeGlow.offsetWidth)/2;
 homeGlow.style.transform="translate3d("+Math.round(offset)+"px,0,0)";
 if(!homeCards.classList.contains("has-glow")){
  homeCards.classList.add("has-glow");
  requestAnimationFrame(()=>{if(homeCards.classList.contains("has-glow"))homeCards.classList.add("glow-ready")});
 }
}
let glowFrame=0;
function scheduleHomeGlow(){
 if(!glowFrame)glowFrame=requestAnimationFrame(()=>{glowFrame=0;moveHomeGlow()});
}
homeCards.addEventListener("focusin",scheduleHomeGlow);
homeCards.addEventListener("focusout",scheduleHomeGlow);
window.addEventListener("resize",moveHomeGlow,{passive:true});
const bg=by("cinema-bg"),loop=by("cinema-loop"),reduce=window.matchMedia("(prefers-reduced-motion: reduce)");
let reelLoading=false,reelTried=false;
const reelURL="https://raw.githubusercontent.com/BaselGhanem/Iptv/main/releases/mawja-aurora-v1.mp4";
const reelHash="0b9b78c49cafe7379e647a9ad3b23753f895fcd7f2385815b8e64784d7ae48eb";
function homeMotion(){
 const visible=by("flix-intro").hidden&&!by("home-screen").hidden&&!document.hidden&&!document.querySelector("dialog[open]");
 bg.hidden=!visible;
 if(!visible||reduce.matches||packaged||mobileMode){if(!loop.paused)loop.pause();loop.hidden=true;return}
 if(loop.getAttribute("src")){loop.play().catch(()=>{});return}
 if(reelLoading||reelTried||!window.crypto?.subtle)return;
 reelLoading=true;reelTried=true;
 const c=new AbortController(),timeout=setTimeout(()=>c.abort(),8000);
 fetch(reelURL,{credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",signal:c.signal})
 .then(async response=>{
  if(!response.ok||Number(response.headers.get("content-length"))>600000)throw Error("reel");
  const bytes=await response.arrayBuffer();
  if(!bytes.byteLength||bytes.byteLength>600000)throw Error("reel");
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  if(Array.from(digest,n=>n.toString(16).padStart(2,"0")).join("")!==reelHash)throw Error("reel hash");
  loop.src=URL.createObjectURL(new Blob([bytes],{type:"video/mp4"}));
  if(!bg.hidden&&!reduce.matches)loop.play().catch(()=>{});
 }).catch(()=>{}).finally(()=>{clearTimeout(timeout);reelLoading=false});
}
loop.addEventListener("playing",()=>{if(!bg.hidden&&!reduce.matches)loop.hidden=false});
loop.addEventListener("error",()=>{loop.hidden=true});
const motionObserver=new MutationObserver(homeMotion);
motionObserver.observe(by("home-screen"),{attributes:true,attributeFilter:["hidden"]});
for(const dialog of document.querySelectorAll("dialog"))motionObserver.observe(dialog,{attributes:true,attributeFilter:["open"]});
document.addEventListener("visibilitychange",homeMotion);
if(reduce.addEventListener)reduce.addEventListener("change",homeMotion);
else if(reduce.addListener)reduce.addListener(homeMotion);
homeMotion();
// Display Amman wall time from the network, independent of the TV's clock and timezone database.
const onlineClock=by("internet-clock"),clockDigits=by("clock-digits"),clockPeriod=by("clock-period");
const clockSources=[
 ["https://timeapi.io/api/Time/current/zone?timeZone=Asia%2FAmman",d=>d.timeZone==="Asia/Amman"?d.dateTime:null],
 ["https://worldtime.timezone.io/api/timezone/Asia/Amman",d=>d.timezone==="Asia/Amman"?d.datetime:null]
];
let clockBase=null,clockTimer=0,clockSyncing=false;
function paintInternetClock(){
 if(!clockBase)return;
 const time=new Date(clockBase.wall+performance.now()-clockBase.at);
 const pad=n=>String(n).padStart(2,"0"),h=time.getUTCHours();
 const text=pad(h%12||12)+":"+pad(time.getUTCMinutes())+":"+pad(time.getUTCSeconds());
 const period=h<12?"AM":"PM";
 if(clockDigits.textContent!==text){
  clockDigits.textContent=text;
  onlineClock.dateTime=pad(h)+":"+text.slice(3);
 }
 if(clockPeriod.textContent!==period)clockPeriod.textContent=period;
}
async function syncInternetClock(){
 if(clockSyncing||!by("flix-intro").hidden)return;
 clockSyncing=true;clearTimeout(clockTimer);
 let success=false;
 try{
  for(const [url,readTime] of clockSources){
   const c=new AbortController(),start=performance.now(),timer=setTimeout(()=>c.abort(),5500);
   try{
    const response=await fetch(url+(url.includes("?")?"&":"?")+"_="+Math.random().toString(36).slice(2),{signal:c.signal,cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
    if(!response.ok)continue;
    const raw=readTime(await response.json()),parts=typeof raw==="string"&&/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(\.\d+)?/.exec(raw);
    if(!parts)continue;
    const wall=Date.parse(parts[1]+(parts[2]||".000").slice(0,4)+"Z"),at=performance.now();
    if(!Number.isFinite(wall))continue;
    clockBase={wall:wall+Math.min(1750,(at-start)/2),at};
    onlineClock.title="توقيت عمّان · متزامن من الإنترنت";
    paintInternetClock();success=true;break;
   }catch{}
   finally{clearTimeout(timer)}
  }
 }finally{
  if(!success)onlineClock.title=clockBase?"توقيت عمّان · من آخر مزامنة":"تعذّرت مزامنة توقيت عمّان";
  clockSyncing=false;clockTimer=setTimeout(syncInternetClock,success?600000:60000);
 }
}
setInterval(paintInternetClock,250);
window.addEventListener("online",syncInternetClock);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)void syncInternetClock()});

const intro=by("flix-intro"),introSound=by("flix-intro-sound");
const introSoundHint=by("flix-sound-hint");
let introTimer=0,introAudioURL="",introSoundBlocked=false;
function playIntroSound(retry=false){
 try{
  const asset=introSound.dataset.sound;
  if(!introSound.getAttribute("src")){
   if(asset.startsWith("wav64:")){
    const raw=atob(asset.slice(6)),buf=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)buf[i]=raw.charCodeAt(i);
    introAudioURL=URL.createObjectURL(new Blob([buf],{type:"audio/wav"}));
   }
   introSound.src=introAudioURL||asset;
   introSound.volume=.62;
  }
  const played=introSound.play();
  if(played?.then)played.then(()=>{
   introSoundBlocked=false;introSoundHint.hidden=true;
  }).catch(error=>{
   if(!intro.hidden&&error?.name==="NotAllowedError"&&!retry){
    introSoundBlocked=true;introSoundHint.hidden=false;
   }
  });
 }catch{}
}
function stopIntroSound(){
 introSound.pause();introSound.removeAttribute("src");
 if(introAudioURL){URL.revokeObjectURL(introAudioURL);introAudioURL=""}
}

function dismissIntro(){
 if(intro.hidden)return;
 intro.hidden=true;clearTimeout(introTimer);stopIntroSound();
 document.removeEventListener("keydown",handleIntroKey,true);
 requestAnimationFrame(()=>{
  homeMotion();
  setTimeout(()=>{void syncInternetClock();refreshUpdateBadge()},90);
 });
}
function handleIntroKey(e){
 if(intro.hidden||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.key==="Escape"||e.key==="BrowserBack"||e.keyCode===461){
  e.preventDefault();e.stopImmediatePropagation();
  if(!e.repeat)dismissIntro();
 }else if(dirs[e.key]||dirs[e.keyCode]||isRemoteOK(e)||e.key===" "||colored[e.key]||colored[e.keyCode]){
  e.preventDefault();e.stopImmediatePropagation();
  if(isRemoteOK(e)&&!e.repeat&&introSoundBlocked){
   introSoundBlocked=false;introSoundHint.hidden=true;
   clearTimeout(introTimer);intro.classList.add("flix-intro-audio-retry");
   introTimer=setTimeout(dismissIntro,1750);playIntroSound(true);
  }
 }
}
if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)dismissIntro();
else{
 intro.addEventListener("animationend",e=>{if(e.target===intro)dismissIntro()});
 introTimer=setTimeout(dismissIntro,3250);
 requestAnimationFrame(()=>requestAnimationFrame(()=>{if(!intro.hidden)playIntroSound()}));
 document.addEventListener("keydown",handleIntroKey,true);
}

// Visual preferences are device-local and independent of credentials, provider and playback.
const designKey="mawja:design:v1", designChoices=[
 ["hero","افتتاحية سينمائية","الرئيسية · كمل المشاهدة بمشهد عريض"],
 ["nav","شريط مختصر","تنقل ثابت بالايقونات، والاسم بيظهر عند تحديده"],
 ["focus","تحديد واضح للريموت","اطار تركواز بارز من بعيد من دون قفز البطاقات"],
 ["catalog","تصميم حسب نوع المحتوى","صفوف للقنوات ورفوف بوسترات للافلام والمسلسلات"],
 ["posters","بوسترات بدون زحمة","اسم العنوان وسنته عند تحديده، وقالب موحد عند غياب الصورة"],
 ["details","تفاصيل سينمائية","صورة عريضة وعنوان واضح وتدرج بيحافظ على قراءة النص"],
 ["player","مشغل هادي","شريط سفلي خفيف بيختفي وبيظهر مع الريموت"],
 ["palette","فحمي وتركواز","خلفيات مطفية ولمسة لون للتركيز والازرار المهمة"],
 ["type","خط من بعيد","احجام وهوامش مناسبة للمشاهدة من الكنباية"],
 ["states","تحميل وخطأ بلا زحمة","مكان العناصر بيضل ثابت، ورسالة اعادة المحاولة اصغر"]
];
function readDesign(){
 try{
  const x=JSON.parse(localStorage.getItem(designKey)||"null");
  return {classic:x?.classic!==false,options:Object.fromEntries(designChoices.map(([key])=>[key,x?.options?.[key]===true]))};
 }catch{return {classic:true,options:{}}}
}
let design=customDesignEnabled?readDesign():{classic:true,options:{}};
let heroKey="",heroArtGeneration=0;
function designOn(key){return !design.classic&&design.options[key]===true}
function renderDesignHero(force=false){
 const hero=by("design-hero"),im=by("design-hero-art");
 const on=designOn("hero");
 hero.hidden=!on;
 hero.setAttribute("data-active",on?"yes":"no");
 if(!on){heroArtGeneration++;heroKey="";setCover(im,"");return}
 const entry=Object.values(watchHistory).filter(x=>x?.item&&!x.dismissed&&(!x.finished||x.next)).sort((a,b)=>b.updated-a.updated)[0];
 by("design-hero-kicker").textContent=entry?"كمل المشاهدة":"BASEL FLIX";
 by("design-hero-title").textContent=entry?arabicTitle(entry.series?.name||entry.item.name):"ليلة سينما";
 by("design-hero-detail").textContent=entry?(entry.finished?"الحلقة التالية جاهزة":"تابع من "+stamp(Number(entry.position)||0)):"القنوات والافلام والمسلسلات بمكان واحد.";
 const button=by("design-hero-resume");
 button.hidden=!entry||!config;
 button.onclick=entry?()=>{void resumeFrom(entry)}:null;
 const target=entry&&(entry.series||entry.item),owner=config;
 const scope=target?.kind==="movie"?"movies":"series",key=target&&owner?itemKey(target):"";
 if(!force&&key===heroKey)return;
 heroKey=key;setCover(im,"");
 const generation=++heroArtGeneration;
 if(!target||!owner)return;
 const existing=catalogues[scope]?.find(x=>itemKey(x)===key);
 if(existing?.poster){setCover(im,spotInfo(existing).backdrop||existing.poster);return}
 if(owner.remember)void readCatalog(owner,scope).then(items=>{
  if(generation!==heroArtGeneration||config!==owner||!designOn("hero"))return;
  const match=Array.isArray(items)&&items.find(x=>itemKey(x)===key);
  if(match?.poster)setCover(im,spotInfo(match).backdrop||match.poster);
 }).catch(()=>{});
}
function paintDesignSynopsis(info){
 const box=by("design-synopsis-art"),im=by("design-synopsis-image");
 box.hidden=false;
 setCover(im,info?.backdrop||info?.poster||"");
}
function applyDesign(save=false){
 const html=document.documentElement, feedback=by("design-feedback");
 if(save){
  try{localStorage.setItem(designKey,JSON.stringify(design));feedback.textContent="انحفظت الاختيارات."}
  catch{feedback.textContent="التغييرات شغالة هلأ، بس الجهاز ما سمح يحفظها."}
 }
 html.dataset.flixDesign=design.classic?"classic":"custom";
 for(const [key] of designChoices)html.classList.toggle("fx-"+key,designOn(key));
 by("design-settings-btn").textContent="التصميم · "+(design.classic?"Classic":"اختياراتي");
 by("design-classic").setAttribute("aria-pressed",String(design.classic));
 by("design-custom").setAttribute("aria-pressed",String(!design.classic));
 for(const el of by("design-options").querySelectorAll("[role=switch]")){
  const on=design.options[el.dataset.option]===true;
  el.setAttribute("aria-checked",String(on));
  el.querySelector(".design-switch-word").textContent=on?"شغال":"مطفى";
 }
 renderDesignHero();sizePlaybackError();
 if(!designOn("details")){by("design-synopsis-art").hidden=true;setCover(by("design-synopsis-image"),"")}
}
function initDesign(){
 if(!customDesignEnabled)return;
 const dialog=by("design-dialog"),gear=by("design-settings-btn");
 gear.hidden=false;
 for(const [key,name,desc] of designChoices){
  const row=document.createElement("button"),copy=document.createElement("span"),title=document.createElement("strong"),note=document.createElement("small"),state=document.createElement("span");
  row.type="button";row.dataset.option=key;row.setAttribute("role","switch");row.setAttribute("aria-label",name);
  title.textContent=name;note.textContent=desc;copy.append(title,note);
  state.className="design-switch-word";state.setAttribute("aria-hidden","true");row.append(copy,state);
  row.onclick=()=>{design.options[key]=!design.options[key];design.classic=false;applyDesign(true)};
  by("design-options").append(row);
 }
 by("design-classic").onclick=()=>{design.classic=true;applyDesign(true)};
 by("design-custom").onclick=()=>{design.classic=false;applyDesign(true)};
 const close=()=>dialog.close();
 by("design-close").onclick=close;
 gear.onclick=()=>{
  by("design-feedback").textContent="";
  settingsPanel.close();
  if(!dialog.open)dialog.showModal();
  focus(by(design.classic?"design-classic":"design-custom"));
 };
 dialog.addEventListener("close",()=>{
  if(!settingsPanel.open)settingsPanel.showModal();
  focus(gear);
 });
 settingsPanel.addEventListener("close",()=>{if(dialog.open)focus(by(design.classic?"design-classic":"design-custom"))});
 applyDesign();
}

document.title="Basel Flix";initTvFields();
const remembered=read();
if(remembered?.config?.remember){
 const cfg=remembered.config;
 try{
  const allowHttp=localFile&&!!cfg.allowHttp;
  if(remembered.format==="ts"||remembered.format==="m3u8")format=remembered.format;
  subscriptionKnown=remembered.subscriptionKnown===true;
  const expires=Number(remembered.subscriptionExpires);
  subscriptionExpires=Number.isFinite(expires)&&expires>=Date.UTC(2000,0,1)&&expires<=Date.UTC(2100,0,1)?expires:0;
  config={...cfg,allowHttp,server:api.serverURL(cfg.server,allowHttp).href};base=config.server;
  by("profile").value=cfg.name||"";by("username").value=cfg.user||"";by("server").value=cfg.server||"";
  by("remember").checked=true;by("allow-http").checked=allowHttp;
  fav=new Set(Array.isArray(remembered.favorites)?remembered.favorites.map(oldKey):[]);
  lastLive=remembered.last?oldKey(remembered.last):null;loadWatchHistory();
 }catch{config=null}
}
renderAccountState();initDesign();goHome();
syncBackGuard();
window.MawjaAppReady=true;
})();
