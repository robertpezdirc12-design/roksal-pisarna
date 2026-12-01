// v3.43: PWA — ikona na zaslonu (manifest + ikone), delo brez povezave (service worker)
// in pas »Na voljo je nova različica«, ki stare različice nikoli ne zamenja tiho.
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

const get = async (p) => {
  const r = await fetch(BASE + p);
  return { status: r.status, type: r.headers.get('content-type') || '', body: await r.text() };
};

(async () => {
  // ── 1. manifest in ikone ────────────────────────────────────────────────
  const man = await get('/manifest.webmanifest');
  assert.equal(man.status, 200, 'manifest je na voljo');
  assert(/manifest\+json/.test(man.type), 'manifest ima pravo vsebinsko vrsto: ' + man.type);
  const m = JSON.parse(man.body);
  assert.equal(m.lang, 'sl', 'manifest je v slovenščini');
  assert.equal(m.display, 'standalone', 'ikona na zaslonu, ne zavihka: ' + m.display);
  assert(m.name && m.short_name, 'ime in kratko ime');
  assert.equal(m.theme_color, '#b45309', 'barva vratu je Roksalova');
  const sizes = (m.icons || []).map((i) => i.sizes);
  assert(sizes.includes('192x192') && sizes.includes('512x512'), 'ikoni 192 in 512: ' + sizes.join(', '));
  assert((m.icons || []).some((i) => i.purpose === 'maskable'), 'maskabilna ikona za Android');

  for (const ic of m.icons) {
    const r = await fetch(BASE + '/' + ic.src);
    assert.equal(r.status, 200, 'ikona je na voljo: ' + ic.src);
    assert(/image\/png/.test(r.headers.get('content-type')), 'ikona je PNG: ' + ic.src);
    const len = (await r.arrayBuffer()).byteLength;
    assert(len > 800, 'ikona ni prazna: ' + ic.src + ' (' + len + ' B)');
  }

  // ── 2. service worker: različica predpomnilnika se ujema z aplikacijo ───
  const sw = await get('/sw.js');
  assert.equal(sw.status, 200, 'service worker je na voljo');
  const appJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
  const appVer = (appJs.match(/APP_VERSION = '([^']+)'/) || [])[1];
  assert(appVer, 'v app.js je zapisana različica');
  const cacheVer = (sw.body.match(/const CACHE = 'roksal-([^']+)'/) || [])[1];
  assert.equal(cacheVer, appVer, `predpomnilnik (${cacheVer}) se mora ujemati z različico aplikacije (${appVer})`);
  const extra = (sw.body.match(/const EXTRA = \[([\s\S]*?)\];/) || [])[1] || '';
  assert(extra && !/api/.test(extra), 'v predpomnjenih datotekah ni zaledja (samo lupina)');
  assert(/shellUrls\(html\)/.test(sw.body), 'seznam za predpomnilnik se prebere iz index.html');
  assert(/pathname\.startsWith\('\/api\/'\)/.test(sw.body), 'service worker zaledje izrecno obide');

  // ── 3. v brskalniku: registracija, delo brez povezave, pas za osvežitev ──
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message)));
  try {
    await page.goto(BASE, { waitUntil: 'networkidle' });
    const reg = await page.evaluate(async () => {
      const r = await navigator.serviceWorker.ready;
      return { scope: r.scope, state: r.active && r.active.state };
    });
    assert(/\/$/.test(reg.scope), 'service worker pokriva celotno aplikacijo: ' + reg.scope);
    assert.equal(reg.state, 'activated', 'service worker je aktiven');

    // po enem obisku mora stran delovati tudi brez povezave
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    assert(await page.evaluate(() => !!navigator.serviceWorker.controller), 'stran ima service worker');

    await ctx.setOffline(true);
    let offlineLoaded = true;
    try {
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 });
    } catch (e) {
      offlineLoaded = false;
    }
    await page.waitForTimeout(1200);
    assert(offlineLoaded, 'stran se naloži tudi brez povezave');
    const offlineState = await page.evaluate(() => ({
      title: document.title,
      root: (document.getElementById('root') || {}).childElementCount || 0,
      api: null,
    }));
    assert(/Roksal/.test(offlineState.title), 'brez povezave se pokaže naša stran, ne napaka brskalnika: ' + offlineState.title);
    assert(offlineState.root > 0, 'brez povezave se izriše vsebina (ne prazna stran)');
    const apiOffline = await page.evaluate(() => fetch('/api/health').then((r) => 'ok-' + r.status).catch(() => 'ni zaledja'));
    assert.equal(apiOffline, 'ni zaledja', 'zaledje se ne predpomnilni in brez povezave ne laže, da je na voljo');
    await ctx.setOffline(false);

    // ── 4. pas za novo različico ─────────────────────────────────────────
    await page.evaluate(() => window.pwaShowUpdate());
    const bar = page.locator('#pwa-bar');
    assert.equal(await bar.count(), 1, 'pas za novo različico se prikaže');
    const barTxt = (await bar.innerText()).replace(/\n/g, ' ');
    assert(/Na voljo je nova različica/.test(barTxt), 'pas pove, kaj se dogaja: ' + barTxt);
    assert(/Osveži/.test(barTxt) && /Pozneje/.test(barTxt), 'pas ima obe poti — osveži in pozneje: ' + barTxt);
    // »Pozneje« ne osveži strani, pas samo izgine — delo se nadaljuje
    await page.locator('#pwa-bar button', { hasText: 'Pozneje' }).click();
    await page.waitForTimeout(300);
    assert.equal(await page.locator('#pwa-bar').count(), 0, 's »Pozneje« pas izgine, stran ostane');

    assert.deepEqual(errs, [], 'brez napak v konzoli: ' + errs.join(' | '));
    console.log('✅ v3.43: PWA — manifest in ikone, delo brez povezave, pas za novo različico (nikoli tiha zamenjava).');
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
