// v3.55: meritve — izračun se mora ujemati z risbo, razrezom in modelom.
//
// Kaj preverja in zakaj tako:
//  1. KOTI. Prej je stranica kazala smer (0°/90°/180°/270°), zato je pravokotnik
//     imel kote 180/90/0/270 namesto 90/90/90/90. Zdaj je to notranji kot pri
//     oglišču — pri L-obrisu mora biti en kot 270° (vdolbina).
//  2. DOLŽINA OGRAJE. Oris 18 × 1,1 m je POGLED od strani; obseg bi višino štel
//     dvakrat in iz 18 m naredil 38,2 m ter 33 stebrov namesto 16. Zdaj se tak
//     oris prepozna in šteje dolžino; izrecna izbira uporabnika ostane.
//  3. STEBRI = MODEL. Število stebrov in dolžina morata biti enaka modelu
//     Delavnice (`wsCompute`), sicer se ponudba in risba razideta.
//  4. TLORIS okoli objekta ostane obseg, a brez dvojnega vogala (48, ne 49).
//  5. NOSILCI pri terasi: prečno na deske (11 × 3 m = 33 m), ne 9 × 4 m = 36 m.
//  6. MERITVENI LIST A4 mora v »Osnovi količin« pisati isto osnovo, po kateri so
//     količine izračunane (prej: »obseg 38,20 m« ob količinah po 18 m).
//  7. Višina v opisu postavke se vzame iz orisa, če ni vnesena.
const { chromium } = require('playwright');
const assert = require('assert');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  try {
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
      await page.waitForTimeout(1800);
    }
    await page.goto(BASE + '/#/meritve');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(900);

    const r = await page.evaluate(() => {
      const rect = (kind, L, H, extra) => Object.assign({
        scale: 1, kind, height: H, spacing: kind === 'ograja' ? 120 : 40, segments: [], notes: '', title: 'Test',
        outline: [{ x: 0, y: 0 }, { x: L, y: 0 }, { x: L, y: H }, { x: 0, y: H }],
      }, extra || {});
      const out = {};

      // 1) koti
      let st = rect('ograja', 1800, 110);
      let g = measureGeo(st);
      out.rectAngles = g.sidesInfo.map((s) => s.angle);
      const stL = { scale: 1, kind: 'terasa', height: 100, spacing: 40, segments: [], notes: '',
        outline: [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 50 }, { x: 150, y: 50 }, { x: 150, y: 100 }, { x: 0, y: 100 }] };
      out.LAngles = measureGeo(stL).sidesInfo.map((s) => s.angle);

      // 2) pogled od strani: 18 m + 16 stebrov, enako kot model
      let run = fenceRun(st, g);
      out.elev = { basis: run.basis, Lm: run.L / 100, posts: run.posts, elevation: !!run.elevation };
      out.elevBoq = sheetQuantities(st, g).map((x) => ({ qty: x.qty, unit: x.unit, desc: x.desc }));
      const model = wsCompute({ system: 'ograja', length_cm: 1800, height_cm: 110, post_spacing: 120, post_size: 68, board_w: 140, board_gap: 8, board_dir: 'vzdolz' });
      out.model = { posts: model.posts, areaM2: model.areaM2 };

      // 3) izrecna izbira uporabnika se spoštuje
      const stO = rect('ograja', 1800, 110, { lengthBasis: 'obseg' });
      out.override = fenceRun(stO, measureGeo(stO)).L / 100;

      // 4) tloris okoli objekta: obseg brez dvojnega vogala
      const stP = rect('ograja', 1800, 1000);
      const gP = measureGeo(stP);
      const runP = fenceRun(stP, gP);
      out.plan = { basis: runP.basis, Lm: runP.L / 100, posts: runP.posts };

      // 5) terasa: nosilci prečno na deske = model
      const stT = rect('terasa', 400, 300);
      const gT = measureGeo(stT);
      const boqT = sheetQuantities(stT, gT);
      const joistRow = boqT.find((x) => /Nosilci/.test(x.desc));
      const mdlT = wsCompute({ system: 'terasa', length_cm: 400, height_cm: 300, post_spacing: 40, post_size: 40, board_w: 140, board_gap: 5, board_dir: 'vzdolz' });
      out.deck = { joistQty: joistRow.qty, modelMetres: mdlT.joistCount * 3, modelCount: mdlT.joistCount, desc: joistRow.desc };

      // 6) A4 list: osnova = najdaljša stranica, količine 18 m
      const a4 = buildSheetSvg(rect('ograja', 1800, 110));
      out.a4 = {
        osnovaNaj: /najdaljša stranica \(18 m\)/.test(a4),
        osnovaObseg: /obseg odsekov \(38,2/.test(a4),
        qty18: a4.includes('>18 m<') || /18 m<\/text>/.test(a4),
      };

      // 6b) koti so tudi na listu (v vrstici »Obseg«) — prej izračunani, a nevidni
      const a4plan = buildSheetSvg(rect('ograja', 1800, 1000));
      const a4L = buildSheetSvg(Object.assign({}, rect('ograja', 300, 100), {
        outline: [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 50 }, { x: 150, y: 50 }, { x: 150, y: 100 }, { x: 0, y: 100 }] }));
      out.a4.kotiPlan = /koti 90 · 90 · 90 · 90°/.test(a4plan);
      out.a4.kotiL = /koti 90 · 90 · 90 · 270 · 90 · 90°/.test(a4L);

      // 7) višina v opisu, ko st.height ni vnesen
      const stH = { scale: 1, kind: 'ograja', spacing: 120, segments: [], notes: '',
        outline: [{ x: 0, y: 0 }, { x: 900, y: 0 }, { x: 900, y: 110 }, { x: 0, y: 110 }] };
      out.heightDesc = sheetQuantities(stH, measureGeo(stH))[0].desc;

      // 8) površina meritve = model, za vse vrste
      out.areas = ['terasa', 'fasada', 'napusc', 'pregradna'].map((kind) => {
        const s2 = rect(kind, 600, 300, { spacing: 50 });
        const gg = measureGeo(s2);
        const mm = wsCompute({ system: kind, length_cm: 600, height_cm: 300, post_spacing: 50, post_size: 40,
          board_w: 140, board_gap: 6, board_dir: kind === 'terasa' || kind === 'napusc' ? 'vzdolz' : 'pokoncno' });
        return { kind, measure: Math.round(gg.areaM2 * 1000) / 1000, model: Math.round(mm.areaM2 * 1000) / 1000 };
      });
      // 9) zajem s terena: prazna reža = privzetek za vrsto (ne tiho 0), model = wsCompute
      const saved = Object.assign({}, CAP);
      CAP.system = 'terasa'; CAP.board_gap = '';
      const dBlank = capDims();
      CAP.board_gap = '8';
      const dEight = capDims();
      Object.assign(CAP, saved);
      out.cap = {
        blankGap: dBlank.board_gap,
        defaultGap: CAP_SYS.terasa.def.gap,
        eight: dEight.board_gap,
        same: (() => {
          const mm = capModel(dEight);
          const ref = wsCompute(dEight);
          return mm && ref ? Math.round(mm.areaM2 * 1000) / 1000 === Math.round(ref.areaM2 * 1000) / 1000
            && mm.boards.length === ref.boards.length
            && (Array.isArray(mm.posts) ? mm.posts.length : mm.posts) === (Array.isArray(ref.posts) ? ref.posts.length : ref.posts) : false;
        })(),
        area: (() => { const mm = capModel(dEight); return mm ? Math.round(mm.areaM2 * 1000) / 1000 : null; })(),
      };
      return out;
    });

    // ── trditve ─────────────────────────────────────────────────────────────
    assert.deepEqual(r.rectAngles, [90, 90, 90, 90], 'pravokotnik ima same prave kote: ' + JSON.stringify(r.rectAngles));
    assert(r.LAngles.includes(270), 'L-obris ima en vdolben kot 270°: ' + JSON.stringify(r.LAngles));
    assert.equal(r.LAngles.filter((a) => a === 90).length, 5, 'ostalih pet kotov L-obrisa je 90°: ' + JSON.stringify(r.LAngles));

    assert.equal(r.elev.basis, 'najdaljsa', 'pogled od strani se prepozna: ' + JSON.stringify(r.elev));
    assert.equal(r.elev.Lm, 18, 'dolžina ograje je 18 m, ne obseg: ' + r.elev.Lm);
    assert.equal(r.elev.posts, 16, 'stebrov je 16 kot na risbi: ' + r.elev.posts);
    assert.equal(r.elev.posts, r.model.posts, 'meritev in model data enako število stebrov');
    const mRow = r.elevBoq.find((x) => x.unit === 'm' && /ograja/i.test(x.desc));
    assert.equal(mRow.qty, 18, 'količina ograje na listu je 18 m: ' + mRow.qty);
    assert(/110 cm/.test(mRow.desc), 'v opisu je izmerjena višina 110 cm: ' + mRow.desc);

    assert.equal(r.override, 38.2, 'izrecna izbira »obseg« ostane spoštovana: ' + r.override);
    assert.equal(r.plan.basis, 'obseg', 'tloris okoli objekta šteje obseg: ' + JSON.stringify(r.plan));
    assert.equal(r.plan.posts, 48, 'obseg 18 × 10 m = 48 stebrov (vogal enkrat): ' + r.plan.posts);
    assert.equal(r.plan.Lm, 56, 'obseg 18 × 10 m = 56 m: ' + r.plan.Lm);

    assert.equal(r.deck.joistQty, r.deck.modelMetres, `nosilci na listu (${r.deck.joistQty} m) = model (${r.deck.modelMetres} m)`);
    assert(new RegExp('· ' + r.deck.modelCount + ' ×').test(r.deck.desc), 'v opisu je število nosilcev iz modela: ' + r.deck.desc);

    assert(r.a4.osnovaNaj, 'A4 list v osnovi količin piše najdaljšo stranico');
    assert(!r.a4.osnovaObseg, 'A4 list ne piše več obsega 38,2 m kot osnove');
    assert(r.a4.qty18, 'A4 list ima količino 18 m');

    assert(r.a4.kotiPlan, 'A4 list izpiše kote 90 · 90 · 90 · 90°');
    assert(r.a4.kotiL, 'A4 list izpiše vdolben kot 270° pri L-obrisu');
    assert(/110 cm/.test(r.heightDesc), 'če višina ni vnesena, se vzame iz orisa: ' + r.heightDesc);

    assert.equal(r.cap.blankGap, r.cap.defaultGap, 'prazna reža v zajemu = privzetek vrste, ne 0: ' + JSON.stringify(r.cap));
    assert.equal(r.cap.eight, 8, 'vpisana reža se uporabi: ' + r.cap.eight);
    assert.equal(r.cap.same, true, 'model zajema = wsCompute (ista površina, deske, stebri): ' + JSON.stringify(r.cap));

    r.areas.forEach((a) => {
      assert(Math.abs(a.measure - a.model) < 0.001, `površina meritve = model (${a.kind}: ${a.measure} vs ${a.model})`);
    });

    console.log(`  koti: pravokotnik ${r.rectAngles.join('/')}° · L-obris ${r.LAngles.join('/')}°`);
    console.log(`  ograja 18 × 1,1 m: ${r.elev.Lm} m · ${r.elev.posts} stebrov (model ${r.model.posts}) · osnova »${r.elev.basis}«`);
    console.log(`  tloris 18 × 10 m: ${r.plan.Lm} m obsega · ${r.plan.posts} stebrov · izrecna izbira: ${r.override} m`);
    console.log(`  terasa 4 × 3 m: nosilci ${r.deck.joistQty} m = model ${r.deck.modelMetres} m (${r.deck.modelCount} kosov)`);
    console.log(`  zajem s terena: prazna reža → ${r.cap.blankGap} mm (privzetek) · izpolnjena → ${r.cap.eight} mm · model ${r.cap.area} m²`);
    console.log(`  površine: ${r.areas.map((a) => `${a.kind} ${a.measure} m²`).join(' · ')}`);

    console.log('✅ v3.55: meritve — koti, dolžina ograje, stebri in nosilci se ujemajo z risbo, razrezom in modelom.');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error('❌ v3.55:', e.message);
  process.exit(1);
});
