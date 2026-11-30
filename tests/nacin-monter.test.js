// v3.25: Način Monter — vodeni meritev v treh korakih.
// Preverja: korake, velike gumbe, vnos mer, sprotni izračun, kljukice kot pogoj
// za zaključek, »pokaži mi« z detajlom pritrditve in shranjevanje načrta.
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', (d) => d.accept());

  await page.goto(BASE);
  await page.fill('#email', 'rok@roksal.si');
  await page.fill('#password', 'demo123');
  await page.click('#login-btn');
  await page.waitForTimeout(2500);

  // ── 1) navigacija in korak 1
  const navHref = await page.$eval('[data-nav="monter"]', (e) => e.getAttribute('href'));
  assert.strictEqual(navHref, '#/monter', 'Način Monter je v meniju');
  await page.goto(BASE + '/#/monter');
  await page.waitForTimeout(2200);
  const steps = await page.$$eval('#mo-steps .mo-step', (e) => e.map((x) => x.textContent.trim().replace(/\s+/g, ' ')));
  assert.strictEqual(steps.length, 3, 'trije koraki');
  const sys = await page.$$eval('[data-sys]', (e) => e.map((x) => x.dataset.sys));
  ['terasa', 'ograja', 'fasada', 'stopnice', 'klop'].forEach((k) => assert.ok(sys.includes(k), 'kartica ' + k));
  const h = await page.$eval('[data-sys="terasa"]', (e) => e.getBoundingClientRect().height);
  assert.ok(h >= 90, 'kartica sistema je velika (' + Math.round(h) + ' px)');
  console.log('  ✔ korak 1: 5 velikih kartic (' + Math.round(h) + ' px), 3 koraki');

  // ── 2) mere: +/– in sprotni izračun
  await page.click('[data-sys="terasa"]');
  await page.waitForTimeout(800);
  const before = await page.$eval('input[data-mo="length_cm"]', (e) => Number(e.value));
  await page.click('[data-inc="length_cm"]');
  await page.waitForTimeout(250);
  const after = await page.$eval('input[data-mo="length_cm"]', (e) => Number(e.value));
  assert.strictEqual(after, before + 5, 'gumb + poveča dolžino za 5 cm');
  const sum = await page.$eval('#mo-sum', (e) => e.innerText);
  assert.ok(/Kosov\s+\d+/.test(sum), 'povzetek pokaže število kosov');
  assert.ok(/V1/.test(sum), 'povzetek navaja pritrdila (V1)');
  const mini = await page.$('#mo-preview svg');
  assert.ok(mini, 'predogled risbe se izriše');
  console.log('  ✔ korak 2: +/– deluje, povzetek in predogled se osvežita');

  // ── 3) korak 3: kljukice, pokaži mi
  await page.click('[data-goto="3"]');
  await page.waitForTimeout(800);
  const checks = await page.$$('[data-check]');
  assert.strictEqual(checks.length, 4, 'štiri kljukice za teraso');
  assert.strictEqual(await page.$eval('#mo-finish', (e) => e.disabled), true, 'zaključek je zaklenjen brez kljukic');
  await page.click('[data-fx="V1"]');
  await page.waitForTimeout(500);
  const card = await page.$eval('.mo-fxcard', (e) => e.innerText);
  ['Kje', 'Razmak', 'Sveder'].forEach((k) => assert.ok(card.includes(k), 'pokaži mi navaja »' + k + '«'));
  assert.ok(await page.$('.mo-fxdraw svg'), 'pokaži mi ima detajl pritrditve');
  for (const c of await page.$$('[data-check]')) await c.check();
  await page.waitForTimeout(300);
  assert.strictEqual(await page.$eval('#mo-finish', (e) => e.disabled), false, 'po vseh kljukicah je zaključek mogoč');
  console.log('  ✔ korak 3: kljukice zaklepajo zaključek, »pokaži mi« ima navodilo + detajl');

  // ── 4) shranjevanje načrta (in čiščenje za seboj)
  const beforeCount = await page.evaluate(() => (S.data.drawings || []).length);
  await page.click('#mo-finish');
  await page.waitForTimeout(2500);
  const saved = await page.evaluate(() => (S.data.drawings || []).length);
  assert.ok(saved === beforeCount + 1, 'načrt je shranjen v Delavnico (' + beforeCount + ' → ' + saved + ')');
  const newId = await page.evaluate(() => (S.data.drawings[0] || {}).id);
  const sys2 = await page.evaluate(() => (S.data.drawings[0] || {}).system);
  assert.strictEqual(sys2, 'terasa', 'shranjen načrt ima sistem terasa');
  await page.evaluate((id) => api(`/drawings/${id}`, { method: 'DELETE' }).catch(() => {}), newId);
  console.log('  ✔ shranjevanje: načrt nastane v Delavnici (testni zapis počiščen)');

  // ── 5) telefon: veliki gumbi in ena kolona
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { location.hash = '#/dashboard'; });
  await page.waitForTimeout(900);
  await page.evaluate(() => { location.hash = '#/monter'; });
  await page.waitForTimeout(1600);
  if (await page.$('#mo-reset')) { await page.click('#mo-reset'); await page.waitForTimeout(700); }
  await page.click('[data-sys="stopnice"]');
  await page.waitForTimeout(700);
  const bh = await page.$eval('[data-inc="height_cm"]', (e) => e.getBoundingClientRect().height);
  assert.ok(bh >= 48, 'gumb + na telefonu ≥ 48 px (' + Math.round(bh) + ')');
  const cols = await page.$eval('.mo-two', (e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
  assert.strictEqual(cols, 1, 'na telefonu je ena kolona');
  console.log('  ✔ telefon (390 px): ena kolona, gumbi ' + Math.round(bh) + ' px');

  assert.strictEqual(errors.length, 0, 'brez napak v konzoli: ' + errors.slice(0, 2).join(' | '));
  console.log('✅ v3.25 — Način Monter: v redu');
  await browser.close();
})().catch((e) => { console.error('✘ ' + e.message); process.exit(1); });
