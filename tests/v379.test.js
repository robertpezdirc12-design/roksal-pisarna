// v3.79: (1) pravi prerezi v 3D (iz knjižnice profilov, ne izmišljeni) in
// (2) priloge načrta — STEP/DXF/PDF se shranijo k RISBI in reviziji, pri kateri
// so nastale, z opozorilom, ko je načrt že novejši. Priloga ne spremeni risbe
// ne izračuna.
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const DB = process.env.TEST_DB_PATH || path.join(process.cwd(), 'data', 'roksal.db');

(async () => {
  let db = null;
  let drawingRevBefore = null;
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
    await page.click('[data-nav="soma"]');
    await page.waitForSelector('#soma-canvas');
    await page.waitForTimeout(700);

    // ── 1. pravi prerezi iz knjižnice profilov ────────────────────────────
    await page.selectOption('#soma-ws-drawing', '1'); // ograja: S68 · D150 · Z45
    await page.waitForTimeout(600);
    const sec1 = await page.locator('#soma-ws-sections').innerText();
    assert(/Steber 68×68 mm/.test(sec1), 'steber ima prerez 68×68 iz profila: ' + sec1);
    assert(/Deska 150×25 mm/.test(sec1), 'deska ima prerez 150×25 iz profila: ' + sec1);
    assert(/Letev 45×55 mm/.test(sec1), 'letva ima prerez 45×55 iz profila: ' + sec1);
    const leftover = await page.evaluate(() => typeof wsCompute === 'function' ? Object.keys(wsCompute(S.data.drawings.find((d) => Number(d.id) === 1)).bars).length : 0);
    assert(leftover > 0, 'profilni ključi so na voljo');
    await page.selectOption('#soma-ws-drawing', '2'); // terasa: nosilci
    await page.waitForTimeout(600);
    const sec2 = await page.locator('#soma-ws-sections').innerText();
    assert(/Nosilec 40×30 mm/.test(sec2), 'terasa ima prerez nosilca iz profila (P40 40×30): ' + sec2);
    await page.selectOption('#soma-ws-drawing', '1');
    await page.waitForTimeout(500);
    console.log('  prerezi: ' + sec1.replace('Prerez: ', '') + ' (terasa: ' + sec2.replace('Prerez: ', '') + ')');

    // ── 2. priloga se shrani k risbi in reviziji ──────────────────────────
    // revizija se prebere iz baze (seme se lahko spremeni) — test preverja, da se
    // zapiše TOČNO tista revizija, ne da bi bila v testu zapisana številka
    db = require('better-sqlite3')(DB);
    const revNow = Number(db.prepare('SELECT rev FROM drawings WHERE id=1').get().rev) || 1;
    const kosiBefore = (await page.locator('#soma-ws-summary').innerText()).replace(/\s+/g, ' ');
    const stepText = 'ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((\'konzola 68x68\'),\'2;1\');\nENDSEC;\nDATA;\n#1=CARTESIAN_POINT(\'\',(0.,0.,0.));\nENDSEC;\nEND-ISO-10303-21;\n';
    const stepName = 'soma-v379-' + Date.now() + '.step';
    const stepPath = path.join(os.tmpdir(), stepName);
    fs.writeFileSync(stepPath, stepText);
    await page.setInputFiles('#soma-attach', stepPath);
    await page.waitForTimeout(1200);
    const fileRow = await page.locator('#soma-files tbody tr').first().innerText();
    assert(/STEP/.test(fileRow), 'priloga je prepoznana kot STEP: ' + fileRow);
    assert(new RegExp('R' + revNow + '\\b').test(fileRow), 'zabeležena je revizija risbe R' + revNow + ': ' + fileRow);
    assert(/Rok/.test(fileRow), 'zabeleženo je, kdo je priložil: ' + fileRow);
    assert(!/nastalo pri/.test(await page.locator('#soma-files').innerText()), 'pri isti reviziji ni opozorila');

    const poPrilogi = (await page.locator('#soma-ws-summary').innerText()).replace(/\s+/g, ' ');
    assert.equal(poPrilogi, kosiBefore, 'priloga ne spremeni izračuna');
    console.log('  priloga: ' + fileRow.split('\n').slice(0, 5).join(' · '));

    // prenos vrne iste bajte
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-file-get]').first().click()]);
    assert(/konzola|soma-v379/.test(dl.suggestedFilename()), 'ime prenesene datoteke: ' + dl.suggestedFilename());
    const got = fs.readFileSync(await dl.path(), 'utf8');
    assert.equal(got, stepTest(stepText), 'prenos vrne enako vsebino');
    fs.unlinkSync(stepPath);

    // priloga preživi osvežitev strani
    await page.reload();
    await page.waitForSelector('#sidebar');
    await page.click('[data-nav="soma"]');
    await page.waitForSelector('#soma-canvas');
    await page.waitForTimeout(700);
    await page.selectOption('#soma-ws-drawing', '1');
    await page.waitForTimeout(900);
    assert.equal(await page.locator(`#soma-files tbody tr:has-text("${stepName}")`).count(), 1,
      'priloga je shranjena (ne le v brskalniku)');

    // ── 3. opozorilo, ko je načrt novejši od priloge ──────────────────────
    drawingRevBefore = db.prepare('SELECT rev FROM drawings WHERE id=1').get().rev;
    db.prepare('UPDATE drawings SET rev=? WHERE id=1').run(Number(revNow) + 1);
    await page.reload();
    await page.waitForSelector('#sidebar');
    await page.click('[data-nav="soma"]');
    await page.waitForSelector('#soma-canvas');
    await page.waitForTimeout(700);
    await page.selectOption('#soma-ws-drawing', '1');
    await page.waitForTimeout(900);
    const warn = await page.locator('#soma-files').innerText();
    assert(new RegExp('nastalo pri R' + revNow + '\\b').test(warn) && new RegExp('načrt je zdaj R' + (revNow + 1) + '\\b').test(warn), 'opozorilo o starejši prilogi: ' + warn.slice(0, 120));
    assert(new RegExp(stepName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(warn), 'naša priloga je v seznamu');
    db.prepare('UPDATE drawings SET rev=? WHERE id=1').run(drawingRevBefore);
    db.close();
    db = null;
    console.log('  revizija: priloga R' + revNow + ' pri načrtu R' + (revNow + 1) + ' je označena kot starejša');

    // ── 4. strežnik zavrne, kar ne sodi k načrtu ──────────────────────────
    // (namerno 400/404 — brskalnik jih zapiše v konzolo, zato jih pri končnem
    // pregledu napak izvzamemo; vse druge napake še vedno štejejo)
    const errsBeforeGuards = errs.length;
    const guards = await page.evaluate(async () => {
      const post = async (body) => {
        try { await api('/drawings/1/files', { method: 'POST', body }); return 201; }
        catch (e) { return e.status || 0; }
      };
      const exe = await post({ name: 'virus.exe', data: btoa('MZ') });
      const empty = await post({ name: 'prazen.step', data: '' });
      const noname = await post({ data: btoa('x') });
      let missing = 0;
      try { await api('/drawings/1/files/999999'); } catch (e) { missing = e.status || 0; }
      return { exe, empty, noname, missing };
    });
    assert.equal(guards.exe, 400, 'dovoljene so le znane vrste datotek: ' + guards.exe);
    assert.equal(guards.empty, 400, 'prazna datoteka je zavrnjena: ' + guards.empty);
    assert.equal(guards.noname, 400, 'brez imena ni priloge: ' + guards.noname);
    assert.equal(guards.missing, 404, 'nepoznana priloga vrne 404: ' + guards.missing);
    console.log('  vrata: .exe 400 · prazna 400 · brez imena 400 · neznana 404');

    // ── 5. brisanje priloge ───────────────────────────────────────────────
    await page.locator(`#soma-files tbody tr:has-text("${stepName}") [data-file-del]`).click();
    await page.waitForTimeout(1200);
    assert.equal(await page.locator(`#soma-files tbody tr:has-text("${stepName}")`).count(), 0, 'naša priloga je odstranjena');
    assert.equal((await page.locator('#soma-ws-summary').innerText()).replace(/\s+/g, ' '), kosiBefore, 'izračun ostane enak');

    // ── 6. obstoječe strani in konzola ────────────────────────────────────
    await page.evaluate(() => { location.hash = '#/workshop'; });
    await page.waitForSelector('#ws-list');
    assert(/Delavnica/.test(await page.locator('#view').innerText()), 'Delavnica dela');
    const unexpected = errs.filter((x, i) => !(i >= errsBeforeGuards && /Failed to load resource/.test(x)));
    assert.deepEqual(unexpected, [], 'brez napak v konzoli: ' + unexpected.join('; '));
    console.log('✅ v3.79: pravi prerezi v 3D in priloge načrta z revizijo — risba in izračun se ne spremenita.');
  } finally {
    try {
      if (db) {
        if (drawingRevBefore != null) db.prepare('UPDATE drawings SET rev=? WHERE id=1').run(drawingRevBefore);
        db.close();
      }
      // po sebi počistimo priloge, da test lahko teče večkrat
      const clean = require('better-sqlite3')(DB);
      clean.prepare("DELETE FROM drawing_files WHERE name LIKE 'soma-v379%'").run();
      clean.close();
    } catch (e) { /* baza je lahko zaklenjena; test je vseeno končan */ }
    await browser.close();
  }

  function stepTest(t) { return t; }
})().catch((e) => { console.error('❌', e); process.exit(1); });
