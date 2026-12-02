// v3.81: priloga, ki jo vrne namizna SOMA, se ne le shrani — iz nje se izriše
// MREŽA (STL in 3MF), da vidiš točno to, kar je prišlo nazaj. Za STEP pokažemo
// le gabarite iz točk in povemo, da B-rep teles brskalnik ne izriše.
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';

(async () => {
  const browser = await chromium.launch();
  const tmp = [];
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1500, height: 1000 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message)));
    page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });

    const dl = async (sel) => {
      const [d] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click(sel)]);
      return d;
    };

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

    // 1) izvozimo STL in 3MF iz pisarne in ju priložimo nazaj k risbi
    const stlSrc = await dl('#soma-ws-stl');
    const stlPath = path.join(os.tmpdir(), 'soma-v381-ograja.stl');
    fs.copyFileSync(await stlSrc.path(), stlPath);
    tmp.push(stlPath);
    const m3Src = await dl('#soma-ws-3mf');
    const m3Path = path.join(os.tmpdir(), 'soma-v381-ograja.3mf');
    fs.copyFileSync(await m3Src.path(), m3Path);
    tmp.push(m3Path);

    await page.setInputFiles('#soma-attach', stlPath);
    await page.waitForTimeout(1300);
    await page.setInputFiles('#soma-attach', m3Path);
    await page.waitForTimeout(1300);
    assert.equal(await page.locator('[data-file-view]').count(), 2, 'obe prilogi imata gumb Poglej');
    console.log('  prilogi: STL + 3MF, obe z gumbom »Poglej«');

    // 2) pogled na STL: mreža iz priloge
    await page.locator('[data-file-kind="stl"]').first().click();
    await page.waitForTimeout(1500);
    assert(await page.locator('#soma-mesh-card').isVisible(), 'kartica pogleda se odpre');
    const info = (await page.locator('#soma-mesh-info').innerText()).replace(/\s+/g, ' ');
    assert(/Trikotnikov 1 488|Trikotnikov 1488/.test(info.replace(/\u00a0/g, ' ')), 'število trikotnikov: ' + info.slice(0, 60));
    const dims = info.match(/Gabarit ([\d\s.,]+×[\d\s.,]+×[\d\s.,]+) mm/);
    assert(dims, 'gabarit je izpisan: ' + info.slice(0, 90));
    const [gw, gd, gh] = dims[1].split('×').map((x) => Number(x.trim().replace(/\s/g, '').replace(',', '.')));
    assert(Math.abs(gw - 18088) < 400, 'dolžina mreže ~18 m: ' + gw);
    assert(gh > 1000 && gh < 1200, 'višina mreže ~1120 mm: ' + gh);
    assert(/STL \(binarni\)/.test(info), 'oblika je navedena');
    const paint = await page.evaluate(() => {
      const c = document.getElementById('soma-mesh');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let non = 0; const cols = new Set();
      for (let i = 0; i < d.length; i += 4 * 37) { if (d[i + 3] > 0) { non++; cols.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]); } }
      return { non, cols: cols.size };
    });
    assert(paint.cols > 30, 'mreža je izrisana s senčenjem: ' + JSON.stringify(paint));
    console.log('  STL: ' + info.slice(0, 70) + ' · ' + paint.cols + ' odtenkov');

    // 3) pogled na 3MF: ista mreža
    await page.locator('[data-file-kind="3mf"]').first().click();
    await page.waitForTimeout(1500);
    const info3 = (await page.locator('#soma-mesh-info').innerText()).replace(/\s+/g, ' ');
    assert(/3MF \(millimeter\)/.test(info3), '3MF je prebran: ' + info3.slice(0, 80));
    assert(/Trikotnikov/.test(info3), 'tudi 3MF ima trikotnike');
    console.log('  3MF: ' + info3.slice(0, 70));

    // 4) zapri pogled
    await page.click('#soma-mesh-close');
    await page.waitForTimeout(400);
    assert(!(await page.locator('#soma-mesh-card').isVisible()), 'kartica se zapre');

    // 5) STEP: gabariti iz točk, brez izrisa teles
    const stepPath = path.join(os.tmpdir(), 'soma-v381-konzola.step');
    fs.writeFileSync(stepPath, [
      'ISO-10303-21;',
      'HEADER;', 'ENDSEC;',
      'DATA;',
      "#1=CARTESIAN_POINT('',(0.,0.,0.));",
      "#2=CARTESIAN_POINT('',(120.,0.,0.));",
      "#3=CARTESIAN_POINT('',(0.,68.,0.));",
      "#4=CARTESIAN_POINT('',(0.,0.,1100.));",
      'ENDSEC;',
      'END-ISO-10303-21;',
    ].join('\n'));
    tmp.push(stepPath);
    await page.setInputFiles('#soma-attach', stepPath);
    await page.waitForTimeout(1300);
    await page.locator('[data-file-kind="step"]').first().click();
    await page.waitForTimeout(1000);
    const infoS = (await page.locator('#soma-mesh-info').innerText()).replace(/\s+/g, ' ');
    assert(/Točk v datoteki/.test(infoS) && /120 × 68 × 1[01]00 mm/.test(infoS), 'STEP gabariti: ' + infoS.slice(0, 110));
    assert(/B-rep teles brskalnik ne izriše/.test(infoS), 'pove, da teles ne izrišemo');
    console.log('  STEP: ' + infoS.slice(0, 90));

    // 6) počistimo priloge in preverimo, da strani delajo
    const removed = await page.evaluate(async () => {
      const res = await api('/drawings/1/files');
      let k = 0;
      for (const f of (res.files || [])) {
        if (/^soma-v381-/.test(f.name)) { await api('/drawings/1/files/' + f.id, { method: 'DELETE' }); k++; }
      }
      return k;
    });
    assert(removed >= 3, 'priloge so odstranjene: ' + removed);
    await page.evaluate(() => { location.hash = '#/workshop'; });
    await page.waitForSelector('#ws-list');
    assert(/Delavnica/.test(await page.locator('#view').innerText()), 'Delavnica dela');
    assert.deepEqual(errs, [], 'brez napak v konzoli: ' + errs.join('; '));
    console.log('✅ v3.81: priloženi STL/3MF se izriše (mreža iz priloge), STEP pove gabarite in mejo B-rep.');
  } finally {
    tmp.forEach((f) => { try { fs.unlinkSync(f); } catch (e) { /* že odstranjeno */ } });
    await browser.close();
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
