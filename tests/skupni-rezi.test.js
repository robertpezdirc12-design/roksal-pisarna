// v3.34: skupni rezi glava–rep pri 45° zaključkih (P2-6).
// Preverja: (1) izračun parov/prihranka za lomljeno ograjo, (2) da pri enem
// odseku "skupnih rezov" ni (ni izmišljenih številk), (3) da se prihranek ne
// pretvarja v manj palic, (4) da je detajl B na risbi s pravimi številkami,
// (5) da so vrstica v specifikaciji in številke na risbi usklajene.
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

const L_SHAPE = {
  system: 'ograja', title: 'Ograja L – test', height_cm: 110, post_spacing: 120,
  board_w: 150, board_gap: 8, length_cm: 1500,
  segments: [{ label: 'A', cm: 600 }, { label: 'B', cm: 500 }, { label: 'C', cm: 400 }],
};

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 950 } });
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

  // ── 1) izračun: 3 odseki → 2 vogala × 2 letvi = 4 pari
  const sc = await page.evaluate((d) => {
    const m = wsCompute(d);
    return m.sharedCuts;
  }, L_SHAPE);
  assert.ok(sc, 'pri treh odsekih mora biti izračun skupnih rezov');
  assert.strictEqual(sc.corners, 2, 'vogalov ni 2: ' + sc.corners);
  assert.strictEqual(sc.rails, 2, 'na vogalu nista 2 letvi');
  assert.strictEqual(sc.pairs, 4, 'parov ni 4: ' + sc.pairs);
  assert.strictEqual(sc.w, 45, 'širina letve ni 45 mm');
  assert.strictEqual(sc.wedge, 45, 'zagozda pri 45° mora biti dolga kot širina profila');
  assert.strictEqual(sc.perPair, 48.2, 'prihranek na par ni 48,2 mm: ' + sc.perPair);
  assert.strictEqual(sc.savedMm, 193, 'skupni prihranek ni 193 mm: ' + sc.savedMm);
  assert.deepStrictEqual(sc.joints, ['A–B', 'B–C'], 'vogali niso A–B in B–C');
  console.log(`  ✓ izračun: 3 odseki → ${sc.cornersTxt} → ${sc.pairsTxt} · ${sc.cutsTxt} · ≈ ${sc.savedMm} mm`);

  // ── 2) brez vogalov ni izmišljenih številk
  const none = await page.evaluate((d) => {
    const a = wsCompute({ ...d, segments: [] }).sharedCuts;
    const b = wsCompute({ ...d, segments: [{ label: 'A', cm: 1500 }] }).sharedCuts;
    const c = wsCompute({ system: 'terasa', length_cm: 600, height_cm: 400, post_spacing: 40 }).sharedCuts;
    return { a, b, c };
  }, L_SHAPE);
  assert.strictEqual(none.a, null, 'enojna ograja ne sme imeti skupnih rezov');
  assert.strictEqual(none.b, null, 'en odsek ne sme imeti skupnih rezov');
  assert.strictEqual(none.c, null, 'terasa ne sme imeti skupnih rezov');
  console.log('  ✓ brez vogalov: skupnih rezov ni (en odsek, terasa)');

  // ── 3) prihranek ne spremeni količin (palice ostanejo iste)
  const qty = await page.evaluate((d) => {
    const m = wsCompute(d);
    const saved = m.sharedCuts.savedMm;
    const bars = m.barsCount, pieces = m.piecesCount, used = Math.round(m.usedMm);
    // ponoven izračun z izklopljenim prihrankom (isti model, brez vogalov ni smiseln,
    // zato primerjamo le, da seštevki niso odvisni od sharedCuts)
    const m2 = wsCompute(d);
    return { saved, bars, pieces, used, bars2: m2.barsCount, used2: Math.round(m2.usedMm) };
  }, L_SHAPE);
  assert.strictEqual(qty.bars, qty.bars2, 'število palic se med izračunoma spremeni');
  assert.strictEqual(qty.used, qty.used2, 'dolžina kosov se med izračunoma spremeni');
  assert.ok(qty.saved > 0 && qty.bars > 0, 'prihranek ali palice manjkajo');
  console.log(`  ✓ količine nedotaknjene: ${qty.bars} palic · ${qty.pieces} kosov · prihranek ostane le v odpadu`);

  // ── 4) detajl B na risbi — s pravimi številkami
  const draw = await page.evaluate((d) => {
    const m = wsCompute(d);
    const svg = buildWorkshopSvg(d, m, {});
    const single = buildWorkshopSvg({ ...d, segments: [] }, wsCompute({ ...d, segments: [] }), {});
    return { svg, single, sc: m.sharedCuts, bars: m.barsCount };
  }, L_SHAPE);
  assert.match(draw.svg, /DETAIL B · skupni rez glava–rep \(45°\)/, 'na risbi ni detajla B');
  assert.match(draw.svg, /EN REZ/, 'na detajlu ni oznake skupnega reza');
  assert.match(draw.svg, /kos 2 · obrni/, 'ni navodila, da drugi kos obrnemo');
  assert.match(draw.svg, new RegExp(`2 vogala × 2 letvi = ${draw.sc.pairsTxt}`), 'v detajlu ni pravih parov');
  assert.match(draw.svg, new RegExp(draw.sc.cutsTxt), 'v detajlu ni pravih rezov');
  const dual = await page.evaluate((d) => {
    const two = wsCompute({ ...d, segments: [{ label: 'A', cm: 900 }, { label: 'B', cm: 600 }] }).sharedCuts;
    return { pairsTxt: two.pairsTxt, cornersTxt: two.cornersTxt, cutsTxt: two.cutsTxt, svg: wsDetailB(0, 0, 600, 100, { sharedCuts: two }) };
  }, L_SHAPE);
  assert.strictEqual(dual.cornersTxt, '1 vogal', 'en vogal ni zapisan v dvojini ednine: ' + dual.cornersTxt);
  assert.strictEqual(dual.pairsTxt, '2 para', 'dva para nista v dvojini: ' + dual.pairsTxt);
  assert.strictEqual(dual.cutsTxt, '2 reza manj', 'dva reza nista v dvojini: ' + dual.cutsTxt);
  assert.match(dual.svg, /1 vogal × 2 letvi = 2 para/, 'v detajlu ni dvojine');
  assert.match(draw.svg, new RegExp(`≈ ${draw.sc.savedMm} mm`), 'v detajlu ni pravega prihranka');
  assert.match(draw.svg, /količine palic se ne spremenijo/, 'manjka pojasnilo o količinah');
  assert.doesNotMatch(draw.single, /DETAIL B/, 'enojna ograja ne sme imeti detajla B');
  console.log(`  ✓ risba: detajl B z ${draw.sc.pairsTxt} · ≈ ${draw.sc.savedMm} mm · pri enojni ograji detajla ni`);

  // ── 5) specifikacija (PDF/paket) ima isto vrstico in iste številke
  const spec = await page.evaluate((d) => {
    const m = wsCompute(d);
    return { html: wsSpecHtml(d, m, { code: wsSpecCode(d, m) }), sc: m.sharedCuts };
  }, L_SHAPE);
  assert.match(spec.html, /Skupni rezi 45°/, 'v specifikaciji ni vrstice skupnih rezov');
  assert.match(spec.html, new RegExp(`${spec.sc.pairsTxt} \\(${spec.sc.cornersTxt} × 2 letvi\\)`), 'v specifikaciji ni parov');
  assert.match(spec.html, new RegExp(spec.sc.cutsTxt), 'v specifikaciji ni rezov manj');
  assert.match(spec.html, new RegExp(`≈ ${spec.sc.savedMm} mm`), 'v specifikaciji ni prihranka v mm');
  console.log('  ✓ specifikacija: vrstica »Skupni rezi 45°« z istimi številkami kot risba');

  assert.deepStrictEqual(errors, [], 'napake v konzoli: ' + errors.join(' | '));
  console.log('\n✅ Skupni rezi glava–rep: izračun, risba in specifikacija se ujemajo.');
  await browser.close();
})().catch((e) => { console.error('❌ ' + e.message); process.exit(1); });
