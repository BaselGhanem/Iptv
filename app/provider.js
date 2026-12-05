(() => {
"use strict";
function serverURL(value,allowHttp){
 let url;try{url=new URL(String(value).trim())}catch{throw Error("اكتب رابط السيرفر كامل مع https:// والبورت إذا موجود.")}
 if(url.username||url.password||url.search||url.hash)throw Error("حط عنوان السيرفر لحاله، وبيانات الدخول بالخانات المنفصلة.");
 if(url.protocol!=="https:"&&!(url.protocol==="http:"&&allowHttp))throw Error("السيرفر لازم يكون HTTPS. لتلفزيونك فقط، في خيار HTTP غير المشفّر إذا المزوّد ما بدعم HTTPS.");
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
async function connect(config,signal){
 const base=serverURL(config.server,config.allowHttp), {user,pass}=config;
 const account=await readJSON(endpoint(base,user,pass),signal);
 const info=account?.user_info;
 if(Number(info?.auth)!==1)throw Error("اسم المستخدم أو كلمة السر مش مقبولين عند المزوّد.");
 if(info.status&&String(info.status).toLowerCase()!=="active")throw Error("المزوّد رجّع إن الاشتراك مش فعّال.");
 const formats=Array.isArray(info.allowed_output_formats)?info.allowed_output_formats.map(f=>String(f).toLowerCase()):[];
 const format=formats.includes("m3u8")||!formats.length?"m3u8":formats.includes("ts")?"ts":null;
 if(!format)throw Error("المزوّد ما يدعم صيغة HLS أو MPEG-TS لهذا الاشتراك.");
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
  items.push({id,kind:"live",name:String(item.name||"قناة "+(items.length+1)).slice(0,130),group});
  if(items.length>=15000)break;
 }
 return {base:base.href,format,items};
}
const idOf=v=>/^\d{1,20}$/.test(String(v))?String(v):null;
const extension=v=>String(v||"mp4").toLowerCase().replace(/^\./,"");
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
  out.push({id,kind:movies?"movie":"series",ext:movies?extension(x.container_extension):"",name:String(x.name||x.title||"عنوان "+id).slice(0,130),group:names.get(String(x.category_id))||"بدون تصنيف"});
  if(out.length>=15000)break;
 }
 return out;
}
async function episodes(config,series,signal){
 const base=serverURL(config.server,config.allowHttp),{user,pass}=config;
 if(!idOf(series.id))throw Error("رقم المسلسل غير مدعوم.");
 const info=await readJSON(endpoint(base,user,pass,"get_series_info",{series_id:series.id}),signal);
 const rows=info?.episodes;
 const parts=Array.isArray(rows)?[["",rows]]:rows&&typeof rows==="object"?Object.entries(rows):[];
 const out=[],seen=new Set();
 for(const [season,list] of parts){
  if(!Array.isArray(list))continue;
  for(const x of list){
   const id=idOf(x?.id??x?.stream_id);
   if(!id||seen.has(id))continue;seen.add(id);
   const s=Math.max(0,Number(x.season??season)||0),n=Math.max(0,Number(x.episode_num)||0);
   out.push({id,kind:"episode",ext:extension(x.container_extension),name:String(x.title||("الحلقة "+(n||out.length+1))).slice(0,130),group:s?"الموسم "+s:"الحلقات",season:s,episode:n});
   if(out.length>=4000)break;
  }
  if(out.length>=4000)break;
 }
 return out.sort((a,b)=>a.season-b.season||a.episode-b.episode);
}
window.MawjaProvider={serverURL,streamURL,connect,library,episodes};
})();
