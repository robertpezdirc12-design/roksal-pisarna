// v3.78: SOMA je VMESNIK znotraj Roksala — klik v meniju odpre delovni prostor
// s 3D sestavom, seznamom delov, merami (predogled) in izvozi DXF/STL/paket.
// Preverja tudi, da predogled NIČ ne zapiše v načrt in da druge strani delajo.
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';

(async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1500, height: 1000 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message)));
    page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });

    await page.goto(BASE);
    await page.fill('#email', 'rok@roksal.si');
    await page.fill('#password', 'demo123');
    await page.click('#login-btn');
    await page.waitForSelector('#sidebar');

    // ── 1. klik v meniju odpre vmesnik ───────────────────────────────────
    await page.click('[data-nav="soma"]');
    await page.waitForSelector('#soma-canvas');
    await page.waitForTimeout(900);
    const box = await page.locator('#soma-canvas').boundingBox();
    assert(box && box.width > 300 && box.height > 300, '3D platno je na strani: ' + JSON.stringify(box));

    const paint = async () => page.evaluate(() => {
      const c = document.getElementById('soma-canvas');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let nonEmpty = 0; const colors = new Set();
      for (let i = 0; i < d.length; i += 4 * 41) {
        if (d[i + 3] > 0) { nonEmpty++; colors.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]); }
      }
      return { nonEmpty, colors: colors.size };
    });
    const p1 = await paint();
    assert(p1.nonEmpty > 200, 'sestav je narisan: ' + JSON.stringify(p1));
    assert(p1.colors > 20, 'sestav ima senčenje (barv): ' + p1.colors);
    console.log(`  vmesnik: platno ${Math.round(box.width)}×${Math.round(box.height)} · ${p1.nonEmpty} vzorcih · ${p1.colors} barv`);

    // ── 2. načrt in sestav ───────────────────────────────────────────────
    await page.selectOption('#soma-ws-drawing', '1'); // ograja 18 m
    await page.waitForTimeout(600);
    const labels = await page.locator('[data-grp]').allInnerTexts();
    const gl = labels.join(' | ');
    assert(/Stebri in profili/.test(gl), 'skupina stebrov: ' + gl);
    assert(/Letve in nosilci/.test(gl), 'skupina letev: ' + gl);
    assert(/Deske/.test(gl), 'skupina desk: ' + gl);
    assert(/Kapice/.test(gl), 'skupina kapic: ' + gl);
    console.log('  sestav: ' + labels.map((t) => t.replace('\n', ' ')).join(' · '));

    // klik skupine jo poudari in spremeni sliko
    const before = await page.evaluate(() => document.getElementById('soma-canvas').toDataURL().length);
    await page.locator('[data-grp="boards"]').click();
    await page.waitForTimeout(500);
    assert.equal(await page.locator('[data-grp="boards"]').getAttribute('aria-pressed'), 'true', 'skupina je označena');
    const after = await page.evaluate(() => document.getElementById('soma-canvas').toDataURL().length);
    assert(before !== after, 'poudarjanje spremeni izris');
    await page.locator('[data-grp="boards"]').click();
    await page.waitForTimeout(400);

    // ── 3. mere: predogled, ki se ne zapiše ──────────────────────────────
    assert.equal(await page.locator('[data-ws-dim]').count(), 5, 'pet mer je ureljivih');
    const summary = async () => (await page.locator('#soma-ws-summary').innerText()).replace(/\s+/g, ' ');
    const s0 = await summary();
    await page.fill('[data-ws-dim="length_cm"]', '2400');
    await page.locator('[data-ws-dim="length_cm"]').press('Enter');
    await page.waitForTimeout(600);
    const s1 = await summary();
    assert(s1 !== s0, 'sprememba mere spremeni izračun');
    assert(/predogled/i.test(await page.locator('#soma-ws-chip').innerText()), 'oznaka »predogled«');
    assert(/Razlika do načrta/.test(s1), 'prikaže razliko do načrta: ' + s1.slice(0, 120));
    const dNow = await page.evaluate(async () => {
      const r = await api('/drawings');
      const list = Array.isArray(r) ? r : (r.drawings || r.rows || []);
      const d = list.find((x) => Number(x.id) === 1);
      return d && Number(d.length_cm);
    });
    assert.equal(dNow, 1800, 'načrt se NI spremenil (ostane 1800 cm), dobil: ' + dNow);
    console.log('  mere: predogled 1800 → 2400 cm spremeni izračun, načrt ostane 1800');

    await page.click('#soma-ws-reset');
    await page.waitForTimeout(500);
    assert.equal(await page.locator('[data-ws-dim="length_cm"]').inputValue(), '1800', 'vrnjeno na načrt');
    assert.equal((await page.locator('#soma-ws-chip').innerText()).trim(), '', 'oznaka predogleda izgine');
    assert(!/Razlika do načrta/.test(await summary()), 'razlika izgine');

    // ── 4. izvozi ────────────────────────────────────────────────────────
    const [dxfDl] = await Promise.all([page.waitForEvent('download'), page.click('#soma-ws-dxf')]);
    assert(/^roksal-soma-.+-R\d+\.dxf$/.test(dxfDl.suggestedFilename()), 'ime DXF: ' + dxfDl.suggestedFilename());
    const dxf = fs.readFileSync(await dxfDl.path(), 'utf8');
    assert(/AC1009/.test(dxf), 'DXF je R12 (AC1009)');
    assert((dxf.match(/SECTION/g) || []).length === 2, 'DXF ima glavo in entitete');
    const lines = (dxf.match(/\r\nLINE\r\n/g) || []).length;
    assert(lines >= 4 && lines % 4 === 0, 'vsak kos je 4 črte: ' + lines);
    assert(/K-01/.test(dxf), 'kosi imajo svoje kode');
    assert(/\r\nEOF\r\n$/.test(dxf), 'DXF se zaključi z EOF');
    console.log(`  DXF: ${lines / 4} kosov · ${Math.round(dxf.length / 1024)} kB · R12`);

    const [stlDl] = await Promise.all([page.waitForEvent('download'), page.click('#soma-ws-stl')]);
    assert(/^roksal-soma-.+-R\d+\.stl$/.test(stlDl.suggestedFilename()), 'ime STL: ' + stlDl.suggestedFilename());
    const stl = fs.readFileSync(await stlDl.path());
    const tris = stl.readUInt32LE(80);
    assert(tris > 0 && tris % 12 === 0, 'trikotnikov je 12 na škatlo: ' + tris);
    assert.equal(stl.length, 84 + tris * 50, 'binarni STL ima pravo velikost');
    assert(/^Roksal SOMA/.test(stl.slice(0, 20).toString('latin1')), 'STL ima glavo');
    console.log(`  STL: ${tris} trikotnikov · ${tris / 12} delov sestava`);

    const [zipDl] = await Promise.all([page.waitForEvent('download'), page.click('#soma-ws-pack')]);
    assert(/^roksal-soma-.+\.zip$/.test(zipDl.suggestedFilename()), 'paket za namizno SOMA: ' + zipDl.suggestedFilename());

    // ── 5. obstoječe strani delajo, brez napak ──────────────────────────
    await page.evaluate(() => { location.hash = '#/workshop'; });
    await page.waitForSelector('#ws-list');
    assert(/Delavnica/.test(await page.locator('#view').innerText()), 'Delavnica dela');
    await page.evaluate(() => { location.hash = '#/soma'; });
    await page.waitForSelector('#soma-canvas');
    await page.waitForTimeout(400);
    assert.deepEqual(errs, [], 'brez napak: ' + errs.join('; '));
    console.log('✅ v3.78: SOMA se odpre znotraj Roksala — sestav v 3D, mere kot predogled, DXF/STL/paket; načrt se ne spremeni.');
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
