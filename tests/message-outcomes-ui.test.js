// Pošiljanje je prestreženo; test ne pošilja e-pošte ani ne zapisuje do databaze.
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
(async()=>{
 const browser=await chromium.launch(), context=await browser.newContext({viewport:{width:390,height:844}}), p=await context.newPage();
 const errors=[];p.on('pageerror',e=>errors.push(e.message));let status='demo';
 await p.route('**/api/quotes/98765/send',r=>r.fulfill({status:201,contentType:'application/json',body:JSON.stringify({delivered:status,notification:{error:status==='napaka'?'Testna napaka':''}})}));
 await p.route('**/api/quotes/98765/remind',r=>r.fulfill({status:201,contentType:'application/json',body:JSON.stringify({delivered:status,error:status==='napaka'?'Testna napaka':'',recipient:'test@example.com',url:'https://example.com/test',sms:'Test',reminder_count:1})}));
 await p.route('**/api/warranty_claims/98766/notify',r=>r.fulfill({status:201,contentType:'application/json',body:JSON.stringify({kind:'opomnik',delivered:status,error:status==='napaka'?'Testna napaka':'',recipient:'test@example.com',url:'https://example.com/test',sms:'Test',reminder_count:1})}));
 await p.goto(BASE);await p.fill('#email','rok@roksal.si');await p.fill('#password','demo123');await p.click('#login-btn');await p.waitForSelector('#sidebar');
 for(const [st, expected] of [['demo',/Samo zabeleženo.*ni poslano/],['napaka',/Pošiljanje ni potrjeno.*Testna napaka/],['poslano',/Dostava in branje nista potrjena/]]){
  status=st;
  await p.evaluate(()=>openQuoteSend({id:98765,number:'TEST',items:[]})); await p.fill('#qs-to','test@example.com');
  assert.match(await p.locator('.modal').innerText(),/ne pa priponke PDF/);assert.doesNotMatch(await p.locator('#qs-body').inputValue(),/v prilogi/);
  await p.click('#qs-send');await p.waitForSelector('.modal [role=status]');assert.match(await p.locator('.modal').innerText(),expected);await p.locator('.modal [data-close]').first().click();
  await p.evaluate(()=>{S.data.quotes=[{id:98765,number:'TEST',items:[]}];return quoteSendReminder(98765)});await p.fill('#qr-to','test@example.com');await p.click('#qr-send');await p.waitForSelector('#qr-link');assert.match(await p.locator('.modal').innerText(),expected);await p.locator('.modal [data-close]').first().click();
  await p.evaluate(()=>openClaimNotify({id:98766,number:'TEST',status:'nova',date:'2026-11-01'},null,'opomnik'));await p.fill('#nt-to','test@example.com');await p.click('#nt-send');await p.waitForSelector('#nt-link');assert.match(await p.locator('.modal').innerText(),expected);await p.locator('.modal [data-close]').first().click();
 }
 assert.deepEqual(errors,[]);await context.close();await browser.close();console.log('✅ Ponudbe in opomniki: brez lažnih trditev o priponki, evidenci ali dostavi.');
})().catch(e=>{console.error(e);process.exit(1)});
