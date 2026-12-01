// v3.45 (F1): profili in palice iz kode v bazo.
//
// Kaj preverja in zakaj tako:
//  1. PRESLIKAVA: vsaka vrstica v bazi se UJEMA s konstanto v `workshop.js`
//     (primerjam prek `value()` iz `cad/workshop-node.js`, torej z istim virom,
//     iz katerega se slika riše). Dokler se ujemata, F1 ne spremeni nobene risbe.
//  2. SEJANJE je idempotentno — drugi tek ne doda in ne pobriše ničesar.
//  3. PRELIV: sprememba v bazi se v brskalniku pozna v `WS_P`/`WS_W` in s tem v
//     generatorju (terasa dobi več kosov desk, ko se palica skrajša).
//  4. CENE: sprememba €/m se pozna v `WS_P` (in s tem v izračunih).
//  5. PREVERJANJE: neveljavna vrednost → 400 s slovenskim sporočilom, neznan
//     ključ → 404, prazno telo → 400.
//  6. PRAVICE: monter profilov ne vidi in jih ne sme spreminjati (cene so denar).
const { chromium } = require('playwright');
const assert = require('assert');
const { execFileSync } = require('child_process');
const path = require('path');
const { load, value } = require('../cad/workshop-node');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const ROOT = path.join(__dirname, '..');

async function api(p, token, method = 'GET', body) {
  const r = await fetch(BASE + '/api' + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
const login = async (email) => (await api('/auth/login', null, 'POST', { email, password: 'demo123' })).data.token;

// polja v bazi → mesto v konstanti `workshop.js`
//   cene, dolžina palice in kg so na samem profilu (WS_P),
//   širina deske je v WS_W, pakiranje pa v WS_PACK (drobni) ali WS_BARPACK (palice)
const TEXT_FIELDS = [['code', 'code'], ['name', 'name']];
const NUM_FIELDS = [
  ['eur_m', (k, K) => K.P[k].eurM],
  ['eur_kos', (k, K) => K.P[k].eurKos],
  ['stock_len_mm', (k, K) => K.P[k].stock],
  ['kgm', (k, K) => K.P[k].kgm],
  ['w_mm', (k, K) => K.W[k]],
  ['pack', (k, K) => (K.PACK[k] ? K.PACK[k].pack : K.BARPACK[k])],
  ['pack_half', (k, K) => (K.PACK[k] ? K.PACK[k].half : undefined)],
];

(async () => {
  const rok = await login('rok@roksal.si');
  const nina = await login('nina@roksal.si');
  const igor = await login('igor@roksal.si');
  assert(rok && nina && igor, 'prijave demo uporabnikov ne delujejo');

  // konstante generatorja, prebrane iz istega vira, iz katerega se riše
  load();
  const konst = { P: value('WS_P'), W: value('WS_W'), PACK: value('WS_PACK'), BARPACK: value('WS_BARPACK') };

  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message)));

  let restore = [];
  try {
    // ── 1. preslikava baza == koda ───────────────────────────────────────────
    execFileSync('node', ['scripts/profiles-seed.js'], { cwd: ROOT, encoding: 'utf8' });
    const all = (await api('/profiles', rok));
    assert.equal(all.status, 200, 'GET /api/profiles vrne 200');
    const rows = all.data.items || all.data.profiles || all.data;
    assert(Array.isArray(rows) && rows.length >= 26, 'v bazi je vsaj 26 profilov: ' + (rows && rows.length));

    let ujem = 0;
    rows.forEach((r) => {
      const src = konst.P[r.key];
      assert(src, `profil ${r.key} mora obstajati v workshop.js`);
      TEXT_FIELDS.forEach(([db, js]) => {
        assert.equal(String(r[db] || ''), String(src[js] || ''), `${r.key}.${db}: baza „${r[db]}“ ≠ koda „${src[js]}“`);
      });
      NUM_FIELDS.forEach(([db, get]) => {
        const kod = get(r.key, konst);
        const a = r[db] === null || r[db] === undefined ? 0 : Number(r[db]);
        const b = kod === null || kod === undefined ? 0 : Number(kod);
        assert(!isNaN(a) && !isNaN(b), `${r.key}.${db}: številka (baza ${r[db]}, koda ${kod})`);
        assert(Math.abs(a - b) < 1e-9, `${r.key}.${db}: baza ${r[db]} ≠ koda ${kod}`);
      });
      ujem++;
    });
    console.log(`  preslikava: ${ujem} profilov baza == koda`);

    // ── 2. sejanje je idempotentno ──────────────────────────────────────────
    const out2 = execFileSync('node', ['scripts/profiles-seed.js'], { cwd: ROOT, encoding: 'utf8' }).trim();
    assert(/dodanih 0/.test(out2), 'drugo sejanje ne doda ničesar: ' + out2);
    const again = (await api('/profiles', rok)).data;
    const rows2 = again.items || again.profiles || again;
    assert.equal(rows2.length, rows.length, 'drugo sejanje ne spremeni števila profilov');
    console.log('  sejanje: ' + out2);

    // ── 3. preliv v brskalnik in generator ──────────────────────────────────
    const privzeto = rows.find((r) => r.key === 'deska140');
    restore.push({ key: 'deska140', body: { stock_len_mm: privzeto.stock_len_mm, eur_m: privzeto.eur_m } });

    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
      await page.waitForTimeout(1500);
    }
    await page.waitForFunction(() => typeof WS_P !== 'undefined' && typeof wsDeckModel === 'function', null, { timeout: 15000 });

    const stanje = () => page.evaluate(() => ({
      stock: WS_P.deska140.stock,
      eurM: WS_P.deska140.eurM,
      // 5 m terasa: število kosov desk je odvisno od dolžine palice
      // palic desk za 5 m teraso: krajša palica = več palic (in več rezov)
      palic: (function () {
        const m = wsDeckModel({ length_cm: 500, height_cm: 300, board_w: 150, board_gap: 5, post_spacing: 40 });
        return Object.values(m.bars || {}).reduce((a, b) => a + ((b.bars || []).length || 0), 0);
      })(),
    }));

    const prej = await stanje();
    assert.equal(prej.stock, privzeto.stock_len_mm, 'brskalnik prebere dolžino palice iz baze');

    const kratka = await api('/profiles/deska140', rok, 'PUT', { stock_len_mm: 2200, eur_m: 15.5 });
    assert.equal(kratka.status, 200, 'PUT veljavne vrednosti vrne 200');
    assert.deepEqual(kratka.data.changed.sort(), ['eur_m', 'stock_len_mm'], 'odgovor pove, kaj se je spremenilo');

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => typeof WS_P !== 'undefined' && typeof wsDeckModel === 'function', null, { timeout: 15000 });
    const potem = await stanje();
    assert.equal(potem.stock, 2200, 'skrajšana palica pride do brskalnika');
    assert.equal(potem.eurM, 15.5, 'nova cena pride do brskalnika');
    assert(potem.palic > prej.palic, `krajša palica razdeli teraso na več palic (${prej.palic} → ${potem.palic})`);
    console.log(`  preliv: palica ${prej.stock} → ${potem.stock} mm, palic desk ${prej.palic} → ${potem.palic}`);

    // ── 4. vrnitev na prvotno vrednost ──────────────────────────────────────
    const nazaj = await api('/profiles/deska140', rok, 'PUT', { stock_len_mm: privzeto.stock_len_mm, eur_m: privzeto.eur_m });
    assert.equal(nazaj.status, 200, 'vrnitev na prvotno vrednost deluje');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => typeof WS_P !== 'undefined' && typeof wsDeckModel === 'function', null, { timeout: 15000 });
    const koncno = await stanje();
    assert.deepEqual(koncno, prej, 'po vrnitvi je stanje enako prvotnemu');

    // ── 4b. neaktiven profil ostane v risbi, le označen je ──────────────────
    const off = await api('/profiles/klip', rok, 'PUT', { active: 0 });
    assert.equal(off.status, 200, 'profil se da označiti kot neaktiven');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => typeof WS_P !== 'undefined' && typeof wsDeckModel === 'function', null, { timeout: 15000 });
    const neakt = await page.evaluate(() => ({ obstaja: !!WS_P.klip, inactive: WS_P.klip.inactive, cena: WS_P.klip.eurKos }));
    assert(neakt.obstaja, 'neaktiven profil ostane v risbi (obstoječa dela se ne pokvarijo)');
    assert.equal(neakt.inactive, true, 'neaktiven profil je označen kot neaktiven');
    assert.equal(neakt.cena, 0.6, 'neaktiven profil obdrži ceno');
    await api('/profiles/klip', rok, 'PUT', { active: 1 });
    console.log('  neaktiven profil: ostane v risbi, označen');

    // ── 5. preverjanje vrednosti ────────────────────────────────────────────
    const prekratka = await api('/profiles/deska140', rok, 'PUT', { stock_len_mm: 50 });
    assert.equal(prekratka.status, 400, 'prekratka palica je zavrnjena');
    assert(/300/.test(JSON.stringify(prekratka.data)), 'sporočilo pove meje: ' + JSON.stringify(prekratka.data));

    const preozka = await api('/profiles/deska140', rok, 'PUT', { w_mm: 5 });
    assert.equal(preozka.status, 400, 'preozka deska je zavrnjena');

    const predraga = await api('/profiles/deska140', rok, 'PUT', { eur_m: 99999 });
    assert.equal(predraga.status, 400, 'nesmiselna cena je zavrnjena');

    const neznan = await api('/profiles/niTakega', rok, 'PUT', { stock_len_mm: 4000 });
    assert.equal(neznan.status, 404, 'neznan profil → 404');

    const prazno = await api('/profiles/deska140', rok, 'PUT', {});
    assert.equal(prazno.status, 400, 'prazno telo → 400');

    const nespremenjeno = (await api('/profiles', rok)).data;
    const rowAfter = (nespremenjeno.items || nespremenjeno.profiles || nespremenjeno).find((r) => r.key === 'deska140');
    assert.equal(rowAfter.stock_len_mm, privzeto.stock_len_mm, 'zavrnjene vrednosti ne spremenijo baze');
    console.log('  preverjanje: meje in napake delujejo');

    // ── 6. pravice ──────────────────────────────────────────────────────────
    const mGet = await api('/profiles', igor);
    assert.equal(mGet.status, 403, 'monter profilov (in cen) ne vidi');
    const mPut = await api('/profiles/deska140', igor, 'PUT', { stock_len_mm: 3000 });
    assert.equal(mPut.status, 403, 'monter profilov ne spreminja');
    const pGet = await api('/profiles', nina);
    assert.equal(pGet.status, 200, 'prodaja profile vidi');
    const pPut = await api('/profiles/deska140', nina, 'PUT', {});
    assert.equal(pPut.status, 400, 'prodaja sme pisati (prazno telo je le 400)');
    console.log('  pravice: monter 403, prodaja 200');

    assert.equal(errs.length, 0, 'v brskalniku ni napak: ' + errs.join(' | '));
    console.log('v345: vse preverjeno ✔');
  } finally {
    // preizkusi ne puščajo sprememb v demo bazi
    for (const r of restore) {
      try { await api('/profiles/' + r.key, rok, 'PUT', r.body); } catch (e) { /* baza nedosegljiva */ }
    }
    await browser.close();
    const po = await api('/profiles', rok).catch(() => null);
    const poRows = po && (po.data.items || po.data.profiles || po.data);
    if (Array.isArray(poRows)) {
      const d = poRows.find((r) => r.key === 'deska140');
      if (d && d.stock_len_mm !== 4000) console.log('  OPOZORILO: deska140 ni vrnjena na 4000 (' + d.stock_len_mm + ')');
    }
  }
})().catch((e) => { console.error('v345 FAIL:', e.message); process.exit(1); });
