// Iteracija 1 · US-3: diagonali pravokotnika (prag 10 mm) in odstop kota.
// Sintetična podlaga: pravokotnik 408 × 101 cm (isti kot v sintetičnem
// homografijskem testu), nato premaknjen vogal za 20 cm.
// Zagon: node tests/iter1-diagonal.test.js
const assert = require('assert');
const MQ = require('../public/measure-quality.js');

// 1) pravokotnik: diagonali sta enaki
const rect = [
  { x: 0, y: 0 }, { x: 408, y: 0 }, { x: 408, y: 101 }, { x: 0, y: 101 },
];
let d = MQ.diagonalCheck(rect);
assert(d, 'štir vogali → izračun diagon');
assert.strictEqual(d.d1Cm, d.d2Cm, 'diagonali pri pravokotniku enaki');
assert.strictEqual(d.diffMm, 0);
assert.strictEqual(d.within, true);
assert(d.angles.every((a) => Math.abs(a.deg - 90) < 0.05), 'vsi blizu 90°');
console.log('  ✔ 408 × 101 cm: diagonali enake, kota 90°');

// 2) premaknjen vogal (širina 428 namesto 408) → nesorazmerje > 10 mm
const skew = [
  { x: 0, y: 0 }, { x: 408, y: 0 }, { x: 428, y: 101 }, { x: 0, y: 101 },
];
d = MQ.diagonalCheck(skew);
assert.strictEqual(d.within, false);
assert(d.diffMm > 10, 'razlika > 10 mm: ' + d.diffMm);
assert(d.worstDev > 1, 'odstop kota od 90°: ' + d.worstDev);
console.log('  ✔ poševni vogal: razlika diagonali ' + d.diffMm + ' mm > 10 mm (rdeče)');

// 3) manj kot štiri točke → kontrole ni (prosta ograja), ne napaka
assert.strictEqual(MQ.diagonalCheck([{ x: 0, y: 0 }, { x: 100, y: 0 }]), null, 'prosta pot ni pravokotnik');
console.log('  ✔ brez štirih vogalov se kontrola ne prikaže');

console.log('✅ iter1-diagonal.test.js — diagonali, prag 10 mm, kota');
