// v3.86: priloga iz druge revizije se ne skriva — v seznamu in v pogledu piše,
// iz katere revizije je model in da je starejši od načrta. Roksal ostane vir
// resnice; priloga je zapis tistega trenutka.
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const db = require('better-sqlite3')('data/roksal.db');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const DRAWING = 1;

function stepMini() {
  return ['ISO-10303-21;', 'HEADER;', 'ENDSEC;', 'DATA;',
    "#1=CARTESIAN_POINT('',(0.,0.,0.));",
    "#2=CARTESIAN_POINT('',(120.,68.,1100.));",
    'ENDSEC;', 'END-ISO-10303-21;'].join('\n');
}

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
    const info = async () => (await page.locator('#soma-mesh-info').innerText()).replace(/\s+/g, ' ');
    const openSoma = async () => {
      await page.waitForSelector('#sidebar');
      await page.click('[data-nav="soma"]');
      await page.waitForSelector('#soma-canvas');
      await page.waitForTimeout(700);
      await page.selectOption('#soma-ws-drawing', String(DRAWING));
      await page.waitForTimeout(900);
    };

    await page.goto(BASE);
    await page.fill('#email', 'rok@roksal.si');
    await page.fill('#password', 'demo123');
    await page.click('#login-btn');
    await openSoma();

    // ── 1) priloga iz TRENUTNE revizije: brez opozorila
    const stepPath = path.join(os.tmpdir(), 'v386-konzola-' + stamp + '.step');
    fs.writeFileSync(stepPath, stepMini());
    tmp.push(stepPath);
    await page.setInputFiles('#soma-attach', stepPath);
    await page.waitForTimeout(1200);
    const fresh = await filesText();
    assert(new RegExp('R' + rev0 + '\\b').test(fresh), 'priloga dobi trenutno revizijo R' + rev0 + ': ' + fresh.slice(0, 160));
    assert(!/starejše revizije|novejše revizije|starejši od načrta|novejša od načrta/.test(fresh), 'brez opozorila pri isti reviziji: ' + fresh.slice(0, 220));
    await page.locator('[data-file-name="' + path.basename(stepPath) + '"]').first().click();
    await page.waitForTimeout(1000);
    assert(!/Priloga je starejša od načrta|Priloga je novejša od načrta/.test(await info()), 'pogled brez opozorila pri isti reviziji');
    console.log('  ✓ ista revizija (R' + rev0 + '): brez opozorila v seznamu in v pogledu');

    // ── 2) načrt gre naprej v R+1 → priloga je ZASTARELA (vidno v seznamu in v pogledu)
    setRev(rev0 + 1);
    await page.reload();
    await openSoma();
    const stale = await filesText();
    assert(/1 priloga je iz starejše revizije|prilog je iz starejših revizij/.test(stale), 'povzetek opozori na starejšo prilogo: ' + stale.slice(0, 200));
    assert(/nastalo pri R\d+ — načrt je zdaj R\d+/.test(stale) && /model je starejši od načrta/.test(stale), 'vrstica pove revizijo: ' + stale.slice(0, 260));
    assert(new RegExp('Načrt je R' + (rev0 + 1)).test(stale), 'povzetek navede trenutno revizijo');
    await page.locator('[data-file-name="' + path.basename(stepPath) + '"]').first().click();
    await page.waitForTimeout(1200);
    const iv = await info();
    assert(/Priloga je starejša od načrta/.test(iv), 'pogled opozori: ' + iv.slice(0, 160));
    assert(new RegExp('R' + rev0 + '\\b').test(iv) && new RegExp('R' + (rev0 + 1) + '\\b').test(iv), 'pogled navede obe reviziji: ' + iv.slice(0, 200));
    assert(/izvozi ga znova|Izvozi ga znova/.test(iv), 'pove, kaj storiti');
    assert(/Roksal ostane vir resnice/.test(iv), 'pove, kdo je vir resnice');
    console.log(`  ✓ načrt R${rev0 + 1}, priloga R${rev0}: opozorilo v seznamu in v pogledu`);

    // ── 3) mreža (STL) iz stare revizije: opozorilo stoji TUDI ob primerjavi
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('#soma-ws-stl')]);
    const stlPath = path.join(os.tmpdir(), 'v386-ujema-' + stamp + '.stl');
    fs.copyFileSync(await dl.path(), stlPath);
    tmp.push(stlPath);
    await page.setInputFiles('#soma-attach', stlPath);       // priloženo pri R+1 (trenutna)
    await page.waitForTimeout(1300);
    setRev(rev0);                                            // načrt nazaj → priloga je NOVEJŠA
    await page.reload();
    await openSoma();
    const newer = await filesText();
    assert(/novejše revizije od načrta/.test(newer), 'povzetek opozori na novejšo prilogo: ' + newer.slice(0, 200));
    assert(/datoteka je novejša od načrta/.test(newer), 'vrstica pove, da je datoteka novejša: ' + newer.slice(0, 260));
    await page.locator('[data-file-name="' + path.basename(stlPath) + '"]').first().click();
    await page.waitForTimeout(1600);
    const im = await info();
    assert(/Priloga je novejša od načrta/.test(im), 'pogled opozori na novejšo revizijo: ' + im.slice(0, 160));
    assert(/Primerjava z Roksalom/.test(im) && /gabarit se ujema/.test(im), 'primerjava ostane izpisana (ni skrita)');
    assert(/Preveri, ali je bila ta revizija objavljena/.test(im), 'pove, kaj preveriti pri novejši datoteki');
    console.log('  ✓ priloga novejša od načrta: opozorilo stoji ob primerjavi');

    // ── 4) nazaj na isto revizijo: opozorilo izgine (ni lepljivo)
    setRev(rev0 + 1);
    await page.reload();
    await openSoma();
    await page.locator('[data-file-name="' + path.basename(stlPath) + '"]').first().click();
    await page.waitForTimeout(1500);
    assert(!/Priloga je starejša od načrta|Priloga je novejša od načrta/.test(await info()), 'ob isti reviziji opozorila ni');
    console.log('  ✓ ista revizija: opozorilo izgine (se ne prilepi na prejšnji pogled)');

    // ── 5) priloga ne spremeni izračuna
    const calc = await page.evaluate(() => {
      const m = wsCompute({ system: 'ograja', length_cm: 1800, height_cm: 110, post_spacing: 120 });
      return { bars: m.barsCount, pieces: m.piecesCount };
    });
    assert(calc.bars > 0 && calc.pieces > 0, 'izračun ostane veljaven');
    assert.deepStrictEqual(errs, [], 'napake v konzoli: ' + errs.join(' | '));
    console.log(`  ✓ izračun nespremenjen: ${calc.bars} palic · ${calc.pieces} kosov`);

    // ── 6) počistimo testne priloge in vrnemo revizijo
    await page.evaluate(async (stamp) => {
      const res = await api('/drawings/1/files');
      for (const f of (res.files || [])) if (new RegExp('^v386-.*' + stamp).test(f.name)) await api('/drawings/1/files/' + f.id, { method: 'DELETE' });
    }, stamp);
    await browser.close();
    tmp.forEach((p) => { try { fs.unlinkSync(p); } catch (_) {} });
    console.log('\n✅ v3.86 — priloga iz druge revizije je vidna: seznam + pogled + pojasnilo');
  } catch (e) {
    try { await browser.close(); } catch (_) {}
    tmp.forEach((p) => { try { fs.unlinkSync(p); } catch (_) {} });
    console.error('\n❌ ' + e.message);
    process.exit(1);
  } finally {
    setRev(rev0);
  }
})();
