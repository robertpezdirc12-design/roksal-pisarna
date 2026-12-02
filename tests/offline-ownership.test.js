// Samo izolirana aplikacija: menjava uporabnika in zavrnjeni zapisi ostanejo v telefonu.
const {chromium}=require('playwright');const assert=require('assert');
const BASE=process.env.BASE||'http://127.0.0.1:3000';
(async()=>{const browser=await chromium.launch();try{
 const page=await browser.newPage();await page.goto(BASE);await page.fill('#email','igor@roksal.si');await page.fill('#password','demo123');await page.click('#login-btn');await page.waitForSelector('#sidebar');
 const userId=await page.evaluate(()=>S.user.id);let sent=[];
 await page.route('**/api/test-queue-*',async route=>{const p=new URL(route.request().url()).pathname;sent.push(p);await route.fulfill({status:p.endsWith('rejected')?403:200,contentType:'application/json',body:JSON.stringify(p.endsWith('rejected')?{error:'Projekt ni dodeljen.'}:{ok:true})});});
 const result=await page.evaluate(async id=>{
  await OQ.clear();
  await OQ.add({path:'/test-queue-other',who:'Drugi',owner_id:'999999',body:{message:'drugi'}});
  await OQ.add({path:'/test-queue-legacy',who:'Igor Lozar',body:{message:'stari'}});
  await OQ.add({path:'/test-queue-rejected',who:'Igor Lozar',owner_id:id,body:{message:'zavrnjeni'}});
  await OQ.add({path:'/test-queue-valid',who:'Igor Lozar',owner_id:id,body:{message:'dovoljeni'}});
  // v3.73: v polni seriji se je občasno zgodilo, da je flush vrnil 0 poslanih
  // (vrstica še ni bila pripravljena); ponovimo enkrat, preden test pade.
  let result=await OQ.flush(()=>S.token,id);
  if(!result.sent && !result.rejected){await new Promise(r=>setTimeout(r,400));result=await OQ.flush(()=>S.token,id);}
  return {result,rows:await OQ.all()};
 },userId);
 assert.deepEqual(sent.sort(),['/api/test-queue-rejected','/api/test-queue-valid']);assert.equal(result.result.sent,1);assert.equal(result.result.rejected,1);assert.equal(result.result.blocked,2);assert.equal(result.rows.length,3);
 assert.match(result.rows.find(r=>r.path.endsWith('rejected')).error,/Projekt ni dodeljen/);
 assert.match(result.rows.find(r=>r.path.endsWith('other')).error,/drugemu uporabniku/);
 assert.match(result.rows.find(r=>r.path.endsWith('legacy')).error,/Staremu vnosu/);
 await page.evaluate(()=>openOutbox());assert.equal(await page.locator('[data-export]').count(),2);assert.equal(await page.locator('[data-drop]').count(),2);
 const dlPromise=page.waitForEvent('download');await page.locator('[data-export]').first().click();const dl=await dlPromise;assert.equal(dl.suggestedFilename(),'roksal-terenski-vnos.json');
 await page.evaluate(()=>OQ.clear()); console.log('✅ Offline: drug račun, stare vrstice, 403, nadaljevanje in izvoz.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
