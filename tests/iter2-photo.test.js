// Iteracija 2 · B09: dokazna fotografija — žig (ura, avtor, točka, GPS, odtis).
// Zagon: node tests/iter2-photo.test.js
const assert = require('assert');
const E = require('../public/evidence-photo.js');

// odtis je stabilen in oblike h + 8 hex znakov
const h1 = E.hashHex('ograja|pred montažo|1.215 m');
const h2 = E.hashHex('ograja|pred montažo|1.215 m');
assert.match(h1, /^h[0-9a-f]{8}$/);
assert.strictEqual(h1, h2, 'enak odtis za enako vsebino');
assert.notStrictEqual(E.hashHex('druga vsebina'), h1);

// gradnja metapodatkov: čas in odtis sta obvezna
const meta = E.buildMeta({
  author: 'Igor L.', point: 'pred montažo', title: 'Ograja Balkon',
  source: 'foto', gps: { lat: 46.0569, lng: 14.5058 },
});
assert(meta.captured_at, 'čas zajema');
assert(meta.hash, 'odtis');
assert.strictEqual(meta.gps.lat, 46.0569);

// besedilo žiga vsebuje ključne dokaznice
const lines = E.stampLines(meta);
assert(lines[0].includes('ROKSAL'), 'glavni znak dokaza');
assert(lines.some((l) => l.includes('Igor L.')), 'avtor na žigu');
assert(lines.some((l) => l.includes('pred montažo')), 'kontrolna točka');
assert(lines.some((l) => l.includes('GPS')), 'lokacija, kadar je na voljo');
assert(lines.some((l) => l.includes(meta.hash)), 'odtis na žigu');

// brez GPS žig ne pade, le ga izpusti
const plain = E.buildMeta({ author: 'Monter', point: 'po montaži', title: 'Terasa' });
const pLines = E.stampLines(plain);
assert(pLines.some((l) => l.includes('lokacija ni zajeta')));
assert(Array.isArray(pLines) && pLines.length >= 2);

console.log('✅ iter2-photo.test.js — odtis, metapodatki, besedilo žiga');
