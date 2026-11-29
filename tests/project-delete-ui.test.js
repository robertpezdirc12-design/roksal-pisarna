// Samo izolirana demo baza: opozorilo, zavrnjeno in nejasno brisanje.
const {chromium}=require('playwright');const assert=require('assert'), crypto=require('crypto');
const BASE=process.env.BASE||'http://127.0.0.1:3000';
async function api(path,token,method='GET',body){const r=await fetch(BASE+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};}
(async()=>{
 const t=(await api('/auth/login',null,'POST',{email:'rok@roksal.si',password:'demo123'})).data.token;
 const key=crypto.randomBytes(6).toString('hex');const linked=(await api('/projects',t,'POST',{title:'UI vezan '+key})).data;
 await api('/quotes',t,'POST',{number:'UI-PON-'+key,project_id:linked.id,items:[]});
 const empty=(await api('/projects',t,'POST',{title:'UI prazen '+key})).data;const browser=await chromium.launch();
 try {
  const page=await browser.newPage();await page.goto(BASE);await page.fill('#email','rok@roksal.si');await page.fill('#password','demo123');await page.click('#login-btn');await page.waitForSelector('#sidebar');await page.click('[data-nav="projects"]');await page.waitForSelector('#list-q');
  await page.fill('#list-q','UI vezan '+key);await page.locator(`[data-row="${linked.id}"] [data-del]`).click();
  assert.match(await page.locator('.modal').textContent(),/povezanimi poslovnimi zapisi/);await page.click('[data-confirm]');
  await page.getByText(/Projekta ni mogoče izbrisati/).first().waitFor();assert.equal(await page.locator(`[data-row="${linked.id}"]`).count(),1);assert.equal((await api(`/projects/${linked.id}`,t)).status,200);
  await page.locator('.modal [data-close]').first().click();await page.fill('#list-q','UI prazen '+key);
  let intercepted=false;await page.route('**/api/projects/*',async route=>{if(route.request().method()==='DELETE'&&!intercepted){intercepted=true;const res=await route.fetch();assert.equal(res.status(),200);await route.abort('failed');}else await route.continue();});
  await page.locator(`[data-row="${empty.id}"] [data-del]`).click();await page.click('[data-confirm]');
  await page.getByText(/Izid brisanja ni potrjen/).first().waitFor();assert.equal((await api(`/projects/${empty.id}`,t)).status,404);
  assert.equal(await page.locator(`[data-row="${empty.id}"]`).count(),1,'vmesnik ne trdi, da je brisanje potrjeno');
  const demo=await browser.newPage(); await demo.goto('file://'+require('path').resolve(__dirname,'../standalone/Roksal-demo.html'));
  const checks=await demo.evaluate(()=>{const L=window.RoksalLocal;L.handle('POST','/api/auth/login',{email:'rok@roksal.si',password:'demo123'});const quotes=L.handle('GET','/api/quotes')[1];const linked=quotes.find(q=>q.project_id);const accepted=quotes.find(q=>q.accepted_at);return {project:L.handle('DELETE','/api/projects/'+linked.project_id)[0],revision:L.handle('POST','/api/quotes/'+accepted.id+'/revision',{})[0]};});
  assert.equal(checks.project,409);assert.equal(checks.revision,409);
  console.log('✅ UI: zavrnitev povezanega projekta, nejasen odgovor in demo pravila.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
