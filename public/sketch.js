/* ─── Roksal · Skica s terena (v3.0) ─────────────────────────────────────────
   Monter ne riše več na papir. Na praznem zaslonu (telefon, tablica) riše s
   prstom, a z orodji, ki vstavljajo prave elemente: stebre, deske, dimenzije,
   simbole in opombe. Risba je merilu zvesta — iz nje se izračunajo dolžine,
   število stebrov in desk ter povzetek za pisarno.

   Vzorec (profesionalno, po pregledu rešitev — ArcSite, MagicPlan):
     1. najprej merilo (mreža + merilo risbe),      2. risanje s prstom,
     3. dimenzije se vstavijo in jih je mogoče popraviti (vrednost v cm),
     4. knjižnica elementov, ki jih vstaviš (steber, deska, žleb, luč, odtok …),
     5. opombe in besedilo na risbi,                6. shrani / natisni / deli.
   ArcSite temu pravi „digitalni milimetrski papir“: prosta risba se obnaša kot
   na papirju, vstavljeni elementi pa imajo podatke, iz katerih nastane popis.  */

// ── stanje risalnega lista ──────────────────────────────────────────────────
const SK = {
  id: null,
  title: '',
  project_id: '',
  system: 'ograja',
  notes: '',
  status: 'osnutek',
  created_by: '',
  created_at: '',
  drawing_id: null,
  quote_id: null,
  elements: [],       // {type:'stroke'|'line'|'rect'|'post'|'board'|'dim'|'text'|'symbol', …}
  setup: { px_per_m: 60, grid_cm: 25, snap: true, grid: true },
  tool: 'pen',
  symbol: 'zleb',
  color: '#1c1917',
  undo: [],
  redo: [],
  drag: null,
  list: null,
};

const SK_TOOLS = [
  { key: 'pen', label: 'Pero', icon: '✏️', hint: 'riši s prstom — prosta črta' },
  { key: 'line', label: 'Črta', icon: '╱', hint: 'ravna črta od točke do točke' },
  { key: 'rect', label: 'Pravokotnik', icon: '▭', hint: 'površina (terasa, stena)' },
  { key: 'dim', label: 'Dimenzija', icon: '↔', hint: 'potegni med dvema točkama; dvojni klik = vpiši pravo mero z metra' },
  { key: 'post', label: 'Steber', icon: '▮', hint: 'klikni, kam pride steber' },
  { key: 'board', label: 'Deska', icon: '▬', hint: 'potegni po dolžini deske' },
  { key: 'text', label: 'Opomba', icon: 'T', hint: 'klikni in vpiši opombo' },
  { key: 'symbol', label: 'Simbol', icon: '◈', hint: 'vstavi simbol iz knjižnice' },
  { key: 'erase', label: 'Briši', icon: '⌫', hint: 'klikni element, da ga odstraniš' },
];

const SK_SYMBOLS = {
  zleb: { label: 'Žleb', draw: 'zleb' },
  luc: { label: 'Luč / svetilka', draw: 'luc' },
  odtok: { label: 'Odtok / peskolov', draw: 'odtok' },
  vrata: { label: 'Prehod / vrata', draw: 'vrata' },
  jasek: { label: 'Jašek / revizija', draw: 'jasek' },
  drevo: { label: 'Drevo / grm', draw: 'drevo' },
  klima: { label: 'Klimatska enota', draw: 'klima' },
  sneg: { label: 'Snegobran / ovira', draw: 'sneg' },
};

const SK_STATUS = {
  osnutek: { label: 'Osnutek', cls: 'b-gray' },
  oddano: { label: 'Oddano v pisarno', cls: 'b-blue' },
  pregled: { label: 'Pregledano', cls: 'b-green' },
};

const SK_DEFAULTS = () => ({ px_per_m: 60, grid_cm: 25, snap: true, grid: true });

// ── v3.23: KATALOG ŠABLON ───────────────────────────────────────────────────
// Monter ne začne s praznim listom: izbere šablono, ta vstavi obris, deske,
// stebre, kote in opombo s pravili. Nato popravi 2–3 mere z metra.
const skEl = {
  rect: (x1, y1, x2, y2) => ({ type: 'rect', x1, y1, x2, y2 }),
  line: (x1, y1, x2, y2) => ({ type: 'line', x1, y1, x2, y2 }),
  board: (x1, y1, x2, y2, w = 150) => ({ type: 'board', x1, y1, x2, y2, w, nolegend: true, thin: true }),
  dim: (x1, y1, x2, y2, value) => ({ type: 'dim', x1, y1, x2, y2, value }),
  post: (x, y) => ({ type: 'post', x, y }),
  text: (x, y, text) => ({ type: 'text', x, y, text }),
  sym: (x, y, kind) => ({ type: 'symbol', x, y, kind }),
};

const SK_TEMPLATES = [
  {
    key: 'terasa43', label: 'Terasa 4 × 3 m', icon: '▭', system: 'terasa',
    brings: 'obris 400 × 300 · deske 15 cm · koti · reža 6 mm ob zidu · padec 1 cm/m',
    notes: 'Terasa 4 × 3 m: reža 6 mm ob zidu, padec ≥ 1 cm/m, V1 na vsakem križišču.',
    build(k, ox, oy) {
      const W = 400, H = 300, els = [];
      els.push(skEl.rect(ox, oy, ox + W * k, oy + H * k));
      for (let y = 7.5; y < H; y += 15) els.push(skEl.board(ox, oy + y * k, ox + W * k, oy + y * k));
      els.push(skEl.dim(ox, oy + H * k + 30, ox + W * k, oy + H * k + 30, W));
      els.push(skEl.dim(ox - 36, oy, ox - 36, oy + H * k, H));
      els.push(skEl.text(ox, oy - 12, 'reža 6 mm ob zidu · padec ≥ 1 cm/m'));
      return { els, maxCm: W + 90 };
    },
  },
  {
    key: 'terasa64', label: 'Terasa 6 × 4 m (z spojem)', icon: '▬', system: 'terasa',
    brings: 'obris 600 × 400 · dve polji desk · dolžinski spoj · alu cev +3 cm',
    notes: 'Dolžinski spoj: dve deski nasprotno, alu cev 3 cm daljša; V3 na vsakem stiku letve.',
    build(k, ox, oy) {
      const W = 600, H = 400, els = [];
      els.push(skEl.rect(ox, oy, ox + W * k, oy + H * k));
      for (let y = 7.5; y < H; y += 15) {
        els.push(skEl.board(ox, oy + y * k, ox + 300 * k - 3, oy + y * k));
        els.push(skEl.board(ox + 300 * k + 3, oy + y * k, ox + W * k, oy + y * k));
      }
      els.push(skEl.line(ox + 300 * k, oy, ox + 300 * k, oy + H * k));
      els.push(skEl.dim(ox, oy + H * k + 30, ox + W * k, oy + H * k + 30, W));
      els.push(skEl.dim(ox - 36, oy, ox - 36, oy + H * k, H));
      els.push(skEl.text(ox, oy - 12, 'dolžinski spoj: deski nasprotno, alu cev +3 cm'));
      return { els, maxCm: W + 90 };
    },
  },
  {
    key: 'ograja8', label: 'Ograja 8 m ravna', icon: '│', system: 'ograja',
    brings: 'linija 800 cm · stebri na 130 cm · kot 800 · ročaj na 50 cm',
    notes: 'Ograja 8 m: stebri ≤ 130 cm, ročaj na 50 cm, V4 vidno / V7 skrito (romb).',
    build(k, ox, oy) {
      const L = 800, els = [];
      // stebri enakomerno: polje nikoli daljše od 130 cm (zadnje polje ni »ostanek«)
      const nPolj = Math.max(1, Math.ceil(L / 130));
      const step = L / nPolj;
      els.push(skEl.line(ox, oy, ox + L * k, oy));
      for (let i = 0; i <= nPolj; i++) els.push(skEl.post(ox + i * step * k, oy));
      els.push(skEl.dim(ox, oy + 34, ox + L * k, oy + 34, L));
      els.push(skEl.text(ox, oy - 16, `stebri na ${Math.round(step)} cm (${nPolj + 1}) · ročaj na 50 cm · V4 vidno / V7 skrito`));
      return { els, maxCm: L + 70, notes: `Ograja 8 m: ${nPolj + 1} stebrov na ${Math.round(step)} cm, ročaj na 50 cm, V4 vidno / V7 skrito (romb).` };
    },
  },
  {
    key: 'ograja90', label: 'Ograja z lomom 90°', icon: '⌐', system: 'ograja',
    brings: 'dve liniji 600 + 400 · vogalni steber · koti · opozorilo za kot',
    notes: 'Lom 90°: vogalni steber je skupen, v kotu 1 mm reža; stebri ≤ 130 cm.',
    build(k, ox, oy) {
      const A = 600, B = 400, els = [];
      const na = Math.max(1, Math.ceil(A / 130)), nb = Math.max(1, Math.ceil(B / 130));
      const sa = A / na, sb = B / nb;
      els.push(skEl.line(ox, oy, ox + A * k, oy));
      els.push(skEl.line(ox + A * k, oy, ox + A * k, oy + B * k));
      for (let i = 0; i <= na; i++) els.push(skEl.post(ox + i * sa * k, oy));
      for (let i = 1; i <= nb; i++) els.push(skEl.post(ox + A * k, oy + i * sb * k));
      els.push(skEl.dim(ox, oy + 34, ox + A * k, oy + 34, A));
      els.push(skEl.dim(ox + A * k + 34, oy, ox + A * k + 34, oy + B * k, B));
      els.push(skEl.text(ox, oy - 16, `vogalni steber skupen · polja ${Math.round(sa)} / ${Math.round(sb)} cm · v kotu 1 mm reža`));
      return { els, maxCm: A + 90, notes: `Lom 90°: stebri na ${Math.round(sa)} cm in ${Math.round(sb)} cm, vogalni steber skupen, v kotu 1 mm reža.` };
    },
  },
  {
    key: 'stopnice5', label: 'Stopnice 5 stopnic', icon: '⌷', system: 'terasa',
    brings: '5 stopnic 17/30 · 2 nosilca · kot višine in gaza',
    notes: 'Stopnice: višina 17 cm, gaz 30 cm, V1 na vsakem nosilcu, ročaj ob stopnicah.',
    build(k, ox, oy) {
      const n = 5, g = 30, r = 17, els = [];
      for (let i = 0; i < n; i++) {
        const x0 = ox + i * g * k, y0 = oy + (n - 1 - i) * r * k;
        els.push(skEl.rect(x0, y0, x0 + g * k, y0 + r * k));
      }
      els.push(skEl.line(ox, oy + n * r * k, ox + n * g * k, oy + n * r * k));
      els.push(skEl.dim(ox, oy + n * r * k + 28, ox + n * g * k, oy + n * r * k + 28, n * g));
      els.push(skEl.dim(ox - 34, oy, ox - 34, oy + n * r * k, n * r));
      els.push(skEl.text(ox, oy - 12, '5 stopnic · višina 17 cm · gaz 30 cm · 2 nosilca'));
      return { els, maxCm: n * g + 90 };
    },
  },
  {
    key: 'klop2', label: 'Klop 2 m', icon: '▤', system: 'terasa',
    brings: 'sedišče 200 × 45 · naslon · noge · reža 5 mm',
    notes: 'Klop 2 m: 3 deske 150×25, reža 5 mm, V1 na vsaki nogi.',
    build(k, ox, oy) {
      const L = 200, D = 45, els = [];
      els.push(skEl.rect(ox, oy, ox + L * k, oy + D * k));
      els.push(skEl.line(ox, oy - 28 * k, ox + L * k, oy - 28 * k));
      els.push(skEl.post(ox + 20 * k, oy + D * k));
      els.push(skEl.post(ox + (L - 20) * k, oy + D * k));
      els.push(skEl.dim(ox, oy + D * k + 28, ox + L * k, oy + D * k + 28, L));
      els.push(skEl.text(ox, oy - 38 * k, '3 deske 150×25 · reža 5 mm · naslon 28 cm'));
      return { els, maxCm: L + 60 };
    },
  },
  {
    key: 'fasadaOkno', label: 'Fasada z odprtino', icon: '◫', system: 'fasada',
    brings: 'stena 600 × 300 · okno · morale na 75 cm · klip',
    notes: 'Fasada: morale 40×60 na 70–80 cm, klip V6, odprtino odštej od površine.',
    build(k, ox, oy) {
      const W = 600, H = 300, els = [];
      els.push(skEl.rect(ox, oy, ox + W * k, oy + H * k));
      els.push(skEl.rect(ox + 200 * k, oy + 110 * k, ox + 320 * k, oy + 230 * k));
      for (let x = 0; x <= W; x += 75) els.push(skEl.line(ox + x * k, oy, ox + x * k, oy + H * k));
      els.push(skEl.dim(ox, oy + H * k + 30, ox + W * k, oy + H * k + 30, W));
      els.push(skEl.dim(ox - 36, oy, ox - 36, oy + H * k, H));
      els.push(skEl.text(ox, oy - 12, 'morale na 75 cm · klip V6 · odprtina 120 × 120 cm'));
      return { els, maxCm: W + 90 };
    },
  },
  {
    key: 'napusc', label: 'Napušč / pergola', icon: '▱', system: 'napusc',
    brings: 'strop 500 × 300 · nosilci na 40 cm · kapnica',
    notes: 'Napušč: nosilci na 40 cm, kapnica, padec stran od hiše.',
    build(k, ox, oy) {
      const W = 500, H = 300, els = [];
      els.push(skEl.rect(ox, oy, ox + W * k, oy + H * k));
      for (let y = 0; y <= H; y += 40) els.push(skEl.line(ox, oy + y * k, ox + W * k, oy + y * k));
      els.push(skEl.line(ox, oy + H * k, ox + W * k, oy + H * k));
      els.push(skEl.dim(ox, oy + H * k + 30, ox + W * k, oy + H * k + 30, W));
      els.push(skEl.dim(ox - 36, oy, ox - 36, oy + H * k, H));
      els.push(skEl.text(ox, oy - 12, 'nosilci na 40 cm · kapnica spredaj · padec stran od hiše'));
      return { els, maxCm: W + 90 };
    },
  },
  {
    key: 'prazna', label: 'Prazna mreža', icon: '▦', system: 'ograja',
    brings: 'nič — za posebne primere, rišeš s prstom',
    notes: '',
    build() { return { els: [], maxCm: 400 }; },
  },
];

// šablona se prilega listu: izbere merilo iz nabora in obris centrira
function skApplyTemplate(key) {
  const t = SK_TEMPLATES.find((x) => x.key === key);
  if (!t) return;
  if (SK.elements.length && typeof confirm === 'function' && !confirm('Zamenjam vsebino risbe s šablono »' + t.label + '«?')) return;
  const stage = document.getElementById('sk-stage');
  const sw = (stage && stage.clientWidth) || 900;
  const probe = t.build(1, 0, 0);
  const fit = Math.max(20, Math.min(120, Math.floor((sw - 110) / (probe.maxCm / 100))));
  const scale = [30, 40, 60, 80, 100].reduce((a, b) => (Math.abs(b - fit) < Math.abs(a - fit) ? b : a), 60);
  SK.setup.px_per_m = scale;
  const k = scale / 100;
  const ox = Math.max(48, (sw - probe.maxCm * k) / 2);
  const oy = 96;
  const out = t.build(k, ox, oy);
  SK.elements = out.els;
  SK.redo = [];
  SK.system = t.system || SK.system;
  if (out.notes || t.notes) SK.notes = out.notes || t.notes;
  // naslov: prevzemi ime šablone, razen če je uporabnik vpisal svojega
  if (!SK.title || SK_TEMPLATES.some((x) => x.label === SK.title)) SK.title = t.label;
  const sysSel = document.getElementById('sk-system');
  if (sysSel) sysSel.value = SK.system;
  const ttl = document.getElementById('sk-title');
  if (ttl) ttl.value = SK.title;
  const sc = document.getElementById('sk-scale');
  if (sc) sc.value = String(scale);
  const nts = document.getElementById('sk-notes');
  if (nts && (out.notes || t.notes)) nts.value = out.notes || t.notes;
  skPaint();
  skPaintSummary();
  if (typeof toast === 'function') toast(`Šablona »${t.label}« vstavljena — popravi mere z metra.`, 'ok');
}



// ── vstopna točka ──────────────────────────────────────────────────────────
async function renderSketch() {
  const view = document.getElementById('view');
  if (SK.list === null) {
    try { SK.list = await api('/sketches'); } catch (e) { SK.list = []; }
  }
  let projects = [];
  try { projects = (await api('/projects')) || []; } catch (e) { projects = []; }
  const role = (S.user && S.user.role) || 'prodaja';
  const canWrite = typeof can === 'function' ? can('sketches', 'update') : role !== 'racunovodja';

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Skica s terena</h2>
        <p>Prazna mreža, prst namesto svinčnika — in orodja, ki vstavijo stebre, deske, dimenzije in simbole.
           Nič ne rišeš dvakrat in nič ne računaš z glave.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-ghost" id="sk-help">Kako se riše</button>
        ${SK.id ? `<button class="btn btn-ghost" id="sk-new">+ Nova skica</button>` : ''}
        ${canWrite ? `<button class="btn btn-primary" id="sk-save">Shrani skico</button>` : ''}
      </div>
    </div>
    <div class="sk-wrap">
      <div class="card sk-canvas-card">
        <div class="sk-toolbar" id="sk-toolbar">
          ${SK_TOOLS.map((t) => `<button class="sk-tool ${SK.tool === t.key ? 'on' : ''}" data-tool="${t.key}" title="${esc(t.hint)}">
            <span class="ti">${t.icon}</span><span class="tl">${t.label}</span></button>`).join('')}
          <span class="sk-sep"></span>
          <button class="sk-tool sk-undo" id="sk-undo" title="Razveljavi">↶</button>
          <button class="sk-tool sk-undo" id="sk-redo" title="Ponovi">↷</button>
          <button class="sk-tool sk-clear" id="sk-clear" title="Počisti risbo">🗑</button>
        </div>
        <div class="sk-tpl-band" id="sk-tpl">
          <span class="sk-tpl-lbl">Šablona:</span>
          ${SK_TEMPLATES.map((t) => `<button class="sk-tpl" data-tpl="${t.key}" title="${esc(t.brings)}">
            <span class="ico">${t.icon}</span><span>${t.label}</span></button>`).join('')}
        </div>
        <div class="sk-subbar">
          <label class="sk-mini">Simbol:
            <select id="sk-symbol" class="input sk-input-mini">
              ${Object.keys(SK_SYMBOLS).map((k) => `<option value="${k}" ${SK.symbol === k ? 'selected' : ''}>${SK_SYMBOLS[k].label}</option>`).join('')}
            </select></label>
          <label class="sk-mini">Mreža:
            <select id="sk-grid" class="input sk-input-mini">
              <option value="0">brez</option>
              <option value="25">25 cm</option>
              <option value="50">50 cm</option>
              <option value="100">1 m</option>
            </select></label>
          <label class="sk-mini sk-check"><input type="checkbox" id="sk-snap" ${SK.setup.snap ? 'checked' : ''}/> pripni na mrežo</label>
          <label class="sk-mini">Merilo:
            <select id="sk-scale" class="input sk-input-mini">
              ${[30, 40, 60, 80, 100, 140].map((v) => `<option value="${v}" ${SK.setup.px_per_m === v ? 'selected' : ''}>${v} px / m</option>`).join('')}
            </select></label>
          <span class="sk-hint" id="sk-hint">${esc((SK_TOOLS.find((t) => t.key === SK.tool) || {}).hint || '')}</span>
        </div>
        <div class="sk-stage" id="sk-stage">
          <svg id="sk-svg" class="sk-svg" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <marker id="sk-arrow" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
                <path d="M0 0 L8 3 L0 6 z" fill="#b45309"/></marker>
              <marker id="sk-arrow-s" markerWidth="9" markerHeight="9" refX="1" refY="3" orient="auto">
                <path d="M8 0 L0 3 L8 6 z" fill="#b45309"/></marker>
            </defs>
            <g id="sk-grid-g"></g>
            <g id="sk-el"></g>
            <g id="sk-live"></g>
          </svg>
        </div>
        <div class="sk-foot">
          <span class="sk-scalebar" id="sk-scalebar"></span>
          <span class="muted">Meri v cm; risba je približek — mere z metra vpiši v dimenzije.</span>
        </div>
      </div>

      <aside class="card sk-side">
        <div class="card-head"><h3>Podatki skice</h3><span class="badge ${(SK_STATUS[SK.status] || SK_STATUS.osnutek).cls}">${(SK_STATUS[SK.status] || SK_STATUS.osnutek).label}</span></div>
        <div class="form-grid">
          <div class="field span-full"><label>Naziv</label>
            <input class="input" id="sk-title" value="${esc(SK.title)}" placeholder="npr. Ograja ob terasi – Novak" /></div>
          <div class="field"><label>Sistem</label>
            <select class="input" id="sk-system">
              ${Object.keys(CAP_SYS || {}).map((k) => `<option value="${k}" ${SK.system === k ? 'selected' : ''}>${CAP_SYS[k].label}</option>`).join('')}
            </select></div>
          <div class="field"><label>Naročilo</label>
            <select class="input" id="sk-project"><option value="">— brez —</option>
              ${(projects || []).map((p) => `<option value="${p.id}" ${String(SK.project_id) === String(p.id) ? 'selected' : ''}>${esc(p.title)}</option>`).join('')}
            </select></div>
          <div class="field span-full"><label>Opomba s terena</label>
            <textarea class="input" id="sk-notes" rows="2" placeholder="npr. leva stran ob žlebu, beton moker, stranka želi režo 5 mm">${esc(SK.notes)}</textarea></div>
        </div>

        <h4 class="sk-h">Vstavi po merah</h4>
        <p class="muted sk-tiny">Namesto risanja na oko: vpiši dolžino in kot — element se vstavi točno.</p>
        <div class="sk-insert">
          <select class="input sk-input-mini" id="sk-ins-what">
            <option value="board">Deska (dolžina)</option>
            <option value="dim">Dimenzija (mera)</option>
            <option value="post_row">Vrsta stebrov (razmik)</option>
          </select>
          <input class="input sk-input-mini" id="sk-ins-len" type="number" min="10" step="5" value="200" title="dolžina v cm" />
          <span class="sk-cm">cm</span>
          <input class="input sk-input-mini" id="sk-ins-extra" type="number" min="10" step="5" value="120" title="razmik v cm (za vrsto stebrov)" />
          <span class="sk-cm" id="sk-ins-extra-u">razmik</span>
          <select class="input sk-input-mini" id="sk-ins-angle">
            <option value="0">→ 0°</option><option value="90">↓ 90°</option>
            <option value="45">↘ 45°</option><option value="180">← 180°</option>
          </select>
          <button class="btn btn-sm btn-primary" id="sk-ins-add">Vstavi</button>
        </div>

        <h4 class="sk-h">Koliko je narisanega</h4>
        <div class="sk-sum" id="sk-sum"></div>
        <div class="sk-warn hidden" id="sk-warn"></div>

        <h4 class="sk-h">Iz skice naprej</h4>
        <div class="sk-next" id="sk-next"></div>

        <div class="sk-actions">
          <button class="btn btn-ghost btn-block" id="sk-print">Natisni A4</button>
          <button class="btn btn-ghost btn-block" id="sk-copy">Kopiraj povzetek</button>
          <button class="btn btn-ghost btn-block" id="sk-export">Shrani kot sliko (SVG)</button>
        </div>
      </aside>
    </div>

    <div class="card" style="margin-top:16px">
      <div class="card-head"><h3>Moje skice</h3><span class="muted">${(SK.list || []).length} zapisov</span></div>
      ${(SK.list || []).length ? `<div class="tbl-wrap sk-tbl"><table class="tbl">
        <thead><tr><th>Skica</th><th>Sistem</th><th>Naročilo</th><th>Elementi</th><th>Stanje</th><th>Datum</th><th></th></tr></thead>
        <tbody>${(SK.list || []).map((k) => {
          const el = Array.isArray(k.elements) ? k.elements : [];
          const c = skCount(el);
          return `<tr data-row="${k.id}">
            <td><b>${esc(k.title)}</b><div class="muted" style="font-size:12px">${esc(k.notes || '').slice(0, 60)}</div>
              ${k.drawing_id || k.quote_id ? `<div class="sk-badges">${k.drawing_id ? `<span class="sk-badge">risba #${k.drawing_id}</span>` : ''}${k.quote_id ? `<span class="sk-badge">ponudba #${k.quote_id}</span>` : ''}</div>` : ''}</td>
            <td>${esc((CAP_SYS[k.system] || {}).label || k.system || '—')}</td>
            <td>${esc(k.project_title || '—')}</td>
            <td class="num">${c.total}</td>
            <td><span class="badge ${(SK_STATUS[k.status] || SK_STATUS.osnutek).cls}">${(SK_STATUS[k.status] || SK_STATUS.osnutek).label}</span></td>
            <td>${fmtDate(k.created_at)}</td>
            <td class="actions"><div class="row-actions">
              <button data-sk-open="${k.id}" title="Odpri">${icon('edit', 15)}</button>
              <button data-sk-del="${k.id}" title="Izbriši">${icon('trash', 15)}</button>
            </div></td></tr>`;
        }).join('')}</tbody></table></div>`
        : `<div class="empty">Še ni skice. Izberi orodje zgoraj in začni risati — ali vstavi prvo desko po merah.</div>`}
    </div>`;

  // ── stanja vmesnika iz nastavitve ────────────────────────────────────────
  const gridSel = document.getElementById('sk-grid');
  if (gridSel) gridSel.value = SK.setup.grid === false ? '0' : String(SK.setup.grid_cm || 25);
  skBind(projects);
  skPaint();
}

// ── vezava dogodkov ────────────────────────────────────────────────────────
function skBind(projects) {
  const view = document.getElementById('view');
  const on = (sel, ev, fn) => view.querySelectorAll(sel).forEach((el) => el.addEventListener(ev, fn));
  on('#sk-toolbar [data-tool]', 'click', (e) => {
    SK.tool = e.currentTarget.dataset.tool;
    SK.drag = null;
    document.querySelectorAll('#sk-toolbar .sk-tool[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === SK.tool));
    const hint = document.getElementById('sk-hint');
    if (hint) hint.textContent = (SK_TOOLS.find((t) => t.key === SK.tool) || {}).hint || '';
    const svg = document.getElementById('sk-svg');
    if (svg) svg.style.cursor = SK.tool === 'erase' ? 'not-allowed' : 'crosshair';
  });
  on('#sk-tpl [data-tpl]', 'click', (e) => { e.preventDefault(); skApplyTemplate(e.currentTarget.dataset.tpl); });
  on('#sk-symbol', 'change', (e) => { SK.symbol = e.currentTarget.value; });
  on('#sk-grid', 'change', (e) => {
    const v = Number(e.currentTarget.value);
    SK.setup.grid = v > 0; SK.setup.grid_cm = v || 25; skPaint();
  });
  on('#sk-snap', 'change', (e) => { SK.setup.snap = e.currentTarget.checked; });
  on('#sk-scale', 'change', (e) => { SK.setup.px_per_m = Number(e.currentTarget.value) || 60; skPaint(); });
  on('#sk-undo', 'click', () => { if (SK.elements.length) { SK.redo.push(SK.elements.pop()); skPaint(); } });
  on('#sk-redo', 'click', () => { if (SK.redo.length) { SK.elements.push(SK.redo.pop()); skPaint(); } });
  on('#sk-clear', 'click', () => {
    if (!SK.elements.length) return;
    if (!confirm('Počisti celotno risbo? Tega ni mogoče razveljaviti.')) return;
    SK.elements = []; SK.undo = []; SK.redo = []; skPaint();
  });
  on('#sk-new', 'click', () => { skReset(true); renderSketch(); });
  on('#sk-save', 'click', skSave);
  on('#sk-print', 'click', skPrint);
  on('#sk-copy', 'click', skCopy);
  on('#sk-export', 'click', skExportSvg);
  on('#sk-help', 'click', skHelp);
  // prenos v delavnico / ponudbo (kartica se prerisuje, zato delegirano na #sk-next)
  const nextBox = document.getElementById('sk-next');
  if (nextBox) {
    nextBox.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-sk-act]');
      if (!b) return;
      const act = b.dataset.skAct;
      if (act === 'drawing') skToDrawing();
      else if (act === 'quote') skToQuote();
      else if (act === 'open-drawing') skOpenDrawing();
      else if (act === 'open-quote') { location.hash = '#/quotes'; }
      else if (act === 'submit') skSubmit();
    });
  }

  on('#sk-title', 'change', (e) => { SK.title = e.currentTarget.value; });
  on('#sk-notes', 'change', (e) => { SK.notes = e.currentTarget.value; });
  on('#sk-system', 'change', (e) => { SK.system = e.currentTarget.value; });
  on('#sk-project', 'change', (e) => { SK.project_id = e.currentTarget.value; });

  // vstavljanje po merah
  on('#sk-ins-what', 'change', () => skInsFields());
  on('#sk-ins-add', 'click', skInsert);
  skInsFields();

  // risanje po platnu
  const svg = document.getElementById('sk-svg');
  if (!svg) return;
  const pt = (ev) => {
    const r = svg.getBoundingClientRect();
    const vb = svg.viewBox.baseVal;
    const scale = vb && vb.width ? vb.width / svg.clientWidth : 1;
    let x = (ev.clientX - r.left) * scale;
    let y = (ev.clientY - r.top) * (vb && vb.height ? vb.height / svg.clientHeight : scale);
    if (SK.setup.snap && SK.setup.grid_cm > 0) {
      const step = (SK.setup.grid_cm / 100) * SK.setup.px_per_m;
      x = Math.round(x / step) * step; y = Math.round(y / step) * step;
    }
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
  };

  svg.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    const p = pt(ev);
    if (SK.tool === 'erase') { skEraseAt(p); return; }
    if (SK.tool === 'text') { skAskText(p); return; }
    if (SK.tool === 'post') { skAdd({ type: 'post', x: p.x, y: p.y }); return; }
    if (SK.tool === 'symbol') { skAdd({ type: 'symbol', x: p.x, y: p.y, kind: SK.symbol }); return; }
    svg.setPointerCapture(ev.pointerId);
    if (SK.tool === 'pen') {
      SK.drag = { type: 'stroke', pts: [p] };
    } else {
      SK.drag = { type: SK.tool === 'board' ? 'board' : SK.tool, x1: p.x, y1: p.y, x2: p.x, y2: p.y };
    }
    skLive();
  });
  svg.addEventListener('pointermove', (ev) => {
    if (!SK.drag) return;
    const p = pt(ev);
    if (SK.drag.type === 'stroke') {
      const last = SK.drag.pts[SK.drag.pts.length - 1];
      if (Math.hypot(p.x - last.x, p.y - last.y) < 2) return;
      SK.drag.pts.push(p);
    } else {
      SK.drag.x2 = p.x; SK.drag.y2 = p.y;
    }
    skLive();
  });
  svg.addEventListener('pointerup', () => {
    if (!SK.drag) return;
    const d = SK.drag; SK.drag = null;
    const long = d.type === 'stroke' ? d.pts.length > 1 : Math.hypot((d.x2 || 0) - d.x1, (d.y2 || 0) - d.y1) > 4;
    if (long) skAdd(d);
    else { skLive(); }
  });
  svg.addEventListener('pointercancel', () => { SK.drag = null; skLive(); });

  // dvojni klik na dimenzijo: vpišeš pravo mero z metra — po njej se premeri cela risba
  svg.addEventListener('dblclick', (ev) => {
    const p = pt(ev);
    const el = skHit(p, 'dim');
    if (!el) { toast('Za popravek mere klikni dvakrat na dimenzijo.'); return; }
    const cur = Math.round(el.value || skCm(Math.hypot(el.x2 - el.x1, el.y2 - el.y1)));
    const v = prompt('Prava mera z metra (cm):', String(cur));
    if (v === null) return;
    const real = Number(String(v).replace(',', '.'));
    if (!real || real < 5) { toast('Mera mora biti vsaj 5 cm.'); return; }
    skCalibrate(el, real);
  });
}

function skInsFields() {
  const what = document.getElementById('sk-ins-what');
  const extra = document.getElementById('sk-ins-extra');
  const angle = document.getElementById('sk-ins-angle');
  if (!what) return;
  const w = what.value;
  if (extra) extra.style.display = w === 'post_row' ? '' : 'none';
  const u = document.getElementById('sk-ins-extra-u');
  if (u) u.style.display = w === 'post_row' ? '' : 'none';
  if (angle) angle.style.display = w === 'post_row' ? 'none' : '';
}

// ── risanje ────────────────────────────────────────────────────────────────
function skAdd(el) {
  SK.elements.push(el);
  SK.redo = [];
  skPaint();
}

function skReset(blank) {
  SK.id = null; SK.title = ''; SK.project_id = ''; SK.notes = ''; SK.status = 'osnutek';
  SK.drawing_id = null; SK.quote_id = null; SK.override = {};
  SK.elements = []; SK.undo = []; SK.redo = [];
  if (blank) SK.setup = SK_DEFAULTS();
}

function skGrid() {
  const svg = document.getElementById('sk-svg');
  const g = document.getElementById('sk-grid-g');
  if (!svg || !g) return;
  const w = svg.clientWidth || 860, h = svg.clientHeight || 440;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  if (!SK.setup.grid || !SK.setup.grid_cm) { g.innerHTML = ''; skScalebar(w); return; }
  const step = (SK.setup.grid_cm / 100) * SK.setup.px_per_m;
  let out = '';
  for (let x = 0; x <= w; x += step) {
    const big = Math.abs((x / step) % 4) < 0.01;
    out += `<line x1="${x}" y1="0" x2="${x}" y2="${h}" stroke="${big ? '#d6d3d1' : '#efeceb'}" stroke-width="1"/>`;
  }
  for (let y = 0; y <= h; y += step) {
    const big = Math.abs((y / step) % 4) < 0.01;
    out += `<line x1="0" y1="${y}" x2="${w}" y2="${y}" stroke="${big ? '#d6d3d1' : '#efeceb'}" stroke-width="1"/>`;
  }
  g.innerHTML = out;
  skScalebar(w);
}

function skScalebar(w) {
  const sb = document.getElementById('sk-scalebar');
  if (!sb) return;
  const px = SK.setup.px_per_m;
  const meter = Math.min(3, Math.max(1, Math.round((w * 0.25) / px)));
  sb.innerHTML = `<span class="bar" style="width:${meter * px}px"></span> <span class="nowrap">${meter} m</span>
    <span class="muted" style="margin-left:8px;white-space:nowrap">list ≈ ${(w / px).toFixed(1)} × ${((document.getElementById('sk-svg') || {}).clientHeight / px || 0).toFixed(1)} m</span>`;
}

function skPaint() {
  skGrid();
  const g = document.getElementById('sk-el');
  if (!g) return;
  g.innerHTML = SK.elements.map((el, i) => skRender(el, i)).join('');
}

function skLive() {
  const g = document.getElementById('sk-live');
  if (!g) return;
  g.innerHTML = SK.drag ? skRender(SK.drag, -1, true) : '';
}

const skNum = (v) => new Intl.NumberFormat('sl-SI', { maximumFractionDigits: 1 }).format(Number(v) || 0);
const skPx = (cm) => (Number(cm) / 100) * SK.setup.px_per_m;   // cm → px na listu
const skCm = (px) => (Number(px) / SK.setup.px_per_m) * 100;   // px → cm

function skRender(el, i, live) {
  const op = live ? 'opacity=".75"' : '';
  const stroke = SK.color;
  switch (el.type) {
    case 'stroke':
      return `<polyline ${op} points="${el.pts.map((p) => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'line':
      return `<line ${op} x1="${el.x1}" y1="${el.y1}" x2="${el.x2}" y2="${el.y2}" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round"/>`;
    case 'rect': {
      const x = Math.min(el.x1, el.x2), y = Math.min(el.y1, el.y2);
      const w = Math.abs(el.x2 - el.x1), h = Math.abs(el.y2 - el.y1);
      return `<rect ${op} x="${x}" y="${y}" width="${w}" height="${h}" fill="rgba(180,83,9,.06)" stroke="${stroke}" stroke-width="2"/>
        <text x="${x + 5}" y="${y + 16}" font-size="11.5" fill="#78716c">${skNum(skCm(w))} × ${skNum(skCm(h))} cm</text>`;
    }
    case 'board': {
      // v3.23: v šablonah je deska tanka črta (vzorec desk), sicer polna deska
      const wpx = el.thin ? 1.1 : Math.max(5, skPx((el.w || 140) / 10));
      return `<line ${op} x1="${el.x1}" y1="${el.y1}" x2="${el.x2}" y2="${el.y2}" stroke="#b45309" stroke-width="${wpx}" stroke-linecap="butt" opacity="${el.thin ? '.5' : '.82'}"/>
        ${el.nolegend ? '' : `<text x="${(el.x1 + el.x2) / 2}" y="${(el.y1 + el.y2) / 2 - wpx / 2 - 4}" font-size="11" fill="#92400e" text-anchor="middle">deska ${skNum(skCm(Math.hypot(el.x2 - el.x1, el.y2 - el.y1)))} cm</text>`}`;
    }
    case 'post':
      return `<rect ${op} x="${el.x - 6}" y="${el.y - 6}" width="12" height="12" rx="2" fill="#1c1917" stroke="#fff" stroke-width="1.5"/>
        <text x="${el.x}" y="${el.y + 22}" font-size="10" fill="#57534e" text-anchor="middle">S</text>`;
    case 'dim': {
      const len = skCm(Math.hypot(el.x2 - el.x1, el.y2 - el.y1));
      const mx = (el.x1 + el.x2) / 2, my = (el.y1 + el.y2) / 2;
      return `<line ${op} x1="${el.x1}" y1="${el.y1}" x2="${el.x2}" y2="${el.y2}" stroke="#b45309" stroke-width="1.4"
          marker-start="url(#sk-arrow-s)" marker-end="url(#sk-arrow)"/>
        <line x1="${el.x1}" y1="${el.y1 - 5}" x2="${el.x1}" y2="${el.y1 + 5}" stroke="#b45309" stroke-width="1.4"/>
        <line x1="${el.x2}" y1="${el.y2 - 5}" x2="${el.x2}" y2="${el.y2 + 5}" stroke="#b45309" stroke-width="1.4"/>
        <rect x="${mx - 26}" y="${my - 11}" width="52" height="17" rx="3" fill="#fff" stroke="#e7e5e4"/>
        <text x="${mx}" y="${my + 2}" font-size="12" font-weight="600" fill="#92400e" text-anchor="middle">${skNum(el.value || len)} cm</text>`;
    }
    case 'text':
      return `<text ${op} x="${el.x}" y="${el.y}" font-size="13" fill="#44403c" font-style="italic">${esc(el.text)}</text>`;
    case 'symbol': {
      const s = SK_SYMBOLS[el.kind] || SK_SYMBOLS.zleb;
      return `<g ${op} transform="translate(${el.x},${el.y})">
        ${skSymbolPath(s.draw)}
        <text x="0" y="20" font-size="10" fill="#57534e" text-anchor="middle">${esc(s.label)}</text></g>`;
    }
    default:
      return '';
  }
}

function skSymbolPath(kind) {
  const S = 'stroke="#b45309" stroke-width="1.6" fill="none"';
  switch (kind) {
    case 'zleb': return `<rect x="-7" y="-4" width="14" height="8" rx="2" ${S}/><line x1="-11" y1="0" x2="11" y2="0" ${S} stroke-dasharray="2 2"/>`;
    case 'luc': return `<circle cx="0" cy="0" r="6" ${S}/><line x1="-10" y1="0" x2="-6" y2="0" ${S}/><line x1="6" y1="0" x2="10" y2="0" ${S}/>`;
    case 'odtok': return `<circle cx="0" cy="0" r="6.5" ${S}/><line x1="-6.5" y1="-6.5" x2="6.5" y2="6.5" ${S}/>`;
    case 'vrata': return `<path d="M-8 6 L-8 -6 M-8 -6 A12 12 0 0 1 4 6" ${S}/>`;
    case 'jasek': return `<rect x="-7" y="-7" width="14" height="14" ${S}/><line x1="-7" y1="-7" x2="7" y2="7" ${S}/><line x1="7" y1="-7" x2="-7" y2="7" ${S}/>`;
    case 'drevo': return `<circle cx="0" cy="0" r="8" ${S}/><circle cx="0" cy="0" r="3" ${S}/>`;
    case 'klima': return `<rect x="-8" y="-5" width="16" height="10" rx="1.5" ${S}/><line x1="-5" y1="0" x2="5" y2="0" ${S}/>`;
    case 'sneg': return `<path d="M-8 0 L8 0 M0 -8 L0 8 M-6 -6 L6 6 M6 -6 L-6 6" ${S}/>`;
    default: return `<circle r="6" ${S}/>`;
  }
}

function skEraseAt(p) {
  const hit = (el) => {
    if (el.type === 'post' || el.type === 'symbol' || el.type === 'text') return Math.hypot(el.x - p.x, el.y - p.y) < 22;
    if (el.type === 'stroke') return el.pts.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 12);
    if (el.type === 'rect') {
      const x1 = Math.min(el.x1, el.x2), x2 = Math.max(el.x1, el.x2);
      const y1 = Math.min(el.y1, el.y2), y2 = Math.max(el.y1, el.y2);
      return p.x > x1 - 10 && p.x < x2 + 10 && (Math.abs(p.y - y1) < 12 || Math.abs(p.y - y2) < 12);
    }
    // line, board, dim: razdalja do odseka
    const dx = el.x2 - el.x1, dy = el.y2 - el.y1;
    const t = Math.max(0, Math.min(1, ((p.x - el.x1) * dx + (p.y - el.y1) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(el.x1 + t * dx - p.x, el.y1 + t * dy - p.y) < 12;
  };
  for (let i = SK.elements.length - 1; i >= 0; i--) {
    if (hit(SK.elements[i])) { SK.elements.splice(i, 1); skPaint(); return; }
  }
}

// najdi element pod točko (po vrsti, od najmlajšega)
function skHit(p, onlyType) {
  for (let i = SK.elements.length - 1; i >= 0; i--) {
    const el = SK.elements[i];
    if (onlyType && el.type !== onlyType) continue;
    if (el.type === 'dim' || el.type === 'line' || el.type === 'board') {
      const dx = el.x2 - el.x1, dy = el.y2 - el.y1;
      const t = Math.max(0, Math.min(1, ((p.x - el.x1) * dx + (p.y - el.y1) * dy) / (dx * dx + dy * dy || 1)));
      if (Math.hypot(el.x1 + t * dx - p.x, el.y1 + t * dy - p.y) < 14) return el;
    } else if (el.type === 'post' || el.type === 'symbol' || el.type === 'text') {
      if (Math.hypot(el.x - p.x, el.y - p.y) < 20) return el;
    }
  }
  return null;
}

// znana mera z metra premeri celotno risbo (kalibracija merila)
function skCalibrate(dimEl, realCm) {
  const curCm = skCm(Math.hypot(dimEl.x2 - dimEl.x1, dimEl.y2 - dimEl.y1));
  if (!curCm || curCm <= 0) return;
  const k = realCm / curCm;
  SK.elements.forEach((el) => {
    if (el.pts) el.pts = el.pts.map((q) => ({ x: q.x * k, y: q.y * k }));
    ['x', 'y', 'x1', 'y1', 'x2', 'y2'].forEach((f) => { if (typeof el[f] === 'number') el[f] = Math.round(el[f] * k * 10) / 10; });
  });
  // merilo na listu ostane; spremeni se le risba — zdaj se ujema z mero z metra
  dimEl.value = realCm;
  skPaint();
  toast(`Mera ${skNum(realCm)} cm upoštevana — po njej so premerjeni vsi elementi risbe.`);
}

function skAskText(p) {
  const t = prompt('Opomba na risbi:', '');
  if (t && t.trim()) skAdd({ type: 'text', x: p.x, y: p.y, text: t.trim().slice(0, 80) });
}

// ── vstavljanje po merah (funkcije, ki vstavljajo) ─────────────────────────
function skInsert() {
  const what = (document.getElementById('sk-ins-what') || {}).value || 'board';
  const len = Number((document.getElementById('sk-ins-len') || {}).value) || 200;
  const extra = Number((document.getElementById('sk-ins-extra') || {}).value) || 120;
  const angle = Number((document.getElementById('sk-ins-angle') || {}).value) || 0;
  if (len < 10) return toast('Dolžina mora biti vsaj 10 cm.');
  const rad = (angle * Math.PI) / 180;
  const x0 = 40, y0 = 40 + SK.elements.length * 6 % 120;
  const x1 = x0, y1 = y0;
  const x2 = x0 + Math.cos(rad) * skPx(len), y2 = y0 + Math.sin(rad) * skPx(len);

  if (what === 'board') {
    skAdd({ type: 'board', x1, y1, x2, y2, w: 140 });
    toast(`Vstavljena deska ${skNum(len)} cm.`);
  } else if (what === 'dim') {
    skAdd({ type: 'dim', x1, y1, x2, y2, value: len });
    toast(`Vstavljena dimenzija ${skNum(len)} cm.`);
  } else {
    // vrsta stebrov: prvi na začetku, nato na razmik
    const n = Math.max(2, Math.floor(len / Math.max(20, extra)) + 1);
    const realGap = len / (n - 1);
    for (let i = 0; i < n; i++) {
      const d = skPx(realGap * i);
      skAdd({ type: 'post', x: x0 + Math.cos(rad) * d, y: y0 + Math.sin(rad) * d });
    }
    toast(`Vstavljenih ${n} stebrov na ${skNum(realGap)} cm (skupaj ${skNum(len)} cm).`);
  }
}

// ── povzetek ───────────────────────────────────────────────────────────────
function skCount(els) {
  const c = { post: 0, board: 0, dim: 0, symbol: 0, text: 0, stroke: 0, line: 0, rect: 0 };
  let boardLen = 0, dimLen = 0;
  (els || []).forEach((e) => {
    if (c[e.type] === undefined) return;
    c[e.type]++;
    if (e.type === 'board') boardLen += skCm(Math.hypot(e.x2 - e.x1, e.y2 - e.y1));
    if (e.type === 'dim') dimLen += Number(e.value || skCm(Math.hypot(e.x2 - e.x1, e.y2 - e.y1)));
  });
  c.boardLen = Math.round(boardLen);
  c.dimLen = Math.round(dimLen);
  c.total = Object.keys(c).filter((k) => typeof c[k] === 'number' && ['post', 'board', 'dim', 'symbol', 'text', 'stroke', 'line', 'rect'].includes(k)).reduce((s, k) => s + c[k], 0);
  return c;
}

function skSummary() {
  const c = skCount(SK.elements);
  const longest = SK.elements.filter((e) => e.type === 'dim')
    .map((e) => Number(e.value || skCm(Math.hypot(e.x2 - e.x1, e.y2 - e.y1)))).sort((a, b) => b - a)[0] || 0;
  const rows = [
    ['Stebri', c.post, 'kos'],
    ['Deske', c.board, c.boardLen ? `skupaj ${c.boardLen} cm` : 'kos'],
    ['Dimenzije', c.dim, c.dim ? `najdaljša ${skNum(longest)} cm` : 'kos'],
    ['Simboli', c.symbol, 'kos'],
    ['Opombe', c.text, 'kos'],
    ['Proste risbe', c.stroke, 'črt'],
  ];
  return `<div class="sk-sum-grid">${rows.map(([l, v, u]) => `<div class="sk-sum-row"><span>${l}</span><b>${v}</b><small>${esc(u)}</small></div>`).join('')}</div>`;
}

function skWarnings() {
  const c = skCount(SK.elements);
  const out = [];
  if (!SK.title.trim()) out.push('Skici manjka naziv.');
  if (!c.total) out.push('Risba je prazna.');
  if (c.post && c.post < 2) out.push('Samo en steber — za ograjo sta potrebna vsaj dva.');
  if (!c.dim) out.push('Ni nobene dimenzije — brez mere pisarna ne more pripraviti ponudbe.');
  if (!c.board && !c.post && c.total) out.push('Ni vstavljenih desk ali stebrov — samo dimenzije in opombe.');
  const unchecked = SK.elements.filter((e) => e.type === 'dim' && !e.value).length;
  if (unchecked) out.push(`${unchecked} ${unchecked === 1 ? 'dimenzija ni' : 'dimenzij ni'} preverjenih z metrom — dvakrat klikni in vpiši pravo mero.`);
  const el = document.getElementById('sk-warn');
  if (el) {
    el.classList.toggle('hidden', !out.length);
    el.innerHTML = out.length ? `<b>Preveri:</b><ul>${out.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>` : '';
  }
  return out;
}

function skPaintSummary() {
  const s = document.getElementById('sk-sum');
  if (s) s.innerHTML = skSummary();
  skWarnings();
}

// ── shranjevanje ───────────────────────────────────────────────────────────
function skCollect() {
  SK.title = (document.getElementById('sk-title') || {}).value || SK.title;
  SK.notes = (document.getElementById('sk-notes') || {}).value || '';
  SK.system = (document.getElementById('sk-system') || {}).value || SK.system;
  SK.project_id = (document.getElementById('sk-project') || {}).value || '';
}

async function skSave() {
  skCollect();
  if (!SK.title.trim()) { toast('Vpiši naziv skice (npr. „Ograja ob terasi – Novak“).'); document.getElementById('sk-title').focus(); return; }
  if (!SK.elements.length) { toast('Risba je prazna — vstavi vsaj en element.'); return; }
  const body = {
    project_id: SK.project_id || null,
    title: SK.title.trim(),
    elements: SK.elements,
    setup: SK.setup,
    system: SK.system,
    notes: SK.notes,
    status: SK.id ? SK.status : 'oddano',
    created_by: (S.user && S.user.name) || '',
    drawing_id: SK.drawing_id || null,
    quote_id: SK.quote_id || null,
  };
  try {
    const row = SK.id ? await api('/sketches/' + SK.id, { method: 'PUT', body }) : await api('/sketches', { method: 'POST', body });
    SK.id = row.id; SK.status = row.status;
    SK.list = await api('/sketches');
    toast(SK.id ? 'Skica je shranjena in oddana v pisarno.' : 'Skica je shranjena.');
    renderSketch();
  } catch (e) { toast('Shranjevanje ni uspelo: ' + e.message); }
}

async function skOpen(id) {
  try {
    const row = await api('/sketches/' + id);
    SK.id = row.id;
    SK.title = row.title || '';
    SK.project_id = row.project_id || '';
    SK.system = row.system || 'ograja';
    SK.notes = row.notes || '';
    SK.status = row.status || 'osnutek';
    SK.drawing_id = row.drawing_id || null;
    SK.quote_id = row.quote_id || null;
    SK.override = {};
    SK.elements = Array.isArray(row.elements) ? row.elements : [];
    SK.setup = Object.assign(SK_DEFAULTS(), row.setup || {});
    SK.undo = []; SK.redo = [];
    await renderSketch();
    toast('Skica odprta — lahko jo dopolniš.');
  } catch (e) { toast('Skice ni bilo mogoče odpreti: ' + e.message); }
}

async function skDelete(id) {
  if (!confirm('Izbriši to skico?')) return;
  try {
    await api('/sketches/' + id, { method: 'DELETE' });
    if (String(SK.id) === String(id)) skReset(false);
    SK.list = await api('/sketches');
    toast('Skica izbrisana.');
    renderSketch();
  } catch (e) { toast('Brisanje ni uspelo: ' + e.message); }
}

// ── izvoz, tisk, povzetek ──────────────────────────────────────────────────
function skSvgString() {
  const svg = document.getElementById('sk-svg');
  const w = svg ? svg.clientWidth : 860, h = svg ? svg.clientHeight : 440;
  const clone = svg.cloneNode(true);
  clone.querySelectorAll('#sk-live').forEach((n) => n.remove());
  clone.setAttribute('width', w); clone.setAttribute('height', h);
  clone.setAttribute('viewBox', `0 0 ${w} ${h}`);
  clone.insertAdjacentHTML('afterbegin', `<rect width="${w}" height="${h}" fill="#fff"/>`);
  // v3.21: merilna palica IN opomba o merah sta del risbe — na papirju ostaneta
  // pravilna tudi, ko se skica pomanjša na širino A4
  const svgNS = 'http://www.w3.org/2000/svg';
  const pxM = Math.max(10, Number(SK.setup.px_per_m) || 60);
  const barM = pxM * 2 <= w * 0.3 ? 2 : 1;
  const barW = barM * pxM;
  const bx = 18, by = h - 26;
  const bar = document.createElementNS(svgNS, 'g');
  bar.setAttribute('data-sk-print', '1');
  bar.innerHTML = `
    <rect x="${bx}" y="${by}" width="${barW / 2}" height="6" fill="#1c1917" stroke="#1c1917" stroke-width="0.6"/>
    <rect x="${bx + barW / 2}" y="${by}" width="${barW / 2}" height="6" fill="#fff" stroke="#1c1917" stroke-width="0.6"/>
    <text x="${bx}" y="${by + 17}" font-family="Arial, Helvetica, sans-serif" font-size="10" text-anchor="middle" fill="#57534e">0</text>
    <text x="${bx + barW / 2}" y="${by + 17}" font-family="Arial, Helvetica, sans-serif" font-size="10" text-anchor="middle" fill="#57534e">${(barM / 2).toString().replace('.', ',')} m</text>
    <text x="${bx + barW}" y="${by + 17}" font-family="Arial, Helvetica, sans-serif" font-size="10" text-anchor="middle" fill="#57534e">${barM} m</text>
    <text x="${bx + barW + 14}" y="${by + 7}" font-family="Arial, Helvetica, sans-serif" font-size="10" fill="#57534e">merilna palica · mere v cm · mreža ${SK.setup.grid_cm} cm</text>`;
  clone.appendChild(bar);
  const head = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700;margin:0 0 6px">${esc(SK.title || 'Skica')} — ${esc((CAP_SYS[SK.system] || {}).label || '')}</div>`;
  return { svg: clone.outerHTML, head, w, h };
}

function skExportSvg() {
  const s = skSvgString();
  const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${s.svg}`], { type: 'image/svg+xml' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (SK.title || 'skica').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.svg';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  toast('Skica shranjena kot SVG.');
}

function skCopyText() {
  const c = skCount(SK.elements);
  const lines = [
    `${SK.title || 'Skica s terena'}`,
    `Sistem: ${(CAP_SYS[SK.system] || {}).label || SK.system}`,
    `Narisano: ${c.post} stebrov, ${c.board} desk (${c.boardLen} cm), ${c.dim} dimenzij (${c.dimLen} cm), ${c.symbol} simbolov`,
  ];
  const dims = SK.elements.filter((e) => e.type === 'dim')
    .map((e) => `• ${skNum(e.value || skCm(Math.hypot(e.x2 - e.x1, e.y2 - e.y1)))} cm`);
  if (dims.length) lines.push('Mere:', ...dims.slice(0, 8));
  const syms = SK.elements.filter((e) => e.type === 'symbol').map((e) => (SK_SYMBOLS[e.kind] || {}).label);
  if (syms.length) lines.push('Na terenu: ' + [...new Set(syms)].join(', '));
  if (SK.notes) lines.push('Opomba: ' + SK.notes);
  return lines.join('\n');
}

async function skCopy() {
  const text = skCopyText();
  try {
    await navigator.clipboard.writeText(text);
    toast('Povzetek skice je kopiran — prilepi ga v SMS ali Viber.');
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Povzetek skice je kopiran.'); }
    catch (e2) { toast('Kopiranje ni uspelo — besedilo je v opombi.'); }
    ta.remove();
  }
}

function skPrint() {
  const s = skSvgString();
  const c = skCount(SK.elements);
  const dims = SK.elements.filter((e) => e.type === 'dim')
    .map((e) => `${skNum(e.value || skCm(Math.hypot(e.x2 - e.x1, e.y2 - e.y1)))} cm`);
  const syms = [...new Set(SK.elements.filter((e) => e.type === 'symbol').map((e) => (SK_SYMBOLS[e.kind] || {}).label))];
  const win = window.open('', '_blank');
  if (!win) { toast('Brskalnik je blokiral okno za tisk — dovoli pojavna okna.'); return; }
  win.document.write(`<!doctype html><html lang="sl"><head><meta charset="utf-8"><title>${esc(SK.title || 'Skica')}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    body { font-family: Arial, Helvetica, sans-serif; color:#1c1917; font-size:12px; }
    .hd { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:2px solid #b45309; padding-bottom:6px; margin-bottom:10px }
    .hd h1 { font-size:17px; margin:0 } .hd p { margin:2px 0 0; color:#78716c; font-size:11px }
    .logo { font-weight:700; color:#b45309; font-size:15px }
    .box { border:1px solid #d6d3d1; border-radius:6px; padding:6px; margin-bottom:10px }
    table { width:100%; border-collapse:collapse; font-size:11px }
    td, th { border-bottom:1px solid #e7e5e4; padding:4px 6px; text-align:left }
    th { background:#faf9f8 }
    .cols { display:flex; gap:12px } .cols > div { flex:1 }
    svg { max-width:100%; height:auto }
  </style></head><body>
  <div class="hd"><div><h1>${esc(SK.title || 'Skica s terena')}</h1>
    <p>${esc((CAP_SYS[SK.system] || {}).label || '')}${(() => { const pr = (S.data.projects || []).find((x) => x.id === Number(SK.project_id)); return pr && pr.title ? ' · ' + esc(pr.title) : ''; })()}${SK.notes ? ' · ' + esc(SK.notes) : ''}</p></div>
    <div class="logo">ROKSAL · WPC ograje</div></div>
  <div class="box">${s.svg}</div>
  <div class="cols">
    <div><h3 style="font-size:12px;margin:0 0 4px">Popis skice</h3><table>
      <tr><th>Element</th><th>Količina</th></tr>
      <tr><td>Stebri</td><td>${c.post} kos</td></tr>
      <tr><td>Deske</td><td>${c.board} kos (${c.boardLen} cm)</td></tr>
      <tr><td>Dimenzije</td><td>${c.dim} (${c.dimLen} cm)</td></tr>
      <tr><td>Simboli</td><td>${c.symbol} kos</td></tr></table></div>
    <div><h3 style="font-size:12px;margin:0 0 4px">Mere in opombe</h3><table>
      ${dims.length ? `<tr><th>Mere</th><td>${dims.join(' · ')}</td></tr>` : ''}
      ${syms.length ? `<tr><th>Na terenu</th><td>${syms.join(', ')}</td></tr>` : ''}
      <tr><th>Merilo</th><td>${SK.setup.px_per_m} px/m · mreža ${SK.setup.grid_cm} cm</td></tr>
      <tr><th>Narisal</th><td>${esc(SK.created_by || (S.user && S.user.name) || '')}</td></tr>
      <tr><th>Datum</th><td>${fmtDate(SK.created_at || new Date().toISOString())}</td></tr>
    </table></div>
  </div>
  <p style="color:#78716c;font-size:10px;margin-top:10px">Skica je terenski pripomoček; mere se pred izdelavo preverijo z metrom na objektu. Roksal d.o.o., Ljubljanska cesta 24, 4000 Kranj.</p>
  </body></html>`);
  win.document.close();
  setTimeout(() => { win.focus(); win.print(); }, 350);
}

function skHelp() {
  openModal({
    title: 'Kako se riše skica',
    subtitle: 'Digitalni milimetrski papir — prst namesto svinčnika, orodja pa vstavijo prave elemente.',
    body: `<div class="sk-help">
      <p><b>1. Merilo.</b> Spodaj levo je merilna palica — iz nje veš, koliko je 1 m na zaslonu. Izberi jo v vrstici
        <i>Merilo</i>, da boš risal približno v merilu.</p>
      <p><b>2. Risanje.</b> Izberi orodje in riši s prstom: <i>pero</i> za prosto črto, <i>črta</i> in <i>pravokotnik</i>
        za ravnine, <i>deska</i> potegne debelo črto (debelina = deska 14 cm).</p>
      <p><b>3. Vstavljanje.</b> Namesto na oko uporabi <i>Vstavi po merah</i>: vpišeš dolžino in kot, element se vstavi
        točno — deska, dimenzija ali cela vrsta stebrov z izbranim razmikom.</p>
      <p><b>4. Dimenzije.</b> Orodje <i>Dimenzija</i> potegneš med dvema točkama; vrednost se izračuna iz merila, ti pa jo
        lahko vstaviš tudi kot pravo mero z metra.</p>
      <p><b>4b. Popravek mere.</b> Dvakrat klikni na narisano dimenzijo in vpiši pravo mero z metra — po njej se
        premerijo vsi elementi risbe (tako merilo nastavijo tudi ImageMeter in podobni pripomočki).</p>
      <p><b>5. Simboli.</b> Žleb, luč, odtok, prehod, jašek, drevo, klima, snežna ovira — klikneš in so na risbi, da jih
        pisarna in monter ne pozabita.</p>
      <p><b>6. Shrani.</b> Skica gre v <i>Moje skice</i>, natisneš jo na A4, povzetek pa kopiraš v SMS ali Viber.</p>
    </div>`,
    footer: `<button class="btn btn-primary" onclick="closeModal()">Razumem</button>`,
  });
}

// ── povezava z obstoječim okoljem ──────────────────────────────────────────
document.addEventListener('click', (e) => {
  const open = e.target.closest && e.target.closest('[data-sk-open]');
  if (open) { e.preventDefault(); skOpen(Number(open.dataset.skOpen)); return; }
  const del = e.target.closest && e.target.closest('[data-sk-del]');
  if (del) { e.preventDefault(); skDelete(Number(del.dataset.skDel)); }
});
// povzetek se osveži po vsaki spremembi risbe
const _skPaint = skPaint;
skPaint = function () { _skPaint(); skPaintSummary(); };

/* ─── v3.1 · Iz skice v delavnico in ponudbo ────────────────────────────────
   Vzorec (ArcSite): »risba je popis materiala« — iz narisanega se samodejno
   izpeljejo mere (dolžina, višina, razmik stebrov), iz njih delavniška risba
   (isti motor kot v2.0) in iz razrezne liste postavke ponudbe. Skica ostane
   povezana z risbo in ponudbo, da se ve, od kod so mere.                       */

// izpelji mere iz risbe: prednost imajo dimenzije (preverjene z metrom)
function skDerive() {
  const els = SK.elements || [];
  const sys = CAP_SYS[SK.system] || CAP_SYS.ograja;
  const def = sys.def || { height: 110, post: 120, bw: 140, gap: 8 };
  const out = { system: SK.system, sources: {} };

  // dolžina: največja vodoravna dimenzija (ali širina risbe)
  const dims = els.filter((e) => e.type === 'dim');
  const xs = [];
  els.forEach((e) => {
    if (typeof e.x === 'number') xs.push(e.x);
    if (typeof e.x1 === 'number') xs.push(e.x1);
    if (typeof e.x2 === 'number') xs.push(e.x2);
    if (Array.isArray(e.pts)) e.pts.forEach((q) => xs.push(q.x));
  });
  const widthCm = xs.length ? skCm(Math.max(...xs) - Math.min(...xs)) : 0;
  const horiz = dims
    .map((e) => ({ cm: Number(e.value || skCm(Math.hypot(e.x2 - e.x1, e.y2 - e.y1))), flat: Math.abs(e.y2 - e.y1) < Math.abs(e.x2 - e.x1) }))
    .filter((d) => d.flat).sort((a, b) => b.cm - a.cm);
  if (horiz.length) {
    out.length_cm = Math.round(horiz[0].cm);
    out.sources.length_cm = 'dimenzija na risbi';
  } else if (widthCm > 0) {
    out.length_cm = Math.round(skCm(widthCm));
    out.sources.length_cm = 'iz risbe (brez dimenzije)';
  } else {
    out.length_cm = 400;
    out.sources.length_cm = 'privzeto';
  }

  // višina: navpična dimenzija, sicer privzeto po sistemu
  const vert = dims
    .map((e) => ({ cm: Number(e.value || skCm(Math.hypot(e.x2 - e.x1, e.y2 - e.y1))), flat: Math.abs(e.x2 - e.x1) < Math.abs(e.y2 - e.y1) }))
    .filter((d) => d.flat).sort((a, b) => b.cm - a.cm);
  if (vert.length) { out.height_cm = Math.round(vert[0].cm); out.sources.height_cm = 'dimenzija na risbi'; }
  else { out.height_cm = def.height; out.sources.height_cm = 'privzeto za sistem'; }

  // razmik stebrov: iz razporeda stebrov (če so trije ali več v eni vrsti)
  const posts = els.filter((e) => e.type === 'post').map((e) => ({ x: e.x, y: e.y })).sort((a, b) => a.x - b.x || a.y - b.y);
  let spacing = null;
  if (posts.length >= 3) {
    const ys = {};
    posts.forEach((p) => { const k = Math.round(p.y / 5) * 5; ys[k] = (ys[k] || []).concat(p); });
    const row = Object.values(ys).sort((a, b) => b.length - a.length)[0] || [];
    if (row.length >= 3) {
      row.sort((a, b) => a.x - b.x);
      const gaps = row.slice(1).map((p, i) => skCm(p.x - row[i].x)).filter((g) => g > 20);
      if (gaps.length) spacing = Math.round(gaps.reduce((s2, g) => s2 + g, 0) / gaps.length);
    }
  }
  out.post_spacing = spacing || def.post;
  out.sources.post_spacing = spacing ? 'iz razporeda stebrov' : 'privzeto za sistem';
  out.board_w = def.bw;
  out.board_gap = def.gap;
  out.board_dir = SK.system === 'fasada' || SK.system === 'pregradna' ? 'pokoncno' : 'vzdolz';
  out.post_size = 68;
  return out;
}

// vrstice popisa iz risbe (isti motor kot delavnica)
function skBomPreview(d) {
  try {
    if (typeof wsCompute !== 'function') return null;
    return wsCompute({ ...d });
  } catch (e) { return null; }
}

function skNextPaint() {
  const box = document.getElementById('sk-next');
  if (!box) return;
  const d = skDerive();
  const model = skBomPreview(d);
  const canDraw = typeof can === 'function' ? can('drawings', 'create') : false;
  const canQuote = typeof can === 'function' ? can('quotes', 'create') : false;
  const seePrices = typeof can === 'function' ? can('quotes', 'read') : false;
  const rows = model ? model.bom.slice(0, 6) : [];
  const more = model ? Math.max(0, model.bom.length - rows.length) : 0;

  box.innerHTML = `
    <div class="sk-derive">
      <label>Dolžina <input class="input sk-input-mini" id="sk-d-len" type="number" min="50" step="5" value="${d.length_cm}" /> cm</label>
      <label>Višina <input class="input sk-input-mini" id="sk-d-h" type="number" min="40" step="5" value="${d.height_cm}" /> cm</label>
      <label>Razmik stebrov <input class="input sk-input-mini" id="sk-d-sp" type="number" min="40" step="5" value="${d.post_spacing}" /> cm</label>
    </div>
    <div class="sk-src">od kod: dolžina — <b>${esc(d.sources.length_cm)}</b>, višina — <b>${esc(d.sources.height_cm)}</b>, razmik — <b>${esc(d.sources.post_spacing)}</b></div>
    ${(function () {
      const kind = (CAP_SYS[SK.system] || {}).kind;
      const lim = kind === 'fence' ? 150 : kind === 'deck' ? 40 : 60;
      const sp = Number((SK.override || {}).post_spacing || d.post_spacing);
      return sp > lim ? `<div class="sk-warn" style="margin-bottom:8px">${'Razmik ' + num(sp) + ' cm je nad dovoljeno mejo ' + lim + ' cm — pred risbo ga zmanjšaj (ograja največ 150 cm, nosilci terase 40 cm).'}</div>` : '';
    })()}

    ${model ? `<div class="sk-bom">
      <div class="sk-bom-h">Material po risbi${seePrices ? ` · ${num(model.material)} € + montaža ${num(model.montaza.sum)} €` : ''}</div>
      ${rows.map((r) => `<div class="sk-bom-row"><span>${esc(r.desc)}</span><b>${num(r.qty)} ${esc(r.unit)}</b></div>`).join('')}
      ${more ? `<div class="sk-bom-more">+ ${more} postavk</div>` : ''}
      <div class="sk-bom-f">${num(model.piecesCount)} kosov · ${num(model.barsCount)} palic · ${Math.round(model.kg)} kg</div>
    </div>` : `<div class="sk-warn soft">Razrezne liste ni mogoče izračunati — preveri mere.</div>`}

    ${canDraw ? `
      <button class="btn btn-sm btn-primary btn-block" data-sk-act="drawing">
        ${SK.drawing_id ? 'Posodobi delavniško risbo' : 'Ustvari delavniško risbo'}</button>
      ${canQuote ? `<button class="btn btn-sm btn-ghost btn-block" style="margin-top:6px" data-sk-act="quote">
        Ustvari ponudbo iz razreza</button>` : ''}`
      : `<div class="sk-note">Risbo in ponudbo pripravi pisarna — ti skico le oddaj.</div>
         <button class="btn btn-sm btn-primary btn-block" data-sk-act="submit">Oddaj skico v pisarno</button>`}

    ${SK.drawing_id ? `<div class="sk-link">Risba: <b>načrt #${SK.drawing_id}</b>
      <button class="btn btn-sm btn-ghost" data-sk-act="open-drawing">Odpri risbo</button></div>` : ''}
    ${SK.quote_id ? `<div class="sk-link">Ponudba: <b>#${SK.quote_id}</b>
      <button class="btn btn-sm btn-ghost" data-sk-act="open-quote">Pojdi na ponudbe</button></div>` : ''}
  `;

  // ročni popravki mer (pisarna lahko prilagodi, preden ustvari risbo)
  const bind = (id, key) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', () => {
      const v = Number(el.value) || 0;
      if (v > 0) { SK.override = SK.override || {}; SK.override[key] = v; skNextPaint(); }
    });
  };
  bind('sk-d-len', 'length_cm');
  bind('sk-d-h', 'height_cm');
  bind('sk-d-sp', 'post_spacing');
}

// končne mere za risbo: izpeljane + morebitni ročni popravek
function skDrawingDims() {
  const d = skDerive();
  const o = SK.override || {};
  return {
    system: d.system,
    length_cm: Number(o.length_cm || d.length_cm),
    height_cm: Number(o.height_cm || d.height_cm),
    post_spacing: Number(o.post_spacing || d.post_spacing),
    post_size: d.post_size,
    board_w: d.board_w,
    board_gap: d.board_gap,
    board_dir: d.board_dir,
  };
}

async function skToDrawing(silent) {
  const d = skDrawingDims();
  const title = SK.title.trim() || `${(CAP_SYS[SK.system] || {}).label} ${num(d.length_cm)} × ${num(d.height_cm)} cm`;
  const payload = {
    project_id: SK.project_id ? Number(SK.project_id) : null,
    title,
    system: d.system,
    length_cm: d.length_cm,
    height_cm: d.height_cm,
    post_spacing: d.post_spacing,
    post_size: d.post_size,
    board_w: d.board_w,
    board_gap: d.board_gap,
    board_dir: d.board_dir,
    status: 'osnutek',
    rev: 1,
    rev_note: `iz skice${SK.id ? ' #' + SK.id : ''}`,
    rev_log: [{ rev: 1, at: new Date().toISOString().slice(0, 10), note: 'iz skice s terena' }],
    notes: SK.notes || '',
  };
  let row;
  try {
    if (SK.drawing_id) {
      payload.rev = 2;
      payload.rev_log = [{ rev: 1, at: new Date().toISOString().slice(0, 10), note: 'iz skice s terena' },
        { rev: 2, at: new Date().toISOString().slice(0, 10), note: 'posodobitev iz skice' }];
      row = await api('/drawings/' + SK.drawing_id, { method: 'PUT', body: payload });
    } else {
      row = await api('/drawings', { method: 'POST', body: payload });
      SK.drawing_id = row.id;
    }
    if (SK.id) {
      await api('/sketches/' + SK.id, { method: 'PUT', body: { drawing_id: SK.drawing_id, quote_id: SK.quote_id || null } });
    }
    if (S.data) S.data.drawings = null;
    if (!silent) toast(`Delavniška risba »${row.title}« je pripravljena — risba, razrez in količine.`);
    skNextPaint();
    return row;
  } catch (e) {
    toast('Risbe ni bilo mogoče ustvariti: ' + e.message, 'err');
    return null;
  }
}

async function skToQuote() {
  const d = skDrawingDims();
  const model = skBomPreview(d);
  if (!model) return toast('Razrezne liste ni mogoče izračunati.', 'err');
  try {
    if (!S.data.projects) { try { await loadResource('projects'); } catch (e) {} }
    if (!S.data.quotes) { try { await loadResource('quotes', true); } catch (e) {} }
    const proj = (S.data.projects || []).find((p) => String(p.id) === String(SK.project_id));
    const created = await api('/quotes', {
      method: 'POST',
      body: {
        number: nextNumber('quotes', 'PON'),
        project_id: SK.project_id ? Number(SK.project_id) : null,
        client_id: proj ? proj.client_id : null,
        status: 'osnutek',
        notes: `Količine iz skice »${SK.title || 's terena'}«${SK.drawing_id ? ' in delavniške risbe #' + SK.drawing_id : ''}. Mere: ${num(d.length_cm)} × ${num(d.height_cm)} cm.`,
        items: model.bom.map((r) => ({ desc: r.desc, qty: r.qty, unit: r.unit, price: r.price })),
      },
    });
    SK.quote_id = created.id;
    if (SK.id) await api('/sketches/' + SK.id, { method: 'PUT', body: { drawing_id: SK.drawing_id || null, quote_id: created.id } });
    S.data.quotes = null;
    toast(`Ponudba ${created.number} je ustvarjena iz skice (${model.bom.length} postavk).`);
    skNextPaint();
  } catch (e) { toast('Ponudbe ni bilo mogoče ustvariti: ' + e.message, 'err'); }
}

async function skOpenDrawing() {
  try {
    const row = await api('/drawings/' + SK.drawing_id);
    if (typeof openWorkshopSheet === 'function') openWorkshopSheet(row);
    else location.hash = '#/workshop';
  } catch (e) { toast('Risbe ni bilo mogoče odpreti: ' + e.message, 'err'); }
}

// monter: skico odda (shrani) — pisarna dobi vse, kar potrebuje
async function skSubmit() {
  if (!SK.title.trim()) { toast('Vpiši naziv skice.'); document.getElementById('sk-title').focus(); return; }
  if (!SK.elements.length) { toast('Risba je prazna — vstavi vsaj en element.'); return; }
  const d = skDrawingDims();
  skCollect();
  try {
    const body = {
      project_id: SK.project_id ? Number(SK.project_id) : null,
      title: SK.title.trim(),
      elements: SK.elements,
      setup: SK.setup,
      system: SK.system,
      notes: (SK.notes ? SK.notes + ' · ' : '') + `izmerjeno v skici: ${num(d.length_cm)} × ${num(d.height_cm)} cm, stebri na ${num(d.post_spacing)} cm`,
      status: 'oddano',
      created_by: (S.user && S.user.name) || '',
      drawing_id: SK.drawing_id || null,
      quote_id: SK.quote_id || null,
    };
    const row = SK.id ? await api('/sketches/' + SK.id, { method: 'PUT', body }) : await api('/sketches', { method: 'POST', body });
    SK.id = row.id; SK.status = row.status;
    SK.list = await api('/sketches');
    toast('Skica je oddana v pisarno — v risbo in ponudbo jo pretvori prodaja.');
    renderSketch();
  } catch (e) { toast('Oddaja ni uspela: ' + e.message, 'err'); }
}

// kartica se osveži skupaj s povzetkom
const _skPaintSummary = skPaintSummary;
skPaintSummary = function () { _skPaintSummary(); skNextPaint(); };
