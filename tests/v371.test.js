// v3.71: vsaka koda iz razrezne liste ima material, dobavitelja in ceno, pakiranja
// pa so enaka v Delavnici in v naročilnici.
//
// Prej je naročilnica za D150, P40, Z45, ML46, V39, V42, SV32, SV42, SV50, SV60,
// LK in KL padla na »koda-BAR« brez materiala: skupina »Brez dobavitelja«, zaloga
// »—« in cena 0,00 €. Delavnica je iste kode že pisala v naročilo materiala, zato
// sta se dokumenta razhajala (npr. V39: 234 kosov proti 300 kosov v delavnici).
const { chromium } = require('playwright');
const assert = require('assert');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const L = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 120 }, { x: 250, y: 120 }, { x: 250, y: 250 }, { x: 0, y: 250 }];

const CODE_SKU = {
  D150: 'D150-BAR', P40: 'P40-BAR', Z45: 'Z45-BAR', ML46: 'ML46-BAR', S68: 'S68-BAR',
  V50: 'V50-100', V39: 'V39-KOS', V42: 'V42-KOS', T67: 'T67-KOS',
  SV32: 'SV32-KOS', SV42: 'SV42-KOS', SV50: 'SV50-KOS', SV60: 'SV60-KOS',
  LK: 'LK-KOS', KL: 'KL-KOS', SP: 'SP-KOS', PK: 'PK-KOS', DS: 'DS-KOS', OB: 'OB-PAK',
};

const DRAWINGS = [
  ['napusc', { system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40, post_size: 30, board_w: 150,
    board_gap: 5, board_dir: 'vzdolz', outline: L, pad_pct: 2, title: 'v371 napušč', project_id: 5, area_m2: 9.25 }],
  ['terasa', { system: 'terasa', length_cm: 500, height_cm: 250, post_spacing: 40, post_size: 30, board_w: 150,
    board_gap: 5, board_dir: 'vzdolz', outline: L, title: 'v371 terasa', project_id: 2 }],
  ['ograja', { system: 'ograja', length_cm: 600, height_cm: 100, post_spacing: 200, post_size: 30, board_w: 150,
    board_gap: 5, board_dir: 'navpicno', title: 'v371 ograja', project_id: 1 }],
  ['fasada', { system: 'fasada', length_cm: 1200, height_cm: 300, post_spacing: 200, post_size: 30, board_w: 150,
    board_gap: 5, board_dir: 'navpicno', title: 'v371 fasada', project_id: 3 }],
];

const money = (v) => (Math.round(Number(v) * 100) / 100).toFixed(2).replace('.', ',');

(async () => {
  const login = await (await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'rok@roksal.si', password: 'demo123' }),
  })).json();
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + login.token };
  const dids = [];
  const browser = await chromium.launch();
  try {
    // ── 1. vsaka koda ima material z dobaviteljem in ceno ────────────────
    const mats = await (await fetch(BASE + '/api/materials', { headers: H })).json();
    const list = mats.items || mats;
    Object.keys(CODE_SKU).forEach((code) => {
      const sku = CODE_SKU[code];
      const mat = list.find((m) => m.sku === sku);
      assert(mat, 'koda ' + code + ' ima material ' + sku);
      assert(Number(mat.supplier_id) > 0, code + ' ima dobavitelja: ' + mat.supplier_id);
      assert(Number(mat.cost) > 0, code + ' ima nabavno ceno: ' + mat.cost);
      assert(Number(mat.price) > 0, code + ' ima prodajno ceno: ' + mat.price);
    });

    for (const [name, body] of DRAWINGS) {
      const d = await (await fetch(BASE + '/api/drawings', { method: 'POST', headers: H,
        body: JSON.stringify(Object.assign({ status: 'izdan' }, body)) })).json();
      assert(d.id, name + ': risba je ustvarjena');
      dids.push(d.id);
    }

    // zaloga drobnega materiala na 0 — test se ne sme naslanjati na prejšnje prevzeme
    for (const sku of ['OB-PAK', 'V39-KOS', 'SV32-KOS', 'SV42-KOS', 'SP-KOS', 'DS-KOS']) {
      const m = list.find((x) => x.sku === sku);
      if (Number(m.stock) !== 0) {
        const r = await fetch(BASE + '/api/materials/' + m.id + '/adjust', { method: 'POST', headers: H,
          body: JSON.stringify({ delta: -Number(m.stock), request_key: 'v371' + sku.replace(/[^A-Za-z0-9]/g, '') + Date.now().toString(36) }) });
        assert.equal(r.status, 200, 'zaloga ' + sku + ' na 0: ' + r.status);
      }
    }

    const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
    await page.goto(BASE + '/');
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
    }
    await page.waitForSelector('#sidebar');

    const openDraft = async (drawingId) => {
      // zapri morebitni prejšnji modal, sicer prekrije gumb »Nova naročilnica«
      await page.evaluate(() => { if (typeof closeModal === 'function') closeModal(); });
      await page.goto(BASE + '/#/orders');
      await page.waitForTimeout(2200);
      await page.click('#po-new');
      await page.waitForSelector('#po-dr', { timeout: 10000 });
      await page.selectOption('#po-dr', String(drawingId));
      await page.waitForTimeout(1200);
      return page.evaluate(() => {
        const wrap = document.querySelector('#po-lines');
        const groups = Array.from(wrap.querySelectorAll('.po-group'));
        const rows = Array.from(wrap.querySelectorAll('tbody tr')).map((tr) => {
          const td = Array.from(tr.querySelectorAll('td'));
          return {
            code: ((td[0].querySelector('.strong') || td[0]).textContent || '').trim(),
            text: tr.textContent.replace(/\s+/g, ' ').trim(),
            need: (td[1].textContent || '').replace(/\s+/g, ' ').trim(),
            stock: (td[2].textContent || '').replace(/\s+/g, ' ').trim(),
            qty: (tr.querySelector('.po-qty') || {}).value,
            pack: (tr.querySelector('.po-pack') || {}).textContent || '',
            price: (tr.querySelector('.po-price') || {}).value,
            sum: (td[6].textContent || '').replace(/\s+/g, ' ').trim(),
          };
        });
        return { rows, groups: groups.map((g) => g.querySelector('.po-group-head').textContent.replace(/\s+/g, ' ').trim()),
          grand: (document.querySelector('#po-grand') || {}).textContent || '' };
      });
    };

    // ── 2. napušč: vse vrstice imajo dobavitelja, ceno in vsoto ──────────
    const nap = await openDraft(dids[0]);
    assert(!nap.groups.some((g) => /Brez dobavitelja/.test(g)), 'ni skupine »Brez dobavitelja«: ' + nap.groups.join(' / '));
    const row = (code) => nap.rows.find((r) => r.code === code);
    ['D150', 'P40', 'OB', 'V39', 'SV32', 'SV42'].forEach((c) => assert(row(c), 'naročilnica pozna ' + c));
    nap.rows.forEach((r) => {
      assert(r.stock !== '—' || r.code === '', 'zaloga je znana pri ' + r.code + ': ' + JSON.stringify(r));
      if (Number(r.qty) > 0) assert(Number(r.price) > 0, 'cena je znana pri ' + r.code + ': ' + r.price);
    });

    assert.strictEqual(row('D150').qty, '24', 'deske: 24 palice: ' + row('D150').qty);
    assert.strictEqual(row('D150').price, '33.83', 'deska 4 m: ' + row('D150').price);
    assert.strictEqual(row('D150').sum, '811,92 €', 'deske skupaj: ' + row('D150').sum);
    assert.strictEqual(row('P40').qty, '19', 'podložna letev: ' + row('P40').qty);
    assert.strictEqual(row('P40').sum, '159,98 €', 'letve skupaj: ' + row('P40').sum);
    assert.strictEqual(row('OB').qty, '1', 'obešala: 1 paket: ' + row('OB').qty);
    assert(/1 × 50 \(50 kos\)/.test(row('OB').pack), 'obešala pakiranje: ' + row('OB').pack);
    assert.strictEqual(row('OB').sum, '210,00 €', 'obešala skupaj: ' + row('OB').sum);
    assert.strictEqual(row('V39').qty, '300', 'kniping vijaki: zaokroženo na 300 kosov: ' + row('V39').qty);
    assert(/1 × 200 \+ 1 × 100 \(300 kos\)/.test(row('V39').pack), 'pakiranje vijakov: ' + row('V39').pack);
    assert.strictEqual(row('V39').price, '0.15', 'cena vijaka: ' + row('V39').price);
    assert.strictEqual(row('V39').sum, '45,00 €', 'vijaki skupaj: ' + row('V39').sum);
    assert.strictEqual(row('SV32').sum, '5,92 €', 'sveder 3,2: ' + row('SV32').sum);
    assert.strictEqual(row('SV42').sum, '6,40 €', 'sveder 4,2: ' + row('SV42').sum);
    // deske 811,92 + letve 159,98 + obešala 210,00 + vijaki 45,00 + svedri 5,92 + 6,40
    // + spone 72,00 + distančniki 30,00 (zaloga je v testu postavljena na 0)
    assert.strictEqual(nap.grand.replace(/\s/g, ' '), '1341,22 €', 'skupaj po izbiri: ' + nap.grand);

    // ── 3. Delavnica in naročilnica se ujemata do kosa ──────────────────
    const ws = await page.evaluate((outline) => {
      const d = { system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40, post_size: 30, board_w: 150,
        board_gap: 5, board_dir: 'vzdolz', outline, pad_pct: 2, title: 't', rev: 1 };
      const m = wsCompute(d);
      return wsOrder(m, d).map((o) => ({ code: o.code, qty: o.qty, order: o.order, pack: o.packText }));
    }, L);
    const wsOf = (code) => ws.find((w) => w.code === code);
    ['OB', 'V39', 'SV32', 'SV42', 'SP', 'DS'].forEach((code) => {
      const w = wsOf(code);
      assert(w, 'Delavnica pozna ' + code);
      const poQty = code === 'OB' ? Number(row('OB').qty) * 50 : Number(row(code).qty);
      assert.strictEqual(poQty, Number(w.order), code + ': naročilnica ' + poQty + ' = delavnica ' + w.order);
    });

    // ── 4. noben sistem ne pade več na »-BAR« ───────────────────────────
    for (let i = 1; i < dids.length; i++) {
      const other = await openDraft(dids[i]);
      assert(!other.groups.some((g) => /Brez dobavitelja/.test(g)),
        DRAWINGS[i][0] + ': ni skupine »Brez dobavitelja«: ' + other.groups.join(' / '));
      other.rows.forEach((r) => assert(r.stock !== '', DRAWINGS[i][0] + ': zaloga pri ' + r.code));
      console.log('  ' + DRAWINGS[i][0] + ': ' + other.rows.length + ' vrstic · skupaj ' + other.grand);
    }

    console.log('  napušč: D150 24 × 33,83 € = 811,92 € · P40 19 × 8,42 € = 159,98 € · OB 1 paket = 210,00 € · V39 300 kos = 45,00 € · SV32 5,92 € · SV42 6,40 € · SP 300 kos = 72,00 € · DS 50 kos = 30,00 € · skupaj 1341,22 €');
    console.log('  ujemanje z Delavnico: OB 50 kos · V39 300 kos · SP 300 kos · DS 50 kos · svedri 4 + 4');
    console.log('✅ v3.71: vsaka koda iz razrezne liste ima material, dobavitelja in ceno; pakiranja so enaka v obeh dokumentih.');
  } finally {
    await browser.close();
    for (const id of dids) await fetch(BASE + '/api/drawings/' + id, { method: 'DELETE', headers: H }).catch(() => {});
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
