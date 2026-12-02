// v3.87: paket, ki gre v namizno SOMA, ima PODPIS (iz mer in virov, ne iz ure).
// Ko se model vrne, priloga nosi isti podpis — in Roksal ve, iz katerega paketa je.
// Če se podpis ne ujema, se to pove; brez podpisa priloga ni neveljavna, le označena.
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const DRAWING = 1;
const SIG_RE = /^RH-\d+-R\d+-[0-9a-f]{8}$/;

const stepMini = () => ['ISO-10303-21;', 'HEADER;', 'ENDSEC;', 'DATA;',
  "#1=CARTESIAN_POINT('',(0.,0.,0.));",
  "#2=CARTESIAN_POINT('',(120.,68.,1100.));",
  'ENDSEC;', 'END-ISO-10303-21;'].join('\n');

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

    const filesText = async () => (await page.locator('#soma-files').innerText()).replace(/\s+/g, ' ');
    const info = async () => (await page.locator('#soma-mesh-info').innerText()).replace(/\s+/g, ' ');

    await page.goto(BASE);
    await page.fill('#email', 'rok@roksal.si');
    await page.fill('#password', 'demo123');
    await page.click('#login-btn');
    await page.waitForSelector('#sidebar');
    await page.click('[data-nav="soma"]');
    await page.waitForSelector('#soma-canvas');
    await page.waitForTimeout(800);

    // ── 1) podpis: oblika, ponovljivost, občutljivost na mero
    const sig = await page.evaluate(() => {
      const d = { id: 1, rev: 2, system: 'ograja', length_cm: 1800, height_cm: 110, post_spacing: 120, board_w: 150, board_gap: 8 };
      const a = SOMA.handoffSignature(d);
      const b = SOMA.handoffSignature({ ...d });                 // isti vhod
      const c = SOMA.handoffSignature({ ...d, length_cm: 1801 }); // druga mera
      const e = SOMA.handoffSignature({ ...d, rev: 3 });          // druga revizija
      return { a: a.id, b: b.id, c: c.id, e: e.id, hash: a.hash, rev: a.rev, drawing: a.drawing_id };
    });
    assert(SIG_RE.test(sig.a), 'podpis ima obliko RH-<risba>-R<rev>-<hash>: ' + sig.a);
    assert.strictEqual(sig.a, sig.b, 'isti vhod = isti podpis (ni odvisen od ure)');
    assert.notStrictEqual(sig.a, sig.c, 'sprememba mere spremeni podpis');
    assert.notStrictEqual(sig.a, sig.e, 'sprememba revizije spremeni podpis');
    assert.strictEqual(sig.rev, 2, 'podpis nosi revizijo');
    assert.strictEqual(sig.drawing, 1, 'podpis nosi risbo');
    console.log('  ✓ podpis ' + sig.a + ' · ponovljiv · občutljiv na mero in revizijo');

    // ── 2) paket vsebuje podpis (roksal.json in signature.json)
    const pack = await page.evaluate(() => {
      const d = S.data.drawings.find((x) => Number(x.id) === 1);
      const p = SOMA.packageFiles(d);
      const handoff = p.handoff || {};
      const sigFile = p.files.find((f) => f.name === 'signature.json');
      return {
        sig: handoff.signature ? handoff.signature.id : '',
        names: p.files.map((f) => f.name),
        sigJson: sigFile ? JSON.parse(sigFile.content) : null,
        jsonHasSig: /"signature"/.test(p.files.find((f) => f.name === 'inputs/roksal.json').content),
      };
    });
    assert(SIG_RE.test(pack.sig), 'handoff nosi podpis: ' + pack.sig);
    assert(pack.names.includes('signature.json'), 'paket ima signature.json: ' + pack.names.join(', '));
    assert.strictEqual(pack.sigJson.signature, pack.sig, 'signature.json in handoff se ujemata');
    assert.strictEqual(pack.sigJson.schema, 'roksal.soma-signature/1', 'shema podpisa je zapisana');
    assert(pack.jsonHasSig, 'inputs/roksal.json vsebuje podpis');
    console.log('  ✓ paket: ' + pack.sig + ' · signature.json + roksal.json');

    // ── 3) paket za risbo se prenese in podpis je v njem (datoteka signature.json)
    await page.selectOption('#soma-ws-drawing', String(DRAWING));
    await page.waitForTimeout(700);
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.locator('[data-soma-pack="' + DRAWING + '"]').click()]);
    const zipPath = path.join(os.tmpdir(), 'v387-paket-' + stamp + '.zip');
    fs.copyFileSync(await dl.path(), zipPath);
    tmp.push(zipPath);
    const raw = fs.readFileSync(zipPath).toString('latin1');
    assert(raw.includes('signature.json'), 'v prenesenem paketu je signature.json');
    assert(raw.includes('roksal.soma-signature/1'), 'v paketu je vsebina podpisa');
    console.log('  ✓ preneseni paket (' + Math.round(fs.statSync(zipPath).size / 1024) + ' kB) vsebuje signature.json');

    // ── 4) priloga nosi podpis paketa: "iz paketa: RH-…", pogled reče "Isti paket"
    const stepPath = path.join(os.tmpdir(), 'v387-konzola-' + stamp + '.step');
    fs.writeFileSync(stepPath, stepMini());
    tmp.push(stepPath);
    await page.setInputFiles('#soma-attach', stepPath);
    await page.waitForTimeout(1400);
    const curSig = await page.evaluate(() => SOMA.handoffSignature(S.data.drawings.find((x) => Number(x.id) === 1)).id);
    const list1 = await filesText();
    assert(new RegExp('iz paketa: ' + curSig).test(list1), 'vrstica navede podpis paketa (' + curSig + '): ' + list1.slice(0, 260));
    assert(!/iz drugega paketa/.test(list1), 'sveža priloga ni iz drugega paketa');
    await page.locator('[data-file-name="' + path.basename(stepPath) + '"]').first().click();
    await page.waitForTimeout(1200);
    const iv = await info();
    assert(/Isti paket/.test(iv) && new RegExp(curSig).test(iv), 'pogled potrdi isti paket: ' + iv.slice(0, 160));
    console.log('  ✓ priloga iz istega paketa: ' + curSig);

    // ── 5) priloga iz TUJEGA paketa (podpis se ne ujema) — opozorilo, ne tišina
    const foreign = await page.evaluate(async (stamp) => {
      const txt = "ISO-10303-21;\nHEADER;\nENDSEC;\nDATA;\n#1=CARTESIAN_POINT('',(5.,5.,5.));\nENDSEC;\nEND-ISO-10303-21;\n";
      const b64 = btoa(txt);
      return api('/drawings/1/files', {
        method: 'POST',
        body: { name: 'v387-tuj-' + stamp + '.step', mime: 'application/step', data: b64, handoff: 'RH-1-R2-deadbeef' },
      });
    }, stamp);
    assert.strictEqual(foreign.handoff, 'RH-1-R2-deadbeef', 'strežnik shrani veljaven podpis: ' + JSON.stringify(foreign));
    await page.reload();
    await page.waitForSelector('#sidebar');
    await page.click('[data-nav="soma"]');
    await page.waitForSelector('#soma-canvas');
    await page.waitForTimeout(700);
    await page.selectOption('#soma-ws-drawing', String(DRAWING));
    await page.waitForTimeout(900);
    const list2 = await filesText();
    assert(/iz drugega paketa: RH-1-R2-deadbeef/.test(list2), 'vrstica označi tuj paket: ' + list2.slice(0, 300));
    assert(/iz drugega paketa \(mere ali revizija so se od takrat spremenile\)|iz drugega paketa/.test(list2), 'povzetek opozori');
    await page.locator('[data-file-name="v387-tuj-' + stamp + '.step"]').first().click();
    await page.waitForTimeout(1100);
    const ifo = await info();
    assert(/Priloga je iz drugega paketa/.test(ifo), 'pogled opozori na tuj paket: ' + ifo.slice(0, 180));
    assert(/RH-1-R2-deadbeef/.test(ifo) && new RegExp(curSig).test(ifo), 'pogled navede oba podpisa');
    console.log('  ✓ tuj paket: opozorilo v seznamu in v pogledu (oba podpisa)');

    // ── 6) priloga brez podpisa: ni napaka, le označena; neveljaven podpis se ne shrani
    const noSig = await page.evaluate(async (stamp) => {
      const b64 = btoa("ISO-10303-21;\nHEADER;\nENDSEC;\nDATA;\n#1=CARTESIAN_POINT('',(9.,9.,9.));\nENDSEC;\nEND-ISO-10303-21;\n");
      return api('/drawings/1/files', { method: 'POST', body: { name: 'v387-brez-' + stamp + '.step', mime: 'application/step', data: b64, handoff: 'ni-podpisa' } });
    }, stamp);
    assert.strictEqual(noSig.handoff, '', 'neveljaven podpis se ne shrani: ' + JSON.stringify(noSig));
    await page.reload();
    await page.waitForSelector('#sidebar');
    await page.click('[data-nav="soma"]');
    await page.waitForSelector('#soma-canvas');
    await page.waitForTimeout(700);
    await page.selectOption('#soma-ws-drawing', String(DRAWING));
    await page.waitForTimeout(900);
    const list3 = await filesText();
    assert(/brez podpisa paketa/.test(list3), 'vrstica pove, da podpisa ni: ' + list3.slice(0, 300));
    await page.locator('[data-file-name="v387-brez-' + stamp + '.step"]').first().click();
    await page.waitForTimeout(1000);
    assert(!/paket/.test(await info()) || !/Priloga je iz drugega paketa|Isti paket/.test(await info()), 'brez podpisa ni pasu o paketu');
    console.log('  ✓ brez podpisa: označeno, ne zavrnjeno');

    // ── 7) izračun nespremenjen + brez napak
    const calc = await page.evaluate(() => {
      const m = wsCompute({ system: 'ograja', length_cm: 1800, height_cm: 110, post_spacing: 120 });
      return { bars: m.barsCount, pieces: m.piecesCount };
    });
    assert(calc.bars > 0 && calc.pieces > 0, 'izračun ostane veljaven');
    assert.deepStrictEqual(errs, [], 'napake v konzoli: ' + errs.join(' | '));
    console.log(`  ✓ izračun nespremenjen: ${calc.bars} palic · ${calc.pieces} kosov`);

    // ── 8) počistimo
    await page.evaluate(async (stamp) => {
      const res = await api('/drawings/1/files');
      for (const f of (res.files || [])) if (new RegExp('^v387-.*' + stamp).test(f.name)) await api('/drawings/1/files/' + f.id, { method: 'DELETE' });
    }, stamp);
    await browser.close();
    tmp.forEach((p) => { try { fs.unlinkSync(p); } catch (_) {} });
    console.log('\n✅ v3.87 — podpis paketa: paket ven s podpisom, model nazaj s podpisom');
  } catch (e) {
    try { await browser.close(); } catch (_) {}
    tmp.forEach((p) => { try { fs.unlinkSync(p); } catch (_) {} });
    console.error('\n❌ ' + e.message);
    process.exit(1);
  }
})();
