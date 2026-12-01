/* ─── Roksal · AI: shema predloga (v3.51, F3b) ────────────────────────────────
   Kar vrne jezikovni model, je BESEDILO — tudi ko je videti kot JSON. Ta modul
   je edina vrata med besedilom in orodjem: predlog mora imeti dovoljeno orodje,
   dovoljena imena polj in smiselne tipe, sicer se zavrže v celoti.

   Zakaj tako strogo:
   - model lahko izmisli polje (`visina`), orodje (`resize_all`) ali vrednost
     (»približno 130«). Če bi tak predlog spustili naprej, bi človek v predogledu
     videl prazno razliko ali napako, ki je ne razume;
   - dovoljena polja in meje so v `cad/tools.js` (LIMITS/ENUMS), ne tukaj — en
     vir resnice, da se AI in ročni vnos ne moreta razhajati;
   - zavrnitev mora biti povedana: katero polje in kaj je narobe.

   Predlog, ki gre skozi ta vrata, še vedno NI sprememba: sledi mu obvezni
   predogled in človeška potrditev. */

const { LIMITS, ENUMS } = require('../tools');

const ALLOWED_FIELDS = Object.keys(LIMITS).concat(Object.keys(ENUMS));

// oznaka odseka: ena ali dve črki/številki (A, B, C … A1) — enako kot v risbi
const labelOk = (v) => /^[A-ZČŠŽ0-9]{1,2}$/.test(String(v || '').toUpperCase());

// dovoljena orodja in OBLIKA argumentov (ne imena parametrov: pri
// set_parameter sta argumenta vedno `field` in `value`, dovoljene vrednosti
// `field` pa pridejo iz LIMITS/ENUMS)
const TOOLS = {
  set_parameter: { label: 'nastavi mero', args: ['field', 'value'] },
  add_segment: { label: 'dodaj odsek', args: ['length_cm', 'label'] },
  remove_segment: { label: 'odstrani odsek', args: ['label'] },
};

const isNum = (v) => {
  const n = Number(String(v).replace(',', '.'));
  return isFinite(n) ? n : null;
};

/**
 * Preveri predlog iz modela. Vrne {ok, tool, args, errors[]}.
 * Nikoli ne vrne delno veljavnega predloga: raje nič kot napol.
 */
function validateSuggestion(raw) {
  if (!raw || typeof raw !== 'object') return { ok: false, tool: null, args: {}, errors: ['Predlog ni objekt.'] };

  // dogovor: model vrne {"tool": "…", "args": {…}} ali {"unclear": true, "reason": "…"}
  if (raw.unclear === true || raw.none === true || raw.tool === 'none') {
    return {
      ok: true, unclear: true, tool: null, args: {},
      reason: String(raw.reason || 'Model ne razume zahteve.'), errors: [],
    };
  }
  const tool = String(raw.tool || '');
  const spec = TOOLS[tool];
  if (!spec) {
    return {
      ok: false, tool: null, args: {},
      errors: [`Orodje „${tool || '(brez)'}“ ni dovoljeno. Dovoljeno: ${Object.keys(TOOLS).join(', ')}.`],
    };
  }
  const args = raw.args && typeof raw.args === 'object' && !Array.isArray(raw.args) ? raw.args : {};
  const errors = [];
  // neznani argumenti so napaka, ne tiho ignoriranje: model se je zmotil in to
  // mora človek videti, sicer bi mislil, da je predlog upoštevan
  Object.keys(args).forEach((k) => {
    if (!spec.args.includes(k)) errors.push(`Argument „${k}“ ne spada k orodju ${tool}.`);
  });
  const out = {};

  if (tool === 'set_parameter') {
    const field = String(args.field || '');
    if (!field) errors.push('Manjka polje, ki naj se spremeni.');
    else if (!ALLOWED_FIELDS.includes(field)) {
      errors.push(`Polja „${field}“ ni na načrtu. Dovoljeno: ${ALLOWED_FIELDS.join(', ')}.`);
    } else {
      out.field = field;
      if (args.value === undefined || args.value === null || args.value === '') {
        errors.push('Manjka nova vrednost.');
      } else if (ENUMS[field]) {
        const v = String(args.value).toLowerCase();
        if (!ENUMS[field].includes(v)) errors.push(`Polje ${field}: dovoljeno je ${ENUMS[field].join(' ali ')}.`);
        else out.value = v;
      } else {
        const n = isNum(args.value);
        if (n === null) errors.push(`Vrednost pri ${field} mora biti število (dobil sem „${args.value}“).`);
        else out.value = n;
      }
    }
  }

  if (tool === 'add_segment') {
    const n = args.length_cm === undefined ? null : isNum(args.length_cm);
    if (n === null) errors.push('Manjka dolžina odseka (cm).');
    else out.length_cm = n;
    if (args.label !== undefined && args.label !== '') {
      if (!labelOk(args.label)) errors.push(`Oznaka odseka mora biti ena ali dve črki/številki („${args.label}“ ni).`);
      else out.label = String(args.label).toUpperCase();
    }
  }

  if (tool === 'remove_segment') {
    if (!args.label) errors.push('Manjka oznaka odseka, ki naj se odstrani.');
    else if (!labelOk(args.label)) errors.push(`Oznaka odseka mora biti ena ali dve črki/številki („${args.label}“ ni).`);
    else out.label = String(args.label).toUpperCase();
  }

  if (errors.length) return { ok: false, tool: null, args: {}, errors };
  return { ok: true, tool, args: out, errors: [] };
}

module.exports = { validateSuggestion, TOOLS, ALLOWED_FIELDS, labelOk };
