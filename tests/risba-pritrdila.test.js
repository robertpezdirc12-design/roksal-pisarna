// v3.22: register profilov + sloj pritrdil (V1 … V7) na delavniški risbi.
// Preverja: (1) register se ujema s programom roksal.com, (2) vsako pritrdilo
// ima kodo, opis, mesto, razmak in sveder, (3) količine v tabeli se ujemajo
// z razrezno listo, (4) risba ima simbole, tabelo in detajl.
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 1100 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(BASE);
  await page.fill('#email', 'rok@roksal.si');
  await page.fill('#password', 'demo123');
  await page.click('#login-btn');
  await page.waitForTimeout(2500);

  // ── 1) register profilov in pravila pritrditve (v kontekstu strani)
  await page.goto(BASE + '/#/workshop');
  await page.waitForTimeout(2000);
  const reg = await page.evaluate(() => ({
    p: Object.fromEntries(Object.entries(WS_P).map(([k, v]) => [k, { code: v.code, name: v.name, stock: v.stock || null }])),
    fx: Object.fromEntries(Object.entries(WS_FXL).map(([k, v]) => [k, { code: v.code, label: v.label, where: v.where, step: v.step, drill: v.drill, sym: v.sym }])),
  }));

  // register: prave mere in dolžine palic
  assert.strictEqual(reg.p.deska140.name, 'Deska WoodCore 150×25', 'deska 150×25 (ne 140)');
  assert.strictEqual(reg.p.deska140.stock, 4000, 'palica 4000 mm');
  assert.ok(reg.p.nosilec.name.includes('Podložna letev 40×30'), 'podložna letev 40×30');
  assert.strictEqual(reg.p.nosilec.stock, 2200, 'palica letve 2200 mm');
  assert.ok(reg.p.letva60.name.includes('Zaključna letev 45×55'), 'zaključna letev 45×55');
  assert.ok(reg.p.vijak60.name.includes('6,7×80'), 'turbo vijak za beton 6,7×80');
  ['romb67', 'polna128', 'polna100', 'polna57', 'kubo80', 'rocaj92', 'morala46'].forEach((k) => {
    assert.ok(reg.p[k], 'register vsebuje profil ' + k);
  });
  console.log('  ✔ register: deska 150×25/4000, letev 40×30/2200, 45×55, turbo 6,7×80 + 7 profilov ograj/fasad');

  // pravila: vsaka koda ima vse, kar monter potrebuje
  ['V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7'].forEach((k) => {
    const f = reg.fx[k];
    assert.ok(f, 'pravilo ' + k + ' obstaja');
    ['label', 'where', 'step', 'drill', 'sym'].forEach((fld) => {
      assert.ok(f[fld] && String(f[fld]).length > 2, 'pravilo ' + k + ' ima ' + fld);
    });
  });
  assert.strictEqual(reg.fx.V5.step, 'na 50 cm', 'ročaj: vijak na 50 cm');
  assert.ok(reg.fx.V4.step.includes('3 cm'), 'ograja: vijak 3 cm od roba');
  assert.strictEqual(reg.fx.V3.label, 'Turbo vijak 6,7×80', 'beton: turbo vijak');
  console.log('  ✔ pravila V1–V7: opis + mesto + razmak + sveder za vsako');

  // ── 2) risba: simboli, tabela, detajl, ujemanje količin
  const sheetBtn = await page.$('[data-sheet]');
  assert.ok(sheetBtn, 'gumb za risbo');
  await sheetBtn.click();
  await page.waitForTimeout(2500);
  const data = await page.evaluate(() => {
    const svg = document.querySelector('svg[aria-label^="Delavniška"]');
    if (!svg) return null;
    const texts = [...svg.querySelectorAll('text')].map((e) => e.textContent.trim());
    // vrstice tabele pritrdil: koda + št. kosov
    const rows = {};
    [...svg.querySelectorAll('text')].forEach((e) => {
      const t = e.textContent.trim();
      if (/^V\d$/.test(t)) {
        const sib = [...svg.querySelectorAll('text')].filter((x) => x !== e && Math.abs(+x.getAttribute('y') - +e.getAttribute('y')) < 1.5 && +x.getAttribute('x') > +e.getAttribute('x'));
        const q = sib.map((x) => x.textContent.trim()).find((x) => /^\d+$/.test(x));
        if (q) rows[t] = Math.max(rows[t] || 0, Number(q));
      }
    });
    return {
      texts, rows,
      circles: svg.querySelectorAll('circle').length,
      polys: svg.querySelectorAll('polygon').length,
      polys2: svg.querySelectorAll('polyline,path').length,
    };
  });
  assert.ok(data, 'risba se odpre');
  const has = (n) => data.texts.some((t) => t.includes(n));
  assert.ok(has('PRITRDILA — KJE IN KAKO'), 'tabela pritrdil je na listu');
  assert.ok(has('DETAJL A'), 'detajl A je na listu');
  assert.ok(has('na vsakem križišču'), 'tabela pove razmak spon');
  assert.ok(has('Turbo vijak 6,7×80'), 'tabela navaja turbo vijak');
  assert.ok(has('na 30 cm'), 'tabela navaja razmak zaključne letve');
  assert.ok(data.circles > 100, 'simboli spon na risbi (najdenih ' + data.circles + ' krogov)');
  assert.ok(data.polys > 10, 'simboli turbo vijakov (trikotniki)');

  // količine: V1 iz tabele = število spon v razrezni listi (brez rezerve 3 %)
  const pieces = await page.evaluate(() => {
    const t = document.body.innerText;
    const m = t.match(/Spona za desko[\s\S]{0,40}?(\d+)/);
    return m ? Number(m[1]) : null;
  });
  assert.ok(pieces, 'razrezna lista navaja spone');
  assert.ok(Math.abs(pieces - data.rows.V1) <= Math.ceil(pieces * 0.05) + 2,
    `V1 v tabeli (${data.rows.V1}) se ujema s sponami v razrezni listi (${pieces} ±5 %)`);
  console.log(`  ✔ risba: tabela + detajl A + simboli; V1 ${data.rows.V1} ≈ spone ${pieces}`);

  assert.strictEqual(errors.length, 0, 'brez napak v konzoli: ' + errors.slice(0, 2).join(' | '));
  console.log('✅ v3.22 — register profilov in sloj pritrdil: v redu');
  await browser.close();
})().catch((e) => { console.error('✘ ' + e.message); process.exit(1); });
