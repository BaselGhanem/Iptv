const assert=require('node:assert/strict'),{chromium}=require('playwright');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
const root=path.resolve(process.env.WEBROOT||'app');
const basic={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname.replace(/^\/app\/?/,'')||'index.html';
 const p=path.join(root,name);
 if(!p.startsWith(root+'/')||!fs.existsSync(p)||!fs.statSync(p).isFile()){res.writeHead(404).end();return}
 res.writeHead(200,{'Content-Type':basic[path.extname(p)]||'application/octet-stream'});fs.createReadStream(p).pipe(res)
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']});
try{
 const manifest=fs.readFileSync('releases/latest.json','utf8'),release=fs.readFileSync('releases/ui-1.4.38.json','utf8');
 const ota=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'});
 await ota.route('https://raw.githubusercontent.com/**',r=>{
  const p=new URL(r.request().url()).pathname;
  if(p.endsWith('/latest.json')||p.endsWith('/ui-1.4.38.json'))return r.fulfill({body:p.endsWith('/latest.json')?manifest:release,headers:{'access-control-allow-origin':'*'}});
  return r.abort()
 });
 const old=pathToFileURL(process.env.FIXTURE_BASE).href;
 await ota.goto(old);await ota.waitForFunction(()=>window.MawjaAppReady);
 assert.equal(await ota.evaluate(()=>window.MawjaUpdates.version),'1.4.35');
 const offer=await ota.evaluate(()=>window.MawjaUpdates.check());
 assert.equal(offer.version,'1.4.38');
 await ota.evaluate(x=>window.MawjaUpdates.apply(x),offer).catch(e=>{if(!e.message.includes('context was destroyed'))throw e});
 await ota.waitForFunction(()=>window.MawjaAppReady&&window.MawjaUpdates.version==='1.4.38');await ota.locator('#flix-intro').waitFor({state:'hidden'});
 assert.equal(await ota.locator('html').getAttribute('data-flix-design'),'classic');

 for(const mode of ['mobile','desktop']){
  const phone=mode==='mobile';
  const p=await browser.newPage({viewport:phone?{width:393,height:852}:{width:1366,height:768},userAgent:phone?'Mozilla/5.0 (Linux; Android 15; SM-A566B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36':undefined,hasTouch:phone,isMobile:phone,reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const url=phone?'http://127.0.0.1:'+server.address().port+'/app/':pathToFileURL(path.join(root,'download','Basel-Flix.html')).href;
  const ready=async()=>{await p.waitForFunction(()=>window.MawjaAppReady);await p.locator('#flix-intro').waitFor({state:'hidden'});};
  await p.goto(url);await ready();
  assert.ok((await p.locator('body').getAttribute('class')).includes(phone?'mobile-flix':'desktop-flix'));
  assert.equal(await p.locator('html').getAttribute('data-flix-design'),'classic');
  await p.locator('#settings').click();await p.locator('#design-settings-btn').click();
  assert.equal(await p.getByRole('switch').count(),10);
  for(const el of await p.getByRole('switch').all())await el.click();
  assert.equal(await p.getByRole('switch',{checked:true}).count(),10);
  await p.locator('#design-close').click();await p.locator('#settings-close').click();
  await p.locator('#design-hero').waitFor();
  assert.ok(await p.locator('#design-hero').evaluate(x=>x.getBoundingClientRect().bottom<innerHeight));
  assert.ok(await p.locator('body').evaluate(x=>x.scrollWidth<=innerWidth+1));
  if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'/'+mode+'-home.png'});
  await p.reload();await ready();await p.locator('#design-hero').waitFor();
  await p.locator('#settings').click();await p.locator('#design-settings-btn').click();
  if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'/'+mode+'-settings.png'});
  assert.equal(await p.getByRole('switch',{checked:true}).count(),10);
  await p.locator('#design-classic').click();
  assert.equal(await p.locator('html').getAttribute('data-flix-design'),'classic');
  assert.equal(await p.locator('html').evaluate(x=>[...x.classList].filter(s=>s.startsWith('fx-')).length),0);
  assert.deepEqual(errors,[]);
 }
 console.log('PASS: actual old LG bootstrap accepts and mounts 1.4.38; Galaxy-size mobile web and downloadable laptop HTML each retain ten toggles, reload prefs, and switch back to Classic.');
}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
