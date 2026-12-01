// v3.58: meritve po odsekih — kontrolna mera, manjkajoča višina, podvojena linija.
//
// Napake, ki jih uporabnik vidi kot »napačno računa«:
// 1. KONTROLNA MERA (role »check«) je bila del ograje: 18 m ograja z 5 m
//    kontrolno mero je na listu in v ponudbi dobila 43,2 m in 38 stebrov
//    (prej 18 m · 16).
// 2. BREZ VPISANE VIŠINE se pogled od strani ni prepoznal: 18 m + 1,1 m + 18 m
//    + 1,1 m je postalo 38,2 m in 33 stebrov, višina na listu pa 100 cm.
// 3. VIŠINA 90 cm pri odsekih 110 cm je prav tako razbila prepoznavo (38,2 m).
// 4. NAVPIČNI ODSEK, ki ni višina (A 6 + B 4 + C 3 = 13 m), se ne sme izločiti
//    kot višina; vrstni red odsekov na listu ostane A + B + C.
// 5. STOPNICE: 18 m z 0,8 m podaljškom = 26 m · 23 stebrov.
// 6. ISTA LINIJA, izmerjena dvakrat (zgoraj in spodaj), se šteje enkrat.
const { chromium } = require('playwright');
const assert = require('assert');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const near = (a, b) => Math.abs(a - b) < 0.02;

(async () => {
  const token = (await (await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'rok@roksal.si', password: 'demo123' }),
  })).json()).token;
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };

  const S = (label, x1, y1, x2, y2, cm, extra) => Object.assign({ label, x1, y1, x2, y2, cm }, extra || {});
  const rows = [
    { title: 'v358 kontrola', kind: 'ograja', scale: 1, height_cm: 110, post_spacing: 120,
      accuracy_pct: 0.8, checked_at: '2026-11-29',
      segments: [S('A', 0, 0, 1800, 0, 1800), S('B', 0, 0, 0, 110, 110), S('C', 0, 110, 1800, 110, 1800),
        S('D', 1800, 0, 1800, 110, 110), S('K', 900, 300, 1400, 300, 500, { role: 'check' })] },
    { title: 'v358 brez visine', kind: 'ograja', scale: 1, height_cm: 0, post_spacing: 120,
      segments: [S('A', 0, 0, 1800, 0, 1800), S('B', 0, 0, 0, 110, 110), S('C', 0, 110, 1800, 110, 1800)] },
    { title: 'v358 visina 90', kind: 'ograja', scale: 1, height_cm: 90, post_spacing: 120,
      segments: [S('A', 0, 0, 1800, 0, 1800), S('B', 0, 0, 0, 110, 110), S('C', 0, 110, 1800, 110, 1800),
        S('D', 1800, 0, 1800, 110, 110)] },
    { title: 'v358 stopnice', kind: 'ograja', scale: 1, height_cm: 110, post_spacing: 120,
      segments: [S('A', 0, 0, 1800, 0, 1800), S('B', 0, 0, 0, 110, 110), S('C', 0, 110, 1800, 110, 1800),
        S('D', 1800, 0, 1800, 110, 110), S('E', 1800, 0, 2600, 0, 800)] },
    { title: 'v358 trije odseki', kind: 'ograja', scale: 1, height_cm: 110, post_spacing: 120,
      segments: [S('A', 0, 0, 600, 0, 600), S('B', 600, 0, 600, 400, 400), S('C', 600, 400, 300, 400, 300)] },
  ];
  const ids = [];
  try {
    for (const b of rows) {
      const r = await fetch(BASE + '/api/measurements', { method: 'POST', headers: H, body: JSON.stringify(b) });
      assert.equal(r.status, 201, 'izmera se shrani: ' + b.title + ' ' + r.status);
      ids.push((await r.json()).id);
    }

    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
      await page.goto(BASE, { waitUntil: 'domcontentloaded' });
      if (await page.locator('#email').count()) {
        await page.fill('#email', 'rok@roksal.si');
        await page.fill('#password', 'demo123');
        await page.click('#login-btn');
        await page.waitForTimeout(1800);
      }

      const r = await page.evaluate(async (titles) => {
        await loadResource('measurements', true).catch(() => {});
        const out = {};
        const one = (row) => {
          const { st, geo } = measureContext(row);
          if (!geo) return { geo: null };
          const run = fenceRun(st, geo);
          const flat = buildSheetSvg(st).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
          return {
            Lm: Math.round(run.L) / 100, posts: run.posts, basis: run.basis,
            hCm: Math.round(elevHeightCm(st, geo)),
            frame: !!geo.frameElevation, sides: geo.sidesInfo.map((x) => [x.label, Math.round(x.cm)]),
            sheetLen: (flat.match(/Dolžina × višina[^]{0,28}/) || flat.match(/Obseg[^]{0,28}/) || [''])[0],
            desc: (flat.match(/WPC ograja DP57[^]{0,46}/) || [''])[0],
            qty: sheetQuantities(st, geo).map((x) => `${Math.round(x.qty * 100) / 100} ${x.unit}`).join(' · '),
            check: (flat.match(/kontrolna mera[^]{0,28}/) || [''])[0],
            draw: (flat.match(/\d+ stebrov[^]{0,26}/) || [''])[0],
            basis: (flat.match(/Osnova količin[^]{0,34}/) || [''])[0],
            dim: (flat.match(/\d+ cm \(\d+[.,]\d+ m\)/) || [''])[0],
          };
        };
        titles.forEach((t) => {
          const row = (S.data.measurements || []).find((m) => m.title === t);
          out[t] = row ? one(row) : 'ni v bazi';
        });

        // kontrolna mera ostane merilo natančnosti (ni del dolžine)
        const kont = (S.data.measurements || []).find((m) => m.title === 'v358 kontrola');
        const kst = sheetState(kont);
        const stat = checkStat(kst);
        out.checkStat = stat ? { teren: stat.teren, foto: stat.foto, pct: stat.devPct } : null;
        return out;
      }, rows.map((x) => x.title));

      const k = r['v358 kontrola'], brez = r['v358 brez visine'], h90 = r['v358 visina 90'];
      const stop = r['v358 stopnice'], tri = r['v358 trije odseki'];

      // ── 1. kontrolna mera ni del ograje ───────────────────────────────────
      assert(k && !near(k.Lm, 43.2), 'kontrolna mera ne sme biti del dolžine: ' + JSON.stringify(k));
      assert(near(k.Lm, 18), 'kontrolna mera: dolžina 18 m (prej 43,2 m): ' + k.Lm);
      assert.equal(k.posts, 16, 'kontrolna mera: 16 stebrov (prej 38): ' + k.posts);
      assert(/Dolžina × višina 18 m × 1,1 m/.test(k.sheetLen), 'list: »Dolžina × višina 18 m × 1,1 m«: ' + k.sheetLen);
      assert(/18 m/.test(k.desc) && !/43,2|\/ 43/.test(k.desc), 'opis postavke: 18 m (ne 43,2 m): ' + k.desc);
      assert.deepEqual(r.checkStat, { teren: 500, foto: 500, pct: 0 }, 'kontrolna mera še vedno meri natančnost: ' + JSON.stringify(r.checkStat));

      // ── 2. brez vpisane višine: višina iz odsekov ─────────────────────────
      assert(near(brez.Lm, 18), 'brez višine: 18 m (prej 38,2 m): ' + brez.Lm);
      assert.equal(brez.posts, 16, 'brez višine: 16 stebrov (prej 33): ' + brez.posts);
      assert.equal(brez.hCm, 110, 'brez višine: višina 110 cm iz odsekov (prej 100): ' + brez.hCm);
      assert(/110 cm/.test(brez.desc), 'opis: 110 cm (prej 100 cm): ' + brez.desc);

      // ── 3. višina 90 cm pri odsekih 110 cm ────────────────────────────────
      assert(near(h90.Lm, 18), 'višina 90: še vedno pogled od strani = 18 m: ' + h90.Lm);
      assert.equal(h90.posts, 16, 'višina 90: 16 stebrov: ' + h90.posts);

      // ── 4. navpični odsek 4 m je del ograje, ne višina ────────────────────
      assert(near(tri.Lm, 13), 'A 6 + B 4 + C 3 = 13 m: ' + tri.Lm);
      assert(!tri.frame, '13 m odseki niso pogled od strani: ' + JSON.stringify(tri));
      assert.deepEqual(tri.sides, [['A', 600], ['B', 400], ['C', 300]], 'vrstni red odsekov ostane A, B, C: ' + JSON.stringify(tri.sides));

      // ── 5. stopnice 18 m + 0,8 m ──────────────────────────────────────────
      assert(near(stop.Lm, 26), 'stopnice 18 + 0,8 = 26 m: ' + stop.Lm);
      assert.equal(stop.posts, 23, 'stopnice: 23 stebrov: ' + stop.posts);

      // ── 5b. risba in količine se ujemata (prej risba 18 m · 16, količine 26 m · 23) ──
      assert(/23 stebrov/.test(stop.draw), 'risba: 23 stebrov kot v količinah: ' + JSON.stringify(stop.draw));
      assert(/2600 cm \(26,00 m\)/.test(stop.dim), 'risba: kota 2600 cm (26,00 m): ' + JSON.stringify(stop.dim));
      assert(/dolžina odsekov \(26 m\)/.test(stop.basis), 'osnova količin: dolžina odsekov (26 m), ne najdaljša stranica: ' + JSON.stringify(stop.basis));
      assert(/110 cm/.test(stop.desc), 'višina na listu 110 cm: ' + stop.desc);

      // ── 6. podvojena linija se šteje enkrat ───────────────────────────────
      const dbl = await page.evaluate(() => {
        const st = { scale: 1, notes: '', title: 'dbl', spacing: 120, height: 110, kind: 'ograja', segments: [
          { label: 'A', x1: 0, y1: 0, x2: 1800, y2: 0, cm: 1800 },
          { label: 'B', x1: 0, y1: 110, x2: 1800, y2: 110, cm: 1800 }] };
        const g = measureGeo(st);
        return { Lm: Math.round(fenceRun(st, g).L) / 100, posts: fenceRun(st, g).posts };
      });
      assert(near(dbl.Lm, 18), 'ista linija dvakrat = 18 m (ne 36): ' + JSON.stringify(dbl));
      assert.equal(dbl.posts, 16, 'ista linija dvakrat = 16 stebrov: ' + dbl.posts);

      // ── 7. tloris ostane obseg ────────────────────────────────────────────
      const plan = await page.evaluate(() => {
        const st = { scale: 1, notes: '', title: 'plan', spacing: 120, height: 110, kind: 'ograja',
          outline: [{ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 400 }, { x: 0, y: 400 }] };
        const g = measureGeo(st);
        return { Lm: Math.round(fenceRun(st, g).L) / 100, posts: fenceRun(st, g).posts, basis: fenceRun(st, g).basis };
      });
      assert(near(plan.Lm, 20) && plan.basis === 'obseg', 'tloris 6 × 4 m ostane obseg 20 m: ' + JSON.stringify(plan));
      assert.equal(plan.posts, 18, 'tloris 6 × 4 m = 18 stebrov: ' + plan.posts);

      console.log(`  kontrolna mera 5 m: ${k.Lm} m · ${k.posts} stebrov (prej 43,2 m · 38) · list »${k.sheetLen}«`);
      console.log(`  brez višine: ${brez.Lm} m · ${brez.posts} stebrov · ${brez.hCm} cm (prej 38,2 m · 33 · 100 cm)`);
      console.log(`  višina 90 cm pri odsekih 110 cm: ${h90.Lm} m · ${h90.posts} stebrov (prej 38,2 m · 33)`);
      console.log(`  A 6 + B 4 + C 3: ${tri.Lm} m · ${JSON.stringify(tri.sides)} (vrstni red ohranjen)`);
      console.log(`  stopnice 18 + 0,8: ${stop.Lm} m · ${stop.posts} stebrov · podvojena linija ${dbl.Lm} m`);
      console.log('✅ v3.58: kontrolna mera, manjkajoča višina in podvojena linija ne popačijo količin.');
    } finally {
      await browser.close();
    }
  } finally {
    for (const id of ids) await fetch(BASE + '/api/measurements/' + id, { method: 'DELETE', headers: H });
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
