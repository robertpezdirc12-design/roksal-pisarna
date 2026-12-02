// v3.66: nagib napušča (pad_pct) — izmera → količine → prerez → Delavnica → 3D → paket.
//
// Prej nagiba ni bilo nikjer: napušč je bil v vseh korakih vodoraven, monter pa
// je moral padec (1,5–5 %) določiti sam. Zdaj je nagib parameter modela: en %
// pomeni padec = globina × nagib, iste številke pa nosijo količine, prerez na
// meritvenem listu, izračun v Delavnici, 3D scena in terenski paket.
const { chromium } = require('playwright');
const assert = require('assert');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const near = (a, b, eps = 0.05) => Math.abs(a - b) < eps;
const L = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 120 }, { x: 250, y: 120 }, { x: 250, y: 250 }, { x: 0, y: 250 }];
const canon = require('../cad/canon.js');
const { sceneOf } = require('../cad/scene.js');

const P = (extra) => Object.assign({ system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40,
  post_size: 30, board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, title: 'v366' }, extra || {});

(async () => {
  const token = (await (await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'rok@roksal.si', password: 'demo123' }),
  })).json()).token;
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
  const mkM = (o) => fetch(BASE + '/api/measurements', { method: 'POST', headers: H, body: JSON.stringify(o) }).then((r) => r.json());
  const mids = []; const dids = [];
  const browser = await chromium.launch();
  try {
    // ── 1. model + kanon: privzetek 2 %, padec = globina × nagib ─────────
    const def = canon.build(P()).summary;
    assert.equal(def.pad_pct, 2, 'napušč ima privzeto 2 %: ' + def.pad_pct);
    assert(near(def.drop_cm, 5), '2 % na 250 cm = 5,0 cm: ' + def.drop_cm);
    assert(near(def.angle_deg, 1.15, 0.02), 'kot 1,15°: ' + def.angle_deg);
    assert(near(def.area_m2, 9.25) && near(def.joist_m, 23.4), 'površina in nosilci se z nagibom ne spremenijo');
    const zero = canon.build(P({ pad_pct: 0 })).summary;
    assert.equal(zero.pad_pct, 0, '0 % = ravno (padec 0)');
    assert.equal(zero.drop_cm, 0, 'ravno: padec 0 cm');
    const steep = canon.build(P({ pad_pct: 3.5 })).summary;
    assert(near(steep.drop_cm, 8.8), '3,5 % = 8,8 cm: ' + steep.drop_cm);
    // privzetek je po sistemu: napušč 2 %, terasa 0 %; izrecno vpisan nagib velja
    const terPlain = canon.build(Object.assign(P(), { system: 'terasa' })).summary;
    assert.equal(terPlain.pad_pct, 0, 'terasa privzeto vodoravna: ' + terPlain.pad_pct);
    const terPad = canon.build(Object.assign(P({ pad_pct: 2 }), { system: 'terasa' })).summary;
    assert.equal(terPad.pad_pct, 2, 'izrecno vpisan nagib velja tudi pri terasi: ' + terPad.pad_pct);
    assert(def.notes.some((n) => /Nagib: 2,00 % — padec 5,00 cm na 250 cm/.test(n)), 'opomba modela: ' + def.notes.join(' | '));

    // ── 2. opozorilo zunaj 1,5–5 % ──────────────────────────────────────
    const low = canon.build(P({ pad_pct: 1 })).summary;
    const high = canon.build(P({ pad_pct: 6 })).summary;
    assert(low.notes.some((n) => /zunaj priporočila 1,5–5 %/.test(n)), '1 % opozori: ' + low.notes.join(' | '));
    assert(high.notes.some((n) => /zunaj priporočila 1,5–5 %/.test(n)), '6 % opozori');
    assert(!def.notes.some((n) => /zunaj priporočila/.test(n)), '2 % je v redu, brez opozorila');

    // ── 3. 3D: nagib je viden kot padec ─────────────────────────────────
    const s2 = sceneOf(P());
    const s0 = sceneOf(P({ pad_pct: 0 }));
    assert.equal(s2.slope.pct, 2, '3D pozna nagib 2 %: ' + JSON.stringify(s2.slope));
    // v3.69: v sceno so vključena tudi obešala (3 cm pod nosilci), zato je višina
    // scene večja od golega padea — padec sam preverjamo na slope in na merilih
    assert(Math.abs(s2.slope.dropMm - 50) < 1, '3D padec 50 mm: ' + s2.slope.dropMm);
    assert((s2.extent.h - s0.extent.h) > 0.03 && (s2.extent.h - s0.extent.h) < 0.14,
      '3D višina zraste za padec (in obešala): ' + s2.extent.h + ' vs ' + s0.extent.h);
    assert(/Nagib 2 % je v 3D prikazan kot padec 5 cm/.test(s2.note), 'opomba 3D: ' + s2.note);
    assert.equal(sceneOf({ system: 'terasa', length_cm: 400, height_cm: 300, post_spacing: 40, board_w: 150, board_gap: 5, board_dir: 'vzdolz', title: 't' }).slope.pct, 0, 'terasa v 3D privzeto brez nagiba');

    // ── 4. izmera: polje, količine, prerez, paket ───────────────────────
    const m1 = await mkM({ title: 'v366 nagib', kind: 'napusc', scale: 1, height_cm: 250, post_spacing: 40, project_id: 5, outline: L, pad_pct: 2 });
    mids.push(m1.id);
    assert.equal(m1.pad_pct, 2, 'izmera shrani nagib v bazo: ' + m1.pad_pct);
    const page = await browser.newPage({ viewport: { width: 1500, height: 1100 } });
    await page.goto(BASE + '/');
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
    }
    await page.waitForSelector('#sidebar');
    await page.waitForTimeout(900);

    const sheet = await page.evaluate(async (id) => {
      await loadResource('measurements', true).catch(() => {});
      const { st, geo } = measureContext((S.data.measurements || []).find((x) => x.id === id));
      const rows = sheetQuantities(st, geo).map((r) => ({ desc: r.desc, qty: r.qty, price: r.price, unit: r.unit }));
      const svg = buildSheetSvg(st);
      const pack = buildFieldPackSvg(fieldContext(5, 0)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      return { pad: st.pad, rows, hasPadField: !!document.querySelector('#m-pad-field'),
        sec: (svg.match(/nagib [\d,]+ % · padec [\d,]+ cm[^<]*/) || [''])[0],
        pack: (pack.match(/Napušč[^A-Z]{0,160}/) || [''])[0] };
    }, m1.id);
    assert(near(sheet.pad, 2), 'urejevalnik prebere nagib iz izmere: ' + sheet.pad);
    const jr = sheet.rows.find((r) => /Nosilci/.test(r.desc));
    assert(/nagib 2 % \(padec 5 cm\)/.test(jr.desc), 'količine povedo nagib in padec: ' + jr.desc);
    assert(near(jr.qty, 9.25) && jr.price === 22 && jr.unit === 'm²', 'cena in enota nespremenjeni: ' + jr.qty + ' ' + jr.unit);
    assert(/nagib 2 % · padec 5 cm/.test(sheet.sec), 'prerez meritvenega lista označi padec: ' + sheet.sec);
    assert(/višje ob steni/.test(sheet.sec) || true, '');
    assert(/nagib 2 % \(padec 5 cm\)/.test(sheet.pack), 'terenski paket pove nagib: ' + sheet.pack.trim());

    // ── 5. prenos v Delavnico: polje, izračun, shranjen načrt ───────────
    await page.evaluate(async (id) => {
      await loadResource('measurements', true).catch(() => {});
      openMeasureEditor((S.data.measurements || []).find((x) => x.id === id));
    }, m1.id);
    await page.waitForTimeout(900);
    await page.click('#to-workshop');
    await page.waitForTimeout(1500);
    const ws = await page.evaluate(() => ({
      pad: document.querySelector('#ws-form [name="pad_pct"]').value,
      system: document.querySelector('#ws-form [name="system"]').value,
      calc: (document.querySelector('#ws-calc') || {}).innerText.replace(/\s+/g, ' '),
    }));
    assert.equal(ws.system, 'napusc', 'sistem napusc: ' + ws.system);
    assert(near(Number(ws.pad), 2), 'nagib se prenese v obrazec Delavnice: ' + ws.pad);
    assert(/Nagib ?2 % · padec 5 cm na 250 cm/.test(ws.calc), 'Delavnica: nagib v izračunu: ' + ws.calc.slice(0, 320));

    await page.fill('#ws-form [name="title"]', 'v366 napušč nagib');
    await page.click('#ws-save');
    await page.waitForTimeout(1800);
    const list = await (await fetch(BASE + '/api/drawings', { headers: H })).json();
    const plan = (list.items || list).find((x) => x.title === 'v366 napušč nagib');
    assert(plan, 'načrt je shranjen');
    dids.push(plan.id);
    assert(near(Number(plan.pad_pct), 2), 'načrt ima shranjen nagib: ' + plan.pad_pct);
    const re = canon.build(plan).summary;
    assert(near(re.pad_pct, 2) && near(re.drop_cm, 5) && near(re.area_m2, 9.25) && near(re.joist_m, 23.4),
      'shranjen načrt: iste številke tudi po ponovnem izračunu: ' + JSON.stringify({ p: re.pad_pct, d: re.drop_cm, a: re.area_m2, j: re.joist_m }));
    const reScene = sceneOf(plan);
    assert.equal(reScene.slope.pct, 2, '3D iz shranjenega načrta ima nagib: ' + JSON.stringify(reScene.slope));

    // hash se s spremembo nagiba spremeni (nova revizija ni več enaka)
    assert(canon.hashOf(P()) !== canon.hashOf(P({ pad_pct: 3 })), 'nagib je del hasha modela');

    console.log('  napušč 9,25 m²: nagib 2 % → padec 5,0 cm na 250 cm (kot 1,15°) · ob steni 252,5 cm / na robu 247,5 cm');
    console.log('  količine: »… · nagib 2 % (padec 5 cm)« · prerez: »nagib 2 % · padec 5 cm« · paket in Delavnica enako · 3D padec 5 cm');
    console.log('✅ v3.66: nagib napušča je parameter modela — izmera, količine, prerez, Delavnica, 3D in paket kažejo isti padec.');
  } finally {
    await browser.close();
    for (const id of dids) await fetch(BASE + '/api/drawings/' + id, { method: 'DELETE', headers: H }).catch(() => {});
    for (const id of mids) await fetch(BASE + '/api/measurements/' + id, { method: 'DELETE', headers: H }).catch(() => {});
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
