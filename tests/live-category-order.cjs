const assert=require('node:assert/strict'),{chromium}=require('playwright');
const path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const groups=['Syrian 24/7','YEMEN TV','ROYA TV','MBC 4K','FRANCE','INDIA'];
 await page.route('https://**/*',async r=>{
  const u=new URL(r.request().url());if(u.hostname!=='tv.test')return r.abort();
  const action=u.searchParams.get('action');
  const json=action==='get_live_categories'?groups.map((name,i)=>({category_id:i+1,category_name:name})):action==='get_live_streams'?groups.map((name,i)=>({stream_id:100+i,name,category_id:i+1})):{user_info:{auth:1,status:'Active',allowed_output_formats:['m3u8']}};
  await r.fulfill({json,headers:{'access-control-allow-origin':'*'}});
 });
 await page.addInitScript(()=>{if(!localStorage.getItem('mawja:account:v1'))localStorage.setItem('mawja:account:v1',JSON.stringify({config:{remember:true,server:'https://tv.test/',user:'fixture',pass:'fixture'}}));});
 const start=async()=>{await page.goto(pathToFileURL(path.resolve(process.env.FIXTURE_APP)).href);await page.locator('#flix-intro').waitFor({state:'hidden'});await page.locator('.tile-live').click();await page.locator('.live-filter[data-group="ROYA TV"]').waitFor();};
 const order=()=>page.locator('.live-filter').evaluateAll(xs=>xs.map(x=>x.dataset.group));
 const hold=async(sel)=>{await page.locator(sel).focus();await page.keyboard.down('Enter');await page.locator('.order-hint').waitFor({timeout:5000});await page.keyboard.up('Enter');};
 const roya='.live-filter[data-group="ROYA TV"]';
 await start();
 let before=await order();assert.equal(before[0],'');assert.ok(before.indexOf('ROYA TV')>before.indexOf('YEMEN TV'));
 await hold(roya);
 for(let i=0;i<groups.length;i++)await page.keyboard.press('ArrowUp');
 let after=await order();assert.deepEqual(after.slice(0,2),['','ROYA TV']);
 await page.keyboard.press('Enter');await page.locator('.order-hint').waitFor({state:'hidden'});
 await start();assert.deepEqual((await order()).slice(0,2),['','ROYA TV']);
 await hold(roya);await page.keyboard.press('ArrowDown');assert.notEqual((await order())[1],'ROYA TV');await page.keyboard.press('Escape');assert.deepEqual((await order()).slice(0,2),['','ROYA TV']);
 assert.deepEqual(errors,[]);
 console.log('PASS: LG app shell, long OK, ROYA moves across language groups, All stays pinned, save/reload and Cancel.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
