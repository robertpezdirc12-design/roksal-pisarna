// v3.62: terasa/napušč v Delavnici — izmerjen oris (L/U) gre s prenosom naprej,
// Delavnica reže nosilce po tlorisu in pokaže dejansko površino.
//
// Prej: meritveni list je za L-teraso 8,25 m² pisal 22,69 m nosilcev, Delavnica
// pa je poznala le pravokotnik — 33 m nosilcev in 12 m² površine. Zdaj oba bereta
// isto funkcijo (wsDeckJoistPlan): 11 vrst po tlorisu = 22,50 m, površina 8,25 m².
const { chromium } = require('playwright');
const assert = require('assert');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const near = (a, b, eps = 0.02) => Math.abs(a - b) < eps;
const L = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 150 }, { x: 150, y: 150 }, { x: 150, y: 300 }, { x: 0, y: 300 }];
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

    // ── 1. L-terasa: izmera → količine → model → Delavnica ────────────────
    const m = await mkM({ title: 'v362 L terasa', kind: 'terasa', scale: 1, height_cm: 300, post_spacing: 40, project_id: 5, outline: L });
    mids.push(m.id);
    const before = await page.evaluate(async ({ id, pid }) => {
      await loadResource('measurements', true).catch(() => {});
      const row = (S.data.measurements || []).find((x) => x.id === id);
      const { st, geo } = measureContext(row);
      const rows = sheetQuantities(st, geo);
      const model = measureModel(st, geo);
      return {
        pts: (row.outline || []).length, area: geo.areaM2,
        joist: (rows.find((r) => /Nosilci/.test(r.desc)) || {}),
        modelArea: model && model.areaM2, modelJoistM: model && model.joistM,
        modelPts: model && model.outlineMm ? model.outlineMm.length : 0,
      };
    }, { id: m.id, pid: 5 });
    assert.equal(before.pts, 6, 'izmera ima 6 točk orisa: ' + before.pts);
    assert(near(before.area, 8.25), 'površina 8,25 m²: ' + before.area);
    assert(near(before.joist.qty, 22.5), 'količine: 22,50 m nosilcev: ' + before.joist.qty);
    assert(/po tlorisu/.test(before.joist.desc), 'količine označijo »po tlorisu«: ' + before.joist.desc);
    assert(near(before.modelArea, 8.25) && near(before.modelJoistM, 22.5), 'model: 8,25 m² / 22,50 m: ' + before.modelArea + ' / ' + before.modelJoistM);
    assert.equal(before.modelPts, 6, 'model ima oris (6 točk): ' + before.modelPts);

    // prenos v Delavnico
    await page.evaluate(async (id) => {
      await loadResource('measurements', true).catch(() => {});
      const row = (S.data.measurements || []).find((x) => x.id === id);
      openMeasureEditor(row);
    }, m.id);
    await page.waitForTimeout(900);
    await page.click('#to-workshop');
    await page.waitForTimeout(1400);
    const ws = await page.evaluate(() => {
      const f = document.querySelector('#ws-form');
      const o = {}; for (const el of f.elements) if (el.name) o[el.name] = el.value;
      const mini = (document.querySelector('#ws-mini') || {}).innerHTML || '';
      return { o, calc: (document.querySelector('#ws-calc') || {}).innerText.replace(/\s+/g, ' '), mini };
    });
    assert.equal(ws.o.length_cm, '400', 'prenos: dolžina 400 cm: ' + ws.o.length_cm);
    assert(/Površina ?8,25 m² \(očrtano 12 m²\)/.test(ws.calc), 'Delavnica: površina 8,25 m² z očrtanih 12 m² (prej samo 12 m²): ' + ws.calc.slice(0, 200));
    assert(/Nosilci po tlorisu ?22,5 m \(očrtano 33 m\)/.test(ws.calc), 'Delavnica: 22,5 m nosilcev (prej 33 m)');
    assert(/clipPath/.test(ws.mini) && /8,25 m²/.test(ws.mini), 'risba je izrezana po orisu in ima površino');
    assert((ws.mini.match(/>N\d+</g) || []).length >= 10, 'oznake vrst N1 … N11 so vidne tudi pri orisu');

    // ── 2. shrani načrt → ponovno odpri ──────────────────────────────────
    await page.fill('#ws-form [name="title"]', 'v362 L terasa načrt');
    await page.click('#ws-save');
    await page.waitForTimeout(1800);
    const saved = (await (await fetch(BASE + '/api/drawings', { headers: H })).json());
    const plan = (saved.items || saved).find((x) => x.title === 'v362 L terasa načrt');
    assert(plan, 'načrt je shranjen');
    dids.push(plan.id);
    assert.equal((plan.outline || []).length, 6, 'načrt ima oris 6 točk (prej bi jih bilo 101 — besedilo): ' + (plan.outline || []).length);
    assert(near(Number(plan.area_m2), 8.25), 'načrt ima površino 8,25 m²: ' + plan.area_m2);
    const reopened = await page.evaluate(async (id) => {
      await loadResource('drawings', true).catch(() => {});
      const row = (S.data.drawings || []).find((x) => x.id === id);
      const mod = wsCompute(row);
      return { area: mod.areaM2, joistM: mod.joistM, rect: mod.areaRectM2 };
    }, plan.id);
    assert(near(reopened.area, 8.25) && near(reopened.joistM, 22.5), 'ponovno odprt načrt: 8,25 m² / 22,50 m: ' + JSON.stringify(reopened));

    // ── 3. pravokotnik ostane nespremenjen ───────────────────────────────
    const mr = await mkM({ title: 'v362 pravokotnik', kind: 'terasa', scale: 1, height_cm: 300, post_spacing: 40, project_id: 5, outline: RECT });
    mids.push(mr.id);
    const rect = await page.evaluate(async (id) => {
      await loadResource('measurements', true).catch(() => {});
      const row = (S.data.measurements || []).find((x) => x.id === id);
      const { st, geo } = measureContext(row);
      const rows = sheetQuantities(st, geo);
      const model = measureModel(st, geo);
      return { joist: (rows.find((r) => /Nosilci/.test(r.desc)) || {}), modelJoistM: model && model.joistM, area: model && model.areaM2 };
    }, mr.id);
    assert(near(rect.joist.qty, 33) && near(rect.modelJoistM, 33) && near(rect.area, 12), 'pravokotnik: 33 m / 12 m²: ' + JSON.stringify(rect));
    assert(!/po tlorisu/.test(rect.joist.desc), 'pravokotnik ne označi »po tlorisu«');

    // ── 4. sprememba mere v Delavnici zavrže oris (ne krije se več) ──────
    const dropped = await page.evaluate(async (id) => {
      await loadResource('measurements', true).catch(() => {});
      const row = (S.data.measurements || []).find((x) => x.id === id);
      openMeasureEditor(row);
      await new Promise((r) => setTimeout(r, 700));
      document.querySelector('#to-workshop').click();
      await new Promise((r) => setTimeout(r, 900));
      const inp = document.querySelector('#ws-form [name="length_cm"]');
      inp.value = '500';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 400));
      const calc = (document.querySelector('#ws-calc') || {}).innerText.replace(/\s+/g, ' ');
      return calc;
    }, m.id);
    assert(/Površina ?15 m² \(/.test(dropped) === false && /Površina ?15 m²/.test(dropped), 'pri spremenjeni dolžini oris ne velja več (15 m² = 5 × 3): ' + dropped.slice(0, 160));
    assert(!/po tlorisu/.test(dropped), 'brez orisa ni več »po tlorisu«');
    await page.evaluate(() => closeModal());

    console.log('  izmera: 6 točk · 8,25 m² · 22,50 m nosilcev (»11 vrst po tlorisu«)');
    console.log('  Delavnica: površina 8,25 m² (očrtano 12,00) · nosilci 22,50 m (očrtano 33,00) · risba izrezana po orisu');
    console.log('  pravokotnik 4 × 3 m ostane 33 m / 12 m²; sprememba dolžine oris zavrže');
    console.log('✅ v3.62: Delavnica reže nosilce po izmerjenem tlorisu — iste številke kot list in terenski paket.');
  } finally {
    await browser.close();
    for (const id of dids) await fetch(BASE + '/api/drawings/' + id, { method: 'DELETE', headers: H }).catch(() => {});
    for (const id of mids) await fetch(BASE + '/api/measurements/' + id, { method: 'DELETE', headers: H }).catch(() => {});
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
