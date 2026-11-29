// Samo izolirana demo baza: izguba odgovora po potrditvi.
const {chromium}=require('playwright'); const assert=require('assert'); const crypto=require('crypto');
const BASE=process.env.BASE||'http://127.0.0.1:3000';
async function api(path,token,method='GET',body){const r=await fetch(BASE+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();assert(r.ok,JSON.stringify(data));return data;}
(async()=>{
 const tok=(await api('/auth/login',null,'POST',{email:'rok@roksal.si',password:'demo123'})).token;
 const q=await api('/quotes',tok,'POST',{number:'TEST-UI-'+crypto.randomBytes(8).toString('hex'),status:'poslano',items:[{desc:'test',qty:1,price:20}]});
 const share=await api(`/quotes/${q.id}/share`,tok,'POST',{}); const browser=await chromium.launch();
 try{
  const p=await browser.newPage();let count=0;
  await p.route('**/api/public/quote/*/accept',async route=>{count++;if(count===1){const response=await route.fetch();assert.equal(response.status(),200);await route.abort('failed');}else await route.continue();});
  await p.goto(BASE+'/potrditev.html?t='+share.token);await p.waitForSelector('#confirm');await p.fill('#name','Test Stranka');
  const rect=await p.locator('#sig').boundingBox(); await p.mouse.move(rect.x+30,rect.y+40);await p.mouse.down();await p.mouse.move(rect.x+80,rect.y+70,{steps:5});await p.mouse.up();
  await p.click('#confirm');await p.waitForFunction(()=>document.querySelector('#confirm')?.textContent.includes('Preveri stanje'));assert.match(await p.locator('#err').textContent(),/Preverite stanje/);
  await p.click('#confirm');await p.getByText('Ponudba je potrjena',{exact:true}).waitFor();assert.equal(count,1,'preverjanje ne pošlje druge potrditve');
  console.log('✅ Javna stran: izgubljen odgovor in preverjanje stanja brez ponovne potrditve.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
