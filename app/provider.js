(() => {
"use strict";
function serverURL(value,allowHttp){
 let url;try{url=new URL(String(value).trim())}catch{throw Error("اكتب رابط السيرفر كامل مع https:// والبورت إذا موجود.")}
 if(url.username||url.password||url.search||url.hash)throw Error("حط عنوان السيرفر لحاله، وبيانات الدخول بالخانات المنفصلة.");
 if(url.protocol!=="https:"&&!(url.protocol==="http:"&&allowHttp))throw Error("السيرفر لازم يكون HTTPS. إذا المزوّد أعطاك رابط HTTP فقط، اطلب منه عنوان HTTPS متوافق مع المتصفح.");
 url.pathname=url.pathname.replace(/\/(?:player_api\.php|get\.php)$/i,"").replace(/\/+$/,"")+"/";
 return url;
}
function endpoint(base,user,pass,action,params={}){
 const url=new URL("player_api.php",base);url.searchParams.set("username",user);url.searchParams.set("password",pass);
 if(action)url.searchParams.set("action",action);
 for(const [key,value] of Object.entries(params))url.searchParams.set(key,value);
 return url.href;
}
function streamURL(base,user,pass,id,format,kind="live"){
 if(!/^\d{1,20}$/.test(String(id)))throw Error("العنصر ما إله معرف بث مدعوم.");
 const folder={live:"live",movie:"movie",episode:"series"}[kind];
 if(!folder||!["mp4","mkv","ts","m3u8","webm","mov","avi","m4v","mpg","mpeg"].includes(format))throw Error("صيغة الفيديو غير مدعومة.");
 return new URL(folder+"/"+[user,pass,String(id)].map(encodeURIComponent).join("/")+"."+format,base).href;
}
async function readJSON(url,signal){
 let res;
 try{res=await fetch(url,{signal,credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",cache:"no-store"})}
 catch(e){if(e.name==="AbortError")throw e;throw Error("ما قدرنا نتصل بالسيرفر. شيّك العنوان والنت، أو اسأل المزوّد إذا بيسمح باتصال تطبيقات webOS عبر CORS.")}
 if(res.status===401||res.status===403)throw Error("المزوّد رفض الدخول. تأكد من الاسم وكلمة السر.");
 if(!res.ok)throw Error("خادم المزوّد ما رجّع نتيجة. تأكد من الرابط والبورت.");
 try{return await res.json()}catch{throw Error("السيرفر ما ردّ بتنسيق اشتراك مدعوم. تأكد إنه يدعم Xtream Codes.")}
}
function providerTimestamp(value){
 const text=String(value??"").trim();
 if(!text||text==="0")return 0;
 const parsed=/^\d{9,13}$/.test(text)?Number(text)*(text.length<=10?1000:1):
  /^\d{4}-\d{2}-\d{2}T.{5,}(?:Z|[+-]\d{2}:?\d{2})$/i.test(text)?Date.parse(text):NaN;
 return Number.isFinite(parsed)&&parsed>=Date.UTC(2000,0,1)&&parsed<=Date.UTC(2100,0,1)?parsed:0;
}
async function authenticate(config,signal){
 const base=serverURL(config.server,config.allowHttp), {user,pass}=config;
 const account=await readJSON(endpoint(base,user,pass),signal);
 const info=account?.user_info;
 if(Number(info?.auth)!==1)throw Error("اسم المستخدم أو كلمة السر مش مقبولين عند المزوّد.");
 if(info.status&&String(info.status).toLowerCase()!=="active")throw Error("المزوّد رجّع إن الاشتراك مش فعّال.");
 const formats=Array.isArray(info.allowed_output_formats)?info.allowed_output_formats.map(f=>String(f).toLowerCase()):[];
 const format=formats.includes("m3u8")||!formats.length?"m3u8":formats.includes("ts")?"ts":null;
 return {base:base.href,format,expiresAt:providerTimestamp(info.exp_date??info.expires_at??info.expiration_date),providerNow:providerTimestamp(account.server_info?.timestamp_now)};
}
async function live(config,signal){
 const base=serverURL(config.server,config.allowHttp),{user,pass}=config;
 const [streams,categories]=await Promise.all([
  readJSON(endpoint(base,user,pass,"get_live_streams"),signal),
  readJSON(endpoint(base,user,pass,"get_live_categories"),signal).catch(()=>[])
 ]);
 if(!Array.isArray(streams))throw Error("السيرفر ما رجّع قائمة قنوات مباشرة.");
 const groupNames=new Map((Array.isArray(categories)?categories:[]).map(c=>[String(c.category_id),String(c.category_name||"").slice(0,65)]));
 const seen=new Set(),items=[];
 for(const item of streams){
  const id=String(item?.stream_id??"");
  if(!/^\d{1,20}$/.test(id)||seen.has(id))continue;
  seen.add(id);
  const group=groupNames.get(String(item.category_id))||"بدون تصنيف";
  const logos=[...new Set([item.stream_icon,item.streamIcon,item.logo,item.logo_url,item.logoUrl,item.channel_logo,item.tv_logo,item.icon,item.thumbnail,item.thumbnail_url,item.image,item.epg_logo].map(v=>artwork(v,base,config.allowHttp)).filter(Boolean))].slice(0,5);
  const logoNames=[...new Set([item.original_name,item.originalName,item.name_original,item.original_title,item.english_name,item.name_en,item.title_en,item.channel_name_en,item.epg_channel_id,item["tvg-id"],item.tvg_id,item.tvgId,item["tvg-name"],item.tvg_name,item.epg_name,item.channel_name,item.title]
   .map(v=>tidy(v,130)).filter(v=>v&&/[a-z\u0621-\u064a]/i.test(v)&&!/:\/\/|[@?=]/.test(v)))].slice(0,12);
  items.push({id,kind:"live",name:String(item.name||"قناة "+(items.length+1)).slice(0,130),group,language:mediaLanguage(item),region:mediaRegion(item),poster:logos[0]||"",logos,logoNames});
  if(items.length>=15000)break;
 }
 return items;
}
const idOf=v=>/^\d{1,20}$/.test(String(v))?String(v):null;
const tidy=(v,max)=>(typeof v==="string"||typeof v==="number")&&!/^(?:n\/?a|null|undefined)$/i.test(String(v).trim())?String(v).trim().slice(0,max):"";
function mediaLanguage(x){
 const fields=[x.audio_language,x.audio_languages,x.language,x.languages,x.original_language,x.lang];
 return fields.flatMap(v=>Array.isArray(v)?v:[v]).map(v=>tidy(v,38)).filter(Boolean).join(" ").slice(0,160);
}
function mediaRegion(x){return tidy(x.country||x.country_code||x.region||x.production_country,70)}
function artwork(v,base,allowHttp){
 if(typeof v!=="string"||!v.trim())return "";
 v=v.trim();
 if(v.length<=160000&&/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/i.test(v))return v;
 if(v.length>1700)return "";
 if(/^www\.[a-z0-9.-]+\.[a-z]{2,}(?:\/|$)/i.test(v))v="https://"+v;
 try{const u=new URL(v,base);return (!u.username&&!u.password&&(u.protocol==="https:"||(allowHttp&&u.protocol==="http:")))?u.href:""}catch{return ""}
}
function releaseYear(x){
 const fields=[x.year,x.release_year,x.releaseYear,x.releaseDate,x.release_date,x.releasedate,x.first_air_date];
 for(const field of fields){
  const text=tidy(field,35).replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c<="٩"?0x660:0x6f0)));
  const match=text.match(/\b(?:18|19|20|21)\d{2}\b/);
  if(match)return match[0];
 }
 return "";
}
function presentation(x,base,allowHttp){
 const back=Array.isArray(x.backdrop_path)?x.backdrop_path[0]:x.backdrop_path;
 return {poster:[x.cover,x.stream_icon,x.movie_image,x.cover_big].map(v=>artwork(v,base,allowHttp)).find(Boolean)||"",backdrop:artwork(back,base,allowHttp),
  plot:tidy(x.plot||x.description||x.overview,24000),year:releaseYear(x),
  genre:tidy(x.genre,85),rating:tidy(x.rating_5based?"★ "+x.rating_5based+" / 5":x.rating&&x.rating!=="0"?"★ "+x.rating+" / 10":"",27),duration:tidy(x.duration,32),director:tidy(x.director,100),cast:tidy(x.cast||x.actors,420)};
}
async function details(config,item,signal){
 const base=serverURL(config.server,config.allowHttp),movie=item.kind==="movie";
 if((!movie&&item.kind!=="series")||!idOf(item.id))return {};
 const data=await readJSON(endpoint(base,config.user,config.pass,movie?"get_vod_info":"get_series_info",movie?{vod_id:item.id}:{series_id:item.id}),signal);
 return presentation(data?.info||{},base,config.allowHttp);
}
const extension=v=>String(v||"mp4").toLowerCase().replace(/^\./,"");
function addedAt(item){
 for(const field of ["added","date_added","added_at","created_at","created","last_modified"]){
  const v=item[field];if(v==null||v==="")continue;
  const s=String(v).trim();
  const t=/^\d{9,13}$/.test(s)?Number(s)*(s.length<=10?1000:1):/^\d{4}-\d{2}-\d{2}/.test(s)?Date.parse(s):NaN;
  if(Number.isFinite(t)&&t>0)return t;
 }
 return 0;
}
async function library(config,section,signal){
 const base=serverURL(config.server,config.allowHttp),{user,pass}=config;
 if(section!=="movies"&&section!=="series")throw Error("قسم غير معروف.");
 const movies=section==="movies",prefix=movies?"get_vod_":"get_series_";
 const [items,categories]=await Promise.all([
  readJSON(endpoint(base,user,pass,movies?"get_vod_streams":"get_series"),signal),
  readJSON(endpoint(base,user,pass,prefix+"categories"),signal).catch(()=>[])
 ]);
 if(!Array.isArray(items))throw Error("المزوّد ما أرسل قائمة مدعومة لهذا القسم.");
 const names=new Map((Array.isArray(categories)?categories:[]).map(x=>[String(x?.category_id),String(x?.category_name||"").slice(0,65)]));
 const out=[],seen=new Set();
 for(const x of items){
  const id=idOf(movies?x?.stream_id:x?.series_id);
  if(!id||seen.has(id))continue;seen.add(id);
  out.push({id,kind:movies?"movie":"series",addedAt:addedAt(x),ext:movies?extension(x.container_extension):"",name:String(x.name||x.title||"عنوان "+id).slice(0,130),group:names.get(String(x.category_id))||"بدون تصنيف",language:mediaLanguage(x),originalLanguage:tidy(x.original_language||x.originalLanguage||x.original_language_code,38),region:mediaRegion(x),...presentation(x,base,config.allowHttp)});
  if(out.length>=100000)break;
 }
 return out;
}
// Intro offsets are accepted only when explicitly labelled in seconds by the provider.
function introBounds(x){
 const segment=x?.intro??x?.info?.intro;
 const start=segment?.start_seconds??x?.intro_start_seconds??x?.info?.intro_start_seconds;
 const end=segment?.end_seconds??x?.intro_end_seconds??x?.info?.intro_end_seconds;
 if(start==null||end==null||!/^(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(String(start))||!/^(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(String(end)))return null;
 const a=Number(start),b=Number(end);
 return Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>a?{start:a,end:b}:null;
}
async function episodes(config,series,signal){
 const base=serverURL(config.server,config.allowHttp),{user,pass}=config;
 if(!idOf(series.id))throw Error("رقم المسلسل غير مدعوم.");
 const info=await readJSON(endpoint(base,user,pass,"get_series_info",{series_id:series.id}),signal);
 const seriesArt=presentation(info?.info||{},base,config.allowHttp);
 const rows=info?.episodes;
 const parts=Array.isArray(rows)?[["",rows]]:rows&&typeof rows==="object"?Object.entries(rows):[];
 const out=[],seen=new Set();
 for(const [season,list] of parts){
  if(!Array.isArray(list))continue;
  for(const x of list){
   const id=idOf(x?.id??x?.stream_id);
   if(!id||seen.has(id))continue;seen.add(id);
   const s=Math.max(0,Number(x.season??season)||0),n=Math.max(0,Number(x.episode_num)||0);
   out.push({id,kind:"episode",ext:extension(x.container_extension),name:String(x.title||("الحلقة "+(n||out.length+1))).slice(0,130),group:s?"الموسم "+s:"الحلقات",season:s,episode:n,intro:introBounds(x),seriesPoster:seriesArt.poster,seriesBackdrop:seriesArt.backdrop,...presentation(x.info||{},base,config.allowHttp)});
   if(out.length>=4000)break;
  }
  if(out.length>=4000)break;
 }
 return out.sort((a,b)=>a.season-b.season||a.episode-b.episode);
}
// This lookup deals only with title, release year and type. No subscription fields are passed in.
const publicIntroSeeds=[
 {title:"جزيرة الضباب",year:"2026",kind:"series",plot:"تنطلق مجموعة من الباحثين في مهمة إلى جزيرة غامضة. ومع حلول الليل، تتحول محاولة فهم ما يجري فيها إلى صراع من أجل النجاة.",sourceName:"STARZPLAY",sourceURL:"https://starzplay.com/ar/movies/jazeerat-aldabab-fog-island/828384808243",sourceLang:"ar"},
 {title:"مطبخ المدينة",year:"2026",kind:"series",plot:"يعمل طاه دمشقي ليعيل أبناءه الأربعة. وحين تختفي إحدى بناته، يختبر البحث عنها قدرة العائلة على التماسك أمام ما ينكشف لها.",sourceName:"MBC شاهد",sourceURL:"https://shahid.mbc.net/ar/series/مطبخ-المدينة/series-49923680521069",sourceLang:"ar"}
];
const publicTypeSeries=/(?:\b(?:television|tv|web) (?:series|serial|show)\b|مسلسل|سلسلة (?:تلفزيونية|درامية|رسوم متحركة)|برنامج تلفزيوني)/i;
const publicTypeFilm=/(?:\b(?:films?|motion picture|movies?)\b|[أا]فلام|فيلم|فلم|فيلما)/i;
const publicInvalidType=/(?:\b(?:video game|soundtrack|album|novel|disambiguation|comic book)\b|توضيح|لعبة فيديو|رواية|ألبوم)/i;
function synopsisDigits(value){
 return String(value||"").normalize("NFKC").replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c<="٩"?0x660:0x6f0)));
}
const synopsisYearPattern=/\b(?:18|19|20|21)\d{2}\b/;
function publicLookupTitle(value){
 const raw=synopsisDigits(value).trim();
 if(!raw||raw.length>160||/:\/\/|www\.|[<>{}=@]|[\u0000-\u001f]/i.test(raw))return "";
 return raw.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,"")
  .replace(/^\[?(?:AR|ARA|EN|ENG|TR|TUR|FR|ES|KOR|ARABIC|ENGLISH)\]?\s*[:|]\s*/i,"")
  .replace(/\s*\[?(?:\b(?:4K|UHD|FHD|HD|1080P|720P|WEB[- ]?DL|HEVC)\b)\]?\s*$/i,"")
  .replace(/\s*\(\s*(?:18|19|20|21)\d{2}\s*\)\s*$/,"").replace(/\s+/g," ").trim();
}
function publicTitleKey(value){
 return synopsisDigits(value).toLowerCase().replace(/[\u064b-\u065f\u0640]/g,"").replace(/[أإآٱ]/g,"ا").replace(/ى/g,"ي")
  .replace(/[^\p{L}\p{N}]+/gu," ").trim();
}
function publicWikiPage(page,language,aliases,kind,year,redirects){
 if(!Number.isInteger(page?.pageid)||page.ns!==0||Object.prototype.hasOwnProperty.call(page.pageprops||{},"disambiguation"))return null;
 const title=String(page.title||""),description=String(page.description||"");
 const extract=String(page.extract||"").trim();
 if(extract.length<35)return null;
 const qualifier=title.match(/\(([^()]*)\)$/)?.[1]||"";
 const base=qualifier&&(publicTypeSeries.test(qualifier)||publicTypeFilm.test(qualifier)||synopsisYearPattern.test(qualifier))?title.slice(0,title.lastIndexOf("(")):title;
 const titleHit=aliases.has(publicTitleKey(title))||aliases.has(publicTitleKey(base));
 const redirected=redirects.some(r=>r.to===title&&aliases.has(publicTitleKey(r.from)));
 if(!titleHit&&!redirected)return null;
 if(publicInvalidType.test(qualifier)||publicInvalidType.test(description)&&!publicTypeFilm.test(description)&&!publicTypeSeries.test(description))return null;
 const primary=(qualifier+" "+description).trim();
 const intro=extract.split(/\n\s*\n/)[0].slice(0,250);
 const typeOf=text=>{
  const a=text.search(publicTypeSeries),b=text.search(publicTypeFilm);
  return a>=0&&(b<0||a<=b)?"series":b>=0?"movie":"";
 };
 if((typeOf(primary)||typeOf(intro))!==kind)return null;
 const declared=synopsisDigits(qualifier+" "+description).match(synopsisYearPattern)?.[0]
  ||synopsisDigits(intro.slice(0,180)).match(synopsisYearPattern)?.[0]||"";
 if(year&&declared!==year)return null;
 const text=extract.length>520?extract.slice(0,520).replace(/\s+\S*$/,"").trim()+"…":extract;
 return {id:page.pageid,matchYear:declared,plot:text,sourceName:language==="ar"?"ويكيبيديا العربية":"ويكيبيديا الإنجليزية",
  sourceURL:"https://"+language+".wikipedia.org/?curid="+page.pageid,sourceLang:language,sourceLicense:true};
}
async function wikiIntro(language,params,signal){
 const endpoint=new URL("https://"+language+".wikipedia.org/w/api.php");
 for(const [k,v] of Object.entries({action:"query",format:"json",formatversion:"2",origin:"*",prop:"extracts|description|pageprops",exintro:"1",explaintext:"1",exlimit:"max",exchars:"520",...params}))endpoint.searchParams.set(k,v);
 const c=new AbortController(),relay=()=>c.abort(),timer=setTimeout(relay,2200);
 if(signal?.aborted)relay();else signal?.addEventListener("abort",relay,{once:true});
 try{
  const response=await fetch(endpoint.href,{signal:c.signal,credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",cache:"default"});
  if(!response.ok||Number(response.headers.get("content-length"))>150000)return null;
  const raw=await response.text();
  if(raw.length>150000)return null;
  const data=JSON.parse(raw);
  return !data.error&&Array.isArray(data.query?.pages)?data.query:null;
 }catch{return null}
 finally{clearTimeout(timer);signal?.removeEventListener("abort",relay)}
}
async function lookupPublicSynopsis({title,alternate,year,kind},signal){
 if(kind!=="movie"&&kind!=="series")return null;
 const raw=synopsisDigits(title);
 const tagged=raw.match(/[(\[]\s*((?:18|19|20|21)\d{2})\s*[)\]]/)?.[1]||"";
 const release=synopsisDigits(year).match(synopsisYearPattern)?.[0]||tagged;
 const titles=[...new Set([title,alternate].map(publicLookupTitle).filter(Boolean))].slice(0,2);
 if(!titles.length||signal?.aborted)return null;
 const keys=new Set(titles.map(publicTitleKey));
 const direct=publicIntroSeeds.find(item=>kind===item.kind&&release===item.year&&keys.has(publicTitleKey(item.title)));
 if(direct)return direct;
 const arabic=titles.find(x=>/[\u0621-\u064a]/.test(x));
 for(const language of ["ar","en"]){
  if(signal?.aborted)break;
  const preferred=(language==="ar"?arabic:titles.find(t=>/[a-z]/i.test(t)))||titles[0];
  const wikiTitles=[...new Set([preferred,...titles])].join("|");
  const exact=await wikiIntro(language,{titles:wikiTitles,redirects:"1"},signal);
  if(signal?.aborted)break;
  const match=page=>publicWikiPage(page,language,keys,kind,release,exact?.redirects||[]);
  const directMatches=(exact?.pages||[]).map(match).filter(Boolean);
  if(release&&directMatches.length===1)return directMatches[0];
  const searched=await wikiIntro(language,{generator:"search",gsrnamespace:"0",gsrlimit:"8",gsrsearch:'intitle:"'+preferred.replace(/["|]/g,"")+'"'},signal);
  if(signal?.aborted)break;
  if(!searched&&!release)continue;
  const matches=new Map([...directMatches,...(searched?.pages||[]).map(match).filter(Boolean)].map(x=>[x.id,x]));
  if(matches.size===1)return [...matches.values()][0];
  if(matches.size>1)return null;
 }
 return null;
}

window.MawjaProvider={serverURL,streamURL,authenticate,live,library,episodes,details,lookupPublicSynopsis};
})();
