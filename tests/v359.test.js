// v3.59: meritve — veriga polj (razmiki stebrov) in perspektiva na listu.
//
// Napake, ki jih uporabnik vidi kot »napačno računa«:
// 1. VERIGA POLJ: monter v načinu »Veriga« klika od prvega do zadnjega stebra,
//    vsak odsek je eno polje. Prej so se polja štela kot dolžine, stebri pa so se
//    računali iz vpisanega razmika — 16 polj po 112,5 cm (18 m) je dalo 16 stebrov
//    namesto 17, pri višini 110 cm pa so polja skoraj izpadla kot »višina«.
// 2. VAROVALKA: če so vsi odseki prepoznani kot višina, so količine postale
//    »-Infinity m« (prazen seznam dolžin).
// 3. PERSPEKTIVA: povzetek meritev (povprečje, razpon) se v urejevalniku ni
//    prikazal, ker je pogoj zahteval enotno merilo (scale), ki je pri perspektivi 0.
// 4. LIST IZ BAZE: paket za teren je liste gradil iz vrstic baze in ob tem izgubil
//    fotografijo — na listu je pisalo »brez fotografije« in ni bilo črt meritev.
const { chromium } = require('playwright');
const assert = require('assert');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const near = (a, b, eps = 0.02) => Math.abs(a - b) < eps;
const TINY = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M+ACzAxUBUwDgMAAG0kA/2mKMcAAAAASUVORK5CYII=';

(async () => {
  const token = (await (await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'rok@roksal.si', password: 'demo123' }),
  })).json()).token;
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
  const chainSegs = (n, gap) => Array.from({ length: n }, (_, i) => ({ label: `Polje ${i + 1}`, chain: true, x1: i * 120, y1: 0, x2: (i + 1) * 120, y2: 0, cm: gap }));
  const quad = [{ x: 400, y: 250 }, { x: 1200, y: 300 }, { x: 1200, y: 900 }, { x: 400, y: 850 }];
  const rows = [
    { title: 'v359 veriga 16', kind: 'ograja', scale: 1, height_cm: 110, post_spacing: 120, segments: chainSegs(16, 112.5) },
    { title: 'v359 veriga 10', kind: 'ograja', scale: 1, height_cm: 110, post_spacing: 120, segments: chainSegs(10, 150) },
    { title: 'v359 persp', kind: 'ograja', scale: 0, height_cm: 110, post_spacing: 120,
      persp: { quad, wCm: 300, hCm: 200, imgW: 1600, imgH: 1000, thumb: TINY },
      outline: [{ x: 400, y: 250 }, { x: 800, y: 275 }, { x: 800, y: 575 }, { x: 400, y: 525 }],
      segments: [{ label: 'M1', x1: 400, y1: 250, x2: 800, y2: 275 }, { label: 'M2', x1: 800, y1: 275, x2: 800, y2: 575 }, { label: 'M3', x1: 400, y1: 525, x2: 800, y2: 575 }] },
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
        const flatOf = (st) => buildSheetSvg(st).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
        for (const t of titles) {
          const row = (S.data.measurements || []).find((m) => m.title === t);
          if (!row) { out[t] = 'ni v bazi'; continue; }
          const { st, geo } = measureContext(row);
          const run = fenceRun(st, geo);
          const svg = buildSheetSvg(st);
          const flat = flatOf(st);
          out[t] = {
            Lm: Math.round(run.L) / 100, posts: run.posts, spacing: Math.round(run.spacing * 10) / 10,
            chain: geo && geo.chainPosts ? { posts: geo.chainPosts, gap: geo.chainSpacing } : null,
            draw: (flat.match(/\d+ stebrov[^]{0,22}/) || [''])[0],
            qty: sheetQuantities(st, geo).map((x) => `${Math.round(x.qty * 100) / 100} ${x.unit}`).join(' · '),
            sides: geo ? geo.sidesInfo.map((x) => [x.label, Math.round(x.cm * 10) / 10, x.angle]) : null,
            area: geo ? Math.round(geo.areaM2 * 100) / 100 : null,
            photo: /brez fotografije/.test(flat) ? 'brez' : 'ima',
            lines: (svg.match(/stroke="#0f766e"/g) || []).length,
          };
        }
        // urejevalnik pri perspektivi: povzetek meritev
        const prow = (S.data.measurements || []).find((m) => m.title === 'v359 persp');
        openMeasureEditor(prow);
        await new Promise((res) => setTimeout(res, 700));
        const info = document.querySelector('#outline-info');
        out.editor = info ? info.innerText.replace(/\s+/g, ' ') : null;
        if (typeof closeModal === 'function') closeModal();
        // varovalka: sami »višinski« odseki ne smejo dati -Infinity
        const st2 = { scale: 1, notes: '', title: 'vse visine', spacing: 120, height: 110, kind: 'ograja',
          segments: Array.from({ length: 6 }, (_, i) => ({ label: 'P' + (i + 1), x1: i * 110, y1: 0, x2: (i + 1) * 110, y2: 0, cm: 110 })) };
        const g2 = measureGeo(st2);
        out.tallGuard = { qty: sheetQuantities(st2, g2).map((x) => Math.round(x.qty * 100) / 100), L: Math.round(fenceRun(st2, g2).L) };
        // mešana veriga (polja + navaden odsek) ostane po starem
        const cs = (n, gap) => Array.from({ length: n }, (_, i) => ({ label: `Polje ${i + 1}`, chain: true, x1: i * 120, y1: 0, x2: (i + 1) * 120, y2: 0, cm: gap }));
        const st3 = { scale: 1, notes: '', title: 'mesano', spacing: 120, height: 110, kind: 'ograja',
          segments: cs(4, 112.5).concat([{ label: 'X', x1: 0, y1: 0, x2: 900, y2: 0, cm: 900 }]) };
        const g3 = measureGeo(st3);
        out.mixed = { Lm: Math.round(fenceRun(st3, g3).L) / 100, chain: g3.chainPosts || null };
        return out;
      }, rows.map((x) => x.title));

      // ── 1. veriga 16 polj po 112,5 cm ─────────────────────────────────────
      const v16 = r['v359 veriga 16'];
      assert(near(v16.Lm, 18), 'veriga: dolžina 18 m: ' + JSON.stringify(v16));
      assert.equal(v16.posts, 17, 'veriga: 16 polj = 17 stebrov (prej 16): ' + v16.posts);
      assert(near(v16.spacing, 112.5), 'veriga: izmerjen razmik 112,5 cm (prej 120): ' + v16.spacing);
      assert(/17 stebrov/.test(v16.draw), 'risba kaže 17 stebrov kot količine: ' + JSON.stringify(v16.draw));
      assert(/17 kos/.test(v16.qty), 'količine: 17 stebrov: ' + v16.qty);

      // ── 2. veriga 10 polj po 150 cm ───────────────────────────────────────
      const v10 = r['v359 veriga 10'];
      assert(near(v10.Lm, 15), 'veriga 10: 15 m: ' + v10.Lm);
      assert.equal(v10.posts, 11, 'veriga 10: 11 stebrov: ' + v10.posts);
      assert(near(v10.spacing, 150), 'veriga 10: razmik 150 cm: ' + v10.spacing);

      // ── 3. perspektiva: geometrija iz homografije ─────────────────────────
      const pg = r['v359 persp'];
      assert(pg && pg.sides && pg.sides.length === 4, 'perspektiva: štiri stranice: ' + JSON.stringify(pg));
      assert(near(pg.sides[0][1], 150, 0.6), 'perspektiva: stranica A ≈ 1,50 m: ' + pg.sides[0][1]);
      assert(near(pg.sides[1][1], 100, 0.6), 'perspektiva: stranica B ≈ 1,00 m: ' + pg.sides[1][1]);
      assert(near(pg.area, 1.44, 0.05), 'perspektiva: površina 1,44 m²: ' + pg.area);
      assert(Math.abs(pg.sides[0][2] - 90) < 5 && Math.abs(pg.sides[2][2] - 90) < 5, 'perspektiva: koti blizu 90°: ' + JSON.stringify(pg.sides));

      // ── 4. perspektiva: fotografija in črte na listu ──────────────────────
      assert.equal(pg.photo, 'ima', 'list ima fotografijo (prej »brez fotografije«)');
      assert(pg.lines >= 3, 'na fotografiji so narisane meritve (prej 0): ' + pg.lines);

      // ── 5. urejevalnik: povzetek meritev pri perspektivi ──────────────────
      assert(r.editor && /3 meritev/.test(r.editor), 'urejevalnik: »3 meritev · povprečje …«: ' + r.editor);
      assert(/Perspektiva popravljena/.test(r.editor), 'urejevalnik: opozorilo o perspektivi: ' + r.editor);

      // ── 6. varovalka: sami višinski odseki ────────────────────────────────
      assert(r.tallGuard.qty.every((q) => isFinite(q) && q >= 0), 'količine so končna števila (prej -Infinity): ' + JSON.stringify(r.tallGuard));
      assert(r.tallGuard.L > 0, 'dolžina > 0: ' + r.tallGuard.L);

      // ── 7. mešana veriga ostane po starem ─────────────────────────────────
      assert(near(r.mixed.Lm, 9), 'mešana veriga (4 polja + odsek 9 m) = 9 m: ' + JSON.stringify(r.mixed));

      console.log(`  veriga 16 × 112,5 cm: ${v16.Lm} m · ${v16.posts} stebrov · razmik ${v16.spacing} cm (prej 16 stebrov · 120 cm)`);
      console.log(`  veriga 10 × 150 cm: ${v10.Lm} m · ${v10.posts} stebrov · razmik ${v10.spacing} cm`);
      console.log(`  perspektiva: stranice ${pg.sides.map((x) => x[1]).join(' / ')} cm · ${pg.area} m² · fotografija ${pg.photo}, črt ${pg.lines}`);
      console.log('✅ v3.59: izmerjena polja določijo stebre, perspektiva in fotografija sta na listu.');
    } finally {
      await browser.close();
    }
  } finally {
    for (const id of ids) await fetch(BASE + '/api/measurements/' + id, { method: 'DELETE', headers: H });
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
