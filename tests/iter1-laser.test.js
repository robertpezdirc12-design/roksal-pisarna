// Iteracija 1 · US-4: parser laserskega merilnika (brez naprave v CI).
// Branje naprave (Web Serial) je v public/laser.js; tu je samo pretvorba
// besedila v cm in oblika sporočila ob neznanem formatu.
// Zagon: node tests/iter1-laser.test.js
const assert = require('assert');
const MQ = require('../public/measure-quality.js');

const okCases = [
  ['1.215 m', 121.5, 'm'],
  ['2.45 m', 245, 'm'],
  ['0,82 m', 82, 'm'],
  ['121,5 cm', 121.5, 'cm'],
  ['3000 mm', 300, 'mm'],
  ['1215', 121.5, 'mm'],   // celo brez enote → mm
  ['2.45', 245, 'm'],      // decimalna vrednost brez enote → metri
];
for (const [text, expCm, expUnit] of okCases) {
  const r = MQ.laserParse(text);
  assert.strictEqual(r.ok, true, 'sprejem: ' + text);
  assert.strictEqual(r.cm, expCm, 'vrednost ' + text + ' = ' + expCm + ' cm');
  assert.strictEqual(r.unit, expUnit);
}
console.log('  ✔ veljavni formati: metri, cm, mm, proštevilčne vrednosti');

const badCases = ['', 'abc', 'napaka', '-5', '0', '99999 cm'];
for (const text of badCases) {
  const r = MQ.laserParse(text);
  assert.strictEqual(r.ok, false, 'zavrnjeno: »' + text + '«');
  assert.strictEqual(r.cm, 0);
}
console.log('  ✔ neznan format → ok:false, ročni vnos ostane rezerva');

// surovi niz ostane za evidenco (kakor ga je naprava poslala)
const r = MQ.laserParse('1.215 m');
assert.strictEqual(r.raw, '1.215 m');
console.log('  ✔ raw besedilo ohranjeno v zapisu mere');

console.log('✅ iter1-laser.test.js — parser laserja, enote, zavrnitve');
