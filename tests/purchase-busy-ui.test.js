// Izolirana baza: natančen odziv 503 in ohranjen ključ za varno ponovitev.
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
(async () => {
  const browser = await chromium.launch();
  // v3.74: sw.js po aktivaciji prevzame stran (clients.claim), zato zahteve tečejo
  // skozi service worker — page.route jih v tem primeru NE vidi in 503 se nikoli ne
  // zgodi (CI je tako tiho ustvaril pravo naročilnico). SW blokiramo, da je presek
  // zahtev determiniran.
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const p = await ctx.newPage();
    await p.goto(BASE);
    await p.fill('#email', 'rok@roksal.si');
    await p.fill('#password', 'demo123');
    await p.click('#login-btn');
    await p.waitForSelector('#sidebar');
    let calls = [];
    await p.route('**/api/purchase_orders*', async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      calls.push(route.request().postDataJSON());
      if (calls.length === 1) return route.fulfill({ status: 503, headers: { 'retry-after': '2' }, contentType: 'application/json', body: JSON.stringify({ error: 'Sistem je zaseden.', code: 'PURCHASE_CREATE_BUSY' }) });
      if (calls.length === 3) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Druga napaka' }) });
      return route.continue();
    });
    // v3.58.1: test mora teči na pravem strežniku — če se aplikacija odloči za
    // lokalno bazo (S.liveServer false), zahteve ne gredo skozi route in 503 se
    // nikoli ne zgodi; test je takrat tiho ustvaril naročilnico (CI: »NAR-2026-019«).
    // živa povezava: aplikacija ni v lokalnem/demo načinu in ima žeton seje
    const live = async () => p.waitForFunction(() => typeof S !== 'undefined' && !!S.token && !S.localMode, null, { timeout: 15000 }).then(() => true).catch(() => false);
    if (!await live()) {
      await p.reload();
      await p.waitForSelector('#sidebar');
      if (!await live()) throw Error('Aplikacija ni v živi povezavi s strežnikom (S.localMode) — test bi tekel po lokalni bazi.');
    }
    // v3.58: klik lahko pade, še preden je risba modala pripeta na dogodke
    // (test klikne hitreje kot človek) — pogoj ponovimo s ponovnim klikom,
    // aplikacija pa z istim ključem ne podvoji naročilnic.
    const runUntil = async (fn, label, tries = 6, perTry = 8000) => {
      for (let i = 0; i < tries; i++) {
        if (await p.waitForFunction(fn, null, { timeout: 500 }).then(() => true).catch(() => false)) return;
        const btn = await p.$('#po-batch-run');
        if (btn) await btn.click({ force: true }).catch(() => {});
        if (await p.waitForFunction(fn, null, { timeout: perTry }).then(() => true).catch(() => false)) return;
      }
      const dbg = await p.evaluate(() => ({ pending: localStorage.getItem('roksal.pendingPurchaseBatch.live.1'), modal: ((document.querySelector('#modal-root') || {}).textContent || '').replace(/\s+/g, ' ').slice(0, 200) }));
      throw Error(label + ' · ' + JSON.stringify(dbg));
    };
    const body = [{ items: [{ name: 'Test obremenitve UI', qty: 1, price: 1 }] }];
    await p.evaluate((b) => window.startPurchaseBatch(b), body);
    await p.waitForSelector('#po-batch-run');
    await runUntil(() => document.querySelector('#modal-root')?.textContent.includes('Trenutni poskus ni prišel na vrsto'), 'Brez »zaseden« modala');
    assert.equal(await p.locator('#po-batch-discard').count(), 0);
    await p.reload();
    await p.waitForSelector('#sidebar');
    await p.evaluate(() => { location.hash = '#/orders'; });
    await p.waitForSelector('#po-batch-resume');
    await p.click('#po-batch-resume');
    await runUntil(() => !localStorage.getItem('roksal.pendingPurchaseBatch.live.1'), 'Nadaljevanje se ni končalo');
    assert.equal(calls[0].request_key, calls[1].request_key);
    await p.waitForSelector('#po-print');
    await p.evaluate(() => closeModal());
    await p.evaluate((b) => window.startPurchaseBatch(b), body);
    await p.waitForSelector('#po-batch-run');
    await runUntil(() => document.querySelector('#modal-root')?.textContent.includes('Izid ni potrjen'), 'Brez »Izid ni potrjen«');
    assert.equal(await p.locator('#po-batch-discard').count(), 0);
    console.log('✅ UI: zasedenost, varno nadaljevanje z istim ključem in neznani 503.');
  } finally { await browser.close(); }
})().catch((e) => { console.error('❌', e); process.exitCode = 1; });
