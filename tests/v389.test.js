// v3.89: prerez po VIŠINI — sestav in mreža iz SOMA se razrežeta na 10 pasov po
// osi Z in v vsakem se primerja prostornina. Pove, KATERI pas manjka (npr. zgornja
// deska), ne le da se gabarit ne ujema. Če je model izvožen leže, to pove.
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';

// obreži model po višini: obdrži trikotnike, ki se začnejo pod zCut (model brez vrha)
function cutTopStl(buf, zCut) {
  const n = buf.readUInt32LE(80);
  const keep = [];
  for (let i = 0; i < n; i++) {
    const off = 84 + i * 50;
    let minZ = Infinity;
    for (let j = 0; j < 3; j++) minZ = Math.min(minZ, buf.readFloatLE(off + 12 + j * 12 + 8));
    if (minZ < zCut) keep.push(buf.subarray(off, off + 50));
  }
  const out = Buffer.alloc(84 + keep.length * 50);
  buf.copy(out, 0, 0, 80);
  out.writeUInt32LE(keep.length, 80);
  keep.forEach((t, i) => t.copy(out, 84 + i * 50));
  return out;
}

// model položi: zasuk 90° okoli osi X (y' = z, z' = −y) — ista geometrija, druga os
function layStl(buf) {
  const out = Buffer.from(buf);
  const n = out.readUInt32LE(80);
  for (let i = 0; i < n; i++) {
    const off = 84 + i * 50;
    for (let j = 0; j < 3; j++) {
      const p = off + 12 + j * 12;
      const y = out.readFloatLE(p + 4), z = out.readFloatLE(p + 8);
      out.writeFloatLE(z, p + 4);
      out.writeFloatLE(-y, p + 8);
    }
    const p = off;
    const nx = out.readFloatLE(p), ny = out.readFloatLE(p + 4), nz = out.readFloatLE(p + 8);
    out.writeFloatLE(nz, p + 4);
    out.writeFloatLE(-ny, p + 8);
    out.writeFloatLE(nx, p);
  }
  return out;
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

    // ── 0) oba prereza (po dolžini in po višini) data isto skupno prostornino
    const tot = await page.evaluate(() => {
      const d = { system: 'ograja', length_cm: 1800, height_cm: 110, post_spacing: 120, board_dir: 'vzdolz' };
      const scene = SOMA.somaScene(d);
      const tris = [];
      scene.boxes.forEach((b) => {
        const x0 = b.x * 1000, x1 = (b.x + b.w) * 1000, y0 = b.y * 1000, y1 = (b.y + b.d) * 1000, z0 = b.z * 1000, z1 = (b.z + b.h) * 1000;
        const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
        [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 4, 5], [0, 5, 1], [1, 5, 6], [1, 6, 2], [2, 6, 7], [2, 7, 3], [3, 7, 4], [3, 4, 0]]
          .forEach((t) => tris.push({ a: v[t[0]], b: v[t[1]], c: v[t[2]] }));
      });
      const L = SOMA.volumeProfile(scene.boxes, tris, 10);
      const H = SOMA.heightProfile(scene.boxes, tris, 10);
      return {
        parts: scene.boxes.length,
        lenAxis: L.axis, lenOk: L.ok, lenTot: Math.round(L.rows.reduce((a, r) => a + r.theirs, 0) / 1e6),
        hAxis: H.axis, hKey: H.axisKey, hOk: H.ok, hBad: H.bad, hRows: H.rows.length,
        hTot: Math.round(H.rows.reduce((a, r) => a + r.theirs, 0) / 1e6),
        hFrom: Math.round(H.rows[0].from), hTo: Math.round(H.rows[H.rows.length - 1].to),
      };
    });
    assert.strictEqual(tot.lenAxis, 'dolžina', 'prerez po dolžini ostane privzet: ' + tot.lenAxis);
    assert.strictEqual(tot.hAxis, 'višina', 'prerez po višini ima svojo os: ' + tot.hAxis);
    assert.strictEqual(tot.hKey, 'z', 'višina je os Z');
    assert.ok(tot.hOk, 'isti model: prerez po višini se mora ujemati (' + tot.hBad + ' pasov)');
    assert.strictEqual(tot.hRows, 10, '10 pasov');
    assert.strictEqual(tot.lenTot, tot.hTot, `skupna prostornina po obeh prerezih: ${tot.lenTot} L proti ${tot.hTot} L`);
    assert.ok(tot.hFrom >= 0 && tot.hTo >= 1090, 'pasovi pokrijejo 0–1120 mm: ' + tot.hFrom + '–' + tot.hTo);
    console.log(`  ✓ ${tot.parts} delov · prerez po dolžini ${tot.lenTot} L = prerez po višini ${tot.hTot} L · pasovi ${tot.hFrom}–${tot.hTo} mm`);

    // ── 1) priloga iz SOMA: oba prereza se ujemata
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('#soma-ws-stl')]);
    const samePath = path.join(os.tmpdir(), 'soma-v389-ujema-' + stamp + '.stl');
    fs.copyFileSync(await dl.path(), samePath);
    tmp.push(samePath);
    await page.setInputFiles('#soma-attach', samePath);
    await page.waitForTimeout(1300);
    await page.locator('[data-file-name="soma-v389-ujema-' + stamp + '.stl"]').first().click();
    await page.waitForTimeout(1800);

    const i1 = await info();
    assert(/Kje se razlikuje — material po višini/.test(i1), 'blok o prerezu po višini je prikazan: ' + i1.slice(0, 240));
    assert(/prerez po višini se ujema/.test(i1), 'isti model: prerez po višini se ujema: ' + i1.slice(0, 320));
    assert(/\d+–\d+ mm [\d,]+ \/ [\d,]+ L \+?0 %/.test(i1), 'pas izpisan z mm in litri: ' + i1.slice(0, 400));
    assert(/Višina je os Z, 0 = tla/.test(i1), 'pove, katera os je višina');
    assert(!/Model je videti leže/.test(i1), 'pokončen model ni ležeč');
    console.log('  ✓ pokončen model: ' + (i1.match(/prerez po višini se ujema/) || [''])[0] + ' · 10 pasov z mm in L');

    // ── 2) model brez vrha (odrezano nad 900 mm) — razhajanje mora biti v zgornjih pasovih
    const topPath = path.join(os.tmpdir(), 'soma-v389-brez-vrha-' + stamp + '.stl');
    fs.writeFileSync(topPath, cutTopStl(fs.readFileSync(samePath), 900));
    tmp.push(topPath);
    await page.setInputFiles('#soma-attach', topPath);
    await page.waitForTimeout(1300);
    await page.locator('[data-file-name="soma-v389-brez-vrha-' + stamp + '.stl"]').first().click();
    await page.waitForTimeout(1800);

    const i2 = await info();
    assert(/Kje se razlikuje — material po višini/.test(i2), 'prerez po višini je prikazan tudi pri odrezanem modelu');
    assert(/prerez po višini se ujema/.test(i2) === false, 'odrezan model se po višini NE sme ujemati: ' + i2.slice(0, 240));
    assert(/razhaja v \d+ pasu(ovih)?/.test(i2), 'pove, v koliko pasovih razhaja: ' + i2.slice(0, 240));
    const bands = [...i2.matchAll(/([\d.]+)–([\d.]+) mm ([\d,]+) \/ ([\d,]+) L ([+\u2212-]?[\d,]+) %/g)]
      .map((m) => ({ from: Number(m[1].replace(/\./g, '')), to: Number(m[2].replace(/\./g, '')),
        mesh: Number(m[3].replace(',', '.')), asm: Number(m[4].replace(',', '.')),
        pct: Number(m[5].replace('\u2212', '-').replace(',', '.')) }));
    assert(bands.length >= 10, 'izpisanih 10 pasov: ' + bands.length);
    bands.filter((b) => b.to <= 900).forEach((b) => assert(Math.abs(b.pct) < 6, `pas ${b.from}–${b.to} mm naj se ujema: ${b.pct} %`));
    const last = bands[bands.length - 1];
    // odrezane so deske; stebri gredo skozi vso višino, zato najvišji pas ni prazen,
    // le bistveno manjši (od tod −50 % in ne −100 %)
    assert(last.pct <= -50, 'najvišji pas mora biti bistveno manjši: ' + last.pct + ' %');
    assert(last.asm > 40, 'v sestavu najvišji pas ni prazen: ' + last.asm + ' L');
    console.log('  ✓ model brez vrha: najvišji pas ' + last.mesh + ' / ' + last.asm + ' L (' + last.pct + ' %) · spodnji pasovi se ujemajo');

    // ── 3) ležeč model: ista geometrija, obrnjena os — to mora povedati
    const liePath = path.join(os.tmpdir(), 'soma-v389-leze-' + stamp + '.stl');
    fs.writeFileSync(liePath, layStl(fs.readFileSync(samePath)));
    tmp.push(liePath);
    await page.setInputFiles('#soma-attach', liePath);
    await page.waitForTimeout(1300);
    await page.locator('[data-file-name="soma-v389-leze-' + stamp + '.stl"]').first().click();
    await page.waitForTimeout(1800);

    const i3 = await info();
    assert(/ni merodajno — model je leže/.test(i3), 'ležeč model: prerez po višini ni merodajen: ' + i3.slice(0, 320));
    assert(/Model je torej izvožen leže/.test(i3), 'pove, kaj je narobe');
    assert(/obrni model v SOMA/i.test(i3) && /izvozi znova/.test(i3), 'pove, kaj narediti');
    assert(/Roksal ostane vir resnice/.test(i3), 'opozorilo pove, kdo je vir resnice');
    // ko ni merodajno, pasov NE izpišemo — ni izmišljenih številk
    assert(!/v sestavu prazno/.test(i3), 'pri ležečem modelu ne izpisujemo pasov: ' + i3.slice(0, 320));
    console.log('  ✓ ležeč model: »ni merodajno — model je leže«, brez pasov, s predlogom');

    // ── 4) zapis se ne prepiše: prerez po višini ne spremeni izračuna
    const after = await page.evaluate(() => {
      const m = wsCompute({ system: 'ograja', length_cm: 1800, height_cm: 110, post_spacing: 120 });
      return { bars: m.barsCount, pieces: m.piecesCount, kg: Math.round(m.kg) };
    });
    assert(after.bars > 0 && after.pieces > 0, 'izračun po prilogah ostane veljaven');
    assert.deepStrictEqual(errs, [], 'napake v konzoli: ' + errs.join(' | '));
    console.log(`  ✓ izračun nespremenjen: ${after.bars} palic · ${after.pieces} kosov · ${after.kg} kg`);

    await browser.close();
    console.log('\n✅ v3.89 — prerez po višini: kateri pas modela manjka');
  } catch (e) {
    await browser.close();
    tmp.forEach((p) => { try { fs.unlinkSync(p); } catch (_) {} });
    console.error('\n❌ ' + e.message);
    process.exit(1);
  }
  tmp.forEach((p) => { try { fs.unlinkSync(p); } catch (_) {} });
})();
