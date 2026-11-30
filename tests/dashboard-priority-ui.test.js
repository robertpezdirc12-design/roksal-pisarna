// Izolirani odgovori dnevnega povzetka; ne spreminja strežniških podatkov.
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
(async () => {
  const browser = await chromium.launch();
  for (const role of ['admin', 'racunovodja']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    let mode = 'ok';
    await page.route('**/api/digest', r => {
      if (mode === 'fail') return r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"Ni na voljo"}' });
      const n = mode === 'empty' ? 0 : 2;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ date:'2026-11-29', ponudbe:{brezOdgovora:n,najstarejsa:100}, prijave:{odprte:n,opomnik:1}, vracilaCakajo:n, zapadliRacuni:n, zapadliZnesek:100, odprtaSporocila:n, terminiDanes:[], ocene:{stevilo:0} }) });
    });
    await page.goto(BASE);
    await page.fill('#email', (role === 'admin' ? 'rok' : 'petra') + '@roksal.si');
    await page.fill('#password', 'demo123');
    await page.click('#login-btn');
    await page.waitForSelector('.dashboard-priorities .digest-card');
    const panel = page.locator('.dashboard-priorities');
    assert.match(await panel.innerText(), /Pregled za pisarno/);
    assert((await panel.boundingBox()).y < (await page.locator('.stat-grid').boundingBox()).y);
    assert.equal(await panel.locator('a[href="#/garancije"]').count(), role === 'admin' ? 1 : 0);
    assert.equal(await panel.locator('a[href="#/dan"]').count(), role === 'admin' ? 1 : 0);
    assert.equal(await panel.locator('a[href="#/invoices"]').count(), 1);
    assert.equal(await page.locator('.digest-card').count(), 1);
    mode = 'empty'; await page.evaluate(() => renderDashboard());
    assert.match(await panel.innerText(), /Ni odprtih postavk v tem pregledu/);
    assert.doesNotMatch(await panel.innerText(), /Vse je urejeno/);
    mode = 'fail'; await page.evaluate(() => renderDashboard());
    assert.match(await panel.innerText(), /Dnevnega povzetka ni bilo mogoče naložiti/);
    assert(await page.locator('.stat-grid').isVisible());
    mode = 'ok'; await page.click('#dash-retry-digest');
    await page.waitForSelector('.dashboard-priorities .digest-card');
    assert.match(await panel.innerText(), /Ponudbe za preverjanje odziva/);
    assert.deepEqual(errors, []);
    await context.close();
  }
  const monter = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await monter.newPage();
  await p.goto(BASE); await p.fill('#email', 'igor@roksal.si'); await p.fill('#password', 'demo123');
  await p.click('#login-btn'); await p.waitForSelector('#day-msg-quick');
  await p.evaluate(() => { location.hash = '#/dashboard'; });
  await p.getByText('Moji termini', { exact: true }).first().waitFor();
  assert.equal(await p.locator('.dashboard-priorities').count(), 0);
  assert.match(await p.locator('#view').innerText(), /Moji termini/);
  await monter.close();
  await browser.close();
  console.log('✅ Pisarniški pregled: prednost, pravice, prazno stanje, izpad in ponovni poskus.');
})().catch(e => { console.error(e); process.exit(1); });
