// v3.30: cene z enotami — €/m ↔ €/m² ↔ €/kos ↔ €/paket (P1-3).
// Preverja: (1) pretvorba med enotami ohrani skupni znesek, (2) cena iz knjige
// teče v izračun materiala, (3) »uporabi cene iz zadnje ponudbe« prepiše cene,
// (4) števec »ocenjeno X od Y postavk« pravilno pokaže manjkajoče cene.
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
  await page.goto(BASE + '/#/workshop');
  await page.waitForTimeout(2500);

  // ── 1) pretvorba enot: ista cena, drug zapis
  const conv = await page.evaluate(() => {
    localStorage.removeItem('roksal_pbook_v1');
    WS_PBOOK_CACHE = null;
    const k = 'deska140';
    const m = WS_P[k].eurM;                     // €/m iz registra
    const w = WS_W[k] / 1000;
    const barM = WS_P[k].stock / 1000;
    const pack = WS_BARPACK[k];
    return {
      eurM: m, w, barM, pack,
      m2: wsPriceIn(k, 'm2'), kos: wsPriceIn(k, 'kos'), paket: wsPriceIn(k, 'paket'),
      backM2: wsPriceBase(k, 'm2', wsPriceIn(k, 'm2')),
      backKos: wsPriceBase(k, 'kos', wsPriceIn(k, 'kos')),
      backPak: wsPriceBase(k, 'paket', wsPriceIn(k, 'paket')),
    };
  });
  assert.ok(Math.abs(conv.m2 - conv.eurM / conv.w) < 0.001, '€/m² ni cena/m ÷ širina');
  assert.ok(Math.abs(conv.kos - conv.eurM * conv.barM) < 0.001, '€/kos ni cena × dolžina palice');
  assert.ok(Math.abs(conv.paket - conv.kos * conv.pack) < 0.001, '€/paket ni kos × pakiranje');
  assert.ok(Math.abs(conv.backM2 - conv.eurM) < 0.001, 'povratna pretvorba €/m² se ne ujame');
  assert.ok(Math.abs(conv.backKos - conv.eurM) < 0.001, 'povratna pretvorba €/kos se ne ujame');
  assert.ok(Math.abs(conv.backPak - conv.eurM) < 0.001, 'povratna pretvorba €/paket se ne ujame');
  console.log(`  ✓ enote: ${conv.eurM} €/m = ${conv.m2.toFixed(1)} €/m² = ${conv.kos.toFixed(2)} €/kos = ${conv.paket.toFixed(2)} €/paket`);

  // ── 2) cena iz knjige gre v izračun materiala (in v razrez)
  const book = await page.evaluate(() => {
    const d = { system: 'terasa', sirina_cm: 600, globina_cm: 400, visina_cm: 0 };
    const before = wsCompute(d);
    const regM = WS_P.deska140.eurM;
    wsPBookSave({ deska140: { unit: 'm2', value: 120, src: 'ročno' } });
    const after = wsCompute(d);
    const impl = wsPriceBase('deska140', 'm2', 120);      // 120 €/m² × 0,15 m = 18 €/m
    return { before: before.material, after: after.material, regM, impl, usedM: after.bars.deska140.usedMm / 1000 };
  });
  assert.ok(Math.abs(book.impl - 18) < 0.001, 'preračun €/m² v €/m ni pravilen');
  const expectDiff = (18 - book.regM) * book.usedM;
  assert.ok(Math.abs((book.after - book.before) - expectDiff) < 1, `material se ne spremeni za pričakovani znesek (${book.before} → ${book.after})`);
  console.log(`  ✓ 120 €/m² = 18 €/m · material ${book.before} € → ${book.after} €`);

  // ── 3) cene iz zadnje ponudbe
  const quote = await page.evaluate(() => {
    WS_PBOOK_CACHE = null; localStorage.removeItem('roksal_pbook_v1');
    const d = { system: 'terasa', sirina_cm: 600, globina_cm: 400, visina_cm: 0 };
    const m = wsCompute(d);
    const before = wsPriceRows(m);
    const res = wsUseLastQuote(m);
    const m2 = wsCompute(d);
    const after = wsPriceRows(m2);
    return {
      res, text: before.text, afterText: after.text, beforeSum: before.sum,
      last: (wsQuoteLast() || {}).number,
      bookKeys: Object.keys(wsPBook()),
    };
  });
  assert.ok(quote.last, 'v demo bazi ni ponudbe s cenami');
  assert.ok(quote.res.ok, 'cene iz ponudbe se niso prenesle: ' + quote.res.reason);
  assert.ok(quote.res.matched >= 2, 'premalo prepoznanih postavk: ' + quote.res.matched);
  assert.ok(quote.bookKeys.length >= 2, 'knjiga cen je prazna');
  console.log(`  ✓ ponudba ${quote.last}: ${quote.res.matched}/${quote.res.total} postavk · ${quote.text} · ${quote.afterText}`);

  // ── 4) števec »ocenjeno X od Y« in manjkajoča cena
  const cnt = await page.evaluate(() => {
    localStorage.removeItem('roksal_pbook_v1'); WS_PBOOK_CACHE = null;
    const d = { system: 'ograja', dolzina_m: 18, visina_cm: 110, post_spacing: 180 };
    const m = wsCompute(d);
    const full = wsPriceRows(m);
    // eno postavko »pustimo brez cene«
    const victim = full.rows.find((r) => !r.minor).key;
    const b = wsPBook();
    b[victim] = { unit: 'm', value: '', src: 'brez cene' };
    wsPBookSave(b);
    const part = wsPriceRows(wsCompute(d));
    localStorage.removeItem('roksal_pbook_v1'); WS_PBOOK_CACHE = null;
    return { full: full.text, part: part.text, missing: part.missing, victim, fullN: full.total, pricedN: full.priced };
  });
  assert.ok(/ocenjeno \d+ od \d+ postavk/.test(cnt.full), 'števec ni v obliki »ocenjeno X od Y postavk«: ' + cnt.full);
  assert.strictEqual(cnt.missing, 1, 'manjkati bi morala natanko 1 cena, manjka ' + cnt.missing);
  assert.ok(cnt.part.includes(`ocenjeno ${cnt.pricedN - 1} od ${cnt.fullN}`), 'števec se ne zmanjša: ' + cnt.part);
  console.log(`  ✓ ${cnt.full} → ${cnt.part}`);

  // ── 5) UI: gumb v izračunu odpre okno, menjava enote ohrani znesek
  await page.goto(BASE + '/#/workshop');
  await page.waitForTimeout(2000);
  await page.evaluate(() => { localStorage.removeItem('roksal_pbook_v1'); WS_PBOOK_CACHE = null; });
  await page.reload();
  await page.waitForTimeout(2500);
  const opened = await page.evaluate(() => {
    const row = (S.data.drawings || []).find((d) => d.system === 'terasa') || (S.data.drawings || [])[0];
    return row ? row.id : null;
  });
  assert.ok(opened, 'v demo bazi ni risbe');
  await page.click(`[data-edit="${opened}"]`);
  await page.waitForTimeout(1500);
  await page.waitForSelector('#ws-prices', { timeout: 8000 });
  const btnTx = (await page.textContent('#ws-prices')).replace(/\s+/g, ' ').trim();
  assert.ok(/Cene in enote · ocenjeno \d+ od \d+ postavk/.test(btnTx), 'gumb ne kaže števca: ' + btnTx);
  await page.click('#ws-prices');
  await page.waitForSelector('.ws-price-tbl', { timeout: 8000 });
  const sumBefore = await page.textContent('.ws-price-sum');
  const firstSel = await page.$('.ws-pu');
  const pk = await firstSel.getAttribute('data-pk');
  const valueBefore = await page.inputValue(`.ws-pv[data-pk="${pk}"]`);
  const options = await page.$$eval(`.ws-pu[data-pk="${pk}"] option`, (o) => o.map((x) => x.value));
  const current = await page.inputValue(`.ws-pu[data-pk="${pk}"]`);
  const target = options.includes('m2') && current !== 'm2' ? 'm2' : options.find((u) => u !== current);
  await page.selectOption(`tr[data-pk="${pk}"] .ws-pu`, target);
  await page.waitForTimeout(1200);
  const valueAfter = await page.inputValue(`.ws-pv[data-pk="${pk}"]`);
  const sumAfter = await page.textContent('.ws-price-sum');
  assert.strictEqual(sumAfter.trim(), sumBefore.trim(), `znesek se ob menjavi enote spremeni: ${sumBefore} → ${sumAfter}`);
  assert.notStrictEqual(valueAfter, valueBefore, 'cena v novi enoti se ni preračunala');
  console.log(`  ✓ UI: ${btnTx} · ${pk}: ${current} ${valueBefore} → ${target} ${valueAfter}, znesek ${sumAfter.trim()}`);

  assert.deepStrictEqual(errors, [], 'napake v konzoli: ' + errors.join(' | '));
  await browser.close();
  console.log('\n✅ cene z enotami, cene iz ponudbe in števec ocenjenih postavk delujejo');
})().catch((e) => { console.error('\n❌ ' + e.message); process.exit(1); });
