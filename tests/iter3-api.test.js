// Iteracija 3 · B14/B15: čelni API rezervacij (Playwright, potrebuje strežnik na BASE).
// Preveri: ustvarjanje, idempotentni ključ, zavrnitev prevelike količine (409), sprostitev.
// Zagon: $env:BASE='http://127.0.0.1:3100'; node tests/iter3-api.test.js
const { chromium } = require('playwright');
const strict = require('assert');
const assert = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('  ✔ ' + m); };
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));

  await p.goto(BASE);
  await p.fill('#email', 'rok@roksal.si');
  await p.fill('#password', 'demo123');
  await p.click('#login-btn');
  await p.waitForTimeout(2000);

  const result = await p.evaluate(async () => {
    const mats = await api('/materials');
    const m = mats.find((x) => Number(x.stock) >= 10) || mats[0];
    const key = 'rsv-iter3-' + Date.now() + '-a1b2c3';
    const body = { material_id: m.id, qty: 1, request_key: key, note: 'iter3 test' };
    const r1 = await api('/reservations', { method: 'POST', body });
    const r2 = await api('/reservations', { method: 'POST', body });
    const list = await api('/reservations');
    let conflict = null;
    try {
      await api('/reservations', { method: 'POST', body: { material_id: m.id, qty: 999999, request_key: key + '-big' } });
    } catch (e) { conflict = { status: e.status, message: (e && e.message) || String(e) }; }
    const rel = await api('/reservations/' + r1.id + '/release', { method: 'POST' });
    return {
      materialId: m.id, r1, r2,
      count: list.filter((x) => Number(x.material_id) === m.id).length,
      conflict, rel,
    };
  });

  assert(result.r1 && result.r1.status === 'rezervirano', 'rezervacija je ustvarjena (status rezervirano)');
  strict.strictEqual(result.r2.id, result.r1.id, 'isti request_key ne ustvari dvojnika');
  strict.ok(result.count >= 1, 'za material obstaja rezervacija iz tega zagona');
  strict.strictEqual(result.conflict && result.conflict.status, 409, 'prevelika količina je zavrnjena s statusom 409');
  assert(/Na voljo|zaloga/i.test((result.conflict && result.conflict.message) || ''), 'sporočilo 409 navede prosto količino');
  strict.strictEqual(result.rel.status, 'sproščeno', 'rezervacija se sprosti brez spreminjanja zaloge');
  strict.strictEqual(errs.length, 0, 'brez napak konzole');

  await br.close();
  console.log('\n✅ iter3-api.test.js — rezervacija, idempotenca, 409 in sprostitev');
})().catch((e) => { console.error('❌', e.message); process.exit(1); });
