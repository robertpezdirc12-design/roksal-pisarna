// ── Roksal · orodja nad modelom (F3a) ─────────────────────────────────────
// Orodja so majhne, preverjene operacije nad modelom: `set_parameter`,
// `add_segment`, `remove_segment` in branje `generate_bom`. Vsako orodje ima
// tri korake, ki jih strežnik ne more preskočiti:
//   preview  — pove, kaj bi se zgodilo (in kaj je narobe), nič ne zapiše;
//   apply    — zapiše šele po potrditvi, vedno z novo revizijo in razlogom;
//   undo     — vrne prejšnje mere (spet z novo revizijo, revizijska sled se ne
//              prepisuje nikoli).
//
// Zakaj brez klica na jezikovni model: ta faza je namenoma deterministična.
// Model (AI) bo v F3b samo PREDLAGAL klic teh orodij; preverjanje, meje in
// zapis ostanejo tukaj. Tako napaka v predlogu ne more pokvariti risbe, tudi
// če je ne bi nihče pregledal.
const { build } = require('./canon');
const { value } = require('./workshop-node');

// pritrdila imajo v risbi svojo oznako (V2, V4, V5), material pa je profil
// (vijak42, vijak50 …) — povezavo bere iz iste tabele, po kateri se riše
function fxMap() {
  const t = value('WS_FXL');
  return t && typeof t === 'object' ? t : {};
}

// meje so namenoma široke (izmere z Balkana so različne), a ne nesmiselne —
// vsaka vrednost zunaj njih je verjetno tipkarska napaka
const LIMITS = {
  length_cm: { min: 50, max: 5000, unit: 'cm', label: 'dolžina' },
  height_cm: { min: 40, max: 400, unit: 'cm', label: 'višina' },
  post_spacing: { min: 40, max: 300, unit: 'cm', label: 'razmik stebrov' },
  post_size: { min: 30, max: 200, unit: 'mm', label: 'debelina stebra' },
  board_w: { min: 40, max: 300, unit: 'mm', label: 'širina deske' },
  board_gap: { min: 0, max: 40, unit: 'mm', label: 'reža med deskami' },
};
const ENUMS = {
  board_dir: ['vzdolz', 'pokoncno'],
};
const MAX_SEGMENTS = 12;
// slovenski sklon: 1 odsek · 2 odseka · 3–4 odseki · 5+ odsekov
const segWord = (n) => {
  const k = n % 100;
  if (k === 1) return 'odsek';
  if (k === 2) return 'odseka';
  if (k === 3 || k === 4) return 'odseki';
  return 'odsekov';
};
const r0 = (v) => Math.round(Number(v) || 0);

function segmentList(drawing) {
  if (Array.isArray(drawing.segments)) return drawing.segments.map((s) => ({ ...s }));
  try { return JSON.parse(drawing.segments || '[]'); } catch (e) { return []; }
}

function checkNumber(field, value) {
  const lim = LIMITS[field];
  const n = Number(String(value).replace(',', '.'));
  if (!isFinite(n)) return { error: `${lim.label}: „${value}“ ni številka` };
  if (n < lim.min || n > lim.max) {
    return { error: `${lim.label}: ${n} ${lim.unit} je zunaj meja ${lim.min}–${lim.max} ${lim.unit}` };
  }
  return { value: n };
}

// ── orodja ────────────────────────────────────────────────────────────────
// vsako vrne { errors[], set{} , segments?, note } — nič ne piše
const TOOLS = {
  set_parameter: {
    label: 'Nastavi parameter',
    write: true,
    run(args, drawing) {
      const field = String(args.field || '');
      if (LIMITS[field]) {
        const c = checkNumber(field, args.value);
        if (c.error) return { errors: [c.error] };
        if (Number(drawing[field]) === c.value) return { errors: [], same: true, set: {}, note: 'Vrednost je že taka.' };
        return { errors: [], set: { [field]: c.value }, note: `${LIMITS[field].label} ${drawing[field] || '—'} → ${c.value} ${LIMITS[field].unit}` };
      }
      if (ENUMS[field]) {
        const v = String(args.value || '');
        if (!ENUMS[field].includes(v)) {
          return { errors: [`${field}: dovoljeno je ${ENUMS[field].join(' ali ')}`] };
        }
        if (String(drawing[field]) === v) return { errors: [], same: true, set: {}, note: 'Vrednost je že taka.' };
        return { errors: [], set: { [field]: v }, note: `${field}: ${drawing[field] || '—'} → ${v}` };
      }
      return { errors: [`Tega parametra orodje ne pozna: „${field}“ (dovoljeno: ${Object.keys(LIMITS).concat(Object.keys(ENUMS)).join(', ')})`] };
    },
  },

  add_segment: {
    label: 'Dodaj odsek',
    write: true,
    run(args, drawing) {
      const segs = segmentList(drawing);
      if (segs.length >= MAX_SEGMENTS) {
        return { errors: [`Načrt ima že ${segs.length} odsekov — več kot ${MAX_SEGMENTS} ni podprtih.`] };
      }
      const c = checkNumber('length_cm', args.length_cm != null ? args.length_cm : args.value);
      if (c.error) return { errors: [c.error] };
      // načrt brez odsekov: dosedanja dolžina postane odsek A — sicer bi prvi
      // dodani odsek tiho izničil obstoječo dolžino (model z enim odsekom bere
      // length_cm, ne dolžine odseka)
      if (!segs.length) segs.push({ label: 'A', cm: Number(drawing.length_cm) || 0 });
      const label = String(args.label || 'ABCDEFGHIJKL'[segs.length] || '').toUpperCase();
      if (segs.some((s) => String(s.label || '').toUpperCase() === label)) {
        return { errors: [`Odsek z oznako ${label} že obstaja.`] };
      }
      const next = segs.concat([{ label, cm: c.value }]);
      return { errors: [], segments: next, note: `dodan odsek ${label} (${c.value} cm)` };
    },
  },

  remove_segment: {
    label: 'Odstrani odsek',
    write: true,
    run(args, drawing) {
      const segs = segmentList(drawing);
      if (segs.length <= 1) return { errors: ['Načrt mora imeti vsaj en odsek — edinega ni mogoče odstraniti.'] };
      const label = String(args.label || '').toUpperCase();
      const i = segs.findIndex((s) => String(s.label || '').toUpperCase() === label);
      if (i < 0) return { errors: [`Odseka ${label || '(brez oznake)'} ni na načrtu.`] };
      const next = segs.slice(0, i).concat(segs.slice(i + 1));
      return { errors: [], segments: next, note: `odstranjen odsek ${label} (${segs[i].cm} cm)` };
    },
  },

  generate_bom: {
    label: 'Kosovnica',
    write: false,
    run() { return { errors: [], readOnly: true }; },
  },
};

// ── kosovnica iz elementov modela ─────────────────────────────────────────
// Cene pridejo iz profilov (baza), količine iz modela. Nič se ne sešteva
// »na pamet«: dolžina kosov je iz razreza, število palic iz oznake palice.
function bomOf(parts, profiles) {
  const byKey = {};
  (parts || []).forEach((p) => {
    const k = p.profile_key || '—';
    if (!byKey[k]) byKey[k] = { profile_key: k, pieces: 0, total_mm: 0, bars: {}, packs: 0 };
    byKey[k].pieces += Number(p.qty) || 0;
    byKey[k].total_mm += (Number(p.len_mm) || 0) * (Number(p.qty) || 0);
    const pos = p.pos || p.pos_json || {};
    if (p.kind === 'cut' && pos && pos.bar) byKey[k].bars[pos.bar] = 1;
  });
  const FXL = fxMap();
  const rows = Object.keys(byKey).map((k) => {
    const b = byKey[k];
    const fx = FXL[k];
    // cena pritrdila pride iz materiala, ki ga pritrdilo povezuje
    const prof = (profiles || {})[fx ? fx.material : k] || {};
    const bar = !fx && (prof.family === 'palica' || prof.stock_len_mm);
    const bars = Object.keys(b.bars).length;
    const pack = Number(prof.pack) || 0;
    const eur = bar
      ? (bars * (Number(prof.stock_len_mm) || 0) / 1000) * (Number(prof.eur_m) || 0)
      : (Number(b.pieces) || 0) * (Number(prof.eur_kos) || 0);
    return {
      profile_key: fx ? fx.material : k,
      code: fx ? fx.code : (prof.code || k),
      name: fx ? (fx.label || '') : (prof.name || ''),
      material: fx ? (fx.material || '') : '',
      unit: bar ? 'palica' : 'kos',
      pieces: r0(b.pieces), total_mm: r0(b.total_mm),
      bars, packs: pack ? Math.ceil(b.pieces / pack) : 0,
      eur: Math.round(eur * 100) / 100,
    };
  }).sort((a, b) => b.eur - a.eur || a.code.localeCompare(b.code));
  const total = Math.round(rows.reduce((a, r) => a + r.eur, 0) * 100) / 100;
  return { rows, total_eur: total };
}

// ── predogled: kaj bi orodje naredilo ─────────────────────────────────────
// Vrne razliko med sedanjim in predlaganim modelom, da človek vidi posledico
// (mere, stebre, kose, ceno) PRED potrditvijo.
function preview(drawing, tool, args, profiles) {
  const T = TOOLS[tool];
  if (!T) {
    return { valid: false, errors: [`Orodja „${tool}“ ni (dovoljeno: ${Object.keys(TOOLS).join(', ')})`] };
  }
  const out = T.run(args || {}, drawing);
  const errors = out.errors || [];
  const before = build(drawing);
  let after = null;
  if (!errors.length && T.write) {
    const next = Object.assign({}, drawing, out.set || {}, { rev: (Number(drawing.rev) || 1) + 1 });
    if (out.segments) next.segments = out.segments;
    after = build(next);
  }
  const diff = [];
  if (after) {
    ['system', 'length_cm', 'height_cm', 'post_spacing', 'post_size', 'board_w', 'board_gap', 'board_dir'].forEach((f) => {
      const a = String(drawing[f] == null ? '' : drawing[f]);
      const b = String(after.construction.params ? after.construction.params[f] : next(f));
      if (a !== b) diff.push({ field: f, before: a, after: b });
    });
    const segsBefore = segmentList(drawing).length;
    const segsAfter = (out.segments || segmentList(drawing)).length;
    if (segsBefore !== segsAfter) {
      diff.push({ field: 'segments', before: `${segsBefore} ${segWord(segsBefore)}`, after: `${segsAfter} ${segWord(segsAfter)}` });
    }
  }
  function next(f) { return String(Object.assign({}, drawing, out.set || {})[f] == null ? '' : Object.assign({}, drawing, out.set || {})[f]); }
  const bomBefore = bomOf(before.parts, profiles);
  const bomAfter = after ? bomOf(after.parts, profiles) : bomBefore;
  return {
    tool, label: T.label, write: !!T.write,
    valid: errors.length === 0, errors,
    note: out.note || '',
    same: !!out.same,
    diff,
    before: {
      rev: Number(drawing.rev) || 1,
      parts: before.parts.length,
      posts: before.parts.filter((p) => p.kind === 'post').length,
      cuts: before.parts.filter((p) => p.kind === 'cut').length,
      eur: bomBefore.total_eur,
    },
    after: after ? {
      rev: (Number(drawing.rev) || 1) + 1,
      parts: after.parts.length,
      posts: after.parts.filter((p) => p.kind === 'post').length,
      cuts: after.parts.filter((p) => p.kind === 'cut').length,
      eur: bomAfter.total_eur,
    } : null,
    bom: bomAfter,
  };
}

// kakšno risbo bi orodje zapisalo (strežnik to uporabi pri apply)
function applyToDrawing(drawing, tool, args) {
  const T = TOOLS[tool];
  if (!T || !T.write) return { errors: [`Orodja „${tool}“ ni mogoče uporabiti za pisanje.`] };
  const out = T.run(args || {}, drawing);
  if ((out.errors || []).length) return { errors: out.errors };
  if (out.same) return { errors: ['Predlog ne spremeni ničesar.'], same: true };
  const next = Object.assign({}, drawing, out.set || {});
  if (out.segments) next.segments = out.segments;
  return { errors: [], drawing: next, note: out.note || '' };
}

module.exports = { TOOLS, LIMITS, ENUMS, MAX_SEGMENTS, preview, applyToDrawing, bomOf, segmentList };
