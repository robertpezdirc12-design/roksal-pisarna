// Testiraj samo na lokalni demo bazi, ne na produkciji.
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
async function request(path, token, body) {
  const r = await fetch(BASE + '/api' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, data: await r.json() };
}
(async () => {
  const office = (await request('/auth/login', null, { email: 'rok@roksal.si', password: 'demo123' })).data.token;
  const monter = (await request('/auth/login', null, { email: 'igor@roksal.si', password: 'demo123' })).data.token;
  assert.ok(office && monter, 'Potrebna je lokalna demo baza');
  for (const resource of ['projects', 'clients', 'schedule', 'time_entries', 'field_reports', 'field_messages', 'measurements', 'sketches', 'material_returns', 'warranty_claims']) {
    const all = (await request('/' + resource, office)).data;
    const mine = (await request('/' + resource, monter)).data;
    assert.ok(Array.isArray(all) && Array.isArray(mine), resource);
    const allowed = new Set(mine.map(r => String(r.id)));
    const other = all.find(r => !allowed.has(String(r.id)));
    if (other) assert.strictEqual((await request(`/${resource}/${other.id}`, monter)).status, 404, resource + ': tuji zapis');
    if (mine.length) {
      const detail = await request(`/${resource}/${mine[0].id}`, monter);
      assert.strictEqual(detail.status, 200, resource + ': lasten zapis');
      if (resource === 'projects') assert.ok(!('budget' in detail.data), 'proračun ni viden');
      if (resource === 'clients') assert.ok(!('notes' in detail.data), 'opombe niso vidne');
    }
  }
  const materials = (await request('/materials', monter)).data;
  assert.ok(materials.length);
  const detail = await request('/materials/' + materials[0].id, monter);
  assert.strictEqual(detail.status, 200);
  assert.ok(!('price' in detail.data) && !('cost' in detail.data), 'cene niso vidne');
  const adjust = await request('/materials/' + materials[0].id + '/adjust', monter, { delta: 1, request_key: 'access_test_stock_123456' });
  assert.strictEqual(adjust.status, 200);
  assert.ok(!('price' in adjust.data) && !('cost' in adjust.data), 'cene niso vidne po prilagoditvi');
  assert.strictEqual((await request('/materials/' + materials[0].id + '/adjust', monter, { delta: 'ni število' })).status, 400);
  const orders = (await request('/purchase_orders', office)).data;
  const order = orders.find(o => ['poslano', 'delno_prejeto'].includes(o.status));
  assert.ok(order, 'potrebna je odprta demo naročilnica');
  const before = (await request('/purchase_orders/' + order.id, office)).data;
  const item = before.items.find(i => Number(i.qty) > Number(i.received_qty));
  assert.ok(item, 'potrebna je neprevzeta postavka');
  const invalid = await request('/purchase_orders/' + order.id + '/receive', office, { request_key: 'access_test_request_123456', lines: [
    { id: item.id, qty: 1 }, { id: 999999999, qty: 1 },
  ] });
  assert.strictEqual(invalid.status, 400, 'neveljavna vrstica vrne napako');
  const after = (await request('/purchase_orders/' + order.id, office)).data;
  assert.strictEqual(after.items.find(i => i.id === item.id).received_qty, item.received_qty, 'neveljaven prevzem ne spremeni prejšnje vrstice');
  console.log('✅ Omejitve podrobnosti in validacija prevzema delujejo.');
})().catch(e => { console.error('❌', e); process.exitCode = 1; });
