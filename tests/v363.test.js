// v3.63: deske po tlorisu — razrezna lista se ujema s površino izmere.
//
// Prej: pri L-terasi 8,25 m² je Delavnica narezala 19 vrst × 2 kosa po 2,00 m
// = 76 m desk (kot da bi bila terasa poln pravokotnik 12 m²), pakirna lista pa
// je pisala 8,91 m². Zdaj vsaka vrsta dobi dolžino iz orisa:
// L → 10 × 4,00 m + 9 × 1,50 m = 53,50 m (8,03 m² desk), U → 91,00 m.
const { chromium } = require('playwright');
const assert = require('assert');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const near = (a, b, eps = 0.02) => Math.abs(a - b) < eps;
const L = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 150 }, { x: 150, y: 150 }, { x: 150, y: 300 }, { x: 0, y: 300 }];
const U = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 400 }, { x: 350, y: 400 }, { x: 350, y: 120 }, { x: 150, y: 120 }, { x: 150, y: 400 }, { x: 0, y: 400 }];
const RECT = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }];

(async () => {
  const token = (await (await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'rok@roksal.si', password: 'demo123' }),
  })).json()).token;
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
  const mkM = (o) => fetch(BASE + '/api/measurements', { method: 'POST', headers: H, body: JSON.stringify(o) }).then((r) => r.json());
  const mids = []; const dids = [];
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1500, height: 1100 } });
    await page.goto(BASE + '/');
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
    }
    await page.waitForSelector('#sidebar');
    await page.waitForTimeout(900);

    const model = async (pts, len, dep) => page.evaluate((a) => {
      const m = wsCompute({ system: 'terasa', length_cm: a.len, height_cm: a.dep, post_spacing: 40,
        post_size: 40, board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: a.pts, title: 'test' });
      return { boardM: m.boardM, plan: m.boardPlan ? { pieces: m.boardPlan.pieces, groups: m.boardPlan.groups, areaM2: m.boardPlan.areaM2, totalM: m.boardPlan.totalM } : null,
        joistM: m.joistM, area: m.areaM2, piecesCount: m.piecesCount };
    }, { pts, len, dep });

    // ── 1. L-terasa ───────────────────────────────────────────────────────
    const l = await model(L, 400, 300);
    assert(l.plan, 'L-oris dobi razrez desk po tlorisu');
    assert(near(l.boardM, 53.5), 'L: 53,50 m desk (prej 76 m kot pravokotnik): ' + l.boardM);
    assert.equal(l.plan.pieces, 19, 'L: 19 kosov desk: ' + l.plan.pieces);
    assert(near(l.plan.areaM2, 8.03), 'L: 8,03 m² desk (izmera 8,25 m²): ' + l.plan.areaM2);
    const gL = Object.fromEntries(l.plan.groups.map((g) => [g.lenMm, g.qty]));
    assert(gL[4000] === 10 && gL[1500] === 9, 'L: 10 × 4,00 m + 9 × 1,50 m: ' + JSON.stringify(gL));
    assert(near(l.joistM, 22.5), 'L: nosilci ostanejo 22,50 m: ' + l.joistM);

    // ── 2. pravokotnik ostane po starem ───────────────────────────────────
    const r = await model(RECT, 400, 300);
    assert.equal(r.plan, null, 'pravokotnik ne dobi »po tlorisu« (razrez ostane enak)');
    assert(near(r.boardM, 76), 'pravokotnik: 76,00 m desk (19 × 4,00 m): ' + r.boardM);

    // ── 3. U-terasa ───────────────────────────────────────────────────────
    const u = await model(U, 500, 400);
    assert(u.plan && near(u.boardM, 91), 'U: 91,00 m desk (8 × 5,00 m + 17 × 3,00 m): ' + u.boardM);
    assert(near(u.area, 14.4) && near(u.joistM, 38), 'U: 14,4 m² in 38 m nosilcev: ' + u.area + ' / ' + u.joistM);

    // ── 4. izmera → prenos → izračun v živo → shranjen načrt ─────────────
    const meas = await mkM({ title: 'v363 L terasa', kind: 'terasa', scale: 1, height_cm: 300, post_spacing: 40, project_id: 5, outline: L });
    mids.push(meas.id);
    await page.evaluate(async (id) => {
      await loadResource('measurements', true).catch(() => {});
      const row = (S.data.measurements || []).find((x) => x.id === id);
      openMeasureEditor(row);
    }, meas.id);
    await page.waitForTimeout(900);
    await page.click('#to-workshop');
    await page.waitForTimeout(1400);
    const calc = await page.evaluate(() => (document.querySelector('#ws-calc') || {}).innerText.replace(/\s+/g, ' '));
    assert(/Deske po tlorisu ?53,5 m · 19 kosov \(8,03 m²\)/.test(calc), 'Delavnica v živo: deske 53,5 m · 19 kosov (8,03 m²): ' + calc.slice(0, 260));

    await page.fill('#ws-form [name="title"]', 'v363 L terasa načrt');
    await page.click('#ws-save');
    await page.waitForTimeout(1800);
    const list = await (await fetch(BASE + '/api/drawings', { headers: H })).json();
    const plan = (list.items || list).find((x) => x.title === 'v363 L terasa načrt');
    assert(plan, 'načrt je shranjen');
    dids.push(plan.id);
    const re = await page.evaluate(async (id) => {
      await loadResource('drawings', true).catch(() => {});
      const row = (S.data.drawings || []).find((x) => x.id === id);
      const m = wsCompute(row);
      return { boardM: m.boardM, pieces: m.boardPlan && m.boardPlan.pieces, joistM: m.joistM };
    }, plan.id);
    assert(near(re.boardM, 53.5) && re.pieces === 19 && near(re.joistM, 22.5), 'shranjen načrt obdrži razrez po tlorisu: ' + JSON.stringify(re));

    // ── 5. pakirna lista ostane pri m² + 8 % ─────────────────────────────
    const pack = await page.evaluate(async (id) => {
      await loadResource('measurements', true).catch(() => {});
      const { st, geo } = measureContext((S.data.measurements || []).find((x) => x.id === id));
      const rows = sheetQuantities(st, geo);
      return rows.find((r) => /deska/i.test(r.desc));
    }, meas.id);
    assert(/m²/.test(pack.unit) && near(pack.qty, 8.91), 'pakirna lista: 8,91 m² (8,25 + 8 %): ' + pack.qty);

    console.log('  L-terasa: deske 76 m → 53,50 m (19 kosov, 8,03 m²) · nosilci 33 → 22,50 m');
    console.log('  U-terasa: deske 91,00 m · nosilci 38 m · pravokotnik ostane 76 m / 33 m');
    console.log('✅ v3.63: razrezna lista desk sledi tlorisu — iste številke kot izmera in pakirna lista.');
  } finally {
    await browser.close();
    for (const id of dids) await fetch(BASE + '/api/drawings/' + id, { method: 'DELETE', headers: H }).catch(() => {});
    for (const id of mids) await fetch(BASE + '/api/measurements/' + id, { method: 'DELETE', headers: H }).catch(() => {});
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
