// v3.70: obešala gredo v naročilnico dobavitelju (kupljen kos, paket 50).
//
// Prej so bila obešala samo v kosovnici in na papirju: naročilnica jih je sicer
// naštela, a brez pravega SKU (»OB-BAR«), brez dobavitelja, zaloge in cene, zato
// jih ni bilo mogoče naročiti. Zdaj imajo svoj material OB-PAK (paket 50 kosov †,
// enota materiala je paket — zaloga in naročanje se štejeta v istih enotah)
// in v ponudbi se ne podvojijo — cena ostaja v postavki »Nosilci in obešala (m²)«.
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const L = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 120 }, { x: 250, y: 120 }, { x: 250, y: 250 }, { x: 0, y: 250 }];
const P = (extra) => Object.assign({ system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40,
  post_size: 30, board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, title: 'v370' }, extra || {});

(async () => {
  const token = (await (await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'rok@roksal.si', password: 'demo123' }),
  })).json()).token;
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
  const dids = [];
  const browser = await chromium.launch();
  try {
    // ── 1. material za obešala obstaja (migracija) ────────────────────
    const mats = await (await fetch(BASE + '/api/materials', { headers: H })).json();
    const ob = (mats.items || mats).find((m) => m.sku === 'OB-PAK');
    assert(ob, 'material OB-PAK obstaja');
    // zaloga, naročanje in prevzem morajo biti v isti enoti, sicer se kos in paket seštejeta
    assert.equal(ob.unit, 'paket', 'enota materiala je paket (50 kosov): ' + ob.unit);
    assert.equal(Number(ob.cost), 210, 'nabavna cena paketa 50 kosov po 4,20 €: ' + ob.cost);
    assert(Number(ob.supplier_id) > 0, 'material ima dobavitelja: ' + ob.supplier_id);
    // test ne sme biti odvisen od tega, koliko so prejšnji testi prejeli na zalogo
    if (Number(ob.stock) !== 0) {
      const adj = await fetch(BASE + '/api/materials/' + ob.id + '/adjust', { method: 'POST', headers: H,
        body: JSON.stringify({ delta: -Number(ob.stock), request_key: 'v370zaloga' + Date.now().toString(36) + '000000' }) });
      assert.equal(adj.status, 200, 'zalogo obešal postavimo na 0: ' + adj.status);
    }

    const plan = await (await fetch(BASE + '/api/drawings', { method: 'POST', headers: H,
      body: JSON.stringify(Object.assign(P(), { project_id: 5, title: 'v370 načrt obešala', status: 'izdan', area_m2: 9.25, pad_pct: 2 })) })).json();
    dids.push(plan.id);

    // ── 2. naročilnica iz razrezne liste ponudi obešala kot paket ─────
    const page = await browser.newPage({ viewport: { width: 1500, height: 1100 } });
    await page.goto(BASE + '/');
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
    }
    await page.waitForSelector('#sidebar');
    await page.goto(BASE + '/#/orders');
    await page.waitForTimeout(2500);
    await page.click('#po-new');
    await page.waitForSelector('#po-dr', { timeout: 10000 });
    await page.selectOption('#po-dr', String(plan.id));
    await page.waitForTimeout(1200);

    const row = await page.evaluate(() => {
      const wrap = document.querySelector('#po-lines');
      if (!wrap) return null;
      const trs = Array.from(wrap.querySelectorAll('tbody tr'));
      const idx = trs.findIndex((tr) => /Obešalo/i.test(tr.textContent));
      if (idx < 0) return { found: false, text: wrap.textContent.replace(/\s+/g, ' ').slice(0, 400) };
      const tr = trs[idx];
      const qty = tr.querySelector('.po-qty');
      const price = tr.querySelector('.po-price');
      return { found: true, text: tr.textContent.replace(/\s+/g, ' ').trim(),
        qty: qty ? qty.value : '', price: price ? price.value : '' };
    });
    assert(row && row.found, 'naročilnica pozna obešala: ' + (row && row.text));
    assert(/Obešalo za napušč/.test(row.text), 'vrstica po imenu materiala: ' + row.text);
    assert(/OB/.test(row.text), 'koda OB je v vrstici: ' + row.text);
    assert(/\b1\b/.test(row.qty) && Number(row.qty) === 1, '45 kosov = 1 paket (50 kosov): ' + row.qty);
    assert(Math.abs(Number(row.price) - 210) < 0.001, 'cena paketa iz registra (50 × 4,20 € = 210,00 €): ' + row.price);
    assert(/paket/.test(row.text), 'enota je paket (količina 1): ' + row.text);
    assert(/45 kos/.test(row.text), 'potreba je izpisana tudi v kosih, enako kot v Delavnici: ' + row.text);

    // ── 3. brez podvajanja v ponudbi ─────────────────────────────────
    const money = await page.evaluate((L) => {
      const mk = (o) => wsCompute(Object.assign({ system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40,
        post_size: 30, board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, title: 't' }, o));
      const nap = mk({});
      const ter = mk({ system: 'terasa' });
      return {
        material: Math.round(nap.material), terMaterial: Math.round(ter.material),
        hangers: nap.hangers.qty, eurKos: nap.bars.obesalo.profile.eurKos,
        hangerCost: Math.round(nap.bars.obesalo.totalPieces * nap.bars.obesalo.profile.eurKos),
      };
    }, L);
    assert.equal(money.hangers, 45, 'model še vedno šteje 45 obešal: ' + money.hangers);
    assert.equal(money.eurKos, 0, 'v ponudbi obešalo nima svoje cene (0 €): ' + money.eurKos);
    assert.equal(money.hangerCost, 0, 'obešala ne podražijo materiala v ponudbi');
    assert.equal(money.material, money.terMaterial, 'enaka površina = enak material kot terasa: ' + money.material + ' / ' + money.terMaterial);

    // ── 4. specifikacija materiala za delavnico (tisk) ───────────────
    const spec = await page.evaluate((L) => {
      const d = { system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40, post_size: 30,
        board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, pad_pct: 2, title: 't', rev: 1 };
      const m = wsCompute(d);
      const ob = m.order.find((l) => /Obešalo/.test(l.name));
      return { ob, html: wsSpecHtml(d, m, {}).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') };
    }, L);
    assert(spec.ob, 'specifikacija pozna obešalo v naročilu');
    assert.equal(spec.ob.qty, 45, 'potreba 45 kosov: ' + spec.ob.qty);
    assert.equal(spec.ob.order, 50, 'naročilo 50 kosov (1 paket): ' + spec.ob.order);
    assert(/1 × 50 \(50 kos\)/.test(spec.ob.packText), 'pakiranje je zapisano: ' + spec.ob.packText);
    assert(spec.ob.assumed === true, 'pakiranje je označeno kot predpostavka (†)');
    assert(/Obešalo za napušč \(nastavljivo\) † 1 × 50 \(50 kos\) 45 50/.test(spec.html),
      'tisk pokaže potrebo 45 in naročilo 50: ' + (spec.html.match(/Obešalo[^SP]{0,70}/) || [''])[0]);

    console.log('  naročilnica: OB · Obešalo za napušč – nastavljivo (paket 50 kosov) · potreba 45 kos = 1 paket · 210,00 € (50 × 4,20 €)');
    console.log('  ponudba: obešalo 0 € (cena ostaja v postavki 22 €/m²) · material 1.188 € — brez podvajanja');
    console.log('✅ v3.70: obešala so naročljiva pri dobavitelju in se v ponudbi ne podvojijo.');
  } finally {
    await browser.close();
    for (const id of dids) await fetch(BASE + '/api/drawings/' + id, { method: 'DELETE', headers: H }).catch(() => {});
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
