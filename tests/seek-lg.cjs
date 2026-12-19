const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const media=readFileSync(process.env.FLIX_FIXTURE);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 try {
 const page=await browser.newPage({viewport:{width:1280,height:720}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const headers={'access-control-allow-origin':'*'};
const poster=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X9dUAAAAASUVORK5CYII=','base64');
 await page.route('http{,s}://**/*',async r=>{
   const u=new URL(r.request().url());if(u.hostname==='raw.githubusercontent.com'&&process.env.FLIX_RELEASES){
     const name=u.pathname.split('/').at(-1);
     if(name==='latest.json'||name==='ui-1.4.42.json')return r.fulfill({body:readFileSync(process.env.FLIX_RELEASES+'/'+name),contentType:'application/json',headers:{'access-control-allow-origin':'*'}});
   }
   if(u.hostname!=='tv.test')return r.abort();
   if(u.pathname==='/parent.png')return r.fulfill({headers,body:poster,contentType:'image/png'});
   if(u.pathname==='/broken.png')return r.fulfill({status:404,headers});
   if(u.pathname.endsWith('.webm')) {
     const m=(r.request().headers().range||'').match(/^bytes=(\d+)-(\d*)$/);
     const start=m?+m[1]:0,end=m&&m[2]?Math.min(+m[2],media.length-1):media.length-1;
     return r.fulfill({status:m?206:200,body:media.subarray(start,end+1),contentType:'video/webm',headers:{...headers,'accept-ranges':'bytes',...(m?{'content-range':`bytes ${start}-${end}/${media.length}`}:{})}});
   }
   const action=u.searchParams.get('action'), json={
     get_series_categories:[{category_id:19,category_name:'اختبار'}],
     get_series:[{series_id:42,name:'Fixture Show',category_id:19}],
     get_series_info:{info:{plot:'Fixture synopsis',cover:'https://tv.test/parent.png'},episodes:{1:[
       {id:50,episode_num:1,title:'Episode A',container_extension:'webm',info:{movie_image:'https://tv.test/broken.png',intro:{start_seconds:0,end_seconds:23}}},
       {id:51,episode_num:2,title:'Episode B',container_extension:'webm',info:{intro:{start_seconds:28,end_seconds:2}}}
     ]}},
     get_vod_categories:[{category_id:19,category_name:'اختبار'}],
     get_vod_streams:[{stream_id:43,name:'Fixture Movie',category_id:19,container_extension:'webm'}],
     get_vod_info:{info:{plot:'Fixture synopsis'}},
     get_live_categories:[],get_live_streams:[]
   }[action]??{user_info:{auth:1,status:'Active',allowed_output_formats:['m3u8']}};
   return r.fulfill({json,headers});
 });
 await page.addInitScript(()=>{if(location.protocol==='file:')localStorage.setItem('mawja:account:v1',JSON.stringify({config:{remember:true,server:'https://tv.test/',user:'fixture',pass:'fixture'}}));});
 const $=id=>page.locator('#'+id);
 const time=()=>$('video').evaluate(v=>v.currentTime);
 await page.goto(pathToFileURL(process.env.FLIX_APP).href);
 await page.waitForFunction(()=>window.MawjaAppReady===true);
 await $('flix-intro').waitFor({state:'hidden'});
 if(process.env.FLIX_RELEASES){
  assert.equal(await page.evaluate(()=>window.MawjaUpdates.version),'1.4.41');
  await $('updates').click();await $('update-apply').click();
  await page.waitForFunction(()=>window.MawjaAppReady===true&&window.MawjaUpdates?.version==='1.4.42');
  await $('flix-intro').waitFor({state:'hidden'});
 }
 await page.locator('.tile-series').click();
 await $('spot-open').click();
 await page.locator('#channels .channel').first().waitFor();
 await $('spot-img').waitFor();
 assert.ok((await $('spot-img').getAttribute('src')).startsWith('data:image/png;'));
 await $('spot-open').click();
 await $('seekbar').waitFor();
 assert.equal(await $('length').textContent(),'3:00');
 assert.equal(await $('episode-prev').isVisible(),false);
 assert.equal(await $('episode-next').isVisible(),true);
 assert.equal(await $('skip-intro').isVisible(),true);
 assert.equal(await $('playback-tracks').isVisible(),false);
 await $('skip-intro').click();await page.waitForFunction(()=>document.getElementById('video').currentTime>=23);
 const skipTime=await time();assert.ok(skipTime<26);
 await $('seek').focus();const before=await time();
 await page.keyboard.press('ArrowRight');
 await $('seek-preview').waitFor();assert.ok((await time())<before+2);
 await page.keyboard.press('Enter');await $('seek-preview').waitFor({state:'hidden'});
 await page.waitForFunction(a=>document.getElementById('video').currentTime>=a+9.5,before);
 await page.keyboard.press('ArrowLeft');await $('seek-preview').waitFor();
 await page.keyboard.press('Escape');await $('seek-preview').waitFor({state:'hidden'});
 await $('seek').focus();await page.keyboard.down('ArrowRight');
 for(let i=0;i<8;i++)await page.keyboard.down('ArrowRight');
 await page.keyboard.up('ArrowRight');
 assert.equal(await $('seek-preview').textContent(),'3:00 · OK');
 await page.keyboard.press('Escape');
 assert.equal(await $('playback-options').count(),0);
 // Down moves from the timeline to play; physical left/right moves across actual visible icons.
 const cursor=()=>page.evaluate(()=>document.activeElement.id);
 await $('seek').focus();await page.keyboard.press('ArrowDown');assert.equal(await cursor(),'play');
 await page.keyboard.press('ArrowLeft');assert.equal(await cursor(),'episode-next');
 await page.keyboard.press('ArrowRight');assert.equal(await cursor(),'play');
 await page.keyboard.press('ArrowUp');assert.equal(await cursor(),'seek');
 await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowLeft');
 await page.keyboard.press('ArrowLeft');
 while((await cursor())!=='restart') {const last=await cursor();await page.keyboard.press('ArrowLeft');assert.notEqual(await cursor(),last);}
 await page.keyboard.press('Enter');
 await $('seekbar').waitFor();
 await page.waitForFunction(()=>document.getElementById('video').readyState>=2&&document.getElementById('video').currentTime<3);
 await $('video').evaluate(v=>{v.addTextTrack('subtitles','العربية','ar')});
 await $('playback-tracks').waitFor();
 await $('playback-tracks').click();await $('player-menu-items').getByRole('button',{name:'الترجمة · العربية'}).click();
 assert.equal(await $('video').evaluate(v=>v.textTracks[0].mode),'showing');
 await $('episode-next').click();await $('episode-prev').waitFor();
 assert.equal(await $('episode-next').isVisible(),false);
 assert.equal(await $('skip-intro').isVisible(),false);
 await $('wide').click();
 await page.waitForFunction(()=>document.body.classList.contains("theater"));
 await page.keyboard.press('ArrowRight');
 await $('seek-preview').waitFor();
 await page.keyboard.press('ArrowDown');assert.equal(await cursor(),'play');
 const seen=new Set(['play']);
 for(let i=0;i<6;i++){await page.keyboard.press('ArrowLeft');seen.add(await cursor())}
 assert.ok(seen.has('episode-prev')&&seen.has('restart')&&seen.has('star')&&seen.has('playback-tracks'));
 await page.keyboard.press('ArrowRight');assert.notEqual(await cursor(),'star');
 await page.keyboard.press('ArrowUp');assert.equal(await cursor(),'seek');
 await page.keyboard.press('ArrowLeft');await $('seek-preview').waitFor();
 if(process.env.FLIX_CAPTURE)await page.screenshot({path:process.env.FLIX_CAPTURE});
 await page.waitForFunction(()=>document.body.classList.contains("hud-quiet"));
 assert.equal(await $('seek-preview').isVisible(),false);
 await page.keyboard.press('ArrowLeft');await $('seek-preview').waitFor();
 await page.keyboard.press('Enter');await $('seek-preview').waitFor({state:'hidden'});
 assert.deepEqual(errors,[]);
 console.log('PASS LG fixture: remote-only toolbar navigation and direct restart, seek preview/commit/cancel, 10s + accelerates, times, episode boundaries, opt-in subtitle, restart, provider-timestamp intro and invalid intro hidden.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
