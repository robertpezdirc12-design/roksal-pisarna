/* ─── Roksal · Zajem s terena (v2.9) ─────────────────────────────────────────
   Monter pride s terena s sliko in metrom. Cilj: nič ročnih skic, nič
   preračunavanja na papirju — iz fotografije in dveh mer nastane:
     · plan po fotografiji (stebri, deske v perspektivi) — namesto ročne skice,
     · celoten material z razrezom (isti motor kot delavnica: wsCompute),
     · vijačni načrt: kateri vijak, kam, na koliko cm, koliko kosov,
     · koraki montaže s številkami + kontrolni seznam,
     · izračun občutljivosti (kaj če je mera 2 cm več) in zaloga iz skladišča.

   Vzorec (profesionalno): ImageMeter (kalibracija s 4 točkami in znano mero,
   meritve v ravnini), Hover (fotografije → model → materialni popis; vodeno
   zajemanje, ker kakovost zajema določa kakovost izračuna), standardi WPC
   (spone 20–22/m² pri nosilcih na 40 cm, reža 5–7 mm, sidranje stebrov s
   4 sidri, razmik stebrov ≤ 150 cm).                                       */

const CAP_SYS = {
  ograja:    { label: 'Ograja', kind: 'fence', unit: 'm', def: { height: 110, post: 120, bw: 140, gap: 8 } },
  terasa:    { label: 'Terasa', kind: 'deck', unit: 'm²', def: { height: 400, post: 40, bw: 140, gap: 5 } },
  fasada:    { label: 'Fasada', kind: 'wall', unit: 'm²', def: { height: 300, post: 50, bw: 140, gap: 6 } },
  pregradna: { label: 'Pregradna stena', kind: 'wall', unit: 'm²', def: { height: 220, post: 120, bw: 140, gap: 6 } },
  napusc:    { label: 'Napušč / strop', kind: 'deck', unit: 'm²', def: { height: 250, post: 40, bw: 140, gap: 5 } },
};

// podlaga določa sidro, sveder in način pritrditve stebra/nosilca
const CAP_SUBSTRATE = {
  beton:    { label: 'Beton / plošča', anchor: 'Univerzalni vložek M10 + vijak A2 M10×110', drill: 'Ø10 mm', depth: '60 mm', perPoint: 4 },
  opeka:    { label: 'Opeka / zidak', anchor: 'Nylon vložek 12 + vijak A2 10×120', drill: 'Ø12 mm', depth: '70 mm', perPoint: 4 },
  les:      { label: 'Les / tram', anchor: 'Vijak za les A2 8×80 (predvrtaj)', drill: 'Ø5 mm', depth: '—', perPoint: 4 },
  ploscice: { label: 'Ploščice / estrih', anchor: 'Kemično sidro M10 (2K) + palica', drill: 'Ø10 mm', depth: '80 mm', perPoint: 4 },
  kovina:   { label: 'Kovina / jeklo', anchor: 'Vijak M8×30 A2 + matica + podložka', drill: 'Ø9 mm', depth: '—', perPoint: 4 },
  zemlja:   { label: 'Zemlja / tlakovec', anchor: 'Betonski temeljček 30×30 cm + sidro M10', drill: 'izkop 40 cm', depth: '40 cm', perPoint: 4 },
};

const CAP_STATUS = {
  osnutek:  { label: 'Osnutek', cls: 'b-gray' },
  oddano:   { label: 'Oddano v pisarno', cls: 'b-blue' },
  pregled:  { label: 'Pregledano', cls: 'b-green' },
};

// ── stanje čarovnika ─────────────────────────────────────────────────────────
const CAP = {
  step: 0,
  id: null,
  photo: '',
  system: 'ograja',
  substrate: 'beton',
  project_id: '',
  title: '',
  length_cm: 425,
  height_cm: 110,
  post_spacing: 120,
  board_w: 140,
  board_gap: 8,
  board_dir: 'vzdolz',
  quad: [],          // 4 točke na sliki (v % slike)
  sources: {},       // od kod mera: foto / ročno / privzeto
  notes: '',
};
const capReset = (keepPhoto) => {
  const photo = keepPhoto ? CAP.photo : '';
  Object.assign(CAP, {
    step: 0, id: null, photo, system: CAP.system, substrate: CAP.substrate, project_id: '', title: '',
    length_cm: 425, height_cm: CAP_SYS[CAP.system].def.height, post_spacing: CAP_SYS[CAP.system].def.post,
    board_w: CAP_SYS[CAP.system].def.bw, board_gap: CAP_SYS[CAP.system].def.gap, board_dir: CAP.system === 'fasada' || CAP.system === 'pregradna' ? 'pokoncno' : 'vzdolz',
    quad: [], sources: {}, notes: '', drawing_id: null, quote_id: null,
  });
};

// ── izračun: model ───────────────────────────────────────────────────────────
function capDims() {
  const S_ = CAP_SYS[CAP.system] || CAP_SYS.ograja;
  return {
    system: CAP.system,
    length_cm: Number(CAP.length_cm) || 100,
    height_cm: Number(CAP.height_cm) || S_.def.height,
    post_spacing: Number(CAP.post_spacing) || S_.def.post,
    board_w: Number(CAP.board_w) || 140,
    // v3.55: prazno polje ni »reža 0« — vzame se privzetek za vrsto, sicer se
    // model (in s tem razrez) tiho razlikuje od privzetka, ki ga kaže obrazec
    board_gap: CAP.board_gap === '' || CAP.board_gap == null ? S_.def.gap : (Number(CAP.board_gap) || 0),
    board_dir: CAP.board_dir || 'vzdolz',
    post_size: CAP.system === 'ograja' ? 68 : 40,
  };
}

function capModel(dims) {
  const d = dims || capDims();
  if (typeof wsCompute !== 'function') return null;
  try { return wsCompute(d); } catch (e) { return null; }
}

// količine iz razreza v pregledno obliko
function capPieces(model) {
  if (!model || !model.bars) return [];
  return Object.keys(model.bars).map((k) => {
    const b = model.bars[k];
    return {
      key: k,
      code: (b.profile && b.profile.code) || k,
      name: (b.profile && b.profile.name) || k,
      qty: b.minor ? b.totalPieces : b.totalPieces,
      unit: b.minor ? 'kos' : 'kos kosov',
      bars: b.barsCount,
      lengthMm: b.minor ? 0 : b.stock,
      wastePct: b.wastePct,
      eur: b.eur,
      kg: b.kg,
    };
  });
}

// ── vijačni načrt: kaj, kam, na koliko cm, koliko ──────────────────────────
function capFixings(dims, model) {
  if (!model) return [];
  const d = dims || capDims();
  const sub = CAP_SUBSTRATE[CAP.substrate] || CAP_SUBSTRATE.beton;
  const sys = CAP_SYS[d.system] || CAP_SYS.ograja;
  const rows = [];
  const push = (element, fixing, spacing, qty, formula, note, drill) => rows.push({
    element, fixing, spacing, qty: Math.max(0, Math.round(qty)), formula, note: note || '', drill: drill || '',
  });

  if (sys.kind === 'fence') {
    const posts = model.posts || 2;
    const panels = model.n || 1;
    const bands = model.vertical ? (model.cols || 1) : (model.rows || 1);
    push('Steber → podlaga', sub.anchor, '4 na steber (razmak ≥ 10 cm)',
      posts * sub.perPoint, `${sub.perPoint} × ${posts} stebrov`, 'Vijake zateguj izmenično, da se podstavek ne zvije. Predvrtaj ' + sub.drill + '.', sub.drill);
    push('Steber → pritrdilni komplet', (WS_P.pritrdilo ? WS_P.pritrdilo.name : 'Pritrdilni komplet') + ' (PK)', '1 na steber',
      posts, `1 × ${posts} stebrov`, 'Komplet poravnaj z libelo v obe smeri.');
    push(model.vertical ? 'Deska → steber (pokončno)' : 'Deska → steber (vodoravno)',
      'Vijak inox A2 5×50 (V50)', model.vertical ? '3 na desko (zgoraj/sredina/spodaj)' : '2 na konec deske',
      model.vertical ? (model.cols || 1) * 3 : bands * panels * 4,
      model.vertical ? `3 × ${model.cols} desk` : `4 × ${bands} vrst × ${panels} polj`,
      'Predvrtaj Ø4 mm; vijak 20 mm od roba deske, da ne poči.', 'Ø4 mm');
    push('Zaključna letev (zgoraj/spodaj)', 'Vijak inox A2 5×50 (V50)', '2 na stik z stebrom',
      posts * 4, `2 letvi × 2 vijaka × ${posts} stebrov`, 'Letev poravnaj z zgornjim robom desk.');
    return rows;
  }

  if (sys.kind === 'deck') {
    const joists = model.joistCount || 2;
    const clips = (model.bars && model.bars.spona) ? model.bars.spona.totalPieces : (model.rows || 1) * (joists - 1) * 2;
    const ds = (model.bars && model.bars.distancnik) ? model.bars.distancnik.totalPieces : (joists - 1) * 2;
    push('Nosilec → podlaga', sub.anchor + ' + distančnik', `na ${Math.round(d.post_spacing)} cm`,
      ds * 2, `2 × ${ds} točk`, 'Distančnik dvigne nosilec za prezračevanje (≥ 15 mm). Predvrtaj ' + sub.drill + '.', sub.drill);
    push('Deska → nosilec', 'Spona za desko (SP)', `na vsakem stičišču z nosilcem (razmik nosilcev ${Math.round(d.post_spacing)} cm)`,
      clips, `${model.rows || 1} vrst × ${joists - 1} stičišč × 2`, 'Spona drži režo 5–7 mm; ne privijaj do konca, deska mora dihati.');
    push('Vijak spone', 'Vijak inox A2 4×35 (v kompletu spone)', '1 na spono',
      clips, `1 × ${clips} spon`, 'Uporabi nastavek, ki ga dobiš s sponami.');
    push('Začetna / zaključna spona', 'Začetna spona (starter clip)', '2 na nosilec (prva in zadnja deska)',
      joists * 2, `2 × ${joists} nosilcev`, 'Prva in zadnja deska se privijata na vidno stran — uporabi zaključni profil.');
    push('Zaključni rob', 'Zaključna letev 60×25 (L60)', 'po celotnem obodu',
      2, '2 × dolžina', 'Obodno režo 10–12 mm zaradi raztezanja.');
    return rows;
  }

  // stena / fasada
  const profiles = model.postsN || Math.max(2, Math.ceil(d.length_cm / d.post_spacing) + 1);
  const bands = model.vertical ? (model.cols || 1) : (model.rows || 1) * Math.max(1, Math.ceil((d.length_cm * 10) / 3000));
  push('Alu profil → podlaga', sub.anchor, `na ${Math.round(d.post_spacing)} cm`,
    profiles * 3, `3 × ${profiles} profilov`, 'Profil podloži s tesnilnim trakom; predvrtaj ' + sub.drill + '.', sub.drill);
  push('Deska → alu profil', 'Vijak inox A2 5×50 (V50)', '3 na stik z profilom',
    bands * 3, `${bands} desk × 3`, 'Vijak v sredino profila, ne v rebro.');
  push('Distančnik / nosilec profila', 'Distančnik podkonstrukcije (DS)', `na ${Math.round(d.post_spacing)} cm`,
    profiles * 2, `2 × ${profiles}`, 'Zagotovi zračni sloj ≥ 20 mm za prezračevanje fasade.');
  return rows;
}

// potrošni material in orodje
function capConsumables(dims, model, fixings, stock) {
  if (!model) return { items: [], tools: [] };
  const d = dims || capDims();
  const sys = CAP_SYS[d.system] || CAP_SYS.ograja;
  const perimeter = Math.round(((Number(d.length_cm) + Number(d.height_cm)) * 2) / 100 * 10) / 10;
  const items = [
    { name: 'Tesnilni trak pod profili', qty: Math.max(2, Math.round(perimeter * 0.6)), unit: 'm', note: 'Prepreči prenos vlage in cviljenje' },
    { name: 'Zaščitna folija / kartonski podstavki', qty: 1, unit: 'kos', note: 'Da ne popraskaš novega materiala' },
  ];
  if (sys.kind === 'fence' || sys.kind === 'wall') {
    items.push({ name: 'Silikon za zunanjo rabo (kartuša)', qty: Math.max(1, Math.ceil(d.length_cm / 600)), unit: 'kartuša', note: 'Zaključni stiki in preboji' });
  }
  const tools = ['Baterijski vijačnik 18 V + 2 bateriji', 'Svedri ' + (CAP_SUBSTRATE[CAP.substrate] || {}).drill + ' in Ø4 mm', 'Libela 1 m + kotnik', 'Meter 5 m (kontrola mer)',
    'Rezalna žaga z listom za WPC', 'Ščipalke / kladivo z gumijasto glavo', 'Zaščitne rokavice in očala'];
  if (sys.kind === 'fence') tools.push('Ključ 10/13 + momentni ključ (sidra stebrov)');
  if (sys.kind === 'deck') tools.push('Distančniki 5 mm (reže med deskami)');
  return { items, tools };
}

// ── koraki montaže ──────────────────────────────────────────────────────────
function capSteps(dims, model, fixings) {
  if (!model) return [];
  const d = dims || capDims();
  const sys = CAP_SYS[d.system] || CAP_SYS.ograja;
  const sub = CAP_SUBSTRATE[CAP.substrate] || CAP_SUBSTRATE.beton;
  const f = (name) => (fixings || []).find((x) => x.element.toLowerCase().includes(name.toLowerCase())) || { qty: 0, fixing: '' };
  const steps = [];

  if (sys.kind === 'fence') {
    const posts = model.posts, panels = model.n;
    steps.push({ title: 'Prenesi mere na tla', text: `Od začetka označi ${posts} osi stebrov: prvi 10 cm od roba, nato vsakih ${num(Math.round(model.step / 10))} cm (skupaj ${num(d.length_cm)} cm). Preveri diagonali — morata biti enaki.`, check: 'Razmik nobenega polja ni večji od 150 cm.' });
    steps.push({ title: 'Sidraj stebre', text: `Vsak steber ${sub.perPoint}× ${sub.anchor} v ${sub.label.toLowerCase()} (${f('podlaga').qty} kos skupaj). Predvrtaj ${sub.drill}. Steber poravnaj z libelo, zateguj izmenično.`, check: 'Steber se ne premakne z roko, podstavek nalega po celi površini.' });
    steps.push({ title: 'Namesti deske', text: model.vertical ? `Pokončne deske: ${model.cols} kos po ${Math.round(model.clearH)} mm, reža ${d.board_gap} mm. Vsako desko privij s 3 vijaki A2 5×50.` : `Vodoravne deske: ${model.rows} vrst po ${panels} polj (dolžina ${Math.round(model.clearPanel)} mm). Vsako desko privij z 2 vijakoma na vsak konec (${f('deska').qty} vijakov).`, check: 'Reže med deskami so enake (${d.board_gap} mm), zgornja deska je v libeli.' });
    steps.push({ title: 'Zaključi z letvijo', text: `Zgoraj in spodaj zaključna letev 60×25, 2 vijaka na vsak stik s stebrom. Preboje in stike zatesni s silikonom.`, check: 'Ni ostrih robov, vijaki so poravnani in pobarvani/zamašeni.' });
    steps.push({ title: 'Posnami in predaj', text: 'Fotografiraj končano ograjo z istih kotov kot pri zajemu, preveri, da ni razlik z načrtom, in oddaj zajem v pisarno.', check: 'Fotografija končnega stanja je v zajemu.' });
    return steps;
  }

  if (sys.kind === 'deck') {
    const joists = model.joistCount;
    steps.push({ title: 'Postavi nosilce', text: `${joists} nosilcev na razmik ${Math.round(d.post_spacing)} cm (največ 40 cm za WPC). Pod vsak nosilec distančnik, 2 sidra na točko.`, check: 'Nosilci so v libeli (max 3 mm odstopanja na 2 m).' });
    steps.push({ title: 'Prva deska', text: 'Začni ob steni z 10–12 mm režo; prvo desko privij z začetnimi sponami na vsak nosilec.', check: 'Reža ob steni je enakomerna.' });
    steps.push({ title: 'Polagaj deske', text: `Spono v utor vsake deske in na vsak nosilec (${f('deska→nosilec').qty} spon). Reža 5–7 mm. Vsakih 4–5 vrst preveri pravokotnost.`, check: 'Reže so enake, deske se ne “stopničijo”.' });
    steps.push({ title: 'Zaključi obod', text: 'Zadnjo desko privij na vidno stran z zaključnim profilom, obodno režo 10–12 mm.', check: 'Obod ima rezervo za raztezanje.' });
    steps.push({ title: 'Čiščenje in predaja', text: 'Odstrani ostružke, obriši površino, fotografiraj in oddaj zajem.', check: 'Površina čista, ni ostankov folije.' });
    return steps;
  }

  const profiles = model.postsN;
  steps.push({ title: 'Označi profile', text: `${profiles} alu profilov na razmik ${Math.round(d.post_spacing)} cm; prvi in zadnji 5 cm od roba.`, check: 'Razmik profila ni večji od 60 cm.' });
  steps.push({ title: 'Pritrdi profile', text: `Profil podloži s tesnilnim trakom in privij s 3 sidri na profil (${f('podlaga').qty} kos). Predvrtaj ${sub.drill}.`, check: 'Profil je v libeli, zračni sloj ≥ 20 mm.' });
  steps.push({ title: 'Montiraj deske', text: model.vertical ? `Pokončne deske: ${model.cols} kos, reža ${d.board_gap} mm, 3 vijaki na stik s profilom.` : `Vodoravne deske: ${model.rows} vrst, reža ${d.board_gap} mm, 3 vijaki na stik s profilom.`, check: 'Reže enake, vijaki skriti v senci profila.' });
  steps.push({ title: 'Zaključne letve in tesnjenje', text: 'Zgoraj, spodaj in ob straneh zaključna letev; stike zatesni s silikonom.', check: 'Voda ne more za oblogo.' });
  steps.push({ title: 'Predaja', text: 'Fotografiraj celoto in detajl pritrditve, oddaj zajem v pisarno.', check: 'Fotografiji sta priloženi zajemu.' });
  return steps;
}

// ── občutljivost: kaj če je mera večja (merilna napaka) ─────────────────────
function capSensitivity(dims, model) {
  if (!model) return null;
  const d = dims || capDims();
  const plus = { ...d, length_cm: Number(d.length_cm) * 1.02, height_cm: Number(d.height_cm) * 1.02 };
  const m2 = capModel(plus);
  if (!m2) return null;
  const q = (m) => (m && m.bars ? Object.keys(m.bars).reduce((s, k) => s + (m.bars[k].minor ? m.bars[k].totalPieces : m.bars[k].barsCount), 0) : 0);
  const delta = q(m2) - q(model);
  const dBoards = ((m2.bars && m2.bars.deska140 ? m2.bars.deska140.totalPieces : 0) - (model.bars && model.bars.deska140 ? model.bars.deska140.totalPieces : 0));
  const note = delta > 0
    ? `Pri meri +2 % (${num(Math.round(Number(d.length_cm) * 0.02))} cm daljša in ${num(Math.round(Number(d.height_cm) * 0.02))} cm višja) bi potreboval ${delta} enot materiala več${dBoards > 0 ? ` (med njimi ${dBoards} desk)` : ''}.`
    : `Pri meri +2 % se količine ne spremenijo — izračun ima dovolj rezerve v palicah in zaokroževanju.`;
  return { plusPct: 2, extraUnits: delta, areaFrom: model.areaM2, areaTo: m2.areaM2, note };
}

// ── zaupanje v izračun ──────────────────────────────────────────────────────
function capConfidence() {
  const reasons = [];
  let score = 100;
  const src = CAP.sources || {};
  const need = CAP_SYS[CAP.system] && CAP_SYS[CAP.system].kind === 'fence' ? ['length_cm', 'height_cm'] : ['length_cm', 'height_cm'];
  need.forEach((k) => {
    if (src[k] === 'laser') { /* laserska mera je najvišji vir — brez odbitka */ }
    else if (src[k] === 'foto') { score -= 4; reasons.push(`${k === 'length_cm' ? 'Dolžina' : 'Višina'} je odčitana s fotografije — preveri z metrom.`); }
    else if (src[k] !== 'rocno') { score -= 15; reasons.push(`${k === 'length_cm' ? 'Dolžina' : 'Višina'}: vir ni potrjen — preveri z metrom.`); }
  });
  if (!CAP.quad || CAP.quad.length !== 4) { score -= 6; reasons.push('Površina ni označena na fotografiji — plan je shematski.'); }
  if (Number(CAP.post_spacing) > 150 && CAP.system === 'ograja') { score -= 10; reasons.push('Razmik stebrov je večji od 150 cm — preveri statiko.'); }
  if (CAP.substrate === 'zemlja') { score -= 4; reasons.push('Temelj v zemlji: potreben izkop in betoniranje.'); }
  score = Math.max(35, Math.min(100, score));
  const level = score >= 88 ? 'visoko' : score >= 70 ? 'srednje' : 'nizko';
  return { score, level, reasons };
}

// ── plan po fotografiji (perspektiva) ───────────────────────────────────────
function capHomography(src, dst) {
  if (typeof solveHomography !== 'function') return null;
  return solveHomography(src, dst);
}
const capRect = (wCm, hCm) => [{ x: 0, y: 0 }, { x: wCm, y: 0 }, { x: wCm, y: hCm }, { x: 0, y: hCm }];

// točka na sliki (v %) → položaj elementa v ravnini (cm) → nazaj na sliko
function capPlanOverlay(dims, model, quad) {
  if (!model || !quad || quad.length !== 4) return null;
  const L = Number(dims.length_cm), Hh = Number(dims.height_cm);
  const rect = capRect(L, Hh);
  const H = capHomography(quad, rect);
  if (!H || typeof applyH !== 'function') return null;
  const Hinv = capHomography(rect, quad);
  if (!Hinv) return null;
  const toImg = (x, y) => applyH(Hinv, { x, y });
  const sys = CAP_SYS[dims.system] || CAP_SYS.ograja;
  const lines = [];
  if (sys.kind === 'fence') {
    for (let i = 0; i <= model.n; i++) {
      const x = (i * L) / model.n;
      const a = toImg(x, 0), b = toImg(x, Hh);
      if (a && b) lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, cls: 'post' });
    }
    const rows = model.vertical ? 0 : model.rows;
    for (let r = 1; r < rows; r++) {
      const y = (r * Hh) / Math.max(1, rows);
      const a = toImg(0, y), b = toImg(L, y);
      if (a && b) lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, cls: 'board' });
    }
    const cols = model.vertical ? model.cols : 0;
    for (let c = 1; c < cols; c++) {
      const x = (c * L) / Math.max(1, cols);
      const a = toImg(x, 0), b = toImg(x, Hh);
      if (a && b) lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, cls: 'board' });
    }
  } else if (sys.kind === 'wall') {
    const cols = model.vertical ? model.cols : 0;
    for (let c = 0; c <= cols; c++) {
      const x = (c * L) / Math.max(1, cols);
      const a = toImg(x, 0), b = toImg(x, Hh);
      if (a && b) lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, cls: 'board' });
    }
    const nProf = model.postsN || 2;
    for (let i = 0; i < nProf; i++) {
      const x = (i * L) / Math.max(1, nProf - 1);
      const a = toImg(x, 0), b = toImg(x, Hh);
      if (a && b) lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, cls: 'post' });
    }
  } else {
    const nJ = model.joistCount || 2;
    for (let i = 0; i < nJ; i++) {
      const y = (i * Hh) / Math.max(1, nJ - 1);
      const a = toImg(0, y), b = toImg(L, y);
      if (a && b) lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, cls: 'post' });
    }
    for (let r = 1; r < (model.rows || 0); r++) {
      const y = (r * Hh) / Math.max(1, model.rows);
      const a = toImg(0, y), b = toImg(L, y);
      if (a && b) lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, cls: 'board' });
    }
  }
  return lines;
}

// ── shematska risba (brez fotografije) ─────────────────────────────────────
function capSvg(dims, model) {
  if (!model) return '';
  const d = dims;
  const sys = CAP_SYS[d.system] || CAP_SYS.ograja;
  const W = 640, Hh = 220, pad = 34;
  const sc = Math.min((W - 2 * pad) / Math.max(1, Number(d.length_cm)), (Hh - 2 * pad) / Math.max(1, Number(d.height_cm)));
  const w = Number(d.length_cm) * sc, h = Number(d.height_cm) * sc;
  const x0 = (W - w) / 2, y0 = (Hh - h) / 2;
  let inner = '';
  if (sys.kind === 'fence') {
    for (let i = 0; i <= model.n; i++) {
      const x = x0 + (i * w) / model.n;
      inner += `<rect x="${x - 1.6}" y="${y0}" width="3.2" height="${h}" fill="#1c1917"/>`;
    }
    if (!model.vertical) {
      const bands = model.rows;
      for (let r = 1; r < bands; r++) {
        const y = y0 + (r * h) / bands;
        inner += `<line x1="${x0}" y1="${y}" x2="${x0 + w}" y2="${y}" stroke="#b45309" stroke-width="1" opacity=".55"/>`;
      }
    } else {
      for (let c = 1; c < model.cols; c++) {
        const x = x0 + (c * w) / model.cols;
        inner += `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y0 + h}" stroke="#b45309" stroke-width="1" opacity=".55"/>`;
      }
    }
  } else if (sys.kind === 'wall') {
    const n = model.vertical ? model.cols : model.rows;
    for (let i = 1; i < n; i++) {
      if (model.vertical) {
        const x = x0 + (i * w) / n;
        inner += `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y0 + h}" stroke="#b45309" stroke-width="1" opacity=".5"/>`;
      } else {
        const y = y0 + (i * h) / n;
        inner += `<line x1="${x0}" y1="${y}" x2="${x0 + w}" y2="${y}" stroke="#b45309" stroke-width="1" opacity=".5"/>`;
      }
    }
    for (let i = 0; i < (model.postsN || 2); i++) {
      const x = x0 + (i * w) / Math.max(1, (model.postsN || 2) - 1);
      inner += `<rect x="${x - 1.2}" y="${y0}" width="2.4" height="${h}" fill="#1c1917" opacity=".8"/>`;
    }
  } else {
    for (let i = 0; i < (model.joistCount || 2); i++) {
      const y = y0 + (i * h) / Math.max(1, (model.joistCount || 2) - 1);
      inner += `<line x1="${x0}" y1="${y}" x2="${x0 + w}" y2="${y}" stroke="#1c1917" stroke-width="2.4"/>`;
    }
  }
  return `<svg viewBox="0 0 ${W} ${Hh}" class="cap-svg" role="img" aria-label="Shema zajema">
    <rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#fdf8f1" stroke="#d6d3d1"/>
    ${inner}
    <line x1="${x0}" y1="${y0 + h + 14}" x2="${x0 + w}" y2="${y0 + h + 14}" stroke="#57534e" marker-start="url(#cap-a)" marker-end="url(#cap-a)"/>
    <text x="${x0 + w / 2}" y="${y0 + h + 28}" text-anchor="middle" font-size="11" fill="#57534e">${num(d.length_cm)} cm</text>
    <line x1="${x0 - 14}" y1="${y0}" x2="${x0 - 14}" y2="${y0 + h}" stroke="#57534e" marker-start="url(#cap-a)" marker-end="url(#cap-a)"/>
    <text x="${x0 - 20}" y="${y0 + h / 2}" text-anchor="middle" font-size="11" fill="#57534e" transform="rotate(-90 ${x0 - 20} ${y0 + h / 2})">${num(d.height_cm)} cm</text>
    <defs><marker id="cap-a" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto"><path d="M0 0L6 3L0 6z" fill="#57534e"/></marker></defs>
  </svg>`;
}

// zaloga iz skladišča za posamezno postavko razrezne liste
function capStockInfo(p) {
  const mats = S.data.materials || [];
  const norm = (x) => String(x || '').toUpperCase();
  const code = norm(p.code);
  const m = mats.find((x) => norm(x.sku) === code)
    || mats.find((x) => norm(x.sku).startsWith(code + '-'))
    || mats.find((x) => code && norm(x.sku).includes(code));
  if (!m) return { state: 'neznano', text: '—', have: null, need: p.qty };
  const unit = m.unit || '';
  const have = Number(m.stock) || 0;
  // vijaki so v skladišču v paketih po 100 kosov — primerjaj v isti enoti
  const perPack = /paket/i.test(unit) ? 100 : 1;
  const need = p.bars > 0 ? p.bars : Math.ceil(p.qty / perPack);
  const ok = have >= need;
  return {
    state: ok ? 'ok' : 'manjka',
    text: `${num(have)} ${p.bars > 0 ? 'palic' : unit}`,
    have, need, unit,
    missing: Math.max(0, need - have),
    perPack,
  };
}

// ── UI ──────────────────────────────────────────────────────────────────────
let capBound = false;

async function renderCapture() {
  const view = document.getElementById('view');
  view.innerHTML = skeletonPage();
  try { await loadResource('projects'); } catch (e) { /* brez */ }
  try { await loadResource('measurements'); } catch (e) { /* brez */ }
  try { await loadResource('materials'); } catch (e) { /* brez */ }
  capReset(false);
  const last = (S.data.measurements || []).find((m) => m.created_by) || null;
  if (last && !CAP.photo) { /* zgodovina je spodaj */ }
  CAP.step = 0;
  capPaint();
}

function capPaint() {
  const view = document.getElementById('view');
  const dims = capDims();
  const model = capModel(dims);
  const fixings = capFixings(dims, model);
  const conf = capConfidence();
  const hist = (S.data.measurements || []).filter((m) => m.payload || m.system);

  view.innerHTML = `
    <div class="page-head">
      <div><h2>Zajem s terena</h2>
      <p>Vnesi dejanske mere in preveri izračun. Privzete vrednosti so samo primer, ne potrjena izmera.</p></div>
      <div class="actions">
        ${CAP.id ? `<button class="btn btn-ghost" id="cap-new">${icon('plus', 15)} Nov zajem</button>` : ''}
        <button class="btn btn-primary" id="cap-save">${icon('check', 15)} Shrani zajem</button>
      </div>
    </div>

    <div class="cap-steps">
      ${['Fotografija', 'Mere', 'Plan', 'Material in vijaki', 'Montaža'].map((t, i) => `
        <button class="cap-step ${CAP.step === i ? 'on' : ''} ${CAP.step > i ? 'done' : ''}" data-step="${i}">
          <span class="n">${CAP.step > i ? '✓' : i + 1}</span><span>${t}</span></button>`).join('')}
    </div>

    <div class="cap-grid">
      <div class="cap-main" id="cap-body">${capStepBody(dims, model, fixings, conf)}</div>
      <aside class="cap-side">${capSummary(dims, model, fixings, conf)}</aside>
    </div>

    ${hist.length ? `<div class="card" style="margin-top:18px">
      <div class="card-head"><h3>Moji zajemi</h3><span class="muted" style="font-size:12.5px">${hist.length} zapisov</span></div>
      <div class="table-wrap"><table class="tbl">
        <thead><tr><th>Zajem</th><th>Objekt</th><th class="num">Mere</th><th>Stanje</th><th>Datum</th><th></th></tr></thead>
        <tbody>${hist.map((m) => `<tr>
          <td><div class="strong">${esc(m.title || 'Zajem')}</div><div class="sub">${esc((CAP_SYS[m.system] || {}).label || m.kind || '')} · ${esc((CAP_SUBSTRATE[m.substrate] || {}).label || '')}</div></td>
          <td>${esc(m.project_title || '—')}</td>
          <td class="num">${num(m.length_cm)} × ${num(m.height_cm)} cm</td>
          <td>${badgeCap(m.status)}</td>
          <td class="muted">${fmtDateShort(m.created_at)}</td>
          <td class="actions"><div class="row-actions"><button data-cap-open="${m.id}" title="Odpri">${icon('edit', 15)}</button></div></td>
        </tr>`).join('')}</tbody></table></div></div>` : ''}
  `;

  capBind();
}

function badgeCap(status) {
  const s = CAP_STATUS[status] || CAP_STATUS.osnutek;
  return `<span class="badge ${s.cls}">${s.label}</span>`;
}

function capStepBody(dims, model, fixings, conf) {
  if (CAP.step === 0) return capStepPhoto();
  if (CAP.step === 1) return capStepDims(dims, model, conf);
  if (CAP.step === 2) return capStepPlan(dims, model);
  if (CAP.step === 3) return capStepMaterial(dims, model, fixings);
  return capStepMount(dims, model, fixings);
}

function capStepPhoto() {
  return `<div class="card">
    <div class="card-head"><h3>1 · Fotografija in sistem</h3></div>
    <div class="cap-photo-box" id="cap-photo-box">
      ${CAP.photo ? `<div class="cap-photo-inner"><img src="${CAP.photo}" alt="Fotografija terena" id="cap-img" />
        <svg class="cap-overlay" id="cap-overlay" viewBox="0 0 100 100" preserveAspectRatio="none"></svg></div>
        <button class="btn btn-sm cap-photo-clear" id="cap-photo-clear">Zamenjaj fotografijo</button>`
      : `<label class="cap-drop" for="cap-file">
          <div class="ico-wrap">${icon('camera', 26)}</div>
          <b>Fotografiraj ali naloži sliko</b>
          <span>Na telefonu se odpre kamera. Fotografiraj od spredaj, s celotno površino v kadru.</span>
          <span class="cap-tip">Nasvet: stoj kolikor dlje gre in drži telefon vzporedno s površino — manj popačenja, bolj točen plan.</span>
        </label>`}
      <input type="file" id="cap-file" accept="image/*" capture="environment" class="hidden" />
    </div>

    <div class="form-grid" style="margin-top:16px">
      <div class="field"><label>Sistem</label>
        <select class="input" id="cap-system">${Object.keys(CAP_SYS).map((k) => `<option value="${k}" ${CAP.system === k ? 'selected' : ''}>${CAP_SYS[k].label}</option>`).join('')}</select></div>
      <div class="field"><label>Podlaga / pritrditev</label>
        <select class="input" id="cap-substrate">${Object.keys(CAP_SUBSTRATE).map((k) => `<option value="${k}" ${CAP.substrate === k ? 'selected' : ''}>${CAP_SUBSTRATE[k].label}</option>`).join('')}</select></div>
      <div class="field"><label>Naročilo (neobvezno)</label>
        <select class="input" id="cap-project"><option value="">— brez —</option>
          ${(S.data.projects || []).map((p) => `<option value="${p.id}" ${String(CAP.project_id) === String(p.id) ? 'selected' : ''}>${esc(p.title)}</option>`).join('')}</select></div>
      <div class="field"><label>Naziv zajema</label>
        <input class="input" id="cap-title" value="${esc(CAP.title)}" placeholder="npr. Ograja terasa – Novak, Ljubljana" /></div>
    </div>
    <div class="cap-note">${icon('alert', 14)} <span>Fotografija ni obvezna — brez nje dobiš shematski plan. S fotografijo dobiš plan narisan <b>na tvoji sliki</b> (stebri in deske v perspektivi).</span></div>
    <div class="cap-nav"><span></span><button class="btn btn-primary" data-step="1">Naprej: mere ${icon('arrow-right', 15)}</button></div>
  </div>`;
}

function capStepDims(dims, model, conf) {
  const sys = CAP_SYS[CAP.system] || CAP_SYS.ograja;
  const srcChip = (k) => {
    const s = CAP.sources[k];
    const label = s === 'laser' ? 'laser' : s === 'foto' ? 's fotografije' : s === 'rocno' ? 'ročni vnos' : CAP.id ? 'vir ni potrjen' : 'primer — preveri';
    return `<span class="cap-src ${s === 'rocno' || s === 'laser' ? 'rocno' : 'privzeto'}">${label}</span>`;
  };
  return `<div class="card">
    <div class="card-head"><h3>2 · Mere</h3><span class="cap-conf srednje">Preveri mere</span></div>
    <div class="form-grid">
      <div class="field"><label>Dolžina (cm) ${srcChip('length_cm')}</label>
        <input class="input" id="cap-length" type="number" step="1" min="20" value="${CAP.length_cm}" /></div>
      <div class="field"><label>${sys.kind === 'fence' ? 'Višina' : 'Globina / višina'} (cm) ${srcChip('height_cm')}</label>
        <input class="input" id="cap-height" type="number" step="1" min="20" value="${CAP.height_cm}" /></div>
      <div class="field"><label>Razmik stebrov / nosilcev (cm)</label>
        <input class="input" id="cap-post" type="number" step="5" min="20" value="${CAP.post_spacing}" /></div>
      <div class="field"><label>Širina deske (mm)</label>
        <select class="input" id="cap-bw">
          <option value="140" ${Number(CAP.board_w) === 140 ? 'selected' : ''}>140 mm (standard)</option>
          <option value="90" ${Number(CAP.board_w) === 90 ? 'selected' : ''}>90 mm</option></select></div>
      <div class="field"><label>Reža med deskami (mm)</label>
        <input class="input" id="cap-gap" type="number" step="1" min="0" value="${CAP.board_gap}" /></div>
      <div class="field"><label>Smer desk</label>
        <select class="input" id="cap-dir">
          <option value="vzdolz" ${CAP.board_dir === 'vzdolz' ? 'selected' : ''}>vodoravno / vzdolž</option>
          <option value="pokoncno" ${CAP.board_dir === 'pokoncno' ? 'selected' : ''}>pokončno</option></select></div>
    </div>
    <div class="cap-quick">
      <span class="muted" style="font-size:12.5px">Hitre mere:</span>
      ${[200, 300, 425, 600, 800].map((v) => `<button class="chip-btn" data-len="${v}">${v} cm</button>`).join('')}
    </div>
    ${model ? `<div class="cap-facts">
      <div><span>Polja</span><b>${model.n || model.cols || '—'}</b></div>
      <div><span>Stebri / nosilci</span><b>${model.posts || model.joistCount || model.postsN || '—'}</b></div>
      <div><span>${model.vertical ? 'Deske (pokončne)' : 'Deske / vrste'}</span><b>${model.vertical ? model.cols : model.rows}</b></div>
      <div><span>Površina</span><b>${num(model.areaM2)} m²</b></div>
      <div><span>Razmik osi</span><b>${num(Math.round((model.step || 0) / 10))} cm</b></div>
    </div>` : ''}
    ${(model && model.warning && model.warning.length) ? `<div class="cap-warn">${icon('alert', 14)} ${esc(model.warning.join(' '))}</div>` : ''}
    <div class="cap-note">${icon('alert', 14)} <span>Mere vpiši tako, kot si jih izmeril z metrom. Če si jih odčital s fotografije, jih obvezno preveri — fotografija je dobra za obliko, meter za centimetre.</span></div>
    <div class="cap-nav"><button class="btn btn-ghost" data-step="0">${icon('arrow-left', 15)} Nazaj</button><button class="btn btn-primary" data-step="2">Naprej: plan ${icon('arrow-right', 15)}</button></div>
  </div>`;
}

function capStepPlan(dims, model) {
  const overlay = CAP.photo ? capPlanOverlay(dims, model, CAP.quad) : null;
  return `<div class="card">
    <div class="card-head"><h3>3 · Plan</h3><span class="muted" style="font-size:12.5px">${CAP.photo ? (CAP.quad.length === 4 ? 'plan narisan na fotografiji' : 'označi 4 vogale površine') : 'shematski plan'}</span></div>
    ${CAP.photo ? `<div class="cap-photo-box small" id="cap-photo-box">
      <div class="cap-photo-inner">
      <img src="${CAP.photo}" alt="Fotografija s planom" id="cap-img" />
      <svg class="cap-overlay" id="cap-overlay" viewBox="0 0 100 100" preserveAspectRatio="none">
        ${CAP.quad.map((p, i) => `<circle cx="${p.x}" cy="${p.y}" r="1.6" fill="#b45309" stroke="#fff" stroke-width=".5"/>`).join('')}
        ${CAP.quad.length === 4 ? `<polygon points="${CAP.quad.map((p) => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="#b45309" stroke-width=".6" stroke-dasharray="2 1.5"/>` : ''}
        ${(overlay || []).map((l) => `<line x1="${l.x1}" y1="${l.y1}" x2="${l.x2}" y2="${l.y2}" stroke="${l.cls === 'post' ? '#1c1917' : '#b45309'}" stroke-width="${l.cls === 'post' ? '.7' : '.35'}" opacity="${l.cls === 'post' ? '.9' : '.6'}" />`).join('')}
      </svg>
      </div>
      ${CAP.quad.length !== 4 ? `<div class="cap-hint">${icon('alert', 14)} Klikni 4 vogale površine (levo zgoraj → desno zgoraj → desno spodaj → levo spodaj).</div>` : `<button class="btn btn-sm cap-photo-clear" id="cap-quad-reset">Ponovi označevanje</button>`}
    </div>` : `<div class="cap-svg-box">${capSvg(dims, model)}</div>`}
    <div class="cap-note">${icon('clipboard', 14)} <span>Ta plan nadomesti ročno skico: stebri (temno) in deske (oranžno) so postavljeni po izračunu, v pravi perspektivi slike. Shrani ga k zajemu — v pisarni vidijo isto.</span></div>
    <div class="cap-nav"><button class="btn btn-ghost" data-step="1">${icon('arrow-left', 15)} Nazaj</button><button class="btn btn-primary" data-step="3">Naprej: material ${icon('arrow-right', 15)}</button></div>
  </div>`;
}

function capStepMaterial(dims, model, fixings) {
  const pieces = capPieces(model);
  const stockOf = {};
  pieces.forEach((p) => { stockOf[p.code] = capStockInfo(p); });
  const shortage = pieces.filter((p) => stockOf[p.code].state === 'manjka');
  const conf = capConfidence();
  const sens = capSensitivity(dims, model);
  const cons = capConsumables(dims, model, fixings);
  const total = pieces.reduce((s, p) => s + (p.eur || 0), 0);
  return `<div class="card">
    <div class="card-head"><h3>4 · Material in vijaki</h3><span class="cap-conf srednje">Preveri mere</span></div>

    <h4 class="cap-h">Material (iz razrezne liste)</h4>
    <div class="table-wrap"><table class="tbl">
      <thead><tr><th>Material</th><th class="num">Kosi</th><th class="num">Palice</th><th class="num">Na zalogi</th><th class="num">Vrednost</th></tr></thead>
      <tbody>${pieces.map((p) => {
        const st = stockOf[p.code];
        const short = st.state === 'manjka';
        const needTxt = st.need != null ? ` / ${num(st.need)}` : '';
        return `<tr>
          <td><div class="strong">${esc(p.name)}</div><div class="sub">${esc(p.code)}${p.wastePct ? ` · odpadek ${num(p.wastePct.toFixed(1))} %` : ''}</div></td>
          <td class="num">${num(p.qty)}</td>
          <td class="num">${p.bars ? num(p.bars) + ' × ' + num(p.lengthMm / 1000) + ' m' : '—'}</td>
          <td class="num ${short ? 'cap-short' : ''}">${esc(st.text)}${needTxt ? `<div class="sub">potrebnih ${num(st.need)} ${esc(p.bars > 0 ? 'palic' : st.unit)}</div>` : ''}${short ? ' ⚠' : ''}</td>
          <td class="num">${money2(p.eur)}</td></tr>`;
      }).join('')}</tbody>
      <tfoot><tr><td colspan="4" style="text-align:right">Material skupaj</td><td class="num strong">${money2(total)}</td></tr></tfoot>
    </table></div>

    <h4 class="cap-h">Vijačenje — kaj, kam, na koliko</h4>
    <div class="table-wrap"><table class="tbl">
      <thead><tr><th>Kam</th><th>Kaj (vijak / sidro)</th><th>Razmik</th><th class="num">Kosov</th><th>Račun</th></tr></thead>
      <tbody>${fixings.map((f) => `<tr>
        <td><div class="strong">${esc(f.element)}</div>${f.note ? `<div class="sub">${esc(f.note)}</div>` : ''}</td>
        <td>${esc(f.fixing)}${f.drill ? `<div class="sub">sveder ${esc(f.drill)}</div>` : ''}</td>
        <td>${esc(f.spacing)}</td>
        <td class="num strong">${num(f.qty)}</td>
        <td class="muted" style="font-size:12px">${esc(f.formula)}</td></tr>`).join('')}</tbody>
    </table></div>

    <h4 class="cap-h">Potrošni material</h4>
    <div class="cap-chips">${cons.items.map((i) => `<span class="cap-chip"><b>${num(i.qty)} ${esc(i.unit)}</b> ${esc(i.name)}</span>`).join('')}</div>

    ${(() => {
      if (shortage.length) {
        const list = shortage.map((p) => `${p.name} — manjka ${num(stockOf[p.code].missing)} ${p.bars > 0 ? 'palic' : stockOf[p.code].unit}`).join(', ');
        const link = can('purchase_orders', 'read') ? ` <a class="btn btn-sm btn-ghost" href="#/orders" style="margin-left:8px">${icon('box', 14)} Odpri naročilnice</a>` : '';
        return `<div class="cap-warn">${icon('alert', 14)} <span><b>Manjka na zalogi:</b> ${esc(list)}. Naročilo pripravi pisarna.${link}</span></div>`;
      }
      const unknown = pieces.filter((p) => stockOf[p.code].state === 'neznano');
      if (unknown.length) return `<div class="cap-warn soft">${icon('alert', 14)} <span>Za ${unknown.length} postavk ni ustrezne šifre v skladišču (${esc(unknown.map((p) => p.code).join(', '))}) — zalogo preveri v skladišču.</span></div>`;
      return `<div class="cap-note">${icon('check', 14)} <span>Ves material je na zalogi v tej količini — lahko ga vzameš takoj.</span></div>`;
    })()}
    ${sens ? `<div class="cap-warn soft">${icon('alert', 14)} <span><b>Kontrola mer:</b> ${esc(sens.note)} Pri naročilu velja pravilo rezerve: odvečno desko vedno prodaš, premalo pomeni drugi obisk.</span></div>` : ''}
    <div class="cap-nav"><button class="btn btn-ghost" data-step="2">${icon('arrow-left', 15)} Nazaj</button><button class="btn btn-primary" data-step="4">Naprej: montaža ${icon('arrow-right', 15)}</button></div>
  </div>`;
}

function capStepMount(dims, model, fixings) {
  const steps = capSteps(dims, model, fixings);
  const cons = capConsumables(dims, model, fixings);
  const conf = capConfidence();
  return `<div class="card">
    <div class="card-head"><h3>5 · Montaža</h3><span class="cap-conf srednje">Preveri mere</span></div>
    <ol class="cap-steps-list">
      ${steps.map((s, i) => `<li><div class="t"><b>${i + 1}. ${esc(s.title)}</b><p>${esc(s.text)}</p>
        ${s.check ? `<div class="chk">${icon('check', 13)} ${esc(s.check)}</div>` : ''}</div></li>`).join('')}
    </ol>

    <h4 class="cap-h">Vzemi s sabo</h4>
    <div class="cap-chips">${cons.tools.map((t) => `<span class="cap-chip">${esc(t)}</span>`).join('')}</div>

    <h4 class="cap-h">Kontrolne mere in meje (Iteracija 2)</h4>
    ${typeof FCK !== 'undefined' ? (() => {
      const c = FCK.runChecks({ system: CAP.system, post_spacing: dims.post_spacing, board_gap: CAP.board_gap, substrate: CAP.substrate, sources: CAP.sources, photo: !!CAP.photo });
      return `<ul class="cap-check">${c.items.map((it) => `<li style="${it.ok ? '' : 'color:#b91c1c;font-weight:600'}">${icon(it.ok ? 'check' : 'alert', 13)} ${esc(it.note)}</li>`).join('')}</ul>`;
    })() : ''}
    <h4 class="cap-h">Kontrolni seznam pred odhodom</h4>
    <ul class="cap-check">
      <li>Mere sem preveril z metrom (ne le s fotografije).</li>
      <li>Podlaga je taka, kot sem jo izbral: ${esc((CAP_SUBSTRATE[CAP.substrate] || {}).label || '')}.</li>
      <li>Razmik stebrov/nosilcev je v dovoljenih mejah (ograja ≤ 150 cm, terasa ≤ 40 cm).</li>
      <li>Material je na zalogi ali naročen (glej 4. korak).</li>
      <li>Na terenu ni ovire (žleb, klima, luč), ki bi spremenila pritrditev.</li>
    </ul>

    <div class="form-grid" style="margin-top:12px">
      <div class="field span-full"><label>Opomba s terena</label>
        <textarea class="input" id="cap-notes" rows="2" placeholder="npr. leva stran ob žlebu, beton moker, stranka želi režo 5 mm">${esc(CAP.notes)}</textarea></div>
    </div>

    ${conf.reasons.length ? `<div class="cap-warn">${icon('alert', 14)} <span><b>Preveri:</b> ${esc(conf.reasons.join(' '))}</span></div>` : ''}

    <div class="cap-nav">
      <button class="btn btn-ghost" data-step="3">${icon('arrow-left', 15)} Nazaj</button>
      <div style="display:flex;gap:8px">
        <button class="btn btn-ghost" id="cap-copy">${icon('file', 15)} Kopiraj povzetek</button>
        <button class="btn btn-ghost" id="cap-print">${icon('printer', 15)} Natisni A4</button>
        <button class="btn btn-primary" id="cap-save2">${icon('check', 15)} Shrani in oddaj</button>
      </div>
    </div>
  </div>`;
}

function capSummary(dims, model, fixings, conf) {
  if (!model) return '';
  const sys = CAP_SYS[CAP.system] || CAP_SYS.ograja;
  const fTotal = (fixings || []).reduce((s, f) => s + f.qty, 0);
  return `<div class="cap-card">
    <div class="cap-card-h">Povzetek</div>
    <div class="cap-sum-row"><span>Sistem</span><b>${esc(sys.label)}</b></div>
    <div class="cap-sum-row"><span>Podlaga</span><b>${esc((CAP_SUBSTRATE[CAP.substrate] || {}).label || '')}</b></div>
    <div class="cap-sum-row"><span>Mere</span><b>${num(dims.length_cm)} × ${num(dims.height_cm)} cm</b></div>
    <div class="cap-sum-row"><span>Površina</span><b>${num(model.areaM2)} m²</b></div>
    <div class="cap-sum-row"><span>Polja / razponi</span><b>${model.n || model.cols || model.rows || '—'}</b></div>
    <div class="cap-sum-row"><span>Stebri / nosilci</span><b>${model.posts || model.joistCount || model.postsN || '—'}</b></div>
    <div class="cap-sum-row"><span>Vijakov in sider</span><b>${num(fTotal)} kos</b></div>
    <div class="cap-sum-row"><span>Stanje mer</span><b class="cap-conf srednje">Potreben pregled</b></div>
    <div class="cap-warn soft" role="note">Vrednosti so osnova za izračun, ne dokaz izmere. Mere pred naročilom in izdelavo preverita monter in pisarna.</div>
    <div class="cap-card-f">
      <button class="btn btn-primary btn-block" id="cap-save3">${icon('check', 15)} Shrani zajem</button>
      <button class="btn btn-ghost btn-block" id="cap-print2" style="margin-top:7px">${icon('printer', 15)} Natisni A4</button>
    </div>
  </div>
  ${capNextCard(dims, model)}
  <div class="cap-card" style="margin-top:12px">
    <div class="cap-card-h">Vijačenje na kratko</div>
    ${(fixings || []).slice(0, 4).map((f) => `<div class="cap-mini"><b>${num(f.qty)}×</b> <span>${esc(f.fixing.split('(')[0])}</span><small>${esc(f.element)}</small></div>`).join('')}
  </div>`;
}

// ── vezava dogodkov ─────────────────────────────────────────────────────────
function capBind() {
  const view = document.getElementById('view');
  const on = (sel, ev, fn) => view.querySelectorAll(sel).forEach((el) => el.addEventListener(ev, fn));

  on('[data-step]', 'click', (e) => {
    const n = Number(e.currentTarget.dataset.step);
    capCollect();
    CAP.step = Math.max(0, Math.min(4, n));
    capPaint();
  });

  const file = view.querySelector('#cap-file');
  if (file) file.addEventListener('change', () => {
    const f = file.files && file.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      // sliko pomanjšamo, da shranjevanje ostane hitro (dolga stran ≤ 1400 px)
      const img = new Image();
      img.onload = () => {
        const max = 1400;
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, c.width, c.height);
        // Iteracija 2 (B09): dokazni žig na fotografiji (ura, avtor, točka, odtis)
        if (typeof EVP !== 'undefined') {
          const meta = {
            author: (S.user && S.user.name) || '',
            point: 'pred montažo', title: CAP.title || '', source: 'foto',
            dimensions: { width: c.width, height: c.height },
          };
          EVP.drawStamp(c, EVP.stampLines(meta));
          CAP.photo_meta = EVP.buildMeta(meta);
          if (navigator.geolocation && navigator.geolocation.getCurrentPosition) {
            navigator.geolocation.getCurrentPosition(
              (pos) => { CAP.photo_meta = EVP.buildMeta({ ...CAP.photo_meta, gps: { lat: pos.coords.latitude, lng: pos.coords.longitude } }); },
              () => { /* lokacija ni dovoljena — žig ostane brez GPS */ },
              { timeout: 4000, maximumAge: 600000 },
            );
          }
        }
        CAP.photo = c.toDataURL('image/jpeg', 0.82);
        CAP.quad = [];
        capPaint();
      };
      img.src = r.result;
    };
    r.readAsDataURL(f);
  });

  const clear = view.querySelector('#cap-photo-clear');
  if (clear) clear.addEventListener('click', () => { CAP.photo = ''; CAP.quad = []; capPaint(); });
  const qr = view.querySelector('#cap-quad-reset');
  if (qr) qr.addEventListener('click', () => { CAP.quad = []; capPaint(); });

  // vnose beremo sproti in osvežimo le povzetek — stran se NE prerisuje med tipkanjem,
  // sicer bi klik na naslednji korak padel na že zamenjan element
  const repaintOn = ['cap-system', 'cap-substrate', 'cap-bw', 'cap-dir', 'cap-project'];
  ['cap-system', 'cap-substrate', 'cap-project', 'cap-title', 'cap-length', 'cap-height', 'cap-post', 'cap-bw', 'cap-gap', 'cap-dir', 'cap-notes'].forEach((id) => {
    const el = view.querySelector('#' + id);
    if (!el) return;
    el.addEventListener('input', () => { capCollect(); capLive(); });
    el.addEventListener('change', () => { capCollect(); if (repaintOn.includes(id)) capPaint(); else capLive(); });
  });

  on('[data-len]', 'click', (e) => { CAP.length_cm = Number(e.currentTarget.dataset.len); CAP.sources.length_cm = 'rocno'; capPaint(); });
  on('[data-cap-open]', 'click', (e) => capOpen(Number(e.currentTarget.dataset.capOpen)));

  const bindSave = (sel) => view.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => capSave('oddano')));
  bindSave('#cap-save'); bindSave('#cap-save2'); bindSave('#cap-save3');
  const bindPrint = (sel) => view.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => capPrint()));
  bindPrint('#cap-print'); bindPrint('#cap-print2');
  view.querySelectorAll('#cap-copy').forEach((b) => b.addEventListener('click', () => capCopyText()));
  const nw = view.querySelector('#cap-new');
  if (nw) nw.addEventListener('click', () => { capReset(false); capPaint(); });

  capBindQuad();
}

// označevanje 4 vogalov površine na fotografiji
function capBindQuad() {
  const box = document.getElementById('cap-photo-box');
  const svg = document.getElementById('cap-overlay');
  const img = document.getElementById('cap-img');
  if (!box || !svg || !img) return;
  const overlay = document.getElementById('cap-overlay');
  if (CAP.quad && CAP.quad.length === 4) return; // v koraku plana je že narisano

  const pos = (ev) => {
    const r = img.getBoundingClientRect();
    const x = ((ev.clientX - r.left) / r.width) * 100;
    const y = ((ev.clientY - r.top) / r.height) * 100;
    return { x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) };
  };
  img.style.cursor = 'crosshair';
  img.addEventListener('click', (ev) => {
    if (CAP.quad.length >= 4) return;
    CAP.quad.push(pos(ev));
    const poly = CAP.quad.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="1.8" fill="#b45309" stroke="#fff" stroke-width=".5"/>`).join('');
    overlay.innerHTML = poly + (CAP.quad.length > 1 ? `<polyline points="${CAP.quad.map((p) => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="#b45309" stroke-width=".6" />` : '');
    // ko je četrti vogal postavljen, takoj preriši korak — plan se nariše brez preklapljanja
    if (CAP.quad.length === 4) setTimeout(() => capPaint(), 0);
  });
}

// pobiraj vrednosti iz obrazcev v stanje
function capCollect() {
  const v = (id) => { const el = document.getElementById(id); return el ? el.value : null; };
  const sys = v('cap-system'); if (sys) { if (sys !== CAP.system) { CAP.system = sys; CAP.height_cm = CAP_SYS[sys].def.height; delete CAP.sources.height_cm; CAP.post_spacing = CAP_SYS[sys].def.post; CAP.board_dir = (sys === 'fasada' || sys === 'preGradna' || sys === 'pregradna') ? 'pokoncno' : 'vzdolz'; } }
  const sub = v('cap-substrate'); if (sub) CAP.substrate = sub;
  const pr = v('cap-project'); if (pr != null) CAP.project_id = pr;
  const ti = v('cap-title'); if (ti != null) CAP.title = ti;
  const len = v('cap-length'); if (len != null && len !== '') { if (Number(len) !== Number(CAP.length_cm)) CAP.sources.length_cm = 'rocno'; CAP.length_cm = Number(len); }
  const h = v('cap-height'); if (h != null && h !== '') { if (Number(h) !== Number(CAP.height_cm)) CAP.sources.height_cm = 'rocno'; CAP.height_cm = Number(h); }
  // v3.76: vir zapišemo za VSAKO kritično mero, ne le za dolžino in višino —
  // pisarna mora videti, kaj je izmerjeno in kaj je samo privzetek programa.
  // Pravilo: če je vrednost enaka privzetku sistema, vira NE potrdimo (ostane
  // »privzeto«); če se od privzetka razlikuje, jo je vpisal človek → »rocno«.
  const sysDef = (CAP_SYS[CAP.system] || CAP_SYS.ograja).def;
  const srcFor = (key, value, def) => {
    if (value == null) return;
    if (String(value) === String(def)) delete CAP.sources[key];
    else CAP.sources[key] = 'rocno';
  };
  const p = v('cap-post');
  if (p != null && p !== '') { CAP.post_spacing = Number(p); srcFor('post_spacing', CAP.post_spacing, sysDef.post); }
  const bw = v('cap-bw');
  if (bw != null && bw !== '') { CAP.board_w = Number(bw); srcFor('board_w', CAP.board_w, sysDef.bw); }
  const g = v('cap-gap');
  if (g != null && g !== '') { CAP.board_gap = Number(g); srcFor('board_gap', CAP.board_gap, sysDef.gap); }
  const dir = v('cap-dir');
  if (dir) {
    CAP.board_dir = dir;
    if (dir === 'vzdolz') delete CAP.sources.board_dir; else CAP.sources.board_dir = 'rocno';
  }
  const nt = v('cap-notes'); if (nt != null) CAP.notes = nt;
}

// sprotno osveževanje povzetka, da ne skače celotna stran med tipkanjem
function capLive() {
  const dims = capDims();
  const model = capModel(dims);
  const fixings = capFixings(dims, model);
  const conf = capConfidence();
  const side = document.querySelector('.cap-side');
  if (side) { side.innerHTML = capSummary(dims, model, fixings, conf); capNextBind(); }
  const view = document.getElementById('view');
  const facts = view.querySelector('.cap-facts');
  if (facts && model) {
    facts.innerHTML = `
      <div><span>Polja</span><b>${model.n || model.cols || '—'}</b></div>
      <div><span>Stebri / nosilci</span><b>${model.posts || model.joistCount || model.postsN || '—'}</b></div>
      <div><span>Deske / vrste</span><b>${model.vertical ? model.cols : model.rows}</b></div>
      <div><span>Površina</span><b>${num(model.areaM2)} m²</b></div>
      <div><span>Razmik osi</span><b>${num(Math.round((model.step || 0) / 10))} cm</b></div>`;
  }
  // gumbe za shranjevanje je treba znova vezati (povzetek se prerisuje)
  view.querySelectorAll('#cap-save3').forEach((b) => b.addEventListener('click', () => capSave('oddano')));
  view.querySelectorAll('#cap-print2').forEach((b) => b.addEventListener('click', () => capPrint()));
}

// ── shranjevanje ────────────────────────────────────────────────────────────
function capPayload(dims, model, fixings) {
  const conf = capConfidence();
  return {
    dims: { ...dims },
    model: model ? { areaM2: model.areaM2, n: model.n, rows: model.rows, cols: model.cols, posts: model.posts, joistCount: model.joistCount, postsN: model.postsN, step: model.step, clearPanel: model.clearPanel, clearH: model.clearH } : null,
    pieces: capPieces(model),
    fixings,
    consumables: capConsumables(dims, model, fixings),
    steps: capSteps(dims, model, fixings),
    confidence: conf,
    sensitivity: capSensitivity(dims, model),
    sources: { ...CAP.sources },
    quad: CAP.quad,
    photo_meta: CAP.photo_meta || null,
    checks: (typeof FCK !== 'undefined' ? FCK.runChecks({
      system: CAP.system, post_spacing: dims.post_spacing, board_gap: CAP.board_gap,
      substrate: CAP.substrate, sources: CAP.sources, photo: !!CAP.photo,
    }).items : []),
    saved_at: new Date().toISOString(),
  };
}

async function capSave(status) {
  capCollect();
  const dims = capDims();
  const model = capModel(dims);
  if (!model) return toast('Izračun ni uspel — preveri mere.', 'err');
  const fixings = capFixings(dims, model);
  // Iteracija 2 (B10): trde meje montaže (razmik, reža) blokirajo oddajo
  const checks = typeof FCK !== 'undefined' ? FCK.runChecks({
    system: CAP.system, post_spacing: dims.post_spacing, board_gap: CAP.board_gap,
    substrate: CAP.substrate, sources: CAP.sources, photo: !!CAP.photo,
  }) : { items: [], blockers: [] };
  if (checks.blockers.length) {
    return toast(checks.blockers.map((b) => b.note).join(' ') + ' — popravi mere pred oddajo.', 'err');
  }
  const title = CAP.title.trim() || `${(CAP_SYS[CAP.system] || {}).label} ${num(dims.length_cm)} × ${num(dims.height_cm)} cm`;
  const body = {
    title,
    project_id: CAP.project_id ? Number(CAP.project_id) : null,
    kind: CAP.system,
    system: CAP.system,
    substrate: CAP.substrate,
    length_cm: dims.length_cm,
    height_cm: dims.height_cm,
    post_spacing: dims.post_spacing,
    board_dir: CAP.board_dir,
    image: CAP.photo || '',
    photo_meta: CAP.photo_meta || null,
    notes: CAP.notes || '',
    status: status || 'osnutek',
    created_by: (S.user && S.user.name) || '',
    payload: JSON.stringify(capPayload(dims, model, fixings)),
    drawing_id: CAP.drawing_id || null,
    quote_id: CAP.quote_id || null,
  };
  try {
    let row;
    const key = CAP.client_key || (CAP.client_key = (typeof OQR !== 'undefined' ? OQR.clientKey('zajem') : 'zajem-' + Date.now()));
    if (CAP.id) row = await api('/measurements/' + CAP.id, { method: 'PUT', body });
    else row = await api('/measurements', { method: 'POST', body, clientKey: key, offlineLabel: 'Zajem s terena' });
    // brez signala: zapis čaka v telefonu (B08), identifikator pride ob pošiljanju
    if (row && row.queued) {
      toast('Ni signala — zajem je shranjen v telefonu in se pošlje ob povezavi.', 'ok');
      capPaint();
      return;
    }
    CAP.client_key = '';
    CAP.id = row.id;
    S.data.measurements = [row, ...(S.data.measurements || []).filter((m) => m.id !== row.id)];
    toast(status === 'oddano' ? 'Zajem shranjen in oddan v pisarno.' : 'Zajem shranjen.');
    capPaint();
  } catch (e) {
    toast(e.message || 'Shranjevanje ni uspelo.', 'err');
  }
}

async function capOpen(id) {
  const row = (S.data.measurements || []).find((m) => m.id === id);
  if (!row) return;
  let p = {};
  try { p = row.payload ? JSON.parse(row.payload) : {}; } catch (e) { p = {}; }
  CAP.id = row.id;
  CAP.title = row.title || '';
  CAP.system = row.system || row.kind || 'ograja';
  CAP.substrate = row.substrate || 'beton';
  CAP.project_id = row.project_id || '';
  CAP.length_cm = Number(row.length_cm) || (p.dims && p.dims.length_cm) || 425;
  CAP.height_cm = Number(row.height_cm) || 110;
  CAP.post_spacing = Number(row.post_spacing) || CAP_SYS[CAP.system].def.post;
  CAP.board_dir = row.board_dir || 'vzdolz';
  CAP.photo = row.image || '';
  CAP.quad = (p.quad || []).slice();
  CAP.drawing_id = row.drawing_id || null;
  CAP.quote_id = row.quote_id || null;
  CAP.sources = p.sources || {};
  CAP.notes = row.notes || '';
  // odprt shranjen zajem pokaže mere (ne fotografije), da so številke takoj vidne
  CAP.step = 1;
  capPaint();
}

// povzetek v besedilu — za SMS / Viber v pisarno, ko ni časa za odpiranje računalnika
function capCopyText() {
  capCollect();
  const dims = capDims();
  const model = capModel(dims);
  if (!model) return toast('Ni izračuna.', 'err');
  const fixings = capFixings(dims, model);
  const pieces = capPieces(model);
  const sys = CAP_SYS[CAP.system] || CAP_SYS.ograja;
  const lines = [
    `ZAJEM S TERENA — ${CAP.title.trim() || sys.label}`,
    `${sys.label}, ${(CAP_SUBSTRATE[CAP.substrate] || {}).label || ''}`,
    `Mere: ${num(dims.length_cm)} × ${num(dims.height_cm)} cm (${num(model.areaM2)} m²). Pred izdelavo preverita monter in pisarna.`,
    `Elementi: ${model.posts || model.joistCount || model.postsN || '—'} stebrov/nosilcev, ${model.vertical ? model.cols + ' desk' : (model.rows || 0) + ' vrst'}`,
    '',
    'MATERIAL:',
    ...pieces.map((p) => `• ${p.name}: ${num(p.qty)} kos${p.bars ? ` (${num(p.bars)} palic)` : ''}`),
    '',
    'VIJAČENJE:',
    ...fixings.map((f) => `• ${f.element}: ${num(f.qty)}× ${f.fixing} — ${f.spacing}`),
    '',
    `Zajem v aplikaciji: Roksal ${typeof APP_VERSION !== 'undefined' ? APP_VERSION : ''}`,
  ];
  const txt = lines.join('\n');
  const done = () => toast('Povzetek je kopiran — prilepi v SMS ali Viber.');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(done).catch(() => capFallbackCopy(txt));
  } else capFallbackCopy(txt);
}
function capFallbackCopy(txt) {
  const ta = document.createElement('textarea');
  ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); toast('Povzetek je kopiran.'); } catch (e) { toast('Kopiranje ni dovoljeno v tem brskalniku.', 'err'); }
  ta.remove();
}

// ── tisk A4 ─────────────────────────────────────────────────────────────────
function capPrint() {
  capCollect();
  const dims = capDims();
  const model = capModel(dims);
  if (!model) return toast('Ni izračuna za tisk.', 'err');
  const fixings = capFixings(dims, model);
  const conf = capConfidence();
  const pieces = capPieces(model);
  const steps = capSteps(dims, model, fixings);
  const sys = CAP_SYS[CAP.system] || CAP_SYS.ograja;
  const w = window.open('', '_blank');
  if (!w) return toast('Brskalnik je blokiral odpiranje okna za tisk.', 'err');
  const title = CAP.title.trim() || `Zajem — ${sys.label}`;
  w.document.write(`<!DOCTYPE html><html lang="sl"><head><meta charset="utf-8"><title>${esc(title)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    body { font-family: Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #1c1917; font-size: 11px; }
    h1 { font-size: 18px; margin: 0 0 2px; } .sub { color: #78716c; font-size: 11px; }
    .row { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #b45309; padding-bottom: 8px; margin-bottom: 12px; }
    h2 { font-size: 12px; text-transform: uppercase; letter-spacing: .08em; color: #b45309; margin: 14px 0 6px; }
    table { width: 100%; border-collapse: collapse; } th, td { border-bottom: 1px solid #e7e5e4; padding: 4px 6px; text-align: left; vertical-align: top; }
    th { font-size: 9.5px; text-transform: uppercase; color: #78716c; letter-spacing: .05em; }
    td.num, th.num { text-align: right; } ol { padding-left: 16px; } li { margin-bottom: 5px; }
    .photo { max-width: 100%; max-height: 78mm; border: 1px solid #e7e5e4; border-radius: 4px; }
    .grid { display: flex; gap: 14px; } .grid > div { flex: 1; }
    .tag { display: inline-block; border: 1px solid #e7e5e4; border-radius: 10px; padding: 1px 7px; font-size: 9.5px; margin: 0 4px 4px 0; }
    .foot { margin-top: 14px; border-top: 1px solid #e7e5e4; padding-top: 6px; color: #78716c; font-size: 9.5px; }
    @media print { .noprint { display: none; } }
  </style></head><body>
  <div class="row"><div><h1>${esc(title)}</h1>
    <div class="sub">${esc(sys.label)} · ${esc((CAP_SUBSTRATE[CAP.substrate] || {}).label || '')} · ${num(dims.length_cm)} × ${num(dims.height_cm)} cm · ${num(model.areaM2)} m²<br/>
    ${esc((S.user && S.user.name) || '')} · ${new Date().toLocaleDateString('sl-SI')} · mere pred izdelavo preverita monter in pisarna</div></div>
    <div class="sub" style="text-align:right">ROKSAL d.o.o.<br/>WPC WoodCore · Kranj<br/>Zajem s terena</div></div>
  ${CAP.photo ? `<img class="photo" src="${CAP.photo}" />` : ''}
  <div class="grid"><div>
    <h2>Material</h2>
    <table><thead><tr><th>Material</th><th class="num">Kos</th><th class="num">Palic</th><th class="num">€</th></tr></thead><tbody>
    ${pieces.map((p) => `<tr><td>${esc(p.name)}<div class="sub">${esc(p.code)}</div></td><td class="num">${num(p.qty)}</td><td class="num">${p.bars || '—'}</td><td class="num">${num(p.eur.toFixed(2))}</td></tr>`).join('')}
    </tbody></table></div>
  <div>
    <h2>Vijačenje</h2>
    <table><thead><tr><th>Kam</th><th>Kaj</th><th>Razmik</th><th class="num">Kos</th></tr></thead><tbody>
    ${fixings.map((f) => `<tr><td>${esc(f.element)}</td><td>${esc(f.fixing)}</td><td>${esc(f.spacing)}</td><td class="num">${num(f.qty)}</td></tr>`).join('')}
    </tbody></table></div></div>
  <h2>Montaža</h2>
  <ol>${steps.map((s) => `<li><b>${esc(s.title)}</b> — ${esc(s.text)}</li>`).join('')}</ol>
  <h2>Preveri na terenu</h2>
  ${conf.reasons.length ? `<ul>${conf.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : '<div class="sub">Pred izdelavo preverita mere monter in pisarna.</div>'}
  ${CAP.notes ? `<h2>Opomba</h2><div>${esc(CAP.notes)}</div>` : ''}
  <div class="foot">Natisnjeno iz aplikacije Roksal ${typeof APP_VERSION !== 'undefined' ? APP_VERSION : ''} · ${new Date().toLocaleString('sl-SI')}</div>
  <script>window.onload=function(){setTimeout(function(){window.print();},250);}<\/script>
  </body></html>`);
  w.document.close();
}

window.renderCapture = renderCapture;
window.capReset = capReset;

/* ─── v3.2 · Iz zajema v delavnico in ponudbo ───────────────────────────────
   Isti vzorec kot pri skici (v3.1): zajem s terena ni več slepa ulica — iz
   izmerjenih mer nastane delavniška risba z razrezno listo in iz nje ponudba.
   Uporabijo se vrednosti v zajemu. Vir ni dokaz izmere ali odobritve;
   pred izdelavo morata mere preveriti monter in pisarna.                      */

function capNextCard(dims, model) {
  if (!model) return '';
  const canDraw = typeof can === 'function' ? can('drawings', 'create') : false;
  const canQuote = typeof can === 'function' ? can('quotes', 'create') : false;
  const seePrices = typeof can === 'function' ? can('quotes', 'read') : false;
  const bom = (model.bom || []).slice(0, 5);
  return `<div class="cap-card" style="margin-top:12px" id="cap-next">
    <div class="cap-card-h">Iz zajema naprej</div>
    <div class="sk-src" style="margin:6px 0 8px">vnesene ali privzete mere: <b>${num(dims.length_cm)} × ${num(dims.height_cm)} cm</b> — preverita monter in pisarna,
      razmik ${num(dims.post_spacing)} cm${seePrices ? ` · material ${num(model.material)} €` : ''}</div>
    ${bom.length ? `<div class="sk-bom">
      ${bom.map((r) => `<div class="sk-bom-row"><span>${esc(r.desc)}</span><b>${num(r.qty)} ${esc(r.unit)}</b></div>`).join('')}
      <div class="sk-bom-f">${num(model.piecesCount)} kosov · ${num(model.barsCount)} palic · ${Math.round(model.kg)} kg</div>
    </div>` : ''}
    ${canDraw ? `
      <button class="btn btn-sm btn-primary btn-block" data-cap-act="drawing">${CAP.drawing_id ? 'Posodobi delavniško risbo' : 'Ustvari delavniško risbo'}</button>
      ${canQuote ? `<button class="btn btn-sm btn-ghost btn-block" style="margin-top:6px" data-cap-act="quote">Ustvari ponudbo iz razreza</button>` : ''}`
      : `<div class="sk-note">Risbo in ponudbo pripravi pisarna — zajem le oddaj.</div>`}
    ${CAP.drawing_id ? `<div class="sk-link">Risba: <b>načrt #${CAP.drawing_id}</b>
      <button class="btn btn-sm btn-ghost" data-cap-act="open-drawing">Odpri risbo</button></div>` : ''}
    ${CAP.quote_id ? `<div class="sk-link">Ponudba: <b>#${CAP.quote_id}</b>
      <button class="btn btn-sm btn-ghost" data-cap-act="open-quote">Pojdi na ponudbe</button></div>` : ''}
  </div>`;
}

function capNextBind() {
  const box = document.getElementById('cap-next');
  if (!box || box.dataset.bound) return;
  box.dataset.bound = '1';
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-cap-act]');
    if (!b) return;
    const act = b.dataset.capAct;
    if (act === 'drawing') capToDrawing();
    else if (act === 'quote') capToQuote();
    else if (act === 'open-drawing') capOpenDrawing();
    else if (act === 'open-quote') { location.hash = '#/quotes'; }
  });
}

async function capToDrawing() {
  capCollect();
  const dims = capDims();
  const model = capModel(dims);
  if (!model) return toast('Izračun ni uspel — preveri mere.', 'err');
  const title = CAP.title.trim() || `${(CAP_SYS[CAP.system] || {}).label} ${num(dims.length_cm)} × ${num(dims.height_cm)} cm`;
  const payload = {
    project_id: CAP.project_id ? Number(CAP.project_id) : null,
    title,
    system: dims.system || CAP.system,
    length_cm: dims.length_cm,
    height_cm: dims.height_cm,
    post_spacing: dims.post_spacing,
    post_size: 68,
    board_w: dims.board_w,
    board_gap: dims.board_gap,
    board_dir: dims.board_dir || CAP.board_dir,
    status: 'osnutek',
    rev: CAP.drawing_id ? 2 : 1,
    rev_note: `iz zajema${CAP.id ? ' #' + CAP.id : ''}`,
    rev_log: [{ rev: CAP.drawing_id ? 2 : 1, at: new Date().toISOString().slice(0, 10), note: 'iz zajema s terena' }],
    notes: [CAP.notes, 'Mere iz zajema pred izdelavo preverita monter in pisarna.'].filter(Boolean).join('\n'),
  };
  try {
    const row = CAP.drawing_id
      ? await api('/drawings/' + CAP.drawing_id, { method: 'PUT', body: payload })
      : await api('/drawings', { method: 'POST', body: payload });
    CAP.drawing_id = row.id;
    if (CAP.id) await api('/measurements/' + CAP.id, { method: 'PUT', body: { drawing_id: row.id, quote_id: CAP.quote_id || null } });
    if (S.data) S.data.drawings = null;
    toast(`Delavniška risba »${row.title}« je pripravljena — razrez in količine.`);
    capPaint();
    capNextBind();
  } catch (e) { toast('Risbe ni bilo mogoče ustvariti: ' + e.message, 'err'); }
}

async function capToQuote() {
  const dims = capDims();
  const model = capModel(dims);
  if (!model) return toast('Razrezne liste ni mogoče izračunati.', 'err');
  try {
    if (!S.data.projects) { try { await loadResource('projects'); } catch (e) {} }
    if (!S.data.quotes) { try { await loadResource('quotes', true); } catch (e) {} }
    const proj = (S.data.projects || []).find((p) => String(p.id) === String(CAP.project_id));
    const created = await api('/quotes', {
      method: 'POST',
      body: {
        number: nextNumber('quotes', 'PON'),
        project_id: CAP.project_id ? Number(CAP.project_id) : null,
        client_id: proj ? proj.client_id : null,
        status: 'osnutek',
        notes: `Količine iz zajema s terena${CAP.id ? ' #' + CAP.id : ''}${CAP.drawing_id ? ' in risbe #' + CAP.drawing_id : ''}. Mere: ${num(dims.length_cm)} × ${num(dims.height_cm)} cm.`,
        items: model.bom.map((r) => ({ desc: r.desc, qty: r.qty, unit: r.unit, price: r.price })),
      },
    });
    CAP.quote_id = created.id;
    if (CAP.id) await api('/measurements/' + CAP.id, { method: 'PUT', body: { drawing_id: CAP.drawing_id || null, quote_id: created.id } });
    S.data.quotes = null;
    toast(`Ponudba ${created.number} je ustvarjena iz zajema (${model.bom.length} postavk).`);
    capPaint();
    capNextBind();
  } catch (e) { toast('Ponudbe ni bilo mogoče ustvariti: ' + e.message, 'err'); }
}

async function capOpenDrawing() {
  try {
    const row = await api('/drawings/' + CAP.drawing_id);
    if (typeof openWorkshopSheet === 'function') openWorkshopSheet(row);
    else location.hash = '#/workshop';
  } catch (e) { toast('Risbe ni bilo mogoče odpreti: ' + e.message, 'err'); }
}

// kartica se veže po vsakem prerisu
const _capPaint = capPaint;
capPaint = function () { _capPaint(); capNextBind(); };
