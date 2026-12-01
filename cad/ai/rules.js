/* ─── Roksal · AI: pravila za razumevanje zahteve (v3.50, F4) ─────────────────
   Ta modul NI jezikovni model. Je deterministični razčlenjevalnik, ki iz
   slovenskega stavka izlušči, katero mero človek želi spremeniti in na koliko.
   Zakaj tako:

   1. F4 je proračun in merjenje, ne kakovost predlogov. Zunanjega ponudnika še
      ni (in brez odobritve uporabnika tudi ne bo — vsak klic je plačan), zato
      mora biti vsaka pot, ki jo merimo, ponovljiva in brez mreže. Pravilo je
      mogoče preizkusiti: isti stavek da vedno isti predlog.
   2. Ko bo v F3b prišel pravi model, se zamenja SAMO ta modul za klice
      ponudnika; gateway, proračun, merjenje in obvezni predogled ostanejo.

   Kar tu izluščimo, je predlog — ne sprememba. Uporabo potrdi človek, potem ko
   vidi razliko (POST /api/cad/:id/preview). */

const FIELDS = [
  // vrstni red je pomemben: »širina deske« mora pasti prej kot »širina«
  { key: 'board_gap', re: /re[zž]a|razmak med desk|med deskami/, unit: 'mm' },
  { key: 'board_w', re: /[sš]irina desk|desk[ae] .*[sš]ir|desko [sš]ir/, unit: 'mm' },
  { key: 'post_size', re: /debelin|debel steb|steb(e|r) .*debel/, unit: 'mm' },
  { key: 'post_spacing', re: /razmik\w*|stebr\w*\s+.*(razm|vsakih|na\s)/, unit: 'cm' },
  { key: 'length_cm', re: /dol[zž]in|podalj[sš]|dalj[sš]|kraj[sš]|ograj[o] .*dolg/, unit: 'cm' },
  { key: 'height_cm', re: /vi[sš]in\w*|vi[sš]j|visok|globin\w*|spusti|dvigni|zvi[sš]aj|zni[zž]aj/, unit: 'cm' },
];

// šumnike zamenjamo, da ista pravila ujamejo tudi »visino« brez strešice
const plain = (s) => String(s || '')
  .toLowerCase()
  .replace(/[čć]/g, 'c').replace(/š/g, 's').replace(/ž/g, 'z').replace(/đ/g, 'd')
  .replace(/\s+/g, ' ')
  .trim();

// število z enoto: »130 cm«, »1,3 m«, »2000 mm«, »130«
function parseNum(text) {
  const m = String(text || '').match(/(-?\d+(?:[.,]\d+)?)\s*(mm|cm|m|metr[ae]?|meter)?/);
  if (!m) return null;
  const n = Number(String(m[1]).replace(',', '.'));
  if (!isFinite(n)) return null;
  const raw = m[2] || '';
  const u = /^met/.test(raw) ? 'm' : raw;
  return { n, u };
}

// pretvorba iz zapisane enote v enoto polja (polje je v cm ali v mm)
function toFieldUnit(value, fromUnit, fieldUnit) {
  const u = fromUnit || fieldUnit;                 // brez enote = enota polja
  const mm = u === 'mm' ? value : u === 'cm' ? value * 10 : u === 'm' ? value * 1000 : value;
  const out = fieldUnit === 'mm' ? mm : mm / 10;
  return Math.round(out * 10) / 10;
}

/**
 * Iz stavka naredi predlog klica orodja `set_parameter`.
 * @returns {{tool:('set_parameter'|null), args?:object, unclear?:true, reason?:string, matched?:string}}
 */
function suggest(request) {
  const t = plain(request);
  if (!t) return { tool: null, unclear: true, reason: 'Zahteva je prazna.' };
  const hit = FIELDS.find((f) => f.re.test(t));
  if (!hit) {
    return {
      tool: null, unclear: true,
      reason: 'Iz zahteve ne znam izluščiti, katero mero bi spremenil. Primer: »naredi ograjo višjo na 130 cm«.',
    };
  }
  // vrednost iščemo za ključno besedo, da ne ujamemo številke iz imena načrta
  const idx = t.search(hit.re);
  const tail = idx >= 0 ? t.slice(idx) : t;
  const parsed = parseNum(tail) || parseNum(t);
  if (!parsed) {
    return {
      tool: null, unclear: true,
      reason: 'Povedano je, katero mero, manjka pa številka (npr. »na 130 cm«).',
    };
  }
  const value = toFieldUnit(parsed.n, parsed.u, hit.unit);
  if (!(value > 0)) {
    return { tool: null, unclear: true, reason: 'Vrednost mora biti večja od nič.' };
  }
  return { tool: 'set_parameter', args: { field: hit.key, value }, matched: hit.key };
}

module.exports = { suggest, plain, parseNum, toFieldUnit, FIELDS };
