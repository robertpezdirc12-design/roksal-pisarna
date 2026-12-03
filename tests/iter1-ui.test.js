// Iteracija 1 · dimenzijski prebrisan pogled: novi moduli se naložita, urejevalnik
// mere odpre brez napak, gumb za CSV in polje verige sta prisotna.
// Zagon: BASE=http://127.0.0.1:3100 node tests/iter1-ui.test.js
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push('console: ' + msg.text()); });

  await page.goto(BASE);
  await page.fill('#email', 'rok@roksal.si');
  await page.fill('#password', 'demo123');
  await page.click('#login-btn');
  await page.waitForSelector('#sidebar');

  // odpri urejevalnik neposredno (gumb se prikaže v seznamu izmer)
  await page.evaluate(() => openMeasureEditor());
  await page.waitForSelector('#export-csv', { timeout: 8000 });
  assert(await page.locator('#chain-box').count() === 1, 'polje verige je v obrazcu');
  assert(await page.locator('#measure-exc-field').count() === 1, 'polje izjeme je v obrazcu');
  const csvBtn = await page.locator('#export-csv').innerText();
  assert.match(csvBtn, /CSV/i);

  // sprememba vrste mere (ogroja) ne sme vreči izjeme
  await page.locator('#m-kind').selectOption({ index: 1 }).catch(() => {});
  await page.waitForTimeout(300);
  assert.deepEqual(errors, [], 'napake: ' + errors.join(' | '));
  await context.close();
  await browser.close();
  console.log('✅ iter1-ui.test.js — moduli, CSV, veriga in izjema naloženi brez napak');
})().catch((e) => { console.error(e); process.exit(1); });
