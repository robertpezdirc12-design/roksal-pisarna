// Zagnati le proti izolirani testni bazi; ustvarja in briše testna vračila.
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
async function call(path, token, method = 'GET', body) {
  const res = await fetch(BASE + '/api' + path, { method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
(async () => {
  const token = (await call('/auth/login', null, 'POST', { email: 'rok@roksal.si', password: 'demo123' })).body.token;
  assert.ok(token, 'potrebna je izolirana demo baza');
  const made = [];
  try {
    const create = async (data) => {
      const r = await call('/material_returns', token, 'POST', data);
      assert.strictEqual(r.status, 201); made.push(r.body.id); return r.body;
    };
    const missing = await create({ name: 'test-invalid-quantity', qty: 0 });
    const failed = await call(`/material_returns/${missing.id}/book`, token, 'POST', {});
    assert.strictEqual(failed.status, 400);
    assert.strictEqual((await call(`/material_returns/${missing.id}`, token)).body.status, 'za_knjizenje', 'napaka razveljavi status');
    const manual = await create({ name: 'test-manual-return', qty: 2 });
    const bypass = await call(`/material_returns/${manual.id}`, token, 'PUT', { status: 'knjizeno' });
    assert.strictEqual(bypass.status, 409, 'običajni PUT ne sme knjižiti');
    assert.strictEqual((await call(`/material_returns/${manual.id}/book`, token, 'POST', {})).status, 200);
    assert.strictEqual((await call(`/material_returns/${manual.id}/book`, token, 'POST', {})).status, 409);
    assert.strictEqual((await call(`/material_returns/${manual.id}`, token, 'PUT', { note: 'sprememba' })).status, 409);
    console.log('✅ Vračila: rollback, preprečevanje obvoda in ponovnega knjiženja.');
  } finally {
    for (const id of made) await call(`/material_returns/${id}`, token, 'DELETE');
  }
})().catch(e => { console.error('❌', e); process.exitCode = 1; });
