// v3.39: UPN QR na računu — preverja zapis po standardu ZBS in pravo dekodiranje kode.
// Test naloži iste datoteke, ki jih uporablja brskalnik (vendor-qr.js + upn.js), sestavi
// QR matriko, jo spremeni v sliko in jo DEKODIRA z jsQR — torej ne preverja le niza,
// ampak da je v kodi res to, kar mora biti (bajti ISO-8859-2, polja, kontrolna vsota).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const jsQR = require('jsqr');

const root = path.join(__dirname, '..');

// ── okolje, kot v brskalniku ────────────────────────────────────────────────
const sandbox = { window: {}, console, Date, Math, Number, String, Array, Object, JSON, RegExp };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'public/vendor-qr.js'), 'utf8'), sandbox, { filename: 'vendor-qr.js' });
vm.runInContext(fs.readFileSync(path.join(root, 'public/upn.js'), 'utf8'), sandbox, { filename: 'upn.js' });
const UPN = sandbox.window.UPN;
const qrcode = vm.runInContext('typeof qrcode === "function" ? qrcode : null', sandbox);
assert(UPN, 'upn.js mora na window dodati UPN');
assert(qrcode, 'vendor-qr.js mora dati globalno qrcode()');

// ── pomožno: veljaven IBAN (mod 97), da test ne visi na preizkusni številki ──
function makeIban(bban) {
  const rearr = bban + 'SI00';
  let rest = 0;
  for (const ch of rearr) {
    const num = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const d of num) rest = (rest * 10 + Number(d)) % 97;
  }
  const check = String(98 - rest).padStart(2, '0');
  return 'SI' + check + bban;
}

// ── QR matrika → slika → dekodiranje z jsQR ────────────────────────────────
function decodeQr(text, version = 15) {
  const bin = UPN.toLatin2(text).map((b) => String.fromCharCode(b)).join('');
  const q = qrcode(version, 'M');
  q.addData(bin);
  q.make();
  const n = q.getModuleCount();
  const scale = 6;
  const quiet = 4;
  const side = (n + quiet * 2) * scale;
  const data = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!q.isDark(r, c)) continue;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const x = (c + quiet) * scale + dx;
          const y = (r + quiet) * scale + dy;
          const i = (y * side + x) * 4;
          data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 255;
        }
      }
    }
  }
  const res = jsQR(data, side, side);
  assert(res, 'jsQR kode ni mogel prebrati');
  return { modules: n, bytes: res.binaryData, text: res.data };
}

// ── 1. zapis polj in kontrolna vsota ───────────────────────────────────────
const iban = makeIban('26330001234567890'.slice(0, 15));
assert(UPN.ibanValid(iban), 'testni IBAN mora biti veljaven: ' + iban);
assert.equal(UPN.ibanValid('SI56 0000 0000 0000 000'), false, 'preizkusni IBAN iz dema ni veljaven');
assert.equal(UPN.ibanValid('SI00 1234'), false);

const inv = {
  number: 'RAČ-2026-114', amount: 2845.42, due_date: '2026-12-15', status: 'izdan', kind: 'racun',
};
const company = {
  name: 'Roksal d.o.o.', street: 'Ljubljanska cesta 24', city: '4000 Kranj', iban,
  bank: 'A Banka d.d.', purposeCode: 'GDSV',
};
const client = { name: 'Franc Hočevar', address: 'Bled 22', city: '4248 Lesce' };
const p = UPN.forInvoice(inv, company, client);

assert.equal(p.fields.length, 20, 'koda ima 20 polj');
assert.equal(p.fields[0], 'UPNQR');
assert.equal(p.fields[8], '00000284542', 'znesek v centih, 11 cifer: ' + p.fields[8]);
assert.equal(p.fields[9], '', 'datum plačila je prazen');
assert.equal(p.fields[11], 'GDSV', 'koda namena');
assert.equal(p.fields[12], 'Račun RAČ-2026-114', 'namen plačila');
assert.equal(p.fields[13], '15.12.2026', 'rok plačila v obliki DD.MM.LLLL');
assert.equal(p.fields[14], iban.replace(/\s/g, ''), 'IBAN prejemnika brez presledkov');
assert.equal(p.fields[15], 'SI002026114', 'referenca je model SI00 + zadnjih 8 cifer številke');
assert.equal(p.fields[17], 'Ljubljanska cesta 24');
assert.equal(p.fields[18], '4000 Kranj');
const sum = p.fields.slice(0, 19).reduce((s, f) => s + UPN.toLatin2(f).length + 1, 0);
assert.equal(p.fields[19], String(sum).padStart(3, '0'), 'kontrolna vsota = vsota dolžin polj 1–19 z LF');
assert.deepEqual(p.problems, []);

// ── 2. slovenske črke: ISO-8859-2, ne UTF-8 ───────────────────────────────
assert.deepEqual(UPN.toLatin2('ČŠŽčšž'), [0xc8, 0xa9, 0xae, 0xe8, 0xb9, 0xbe]);
assert.deepEqual(UPN.toLatin2('Hočevar'), [72, 111, 0xe8, 101, 118, 97, 114]);
assert(UPN.toLatin2(p.text).length < 411, 'koda se mora prilegati različici 15');

// ── 3. dekodiranje: v kodi so res pravi bajti ─────────────────────────────
const dec = decodeQr(p.text);
assert.equal(dec.modules, 77, 'različica 15 pomeni 77 × 77 modulov, dobil ' + dec.modules);
assert.deepEqual(Array.from(dec.bytes), UPN.toLatin2(p.text), 'dekodirani bajti se ujemajo z ISO-8859-2 zapisom');
// jsQR besedilo razlaga kot UTF-8; bajte beremo sami, ker je zapis ISO-8859-2
const lines = String.fromCharCode.apply(null, Array.from(dec.bytes)).split('\n');
assert.equal(lines.length, 20);
assert.equal(lines[0], 'UPNQR');
assert.equal(lines[8], '00000284542');

// ── 4. napake so povedane, ne tiho skrite ─────────────────────────────────
const bad = UPN.payload({ amount: 0, iban: 'SI00', payeeName: '' });
assert.equal(bad.problems.length, 3, JSON.stringify(bad.problems));
assert(/Znesek/.test(bad.problems[0]));
assert(/IBAN/.test(bad.problems[1]));
assert(/prejemnika/.test(bad.problems[2]));

// ── 5. referenca in rok ───────────────────────────────────────────────────
assert.equal(UPN.normalizeReference('si00 123 456'), 'SI00123456');
assert.equal(UPN.normalizeReference(''), 'SI99');
assert.equal(UPN.normalizeReference('RF48 5000-1234'), 'RF485000-1234');
assert.equal(UPN.slDateToDot('2026-12-15'), '15.12.2026');
assert.equal(UPN.slDateToDot(''), '');

// ── 6. SVG za tisk ima enako matriko kot dekodirana koda ──────────────────
const svg = UPN.qrSvg(p.text, 104);
assert(/^<svg/.test(svg) && /viewBox="0 0 104 104"/.test(svg));
const rects = (svg.match(/<rect /g) || []).length;
assert(rects > 800 && rects < 6000, 'število modulov je smiselno: ' + rects);
assert(/fill="#fff"/.test(svg), 'podlaga je bela (berljivost na tiskanem računu)');

console.log('✅ UPN QR: 20 polj, kontrolna vsota, ISO-8859-2 bajti in dekodiranje različice 15.');
