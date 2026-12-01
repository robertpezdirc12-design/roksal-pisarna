// v3.60: ista mera tudi v modelu (3D/Delavnica) in pri prenosu v Delavnico.
//
// Napake:
// 1. MODEL: measureModel() (3D risba, terenski paket) je število stebrov računal
//    iz vpisaneqa razmika, ne iz izmerjenih polj — 18 m/120 cm = 16 stebrov,
//    količine pa 17 (izmerjenih 16 polj po 112,5 cm).
// 2. PRENOS V DELAVNICO (#to-workshop) je poslal post_spacing 120 namesto
//    izmerjenih 113, zato je načrt v Delavnici dobil 16 stebrov.
// 3. TERENSKI PAKET mora imeti isto: 18 m · 17 kos.
// 4. TERASA/NAPUŠČ: nosilci pri lomljenem orisu (L/U) po dejanski površini —
//    L 8,25 m² = 22,50 m (ne 33), U 14,4 m² = 38 m (ne 52), pravokotnik 12 m² = 33 m
//    (v3.62: nosilci se režejo po dejanskem tlorisu, ne po očrtanem pravokotniku)
const { chromium } = require('playwright');
const assert = require('assert');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const near = (a, b, eps = 0.02) => Math.abs(a - b) < eps;

(async () => {
  const token = (await (await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'rok@roksal.si', password: 'demo123' }),
  })).json()).token;
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
  const chain = (n, gap) => Array.from({ length: n }, (_, i) => ({ label: `Polje ${i + 1}`, chain: true, x1: i * 120, y1: 0, x2: (i + 1) * 120, y2: 0, cm: gap }));

  const list = await (await fetch(BASE + '/api/measurements', { headers: H })).json();
  const withProject = (list.items || list).find((m) => m.project_id);
  const pid = withProject ? withProject.project_id : null;

  const ids = [];
  try {
    const created = await (await fetch(BASE + '/api/measurements', {
      method: 'POST', headers: H, body: JSON.stringify({
        title: 'v360 veriga prenos', kind: 'ograja', scale: 1, height_cm: 110, post_spacing: 120,
        project_id: pid, segments: chain(16, 112.5),
      }),
    })).json();
    ids.push(created.id);

    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
      await page.goto(BASE + '/#/workshop', { waitUntil: 'domcontentloaded' });
      if (await page.locator('#email').count()) {
        await page.fill('#email', 'rok@roksal.si');
        await page.fill('#password', 'demo123');
        await page.click('#login-btn');
        await page.waitForTimeout(1800);
      }
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForTimeout(1400);

      // ── 1. model = količine ──────────────────────────────────────────────
      const model = await page.evaluate(async (id) => {
        await loadResource('measurements', true).catch(() => {});
        const row = (S.data.measurements || []).find((m) => m.id === id);
        const { st, geo } = measureContext(row);
        const m = measureModel(st, geo);
        const plain = { scale: 1, notes: '', title: 'p', spacing: 120, height: 110, kind: 'ograja',
          segments: [{ label: 'A', x1: 0, y1: 0, x2: 1800, y2: 0, cm: 1800 }, { label: 'B', x1: 0, y1: 0, x2: 0, y2: 110, cm: 110 }] };
        const gp = measureGeo(plain);
        return {
          chain: { model: m && m.posts, qty: fenceRun(st, geo).posts, spacing: Math.round(fenceRun(st, geo).spacing) },
          plain: { model: measureModel(plain, gp).posts, qty: fenceRun(plain, gp).posts },
        };
      }, created.id);
      assert.equal(model.chain.qty, 17, 'količine: 17 stebrov: ' + JSON.stringify(model.chain));
      assert.equal(model.chain.model, 17, 'model (3D/paket): 17 stebrov kot količine (prej 16): ' + JSON.stringify(model.chain));
      assert.equal(model.chain.spacing, 113, 'razmik izmerjenih polj: 113 cm: ' + model.chain.spacing);
      assert.equal(model.plain.model, model.plain.qty, 'brez izmerjenih polj model = količine: ' + JSON.stringify(model.plain));

      // ── 2. prenos v Delavnico ────────────────────────────────────────────
      await page.evaluate(async (id) => {
        await loadResource('measurements', true).catch(() => {});
        const row = (S.data.measurements || []).find((m) => m.id === id);
        openMeasureEditor(row);
      }, created.id);
      await page.waitForTimeout(900);
      await page.click('#to-workshop');
      await page.waitForTimeout(1200);
      const ws = await page.evaluate(() => {
        const f = document.querySelector('#ws-form');
        if (!f) return null;
        const o = {};
        for (const el of f.elements) if (el.name) o[el.name] = el.value;
        o.calc = (document.querySelector('#ws-calc') || {}).innerText || '';
        return o;
      });
      assert(ws, 'Delavnica se odpre iz izmere');
      assert.equal(ws.post_spacing, '113', 'prenos: razmik 113 cm (prej 120): ' + ws.post_spacing);
      assert.equal(ws.length_cm, '1800', 'prenos: dolžina 1800 cm: ' + ws.length_cm);
      assert.equal(ws.height_cm, '110', 'prenos: višina 110 cm: ' + ws.height_cm);
      assert(/16 \/ 17/.test(ws.calc.replace(/\s+/g, ' ')), 'Delavnica izračuna 16 polj / 17 stebrov: ' + ws.calc.replace(/\s+/g, ' ').slice(0, 80));
      await page.evaluate(() => closeModal());

      // ── 3. terenski paket ────────────────────────────────────────────────
      const pack = await page.evaluate(async (args) => {
        await loadResource('measurements', true).catch(() => {});
        await loadResource('schedule', true).catch(() => {});
        const ctx = fieldContext(args.pid, 0);
        const flat = buildFieldPackSvg(ctx).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
        const row = (S.data.measurements || []).find((m) => m.id === args.id);
        const { st, geo } = measureContext(row);
        return {
          title: ctx.measurement && ctx.measurement.title,
          qty: sheetQuantities(st, geo).map((x) => `${x.qty} ${x.unit}`).join(' · '),
          posts: (flat.match(/17 kos|16 kos/) || [''])[0],
          len: (flat.match(/18 m\b/) || [''])[0],
        };
      }, { pid, id: created.id });
      assert.equal(pack.title, 'v360 veriga prenos', 'terenski paket ima izmero: ' + pack.title);
      assert(/17 kos/.test(pack.qty), 'paket: 17 stebrov v količinah: ' + pack.qty);
      assert.equal(pack.posts, '17 kos', 'paket: pakirna lista 17 kos (prej 16): ' + pack.posts);
      assert.equal(pack.len, '18 m', 'paket: 18 m: ' + pack.len);

      // ── 4. terasa / napušč ───────────────────────────────────────────────
      const deck = await page.evaluate(() => {
        const mk = (o) => Object.assign({ scale: 1, segments: [], notes: '', title: 'T', spacing: 40, height: 300, kind: 'terasa' }, o);
        const joists = (st) => {
          const g = measureGeo(st);
          const row = sheetQuantities(st, g).find((x) => /Nosilci/.test(x.desc));
          return { area: Math.round(g.areaM2 * 100) / 100, qty: row.qty, desc: row.desc };
        };
        return {
          L: joists(mk({ outline: [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 150 }, { x: 150, y: 150 }, { x: 150, y: 300 }, { x: 0, y: 300 }] })),
          U: joists(mk({ outline: [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 400 }, { x: 350, y: 400 }, { x: 350, y: 120 }, { x: 150, y: 120 }, { x: 150, y: 400 }, { x: 0, y: 400 }] })),
          rect: joists(mk({ outline: [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }] })),
          dims: joists(mk({ segments: [{ label: 'A', x1: 0, y1: 0, x2: 400, y2: 0, cm: 400 }, { label: 'B', x1: 0, y1: 0, x2: 0, y2: 300, cm: 300 }] })),
          persp: joists(mk({ scale: 0, persp: { quad: [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 200 }, { x: 0, y: 200 }], wCm: 400, hCm: 300 },
            outline: [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 150 }, { x: 0, y: 150 }] })),
        };
      });
      assert(near(deck.L.area, 8.25), 'terasa L: 8,25 m²: ' + deck.L.area);
      assert(near(deck.L.qty, 22.5), 'terasa L: 22,50 m nosilcev (ne 33): ' + deck.L.qty);
      assert(near(deck.U.area, 14.4) && near(deck.U.qty, 38), 'terasa U: 14,4 m² → 38 m: ' + JSON.stringify(deck.U));
      assert(near(deck.rect.qty, 33), 'terasa pravokotnik: 33 m: ' + deck.rect.qty);
      assert(near(deck.dims.qty, 33), 'terasa iz mer: 33 m: ' + deck.dims.qty);
      assert(near(deck.persp.qty, 24.75), 'terasa perspektiva 9 m²: 24,75 m: ' + deck.persp.qty);

      console.log(`  prenos: razmik ${ws.post_spacing} cm · ${ws.calc.replace(/\s+/g, ' ').slice(0, 26)}`);
      console.log(`  model = količine: ${model.chain.model} = ${model.chain.qty} stebrov (prej 16 vs 17)`);
      console.log(`  terasa L ${deck.L.area} m² → ${deck.L.qty} m · U ${deck.U.area} m² → ${deck.U.qty} m · pravokotnik ${deck.rect.qty} m · persp ${deck.persp.qty} m`);
      console.log('✅ v3.60: model, Delavnica in terenski paket štejejo iste stebre; nosilci po dejanski površini.');
    } finally {
      await browser.close();
    }
  } finally {
    for (const id of ids) await fetch(BASE + '/api/measurements/' + id, { method: 'DELETE', headers: H });
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
