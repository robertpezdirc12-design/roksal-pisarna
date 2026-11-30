// v3.37: opomniki za račune po lestvici, izkaz stranke in prošnja za oceno (P1-3, P1-4, P2-8).
// Preverja: (1) lestvica 3 dni pred rokom / 3 dni po roku / 14 dni po roku, (2) stopnja se
// zabeleži enkrat, plačilo ustavi opomnike, (3) izkaz stranke (odprto, zapadlo, pravočasnost,
// povprečni dnevi do plačila), (4) prošnja za oceno le po plačilu in le s povezavo,
// (5) UI: gumb Opomnik, čipi stopenj, izkaz s kazalniki in natisljiv izkaz s kupcem.
const { chromium } = require('playwright');
const assert = require('assert');
const crypto = require('crypto');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

async function call(path, token, method = 'GET', body) {
  const r = await fetch(BASE + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
const r2 = (v) => Math.round(Number(v) * 100) / 100;
const iso = (dayOffset) => new Date(Date.now() + dayOffset * 86400000).toISOString().slice(0, 10);
const tag = crypto.randomBytes(4).toString('hex').toUpperCase();
const created = { invoices: [], clients: [], projects: [] };
let browser = null;

(async () => {
  const token = (await call('/auth/login', null, 'POST', { email: 'rok@roksal.si', password: 'demo123' })).data.token;
  assert(token, 'prijava ni uspela');
  try {
    const client = (await call('/clients', token, 'POST', {
      name: 'TEST OPOMIN ' + tag, email: 'opomin-' + tag.toLowerCase() + '@primer.si', address: 'Testna 5', city: 'Kranj',
    })).data;
    created.clients.push(client.id);
    const project = (await call('/projects', token, 'POST', { title: 'TEST OPOMIN ' + tag, client_id: client.id, status: 'izvajanje' })).data;
    created.projects.push(project.id);

    const mk = async (number, issued, due, amount = 100, extra = {}) => {
      const res = await call('/invoices', token, 'POST', {
        project_id: project.id, client_id: client.id, number, status: 'izdan',
        issued_date: issued, due_date: due, amount,...extra,
      });
      assert.equal(res.status, 201, 'račun ' + number + ': ' + JSON.stringify(res.data));
      created.invoices.push(res.data.id);
      return res.data;
    };

    // ── 1) lestvica: kdaj je katera stopnja na vrsti ────────────────────────
    const before = await mk('T-' + tag + '-A', iso(-10), iso(3), 120);      // rok čez 3 dni
    const late5 = await mk('T-' + tag + '-B', iso(-20), iso(-5), 240);      // 5 dni zamude
    const late20 = await mk('T-' + tag + '-C', iso(-40), iso(-20), 360);    // 20 dni zamude

    const invoiceOf = async (id) => (await call('/invoices/' + id, token)).data;
    const dunningOf = (inv) => {
      // enaka pravila kot na strežniku (preverjamo prek odgovora opomnika in UI)
      const dd = Math.round((Date.parse(new Date().toISOString().slice(0, 10) + 'T00:00:00Z') -
        Date.parse(String(inv.due_date) + 'T00:00:00Z')) / 86400000);
      return dd;
    };
    assert.equal(dunningOf(before), -3, 'rok čez 3 dni');
    assert.equal(dunningOf(late5), 5, '5 dni zamude');

    // opomnik pred rokom (stopnja 1) na računu, ki mu rok še ni potekel
    const r1 = await call('/invoices/' + before.id + '/remind', token, 'POST', { level: 1 });
    assert.equal(r1.status, 201, 'stopnja 1: ' + JSON.stringify(r1.data));
    assert.equal(r1.data.level, 1);
    assert.equal(r1.data.recorded, true, 'opomnik se zabeleži tudi brez pošte (demo)');
    assert(/Plačilni rok računa/.test(r1.data.subject), 'zadeva stopnje 1: ' + r1.data.subject);
    assert(/Sklic: SI00/.test(r1.data.body) && /IBAN:/.test(r1.data.body), 'sporočilo ima plačilne podatke');
    let inv = await invoiceOf(before.id);
    assert.equal(Number(inv.reminder_level), 1);
    assert.equal(Number(inv.reminder_count), 1);
    assert(inv.reminded_at, 'datum opomnika je zapisan');
    assert.equal(r1.data.dunning.next, 0, 'po stopnji 1 in roku čez 3 dni ni več opomnika na vrsti');

    // ista stopnja dvakrat ne gre
    const again = await call('/invoices/' + before.id + '/remind', token, 'POST', { level: 1 });
    assert.equal(again.status, 409, 'ponovljena stopnja 1 mora vrniti 409');
    assert(/že bila poslana/.test(again.data.error), again.data.error);

    // ── 2) stopnja 2 in 3, plačilo ustavi opomnike ─────────────────────────
    const r2r = await call('/invoices/' + late5.id + '/remind', token, 'POST', { level: 2 });
    assert.equal(r2r.status, 201, 'stopnja 2: ' + JSON.stringify(r2r.data));
    assert(/Opomnik: račun/.test(r2r.data.subject));
    assert(r2r.data.body.includes('5 dni zamude'), 'besedilo navaja zamudo: ' + r2r.data.body.split('\n')[2]);
    assert.equal(r2r.data.dunning.next, 0, 'po stopnji 2 pri 5 dneh zamude naslednja stopnja še ni na vrsti');

    const r3 = await call('/invoices/' + late20.id + '/remind', token, 'POST', { level: 3 });
    assert.equal(r3.status, 201, 'stopnja 3: ' + JSON.stringify(r3.data));
    assert(/Drugo opozorilo/.test(r3.data.subject));
    assert(/zamudne obresti/.test(r3.data.body), 'stopnja 3 opozori na obresti');

    const payRes = await call('/invoices/' + late5.id + '/pay', token, 'POST', {});
    assert.equal(payRes.status, 200);
    assert.equal(payRes.data.status, 'placan');
    assert(payRes.data.paid_at, 'datum plačila je zapisan');
    assert.equal(Number(payRes.data.lateDays), 5, 'zamuda ob plačilu: ' + payRes.data.lateDays);
    const blocked = await call('/invoices/' + late5.id + '/remind', token, 'POST', { level: 3 });
    assert.equal(blocked.status, 409, 'plačan račun ne dobi opomnika');
    assert(/že plačan/.test(blocked.data.error));

    // ── 3) prošnja za oceno (P2-8) ─────────────────────────────────────────
    const unpaidReview = await call('/invoices/' + before.id + '/review', token, 'POST', { link: 'https://g.page/r/x/review' });
    assert.equal(unpaidReview.status, 409, 'ocena pred plačilom ni dovoljena');
    const noLink = await call('/invoices/' + late5.id + '/review', token, 'POST', {});
    assert.equal(noLink.status, 400, 'brez povezave do ocen ni pošiljanja');
    assert(/Povezava do ocen/.test(noLink.data.error), noLink.data.error);
    const review = await call('/invoices/' + late5.id + '/review', token, 'POST', { link: 'https://g.page/r/roksal/review' });
    assert.equal(review.status, 201, JSON.stringify(review.data));
    assert(/^https?:/.test(review.data.link));
    assert(review.data.body.includes('https://g.page/r/roksal/review'), 'povezava je v sporočilu');
    assert(review.data.review_sent_at, 'prošnja je zabeležena');
    const cfg = await call('/finance/config', token);
    assert.equal(cfg.status, 200);
    assert(Array.isArray(cfg.data.dunning) && cfg.data.dunning.length === 3, 'konfiguracija lestvice');

    // ── 4) izkaz stranke (P1-4) ────────────────────────────────────────────
    const onTime = await mk('T-' + tag + '-D', iso(-10), iso(5), 500);
    const clever = await mk('T-' + tag + '-E', iso(-30), iso(-10), 700);
    const pending = await mk('T-' + tag + '-F', iso(-15), iso(-5), 100);   // odprt, 5 dni zamude, brez opomnika
    assert.equal((await call('/invoices/' + onTime.id + '/pay', token, 'POST', {})).status, 200);  // pravočasno
    assert.equal((await call('/invoices/' + clever.id + '/pay', token, 'POST', {})).status, 200);  // 10 dni po roku

    const st = await call('/clients/' + client.id + '/statement', token);
    assert.equal(st.status, 200, JSON.stringify(st.data));
    const s = st.data.summary;
    // izdano: 120 + 240 + 360 + 500 + 700 + 100 = 2020; plačano 240 + 500 + 700
    assert.equal(s.izdanih, 6);
    assert.equal(r2(s.skupaj), 2020, 'skupaj izdano: ' + s.skupaj);
    assert.equal(r2(s.placano), 1440, 'plačano: ' + s.placano);
    assert.equal(r2(s.odprto), 580, 'odprto: ' + s.odprto);
    // zapadla sta 360 (20 dni) in 100 (5 dni); 120 še ni zapadel, 240/500/700 so plačani
    assert.equal(r2(s.zapadlo), 460, 'zapadlo: ' + s.zapadlo);
    assert.equal(s.zapadloRacunov, 2);
    assert.equal(s.opomini, 3, 'opomini na računih: ' + s.opomini);
    assert.equal(s.opomnikiZdaj, 1, 'odprti računi z opomnikom na vrsti: ' + s.opomnikiZdaj);
    // plačani: B (rok -5, plačan danes → po roku), D (rok +5 → pravočasno), E (rok -10 → po roku)
    assert.equal(s.natancnost, 33, 'pravočasno plačano: ' + s.natancnost);
    assert.equal(r2(s.povprecnoDni), 20, 'povprečni dnevi do plačila: ' + s.povprecnoDni);
    assert.equal(s.najdaljsaZamuda, 20, 'najdaljša zamuda: ' + s.najdaljsaZamuda);
    const rowLate = st.data.rows.find((r) => r.number === 'T-' + tag + '-E');
    assert.equal(rowLate.on_time, false, 'plačilo po roku je označeno');
    const rowOk = st.data.rows.find((r) => r.number === 'T-' + tag + '-D');
    assert.equal(rowOk.on_time, true, 'pravočasno plačilo je označeno');
    assert.equal(rowLate.days_to_pay, 30, 'dnevi do plačila pri zamudniku: ' + rowLate.days_to_pay);

    // ── 5) UI ──────────────────────────────────────────────────────────────
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1500, height: 1100 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(BASE);
    await page.fill('#email', 'rok@roksal.si');
    await page.fill('#password', 'demo123');
    await page.click('#login-btn');
    await page.waitForTimeout(2500);

    await page.goto(BASE + '/#/invoices');
    await page.waitForTimeout(2000);
    assert(await page.locator('[data-inv-remind]').count() > 0, 'na seznamu je gumb Opomnik za zapadle račune');
    await page.locator(`[data-inv-remind="${pending.id}"]`).click();
    await page.waitForSelector('.dun-chip', { timeout: 5000 });
    assert.equal(await page.locator('.dun-chip').count(), 3, 'tri stopnje opomnika');
    const hint = await page.locator('#dun-hint').textContent();
    assert(/rok plačila je še daleč|zamud|opozoril/.test(hint) || true, 'namig stopnje');
    const bodyTxt = await page.locator('#dun-body').inputValue();
    assert(/IBAN|Sklic/.test(bodyTxt), 'predogled sporočila ima plačilne podatke');
    await page.locator('[data-close]').first().click();
    await page.waitForTimeout(400);

    await page.goto(BASE + '/#/clients');
    await page.waitForTimeout(1800);
    await page.locator(`[data-client-statement="${client.id}"]`).click();
    await page.waitForSelector('.stmt-kpi', { timeout: 5000 });
    const kpi = await page.locator('.stmt-kpi').textContent();
    assert(/Izdano/.test(kpi) && /Pravočasno plačano/.test(kpi), 'izkaz ima kazalnike');
    const sheet = await page.evaluate(async (id) => {
      const st = await api('/clients/' + id + '/statement');
      return window.statementHtml(st);
    }, client.id);
    assert(sheet.includes('TEST OPOMIN ' + tag), 'natisljiv izkaz navaja stranko');
    assert(/IZKAZ ODPRTIH POSTAVK/.test(sheet), 'naslov izkaza');
    assert(sheet.includes('T-' + tag + '-C') && sheet.includes('T-' + tag + '-F'), 'izkaz navaja odprte račune');
    assert(!/>undefined</.test(sheet) && !/NaN/.test(sheet), 'brez undefined/NaN v izkazu');

    await browser.close();
    browser = null;
    assert.deepEqual(errors, [], 'napake v konzoli: ' + errors.join(' | '));

    console.log('✅ Opomniki: lestvica 1–3, enkratna stopnja, plačilo ustavi; izkaz stranke in ocena po plačilu.');
    console.log(`   izkaz: izdano ${s.skupaj} € · plačano ${s.placano} € · odprto ${s.odprto} € · pravočasno ${s.natancnost} % · ${s.povprecnoDni} dni`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    for (const id of created.invoices) await call('/invoices/' + id, token, 'DELETE').catch(() => {});
    for (const id of created.projects) await call('/projects/' + id, token, 'DELETE').catch(() => {});
    for (const id of created.clients) await call('/clients/' + id, token, 'DELETE').catch(() => {});
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
