// Samo za izolirano testno bazo: ustvari in briše testne naročilnice.
const assert = require('assert');
const crypto = require('crypto');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const key = () => crypto.randomBytes(16).toString('hex');
async function call(path, token, method = 'GET', body) {
  const r = await fetch(BASE + '/api' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}
(async () => {
  const office = (await call('/auth/login', null, 'POST', { email: 'rok@roksal.si', password: 'demo123' })).body.token;
  const monter = (await call('/auth/login', null, 'POST', { email: 'igor@roksal.si', password: 'demo123' })).body.token;
  assert.ok(office && monter);
  // fiksni SKU: nov material v registru ne sme postati tarča tega testa
  const mat = (await call('/materials', office)).body.find((m) => m.sku === 'D140-BAR');
  assert.ok(mat, 'material D140-BAR obstaja');
  const item = { material_id: mat.id, name: 'TEST ustvarjanje', qty: 1, price: 1 };
  const same = { request_key: key(), items: [item] };
  assert.strictEqual((await call('/purchase_orders', office, 'POST', { items: [item] })).status, 400);
  assert.strictEqual((await call('/purchase_orders', monter, 'POST', same)).status, 403);
  const twin = await Promise.all([call('/purchase_orders', office, 'POST', same), call('/purchase_orders', office, 'POST', same)]);
  assert.deepStrictEqual(twin.map(r => r.status), [201, 201]);
  assert.deepStrictEqual(twin[0].body, twin[1].body);
  assert.strictEqual((await call('/purchase_orders', office, 'POST', { ...same, items: [{ ...item, qty: 2 }] })).status, 409);
  const concurrent = await Promise.all(Array.from({ length: 12 }, () => call('/purchase_orders', office, 'POST', { request_key: key(), items: [item] })));
  assert.ok(concurrent.every(r => r.status === 201), JSON.stringify(concurrent.filter(r => r.status !== 201)));
  assert.strictEqual(new Set(concurrent.map(r => r.body.number)).size, 12, 'različne številke sočasnih naročilnic');
  const seq = concurrent.map(r => Number(r.body.number.split('-').pop())).sort((a,b) => a-b);
  const largest = concurrent.find(r => Number(r.body.number.split('-').pop()) === seq[seq.length-1]);
  assert.strictEqual((await call('/purchase_orders/' + largest.body.id, office, 'DELETE')).status, 200);
  const next = await call('/purchase_orders', office, 'POST', { request_key: key(), items: [item] });
  assert.strictEqual(next.status, 201);
  assert.ok(Number(next.body.number.split('-').pop()) > seq[seq.length-1], 'številka se po brisanju ne ponovi');
  const year = new Date().getFullYear(), customSeq = Number(next.body.number.split('-').pop()) + 100, customNumber = `NAR-${year}-${customSeq}`;
  const custom = await call('/purchase_orders', office, 'POST', { request_key: key(), number: customNumber, items: [item] });
  assert.strictEqual(custom.status, 201, 'ročno številko je mogoče dodeliti');
  assert.strictEqual((await call('/purchase_orders/' + custom.body.id, office, 'DELETE')).status, 200);
  assert.strictEqual((await call('/purchase_orders', office, 'POST', { request_key: key(), number: customNumber, items: [item] })).status, 409, 'ročno številko po brisanju zavrnemo');
  const afterCustom = await call('/purchase_orders', office, 'POST', { request_key: key(), items: [item] });
  assert.ok(Number(afterCustom.body.number.split('-').pop()) > customSeq);
  const allBefore = (await call('/purchase_orders', office)).body.length;
  const bad = await call('/purchase_orders', office, 'POST', { request_key: key(), items: [item, { ...item, material_id: 999999999 }] });
  assert.strictEqual(bad.status, 400);
  assert.strictEqual((await call('/purchase_orders', office)).body.length, allBefore, 'napaka druge postavke razveljavi celo naročilnico');
  const duplicate = await call('/purchase_orders', office, 'POST', { request_key: key(), number: next.body.number, items: [item] });
  assert.strictEqual(duplicate.status, 409);
  console.log('✅ Ustvarjanje: enolične številke, ponovitev, rollback in pravice.');
})().catch(e => { console.error('❌', e); process.exitCode = 1; });
