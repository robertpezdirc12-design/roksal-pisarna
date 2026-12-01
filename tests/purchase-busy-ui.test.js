// Izolirana baza: natančen odziv 503 in ohranjen ključ za varno ponovitev.
const {chromium}=require('playwright');const assert=require('assert');
const BASE=process.env.BASE||'http://127.0.0.1:3000';
(async()=>{const browser=await chromium.launch();try{
 const p=await browser.newPage();await p.goto(BASE);await p.fill('#email','rok@roksal.si');await p.fill('#password','demo123');await p.click('#login-btn');await p.waitForSelector('#sidebar');
 let calls=[];
 await p.route('**/api/purchase_orders*',async route=>{
  if(route.request().method()!=='POST')return route.continue();
  calls.push(route.request().postDataJSON());
  if(calls.length===1)return route.fulfill({status:503,headers:{'retry-after':'2'},contentType:'application/json',body:JSON.stringify({error:'Sistem je zaseden.',code:'PURCHASE_CREATE_BUSY'})});
  if(calls.length===3)return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Druga napaka'})});
  return route.continue();
 });
 const body=[{items:[{name:'Test obremenitve UI',qty:1,price:1}]}];
 await p.evaluate(b=>window.startPurchaseBatch(b),body);await p.click('#po-batch-run');
 await p.waitForFunction(()=>document.querySelector('#modal-root')?.textContent.includes('Trenutni poskus ni prišel na vrsto'),null,{timeout:60000});
 assert.equal(await p.locator('#po-batch-discard').count(),0);
 await p.reload();await p.waitForSelector('#sidebar');await p.evaluate(()=>{location.hash='#/orders'});await p.waitForSelector('#po-batch-resume');await p.click('#po-batch-resume');await p.click('#po-batch-run');
 await p.waitForFunction(()=>!localStorage.getItem('roksal.pendingPurchaseBatch.live.1'),null,{timeout:60000});assert.equal(calls[0].request_key,calls[1].request_key);
 await p.waitForSelector('#po-print'); await p.evaluate(()=>closeModal());
 await p.evaluate(b=>window.startPurchaseBatch(b),body);await p.click('#po-batch-run');
 await p.waitForFunction(()=>document.querySelector('#modal-root')?.textContent.includes('Izid ni potrjen'),null,{timeout:60000});
 assert.equal(await p.locator('#po-batch-discard').count(),0);
 console.log('✅ UI: zasedenost, varno nadaljevanje z istim ključem in neznani 503.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
