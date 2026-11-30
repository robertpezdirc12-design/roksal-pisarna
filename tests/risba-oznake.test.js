// v3.21: tehnična risba in meritveni list morata imeti kote in shemo »kako meriti«.
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 1100 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(BASE);
  await page.fill('#email', 'rok@roksal.si');
  await page.fill('#password', 'demo123');
  await page.click('#login-btn');
  await page.waitForTimeout(2500);

  // ── 1) delavniška risba
  await page.goto(BASE + '/#/workshop');
  await page.waitForTimeout(2500);
  const sheetBtn = await page.$('[data-sheet]');
  assert.ok(sheetBtn, 'gumb za risbo je na voljo');
  await sheetBtn.click();
  await page.waitForTimeout(2500);
  const svg = await page.$('svg[aria-label^="Delavniška"]');
  assert.ok(svg, 'risba se odpre');
  const texts = await page.$$eval('svg[aria-label^="Delavniška"] text', (els) => els.map((e) => e.textContent.trim()));
  const has = (needle) => texts.some((t) => t.includes(needle));

  assert.ok(has('Mere v mm'), 'glava lista pove, da so mere v mm');
  // v3.22: sloj pritrdil — koda V1 … V3, tabela in detajl
  assert.ok(has('PRITRDILA — KJE IN KAKO'), 'tabela pritrdil na listu');
  assert.ok(has('DETAJL A'), 'detajl pritrditve na listu');
  ['V1', 'V2', 'V3'].forEach((code) => assert.ok(texts.includes(code), 'koda ' + code + ' je na risbi'));
  assert.ok(has('na vsakem križišču'), 'tabela pove, kje je spona');
  assert.ok(has('Turbo vijak 6,7×80'), 'tabela navaja turbo vijak za beton');
  assert.ok(has('Spona + inox vijak 3,9×32'), 'tabela navaja spono z vijakom');
  // kotna veriga razmikov nosilcev
  const chain = texts.filter((t) => t === '400').length;
  assert.ok(chain >= 6, 'kotna veriga razmikov nosilcev (najdenih ' + chain + ' kot 400)');
  assert.ok(has('deska') && has('(vodoravno)'), 'oznaka deske z izvodom');
  assert.ok(has('podložna letev 40×30 (prečno)'), 'oznaka podložne letve z izvodom');
  assert.ok(has('reža'), 'oznaka reže');
  // prerez v pravih razmerjih + višina sestave
  ['višina sestave', 'distančnik', 'levtev 40×30', 'deska 150×25'].forEach((n) => {
    assert.ok(has(n), 'prerez vsebuje »' + n + '«');
  });
  ['25', '30'].forEach((n) => assert.ok(texts.includes(n), 'kot debeline ' + n + ' mm v prerezu'));
  // naslovni blok: revizija in veljavnost se ne prekrivata (ločeni vrstici)
  assert.ok(has('R1'), 'naslovni blok navaja revizijo');
  assert.ok(texts.some((t) => /IZDANO|osnutek/i.test(t)), 'naslovni blok navaja veljavnost');
  console.log('  ✔ risba: kote razmikov, izvode, prerez z debelinami in naslovni blok');

  // ── 2) meritveni list: shema »kako meriti«
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  await page.goto(BASE + '/#/forms');
  await page.waitForTimeout(1500);
  const previews = await page.$$('button:has-text("Predogled")');
  assert.ok(previews.length >= 3, 'trije meritveni listi');
  await previews[1].click(); // Terasa
  await page.waitForTimeout(1500);
  const sheetHtml = await page.$eval('.fm-sheet', (e) => e.innerText);
  assert.ok(sheetHtml.includes('KAKO MERITI') || sheetHtml.includes('Kako meriti'), 'list ima shemo »kako meriti«');
  assert.ok(sheetHtml.includes('DOLŽINA'), 'shema označi dolžino');
  assert.ok(sheetHtml.includes('GLOBINA'), 'shema označi globino');
  assert.ok(sheetHtml.includes('nosilci prečno'), 'shema pokaže smer nosilcev');
  assert.ok(sheetHtml.includes('Diagonali'), 'list zahteva kontrolo diagonal');
  console.log('  ✔ meritveni list: shema z dolžino, globino, nosilci in kontrolo diagonal');

  assert.strictEqual(errors.length, 0, 'brez napak v konzoli: ' + errors.slice(0, 2).join(' | '));
  console.log('✅ v3.21/v3.22 — oznake na risbah, shema meritvenega lista in sloj pritrdil: v redu');
  await browser.close();
})().catch((e) => { console.error('✘ ' + e.message); process.exit(1); });
