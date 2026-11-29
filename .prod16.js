const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  await p.goto('https://roksal-pisarna.vercel.app', { waitUntil: 'networkidle' });
  await p.fill('#email', 'rok@roksal.si');
  await p.fill('#password', 'demo123');
  await p.click('#login-btn');
  await p.waitForTimeout(2500);
  await p.goto('https://roksal-pisarna.vercel.app/#/workshop', { waitUntil: 'networkidle' });
  await p.waitForTimeout(2500);
  const ver = await p.evaluate(() => window.APP_VERSION || document.body.innerText.match(/v3\.\d+\.\d+/)?.[0]);
  const cards = await p.locator('.measure-card').count();
  const meta = cards ? (await p.locator('.measure-card .mc-meta').first().innerText()).replace(/\n/g, ' | ') : '—';
  console.log('verzija:', ver, '· kartic:', cards, '· meta:', meta);
  await p.screenshot({ path: 'shots/prod-v316-delavnica.png' });
  await p.locator('[data-sheet]').first().click();
  await p.waitForTimeout(1200);
  const [pop] = await Promise.all([p.waitForEvent('popup'), p.locator('#ws-cut').click()]);
  await pop.waitForLoadState('domcontentloaded');
  await pop.waitForTimeout(500);
  const body = await pop.locator('body').innerText();
  const res = {
    kerf: /debelina lista 3,2 mm/.test(body),
    odpad: /nerabni odpad/i.test(body),
    odrezki: /odrezki \(uporabno\)/i.test(body),
    kode: (body.match(/K-\d\d/g) || []).length,
    nalepke: await pop.locator('.lbl').count(),
    opozorila: await pop.locator('ul.san li').count(),
    opozoriloPrvo: ((await pop.locator('ul.san li').first().innerText().catch(() => '')) || '').slice(0, 110),
  };
  console.log('lista razreza prod:', JSON.stringify(res));
  await pop.screenshot({ path: 'shots/prod-v316-lista.png' });
  await pop.close();
  console.log('napake konzole:', errs.length, errs.slice(0, 2).join(' / '));
  await b.close();
})();
