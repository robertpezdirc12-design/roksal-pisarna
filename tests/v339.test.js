// v3.39: UPN QR na računu/opominu, kontrolni seznam »Pripravljeno za izdelavo«,
// dopolnjen meritveni list za ograjo.
// Preverja: (1) UPN QR — 20 polj, kontrolna vsota, ISO-8859-2 bajti, dekodiranje v brskalniku,
// vezava na podatke podjetja iz nastavitev (ne na trdo zapisan IBAN),
// (2) pripravljenost: izjema brez razloga je zavrnjena, potrditev se shrani in zabeleži,
// sprememba geometrije/revizije jo razveljavi, izvozi za delavnico so do potrditve zaklenjeni,
// (3) meritveni list ima nove vrstice (način pritrditve, debeline slojev, okapnica, padec, vagres,
// fotografija vezana na mero) in kontrolo vsote odsekov.
const { chromium } = require('playwright');
const assert = require('assert');
const crypto = require('crypto');
const jsQR = require('jsqr');
const { PNG } = require('pngjs');
const path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

async function call(path, token, method = 'GET', body) {
  const r = await fetch(BASE + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
const tag = crypto.randomBytes(4).toString('hex').toUpperCase();
const created = { clients: [], projects: [], drawings: [] };
let browser = null;

(async () => {
  const token = (await call('/auth/login', null, 'POST', { email: 'rok@roksal.si', password: 'demo123' })).data.token;
  assert(token, 'prijava ni uspela');
  try {
    // ── 1. UPN QR ───────────────────────────────────────────────────────────
    const cfg = await call('/finance/config', token);
    assert.equal(cfg.status, 200, JSON.stringify(cfg));
    assert(cfg.data.company && cfg.data.company.iban, 'nastavitve podjetja vrnejo IBAN');
    assert(cfg.data.company.street && cfg.data.company.city, 'ulica in kraj sta ločena (polji 18/19)');
    assert.equal(cfg.data.company.purposeCode, 'GDSV', 'koda namena je v nastavitvah');

    browser = await chromium.launch();
    // 2× gostota: QR na računu je 26 mm, pri 1× premalo pik za dekodiranje posnetka
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2 })).newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message)));
    await page.goto(BASE, { waitUntil: 'networkidle' });
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
      await page.waitForTimeout(1800);
    }

    // UPN QR v brskalniku: polja, znesek v centih, kontrolna vsota, latin-2
    const upn = await page.evaluate(async () => {
      const inv = { number: 'RAČ-TEST-1', amount: 284.42, due_date: '2026-12-10' };
      const company = { name: 'Roksal d.o.o.', street: 'Ljubljanska cesta 24', city: '4000 Kranj',
        iban: 'SI52 2633 0001 2345 678', purposeCode: 'GDSV' };
      const client = { name: 'Šunrose 7 d.o.o.', address: 'Ribno 12, Bled' };
      const p = window.UPN.forInvoice(inv, company, client);
      const svg = window.UPN.qrSvg(p.text, 240);
      return { lines: p.text.split('\n'), fields: p.fields, bytes: Array.from(p.bytes), svg,
        problems: p.problems, validIban: window.UPN.ibanValid(company.iban),
        badIban: window.UPN.ibanValid('SI56 0000 0000 0000 000') };
    });
    assert.equal(upn.lines.length, 20, 'UPN QR ima 20 polj');
    assert.equal(upn.fields.length, 20, 'payload vrne vsa polja s kontrolno vsoto');
    assert.equal(upn.problems.length, 0, 'brez opozoril: ' + upn.problems.join(' '));
    assert.equal(upn.lines[0], 'UPNQR', 'vodilni slog');
    assert.equal(upn.lines[8], '00000028442', 'znesek je v centih, 11 cifer');
    assert.equal(upn.lines[11], 'GDSV', 'koda namena iz nastavitev');
    assert.equal(upn.lines[13], '10.12.2026', 'rok plačila v obliki DD.MM.LLLL');
    assert.equal(upn.lines[14].replace(/\s+/g, ''), 'SI52263300012345678', 'IBAN prejemnika iz nastavitev');
    assert.equal(upn.lines[16], 'Roksal d.o.o.', 'ime prejemnika');
    assert.equal(upn.lines[17], 'Ljubljanska cesta 24', 'ulica prejemnika (polje 18)');
    assert.equal(upn.lines[18], '4000 Kranj', 'kraj prejemnika (polje 19)');
    assert(/^\d{3}$/.test(upn.lines[19]), 'kontrolna vsota so 3 cifre');
    assert.equal(upn.validIban, true, 'preizkusni IBAN prestane mod 97');
    assert.equal(upn.badIban, false, 'stari IBAN iz kode ne bi prestal kontrole');
    // Š/Č v imenu kupca so v ISO-8859-2 enobajtni (0x8A = Š v latin-2), ne UTF-8
    assert(upn.bytes.indexOf(0xA9) > 0, 'Š je v ISO-8859-2 en bajt (0xA9), ne UTF-8 dvojni bajt');
    assert(upn.bytes.indexOf(0x8A) < 0, 'UTF-8 zapis Š (0x8A ...) se v kodi ne pojavi');
    assert(!upn.svg.includes('NaN'), 'QR se izriše brez napake');

    // UPN QR na NATISNJENEM računu: posnetek elementa → dekodiranje (kot bi ga videl telefon)
    await page.goto(BASE + '/#/invoices', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    const invRows = page.locator('tbody tr');
    let decoded = null;
    for (let i = 0; i < Math.min(await invRows.count(), 8) && !decoded; i++) {
      const pop = page.context().waitForEvent('page');
      await invRows.nth(i).locator('[data-invprint]').click();
      const w = await pop;
      await w.waitForLoadState('domcontentloaded');
      await w.waitForTimeout(600);
      if (await w.locator('.upn svg').count()) {
        const png = PNG.sync.read(await w.locator('.upn svg').first().screenshot());
        const res = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
        const papir = await w.evaluate(() => (document.body.innerText.match(/Skupaj z DDV\s*([\d.,]+)/) || [])[1] || '');
        if (res) {
          const f = new TextDecoder('iso-8859-2').decode(Buffer.from(res.binaryData)).split('\n');
          decoded = { polja: f.length, znesek: (Number(f[8]) / 100).toFixed(2).replace('.', ','), papir: papir.replace(/\s|€/g, '') };
        }
      }
      await w.close();
    }
    assert(decoded, 'QR na natisnjenem računu se dekodira');
    assert.equal(decoded.polja, 20, 'koda ima 20 polj');
    assert.equal(decoded.znesek, decoded.papir, 'znesek v kodi se ujema z zneskom na papirju');

    // opomin: natisnjen dokument ima UPN QR z istim zneskom in sklicem
    // Rok v semenu je zapisan fiksno (2026-11-19), zato stopnja opomina sčasoma
    // zdrsne iz »prvega opomina« v »drugo opozorilo« — test bi prenehal veljati
    // brez spremembe v aplikaciji. Zato termin nastavimo glede na današnji dan:
    // 5 dni čez rok + en že poslan opomin = stopnja 2 (»Prvi opomin«).
    const dbDun = require('better-sqlite3')(process.env.TEST_DB_PATH || path.join(process.cwd(), 'data', 'roksal.db'));
    const dueBefore = dbDun.prepare("select due_date, reminder_level from invoices where number='RAČ-2026-070'").get();
    const dueTest = new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10);
    if (dueBefore) dbDun.prepare("update invoices set due_date=?, reminder_level=1 where number='RAČ-2026-070'").run(dueTest);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(900);
    const invRow = page.locator('tbody tr', { hasText: 'RAČ-2026-070' }).first();
    if (await invRow.count()) {
      await invRow.locator('[data-inv-remind]').click();
      await page.waitForTimeout(900);
      assert(await page.locator('#dun-print').count(), 'opomnik ponuja tiskanje s QR');
      const pop2 = page.context().waitForEvent('page');
      await page.locator('#dun-print').click();
      const w2 = await pop2;
      await w2.waitForLoadState('domcontentloaded');
      await w2.waitForTimeout(700);
      const t2 = await w2.locator('body').innerText();
      assert(/OPOMNIK/.test(t2), 'dokument je opomin');
      assert(/ta opomin jih ne izračuna/.test(t2), 'opomin ne obračuna obresti sam');
      const png2 = PNG.sync.read(await w2.locator('.upn svg').first().screenshot());
      const r2 = jsQR(new Uint8ClampedArray(png2.data), png2.width, png2.height);
      assert(r2, 'QR na opominu se dekodira');
      const f2 = new TextDecoder('iso-8859-2').decode(Buffer.from(r2.binaryData)).split('\n');
      assert.equal(f2.length, 20, 'opomin ima 20 polj');
      assert(/^Opomin/.test(f2[12]), 'namen plačila pove, da gre za opomin');
      assert.equal(f2[15], 'SI002026070', 'sklic je enak kot na računu');
      const znesek2 = (Number(f2[8]) / 100).toFixed(2).replace('.', ',');
      assert(t2.indexOf(znesek2) >= 0, 'znesek v kodi je na dokumentu: ' + znesek2);
      await w2.close();
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
    }
    if (dueBefore) dbDun.prepare("update invoices set due_date=?, reminder_level=? where number='RAČ-2026-070'").run(dueBefore.due_date, dueBefore.reminder_level);
    dbDun.close();

    // ── 2. pripravljenost za izdelavo ───────────────────────────────────────
    const client = (await call('/clients', token, 'POST', {
      name: 'TEST PRIPRAVA ' + tag, email: 'priprava-' + tag.toLowerCase() + '@primer.si',
    })).data;
    created.clients.push(client.id);
    const project = (await call('/projects', token, 'POST', {
      client_id: client.id, title: 'TEST priprava ' + tag, status: 'izvajanje',
    })).data;
    created.projects.push(project.id);

    const drawing = (await call('/drawings', token, 'POST', {
      project_id: project.id, title: 'Test ograja ' + tag, system: 'ograja',
      length_cm: 1200, height_cm: 120, post_spacing: 130, post_size: 68,
      board_w: 140, board_gap: 8, board_dir: 'vzdolz', status: 'izdan',
      issued_at: '2026-11-28 09:00:00',
      segments: JSON.stringify([{ label: 'A', cm: 700 }, { label: 'B', cm: 500 }]),
    })).data;
    created.drawings.push(drawing.id);

    // izjema brez razloga je zavrnjena — seznam ni verodostojen brez razlage
    const noReason = await call('/drawings/' + drawing.id + '/ready', token, 'POST', { skips: { izmera: '' } });
    assert.equal(noReason.status, 400, JSON.stringify(noReason));
    assert(/razlog/.test(noReason.data.error), 'sporočilo zahteva razlog');
    const shortReason = await call('/drawings/' + drawing.id + '/ready', token, 'POST', { skips: { izmera: 'ne' } });
    assert.equal(shortReason.status, 400, 'prekratka razlaga ni razlog');
    const unknown = await call('/drawings/' + drawing.id + '/ready', token, 'POST', { skips: { naklep: 'poljubno' } });
    assert.equal(unknown.status, 400, 'neznana točka se zavrne');

    const ready = await call('/drawings/' + drawing.id + '/ready', token, 'POST', {
      skips: { izmera: 'merjeno na papirju, izmera ni v aplikaciji' },
    });
    assert.equal(ready.status, 201, JSON.stringify(ready));
    assert.equal(ready.data.ready.skips.izmera.indexOf('papirju') > 0, true);
    assert(ready.data.ready.at && ready.data.ready.by, 'zapisano je kdaj in kdo');
    let row = (await call('/drawings', token)).data.find((d) => d.id === drawing.id);
    assert(/izmera/.test(row.ready), 'potrditev je shranjena na načrtu');
    const dash = (await call('/dashboard', token)).data || {};
    const acts = Array.isArray(dash.activity) ? dash.activity : [];
    assert(acts.some((a) => /pripravljen za izdelavo/.test(a.text || '') && /Test ograja/.test(a.text || '')),
      'potrditev gre v dejavnost');

    // sprememba geometrije razveljavi potrditev (nova izdaja = nov seznam)
    const noReasonRev = await call('/drawings/' + drawing.id, token, 'PUT', { length_cm: 1250 });
    assert.equal(noReasonRev.status, 409, 'izdan načrt je zaklenjen brez nove revizije');
    const upd = await call('/drawings/' + drawing.id, token, 'PUT', {
      length_cm: 1250, rev: 2, rev_note: 'korekcija po ogledu',
    });
    assert.equal(upd.status, 200, JSON.stringify(upd));
    row = (await call('/drawings', token)).data.find((d) => d.id === drawing.id);
    assert.equal(row.ready || '', '', 'nova revizija izbriše potrditev');
    assert.equal(Number(row.rev), 2);

    // ── 3. meritveni list za ograjo ─────────────────────────────────────────
    const formText = await page.evaluate(() => JSON.stringify(formFields('ograja')));
    for (const needle of ['Način pritrditve', 'Vagres', 'Padec poda', 'Bočna montaža', 'Okapnica',
      'Fotografije detajlov', 'Katero mero potrjuje', 'Vsota odsekov']) {
      assert(formText.indexOf(needle) >= 0, 'meritveni list ima: ' + needle);
    }

    // ── 4. UI: zaklenjen izvoz razrezne liste ───────────────────────────────
    await page.goto(BASE + '/#/workshop', { waitUntil: 'networkidle' });
    await page.reload({ waitUntil: 'networkidle' });   // sprememba samo # ne osveži strani
    await page.waitForTimeout(1800);
    const card = page.locator('.measure-card', { hasText: 'Test ograja ' + tag }).first();
    assert.equal(await card.count(), 1, 'testni načrt je v delavnici');
    await card.locator('[data-sheet]').first().click();
    await page.waitForTimeout(1200);
    assert(await page.locator('#ws-ready').count(), 'gumb za kontrolni seznam je v predogledu');

    // izvoz je zaklenjen → odpre se kontrolni seznam
    await page.locator('#ws-cut').click();
    await page.waitForTimeout(800);
    assert(await page.locator('#ws-ready-save').count(), 'zaklep odpre kontrolni seznam');
    const rows = await page.locator('tr[data-rk]').count();
    assert.equal(rows, 7, 'seznam ima 7 točk');
    const modalText = await page.locator('.modal, .modal-body').first().innerText();
    assert(/Vsota odsekov/.test(modalText), 'točka o odsekih je na seznamu');

    // brez razlage ni mogoče potrditi
    await page.locator('#ws-ready-save').click();
    await page.waitForTimeout(600);
    assert(await page.locator('#ws-ready-save').count(), 'brez razlogov seznam ostane odprt');
    for (const inp of await page.locator('[data-rk-input]').all()) {
      if (!(await inp.inputValue())) await inp.fill('izmera in revizija sta na papirju');
    }
    await page.locator('#ws-ready-save').click();
    await page.waitForTimeout(1400);
    row = (await call('/drawings', token)).data.find((d) => d.id === drawing.id);
    assert(/izmera/.test(row.ready || ''), 'potrditev iz UI se shrani na strežnik');

    // po potrditvi izvoz odpre okno z listo razreza (ne več seznama)
    await page.goto(BASE + '/#/workshop', { waitUntil: 'networkidle' });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(1800);
    const card2 = page.locator('.measure-card', { hasText: 'Test ograja ' + tag }).first();
    await card2.locator('[data-sheet]').first().click();
    await page.waitForTimeout(1200);
    const sheetText = await page.locator('.modal, .modal-body').first().innerText();
    assert(/za izdelavo/.test(sheetText), 'predogled pokaže stanje pripravljenosti');
    const [popup] = await Promise.all([
      page.context().waitForEvent('page', { timeout: 8000 }).catch(() => null),
      page.locator('#ws-cut').click(),
    ]);
    if (popup) {
      const body = await popup.locator('body').innerText().catch(() => '');
      assert(/razrez|Razrez/i.test(body), 'lista razreza se izriše v novem oknu');
      await popup.close();
    }
    assert.equal(await page.locator('#ws-ready-save').count(), 0, 'po potrditvi se zaklep ne odpre več');

    assert.equal(errs.length, 0, 'brez napak v konzoli: ' + errs.join('; '));
    console.log('✅ v3.39: UPN QR (20 polj, latin-2), pripravljenost za izdelavo in dopolnjen meritveni list.');
  } finally {
    if (browser) await browser.close();
    for (const id of created.drawings) await call('/drawings/' + id, token, 'DELETE');
    for (const id of created.projects) await call('/projects/' + id, token, 'DELETE');
    for (const id of created.clients) await call('/clients/' + id, token, 'DELETE');
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
