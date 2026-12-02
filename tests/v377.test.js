// v3.77: SOMA kot DODATNA stran v Roksal Pisarni — pripravi paket za namizno
// aplikacijo SOMA in primerja, kar ta vrne. Nobena obstoječa stran se ne
// spremeni; povezava je izmenjava datotek (SOMA: »every bridge is a file
// handoff«), zato v pisarni ni odjemalca, ključa ali sinhronizacije.
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';

// minimalno branje ZIP-a, ki ga sestavi soma.js (STORE, brez stiskanja)
function unzip(buf) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert(eocd >= 0, 'zip ima EOCD zapis');
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const out = {};
  for (let i = 0; i < count; i++) {
    assert.equal(buf.readUInt32LE(off), 0x02014b50, 'centralni zapis ' + i);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    const name = buf.slice(off + 46, off + 46 + nameLen).toString('utf8');
    // lokalni zapis: 30 + ime + extra, nato podatki (STORE)
    const lNameLen = buf.readUInt16LE(localOff + 26);
    const lExtraLen = buf.readUInt16LE(localOff + 28);
    const size = buf.readUInt32LE(off + 20);
    const start = localOff + 30 + lNameLen + lExtraLen;
    out[name] = buf.slice(start, start + size).toString('utf8');
    off += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

(async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 980 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message)));
    await page.goto(BASE);
    await page.fill('#email', 'rok@roksal.si');
    await page.fill('#password', 'demo123');
    await page.click('#login-btn');
    await page.waitForSelector('#sidebar');

    // ── 1. stran je dodatna in vidna ─────────────────────────────────────
    assert.equal(await page.locator('[data-nav="soma"]').count(), 1, 'SOMA je v meniju');
    assert(/SOMA/.test(await page.locator('[data-nav="soma"]').innerText()), 'meni pove SOMA');
    await page.evaluate(() => { location.hash = '#/soma'; });
    await page.waitForSelector('[data-soma-pack]');
    const txt = await page.locator('#view').innerText();
    assert(/Pripravi paket za SOMA/.test(txt), 'stran ima pripravo paketa');
    assert(/Priloži rezultat iz SOMA/.test(txt), 'stran ima primerjavo rezultata');
    assert(/ločena aplikacija/.test(txt), 'stran pove, da je SOMA ločena aplikacija');
    assert.equal(await page.locator('[data-soma-pack]').count(), 3, 'trije demo načrti so na voljo');

    // ── 2. paket: zip z roksal.json, NOTES.md, AGENTS.md, parts.csv ──────
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-soma-pack]').first().click(),
    ]);
    const zipPath = await dl.path();
    const files = unzip(fs.readFileSync(zipPath));
    assert(dl.suggestedFilename().startsWith('roksal-soma-'), 'ime datoteke pove Roksal-SOMA: ' + dl.suggestedFilename());
    ['inputs/roksal.json', 'NOTES.md', 'AGENTS.md', 'parts.csv'].forEach((n) => assert(files[n], 'paket vsebuje ' + n));
    const handoff = JSON.parse(files['inputs/roksal.json']);
    assert.equal(handoff.schema, 'roksal.soma/1', 'shema handoffa je navedena');
    assert(handoff.dimensions.length >= 2, 'mere so v paketu: ' + handoff.dimensions.length);
    const dim = handoff.dimensions.find((x) => x.id === 'length_cm');
    assert(dim && dim.value > 0, 'dolžina je med merami');
    assert(['measured', 'assumed', 'standard'].includes(dim.source), 'vir mere je preslikan: ' + dim.source);
    assert(dim.roksal_source, 'ostane tudi naš vir: ' + dim.roksal_source);
    assert(handoff.features.some((f) => f.kind === 'post'), 'komponenta stebrov je opisana');
    assert(Array.isArray(handoff.rules), 'pravila so v paketu');
    assert(/nima peskovnika|Ne spreminjaj Roksalovega razreza/.test(files['AGENTS.md']), 'navodila za agenta so v paketu');
    assert(/Dolžina/.test(files['NOTES.md']), 'NOTES.md navaja mere');
    assert(/;/.test(files['parts.csv']), 'parts.csv je ločen s podpičjem');
    // demo načrti nimajo zabeleženega vira mer → vir je assumed in to je v opombah
    assert(dim.source === 'assumed', 'brez izmere je vir assumed (ne izmišljujemo): ' + dim.source);
    assert(/assumed/.test(files['NOTES.md']), 'NOTES.md opozori na neizmerjene mere');
    console.log(`  paket: ${Object.keys(files).length} datotek · ${handoff.dimensions.length} mer · shema ${handoff.schema}`);

    // ── 3. primerjava z odgovorom iz SOMA (samo branje) ──────────────────
    const somaJson = JSON.stringify({
      schema: 'soma.bom/1',
      parts: [
        { name: 'Konzola stebra 68', qty: 16, length_mm: 120 },
        { name: 'Vijak A2 M10x110', qty: 64 },
      ],
      dimensions: { bbox_x: 1200, bbox_y: 250, bbox_z: 110 },
    });
    const tmp = require('path').join(require('os').tmpdir(), 'soma-v377-' + Date.now() + '.json');
    fs.writeFileSync(tmp, somaJson);
    const drawingId = await page.locator('[data-soma-pack]').first().getAttribute('data-soma-pack');
    await page.selectOption('#soma-drawing', String(drawingId));
    await page.setInputFiles('#soma-file', tmp);
    await page.waitForTimeout(500);
    const res = await page.locator('#soma-result').innerText();
    assert(/Prepoznano: 2 postavk/.test(res), 'prepoznamo postavke: ' + res.split('\n')[0]);
    assert(/Konzola stebra 68/.test(res), 'ime postavke je prikazano');
    assert(/primerjava/i.test(res), 'primerjava z načrtom je prikazana');
    assert(/roksal/i.test(res) && /soma/i.test(res), 'primerjava ima oba stolpca');
    assert(/nič ni bilo shranjeno/i.test(res), 'pove, da nič ni shranjeno');
    fs.unlinkSync(tmp);
    console.log('  uvoz: prepoznane postavke in primerjava, nič shranjeno');

    // ── 4. binarna datoteka: pove, da prilaganje pride pozneje ───────────
    const stepPath = require('path').join(require('os').tmpdir(), 'model-v377-' + Date.now() + '.step');
    fs.writeFileSync(stepPath, 'ISO-10303-21;\nENDSEC;\n');
    await page.setInputFiles('#soma-file', stepPath);
    await page.waitForTimeout(400);
    const stepTxt = await page.locator('#soma-result').innerText();
    assert(/prilaganje pride v naslednji fazi/i.test(stepTxt), 'za STEP pove, da prilaganje še ni: ' + stepTxt.slice(0, 120));
    fs.unlinkSync(stepPath);

    // ── 5. obstoječe strani se niso spremenile ──────────────────────────
    await page.evaluate(() => { location.hash = '#/workshop'; });
    await page.waitForSelector('#ws-list');
    assert(/Delavnica/.test(await page.locator('#view').innerText()), 'Delavnica se odpre kot prej');
    await page.evaluate(() => { location.hash = '#/dashboard'; });
    await page.waitForTimeout(600);
    assert(/Nadzorna plošča/.test(await page.locator('#crumb').innerText()), 'nadzorna plošča dela');
    assert.deepEqual(errs, [], 'brez napak v konzoli: ' + errs.join('; '));
    console.log('✅ v3.77: SOMA je dodatna stran — paket za namizno aplikacijo in primerjava rezultata, obstoječe strani nespremenjene.');
  } finally { await browser.close(); }
})().catch((e) => { console.error('❌', e); process.exit(1); });
