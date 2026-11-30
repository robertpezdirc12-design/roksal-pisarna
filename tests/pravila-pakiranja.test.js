// v3.26: pravila WoodCore + naročilo po pakiranjih.
// Preverja: (1) pravila se izpišejo in opozorijo (okrogle cevi, korito),
// (2) mere se ne ponastavijo več ob osvežitvi (moEnsure), (3) zaokroževanje
// na pakiranja, (4) maso pošiljke, (5) telefon brez prelivanja.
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
  await page.waitForTimeout(2400);
  await page.goto(BASE + '/#/monter');
  await page.waitForTimeout(2000);

  // ── 1) mere se ne ponastavijo (v3.25 je MO.d ob vsakem moRefresh izgubil vnos)
  await page.click('[data-sys="ograja"]');
  await page.waitForTimeout(700);
  const inp = 'input[data-mo="length_cm"]';
  await page.fill(inp, '2400');
  await page.waitForTimeout(400);
  const persisted = await page.evaluate(() => Number(MO.d.length_cm));
  assert.strictEqual(persisted, 2400, 'vnešena dolžina ostane v modelu (bilo ' + persisted + ')');
  const sum1 = await page.$eval('#mo-sum', (e) => e.innerText);
  assert.ok(/Kosov\s+\d+/.test(sum1), 'povzetek se izračuna iz vnesenih mer');
  console.log('  ✔ vnos mer se ne ponastavi več (2400 cm ostane v modelu)');

  // ── 2) pravila: privzeto vse v redu
  await page.click('[data-goto="3"]');
  await page.waitForTimeout(800);
  let rules = await page.$$eval('.mo-rule', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ')));
  assert.ok(rules.length >= 5, 'izpiše se vsaj 5 pravil (' + rules.length + ')');
  const labels = rules.join(' | ');
  ['Reža med deskami', 'Razmak stebrov', 'Ročaj', 'Romb', 'Podlaga'].forEach((k) => assert.ok(labels.includes(k), 'pravilo »' + k + '«'));
  assert.strictEqual(await page.$$eval('.mo-rule.bad', (e) => e.length), 0, 'privzeto ni opozoril');
  console.log('  ✔ ' + rules.length + ' pravil, brez opozoril pri privzetih merah');

  // ── 3) opozorili: okrogle cevi in korito
  await page.click('[data-goto="2"]');
  await page.waitForTimeout(600);
  await page.selectOption('select[data-mo="support"]', 'okrogle');
  await page.selectOption('select[data-mo="trough"]', 'da');
  await page.waitForTimeout(500);
  assert.strictEqual(await page.evaluate(() => MO.d.support), 'okrogle', 'izbira podlage se shrani');
  await page.click('[data-goto="3"]');
  await page.waitForTimeout(800);
  const bad = await page.$$eval('.mo-rule.bad', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ')));
  assert.strictEqual(bad.length, 1, 'okrogle cevi = eno opozorilo (imamo ' + bad.length + ')');
  assert.ok(/NI dovoljena/.test(bad[0]), 'opozorilo pove, da okrogle cevi niso dovoljene');
  const all = await page.$$eval('.mo-rule', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ')).join(' | '));
  assert.ok(/70 cm/.test(all), 'korito navaja konstrukcijo na 70 cm');
  console.log('  ✔ opozorilo za okrogle cevi + pravilo za korito (70 cm)');

  // ── 4) naročilo: pakiranja in masa
  const rows = await page.$$eval('.mo-order tbody tr', (e) => e.map((x) => ({
    code: x.children[0].innerText.trim(),
    qty: Number(x.children[2].innerText.replace(/\s/g, '')),
    order: Number(x.children[3].innerText.replace(/\s/g, '')),
    text: x.innerText.replace(/\s+/g, ' '),
  })));
  assert.ok(rows.length >= 6, 'naročilo ima vsaj 6 vrstic (' + rows.length + ')');
  rows.forEach((r) => assert.ok(r.order >= r.qty, `${r.code}: naročilo ${r.order} ≥ minimum ${r.qty}`));
  const packed = rows.filter((r) => /×/.test(r.text));
  assert.ok(packed.length >= 2, 'vsaj dve postavki sta zaokroženi na pakiranje');
  const mass = await page.$eval('.mo-ship', (e) => e.innerText.replace(/\s+/g, ' '));
  assert.ok(/Masa palic/.test(mass) && /\d+ kg/.test(mass), 'izpiše se masa pošiljke (' + mass + ')');
  assert.ok(/predpostavka/i.test(await page.$eval('.mo-rulescard', (e) => e.innerText)), 'pakiranja so označena kot predpostavka');
  console.log('  ✔ naročilo: ' + rows.length + ' vrstic, ' + packed.length + ' na pakiranje, masa ' + mass.match(/(\d+) kg/)[1] + ' kg');

  // ── 5) matematika pakiranj (isti vir kot delavnica)
  const pack = await page.evaluate(() => ({
    a: wsPacks(440, 'spona'),
    b: wsPacks(165, 'vijak42'),
    c: wsPacks(0, 'spona'),
  }));
  assert.strictEqual(pack.a.order, 500, '440 spon → 500 kos');
  assert.ok(/2 × 200 \+ 1 × 100/.test(pack.a.text), 'zapis 2 × 200 + 1 × 100 (' + pack.a.text + ')');
  assert.strictEqual(pack.b.order, 200, '165 vijakov → 200 kos');
  assert.strictEqual(pack.c.order, 0, 'nič kosov → nič naročila');
  console.log('  ✔ pakiranja: 440 → ' + pack.a.text + ', 165 → ' + pack.b.text);

  // ── 6) terasa: pravilo o razmiku nosilcev opozori pri 40 cm
  await page.click('#mo-reset');           // glava: »Začni znova« → korak 1
  await page.waitForSelector('[data-sys="terasa"]', { timeout: 20000 });
  await page.click('[data-sys="terasa"]');
  await page.waitForTimeout(800);
  await page.click('[data-goto="3"]');
  await page.waitForTimeout(800);
  const deckBad = await page.$$eval('.mo-rule.bad', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ')));
  assert.strictEqual(deckBad.length, 1, 'pri 40 cm nosilcev je eno opozorilo');
  assert.ok(/Nosilci na 40 cm/.test(deckBad[0]), 'opozorilo navaja razmik 40 cm');
  await page.fill(inp, '600').catch(() => {});
  console.log('  ✔ terasa: opozorilo o razmiku nosilcev (33–35 cm)');

  // ── 7) telefon: ena kolona, brez prelivanja
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1200);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(over <= 2, 'na telefonu ni vodoravnega prelivanja (' + over + ' px)');
  const ruleW = await page.$eval('.mo-order', (e) => e.getBoundingClientRect().width);
  assert.ok(ruleW <= 390, 'tabela naročila se prilega zaslonu (' + Math.round(ruleW) + ' px)');
  console.log('  ✔ telefon (390 px): brez prelivanja, tabela ' + Math.round(ruleW) + ' px');

  assert.strictEqual(errors.length, 0, 'brez napak v konzoli: ' + errors.slice(0, 2).join(' | '));
  console.log('✅ v3.26 — pravila WoodCore in naročilo po pakiranjih: v redu');
  await browser.close();
})().catch((e) => { console.error('✘ ' + e.message); process.exit(1); });
