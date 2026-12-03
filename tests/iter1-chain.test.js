// Iteracija 1 · US-2: zaprtje verige razmikov (prag max(10 mm, 1 %)) in
// predloga prerazporeditve / dodatnega stebra.
// Zagon: node tests/iter1-chain.test.js
const assert = require('assert');
const MQ = require('../public/measure-quality.js');

// 1) 5 polj po 120 cm = celota 600 cm → ni odstopka
let r = MQ.chainCheck([120, 120, 120, 120, 120], 600, 145);
assert.strictEqual(r.within, true, 'enaka vsota se zapre');
assert.strictEqual(r.deltaMm, 0);
assert.strictEqual(r.suggestion, null);
console.log('  ✔ 5 × 120 cm = 600 cm: veriga se zapre brez predloga');

// 2) vsota daljša za 12 cm → rdeče, predlog enakomernega skrčenja
r = MQ.chainCheck([125, 125, 125, 125, 124], 612, 145);
assert.strictEqual(r.within, false, '12 cm odstop je zunaj praga');
assert.strictEqual(r.deltaCm, -12, 'vsota 624 > celota 612');
assert.strictEqual(r.suggestion.type, 'shrink');
assert(r.suggestion.adjCm > 0);
const even = MQ.chainEven(r.gaps, 612);
assert.strictEqual(Math.round(even.reduce((a, b) => a + b, 0) * 10) / 10, 612, 'enakomerna porazdelitev da celoto');
console.log('  ✔ vsota 624 pri celoti 612 → predlog skrčitve; chainEven da 612');

// 3) vsota krajša za 50 cm → predlog dodatnega stebra po največjem razmiku
r = MQ.chainCheck([110, 110, 110, 110, 110], 600, 145);
assert.strictEqual(r.suggestion.type, 'add-post');
assert.strictEqual(r.suggestion.maxSpacingCm, 145);
console.log('  ✔ vsota 550 pri celoti 600 → predlog dodatnega stebra (meja 145 cm)');

// 4) prag: 1 cm pri 600 cm (1 % = 6 mm, mejnih 10 mm) še sprejemljiv
r = MQ.chainCheck([120, 120, 120, 120, 121], 600, 145);
assert.strictEqual(r.within, true, '1 cm odstop znotraj 10 mm praga');
console.log('  ✔ prag max(10 mm, 1 %): 1 cm pri 6 m je še zelen');

console.log('✅ iter1-chain.test.js — veriga, prag, oba predloga');
