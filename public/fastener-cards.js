/* ─── Roksal · kartice pritrdil V1–V7 (Iteracija 3, B13) ──────────────────────
   Brez omrežja: vsa pravila so v tem čistem modulu (brez fetch/DOM). Monter na
   tereni vidi »kje pritrjevati, kateri vijak, kateri sveder, v kakšnem razmiku«.
   Vir podatkov: WS_FXL iz workshop.js in kratka navodila MO_TIP iz monter.js;
   tukaj so zbrana na enem mestu, da se kartica lahko testira v Node.js in da
   samostojna različica ne potrebuje strežnika.                                       */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FAS = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // systems: kateri sistemi kartico prikazuje; substrates: omejitev po podlagi
  const RULES = [
    {
      code: 'V1', material: 'spona', sym: 'clip',
      label: 'Spona + inox vijak 3,9×32',
      where: 'stik deska × podložna letev',
      step: 'na vsakem križišču deska × letev',
      drill: 'predvrtaj 3,2 mm skozi alu',
      systems: ['terasa', 'ograja'], substrates: ['beton', 'ploščice', 'zemlja'],
      tip: 'Spono vstavi v režo med deskama in jo privij na podložno letev. Na vsakem križišču deska × letev.',
    },
    {
      code: 'V2', material: 'vijak42', sym: 'screw',
      label: 'Inox vijak 4,2×25',
      where: 'zaključna letev / robne letve',
      step: 'na 30 cm, na vsaki drugi deski',
      drill: 'predvrtaj 3,2 mm',
      systems: ['ograja', 'terasa', 'fasada', 'pregradna'], substrates: ['beton', 'ploščice', 'zemlja'],
      tip: 'Zaključno letev privij skozi predvrtano luknjo na vsakih 30 cm, na vsaki drugi deski.',
    },
    {
      code: 'V3', material: 'vijak60', sym: 'anchor',
      label: 'Turbo vijak 6,7×80',
      where: 'podložna letev / nosilec → beton ali ploščice',
      step: 'na vsakem stiku letve s podlago',
      drill: 'predvrtaj 6,0 mm, izpihni prah',
      systems: ['ograja', 'terasa'], substrates: ['beton', 'ploščice'],
      tip: 'Turbo vijak gre skozi letev v beton; predvrtaj 6 mm in pihaš prah iz luknje.',
    },
    {
      code: 'V4', material: 'vijak50', sym: 'screw',
      label: 'Inox vijak 4,5×40',
      where: 'deska → steber ali nosilec (vidno vijačenje)',
      step: 'vsak steber, 3 cm od roba reza',
      drill: 'luknja 1 mm večja od vijaka',
      systems: ['ograja', 'fasada', 'pregradna'], substrates: ['beton', 'ploščice', 'zemlja'],
      tip: 'Vijak skozi desko v steber/nosilec: 3 cm od roba reza, luknja 1 mm večja od vijaka.',
    },
    {
      code: 'V5', material: 'vijak42', sym: 'screw',
      label: 'Inox vijak 4,2×25',
      where: 'ročaj → nosilna cev',
      step: 'na 50 cm; v kotih 1 mm reže',
      drill: 'predvrtaj 3,2 mm',
      systems: ['ograja'], substrates: ['beton', 'ploščice', 'zemlja'],
      tip: 'Ročaj privij na nosilno cev na vsakih 50 cm; v kotih pusti 1 mm reže.',
    },
    {
      code: 'V6', material: 'vijak50', sym: 'clip',
      label: 'Fasadni klip + vijak 4,5×40',
      where: 'fasadna deska → morala (skrito vijačenje)',
      step: 'na vsaki morali',
      drill: 'predvrtaj 3,2 mm',
      systems: ['fasada'], substrates: ['beton', 'ploščice', 'zemlja'],
      tip: 'Klip natakni na moralo in ga privij skozi desko — vijačenje ostane skrito.',
    },
    {
      code: 'V7', material: 'vijak39', sym: 'bracket',
      label: 'L-kotnik + kniping vijak 3,9×32',
      where: 'steber → romb / alu cev (skrito)',
      step: 'levo in desno na steber',
      drill: '3,2 mm skozi cev, luknja 4,2–4,5 mm v WPC',
      systems: ['ograja', 'pregradna'], substrates: ['beton', 'ploščice', 'zemlja'],
      tip: 'L-kotnik pritrdi na steber, nato romb skozi alu cev (3,2 mm) in v WPC 4,2–4,5 mm.',
    },
  ];

  function all() { return RULES.slice(); }

  function get(code) { return RULES.find((r) => r.code === code) || null; }

  function tip(code) { const r = get(code); return r ? r.tip : ''; }

  // Kartice, ki smiselno veljajo za izbran sistem in podlago; neznan sistem
  // vrne splošne (V2, V4), da monterju nikoli ne zmanjka navodila na terenu.
  function forContext(ctx) {
    const c = ctx || {};
    const sys = c.system;
    const sub = c.substrate;
    return RULES.filter((r) => {
      const sysOk = !sys || r.systems.includes(sys);
      const subOk = !sub || r.substrates.includes(sub);
      return sysOk && subOk;
    });
  }

  // Vsaka kartica mora imeti polja, ki jih izriše zaslon (prepreči prazno kartico)
  function validate(r) {
    const required = ['code', 'label', 'where', 'step', 'drill', 'tip'];
    const missing = required.filter((k) => !r || !String(r[k] || '').trim());
    return { ok: missing.length === 0, missing };
  }

  return { RULES, all, get, tip, forContext, validate };
});
