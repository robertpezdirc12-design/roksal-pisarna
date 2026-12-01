// v3.57: meritve — vsi porabniki merijo z isto mero.
//
// Napaka: izbira izmere v Delavnici in terenski paket sta brala vrstico iz baze
// (`height_cm`, `post_spacing`) neposredno v `measureGeo`, ki bere `height` in
// `spacing`. Zato je Delavnica ponujala 10,18 m (podvojen obseg) za izmero, ki
// ima 4,08 m, izmera iz zajema s terena pa je bila »brez orisa«, čeprav ima
// 425 × 110 cm. Zdaj vsi porabniki uporabljajo `measureContext` — isto pot kot
// seznam in urejevalnik, vključno s popravkom stare shranjene osnove.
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
    await page.goto(BASE + '/#/workshop');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(1600);

    const r = await page.evaluate(async () => {
      await loadResource('measurements', true).catch(() => {});
      await loadResource('schedule', true).catch(() => {});
      const out = {};

      // 1) measureContext: popravek stare osnove + pretvorba polj
      out.ctx = (S.data.measurements || []).map((mm) => {
        const { st, geo } = measureContext(mm);
        const run = mm.kind === 'ograja' && geo ? fenceRun(st, geo) : null;
        return {
          title: mm.title,
          project: mm.project_id,
          storedBasis: mm.length_basis,
          legacyFix: !!st.legacyFix,
          L: run ? Math.round(run.L) : (geo ? Math.round(geo.maxSideCm) : null),
          posts: run ? run.posts : null,
        };
      });

      // 2) izbira v Delavnici
      openWorkshopPicker();
      await new Promise((res) => setTimeout(res, 400));
      out.picker = [...document.querySelectorAll('.sr-item')].map((e) => e.innerText.replace(/\n+/g, ' | '));
      if (typeof closeModal === 'function') closeModal();
      await new Promise((res) => setTimeout(res, 300));

      // 3) terenski paket — terenski paket vzame NAJNOVEJŠO izmero projekta,
      // zato izberemo projekt, katerega najnovejša izmera je zajem s terena
      // (v3.57.1: prej je test vzel prvi project_id v seznamu, kar je po drugih
      // testih pokazalo izmero drugega projekta)
      const groups = {};
      (S.data.measurements || []).filter((m) => m.project_id).forEach((m) => {
        (groups[m.project_id] = groups[m.project_id] || []).push(m);
      });
      let pid = null;
      for (const [k, list] of Object.entries(groups)) {
        const top = list.slice().sort((a, b) => b.id - a.id)[0];
        if (/Zajem s terena/i.test(top.title || '')) { pid = Number(k); break; }
      }
      out.pid = pid;
      const ctx = fieldContext(pid, 0);
      out.packMeasurement = ctx.measurement ? { id: ctx.measurement.id, title: ctx.measurement.title } : null;
      const svg = buildFieldPackSvg(ctx);
      const flat = svg.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      out.pack = { len: svg.length, m425: /4,25 m/.test(flat), m1018: /10,7 m|10,18 m/.test(flat) };
      return out;
    });

    const legacy = r.ctx.find((x) => /Hočevar \(foto/.test(x.title));
    const zajem = r.ctx.find((x) => /Zajem s terena/.test(x.title));
    assert(legacy && zajem, 'demo ima obe izmeri: ' + JSON.stringify(r.ctx));
    assert.equal(legacy.L, 408, 'stara izmera skozi measureContext = 4,08 m: ' + JSON.stringify(legacy));
    assert.equal(legacy.posts, 5, 'stara izmera = 5 stebrov: ' + legacy.posts);
    assert.equal(legacy.legacyFix, true, 'popravek stare osnove je označen');
    assert.equal(zajem.L, 425, 'zajem s terena = 4,25 m: ' + JSON.stringify(zajem));
    assert.equal(zajem.posts, 5, 'zajem s terena = 5 stebrov: ' + zajem.posts);

    assert(r.picker.some((t) => /425 × 110 cm/.test(t)), 'izbira v Delavnici ponudi 425 × 110 cm: ' + JSON.stringify(r.picker));
    assert(r.picker.some((t) => /408 × 100 cm/.test(t)), 'izbira v Delavnici ponudi 408 × 100 cm: ' + JSON.stringify(r.picker));
    // v3.57.1: izmere brez orisa (brez geometrije) dodajo tudi drugi testi, zato
    // strogo preverjamo izmere iz dema, po celotnem seznamu pa staro osnovo 10,18 m.
    const demoRows = r.picker.filter((t) => /Hočevar|Zajem|balkon/.test(t));
    assert(demoRows.length >= 2, 'v izbiri sta obe demovi izmeri: ' + JSON.stringify(r.picker));
    assert(demoRows.every((t) => !/brez orisa|1018|10,18/.test(t)), 'demovi izmeri nista več »brez orisa«: ' + JSON.stringify(demoRows));
    assert(!r.picker.some((t) => /1018|10,18/.test(t)), 'nobena izmera ne kaže stare osnove 10,18 m: ' + JSON.stringify(r.picker));

    assert(r.pid, 'v demu obstaja projekt, katerega najnovejša izmera je zajem s terena');
    assert(r.packMeasurement && /Zajem s terena/i.test(r.packMeasurement.title || ''), 'terenski paket ima izmero zajema: ' + JSON.stringify(r.packMeasurement));
    assert(r.pack.m425, 'terenski paket izpiše 4,25 m: ' + JSON.stringify(r.pack));
    assert(!r.pack.m1018, 'terenski paket ne izpiše podvojenega obsega: ' + JSON.stringify(r.pack));

    console.log(`  measureContext: ${legacy.L / 100} m · ${legacy.posts} stebrov (baza: ${legacy.storedBasis}) · ${zajem.L / 100} m · ${zajem.posts} stebrov`);
    console.log(`  izbira v Delavnici: ${r.picker.join(' || ')}`);
    console.log(`  terenski paket: ${r.pack.len} znakov · 4,25 m ✔ · brez 10,7 m ✔`);
    console.log('✅ v3.57: izbira v Delavnici in terenski paket merita z isto mero kot list.');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error('❌ v3.57:', e.message);
  process.exit(1);
});
