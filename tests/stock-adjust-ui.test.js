// Izključno izolirana demo baza; izgubljen odgovor po uspešnem knjiženju.
const {chromium}=require('playwright');
const assert=require('assert');
const BASE=process.env.BASE||'http://127.0.0.1:3000';
async function api(path, token, method='GET', body) { const r=await fetch(BASE+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})}); const v=await r.json(); if(!r.ok)throw Error(JSON.stringify(v));return v; }
(async()=>{
 const token=(await api('/auth/login',null,'POST',{email:'rok@roksal.si',password:'demo123'})).token;
 const browser=await chromium.launch();
 try {
  const page=await browser.newPage(); await page.goto(BASE); await page.fill('#email','rok@roksal.si');await page.fill('#password','demo123');await page.click('#login-btn');await page.waitForSelector('#sidebar');await page.click('[data-nav="materials"]');await page.waitForSelector('[data-stock="1"]');
  const button=page.locator('[data-stock="1"]').first(), id=Number(await button.getAttribute('data-id')), before=Number((await api('/materials/'+id,token)).stock); let first=true;
  await page.route('**/api/materials/*/adjust*',async route=>{if(first){first=false;const response=await route.fetch();assert.equal(response.status(),200);await route.abort('failed');}else await route.continue();});
  await button.click(); await page.waitForSelector(`[data-stock-retry="${id}"]`);
  assert.equal(Number((await api('/materials/'+id,token)).stock),before+1);
  await page.reload();await page.waitForSelector('#sidebar');await page.click('[data-nav="materials"]');await page.waitForSelector(`[data-stock-retry="${id}"]`);
  await page.click(`[data-stock-retry="${id}"]`);await page.waitForSelector(`[data-stock="1"][data-id="${id}"]`);
  assert.equal(Number((await api('/materials/'+id,token)).stock),before+1);
  await api('/materials/'+id+'/adjust',token,'POST',{delta:-1,request_key:'ui_stock_cleanup_'+Date.now()});
  console.log('✅ UI: izgubljen odgovor in varna ponovitev po osvežitvi.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
