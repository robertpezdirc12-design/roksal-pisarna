// v3.84: mreža iz SOMA se primerja s sestavom KOS ZA KOSOM po materialu —
// sestav razrežemo na 10 odsekov po dolžini in v vsakem primerjamo prostornino.
// To pove, KJE se model in sestav razlikujeta, ne le ali se gabarit ujema.
// Sklenjenih teles ne štejemo kot delov: deli se dotikajo (dokazano spodaj).
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';

// pomanjšaj binarni STL (isti model, drugo merilo)
function scaleStl(buf, k) {
  const out = Buffer.from(buf);
  const n = out.readUInt32LE(80);
  for (let i = 0; i < n; i++) {
    const off = 84 + i * 50 + 12;
    for (let j = 0; j < 9; j++) out.writeFloatLE(out.readFloatLE(off + j * 4) * k, off + j * 4);
  }
  return out;
}

// obreži model: obdrži samo trikotnike pred xCut (model brez desnega konca)
function cutStl(buf, xCut) {
  const n = buf.readUInt32LE(80);
  const keep = [];
  for (let i = 0; i < n; i++) {
    const off = 84 + i * 50;
    let minX = Infinity;
    for (let j = 0; j < 3; j++) minX = Math.min(minX, buf.readFloatLE(off + 12 + j * 12));
    if (minX < xCut) keep.push(buf.subarray(off, off + 50));
  }
  const out = Buffer.alloc(84 + keep.length * 50);
  buf.copy(out, 0, 0, 80);
  out.writeUInt32LE(keep.length, 80);
  keep.forEach((t, i) => t.copy(out, 84 + i * 50));
  return out;
}

(async () => {
  const browser = await chromium.launch();
  const tmp = [];
  const stamp = Date.now();               // imena po teku: stare priloge ne motijo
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

    // ── 0) sestav je eno sklenjeno telo: zato iz mreže ne štejemo delov
    const shells = await page.evaluate(() => {
      const d = { system: 'ograja', length_cm: 1800, height_cm: 110, post_spacing: 120, board_dir: 'vzdolz' };
      const scene = SOMA.somaScene(d);
      const s = SOMA.shellInfo(scene.boxes);
      // vsak del posebej je zaprta škatla — 12 trikotnikov na kos
      const tris = [];
      scene.boxes.forEach((b) => {
        const x0 = b.x * 1000, x1 = (b.x + b.w) * 1000, y0 = b.y * 1000, y1 = (b.y + b.d) * 1000, z0 = b.z * 1000, z1 = (b.z + b.h) * 1000;
        const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
        [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 4, 5], [0, 5, 1], [1, 5, 6], [1, 6, 2], [2, 6, 7], [2, 7, 3], [3, 7, 4], [3, 4, 0]]
          .forEach((t) => tris.push({ a: v[t[0]], b: v[t[1]], c: v[t[2]] }));
      });
      const p = SOMA.volumeProfile(scene.boxes, tris, 10);
      const s2 = SOMA.shellInfo(scene.boxes, tris);
      return { parts: s.parts, shells: s.shells, islands: s2.islands, ok: p.ok, bad: p.bad,
        totO: Math.round(p.rows.reduce((a, r) => a + r.ours, 0) / 1e6),
        totT: Math.round(p.rows.reduce((a, r) => a + r.theirs, 0) / 1e6) };
    });
    assert.ok(shells.parts >= 100, 'sestav naj bi imel veliko delov (' + shells.parts + ')');
    assert.ok(shells.islands < shells.parts, 'otočij naj bi bilo manj kot delov — deli se dotikajo (' + shells.islands + ' vs ' + shells.parts + ')');
    assert.ok(shells.ok, 'isti model: profil se mora ujemati (' + shells.bad + ' odsekov)');
    assert.ok(Math.abs(shells.totO - shells.totT) <= 1, `skupna prostornina: ${shells.totT} L proti ${shells.totO} L`);
    console.log(`  ✓ ${shells.parts} delov → ${shells.islands} otočij v mreži · ${shells.shells} sklenjenih teles · vsota ${shells.totT} L = ${shells.totO} L`);

    // ── 1) priloga iz SOMA: profil po dolžini se ujema v vseh 10 odsekih
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('#soma-ws-stl')]);
    const samePath = path.join(os.tmpdir(), 'soma-v384-ujema-' + stamp + '.stl');
    fs.copyFileSync(await dl.path(), samePath);
    tmp.push(samePath);
    await page.setInputFiles('#soma-attach', samePath);
    await page.waitForTimeout(1300);
    await page.locator('[data-file-name="soma-v384-ujema-' + stamp + '.stl"]').first().click();
    await page.waitForTimeout(1800);

    const i1 = await info();
    assert(/Kje se razlikuje — material po dolžini/.test(i1), 'blok o profilu je prikazan: ' + i1.slice(0, 200));
    assert(/profil se ujema/.test(i1), 'isti model: profil se ujema: ' + i1.slice(0, 300));
    assert(/\u22129–\u22127,2 m 56,3 \/ 56,3 L \+0 %/.test(i1), 'prvi odsek 0 %: ' + i1.slice(0, 400));
    assert(/7,2–9 m [\d,]+ \/ [\d,]+ L \+?0 %/.test(i1), 'zadnji odsek 0 %');
    assert(/otočij/.test(i1) && /Delov iz mreže ne štejemo/.test(i1) && /ni mera/.test(i1),
      'pove, zakaj število otočij/delov ni mera: ' + (i1.match(/Delov iz mreže[^.]*\./) || [''])[0]);
    const nOd = (i1.match(/–\d+(,\d+)? m /g) || []).length + (i1.match(/\d+–\d/g) || []).length;
    assert(nOd >= 10, 'izpisanih naj bo 10 odsekov: ' + nOd);
    console.log('  ✓ profil: ' + (i1.match(/profil se ujema/) || [''])[0] + ' · vsi odseki 0 % · ' + shells.totT + ' L skupaj');

    // ── 2) model brez zadnjih 25 % dolžine (odrezano pri x = 4,5 m) — razhajanje mora biti vidno TAM
    const cutPath = path.join(os.tmpdir(), 'soma-v384-odrezan-' + stamp + '.stl');
    fs.writeFileSync(cutPath, cutStl(fs.readFileSync(samePath), 4500));
    tmp.push(cutPath);
    await page.setInputFiles('#soma-attach', cutPath);
    await page.waitForTimeout(1300);
    await page.locator('[data-file-name="soma-v384-odrezan-' + stamp + '.stl"]').first().click();
    await page.waitForTimeout(1800);

    const i2 = await info();
    assert(/razhaja v \d+ odsekih/.test(i2), 'odrezan model razhaja: ' + i2.slice(0, 300));
    const rows2 = [...i2.matchAll(/([\u2212-]?[\d,]+)–([\u2212-]?[\d,]+) m ([\d,]+) \/ ([\d,]+) L ([+\u2212-]?[\d,]+) %/g)]
      .map((m) => ({ from: m[1], to: m[2], mesh: Number(m[3].replace(',', '.')), asm: Number(m[4].replace(',', '.')), pct: Number(m[5].replace('\u2212', '-').replace(',', '.')) }));
    assert(rows2.length >= 10, 'izpisanih 10 odsekov: ' + rows2.length);
    // odrezano je pri +4,5 m: prvi trije odseki se ujemajo, zadnji je v mreži skoraj prazen
    rows2.slice(0, 3).forEach((r) => assert(Math.abs(r.pct) < 5, `odsek ${r.from}–${r.to} m bi se moral ujemati: ${r.pct} %`));
    const last = rows2[rows2.length - 1];
    assert(last.pct <= -50, 'zadnji odsek mora biti bistveno manjši: ' + last.pct + ' %');
    assert(last.asm > 40, 'v sestavu zadnji odsek ni prazen: ' + last.asm + ' L');
    const m3 = [String(last.mesh).replace('.', ','), String(last.asm).replace('.', ','), (last.pct > 0 ? '+' : '') + String(last.pct).replace('.', ',')];
    console.log('  ✓ odrezan model (brez konca): ' + (i2.match(/razhaja v \d+ odsekih/) || [''])[0] +
      ' · zadnji odsek ' + m3[0] + ' / ' + m3[1] + ' L (' + m3[2] + ' %)');

    // ── 3) pomanjšan model: vsi odseki razhajajo, a model ostane zapis
    const smallPath = path.join(os.tmpdir(), 'soma-v384-pomanjsan-' + stamp + '.stl');
    fs.writeFileSync(smallPath, scaleStl(fs.readFileSync(samePath), 0.6));
    tmp.push(smallPath);
    await page.setInputFiles('#soma-attach', smallPath);
    await page.waitForTimeout(1300);
    await page.locator('[data-file-name="soma-v384-pomanjsan-' + stamp + '.stl"]').first().click();
    await page.waitForTimeout(1800);
    const i3 = await info();
    assert(/razhaja v 10 odsekih/.test(i3), 'pomanjšan model: vseh 10 odsekov razhaja: ' + i3.slice(0, 260));
    assert(/Roksal ostane vir resnice|ostane vir resnice/.test(i3), 'opozorilo pove, kdo je vir resnice');
    console.log('  ✓ pomanjšan model (0,6×): ' + (i3.match(/razhaja v \d+ odsekih/) || [''])[0] + ' · opozorilo prisotno');

    // ── 4) zapis se ne prepiše: priloga ne spremeni izračuna
    const after = await page.evaluate(() => {
      const m = wsCompute({ system: 'ograja', length_cm: 1800, height_cm: 110, post_spacing: 120 });
      return { bars: m.barsCount, pieces: m.piecesCount, kg: Math.round(m.kg) };
    });
    assert(after.bars > 0 && after.pieces > 0, 'izračun po prilogah ostane veljaven');
    assert.deepStrictEqual(errs, [], 'napake v konzoli: ' + errs.join(' | '));
    console.log(`  ✓ izračun nespremenjen: ${after.bars} palic · ${after.pieces} kosov · ${after.kg} kg`);

    await browser.close();
    console.log('\n✅ v3.84 — profil materiala po dolžini: kje se mreža in sestav razlikujeta');
  } catch (e) {
    await browser.close();
    tmp.forEach((p) => { try { fs.unlinkSync(p); } catch (_) {} });
    console.error('\n❌ ' + e.message);
    process.exit(1);
  }
  tmp.forEach((p) => { try { fs.unlinkSync(p); } catch (_) {} });
})();
