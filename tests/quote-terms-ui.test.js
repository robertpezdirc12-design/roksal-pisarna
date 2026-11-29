// Samo izolirana demo baza: sprememba ponudbe med ogledom in potrditvijo.
const {chromium}=require('playwright');const assert=require('assert');const crypto=require('crypto');
const BASE=process.env.BASE||'http://127.0.0.1:3000';
async function api(path,token,method='GET',body){const r=await fetch(BASE+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();if(!r.ok)throw Error(JSON.stringify(data));return data;}
(async()=>{
 const token=(await api('/auth/login',null,'POST',{email:'rok@roksal.si',password:'demo123'})).token;
 const q=await api('/quotes',token,'POST',{number:'UI-TERMS-'+crypto.randomBytes(8).toString('hex'),status:'poslano',items:[{desc:'stara postavka',qty:1,price:10}]});
 const sh=await api(`/quotes/${q.id}/share`,token,'POST',{});const browser=await chromium.launch();
 try{
  const page=await browser.newPage();await page.goto(BASE+'/potrditev.html?t='+sh.token);await page.waitForSelector('#confirm');assert.match(await page.locator('body').textContent(),/stara postavka/);
  await api(`/quotes/${q.id}`,token,'PUT',{items:[{desc:'nova postavka',qty:1,price:20}]});
  await page.fill('#name','Test Stranka');const rect=await page.locator('#sig').boundingBox();await page.mouse.move(rect.x+30,rect.y+40);await page.mouse.down();await page.mouse.move(rect.x+90,rect.y+60,{steps:5});await page.mouse.up();
  await page.click('#confirm');await page.waitForFunction(()=>document.querySelector('#confirm')?.textContent.includes('Preveri stanje'));assert.match(await page.locator('#err').textContent(),/spremenila/);
  assert.equal((await api('/public/quote/'+sh.token)).accepted,false);
  await page.click('#confirm');await page.getByText('nova postavka',{exact:true}).waitFor();assert(await page.locator('#name').isVisible());
  const fresh=await api('/public/quote/'+sh.token); await api('/public/quote/'+sh.token+'/accept',null,'POST',{name:'Test Stranka',confirm_typed:true,terms_hash:fresh.terms_hash});
  const office=await browser.newPage(); await office.goto(BASE); await office.fill('#email','rok@roksal.si');await office.fill('#password','demo123');await office.click('#login-btn');await office.waitForSelector('#sidebar');
  const accepted=await api('/quotes/'+q.id,token); await office.evaluate(row=>window.openQuoteShare(row),accepted);
  await office.getByText(/Posnetek potrjenih pogojev je shranjen/).waitFor();
  console.log('✅ Javna stran: zastarela ponudba zahteva ponovni ogled; pisarna vidi status posnetka.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
