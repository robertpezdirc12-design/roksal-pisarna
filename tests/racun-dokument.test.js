// v3.36: račun kot dokument — postavke, DDV po postavki, popust, avans (P1-1, P1-2, P2-1).
// Preverja: (1) avans = 30 % ponudbe z lastno osnovo in DDV, (2) končni račun odšteje
// plačan avans, (3) DDV po stopnjah se sešteje v pravo osnovo in znesek, (4) popust velja
// za cel dokument, (5) računa ni mogoče izdati iz nesprejete ponudbe, (6) UI: gumb »V račun«,
// urejevalnik postavk z živim seštevkom in natisljiv dokument z DDV po stopnjah.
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
const tag = crypto.randomBytes(4).toString('hex').toUpperCase();
const created = { invoices: [], quotes: [], projects: [], clients: [] };
let browser = null;

(async () => {
  const token = (await call('/auth/login', null, 'POST', { email: 'rok@roksal.si', password: 'demo123' })).data.token;
  assert(token, 'prijava ni uspela');
  try {

  const client = (await call('/clients', token, 'POST', { name: 'TEST RAČUN ' + tag, address: 'Testna 1', city: 'Kranj', tax_no: 'SI12345678' })).data;
  created.clients.push(client.id);
  const project = (await call('/projects', token, 'POST', { title: 'TEST RAČUN ' + tag, client_id: client.id, status: 'izvajanje' })).data;
  created.projects.push(project.id);

  // ponudba: dve postavki z različnima stopnjama DDV
  const items = [
    { desc: 'Deska WoodCore 140', qty: 20, unit: 'kos', price: 12.5, vat: 22 },
    { desc: 'Montaža terase', qty: 1, unit: 'ura', price: 100, vat: 9.5 },
  ];
  const quote = (await call('/quotes', token, 'POST', {
    project_id: project.id, client_id: client.id, number: 'Q-' + tag, status: 'sprejeto', items: JSON.stringify(items),
  })).data;
  created.quotes.push(quote.id);

  // pričakovani seštevki ponudbe: 250,00 + 100,00 = 350,00 osnove; DDV 55,00 + 9,50 = 64,50
  const qNet = 350;
  const qVat = r2(250 * 0.22 + 100 * 0.095);
  const qTotal = r2(qNet + qVat);
  assert.equal(qTotal, 414.5, 'izhodiščni seštevek ponudbe ' + qTotal);

  // ── 1) avansni račun 30 % ─────────────────────────────────────────────────
  const adv = await call('/quotes/' + quote.id + '/invoice', token, 'POST', { kind: 'avans', advance_pct: 30, due_days: 7 });
  assert.equal(adv.status, 201, 'avans ni ustvarjen: ' + JSON.stringify(adv.data));
  created.invoices.push(adv.data.id);
  assert.equal(adv.data.kind, 'avans');
  assert.equal(r2(adv.data.amount), r2(qTotal * 0.3), 'avans naj bo 30 % skupnega zneska, je ' + adv.data.amount);
  assert.equal(r2(Number(adv.data.base) + Number(adv.data.vat_amount)), r2(adv.data.amount), 'osnova + DDV = znesek (avans)');
  assert(Number(adv.data.base) < Number(adv.data.amount), 'avans ima vračunan DDV');
  assert(/^RAČ-\d{4}-\d{3,}$/.test(adv.data.number), 'številka računa: ' + adv.data.number);
  const advItems = JSON.parse(adv.data.items);
  assert.equal(advItems.length, 1, 'avans ima eno postavko');
  assert(/Avans 30 %/.test(advItems[0].desc), 'opis avansa navaja odstotek');

  // plačilo avansa
  assert.equal((await call('/invoices/' + adv.data.id + '/pay', token, 'POST', { method: 'nakazilo' })).status, 200);

  // ── 2) končni račun odšteje plačan avans ──────────────────────────────────
  const fin = await call('/quotes/' + quote.id + '/invoice', token, 'POST', { kind: 'racun', due_days: 14 });
  assert.equal(fin.status, 201, 'končni račun ni ustvarjen: ' + JSON.stringify(fin.data));
  created.invoices.push(fin.data.id);
  assert.equal(fin.data.kind, 'racun');
  assert.equal(Number(fin.data.advance_id), adv.data.id, 'povezava na avans');
  assert.equal(r2(fin.data.advance_amount), r2(adv.data.amount), 'odšteti avans = plačan avans');
  assert.equal(r2(fin.data.amount), r2(qTotal - adv.data.amount), 'za plačilo = ponudba − avans');
  assert.equal(r2(Number(fin.data.base) + Number(fin.data.vat_amount)), r2(fin.data.amount), 'osnova + DDV = znesek (končni)');
  assert(/Odštet avans/.test(fin.data.note), 'opomba navaja odšteti avans');
  assert.equal(JSON.parse(fin.data.items).length, 2, 'končni račun ima obe postavki ponudbe');

  // ── 3) DDV po stopnjah + popust (nov račun, brez avansa) ─────────────────
  const plain = await call('/invoices', token, 'POST', {
    project_id: project.id, client_id: client.id, number: 'RAČ-' + tag, status: 'izdan',
    issued_date: new Date().toISOString().slice(0, 10), due_date: new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10),
    items: JSON.stringify([
      { desc: 'Deska WoodCore 140', qty: 20, unit: 'kos', price: 10, vat: 22 },   // 200,00
      { desc: 'Montaža terase', qty: 2, unit: 'ura', price: 100, vat: 9.5 },      // 200,00
      { desc: 'Zastonj prevoz', qty: 1, unit: 'kos', price: 0, vat: 0 },
    ]),
    discount_pct: 10,
  });
  assert.equal(plain.status, 201, JSON.stringify(plain.data));
  created.invoices.push(plain.data.id);
  // osnova 400 − 10 % = 360,00; DDV 44,00 + 19,00 = 63,00 → 56,70; skupaj 416,70
  assert.equal(r2(plain.data.base), 360, 'osnova s popustom: ' + plain.data.base);
  assert.equal(r2(plain.data.vat_amount), 56.7, 'DDV s popustom: ' + plain.data.vat_amount);
  assert.equal(r2(plain.data.amount), 416.7, 'znesek s popustom: ' + plain.data.amount);
  assert.equal(r2(plain.data.discount_pct), 10);

  const noDisc = await call('/invoices/' + plain.data.id, token, 'PUT', { discount_pct: 0 });
  assert.equal(r2(noDisc.data.base), 400, 'osnova brez popusta: ' + noDisc.data.base);
  assert.equal(r2(noDisc.data.vat_amount), 63, 'DDV brez popusta: ' + noDisc.data.vat_amount);
  assert.equal(r2(noDisc.data.amount), 463, 'znesek brez popusta: ' + noDisc.data.amount);

  // pri končnem računu z avansom sprememba postavk ohrani odbitek avansa
  const finEdit = await call('/invoices/' + fin.data.id, token, 'PUT', { discount_pct: 0 });
  assert.equal(r2(finEdit.data.advance_amount), r2(adv.data.amount), 'avans ostane odštet po urejanju');
  assert.equal(r2(finEdit.data.amount), r2(qTotal - adv.data.amount), 'za plačilo po urejanju: ' + finEdit.data.amount);

  // ── 4) računa ni mogoče izdati iz nesprejete ponudbe ─────────────────────
  const draft = (await call('/quotes', token, 'POST', {
    project_id: project.id, client_id: client.id, number: 'Q-' + tag + '-2', status: 'poslano',
    items: JSON.stringify([{ desc: 'Test', qty: 1, unit: 'kos', price: 10, vat: 22 }]),
  })).data;
  created.quotes.push(draft.id);
  const denied = await call('/quotes/' + draft.id + '/invoice', token, 'POST', { kind: 'racun' });
  assert.equal(denied.status, 409, 'nesprejeta ponudba naj vrne 409');
  assert(/Sprejeto/.test(denied.data.error), 'sporočilo o statusu');

  // ── 5) UI: gumb »V račun«, urejevalnik z živim seštevkom, natisljiv dokument ──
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

  // inv.js se naloži in računa enako kot strežnik
  const clientTotals = await page.evaluate(() => window.invTotals([
    { desc: 'a', qty: 20, unit: 'kos', price: 10, vat: 22 },
    { desc: 'b', qty: 2, unit: 'ura', price: 100, vat: 9.5 },
  ], 10));
  assert.equal(clientTotals.base, 360, 'brskalnik: osnova s popustom');
  assert.equal(clientTotals.vat, 56.7, 'brskalnik: DDV s popustom');
  assert.equal(clientTotals.rates.length, 2, 'brskalnik: dve stopnji DDV');

  // gumb na sprejeti ponudbi
  await page.goto(BASE + '/#/quotes');
  await page.waitForTimeout(1800);
  await page.locator(`[data-invfrom="${quote.id}"]`).click();
  await page.waitForSelector('#iv-go', { timeout: 5000 });
  const modalTitle = await page.locator('.modal-title, .modal h3').first().textContent();
  assert(/Račun iz ponudbe/.test(modalTitle || ''), 'naslov modalnega okna: ' + modalTitle);
  const sumTxt = await page.locator('#iv-sum').textContent();
  assert(/ponudba skupaj/.test(sumTxt), 'povzetek ponudbe v modalnem oknu');
  await page.locator('#iv-kind').selectOption('avans');
  await page.waitForTimeout(200);
  const advTxt = await page.locator('#iv-sum').textContent();
  assert(/avans 30 %/.test(advTxt), 'izbor avansa pokaže 30 %: ' + advTxt);
  await page.locator('[data-close]').first().click();
  await page.waitForTimeout(400);

  // urejevalnik postavk računa z živim seštevkom
  await page.goto(BASE + '/#/invoices');
  await page.waitForTimeout(1800);
  await page.locator(`[data-invedit="${fin.data.id}"]`).click();
  await page.waitForSelector('#inv-sum', { timeout: 5000 });
  const before = await page.locator('#inv-sum').textContent();
  assert(/osnova/.test(before) && /DDV/.test(before), 'seštevek v urejevalniku: ' + before);
  await page.locator('.inv-row .inv-price').first().fill('30');
  await page.waitForTimeout(250);
  const after = await page.locator('#inv-sum').textContent();
  assert(before !== after, 'seštevek se ob spremembi cene posodobi');

  // natisljiv dokument ima DDV po stopnjah in odšteti avans
  const html = await page.evaluate((inv) => window.invSheetHtml(inv), finEdit.data);
  assert(html.includes('TEST RAČUN ' + tag), 'dokument navaja kupca');
  assert(/Vmesni seštevek/.test(html) === false, 'brez popusta ni vrstice popusta');
  assert(/DDV 22 %/.test(html) && /DDV 9,5 %/.test(html), 'dokument navaja obe stopnji DDV');
  assert(/Že plačan avans/.test(html), 'dokument navaja odšteti avans');
  assert(/ZA PLAČILO|Za plačilo/.test(html), 'dokument navaja znesek za plačilo');
  assert(!/"undefined"/.test(html) && !/>undefined</.test(html), 'brez undefined v dokumentu');

  await page.locator('[data-close]').first().click();
  await page.waitForTimeout(300);
  await browser.close();
  assert.deepEqual(errors, [], 'napake v konzoli: ' + errors.join(' | '));

  console.log('✅ Račun kot dokument: avans 30 %, odbitek avansa, DDV po stopnjah, popust, tisk.');
  console.log(`   primer: ponudba ${qTotal} € → avans ${adv.data.amount} € → za plačilo ${fin.data.amount} € (po urejanju ${finEdit.data.amount} €)`);
  } finally {
    // čiščenje vedno, tudi ob napaki — demo baza se ne sme napolniti s testi
    if (browser) await browser.close().catch(() => {});
    for (const id of created.invoices) await call('/invoices/' + id, token, 'DELETE').catch(() => {});
    for (const id of created.quotes) await call('/quotes/' + id, token, 'DELETE').catch(() => {});
    for (const id of created.projects) await call('/projects/' + id, token, 'DELETE').catch(() => {});
    for (const id of created.clients) await call('/clients/' + id, token, 'DELETE').catch(() => {});
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
