const assert=require('node:assert/strict'),{chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const keys=['hero','nav','focus','catalog','posters','details','player','palette','type','states'];
const key='mawja:design:v1';
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('http{,s}://**/*', async r=>{
   const u=new URL(r.request().url());if(u.hostname!=='tv.test')return r.abort();
   const action=u.searchParams.get('action');
   const isMovie=action==='get_vod_streams';
   const json=action==='get_live_categories'||action==='get_vod_categories'||action==='get_series_categories'?[{category_id:1,category_name:'تصنيف'}]:
    action==='get_live_streams'?[{stream_id:17,name:'Fixture Live',category_id:1}]:
    action==='get_series'?[{series_id:19,name:'Fixture Show',category_id:1,year:'2025'}]:
    isMovie?[{stream_id:18,name:'Fixture Movie (2024)',category_id:1,container_extension:'mp4',year:'2024'}]:
    action==='get_vod_info'?{info:{plot:'Sample synopsis'},movie_data:{}}:
    {user_info:{auth:1,status:'Active',allowed_output_formats:['m3u8']}};
   if(/\.(mp4|m3u8)$/.test(u.pathname))return r.abort();
   await r.fulfill({json,headers:{'access-control-allow-origin':'*'}});
 });
 await page.addInitScript(()=>{if(location.protocol==='file:'&&!localStorage.getItem('mawja:account:v1'))localStorage.setItem('mawja:account:v1',JSON.stringify({config:{remember:true,server:'https://tv.test/',user:'fixture',pass:'fixture'}}));});
 const $=id=>page.locator('#'+id);
 const boot=async path=>{await page.goto(pathToFileURL(path).href);await page.waitForFunction(()=>window.MawjaAppReady===true);await $('flix-intro').waitFor({state:'hidden'});};
 const now=()=>page.locator('html').getAttribute('data-flix-design');
 const classes=()=>page.locator('html').evaluate(el=>[...el.classList].filter(c=>c.startsWith('fx-')).sort());
 const open=async()=>{await $('settings').click();await $('design-settings-btn').click();await $('design-dialog').waitFor();};
 const leave=async()=>{await page.keyboard.press('Escape');await $('settings-dialog').waitFor();await page.keyboard.press('Escape');await $('settings-dialog').waitFor({state:'hidden'});};
 const layout=()=>page.evaluate(()=>['home-screen','home-title','home-cards','catalog','library-layout','video'].map(id=>{const el=document.getElementById(id),r=el.getBoundingClientRect(),s=getComputedStyle(el);return [id,r.x,r.y,r.width,r.height,s.display,s.color,s.fontSize,s.backgroundColor]}));
 await boot(process.env.FIXTURE_BASE);const baseline=await layout();
 await boot(process.env.FIXTURE_APP);assert.equal(await now(),'classic');assert.deepEqual(await classes(),[]);assert.deepEqual(await layout(),baseline);
 await open();assert.equal(await page.getByRole('switch').count(),10);
 await page.keyboard.press('ArrowDown');
 // Buttons remain keyboard-operable even through dedicated LG directional navigation.
 for(const k of keys){
  const row=page.locator('[data-option='+k+']');await row.focus();await page.keyboard.press('Enter');assert.equal(await row.getAttribute('aria-checked'),'true');
  assert.ok((await classes()).includes('fx-'+k));
  await page.keyboard.press('Enter');assert.equal(await row.getAttribute('aria-checked'),'false');
  assert.ok(!(await classes()).includes('fx-'+k));
 }
 for(const k of keys)await page.locator('[data-option='+k+']').click();
 assert.equal(await now(),'custom');assert.equal((await classes()).length,10);
 if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+'/settings.png'});
 await leave();await $('design-hero').waitFor();
 if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+'/home.png'});
 await page.locator('.tile-live').click();await page.getByText('Fixture Live').waitFor();
 assert.equal(await $('channels').locator('.channel').first().evaluate(x=>getComputedStyle(x).minHeight)!=='0px',true);
 if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+'/live.png'});
 await $('home').click();await page.locator('.tile-series').click();await page.locator('.channel').first().waitFor();
 assert.ok((await classes()).includes('fx-posters'));
 await $('home').click();await page.locator('.tile-movies').click();await page.locator('.channel').first().waitFor();
 await $('spot-more').click();await $('design-synopsis-art').waitFor();await page.keyboard.press('Escape');
 if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+'/movies.png'});
 await $('spot-open').click();
 await $('playback-retry').waitFor();
 assert.equal(await $('playback-error-frame').evaluate(e=>e.style.width),'');
 assert.equal(await $('playback-error-art').evaluate(e=>getComputedStyle(e).display),'none');
  await boot(process.env.FIXTURE_APP);assert.equal(await now(),'custom');assert.equal((await classes()).length,10);await $('design-hero').waitFor();
 await open();await $('design-classic').click();assert.deepEqual(await classes(),[]);
 assert.equal(await page.getByRole('switch',{checked:true}).count(),10);await leave();assert.deepEqual(await layout(),baseline);
 await boot(process.env.FIXTURE_APP);assert.equal(await now(),'classic');await open();await $('design-custom').click();assert.equal((await classes()).length,10);
 const prefs=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);assert.deepEqual(Object.keys(prefs.options).sort(),keys.slice().sort());
 assert.deepEqual(errors,[]);console.log('PASS: baseline Classic geometry unchanged; all ten switches keyboard-operable and independent, choices survive restart, Classic keeps selections; LG home/live/series/movies/details.');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
