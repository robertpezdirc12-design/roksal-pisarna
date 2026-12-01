#!/usr/bin/env node
// Preizkus vseh glavnih poti proti tekočemu strežniku (ne glede na bazo).
// Zagon: node scripts/pg-smoke.js [http://127.0.0.1:3001]
const BASE = process.argv[2] || 'http://127.0.0.1:3001';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✔ ' + m); } else { fail++; console.log('  ✘ ' + m); } };

async function call(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(BASE + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch (e) { data = null; }
  return { status: res.status, data };
}
const login = async (email) => (await call('/auth/login', { method: 'POST', body: { email, password: 'demo123' } })).data.token;

(async () => {
  console.log('Baza:', BASE);
  const health = await call('/health');
  ok(health.data.ok && health.data.db, 'health: baza odgovarja (' + health.data.version + ')');

  const rok = await login('rok@roksal.si');
  const igor = await login('igor@roksal.si');
  const petra = await login('petra@roksal.si');
  ok(rok && igor && petra, 'prijava vseh vlog');

  const dash = await call('/dashboard', { token: rok });
  ok(dash.data.stats.aktivniProjekti > 0 && dash.data.pipeline.length > 0, 'nadzorna plošča (pisarna)');
  const mdash = await call('/dashboard', { token: igor });
  ok(mdash.data.role === 'monter' && Array.isArray(mdash.data.upcoming), 'nadzorna plošča (monter)');

  for (const res of ['clients', 'projects', 'quotes', 'materials', 'schedule', 'invoices', 'measurements',
                     'field_reports', 'field_messages', 'time_entries', 'suppliers', 'purchase_orders',
                     'notifications', 'crew_rates', 'project_costs', 'sketches', 'drawings',
                     'material_returns', 'warranty_claims']) {
    const r = await call('/' + res, { token: rok });
    ok(r.status === 200 && Array.isArray(r.data), 'seznam ' + res + ' (' + (r.data ? r.data.length : '—') + ')');
  }

  const search = await call('/search?q=ograja', { token: rok });
  ok(search.data && Array.isArray(search.data.projects), 'iskanje »ograja« (' + search.data.projects.length + ')');

  // ustvari → uredi → izbriši (stranka)
  const created = await call('/clients', { method: 'POST', token: rok, body: { name: 'PG test – stranka', city: 'Kranj' } });
  ok(created.status === 201 && created.data.id > 0, 'ustvari stranko (id ' + created.data.id + ')');
  const edited = await call('/clients/' + created.data.id, { method: 'PUT', token: rok, body: { ...created.data, city: 'Škofja Loka' } });
  ok(edited.data.city === 'Škofja Loka', 'uredi stranko');
  const del = await call('/clients/' + created.data.id, { method: 'DELETE', token: rok });
  ok(del.data.ok, 'izbriši stranko');

  // sporočilo s terena (monter) → pisarna ga vidi
  const fm = await call('/field_messages', { method: 'POST', token: igor, body: { schedule_id: 1, kind: 'ovira', message: 'PG test — dostop blokiran.' } });
  ok(fm.status === 201 && fm.data.status === 'novo', 'monter odda sporočilo s terena');
  const fmList = await call('/field_messages', { token: rok });
  ok(fmList.data.some((m) => m.id === fm.data.id), 'pisarna vidi sporočilo');
  const resolved = await call('/field_messages/' + fm.data.id, { method: 'PUT', token: rok, body: { ...fm.data, status: 'reseno', resolved_by: 'Rok Sal' } });
  ok(resolved.data.status === 'reseno', 'pisarna označi rešeno');
  await call('/field_messages/' + fm.data.id, { method: 'DELETE', token: rok });

  // v3.8: monter vpiše vračilo materiala in garancijsko prijavo; pisarna ju zapre
  const vr = await call('/material_returns', { method: 'POST', token: igor,
    body: { project_id: 3, name: 'PG test — distančnik', qty: 2, unit: 'kos' } });
  ok(vr.status === 201 && vr.data.status === 'za_knjizenje', 'monter vpiše vračilo materiala');
  const vrBook = await call('/material_returns/' + vr.data.id + '/book', { method: 'POST', token: rok, body: {} });
  ok(vrBook.status === 200 && vrBook.data.status === 'knjizeno', 'pisarna knjiži vračilo v zalogo (POST /book)');
  const vr2 = await call('/material_returns', { method: 'POST', token: igor,
    body: { project_id: 3, name: 'PG test — računovodstvo knjiži', qty: 1, unit: 'kos' } });
  const vrPetra = await call('/material_returns/' + vr2.data.id + '/book', { method: 'POST', token: petra, body: {} });
  ok(vrPetra.status === 200 && vrPetra.data.status === 'knjizeno', 'računovodstvo knjiži vračilo (v3.20.2)');
  const vr3 = await call('/material_returns', { method: 'POST', token: igor,
    body: { project_id: 3, name: 'PG test — monter ne knjiži', qty: 1, unit: 'kos' } });
  const vrDeny = await call('/material_returns/' + vr3.data.id + '/book', { method: 'POST', token: igor, body: {} });
  ok(vrDeny.status === 403, 'monter ne knjiži vračila → 403');
  await call('/material_returns/' + vr2.data.id, { method: 'DELETE', token: rok });
  await call('/material_returns/' + vr3.data.id, { method: 'DELETE', token: rok });
  await call('/material_returns/' + vr.data.id, { method: 'DELETE', token: rok });

  const wc = await call('/warranty_claims', { method: 'POST', token: igor,
    body: { project_id: 3, gl_number: 'GL-PG-TEST', description: 'PG test — prijava.' } });
  ok(wc.status === 201 && /^GP-/.test(wc.data.number || ''), 'monter odda garancijsko prijavo (' + (wc.data.number || '—') + ')');
  // obvestilo stranki + javna povezava (brez prijave)
  const nt = await call('/warranty_claims/' + wc.data.id + '/notify', { method: 'POST', token: rok,
    body: { recipient: 'stranka@example.com', subject: 'PG test', body: 'PG test obvestilo.' } });
  ok([200, 201].includes(nt.status) && !!nt.data.token, 'pisarna pošlje obvestilo in dobi žeton');
  ok(/\/prijava\.html\?t=[a-z0-9]+$/.test(nt.data.path || ''), 'javna povezava do prijave (' + (nt.data.path || '—') + ')');
  ok(!!nt.data.url && !!nt.data.recipient && nt.data.delivered !== undefined, 'obvestilo zabeleženo (prejemnik, dostava)');
  // v3.20: datum obvestila se zapiše le ob resnični oddaji; "demo" pomeni poskus
  const channel = nt.data.channel;
  const poslano = channel !== 'demo' && nt.data.delivered === 'poslano';
  ok(channel === 'demo' ? nt.data.delivered === 'demo' : nt.data.delivered === 'poslano',
    'kanal ' + channel + ' → ' + nt.data.delivered + ' (brez lažne potrditve)');
  const pubClaim = await call('/public/claim/' + nt.data.token);
  ok(pubClaim.status === 200 && pubClaim.data.number === wc.data.number, 'javna stran prijave brez prijave (' + (pubClaim.data.number || '—') + ')');
  ok(pubClaim.data.status === 'nova', 'javna stran pokaže stanje (nova)');
  ok(poslano ? !!pubClaim.data.notified_at : !pubClaim.data.notified_at,
    'javna stran: čas obvestila ' + (poslano ? 'zapisan' : 'prazen (demo, ni bilo oddaje)'));
  const bad = await call('/public/claim/neobstaja-123');
  ok(bad.status === 404, 'neveljaven žeton → 404');

  // v3.10: opomnik stranki + stanje poštnika
  const rem = await call('/warranty_claims/' + wc.data.id + '/notify', { method: 'POST', token: rok,
    body: { kind: 'opomnik', recipient: 'stranka@example.com' } });
  ok([200, 201].includes(rem.status) && rem.data.kind === 'opomnik', 'opomnik stranki (vrsta opomnik)');
  ok(Number(rem.data.reminder_count) === (poslano ? 1 : 0) && (poslano ? !!rem.data.reminded_at : !rem.data.reminded_at),
    'opomnik stranki ' + (poslano ? 'zabeležen (štetje 1 + datum)' : 'kot poskus, brez štetja (demo)'));

  ok(!!rem.data.sms && rem.data.url && rem.data.sms.indexOf('/prijava.html?t=') > 0, 'kratko besedilo za SMS vsebuje povezavo');
  const mail = await call('/mail/status', { token: rok });
  ok(['demo', 'webhook', 'resend'].includes(mail.data.channel), 'stanje poštnika (' + mail.data.channel + ')');
  const ds = await call('/dashboard', { token: rok });
  const actLog = JSON.stringify(ds.data.activity || []);
  ok(actLog.includes(poslano ? 'odda ponudniku' : 'zabeleži poskus'),
    'dnevnik na plošči: ' + (poslano ? 'oddaja ponudniku' : 'zabeležen poskus') + ' obvestila');
  ok(typeof ds.data.stats.prijaveOpomnik === 'number' && typeof ds.data.stats.prijaveNajstarejsa === 'number',
    'nadzorna plošča: prijave brez odgovora (' + ds.data.stats.prijaveOpomnik + ')');
  const wcSolve = await call('/warranty_claims/' + wc.data.id, { method: 'PUT', token: rok,
    body: { ...wc.data, status: 'resena', resolution: 'PG test rešitev.' } });
  ok(wcSolve.data.status === 'resena', 'pisarna reši prijavo');
  const tokAfterEdit = (await call('/public/claim/' + nt.data.token)).status;
  ok(tokAfterEdit === 200, 'popravek/rešitev prijave ne zbriše povezave stranke');
  const remSolved = await call('/warranty_claims/' + wc.data.id + '/notify', { method: 'POST', token: rok,
    body: { kind: 'opomnik', recipient: 'stranka@example.com' } });
  ok(remSolved.status === 409, 'opomnika za rešeno prijavo ni več (409)');
  const pubAfter = await call('/public/claim/' + nt.data.token);
  ok(pubAfter.data.status === 'resena' && /PG test rešitev/.test(pubAfter.data.resolution || ''),
    'javna stran pokaže rešitev in odgovor');
  // v3.12: ocena stranke po rešitvi (samo prek javne povezave)
  const rateBad = await call('/public/claim/' + nt.data.token + '/rate', { method: 'POST', body: { rating: 9 } });
  ok(rateBad.status === 400, 'ocena zunaj 1–5 → 400');
  const rateOk = await call('/public/claim/' + nt.data.token + '/rate', { method: 'POST', body: { rating: 5, text: 'PG test — vse v redu.' } });
  ok(rateOk.status === 201 && rateOk.data.rating === 5, 'stranka odda oceno (5/5)');
  const rateAgain = await call('/public/claim/' + nt.data.token + '/rate', { method: 'POST', body: { rating: 1 } });
  ok(rateAgain.status === 409, 'druga ocena iste prijave → 409');
  const pubRated = await call('/public/claim/' + nt.data.token);
  ok(Number(pubRated.data.rating) === 5 && pubRated.data.rating_text === 'PG test — vse v redu.',
    'javna stran vrne oceno in komentar');
  const editAfterRate = await call('/warranty_claims/' + wc.data.id, { method: 'PUT', token: rok,
    body: { ...wcSolve.data, description: 'PG test prijava (popravljen opis).' } });
  ok(Number(editAfterRate.data.rating) === 5, 'urejanje prijave ne zbriše ocene stranke');
  const rateUnknown = await call('/public/claim/neobstaja-123/rate', { method: 'POST', body: { rating: 5 } });
  ok(rateUnknown.status === 404, 'ocena z neveljavnim žetonom → 404');

  // v3.12: dnevni povzetek
  const dig = await call('/digest', { token: rok });
  ok(dig.status === 200 && typeof dig.data.ponudbe.brezOdgovora === 'number' && Array.isArray(dig.data.terminiDanes),
    'dnevni povzetek sestavljen (prijave ' + (dig.data.prijave ? dig.data.prijave.odprte : '—') + ')');
  ok(dig.data.ocene && dig.data.ocene.stevilo >= 1 && dig.data.ocene.povprecje > 0,
    'povzetek vključi ocene strank (' + (dig.data.ocene ? dig.data.ocene.povprecje : '—') + '/5)');
  const digSend = await call('/digest/send', { method: 'POST', token: rok, body: { recipient: 'rok@roksal.si' } });
  ok(digSend.status === 201 && /Dnevni povzetek/.test(digSend.data.body || ''), 'povzetek poslan (' + (digSend.data.delivered || '—') + ')');
  const nDigest = (await call('/notifications', { token: rok })).data.filter((n) => n.template === 'dnevni_povzetek');
  ok(nDigest.length > 0 && nDigest[0].recipient === 'rok@roksal.si', 'povzetek zabeležen v obvestilih');
  const digBad = await call('/digest/send', { method: 'POST', token: rok, body: { recipient: 'ni-prav' } });
  ok(digBad.status === 400, 'neveljaven naslov povzetka → 400');
  ok((await call('/digest', { token: igor })).status === 403, 'monter ne vidi povzetka (403)');
  ok((await call('/digest', { token: petra })).status === 200, 'računovodstvo vidi povzetek (200)');
  ok((await call('/digest/send', { method: 'POST', token: petra, body: { recipient: 'petra@roksal.si' } })).status === 403,
    'računovodstvo ne pošilja obvestil (403)');
  if (nDigest[0]) await call('/notifications/' + nDigest[0].id, { method: 'DELETE', token: rok });

  await call('/warranty_claims/' + wc.data.id, { method: 'DELETE', token: rok });

  // štoparica
  const before = await call('/schedule/2', { token: igor });
  const start = await call('/schedule/2/start', { method: 'POST', token: igor });
  ok([200, 201].includes(start.status), 'monter začne uro' + (![200, 201].includes(start.status) ? ' → ' + JSON.stringify(start.data).slice(0, 160) : ''));
  await new Promise((r) => setTimeout(r, 1200));
  const stop = await call('/schedule/2/stop', { method: 'POST', token: igor });
  ok([200, 201].includes(stop.status), 'monter ustavi uro' + (![200, 201].includes(stop.status) ? ' → ' + JSON.stringify(stop.data).slice(0, 160) : ''));
  const te = await call('/time_entries', { token: rok });
  const entry = te.data.find((t) => Number(t.schedule_id) === 2 && !t.ended_at);
  ok(!entry, 'ura je zaprta');
  const last = te.data.filter((t) => Number(t.schedule_id) === 2)[0];
  if (last) await call('/time_entries/' + last.id, { method: 'DELETE', token: rok });
  await call('/schedule/2', { method: 'PUT', token: rok, body: { ...before.data, status: before.data.status } });

  // zaloga
  const mat = (await call('/materials', { token: rok })).data.find((m) => m.sku === 'DS-KOS');
  // v3.20: popravek zaloge zahteva idempotentni ključ (zaščita pred dvojnim klikom)
  const adjKey = 'smoke' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const adj = await call('/materials/' + mat.id + '/adjust', { method: 'POST', token: rok, body: { delta: 5, request_key: adjKey } });
  ok(adj.data.stock === mat.stock + 5, 'zaloga +5 → ' + adj.data.stock);
  // isti ključ drugič: ne sme ponovno spremeniti zaloge
  const adj2 = await call('/materials/' + mat.id + '/adjust', { method: 'POST', token: rok, body: { delta: 5, request_key: adjKey } });
  ok(adj2.data.stock === adj.data.stock, 'isti ključ ne podvoji popravka (' + adj2.data.stock + ')');
  await call('/materials/' + mat.id + '/adjust', { method: 'POST', token: rok,
    body: { delta: -5, request_key: 'smoke-un' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) } });

  // račun
  const inv = (await call('/invoices', { token: rok })).data.find((i) => i.status === 'izdan');
  if (inv) {
    const pay = await call('/invoices/' + inv.id + '/pay', { method: 'POST', token: petra });
    ok(pay.status === 200, 'računovodstvo označi račun kot plačan');
    await call('/invoices/' + inv.id, { method: 'PUT', token: petra, body: { ...inv, status: 'izdan' } });
  }

  // spletna potrditev ponudbe (javna pot brez prijave)
  const q = (await call('/quotes', { token: rok })).data.find((x) => x.project_id);
  const share = await call(`/quotes/${q.id}/share`, { method: 'POST', token: rok, body: {} });
  ok(share.data.token, 'ustvari povezavo za potrditev ponudbe');
  const pub = await call('/public/quote/' + share.data.token);
  ok(pub.status === 200 && pub.data.number, 'javni podatki ponudbe (' + pub.data.number + ')');

  // v3.11: opomnik ponudbi + obvestila (evidenca in ponovno pošiljanje)
  const qd = await call('/quotes', { method: 'POST', token: rok,
    body: { number: 'PON-PG-REM', project_id: 1, client_id: 1, status: 'poslano',
      items: [{ desc: 'PG test — deska', qty: 1, unit: 'kos', price: 100 }] } });
  ok(qd.status === 201 && qd.data.id > 0, 'ustvari testno ponudbo za opomnik');
  const qr = await call('/quotes/' + qd.data.id + '/remind', { method: 'POST', token: rok, body: { recipient: 'stranka@example.com' } });
  const qDemo = qr.data.channel === 'demo';
  ok([200, 201].includes(qr.status) && Number(qr.data.reminder_count) === (qDemo ? 0 : 1),
    'opomnik ponudbi (' + (qr.data.channel || '—') + '/' + (qr.data.delivered || '—') + ', štetje ' + qr.data.reminder_count + ')');
  ok(/\/potrditev\.html\?t=/.test(qr.data.path || '') && !!qr.data.sms, 'opomnik ponudbi vrne povezavo in SMS besedilo');
  const nlist = await call('/notifications', { token: rok });
  const opomniki = nlist.data.filter((n) => n.template === 'ponudba_opomnik');
  ok(opomniki.length > 0 && !!opomniki[0].client_name, 'obvestila: opomnik ponudbe z imenom stranke (' + opomniki.length + ')');
  const rs = await call('/notifications/' + opomniki[0].id + '/resend', { method: 'POST', token: rok, body: {} });
  ok(rs.status === 200 && rs.data.delivered !== undefined, 'ponovno pošiljanje obvestila (' + (rs.data.delivered || '—') + ')');
  const dq = await call('/dashboard', { token: rok });
  ok(typeof dq.data.stats.ponudbeBrezOdgovora === 'number' && typeof dq.data.stats.ponudbeNajstarejsa === 'number',
    'nadzorna plošča: ponudbe brez odgovora (' + dq.data.stats.ponudbeBrezOdgovora + ')');
  await call('/notifications/' + opomniki[0].id, { method: 'DELETE', token: rok });
  await call('/quotes/' + qd.data.id, { method: 'DELETE', token: rok });

  // za sprejeto ponudbo opomnika ni (409)
  const spread = await call('/quotes', { method: 'POST', token: rok,
    body: { number: 'PON-PG-ACC', project_id: 1, client_id: 1, status: 'sprejeto',
      items: [{ desc: 'PG test — deska', qty: 1, unit: 'kos', price: 100 }] } });
  const qrAcc = await call('/quotes/' + spread.data.id + '/remind', { method: 'POST', token: rok, body: { recipient: 'stranka@example.com' } });
  ok(qrAcc.status === 409, 'za sprejeto ponudbo opomnika ni (409)');
  await call('/quotes/' + spread.data.id, { method: 'DELETE', token: rok });

  // v3.41: nastavitve (podjetje/banka, številčenje, prag donosnosti)
  const st0 = await call('/settings', { token: rok });
  ok(st0.status === 200 && st0.data.values && st0.data.meta.length >= 14, 'nastavitve: bere jih pisarna (' + st0.data.meta.length + ' polj)');
  ok(st0.data.values['company.iban'] && st0.data.sources && 'company.iban' in st0.data.sources, 'nastavitve: pri vsakem polju piše, od kod je');
  const stM = await call('/settings', { token: igor });
  ok(stM.status === 403, 'nastavitve: monter jih ne bere (' + stM.status + ')');
  const stP = await call('/settings', { method: 'PUT', token: petra, body: { values: { 'company.street': 'Testna 1' } } });
  ok(stP.status === 403, 'nastavitve: pisanje je omejeno na administratorja (' + stP.status + ')');
  const stBad = await call('/settings', { method: 'PUT', token: rok, body: { values: { 'company.iban': 'SI00 1111 2222' } } });
  ok(stBad.status === 400 && /mod 97/.test(stBad.data.error || ''), 'nastavitve: IBAN se preveri (mod 97)');
  const stPut = await call('/settings', { method: 'PUT', token: rok, body: { values: {
    'company.street': 'Savska cesta 7', 'money.min_order_eur': '350', 'money.travel_cost_eur': '60' } } });
  ok(stPut.status === 200 && stPut.data.changed.length === 3, 'nastavitve: sprememba se shrani (' + (stPut.data.changed || []).length + ')');
  const fin2 = await call('/finance/config', { token: rok });
  ok(fin2.data.company.street === 'Savska cesta 7', 'nastavitve: nov naslov gre na dokumente');
  const stBack = await call('/settings', { method: 'PUT', token: rok, body: { values: {
    'company.street': '', 'money.min_order_eur': '', 'money.travel_cost_eur': '' } } });
  ok(stBack.status === 200, 'nastavitve: prazno polje vrne vrednost iz okolja/privzeto');

  // v3.39: pripravljenost za izdelavo + finance config (UPN QR)
  const fin = await call('/finance/config', { token: rok });
  ok(fin.status === 200 && !!fin.data.company && !!fin.data.company.iban, 'finance: podatki prejemnika za UPN QR');
  ok(fin.data.company.street && fin.data.company.city && !!fin.data.company.purposeCode,
    'finance: ulica, kraj in koda namena so ločeni');
  const dc = await call('/clients', { method: 'POST', token: rok, body: { name: 'PG ready – stranka' } });
  const dp = await call('/projects', { method: 'POST', token: rok, body: { client_id: dc.data.id, title: 'PG ready – projekt' } });
  const dd = await call('/drawings', { method: 'POST', token: rok,
    body: { project_id: dp.data.id, title: 'PG ready – načrt', system: 'ograja', length_cm: 600, height_cm: 120 } });
  ok(dd.status === 201 && dd.data.ready === '', 'načrt: nov načrt nima potrditve');
  const dNo = await call('/drawings/' + dd.data.id + '/ready', { method: 'POST', token: rok, body: { skips: { izmera: '' } } });
  ok(dNo.status === 400, 'pripravljenost: izjema brez razloga je zavrnjena');
  // v3.40: posnetek izračuna ob potrditvi (list za delavnico se ne sme tiho spremeniti)
  const dBadSnap = await call('/drawings/' + dd.data.id + '/ready', { method: 'POST', token: rok,
    body: { skips: {}, snapshot: { rev: 1, model: { kosov: 1 } } } });
  ok(dBadSnap.status === 400, 'posnetek: brez modela rezov je zavrnjen (' + dBadSnap.status + ')');
  const dBigSnap = await call('/drawings/' + dd.data.id + '/ready', { method: 'POST', token: rok,
    body: { skips: {}, snapshot: { rev: 1, model: { bars: { x: 'y'.repeat(400001) } } } } });
  ok(dBigSnap.status === 413, 'posnetek: nad 400 kB je zavrnjen (' + dBigSnap.status + ')');
  const dOk = await call('/drawings/' + dd.data.id + '/ready', { method: 'POST', token: rok,
    body: { skips: { izmera: 'merjeno na papirju' }, snapshot: { rev: 1, model: { bars: { deska140: { barsCount: 5 } }, piecesCount: 12 } } } });
  ok(dOk.status === 201 && !!dOk.data.ready.at, 'pripravljenost: potrditev se shrani (' + dOk.status + ')');
  ok(!!(dOk.data.snapshot && dOk.data.snapshot.at), 'posnetek: strežnik zabeleži kdaj in kdo');
  const dAfter = (await call('/drawings', { token: rok })).data.find((x) => x.id === dd.data.id) || {};
  ok(/piecesCount/.test(dAfter.snapshot || ''), 'posnetek: model je shranjen na načrtu');
  const dPut = await call('/drawings/' + dd.data.id, { method: 'PUT', token: rok,
    body: { length_cm: 650, rev: 2, rev_note: 'PG test' } });
  ok(dPut.status === 200, 'načrt: sprememba z novo revizijo je dovoljena (' + dPut.status + ')');
  const dList = await call('/drawings', { token: rok });
  const dRow = dList.data.find((x) => x.id === dd.data.id) || {};
  ok((dRow.ready || '') === '', 'pripravljenost: nova revizija razveljavi potrditev');
  ok((dRow.snapshot || '') === '', 'posnetek: nova revizija počisti tudi posnetek');
  await call('/drawings/' + dd.data.id, { method: 'DELETE', token: rok });
  await call('/projects/' + dp.data.id, { method: 'DELETE', token: rok });
  await call('/clients/' + dc.data.id, { method: 'DELETE', token: rok });

  // pravice
  const forbidden = await call('/quotes', { method: 'POST', token: igor, body: { number: 'X', items: [] } });
  ok(forbidden.status === 403, 'monter ne more ustvariti ponudbe (403)');


  // ── v3.44 (F0): kanonični model konstrukcije ────────────────────────────────
  // Preverjamo samo, če strežnik to različico sploh ima. Dokler nova različica ni
  // objavljena, je 404 pričakovan in preizkus to pove, namesto da bi padel —
  // lažno rdeč smoke test bi skril prave napake.
  const cad = await call('/cad', { token: rok });
  if (cad.status === 404) {
    console.log('  · model konstrukcije: te različice strežnik še nima (preskočeno)');
  } else {
    ok(cad.status === 200 && Array.isArray(cad.data.items), 'model konstrukcije (seznam)');
    const one = (cad.data.items || [])[0];
    ok(!!one && one.parts > 0 && one.runs >= 1, 'model ima nize in elemente (' + (one ? one.parts : 0) + ')');
    ok(!!one && one.stale === false, 'model ni zastarel (hash se ujema z načrtom)');
    const detail = await call('/cad/' + (one ? one.id : 0), { token: rok });
    ok(detail.status === 200 && Array.isArray(detail.data.parts) && detail.data.parts.length > 0,
      'podrobnosti modela (' + (detail.data && detail.data.parts ? detail.data.parts.length : 0) + ' elementov)');
    // ID-ji morajo biti berljivi (P-A-3 za steber, deska140:K-01 za kos razreza) —
    // pri sistemih brez stebrov (fasada) stebrov ni, zato preverimo obliko ID-ja.
    const parts = detail.data.parts || [];
    const readable = parts.length > 0 && parts.every((p) => /^[A-Za-z0-9]+[-:][A-Za-z0-9-]+$/.test(p.part_id));
    ok(readable, 'elementi imajo berljive stabilne ID-je (' + (parts[0] ? parts[0].part_id : '—') + ')');
    const postItem = (cad.data.items || []).find((x) => x.system === 'ograja');
    if (postItem) {
      const pd = await call('/cad/' + postItem.id, { token: rok });
      const post = (pd.data.parts || []).find((p) => p.kind === 'post');
      ok(!!post && /^P-/.test(post.part_id), 'steber ima ID po nizu (' + (post ? post.part_id : '—') + ')');
    }
    ok((detail.data.derived || []).some((d) => d.kind === 'drawing' && d.status === 'fresh'), 'izpeljanka (risba) je sveža');
    const cadMonter = await call('/cad', { token: igor });
    ok(cadMonter.status === 403, 'monter modela ne vidi (403)');
  }

  // ── v3.46 (F2): 3D scena iz modela ─────────────────────────────────────────
  const cadList = await call('/cad', { token: rok });
  const first = (cadList.data && Array.isArray(cadList.data.items)) ? cadList.data.items[0] : null;
  if (first) {
    const sc = await call('/cad/' + first.id + '/scene', { token: rok });
    if (sc.status === 404) {
      console.log('  · 3D scena: te različice strežnik še nima (preskočeno)');
    } else {
      const detail = await call('/cad/' + first.id, { token: rok });
      const posts = ((detail.data && detail.data.parts) || []).filter((p) => p.kind === 'post').length;
      ok(sc.status === 200 && Array.isArray(sc.data.boxes) && sc.data.boxes.length > 0,
        '3D scena iz modela (' + (sc.data && sc.data.boxes ? sc.data.boxes.length : 0) + ' škatel)');
      ok(sc.data.counts && sc.data.counts.posts === posts,
        'stebri v 3D se ujemajo z modelom (' + (sc.data.counts ? sc.data.counts.posts : '?') + ')');
      ok(sc.data.extent && sc.data.extent.w > 0 && sc.data.extent.h > 0,
        'scena ima razpon (' + (sc.data.extent ? sc.data.extent.w + ' × ' + sc.data.extent.h + ' m' : '—') + ')');
      ok(sc.data.rev >= 1 && typeof sc.data.stale === 'boolean', 'scena pove revizijo in svežino (R' + sc.data.rev + ')');
      const scMonter = await call('/cad/' + first.id + '/scene', { token: igor });
      ok(scMonter.status === 403, 'monter scene ne vidi (403)');
    }
  }

  // ── v3.45 (F1): profili in palice iz baze ───────────────────────────────────
  // Preizkus ne spreminja podatkov: zavrnjena vrednost (400) in branje sta varna
  // tudi na produkciji, kjer smoke teče po objavi.
  const prof = await call('/profiles', { token: rok });
  if (prof.status === 404) {
    console.log('  · profili: te različice strežnik še nima (preskočeno)');
  } else {
    const plist = Array.isArray(prof.data) ? prof.data : (prof.data.items || []);
    ok(prof.status === 200 && plist.length >= 26, 'profili iz baze (' + plist.length + ')');
    const palica = plist.find((p) => p.key === 'deska140');
    ok(!!palica && palica.stock_len_mm > 0 && palica.eur_m > 0, 'deska140 ima dolžino palice in ceno ('
      + (palica ? palica.stock_len_mm + ' mm · ' + palica.eur_m + ' €/m' : '—') + ')');
    ok(plist.every((p) => p.key && p.code && p.family), 'vsak profil ima ključ, oznako in družino');
    ok(plist.filter((p) => p.source === 'baza').length === plist.length, 'profili se berejo iz baze, ne iz kode');
    const bad = await call('/profiles/deska140', { method: 'PUT', token: rok, body: { stock_len_mm: 50 } });
    ok(bad.status === 400, 'nesmiselna dolžina palice je zavrnjena (400)');
    const after = await call('/profiles', { token: rok });
    const same = (Array.isArray(after.data) ? after.data : (after.data.items || [])).find((p) => p.key === 'deska140');
    ok(same && palica && same.stock_len_mm === palica.stock_len_mm, 'zavrnjena vrednost baze ne spremeni');
    const profMonter = await call('/profiles', { token: igor });
    ok(profMonter.status === 403, 'monter profilov in cen ne vidi (403)');
  }

  // ── v3.47 (F3a): orodja nad modelom ───────────────────────────────────────
  // Predogled, kosovnica in zgodovina so branje; uporabo preizkusimo le z
  // neveljavnim vnosom, da na produkciji ne spremenimo nobene risbe.
  if (first) {
    const prev = await call('/cad/' + first.id + '/preview', { method: 'POST', token: rok, body: { tool: 'set_parameter', args: { field: 'length_cm', value: 99999 } } });
    if (prev.status === 404) {
      console.log('  · orodja nad modelom: te različice strežnik še nima (preskočeno)');
    } else {
      ok(prev.status === 200 && prev.data.valid === false, 'predogled zavrne nesmiselno mero');
      ok((prev.data.errors || []).length > 0, 'zavrnitev pove razlog (' + (prev.data.errors ? prev.data.errors[0] : '—') + ')');
      const prevOk = await call('/cad/' + first.id + '/preview', { method: 'POST', token: rok, body: { tool: 'set_parameter', args: { field: 'height_cm', value: 120 } } });
      ok(prevOk.status === 200 && typeof prevOk.data.valid === 'boolean' && Array.isArray(prevOk.data.diff),
        'predogled vrne razliko, nič ne zapiše');
      const bom = await call('/cad/' + first.id + '/bom', { token: rok });
      ok(bom.status === 200 && Array.isArray(bom.data.rows) && bom.data.rows.length > 0,
        'kosovnica iz modela (' + (bom.data.rows ? bom.data.rows.length : 0) + ' vrstic · ' + (bom.data.total_eur || 0) + ' €)');
      const hist = await call('/cad/' + first.id + '/tools', { token: rok });
      ok(hist.status === 200 && Array.isArray(hist.data.items), 'zgodovina orodij je na voljo (' + (hist.data.items ? hist.data.items.length : 0) + ')');
      const tMonter = await call('/cad/' + first.id + '/apply', { method: 'POST', token: igor, body: { tool: 'set_parameter', args: { field: 'height_cm', value: 120 } } });
      ok(tMonter.status === 403, 'monter orodij ne uporablja (403)');
      const after = await call('/cad/' + first.id, { token: rok });
      ok(after.data.construction && bom.data.rev === after.data.construction.rev,
        'predogled in kosovnica sta na reviziji modela (R' + (after.data.construction ? after.data.construction.rev : '?') + ')');
    }
  }

  // ── v3.48 (F5): DXF razrezni list ─────────────────────────────────────────
  if (first) {
    const res = await fetch(BASE + '/api/cad/' + first.id + '/dxf', { headers: { Authorization: 'Bearer ' + rok } });
    if (res.status === 404) {
      console.log('  · DXF: te različice strežnik še nima (preskočeno)');
    } else if (res.status === 409) {
      ok(true, 'DXF zavrnjen, ker je model zastarel (409) — žaga ne dobi starih mer');
    } else {
      const dxf = await res.text();
      ok(res.status === 200 && /application\/dxf/.test(String(res.headers.get('content-type'))), 'DXF je na voljo (' + Math.round(dxf.length / 1024) + ' kB)');
      ok(/AC1009/.test(dxf) && /\n70\n4\n/.test(dxf), 'DXF R12 v milimetrih');
      ok((dxf.match(/^LINE$/gm) || []).length > 20, 'DXF ima kose (' + (dxf.match(/^LINE$/gm) || []).length + ' črt)');
      ok(/R\d+\.dxf/.test(String(res.headers.get('content-disposition') || '')), 'ime datoteke pove revizijo');
      const mres = await fetch(BASE + '/api/cad/' + first.id + '/dxf', { headers: { Authorization: 'Bearer ' + igor } });
      ok(mres.status === 403, 'monter DXF ne vidi (403)');
    }
  }

  // ── v3.50 (F4): AI proračun in merjenje porabe ────────────────────────────
  // Samo branje. Zavrnjen vnos (400) ne zapiše ničesar, zato je varen tudi na
  // produkciji; opravila tu namenoma NE pošiljamo — to bi porabilo mesečno mejo.
  {
    const bud = await call('/ai/budget', { token: rok });
    if (bud.status === 404) {
      console.log('  · AI proračun: te različice strežnik še nima (preskočeno)');
    } else {
      ok(bud.status === 200 && /^\d{4}-\d{2}$/.test(String(bud.data.budget && bud.data.budget.period)),
        'AI proračun je berljiv (' + (bud.data.budget ? bud.data.budget.period : '?') + ')');
      ok(bud.data.provider && bud.data.provider.external === false, 'zunanjega ponudnika ni — odgovor to pove');
      const u = bud.data.usage || {};
      ok(typeof u.tasks === 'number' && typeof u.cost_eur === 'number',
        'poraba je izmerjena (' + (u.tasks || 0) + ' opravil, ' + (u.cost_eur || 0) + ' €)');
      ok(bud.data.limits && typeof bud.data.limits.remaining_tasks === 'number', 'meja in ostanek sta na voljo');
      const use = await call('/ai/usage', { token: rok });
      ok(use.status === 200 && Array.isArray(use.data.recent), 'zgodovina porabe je berljiva (' + ((use.data.recent || []).length) + ' vrstic)');
      const monter = await call('/ai/budget', { token: igor });
      ok(monter.status === 403, 'monter proračuna ne vidi (403)');
      const otherPut = await call('/ai/budget', { method: 'PUT', token: petra, body: { values: { limit_tasks: 5 } } });
      ok(otherPut.status === 403, 'mejo proračuna spreminja le administrator (druga vloga 403)');
      const bad = await call('/ai/budget', { method: 'PUT', token: rok, body: { values: { limit_eur: -1 } } });
      ok(bad.status === 400, 'negativna meja je zavrnjena (400) — nič se ne zapiše');
    }
  }

  // ── v3.52: pregled navodila, ki bi šlo k ponudniku (samo branje) ─────────
  if (first) {
    const pr = await call('/ai/prompt?construction_id=' + first.id + '&request=' + encodeURIComponent('višina 130'), { token: rok });
    if (pr.status === 404) {
      console.log('  · AI pregled navodila: te različice strežnik še nima (preskočeno)');
    } else {
      ok(pr.status === 200 && Array.isArray(pr.data.messages) && pr.data.messages.length === 2,
        'pregled navodila za model je na voljo (2 sporočili)');
      const txt = JSON.stringify(pr.data.messages);
      ok(!/€|IBAN|davčna/.test(txt), 'v navodilu ni denarja ali davčnih podatkov');
      ok(pr.data.brief && !/[–—-]\s*\S+$/.test(String(pr.data.brief.title || '')) ,
        'naslov v navodilu je brez imena stranke (' + (pr.data.brief ? pr.data.brief.title : '?') + ')');
      const pm = await call('/ai/prompt?construction_id=' + first.id, { token: igor });
      ok(pm.status === 403, 'monter pregleda navodila ne vidi (403)');
    }
  }

  // ── v3.53: preverjanje ključa zunanjega modela ───────────────────────────
  {
    const pr = await call('/ai/probe', { method: 'POST', token: rok, body: {} });
    if (pr.status === 404) {
      console.log('  · AI preverjanje ključa: te različice strežnik še nima (preskočeno)');
    } else if (pr.status === 400 && pr.data.code === 'ai_not_configured') {
      ok(/AI_API_KEY|AI_ENABLED/.test(String(pr.data.error || '')), 'brez ključa preverjanje nič ne pošlje in pove, kaj manjka');
    } else {
      ok(pr.status === 200, 'zunanji model je pripravljen — preverjanje ključa uspe');
    }
    const pm = await call('/ai/probe', { method: 'POST', token: petra, body: {} });
    ok(pm.status === 403, 'ključ preverja le administrator (druga vloga 403)');
  }

  // ── v3.54: 3D slika (SVG) in javna scena ─────────────────────────────────
  {
    const noauth = await fetch(BASE + '/api/cad/scene.svg?drawing=1');
    if (noauth.status === 404) {
      console.log('  · 3D slika: te različice strežnik še nima (preskočeno)');
    } else {
      ok(noauth.status === 401, '3D slika brez prijave ni dostopna (401)');
      // SVG ni JSON — beremo ga s surovim klicem (in s priloženim žetonom)
      const res = await fetch(BASE + '/api/cad/scene.svg?drawing=1', { headers: { Authorization: 'Bearer ' + rok } });
      const svgText = await res.text();
      if (res.status === 404) {
        console.log('  · 3D slika: za risbo 1 ni modela (preskočeno)');
      } else {
        ok(res.status === 200 && /^<svg/.test(svgText) && /data-rev="\d+"/.test(svgText),
          '3D slika nastane iz modela in nosi revizijo');
      }
      const badToken = await call('/public/quote/XXXXXXXXXXXXXXXXXXXXXXXX/scene');
      ok(badToken.status === 404, 'javna 3D scena z napačnim žetonom = 404');
    }
  }

  console.log(`\n${fail ? '✘' : '✅'} ${pass} uspešnih, ${fail} neuspešnih`);
  process.exit(fail ? 1 : 0);
})();
