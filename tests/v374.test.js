// v3.74: odrezki s police so v pisarni privzeto vklopljeni in izračun pove, koliko
// palic se s tem prihrani.
//
// Prej so se odrezki uporabili le, če je bil na risbi/obrazcu nastavljen use_offcuts
// (na terenu potrditveno polje), v pisarni pa nikoli — zato je Delavnica za isti
// objekt kupila več palic, kot jih je v resnici treba, police pa nihče ni porabil.
const { chromium } = require('playwright');
const assert = require('assert');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const L = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 120 }, { x: 250, y: 120 }, { x: 250, y: 250 }, { x: 0, y: 250 }];
const D = { system: 'napusc', length_cm: 500, height_cm: 250, post_spacing: 40, post_size: 30,
  board_w: 150, board_gap: 5, board_dir: 'vzdolz', outline: L, pad_pct: 2, title: 'v374 police' };

(async () => {
  const login = await (await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'rok@roksal.si', password: 'demo123' }),
  })).json();
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + login.token };
  const made = [];
  const browser = await chromium.launch();
  try {
    // na polico damo dovolj dolge ostanke, da jih razrez zanesljivo porabi
    for (const [profile, code, len, qty] of [['deska140', 'D150-3000', 3000, 6], ['nosilec', 'P40-2200', 2200, 6]]) {
      const r = await (await fetch(BASE + '/api/offcuts', { method: 'POST', headers: H,
        body: JSON.stringify({ profile, code, len_mm: len, qty, location: 'test', note: 'v374' }) })).json();
      assert(r.id, 'odrezek ' + code + ' je na polici');
      made.push(r.id);
    }

    const page = await browser.newPage();
    await page.goto(BASE + '/');
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
    }
    await page.waitForSelector('#sidebar');

    const r = await page.evaluate(async (d) => {
      try { await loadResource('offcuts', true); } catch (e) { /* brez povezave */ }
      const off = wsCompute(Object.assign({}, d));                       // pisarna: privzeto
      const imp = wsOffcutImpact(d, off);
      const html = wsSpecHtml(Object.assign({}, d, { rev: 1 }), off, {});
      const bare = wsCompute(Object.assign({}, d, { use_offcuts: false }));
      const on = wsCompute(Object.assign({}, d, { use_offcuts: true }));
      const poolMm = WS_OFFCUT_POOL.reduce((s, x) => s + x.len * x.qty, 0);
      // izklop privzete uporabe — izračun se mora vrniti na kupljene palice
      const before = WS_OFFCUTS_DEFAULT;
      WS_OFFCUTS_DEFAULT = false;
      const noDefault = wsCompute(Object.assign({}, d));
      WS_OFFCUTS_DEFAULT = before;
      const text = html.replace(/<[^>]+>/g, ' ').replace(/[\s\u00a0]+/g, ' ');
      // pisarniški dokument, ki ga pisarna res natisne pred razrezom
      const csRow = Object.assign({}, d, { id: 990001, rev: 1, status: 'draft', project_title: 'v374' });
      const cut = wsCutSheetHtml(csRow, off, {});
      const cutText = String(cut).replace(/<[^>]+>/g, ' ').replace(/[\s\u00a0]+/g, ' ');
      return {
        defaultBars: Number(off.barsCount), offcutBars: Number(off.offcutBars), offcutMm: Number(off.offcutMm),
        deskaOff: Number(off.bars.deska140.offcutBars), nosilecOff: Number(off.bars.nosilec.offcutBars),
        bareBars: Number(bare.barsCount), explicitOnBars: Number(on.barsCount), noDefaultBars: Number(noDefault.barsCount),
        matDefault: off.material, matBare: bare.material,
        impact: imp, poolMm, text: text.slice(0, 60000), cutText: cutText.slice(0, 60000),
      };
    }, D);

    // ── 1. privzeto porabi polico in prihrani palice ───────────────────
    assert(r.offcutBars > 0, 'odrezki se uporabijo: ' + r.offcutBars);
    assert(r.offcutMm > 0, 'iz police porabljeno: ' + r.offcutMm + ' mm');
    assert(r.defaultBars < r.bareBars, 's police manj palic: ' + r.defaultBars + ' proti ' + r.bareBars);
    assert.strictEqual(r.explicitOnBars, r.defaultBars, 'eksplicitno »uporabi odrezke« da isto: ' + r.explicitOnBars);

    // ── 2. prihranek je izračunan, ne ugiban ───────────────────────────
    assert(r.impact, 'prihranek je izračunan');
    assert.strictEqual(r.impact.savedBars, r.bareBars - r.defaultBars, 'prihranjenih palic: ' + r.impact.savedBars);
    assert.strictEqual(r.impact.bareBars, r.bareBars, 'brez police: ' + r.impact.bareBars);
    assert.strictEqual(r.impact.bars, r.defaultBars, 's polico: ' + r.impact.bars);
    assert(/S police prihranjeno/.test(r.text), 'pregled izračuna pove prihranek');
    assert(r.text.includes(r.impact.savedBars + ' palic (' + r.bareBars + ' → ' + r.defaultBars + ')'),
      'zapis prihranka: ' + (r.text.match(/S police prihranjeno[^A-Z]{0,40}/) || [''])[0]);
    assert(/Iz police porabljeno/.test(r.text), 'pregled pove tudi, koliko je prišlo s police');

    // ── 2b. ista vrstica je tudi v listi razreza, ki jo pisarna natisne ─
    assert(/S police prihranjeno/.test(r.cutText), 'lista razreza pove prihranek');
    assert(r.cutText.includes(r.impact.savedBars + ' palic (' + r.bareBars + ' → ' + r.defaultBars + ')'),
      'zapis prihranka v listi razreza: ' + (r.cutText.match(/S police prihranjeno[^A-Z]{0,40}/) || [''])[0]);

    // ── 3. cena se zaradi tega ne spremeni (ostanki niso dvojno štetje) ─
    assert.strictEqual(r.matDefault, r.matBare, 'material ostane enak: ' + r.matDefault + ' vs ' + r.matBare);

    // ── 4. izklop je mogoč in se pozna ─────────────────────────────────
    assert.strictEqual(r.noDefaultBars, r.bareBars, 'z izklopljenim privzetkom se kupijo vse palice: ' + r.noDefaultBars);

    console.log('  pisarna privzeto: ' + r.defaultBars + ' palic (s police ' + r.offcutBars + ' odrezkov · ' +
      Math.round(r.offcutMm) + ' mm) · brez police ' + r.bareBars + ' → prihranjenih ' + r.impact.savedBars);
    console.log('  material nespremenjen: ' + r.matDefault + ' € (ostanki so zaloga, ne dvojno štetje) · izklop privzetka → ' + r.noDefaultBars + ' palic');
    console.log('✅ v3.74: Delavnica v pisarni privzeto porabi odrezke s police in pove, koliko palic prihrani.');
  } finally {
    await browser.close();
    for (const id of made) await fetch(BASE + '/api/offcuts/' + id, { method: 'DELETE', headers: H }).catch(() => {});
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
