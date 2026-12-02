// v3.68: nagib v tehničnem paketu, v DXF za žago in oznake višin v 3D sceni.
//
// Zadnja luknja v napušč zgodbi: papir za stranko/monterja (tehnični paket) in
// datoteka za žago (DXF) sta bila brez padea, 3D pa je padec kazal le v opisu.
// Zdaj: shema v paketu nariše padec z višinama, kosovnica ga navede, DXF ima
// vrstici v glavi, 3D pa dva temna merila (ob steni in na robu).
const { chromium } = require('playwright');
const assert = require('assert');
const { execFileSync } = require('child_process');
const canon = require('../cad/canon.js');
const { sceneOf } = require('../cad/scene.js');
const { buildDxf } = require('../cad/dxf.js');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const ROOT = require('path').resolve(__dirname, '..');
const L = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 120 }, { x: 250, y: 120 }, { x: 250, y: 250 }, { x: 0, y: 250 }];
const P = (extra) => Object.assign({ system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40,
  post_size: 30, board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, title: 'v368' }, extra || {});

(async () => {
  const token = (await (await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'rok@roksal.si', password: 'demo123' }),
  })).json()).token;
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
  const dids = [];
  const browser = await chromium.launch();
  try {
    // ── 1. DXF: glava nosi nagib, datoteka ostane ASCII ────────────────
    const unit = buildDxf({
      parts: [{ part_id: 'K-01', kind: 'cut', profile_key: 'deska140', len_mm: 2500, qty: 1 }],
      profiles: {},
      meta: { title: 't', rev: 1, hash: 'abcdef1234', date: '2026-11-29',
        slope_lines: ['Nagib 2 % - padec 5 cm (kot 1,15)', 'Visje ob steni, nizje na robu'] },
    });
    assert.equal(unit.slope_lines, 2, 'DXF prešteje vrstici nagiba: ' + unit.slope_lines);
    assert(/Nagib 2 % - padec 5 cm/.test(unit.dxf), 'DXF vsebuje nagib');
    assert(!/[^\x00-\x7f]/.test(unit.dxf), 'DXF ostane ASCII');
    assert.equal(buildDxf({ parts: [], profiles: {}, meta: { title: 't', rev: 1 } }).slope_lines, 0, 'brez nagiba ni vrstic');

    // ── 2. kanon: isti padec, nov hash (pad_pct je v parametrih) ───────
    const sum = canon.build(P()).summary;
    assert(Math.abs(sum.drop_cm - 5) < 0.01, 'padec 5 cm: ' + sum.drop_cm);
    assert(canon.hashOf(P()) !== canon.hashOf(P({ pad_pct: 0 })), 'nagib je del hasha');

    // ── 3. 3D: dve temni merili, višina ostane v mejah padea ─────────
    const s2 = sceneOf(P());
    const s0 = sceneOf(P({ pad_pct: 0 }));
    const dark2 = s2.boxes.filter((b) => b.mat === 'dark');
    assert.equal(dark2.length, 2, '3D ima dve merili višin: ' + dark2.length);
    assert.equal(s0.boxes.filter((b) => b.mat === 'dark').length, 0, 'ravna izvedba brez meril');
    assert(Math.abs(dark2[0].h - 0.05) < 0.002 && Math.abs(Math.abs(dark2[1].z - dark2[0].z) - 0.05) < 0.002,
      'merili sta visoki 5 cm in zamaknjeni za 5 cm: ' + JSON.stringify(dark2.map((b) => ({ z: b.z, h: b.h }))));
    // v3.69: obešala so v sceni — višina zraste za padec + 3 cm sponk; padec
    // preverjamo neposredno (slope.dropMm), merili pa po višini in zamiku
    assert((s2.extent.h - s0.extent.h) > 0.03 && (s2.extent.h - s0.extent.h) < 0.14,
      'višina scene zraste za padec in obešala: ' + s2.extent.h + ' vs ' + s0.extent.h);
    assert(/temni merili ob steni in na robu/.test(s2.note), 'opomba 3D pove za merili: ' + s2.note);

    // ── 4. tehnični paket: shema + kosovnica ──────────────────────────
    const page = await browser.newPage({ viewport: { width: 1500, height: 1100 } });
    await page.goto(BASE + '/');
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
    }
    await page.waitForSelector('#sidebar');
    await page.waitForTimeout(900);
    const pk = await page.evaluate((L) => {
      const d = { title: 'Napušč padec', system: 'napusc', rev: 1, status: 'osnutek' };
      const m = wsCompute({ system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40, post_size: 30,
        board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, title: 't' });
      const flat = wsCompute({ system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40, post_size: 30,
        board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, title: 't', pad_pct: 0 });
      const txt = (svg) => svg.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      return {
        mount: txt(pkMountSvg(d, m, {})), mountFlat: txt(pkMountSvg(d, flat, {})),
        bom: txt(pkBomSvg(d, m, {})), bomFlat: txt(pkBomSvg(d, flat, {})),
      };
    }, L);
    assert(/nagib 2 % · padec 5 cm na 250 cm \(poudarjeno\)/.test(pk.mount), 'shema: padec narisan: ' + (pk.mount.match(/nagib[^·]{0,60}/) || [''])[0]);
    assert(/ob steni 252,5 cm/.test(pk.mount) && /na prostem robu 247,5 cm/.test(pk.mount), 'shema: višini ob steni in na robu');
    assert(/Obešala: 45 kos po 3,5 na nosilec; višino obešal nastavite po padcu/.test(pk.mount), 'shema: opomba za monterja');
    assert(!/nagib/.test(pk.mountFlat), 'ravna shema brez padea');
    assert(/Nagib 2 % · padec 5 cm na 250 cm globine · ob steni 252,5 cm, na robu 247,5 cm/.test(pk.bom), 'kosovnica: vrstica nagiba: ' + (pk.bom.match(/Nagib[^|]{0,80}/) || [''])[0]);
    assert(!/Nagib/.test(pk.bomFlat), 'ravna kosovnica brez vrstice');

    // ── 5. DXF iz shranjene konstrukcije (strežnik) ───────────────────
    const planBody = Object.assign(P(), { project_id: 5, title: 'v368 načrt nagib', status: 'izdan', area_m2: 9.25, pad_pct: 2 });
    const plan = await (await fetch(BASE + '/api/drawings', { method: 'POST', headers: H, body: JSON.stringify(planBody) })).json();
    dids.push(plan.id);
    execFileSync('node', ['scripts/cad-migrate.js'], { cwd: ROOT, encoding: 'utf8' });
    const cons = (await (await fetch(BASE + '/api/cad', { headers: H })).json()).items;
    const con = cons.find((c) => Number(c.drawing_id) === Number(plan.id));
    assert(con, 'konstrukcija za načrt obstaja');
    const dxfRes = await fetch(BASE + '/api/cad/' + con.id + '/dxf', { headers: H });
    assert.equal(dxfRes.status, 200, 'DXF je na voljo: ' + dxfRes.status);
    const dxf = await dxfRes.text();
    assert(/Nagib 2 %\s+padec 5 cm \(kot 1,15/.test(dxf), 'DXF iz načrta ima nagib: ' + (dxf.match(/Nagib[^\n]{0,50}/) || [''])[0]);
    assert(/Visje ob steni, nizje na prostem robu/.test(dxf), 'DXF opozori na smer padea');
    assert(!/[^\x00-\x7f]/.test(dxf), 'DXF iz načrta je ASCII');
    const conFlat = cons.find((c) => c.system === 'terasa' && c.drawing_id && Number(c.drawing_id) !== Number(plan.id));
    if (conFlat) {
      const d2 = await (await fetch(BASE + '/api/cad/' + conFlat.id + '/dxf', { headers: H })).text();
      assert(!/Nagib/.test(d2), 'terasa v DXF brez nagiba');
    }

    // ── 6. shema za teraso/napušč ne sme imeti ograjnih »undefined/NaN« ──
    assert(!/undefined|NaN/.test(pk.mount), 'shema napušča brez undefined/NaN: ' + (pk.mount.match(/undefined|NaN/) || [''])[0]);
    assert(/13 nosilcev na 42 cm/.test(pk.mount), 'shema: razpored nosilcev: ' + (pk.mount.match(/A · [^|]{0,40}/) || [''])[0]);
    assert(/9,25 m²/.test(pk.mount) && /45 kos \(na ≤ 100 cm nosilca\)/.test(pk.mount), 'shema: površina in obešala');
    assert(/Obešala: 45 kos po 3,5 na nosilec; višino obešal nastavite po padcu/.test(pk.mount), 'shema: opomba o obešalih in padcu');
    assert(/Nosilci so krojení po tlorisu \(L\/U\): 23,4 m namesto 32,5 m/.test(pk.mount), 'shema: nosilci po tlorisu: ' + (pk.mount.match(/Nosilci so kroj[^·]{0,70}/) || [''])[0]);

    console.log('  DXF: »Nagib 2 % - padec 5 cm (kot 1,15)« v glavi, ASCII · paket: shema s padecem + višini, kosovnica z vrstico');
    console.log('  3D: dve temni merili (5 cm), višina scene zraste za padec (in sponke), opomba pove razliko');
    console.log('✅ v3.68: nagib je v tehničnem paketu, v DXF za žago in v 3D kot oznaki višin.');
  } finally {
    await browser.close();
    for (const id of dids) await fetch(BASE + '/api/drawings/' + id, { method: 'DELETE', headers: H }).catch(() => {});
    try { execFileSync('node', ['scripts/cad-migrate.js'], { cwd: ROOT, encoding: 'utf8' }); } catch (e) {}
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
