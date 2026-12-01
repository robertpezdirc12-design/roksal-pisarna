// ─── Roksal · opisi nastavitev (v3.41) ──────────────────────────────────────
// Ena sama definicija za strežnik in brskalnik — da se zaslon v Nastavitvah ne
// more razhajati s tem, kar strežnik preverja. Datoteka deluje v obeh svetovih:
//   node:      const DEFS = require('./public/settings-defs')
//   brskalnik: window.ROKSAL_SETTINGS_DEFS
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ROKSAL_SETTINGS_DEFS = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // Preizkusni IBAN iz v3.39 — prestane kontrolno številko, ni pa pravi račun.
  const DEMO_IBAN = 'SI52 2633 0001 2345 678';

  const DEFS = [
    // podjetje in banka
    { k: 'company.name', g: 'company', label: 'Naziv podjetja', type: 'text', max: 60, def: 'Roksal d.o.o.', used: 'glave ponudb, računov, opominov in garancij' },
    { k: 'company.street', g: 'company', label: 'Ulica in hišna številka', type: 'text', max: 60, env: 'COMPANY_STREET', def: 'Ljubljanska cesta 24', used: 'naslovi dokumentov in polje 18 v UPN QR' },
    { k: 'company.city', g: 'company', label: 'Poštna številka in kraj', type: 'text', max: 40, env: 'COMPANY_CITY', def: '4000 Kranj', used: 'naslovi dokumentov in polje 19 v UPN QR' },
    { k: 'company.phone', g: 'company', label: 'Telefon', type: 'text', max: 30, def: '04 201 55 20', used: 'noga dokumentov in SMS opomnik' },
    { k: 'company.email', g: 'company', label: 'E-pošta', type: 'email', max: 80, def: 'info@roksal.si', used: 'noga dokumentov' },
    { k: 'company.iban', g: 'company', label: 'IBAN', type: 'iban', max: 34, env: 'COMPANY_IBAN', def: DEMO_IBAN, used: 'UPN QR koda in besedilo plačila' },
    { k: 'company.bank', g: 'company', label: 'Banka', type: 'text', max: 40, env: 'COMPANY_BANK', def: 'A Banka d.d.', used: 'besedilo plačila' },
    { k: 'company.purpose_code', g: 'company', label: 'Koda namena', type: 'code4', max: 4, env: 'COMPANY_PURPOSE_CODE', def: 'GDSV', used: 'polje 12 v UPN QR (GDSV = dobava blaga)' },

    // številčenje dokumentov
    { k: 'numbering.quote_prefix', g: 'numbering', label: 'Predpona ponudb', type: 'prefix', max: 8, def: 'PON', used: 'predlagana številka nove ponudbe' },
    { k: 'numbering.invoice_prefix', g: 'numbering', label: 'Predpona računov', type: 'prefix', max: 8, def: 'RAČ', used: 'predlagana številka novega računa' },
    { k: 'numbering.pad', g: 'numbering', label: 'Cifer v zaporedni številki', type: 'int', min: 1, max: 6, def: 3, used: 'PON-2026-007 (3) proti PON-2026-0007 (4)' },
    { k: 'numbering.yearly', g: 'numbering', label: 'Števec se z novim letom začne znova', type: 'bool', def: 1, used: 'ali se nadaljuje iz prejšnjega leta' },

    // prag donosnosti (P3)
    { k: 'money.min_order_eur', g: 'money', label: 'Najnižja vrednost naročila (€)', type: 'num', min: 0, max: 100000, def: 0, used: 'opozorilo pri ponudbi; 0 = izklopljeno' },
    { k: 'money.travel_cost_eur', g: 'money', label: 'Ocena priprave in poti na naročilo (€)', type: 'num', min: 0, max: 10000, def: 0, used: 'zapiše se v opozorilo pod pragom' },
    { k: 'money.labor_rate_eur', g: 'money', label: 'Urna postavka za proračun ur (€/h)', type: 'num', min: 0, max: 500, def: 0, used: 'Soll–Ist ure v Času in marži. 0 = povprečna urna postavka ekipe iz zabeleženih ur (brez ur: dva monterja po povprečni postavki). Z vpisano prodajno ceno ure postane proračun načrtovan.' },
  ];

  const cleanIban = (v) => String(v || '').replace(/\s+/g, '').toUpperCase();
  function ibanOk(raw) {
    const s = cleanIban(raw);
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false;
    const r = s.slice(4) + s.slice(0, 4);
    let rest = 0;
    for (const ch of r) {
      const v = /\d/.test(ch) ? Number(ch) : ch.charCodeAt(0) - 55;
      rest = (rest * (v > 9 ? 100 : 10) + v) % 97;
    }
    return rest === 1;
  }
  const isDemoIban = (v) => cleanIban(v) === cleanIban(DEMO_IBAN);

  // vrne '' (v redu) ali povedek, zakaj vnos ne gre skozi
  function checkValue(d, raw) {
    const v = String(raw == null ? '' : raw).trim();
    if (v === '') return '';
    switch (d.type) {
      case 'iban':
        return ibanOk(v) ? '' : 'IBAN ne prestane kontrolne številke (mod 97) — prepišite ga s polnega obrazca banke.';
      case 'email':
        return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : 'E-pošta ni v pravilni obliki (npr. info@roksal.si).';
      case 'code4':
        return /^[A-Z]{4}$/.test(v.toUpperCase()) ? '' : 'Koda namena so štiri velike črke (npr. GDSV).';
      case 'prefix':
        if (v.length > (d.max || 8)) return 'Predpona je predolga (največ ' + (d.max || 8) + ' znakov).';
        return /^[A-Za-zČŠŽčšž0-9-]+$/.test(v) ? '' : 'Predpona dovoli le črke, številke in vezaj.';
      case 'int':
        if (!Number.isInteger(Number(v))) return 'Vnesite celo število.';
        return (Number(v) >= d.min && Number(v) <= d.max) ? '' : 'Vrednost mora biti med ' + d.min + ' in ' + d.max + '.';
      case 'num':
        if (!Number.isFinite(Number(v))) return 'Vnesite številko.';
        if (Number(v) < d.min || Number(v) > d.max) return 'Vrednost mora biti med ' + d.min + ' in ' + d.max + '.';
        return Math.round(Number(v) * 100) === Number(v) * 100 ? '' : 'Največ dve decimalki.';
      default:
        return v.length > (d.max || 200) ? 'Največ ' + (d.max || 200) + ' znakov.' : '';
    }
  }

  return { DEMO_IBAN, DEFS, cleanIban, ibanOk, isDemoIban, checkValue };
});
