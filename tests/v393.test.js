// v3.93: fasada ni več »ni merodajno« — dobi SVOJ model. Veter na fasadi ne
// deluje na prostostoječi steber, ampak kot SESANJE na oblogo; silo prevzameta
// pritrditev obloge in sidra podkonstrukcije v podlago. Preverja: številke,
// da je ograja nespremenjena, da terasa ostane brez številke, da je meja modela
// zapisana (robne cone) in da cena/razrez/podpis ostanejo isti.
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
    await page.selectOption('#soma-ws-drawing', '3');   // fasada 120 m² – Hotel Ribno
    await page.waitForTimeout(900);

    // ── 0) model obloge: sesanje in tri preverbe, ki jih prevzame pritrditev
    const c = await page.evaluate(() => {
      const d = S.data.drawings.filter((x) => Number(x.id) === 3)[0];
      const m = wsCompute(d);
      const sec = SOMA.sectionsOf(m);
      const sections = { post: sec.post ? { w: sec.post.w, h: sec.post.h } : null, rail: sec.rail ? { w: sec.rail.w, h: sec.rail.h } : null, board: sec.board ? { w: sec.board.w, h: sec.board.h } : null };
      const out = TEHNIKA.compute(d, m, sections);
      const ograja = TEHNIKA.compute(
        { system: 'ograja', length_cm: 1800, height_cm: 110, post_spacing: 120 },
        { kg: 638 }, { post: { w: 68, h: 68 }, rail: { w: 45, h: 55 } });
      return {
        model: out.model, q: out.q, pressure: out.pressure, ok: out.ok, worst: out.worst,
        rows: out.rows.map((r) => ({ k: r.key, v: r.value, l: r.limit, pct: r.pct, ok: r.ok, unit: r.unit })),
        note: out.note, board: sections.board,
        ograjaWorst: ograja.worst.pct, ograjaModel: ograja.model || 'post',
        maxSpacing: TEHNIKA.maxSpacing(d, m, sections).applicable,
        variants: TEHNIKA.variants(d, m, sections).applicable,
      };
    });
    assert.strictEqual(c.model, 'cladding', 'fasada ima model obloge: ' + c.model);
    assert.strictEqual(c.q, 813, 'tlak vetra ostane 813 Pa: ' + c.q);
    assert.strictEqual(c.pressure, 975, 'sesanje na oblogo = 813 × 1,2 = 975 Pa: ' + c.pressure);
    assert.strictEqual(c.rows.length, 4, 'štiri preverbe za oblogo: ' + c.rows.length);
    assert.deepStrictEqual(c.rows.map((r) => r.k), ['obloga-upogib', 'obloga-poves', 'pritrditev', 'sidro-podkonstrukcije'], 'vrstni red preverb');
    // deska se upogiba po DEBELINI (veter pravokotno na široko ploskev): σ ≈ 0,3 MPa
    assert(c.rows[0].v > 0.2 && c.rows[0].v < 0.4, 'upogib obloge ≈ 0,3 MPa (debelina 25 mm, ne širina): ' + c.rows[0].v);
    assert(c.rows[0].pct >= 1 && c.rows[0].pct <= 4, 'izkoristek obloge 2–4 %: ' + c.rows[0].pct);
    assert(c.rows[1].v > 0.03 && c.rows[1].v < 0.12, 'poves obloge ≈ 0,07 mm: ' + c.rows[1].v);
    assert(Math.abs(c.rows[2].v - 0.24) < 0.02, 'vlek na vijak ≈ 0,24 kN: ' + c.rows[2].v);
    assert(Math.abs(c.rows[3].v - 0.49) < 0.02, 'vlek na sidro podkonstrukcije ≈ 0,49 kN: ' + c.rows[3].v);
    assert.strictEqual(c.ok, true, 'pri teh predpostavkah fasada zdrži: ' + JSON.stringify(c.worst));
    assert(/sidro-podkonstrukcije/.test(c.worst.key), 'merodajno je sidro v podlago: ' + c.worst.key);
    assert(c.worst.pct >= 30 && c.worst.pct <= 40, 'izkoristek merodajne preverbe ~33 %: ' + c.worst.pct);
    assert(/Robnih con/.test(c.note) && /dvakrat večje/.test(c.note), 'meja modela je zapisana (robne cone): ' + c.note);
    assert.strictEqual(c.ograjaWorst, 145, 'ograja ostane pri 145 % (model se ni spremenil): ' + c.ograjaWorst);
    assert.strictEqual(c.maxSpacing, false, 'za fasado meje razmika stebrov ni');
    assert.strictEqual(c.variants, false, 'za fasado variant razmika ni');
    console.log(`  ✓ fasada: ${c.q} Pa → sesanje ${c.pressure} Pa · deska ${c.rows[0].pct} % · poves ${c.rows[1].pct} % · vijak ${c.rows[2].pct} % · sidro ${c.rows[3].pct} % (merodajno: ${c.worst.label})`);

    // ── 1) UI: svoj model, svoja glava, brez »ni merodajno«, z mejo modela
    const t = await teh();
    assert(/sesanje na oblogo/.test(t), 'glava pove sesanje na oblogo: ' + t.slice(0, 260));
    assert(/veter 813 Pa → sesanje na oblogo 975 Pa/.test(t), 'izpis tlaka in sesanja: ' + t.slice(0, 300));
    assert(!/ni merodajno za ta sistem/.test(t), 'fasada ni več označena kot nemerodajna');
    assert(/Pritrditev obloge — vlek/.test(t) && /Sidro podkonstrukcije — vlek/.test(t), 'preverbe pritrditve so prikazane');
    assert(/v mejah predpostavk/.test(t), 'sodba: v mejah predpostavk');
    assert(/Meja tega modela:/.test(t) && /Robnih con \(vogali, robovi stavbe\)/.test(t), 'meja modela je v UI');
    assert(/sesanje na oblogo · pritrditev · sidra v podlago/.test(t), 'podnaslov kartice je zamenjan za fasado: ' + t.slice(0, 160));
    assert(!/Največji razmik stebrov po teh predpostavkah/.test(t), 'meje razmika stebrov za fasado ni');
    assert(!/Kaj pomaga pri razmiku/.test(t), 'variant razmika za fasado ni');
    assert(/To ni statični izračun/.test(t) && /pooblaščen statik/.test(t), 'meja odgovornosti ostaja');
    console.log('  ✓ UI: »veter 813 Pa → sesanje na oblogo 975 Pa« · 4 preverbe · »meja modela« · brez razmika stebrov');

    // ── 2) terasa ostane brez številke (Roksal zanjo še nima modela)
    await page.selectOption('#soma-ws-drawing', '2');
    await page.waitForTimeout(800);
    const tT = await teh();
    assert(/ni merodajno za ta sistem/.test(tT), 'terasa ostane nemerodajna: ' + tT.slice(0, 200));
    assert(/pohodna obremenitev/.test(tT), 'terasa pove razlog (pohodna obremenitev)');
    console.log('  ✓ terasa: še vedno »ni merodajno« (pohodna obremenitev, razpon nosilcev)');

    // ── 3) paket: model in tlak gresta s paketom, cena/razrez/podpis ne
    const db = require('better-sqlite3')('data/roksal.db');
    const row = db.prepare('select * from drawings where id=3').get();
    db.close();
    const pkg = await page.evaluate((d) => {
      const m1 = wsCompute(d);
      const sigBefore = SOMA.handoffSignature(d).id;
      const sheet = SOMA.tehnikaSheet(d);
      const sigAfter = SOMA.handoffSignature(d).id;
      const m2 = wsCompute(d);
      return {
        schema: sheet.schema, applicable: sheet.applicable, checks: sheet.checks.length,
        keys: sheet.checks.map((x) => x.key), sigBefore, sigAfter,
        total: m1.total, bars: m1.barsCount, pieces: m1.piecesCount,
        same: [m1.total === m2.total, m1.barsCount === m2.barsCount, m1.piecesCount === m2.piecesCount, Math.round(m1.kg) === Math.round(m2.kg)],
      };
    }, row);
    assert.strictEqual(pkg.schema, 'roksal.tehnika/1', 'shema lista ostane');
    assert.strictEqual(pkg.applicable, true, 'fasada je v paketu merodajna (z modelom obloge)');
    assert.deepStrictEqual(pkg.keys, ['obloga-upogib', 'obloga-poves', 'pritrditev', 'sidro-podkonstrukcije'], 'v paketu so preverbe obloge: ' + pkg.keys.join(','));
    assert.strictEqual(pkg.sigAfter, pkg.sigBefore, 'podpis paketa se ne spremeni: ' + pkg.sigBefore + ' → ' + pkg.sigAfter);
    assert(pkg.bars > 0 && pkg.total > 0, 'izračun obstaja: ' + pkg.bars + ' palic, ' + pkg.total + ' €');
    assert.deepStrictEqual(pkg.same, [true, true, true, true], 'tehnični list ne spremeni izračuna (cena, palice, kosi, kg): ' + JSON.stringify(pkg.same));
    assert.deepStrictEqual(errs, [], 'napake v konzoli: ' + errs.join(' | '));
    console.log(`  ✓ paket: 4 preverbe obloge · podpis ${pkg.sigAfter} nespremenjen · izračun ${pkg.bars} palic / ${pkg.total} € nespremenjen`);

    await browser.close();
    console.log('\n✅ v3.93 — fasada dobi svoj model: sesanje na oblogo, pritrditev, sidra v podlago');
  } catch (e) {
    await browser.close();
    console.error('\n❌ ' + e.message);
    process.exit(1);
  }
})();
