// Izolirana baza; navidezni termini se prestrežejo v brskalniku, ne zapisujejo v bazo.
const {chromium}=require('playwright');const assert=require('assert');const BASE=process.env.BASE||'http://127.0.0.1:3000';
(async()=>{const br=await chromium.launch();for(const viewport of [{width:390,height:844},{width:768,height:1024},{width:1440,height:900}]){
 // Service worker prevzame nadzor nad stranjo (clients.claim) in takrat fetch
 // ne gre več skozi page.route — zato je v tem testu onemogočen, da je
 // prestrezanje /api/schedule deterministično.
 const ctx=await br.newContext({viewport,serviceWorkers:'block'});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.goto(BASE);await p.fill('#email','igor@roksal.si');await p.fill('#password','demo123');await p.click('#login-btn');await p.waitForSelector('#day-msg-quick');
 const day=await p.evaluate(()=>dayAdd(14));let mode='next';let messageFail=false;
 await p.route('**/api/schedule',r=>{if(r.request().method()!=='GET')return r.continue();if(mode==='fail')return r.fulfill({status:503,contentType:'application/json',body:'{"error":"zasedeno"}'});return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(mode==='empty'?[]:[{id:9999,date:day,time:'07:00',title:'Preizkus naslednjega objekta',project_address:'Testna 1, Kranj',client_phone:'041123456',status:'planirano'}])})});
 await p.route('**/api/field_messages',r=>{if(r.request().method()!=='GET')return r.continue();return messageFail?r.fulfill({status:503,contentType:'application/json',body:'{"error":"zasedeno"}'}):r.fulfill({status:200,contentType:'application/json',body:'[]'})});
 await p.evaluate(()=>renderDay());await p.waitForSelector('.day-card.next');assert.equal(await p.locator('.day-card.next').count(),1);assert.match(await p.locator('.day-card.next').innerText(),/Preizkus naslednjega objekta/);
 assert(await p.locator('.day-card.next').evaluate((el)=>el.getBoundingClientRect().top)<await p.locator('.day-tools').evaluate((el)=>el.getBoundingClientRect().top));
 assert.equal(await p.locator('.day-card.next a[href^="tel:"]').count(),1);assert.equal(await p.locator('.day-card.next a[href^="https://www.google.com/maps/"]').count(),1);
 await p.locator('#day-msg-quick').click();assert(await p.locator('#fmsg-text').isVisible());await p.locator('.modal [data-close]').first().click();
 mode='fail';messageFail=true;await p.evaluate(()=>renderDay());await p.waitForSelector('#day-retry');assert.match(await p.locator('#view').innerText(),/Urnik ni osvežen/);assert.match(await p.locator('#view').innerText(),/Sporočil ni bilo mogoče osvežiti/);assert.match(await p.locator('#view').innerText(),/Preizkus naslednjega objekta/);
 mode='empty';messageFail=false;await p.locator('#day-retry').click();await p.waitForSelector('.day-empty');assert.equal(await p.locator('.day-card.next').count(),0);assert.match(await p.locator('#view').innerText(),/Ni prihajajočih terminov/);
 assert.deepEqual(errs,[]);await ctx.close();}await br.close();console.log('✅ Moj dan: naslednji termin pred orodji, termini tudi po 7 dneh, izpad in prazen urnik ločena; telefon/tablica/računalnik.');})().catch(e=>{console.error(e);process.exit(1)});
