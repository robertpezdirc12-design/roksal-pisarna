// v3.20.2: vračila materiala knjiži pisarna ALI računovodstvo; monter ne, brisanje ostane pisarni.
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

async function call(path, token, method = 'GET', body) {
  const r = await fetch(BASE + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let data = null;
  try { data = await r.json(); } catch (e) { data = null; }
  return { status: r.status, data };
}

(async () => {
  const login = async (email) => (await call('/auth/login', null, 'POST', { email, password: 'demo123' })).data;
  const rok = await login('rok@roksal.si');
  const petra = await login('petra@roksal.si');
  const igor = await login('igor@roksal.si');
  assert.ok(rok.token && petra.token && igor.token, 'Potrebna je lokalna demo baza');
  assert.strictEqual(petra.user.role, 'racunovodja', 'Petra je računovodstvo');
  assert.strictEqual(igor.user.role, 'monter', 'Igor je monter');

  const made = [];
  const newReturn = async (name) => {
    const r = await call('/material_returns', igor.token, 'POST', { project_id: 3, name, qty: 1, unit: 'kos' });
    assert.strictEqual(r.status, 201, 'monter vpiše vračilo');
    made.push(r.data.id);
    return r.data;
  };

  // 1) računovodstvo knjiži
  const a = await newReturn('TEST v3.20.2 — računovodstvo');
  const booked = await call(`/material_returns/${a.id}/book`, petra.token, 'POST', {});
  assert.strictEqual(booked.status, 200, 'računovodstvo sme knjižiti (200)');
  assert.strictEqual(booked.data.status, 'knjizeno', 'vračilo je knjiženo');
  assert.ok(booked.data.booked_at, 'zabeležen čas knjiženja');
  assert.strictEqual(String(booked.data.booked_by).includes('Petra'), true, 'zabeleženo, kdo je knjižil');
  console.log('  ✔ računovodstvo knjiži vračilo (' + booked.data.booked_by + ')');

  // 2) ponovno knjiženje istega vračila → 409 (ne dvojne zaloge)
  const again = await call(`/material_returns/${a.id}/book`, petra.token, 'POST', {});
  assert.strictEqual(again.status, 409, 'drugo knjiženje je zavrnjeno');
  console.log('  ✔ ponovno knjiženje zavrnjeno (409)');

  // 3) monter ne knjiži
  const b = await newReturn('TEST v3.20.2 — monter');
  const denied = await call(`/material_returns/${b.id}/book`, igor.token, 'POST', {});
  assert.strictEqual(denied.status, 403, 'monter ne knjiži (403)');
  console.log('  ✔ monter ne knjiži (403)');

  // 4) računovodstvo ne briše; brisanje ostane pisarni
  const noDelete = await call(`/material_returns/${b.id}`, petra.token, 'DELETE');
  assert.strictEqual(noDelete.status, 403, 'računovodstvo ne briše vračila (403)');
  console.log('  ✔ računovodstvo ne briše vračila (403)');

  // 5) pisarna pospravi
  for (const id of made) {
    const del = await call(`/material_returns/${id}`, rok.token, 'DELETE');
    assert.strictEqual(del.status, 200, 'pisarna počisti testno vračilo');
  }
  console.log('✅ v3.20.2 — knjiženje vračil po vlogah: v redu');
})().catch((e) => { console.error('✘ ' + e.message); process.exit(1); });
