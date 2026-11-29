// Preizkus: brez signala se sporočilo in evidenca shranita v telefon in se pošljeta ob vrnitvi povezave.
// Zagon: node tests/offline-queue.test.js  (strežnik mora teči na :3000)
const { chromium } = require('playwright');
const assert = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('  ✔ ' + m); };
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => {
    const t = m.text();
    // prekinjeni klici v testu »ni signala« so pričakovani (ERR_FAILED)
    if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(t)) errs.push(t);
  });

  // ── prijava kot monter ────────────────────────────────────────────────────
  await p.goto(BASE);
  await p.fill('#email', 'igor@roksal.si');
  await p.fill('#password', 'demo123');
  await p.click('#login-btn');
  await p.waitForTimeout(2200);
  assert((await p.evaluate(() => location.hash)) === '#/dan', 'monter pristane na #/dan');

  // ── »izklop« signala: vsi /api klici padejo ───────────────────────────────
  await p.route('**/api/**', (r) => r.abort());

  // 1) sporočilo s terena brez signala
  await p.click('#day-msg-quick');
  await p.waitForTimeout(500);
  await p.fill('#fmsg-text', 'Manjka en nosilec 50×30 — do 11. ure, drugače ne morem zaključiti.');
  await p.click('#fmsg-send');
  await p.waitForTimeout(900);
  const qCount = await p.evaluate(() => OQ.count());
  assert(qCount === 1, 'sporočilo brez signala gre v čakalno vrsto (1)');
  const barVisible = await p.isVisible('#offline-bar');
  assert(barVisible, 'prikaže se rdeča vrstica »ni povezave«');
  const noteTxt = (await p.textContent('#day-outbox-note')) || '';
  assert(/1 vnos/.test(noteTxt), 'na Moj dan piše, da en vnos čaka v telefonu');

  // 2) evidenca (prek api()) — tudi ta se shrani v telefon
  const queuedRep = await p.evaluate(async () => {
    const r = await api('/field_reports', { method: 'POST', offlineLabel: 'Evidenca montaže — test', body: { number: 'MN-TEST-34', schedule_id: 1, crew: 'Igor Lozar', notes: 'test brez signala' } });
    return r && r.queued ? true : false;
  });
  assert(queuedRep, 'evidenca brez signala se shrani v telefon');
  assert((await p.evaluate(() => OQ.count())) === 2, 'v vrsti sta 2 vnosa');

  // 3) vztraja tudi po ponovnem odprtju aplikacije (še vedno brez signala)
  await p.reload();
  // v oblaku se stran s CDN nalaga nekaj sto ms dlje — počakamo na zaslon, ne na uro
  await p.waitForFunction(() => /Ni povezave s/.test(document.body.innerText || ''), null, { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(600);
  assert((await p.evaluate(() => OQ.count())) === 2, 'vrsta preživi ponovni zagon (IndexedDB)');
  const bootTxt = ((await p.textContent('body')) || '').replace(/\s+/g, ' ');
  assert(/Ni povezave s/.test(bootTxt) && /2 vnosa v tem telefonu/.test(bootTxt),
    'ob zagonu brez signala: zaslon »brez povezave« + 2 vnosa v telefonu (brez demo podatkov)');

  // 4) ko se povezava vrne, gre samo naprej — brez tipkanja
  await p.unroute('**/api/**');
  await p.click('#offline-retry');
  await p.waitForTimeout(2600);
  assert((await p.evaluate(() => location.hash)) === '#/dan', 'po vrnitvi signala se odpre Moj dan');
  await p.evaluate(() => flushOutbox(true));
  await p.waitForTimeout(1800);
  assert((await p.evaluate(() => OQ.count())) === 0, 'vrsta se po pošiljanju izprazni');

  const msgs = await p.evaluate(async () => {
    const rows = await api('/field_messages');
    return rows.map((m) => m.message);
  });
  assert(msgs.some((m) => /Manjka en nosilec/.test(m)), 'sporočilo je v pisarni');
  const reps = await p.evaluate(async () => (await api('/field_reports')).filter((r) => r.notes === 'test brez signala').length);
  assert(reps === 1, 'evidenca je v pisarni');

  // ── pisarna vidi sporočilo ────────────────────────────────────────────────
  const ctx2 = await br.newContext({ viewport: { width: 1440, height: 1000 } });
  const p2 = await ctx2.newPage();
  await p2.goto(BASE);
  await p2.fill('#email', 'rok@roksal.si');
  await p2.fill('#password', 'demo123');
  await p2.click('#login-btn');
  await p2.waitForTimeout(2200);
  const inbox = await p2.textContent('.inbox-card');
  assert(/nosilec/.test(inbox), 'pisarna na nadzorni plošči vidi sporočilo s terena');

  // ── čiščenje: reši sporočilo in izbriši testno evidenco ───────────────────
  await p2.evaluate(async () => {
    const rows = await api('/field_messages');
    // testno sporočilo se izbriše (v oblaku ostane baza čista za pravo delo)
    for (const m of rows.filter((r) => /Manjka en nosilec/.test(r.message))) {
      await api('/field_messages/' + m.id, { method: 'DELETE' });
    }
    const reps = await api('/field_reports');
    for (const r of reps.filter((x) => x.notes === 'test brez signala')) await api('/field_reports/' + r.id, { method: 'DELETE' });
  });
  console.log('  ✔ testni vnosi počiščeni');

  console.log('napake konzole:', errs.length ? errs : 'brez');
  assert(errs.length === 0, 'brez napak konzole');
  await br.close();
  console.log('\n✅ v3.4 — čakalna vrsta brez signala: vsi kriteriji izpolnjeni');
})().catch((e) => { console.error('❌', e.message); process.exit(1); });
