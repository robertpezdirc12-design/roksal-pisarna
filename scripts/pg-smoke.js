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
  const vrBook = await call('/material_returns/' + vr.data.id, { method: 'PUT', token: rok,
    body: { ...vr.data, status: 'knjizeno', booked_by: 'Rok Sal' } });
  ok(vrBook.data.status === 'knjizeno', 'pisarna knjiži vračilo');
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
  const pubClaim = await call('/public/claim/' + nt.data.token);
  ok(pubClaim.status === 200 && pubClaim.data.number === wc.data.number, 'javna stran prijave brez prijave (' + (pubClaim.data.number || '—') + ')');
  ok(pubClaim.data.status === 'nova', 'javna stran pokaže stanje (nova)');
  ok(!!pubClaim.data.notified_at, 'zabeležen čas obvestila stranki');
  const bad = await call('/public/claim/neobstaja-123');
  ok(bad.status === 404, 'neveljaven žeton → 404');

  // v3.10: opomnik stranki + stanje poštnika
  const rem = await call('/warranty_claims/' + wc.data.id + '/notify', { method: 'POST', token: rok,
    body: { kind: 'opomnik', recipient: 'stranka@example.com' } });
  ok([200, 201].includes(rem.status) && rem.data.kind === 'opomnik', 'opomnik stranki (vrsta opomnik)');
  ok(Number(rem.data.reminder_count) === 1 && !!rem.data.reminded_at, 'opomnik se zabeleži (štetje + datum)');
  ok(!!rem.data.sms && rem.data.url && rem.data.sms.indexOf('/prijava.html?t=') > 0, 'kratko besedilo za SMS vsebuje povezavo');
  const mail = await call('/mail/status', { token: rok });
  ok(['demo', 'webhook', 'resend'].includes(mail.data.channel), 'stanje poštnika (' + mail.data.channel + ')');
  const ds = await call('/dashboard', { token: rok });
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
  const adj = await call('/materials/' + mat.id + '/adjust', { method: 'POST', token: rok, body: { delta: 5 } });
  ok(adj.data.stock === mat.stock + 5, 'zaloga +5 → ' + adj.data.stock);
  await call('/materials/' + mat.id + '/adjust', { method: 'POST', token: rok, body: { delta: -5 } });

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
  ok([200, 201].includes(qr.status) && Number(qr.data.reminder_count) === 1, 'opomnik ponudbi (' + (qr.data.delivered || '—') + ')');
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

  // pravice
  const forbidden = await call('/quotes', { method: 'POST', token: igor, body: { number: 'X', items: [] } });
  ok(forbidden.status === 403, 'monter ne more ustvariti ponudbe (403)');

  console.log(`\n${fail ? '✘' : '✅'} ${pass} uspešnih, ${fail} neuspešnih`);
  process.exit(fail ? 1 : 0);
})();
