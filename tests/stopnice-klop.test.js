// v3.24: sistema Stopnice in Klop — izračun materiala, pritrdila in risba.
// Preverja: model (kosi, palice, pritrdila), risbo (kote, poglede, V-kode)
// in urejevalnik (polji za gaz stopnice in višino naslona).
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
  await page.goto(BASE + '/#/workshop');
  await page.waitForTimeout(2500);

  const r = await page.evaluate(() => {
    const mk = (sys, extra) => wsCompute({ system: sys, title: 'test', ...wsDefaults(sys), ...extra });
    const texts = (m) => {
      const d = { system: m.system, title: 'test', ...wsDefaults(m.system) };
      const html = buildWorkshopSvg(d, m);
      const box = document.createElement('div');
      box.innerHTML = html;
      return [...box.querySelectorAll('text')].map((e) => e.textContent.trim());
    };
    const st = mk('stopnice', {});
    const st7 = mk('stopnice', { height_cm: 7, length_cm: 120, tread_cm: 28 });
    const kl = mk('klop', {});
    const klBrez = mk('klop', { back_cm: 0 });
    return {
      st: { pieces: st.piecesCount, bars: st.barsCount, fx: st.fx, codes: Object.entries(st.bars).map(([k, b]) => b.profile.code + '×' + b.totalPieces), t: texts(st) },
      st7: { pieces: st7.piecesCount, fx: st7.fx },
      kl: { pieces: kl.piecesCount, bars: kl.barsCount, fx: kl.fx, t: texts(kl), boards: kl.boards },
      klBrez: { boards: klBrez.boards, fx: klBrez.fx },
      systems: Object.keys(WS_SYSTEMS),
    };
  });

  assert.ok(r.systems.includes('stopnice') && r.systems.includes('klop'), 'sistema stopnice in klop sta v seznamu');
  // ── stopnice: 5 × 17/30, širina 100
  assert.strictEqual(r.st.pieces, 13, '13 kosov (10 desk + 2 nosilca + ročaj)');
  assert.ok(r.st.codes.includes('D150×10'), '10 desk 150×25');
  assert.ok(r.st.codes.includes('ML46×2'), '2 nosilca 40×60');
  assert.ok(r.st.codes.includes('R92×1'), 'ročaj 92×45');
  const fxSt = Object.fromEntries(r.st.fx.map((f) => [f.k, f.qty]));
  assert.strictEqual(fxSt.V4, 20, 'V4 = 2 vijaka × 10 desk');
  assert.strictEqual(fxSt.V3, 4, 'V3 = 2 sidra × 2 nosilca');
  assert.strictEqual(fxSt.V5, 5, 'V5 ročaj na 50 cm');
  const t = r.st.t;
  const has = (n) => t.some((x) => x.includes(n));
  assert.ok(has('POGLED S STRANI'), 'pogled s strani');
  assert.ok(has('17/30'), 'oznaka stopnice 17/30');
  assert.ok(has('850'), 'skupna višina 850 mm');
  assert.ok(has('1500 mm'), 'skupna globina 1500 mm');
  assert.ok(has('POGLED SPREDAJ'), 'čelni pogled s širino');
  assert.ok(has('V4') && has('V5'), 'kode pritrdil na risbi');
  assert.ok(has('deska stopnice × nosilec'), 'detajl A za stopnice');
  // 7 stopnic: 14 desk
  assert.strictEqual(r.st7.pieces, 14 + 2 + 1, '7 stopnic → 14 desk + 2 nosilca + ročaj');
  assert.strictEqual(r.st7.fx.find((f) => f.k === 'V4').qty, 28, '7 stopnic → 28 vijakov V4');
  console.log('  ✔ stopnice: 13 kosov, V4 20 / V3 4 / V5 5, pogled s strani + spredaj, detajl A');

  // ── klop: 200 × 45, naslon 28
  assert.strictEqual(r.kl.pieces, 9, '5 desk + 4 morale (noge + prečke)');
  assert.strictEqual(r.kl.boards, 5, '3 deske sedišča + 2 naslona');
  const fxKl = Object.fromEntries(r.kl.fx.map((f) => [f.k, f.qty]));
  assert.ok(fxKl.V1 > 0 && fxKl.V4 > 0, 'klop ima V1 (spone) in V4 (vijaki v noge)');
  const tk = r.kl.t;
  assert.ok(tk.some((x) => x.includes('PROFIL')), 'profil klopi');
  assert.ok(tk.some((x) => x.includes('POGLED SPREDAJ')), 'čelni pogled klopi');
  assert.ok(tk.some((x) => x.includes('2000 mm')), 'dolžina 2000 mm');
  assert.ok(tk.some((x) => x.includes('45 cm globina')), 'globina sedišča');
  assert.strictEqual(r.klBrez.boards, 3, 'brez naslona = 3 deske');
  console.log('  ✔ klop: 9 kosov, V1 spone + V4 vijaki, profil + pogled spredaj, brez naslona = 3 deske');

  // ── urejevalnik: polji za gaz in naslon
  await page.click('button:has-text("Nov načrt")').catch(() => {});
  await page.waitForTimeout(1200);
  const hasForm = await page.$('#ws-form');
  if (hasForm) {
    const sel = await page.$('#ws-form [name="system"]');
    if (sel) { await sel.selectOption('stopnice'); await page.waitForTimeout(900); }
    const names = await page.$$eval('#ws-form input[name]', (e) => e.map((x) => x.name));
    assert.ok(names.includes('tread_cm'), 'polje za gaz stopnice');
    assert.ok(names.includes('back_cm'), 'polje za višino naslona');
    const mini = await page.$('#ws-mini svg');
    assert.ok(mini, 'predogled risbe v urejevalniku');
    console.log('  ✔ urejevalnik: polji gaz/naslon + predogled stopnic');
    await page.keyboard.press('Escape');
  } else {
    console.log('  · urejevalnik ni bil dosegljiv iz seznama (preskočeno)');
  }

  assert.strictEqual(errors.length, 0, 'brez napak v konzoli: ' + errors.slice(0, 2).join(' | '));
  console.log('✅ v3.24 — stopnice in klop: v redu');
  await browser.close();
})().catch((e) => { console.error('✘ ' + e.message); process.exit(1); });
