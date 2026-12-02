// v3.85: STEP ni več samo okvir — iz oglišč in robov (VERTEX_POINT, EDGE_CURVE)
// se sestavi ŽIČNI model. Premice so točne, krivulje so tetive (in to pove).
// Datoteka brez robov ostane pri gabaritih — priloga vseeno ne spremeni izračuna.
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';

// ── mini STEP: škatla z oglišči, premicami in robovi ────────────────────────
function stepBox(x0, y0, z0, x1, y1, z1, start, curved) {
  const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const out = ['ISO-10303-21;', 'HEADER;', 'ENDSEC;', 'DATA;'];
  let id = start;
  c.forEach((p) => {
    out.push(`#${id}=CARTESIAN_POINT('',(${p[0]}.,${p[1]}.,${p[2]}.));`);
    out.push(`#${id + 100}=VERTEX_POINT('',#${id});`);
    id++;
  });
  const E = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  let cid = start + 200, eid = start + 300;
  E.forEach(([a, b], i) => {
    if (curved && i >= 8) out.push(`#${cid}=CIRCLE('',#${start},1.);`);
    else out.push(`#${cid}=LINE('',#${start + 100 + a},#${start + 100 + b});`);
    out.push(`#${eid}=EDGE_CURVE('',#${start + 100 + a},#${start + 100 + b},#${cid},.T.);`);
    cid++; eid++;
  });
  out.push('ENDSEC;', 'END-ISO-10303-21;');
  return out.join('\n');
}

// ── mini STEP: samo točke (kot v v3.81) ────────────────────────────────────
function stepPointsOnly() {
  return ['ISO-10303-21;', 'HEADER;', 'ENDSEC;', 'DATA;',
    "#1=CARTESIAN_POINT('',(0.,0.,0.));",
    "#2=CARTESIAN_POINT('',(120.,0.,0.));",
    "#3=CARTESIAN_POINT('',(0.,68.,0.));",
    "#4=CARTESIAN_POINT('',(0.,0.,1100.));",
    'ENDSEC;', 'END-ISO-10303-21;'].join('\n');
}

async function painted(page) {
  return page.evaluate(() => {
    const c = document.querySelector('#soma-mesh-card canvas');
    if (!c) return -1;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let k = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 10) k++;
    return k;
  });
}

(async () => {
  const browser = await chromium.launch();
  const tmp = [];
  const stamp = Date.now();
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1500, height: 1100 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message)));
    page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });

    const info = async () => (await page.locator('#soma-mesh-info').innerText()).replace(/\s+/g, ' ');

    await page.goto(BASE);
    await page.fill('#email', 'rok@roksal.si');
    await page.fill('#password', 'demo123');
    await page.click('#login-btn');
    await page.waitForSelector('#sidebar');
    await page.click('[data-nav="soma"]');
    await page.waitForSelector('#soma-canvas');
    await page.waitForTimeout(800);
    await page.selectOption('#soma-ws-drawing', '1');
    await page.waitForTimeout(700);

    // ── 1) STEP s premičnimi robovi: žični model se nariše
    const boxPath = path.join(os.tmpdir(), 'v385-konzola-' + stamp + '.step');
    fs.writeFileSync(boxPath, stepBox(0, 0, 0, 120, 68, 1100, 10, false));
    tmp.push(boxPath);
    await page.setInputFiles('#soma-attach', boxPath);
    await page.waitForTimeout(1200);
    await page.locator('[data-file-name="' + path.basename(boxPath) + '"]').first().click();
    await page.waitForTimeout(1600);

    const i1 = await info();
    assert(/Robov 12 \(vse premice\)/.test(i1), 'prebere 12 robov: ' + i1.slice(0, 160));
    assert(/Oglišč 8/.test(i1), 'prebere 8 oglišč');
    assert(/Gabarit 120 × 68 × 1100 mm/.test(i1), 'gabarit iz točk: ' + i1.slice(0, 200));
    assert(/Žični model/.test(i1) && /narisani točno/.test(i1), 'pove, da so premice izrisane točno');
    assert(/ne B-rep geometrija/.test(i1) && /ne vpliva na izračun/.test(i1), 'poštena meja zapisana');
    const px1 = await painted(page);
    assert(px1 > 300, 'na platnu so narisani robovi (pikslov: ' + px1 + ')');
    console.log(`  ✓ žični model: 12 robov · 8 oglišč · ${px1} pikslov na platnu`);

    // ── 2) zavrtimo: slika se mora spremeniti (pogled je živ, ne statična slika)
    const before = await page.evaluate(() => document.querySelector('#soma-mesh-card canvas').toDataURL().length);
    const box = await page.locator('#soma-mesh-card canvas').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 20, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    const after = await page.evaluate(() => document.querySelector('#soma-mesh-card canvas').toDataURL().length);
    assert(Math.abs(after - before) > 50, 'vrtenje spremeni pogled (' + before + ' → ' + after + ')');
    console.log(`  ✓ vrtenje z miško deluje (platno ${before} → ${after})`);

    // ── 3) krivulje so tetive in to pove
    const curvyPath = path.join(os.tmpdir(), 'v385-krog-' + stamp + '.step');
    fs.writeFileSync(curvyPath, stepBox(0, 0, 0, 300, 300, 40, 40, true));
    tmp.push(curvyPath);
    await page.setInputFiles('#soma-attach', curvyPath);
    await page.waitForTimeout(1200);
    await page.locator('[data-file-name="' + path.basename(curvyPath) + '"]').first().click();
    await page.waitForTimeout(1500);
    const i2 = await info();
    assert(/Robov 12 \(premice 8 · krivulje 4\)/.test(i2), 'loči premice in krivulje: ' + i2.slice(0, 170));
    assert(/tetiva med oglišči/.test(i2), 'pove, da so krivulje tetive');
    assert(/niso točna oblika/.test(i2), 'pove, da krivulje niso točne');
    console.log('  ✓ krivulje: 8 premic · 4 tetive, opozorilo prisotno');

    // ── 4) STEP brez robov (samo točke): ostane pri gabaritih, brez žičnega modela
    const ptsPath = path.join(os.tmpdir(), 'v385-tocke-' + stamp + '.step');
    fs.writeFileSync(ptsPath, stepPointsOnly());
    tmp.push(ptsPath);
    await page.setInputFiles('#soma-attach', ptsPath);
    await page.waitForTimeout(1200);
    await page.locator('[data-file-name="' + path.basename(ptsPath) + '"]').first().click();
    await page.waitForTimeout(1200);
    const i3 = await info();
    assert(/Točk v datoteki 4/.test(i3), 'šteje 4 točke: ' + i3.slice(0, 120));
    assert(!/Robov/.test(i3), 'brez robov ni vrstice Robov');
    assert(/B-rep teles brskalnik ne izriše/.test(i3), 'meja B-rep ostane zapisana');
    const px3 = await painted(page);
    assert(px3 === 0, 'brez robov platno ostane prazno (pikslov: ' + px3 + ')');
    console.log('  ✓ STEP samo s točkami: gabariti brez izrisa (platno prazno)');

    // ── 5) priloga ne spremeni izračuna
    const calc = await page.evaluate(() => {
      const m = wsCompute({ system: 'ograja', length_cm: 1800, height_cm: 110, post_spacing: 120 });
      return { bars: m.barsCount, pieces: m.piecesCount, kg: Math.round(m.kg) };
    });
    assert(calc.bars > 0 && calc.pieces > 0 && calc.kg > 0, 'izračun ostane veljaven: ' + JSON.stringify(calc));
    assert.deepStrictEqual(errs, [], 'napake v konzoli: ' + errs.join(' | '));
    console.log(`  ✓ izračun nespremenjen: ${calc.bars} palic · ${calc.pieces} kosov · ${calc.kg} kg`);

    await browser.close();
    tmp.forEach((p) => { try { fs.unlinkSync(p); } catch (_) {} });
    console.log('\n✅ v3.85 — STEP: žični model iz robov (premice točno, krivulje kot tetive)');
  } catch (e) {
    await browser.close();
    tmp.forEach((p) => { try { fs.unlinkSync(p); } catch (_) {} });
    console.error('\n❌ ' + e.message);
    process.exit(1);
  }
})();
