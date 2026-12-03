// v3.91: iz istega modela kot preverbe (v3.88) izračunan NAJVEČJI razmik stebrov.
// Inverz ni novo pravilo: pri dobljenem razmiku mora naprej računati ~100 % meje,
// pri večjem pa več kot 100 %. Preverja še: katera preverba je merodajna, da za
// fasado/teraso ni številke in da meja ne vpliva na ceno, razrez ali podpis paketa.
const { chromium } = require('playwright');
const assert = require('assert');

const db = require('better-sqlite3')('data/roksal.db');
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

    // ── 0) inverz in naprej izračun se ujameta (meja je res meja)
    const inv = await page.evaluate(() => {
      const d = { system: 'ograja', length_cm: 1800, height_cm: 110, post_spacing: 120 };
      const m = wsCompute(d);
      const sec = SOMA.sectionsOf(m);
      const sections = { post: sec.post ? { w: sec.post.w, h: sec.post.h } : null, rail: sec.rail ? { w: sec.rail.w, h: sec.rail.h } : null };
      const mx = TEHNIKA.maxSpacing(d, m, sections);
      const at = (cm) => {
        const c = TEHNIKA.compute(Object.assign({}, d, { post_spacing: cm }), m, sections);
        return { worst: c.worst.pct, key: c.worst.key, ok: c.ok };
      };
      const bigger = TEHNIKA.maxSpacing(Object.assign({}, d, { post_spacing: 160 }), m, sections);
      const stronger = TEHNIKA.maxSpacing(d, m, sections, { anchorDov: 12 });
      return {
        smax: mx.s_max_cm, gov: mx.governing.key, current: mx.current_cm, pct: mx.pct, ok: mx.ok,
        rows: mx.rows.map((r) => ({ k: r.key, cm: r.cm })),
        atMax: at(mx.s_max_cm), atOver: at(mx.s_max_cm + 12), atUnder: at(mx.s_max_cm - 12),
        biggerPct: bigger.pct, biggerOk: bigger.ok,
        strongerCmax: stronger.s_max_cm, strongerGov: stronger.governing.key,
      };
    });
    assert.strictEqual(inv.smax, 83, 'največji razmik naj bo 83 cm: ' + inv.smax);
    assert.strictEqual(inv.gov, 'sidro', 'merodajno je sidro: ' + inv.gov);
    assert.strictEqual(inv.current, 120, 'načrt ima 120 cm');
    assert.ok(inv.ok === false && inv.pct > 100, 'načrt presega mejo: ' + inv.pct + ' %');
    assert(inv.atMax.ok, 'pri s_max mora vsaka preverba zdržati: ' + JSON.stringify(inv.atMax));
    assert(inv.atMax.worst >= 90 && inv.atMax.worst <= 100, 'pri s_max je izkoristek ~100 %: ' + inv.atMax.worst);
    assert(!inv.atOver.ok && inv.atOver.worst > 100, 'nad mejo preverba odpove: ' + inv.atOver.worst);
    assert(inv.atUnder.ok && inv.atUnder.worst < 100, 'pod mejo je rezerva: ' + inv.atUnder.worst);
    assert(!inv.biggerOk && inv.biggerPct > inv.pct, 'večji razmik = večji izkoristek: ' + inv.biggerPct);
    const minRow = inv.rows.reduce((a, b) => (b.cm < a.cm ? b : a), inv.rows[0]);
    assert.strictEqual(minRow.cm, inv.smax, 'meja je najmanjša od preverb: ' + JSON.stringify(inv.rows));
    assert.strictEqual(inv.strongerCmax, 127, 'z močnejšim sidrom mejo prevzame steber: ' + inv.strongerCmax);
    assert.strictEqual(inv.strongerGov, 'steber', 'merodajna postane napetost stebra: ' + inv.strongerGov);
    console.log(`  ✓ inverz: ${inv.smax} cm (${inv.gov}) · pri ${inv.smax} cm ${inv.atMax.worst} % · pri ${inv.smax + 12} cm ${inv.atOver.worst} % · močnejše sidro → ${inv.strongerCmax} cm (${inv.strongerGov})`);

    // ── 1) UI pokaže mejo, merodajno preverbo in da je načrt nad njo
    const t1 = await teh();
    assert(/Največji razmik stebrov po teh predpostavkah/.test(t1), 'blok o največjem razmiku je prikazan: ' + t1.slice(0, 200));
    assert(/83 cm/.test(t1), 'meja 83 cm je izpisana: ' + t1.slice(0, 300));
    assert(/načrt ima 120 cm — 145 % meje, preveč/.test(t1), 'pove, da je načrt nad mejo: ' + t1.slice(0, 320));
    assert(/merodajno: Sidro — natezna sila/.test(t1), 'pove, katera preverba omejuje razmik');
    assert(/Letva 220 cm/.test(t1) && /Steber 127 cm/.test(t1) && /Sidro 83 cm/.test(t1), 'meje po preverbah so izpisane: ' + t1.slice(0, 400));
    assert(/Razmik v načrtu je večji od te meje/.test(t1) && /Končno odločitev potrdi statik/.test(t1), 'pove, kaj narediti in kdo odloči');
    assert(/ni priporočilo za gradnjo/.test(t1), 'pove, da to ni priporočilo za gradnjo');
    assert(/Ne vpliva na ceno, razrez ali risbo/.test(t1), 'pove, da meja ne vpliva na ceno/razrez/risbo');
    console.log('  ✓ UI: 83 cm, merodajno sidro, 120 cm = 145 % meje, z opozorilom in mejo odgovornosti');

    // ── 2) manjši razmik pade v meje (sprememba mere v predogledu)
    await page.evaluate(() => {
      const inp = document.querySelector('[data-ws-dim="post_spacing"]');
      if (inp) { inp.value = '80'; inp.dispatchEvent(new Event('change', { bubbles: true })); }
      return !!inp;
    });
    await page.waitForTimeout(700);
    const t2 = await teh();
    assert(/načrt ima 80 cm — v mejah/.test(t2), 'pri 80 cm je razmik v mejah: ' + (t2.match(/načrt ima[^·]*/) || [''])[0]);
    assert(!/Razmik v načrtu je večji/.test(t2), 'pri 80 cm ni več opozorila');
    assert(/96 % meje/.test(t2), 'pri 80 cm je izkoristek meje 96 %: ' + (t2.match(/v mejah \([^)]*\)/) || [''])[0]);
    console.log('  ✓ 80 cm: ' + (t2.match(/načrt ima 80 cm — v mejah \(\d+ % meje\)/) || [''])[0]);

    // ── 3) za fasado in teraso meje ni — namesto številke razlog
    // terasa: model ne velja → brez številke, z razlogom
    await page.selectOption('#soma-ws-drawing', '2');
    await page.waitForTimeout(800);
    const tT = await teh();
    assert(/ni merodajno za ta sistem/.test(tT), 'terasa: ocena ni merodajna: ' + tT.slice(0, 200));
    assert(!/Največji razmik stebrov po teh predpostavkah/.test(tT), 'terasa: meje NE izpisujemo: ' + tT.slice(0, 260));
    // fasada: ima svoj model (v3.93), zato tudi meje razmika stebrov tu ni
    await page.selectOption('#soma-ws-drawing', '3');
    await page.waitForTimeout(800);
    const tF = await teh();
    assert(!/ni merodajno za ta sistem/.test(tF), 'fasada od v3.93 ni nemerodajna: ' + tF.slice(0, 200));
    assert(!/Največji razmik stebrov po teh predpostavkah/.test(tF), 'fasada: meje razmika stebrov ni (drug model): ' + tF.slice(0, 260));
    console.log('  ✓ terasa: ni merodajno · fasada: drug model, brez meje razmika stebrov');

    // ── 4) meja gre v paket kot zapis, a ne spremeni izračuna ne podpisa
    await page.selectOption('#soma-ws-drawing', '1');
    await page.waitForTimeout(800);
    const row = db.prepare('select * from drawings where id=1').get();
    // podpis se prebere PRED in PO tehničnem listu — meja ne sme vplivati nanj
    const pkg = await page.evaluate((d) => {
      const sigBefore = SOMA.handoffSignature(d).id;
      const sheet = SOMA.tehnikaSheet(d);
      const sigAfter = SOMA.handoffSignature(d).id;
      const m = wsCompute(d);
      return { schema: sheet.schema, max: sheet.max_spacing, sigBefore, sigAfter, bars: m.barsCount, pieces: m.piecesCount, kg: Math.round(m.kg) };
    }, row);
    assert.strictEqual(pkg.schema, 'roksal.tehnika/1', 'shema tehničnega lista ostane');
    assert(pkg.max && pkg.max.s_max_cm === 83, 'meja je v paketu: ' + JSON.stringify(pkg.max && pkg.max.s_max_cm));
    assert(pkg.max.governing.key === 'sidro', 'v paketu je zapisano, kaj omejuje razmik');
    assert(/Ni priporočilo za gradnjo/.test(pkg.max.note), 'v paketu je opozorilo: ' + pkg.max.note);
    assert(/^RH-\d+-R\d+-[0-9a-f]{8}$/.test(pkg.sigAfter), 'podpis ima obliko RH-risba-rev-hash: ' + pkg.sigAfter);
    assert.strictEqual(pkg.sigAfter, pkg.sigBefore, 'tehnični list (z mejo razmika) ne spremeni podpisa: ' + pkg.sigBefore + ' → ' + pkg.sigAfter);
    assert.deepStrictEqual([pkg.bars, pkg.pieces, pkg.kg], [44, 116, 638], 'izračun ostane 44/116/638: ' + JSON.stringify([pkg.bars, pkg.pieces, pkg.kg]));
    assert.deepStrictEqual(errs, [], 'napake v konzoli: ' + errs.join(' | '));
    console.log(`  ✓ paket: max_spacing ${pkg.max.s_max_cm} cm (${pkg.max.governing.label}) · podpis ${pkg.sigAfter} nespremenjen · ${pkg.bars}/${pkg.pieces}/${pkg.kg} nespremenjeno`);

    await browser.close();
    console.log('\n✅ v3.91 — največji razmik stebrov (inverz preverb) z merodajno preverbo');
  } catch (e) {
    await browser.close();
    console.error('\n❌ ' + e.message);
    process.exit(1);
  }
})();
