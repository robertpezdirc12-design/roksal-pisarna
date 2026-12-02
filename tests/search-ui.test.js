// Preizkus pozno prispelih rezultatov in lokalnega demo obsega.
const {chromium}=require('playwright');
const assert=require('assert');
const path=require('path');
const BASE=process.env.BASE||'http://127.0.0.1:3000';
(async()=>{
 const browser=await chromium.launch();
 try {
  // v3.63: čakanje na `seen` ni imelo omejitve — v CI je ob počasnem iskalniku
  // test obvisel in porabil celotno 15-minutno okno opravila. Zdaj raje pade.
  const guard=(p,ms,msg)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error(msg)),ms))]);
  // v3.74: sw.js prevzame stran (clients.claim) in takrat page.route ne vidi zahtev
  // (CI je zato občasno padel na »iskalnik se ni odzval«) — service worker blokiramo.
  const ctx=await browser.newContext({serviceWorkers:'block'});
  const page=await ctx.newPage(); page.setDefaultTimeout(20000); await page.goto(BASE); await page.fill('#email','rok@roksal.si'); await page.fill('#password','demo123'); await page.click('#login-btn'); await page.waitForSelector('#global-search');
  let release; const gate=new Promise(r=>release=r); let started; const seen=new Promise(r=>started=r);
  await page.route('**/api/search?*',async route=>{
   const q=new URL(route.request().url()).searchParams.get('q');
   if(q==='prvo'){started(); await gate;}
   await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({projects:[{id:1,title:q,status:'narocilo'}],clients:[],quotes:[]})}).catch(()=>{});
  });
  await page.fill('#global-search','prvo'); await guard(seen,15000,'iskalnik se ni odzval v 15 s'); await page.fill('#global-search','drugo');
  await page.waitForFunction(()=>document.querySelector('#search-results')?.textContent.includes('drugo'));
  release(); await page.waitForTimeout(200); assert((await page.textContent('#search-results')).includes('drugo'));
  await page.fill('#global-search',''); assert(await page.locator('#search-results').evaluate(e=>e.classList.contains('hidden')));
  const demo=await ctx.newPage(); await demo.goto('file://'+path.resolve(__dirname,'../standalone/Roksal-demo.html'));
  const result=await demo.evaluate(()=>{
   const L=window.RoksalLocal; L.handle('POST','/api/auth/login',{email:'igor@roksal.si',password:'demo123'});
   const search=L.handle('GET','/api/search?q=a'); const projects=L.handle('GET','/api/projects')[1]; const clients=L.handle('GET','/api/clients')[1];
   return {search, projects:projects.map(x=>x.id), clients:clients.map(x=>x.id), digest:L.handle('GET','/api/digest')[0], activity:L.handle('GET','/api/dashboard')[1].activity};
  });
  assert.equal(result.search[0],200); assert.equal(result.search[1].quotes.length,0);
  assert(result.search[1].projects.every(x=>result.projects.includes(x.id)&&!('budget' in x)));
  assert(result.search[1].clients.every(x=>result.clients.includes(x.id)&&!('notes' in x)));
  assert.equal(result.digest,403); assert.deepEqual(result.activity,[]);
  console.log('✅ UI: vrstni red iskanja in omejitve samostojnega demo načina.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
