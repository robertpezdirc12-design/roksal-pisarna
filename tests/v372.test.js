// v3.72: naročilnica pokaže, koliko materiala je v ponudbi (kosovnica) in za
// koliko nabava nanese več ali manj.
//
// Zakaj: nabava kupuje cele palice in cele pakete, ponudba pa računa material po
// izmeri. Razlika je resnična, a doslej nevidna — kupec jo je videl šele na računu.
// Zdaj je pod skupnim zneskom: »Material v ponudbi: 1.188,14 € · nabava +153,08 €
// (+12,9 %) nad planom«, pri spremembi količine pa se sproti preračuna.
const { chromium } = require('playwright');
const assert = require('assert');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const L = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 120 }, { x: 250, y: 120 }, { x: 250, y: 250 }, { x: 0, y: 250 }];

(async () => {
  const login = await (await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'rok@roksal.si', password: 'demo123' }),
  })).json();
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + login.token };
  const dids = [];
  const browser = await chromium.launch();
  try {
    const mk = async (body) => {
      const d = await (await fetch(BASE + '/api/drawings', { method: 'POST', headers: H,
        body: JSON.stringify(Object.assign({ status: 'izdan' }, body)) })).json();
      assert(d.id, 'risba je ustvarjena');
      dids.push(d.id);
      return d;
    };
    const nap = await mk({ system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40, post_size: 30,
      board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, pad_pct: 2, title: 'v372 napušč', project_id: 5, area_m2: 9.25 });
    const ter = await mk({ system: 'terasa', length_cm: 400, height_cm: 300, post_spacing: 40, post_size: 30,
      board_w: 150, board_gap: 5, board_dir: 'vzdolz', title: 'v372 terasa', project_id: 2 });

    // zaloga drobnega materiala na 0 — test ne sme viseti na prejšnjih prevzemih
    const mats = (await (await fetch(BASE + '/api/materials', { headers: H })).json());
    for (const sku of ['OB-PAK', 'V39-KOS', 'SV32-KOS', 'SV42-KOS', 'SP-KOS', 'DS-KOS']) {
      const m = (mats.items || mats).find((x) => x.sku === sku);
      if (m && Number(m.stock) !== 0) {
        const r = await fetch(BASE + '/api/materials/' + m.id + '/adjust', { method: 'POST', headers: H,
          body: JSON.stringify({ delta: -Number(m.stock), request_key: 'v372' + sku.replace(/[^A-Za-z0-9]/g, '') + Date.now().toString(36) }) });
        assert.equal(r.status, 200, 'zaloga ' + sku + ' na 0: ' + r.status);
      }
    }

    const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(BASE + '/');
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
    }
    await page.waitForSelector('#sidebar');

    const openDraft = async (id) => {
      await page.evaluate(() => { if (typeof closeModal === 'function') closeModal(); });
      await page.goto(BASE + '/#/orders');
      await page.waitForTimeout(2200);
      await page.click('#po-new');
      await page.waitForSelector('#po-dr', { timeout: 10000 });
      await page.selectOption('#po-dr', String(id));
      await page.waitForTimeout(1300);
      return page.evaluate(() => ({
        plan: (document.querySelector('#po-plan') || {}).textContent.replace(/[\s\u00a0]+/g, ' ').trim(),
        planSum: (document.querySelector('#po-plan-sum') || {}).textContent.replace(/[\s\u00a0]+/g, ' ').trim(),
        grand: (document.querySelector('#po-grand') || {}).textContent.replace(/[\s\u00a0]+/g, ' ').trim(),
        count: (document.querySelector('#po-count') || {}).textContent,
      }));
    };

    // ── 1. napušč: plan iz kosovnice proti nabavi ──────────────────────
    const draft = await openDraft(nap.id);
    assert(/Material v ponudbi:/.test(draft.plan), 'plan je izpisan: ' + draft.plan);
    assert.strictEqual(draft.planSum, '1188,14 €', 'material v ponudbi (kosovnica): ' + draft.planSum);
    assert.strictEqual(draft.grand, '1341,22 €', 'nabava: ' + draft.grand);
    assert(/\+153,08 €/.test(draft.plan), 'razlika v evrih: ' + draft.plan);
    assert(/\+12,9 %/.test(draft.plan), 'razlika v odstotkih: ' + draft.plan);
    assert(/nad planom/.test(draft.plan), 'pove, da je nabava nad planom: ' + draft.plan);
    assert(/cele palice in pakiranja/.test(draft.plan), 'pove vzrok: ' + draft.plan);

    // plan se ujema s kosovnico iz Delavnice (isti vir kot v ponudbi)
    const ws = await page.evaluate((outline) => {
      const m = wsCompute({ system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40, post_size: 30,
        board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline, pad_pct: 2, title: 't', rev: 1 });
      return { material: Math.round(m.material * 100) / 100, total: Math.round(m.total * 100) / 100,
        eurKos: m.bars.obesalo.profile.eurKos };
    }, L);
    assert.strictEqual(ws.material, 1188.14, 'kosovnica material: ' + ws.material);
    assert.strictEqual(ws.total, 1465.64, "ponudba ostane 1 465,64 €: " + ws.total);
    assert.strictEqual(ws.eurKos, 0, 'obešala ostajajo v postavki m² (0 €/kos)');

    // ── 2. sprememba količine sproti preračuna razliko ─────────────────
    await page.$$eval('.po-qty', (els) => els.forEach((e) => { e.value = '0'; e.dispatchEvent(new Event('input', { bubbles: true })); }));
    await page.waitForTimeout(300);
    const zero = await page.evaluate(() => ({
      plan: (document.querySelector('#po-plan') || {}).textContent.replace(/[\s\u00a0]+/g, ' ').trim(),
      count: (document.querySelector('#po-count') || {}).textContent.replace(/[\s\u00a0]+/g, ' ').trim(),
    }));
    assert(/nič ni izbrano za naročilo/.test(zero.plan), 'brez količin ni primerjave: ' + zero.plan);
    assert(/vnesite vsaj eno količino/.test(zero.count), 'opozorilo o količini: ' + zero.count);

    // polovične cene → nabava pod planom
    await page.$$eval('.po-qty', (els) => els.forEach((e) => { e.value = '1'; e.dispatchEvent(new Event('input', { bubbles: true })); }));
    await page.$$eval('.po-price', (els) => els.forEach((e) => { e.value = String(Math.max(0, Number(e.value) / 2)); e.dispatchEvent(new Event('input', { bubbles: true })); }));
    await page.waitForTimeout(300);
    const half = await page.evaluate(() => (document.querySelector('#po-plan') || {}).textContent.replace(/[\s\u00a0]+/g, ' ').trim());
    assert(/pod planom/.test(half), 'polovične cene so pod planom: ' + half);

    // ── 3. druga risba ima svoj plan ───────────────────────────────────
    const t = await openDraft(ter.id);
    assert(/Material v ponudbi:/.test(t.plan), 'terasa ima svoj plan: ' + t.plan);
    assert(t.planSum !== draft.planSum, 'plan terase se razlikuje od napušča: ' + t.planSum + ' vs ' + draft.planSum);

    assert.deepStrictEqual(errors, [], 'brez napak v brskalniku: ' + errors.join(' | '));

    console.log('  napušč: material v ponudbi 1188,14 € · nabava 1341,22 € · +153,08 € (+12,9 %) nad planom');
    console.log('  terasa: svoj plan (' + t.planSum + ') · sprememba količine in cene preračuna razliko sproti');
    console.log('  ponudba nespremenjena: material 1188,14 € · skupaj 1465,64 € · obešala 0 €/kos (v postavki m²)');
    console.log('✅ v3.72: naročilnica pred naročilom pokaže nabavo proti materialu v ponudbi.');
  } finally {
    await browser.close();
    for (const id of dids) await fetch(BASE + '/api/drawings/' + id, { method: 'DELETE', headers: H }).catch(() => {});
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
