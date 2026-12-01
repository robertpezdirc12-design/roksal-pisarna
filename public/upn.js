/* Roksal · UPN QR (v3.39)
   Plačilni QR po tehničnem standardu Združenja bank Slovenije: 20 polj, ločenih z LF,
   kodiranje ISO-8859-2 (slovenske črke), QR različica 15, ECC M, kontrolna vsota dolžin.

   Zakaj svoja koda in ne knjižnica: vendor-qr.js (qrcode-generator) v bajtnem načinu
   vzame charCodeAt(i) & 0xff, zato mu damo niz, katerega znaki SO bajti ISO-8859-2.
   Tako v kodi ni UTF-8 dvojnih bajtov pri Č/Š/Ž (ime »Hočevar« mora priti pravilno).

   Opomba: ECI 4 (oznaka ISO-8859-2 v sami QR kodi) qrcode-generator ne zna zapisati;
   bajti so pravilni, oznake ECI pa ni. Pred uporabo v produkciji je treba kodo
   preizkusiti s pravimi mobilnimi bankami (NLB Klik, OTP, Delavska hranilnica). */
(function () {
  'use strict';

  // ISO-8859-2 — samo črke, ki se v slovenskih in hrvaških poslovnih dokumentih res pojavijo
  const LAT2 = {
    'Ą': 0xA1, 'ą': 0xB1, 'Ś': 0xA6, 'ś': 0xB6, 'Ł': 0xA3, 'ł': 0xB3, 'Ź': 0xAC, 'ź': 0xBC, 'Ż': 0xAF, 'ż': 0xBF,
    'Š': 0xA9, 'š': 0xB9, 'Ž': 0xAE, 'ž': 0xBE, 'Č': 0xC8, 'č': 0xE8, 'Ć': 0xC6, 'ć': 0xE6, 'Đ': 0xD0, 'đ': 0xF0,
    'Ń': 0xD1, 'ń': 0xF1, 'Ŕ': 0xC0, 'ŕ': 0xE0, 'Ĺ': 0xC5, 'ĺ': 0xE5, 'Ť': 0xC9, 'ť': 0xE9, 'Ď': 0xCF, 'ď': 0xEF,
    'Ň': 0xD2, 'ň': 0xF2, 'Ů': 0xD9, 'ů': 0xF9, 'Ę': 0xCA, 'ę': 0xEA, 'Ă': 0xC3, 'ă': 0xE3, 'Ș': 0xAA, 'ș': 0xBA,
    'Ț': 0xDE, 'ț': 0xFE,
  };
  const MAX = { name: 33, street: 33, city: 33, purpose: 42, reference: 26, iban: 34, code: 4 };

  // niz → bajti ISO-8859-2; neznan znak postane '?', da koda ne razpade tiho
  function toLatin2(s) {
    const out = [];
    const str = String(s == null ? '' : s);
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      const code = str.charCodeAt(i);
      if (code < 128) out.push(code);
      else if (LAT2[ch] != null) out.push(LAT2[ch]);
      else out.push(0x3f); // '?'
    }
    return out;
  }

  // bajti → niz z istimi kodami (kar vendor-qr.js potem pravilno zapiše)
  function bytesToBinaryString(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return s;
  }

  const cut = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);

  // IBAN: oblika in kontrolna številka po mod 97 (ISO 13616)
  function ibanValid(iban) {
    const s = String(iban || '').replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
    const rearranged = s.slice(4) + s.slice(0, 4);
    let rest = 0;
    for (let i = 0; i < rearranged.length; i++) {
      const ch = rearranged[i];
      const num = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
      for (let k = 0; k < num.length; k++) rest = (rest * 10 + Number(num[k])) % 97;
    }
    return rest === 1;
  }

  // referenca: model + sklic brez presledkov, največ 26 znakov
  function normalizeReference(ref) {
    const raw = String(ref || '').replace(/\s+/g, '').toUpperCase();
    if (!raw) return 'SI99';
    const model = (raw.match(/^(SI\d\d|RF\d\d)/) || [])[0];
    const body = model ? raw.slice(model.length) : raw;
    return (model || 'SI99') + body.replace(/[^A-Z0-9-]/g, '').slice(0, MAX.reference - (model || 'SI99').length);
  }

  const slDateToDot = (iso) => {
    const m = String(iso || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[3]}.${m[2]}.${m[1]}` : '';
  };

  /* payload({...}) → { text, bytes, checksum, fields, problems }
     - text: 20 polj, ločenih z LF (berljivo za človeka in za test)
     - bytes: isti zapis v ISO-8859-2 */
  function payload(o) {
    const opt = o || {};
    const problems = [];
    const amount = Math.round((Number(opt.amount) || 0) * 100);
    if (!(amount > 0)) problems.push('Znesek za plačilo mora biti večji od nič.');
    const iban = String(opt.iban || '').replace(/\s+/g, '').toUpperCase();
    if (!iban) problems.push('Manjka IBAN prejemnika.');
    else if (!ibanValid(iban)) problems.push('IBAN prejemnika ni veljaven (kontrolna številka ne ustreza).');
    const payeeName = cut(opt.payeeName, MAX.name);
    if (!payeeName) problems.push('Manjka ime prejemnika.');

    const purposeCode = (cut(opt.purposeCode || 'GDSV', MAX.code).toUpperCase().replace(/[^A-Z]/g, '') || 'GDSV');
    const fields = [
      'UPNQR',                                  // 1 vodilni slog
      '',                                       // 2 IBAN plačnika (izpolni plačnik)
      '',                                       // 3 polog
      '',                                       // 4 dvig
      '',                                       // 5 referenca plačnika
      cut(opt.payerName, MAX.name),              // 6 ime plačnika
      cut(opt.payerStreet, MAX.street),          // 7 ulica in št. plačnika
      cut(opt.payerCity, MAX.city),              // 8 kraj plačnika
      String(amount).padStart(11, '0'),          // 9 znesek v centih (11 cifer)
      '',                                       // 10 datum plačila
      '',                                       // 11 nujno
      purposeCode,                              // 12 koda namena
      cut(opt.purpose, MAX.purpose),             // 13 namen plačila
      slDateToDot(opt.dueDate),                  // 14 rok plačila
      iban,                                      // 15 IBAN prejemnika
      normalizeReference(opt.reference),         // 16 referenca prejemnika (model + sklic)
      payeeName,                                 // 17 ime prejemnika
      cut(opt.payeeStreet, MAX.street),          // 18 ulica in št. prejemnika
      cut(opt.payeeCity, MAX.city),              // 19 kraj prejemnika
    ];
    // 20 kontrolna vsota = vsota dolžin polj 1–19, vsako skupaj z LF
    const checksum = fields.reduce((s, f) => s + toLatin2(f).length + 1, 0);
    fields.push(String(checksum % 1000).padStart(3, '0'));
    if (checksum >= 1000) problems.push('Kontrolna vsota presega 999 — skrajšajte namen plačila.');

    const text = fields.join('\n');
    return { text, bytes: toLatin2(text), checksum, fields, problems };
  }

  /* qrSvg(text, px) — QR različica 15, ECC M, bajti ISO-8859-2 */
  function qrSvg(text, px) {
    if (typeof qrcode !== 'function') return '';
    const size = Number(px) || 96;
    try {
      const q = qrcode(15, 'M');
      q.addData(bytesToBinaryString(toLatin2(text)));
      q.make();
      const n = q.getModuleCount();
      const quiet = 4;
      const cell = size / (n + quiet * 2);
      let el = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="UPN QR koda za plačilo">`;
      el += `<rect width="${size}" height="${size}" fill="#fff"/>`;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (q.isDark(r, c)) {
            el += `<rect x="${((c + quiet) * cell).toFixed(2)}" y="${((r + quiet) * cell).toFixed(2)}" width="${(cell + 0.05).toFixed(2)}" height="${(cell + 0.05).toFixed(2)}" fill="#000"/>`;
          }
        }
      }
      return el + '</svg>';
    } catch (e) {
      return '';
    }
  }

  // podatki za plačilo iz računa (uporablja inv.js in opomini.js)
  function forInvoice(inv, company, client) {
    const c = company || {};
    const cl = client || {};
    const sklic = 'SI00' + String(inv && inv.number || '').replace(/[^0-9]/g, '').slice(-8);
    const amount = Number(inv && inv.amount) || 0;
    const p = payload({
      amount,
      iban: c.iban,
      reference: sklic,
      purposeCode: c.purposeCode || 'GDSV',
      purpose: 'Račun ' + String(inv && inv.number || ''),
      dueDate: inv && inv.due_date,
      payerName: cl.name,
      payerStreet: cl.address,
      payerCity: cl.city,
      payeeName: c.name || 'Roksal d.o.o.',
      payeeStreet: c.street || '',
      payeeCity: c.city || '',
    });
    return p;
  }

  window.UPN = { payload, qrSvg, forInvoice, toLatin2, ibanValid, normalizeReference, slDateToDot };
})();
