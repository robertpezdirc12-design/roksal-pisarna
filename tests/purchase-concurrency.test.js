// SAMO za izolirano testno bazo: ustvari naročilnice in knjiži zalogo.
const assert = require('assert');
const crypto = require('crypto');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
async function call(path, token, method = 'GET', body) {
  const r = await fetch(BASE + '/api' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}
const key = () => crypto.randomBytes(16).toString('hex');
(async () => {
  const token = (await call('/auth/login', null, 'POST', { email: 'rok@roksal.si', password: 'demo123' })).body.token;
  assert.ok(token);
  // fiksni SKU: nov material v registru ne sme postati tarča prevzema tega testa
  const mat = (await call('/materials', token)).body.find((m) => m.sku === 'D140-BAR');
  assert.ok(mat, 'material D140-BAR obstaja');
  const stock = async () => Number((await call('/materials/' + mat.id, token)).body.stock);
  const create = async () => {
    const r = await call('/purchase_orders', token, 'POST', { request_key: key(), items: [{ material_id: mat.id, name: 'TEST dirka', qty: 10, price: 1, unit: 'kos' }] });
    assert.strictEqual(r.status, 201); return r.body;
  };
  const receive = po => call(`/purchase_orders/${po.id}/receive`, token, 'POST', { request_key: key(), lines: [{ id: po.items[0].id, qty: 3 }] });
  {
    const po = await create(), before = await stock();
    const [rec, del] = await Promise.all([receive(po), call(`/purchase_orders/${po.id}`, token, 'DELETE')]);
    assert.ok((rec.status === 200 && del.status === 409) || (rec.status === 404 && del.status === 200), `prevzem/brisanje: ${rec.status}/${del.status}`);
    assert.strictEqual(await stock(), before + (rec.status === 200 ? 3 : 0));
  }
  {
    const po = await create(), before = await stock();
    const [rec, cancel] = await Promise.all([receive(po), call(`/purchase_orders/${po.id}/cancel`, token, 'POST', {})]);
    assert.strictEqual(cancel.status, 200);
    assert.ok([200,409].includes(rec.status));
    const after = (await call(`/purchase_orders/${po.id}`, token)).body;
    assert.strictEqual(after.status, 'preklicano');
    assert.strictEqual(Number(after.items[0].received_qty), rec.status === 200 ? 3 : 0);
    assert.strictEqual(await stock(), before + (rec.status === 200 ? 3 : 0));
    assert.strictEqual((await call(`/purchase_orders/${po.id}/receive`, token, 'POST', { request_key: key(), lines: [{ id: po.items[0].id, qty: 1 }] })).status, 409);
  }
  {
    const po = await create(), before = await stock();
    const [rec, edit] = await Promise.all([receive(po), call(`/purchase_orders/${po.id}`, token, 'PUT', { items: [{ material_id: mat.id, name: 'TEST nova', qty: 8, price: 1 }] })]);
    assert.ok((rec.status === 200 && edit.status === 409) || (rec.status === 400 && edit.status === 200), `prevzem/urejanje: ${rec.status}/${edit.status}`);
    const after = (await call(`/purchase_orders/${po.id}`, token)).body;
    assert.strictEqual(await stock(), before + (rec.status === 200 ? 3 : 0));
    assert.strictEqual(Number(after.items[0].received_qty), rec.status === 200 ? 3 : 0);
    assert.strictEqual((await call(`/purchase_orders/${po.id}`, token, 'PUT', { items: [{ name: 'ponaredba', qty: 10, price: 1, received_qty: 5 }] })).status, 400);
  }
  {
    const po = await create();
    assert.strictEqual((await call(`/purchase_orders/${po.id}/close`, token, 'POST', {})).status, 409);
    assert.strictEqual((await call(`/purchase_orders/${po.id}/issue`, token, 'POST', {})).status, 200);
    assert.strictEqual((await call(`/purchase_orders/${po.id}`, token, 'PUT', { note: 'sprememba poslane' })).status, 409);
    assert.strictEqual((await call(`/purchase_orders/${po.id}`, token, 'DELETE')).status, 409);
    const received = await call(`/purchase_orders/${po.id}/receive`, token, 'POST', { request_key: key(), lines: [{ id: po.items[0].id, qty: 10 }] });
    assert.strictEqual(received.status, 200);
    assert.strictEqual((await call(`/purchase_orders/${po.id}/close`, token, 'POST', {})).status, 200);
    assert.strictEqual((await call(`/purchase_orders/${po.id}/cancel`, token, 'POST', {})).status, 409);
  }
  console.log('✅ Naročilnice: sočasno urejanje, brisanje, preklic in preverjeni prehodi.');
})().catch(e => { console.error('❌', e); process.exitCode = 1; });
