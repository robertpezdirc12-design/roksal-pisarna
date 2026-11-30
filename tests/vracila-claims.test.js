/* ── v3.8: vračilo materiala in garancijske prijave (API) ───────────────────
   Preveri celoten tok brez brskalnika:
     1. monter vpiše ostanek materiala → zapis je »za knjiženje«,
     2. monter odda garancijsko prijavo → dobi številko GP-letnik-zaporedna,
     3. monter prijave ne more rešiti (403) — to dela pisarna,
     4. pisarna prijavo reši (status + rešitev + kdo/kdaj),
     5. pisarna vračilo knjiži v zalogo in material se poveča,
     6. test za sabo počisti (briše svoje zapise in vrne zalogo).
   Zaženi: BASE=http://127.0.0.1:3000 node tests/vracila-claims.test.js            */
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

async function call(path, { token, method = 'GET', body } = {}) {
  const r = await fetch(BASE + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { json = text; }
  return { status: r.status, body: json };
}
const login = async (email) => {
  const r = await call('/auth/login', { method: 'POST', body: { email, password: 'demo123' } });
  assert.strictEqual(r.status, 200, `prijava ${email}`);
  return r.body.token;
};

(async () => {
  const monter = await login('igor@roksal.si');
  const office = await login('rok@roksal.si');
  const stamp = Date.now().toString().slice(-5);
  const cleanup = { claim: null, returns: [], materialBefore: null, materialId: null };

  try {
    // 0) material, na katerega bomo knjižili
    const mats = await call('/materials', { token: office });
    assert.strictEqual(mats.status, 200);
    const mat = mats.body.find((m) => m.sku === 'DS-KOS') || mats.body[0];
    assert.ok(mat, 'v skladišču mora biti vsaj en material');
    cleanup.materialId = mat.id;
    cleanup.materialBefore = Number(mat.stock) || 0;

    // 1) monter vpiše vračilo
    const vr = await call('/material_returns', {
      token: monter, method: 'POST',
      body: { project_id: 3, material_id: mat.id, name: mat.name, qty: 4, unit: mat.unit || 'kos', note: 'test ' + stamp },
    });
    assert.strictEqual(vr.status, 201, 'monter sme vpisati vračilo');
    cleanup.returns.push(vr.body.id);
    assert.strictEqual(vr.body.status, 'za_knjizenje', 'novo vračilo čaka na knjiženje');
    assert.ok(vr.body.created_by, 'zapiše se, kdo je vpisal');
    console.log('  ✔ monter vpiše vračilo materiala (za knjiženje)');

    // monter vračila ne sme knjižiti sam
    const vrPut = await call(`/material_returns/${vr.body.id}`, {
      token: monter, method: 'PUT', body: { ...vr.body, status: 'knjizeno' },
    });
    assert.strictEqual(vrPut.status, 403, 'monter ne knjiži vračila');
    console.log('  ✔ monter vračila ne more knjižiti (403)');

    // 2) monter odda garancijsko prijavo
    const cl = await call('/warranty_claims', {
      token: monter, method: 'POST',
      body: { project_id: 3, gl_number: 'GL-TEST-1', kind: 'material', description: 'Test prijava ' + stamp, photos: '[]' },
    });
    assert.strictEqual(cl.status, 201, 'monter sme vpisati prijavo');
    cleanup.claim = cl.body.id;
    assert.ok(/^GP-\d{4}-\d{3}$/.test(cl.body.number), 'številka prijave je GP-letnik-zaporedna: ' + cl.body.number);
    assert.strictEqual(cl.body.status, 'nova', 'nova prijava je v stanju »nova«');
    assert.ok(cl.body.date, 'datum prijave se vpiše sam');
    console.log(`  ✔ monter odda prijavo ${cl.body.number} (status nova)`);

    // monter prijave ne rešuje
    const clPut = await call(`/warranty_claims/${cl.body.id}`, {
      token: monter, method: 'PUT', body: { ...cl.body, status: 'resena', resolution: 'x' },
    });
    assert.strictEqual(clPut.status, 403, 'monter ne rešuje prijave');
    console.log('  ✔ monter prijave ne more rešiti (403)');

    // 3) pisarna vzame prijavo v obdelavo
    const taken = await call(`/warranty_claims/${cl.body.id}`, {
      token: office, method: 'PUT',
      body: { ...cl.body, status: 'v_obdelavi' },
    });
    assert.strictEqual(taken.body.status, 'v_obdelavi', 'pisarna prevzame prijavo');
    console.log('  ✔ pisarna prijavo prevzame (v obdelavi)');

    // 4) pisarna knjiži vračilo v zalogo
    const deniedBook = await call(`/material_returns/${vr.body.id}/book`, { token: monter, method: 'POST', body: {} });
    assert.strictEqual(deniedBook.status, 403, 'monter ne more knjižiti');
    const attempts = await Promise.all([1, 2].map(() => call(`/material_returns/${vr.body.id}/book`, {
      token: office, method: 'POST', body: {},
    })));
    assert.deepStrictEqual(attempts.map(r => r.status).sort(), [200, 409], 'sočasni zahtevi knjižita le enkrat');
    assert.strictEqual(attempts.find(r => r.status === 200).body.status, 'knjizeno');
    const after = (await call('/materials', { token: office })).body.find((m) => m.id === mat.id);
    assert.strictEqual(Number(after.stock), cleanup.materialBefore + 4, 'zaloga se poveča za vrnjeno količino');
    console.log(`  ✔ knjiženje: ${mat.sku} ${cleanup.materialBefore} → ${after.stock} ${mat.unit || ''}`);

    // 4b) obvestilo stranki + javna povezava (v3.9)
    const ntDenied = await call(`/warranty_claims/${cl.body.id}/notify`, { token: monter, method: 'POST', body: {} });
    assert.strictEqual(ntDenied.status, 403, 'monter ne pošilja obvestil stranki');
    const ntNoMail = await call(`/warranty_claims/${cl.body.id}/notify`, { token: office, method: 'POST', body: {} });
    if (ntNoMail.status === 400) assert.ok(/e-pošte/.test(ntNoMail.body.error || ''), 'brez naslovnika javi, da manjka e-pošta');
    const nt = await call(`/warranty_claims/${cl.body.id}/notify`, {
      token: office, method: 'POST',
      body: { recipient: 'stranka@example.com', subject: 'Vaša prijava je v obdelavi', body: 'Spoštovani, prijavo smo prevzeli v obdelavo.' },
    });
    assert.ok([200, 201].includes(nt.status), 'pisarna pošlje obvestilo: ' + JSON.stringify(nt.body).slice(0, 120));
    assert.ok(nt.body.token && nt.body.path.startsWith('/prijava.html?t='), 'dobi javno povezavo');
    assert.ok(nt.body.delivered !== undefined, 'zabeleži, ali je bilo sporočilo dostavljeno');
    const pub = await call('/public/claim/' + nt.body.token);
    assert.strictEqual(pub.status, 200, 'javna stran prijave dostopna brez prijave');
    assert.strictEqual(pub.body.number, cl.body.number);
    assert.strictEqual(pub.body.status, 'v_obdelavi');
    assert.ok(Array.isArray(pub.body.photos), 'fotografije so seznam');
    assert.ok(pub.body.company && pub.body.company.name, 'na strani so podatki podjetja');
    assert.ok(!pub.body.notified_at, 'demo ne pomeni poslanega obvestila');
    const badTok = await call('/public/claim/xyz-123');
    assert.strictEqual(badTok.status, 404, 'neveljaven žeton vrne 404');
    console.log(`  ✔ obvestilo stranki → ${nt.body.path.slice(0, 24)}… (javna stran brez prijave)`);

    // 4c) opomnik stranki (v3.10) — zabeleži se, po rešitvi ni več smiseln
    const rem = await call(`/warranty_claims/${cl.body.id}/notify`, {
      token: office, method: 'POST', body: { kind: 'opomnik', recipient: 'stranka@example.com' },
    });
    assert.ok([200, 201].includes(rem.status), 'opomnik se pošlje: ' + JSON.stringify(rem.body).slice(0, 120));
    assert.strictEqual(rem.body.kind, 'opomnik');
    assert.strictEqual(Number(rem.body.reminder_count), 0, 'demo se ne šteje kot poslani opomnik');
    assert.ok(!rem.body.reminded_at, 'demo ne zabeleži datuma poslanega opomnika');
    assert.ok(rem.body.sms.includes('/prijava.html?t='), 'kratko besedilo za SMS vsebuje povezavo');
    console.log(`  ✔ opomnik stranki (${rem.body.reminder_count}×) + besedilo za SMS`);

    // 3b) pisarna prijavo reši
    const solved = await call(`/warranty_claims/${cl.body.id}`, {
      token: office, method: 'PUT',
      body: { ...cl.body, status: 'resena', resolution: 'Zamenjani dve deski.', resolved_at: '2026-11-29 12:00:00', resolved_by: 'Rok Sal' },
    });
    assert.strictEqual(solved.status, 200);
    assert.strictEqual(solved.body.status, 'resena');
    assert.strictEqual(solved.body.resolution, 'Zamenjani dve deski.');
    console.log('  ✔ pisarna prijavo reši (status + rešitev + kdo)');

    const pubSolved = await call('/public/claim/' + nt.body.token);
    assert.strictEqual(pubSolved.body.status, 'resena', 'javna stran pokaže rešitev');
    assert.strictEqual(pubSolved.body.resolution, 'Zamenjani dve deski.');
    const remSolved = await call(`/warranty_claims/${cl.body.id}/notify`, {
      token: office, method: 'POST', body: { kind: 'opomnik', recipient: 'stranka@example.com' },
    });
    assert.strictEqual(remSolved.status, 409, 'za rešeno prijavo opomnika ni več');
    const claimAfter = (await call('/warranty_claims', { token: office })).body.find((x) => x.id === cl.body.id);
    assert.strictEqual(Number(claimAfter.reminder_count), 0, 'demo ne poveča števca');
    assert.ok(claimAfter.notify_token, 'žeton ostane po popravkih prijave');
    console.log('  ✔ javna stran pokaže rešitev; opomnik po rešitvi ni več mogoč (409)');

    // 5) monter vidi svoja vračila/prijave
    const mine = await call('/warranty_claims', { token: monter });
    assert.strictEqual(mine.status, 200);
    assert.ok(Array.isArray(mine.body));
    console.log(`  ✔ monter vidi ${mine.body.length} prijav svojih objektov`);
  } finally {
    // čiščenje: zapisi testa ne smejo ostati v evidenci
    if (cleanup.claim) await call(`/warranty_claims/${cleanup.claim}`, { token: office, method: 'DELETE' });
    for (const id of cleanup.returns) await call(`/material_returns/${id}`, { token: office, method: 'DELETE' });
    if (cleanup.materialId) {
      const mats = await call('/materials', { token: office });
      const m = mats.body.find((x) => x.id === cleanup.materialId);
      if (m && Number(m.stock) !== cleanup.materialBefore) {
        await call(`/materials/${m.id}/adjust`, { token: office, method: 'POST', body: { delta: cleanup.materialBefore - Number(m.stock), request_key: 'cleanup_stock_' + Date.now() + '_' + Math.random().toString(36).slice(2) } });
      }
    }
  }
  console.log('\n✅ v3.8: vračilo materiala + garancijske prijave — v redu');
})().catch((e) => { console.error('❌ FAIL:', e.message); process.exit(1); });
