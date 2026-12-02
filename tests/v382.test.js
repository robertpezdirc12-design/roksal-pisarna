// v3.82: priloga iz SOMA se PRIMERJA z Roksalovim sestavom — gabarit in
// prostornina, z opozorilom, ko se razhajata. Krog »paket ven → model nazaj →
// kontrola« je s tem sklenjen; priloga ostane zapis, Roksal vir resnice.
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';

// pomanjšaj binarni STL za faktor — isti model, drugačno merilo
function scaleStl(buf, k) {
  const out = Buffer.from(buf);
  const n = out.readUInt32LE(80);
  for (let i = 0; i < n; i++) {
    const off = 84 + i * 50 + 12;
    for (let j = 0; j < 9; j++) out.writeFloatLE(out.readFloatLE(off + j * 4) * k, off + j * 4);
  }
  return out;
}

(async () => {
  const browser = await chromium.launch();
  const tmp = [];
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1500, height: 1100 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message)));
    page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });

    const dl = async (sel) => {
      const [d] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click(sel)]);
      return d;
    };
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

    // 1) mreža, ki se ujema z Roksalovim sestavom
    const src = await dl('#soma-ws-stl');
    const samePath = path.join(os.tmpdir(), 'soma-v382-ujema.stl');
    fs.copyFileSync(await src.path(), samePath);
    tmp.push(samePath);
    await page.setInputFiles('#soma-attach', samePath);
    await page.waitForTimeout(1300);
    await page.locator('[data-file-kind="stl"]').first().click();
    await page.waitForTimeout(1600);

    const i1 = await info();
    assert(/Primerjava z Roksalom/.test(i1), 'primerjava je prikazana: ' + i1.slice(0, 80));
    assert(/gabarit se ujema/.test(i1), 'isti model se ujema: ' + i1.slice(0, 140));
    assert(/Dolžina 18088 \/ 18088 mm/.test(i1), 'dolžina se ujema: ' + i1.slice(0, 200));
    assert(/Višina 1120 \/ 1120 mm/.test(i1), 'višina se ujema');
    assert(/prostornina \+0 %|prostornina 0 %/.test(i1), 'prostornina se ujema: ' + (i1.match(/prostornina [^%]*%/) || [''])[0]);
    assert(/ne primerjamo s kosi/.test(i1), 'pove, da trikotnikov ne primerjamo s kosi');
    console.log('  ujemanje: ' + (i1.match(/Dolžina[^A-Z]*/) || [''])[0].trim() + ' · ' + (i1.match(/prostornina [^%]*%/) || [''])[0]);

    // 2) pomanjšana mreža (0,6×) — mora javiti razhajanje
    const smallPath = path.join(os.tmpdir(), 'soma-v382-razhaja.stl');
    fs.writeFileSync(smallPath, scaleStl(fs.readFileSync(samePath), 0.6));
    tmp.push(smallPath);
    await page.setInputFiles('#soma-attach', smallPath);
    await page.waitForTimeout(1300);
    await page.locator('[data-file-name="soma-v382-razhaja.stl"]').click();
    await page.waitForTimeout(1600);

    const i2 = await info();
    assert(/gabarit se razhaja/.test(i2), 'pomanjšan model se razhaja: ' + i2.slice(0, 160));
    const vol = i2.match(/prostornina ([+-][\d.,]+) %/);
    assert(vol && Number(vol[1].replace(',', '.')) < -50, 'prostornina močno manjša: ' + (vol && vol[1]));
    const lenRow = i2.match(/Dolžina ([\d.,]+) \/ 18088 mm/);
    assert(lenRow, 'dolžina je izpisana proti Roksalu: ' + i2.slice(0, 200));
    assert(Number(lenRow[1].replace('.', '').replace(',', '.')) < 12000, 'mreža je res krajša: ' + lenRow[1]);
    assert(/Razlika je večja od tolerance/.test(i2), 'opozorilo o toleranci je prikazano');
    assert(/Roksal ostane vir resnice/.test(i2), 'pove, kdo je vir resnice');
    console.log('  razhajanje: ' + (i2.match(/Dolžina [^ ]+ \/ 18088 mm [^ ]+/) || [''])[0] + ' · ' + (vol ? vol[0] : ''));

    // 3) počistimo in preverimo, da strani delajo
    const removed = await page.evaluate(async () => {
      const res = await api('/drawings/1/files');
      let k = 0;
      for (const f of (res.files || [])) {
        if (/^soma-v382-/.test(f.name)) { await api('/drawings/1/files/' + f.id, { method: 'DELETE' }); k++; }
      }
      return k;
    });
    assert(removed >= 2, 'priloge so odstranjene: ' + removed);
    await page.evaluate(() => { location.hash = '#/workshop'; });
    await page.waitForSelector('#ws-list');
    assert(/Delavnica/.test(await page.locator('#view').innerText()), 'Delavnica dela');
    assert.deepEqual(errs, [], 'brez napak v konzoli: ' + errs.join('; '));
    console.log('✅ v3.82: mreža iz priloge se primerja z Roksalom — ujemanje tiho, razhajanje z opozorilom.');
  } finally {
    tmp.forEach((f) => { try { fs.unlinkSync(f); } catch (e) { /* že odstranjeno */ } });
    await browser.close();
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
