// SAMO za izolirano testno bazo: test spreminja zalogo in naročilnice.
const assert = require('assert');
const crypto = require('crypto');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
async function call(path, token, method = 'GET', body) {
  const res = await fetch(BASE + '/api' + path, { method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
const key = () => crypto.randomBytes(16).toString('hex');
(async () => {
  const office = (await call('/auth/login', null, 'POST', { email: 'rok@roksal.si', password: 'demo123' })).body.token;
  const monter = (await call('/auth/login', null, 'POST', { email: 'igor@roksal.si', password: 'demo123' })).body.token;
  assert.ok(office && monter, 'potrebna je izolirana demo baza');
  // fiksni SKU: prevzem ne sme knjižiti na material, ki ga doda nova izdaja
  const material = (await call('/materials', office)).body.find((m) => m.sku === 'D140-BAR');
  assert.ok(material, 'material D140-BAR obstaja');
  const initial = Number(material.stock);
  const order = await call('/purchase_orders', office, 'POST', { request_key: key(), items: [{ material_id: material.id, name: 'TEST-PREVZEM', qty: 10, unit: 'kos' }] });
  assert.strictEqual(order.status, 201);
  const id = order.body.id, item = order.body.items[0].id, url = `/purchase_orders/${id}/receive`;
  const first = { request_key: key(), lines: [{ id: item, qty: 3 }] };
  assert.strictEqual((await call(url, monter, 'POST', first)).status, 403);
  assert.strictEqual((await call(url, office, 'POST', { lines: first.lines })).status, 400);
  const same = await Promise.all([call(url, office, 'POST', first), call(url, office, 'POST', first)]);
  assert.deepStrictEqual(same.map(r => r.status), [200, 200]);
  assert.deepStrictEqual(same[0].body, same[1].body, 'enak ključ vrne enak rezultat');
  assert.strictEqual(Number((await call('/materials/' + material.id, office)).body.stock), initial + 3, 'en ključ knjiži samo enkrat');
  assert.strictEqual((await call(url, office, 'POST', { ...first, lines: [{ id: item, qty: 4 }] })).status, 409);
  const competing = await Promise.all([1,2].map(() => call(url, office, 'POST', { request_key: key(), lines: [{ id: item, qty: 6 }] })));
  assert.deepStrictEqual(competing.map(r => r.status).sort(), [200, 409], 'sočasni različni prevzemi ne presežejo količine');
  assert.strictEqual(Number((await call('/materials/' + material.id, office)).body.stock), initial + 9);
  const invalid = await call(url, office, 'POST', { request_key: key(), lines: [{ id: item, qty: 1 }, { id: 999999999, qty: 1 }] });
  assert.strictEqual(invalid.status, 400);
  assert.strictEqual(Number((await call('/materials/' + material.id, office)).body.stock), initial + 9, 'napaka razveljavi prejšnjo vrstico');
  const last = { request_key: key(), lines: [{ id: item, qty: 1 }] };
  assert.strictEqual((await call(url, office, 'POST', last)).body.status, 'prejeto');
  assert.strictEqual((await call(url, office, 'POST', last)).status, 200, 'ponovitev deluje tudi po zaključenem prevzemu');
  assert.strictEqual(Number((await call('/materials/' + material.id, office)).body.stock), initial + 10);
  console.log('✅ Prevzemi: ponavljanje, sočasnost, presežek, rollback, pravice.');
})().catch(e => { console.error('❌', e); process.exitCode = 1; });
