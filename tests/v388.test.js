// v3.88: TEHNIČNI pregled iz SOMA tudi v pisarni — veter, upogib in poves letve,
// napetost stebra, sila na sidro. Zapisane predpostavke, ki jih je mogoče
// spremeniti; jasno, kdaj ocena za sistem NI merodajna; nič ne gre v ceno ali risbo.
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const OGRAJA = '1';
const TERASA = '2';

(async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1500, height: 1300 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message)));
    page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });

    const teh = async () => (await page.locator('#soma-tehnika-body').innerText()).replace(/\s+/g, ' ');

    await page.goto(BASE);
    await page.fill('#email', 'rok@roksal.si');
    await page.fill('#password', 'demo123');
    await page.click('#login-btn');
    await page.waitForSelector('#sidebar');
    await page.click('[data-nav="soma"]');
    await page.waitForSelector('#soma-canvas');
    await page.waitForTimeout(1000);

    // ── 1) ograja: štiri preverbe, izračun, meje, izkoristek
    await page.selectOption('#soma-ws-drawing', OGRAJA);
    await page.waitForTimeout(1000);
    const t1 = await teh();
    assert(/veter/i.test(t1) && /vetrni tlak\s*813 Pa/i.test(t1), 'vetrni tlak iz referenčne hitrosti: ' + t1.slice(0, 160));
    for (const [row, val, unit, lim] of [
      ['Letva — upogib', '3,5', 'MPa', '12'],
      ['Letva — poves', '2,1', 'mm', '4'],
      ['Steber — napetost', '11,3', 'MPa', '12'],
      ['Sidro — natezna sila', '8,7', 'kN', '6'],
    ]) {
      assert(t1.includes(row), 'vrstica ' + row + ' manjka');
      assert(new RegExp(row + '[\\s\\S]{0,120}' + val + ' ' + unit).test(t1), row + ' → ' + val + ' ' + unit + ': ' + t1.slice(0, 400));
      assert(new RegExp(row + '[\\s\\S]{0,160}' + lim).test(t1), row + ' ima mejo ' + lim);
    }
    assert(/Sidro — natezna sila 145 %/.test(t1), 'najslabša postavka je sidro pri 145 %: ' + t1.slice(0, 200));
    assert(/presega predpostavke/.test(t1), 'sodba pove, da presega predpostavke');
    console.log('  ✓ ograja: tlak 813 Pa · letva 3,5 MPa (30 %) · poves 2,1 mm (54 %) · steber 11,3 MPa (95 %) · sidro 8,7 kN (145 %)');

    // ── 2) predpostavke so vidne in poštena meja je zapisana
    assert(/To ni statični izračun/.test(t1), 'piše, da to ni statični izračun');
    assert(/pooblaščen statik/.test(t1), 'pove, kdo je pristojen');
    assert(/ne vplivajo na ceno, razrez ali risbo/.test(t1), 'pove, da vrednosti ne gredo v ceno/risbo');
    const det = await page.locator('#soma-tehnika-body details').evaluate((el) => el.textContent);
    assert(/Referenčna hitrost vetra: 25 m\/s/.test(det.replace(/\s+/g, ' ')), 'predpostavka o vetru je zapisana: ' + det.slice(0, 120));
    assert(/Dovoljena upogibna napetost: 12 MPa/.test(det.replace(/\s+/g, ' ')), 'predpostavka o napetosti je zapisana');
    console.log('  ✓ predpostavke vidne (veter 25 m/s, σ 12 MPa, E 9000 MPa) + opozorilo');

    // ── 3) sprememba predpostavke preračuna (in ne spremeni podpisa paketa)
    const sigBefore = await page.evaluate(() => SOMA.handoffSignature(S.data.drawings.find((x) => Number(x.id) === 1)).id);
    await page.fill('[data-teh="vRef"]', '35');
    await page.waitForTimeout(600);
    const t2 = await teh();
    assert(/vetrni tlak\s*1\.?593 Pa/.test(t2) || /vetrni tlak\s*1593 Pa/.test(t2), 'veter 35 m/s da 1593 Pa: ' + t2.slice(0, 140));
    assert(/283 %/.test(t2), 'izkoristek sidra naraste na 283 %: ' + t2.slice(0, 200));
    const sigAfter = await page.evaluate(() => SOMA.handoffSignature(S.data.drawings.find((x) => Number(x.id) === 1)).id);
    assert.strictEqual(sigAfter, sigBefore, 'tehnične predpostavke ne spremenijo podpisa mer (' + sigBefore + ')');
    console.log('  ✓ veter 25 → 35 m/s: 813 → 1593 Pa, sidro 145 → 283 %; podpis mer ostane ' + sigBefore);
    await page.fill('[data-teh="vRef"]', '25');
    await page.waitForTimeout(500);

    // ── 4) terasa: ocena NI merodajna in to pove z razlogom (ne tiho)
    await page.selectOption('#soma-ws-drawing', TERASA);
    await page.waitForTimeout(1000);
    const t3 = await teh();
    assert(/ni merodajno za ta sistem/.test(t3), 'terasa: značka »ni merodajno«: ' + t3.slice(0, 200));
    assert(/pohodna obremenitev/.test(t3), 'pove razlog (pohodna obremenitev)');
    assert(/informacija/.test(t3), 'pove, da so številke le informacija');
    const opacity = await page.locator('#soma-tehnika-body table').evaluate((el) => getComputedStyle(el).opacity);
    assert(Number(opacity) < 0.8, 'tabela je vizualno postavljena v ozadje (opacity ' + opacity + ')');
    console.log('  ✓ terasa: »ni merodajno za ta sistem« z razlogom, tabela oslabljena');

    // ── 5) fasada: od v3.93 ima SVOJ model (sesanje na oblogo), ne več »ni merodajno«
    await page.selectOption('#soma-ws-drawing', '3');
    await page.waitForTimeout(1000);
    const t4 = await teh();
    assert(!/ni merodajno za ta sistem/.test(t4), 'fasada od v3.93 ni več »ni merodajno«: ' + t4.slice(0, 220));
    assert(/sesanje na oblogo/.test(t4) && /Pritrditev obloge/.test(t4), 'fasada: model obloge (sesanje, pritrditev): ' + t4.slice(0, 260));
    console.log('  ✓ fasada: od v3.93 svoj model (sesanje na oblogo, pritrditev), ne prostostoječi steber');

    // ── 6) tehnični list gre v paket (inputs/tehnika.json)
    const sheet = await page.evaluate(() => {
      const d = S.data.drawings.find((x) => Number(x.id) === 1);
      const s = SOMA.tehnikaSheet(d);
      const p = SOMA.packageFiles(d);
      return { name: p.files.map((f) => f.name).includes('inputs/tehnika.json'), sheet: s,
        content: JSON.parse(p.files.find((f) => f.name === 'inputs/tehnika.json').content) };
    });
    assert(sheet.name, 'paket vsebuje inputs/tehnika.json');
    assert.strictEqual(sheet.content.schema, 'roksal.tehnika/1', 'shema tehničnega lista');
    assert.strictEqual(sheet.content.wind_pressure_pa, 813, 'tlak je v listu (' + sheet.content.wind_pressure_pa + ')');
    assert.strictEqual(sheet.content.checks.length, 4, 'štiri preverbe v listu');
    assert.strictEqual(sheet.content.applicable, true, 'ograja je merodajna');
    assert(/Ni statični izračun/.test(sheet.content.note), 'opozorilo gre s paketom');
    const terasaSheet = await page.evaluate(() => SOMA.tehnikaSheet(S.data.drawings.find((x) => Number(x.id) === 2)));
    assert.strictEqual(terasaSheet.applicable, false, 'terasa je v listu označena kot nemerodajna');
    assert(/pohodna/.test(terasaSheet.applicable_note), 'razlog gre s paketom');
    console.log('  ✓ paket: inputs/tehnika.json (813 Pa, 4 preverbe, ' + (sheet.content.verdict.ok ? 'v mejah' : 'presega') + ')');

    // ── 7) izračun količin se ne spremeni
    const calc = await page.evaluate(() => {
      const m = wsCompute({ system: 'ograja', length_cm: 1800, height_cm: 110, post_spacing: 120 });
      return { bars: m.barsCount, pieces: m.piecesCount, kg: Math.round(m.kg) };
    });
    assert.deepStrictEqual(calc, { bars: 44, pieces: 116, kg: 638 }, 'količine ostanejo enake: ' + JSON.stringify(calc));
    assert.deepStrictEqual(errs, [], 'napake v konzoli: ' + errs.join(' | '));
    console.log(`  ✓ količine nespremenjene: ${calc.bars} palic · ${calc.pieces} kosov · ${calc.kg} kg`);

    await browser.close();
    console.log('\n✅ v3.88 — tehnični pregled v pisarni: veter, upogib, poves, steber, sidra (z predpostavkami)');
  } catch (e) {
    try { await browser.close(); } catch (_) {}
    console.error('\n❌ ' + e.message);
    process.exit(1);
  }
})();
