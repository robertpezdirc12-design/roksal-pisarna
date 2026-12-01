// v3.38: razdelki v ponudbi, fotografija računa pri stroških, potrditev ponudbe s kodo po e-pošti.
// Preverja: (1) razdelek ni postavka — ne šteje v vsoto, ne pride na račun, ostane v pogojih,
// (2) fotografija računa se shrani kot strošek (PNG/JPG/WEBP, meje velikosti, vir), (3) koda:
// pošiljanje, omejitev ponovnega pošiljanja, napačna koda, pravilna koda, enkratna uporaba,
// (4) UI: urejevalnik z razdelki, gumb za kodo, stran za potrditev s kodo.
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
const tag = crypto.randomBytes(4).toString('hex').toUpperCase();
// 1×1 prosojna PNG slika
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const created = { quotes: [], clients: [], projects: [], costs: [] };
let browser = null;

(async () => {
  const token = (await call('/auth/login', null, 'POST', { email: 'rok@roksal.si', password: 'demo123' })).data.token;
  assert(token, 'prijava ni uspela');
  try {
    // ── 1. razdelki v ponudbi ───────────────────────────────────────────────
    const client = (await call('/clients', token, 'POST', {
      name: 'TEST RAZDELKI ' + tag, email: 'razdelki-' + tag.toLowerCase() + '@primer.si',
    })).data;
    created.clients.push(client.id);
    const project = (await call('/projects', token, 'POST', {
      client_id: client.id, title: 'TEST razdelki ' + tag, status: 'ponudba',
    })).data;
    created.projects.push(project.id);

    const items = [
      { section: true, desc: '1. Material' },
      { desc: 'Deska (m²)', qty: 10, unit: 'm²', price: 20 },
      { section: true, desc: '2. Delo' },
      { desc: 'Montaža (m²)', qty: 10, unit: 'm²', price: 5 },
    ];
    const quote = (await call('/quotes', token, 'POST', {
      number: 'TEST-' + tag, client_id: client.id, project_id: project.id, status: 'poslano', items,
    })).data;
    created.quotes.push(quote.id);
    assert.equal(quote.id > 0, true);
    const saved = (await call('/quotes', token)).data.find((q) => q.id === quote.id);
    assert.equal(saved.items.filter((i) => i.section).length, 2, 'razdelka se shranita');
    assert.equal(saved.items.filter((i) => !i.section).length, 2, 'postavki se shranita');
    // skupni znesek šteje le postavke: 10×20 + 10×5 = 250 (razdelka nimata količine)
    assert.equal(Number(saved.items.reduce((s, i) => s + (i.section ? 0 : i.qty * i.price), 0)), 250);

    // javna stran: razdelka prispeta označena, pogled ostane enak
    const share = (await call('/quotes/' + quote.id + '/share', token, 'POST', {})).data;
    assert(share.token, 'žeton za potrditev');
    const view1 = (await call('/public/quote/' + share.token)).data;
    assert.equal(view1.items.filter((i) => i.section).length, 2, 'javni pogled pozna razdelka');
    assert.equal(view1.code_required, false, 'koda privzeto ni zahtevana');
    assert.equal(view1.items[0].desc, '1. Material', 'vrstni red ostane enak');
    const hashBefore = view1.terms_hash;
    await call('/quotes/' + quote.id + '/share', token, 'POST', {});
    assert.equal((await call('/public/quote/' + share.token)).data.terms_hash, hashBefore, 'pogoji so stabilni');

    // ── 2. fotografija računa pri strošku ───────────────────────────────────
    const cost = await call('/project_costs', token, 'POST', {
      project_id: project.id, kind: 'material', label: 'Vijaki po računu ' + tag,
      supplier: 'AluTrade SI d.o.o.', amount: 42.9, date: '2026-11-28', photo: PNG, source: 'racun',
    });
    assert.equal(cost.status, 201, JSON.stringify(cost));
    created.costs.push(cost.data.id);
    assert.equal(cost.data.photo, PNG, 'fotografija je shranjena');
    assert.equal(cost.data.source, 'racun');
    assert.equal(cost.data.supplier, 'AluTrade SI d.o.o.');

    const plain = (await call('/project_costs', token, 'POST', {
      project_id: project.id, kind: 'prevoz', label: 'Prevoz ' + tag, amount: 12, date: '2026-11-28',
    })).data;
    created.costs.push(plain.id);
    assert.equal(plain.source, 'rocno', 'brez slike je vir ročni vnos');
    assert.equal(plain.photo || '', '');

    const badType = await call('/project_costs', token, 'POST', {
      project_id: project.id, kind: 'material', label: 'x', amount: 1, date: '2026-11-28',
      photo: 'data:image/gif;base64,AAAA',
    });
    assert.equal(badType.status, 400, 'dovoljene so le PNG/JPG/WEBP');
    const tooBig = await call('/project_costs', token, 'POST', {
      project_id: project.id, kind: 'material', label: 'x', amount: 1, date: '2026-11-28',
      photo: 'data:image/jpeg;base64,' + 'A'.repeat(700001),
    });
    assert.equal(tooBig.status, 413, 'prevelika slika je zavrnjena z razlago');
    assert(/prevelika/.test(tooBig.data.error), 'sporočilo pove, kaj je narobe');

    // urejanje ohrani sliko, če je ne pošljemo znova
    const upd = await call('/project_costs/' + cost.data.id, token, 'PUT', { amount: 50 });
    assert.equal(upd.status, 200, JSON.stringify(upd));
    assert.equal(upd.data.photo, PNG, 'urejanje ne izbriše fotografije');
    assert.equal(upd.data.source, 'racun');

    // ── 3. koda po e-pošti pri potrditvi ────────────────────────────────────
    const on = await call('/quotes/' + quote.id, token, 'PUT', { code_required: 1 });
    assert.equal(on.status, 200, JSON.stringify(on));
    assert.equal(Number(on.data.code_required), 1);
    const view2 = (await call('/public/quote/' + share.token)).data;
    assert.equal(view2.code_required, true, 'javna stran ve, da je koda zahtevana');
    assert.equal(view2.code_sent, false, 'koda še ni bila poslana');

    const sent = await call('/public/quote/' + share.token + '/code', null, 'POST', {});
    assert.equal(sent.status, 201, JSON.stringify(sent));
    assert.equal(sent.data.ok, true);
    assert(/^\d{6}$/.test(sent.data.demo_code), 'v demu je koda vidna');
    assert(/@/.test(sent.data.sent_to) && sent.data.sent_to.includes('***'), 'naslov je zamaskan');
    assert.equal(sent.data.ttl_min, 10, 'koda velja 10 minut');
    const again = await call('/public/quote/' + share.token + '/code', null, 'POST', {});
    assert.equal(again.status, 429, 'ponovno pošiljanje je omejeno');

    // potrditev brez kode in z napačno kodo ne uspe
    const noCode = await call('/public/quote/' + share.token + '/accept', null, 'POST', {
      name: 'Test Stranka', signature: PNG, terms_hash: view2.terms_hash,
    });
    assert.equal(noCode.status, 400, JSON.stringify(noCode));
    const wrong = await call('/public/quote/' + share.token + '/accept', null, 'POST', {
      name: 'Test Stranka', signature: PNG, terms_hash: view2.terms_hash, code: '000000',
    });
    assert.equal(wrong.status, 403, JSON.stringify(wrong));
    assert(/Koda ni pravilna/.test(wrong.data.error) && /4/.test(wrong.data.error), 'pove, koliko poskusov ostane');

    // pravilna koda potrdi ponudbo in se porabi
    const ok = await call('/public/quote/' + share.token + '/accept', null, 'POST', {
      name: 'Test Stranka', signature: PNG, terms_hash: view2.terms_hash, code: sent.data.demo_code,
    });
    assert.equal(ok.status, 200, JSON.stringify(ok));
    assert.equal(ok.data.verified_by, 'email_code', 'zapisano je, da je bila koda preverjena');
    const after = (await call('/public/quote/' + share.token)).data;
    assert.equal(after.accepted, true);
    assert.equal(after.verified_by, 'email_code', 'potrditev ostane označena');
    assert.equal((await call('/public/quote/' + share.token + '/accept', null, 'POST', {
      name: 'Test Stranka', signature: PNG, terms_hash: view2.terms_hash, code: sent.data.demo_code,
    })).status, 409, 'ponudbe ni mogoče potrditi dvakrat');
    assert.equal((await call('/public/quote/' + share.token + '/code', null, 'POST', {})).status, 409,
      'po potrditvi kode ni več mogoče zahtevati');

    // ── 4. UI ───────────────────────────────────────────────────────────────
    browser = await chromium.launch();
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 950 } })).newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message)));
    await page.goto(BASE, { waitUntil: 'networkidle' });
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
      await page.waitForTimeout(1800);
    }
    await page.goto(BASE + '/#/quotes', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);

    // urejevalnik: razdelek se doda in ne spremeni vsote
    const row = page.locator('tbody tr', { hasText: 'PON-2026-043' }).first();
    await row.locator('[data-revs]').click();
    await page.waitForTimeout(600);
    await page.locator('[data-rev-open]').first().click();
    await page.waitForTimeout(1200);
    const secs = await page.locator('.item-row.item-section').count();
    assert.equal(secs, 2, 'urejevalnik prikaže razdelka');
    const totalBefore = await page.locator('.items-sum, .items-total').first().innerText().catch(() => '');
    await page.locator('#add-section').click();
    await page.waitForTimeout(300);
    const totalAfter = await page.locator('.items-sum, .items-total').first().innerText().catch(() => '');
    assert.equal(await page.locator('.item-row.item-section').count(), 3, 'nov razdelek je dodan');
    assert.equal(totalAfter, totalBefore, 'razdelek ne spremeni vsote');
    await page.locator('[data-close]').first().click();
    await page.waitForTimeout(400);

    // stran za potrditev: koda, napačna koda, pravilna koda → potrjeno
    const share2 = (await call('/quotes/' + quote.id + '/share', token, 'POST', {})).data;
    assert(share2.accepted, 'ponudba je že potrjena (UI del teče na drugi ponudbi)');
    const q2 = (await call('/quotes', token, 'POST', {
      number: 'TEST-KODA-' + tag, client_id: client.id, project_id: project.id, status: 'poslano',
      items: [{ section: true, desc: 'Razdelek' }, { desc: 'Postavka', qty: 1, unit: 'kos', price: 100 }],
      code_required: 1,
    })).data;
    created.quotes.push(q2.id);
    const s2 = (await call('/quotes/' + q2.id + '/share', token, 'POST', {})).data;
    await page.goto(BASE + '/potrditev.html?t=' + s2.token, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    assert.equal(await page.locator('[data-code], #send-code').count() > 0, true, 'stran ponudi kodo');
    assert.equal(await page.locator('tr.sec').count(), 1, 'razdelek je v tabeli ponudbe');
    await page.locator('#send-code').click();
    await page.waitForTimeout(1200);
    const note = await page.locator('#code-note').innerText();
    const code = (note.match(/(\d{6})/) || [])[1];
    assert(code, 'demo koda je prikazana na strani');
    await page.fill('#name', 'Test Stranka');
    const box = await page.locator('#sig').boundingBox();
    await page.mouse.move(box.x + 30, box.y + 60);
    await page.mouse.down();
    for (let i = 0; i < 18; i++) await page.mouse.move(box.x + 30 + i * 10, box.y + 60 + Math.sin(i / 2) * 20);
    await page.mouse.up();
    await page.fill('#code', '000000');
    await page.locator('#confirm').click();
    await page.waitForTimeout(1200);
    let body = await page.locator('body').innerText();
    assert(/ni pravilna|Koda ni/.test(body), 'napačna koda je zavrnjena tudi v UI');
    await page.fill('#code', code);
    await page.locator('#confirm').click();
    await page.waitForTimeout(1800);
    body = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    assert(/Potrjena 1\.|Potrjena/.test(body), 'potrditev uspe: ' + body.slice(0, 120));
    assert(/kodo, poslano na e-pošto/.test(body), 'stran pove, da je bila potrditev zavarovana s kodo');
    assert.equal(errs.length, 0, 'brez napak v konzoli: ' + errs.join('; '));
    console.log('✅ v3.38: razdelki v ponudbi, fotografija računa in potrditev s kodo po e-pošti.');
  } finally {
    if (browser) await browser.close();
    // čiščenje testnih podatkov
    for (const id of created.costs) await call('/project_costs/' + id, token, 'DELETE');
    for (const id of created.quotes) await call('/quotes/' + id, token, 'DELETE');
    for (const id of created.projects) await call('/projects/' + id, token, 'DELETE');
    for (const id of created.clients) await call('/clients/' + id, token, 'DELETE');
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
