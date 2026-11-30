// v3.32: formule v merah (P2-8) in spoj kosov, daljših od palice (P2-9).
// Preverja: (1) varen izračun formul brez eval, (2) formula v polju res spremeni
// izračun, (3) spoj pade na steber in ne doda dela, (4) spoj je viden na risbi,
// v specifikaciji in v opozorilu.
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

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

  // ── 1) varen izračun formul
  const fx = await page.evaluate(() => ({
    a: wsEvalFormula('=L/5+20', { L: 1800 }),
    b: wsEvalFormula('=(L-40)/3', { L: 1000 }),
    c: wsEvalFormula('=S*2,5', { S: 120 }),
    d: wsEvalFormula('=L/0', { L: 5 }),
    e: wsEvalFormula('=alert(1)', {}),
    f: wsEvalFormula('=L+', { L: 5 }),
    g: wsEvalFormula('=H-10', { H: 110 }),
    h: typeof window.eval === 'function' && String(wsEvalFormula).includes('eval('),
  }));
  assert.strictEqual(fx.a, 380, 'L/5+20 pri L=1800 ni 380');
  assert.strictEqual(fx.b, 320, '(L-40)/3 pri L=1000 ni 320');
  assert.strictEqual(fx.c, 300, 'S*2,5 pri S=120 ni 300 (decimalna vejica)');
  assert.strictEqual(fx.d, null, 'deljenje z nič mora vrniti null');
  assert.strictEqual(fx.e, null, 'črke/oklepaji brez številk morajo vrniti null');
  assert.strictEqual(fx.f, null, 'nedokončan izraz mora vrniti null');
  assert.strictEqual(fx.g, 100, 'H-10 pri H=110 ni 100');
  assert.strictEqual(fx.h, false, 'v izračunu formul ne sme biti eval()');
  console.log(`  ✓ formule: =L/5+20 → ${fx.a} · =(L-40)/3 → ${fx.b} · neveljavne → null`);

  // ── 2) formula v polju spremeni izračun (razmik = dolžina / 15)
  await page.click('#ws-new');
  await page.waitForTimeout(1000);
  await page.selectOption('select[name="system"]', 'ograja');
  await page.waitForTimeout(500);
  await page.fill('input[name="length_cm"]', '1800');
  await page.waitForTimeout(400);
  const before = await page.evaluate(() => {
    const v = { system: 'ograja', length_cm: 1800, height_cm: 110, post_spacing: 120 };
    const m = wsCompute(v);
    return { posts: m.posts, n: m.n, bars: m.barsCount };
  });
  await page.fill('input[name="post_spacing"]', '=L/15');
  await page.waitForTimeout(700);
  const hint = await page.$eval('.ws-fx-hint', (el) => el.textContent.trim()).catch(() => '');
  assert.strictEqual(hint, '= 120', 'pod poljem ni izračunane vrednosti, je: ' + hint);
  // izračun mora biti enak, kot če bi vpisali 120
  const rowTx = async () => (await page.textContent('#ws-calc')).match(/Polj \/ stebrov[^A-Za-z]*/)[0].replace(/\s+/g, ' ').trim();
  const txFx = await rowTx();
  await page.fill('input[name="post_spacing"]', '120');
  await page.waitForTimeout(600);
  const txNum = await rowTx();
  assert.strictEqual(txFx, txNum, `formula =L/15 (1800→120) ne da istega izračuna kot 120: ${txFx} vs ${txNum}`);
  await page.fill('input[name="post_spacing"]', '=L/15');
  await page.waitForTimeout(500);
  // formula 1/10 (180 cm razmik) mora dati manj stebrov
  await page.fill('input[name="post_spacing"]', '=L/10');
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => {
    const v = { system: 'ograja', length_cm: 1800, height_cm: 110, post_spacing: 180 };
    const m = wsCompute(v);
    return { posts: m.posts, n: m.n };
  });
  assert.ok(after.posts < before.posts, `z razmikom ${180} cm bi moralo biti manj stebrov (${after.posts} vs ${before.posts})`);
  const hint2 = await page.$eval('.ws-fx-hint', (el) => el.textContent.trim());
  assert.strictEqual(hint2, '= 180', 'izračun za =L/10 pri 1800 ni 180');
  console.log(`  ✓ formula v polju: =L/15 → 120 cm (${before.posts} stebrov), =L/10 → 180 cm (${after.posts} stebrov)`);

  // neveljavna formula: opozorilo, ne tiho 0
  await page.fill('input[name="post_spacing"]', '=L/x');
  await page.waitForTimeout(500);
  const bad = await page.$eval('.ws-fx-hint', (el) => el.textContent.trim());
  assert.ok(/ni veljavna/i.test(bad), 'neveljavna formula ni označena: ' + bad);
  await page.fill('input[name="post_spacing"]', '120');
  await page.waitForTimeout(300);

  // ── 3) spoj kosa, daljšega od palice
  const sp = await page.evaluate(() => {
    const stock = WS_P.letva60.stock;
    const plan = wsSplicePlan(18000, stock, 1200);
    return {
      stock, plan,
      sum: plan.segs.reduce((a, b) => a + b, 0),
      tooLong: plan.segs.some((x) => x > stock),
      onGrid: plan.splices.every((x) => x % 1200 === 0),
      equalN: Math.ceil(18000 / stock),
      // brez mreže: enaka delitev
      plain: wsSplicePlan(18000, stock, 0),
    };
  });
  assert.strictEqual(sp.sum, 18000, 'deli ne sestavijo celotnega kosa');
  assert.ok(!sp.tooLong, 'del je daljši od palice');
  assert.ok(sp.onGrid, 'spoji niso poravnani na mrežo stebrov: ' + sp.plan.splices.join(','));
  assert.ok(sp.plan.segs.length <= sp.equalN, 'poravnava ne sme dodati dela');
  assert.strictEqual(sp.plain.splices.length, Math.ceil(18000 / sp.stock) - 1, 'brez mreže naj bo enaka delitev');
  console.log(`  ✓ spoj 18 000 mm / palica ${sp.stock} mm → ${sp.plan.segs.join(' + ')} · spoji na ${sp.plan.splices.join(' / ')} mm`);

  // ── 4) spoj je viden na risbi, v specifikaciji in v opozorilu
  const vis = await page.evaluate(() => {
    const d = { system: 'ograja', length_cm: 1800, height_cm: 110, post_spacing: 120, title: 'Test spoj' };
    const m = wsCompute(d);
    const svg = buildWorkshopSvg(d, m, {});
    const spec = wsSpecHtml(d, m, {});
    return {
      splices: m.splices, rails: m.railSplices,
      markers: (svg.match(/>S\d</g) || []).length,
      dashed: (svg.match(/stroke-dasharray="2 1.6"/g) || []).length,
      spec: /Spoji kosov/.test(spec),
      warn: (m.sanity || []).some((s) => /spoj/i.test(s.text)),
      warnTx: ((m.sanity || []).find((s) => /spoj/i.test(s.text)) || {}).text || '',
    };
  });
  assert.ok(vis.splices.length, 'v modelu ni spojenih kosov');
  assert.ok(vis.rails.length >= 2, 'ni mest spojev za letve');
  assert.ok(vis.markers >= 2, 'na risbi ni oznak spojev (S1, S2 …)');
  assert.ok(vis.dashed >= 2, 'na risbi ni črtkanih črt spoja');
  assert.ok(vis.spec, 'v specifikaciji ni vrstice »Spoji kosov«');
  assert.ok(vis.warn, 'ni opozorila o spoju');
  assert.ok(/poravnan s stebrom/.test(vis.warnTx), 'opozorilo ne pove, da je spoj na stebru: ' + vis.warnTx);
  console.log(`  ✓ risba: ${vis.markers} oznak · specifikacija: da · opozorilo: »${vis.warnTx.slice(0, 78)}…«`);

  // ── 5) wsBars spoštuje predpisane dele (segs)
  const segs = await page.evaluate(() => {
    const a = wsBars([{ key: 'letva60', len: 9000, qty: 1 }], {});
    const b = wsBars([{ key: 'letva60', len: 9000, qty: 1, segs: [3600, 3600, 1800] }], {});
    return {
      aPieces: a.letva60.pieces.map((p) => p.len),
      bPieces: b.letva60.pieces.flatMap((p) => Array(p.qty).fill(p.len)).sort((x, y) => y - x),
    };
  });
  assert.deepStrictEqual(segs.bPieces, [3600, 3600, 1800], 'predpisani deli se ne upoštevajo: ' + segs.bPieces.join(','));
  console.log(`  ✓ predpisani deli: ${segs.bPieces.join(' + ')} (privzeto ${segs.aPieces.join(' + ')})`);

  assert.deepStrictEqual(errors, [], 'napake v konzoli: ' + errors.join(' | '));
  await browser.close();
  console.log('\n✅ formule v merah in spoj s poravnavo na steber delujeta');
})().catch((e) => { console.error('\n❌ ' + e.message); process.exit(1); });
