// v3.42: Soll–Ist ure — ocenjeno (iz montažnih postavk ponudbe) proti zabeleženemu času.
// Preverja: izračun iz ponudbe (cena − nabavno) ÷ urna postavka, proračun ur, ko je
// v Nastavitvah prodajna cena ure pa »načrtovane« ure; naročilo brez montažne postavke
// dobi pošteno »ocena ni na voljo«; prikaz v Času in marži (karta, stolpec, razčlenitev).
const { chromium } = require('playwright');
const assert = require('assert');
const crypto = require('crypto');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

async function call(path, token, method = 'GET', body) {
  const r = await fetch(BASE + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
const tag = crypto.randomBytes(3).toString('hex').toUpperCase();
const created = { clients: [], projects: [], quotes: [], time_entries: [] };
let browser = null;

const MONT = 900;     // montaža 30 h × 30 €/m²... spodaj: 45 m² × 20 €/m² = 900 €
const AVG_RATE = 22;  // povprečje aktivnih urnih postavk v demu

(async () => {
  const token = (await call('/auth/login', null, 'POST', { email: 'rok@roksal.si', password: 'demo123' })).data.token;
  assert(token, 'prijava ni uspela');
  try {
    const client = (await call('/clients', token, 'POST', { name: 'TEST SollIst ' + tag })).data;
    created.clients.push(client.id);
    const project = (await call('/projects', token, 'POST', {
      client_id: client.id, title: 'Test Soll–Ist ' + tag, status: 'narocilo', budget: 0,
    })).data;
    created.projects.push(project.id);
    // ponudba: material (z nabavno ceno) + montaža 45 m² × 20 € = 900 €
    const quote = (await call('/quotes', token, 'POST', {
      project_id: project.id, client_id: client.id, number: 'SOL-2026-' + tag, status: 'sprejeto',
      items: [
        { desc: 'Deska WoodCore 150 – material (m²)', qty: 45, unit: 'm²', price: 98, cost: 56.84 },
        { desc: 'Montaža (m²)', qty: 45, unit: 'm²', price: 20, cost: 0 },
      ],
    })).data;
    created.quotes.push(quote.id);

    // zabeležene ure: 7,5 h (450 min) — ekipa z znano postavko
    const te = (await call('/time_entries', token, 'POST', {
      project_id: project.id, crew: 'Igor Lozar', started_at: '2026-11-28 07:00',
      ended_at: '2026-11-28 14:30', minutes: 450, note: 'Zaključni profil ob stopnicah je vzel več časa',
    })).data;
    created.time_entries.push(te.id);

    // ── drugo naročilo: brez montažne postavke ─────────────────────────────
    const project2 = (await call('/projects', token, 'POST', {
      client_id: client.id, title: 'Test brez montaže ' + tag, status: 'narocilo', budget: 0,
    })).data;
    created.projects.push(project2.id);
    const quote2 = (await call('/quotes', token, 'POST', {
      project_id: project2.id, client_id: client.id, number: 'SOLB-2026-' + tag, status: 'sprejeto',
      items: [{ desc: 'Samo material (m²)', qty: 10, unit: 'm²', price: 98, cost: 56.84 }],
    })).data;
    created.quotes.push(quote2.id);

    browser = await chromium.launch();
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 1100 } })).newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message)));
    await page.goto(BASE, { waitUntil: 'networkidle' });
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
      await page.waitForTimeout(1800);
    }
    await page.goto(BASE + '/#/margins', { waitUntil: 'networkidle' });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);

    // ── 1. proračun ur (brez nastavljene prodajne cene ure) ────────────────
    const rowOf = async (needle) => {
      const rows = await page.locator('.mg-table tbody tr').allInnerTexts();
      return (rows.find((r) => r.includes(needle)) || '').replace(/\n/g, ' | ');
    };
    const rowTxt = await rowOf('Soll–Ist');
    assert(rowTxt, 'vrstica testnega naročila je v tabeli');
    assert(/7,5 h od [\d,]+ h proračuna/.test(rowTxt), 'dejansko proti proračunu: ' + rowTxt);
    const estFromRow = Number((rowTxt.match(/od ([\d,]+) h proračuna/) || [])[1].replace(',', '.'));
    assert(estFromRow > 5 && estFromRow < 100, 'proračun ur je smiseln: ' + estFromRow);
    assert(new RegExp(Math.round((7.5 / estFromRow) * 100) + ' % porabljenega').test(rowTxt),
      'odstotek porabe proračuna: ' + rowTxt);
    const row2Txt = await rowOf('brez montaže');
    assert(/ocena ni na voljo/.test(row2Txt), 'brez montažne postavke piše, da ocene ni: ' + row2Txt);

    // karta s seštevkom
    const kpi = await page.locator('.mg-kpi-plan').innerText();
    assert(/h \/ /.test(kpi.replace(/\n/g, ' ')), 'karta ure ima proračun in res: ' + kpi.replace(/\n/g, ' '));
    assert(/z montažno postavko/.test(kpi), 'karta pove, na koliko naročilih temelji');

    // ── 2. razčlenitev posla: izračun, enote in razlog iz opomb ur ─────────
    await page.locator('.mg-table tbody tr', { hasText: 'Soll–Ist' }).first().click();
    await page.waitForTimeout(1200);
    const plan = (await page.locator('.mg-plan').first().innerText()).replace(/\n/g, ' | ');
    assert(/Proračun ur/.test(plan), 'razčlenitev pove, da gre za proračun: ' + plan);
    assert(/900,00\s*€ montaže/.test(plan), 'pove, iz katere vrednosti je izračun');
    assert(/Zaključni profil ob stopnicah/.test(plan), 'razlog pri urah pride iz opomb, ne iz vedeževanja');
    const rateTxt = (plan.match(/÷ ([\d.,]+)\s*€\/h/) || [])[1];
    assert(rateTxt, 'pove, po kateri urni postavki: ' + plan);
    const rate = Number(rateTxt.replace('.', '').replace(',', '.'));
    // 900 € ÷ urna postavka ekipe = proračun ur (enote se morajo ujemati z »Delom«)
    assert(Math.abs(900 / rate - estFromRow) < 0.2,
      `proračun ${estFromRow} h se ujema z 900 € ÷ ${rate} €/h = ${(900 / rate).toFixed(1)} h`);
    await page.locator('.modal button[data-close]').first().click();
    await page.waitForTimeout(400);

    // ── 3. z vpisano prodajno ceno ure postanejo to načrtovane ure ─────────
    await call('/settings', token, 'PUT', { values: { 'money.labor_rate_eur': '45' } });
    await page.goto(BASE + '/#/margins', { waitUntil: 'networkidle' });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);
    const row3 = (await page.locator('.mg-table tbody tr', { hasText: 'Soll–Ist' }).first().innerText()).replace(/\n/g, ' | ');
    // 900 € ÷ 45 €/h = 20 h načrtovanih; 7,5 h = −62 %
    assert(/7,5 h od 20,0 h/.test(row3), 's prodajno ceno ure so to načrtovane ure: ' + row3);
    // minus je pravi znak (−), ne vezaj — slovenska tipografija
    assert(/−62 %/.test(row3), 'razlika je izračunana z znakom minus: ' + row3);
    const kpi2 = await page.locator('.mg-kpi-plan').innerText();
    assert(/Ocena/.test(kpi2) || /ocena/i.test(kpi2), 'karta se preimenuje v oceno: ' + kpi2.replace(/\n/g, ' '));

    assert.deepEqual(errs, [], 'brez napak v konzoli: ' + errs.join(' | '));
    console.log('✅ v3.42: Soll–Ist ure (proračun iz ponudbe, dejansko iz zabeleženega časa, razlog iz opomb).');
  } finally {
    if (browser) await browser.close();
    await call('/settings', token, 'PUT', { values: { 'money.labor_rate_eur': '' } }).catch(() => {});
    for (const id of created.time_entries) await call('/time_entries/' + id, token, 'DELETE').catch(() => {});
    for (const id of created.quotes) await call('/quotes/' + id, token, 'DELETE').catch(() => {});
    for (const id of created.projects) await call('/projects/' + id, token, 'DELETE').catch(() => {});
    for (const id of created.clients) await call('/clients/' + id, token, 'DELETE').catch(() => {});
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
