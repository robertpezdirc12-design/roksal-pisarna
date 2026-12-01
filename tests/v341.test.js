// v3.41: en zaslon Nastavitve (podjetje in banka, številčenje, prag donosnosti)
// in prag donosnosti pri ponudbi — opozorilo, ne blokada.
// Preverja: bere/piše le kdo sme, IBAN se preveri (mod 97), sprememba gre v dejavnost,
// nova ponudba dobi novo predpono, majhna ponudba opozori, velika ne.
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

async function call(path, token, method = 'GET', body) {
  const r = await fetch(BASE + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
const login = async (email) => (await call('/auth/login', null, 'POST', { email, password: 'demo123' })).data.token;

const GOOD_IBAN = 'SI56 1910 0000 0123 438';
let browser = null;
let createdQuote = null;

// vse spremenjene ključe po testu vrnemo na prazno (= okolje/privzeto)
const CLEAR = ['company.iban', 'company.street', 'numbering.quote_prefix', 'numbering.pad',
  'numbering.yearly', 'money.min_order_eur', 'money.travel_cost_eur'];

(async () => {
  const rok = await login('rok@roksal.si');
  const nina = await login('nina@roksal.si');
  const igor = await login('igor@roksal.si');
  assert(rok && nina && igor, 'prijave niso uspele');
  const before = (await call('/settings', rok)).data;
  try {
    // ── 1. branje in pravice ────────────────────────────────────────────────
    assert.equal(before.values['company.iban'].length > 10, true, 'nastavitve vrnejo IBAN');
    assert.equal(before.meta.length >= 15, true, 'opisna polja so priložena (' + before.meta.length + ')');
    assert.equal((await call('/settings', igor)).status, 403, 'monter nastavitev ne bere');

    // ── 2. preverjanje vnosa ───────────────────────────────────────────────
    const badIban = await call('/settings', rok, 'PUT', { values: { 'company.iban': 'SI00 1111 2222 3333' } });
    assert.equal(badIban.status, 400, 'napačen IBAN je zavrnjen');
    assert(/mod 97/.test(badIban.data.error), 'razlog je povedan: ' + badIban.data.error);
    const badPrefix = await call('/settings', rok, 'PUT', { values: { 'numbering.quote_prefix': 'PON 20!' } });
    assert.equal(badPrefix.status, 400, 'predpona s presledkom in klicajem je zavrnjena');
    const badPad = await call('/settings', rok, 'PUT', { values: { 'numbering.pad': '9' } });
    assert.equal(badPad.status, 400, 'preveč cifer je zavrnjeno');
    assert.equal((await call('/settings', nina, 'PUT', { values: { 'company.street': 'X' } })).status, 403,
      'prodaja ne sme pisati v nastavitve');
    // neznane nastavitve ne izginejo tiho (stran in strežnik različnih različic)
    const unknownKey = await call('/settings', rok, 'PUT', { values: { 'money.neobstaja': '1' } });
    assert.equal(unknownKey.status, 400, 'neznana nastavitev je zavrnjena');
    assert(/ne pozna/.test(unknownKey.data.error), 'in pove, kaj storiti: ' + unknownKey.data.error);

    // ── 3. shranjevanje ────────────────────────────────────────────────────
    const put = await call('/settings', rok, 'PUT', {
      values: {
        'company.iban': GOOD_IBAN, 'company.street': 'Savska cesta 7',
        'numbering.quote_prefix': 'Q', 'numbering.pad': '4', 'numbering.yearly': '1',
        'money.min_order_eur': '350', 'money.travel_cost_eur': '60',
      },
    });
    assert.equal(put.status, 200, JSON.stringify(put.data));
    const changed = put.data.changed.map((c) => c.key);
    assert(changed.includes('company.iban') && changed.includes('money.min_order_eur'), 'spremembe so naštete: ' + changed.join(', '));

    const after = (await call('/settings', rok)).data;
    assert.equal(after.values['company.iban'], GOOD_IBAN, 'IBAN je shranjen');
    assert.equal(after.values['money.min_order_eur'], '350', 'prag je shranjen');
    assert.equal(after.sources['company.iban'], 'nastavitve', 'vir je »nastavitve«, ne okolje');
    assert(after.updated.at && after.updated.by, 'kdaj in kdo sta zabeležena');

    // vrednost, enaka privzeti, se ne zapiše v bazo — da okolje ostane veljavno
    await call('/settings', rok, 'PUT', { values: { 'company.name': 'Roksal d.o.o.' } });
    const same = (await call('/settings', rok)).data;
    assert.equal(same.values['company.name'], 'Roksal d.o.o.', 'vrednost je enaka privzeti');
    assert.equal(same.sources['company.name'], 'privzeto', 'enaka privzeti se ne shrani v bazo');

    // bankovni podatki gredo na dokumente (finance/config + IBAN ni več preizkusni)
    const fin = (await call('/finance/config', rok)).data;
    assert.equal(fin.company.street, 'Savska cesta 7', 'naslov podjetja se pozna na dokumentih');
    assert.equal(fin.company.iban, GOOD_IBAN, 'IBAN se pozna v kodi za plačilo');
    assert.equal(fin.ibanIsTest, false, 'pravi IBAN ni več označen kot preizkusni');

    // sprememba je v dejavnosti (dnevnik bere nadzorna plošča)
    const act = (await call('/dashboard', rok)).data.activity || [];
    assert(act.some((a) => /spremeni nastavitve/.test(a.text) && /IBAN/.test(a.text)),
      'sprememba nastavitev je zapisana v dejavnosti');

    // ── 4. UI ──────────────────────────────────────────────────────────────
    browser = await chromium.launch();
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1200 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message)));
    await page.goto(BASE, { waitUntil: 'networkidle' });
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
      await page.waitForTimeout(1800);
    }
    await page.goto(BASE + '/#/nastavitve', { waitUntil: 'networkidle' });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);
    assert.equal(await page.locator('[data-set]').count(), 15, 'zaslon ima vsa polja');
    assert.equal(await page.inputValue('[data-set="company.iban"]'), GOOD_IBAN, 'IBAN je v obrazcu');
    assert.equal(await page.inputValue('[data-set="money.min_order_eur"]'), '350', 'prag je v obrazcu');
    assert(/Podatki, ki gredo na vsak dokument/.test(await page.locator('.page-head').innerText()), 'stran se predstavi');
    const prevq = await page.locator('#set-prev-q').innerText();
    assert(/^Q-\d{4}-\d{4}$/.test(prevq), 'predogled številke upošteva predpono in 4 cifre: ' + prevq);

    // v3.42: številke, ki niso v obliki PON-2026-045, števca ne dvignejo
    const junkNum = await page.evaluate((prev) => {
      S.data.quotes = [{ id: 999001, number: 'TEST-PON-88425b023586' },
        { id: 999002, number: 'RACE-7cd215bfc0466b2a-4' }].concat(S.data.quotes || []);
      return nextNumber('quotes', 'PON') + '|' + prev;
    }, prevq);
    const [afterJunk, beforeJunk] = junkNum.split('|');
    assert.equal(afterJunk, beforeJunk, 'številke iz testov ne premaknejo številčenja (' + afterJunk + ')');

    // shranjevanje skozi UI (spremenimo telefonsko številko)
    await page.fill('[data-set="company.phone"]', '04 201 55 21');
    await page.click('#set-save');
    await page.waitForTimeout(1800);
    const saved = (await call('/settings', rok)).data;
    assert.equal(saved.values['company.phone'], '04 201 55 21', 'shranjevanje skozi UI deluje');
    // in vrnemo nazaj
    await call('/settings', rok, 'PUT', { values: { 'company.phone': '' } });

    // ── 5. nova ponudba dobi novo predpono ────────────────────────────────
    await page.goto(BASE + '/#/quotes', { waitUntil: 'networkidle' });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(1800);
    const openQuoteForm = async () => {
      const btn = page.locator('#add-quote, .page-head button.btn-primary').first();
      await btn.click();
      await page.waitForTimeout(900);
      return page.locator('.modal').first();
    };
    let modal = await openQuoteForm();
    const num = await page.inputValue('#f-number');
    assert(/^Q-\d{4}-\d{4}$/.test(num), 'predlagana številka ponudbe uporabi nastavitve: ' + num);

    // ── 6. prag donosnosti: 200 € opozori, 500 € ne ───────────────────────
    await page.locator('#add-item').click();
    await page.waitForTimeout(300);
    const row = page.locator('.item-row').last();
    await row.locator('[data-k="desc"]').fill('Testna postavka');
    await row.locator('[data-k="qty"]').fill('2');
    await row.locator('[data-k="price"]').fill('100');
    await row.locator('[data-k="qty"]').dispatchEvent('input');
    await page.waitForTimeout(500);
    let warn = await page.locator('#items-warn').innerText();
    assert(/Pod pragom 350,00\s*€/.test(warn), 'pod pragom opozori: ' + warn.slice(0, 60));
    assert(/60,00\s*€/.test(warn), 'opozorilo navede oceno priprave in poti');
    assert(/opozorilo, ne blokada/.test(warn), 'in pove, da ni blokada');

    await row.locator('[data-k="qty"]').fill('5');
    await row.locator('[data-k="qty"]').dispatchEvent('input');
    await page.waitForTimeout(500);
    warn = await page.locator('#items-warn').innerText();
    assert.equal(warn.trim(), '', 'nad pragom opozorila ni (500 €)');

    // ponudbo shranimo pod pragom in preverimo oznako na seznamu
    await row.locator('[data-k="qty"]').fill('2');
    await row.locator('[data-k="qty"]').dispatchEvent('input');
    await page.waitForTimeout(300);
    await page.click('#save-btn');
    await page.waitForTimeout(2000);
    const quotes = (await call('/quotes', rok)).data;
    createdQuote = quotes.find((q) => String(q.number).startsWith('Q-') && Number(q.total) === 200);
    assert(createdQuote, 'majhna ponudba je shranjena');
    await page.goto(BASE + '/#/quotes', { waitUntil: 'networkidle' });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(1800);
    const listTxt = await page.locator('.tbl, table').first().innerText();
    assert(/pod pragom 350,00\s*€/.test(listTxt), 'seznam ponudb označi ponudbo pod pragom');

    // ── 7. prodaja vidi zaslon, a brez gumba za shranjevanje ──────────────
    const p2 = await ctx.newPage();
    await p2.goto(BASE, { waitUntil: 'networkidle' });
    await p2.evaluate(() => localStorage.clear());
    await p2.goto(BASE + '/#/login', { waitUntil: 'networkidle' });
    await p2.reload({ waitUntil: 'networkidle' });
    await p2.waitForTimeout(800);
    if (await p2.locator('#email').count()) {
      await p2.fill('#email', 'nina@roksal.si');
      await p2.fill('#password', 'demo123');
      await p2.click('#login-btn');
      await p2.waitForTimeout(2000);
    }
    await p2.goto(BASE + '/#/nastavitve', { waitUntil: 'networkidle' });
    await p2.reload({ waitUntil: 'networkidle' });
    await p2.waitForTimeout(1800);
    const p2txt = await p2.locator('#view').innerText();
    assert(/Nastavitve/.test(p2txt), 'prodaja vidi nastavitve');
    assert.equal(await p2.locator('#set-save').count(), 0, 'prodaja ne more shranjevati');
    assert(/le administrator/.test(p2txt), 'in to tudi piše');

    assert.deepEqual(errs, [], 'brez napak v konzoli: ' + errs.join(' | '));
    console.log('✅ v3.41: nastavitve (podjetje, številčenje, prag) in opozorilo pod pragom donosnosti.');
  } finally {
    if (browser) await browser.close();
    if (createdQuote) await call('/quotes/' + createdQuote.id, rok, 'DELETE').catch(() => {});
    const clear = {};
    CLEAR.forEach((k) => { clear[k] = ''; });
    await call('/settings', rok, 'PUT', { values: clear }).catch(() => {});
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
