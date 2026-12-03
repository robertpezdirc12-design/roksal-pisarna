// Iteracija 2 · B10: kontrolne mere montaže — trde meje blokirajo oddajo,
// mehka opozorila (vir mere, podlaga, fotografija) jo le opozorijo.
// Zagon: node tests/iter2-checks.test.js
const assert = require('assert');
const F = require('../public/field-checks.js');

// 1) ograja 160 cm preko meje 150 → blokada
let r = F.runChecks({ system: 'ograja', post_spacing: 160, sources: { length_cm: 'meter' }, photo: true });
assert.strictEqual(r.blockers.length, 1);
assert.strictEqual(r.blockers[0].code, 'razmik-stebrov');

// 2) ograja 120 cm znotraj meje → brez blokade
r = F.runChecks({ system: 'ograja', post_spacing: 120, sources: { length_cm: 'meter' }, photo: true });
assert.strictEqual(r.blockers.length, 0);

// 3) terasa 45 cm preko meje 40 in reža 4 mm pod spodnjo mejo 5 → blokadi
r = F.runChecks({ system: 'terasa', post_spacing: 45, board_gap: 4, sources: {} });
assert(r.blockers.some((b) => b.code === 'razmik-stebrov'));
assert(r.blockers.some((b) => b.code === 'reza-meddaska'));

// 4) terasa znotraj (35 cm, reža 6 mm) → brez blokade
r = F.runChecks({ system: 'terasa', post_spacing: 35, board_gap: 6, sources: {}, photo: true });
assert.strictEqual(r.blockers.length, 0);

// 5) foto vir in manjkajoča fotografija sta MEHKI opozorili (ne blokirajo)
r = F.runChecks({ system: 'ograja', post_spacing: 120, sources: { length_cm: 'foto' }, photo: false });
assert.strictEqual(r.blockers.length, 0);
const vir = r.items.find((i) => i.code === 'vir-mere');
assert.strictEqual(vir.ok, false);
const foto = r.items.find((i) => i.code === 'fotografija');
assert.strictEqual(foto.ok, false);
assert.strictEqual(foto.hard, false);

console.log('✅ iter2-checks.test.js — trde meje in mehka opozorila');
