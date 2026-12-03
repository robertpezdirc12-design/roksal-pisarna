// Iteracija 3 · B14/B15: čista logika rezervacij in porabe materiala
// Zagon: node tests/iter3-reserve.test.js
const assert = require('assert');
const R = require('../public/reserve-plan.js');

// 1) v obračun proste zaloge gredo le aktivni statusi (rezervirano/izdano)
const rows = [
  { material_id: 1, qty: 4, status: R.STATUS.RESERVED },
  { material_id: 1, qty: 2, status: R.STATUS.ISSUED },
  { material_id: 1, qty: 9, status: R.STATUS.CONSUMED },
  { material_id: 1, qty: 5, status: R.STATUS.RELEASED },
  { material_id: 2, qty: 3, status: R.STATUS.RESERVED },
];
assert.strictEqual(R.reservedFor(rows, 1), 6, 'aktivno 6 (4 + 2); porabljeno in sproščeno ne štejeta');
assert.strictEqual(R.reservedFor(rows, 2), 3);

// 2) prosta zaloga ne gre pod 0
assert.strictEqual(R.available(10, 12), 0);
assert.strictEqual(R.available(10, 4), 6);

// 3) dovoljenje rezervacije
assert.strictEqual(R.canReserve(10, 4, 6).ok, true, '10 - 4 = 6, ravno pokrije');
const no = R.canReserve(10, 4, 7);
assert.strictEqual(no.ok, false, '7 > 6 ni mogoče');
assert.match(no.reason, /Na voljo 6/);
assert.strictEqual(R.canReserve(10, 0, -2).ok, false, 'negativna količina zavrnjena');

// 4) idempotentni ključ: enaki vhodni podatki → enak ključ; dolg za sistem
const k1 = R.reserveKey('rsv', 7, 1, 6);
const k2 = R.reserveKey('rsv', 7, 1, 6);
assert.strictEqual(k1, k2, 'ponovni klik ne naredi nove vrste');
assert(k1.length >= 16, 'ključ ustreza zahtevi strežnika (16–100 znakov)');
assert(R.reserveKey('rsv', 7, 1, 5) !== k1, 'drugačna količina → drug ključ');

// 5) poraba zalogo zmanjša; sprostitev je ne spreminja
const row = { material_id: 1, qty: 6, status: R.STATUS.RESERVED };
assert.strictEqual(R.stockDelta(row, 'consume'), -6);
assert.strictEqual(R.stockDelta(row, 'release'), 0);

// 6) prehodi statusov
assert.strictEqual(R.nextStatus(R.STATUS.RESERVED, 'issue'), R.STATUS.ISSUED);
assert.strictEqual(R.nextStatus(R.STATUS.ISSUED, 'consume'), R.STATUS.CONSUMED);
assert.strictEqual(R.nextStatus(R.STATUS.RESERVED, 'release'), R.STATUS.RELEASED);

console.log('✅ iter3-reserve.test.js — prosta zaloga, dovoljenje, ključ, poraba, statusi');
