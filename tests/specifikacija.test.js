// v3.27: specifikacija materiala — samostojen dokument (A4, 2 strani).
// Preverja vsebino, povezavo z risbo (ista številka), tisk/PDF in prenos HTML.
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(BASE);
  await page.fill('#email', 'rok@roksal.si');
  await page.fill('#password', 'demo123');
  await page.click('#login-btn');
  await page.waitForTimeout(2400);
  await page.goto(BASE + '/#/monter');
  await page.waitForTimeout(2000);

  // ── ograja (največ pravil in pritrdil)
  await page.click('[data-sys="ograja"]');
  await page.waitForTimeout(800);
  await page.click('[data-goto="3"]');
  await page.waitForTimeout(900);

  // ── 1) gumb odpre dokument
  const [pop] = await Promise.all([ctx.waitForEvent('page'), page.click('#mo-spec')]);
  await pop.waitForLoadState('domcontentloaded');
  await pop.waitForTimeout(600);
  const text = await pop.evaluate(() => document.body.innerText.replace(/\u00a0/g, ' '));
  assert.ok(/ROKSAL/.test(text) && /SPECIFIKACIJA MATERIALA/i.test(text), 'glava dokumenta');
  const code = (text.match(/SP-[A-Z]{3}-\d{4}-\d{3}/) || [])[0];
  assert.ok(code, 'številka specifikacije (SP-…) je izpisana');
  assert.ok(/Datum: \d{1,2}\. \d{1,2}\. \d{4}/.test(text), 'datum je izpisan');
  console.log('  ✔ dokument odprt, številka ' + code);

  // ── 2) izmera in izračun
  const dims = await pop.evaluate(() => [...document.querySelectorAll('.kv')][0].innerText);
  assert.ok(/1800 cm/.test(dims) && /110 cm/.test(dims) && /120 cm/.test(dims), 'izmera (dolžina, višina, razmik)');
  const calc = await pop.evaluate(() => [...document.querySelectorAll('.kv')][1].innerText);
  assert.ok(/Kosov skupaj/.test(calc) && /Masa palic/.test(calc) && /Skupaj \(ocena\)/.test(calc), 'izračun (kosi, masa, cena)');
  assert.ok(/m²/.test(calc), 'površina v m²');
  console.log('  ✔ izmera + izračun (kosi, površina, masa, cena)');

  // ── 3) pravila
  const rules = await pop.$$eval('.rules tr', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ')));
  assert.ok(rules.length >= 5, 'pravila so v dokumentu (' + rules.length + ')');
  assert.ok(rules.every((r) => /^✓|^⚠/.test(r)), 'vsako pravilo ima oznako ✓/⚠');
  assert.ok(/VSE V REDU/.test(text), 'pri privzetih merah piše, da je vse v redu');
  console.log('  ✔ ' + rules.length + ' pravil z oznakami');

  // ── 4) naročilo + pritrdila + masa
  const ord = await pop.$$eval('.ord:not(.fx) tbody tr', (e) => e.map((x) => ({
    code: x.children[0].innerText.trim(),
    qty: Number(x.children[2].innerText.replace(/\s/g, '')),
    order: Number(x.children[3].innerText.replace(/\s/g, '')),
  })));
  assert.ok(ord.length >= 6, 'naročilo ima vrstice (' + ord.length + ')');
  ord.forEach((r) => assert.ok(r.order >= r.qty, `${r.code}: naroči ${r.order} ≥ min ${r.qty}`));
  const fx = await pop.$$eval('.ord.fx tbody tr', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ')));
  const fxCount = await page.evaluate(() => moModel().fx.length);
  assert.strictEqual(fx.length, fxCount, 'pritrdila v dokumentu = pritrdila v modelu (' + fxCount + ')');
  assert.ok(fx.some((r) => /sveder/.test(r)), 'pri pritrdilih je naveden sveder');
  assert.ok(/Masa palic/.test(text) && /\d+ kg/.test(text), 'masa pošiljke');
  assert.ok(/†/.test(text) && /potrdi pri dobavitelju/.test(text), 'pakiranja so označena kot predpostavka');
  assert.ok(/niso statični izračun/.test(text), 'opomba: pravilnik ni statični izračun');
  console.log('  ✔ naročilo (' + ord.length + '), pritrdila (' + fx.length + '), masa, opombe');

  // ── 5) A4 + dva lista + prelom pred naročilom
  const css = await pop.$eval('style', (e) => e.textContent);
  assert.ok(/@page\s*\{\s*size:\s*A4 portrait/.test(css), 'stran je A4 pokončno');
  const pb = await pop.$$eval('.pb', (e) => e.length);
  assert.strictEqual(pb, 1, 'en prelom strani (2 lista)');
  const pages = await pop.evaluate(() => [...document.querySelectorAll('.pg')].map((e) => e.innerText.replace(/\s+/g, ' ')));
  assert.ok(pages.length === 2 && /Stran 1 \/ 2/.test(pages[0]) && /Stran 2 \/ 2/.test(pages[1]), 'oznaki strani 1/2 in 2/2');

  // PDF prek Chroma: natanko 2 strani
  await pop.emulateMedia({ media: 'print' });
  const buf = await pop.pdf({ format: 'A4', printBackground: true });
  const pageCount = (buf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  assert.strictEqual(pageCount, 2, 'PDF ima 2 strani (' + pageCount + ')');
  console.log('  ✔ A4 pokončno, PDF 2 strani, prelom pred naročilom');
  await pop.close();

  // ── 6) ista številka na risbi (dokument in risba se ujemata)
  const svg = await page.evaluate(() => { const { d, m } = moDrawing(); return buildWorkshopSvg(d, m); });
  assert.ok(svg.includes(code), 'risba nosi isto številko specifikacije (' + code + ')');
  assert.ok(/Specifikacija/.test(svg), 'naslovni blok ima vrstico »Specifikacija«');
  console.log('  ✔ risba in specifikacija imata isto številko');

  // ── 7) prenos HTML (deluje brez interneta)
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('#mo-spec-html')]);
  const name = dl.suggestedFilename();
  assert.ok(/-specifikacija\.html$/.test(name), 'ime prenosa (' + name + ')');
  const stream = await dl.createReadStream();
  let size = 0;
  for await (const chunk of stream) size += chunk.length;
  assert.ok(size > 4000, 'prenos ni prazen (' + size + ' B)');
  console.log('  ✔ prenos HTML: ' + name + ' (' + Math.round(size / 1024) + ' kB)');

  // ── 8) terasa ima svoj dokument (druga številka, druga vsebina)
  await page.click('#mo-reset');
  await page.waitForTimeout(600);
  await page.click('[data-sys="terasa"]');
  await page.waitForTimeout(700);
  await page.click('[data-goto="3"]');
  await page.waitForTimeout(700);
  const [pop2] = await Promise.all([ctx.waitForEvent('page'), page.click('#mo-spec')]);
  await pop2.waitForLoadState('domcontentloaded');
  await pop2.waitForTimeout(500);
  const t2 = await pop2.evaluate(() => document.body.innerText.replace(/\u00a0/g, ' '));
  assert.ok(/SP-TER-/.test(t2), 'terasa ima oznako SP-TER');
  assert.ok(/Terasa/.test(t2) && /35 cm/.test(t2), 'terasa v dokumentu navaja predlog 35 cm');
  assert.ok(/Razmik nosilcev/.test(t2), 'pravilo o razmiku nosilcev');
  await pop2.close();
  console.log('  ✔ terasa: lastna številka in predlog 35 cm');

  assert.strictEqual(errors.length, 0, 'brez napak v konzoli: ' + errors.slice(0, 2).join(' | '));
  console.log('✅ v3.27 — specifikacija materiala (A4, 2 strani): v redu');
  await browser.close();
})().catch((e) => { console.error('✘ ' + e.message); process.exit(1); });
