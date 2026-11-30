// Zahteve za pošiljanje so v celoti prestrežene: brez e-pošte in zapisov v bazo.
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
(async () => {
  const browser = await chromium.launch();
  for (const viewport of [{width:390,height:844},{width:1440,height:900}]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    let result = 'demo', requests = 0;
    await page.route('**/api/digest/send', r => {
      requests++;
      if (result === 'network') return r.abort('failed');
      return r.fulfill({status:201,contentType:'application/json',body:JSON.stringify({recipient:'test@example.com',body:'Preizkus povzetka',delivered:result,error:result === 'napaka' ? 'Testna napaka ponudnika' : '',channel:'webhook'})});
    });
    await page.goto(BASE);
    await page.fill('#email','rok@roksal.si'); await page.fill('#password','demo123'); await page.click('#login-btn');
    await page.waitForSelector('#dg-send');
    for (const [status, text, title] of [
      ['demo', /le zabeležen.*ni bil poslan/, /Povzetek je zabeležen/],
      ['poslano', /Dostava in branje nista potrjena/, /Oddano ponudniku/],
      ['napaka', /Testna napaka ponudnika/, /Pošiljanje ni potrjeno/],
      ['neznano', /Izida pošiljanja ni mogoče potrditi/, /Pošiljanje ni potrjeno/],
    ]) {
      result = status;
      await page.click('#dg-send'); await page.waitForSelector('#dg-go');
      assert.match(await page.locator('.modal').innerText(), /odvisno od nastavitve ponudnika/);
      await page.fill('#dg-to','test@example.com'); await page.click('#dg-go');
      await page.waitForSelector('#dg-copy');
      assert.match(await page.locator('.modal').innerText(), text);
      assert.match(await page.locator('.modal').innerText(), title);
      if (status === 'napaka') assert.doesNotMatch(await page.locator('.modal').innerText(), /Poštni strežnik ni nastavljen/);
      await page.locator('.modal [data-close]').first().click();
    }
    result = 'network'; await page.click('#dg-send'); await page.waitForSelector('#dg-go');
    await page.click('#dg-go'); await page.waitForSelector('#dg-error:not(.hidden)');
    assert.match(await page.locator('#dg-error').innerText(), /Pred ponovnim pošiljanjem preverite Obvestila/);
    assert.equal(requests,5); assert.deepEqual(errors,[]);
    await context.close();
  }
  await browser.close();
  console.log('✅ Dnevni povzetek: uspeh, evidenca, napaka, neznani izid in izgubljen odgovor brez pošiljanja.');
})().catch(e=>{console.error(e);process.exit(1)});
