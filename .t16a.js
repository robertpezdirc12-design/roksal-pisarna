const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  await p.goto('http://localhost:3000', { waitUntil: 'networkidle' });
  await p.fill('#email', 'rok@roksal.si');
  await p.fill('#password', 'demo123');
  await p.click('#login-btn');
  await p.waitForTimeout(1800);
  await p.goto('http://localhost:3000/#/workshop', { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);

  const cards = await p.locator('.measure-card').count();
  const wasteLine = (await p.locator('.measure-card .mc-meta').first().innerText()).replace(/\n/g, ' | ');
  console.log('kartic:', cards, '· meta:', wasteLine);

  // odpri risbo prvega načrta
  await p.locator('[data-sheet]').first().click();
  await p.waitForTimeout(900);
  const hasCut = await p.locator('#ws-cut').count();
  console.log('gumb lista razreza:', hasCut === 1);

  // popup z listo razreza + nalepkami
  const [pop] = await Promise.all([
    p.waitForEvent('popup'),
    p.locator('#ws-cut').click(),
  ]);
  await pop.waitForLoadState('domcontentloaded');
  await pop.waitForTimeout(400);
  const title = await pop.title();
  const body = await pop.locator('body').innerText();
  const checks = {
    naslov: /Lista razreza/.test(title),
    kerf: /debelina lista 3,2 mm/.test(body),
    kpiOdpad: /ODPADEK/i.test(body),
    kpiKerf: /REZI \(KERF\)/i.test(body),
    kpiOdrezki: /ODREZKI/i.test(body),
    kode: /K-0\d/.test(body),
    nalepke: (await pop.locator('.lbl').count()),
    vrsticPalic: (await pop.locator('tbody tr').count()),
    opozorila: (await pop.locator('ul.san li').count()),
  };
  console.log('lista razreza:', JSON.stringify(checks));
  await pop.screenshot({ path: 'shots/v316-lista-razreza.png', fullPage: false });
  const lblCount = await pop.locator('.lbl').count();
  await pop.evaluate(() => { const g = document.querySelector('.lbl-grid'); if (g) g.scrollIntoView(); });
  await pop.screenshot({ path: 'shots/v316-nalepke.png', fullPage: true });
  console.log('nalepk skupaj:', lblCount);
  await pop.close();

  // urejevalnik: panel v živo
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  await p.locator('[data-edit]').first().click();
  await p.waitForTimeout(900);
  const calc = await p.locator('#ws-calc').innerText();
  console.log('panel:', calc.replace(/\n/g, ' | ').slice(0, 420));
  await p.screenshot({ path: 'shots/v316-editor-panel.png' });
  console.log('napake konzole:', errs.length, errs.slice(0, 3).join(' / '));
  await b.close();
})();
