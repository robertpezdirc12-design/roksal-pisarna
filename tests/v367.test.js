// v3.67: nagib gre tudi v izvoze za delavnico — tisk liste razreza, CSV in Excel.
//
// Prej je nagib obstajal samo na zaslonu in na meritvenem listu; monter, ki je
// dobil listo razreza ali CSV, padea ni videl. Zdaj vse tri datoteke nosijo isto
// vrstico (nagib, padec, kot, višina ob steni / na robu), ravna izvedba pa je
// ostane brez bloka.
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const L = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 120 }, { x: 250, y: 120 }, { x: 250, y: 250 }, { x: 0, y: 250 }];
const P = (extra) => Object.assign({ system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40,
  post_size: 30, board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, title: 'v367' }, extra || {});

(async () => {
  const token = (await (await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'rok@roksal.si', password: 'demo123' }),
  })).json()).token;
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
  const mids = []; const dids = []; const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v367-'));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1500, height: 1100 }, acceptDownloads: true });
    await page.goto(BASE + '/');
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
    }
    await page.waitForSelector('#sidebar');
    await page.waitForTimeout(900);

    // ── 1. en vir besedila za vse izvoze ───────────────────────────────
    const lines = await page.evaluate((L) => {
      const mk = (extra) => wsCompute(Object.assign({ system: 'napusc', length_cm: 500, height_cm: 250,
        post_spacing: 40, post_size: 30, board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, title: 't' }, extra));
      return { pad: wsSlopeLines(mk({})), flat: wsSlopeLines(mk({ pad_pct: 0 })), warn: wsSlopeLines(mk({ pad_pct: 6 })) };
    }, L);
    assert.equal(lines.pad.length, 2, 'dve vrstici za nagib: ' + JSON.stringify(lines.pad));
    assert(/^Nagib 2 % · padec 5 cm na 250 cm globine \(kot 1,15°\)$/.test(lines.pad[0]), 'prva vrstica: ' + lines.pad[0]);
    assert(/^Ob steni 252,5 cm, na prostem robu 247,5 cm/.test(lines.pad[1]), 'druga vrstica: ' + lines.pad[1]);
    assert.equal(lines.flat.length, 0, 'ravna izvedba: brez vrstic: ' + JSON.stringify(lines.flat));
    assert.equal(lines.warn.length, 3, 'opozorilo je tretja vrstica: ' + JSON.stringify(lines.warn));

    // ── 2. tisk liste razreza ──────────────────────────────────────────
    const sheet = await page.evaluate((L) => {
      const row = { title: 'Napušč tisk', system: 'napusc', rev: 1, status: 'osnutek' };
      const m = wsCompute(Object.assign({ system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40,
        post_size: 30, board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, title: 't' }));
      const flat = wsCompute(Object.assign({ system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40,
        post_size: 30, board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, title: 't', pad_pct: 0 }));
      const html = wsCutSheetHtml(row, m, {});
      return { block: (html.match(/<div class="slope">[\s\S]*?<\/div><\/div>/) || [''])[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
        hasFlat: /class="slope"/.test(wsCutSheetHtml(row, flat, {})), css: /\.slope \{/.test(html) };
    }, L);
    assert(/Nagib in padec/.test(sheet.block), 'tisk ima blok »Nagib in padec«: ' + sheet.block);
    assert(/padec 5 cm na 250 cm globine/.test(sheet.block) && /na prostem robu 247,5 cm/.test(sheet.block), 'tisk: iste številke: ' + sheet.block);
    assert.equal(sheet.hasFlat, false, 'ravna izvedba na tisku brez bloka');
    assert(sheet.css, 'CSS za blok nagiba je na listu');

    // ── 3. načrt z nagibom → CSV in Excel iz Delavnice ─────────────────
    const m1 = await (await fetch(BASE + '/api/measurements', { method: 'POST', headers: H,
      body: JSON.stringify({ title: 'v367 izmera', kind: 'napusc', scale: 1, height_cm: 250, post_spacing: 40,
        project_id: 5, outline: L, pad_pct: 2 }) })).json();
    mids.push(m1.id);
    const planBody = Object.assign(P(), { project_id: 5, measurement_id: m1.id, title: 'v367 načrt nagib',
      status: 'izdan', area_m2: 9.25, pad_pct: 2 });
    const planRes = await fetch(BASE + '/api/drawings', { method: 'POST', headers: H, body: JSON.stringify(planBody) });
    const plan = await planRes.json();
    dids.push(plan.id);
    assert(plan && plan.id, 'načrt je shranjen');

    await page.evaluate(async (id) => {
      await loadResource('drawings', true).catch(() => {});
      openWorkshopSheet((S.data.drawings || []).find((x) => x.id === id));
    }, plan.id);
    await page.waitForTimeout(1200);

    // izvozi so zaklenjeni, dokler kontrolni seznam ni potrjen (v3.39) — v testu
    // potrdimo z obrazloženimi izjemami, enako kot pisarna
    let dlCsv = await Promise.all([page.waitForEvent('download', { timeout: 3000 }).catch(() => null), page.click('#ws-csv')]).then((r) => r[0]);
    if (!dlCsv) {
      await page.waitForSelector('#ws-ready-save', { timeout: 8000 });
      for (const i of await page.locator('[data-rk-input]').all()) await i.fill('preverjeno v testu v3.67');
      await page.click('#ws-ready-save');
      await page.waitForSelector('#ws-csv', { timeout: 15000 });
      await page.waitForTimeout(800);
      dlCsv = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('#ws-csv')]).then((r) => r[0]);
    }
    const csvPath = path.join(tmp, 'razrez.csv');
    await dlCsv.saveAs(csvPath);
    const csv = fs.readFileSync(csvPath, 'utf8');
    assert(/"Nagib \(%\)";"2";"padec \(cm\)";"5"/.test(csv), 'CSV ima nagib in padec: ' + (csv.split(/\r?\n/).find((l) => /Nagib/.test(l)) || ''));
    assert(/"Višina";"ob steni";"252,5";"na robu";"247,5"/.test(csv), 'CSV ima višini: ' + (csv.split(/\r?\n/).find((l) => /Višina/.test(l)) || ''));

    const dlX = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('#ws-xlsx')]).then((r) => r[0]);
    const xPath = path.join(tmp, 'razrez.xlsx');
    await dlX.saveAs(xPath);
    const shared = execFileSync('python3', ['-c',
      'import sys,zipfile,re;z=zipfile.ZipFile(sys.argv[1]);' +
      'print("".join(z.read(n).decode("utf-8") for n in z.namelist() if n.endswith(".xml")))', xPath]).toString();
    assert(/Nagib 2 % · padec 5 cm na 250 cm globine/.test(shared), 'Excel ima vrstico nagiba v glavi razreza');
    assert(/Višina na prostem robu/.test(shared) && /247\.5/.test(shared), 'Excel ima povzetek z višinami');
    assert(/Nagib in padec/.test(shared), 'Excel ima razdelek »Nagib in padec«');

    // ── 4. 3D scena iz shranjenega načrta nosi iste številke ───────────
    const { sceneOf } = require('../cad/scene.js');
    const sc = sceneOf(plan);
    assert(sc.slope && sc.slope.pct === 2, '3D scena ima nagib: ' + JSON.stringify(sc.slope));
    assert.equal(Math.round(sc.slope.dropMm), 50, '3D padec 50 mm: ' + sc.slope.dropMm);
    assert(/Nagib 2 % je v 3D prikazan kot padec 5 cm/.test(sc.note || ''), '3D opomba o padcu: ' + sc.note);

    console.log('  tisk: »Nagib in padec — Nagib 2 % · padec 5 cm na 250 cm globine (kot 1,15°) / Ob steni 252,5 cm, na prostem robu 247,5 cm«');
    console.log('  CSV: „Nagib (%)";2;"padec (cm)";5 + višini · Excel: glava razreza + razdelek »Nagib in padec« · 3D: padec 50 mm');
    console.log('✅ v3.67: nagib je v listi razreza, CSV in Excelu — ravna izvedba ostane brez bloka.');
  } finally {
    await browser.close();
    for (const id of dids) await fetch(BASE + '/api/drawings/' + id, { method: 'DELETE', headers: H }).catch(() => {});
    for (const id of mids) await fetch(BASE + '/api/measurements/' + id, { method: 'DELETE', headers: H }).catch(() => {});
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
