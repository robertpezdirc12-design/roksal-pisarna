// v3.92: ko načrt preseže mejo razmika, pisarna vpraša »kaj naj naredim«. Variante
// (3 sidra, močnejše sidro, debelejši steber, močnejša letva) so iste preverbe z
// ENO spremembo — povejo, katera sprememba zadostuje in katera ne. Variante so
// računske: cena (3042,80 €), razrez in podpis paketa se ne spremenijo.
const { chromium } = require('playwright');
const assert = require('assert');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';

(async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1500, height: 1100 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message)));
    page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });

    const teh = async () => (await page.locator('#soma-tehnika').innerText()).replace(/\s+/g, ' ');

    await page.goto(BASE);
    await page.fill('#email', 'rok@roksal.si');
    await page.fill('#password', 'demo123');
    await page.click('#login-btn');
    await page.waitForSelector('#sidebar');
    await page.click('[data-nav="soma"]');
    await page.waitForSelector('#soma-canvas');
    await page.waitForTimeout(800);
    await page.selectOption('#soma-ws-drawing', '1');
    await page.waitForTimeout(800);

    // ── 0) variante: ena sprememba naenkrat, z isto mejo in isto preverbo
    const v = await page.evaluate(() => {
      const d = { system: 'ograja', length_cm: 1800, height_cm: 110, post_spacing: 120 };
      const m = wsCompute(d);
      const sec = SOMA.sectionsOf(m);
      const sections = { post: sec.post ? { w: sec.post.w, h: sec.post.h } : null, rail: sec.rail ? { w: sec.rail.w, h: sec.rail.h } : null };
      const vr = TEHNIKA.variants(d, m, sections);
      const by = (k) => vr.items.filter((i) => i.key === k)[0] || {};
      return {
        n: vr.items.length, anyFix: vr.anyFix, current: vr.current_cm,
        base: by('osnova'), sidra3: by('sidra3'), sidro12: by('sidro12'),
        steber80: by('steber80'), letva60: by('letva60'), combo: by('sidra-povecana'),
        fixes: vr.fixes,
      };
    });
    assert.strictEqual(v.n, 6, 'šest variant (osnova + 5 sprememb): ' + v.n);
    assert.strictEqual(v.base.s_max_cm, 83, 'osnova ostane 83 cm: ' + v.base.s_max_cm);
    assert.strictEqual(v.base.ok, false, 'osnova pri 120 cm ne zadostuje');
    assert.strictEqual(v.sidra3.s_max_cm, 124, '3 sidra dvignejo mejo na 124 cm: ' + v.sidra3.s_max_cm);
    assert.strictEqual(v.sidra3.ok, true, '3 sidra pri 120 cm zadostujejo');
    assert.strictEqual(v.sidro12.s_max_cm, 127, 'močnejše sidro dvigne mejo na 127 cm: ' + v.sidro12.s_max_cm);
    assert(/steber/i.test(v.sidro12.governing), 'z močnejšim sidrom omeji steber: ' + v.sidro12.governing);
    assert.strictEqual(v.steber80.ok, false, 'samo debelejši steber ne zadostuje (še vedno omejuje sidro): ' + v.steber80.s_max_cm);
    assert.strictEqual(v.steber80.s_max_cm, 97, 'debelejši steber da 97 cm: ' + v.steber80.s_max_cm);
    assert.strictEqual(v.letva60.s_max_cm, 83, 'močnejša letva meje ne premakne, ker ne omejuje: ' + v.letva60.s_max_cm);
    assert.strictEqual(v.letva60.ok, false, 'močnejša letva sama ne zadostuje');
    assert.strictEqual(v.anyFix, true, 'vsaj ena varianta zadostuje');
    assert(v.fixes.includes('sidra3') && v.fixes.includes('sidro12'), 'med rešitvami sta 3 sidra in močnejše sidro: ' + v.fixes.join(','));
    console.log(`  ✓ variante: ${v.base.s_max_cm} → 3 sidra ${v.sidra3.s_max_cm} cm · sidro 12 kN ${v.sidro12.s_max_cm} cm · steber 80×80 ${v.steber80.s_max_cm} cm · letva 60 ${v.letva60.s_max_cm} cm`);

    // ── 1) UI: tabela variant je prikazana, ko je načrt nad mejo
    const t1 = await teh();
    assert(/Kaj pomaga pri razmiku 120 cm — ena sprememba naenkrat/.test(t1), 'blok »kaj pomaga« je prikazan: ' + t1.slice(0, 200));
    assert(/Kot v načrtu/.test(t1) && /ne zadostuje/.test(t1), 'osnova je označena kot nezadostna');
    assert(/3 sidra na steber[\s\S]*?124 cm[\s\S]*?zadostuje/.test(t1), '3 sidra: 124 cm in »zadostuje«: ' + t1.slice(0, 400));
    assert(/Debelejši steber[\s\S]*?97 cm[\s\S]*?še vedno premalo/.test(t1), 'debelejši steber: 97 cm in »še vedno premalo«');
    assert(/Zadostuje:/.test(t1) && /statika in ponudbe/.test(t1), 'pove, kaj zadostuje in kdo odloči');
    assert(/Variante so računske in ne ponudba/.test(t1) && /cena, dobavljivost in razrez se tu ne izračunajo/.test(t1), 'pove, da variante niso ponudba');
    console.log('  ✓ UI: osnova 83 cm »ne zadostuje« · 3 sidra 124 cm »zadostuje« · steber 80×80 97 cm »še vedno premalo«');

    // ── 2) ko je razmik v mejah, bloka ni (ni prazne tabele)
    await page.evaluate(() => {
      const inp = document.querySelector('[data-ws-dim="post_spacing"]');
      if (inp) { inp.value = '80'; inp.dispatchEvent(new Event('change', { bubbles: true })); }
    });
    await page.waitForTimeout(700);
    const t2 = await teh();
    assert(/v mejah \(96 % meje\)/.test(t2), 'pri 80 cm je razmik v mejah: ' + (t2.match(/načrt ima[^·]*/) || [''])[0]);
    assert(!/Kaj pomaga pri razmiku/.test(t2), 'ko razmik zdrži, se variante ne prikazujejo');
    await page.evaluate(() => {
      const inp = document.querySelector('[data-ws-dim="post_spacing"]');
      if (inp) { inp.value = '120'; inp.dispatchEvent(new Event('change', { bubbles: true })); }
    });
    await page.waitForTimeout(700);
    console.log('  ✓ 80 cm: bloka variant ni; nazaj na 120 cm se vrne');

    // ── 3) fasada: svoj model obloge (v3.93), a brez variant razmika stebrov
    await page.selectOption('#soma-ws-drawing', '3');
    await page.waitForTimeout(800);
    const t3 = await teh();
    assert(/sesanje na oblogo/.test(t3), 'fasada: model obloge: ' + t3.slice(0, 240));
    assert(!/Kaj pomaga/.test(t3) && !/Največji razmik stebrov/.test(t3), 'fasada: brez razmika in brez variant');
    // terasa ostane brez številke (njen model Roksal še nima)
    await page.selectOption('#soma-ws-drawing', '2');
    await page.waitForTimeout(800);
    assert(/ni merodajno za ta sistem/.test(await teh()), 'terasa: še vedno ni merodajno');
    await page.selectOption('#soma-ws-drawing', '1');
    await page.waitForTimeout(800);
    console.log('  ✓ fasada: brez meje in brez variant (z razlogom)');

    // ── 4) variante gredo v paket, a cena, razrez in podpis ostanejo isti
    const db = require('better-sqlite3')('data/roksal.db');
    const row = db.prepare('select * from drawings where id=1').get();
    db.close();
    const pkg = await page.evaluate((d) => {
      const m1 = wsCompute(d);
      const sigBefore = SOMA.handoffSignature(d).id;
      const sheet = SOMA.tehnikaSheet(d);
      const sigAfter = SOMA.handoffSignature(d).id;
      return {
        total: m1.total, bars: m1.barsCount, pieces: m1.piecesCount, kg: Math.round(m1.kg),
        sigBefore, sigAfter,
        vars: sheet.variants && sheet.variants.items.length,
        anyFix: sheet.variants && sheet.variants.any_fix,
        note: sheet.variants && sheet.variants.note,
        keys: (sheet.variants.items[0] ? Object.keys(sheet.variants.items[0]).sort().join(',') : ''),
        maxOk: sheet.max_spacing && sheet.max_spacing.ok,
      };
    }, row);
    assert.strictEqual(pkg.vars, 6, 'v paketu je 6 variant: ' + pkg.vars);
    assert.strictEqual(pkg.anyFix, true, 'v paketu je zapisano, da rešitev obstaja');
    assert(/ne ponudba/.test(pkg.note), 'v paketu piše, da variante niso ponudba: ' + pkg.note);
    assert.strictEqual(pkg.keys, 'changes,governing,key,label,ok,s_max_cm', 'v variantah ni polja za ceno: ' + pkg.keys);
    assert.strictEqual(pkg.maxOk, false, 'osnovna meja ostane nezadostna (120 > 83)');
    assert.strictEqual(pkg.sigAfter, pkg.sigBefore, 'podpis paketa se ne spremeni: ' + pkg.sigBefore + ' → ' + pkg.sigAfter);
    assert.deepStrictEqual([pkg.bars, pkg.pieces, pkg.kg, pkg.total], [44, 116, 638, 3042.8], 'izračun in cena se ne spremenita: ' + JSON.stringify([pkg.bars, pkg.pieces, pkg.kg, pkg.total]));
    assert.deepStrictEqual(errs, [], 'napake v konzoli: ' + errs.join(' | '));
    console.log(`  ✓ paket: 6 variant · cena ostane ${pkg.total} € · ${pkg.bars}/${pkg.pieces}/${pkg.kg} · podpis ${pkg.sigAfter} nespremenjen`);

    await browser.close();
    console.log('\n✅ v3.92 — kaj pomaga: variante z eno spremembo, z mejo in sodbo');
  } catch (e) {
    await browser.close();
    console.error('\n❌ ' + e.message);
    process.exit(1);
  }
})();
