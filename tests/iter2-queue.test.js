// Iteracija 2 · B08: pravila vrste brez signala (kateri klic gre v telefon),
// ključ za preprečevanje dvojnikov in oznaka vrste.
// Zagon: node tests/iter2-queue.test.js
const assert = require('assert');
const Q = require('../public/offline-rules.js');

assert.strictEqual(Q.canQueue('/field_messages', 'POST'), true, 'sporočilo gre v vrsto');
assert.strictEqual(Q.canQueue('/field_reports', 'POST'), true, 'evidenca gre v vrsto');
assert.strictEqual(Q.canQueue('/measurements', 'POST'), true, 'zajem/izmera gre v vrsto');
assert.strictEqual(Q.canQueue('/measurements', 'PUT'), false, 'popravek obstoječega zapisa ne v vrsto');
assert.strictEqual(Q.canQueue('/measurements', 'GET'), false, 'branje ne v vrsto');
assert.strictEqual(Q.canQueue('/auth/login', 'POST'), false, 'prijava ne v vrsto');
assert.strictEqual(Q.canQueue('/field_reports/5', 'PUT'), true, 'posodobitev evidence v vrsto');

const k1 = Q.clientKey('zajem');
const k2 = Q.clientKey('zajem');
assert(k1 && k2 && k1 !== k2, 'ključ vsakega vnosa je edinstven');
assert(k1.startsWith('zajem-'), 'ključ nosi vrsto');

const rule = Q.ruleFor('/measurements', 'POST');
assert.strictEqual(rule.kind, 'zajem');
assert.match(Q.queueLabel({ title: 'Balkon Novak' }, rule), /Balkon Novak/, 'oznaka nosi naslov zajema');
assert.strictEqual(Q.queueLabel({}, rule), 'Zajem ali izmera s terena');

console.log('✅ iter2-queue.test.js — pravila vrste, ključ, oznaka');
