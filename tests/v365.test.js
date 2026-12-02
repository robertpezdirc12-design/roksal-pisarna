// v3.65: napušč od izmere do delavnice — iste številke povsod in obešala v razrezu.
//
// Prej: meritveni list je za napušč pisal le »Nosilci in obešala (m²)« brez
// metrov in brez števila obešal, Delavnica pa obešal ni poznala sploh — monter
// jih ni imel na nobenem seznamu. Zdaj model izračuna obešala (na ≤ 100 cm
// vsakega nosilca), količina gre v razrez in na pakirno listo, cena pa ostane
// v postavki »Nosilci in obešala (m²)« (brez dvojnega štetja).
const { chromium } = require('playwright');
const assert = require('assert');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const near = (a, b, eps = 0.05) => Math.abs(a - b) < eps;
const L = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 120 }, { x: 250, y: 120 }, { x: 250, y: 250 }, { x: 0, y: 250 }];
const RECT = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 250 }, { x: 0, y: 250 }];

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
    const page = await browser.newPage({ viewport: { width: 1500, height: 1100 } });
    await page.goto(BASE + '/');
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
    }
    await page.waitForSelector('#sidebar');
    await page.waitForTimeout(900);

    // ── 1. model: obešala samo pri napušču ────────────────────────────────
    const models = await page.evaluate(({ L, RECT }) => {
      const run = (sys, pts) => wsCompute({ system: sys, length_cm: 500, height_cm: 250, post_spacing: 40,
        post_size: 30, board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: pts, title: 't' });
      const napL = run('napusc', L); const napR = run('napusc', RECT); const terL = run('terasa', L);
      const pick = (m) => ({ area: m.areaM2, joistM: m.joistM, boardM: m.boardM, joistCount: m.joistCount,
        hangers: m.hangers, ob: m.bars.obesalo ? m.bars.obesalo.totalPieces : 0, material: Math.round(m.material),
        notes: (m.notes || []).slice(1) });
      return { napL: pick(napL), napR: pick(napR), terL: pick(terL) };
    }, { L, RECT });
    assert(near(models.napL.area, 9.25), 'napušč L: 9,25 m²: ' + models.napL.area);
    assert(near(models.napL.joistM, 23.4), 'napušč L: 23,40 m nosilcev po tlorisu (očrtano 32,50): ' + models.napL.joistM);
    assert.equal(models.napL.joistCount, 13, 'napušč L: 13 vrst: ' + models.napL.joistCount);
    assert.equal(models.napL.hangers.qty, 45, 'napušč L: 45 obešal: ' + JSON.stringify(models.napL.hangers));
    assert.equal(models.napL.ob, 45, 'obešala so tudi v kosovnici (razrez): ' + models.napL.ob);
    assert(models.napL.material === models.terL.material, 'obešala ne podražijo materiala (cena je v postavki m²): ' + models.napL.material + ' / ' + models.terL.material);
    assert.equal(models.terL.hangers.qty, 0, 'terasa ne dobi obešal: ' + JSON.stringify(models.terL.hangers));
    assert(models.napL.notes.some((n) => /Obešala: 45 kos/.test(n)), 'opomba modela pove število obešal: ' + models.napL.notes.join(' | '));

    // ── 2. količine: metres in obešala v opisu, cena nespremenjena ────────
    const m1 = await mkM({ title: 'v365 napušč L', kind: 'napusc', scale: 1, height_cm: 250, post_spacing: 40, project_id: 5, outline: L });
    mids.push(m1.id);
    const boq = await page.evaluate(async (id) => {
      await loadResource('measurements', true).catch(() => {});
      const { st, geo } = measureContext((S.data.measurements || []).find((x) => x.id === id));
      return sheetQuantities(st, geo).map((r) => ({ desc: r.desc, qty: r.qty, unit: r.unit, price: r.price, sum: r.sum }));
    }, m1.id);
    const joistRow = boq.find((r) => /Nosilci/.test(r.desc));
    assert(/13 vrst, 23,4 m/.test(joistRow.desc) && /45 obešal/.test(joistRow.desc), 'količine: 13 vrst, 23,4 m · 45 obešal: ' + joistRow.desc);
    assert.equal(joistRow.unit, 'm²', 'enota ostane m² (cena se ne spremeni): ' + joistRow.unit);
    assert(near(joistRow.qty, 9.25) && joistRow.price === 22, 'količina 9,25 m² × 22 €: ' + joistRow.qty + ' × ' + joistRow.price);

    // ── 3. terenski paket: obešala in metri na listu ─────────────────────
    const pack = await page.evaluate(async () => {
      await loadResource('measurements', true).catch(() => {});
      const svg = buildFieldPackSvg(fieldContext(5, 0));
      return svg.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    });
    assert(/Napušč 9,25 m² · 13 vrst nosilcev · razmik 40 cm · 45 obešal/.test(pack), 'paket: 9,25 m² · 13 vrst · 45 obešal: ' + (pack.match(/Napušč[^A-Z]{0,110}/) || [''])[0]);

    // ── 4. prenos v Delavnico in izračun v živo ──────────────────────────
    await page.evaluate(async (id) => {
      await loadResource('measurements', true).catch(() => {});
      openMeasureEditor((S.data.measurements || []).find((x) => x.id === id));
    }, m1.id);
    await page.waitForTimeout(900);
    await page.click('#to-workshop');
    await page.waitForTimeout(1400);
    const ws = await page.evaluate(() => ({
      calc: (document.querySelector('#ws-calc') || {}).innerText.replace(/\s+/g, ' '),
      system: document.querySelector('#ws-form [name="system"]').value,
    }));
    assert.equal(ws.system, 'napusc', 'prenos obdrži sistem napusc: ' + ws.system);
    assert(/Površina ?9,25 m²/.test(ws.calc), 'Delavnica: površina 9,25 m²: ' + ws.calc.slice(0, 200));
    assert(/Nosilci po tlorisu ?23,4 m/.test(ws.calc), 'Delavnica: 23,4 m nosilcev: ' + ws.calc.slice(0, 240));
    assert(/Obešala ?45 kos/.test(ws.calc), 'Delavnica: 45 obešal v izračunu: ' + ws.calc.slice(0, 300));

    await page.fill('#ws-form [name="title"]', 'v365 napušč načrt');
    await page.click('#ws-save');
    await page.waitForTimeout(1800);
    const list = await (await fetch(BASE + '/api/drawings', { headers: H })).json();
    const plan = (list.items || list).find((x) => x.title === 'v365 napušč načrt');
    assert(plan, 'načrt napušča je shranjen');
    dids.push(plan.id);
    const re = await page.evaluate(async (id) => {
      await loadResource('drawings', true).catch(() => {});
      const m = wsCompute((S.data.drawings || []).find((x) => x.id === id));
      return { area: m.areaM2, joistM: m.joistM, hangers: m.hangers.qty, ob: m.bars.obesalo ? m.bars.obesalo.totalPieces : 0 };
    }, plan.id);
    assert(near(re.area, 9.25) && near(re.joistM, 23.4) && re.hangers === 45 && re.ob === 45, 'shranjen načrt obdrži obešala: ' + JSON.stringify(re));

    console.log('  napušč 9,25 m²: 13 vrst · 23,40 m nosilcev · 45 obešal (3,5 / nosilec) · material nespremenjen');
    console.log('  list: »13 vrst, 23,4 m · 45 obešal« v postavki 9,25 m² × 22 €/m² · paket: »45 obešal«');
    console.log('✅ v3.65: napušč ima obešala v razrezu, na listu in v pakirni listi; terasa ostane brez njih.');
  } finally {
    await browser.close();
    for (const id of dids) await fetch(BASE + '/api/drawings/' + id, { method: 'DELETE', headers: H }).catch(() => {});
    for (const id of mids) await fetch(BASE + '/api/measurements/' + id, { method: 'DELETE', headers: H }).catch(() => {});
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
