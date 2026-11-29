/* Preveri vsebino garancijskega lista in navodil za vzdrževanje brez brskalnika:
   public/garancija.js naložimo v vm z minimalnimi oporniki (fpText, wrapText, …)
   in preverimo, da sta oba A4 lista sestavljena ter da so na njima vse meje,
   ki jih zahteva proizvajalec (15 let, padec 1 cm/m, reže 5–6 mm, +5 °C, …).  */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fmtDate = (d) => (d ? String(d).split('-').reverse().join('. ') : '—');

const ctx = {
  esc, fmtDate,
  FP_INK: '#1c1917', FP_MUT: '#57534e', FP_LINE: '#d6d2cc', FP_ACC: '#b45309',
  fpText: (x, y, t) => `[${t}]`,
  fpRect: () => '',
  fpLine: () => '',
  wrapText: (t, n) => {
    const words = String(t).split(/\s+/); const out = []; let cur = '';
    words.forEach((w) => { if ((cur + ' ' + w).trim().length > n) { out.push(cur.trim()); cur = w; } else cur += ' ' + w; });
    if (cur.trim()) out.push(cur.trim());
    return out;
  },
  qrSvg: () => ({ el: '<g class="qr"></g>', size: 92 }),
  store: { get: () => null, set: () => {} },
  S: { data: { projects: [], clients: [] } },
  toast: () => {},
  document: { getElementById: () => null },
  location: { hash: '' },
  window: { open: () => null },
  console,
};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'garancija.js'), 'utf8'), ctx);

vm.runInContext(`Object.assign(GAR, { projectId: '3', date: '2026-11-29',
  shade: 'Golden Oak, KLASIK', amount: '18,5', signedBy: 'Maja Šinkovec' });`, ctx);

const gctx = vm.runInContext('garContext()', ctx);
const a = vm.runInContext('garSheetA(garContext())', ctx);
const b = vm.runInContext('garSheetB(garContext())', ctx);

const must = {
  'garancijski list A': [a, ['GARANCIJSKI LIST', '15 LET', 'Golden Oak', '18,5', 'Maja Šinkovec', 'GL-2026-003',
    '1 cm/m', '5–6 mm', '+5 °C', 'GARANCIJA KRIJE', 'GARANCIJA NE KRIJE', 'info@roksal.com']],
  'navodila B': [b, ['NAVODILA ZA VZDRŽEVANJE', 'visokotlačnim čistilcem', 'filce', 'granulacije 40',
    'VZDRŽEVANJE SKOZI LETO', 'KDAJ POKLIČITE NAS', '04 201 55 20']],
};

let ok = 0;
for (const [name, [svg, needles]] of Object.entries(must)) {
  assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), `${name}: ni veljavnega SVG`);
  assert.ok(svg.includes('role="img"'), `${name}: manjka role=img`);
  needles.forEach((n) => {
    assert.ok(svg.includes(n), `${name}: na listu manjka »${n}«`);
    ok++;
  });
}
assert.strictEqual(gctx.number, 'GL-2026-003', 'številka lista naj bo GL-letoprojekta');
assert.ok(b.includes('class="qr"'), 'na navodilih mora biti QR koda');
assert.strictEqual(vm.runInContext('GAR_PRODUCTS.terasa', ctx), 'Terasa — WPC terasne deske');
assert.ok(vm.runInContext('GAR_TERMS.length >= 5 && GAR_COVERED.length >= 3 && GAR_NOT_COVERED.length >= 4 && GAR_CARE.length >= 5', ctx));
console.log(`✅ garancijski list + navodila: ${ok} vsebinskih točk na 2 straneh A4`);
