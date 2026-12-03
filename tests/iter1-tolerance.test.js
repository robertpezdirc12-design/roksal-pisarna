// Iteracija 1 · US-1: vir mere, toleranca in razred A/B/C + povzetek kakovosti.
// Zagon: node tests/iter1-tolerance.test.js
const assert = require('assert');
const MQ = require('../public/measure-quality.js');

// 1) privzete tolerance virov
assert.strictEqual(MQ.tolMmFor('laser', 500), 2, 'laser: ±2 mm');
assert.strictEqual(MQ.tolMmFor('meter', 500), 10, 'meter: ±10 mm');
assert.strictEqual(MQ.tolMmFor('persp', 408), 122, 'persp: 30 mm/m × 4,08 m ≈ 122 mm');
assert.strictEqual(MQ.tolMmFor('foto', 200), 40, 'foto: 20 mm/m × 2 m = 40 mm');
console.log('  ✔ tolerance: laser 2 mm, meter 10 mm, persp/foto sorazmerno dolžini');

// 2) razredi zaupanja
assert.strictEqual(MQ.classOf('laser', 2, 1500), 'A', 'laser je A');
assert.strictEqual(MQ.classOf('meter', 10, 2000), 'A', 'meter pri 0,5 % je A');
assert.strictEqual(MQ.classOf('meter', 10, 50), 'B', 'meter pri 2 % (10 mm / 500 mm) ni več A');
assert.strictEqual(MQ.classOf('foto', 20, 100), 'B', 'foto pri 2 % je B');
assert.strictEqual(MQ.classOf('persp', 30, 100), 'C', 'persp pri 3 % je na meji in ne pod 3 % → C');
console.log('  ✔ razredi: A laser/merilo pod 1 %, B foto pod 3 %, C ostalo');

// 3) inferencija vira pri starih izmerah (brez zapisanega source)
assert.strictEqual(MQ.inferSource({ cm: 120 }, {}), 'meter', 'vpisan teren → meter');
assert.strictEqual(MQ.inferSource({}, { persp: { quad: [1, 2, 3, 4], wCm: 408, hCm: 101 } }), 'persp', 'aktivna perspektiva → persp');
assert.strictEqual(MQ.inferSource({}, { scale: 5 }), 'foto', 'referenčno merilo → foto');
assert.strictEqual(MQ.inferSource({ source: 'laser' }, { persp: {} }), 'laser', 'izrecen source velja');
console.log('  ✔ stare izmere dobijo vir ob branju (meter/persp/foto)');

// 4) povzetek po seznamu mer
const segs = [
  { label: 'Dolžina', cm: 120, source: 'laser', tolMm: 2 },
  { label: 'Fotomeritev 1' },
  { label: 'Fotomeritev 2' },
];
const q = MQ.qualitySummary(segs, (s) => Number(s.cm) || 150);
assert.strictEqual(q.bySource.laser, 1, 'eno lasersko merilo');
assert.strictEqual(q.byClass.A, 1, 'eno A');
assert.strictEqual(q.worst, 'C', 'najslabši razred je C, dokler so mere brez vira');
assert(q.rows.some((r) => r.cls === 'C'), 'groba foto mera je C');
console.log('  ✔ povzetek: štetje po viru in razredu, najslabši razred na vrhu');

console.log('✅ iter1-tolerance.test.js — vir, toleranca, razred, povzetek');
