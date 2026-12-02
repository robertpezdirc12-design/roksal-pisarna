// v3.73: ostanki z razreza gredo na polico zbrani po dolžini, s kodo, ki nosi
// dolžino, in brez podvajanja pri večkratnem kliku.
//
// Prej: vsak ostanek je bil svoj vnos s kodo brez dolžine (»D150«), zato je 24 enakih
// 1500 mm ostankov naredilo 24 vrstic, na polici pa se ni videlo, kako dolgi so.
// Zdaj: en vnos z količino (24 × D150-1500) in ponoven klik ne doda ničesar.
const { chromium } = require('playwright');
const assert = require('assert');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const L = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 120 }, { x: 250, y: 120 }, { x: 250, y: 250 }, { x: 0, y: 250 }];

(async () => {
  const login = await (await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'rok@roksal.si', password: 'demo123' }),
  })).json();
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + login.token };
  let drawingId = null;
  const created = [];
  const browser = await chromium.launch();
  try {
    const plan = await (await fetch(BASE + '/api/drawings', { method: 'POST', headers: H,
      body: JSON.stringify({ system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40, post_size: 30,
        board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, pad_pct: 2, title: 'v373 ostanki',
        project_id: 5, area_m2: 9.25, status: 'izdan' }) })).json();
    assert(plan.id, 'risba je ustvarjena');
    drawingId = plan.id;

    const page = await browser.newPage();
    await page.goto(BASE + '/');
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
    }
    await page.waitForSelector('#sidebar');

    // ── 1. model ve, koliko ostankov nastane ───────────────────────────
    const model = await page.evaluate((arg) => {
      const d = Object.assign({ rev: 1, title: 'v373 ostanki' }, arg.body);
      const m = wsCompute(d);
      return {
        remnantMm: m.remnantMm, remnantCount: m.remnantCount,
        deske: m.bars.deska140.remnants.map((r) => r.len),
        nosilci: m.bars.nosilec.remnants.map((r) => r.len),
      };
    }, { body: { system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40, post_size: 30,
      board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, pad_pct: 2 } });
    assert.strictEqual(model.remnantCount, 43, 'ostankov: ' + model.remnantCount);
    assert.strictEqual(model.remnantMm, 54400, 'uporabnih ostankov: ' + model.remnantMm + ' mm');
    assert.strictEqual(model.deske.length, 24, 'deske: ' + model.deske.length);
    assert(model.deske.every((l) => l === 1500), 'vsi ostanki desk so 1500 mm: ' + model.deske.join(','));
    assert.strictEqual(model.nosilci.filter((l) => l === 950).length, 12, 'nosilci 950 mm: ' + model.nosilci.join(','));
    assert.strictEqual(model.nosilci.filter((l) => l === 1000).length, 7, 'nosilci 1000 mm: ' + model.nosilci.join(','));

    // ── 2. shranjevanje združi po dolžini in koda nosi dolžino ─────────
    const first = await page.evaluate(async (arg) => {
      const m = wsCompute(Object.assign({ rev: 1, title: 'v373 ostanki' }, arg.body));
      return wsSaveRemnants(m, { id: arg.id, title: 'v373 ostanki' });
    }, { id: drawingId, body: { system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40, post_size: 30,
      board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, pad_pct: 2 } });
    assert.strictEqual(first.saved, 43, 'shranjenih odrezkov: ' + first.saved);
    assert.strictEqual(first.added.length, 3, 'trije vnosi (po dolžini): ' + JSON.stringify(first.added));

    const list = async () => {
      const r = await (await fetch(BASE + '/api/offcuts', { headers: H })).json();
      return (r.items || r).filter((o) => Number(o.drawing_id) === Number(drawingId));
    };
    const rows = await list();
    rows.forEach((o) => created.push(o.id));
    assert.strictEqual(rows.length, 3, 'na polici so 3 vnosi: ' + rows.map((r) => r.code).join(', '));
    const byCode = {};
    rows.forEach((r) => { byCode[r.code] = { qty: Number(r.qty), len: Number(r.len_mm), loc: r.location }; });
    assert.deepStrictEqual(Object.keys(byCode).sort(), ['D150-1500', 'P40-1000', 'P40-950'],
      'koda nosi dolžino: ' + Object.keys(byCode).join(', '));
    assert.strictEqual(byCode['D150-1500'].qty, 24, 'deske: ' + byCode['D150-1500'].qty);
    assert.strictEqual(byCode['D150-1500'].len, 1500, 'dolžina deske: ' + byCode['D150-1500'].len);
    assert.strictEqual(byCode['P40-950'].qty, 12, 'nosilci 950: ' + byCode['P40-950'].qty);
    assert.strictEqual(byCode['P40-1000'].qty, 7, 'nosilci 1000: ' + byCode['P40-1000'].qty);
    assert(rows.every((r) => Number(r.len_mm) >= 400), 'na polico gredo le ostanki ≥ 400 mm');

    // ── 3. ponoven klik ne podvoji ─────────────────────────────────────
    // (v3.74: pisarna privzeto porabi odrezke s police, zato za preverjanje podvajanja
    //  izračunamo isti razrez znova z izklopljenim privzetkom — drugače bi drugi izračun
    //  že sam vzel kose s police in bi bili ostanki drugačni.)
    const BODY = { system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40, post_size: 30,
      board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, pad_pct: 2 };
    const second = await page.evaluate(async (arg) => {
      const m = wsCompute(Object.assign({ rev: 1, title: 'v373 ostanki', use_offcuts: false }, arg.body));
      return wsSaveRemnants(m, { id: arg.id, title: 'v373 ostanki' });
    }, { id: drawingId, body: BODY });
    assert.strictEqual(second.saved, 0, 'drugi klik ne doda ničesar: ' + second.saved);
    assert.strictEqual(second.skipped, 43, 'vse je že na polici: ' + second.skipped);
    assert.strictEqual((await list()).length, 3, 'število vnosov ostane 3');

    // isti klik s privzetkom (v3.74: polica se porabi) ne sme dodati novih vrstic ne vzeti več, kot je na polici
    const third = await page.evaluate(async (arg) => {
      const m = wsCompute(Object.assign({ rev: 1, title: 'v373 ostanki' }, arg.body));
      const res = await wsSaveRemnants(m, { id: arg.id, title: 'v373 ostanki' });
      return { res, offcutBars: Number(m.offcutBars) || 0 };
    }, { id: drawingId, body: BODY });
    assert.strictEqual(third.res.saved, 0, 'privzetek ne doda novih vrstic: ' + third.res.saved);
    assert((await list()).length === 3, 'število vnosov ostane 3 tudi s privzetkom');
    const qtyAfter = (await list()).reduce((s, o) => s + Number(o.qty), 0);
    assert(qtyAfter <= 43, 'polica ne naraste čez shranjeno: ' + qtyAfter);

    // ── 4. register v vmesniku pokaže iste vrstice ─────────────────────
    const shown = await page.evaluate(async (id) => {
      try { await loadResource('offcuts', true); } catch (e) { /* brez povezave */ }
      const mine = (S.data.offcuts || []).filter((o) => Number(o.drawing_id) === Number(id));
      return mine.map((o) => ({ code: o.code, qty: Number(o.qty), len: Number(o.len_mm) }));
    }, drawingId);
    assert.strictEqual(shown.length, 3, 'vmesnik vidi 3 vnose: ' + JSON.stringify(shown));

    // gumb opisuje svež razrez (brez police) — z v3.74 polica privzeto zmanjša število novih odrezkov,
    // zato tu privzetek izklopimo, da ostane preverjanje v3.73 nespremenjeno
    const btnLabel = await page.evaluate((arg) => {
      const m = wsCompute(Object.assign({ rev: 1, title: 't', use_offcuts: false }, arg.body));
      const all = Object.keys(m.bars).filter((k) => !m.bars[k].minor).flatMap((k) => (m.bars[k].remnants || []));
      return `${all.length} kosov · ${(all.reduce((s, r) => s + r.len, 0) / 1000).toFixed(1).replace('.', ',')} m`;
    }, { body: { system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40, post_size: 30,
      board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, pad_pct: 2 } });
    assert.strictEqual(btnLabel, '43 kosov · 54,4 m', 'gumb pove, koliko gre na polico: ' + btnLabel);

    console.log('  ostanki: 43 kosov · 54,4 m → D150-1500 × 24, P40-950 × 12, P40-1000 × 7');
    console.log('  ponoven klik: 0 dodanih, 43 že na polici · vnosov ostane 3');
    console.log('✅ v3.73: ostanki z razreza gredo na polico zbrani po dolžini, s kodo dolžine in brez podvajanja.');
  } finally {
    await browser.close();
    for (const id of created) await fetch(BASE + '/api/offcuts/' + id, { method: 'DELETE', headers: H }).catch(() => {});
    if (drawingId) await fetch(BASE + '/api/drawings/' + drawingId, { method: 'DELETE', headers: H }).catch(() => {});
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
