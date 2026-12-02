// v3.29: etikete kosov (P1-1) + izkoristek in odrezki s police (P1-2).
// Preverja: (1) izkoristek se ujema z mm (palice = kupljene, ostanki ≥ 400 mm),
// (2) odrezki s police se res porabijo pred novo palico in zmanjšajo naročilo,
// (3) etiketa na kos/dolžino ima profil, dolžino, količino, kode in QR,
// (4) specifikacija pojasni definicijo izkoristka/odpadka (P1-5).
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
  await page.waitForTimeout(2000);

  // ── 1) izkoristek, ostanki, odpadek — aritmetika se mora iziti
  // v3.83: od v3.74 so odrezki s police privzeto vklopljeni, zato ta blok (kot v v3.29)
  // meri način »brez police« — tam je vhod = kupljene palice in izkoristek + odpadek = 100 %.
  const y = await page.evaluate(() => {
    const d = { system: 'terasa', sirina_cm: 600, globina_cm: 400, visina_cm: 0, title: 'Test izkoristek' };
    const m = wsCompute({ ...d, use_offcuts: false });
    return {
      yieldPct: m.yieldPct, wastePct: m.wastePct, scrapPct: m.scrapPct, remnantPct: m.remnantPct,
      barMm: m.barMm, usedMm: m.usedMm, kerfMm: m.kerfMm, remnantMm: m.remnantMm,
      barsCount: m.barsCount, piecesCount: m.piecesCount, offcutBars: m.offcutBars,
    };
  });
  assert.ok(y.yieldPct > 70 && y.yieldPct <= 100, 'izkoristek zunaj 70–100 %: ' + y.yieldPct);
  // izkoristek + odpadek (z ostanki) = 100 %; rez je vračunan v dolžino kosa
  assert.ok(Math.abs(y.yieldPct + y.wastePct - 100) < 0.1, `izkoristek + odpadek ≠ 100 % (${y.yieldPct} + ${y.wastePct})`);
  assert.ok(y.remnantPct > 0, 'ostanki naj bi bili vidni');
  const sum = y.usedMm + y.kerfMm + y.wastePct / 100 * y.barMm;
  assert.ok(Math.abs(sum - y.barMm) < 1.5, 'mm se ne izidejo: ' + JSON.stringify({ sum, barMm: y.barMm }));
  assert.strictEqual(y.offcutBars, 0, 'brez stikala se odrezki ne smejo uporabiti');
  console.log(`  ✓ izkoristek ${y.yieldPct.toFixed(1)} % · ostanki ${(y.remnantMm / 1000).toFixed(2)} m · odpadek ${y.scrapPct.toFixed(1)} % · ${y.barsCount} palic`);

  // ── 1b) privzeti način (v3.74: odrezki s police vklopljeni) — ista aritmetika, drug vhod
  // Izkoristek se meri od kupljenih palic + materiala s police, odpadek pa od kupljenih palic,
  // zato se z izkoristkom ne sešteva v 100 % — ujemati se mora v mm.
  const yOn = await page.evaluate(() => {
    const d = { system: 'terasa', sirina_cm: 600, globina_cm: 400, visina_cm: 0 };
    const m = wsCompute(d);                       // privzeto: use_offcuts brez podaje
    return { yieldPct: m.yieldPct, wastePct: m.wastePct, wasteMm: m.wastePct / 100 * m.barMm,
      usedMm: m.usedMm, kerfMm: m.kerfMm, inputMm: m.inputMm, barMm: m.barMm,
      offcutMm: m.offcutMm, offcutBars: m.offcutBars, remnantMm: m.remnantMm, barsCount: m.barsCount };
  });
  assert.ok(yOn.offcutBars > 0, 'privzeto naj bi polica sodelovala, odrezkov: ' + yOn.offcutBars);
  assert.ok(Math.abs(yOn.inputMm - (yOn.barMm + yOn.offcutMm)) < 1, 'vhod ≠ kupljene palice + polica');
  assert.ok(Math.abs(yOn.usedMm + yOn.kerfMm + yOn.wasteMm - yOn.inputMm) < 1.5,
    'mm se ne izidejo pri polici: ' + JSON.stringify({ used: yOn.usedMm, kerf: yOn.kerfMm, waste: yOn.wasteMm, input: yOn.inputMm }));
  assert.ok(yOn.yieldPct <= 100.0001, 'izkoristek ne more biti nad 100 %: ' + yOn.yieldPct);
  assert.ok(yOn.barsCount < y.barsCount, `s polico naj bi bilo manj palic (${y.barsCount} → ${yOn.barsCount})`);
  console.log(`  ✓ s polico: ${y.barsCount} → ${yOn.barsCount} palic · izkoristek ${yOn.yieldPct.toFixed(1)} % · polica ${(yOn.offcutMm / 1000).toFixed(1)} m · odpadek ${yOn.wastePct.toFixed(1)} % (od kupljenih)`);

  // ── 2) odrezki s police: motor jih porabi pred novo palico
  const eng = await page.evaluate(() => {
    // počisti register odrezkov (wsCompute ga nastavi) — ta blok meri motor brez police
    wsCompute({ system: 'terasa', sirina_cm: 600, globina_cm: 400, visina_cm: 0, use_offcuts: false });
    const key = 'nosilec';
    const stock = (WS_P[key] && WS_P[key].stock) || 4000;
    const pieces = [{ key, len: stock - 600, qty: 2 }];
    const a = wsBars(pieces, { stock, kerf: WS_KERF, profile: WS_P[key] });
    const b = wsBars(pieces, { stock, kerf: WS_KERF, profile: WS_P[key], offcuts: [{ key, len: stock - 550, qty: 2 }] });
    const c = wsBars(pieces, { stock, kerf: WS_KERF, profile: WS_P[key], offcuts: [{ key: 'tuje', len: 5000, qty: 4 }] });
    return {
      stock,
      barMmA: a[key].barMm, barsA: a[key].barsCount,
      barMmB: b[key].barMm, barsB: b[key].barsCount, offB: b[key].offcutBars, offMmB: b[key].offcutUsedMm,
      barsC: c[key].barsCount,
      wasteB: b[key].wastePct, yieldB: b[key].usedMm / (b[key].barMm || 1) * 100,
    };
  });
  assert.ok(eng.barsA > 0, 'brez odrezkov bi morale biti palice');
  assert.strictEqual(eng.barsB, 0, 'odrezki bi morali pokriti vse kose, palic: ' + eng.barsB);
  assert.strictEqual(eng.offB, 2, 'porabljena bi morala biti 2 odrezka, ne ' + eng.offB);
  assert.strictEqual(eng.barMmB, 0, 'kupljenih mm ne sme biti');
  assert.strictEqual(eng.barsC, eng.barsA, 'tuj profil se ne sme porabiti');
  console.log(`  ✓ odrezki: ${eng.barsA} palic → ${eng.barsB} palic, ${eng.offB} odrezkov, ${eng.offMmB} mm iz police`);

  // ── 3) stikalo v monterju res zmanjša naročilo (isti načrt, dva izračuna)
  const sw = await page.evaluate(() => {
    const d = { system: 'terasa', sirina_cm: 600, globina_cm: 400, visina_cm: 0 };
    const before = wsCompute({ ...d, use_offcuts: false });
    const after = wsCompute({ ...d, use_offcuts: true });
    return { bBars: before.barsCount, aBars: after.barsCount, aOff: after.offcutBars, aMm: after.offcutMm, bY: before.yieldPct, aY: after.yieldPct, aIn: after.inputMm };
  });
  if (sw.aOff > 0) {
    assert.ok(sw.aBars <= sw.bBars, 'z odrezki ne sme biti več palic');
    assert.ok(sw.aY >= sw.bY - 2, 'izkoristek se z odrezki ne sme poslabšati');
    assert.ok(sw.aY <= 100.001, 'izkoristek ne more biti nad 100 %: ' + sw.aY);
    console.log(`  ✓ stikalo: ${sw.bBars} → ${sw.aBars} palic, ${sw.aOff} odrezkov (${Math.round(sw.aMm)} mm), izkoristek ${sw.bY.toFixed(1)} → ${sw.aY.toFixed(1)} %`);
  } else {
    console.log(`  ⚠ na tem načrtu ni odrezkov istega profila — stikalo preverjeno na motorju`);
  }

  // ── 4) etikete: kos/dolžino, kode, količina, QR
  const lb = await page.evaluate(() => {
    const d = { system: 'terasa', sirina_cm: 600, globina_cm: 400, visina_cm: 0, title: 'Terasa Novak' };
    const m = wsCompute(d);
    const items = wsLabelItems(m);
    const html = wsLabelsHtml(d, m, { code: wsSpecCode(d, m) });
    const spec = wsSpecHtml(d, m, { code: wsSpecCode(d, m) });
    const allCodes = Object.keys(m.bars).filter((k) => !m.bars[k].minor).flatMap((k) => m.bars[k].pieces.flatMap((p) => p.codes));
    return {
      n: items.length, sumQty: items.reduce((s, i) => s + i.qty, 0), pieces: m.piecesCount,
      uniqueCodes: new Set(allCodes).size, allCodes: allCodes.length,
      first: items[0], labels: (html.match(/class="lb"/g) || []).length,
      qr: (html.match(/<svg/g) || []).length, bad: /undefined|NaN/.test(html),
      defs: ['Izkoristek', '400', 'material s police', 'odpadek'].filter((w) => spec.toLowerCase().includes(w.toLowerCase())).length,
      specYield: /<th>Izkoristek<\/th><td>[\d,]+ %/.test(spec),
    };
  });
  assert.ok(lb.n > 0, 'etikete prazne');
  assert.strictEqual(lb.sumQty, lb.pieces, `kosev na etiketah (${lb.sumQty}) ≠ kosi v razrezu (${lb.pieces})`);
  assert.strictEqual(lb.labels, lb.n, 'vsaka postavka = ena etiketa');
  assert.ok(lb.qr >= lb.n, 'vsaka etiketa mora imeti QR kodo');
  assert.ok(lb.uniqueCodes === lb.allCodes, 'kode kosov se podvajajo');
  assert.ok(!lb.bad, 'v etiketah so undefined/NaN');
  assert.ok(lb.defs >= 4, 'v specifikaciji manjka definicija izkoristka (P1-5): ' + lb.defs);
  assert.ok(lb.specYield, 'v specifikaciji ni vrstice Izkoristek');
  console.log(`  ✓ etikete: ${lb.n} oznak za ${lb.sumQty} kosov, ${lb.uniqueCodes} unikatnih kod, QR ${lb.qr}`);

  // ── 5) UI na telefonu: izkoristek + gumb za etikete, brez napak
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const perr = [];
  phone.on('pageerror', (e) => perr.push(e.message));
  await phone.goto(BASE);
  await phone.fill('#email', 'igor@roksal.si');
  await phone.fill('#password', 'demo123');
  await phone.click('#login-btn');
  await phone.waitForTimeout(2200);
  await phone.goto(BASE + '/#/monter');
  await phone.waitForTimeout(1500);
  await phone.reload();
  await phone.waitForSelector('#mo-code-in', { timeout: 15000 });
  await phone.click('[data-sys="terasa"]');
  await phone.waitForTimeout(900);
  // stikalo za odrezke mora biti vidno monterju (branje police je dovoljeno)
  const swEl = await phone.$('input[data-mo="use_offcuts"]');
  assert.ok(swEl, 'monterju manjka stikalo »uporabi odrezke s police«');
  const barsBefore = await phone.evaluate(() => {
    const m = moDrawing().m; return m.barsCount;
  });
  await swEl.click();
  await phone.waitForTimeout(600);
  const after = await phone.evaluate(() => {
    const m = moDrawing().m;
    const cb = document.querySelector('input[data-mo="use_offcuts"]');
    return { bars: m.barsCount, off: m.offcutBars, on: cb ? cb.checked : null };
  });
  assert.strictEqual(after.on, true, 'stikalo se ne obdrži pri izbiri');
  if (after.off > 0) {
    assert.ok(after.bars <= barsBefore, `z odrezki ne sme biti več palic (${barsBefore} → ${after.bars})`);
    console.log(`  ✓ monter + polica: ${barsBefore} → ${after.bars} palic, ${after.off} odrezkov`);
  } else {
    console.log('  ⚠ za privzeti načrt ni ujemajočih odrezkov — stikalo vidno in deluje');
  }

  await phone.click('[data-goto="3"]');
  await phone.waitForTimeout(900);
  const yEl = await phone.$('.mo-yield');
  assert.ok(yEl, 'na telefonu ni vrstice izkoristka');
  const yTx = (await yEl.textContent()).replace(/\s+/g, ' ');
  assert.ok(/% izkoristek/.test(yTx), 'izkoristek ni izpisan: ' + yTx);
  const lbBtn = await phone.$('#mo-labels');
  assert.ok(lbBtn, 'ni gumba za etikete');
  const [popup] = await Promise.all([phone.waitForEvent('popup', { timeout: 10000 }), lbBtn.click()]);
  await popup.waitForLoadState('domcontentloaded');
  const popupLabels = await popup.evaluate(() => document.querySelectorAll('.lb').length);
  assert.ok(popupLabels > 0, 'v oknu za tisk ni etiket');
  assert.deepStrictEqual(perr, [], 'napake na telefonu: ' + perr.join(' | '));
  console.log(`  ✓ telefon: »${yTx}« · etikete v tisku: ${popupLabels}`);

  assert.deepStrictEqual(errors, [], 'napake v konzoli: ' + errors.join(' | '));
  await browser.close();
  console.log('\n✅ vse preverjeno: izkoristek, odrezki s police, etikete, definicija');
})().catch((e) => { console.error('\n❌ ' + e.message); process.exit(1); });
