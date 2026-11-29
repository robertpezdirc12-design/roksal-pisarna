const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
(async()=>{
 const browser=await chromium.launch();
 for(const viewport of [{width:390,height:844},{width:768,height:1024},{width:1440,height:900}]){
  const context=await browser.newContext({viewport});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(BASE);await page.fill('#email','igor@roksal.si');await page.fill('#password','demo123');await page.click('#login-btn');await page.waitForSelector('#sidebar');
  await page.evaluate(()=>location.hash='#/capture');await page.waitForSelector('#cap-save');
  let txt=await page.locator('#view').innerText();assert.match(txt,/Privzete vrednosti so samo primer/);assert.match(txt,/Potreben pregled/);assert.doesNotMatch(txt,/mere so izmerjene z metrom|Zaupanje\s*visoko/i);
  await page.locator('[data-step="1"]').first().click();assert.equal(await page.locator('#cap-body .cap-src').count(),2);assert.match(await page.locator('#cap-body').innerText(),/primer — preveri/);
  await page.locator('#cap-length').fill('503');await page.locator('#cap-height').fill('122');await page.locator('[data-step="2"]').first().click();await page.locator('[data-step="1"]').first().click();
  txt=await page.locator('#cap-body').innerText();assert.match(txt,/ročni vnos/);assert.doesNotMatch(txt,/izmerjeno/);
  assert.match(await page.locator('#cap-next').innerText(),/preverita monter in pisarna/);
  const popupPromise=page.waitForEvent('popup');await page.locator('#cap-print2').click();const popup=await popupPromise;await popup.waitForLoadState('domcontentloaded');
  const printed=await popup.locator('body').innerText();assert.match(printed,/mere pred izdelavo preverita monter in pisarna/i);assert.doesNotMatch(printed,/zaupanje: visoko|Vse mere so izmerjene/i);await popup.close();
  await page.locator('#cap-save').click();await page.waitForSelector('#cap-new');
  assert.equal(await page.evaluate(()=>CAP.sources.length_cm),'rocno');assert.equal(await page.evaluate(()=>CAP.sources.height_cm),'rocno');
  await page.locator('#cap-new').click();await page.locator('[data-cap-open]').first().click();await page.waitForSelector('#cap-length');assert.match(await page.locator('#cap-body').innerText(),/ročni vnos/);
  await page.evaluate(()=>{CAP.sources={};capPaint();});assert.match(await page.locator('#cap-body').innerText(),/vir ni potrjen/);
  assert.deepEqual(errors,[]);await context.close();
 }
 await browser.close();console.log('✅ Zajem: privzete mere so označene, ročni vnos ni izenačen s preverjanjem; telefon, tablica in računalnik.');
})().catch(e=>{console.error(e);process.exit(1)});
