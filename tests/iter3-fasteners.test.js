// Iteracija 3 · B13: kartica pritrdil V1–V7 brez omrežja (čisti podatki)
// Zagon: node tests/iter3-fasteners.test.js
const assert = require('assert');
const F = require('../public/fastener-cards.js');

const codes = F.all().map((r) => r.code);
assert.deepStrictEqual(codes, ['V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7'], 'sedem pritrdil V1–V7');

F.all().forEach((r) => {
  const v = F.validate(r);
  assert(v.ok, `${r.code} ima vsa obvezna polja: ${v.missing.join(',')}`);
  assert(r.where && r.step && r.drill && r.tip, `${r.code}: kje / razmak / sveder / navodilo`);
});

// kontekst fasade: V6 velja; turbo sidro V3 (beton) za fasado ni priklicano samodejno
const fasada = F.forContext({ system: 'fasada', substrate: 'beton' });
assert(fasada.some((r) => r.code === 'V6'), 'fasada dobi fasadni klip V6');
assert(!fasada.some((r) => r.code === 'V5'), 'ročaj V5 ne velja za fasado');

const ograjaBeton = F.forContext({ system: 'ograja', substrate: 'beton' });
assert(ograjaBeton.some((r) => r.code === 'V3'), 'ograja na betonu dobi turbo sidro V3');

assert.strictEqual(F.get('Neznano'), null, 'neznana koda ne vrne prazne kartice');
assert.strictEqual(typeof F.tip('V1'), 'string');

console.log('✅ iter3-fasteners.test.js — kartice V1–V7, polja in kontekst sistema');
