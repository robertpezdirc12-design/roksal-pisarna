// v3.90: seznam prilog pri načrtu je dolg, ko je revizij in vrst več. Filter po
// VRSTI in REVIZIJI je pogled — ne briše, ne premešča in ne spremeni načrta.
// Preverja: števci v filtru, skrivanje vrstic, ponovni prikaz in da izračun ostane isti.
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const db = require('better-sqlite3')('data/roksal.db');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const DRAWING = 1;

const revOf = () => Number(db.prepare('select rev from drawings where id=?').get(DRAWING).rev) || 1;
const setRev = (v) => db.prepare('update drawings set rev=? where id=?').run(Number(v), DRAWING);

(async () => {
  const browser = await chromium.launch();
  const rev0 = revOf();
  const tmp = [];
  const stamp = Date.now();
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1500, height: 1100 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message)));
    page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });

    const filesText = async () => (await page.locator('#soma-files').innerText()).replace(/\s+/g, ' ');
    const rowCount = () => page.locator('#soma-files tbody tr[data-file]').count();
    const shownCount = async () => {
      const t = await filesText();
      const m = t.match(/Prikazanih (\d+) od (\d+)/);
      return m ? { shown: Number(m[1]), all: Number(m[2]) } : null;
    };

    await page.goto(BASE);
    await page.fill('#email', 'rok@roksal.si');
    await page.fill('#password', 'demo123');
    await page.click('#login-btn');
    await page.waitForSelector('#sidebar');
    await page.click('[data-nav="soma"]');
    await page.waitForSelector('#soma-canvas');
    await page.waitForTimeout(800);
    await page.selectOption('#soma-ws-drawing', String(DRAWING));
    await page.waitForTimeout(800);

    // ── 0) dva različna zapisa: STL (model) in DXF (razrez) v isti reviziji
    const [stlDl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('#soma-ws-stl')]);
    const stlPath = path.join(os.tmpdir(), 'soma-v390-model-' + stamp + '.stl');
    fs.copyFileSync(await stlDl.path(), stlPath);
    tmp.push(stlPath);
    await page.setInputFiles('#soma-attach', stlPath);
    await page.waitForTimeout(1300);

    const [dxfDl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('#soma-ws-dxf')]);
    const dxfPath = path.join(os.tmpdir(), 'soma-v390-razrez-' + stamp + '.dxf');
    fs.copyFileSync(await dxfDl.path(), dxfPath);
    tmp.push(dxfPath);
    await page.setInputFiles('#soma-attach', dxfPath);
    await page.waitForTimeout(1300);

    const t0 = await filesText();
    assert(/Prikaži:/.test(t0), 'vrstica filtra je prikazana: ' + t0.slice(0, 200));
    const c0 = await shownCount();
    assert(c0 && c0.shown === c0.all, 'brez filtra so prikazane vse priloge: ' + JSON.stringify(c0));
    assert(/vse vrste \(\d+\)/.test(t0) && /vse revizije \(\d+\)/.test(t0), 'filtra imata privzeto »vse«: ' + t0.slice(0, 240));
    assert(/STL \(/.test(t0) && /DXF \(/.test(t0), 'števci po vrsti so v filtru: ' + t0.slice(0, 300));
    assert(new RegExp('R' + rev0 + ' — trenutna \\(').test(t0), 'trenutna revizija je v filtru');
    console.log(`  ✓ filter prikazan: ${c0.all} prilog, vrste STL in DXF, trenutna R${rev0}`);

    // ── 1) filter po vrsti: STL
    await page.selectOption('#soma-files [data-filt="kind"]', 'stl');
    await page.waitForTimeout(400);
    const t1 = await filesText();
    const c1 = await shownCount();
    assert(c1 && c1.shown < c1.all, 'filter po vrsti skrije druge vrste: ' + JSON.stringify(c1));
    assert(new RegExp('model-' + stamp + '\\.stl').test(t1), 'STL iz testa ostane viden: ' + t1.slice(0, 300));
    assert(!new RegExp('razrez-' + stamp + '\\.dxf').test(t1), 'DXF iz testa je skrit: ' + t1.slice(0, 300));
    assert(/Skritih \d+ — filter spremeni le pogled/.test(t1), 'pove, da filter skriva in ne briše: ' + t1.slice(0, 320));
    assert(await rowCount() === c1.shown, 'vrstic v tabeli je toliko, kolikor jih števec obljubi: ' + (await rowCount()));
    console.log(`  ✓ vrsta = STL: prikazanih ${c1.shown} od ${c1.all}, DXF skrit, z obrazložitvijo`);

    // ── 2) filter po vrsti: DXF
    await page.selectOption('#soma-files [data-filt="kind"]', 'dxf');
    await page.waitForTimeout(400);
    const t2 = await filesText();
    assert(new RegExp('razrez-' + stamp + '\\.dxf').test(t2), 'DXF je viden pod filtrom DXF: ' + t2.slice(0, 300));
    assert(!new RegExp('model-' + stamp + '\\.stl').test(t2), 'STL je skrit pod filtrom DXF');
    console.log('  ✓ vrsta = DXF: vidi se razrez, model je skrit');

    // ── 3) kombinacija vrsta + revizija (nova revizija načrta)
    setRev(rev0 + 1);
    const [dxfDl2] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('#soma-ws-dxf')]);
    const dxf2Path = path.join(os.tmpdir(), 'soma-v390-razrez-nov-' + stamp + '.dxf');
    fs.copyFileSync(await dxfDl2.path(), dxf2Path);
    tmp.push(dxf2Path);
    await page.setInputFiles('#soma-attach', dxf2Path);
    await page.waitForTimeout(1500);

    await page.selectOption('#soma-files [data-filt="rev"]', 'old');
    await page.waitForTimeout(400);
    const t3 = await filesText();
    const c3 = await shownCount();
    assert(c3 && c3.shown < c3.all, 'filter »starejše od« skrije trenutne priloge: ' + JSON.stringify(c3));
    assert(!new RegExp('razrez-nov-' + stamp + '\\.dxf').test(t3), 'nova priloga (R' + (rev0 + 1) + ') je pod »starejše« skrita: ' + t3.slice(0, 320));
    assert(/starejše od R\d+ \(\d+\)/.test(t3), 'možnost »starejše« ima števec: ' + t3.slice(0, 300));
    console.log(`  ✓ revizija = starejše od R${rev0 + 1}: prikazanih ${c3.shown} od ${c3.all}`);

    // ── 4) čiščenje filtra vrne vse
    const clear = page.locator('#soma-files [data-filt-clear]').first();
    await clear.click();
    await page.waitForTimeout(400);
    const t4 = await filesText();
    const c4 = await shownCount();
    assert(c4 && c4.shown === c4.all, 'po čiščenju so spet vse priloge: ' + JSON.stringify(c4));
    assert(/razrez-nov-/.test(t4) && /model-/.test(t4), 'po čiščenju sta vidni obe vrsti');
    assert(!/Skritih/.test(t4), 'opozorilo o skritih izgine');
    console.log(`  ✓ »počisti filter«: spet ${c4.all} od ${c4.all}`);

    // ── 5) filter ne spremeni načrta: izračun in podpis ostaneta ista
    const state = await page.evaluate(() => {
      const m = wsCompute({ system: 'ograja', length_cm: 1800, height_cm: 110, post_spacing: 120 });
      return { bars: m.barsCount, pieces: m.piecesCount, kg: Math.round(m.kg) };
    });
    assert.deepStrictEqual(state, { bars: 44, pieces: 116, kg: 638 }, 'izračun se s filtrom ne spremeni: ' + JSON.stringify(state));

    // ── 6) počistimo testne priloge in vrnemo revizijo
    for (let i = 0; i < 8; i++) {
      const row = page.locator('#soma-files tbody tr[data-file]', { hasText: 'soma-v390-' }).first();
      if (!(await row.count())) break;
      await row.locator('[data-file-del]').click();
      await page.waitForTimeout(700);
    }
    assert(!/soma-v390-/.test(await filesText()), 'testne priloge so odstranjene: ' + (await filesText()).slice(0, 200));
    assert.deepStrictEqual(errs, [], 'napake v konzoli: ' + errs.join(' | '));
    console.log(`  ✓ izračun nespremenjen: ${state.bars} palic · ${state.pieces} kosov · ${state.kg} kg · testne priloge odstranjene`);

    await browser.close();
    console.log('\n✅ v3.90 — filter prilog po vrsti in reviziji (pogled, ne brisanje)');
  } catch (e) {
    setRev(rev0);
    await browser.close();
    tmp.forEach((p) => { try { fs.unlinkSync(p); } catch (_) {} });
    console.error('\n❌ ' + e.message);
    process.exit(1);
  }
  setRev(rev0);
  tmp.forEach((p) => { try { fs.unlinkSync(p); } catch (_) {} });
})();
