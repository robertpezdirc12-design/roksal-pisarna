const { chromium, devices } = require('playwright');
const BASE = 'https://roksal-pisarna-robertpezdirc12-designs-projects.vercel.app';
(async () => {
  const br = await chromium.launch();
  const errs = [];
  const ctx = await br.newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('CONSOLE ' + m.text().slice(0, 140)); });
  await p.goto(BASE);
  await p.fill('#email', 'rok@roksal.si'); await p.fill('#password', 'demo123'); await p.click('#login-btn');
  await p.waitForTimeout(4500);
  const pulse = await p.textContent('#view');
  console.log('kartica S terena:', /S terena/.test(pulse));
  await p.evaluate(() => { location.hash = '#/garancije'; });
  await p.waitForTimeout(3500);
  await p.screenshot({ path: 'shots/prod-prijave.png' });
  // odpri rešeno prijavo
  await p.locator('[data-cl-open]').first().click();
  await p.waitForTimeout(2200);
  await p.click('#cl-notify');
  await p.waitForTimeout(1200);
  await p.fill('#nt-to', 'stranka@example.com');
  await p.click('#nt-send');
  await p.waitForTimeout(4000);
  const link = await p.inputValue('#nt-link').catch(() => '');
  console.log('povezava:', link);
  await p.screenshot({ path: 'shots/prod-obvestilo.png' });
  // javna stran v svežem kontekstu (brez piškotkov)
  const anon = await br.newContext({ ...devices['iPhone 13'] });
  const a = await anon.newPage();
  a.on('pageerror', (e) => errs.push('PUBLIC PAGEERROR ' + e.message));
  await a.goto(link, { waitUntil: 'networkidle' });
  const txt = await a.textContent('body');
  console.log('javna stran (telefon):', /Garancijska prijava GP-2026-002/.test(txt), '| rešitev:', /Odgovor Roksala/i.test(txt), '| obveščeno:', /obveščeni|Obveščeno/i.test(txt));
  await a.screenshot({ path: 'shots/prod-prijava-telefon.png', fullPage: true });
  console.log('napake:', errs.length ? errs : 'brez');
  await br.close();
})();
