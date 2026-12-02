// Samo izolirana testna baza. Simulira izgubljen odgovor po uspešni knjižbi.
const { chromium } = require('playwright');
const crypto = require('crypto');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
async function call(path, token, method = 'GET', body) {
  const r = await fetch(BASE + '/api' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json(); if (!r.ok) throw Error(JSON.stringify(data)); return data;
}
(async () => {
  const token = (await call('/auth/login', null, 'POST', { email: 'rok@roksal.si', password: 'demo123' })).token;
  // fiksni SKU: nov material v registru ne sme postati tarča tega prevzema
  const mat = (await call('/materials', token)).find((m) => m.sku === 'D140-BAR');
  assert.ok(mat, 'material D140-BAR obstaja');
  const before = Number(mat.stock);
  const po = await call('/purchase_orders', token, 'POST', { request_key: crypto.randomBytes(16).toString('hex'), items: [{ material_id: mat.id, name: 'TEST UI prevzem', qty: 2, unit: 'kos' }] });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(BASE); await page.fill('#email', 'rok@roksal.si'); await page.fill('#password', 'demo123'); await page.click('#login-btn');
    await page.waitForSelector('#sidebar');
    await page.evaluate(id => window.openOrder(id), po.id);
    await page.click('#po-receive');
    let intercepted = false;
    await page.route('**/api/purchase_orders/*/receive*', async route => {
      if (!intercepted) { intercepted = true; const response = await route.fetch(); assert.equal(response.status(), 200); await route.abort('failed'); }
      else await route.continue();
    });
    await page.click('#po-rcv-save');
    await page.waitForTimeout(500);
    assert.strictEqual(Number((await call('/materials/' + mat.id, token)).stock), before + 2);
    await page.reload(); await page.waitForSelector('#sidebar');
    await page.evaluate(id => window.openOrder(id), po.id);
    assert.match(await page.locator('#po-receive').textContent(), /Preveri prejšnji prevzem/);
    await page.click('#po-receive');
    assert.match(await page.locator('#modal-root').textContent(), /Prejšnji prevzem še ni potrjen/);
    await page.click('#po-rcv-save');
    await page.waitForTimeout(500);
    assert.strictEqual(Number((await call('/materials/' + mat.id, token)).stock), before + 2, 'ponovitev ni podvojila zaloge');
    assert.strictEqual(await page.evaluate(id => localStorage.getItem('roksal.pendingReceipt.1.' + id), po.id), null);
    console.log('✅ UI: izgubljen odgovor, osvežitev in varen ponovni poskus.');
  } finally { await browser.close(); }
})().catch(e => { console.error('❌', e); process.exitCode = 1; });
