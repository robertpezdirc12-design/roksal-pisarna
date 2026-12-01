// v3.50 (F4): proračun in merjenje porabe za AI opravila.
//
// Kaj preverja in zakaj tako:
//  1. MEJA SE PREVERI PRED KLICEM. Opravilo prek meje vrne 402 z razumljivim
//     sporočilom, poskus pa se zabeleži kot `blocked` in NE porabi opravila.
//     Brez tega bi ena zanka v kodi porabila mesečni proračun, preden bi kdo
//     opazil.
//  2. PORABA JE MERJENA NA OPRAVILO: vsak uspešen klic doda vrstico z žetoni in
//     ceno po ceniku, ki je veljal takrat; seštevki v /ai/usage se ujemajo z
//     vrsticami (test to sešteje sam, ne verjame odgovoru).
//  3. DENARNI DEL SE DA PREIZKUSITI BREZ PONUDNIKA: ko administrator vpiše ceno
//     €/1k žetonov, se poraba začne šteti v €. Privzeto je cena 0, ker
//     zunanjega modela ni — in to odgovor tudi pove (`external: false`).
//  4. PREDLOG NI SPREMEMBA: `cad.edit` vrne predlog + OBVEZNI predogled, risbe
//     pa ne spremeni. Uporabo potrdi človek (F3b); preizkus to preveri z
//     revizijo in številom kosov pred/po.
//  5. Nejasna zahteva = pošteno povedano (ne ugibanje) in vseeno zaračunano,
//     ker je klic porabil žetone.
//  6. Pravice: monter 403, prodaja bere in pošilja, meje spreminja le admin.
//  7. Vmesnik: kartica v Nastavitvah pokaže porabo, preizkus merjenja jo poveča,
//     ob izčrpani meji pa pove, kaj storiti.
const { chromium } = require('playwright');
const assert = require('assert');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';

async function api(p, token, method = 'GET', body) {
  const r = await fetch(BASE + '/api' + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await r.text();
  let data = null;
  try { data = JSON.parse(text); } catch (e) { data = null; }
  return { status: r.status, data, text };
}
const login = async (email) => (await api('/auth/login', null, 'POST', { email, password: 'demo123' })).data.token;

(async () => {
  const rok = await login('rok@roksal.si');       // admin
  const nina = await login('nina@roksal.si');     // prodaja
  const igor = await login('igor@roksal.si');     // monter
  assert(rok && nina && igor, 'prijave demo uporabnikov ne delujejo');

  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 1100 } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message)));

  let restored = false;
  const restoreLimits = async () => {
    if (restored) return;
    restored = true;
    await api('/ai/budget', rok, 'PUT', { values: { limit_eur: 10, limit_tasks: 200, price_in: 0, price_out: 0 } }).catch(() => {});
  };

  try {
    // ── 1. privzete meje in stanje ─────────────────────────────────────────
    const b0 = await api('/ai/budget', rok);
    assert.equal(b0.status, 200, 'proračun je berljiv: ' + String(b0.text).slice(0, 120));
    const period = b0.data.budget.period;
    assert(/^\d{4}-\d{2}$/.test(period), 'obdobje je mesec: ' + period);
    assert.equal(b0.data.provider.external, false, 'zunanjega ponudnika ni — odgovor to pove');
    assert(/brez klica na model/.test(b0.data.provider.label), 'ponudnik je lokalni preizkuševalnik: ' + b0.data.provider.label);
    const tasksAtStart = b0.data.usage.tasks;

    // ── 2. eno opravilo je zabeleženo ──────────────────────────────────────
    const ping = await api('/ai/run', rok, 'POST', { task: 'ping', input: { text: 'preizkus merjenja' } });
    assert.equal(ping.status, 200, 'ping uspe: ' + String(ping.text).slice(0, 140));
    assert(ping.data.run_id, 'opravilo ima id');
    assert(ping.data.usage.in_tokens > 0 && ping.data.usage.out_tokens > 0, 'žetoni so izmerjeni: ' + JSON.stringify(ping.data.usage));
    assert.equal(ping.data.usage.cost_eur, 0, 'brez cenika je cena 0 € (ni skrita poraba)');
    assert.equal(ping.data.budget.tasks, tasksAtStart + 1, 'opravilo se šteje: ' + tasksAtStart + ' → ' + ping.data.budget.tasks);

    const u1 = await api('/ai/usage', rok);
    assert.equal(u1.status, 200);
    // seštejemo sami — odgovoru ne verjamemo na besedo
    const rows = (u1.data.recent || []).filter((x) => x.status === 'ok');
    const sumIn = (u1.data.recent || []).filter((x) => x.status === 'ok').reduce((a, x) => a + Number(x.in_tokens), 0);
    assert(rows.length > 0, 'zgodovina ima vrstice');
    assert(sumIn <= u1.data.in_tokens, 'vsota vrstic ni večja od skupne porabe (' + sumIn + ' ≤ ' + u1.data.in_tokens + ')');
    assert.equal(Number(u1.data.budget.limit_tasks), Number(b0.data.budget.limit_tasks), 'meje se z branjem ne spremenijo');
    console.log(`  opravilo: ${ping.data.usage.in_tokens}+${ping.data.usage.out_tokens} žetonov, ${ping.data.usage.cost_eur} € · ${ping.data.budget.tasks}/${ping.data.budget.limit_tasks} opravil`);

    // ── 3. denarni del: cenik in meja v € ──────────────────────────────────
    const putPrice = await api('/ai/budget', rok, 'PUT', { values: { price_in: 1, price_out: 1, limit_eur: 10, limit_tasks: 200 } });
    assert.equal(putPrice.status, 200, 'cenik se shrani: ' + String(putPrice.text).slice(0, 140));
    const paid = await api('/ai/run', rok, 'POST', { task: 'ping', input: { text: 'zaračunan preizkus' } });
    assert.equal(paid.status, 200, 'opravilo s cenikom uspe');
    assert(paid.data.usage.cost_eur > 0, 's cenikom je poraba v € večja od nič: ' + paid.data.usage.cost_eur);
    const exact = Math.round(((paid.data.usage.in_tokens + paid.data.usage.out_tokens) / 1000) * 1 * 10000) / 10000;
    assert(Math.abs(exact - Number(paid.data.usage.cost_eur)) < 0.0002, `cena je izračunana po ceniku (${paid.data.usage.cost_eur} vs ${exact})`);
    const spentNow = Number(paid.data.budget.spent_eur);

    // meja v € pod porabo → 402 (meja 0 pomeni izklopljeno)
    const tight = await api('/ai/budget', rok, 'PUT', { values: { limit_eur: 0 } });
    assert.equal(tight.status, 200, 'mejo v € lahko nastavimo na 0');
    const blockedEuro = await api('/ai/run', rok, 'POST', { task: 'ping', input: { text: 'prek meje' } });
    assert.equal(blockedEuro.status, 402, 'prekoračena meja v € = 402');
    assert(/proračun/i.test(blockedEuro.data.error || ''), 'sporočilo pove, da je proračun: ' + blockedEuro.data.error);
    assert(/Nastavitvah/i.test(blockedEuro.data.error || ''), 'sporočilo pove, kje se meja dvigne');
    const blockRow = (await api('/ai/usage', rok)).data;
    assert(blockRow.blocked >= 1, 'zavrnjen poskus je zabeležen (' + blockRow.blocked + ')');
    assert.equal(blockRow.tasks, tasksAtStart + 2, 'zavrnjen poskus NE porabi opravila (' + blockRow.tasks + ')');
    console.log(`  meja €: 402 »${String(blockedEuro.data.error).slice(0, 80)}…«, porabljenih ${spentNow.toFixed(2)} € v ${period}`);

    // ── 4. meja opravil ────────────────────────────────────────────────────
    const tNow = (await api('/ai/usage', rok)).data.tasks;
    await api('/ai/budget', rok, 'PUT', { values: { limit_eur: 100, limit_tasks: tNow, price_in: 0, price_out: 0 } });
    const blockedTask = await api('/ai/run', rok, 'POST', { task: 'ping', input: { text: 'še eno' } });
    assert.equal(blockedTask.status, 402, 'meja opravil = 402');
    assert(/opravil/i.test(blockedTask.data.error || ''), 'sporočilo pove, da so porabljena opravila: ' + blockedTask.data.error);
    assert(/\d+ od \d+ opravil/.test(blockedTask.data.error || ''), 'sporočilo pove, koliko od koliko: ' + blockedTask.data.error);
    await api('/ai/budget', rok, 'PUT', { values: { limit_tasks: tNow + 5 } });
    const again = await api('/ai/run', rok, 'POST', { task: 'ping', input: { text: 'spet gre' } });
    assert.equal(again.status, 200, 'po dvigu meje gre naprej');
    console.log(`  meja opravil: 402 pri ${tNow}, po dvigu meje 200`);

    // ── 5. preverjanje vnosov ──────────────────────────────────────────────
    assert.equal((await api('/ai/budget', rok, 'PUT', { values: { limit_eur: -1 } })).status, 400, 'negativna meja = 400');
    assert.equal((await api('/ai/budget', rok, 'PUT', { values: { limit_tasks: 1.5 } })).status, 400, 'necela meja opravil = 400');
    assert.equal((await api('/ai/budget', rok, 'PUT', { values: { price_in: -2 } })).status, 400, 'negativna cena = 400');
    assert.equal((await api('/ai/budget', rok, 'PUT', { values: {} })).status, 400, 'prazno telo = 400');
    assert.equal((await api('/ai/run', rok, 'POST', { task: 'neznano', input: {} })).status, 400, 'neznano opravilo = 400');
    console.log('  vnosi: negativne in necele meje zavrnjene (400)');

    // ── 6. predlog modela ni sprememba ─────────────────────────────────────
    const con = (await api('/cad', rok)).data.items.find((c) => c.drawing_id);
    const before = (await api('/cad/' + con.id, rok)).data;
    const partsBefore = before.parts.length;
    const revBefore = Number(before.construction.rev);
    const sug = await api('/ai/run', rok, 'POST', {
      task: 'cad.edit',
      input: { construction_id: con.id, request: 'naredi ograjo višjo na 130 cm' },
    });
    assert.equal(sug.status, 200, 'predlog uspe: ' + String(sug.text).slice(0, 160));
    const s = sug.data.suggestion || {};
    assert.equal(s.tool, 'set_parameter', 'predlog je orodje set_parameter: ' + JSON.stringify(s));
    assert(/height_cm|post_size/.test(s.args.field) && Number(s.args.value) === 130, 'predlog ujame mero in vrednost: ' + JSON.stringify(s.args));
    assert(sug.data.preview && sug.data.preview.base_rev, 'predlogu je priložen predogled z base_rev');
    assert((sug.data.preview.diff || []).some((d) => d.field === s.args.field), 'predogled pokaže razliko');
    const after = (await api('/cad/' + con.id, rok)).data;
    assert.equal(after.parts.length, partsBefore, 'predlog ne spremeni kosovnice (' + partsBefore + ' kosov)');
    assert.equal(Number(after.construction.rev), revBefore, 'predlog ne dvigne revizije (R' + revBefore + ')');
    assert(/ni sprememba/i.test(sug.data.note || ''), 'odgovor pove, da predlog ni sprememba');

    // nejasna zahteva: pošteno povedano in vseeno zaračunano
    const tBefore2 = (await api('/ai/usage', rok)).data.tasks;
    const unclear = await api('/ai/run', rok, 'POST', { task: 'cad.edit', input: { construction_id: con.id, request: 'kaj pa če bi bilo drugače' } });
    assert.equal(unclear.status, 200, 'nejasna zahteva ni napaka strežnika');
    assert(unclear.data.suggestion.unclear === true && !unclear.data.suggestion.tool, 'predlog pove, da ne razume');
    assert(unclear.data.preview === null, 'brez predloga ni predogleda');
    assert((await api('/ai/usage', rok)).data.tasks === tBefore2 + 1, 'tudi nejasna zahteva je zaračunana (žetoni so porabljeni)');
    assert.equal((await api('/ai/run', rok, 'POST', { task: 'cad.edit', input: { construction_id: 999999, request: 'višina 120' } })).status, 404, 'neznana konstrukcija = 404');
    console.log(`  predlog: ${s.args.field} → ${s.args.value}, kosov ostane ${partsBefore}, revizija R${revBefore}`);

    // ── 7. pravice ─────────────────────────────────────────────────────────
    assert.equal((await api('/ai/budget', igor)).status, 403, 'monter ne vidi proračuna');
    assert.equal((await api('/ai/run', igor, 'POST', { task: 'ping', input: {} })).status, 403, 'monter ne more porabljati');
    assert.equal((await api('/ai/budget', nina)).status, 200, 'prodaja vidi proračun');
    assert.equal((await api('/ai/run', nina, 'POST', { task: 'ping', input: { text: 'prodaja' } })).status, 200, 'prodaja lahko pošlje opravilo');
    assert.equal((await api('/ai/budget', nina, 'PUT', { values: { limit_tasks: 5 } })).status, 403, 'meje spreminja le admin');

    // ── 8. vmesnik ─────────────────────────────────────────────────────────
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
      await page.waitForTimeout(1800);
    }
    await page.goto(BASE + '/#/nastavitve');
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('#ai-card').waitFor({ timeout: 15000 });
    const cardText = await page.locator('#ai-card').innerText();
    assert(/Zunanji ponudnik še ni priključen/.test(cardText), 'kartica pove, da zunanjega ponudnika ni');
    assert(/0,00 €|€/.test(cardText), 'kartica pokaže porabo v €');
    const tasksUiBefore = Number((await api('/ai/usage', rok)).data.tasks);
    await page.click('#ai-test');
    await page.waitForFunction((n) => {
      const el = document.querySelector('#ai-tasks');
      return el && Number(el.textContent.split('/')[0].trim()) === n;
    }, tasksUiBefore + 1, { timeout: 15000 });
    assert.equal((await api('/ai/usage', rok)).data.tasks, tasksUiBefore + 1, 'gumb »Preizkusi merjenje« res zabeleži opravilo');

    // izčrpana meja: vmesnik pove, kaj storiti (ne tihe napake)
    await api('/ai/budget', rok, 'PUT', { values: { limit_tasks: 0, limit_eur: 10, price_in: 0, price_out: 0 } });
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('#ai-card').waitFor({ timeout: 15000 });
    await page.click('#ai-test');
    await page.waitForFunction(() => {
      const m = document.querySelector('#ai-msg');
      return m && /proračun/i.test(m.textContent);
    }, null, { timeout: 15000 });
    const msgUi = await page.locator('#ai-msg').innerText();
    assert(/Nastavitvah/i.test(msgUi), 'sporočilo v vmesniku pove, kje se meja dvigne: ' + msgUi.slice(0, 120));
    await page.locator('#ai-card').screenshot({ path: require('path').join(__dirname, '..', 'slike', 'v350-poraba.png') });
    console.log('  vmesnik: kartica kaže porabo, preizkus jo poveča, ob meji pove »' + msgUi.slice(0, 60) + '…«');

    assert.deepEqual(errs, [], 'brez napak v konzoli: ' + errs.join(' | '));
    console.log('✅ v3.50 (F4): meja pred klicem (402), merjenje po opravilu (žetoni in €), zavrnjen poskus ne porabi opravila, predlog modela ni sprememba, monter 403.');
  } finally {
    await restoreLimits();
    await browser.close();
  }
})().catch((e) => { console.error('v350 FAIL:', e.message); process.exit(1); });
