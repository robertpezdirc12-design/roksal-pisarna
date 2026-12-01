// v3.56: meritve — napake, ki jih uporabnik vidi kot »napačno računa«.
//
// 1. OGRAJA PO ODSEKIH (brez orisa). Terenske mere A 6 m + B 4 m + C 3 m so
//    dolžina ograje (13 m, 13 stebrov). Prej je rezerva sestavila pravokotnik
//    najdaljša × višina in iz 13 m naredila 20 m (višino je štela dvakrat).
// 2. FOTOGRAFIJA Z DVAEMA ODESKOMA (18 m + 1,1 m) je pogled od strani: 18 m,
//    16 stebrov — ne obseg 19,1 m in 17 stebrov.
// 3. PODVOJENA KONČNA TOČKA orisa (klik nazaj na začetek) je delala stranico 0,
//    iz nje fantomski steber in kot 180°. Zdaj se točka izloči.
// 4. OZEK PANEL 0,5 × 1,1 m: dolžina je 0,5 m (2 stebra), ne višina 1,1 m.
// 5. STARE IZMERE imajo osnovo shranjeno kot »obseg«, čeprav je oris pogled od
//    strani — ob odprtju se preklopi na dolžino in to pove (z gumbom za vrnitev).
// 6. IZMERA SAMO Z DOLŽINO IN VIŠINO (zajem s terena brez fotografije) prej ni
//    imela ne orisa ne odsekov → list je bil prazen. Zdaj se nariše pravokotnik.
// 7. SEZNAM IZMER je računal z height_cm/post_spacing, medtem ko measureGeo bere
//    height/spacing — kartice so kazale druge številke kot urejevalnik.
// 8. NOSILCI pri L-orisu terase: model pozna le pravokotnik, zato se metrina
//    prerazporedi po dejanski površini (8,25 m² → 22,69 m, ne 33 m).
//    v3.62: izračun je zdaj po tlorisu (nosilci po dejanskih dolžinah) — 22,50 m.
const { chromium } = require('playwright');
const assert = require('assert');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  try {
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
      await page.waitForTimeout(1800);
    }
    await page.goto(BASE + '/#/measure');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(1600);

    const r = await page.evaluate(async () => {
      const mk = (o) => Object.assign({ scale: 1, segments: [], notes: '', title: 'T', spacing: 120, height: 110, kind: 'ograja' }, o);
      const run = (st) => {
        const g = measureGeo(st);
        if (!g) return { geo: null };
        const f = st.kind === 'ograja' ? fenceRun(st, g) : null;
        return {
          basis: f ? f.basis : null, Lm: f ? f.L / 100 : null, posts: f ? f.posts : null,
          area: g.areaM2, perim: g.perimCm / 100, angles: g.sidesInfo.map((x) => x.angle),
          q: sheetQuantities(st, g).map((x) => `${x.qty} ${x.unit}`).join(' · '),
        };
      };
      const out = {};

      // 1) odseki s terena
      out.segments = run(mk({ segments: [
        { label: 'A', x1: 0, y1: 0, x2: 600, y2: 0, cm: 600 },
        { label: 'B', x1: 600, y1: 0, x2: 600, y2: 400, cm: 400 },
        { label: 'C', x1: 600, y1: 400, x2: 300, y2: 400, cm: 300 } ] }));
      out.oneSeg = run(mk({ segments: [{ label: 'A', x1: 0, y1: 0, x2: 900, y2: 0, cm: 900 }] }));

      // 2) fotografija: dva in štirje odseki
      out.photo2 = run(mk({ segments: [
        { label: 'A', x1: 0, y1: 0, x2: 1800, y2: 0, cm: 1800 },
        { label: 'B', x1: 0, y1: 0, x2: 0, y2: 110, cm: 110 } ] }));
      out.photo4 = run(mk({ segments: [
        { label: 'A', x1: 0, y1: 0, x2: 1800, y2: 0, cm: 1800 },
        { label: 'B', x1: 0, y1: 0, x2: 0, y2: 110, cm: 110 },
        { label: 'C', x1: 0, y1: 110, x2: 1800, y2: 110, cm: 1800 },
        { label: 'D', x1: 1800, y1: 0, x2: 1800, y2: 110, cm: 110 } ] }));

      // 3) podvojena končna točka
      out.dup = run(mk({ outline: [{ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 400 }, { x: 0, y: 400 }, { x: 0, y: 0 }] }));
      out.rect = run(mk({ outline: [{ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 400 }, { x: 0, y: 400 }] }));

      // 4) ozek panel
      out.tiny = run(mk({ outline: [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 110 }, { x: 0, y: 110 }] }));

      // 5) stara izmera: shranjena osnova »obseg«, oris pa pogled od strani
      await loadResource('measurements', true).catch(() => {});
      const legacy = (S.data.measurements || []).find((x) => /Hočevar \(foto/.test(x.title || ''));
      out.legacy = legacy ? (() => {
        const st = sheetState(legacy);
        const g = measureGeo(st);
        return {
          storedBasis: legacy.length_basis,
          basisBefore: measureBasis(st, g),
          Lbefore: Math.round(fenceRun(st, g).L) / 100,
          cardBasis: sheetBasis(st, g),
          cardL: Math.round(elevLenCm(st, g)) / 100,
        };
      })() : null;
      if (legacy) {
        openMeasureEditor(legacy);
        await new Promise((res) => setTimeout(res, 600));
        const box = document.querySelector('#basis-box');
        out.legacyEditor = {
          text: box ? box.innerText.replace(/\r/g, '') : '',
          posts: (box && box.innerText.match(/Stebri: (\d+) kos/) || [])[1],
        };
        if (typeof closeModal === 'function') closeModal();
        await new Promise((res) => setTimeout(res, 400));
      }

      // 6) izmera samo z dolžino in višino (zajem s terena)
      const dimsOnly = mk({ segments: [], outline: [], scale: 0, lengthCm: 425, height: 110 });
      out.dims = run(dimsOnly);
      const dimsSheet = buildSheetSvg(Object.assign({}, dimsOnly));
      out.dimsSheet = { hasRows: /KOLIČINE ZA PONUDBO/.test(dimsSheet) && /4,25 m/.test(dimsSheet), len: dimsSheet.length };

      // 7) seznam izmer = urejevalnik
      out.cards = [...document.querySelectorAll('.measure-card')].map((c) => c.innerText.replace(/\n+/g, ' | '));

      // 8) terasa L-oris: nosilci po površini
      const deckL = mk({ kind: 'terasa', height: 300, spacing: 40, outline: [
        { x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 150 }, { x: 150, y: 150 }, { x: 150, y: 300 }, { x: 0, y: 300 }] });
      const gD = measureGeo(deckL);
      const jRow = sheetQuantities(deckL, gD).find((x) => /Nosilci/.test(x.desc));
      out.deckL = { qty: jRow.qty, desc: jRow.desc, area: gD.areaM2 };
      const deckRect = mk({ kind: 'terasa', height: 300, spacing: 40, outline: [
        { x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }] });
      const jRow2 = sheetQuantities(deckRect, measureGeo(deckRect)).find((x) => /Nosilci/.test(x.desc));
      out.deckRect = { qty: jRow2.qty, desc: jRow2.desc };

      // 9) opis postavke na listu ni več odrezan pri 46 znakih
      const segSheet = buildSheetSvg(Object.assign(mk({}), { segments: [
        { label: 'A', x1: 0, y1: 0, x2: 600, y2: 0, cm: 600 },
        { label: 'B', x1: 600, y1: 0, x2: 600, y2: 400, cm: 400 },
        { label: 'C', x1: 600, y1: 400, x2: 300, y2: 400, cm: 300 } ], title: 'Odseki' }));
      const flat = segSheet.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      out.segSheet = { full: /odseki A 6 m \+ B 4 m \+ C 3 m/.test(flat), q13: /13 m/.test(flat) };

      return out;
    });

    // ── trditve ─────────────────────────────────────────────────────────────
    assert.equal(r.segments.Lm, 13, 'odseki A+B+C = 13 m dolžine, ne pravokotnik: ' + JSON.stringify(r.segments));
    assert.equal(r.segments.posts, 13, 'odseki A+B+C = 13 stebrov: ' + r.segments.posts);
    assert.equal(r.segments.perim, 13, 'obseg odsekov je enak dolžini: ' + r.segments.perim);
    assert.equal(r.oneSeg.Lm, 9, 'en odsek 9 m = 9 m: ' + r.oneSeg.Lm);
    assert.equal(r.oneSeg.posts, 9, 'en odsek 9 m = 9 stebrov: ' + r.oneSeg.posts);

    assert.equal(r.photo2.Lm, 18, 'dolžina + višina s fotografije = 18 m: ' + JSON.stringify(r.photo2));
    assert.equal(r.photo2.posts, 16, 'dolžina + višina s fotografije = 16 stebrov: ' + r.photo2.posts);
    assert.equal(r.photo4.Lm, 18, 'štirje odseki (okvir) = 18 m: ' + JSON.stringify(r.photo4));
    assert.equal(r.photo4.posts, 16, 'štirje odseki (okvir) = 16 stebrov: ' + r.photo4.posts);

    assert.deepEqual(r.dup.angles, [90, 90, 90, 90], 'podvojena točka ne dela kota 180°: ' + JSON.stringify(r.dup.angles));
    assert.equal(r.dup.posts, r.rect.posts, 'podvojena točka ne doda stebra (' + r.dup.posts + ' = ' + r.rect.posts + ')');
    assert.equal(r.dup.perim, r.rect.perim, 'podvojena točka ne podaljša obsega');

    assert.equal(r.tiny.Lm, 0.5, 'ozek panel: dolžina 0,5 m, ne višina 1,1 m: ' + r.tiny.Lm);
    assert.equal(r.tiny.posts, 2, 'ozek panel: 2 stebra: ' + r.tiny.posts);

    assert(r.legacy, 'demo vsebuje staro izmero s fotografijo');
    assert.equal(r.legacy.storedBasis, 'obseg', 'v bazi je shranjeno »obseg«: ' + r.legacy.storedBasis);
    assert(Math.abs(r.legacy.Lbefore - 10.18) < 0.01, 'shranjena osnova bi dala podvojeno dolžino 10,18 m: ' + r.legacy.Lbefore);
    assert.equal(r.legacy.cardBasis, 'najdaljsa', 'kartica pokaže dolžino, ne obsega: ' + r.legacy.cardBasis);
    assert(Math.abs(r.legacy.cardL - 4.08) < 0.01, 'kartica pokaže 4,08 m: ' + r.legacy.cardL);
    assert(/količine smo preklopili na dolžino/.test(r.legacyEditor.text), 'urejevalnik pove, da je osnovo preklopil: ' + r.legacyEditor.text.slice(0, 200));
    assert(/Vrni obseg/.test(r.legacyEditor.text), 'na voljo je vrnitev na obseg');
    assert.equal(r.legacyEditor.posts, '5', 'stara izmera ima 5 stebrov, ne 9: ' + r.legacyEditor.posts);

    assert.equal(r.dims.Lm, 4.25, 'izmera samo z dolžino in višino: 4,25 m: ' + JSON.stringify(r.dims));
    assert.equal(r.dims.posts, 5, 'izmera samo z dolžino in višino: 5 stebrov: ' + r.dims.posts);
    assert(r.dimsSheet.hasRows, 'list za tako izmero ni več prazen: ' + JSON.stringify(r.dimsSheet));

    assert(r.cards.length >= 2, 'seznam izmer ima kartice');
    assert(r.cards.every((c) => !/38,2 m|10,18 m/.test(c)), 'kartice ne kažejo več podvojenih dolžin: ' + JSON.stringify(r.cards));

    assert.equal(r.deckL.qty, 22.5, 'terasa L-oris: nosilci po tlorisu (v3.62: 22,50 m; prej 22,69): ' + r.deckL.qty);
    assert(/po tlorisu|po površini/.test(r.deckL.desc), 'opis pove, da gre za L-oris: ' + r.deckL.desc);
    assert.equal(r.deckRect.qty, 33, 'pravokotna terasa ostane 33 m = model: ' + r.deckRect.qty);
    assert(/11 × 3,00 m prečno/.test(r.deckRect.desc), 'opis pravokotne terase ostane natančen: ' + r.deckRect.desc);

    assert(r.segSheet.full, 'na listu je celoten opis odsekov');
    assert(r.segSheet.q13, 'na listu je količina 13 m');

    console.log(`  odseki A 6 m + B 4 m + C 3 m → ${r.segments.Lm} m · ${r.segments.posts} stebrov (prej 20 m · 10)`);
    console.log(`  fotografija 18 m + 1,1 m → ${r.photo2.Lm} m · ${r.photo2.posts} stebrov (prej 19,1 m · 17)`);
    console.log(`  podvojena točka → ${r.dup.angles.join('/')}° · ${r.dup.posts} stebrov (enako kot brez nje)`);
    console.log(`  ozek panel 0,5 × 1,1 m → ${r.tiny.Lm} m · ${r.tiny.posts} stebra (prej 1,1 m · 4)`);
    console.log(`  stara izmera (baza: obseg) → ${r.legacy.cardL} m · ${r.legacyEditor.posts} stebrov + obvestilo`);
    console.log(`  izmera samo z merama 425 × 110 → ${r.dims.Lm} m · ${r.dims.posts} stebrov (prej prazen list)`);
    console.log(`  terasa L-oris → nosilci ${r.deckL.qty} m (pravokotnik ${r.deckRect.qty} m)`);
    console.log('✅ v3.56: meritve — odseki, fotografija, stare izmere in seznam dajo iste številke.');

  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error('❌ v3.56:', e.message);
  process.exit(1);
});
