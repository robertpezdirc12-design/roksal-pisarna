// ── Roksal · kanonični model konstrukcije ─────────────────────────────────
// En vir resnice za risbo: nizi (runs) + elementi (parts) s stabilnimi ID-ji.
// Vse ostalo (2D, 3D, BOM, razrez) se iz tega izračuna — model sam ne hrani
// izrisa. V F0 se model gradi iz generatorja `public/workshop.js`, torej iz
// ISTIH formul, po katerih se riše danes; migracija zato ne more spremeniti
// nobene obstoječe risbe.
const crypto = require('crypto');
const { modelFor, rulesFor } = require('./workshop-node');

const round = (v, d = 0) => Math.round(Number(v || 0) * Math.pow(10, d)) / Math.pow(10, d);
const labelOf = (i, s) => (s && s.label) || 'ABCDEFGHIJKL'[i] || String(i + 1);

// parametri risbe, ki so del modela (in s tem hasha)
const PARAMS = ['system', 'length_cm', 'height_cm', 'post_spacing', 'post_size',
  'board_w', 'board_gap', 'board_dir', 'segments',
  // v3.64: terasa/napušč — izmerjen oris in površina sta del modela (3D in razrez)
  'area_m2', 'outline',
  // v3.66: nagib napušča (%) — padec stran od hiše, del modela in 3D
  'pad_pct'];

function segmentsOf(d) {
  if (Array.isArray(d.segments)) return d.segments;
  try { return JSON.parse(d.segments || '[]'); } catch (e) { return []; }
}

function outlineOf(d) {
  if (Array.isArray(d.outline)) return d.outline.map((q) => ({ x: Math.round(Number(q.x) || 0), y: Math.round(Number(q.y) || 0) }));
  try {
    const a = JSON.parse(d.outline || '[]');
    return Array.isArray(a) ? a.map((q) => ({ x: Math.round(Number(q.x) || 0), y: Math.round(Number(q.y) || 0) })) : [];
  } catch (e) { return []; }
}

// ploščina orisa (cm² → m²) — rezerva, kadar vrstica še nima shranjene površine
function areaOfOutline(pts) {
  if (!Array.isArray(pts) || pts.length < 3) return 0;
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p1 = pts[i]; const p2 = pts[(i + 1) % pts.length];
    a += p1.x * p2.y - p2.x * p1.y;
  }
  return Math.round((Math.abs(a) / 2 / 10000) * 100) / 100;
}

function paramsOf(d) {
  const p = {};
  const pts = outlineOf(d);
  PARAMS.forEach((k) => {
    if (k === 'segments') p[k] = segmentsOf(d);
    else if (k === 'outline') p[k] = pts;
    else if (k === 'area_m2') p[k] = Number(d.area_m2) || areaOfOutline(pts);
    else p[k] = d[k] == null ? '' : d[k];
  });
  return p;
}

// ── nizi: vsak odsek risbe je svoj niz (L-balkon = 2 niza) ────────────────
function runsOf(d, fm) {
  const segs = (fm && fm.segs) || [];
  if (!segs.length) {
    const L = round(Number(d.length_cm) || 0);
    return [{
      seq: 1, label: 'A', length_mm: round(L * 10), height_mm: round(Number(d.height_cm) * 10),
      angle_from_prev_deg: null, posts_count: (fm && fm.posts) || 0,
      step_mm: (fm && fm.step) || null, clear_panel_mm: (fm && fm.clearPanel) || null,
    }];
  }
  return segs.map((s, i) => ({
    seq: i + 1,
    label: labelOf(i, s),
    length_mm: round(Number(s.L) * 10),
    height_mm: round(Number(d.height_cm) * 10),
    // kota med nizi današnja risba ne hrani — ne izmišljujemo si ga
    angle_from_prev_deg: null,
    posts_count: Number(s.posts) || 0,
    step_mm: s.step == null ? null : round(s.step),
    clear_panel_mm: s.clearPanel == null ? null : round(s.clearPanel),
  }));
}

// ── elementi ──────────────────────────────────────────────────────────────
// Stebri: generator da skupno število (pri več nizih +1 za vogal). ID je
// berljiv in ponovljiv: P-<niz>-<zaporedna>. Če se število stebrov ne
// spremeni, se ID-ji ob spremembi višine NE premaknejo.
function postsOf(fm, runs) {
  const out = [];
  let budget = Number(fm.posts) || 0;
  const perRun = runs.map((r) => Number(r.posts_count) || 0);
  const sum = perRun.reduce((a, b) => a + b, 0);
  // vogalni/zaključni steber gre v zadnji niz, da se število ujema z generatorjem
  const extra = Math.max(0, budget - sum);
  runs.forEach((r, i) => {
    const n = perRun[i] + (i === runs.length - 1 ? extra : 0);
    for (let k = 1; k <= n; k++) {
      out.push({
        part_id: `P-${r.label}-${k}`, kind: 'post', profile_key: 'steber68',
        len_mm: round(r.height_mm), qty: 1,
        pos_json: { run: r.label, idx: k }, origin: 'rule', locked: 0,
      });
    }
  });
  return out;
}

// Kosi razreza: generator vrne bars[profil].bars[].cuts[] z oznako K-01 …
// Vsak kos je element — s tem ima BOM in razrez iste ID-je kot model.
function cutsOf(fm) {
  const out = [];
  const bars = (fm && fm.bars) || {};
  Object.keys(bars).forEach((key) => {
    const group = bars[key] || {};
    const list = Array.isArray(group.bars) ? group.bars : [];
    list.forEach((bar, bi) => {
      (bar.cuts || []).forEach((cut, ci) => {
        const code = cut.code || `${bi + 1}-${ci + 1}`;
        out.push({
          part_id: `${key}:${code}`, kind: 'cut', profile_key: key,
          len_mm: round(cut.len), qty: 1,
          pos_json: { bar: bi + 1, split: !!cut.split, base_mm: round(cut.base) },
          origin: 'rule', locked: 0,
        });
      });
    });
  });
  return out;
}

// Pritrdila: generator jih sešteje po vrsti (V2, V4, V5 …)
function fastenersOf(fm) {
  return ((fm && fm.fx) || []).map((f) => ({
    part_id: `FX-${f.k}`, kind: 'fastener', profile_key: f.k,
    len_mm: 0, qty: Number(f.qty) || 0, pos_json: {}, origin: 'rule', locked: 0,
  }));
}

function hashOf(obj) {
  return crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex').slice(0, 16);
}

// ── sestava ───────────────────────────────────────────────────────────────
function build(drawing) {
  const d = Object.assign({}, drawing, { segments: segmentsOf(drawing) });
  const fm = modelFor(d);
  const runs = runsOf(d, fm);
  const parts = [...postsOf(fm, runs), ...cutsOf(fm), ...fastenersOf(fm)];
  const params = paramsOf(d);
  const hash = hashOf({ params, runs, parts: parts.map((p) => [p.part_id, p.len_mm, p.qty]) });
  const rules = (() => {
    try { return rulesFor(d, fm); } catch (e) { return []; }
  })();
  return {
    construction: {
      drawing_id: drawing.id, project_id: drawing.project_id || null,
      title: drawing.title || '', system: d.system || 'ograja',
      status: drawing.status || 'osnutek', rev: Number(drawing.rev) || 1,
      params_json: JSON.stringify(params),
      source_json: JSON.stringify({ from: 'drawing', drawing_rev: Number(drawing.rev) || 1 }),
      hash,
    },
    runs,
    parts,
    rules,
    summary: {
      // v3.64: površina in metri po tlorisu — isti vir kot meritveni list
      area_m2: round((fm && fm.areaM2) || 0, 2),
      area_rect_m2: round((fm && fm.areaRectM2) || 0, 2),
      board_m: round((fm && fm.boardM) || 0, 2),
      joist_m: round((fm && fm.joistM) || 0, 2),
      // v3.66: nagib napušča — padec in kot sta del modela (terasa = 0)
      pad_pct: round((fm && fm.slope && fm.slope.pct) || 0, 2),
      drop_cm: round((fm && fm.slope && fm.slope.dropCm) || 0, 1),
      angle_deg: round((fm && fm.slope && fm.slope.angleDeg) || 0, 2),
      outline_points: outlineOf(d).length,
      posts: parts.filter((p) => p.kind === 'post').length,
      cuts: parts.filter((p) => p.kind === 'cut').length,
      fasteners: parts.filter((p) => p.kind === 'fastener').length,
      generator_posts: Number(fm && fm.posts) || 0,
      generator_rows: ((fm && fm.boards) || []).length,
      warning: (fm && fm.warning) || '',
      notes: (fm && fm.notes) || [],
    },
  };
}

module.exports = { build, hashOf, paramsOf, segmentsOf, outlineOf, areaOfOutline, PARAMS };
