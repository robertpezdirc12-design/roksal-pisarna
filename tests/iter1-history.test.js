// Iteracija 1 · US-5: zgodovina (undo) obdrži kalibracijo — skalo, referenco,
// perspektivo, višino, razmik, vrsto, nagib in smer desk.
// Zagon: node tests/iter1-history.test.js
const assert = require('assert');
const MQ = require('../public/measure-quality.js');

const st = {
  outline: [{ x: 1, y: 2 }],
  segments: [{ label: 'Polje 1', cm: 120, source: 'meter' }],
  scale: 6.5, refCm: 100,
  persp: { quad: [{ x: 0, y: 0 }, { x: 408, y: 0 }, { x: 408, y: 101 }, { x: 0, y: 101 }], wCm: 408, hCm: 101 },
  perspPts: [],
  height: 110, spacing: 120, kind: 'ograja', pad: 0, boardDir: 'vzdolz',
  lengthBasis: '', lengthCm: 425,
};

// 1) posnetek vsebuje kalibracijska polja
const snap = MQ.snapshotCapture(st);
const v = JSON.parse(snap);
['outline', 'segments', 'scale', 'refCm', 'persp', 'perspPts', 'height', 'spacing', 'kind', 'pad', 'boardDir', 'lengthBasis', 'lengthCm']
  .forEach((k) => assert(k in v, 'posnetek vsebuje ' + k));
console.log('  ✔ posnetek zajame kalibracijo in mere (ne samo orisa+odsekov)');

// 2) po spremembi stanja undo obnovi vse
st.scale = 9.2; st.persp = null; st.height = 200; st.spacing = 80;
st.kind = 'terasa'; st.boardDir = 'pokoncno'; st.pad = 2;
MQ.applySnapshot(st, snap);
assert.strictEqual(st.scale, 6.5, 'skala nazaj');
assert.strictEqual(st.height, 110, 'višina nazaj');
assert.strictEqual(st.spacing, 120, 'razmik nazaj');
assert.strictEqual(st.kind, 'ograja', 'vrsta nazaj');
assert.strictEqual(st.boardDir, 'vzdolz', 'smer desk nazaj');
assert.strictEqual(st.pad, 0, 'nagib nazaj');
assert(st.persp && st.persp.wCm === 408, 'perspektiva nazaj (408 × 101 cm)');
assert.strictEqual(st.segments.length, 1);
console.log('  ✔ undo vrne skalo, perspektivo, višino, razmik, vrsto in nagib');

// 3) niz iz starega formata (samo outline+segments) se ne sesuje
MQ.applySnapshot(st, JSON.stringify({ outline: [{ x: 9, y: 9 }], segments: [] }));
assert(Array.isArray(st.outline) && Array.isArray(st.segments));
console.log('  ✔ stari posnetki brez kalibracije delujejo naprej (združljivost)');

console.log('✅ iter1-history.test.js — celotna kalibracija v zgodovini');
