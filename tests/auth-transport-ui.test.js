// Izolirana baza: novi odjemalec pošilja JWT samo v glavi, ne v naslovu.
const {chromium}=require('playwright');const assert=require('assert');
const BASE=process.env.BASE||'http://127.0.0.1:3000';
(async()=>{const browser=await chromium.launch();try{
 const page=await browser.newPage();const requests=[];
 page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/'))requests.push(r);});
 await page.goto(BASE);await page.fill('#email','rok@roksal.si');await page.fill('#password','demo123');await page.click('#login-btn');await page.waitForSelector('#sidebar');
 const token=await page.evaluate(()=>S.token);assert.ok(token);
 const response=await page.evaluate(async()=>{const a=await api('/auth/me');const b=await api('/search?q=ograja');return {role:a.role,search:!!b};});assert.equal(response.role,'admin');assert.ok(response.search);
 const search=requests.find(r=>new URL(r.url()).pathname==='/api/search');assert.ok(search);assert.equal(new URL(search.url()).searchParams.get('q'),'ograja');
 assert.equal(search.headers().authorization,'Bearer '+token);
 assert.ok(requests.filter(r=>new URL(r.url()).pathname==='/api/auth/me').some(r=>r.headers().authorization==='Bearer '+token));
 for(const req of requests){assert.equal(new URL(req.url()).searchParams.has('token'),false,'žeton ne sme biti v parametru URL');assert.ok(!req.url().includes(token),'URL ne sme vsebovati JWT');}
 // Žeton v URL ali telesu sam po sebi ne daje dostopa.
 const legacy=await page.evaluate(async t=>{const r=await fetch('/api/auth/me?token='+encodeURIComponent(t));return r.status;},token);assert.equal(legacy,401);
 const bodyOnly=await page.evaluate(async t=>{const r=await fetch('/api/materials/1/adjust',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:t,delta:1})});return r.status;},token);assert.equal(bodyOnly,401);
 await page.route('**/api/auth/me', async route => {const headers=route.request().headers();delete headers.authorization;await route.continue({headers});});
 const rejected=await page.evaluate(async()=>{try{await api('/auth/me');return 'uspeh';}catch(e){return e.message;}});assert.match(rejected,/Prijavite se znova/,'ob odstranjeni glavi ni prikritega nadomestka v URL');
 console.log('✅ Prijava: glava Authorization, iskalni parametri, zavrnitev URL/telesa in posrednik brez glave.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
