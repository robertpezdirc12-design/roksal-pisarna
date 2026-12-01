// Samo za izolirano testno bazo; testira delni uspeh in izgubljeni odgovor.
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
async function api(path, token, method = 'GET', body) {
  const r = await fetch(BASE + '/api' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json(); if (!r.ok) throw Error(JSON.stringify(data)); return data;
}
(async () => {
  const token = (await api('/auth/login', null, 'POST', { email: 'rok@roksal.si', password: 'demo123' })).token;
  const tag = 'UI-BATCH-' + Date.now();
  const bodies = [1,2].map(i => ({ note: tag, items: [{ name: 'Test UI ' + i, qty: i, price: 1 }] }));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(BASE); await page.fill('#email', 'rok@roksal.si'); await page.fill('#password', 'demo123'); await page.click('#login-btn');
    await page.waitForSelector('#sidebar');
    let postCount = 0;
    await page.route('**/api/purchase_orders*', async route => {
      if (route.request().method() === 'POST' && ++postCount === 2) { const r = await route.fetch(); assert.strictEqual(r.status(), 201); await route.abort('failed'); }
      else await route.continue();
    });
    await page.evaluate(b => window.startPurchaseBatch(b), bodies);
    await page.click('#po-batch-run');
    await page.waitForSelector('#po-batch-run');
    await page.waitForFunction(() => document.querySelector('#modal-root')?.textContent.includes('Izid ni potrjen'), null, { timeout: 60000 });
    assert.strictEqual((await api('/purchase_orders', token)).filter(x => x.note === tag).length, 2);
    await page.reload(); await page.waitForSelector('#sidebar');
    await page.evaluate(() => { location.hash = '#/orders'; });
    await page.waitForSelector('#po-batch-resume'); await page.click('#po-batch-resume');
    assert.match(await page.locator('#modal-root').textContent(), /Potrjeno: 1 od 2/);
    await page.click('#po-batch-run');
    await page.waitForFunction(() => !localStorage.getItem('roksal.pendingPurchaseBatch.live.1'), null, { timeout: 60000 });
    assert.strictEqual((await api('/purchase_orders', token)).filter(x => x.note === tag).length, 2, 'ponovni poskus ne podvoji naročilnic');
    console.log('✅ UI: delni uspeh, izgubljen odziv in nadaljevanje skupine.');
  } finally { await browser.close(); }
})().catch(e => { console.error('❌', e); process.exitCode = 1; });
