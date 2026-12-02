// v3.69: obešala so v 3D vidna in javna povezava za stranko pokaže padec.
//
// Prej so bila obešala samo številka v kosovnici: monter ni videl, kje visijo,
// stranka pa na povezavi ni videla ne padea ne obešal. Zdaj 3D scena nariše
// jeklene sponke pod nosilci (isto število kot model), javna scena pa pošlje
// `slope` in opis pod 3D pove nagib ter število obešal.
const { chromium } = require('playwright');
const assert = require('assert');
const { execFileSync } = require('child_process');
const path = require('path');
const { sceneOf } = require('../cad/scene.js');
const { svgOf } = require('../cad/scene-svg.js');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const ROOT = path.resolve(__dirname, '..');
const L = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 120 }, { x: 250, y: 120 }, { x: 250, y: 250 }, { x: 0, y: 250 }];
const P = (extra) => Object.assign({ system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40,
  post_size: 30, board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, title: 'v369' }, extra || {});

(async () => {
  const token = (await (await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'rok@roksal.si', password: 'demo123' }),
  })).json()).token;
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
  const dids = [];
  const browser = await chromium.launch();
  try {
    // ── 1. obešala v 3D: isto število kot model, znotraj tlorisa ──────
    const sc = sceneOf(P());
    const steel = sc.boxes.filter((b) => b.mat === 'steel');
    assert.equal(sc.counts.hangers, 45, 'scena prešteje 45 obešal: ' + sc.counts.hangers);
    assert.equal(steel.length, 45, '45 jeklenih sponk v geometriji: ' + steel.length);
    assert(steel.every((b) => b.x >= -0.001 && b.x + b.w <= 5.041 && b.y >= -0.001 && b.y + b.d <= 2.501),
      'sponke ostanejo znotraj tlorisa (ne razširijo mere scene)');
    assert(steel.every((b) => Math.abs(b.h - 0.03) < 1e-6), 'vsaka sponka je visoka 3 cm');
    // sponke visijo pod nosilci: dve po višini ločeni skupini glede na padec
    const zs = steel.map((b) => Math.round(b.z * 1000) / 1000);
    assert(Math.min(...zs) < Math.max(...zs) - 0.03, 'sponke sledijo padcu (razlika v višini): ' + Math.min(...zs) + ' … ' + Math.max(...zs));
    assert(/Obešala so v 3D prikazana kot 45 jeklenih sponk/.test(sc.note), 'opomba 3D pove obešala: ' + sc.note);
    const ter = sceneOf({ system: 'terasa', length_cm: 400, height_cm: 300, post_spacing: 40, board_w: 150, board_gap: 5, board_dir: 'vzdolz', title: 't' });
    assert.equal(ter.counts.hangers, 0, 'terasa brez obešal v 3D');
    assert.equal(ter.boxes.filter((b) => b.mat === 'steel').length, 0, 'terasa brez jeklenih sponk');

    // ── 2. ista scena v SVG (PDF za stranko) — sponke in padec ────────
    const svg = svgOf(sc, { w: 900, h: 380, finish: 'teak', rev: 1, title: 't' });
    assert(/<svg/.test(svg) && svg.length > 2000, 'SVG scena je izdelana: ' + svg.length);
    // sponke so v SVG-ju (barve so senčene, zato primerjamo z isto sceno brez njih)
    const svgTerasa = svgOf(sceneOf({ system: 'terasa', length_cm: 500, height_cm: 250, post_spacing: 40,
      post_size: 30, board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, title: 't' }), { w: 900, h: 380, finish: 'teak', rev: 1, title: 't' });
    assert(svg.length > svgTerasa.length * 1.2, 'SVG napušča je bogatejši od iste plošče brez obešal: ' + svg.length + ' vs ' + svgTerasa.length);
    assert(svg === svgOf(sc, { w: 900, h: 380, finish: 'teak', rev: 1, title: 't' }), 'SVG je determinističen');

    // ── 3. javna scena ponudbe vrne slope in counts.hangers ───────────
    const planBody = Object.assign(P(), { project_id: 5, title: 'v369 načrt', status: 'izdan', area_m2: 9.25, pad_pct: 2 });
    const plan = await (await fetch(BASE + '/api/drawings', { method: 'POST', headers: H, body: JSON.stringify(planBody) })).json();
    dids.push(plan.id);
    execFileSync('node', ['scripts/cad-migrate.js'], { cwd: ROOT, encoding: 'utf8' });
    const cons = (await (await fetch(BASE + '/api/cad', { headers: H })).json()).items;
    const con = cons.find((c) => Number(c.drawing_id) === Number(plan.id));
    assert(con, 'konstrukcija obstaja');
    const priv = await (await fetch(BASE + '/api/cad/' + con.id + '/scene', { headers: H })).json();
    assert(priv.slope && priv.slope.pct === 2, 'zasebna scena ima nagib: ' + JSON.stringify(priv.slope));
    assert(priv.counts.hangers === 45, 'zasebna scena ima 45 obešal: ' + priv.counts.hangers);

    const share = await (await fetch(BASE + '/api/drawings/' + plan.id + '/share', { method: 'POST', headers: H, body: '{}' })).json();
    assert(share && share.token, 'javna povezava je ustvarjena');

    // ponudba na tem načrtu → javna scena ponudbe
    const q = await (await fetch(BASE + '/api/quotes', { method: 'POST', headers: H, body: JSON.stringify({
      project_id: 5, number: 'PON-V369', drawing_id: plan.id, status: 'poslano',
      items: [{ desc: 'Napušč WPC', qty: 9.25, unit: 'm²', price: 165 }],
    }) })).json();
    const qid = q.id || (q.quote && q.quote.id);
    assert(qid, 'ponudba je ustvarjena');
    const qshare = await (await fetch(BASE + '/api/quotes/' + qid + '/share', { method: 'POST', headers: H, body: '{}' })).json();
    const qtok = qshare.token || (qshare.quote && qshare.quote.token);
    assert(qtok, 'javna povezava ponudbe: ' + JSON.stringify(qshare).slice(0, 120));
    const pub = await (await fetch(BASE + '/api/public/quote/' + qtok + '/scene')).json();
    assert(pub.ok && pub.boxes.length > 50, 'javna scena ima škatle: ' + pub.boxes.length);
    assert(pub.slope && pub.slope.pct === 2 && Math.round(pub.slope.dropMm) === 50, 'javna scena pošlje nagib 2 % / 50 mm: ' + JSON.stringify(pub.slope));
    assert(pub.counts.hangers === 45, 'javna scena pošlje 45 obešal: ' + pub.counts.hangers);

    // ── 4. opis pod 3D na javni strani pove padec in obešala ──────────
    const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    await page.goto(BASE + '/potrditev.html?t=' + encodeURIComponent(qtok));
    await page.waitForTimeout(2500);
    const meta = await page.evaluate(() => {
      const el = document.querySelector('#v3meta');
      return el ? el.textContent : '';
    });
    assert(meta, 'javna stran ima opis pod 3D (#v3meta)');
    assert(/45 obešal/.test(meta), 'javni opis pove obešala: ' + meta);
    assert(/nagib 2 % \(padec 5 cm\)/.test(meta), 'javni opis pove nagib: ' + meta);

    // čiščenje ponudbe
    await fetch(BASE + '/api/quotes/' + qid, { method: 'DELETE', headers: H }).catch(() => {});

    // ── 5. sirote: konstrukcija izbrisane risbe se počisti ───────────
    const ghost = await (await fetch(BASE + '/api/drawings', { method: 'POST', headers: H,
      body: JSON.stringify(Object.assign(P(), { project_id: 5, title: 'v369 sirota', pad_pct: 2 })) })).json();
    execFileSync('node', ['scripts/cad-migrate.js'], { cwd: ROOT, encoding: 'utf8' });
    const before = (await (await fetch(BASE + '/api/cad', { headers: H })).json()).items;
    assert(before.some((c) => Number(c.drawing_id) === Number(ghost.id)), 'konstrukcija za začasno risbo obstaja');
    await fetch(BASE + '/api/drawings/' + ghost.id, { method: 'DELETE', headers: H });
    const mig = execFileSync('node', ['scripts/cad-migrate.js'], { cwd: ROOT, encoding: 'utf8' });
    const after = (await (await fetch(BASE + '/api/cad', { headers: H })).json()).items;
    assert(!after.some((c) => Number(c.drawing_id) === Number(ghost.id)), 'konstrukcija izbrisane risbe je počinjena');
    assert(/odstranjene sirote/.test(mig), 'migracija pove, da je siroto odstranila: ' + mig.split('\n').filter((l) => /sirote/.test(l)).join(''));

    console.log('  3D: 45 jeklenih sponk (3 cm) pod nosilci, znotraj tlorisa, sledijo padcu · SVG za PDF vsebuje jeklo');
    console.log('  javna scena ponudbe: slope 2 % / 50 mm + counts.hangers 45 · opis na strani pove obešala in padec');
    console.log('✅ v3.69: obešala so vidna v 3D, stranka na javni povezavi pa vidi padec in obešala.');
  } finally {
    await browser.close();
    for (const id of dids) await fetch(BASE + '/api/drawings/' + id, { method: 'DELETE', headers: H }).catch(() => {});
    try { execFileSync('node', ['scripts/cad-migrate.js'], { cwd: ROOT, encoding: 'utf8' }); } catch (e) {}
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
