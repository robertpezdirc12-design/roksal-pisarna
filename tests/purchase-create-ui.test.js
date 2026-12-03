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
    // Po prijavi se stran še nalaga (resources, risbe). Če modal odpremo medtem,
    // ga lahko poznejši izris pobriše in test čaka na gumb, ki ga ni več.
    // Zato počakamo, da je aplikacija pripravljena, preden začnemo skupino.
    await page.waitForLoadState('networkidle');
    await page.waitForFunction(() => typeof window.startPurchaseBatch === 'function', null, { timeout: 20000 });
    const pageErrs = [];
    page.on('pageerror', (e) => pageErrs.push(String(e.message)));
    // Namerno »izgubljen odgovor«: naročilnica na strežniku NASTANE (route.fetch),
    // odjemalec pa ne dobi uspeha. Prej je test poslal route.abort() po fetch in
    // uganjalo se je po vrstnem redu zahteve — če je brskalnik odgovor že prejel,
    // je aplikacija videla uspeh in čakanje na »Izid ni potrjen« je teklo v prazno.
    // Zdaj prepoznamo zahtevo po vsebini (2. postavka), 502 pa je nedvoumna napaka,
    // ki ni dokončna (ni v 400/403/404/409) — torej »izid ni potrjen«.
    let dropped = false; // le prvi poskus 2. postavke izgubi odgovor, nadaljevanje mora uspeti
    await page.route('**/api/purchase_orders*', async route => {
      const req = route.request();
      if (req.method() === 'POST' && !dropped && String(req.postData() || '').includes('Test UI 2')) {
        dropped = true;
        const r = await route.fetch();
        assert.strictEqual(r.status(), 201);
        await route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ error: 'prehod med strežniki' }) });
      } else await route.continue();
    });
    // Gumb lahko kliknemo, še preden je risba modala pripeta na dogodke (test
    // klikne hitreje kot človek). Zato poskus ponovimo, dokler ni izpolnjen
    // pogoj — aplikacija sama obljublja, da ponovni poskus ne podvoji naročilnic.
    const runBatchUntil = async (cond, label, arg, tries = 6, perTry = 8000) => {
      for (let i = 0; i < tries; i++) {
        if (await page.waitForFunction(cond, arg, { timeout: 500 }).then(() => true).catch(() => false)) return i;
        const btn = await page.$('#po-batch-run');
        if (btn) await btn.click({ force: true }).catch(() => {});
        if (await page.waitForFunction(cond, arg, { timeout: perTry }).then(() => true).catch(() => false)) return i + 1;
      }
      const dbg = await page.evaluate(() => ({
        pending: localStorage.getItem('roksal.pendingPurchaseBatch.live.1'),
        modal: ((document.querySelector('#modal-root') || {}).textContent || '').replace(/\s+/g, ' ').slice(0, 240),
        runBtn: !!document.querySelector('#po-batch-run'),
        ready: typeof window.startPurchaseBatch === 'function',
        pageErrs,
      }));
      throw Error(label + ' · ' + JSON.stringify(dbg));
    };
    await page.evaluate(b => window.startPurchaseBatch(b), bodies);
    await page.waitForSelector('#po-batch-run');
    await runBatchUntil(() => document.querySelector('#modal-root')?.textContent.includes('Izid ni potrjen'), 'Brez »Izid ni potrjen«');
    assert.strictEqual((await api('/purchase_orders', token)).filter(x => x.note === tag).length, 2);
    await page.reload(); await page.waitForSelector('#sidebar');
    await page.evaluate(() => { location.hash = '#/orders'; });
    await page.waitForSelector('#po-batch-resume'); await page.click('#po-batch-resume');
    assert.match(await page.locator('#modal-root').textContent(), /Potrjeno: 1 od 2/);
    await runBatchUntil(() => !localStorage.getItem('roksal.pendingPurchaseBatch.live.1'), 'Skupine ni bilo mogoče dokončati');
    assert.strictEqual((await api('/purchase_orders', token)).filter(x => x.note === tag).length, 2, 'ponovni poskus ne podvoji naročilnic');
    console.log('✅ UI: delni uspeh, izgubljen odziv in nadaljevanje skupine.');
  } finally { await browser.close(); }
})().catch(e => { console.error('❌', e); process.exitCode = 1; });
