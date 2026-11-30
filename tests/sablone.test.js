// v3.23: katalog šablon skice — monter ne začne s praznim listom.
// Preverja: 9 šablon v katalogu, vsaka vstavi obris + kote + opombo s pravili,
// količine v povzetku se ujemajo z geometrijo in merilo se prilega listu.
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 1100 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', (d) => d.accept());

  await page.goto(BASE);
  await page.fill('#email', 'rok@roksal.si');
  await page.fill('#password', 'demo123');
  await page.click('#login-btn');
  await page.waitForTimeout(2500);
  await page.goto(BASE + '/#/sketch');
  await page.waitForTimeout(2500);

  // ── 1) katalog
  const tpls = await page.$$eval('#sk-tpl [data-tpl]', (els) => els.map((e) => ({ key: e.dataset.tpl, label: e.textContent.trim() })));
  assert.strictEqual(tpls.length, 9, 'devet šablon v katalogu (najdenih ' + tpls.length + ')');
  ['terasa43', 'terasa64', 'ograja8', 'ograja90', 'stopnice5', 'klop2', 'fasadaOkno', 'napusc', 'prazna'].forEach((k) => {
    assert.ok(tpls.some((t) => t.key === k), 'šablona ' + k + ' je v katalogu');
  });
  const h = await page.$eval('#sk-tpl [data-tpl="terasa43"]', (e) => e.getBoundingClientRect().height);
  assert.ok(h >= 44, 'gumb šablone je velik (min 44 px, izmerjeno ' + Math.round(h) + ')');
  console.log('  ✔ katalog: 9 šablon, veliki gumbi (' + Math.round(h) + ' px)');

  // ── 2) terasa 4 × 3 m: obris + 20 desk + koti
  await page.click('#sk-tpl [data-tpl="terasa43"]');
  await page.waitForTimeout(900);
  const t1 = await page.evaluate(() => ({
    els: SK.elements.length,
    rects: SK.elements.filter((e) => e.type === 'rect').length,
    boards: SK.elements.filter((e) => e.type === 'board').length,
    dims: SK.elements.filter((e) => e.type === 'dim').map((e) => e.value),
    texts: SK.elements.filter((e) => e.type === 'text').map((e) => e.text),
    notes: SK.notes, title: SK.title, system: SK.system,
    scale: SK.setup.px_per_m,
    widthPx: Math.max(...SK.elements.map((e) => Math.max(e.x1 || 0, e.x2 || 0, e.x || 0))),
  }));
  assert.strictEqual(t1.rects, 1, 'obris terase');
  assert.strictEqual(t1.boards, 20, '20 desk po 15 cm (najdenih ' + t1.boards + ')');
  assert.deepStrictEqual(t1.dims.sort((a, b) => a - b), [300, 400], 'koti 400 in 300');
  assert.ok(t1.texts.some((x) => x.includes('reža 6 mm')), 'opomba o reži ob zidu');
  assert.ok(t1.notes.includes('V1'), 'opomba s pravili pritrditve');
  assert.strictEqual(t1.title, 'Terasa 4 × 3 m', 'naslov prevzet iz šablone');
  assert.ok(t1.widthPx < 1400, 'šablona se prilega listu (širina ' + Math.round(t1.widthPx) + ' px)');
  const sum = await page.$eval('#sk-sum', (e) => e.innerText);
  assert.ok(/20/.test(sum), 'povzetek pokaže 20 desk');
  console.log('  ✔ terasa: obris + 20 desk + koti 400/300 + opomba + povzetek');

  // ── 3) ograja 8 m: stebri na 130 cm
  await page.click('#sk-tpl [data-tpl="ograja8"]');
  await page.waitForTimeout(800);
  const t2 = await page.evaluate(() => ({
    posts: SK.elements.filter((e) => e.type === 'post').length,
    dims: SK.elements.filter((e) => e.type === 'dim').map((e) => e.value),
    title: SK.title,
  }));
  assert.ok(t2.posts >= 7, 'ograja 8 m ima vsaj 7 stebrov (najdenih ' + t2.posts + ')');
  const gaps = await page.evaluate(() => {
    const xs = SK.elements.filter((e) => e.type === 'post').map((e) => e.x).sort((a, b) => a - b);
    return xs.slice(1).map((x, i) => x - xs[i]);
  });
  const maxGap = Math.max(...gaps), minGap = Math.min(...gaps);
  assert.ok(maxGap - minGap <= 1.5, 'stebri so enakomerno (razlika ' + (maxGap - minGap).toFixed(1) + ' px)');
  assert.ok(Math.abs((maxGap / 0.8) - 130) <= 20, 'polje ≤ 130 cm (izmerjeno ' + Math.round(maxGap / 0.8) + ' cm)');
  assert.deepStrictEqual(t2.dims, [800], 'kot 800');
  assert.strictEqual(t2.title, 'Ograja 8 m ravna', 'naslov se zamenja s šablono');
  console.log('  ✔ ograja: ' + t2.posts + ' stebrov + kot 800');

  // ── 4) stopnice in fasada: obris + koti + opombe
  await page.click('#sk-tpl [data-tpl="stopnice5"]');
  await page.waitForTimeout(800);
  const t3 = await page.evaluate(() => ({
    rects: SK.elements.filter((e) => e.type === 'rect').length,
    dims: SK.elements.filter((e) => e.type === 'dim').map((e) => e.value).sort((a, b) => a - b),
    notes: SK.notes,
  }));
  assert.strictEqual(t3.rects, 5, '5 stopnic');
  assert.deepStrictEqual(t3.dims, [85, 150], 'koti 85 (5×17) in 150 (5×30)');
  assert.ok(t3.notes.includes('17'), 'opomba navaja višino stopnice');
  await page.click('#sk-tpl [data-tpl="fasadaOkno"]');
  await page.waitForTimeout(800);
  const t4 = await page.evaluate(() => ({
    rects: SK.elements.filter((e) => e.type === 'rect').length,
    notes: SK.notes,
  }));
  assert.strictEqual(t4.rects, 2, 'stena + odprtina');
  assert.ok(t4.notes.includes('morale'), 'opomba navaja morale');
  console.log('  ✔ stopnice (5 × 17/30) + fasada (stena + odprtina + morale)');

  // ── 5) prazna mreža očisti list
  await page.click('#sk-tpl [data-tpl="prazna"]');
  await page.waitForTimeout(600);
  assert.strictEqual(await page.evaluate(() => SK.elements.length), 0, 'prazna mreža očisti risbo');
  console.log('  ✔ prazna mreža očisti list');

  assert.strictEqual(errors.length, 0, 'brez napak v konzoli: ' + errors.slice(0, 2).join(' | '));
  console.log('✅ v3.23 — katalog šablon skice: v redu');
  await browser.close();
})().catch((e) => { console.error('✘ ' + e.message); process.exit(1); });
