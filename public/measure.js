/* ─── Roksal · Izmere iz fotografije ────────────────────────────────────────
   Potek: naložite fotografijo → označite znano mero (kalibracija) → označite
   meritve → aplikacija izračuna mere in nariše tehnično risbo (SVG).          */

const MEASURE_CFG = { endpoint: 'measurements', label: 'izmero' };

const dist2 = (s) => Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
// ── perspektiva (homografija iz 4 točk) ─────────────────────────────────────
// Ravnino na fotografiji preslikamo v pravo ravnino v cm. Tako so tudi poševne
// fotografije merljive — enako kot pri ImageMeter Pro / Bluebeam »calibrate«.
function gaussSolve(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-12) return null;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

function solveHomography(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i], X = dst[i].x, Y = dst[i].y;
    A.push([x, y, 1, 0, 0, 0, -X * x, -X * y]); b.push(X);
    A.push([0, 0, 0, x, y, 1, -Y * x, -Y * y]); b.push(Y);
  }
  const h = gaussSolve(A, b);
  return h ? [...h, 1] : null;
}

function applyH(H, p) {
  const w = H[6] * p.x + H[7] * p.y + H[8];
  if (!w || !isFinite(w)) return null;
  return { x: (H[0] * p.x + H[1] * p.y + H[2]) / w, y: (H[3] * p.x + H[4] * p.y + H[5]) / w };
}

// ravnina meritve: {H, wCm, hCm} ali null (brez perspektive)
function planeOf(st) {
  const pr = st && st.persp;
  if (!pr || !Array.isArray(pr.quad) || pr.quad.length !== 4) return null;
  if (!(Number(pr.wCm) > 0) || !(Number(pr.hCm) > 0)) return null;
  if (st._planeKey !== JSON.stringify(pr)) {
    const dst = [{ x: 0, y: 0 }, { x: pr.wCm, y: 0 }, { x: pr.wCm, y: pr.hCm }, { x: 0, y: pr.hCm }];
    const H = solveHomography(pr.quad, dst);
    st._plane = H ? { H, wCm: Number(pr.wCm), hCm: Number(pr.hCm) } : null;
    st._planeKey = JSON.stringify(pr);
  }
  return st._plane;
}

// dolžina med dvema slikovnima točkama v cm (perspektiva ali enotno merilo)
function cmBetween(st, p1, p2) {
  const pl = planeOf(st);
  if (pl) {
    const a = applyH(pl.H, p1), b = applyH(pl.H, p2);
    if (a && b) return Math.hypot(a.x - b.x, a.y - b.y);
  }
  const sc = Number(st && st.scale) || 0;
  return sc > 0 ? Math.hypot(p2.x - p1.x, p2.y - p1.y) / sc : 0;
}

// meritev: prednost ima vrednost, izmerjena na terenu (s.cm), sicer izračun iz fotografije
const cmOf = (s, scale, st) => {
  if (s && Number(s.cm) > 0) return Number(s.cm);
  if (st && st.persp) return cmBetween(st, { x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 });
  return scale > 0 ? dist2(s) / scale : 0;
};
const fotoCmOf = (s, scale) => (scale > 0 ? dist2(s) / scale : 0);
const fmtCm = (cm) => (cm >= 100 ? `${(cm / 100).toFixed(2).replace('.', ',')} m` : `${Math.round(cm)} cm`);

// ── Iteracija 1: vir, toleranca in razred mere (US-1) ────────────────────────
// Delegera na javni modul MQ (pure testne funkcije); tukaj so le ovoji, ki
// vežejo vir na trenutno stanje urejevalnika.
const segSource = (s, st) => (typeof MQ !== 'undefined' ? MQ.inferSource(s, st) : '');
const segTol = (s, st, cm) => (typeof MQ !== 'undefined' ? MQ.segTolMm(s, st, cm) : 0);
const segCls = (s, st, cm) => (typeof MQ !== 'undefined' ? MQ.segClass(s, st, cm) : 'C');
const SEG_CLASS_CLS = { A: 'mq-a', B: 'mq-b', C: 'mq-c' };
const SEG_SOURCE_LABEL = { laser: 'laser', meter: 'meter', persp: 'foto·persp.', foto: 'foto', derived: 'izpeljano' };
// Ključne mere za razrez: dolžina, višina, razmiki (polja verige) — kontrolna
// mera (role=check) ni ključna, ker je samo preverba kalibracije.
const isKeySeg = (s) => !s.ref && s.role !== 'check' && (!!s.chain || !!(s.label || '').match(/Polje|M\d|razmik|dolžin|višin/i));

// ── seznam izmer ────────────────────────────────────────────────────────────
async function renderMeasure() {
  const view = document.getElementById('view');
  view.innerHTML = skeletonPage();
  await loadResource('measurements');
  if (!S.data.projects) loadResource('projects').catch(() => {});

  const sheets = S.data.measurements || [];

  view.innerHTML = `
    <div class="page-head">
      <div><h2>Izmere iz fotografije</h2><p>Fotografija balkona → mere → tehnična risba za ponudbo.</p></div>
      <div class="actions"><button class="btn btn-primary" id="add-measure">${icon('plus', 16)} Nova izmera</button></div>
    </div>

    <div class="notice">
      ${icon('alert', 16)}
      <div><b>Kako deluje:</b> naložite fotografijo in označite mero, ki jo poznate (npr. višina ograje 100 cm) —
      to je kalibracija. Nato z <b>Orisom</b> klikajte po vogalih (ali z <b>Pravokotnikom</b> v dveh klikih) —
      aplikacija sama sestavi <b>meritveni list A4</b>: tloris s smermi desk in nosilcev, pogled s stebri,
      prerez konstrukcije, kote in količine za ponudbo. Monterju ni treba ročno skicirati.
      Fotografirajte čim bolj pravokotno; končne mere preverite na terenu.</div>
    </div>

    <div id="measure-list"></div>`;

  const list = document.getElementById('measure-list');
  const draw = () => {
    const rows = S.data.measurements || [];
    if (!rows.length) {
      list.innerHTML = `<div class="card">${emptyState('ruler', 'Še ni izmer', 'Naložite fotografijo balkona in ustvarite prvo tehnično risbo.', 'Nova izmera')}</div>`;
      list.querySelector('[data-empty-add]')?.addEventListener('click', () => openMeasureEditor());
      return;
    }
    list.innerHTML = `<div class="grid-cards">${rows.map((m) => {
      const segs = m.segments || [];
      const ctx = measureContext(m);
      const sState = ctx.st;
      const geo = ctx.geo;
      const maxL = geo ? geo.maxSideCm || geo.widthCm : 0;
      // v3.56: pri pogledu od strani kartica ne sme kazati višine kot dolžine
      const elev = looksLikeElevation(sState, geo) || !!(geo && geo.frameElevation);
      const shownL = elev ? elevLenCm(sState, geo) : maxL;
      const kLabel = (MEASURE_KINDS[m.kind] || MEASURE_KINDS.ograja).label;
      return `<div class="measure-card">
        <div class="thumb-m" style="background-image:url('${m.image ? 'x' : ''}')">
          ${m.image ? `<img src="${esc(m.image)}" alt="fotografija balkona" />` : `<span class="muted">brez fotografije</span>`}
          ${shownL ? `<span class="pill">${fmtCm(shownL)}</span>` : ''}
          ${geo && geo.areaM2 && (MEASURE_KINDS[m.kind] || {}).area ? `<span class="pill" style="bottom:auto;top:10px">${num(geo.areaM2)} m²</span>` : ''}
        </div>
        <div class="mc-body">
          <h4>${esc(m.title)}</h4>
          <div class="muted" style="font-size:12.5px">${esc(m.project_title || 'Brez projekta')}</div>
          <div class="mc-meta">
            <span>${icon('box', 13)} ${kLabel}</span>
            <span>${icon('ruler', 13)} ${geo ? (m.kind === 'ograja' ? `${num((sheetBasis(sState, geo) === 'obseg' ? geo.perimCm : shownL) / 100)} m` : fmtCm(maxL)) : 'brez orisa'}</span>
            ${accuracyBadge(m.accuracy_pct, m.checked_at)}
            ${geo && geo.areaM2 && (MEASURE_KINDS[m.kind] || {}).area ? `<span>${icon('layers', 13)} ${num(geo.areaM2)} m²</span>` : ''}
          </div>
          <div class="mc-foot">
            <span class="muted" style="font-size:12px">${fmtDate(m.created_at)}</span>
            <div style="margin-left:auto;display:flex;gap:5px">
              <button class="btn btn-ghost btn-sm" data-open="${m.id}">Odpri</button>
              <button class="btn btn-ghost btn-icon" data-del="${m.id}" style="color:var(--red)">${icon('trash', 14)}</button>
            </div>
          </div>
        </div>
      </div>`;
    }).join('')}</div>`;

    list.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => {
      const m = (S.data.measurements || []).find((x) => x.id === Number(b.dataset.open));
      if (m) openMeasureEditor(m);
    }));
    list.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
      const id = Number(b.dataset.del);
      const m = (S.data.measurements || []).find((x) => x.id === id);
      confirmDialog({
        title: 'Izbriši izmero?',
        text: `Ali želite izbrisati <b>${esc(m.title)}</b>? Tehnična risba bo izgubljena.`,
        onConfirm: async () => {
          S.data.measurements = (S.data.measurements || []).filter((x) => x.id !== id);
          draw();
          try {
            await api(`/measurements/${id}`, { method: 'DELETE' });
            toast('Izmera je izbrisana.');
          } catch (e) {
            await loadResource('measurements', true);
            draw();
            throw e;
          }
        },
      });
    }));
  };

  document.getElementById('add-measure').addEventListener('click', () => openMeasureEditor());
  draw();
}

// ── vrste izdelkov ──────────────────────────────────────────────────────────
const MEASURE_KINDS = {
  ograja: {
    label: 'Ograja', area: false, views: ['pogled', 'tloris'],
    hLabel: 'Višina ograje (cm)', sLabel: 'Razmik stebrov (cm)',
    defaultHeight: 100, spacing: 120,
  },
  terasa: {
    label: 'Terasa', area: true, views: ['tloris', 'prerez'],
    hLabel: 'Višina terase od tal (cm)', sLabel: 'Razmik nosilcev (cm)',
    defaultHeight: 40, spacing: 40,
  },
  fasada: {
    label: 'Fasada', area: true, views: ['pogled', 'tloris'],
    hLabel: 'Višina objekta (cm)', sLabel: 'Razmik podkonstrukcije (cm)',
    defaultHeight: 300, spacing: 50,
  },
  pregradna: {
    label: 'Pregradna stena', area: true, views: ['pogled', 'tloris'],
    hLabel: 'Višina stene (cm)', sLabel: 'Razmik podkonstrukcije (cm)',
    defaultHeight: 220, spacing: 50,
  },
  napusc: {
    label: 'Napušč / strop', area: true, views: ['tloris', 'prerez'],
    hLabel: 'Višina napušča (cm)', sLabel: 'Razmik nosilcev (cm)',
    defaultHeight: 40, spacing: 40,
    // v3.66: napušč pada stran od hiše — 2 % je privzetek, monter ga lahko popravi
    pad: 2, hasPad: true,
  },
};
const kindCfg = (k) => MEASURE_KINDS[k] || MEASURE_KINDS.ograja;

// ── urejevalnik izmere ──────────────────────────────────────────────────────
function openMeasureEditor(sheet) {
  const isEdit = !!sheet;
  const k0 = MEASURE_KINDS[sheet?.kind] ? sheet.kind : 'ograja';
  const st = {
    id: sheet?.id,
    title: sheet?.title || '',
    notes: sheet?.notes || '',
    image: sheet?.image || '',
    thumb: sheet?.thumb || (sheet?.persp && sheet.persp.thumb) || '',
    imgW: Number(sheet?.persp && sheet.persp.imgW) || 0,
    imgH: Number(sheet?.persp && sheet.persp.imgH) || 0,
    scale: Number(sheet?.scale) || 0,
    segments: (sheet?.segments || []).map((s) => ({ ...s })),
    outline: (sheet?.outline || []).map((p) => ({ ...p })),
    kind: k0,
    height: Number(sheet?.height_cm) || kindCfg(k0).defaultHeight,
    heightGiven: Number(sheet?.height_cm) > 0,
    lengthCm: Number(sheet?.length_cm) || 0,   // v3.56: rezerva, ko ni ne orisa ne odsekov
    spacing: Number(sheet?.post_spacing) || kindCfg(k0).spacing,
    // v3.66: nagib (%) — 0 pomeni ravno (terasa), prazno pomeni privzetek vrste
    pad: (sheet?.pad_pct === null || sheet?.pad_pct === undefined || sheet?.pad_pct === '')
      ? (kindCfg(k0).pad || 0) : Number(sheet.pad_pct),
    boardDir: sheet?.board_dir || 'vzdolz',
    // v3.55: prazno = samodejno (iz oblike orisa); izrecna izbira uporabnika ostane
    lengthBasis: sheet?.length_basis === 'najdaljsa' ? 'najdaljsa'
      : (sheet?.length_basis === 'obseg' ? 'obseg' : ''),
    refCm: 100,
    persp: sheet?.persp && Array.isArray(sheet.persp.quad) ? { ...sheet.persp } : null,
    perspPts: [],
    mode: 'ref',
    snap: true,
    showAll: false,
    hist: [],
    redoHist: [],
    drag: null,
    suppressClick: false,
    chain: [],
    cur: null,
    nearPoint: false,
    hoverSeg: null,
    pending: null,
    hover: null,
    thumb: '',
    imgW: 0,
    imgH: 0,
    title: sheet?.title || '',
    project_id: sheet?.project_id || '',
    notes: sheet?.notes || '',
  };

  // v3.56: stare izmere imajo osnovo shranjeno kot »obseg«; če je oris pogled od
  // strani, je to podvojilo dolžino (18 m → 38,2 m). Ob odprtju preklopimo na
  // dolžino in to povemo — uporabnik lahko z enim klikom vrne obseg.
  try {
    const g0 = measureGeo(st);
    if (st.lengthBasis === 'obseg' && g0 && looksLikeElevation(st, g0)) {
      st.lengthBasis = '';
      st.basisNotice = true;
    }
  } catch (e) { /* pusti kot je */ }

  const body = `
    <div class="measure-grid">
      <div>
        <div class="mode-row">
          <button class="btn btn-sm btn-ghost" data-mode="ref">1 · Referenca</button>
          <button class="btn btn-sm btn-ghost" data-mode="outline">2 · Oris</button>
          <button class="btn btn-sm btn-ghost" data-mode="rect">3 · Pravokotnik</button>
          <button class="btn btn-sm btn-ghost" data-mode="measure">4 · Meritev</button>
          <button class="btn btn-sm btn-ghost" data-mode="chain" title="Veriga: klikajte točke po vrsti (npr. stebri) — vsak razmik se izmeri sam">5 · Veriga</button>
          <button class="btn btn-sm btn-ghost" data-mode="persp" title="Perspektiva: 4 vogali znanega pravokotnika + njegove mere — tudi poševna fotografija postane merljiva">6 · Perspektiva</button>
        </div>
        <div class="mode-row sub">
          <button class="btn btn-sm btn-ghost" data-act="undo" title="Razveljavi (Ctrl+Z)">${icon('arrow', 14)} Razveljavi</button>
          <button class="btn btn-sm btn-ghost" data-act="redo" title="Ponovi (Ctrl+Shift+Z)">Ponovi</button>
          <button class="btn btn-sm btn-ghost" data-act="clear">Počisti</button>
          <label class="snap-toggle" title="Klik se pripne na najbližji rob na fotografiji">
            <input type="checkbox" id="snap-chk" ${st.snap ? 'checked' : ''} /> pripni na robove
          </label>
          <label class="snap-toggle" title="Prikaži oznake vseh meritev (privzeto le ključne, da se ne prekrivajo)">
            <input type="checkbox" id="all-labels" ${st.showAll ? 'checked' : ''} /> vse oznake
          </label>
          <span id="scale-info" class="scale-info"></span>
        </div>
        <div class="canvas-wrap" id="canvas-wrap">
          <canvas id="mcanvas"></canvas>
          <div id="drop-hint" class="drop-hint ${st.image ? 'hidden' : ''}">
            ${icon('ruler', 26)}
            <b>Naložite fotografijo balkona, terase ali fasade</b>
            <span>kliknite za izbiro datoteke ali jo povlecite sem</span>
          </div>
        </div>
        <input type="file" accept="image/*" id="photo-input" class="hidden" />
        <div class="mode-hint" id="mode-hint"></div>

        <div class="ref-row hidden" id="persp-row">
          <label>Znan pravokotnik:</label>
          <input class="input" id="persp-w" type="number" min="10" step="1" value="408" style="width:84px" />
          <span class="muted">cm širine ×</span>
          <input class="input" id="persp-h" type="number" min="10" step="1" value="101" style="width:84px" />
          <span class="muted">cm višine</span>
          <span id="persp-state" class="scale-info"></span>
        </div>

        <div class="ref-row" id="ref-row">
          <label>Znana mera na fotografiji:</label>
          <input class="input" id="ref-cm" type="number" min="1" step="1" value="${st.refCm}" style="width:90px" />
          <span class="muted">cm</span>
          <button class="btn btn-sm btn-ghost" data-ref="100">višina ograje 100</button>
          <button class="btn btn-sm btn-ghost" data-ref="80">vrata 80</button>
          <button class="btn btn-sm btn-ghost" data-ref="300">balkon 300</button>
        </div>
      </div>

      <div class="stack">
        <div class="card">
          <div class="card-head"><h3>Podatki</h3></div>
          <div class="card-body">
            <div class="field"><label>Naziv izmere</label>
              <input class="input" id="m-title" value="${esc(st.title)}" placeholder="npr. Balkon – hiša Novak" /></div>
            <div class="field"><label>Naročilo / projekt</label>
              <select class="input" id="m-project">
                <option value="">— brez projekta —</option>
                ${(S.data.projects || []).map((p) => `<option value="${p.id}" ${Number(st.project_id) === p.id ? 'selected' : ''}>${esc(p.title)}</option>`).join('')}
              </select></div>
            <div class="field"><label>Vrsta izdelka</label>
              <select class="input" id="m-kind">
                ${Object.entries(MEASURE_KINDS).map(([k, v]) => `<option value="${k}" ${k === st.kind ? 'selected' : ''}>${v.label}</option>`).join('')}
              </select></div>
            <div class="form-grid">
              <div class="field"><label id="m-height-label">${kindCfg(st.kind).hLabel}</label>
                <input class="input" id="m-height" type="number" min="10" step="1" value="${st.height}" /></div>
              <div class="field"><label id="m-spacing-label">${kindCfg(st.kind).sLabel}</label>
                <input class="input" id="m-spacing" type="number" min="20" step="5" value="${st.spacing}" /></div>
            </div>
            <div class="field" id="m-pad-field" style="${kindCfg(st.kind).hasPad ? '' : 'display:none'}"><label>Nagib (%)</label>
              <input class="input" id="m-pad" type="number" min="0" max="20" step="0.5" value="${st.pad}" />
              <div class="hint">napušč pada stran od hiše — priporočilo 1,5–5 %</div></div>
            <div class="field" id="m-dir-field"><label>Smer desk</label>
              <select class="input" id="m-dir">
                <option value="vzdolz" ${st.boardDir === 'vzdolz' ? 'selected' : ''}>vzdolž daljše stranice</option>
                <option value="pocnoz" ${st.boardDir === 'pocnoz' ? 'selected' : ''}>prečno na daljšo stranico</option>
              </select></div>
            <div class="field" style="margin-bottom:0"><label>Opombe</label>
              <textarea class="input" id="m-notes" placeholder="Dostop, material, barva …">${esc(st.notes)}</textarea></div>
            <div class="field" id="measure-exc-field" style="display:none;margin-bottom:0"><label>Utemeljitev izjeme za grobo (C) mero</label>
              <textarea class="input" id="measure-exc" placeholder="Napiši, kdo, kdaj in zakaj sprejemaš grobo mero brez preverbe na terenu (vsaj 5 znakov)."></textarea>
              <div class="hint">Brez te utemeljitve ključna C mera ne more v delavnico (razrez).</div></div>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>Oris in meritve</h3><span class="muted" style="margin-left:auto;font-size:12px" id="segs-count"></span></div>
          <div class="card-body" style="padding:10px 0">
            <div id="outline-info"></div>
            <div id="basis-box" class="basis-box"></div>
            <div id="check-box" class="check-box"></div>
            <div id="chain-box" class="check-box"></div>
            <div id="segs-list"></div>
          </div>
        </div>
      </div>

      <div class="card drawing-wide">
        <div class="card-head">
          <div><h3>Meritveni list</h3><p class="sub">Risba se sestavi samodejno iz orisa — brez ročnega skiciranja.</p></div>
          <div class="right">
            <button class="btn btn-ghost btn-sm" id="print-svg">${icon('file', 13)} Natisni / PDF</button>
            <button class="btn btn-ghost btn-sm" id="export-svg">${icon('arrow', 13)} Prenesi SVG</button>
            <button class="btn btn-ghost btn-sm" id="export-csv" title="Seznam mer z virom, toleranco in razredom">CSV mere</button>
          </div>
        </div>
        <div class="card-body" id="drawing-box"></div>
      </div>
    </div>`;

  const m = openModal({
    title: isEdit ? 'Uredi izmero' : 'Nova izmera iz fotografije',
    subtitle: 'Kalibrirajte fotografijo, obrišite obris in meritveni list se nariše sam.',
    body,
    size: 'full',
    footer: `<button class="btn btn-ghost" data-close>Prekliči</button>
             <button class="btn btn-ghost" id="to-workshop">${icon('layers', 15)} Delavniška risba</button>
             <button class="btn btn-ghost" id="to-quote">${icon('file', 15)} V ponudbo</button>
             <button class="btn btn-primary" id="save-measure">${isEdit ? 'Shrani spremembe' : 'Shrani izmero'}</button>`,
  });

  const canvas = m.querySelector('#mcanvas');
  const ctx = canvas.getContext('2d');
  const wrap = m.querySelector('#canvas-wrap');
  const img = new Image();
  let ready = false;
  let edgeMap = null;

  // ── platno
  function resizeCanvas() {
    if (!ready) return;
    const cssW = Math.min(wrap.clientWidth || 640, 900);
    const cssH = Math.round((img.naturalHeight / img.naturalWidth) * cssW);
    const dpr = window.devicePixelRatio || 1;
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint();
  }

  function paint() {
    if (!ready) return;
    const cssW = canvas.width / (window.devicePixelRatio || 1);
    const cssH = canvas.height / (window.devicePixelRatio || 1);
    const k = cssW / img.naturalWidth;
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.drawImage(img, 0, 0, cssW, cssH);
    const placed = []; // zasedeni pravokotniki oznak — prepreči prekrivanje

    // oris (poligon)
    if (st.outline.length > 1) {
      ctx.save();
      ctx.beginPath();
      st.outline.forEach((p, i) => (i ? ctx.lineTo(p.x * k, p.y * k) : ctx.moveTo(p.x * k, p.y * k)));
      if (st.outline.length > 2) {
        ctx.closePath();
        ctx.fillStyle = 'rgba(245,158,11,.16)';
        ctx.fill();
      }
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // stranice z merami — oznake potisnjene izven obrisa (kot na gradbeni risbi)
      const n = st.outline.length;
      const segs = n > 2 ? n : n - 1;
      const cxAll = st.outline.reduce((a, p) => a + p.x, 0) / n;
      const cyAll = st.outline.reduce((a, p) => a + p.y, 0) / n;
      for (let i = 0; i < segs; i++) {
        const a = st.outline[i], b = st.outline[(i + 1) % n];
        const cm = st.scale ? Math.hypot(b.x - a.x, b.y - a.y) / st.scale : 0;
        if (!cm) continue;
        const mx = ((a.x + b.x) / 2) * k, my = ((a.y + b.y) / 2) * k;
        const ox = ((a.x + b.x) / 2 - cxAll) * k, oy = ((a.y + b.y) / 2 - cyAll) * k;
        const on = Math.hypot(ox, oy) || 1;
        haloText(ctx, fmtCm(cm), mx + (ox / on) * 22, my + (oy / on) * 22, '#b45309', placed);
      }
      st.outline.forEach((p) => {
        ctx.beginPath(); ctx.arc(p.x * k, p.y * k, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#b45309'; ctx.lineWidth = 2.5; ctx.stroke();
      });
      // predogled naslednje stranice
      if (st.pending && st.mode === 'outline') {
        const a = st.pending, b = st.hover || a;
        ctx.beginPath(); ctx.moveTo(a.x * k, a.y * k); ctx.lineTo(b.x * k, b.y * k);
        ctx.setLineDash([6, 4]); ctx.strokeStyle = '#b45309'; ctx.lineWidth = 2; ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    // kalibracijski štirikotnik (perspektiva)
    const quad = st.perspPts.length ? st.perspPts : (st.persp?.quad || []);
    if (quad.length) {
      ctx.save();
      ctx.beginPath();
      quad.forEach((p, i) => (i ? ctx.lineTo(p.x * k, p.y * k) : ctx.moveTo(p.x * k, p.y * k)));
      if (quad.length === 4) ctx.closePath();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(37,99,235,.10)';
      if (quad.length === 4) ctx.fill();
      quad.forEach((p, i) => {
        const x = p.x * k, y = p.y * k;
        ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.fillStyle = '#2563eb'; ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = '700 10px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), x, y);
      });
      if (st.persp && quad.length === 4) {
        const cx = quad.reduce((a, p) => a + p.x, 0) / 4 * k;
        const cy = quad.reduce((a, p) => a + p.y, 0) / 4 * k;
        haloText(ctx, `perspektiva ${fmtCm(st.persp.wCm)} × ${fmtCm(st.persp.hCm)}`, cx, cy, '#2563eb', []);
      }
      ctx.restore();
    }

    // meritve — kote z puščicami, oznake po prioriteti (brez prekrivanja)
    drawSegments(k, placed);

    if (st.pending && st.mode !== 'outline') {
      const x = st.pending.x * k, y = st.pending.y * k;
      ctx.save();
      ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(245,158,11,.25)'; ctx.fill();
      ctx.restore();
    }

    // predogled verige (od zadnje točke do kazalca)
    if (st.mode === 'chain' && st.chain.length && st.hover) {
      const a = st.chain[st.chain.length - 1];
      ctx.save();
      ctx.beginPath(); ctx.moveTo(a.x * k, a.y * k); ctx.lineTo(st.hover.x * k, st.hover.y * k);
      ctx.setLineDash([5, 4]); ctx.strokeStyle = '#0f766e'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#0f766e';
      ctx.beginPath(); ctx.arc(st.hover.x * k, st.hover.y * k, 4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    drawLoupe(cssW, cssH, k);
  }

  // koti v slogu gradbene risbe: puščici na konceh, podaljški, oznaka sredi črte
  function drawSegments(k, placed) {
    const real = st.segments.filter((s) => !s.ref);
    const ref = st.segments.find((s) => s.ref);
    const info = st.segments.map((s) => {
      const x1 = s.x1 * k, y1 = s.y1 * k, x2 = s.x2 * k, y2 = s.y2 * k;
      const dx = x2 - x1, dy = y2 - y1;
      const cm = cmOf(s, st.scale, st);
      const horiz = Math.abs(dx) >= Math.abs(dy);
      const idx = real.indexOf(s);
      return { s, x1, y1, x2, y2, dx, dy, cm, horiz, idx };
    });

    // risanje samih kot
    info.forEach((it) => {
      const isRef = !!it.s.ref;
      const color = isRef ? '#2563eb' : '#0f766e';
      const hot = st.hoverSeg === it.idx && it.idx >= 0;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = hot ? 3.2 : 1.8;
      ctx.setLineDash(isRef ? [7, 4] : []);
      ctx.beginPath(); ctx.moveTo(it.x1, it.y1); ctx.lineTo(it.x2, it.y2); ctx.stroke();
      ctx.setLineDash([]);
      // podaljška + puščici
      const len = Math.hypot(it.dx, it.dy) || 1;
      const ux = it.dx / len, uy = it.dy / len, nx = -uy, ny = ux;
      [[it.x1, it.y1, 1], [it.x2, it.y2, -1]].forEach(([x, y, dir]) => {
        ctx.beginPath();
        ctx.moveTo(x + nx * 7, y + ny * 7); ctx.lineTo(x - nx * 7, y - ny * 7);
        ctx.lineWidth = 1.4; ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (ux * dir) * 9 + nx * 4, y + (uy * dir) * 9 + ny * 4);
        ctx.lineTo(x + (ux * dir) * 9 - nx * 4, y + (uy * dir) * 9 - ny * 4);
        ctx.closePath();
        ctx.fillStyle = color; ctx.fill();
        ctx.beginPath(); ctx.arc(x, y, hot ? 4.5 : 3.4, 0, Math.PI * 2);
        ctx.fillStyle = '#fff'; ctx.fill();
        ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
      });
      ctx.restore();
    });

    // prioriteta oznak: hover → referenca → najdaljša vodoravna (širina) → najdaljša navpična (višina) → ostale
    const sorted = [...info].sort((a, b) => {
      const rank = (it) => (st.hoverSeg === it.idx && it.idx >= 0 ? 0 : it.s.ref ? 1 : it.horiz ? 2 : 3);
      return rank(a) - rank(b) || b.cm - a.cm;
    });
    sorted.forEach((it) => {
      const color = it.s.ref ? '#2563eb' : '#0f766e';
      const text = it.s.ref
        ? `referenca ${fmtCm(st.refCm)}`
        : `${(it.s.label || '').trim() || 'meritev'} ${it.cm ? fmtCm(it.cm) : ''}`.trim();
      const mx = (it.x1 + it.x2) / 2, my = (it.y1 + it.y2) / 2;
      // kandidatne lege: nad črto, pod črto, višje, nižje, levo/desno — prva prosta zmaga
      const cands = [[0, -12], [0, 20], [0, -30], [0, 36], [-52, -12], [52, -12], [-52, 20], [52, 20]];
      for (const [dx, dy] of cands) {
        if (haloText(ctx, text, mx + dx, my + dy, color, placed)) return;
      }
      // ni prostora → oštevilčena značka, vrednost je v seznamu desno
      if (it.idx >= 0) badge(ctx, String(it.idx + 1), mx, my - 14, color, placed);
    });
  }

  function overlap(a, b) {
    return !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
  }

  // besedilo z belo obrobo — berljivo na vsaki fotografiji, brez težkih ploščic
  function haloText(c, text, x, y, color, placed = []) {
    c.save();
    c.font = '700 12.5px Inter, system-ui, sans-serif';
    const w = c.measureText(text).width;
    const W = canvas.width / (window.devicePixelRatio || 1);
    x = Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, x));
    const box = { x: x - w / 2 - 4, y: y - 10, w: w + 8, h: 20 };
    const free = !placed.some((b) => overlap(b, box));
    if (!free) { c.restore(); return false; }
    placed.push(box);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 4.5; c.strokeStyle = 'rgba(255,255,255,.92)'; c.lineJoin = 'round';
    c.strokeText(text, x, y);
    c.fillStyle = color; c.fillText(text, x, y);
    c.restore();
    return true;
  }

  function badge(c, text, x, y, color, placed) {
    const box = { x: x - 9, y: y - 9, w: 18, h: 18 };
    if (placed.some((b) => overlap(b, box))) return;
    placed.push(box);
    c.save();
    c.beginPath(); c.arc(x, y, 8.5, 0, Math.PI * 2);
    c.fillStyle = color; c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#fff'; c.font = '700 10.5px Inter, system-ui, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, x, y);
    c.restore();
  }

  // lupa za natančno postavljanje točk (kot Photo Measures)
  function drawLoupe(cssW, cssH, k) {
    if (!st.cur) return;
    if (!st.pending && !st.nearPoint) return;
    const R = 44, Z = 2.6;
    // lupa stoji v zgornjem desnem kotu — vedno na istem mestu, ne skače čez fotografijo
    const cx = cssW - R - 14, cy = R + 14;
    const src = (2 * R) / Z / k;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = '#fff'; ctx.fill();
    ctx.clip();
    try {
      ctx.drawImage(img, st.cur.x - src / 2, st.cur.y - src / 2, src, src, cx - R, cy - R, 2 * R, 2 * R);
    } catch (e) { /* ob robu fotografije */ }
    ctx.strokeStyle = 'rgba(180,83,9,.85)'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy);
    ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = '#b45309'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 2, 0, Math.PI * 2);
    ctx.fillStyle = '#b45309'; ctx.fill();
    ctx.font = '700 10px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right'; ctx.textBaseline = 'top';
    ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(255,255,255,.92)';
    ctx.strokeText('lupa 2,6×', cx + R, cy + R + 6);
    ctx.fillStyle = '#b45309';
    ctx.fillText('lupa 2,6×', cx + R, cy + R + 6);
    ctx.restore();
  }

  function nearestPointCss(p) {
    const box = canvas.getBoundingClientRect();
    if (!box.width) return 999;
    const k = box.width / img.naturalWidth;
    const pts = [...st.outline, ...st.segments.flatMap((s) => [{ x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }])];
    let best = 999;
    pts.forEach((q) => { best = Math.min(best, Math.hypot((q.x - p.x) * k, (q.y - p.y) * k)); });
    return best;
  }

  function labelPill(c, text, mx, my, color) {
    c.font = '600 12px Inter, system-ui, sans-serif';
    const tw = c.measureText(text).width;
    const rw = tw + 12, rh = 20, rx = mx - rw / 2, ry = my - 14;
    c.globalAlpha = .94; c.fillStyle = color;
    c.beginPath();
    if (c.roundRect) { c.roundRect(rx, ry, rw, rh, 6); c.fill(); } else c.fillRect(rx, ry, rw, rh);
    c.globalAlpha = 1; c.fillStyle = '#fff';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, mx, my - 4);
  }

  function toImageCoords(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / rect.width) * img.naturalWidth,
      y: ((ev.clientY - rect.top) / rect.height) * img.naturalHeight,
    };
  }

  // ── samodejno pripenjanje na robove (Sobel)
  function buildEdgeMap() {
    try {
      const w = Math.min(700, img.naturalWidth);
      const h = Math.max(2, Math.round((w * img.naturalHeight) / img.naturalWidth));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const cx = c.getContext('2d');
      cx.drawImage(img, 0, 0, w, h);
      const data = cx.getImageData(0, 0, w, h).data;
      const g = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) {
        const p = i * 4;
        g[i] = data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114;
      }
      const mag = new Float32Array(w * h);
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = y * w + x;
          const gx = -g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1] + g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1];
          const gy = -g[i - w - 1] - 2 * g[i - w] - g[i - w + 1] + g[i + w - 1] + 2 * g[i + w] + g[i + w + 1];
          mag[i] = Math.hypot(gx, gy);
        }
      }
      return { mag, w, h };
    } catch (e) { return null; }
  }

  function snapPoint(p) {
    if (!st.snap) return p;
    // pripenjanje na obstoječe točke (vogali kalibracijskega pravokotnika in orisa) — kot CAD »endpoint snap«
    const box = canvas.getBoundingClientRect();
    const tol = box.width ? 11 * ((st.imgW || img.naturalWidth) / box.width) : 20;
    const verts = [...(st.persp?.quad || []), ...st.outline];
    let vBest = null, vd = 1e9;
    verts.forEach((q) => { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < vd) { vd = d; vBest = q; } });
    if (vBest && vd <= tol) return { x: vBest.x, y: vBest.y };
    if (!edgeMap) return p;
    const k = edgeMap.w / (st.imgW || img.naturalWidth);
    const cx = p.x * k, cy = p.y * k;
    const rad = Math.max(5, Math.round(16 * k));
    let best = null, bv = 0;
    for (let y = Math.max(1, Math.floor(cy - rad)); y < Math.min(edgeMap.h - 1, cy + rad); y++) {
      for (let x = Math.max(1, Math.floor(cx - rad)); x < Math.min(edgeMap.w - 1, cx + rad); x++) {
        const v = edgeMap.mag[y * edgeMap.w + x];
        if (v > bv) { bv = v; best = { x, y }; }
      }
    }
    if (!best || bv < 55) return p;
    return { x: best.x / k, y: best.y / k };
  }

  // ── zgodovina (razveljavi / ponovi) ─────────────────────────────────────────
  // Iteracija 1 (US-5): posnetek zajame celotno kalibracijo (skala, referenca,
  // perspektiva, višina, razmik, vrsta, nagib, smer desk) — undo po spremembi
  // perspektive ne pomeša starega merila z novim orisom.
  function snapshot() {
    st.hist.push((typeof MQ !== 'undefined' ? MQ.snapshotCapture : JSON.stringify)({
      outline: st.outline, segments: st.segments, scale: st.scale, refCm: st.refCm,
      persp: st.persp, perspPts: st.perspPts, height: st.height, spacing: st.spacing,
      kind: st.kind, pad: st.pad, boardDir: st.boardDir, lengthBasis: st.lengthBasis, lengthCm: st.lengthCm,
    }));
    if (st.hist.length > 50) st.hist.shift();
    st.redoHist = [];
  }
  function applyHistory(json) {
    if (typeof MQ !== 'undefined') MQ.applySnapshot(st, json);
    else {
      const v = JSON.parse(json);
      st.outline = v.outline; st.segments = v.segments;
      st.pending = null; st.chain = []; st.hover = null;
    }
    paint(); renderOutlineInfo(); renderSegments(); renderDrawing(); updateScaleInfo();
  }
  function undo() {
    if (!st.hist.length) return toast('Ni potez za razveljavitev.');
    st.redoHist.push((typeof MQ !== 'undefined' ? MQ.snapshotCapture : JSON.stringify)({
      outline: st.outline, segments: st.segments, scale: st.scale, refCm: st.refCm,
      persp: st.persp, perspPts: st.perspPts, height: st.height, spacing: st.spacing,
      kind: st.kind, pad: st.pad, boardDir: st.boardDir, lengthBasis: st.lengthBasis, lengthCm: st.lengthCm,
    }));
    applyHistory(st.hist.pop());
  }
  function redo() {
    if (!st.redoHist.length) return toast('Ni potez za ponovitev.');
    st.hist.push((typeof MQ !== 'undefined' ? MQ.snapshotCapture : JSON.stringify)({
      outline: st.outline, segments: st.segments, scale: st.scale, refCm: st.refCm,
      persp: st.persp, perspPts: st.perspPts, height: st.height, spacing: st.spacing,
      kind: st.kind, pad: st.pad, boardDir: st.boardDir, lengthBasis: st.lengthBasis, lengthCm: st.lengthCm,
    }));
    applyHistory(st.redoHist.pop());
  }

  // ── orodja
  function setMode(mode) {
    if (mode !== 'chain') st.chain = [];
    st.mode = mode;
    st.pending = null;
    st.hover = null;
    m.querySelectorAll('[data-mode]').forEach((b) => {
      const on = b.dataset.mode === mode;
      b.classList.toggle('btn-primary', on);
      b.classList.toggle('btn-ghost', !on);
    });
    m.querySelector('#persp-row').classList.toggle('hidden', mode !== 'persp');
    const hints = {
      persp: `${icon('ruler', 13)} Kliknite <b>štiri vogale</b> znanega pravokotnika (npr. celotno ograjo) in vpišite njegovo širino ter višino — mere se računajo perspektivno.`,
      ref: `${icon('pin', 13)} Kliknite začetek in konec znane mere (npr. višina ograje 100 cm).`,
      outline: `${icon('ruler', 13)} Klikajte po vogalih obrisa (balkon, terasa, fasada). Ob koncu pritisnite »Zaključi oris«.`,
      rect: `${icon('layers', 13)} Dva klika: prvi in nasprotni vogal pravokotnika — oris se sestavi sam.`,
      measure: `${icon('ruler', 13)} Kliknite dve točki (npr. razmik stebrov). Med drugim klikom držite <b>Shift</b> za vodoravno/navpično črto.`,
      chain: `${icon('ruler', 13)} Veriga: klikajte po vrsti od prvega do zadnjega stebra — vsak razmik se izmeri sam. Esc zaključi.`,
    };
    m.querySelector('#mode-hint').innerHTML = hints[mode] || '';
    m.querySelector('#outline-close')?.classList.toggle('hidden', mode !== 'outline');
    paint();
  }

  canvas.addEventListener('mousedown', (ev) => {
    if (!ready) return;
    const hit = hitPoint(toImageCoords(ev));
    if (!hit) return;
    snapshot();
    st.drag = hit;
    st.dragStart = toImageCoords(ev);
    st.dragMoved = false;
  });

  canvas.addEventListener('mousemove', (ev) => {
    if (!ready) return;
    const p = toImageCoords(ev);
    st.cur = p;
    st.nearPoint = nearestPointCss(p) < 22;
    if (st.drag) {
      const q = snapPoint(p);
      if (st.drag.kind === 'outline') { st.outline[st.drag.i] = { x: q.x, y: q.y }; }
      else {
        const sg = st.segments[st.drag.i];
        if (sg) { sg[st.drag.end === 'x1' ? 'x1' : 'x2'] = q.x; sg[st.drag.end === 'y1' ? 'y1' : 'y2'] = q.y; }
      }
      if (Math.hypot(p.x - st.dragStart.x, p.y - st.dragStart.y) > 4) st.dragMoved = true;
      paint();
      return;
    }
    if ((st.mode === 'outline' || st.mode === 'chain') && (st.pending || st.chain.length)) st.hover = snapPoint(p);
    if (st.pending || st.nearPoint || st.chain.length) paint();
  });

  canvas.addEventListener('mouseup', () => {
    if (!st.drag) return;
    const moved = st.dragMoved;
    st.drag = null;
    st.suppressClick = !!moved;
    if (moved) { renderOutlineInfo(); renderSegments(); renderDrawing(); }
  });

  // katera točka je pod kazalcem (za vleko)
  function hitPoint(p) {
    const box = canvas.getBoundingClientRect();
    if (!box.width) return null;
    const tol = 13 * (img.naturalWidth / box.width);
    let best = null, bd = 1e9;
    st.outline.forEach((q, i) => { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = { kind: 'outline', i }; } });
    st.segments.forEach((sg, i) => {
      [['x1', 'y1'], ['x2', 'y2']].forEach(([kx, ky]) => {
        const d = Math.hypot(sg[kx] - p.x, sg[ky] - p.y);
        if (d < bd) { bd = d; best = { kind: 'seg', i, end: kx === 'x1' ? 'x1' : 'x2' }; }
      });
    });
    return bd <= tol ? best : null;
  }
  canvas.addEventListener('mouseleave', () => { st.cur = null; st.nearPoint = false; paint(); });

  canvas.addEventListener('click', (ev) => {
    if (!ready) return;
    if (st.suppressClick) { st.suppressClick = false; return; }
    const p = snapPoint(toImageCoords(ev));

    if (st.mode === 'persp') {
      if (st.perspPts.length >= 4) st.perspPts = [];
      st.perspPts.push({ x: p.x, y: p.y });
      if (st.perspPts.length === 4) applyPersp();
      paint();
      return;
    }

    if (st.mode === 'chain') {
      const last = st.chain[st.chain.length - 1];
      st.chain.push({ x: p.x, y: p.y });
      if (last) {
        const n = st.chain.length - 1;
        st.segments.push({ label: `Polje ${n}`, chain: true, x1: last.x, y1: last.y, x2: p.x, y2: p.y });
        renderSegments(); renderDrawing(); updateScaleInfo();
      }
      paint();
      return;
    }

    if (st.mode === 'outline') {
      snapshot();
      st.outline.push({ x: p.x, y: p.y });
      if (!st.pending) st.pending = p;
      paint(); renderOutlineInfo(); renderDrawing();
      return;
    }
    if (st.mode === 'rect') {
      if (!st.pending) { st.pending = p; paint(); return; }
      const a = st.pending;
      st.pending = null;
      if (Math.abs(p.x - a.x) < 6 || Math.abs(p.y - a.y) < 6) return paint();
      snapshot();
      st.outline = [
        { x: a.x, y: a.y }, { x: p.x, y: a.y }, { x: p.x, y: p.y }, { x: a.x, y: p.y },
      ];
      toast(st.scale ? `Pravokotnik: ${fmtCm(Math.abs(p.x - a.x) / st.scale)} × ${fmtCm(Math.abs(p.y - a.y) / st.scale)}` : 'Pravokotnik označen — kalibrirajte za mere.');
      paint(); renderOutlineInfo(); renderDrawing();
      if (st.scale) revealSheet();
      return;
    }

    if (!st.pending) { st.pending = p; paint(); return; }
    const a = st.pending;
    st.pending = null;
    // Shift zaklene kotno črto na vodoravno ali navpično (kot v CAD programih)
    if (ev.shiftKey) {
      if (Math.abs(p.x - a.x) >= Math.abs(p.y - a.y)) p.y = a.y; else p.x = a.x;
    }
    if (Math.hypot(p.x - a.x, p.y - a.y) < 6) return paint();
    if (st.mode === 'ref') {
      snapshot();
      const px = Math.hypot(p.x - a.x, p.y - a.y);
      st.scale = px / (Number(m.querySelector('#ref-cm').value) || 100);
      st.refCm = Number(m.querySelector('#ref-cm').value) || 100;
      st.segments = st.segments.filter((s) => !s.ref);
      st.segments.unshift({ label: 'Referenca', ref: true, x1: a.x, y1: a.y, x2: p.x, y2: p.y });
      toast(`Kalibracija: ${st.scale.toFixed(2)} px/cm`);
      updateScaleInfo();
      setMode(st.outline.length ? 'measure' : 'rect');
    } else {
      snapshot();
      const n = st.segments.filter((s) => !s.ref).length + 1;
      st.segments.push({ label: `M${n}`, x1: a.x, y1: a.y, x2: p.x, y2: p.y });
      paint(); renderSegments(); renderDrawing(); updateScaleInfo();
    }
  });

  canvas.addEventListener('dblclick', () => { if (st.mode === 'outline' && st.outline.length >= 3) closeOutline(); });

  function closeOutline() {
    st.pending = null;
    st.hover = null;
    if (st.outline.length < 3) return toast('Oris potrebuje vsaj tri vogale.', 'err');
    setMode('measure');
    renderOutlineInfo();
    renderDrawing();
    revealSheet();
    toast('Oris zaključen — meritveni list je izrisan.');
  }

  // prikaži meritveni list (uporabniku ni treba iskati)
  function revealSheet() {
    setTimeout(() => {
      const card = m.querySelector('.drawing-wide');
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 140);
  }

  // ── perspektiva
  m.querySelector('#persp-w').addEventListener('change', () => { if (st.persp) applyPerspEdit(); });
  m.querySelector('#persp-h').addEventListener('change', () => { if (st.persp) applyPerspEdit(); });
  function applyPerspEdit() {
    if (!st.persp) return;
    const wCm = Number(m.querySelector('#persp-w').value) || 0;
    const hCm = Number(m.querySelector('#persp-h').value) || 0;
    if (wCm <= 0 || hCm <= 0) return;
    st.persp = { ...st.persp, wCm, hCm };
    st._plane = null; st._planeKey = null;
    paint(); renderOutlineInfo(); renderSegments(); renderDrawing(); updateScaleInfo();
  }

  function applyPersp() {
    const wCm = Number(m.querySelector('#persp-w').value) || 0;
    const hCm = Number(m.querySelector('#persp-h').value) || 0;
    if (st.perspPts.length !== 4 || wCm <= 0 || hCm <= 0) return;
    snapshot();
    st.persp = { quad: st.perspPts.map((q) => ({ x: q.x, y: q.y })), wCm, hCm };
    // referenčno merilo ostane kot rezerva, če je bilo nastavljeno prej
    st.perspPts = [];
    st._plane = null; st._planeKey = null;
    const pl = planeOf(st);
    if (!pl) {
      toast('Perspektive ni mogoče izračunati — vogali so premalo razpršeni.', 'err');
      st.persp = null;
    } else {
      toast(`Perspektiva nastavljena: ${fmtCm(wCm)} × ${fmtCm(hCm)} — mere se računajo v ravnini.`);
    }
    paint(); renderOutlineInfo(); renderSegments(); renderDrawing(); updateScaleInfo();
  }

  function clearPersp() {
    if (!st.persp) return;
    snapshot();
    st.persp = null; st.perspPts = [];
    st._plane = null; st._planeKey = null;
    paint(); renderOutlineInfo(); renderSegments(); renderDrawing(); updateScaleInfo();
  }

  // ── seznami
  function renderOutlineInfo() {
    const box = m.querySelector('#outline-info');
    const geo = measureGeo(st);
    // v3.56: osnova količin se je risala samo ob orisu — pri ograji, izmerjeni
    // po odsekih ali samo z dolžino in višino, je ni bilo nikoli (brez stebrov)
    renderBasis();
    if (!st.outline.length) {
      box.innerHTML = `<div style="padding:10px 18px;color:var(--muted);font-size:13px">
        Ni orisa. Izberite <b>Oris</b> in klikajte po vogalih ali <b>Pravokotnik</b> za dva klika.</div>`;
      return;
    }
    const areaTxt = geo && geo.areaM2 ? `${num(geo.areaM2)} m²` : '—';
    // tlorisna širina/višina iz očrtanega pravokotnika
    let bw = 0, bh = 0;
    if (planeOf(st)) {
      bw = geo ? geo.widthCm : 0;
      bh = geo ? geo.heightCm : 0;
    } else if (st.scale) {
      const xs = st.outline.map((p) => p.x), ys = st.outline.map((p) => p.y);
      bw = (Math.max(...xs) - Math.min(...xs)) / st.scale;
      bh = (Math.max(...ys) - Math.min(...ys)) / st.scale;
    }
    // meritve: povprečje in razpon; opozorilo le med vzporednimi meritvami (npr. razmiki stebrov)
    // v3.59: meritve imajo lahko vpisano vrednost (cm) ali pa jih meri perspektiva —
    // prej se povzetek (povprečje, razpon) pri perspektivi ni prikazal
    const ms = st.segments.filter((x) => !x.ref && (Number(x.cm) > 0 || st.scale || planeOf(st)));
    const vals = ms.map((x) => cmOf(x, st.scale, st));
    const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    const groups = { h: [], v: [] };
    ms.forEach((x) => {
      const dx = Math.abs(x.x2 - x.x1), dy = Math.abs(x.y2 - x.y1);
      groups[dx >= dy ? 'h' : 'v'].push(cmOf(x, st.scale, st));
    });
    const uneven = Object.values(groups).find((g) => g.length >= 3 && Math.max(...g) - Math.min(...g) > 5);
    box.innerHTML = `<div class="outline-info-row">
        <div><span>Širina</span><b>${bw ? fmtCm(bw) : '—'}</b></div>
        <div><span>Višina</span><b>${bh ? fmtCm(bh) : '—'}</b></div>
        <div><span>Površina</span><b>${areaTxt}</b></div>
        <div><span>Obseg</span><b>${geo ? `${num(geo.perimCm / 100)} m` : '—'}</b></div>
      </div>
      ${vals.length ? `<div class="outline-note">${vals.length} meritev · povprečje ${fmtCm(avg)} · razpon ${fmtCm(Math.min(...vals))}–${fmtCm(Math.max(...vals))}${uneven
        ? ` · <b class="warn">vzporedne meritve se razlikujejo za ${Math.round(Math.max(...uneven) - Math.min(...uneven))} cm — preveri na terenu</b>`
        : ''}</div>` : ''}
      <div class="outline-note dim">${planeOf(st)
        ? 'Perspektiva popravljena (4 točke) — mere veljajo v ravnini kalibracijskega pravokotnika (±2 cm).'
        : 'Mere iz fotografije so dobre za ponudbo (±2–3 cm). Pred razrezom preveri z metrom.'}</div>
      <div style="display:flex;gap:6px;padding:0 18px 8px">
        <button class="btn btn-sm btn-ghost hidden" id="outline-close">${icon('check', 13)} Zaključi oris</button>
        <button class="btn btn-sm btn-ghost" id="outline-clear">${icon('trash', 13)} Zbriši oris</button>
      </div>`;
    box.querySelector('#outline-close')?.addEventListener('click', closeOutline);
    box.querySelector('#outline-close')?.classList.toggle('hidden', st.mode !== 'outline');
    box.querySelector('#outline-clear')?.addEventListener('click', () => {
      st.outline = []; st.pending = null;
      paint(); renderOutlineInfo(); renderDrawing();
    });
    renderBasis();
    renderCheck();
    renderChain();
  }

  // ── v3.13: osnova količin (obseg A+B+C … ali najdaljša stranica)
  function renderBasis() {
    const box = m.querySelector('#basis-box');
    if (!box) return;
    const geo = measureGeo(st);
    if (st.kind !== 'ograja' || !geo || !geo.sidesInfo || geo.sidesInfo.length < 2) { box.innerHTML = ''; return; }
    const run = fenceRun(st, geo);
    box.innerHTML = `<div class="basis-inner">
      <div class="basis-title">Količine ograje — kaj naj se šteje?</div>
      <div class="basis-sides">${geo.sidesInfo.map((x) => `<span class="side-chip"><b>${x.label}</b> ${num(x.cm / 100)} m${x.angle != null ? ` <i>${num(x.angle)}°</i>` : ''}</span>`).join('')}</div>
      <div class="basis-opts">
        <label class="${run.basis === 'obseg' ? 'on' : ''}">
          <input type="radio" name="basis" value="obseg" ${run.basis === 'obseg' ? 'checked' : ''} />
          po obsegu odsekov — <b>${num(geo.perimCm / 100)} m</b></label>
        <label class="${run.basis === 'najdaljsa' ? 'on' : ''}">
          <input type="radio" name="basis" value="najdaljsa" ${run.basis === 'najdaljsa' ? 'checked' : ''} />
          po najdaljši stranici — <b>${num((geo.maxSideCm || 0) / 100)} m</b></label>
      </div>
      ${run.elevation ? `<div class="basis-auto">Oris je pogled od strani: višina ${num(Number(st.height) / 100)} m se ujema s krajicama, zato štejemo <b>dolžino ${num(elevLenCm(st, geo) / 100)} m</b> — obseg bi višino štel dvakrat (${num(geo.perimCm / 100)} m).</div>` : ''}
      ${st.basisNotice ? `<div class="basis-auto basis-fix">Shranjena osnova je bila <b>obseg</b> (${num(geo.perimCm / 100)} m), oris pa je pogled od strani — količine smo preklopili na dolžino <b>${num(elevLenCm(st, geo) / 100)} m</b>. <button type="button" class="link-btn" data-basis-back>Vrni obseg</button></div>` : ''}
      <div class="basis-note">Stebri: <b>${run.posts} kos</b> · ${run.basis === 'obseg' && geo.sidesInfo.length > 1
        ? 'po odsekih, vogal med odsekoma šteje enkrat'
        : 'enakomerno po dolžini'} · razmik ${Math.round(run.spacing)} cm${geo && geo.chainSpacing ? ` (izmerjeno po ${geo.sides.length} poljih)` : ''}</div>
    </div>`;
    const back = box.querySelector('[data-basis-back]');
    if (back) back.addEventListener('click', () => {
      st.basisNotice = false;
      st.lengthBasis = 'obseg';
      renderBasis(); renderDrawing();
      toast('Osnova količin: obseg odsekov.', 'ok');
    });
    box.querySelectorAll('input[name="basis"]').forEach((inp) => inp.addEventListener('change', () => {
      if (typeof snapshot === 'function') snapshot();
      st.lengthBasis = inp.value === 'najdaljsa' ? 'najdaljsa' : 'obseg';
      renderBasis(); renderDrawing();
    }));
  }

  // ── v3.13: kontrolna mera (odstopanje fotografije od mere s terena)
  function renderCheck() {
    const box = m.querySelector('#check-box');
    if (!box) return;
    const real = st.segments.filter((x) => !x.ref);
    const cur = checkSegment(st);
    const stat = checkStat(st);
    const chips = real.map((x, i) => {
      const cm = Number(x.cm) || 0;
      return `<button class="check-chip ${x.role === 'check' ? 'on' : ''}" data-check="${i}"
        title="${cm ? 'klikni, da to mero uporabiš za kontrolo' : 'najprej vpiši mero s terena'}">
        ${x.role === 'check' ? '<b>K</b> ' : ''}${esc(x.label || 'meritev ' + (i + 1))}${cm ? ' · ' + Math.round(cm) + ' cm' : ' · brez mere'}</button>`;
    }).join('');
    let status = '';
    if (stat && stat.incomplete) {
      status = `<div class="check-state warn">Vnesite mero s terena za označeno kontrolno mero.</div>`;
    } else if (stat) {
      const cls = stat.level === 'ok' ? 'ok' : stat.level === 'warn' ? 'warn' : 'bad';
      const txt = stat.level === 'ok' ? 'meritev je dovolj natančna'
        : stat.level === 'warn' ? 'odstopanje je veliko — preveri kalibracijo' : 'meritev ni zanesljiva — ponovi kalibracijo ali meri z metrom';
      status = `<div class="check-state ${cls}">Odsek ${esc(stat.label || '')}: teren <b>${Math.round(stat.teren)} cm</b> ·
        iz fotografije <b>${Math.round(stat.foto)} cm</b> · odstopanje <b>${String(stat.devPct).replace('.', ',')} %</b> — ${txt}</div>`;
    }
    box.innerHTML = `<div class="check-inner">
      <div class="check-title">Kontrolna mera <span class="muted">(neobvezno, priporočeno)</span></div>
      ${real.length
        ? `<div class="check-chips">${chips}</div>`
        : `<div class="check-empty">Izmerite še eno znano mero (npr. višino vrat 80 cm) v načinu <b>4 · Meritev</b>, vpišite mero s terena in jo označite kot kontrolno.</div>`}
      ${status}
    </div>`;
    box.querySelectorAll('[data-check]').forEach((b) => b.addEventListener('click', () => {
      const seg = real[Number(b.dataset.check)];
      if (!seg) return;
      const wasCheck = seg.role === 'check';
      st.segments.forEach((x) => { if (x.role === 'check') delete x.role; });
      if (!wasCheck) seg.role = 'check';
      renderCheck(); renderSegments(); renderDrawing();
    }));
  }

  // ── US-2: veriga razmikov — vsota polj proti celotni dolžini
  function renderChain() {
    const box = m.querySelector('#chain-box');
    if (!box || typeof MQ === 'undefined') return;
    const gaps = st.segments.filter((s) => !s.ref && s.chain)
      .map((s) => Number(cmOf(s, st.scale, st)) || 0).filter((v) => v > 0);
    if (gaps.length < 2) { box.innerHTML = ''; return; }
    const geo = measureGeo(st);
    const total = geo ? (geo.maxSideCm || geo.perimCm || 0) : 0;
    const maxS = Number(st.spacing) || (st.kind === 'ograja' ? 145 : 120);
    const r = MQ.chainCheck(gaps, total, maxS);
    const cls = r.within ? 'ok' : 'warn';
    let html = `<div class="check-inner"><div class="check-title">Veriga polj (razmiki stebrov)</div>
      <div class="check-state ${cls}">Vsota ${fmtCm(r.sumCm)} · celota ${fmtCm(r.totalCm)} ·
      odstop ${r.deltaMm} mm (meja ${r.thresholdMm} mm) — ${r.within ? 'veriga se zapira.' : 'veriga se NE zapira.'}</div>`;
    if (r.suggestion) {
      html += `<div class="check-state warn">${esc(r.suggestion.text)}</div>`;
      if (r.suggestion.type === 'shrink') {
        html += `<button type="button" class="btn btn-sm btn-ghost" data-chain-even>Enakomerno porazdeli ${r.suggestion.adjCm.toFixed(1).replace('.', ',')} cm na polje</button>`;
      }
    }
    if (geo && geo.diag) {
      const d = geo.diag;
      html += `<div class="check-state ${d.within ? 'ok' : 'warn'}">Diagonali: ${fmtCm(d.d1Cm)} × ${fmtCm(d.d2Cm)} ·
        razlika ${d.diffMm} mm (meja 10 mm) · največji odstop kota ${d.worstDev}° — ${d.within ? 'pravokotnik ustreza.' : 'deska ne bo legala — preveri vogale.'}</div>`;
    }
    html += '</div>';
    box.innerHTML = html;
    const even = box.querySelector('[data-chain-even]');
    if (even) even.addEventListener('click', () => {
      snapshot();
      const fixed = MQ.chainEven(gaps, r.totalCm);
      st.segments.filter((s) => !s.ref && s.chain).forEach((s, i) => {
        s.cm = fixed[i]; s.source = 'meter'; s.tolMm = 10;
      });
      toast('Razmiki so enakomerno porazdeljeni po celotni dolžini.');
      paint(); renderSegments(); renderDrawing(); renderOutlineInfo();
    });
  }

  function renderSegments() {
    const box = m.querySelector('#segs-list');
    const real = st.segments.filter((s) => !s.ref);
    m.querySelector('#segs-count').textContent = real.length ? `${real.length} meritev` : '';
    if (!real.length) {
      box.innerHTML = `<div style="padding:10px 18px;color:var(--muted);font-size:13px">
        Ni dodatnih meritev. Oris zadošča za risbo; meritve dodajte za razmike (npr. stebri, vrata).</div>`;
      return;
    }
    box.innerHTML = real.map((s, i) => {
      const foto = st.persp ? Math.round(cmBetween(st, { x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 })) : (st.scale ? Math.round(fotoCmOf(s, st.scale)) : 0);
      const exact = Number(s.cm) > 0;
      return `
      <div class="seg-row ${s.role === 'check' ? 'is-check' : ''}" data-seg-row="${i}">
        <span class="seg-num">${i + 1}</span>
        <input class="input" data-seg-label="${i}" value="${esc(s.label)}" />
        <input class="input seg-cm-input" type="number" min="1" step="0.5" data-seg-cm="${i}"
               value="${Math.round(exact ? Number(s.cm) : foto)}" title="Vnesite točno mero s terena (meter, laser)" />
        <span class="seg-badge" data-seg-badge="${i}"></span>
        <span class="seg-src ${exact ? 'terrain' : ''}" data-seg-src="${i}"
              title="${exact ? 'Vrednost s terena — klikni za vrnitev na izračun iz fotografije' : 'Izračun iz fotografije — klikni za vnos s terena'}">
          ${exact ? 'teren' : 'foto'}</span>
        <button class="btn btn-ghost btn-sm seg-laser" data-seg-laser="${i}"
                title="Dolžina iz laserskega merilnika prek USB (Chromium/Edge)">laser</button>
        <button class="btn btn-ghost btn-icon" data-seg-del="${i}" style="color:var(--red)">${icon('trash', 13)}</button>
      </div>`; }).join('');
    // oznaka vira, tolerance in razreda (US-1)
    real.forEach((s, i) => {
      const cm = cmOf(s, st.scale, st);
      const src = segSource(s, st);
      const tol = segTol(s, st, cm);
      const cls = segCls(s, st, cm);
      const b = box.querySelector(`[data-seg-badge="${i}"]`);
      if (b) {
        b.textContent = `${SEG_SOURCE_LABEL[src] || src || '—'} ±${tol} mm · ${cls}`;
        b.className = `seg-badge ${SEG_CLASS_CLS[cls] || 'mq-c'}`;
        b.title = cls === 'C' && isKeySeg(s)
          ? 'Groba foto mera za ključno dimenzijo — pred razrezom preveri z metrom ali laserjem.'
          : 'Vir mere in pričakovana negotovost.';
      }
    });
    box.querySelectorAll('[data-seg-row]').forEach((row) => {
      row.addEventListener('mouseenter', () => { st.hoverSeg = Number(row.dataset.segRow); paint(); });
      row.addEventListener('mouseleave', () => { st.hoverSeg = null; paint(); });
    });
    box.querySelectorAll('[data-seg-label]').forEach((inp) => inp.addEventListener('input', () => {
      const idx = Number(inp.dataset.segLabel);
      real[idx].label = inp.value;
      paint(); renderDrawing();
    }));
    // ročni vnos točne mere s terena — fotografija da postavitev, meter da številko
    box.querySelectorAll('[data-seg-cm]').forEach((inp) => inp.addEventListener('change', () => { snapshot(); }));
    box.querySelectorAll('[data-seg-cm]').forEach((inp) => inp.addEventListener('input', () => {
      const idx = Number(inp.dataset.segCm);
      const v = Number(inp.value);
      if (v > 0) {
        real[idx].cm = v;
        if (real[idx].source !== 'laser') { real[idx].source = 'meter'; real[idx].tolMm = 10; }
      } else {
        real[idx].cm = null;
        delete real[idx].source; delete real[idx].tolMm; delete real[idx].raw;
      }
      const badge = box.querySelector(`[data-seg-src="${idx}"]`);
      if (badge) {
        badge.textContent = v > 0 ? 'teren' : 'foto';
        badge.classList.toggle('terrain', v > 0);
      }
      renderSegmentsBadges();
      paint(); renderDrawing(); renderOutlineInfo();
    }));
    box.querySelectorAll('[data-seg-src]').forEach((b) => b.addEventListener('click', () => {
      const idx = Number(b.dataset.segSrc);
      const had = Number(real[idx].cm) > 0;
      real[idx].cm = had ? null : Math.round(st.persp ? cmBetween(st, { x: real[idx].x1, y: real[idx].y1 }, { x: real[idx].x2, y: real[idx].y2 }) : fotoCmOf(real[idx], st.scale));
      if (had) { delete real[idx].source; delete real[idx].tolMm; delete real[idx].raw; }
      paint(); renderSegments(); renderDrawing(); renderOutlineInfo();
    }));
    // US-4: prevzem dolžine iz laserja (Web Serial); ročni vnos ostaja rezerva
    box.querySelectorAll('[data-seg-laser]').forEach((b) => b.addEventListener('click', async () => {
      const idx = Number(b.dataset.segLaser);
      if (typeof LaserMeter === 'undefined' || !LaserMeter.supported()) {
        return toast('Ta brskalnik ne podpira laserja prek USB — vnesi mero ročno.', 'err');
      }
      b.disabled = true; b.textContent = '…';
      const r = await LaserMeter.readInto(real[idx], (res) => {
        if (!res.ok && res.reason) toast(res.reason, 'err');
      });
      b.disabled = false; b.textContent = 'laser';
      if (r.ok) {
        toast(`Laser: ${r.cm} cm (${r.raw || r.unit})`);
        paint(); renderSegments(); renderDrawing(); renderOutlineInfo(); renderChain();
      }
    }));
    box.querySelectorAll('[data-seg-del]').forEach((b) => b.addEventListener('click', () => {
      const idx = Number(b.dataset.segDel);
      st.segments = st.segments.filter((x) => x !== real[idx]);
      paint(); renderSegments(); renderDrawing(); renderChain();
    }));
    renderChain();
    // polje za izjemo se prikaže samo, kadar je kakšna mera C
    const excField = m.querySelector('#measure-exc-field');
    if (excField) {
      const hasC = st.segments.some((s) => !s.ref && segCls(s, st, cmOf(s, st.scale, st)) === 'C');
      excField.style.display = hasC ? '' : 'none';
    }
  }

  // osveži samo oznake kakovosti (med tipkanjem mere ne prerisuj celega seznama)
  function renderSegmentsBadges() {
    const box = m.querySelector('#segs-list');
    if (!box) return;
    const real = st.segments.filter((s) => !s.ref);
    real.forEach((s, i) => {
      const b = box.querySelector(`[data-seg-badge="${i}"]`);
      if (!b) return;
      const cm = cmOf(s, st.scale, st);
      const src = segSource(s, st); const tol = segTol(s, st, cm); const cls = segCls(s, st, cm);
      b.textContent = `${SEG_SOURCE_LABEL[src] || src || '—'} ±${tol} mm · ${cls}`;
      b.className = `seg-badge ${SEG_CLASS_CLS[cls] || 'mq-c'}`;
    });
  }

  function updateScaleInfo() {
    const pl = planeOf(st);
    if (pl) {
      m.querySelector('#scale-info').textContent = `perspektiva: ${fmtCm(pl.wCm)} × ${fmtCm(pl.hCm)} (4 točke)`;
      const stEl = m.querySelector('#persp-state');
      if (stEl) stEl.textContent = `nastavljeno ${fmtCm(pl.wCm)} × ${fmtCm(pl.hCm)} · klikni »Počisti« za ponovno`;
    } else {
      m.querySelector('#scale-info').textContent = st.scale
        ? `kalibracija: ${st.scale.toFixed(2)} px/cm`
        : 'ni kalibracije — referenca ali perspektiva';
      const stEl = m.querySelector('#persp-state');
      if (stEl) stEl.textContent = st.perspPts.length ? `vogali: ${st.perspPts.length}/4` : '';
    }
  }

  function renderDrawing() {
    const box = m.querySelector('#drawing-box');
    box.innerHTML = buildSheetSvg(st);
  }

  // ── fotografija
  function loadImage(src) {
    if (!src) return;
    st.image = src;
    img.onload = () => {
      ready = true;
      st.imgW = img.naturalWidth;
      st.imgH = img.naturalHeight;
      m.querySelector('#drop-hint').classList.add('hidden');
      resizeCanvas();
      edgeMap = buildEdgeMap();
      makeThumb();
      renderOutlineInfo(); renderSegments(); renderDrawing(); updateScaleInfo();
    };
    img.src = src;
  }

  function makeThumb() {
    try {
      const w = 560;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = Math.round((img.naturalHeight / img.naturalWidth) * w);
      const cx = c.getContext('2d');
      cx.drawImage(img, 0, 0, c.width, c.height);
      st.thumb = c.toDataURL('image/jpeg', 0.72);
    } catch (e) { st.thumb = ''; }
  }

  m.querySelector('#drop-hint').addEventListener('click', () => m.querySelector('#photo-input').click());
  wrap.addEventListener('click', (e) => { if (!st.image) m.querySelector('#photo-input').click(); });
  m.querySelector('#photo-input').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const im = new Image();
      im.onload = () => {
        const maxW = 1200;
        const sc = Math.min(1, maxW / im.naturalWidth);
        const c = document.createElement('canvas');
        c.width = Math.round(im.naturalWidth * sc);
        c.height = Math.round(im.naturalHeight * sc);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        st.segments = []; st.scale = 0; st.pending = null; st.outline = []; st.thumb = '';
        loadImage(c.toDataURL('image/jpeg', 0.82));
        toast('Fotografija naložena — označite znano mero.');
        setMode('ref');
        renderOutlineInfo(); renderSegments();
      };
      im.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
  wrap.addEventListener('dragover', (e) => { e.preventDefault(); wrap.classList.add('drag'); });
  wrap.addEventListener('dragleave', () => wrap.classList.remove('drag'));
  wrap.addEventListener('drop', (e) => {
    e.preventDefault(); wrap.classList.remove('drag');
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const input = m.querySelector('#photo-input');
    const dt = new DataTransfer(); dt.items.add(file); input.files = dt.files;
    input.dispatchEvent(new Event('change'));
  });

  m.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  m.querySelectorAll('[data-ref]').forEach((b) => b.addEventListener('click', () => {
    m.querySelector('#ref-cm').value = b.dataset.ref;
    setMode('ref');
  }));
  m.querySelector('#snap-chk').addEventListener('change', (e) => { st.snap = e.target.checked; });
  m.querySelector('#all-labels').addEventListener('change', (e) => { st.showAll = e.target.checked; paint(); });

  m.querySelector('[data-act="undo"]').addEventListener('click', undo);
  m.querySelector('[data-act="redo"]').addEventListener('click', redo);
  const onKey = (e) => {
    if (!document.body.contains(canvas)) { document.removeEventListener('keydown', onKey); return; }
    const typing = /input|textarea|select/i.test(e.target.tagName);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (typing) return;
    if (e.key === 'Escape' && st.mode === 'chain') {
      e.preventDefault(); e.stopPropagation();
      st.chain = []; setMode('measure');
      return;
    }
    const map = { 1: 'ref', 2: 'outline', 3: 'rect', 4: 'measure', 5: 'chain', 6: 'persp' };
    if (map[e.key]) setMode(map[e.key]);
  };
  document.addEventListener('keydown', onKey, true); // capture: Esc najprej zaključi verigo, ne zapre okna
  m.querySelector('[data-act="clear"]').addEventListener('click', () => {
    snapshot();
    st.segments = []; st.outline = []; st.scale = 0; st.pending = null;
    paint(); renderOutlineInfo(); renderSegments(); renderDrawing(); updateScaleInfo();
  });

  const syncNumbers = () => {
    st.height = Number(m.querySelector('#m-height').value) || kindCfg(st.kind).defaultHeight;
    st.heightGiven = true;
    st.spacing = Number(m.querySelector('#m-spacing').value) || kindCfg(st.kind).spacing;
    const padEl = m.querySelector('#m-pad');
    if (padEl) st.pad = Math.max(0, Math.min(20, Number(padEl.value) || 0));
    renderDrawing();
  };
  ['#m-height', '#m-spacing'].forEach((sel) => m.querySelector(sel).addEventListener('input', syncNumbers));

  m.querySelector('#m-kind').addEventListener('change', (e) => {
    st.kind = e.target.value;
    const cfg = kindCfg(st.kind);
    m.querySelector('#m-height-label').textContent = cfg.hLabel;
    m.querySelector('#m-spacing-label').textContent = cfg.sLabel;
    m.querySelector('#m-height').value = cfg.defaultHeight;
    m.querySelector('#m-spacing').value = cfg.spacing;
    const padField = m.querySelector('#m-pad-field');
    if (padField) padField.style.display = cfg.hasPad ? '' : 'none';
    const padIn = m.querySelector('#m-pad');
    if (padIn) padIn.value = cfg.pad || 0;
    m.querySelector('#m-dir-field').classList.toggle('hidden', !cfg.area);
    st.height = cfg.defaultHeight; st.spacing = cfg.spacing; st.pad = cfg.pad || 0;
    renderDrawing();
  });
  m.querySelector('#m-dir').addEventListener('change', (e) => { st.boardDir = e.target.value; renderDrawing(); });
  m.querySelector('#m-title').addEventListener('input', (e) => { st.title = e.target.value; renderDrawing(); });

  m.querySelector('#export-svg').addEventListener('click', () => {
    try {
      const svg = buildSheetSvg(st);
      const blob = new Blob([svg], { type: 'image/svg+xml' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (st.title || m.querySelector('#m-title').value || 'izmera').replace(/[^\w\-čšžČŠŽ ]+/g, '').trim().replace(/\s+/g, '-') + '.svg';
      document.body.appendChild(a); a.click(); a.remove();
      toast('Meritveni list izvožen v SVG.');
    } catch (e) { toast('Izvoz ni mogoč v tem predogledu — uporabite Natisni.', 'err'); }
  });
  // US-6: CSV mer — stolpci vir, toleranca (mm), razred
  m.querySelector('#export-csv').addEventListener('click', () => {
    try {
      const cmOfSeg = (s) => cmOf(s, st.scale, st);
      const csv = typeof MQ !== 'undefined'
        ? MQ.segmentsCsv(st, cmOfSeg)
        : 'oznaka,dolzina_cm,vir,toleranca_mm,razred,opomba';
      const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (st.title || 'izmera').replace(/[^\w\-čšžČŠŽ ]+/g, '').trim().replace(/\s+/g, '-') + '-mere.csv';
      document.body.appendChild(a); a.click(); a.remove();
      toast('CSV mer izvožen (vir, toleranca, razred).');
    } catch (e) { toast('CSV izvoz ni mogoč v tem predogledu.', 'err'); }
  });
  m.querySelector('#print-svg').addEventListener('click', () => {
    const svg = buildSheetSvg(st);
    const w = window.open('', '_blank');
    if (!w) return toast('Brskalnik je preprečil odpiranje okna.', 'err');
    // Dokument sestavimo prek DOM-a, brez gnezdenih oznak v besedilu kode.
    const doc = w.document;
    doc.title = m.querySelector('#m-title').value || 'Izmera';
    doc.documentElement.lang = 'sl';
    const stEl = doc.createElement('style');
    stEl.textContent = 'body{margin:0;font-family:Inter,system-ui,sans-serif}' +
      'svg{width:100%;height:auto}@page{size:A4 landscape;margin:6mm}';
    doc.head.appendChild(stEl);
    const holder = doc.createElement('div');
    holder.innerHTML = svg;
    doc.body.appendChild(holder);
    w.focus(); setTimeout(() => w.print(), 350);
  });

  m.querySelector('#to-workshop').addEventListener('click', () => {
    const geo = measureGeo(st);
    if (!geo) return toast('Najprej obrišite obris ali označite mere — brez mer ni risbe za delavnico.', 'err');
    // US-1 (C2–C4): ključna mera razreda C ne gre v razrez brez utemeljene izjeme
    if (typeof MQ !== 'undefined') {
      const q = MQ.qualitySummary(st.segments.filter((s) => !s.ref), (s) => cmOf(s, st.scale, st));
      const exc = (m.querySelector('#measure-exc')?.value || '').trim();
      if (q.worst === 'C' && exc.length < 5) {
        const names = q.rows.filter((r) => r.cls === 'C').map((r) => r.seg.label || 'mera').join(', ');
        return toast(`Groba foto mera (C): ${names} — preveri z metrom ali laserjem, ali vpiši utemeljitev izjeme (vsaj 5 znakov) pod Opombami.`, 'err');
      }
    }
    const run = st.kind === 'ograja' ? fenceRun(st, geo) : null;
    // v3.55: za teraso/napušč/fasado/pregradno je dolžina ŠIRINA orisa, globina
    // pa višina orisa (prej se je vzela najdaljša stranica, kar je pri L-obrisu
    // dalo napačno dolžino, globina pa je ostala prazna)
    const L = Math.round(run ? run.L : (geo.widthCmBbox || geo.widthCm || geo.maxSideCm));
    const H = st.kind === 'ograja'
      ? Math.round(Number(st.height) || 0)
      : Math.round(geo.depthCmBbox || geo.heightCm || Number(st.height) || 0);
    if (!L) return toast('Najprej obrišite obris ali označite mere — brez mer ni risbe za delavnico.', 'err');
    // odseki: pri lomljeni ograji jih prenesemo naprej, da delavnica dobi A/B/C
    const segs = run && run.basis === 'obseg' && geo.sidesInfo && geo.sidesInfo.length > 1
      ? geo.sidesInfo.map((x) => ({ label: x.label, length_cm: Math.round(x.cm) }))
      : [];
    const payload = {
      measurement_id: sheet?.id || null,
      project_id: m.querySelector('#m-project').value || '',
      title: m.querySelector('#m-title').value || st.title || 'Izmera',
      system: st.kind,
      length_cm: L,
      height_cm: H,
      // v3.60: pri izmerjenih poljih (veriga) gre v delavnico izmerjen razmik,
      // sicer bi risba imela 16 stebrov, meritev in ponudba pa 17
      post_spacing: Math.round(Number((geo && geo.chainSpacing) || st.spacing) || 0),
      segments: segs,
      accuracy_pct: (() => { const cs = checkStat(st); return cs && cs.ok ? cs.devPct : (Number(sheet?.accuracy_pct) || 0); })(),
      // v3.62: terasa/napušč — Delavnica dobi izmerjen oris (L/U) in površino,
      // da reže nosilce po tlorisu in ne po očrtanem pravokotniku
      area_m2: (['terasa', 'napusc'].includes(st.kind) && geo.areaM2) ? Math.round(geo.areaM2 * 100) / 100 : null,
      outline: (['terasa', 'napusc'].includes(st.kind) && geo.cm && geo.cm.length >= 3)
        ? geo.cm.map((q) => ({ x: Math.round(q.x), y: Math.round(q.y) }))
        : [],
      // v3.66: nagib napušča gre z izmere v načrt in Delavnico
      pad_pct: kindCfg(st.kind).hasPad ? (Math.round((Number(st.pad) || 0) * 100) / 100) : null,
    };
    closeModal();
    openWorkshopEditor(null, payload);
  });

  m.querySelector('#to-quote').addEventListener('click', async () => {
    const geo = measureGeo(st);
    if (!geo) return toast('Najprej obrišite obris ali označite referenco in meritve.', 'err');
    const rows = sheetQuantities(st, geo);
    if (!rows.length) return toast('Ni količin za ponudbo.', 'err');
    try {
      const projectId = m.querySelector('#m-project').value;
      const proj = (S.data.projects || []).find((p) => p.id === Number(projectId));
      // številka ponudbe mora upoštevati tudi ponudbe, ki še niso naložene v spomin
      if (!S.data.quotes) { try { await loadResource('quotes', true); } catch (e) { /* brez veze */ } }
      const created = await api('/quotes', {
        method: 'POST',
        body: {
          number: nextNumber('quotes', 'PON'),
          project_id: projectId || null,
          client_id: proj?.client_id || null,
          status: 'osnutek',
          notes: `Izdelano iz meritvenega lista »${m.querySelector('#m-title').value || st.title}« (${kindCfg(st.kind).label.toLowerCase()}). Mere preveriti na terenu.`,
          items: rows.map((r) => ({ desc: r.desc, qty: r.qty, unit: r.unit, price: r.price })),
        },
      });
      S.data.quotes = null;
      toast(`Ponudba ${created.number} je ustvarjena.`);
      closeModal();
      location.hash = '#/quotes';
    } catch (e) { toast(e.message, 'err'); }
  });

  m.querySelector('#save-measure').addEventListener('click', async () => {
    const title = m.querySelector('#m-title').value.trim();
    if (!title) return toast('Vnesite naziv izmere.', 'err');
    const payload = {
      title,
      project_id: m.querySelector('#m-project').value || '',
      image: st.image,
      scale: st.scale,
      segments: st.segments.filter((s) => !s.ref),
      kind: st.kind,
      outline: st.outline,
      board_dir: st.boardDir,
      height_cm: st.height,
      post_spacing: st.spacing,
      // v3.59: ob merjenju shranimo še dimenzije fotografije in sličico, da se
      // čez fotografijo narišejo tudi na listih iz paketa (stolpec persp je JSON)
      // (sličice ne shranjujemo — v vrstici je že cela fotografija; 40 kB na
      // vsako izmero bi podvojilo seznam izmer)
      persp: (() => {
        const meta = { imgW: st.imgW || 0, imgH: st.imgH || 0 };
        if (!st.persp && !meta.imgW) return null;
        return Object.assign({}, st.persp || {}, meta);
      })(),
      // v3.56: dolžina se je shranjevala kot 0 (razen pri zajemu s terena); brez
      // nje je bil list pri izmerah brez orisa prazen
      length_cm: (() => {
        const g2 = measureGeo(st);
        const r2 = st.kind === 'ograja' && g2 ? fenceRun(st, g2) : null;
        return Math.round(r2 ? r2.L : (g2 ? (g2.widthCmBbox || g2.maxSideCm || 0) : (Number(st.lengthCm) || 0))) || 0;
      })(),
      length_basis: st.lengthBasis,
      accuracy_pct: (() => { const cs = checkStat(st); return cs && cs.ok ? cs.devPct : 0; })(),
      checked_at: (() => { const cs = checkStat(st); return cs && cs.ok ? todayStamp() : ''; })(),
      notes: m.querySelector('#m-notes').value,
      // Iteracija 1 (US-1/2/3/6): kakovost mer kot en strojno berljiv zapis
      measure_meta: JSON.stringify((() => {
        const cmOfSeg = (s) => cmOf(s, st.scale, st);
        const q = typeof MQ !== 'undefined' ? MQ.qualitySummary(st.segments.filter((s) => !s.ref), cmOfSeg) : null;
        const gaps = st.segments.filter((s) => !s.ref && s.chain).map(cmOfSeg).filter((v) => v > 0);
        const g2 = measureGeo(st);
        return {
          exception: (m.querySelector('#measure-exc')?.value || '').trim(),
          bySource: q ? q.bySource : {},
          byClass: q ? q.byClass : {},
          chain: (typeof MQ !== 'undefined' && gaps.length >= 2)
            ? MQ.chainCheck(gaps, g2 ? (g2.maxSideCm || g2.perimCm || 0) : 0, Number(st.spacing) || 145) : null,
          diag: g2 && g2.diag ? g2.diag : null,
        };
      })()),
    };
    const btn = m.querySelector('#save-measure');
    btn.disabled = true; btn.textContent = 'Shranjujem …';
    try {
      if (isEdit) {
        const updated = await api(`/measurements/${sheet.id}`, { method: 'PUT', body: payload });
        const i = (S.data.measurements || []).findIndex((x) => x.id === sheet.id);
        if (i >= 0) S.data.measurements[i] = { ...S.data.measurements[i], ...updated };
        toast('Izmera je posodobljena.');
      } else {
        const key = st.client_key || (st.client_key = (typeof OQR !== 'undefined' ? OQR.clientKey('izmera') : 'izmera-' + Date.now()));
        const created = await api('/measurements', { method: 'POST', body: payload, clientKey: key, offlineLabel: 'Izmera s terena' });
        // brez signala: izmera čaka v telefonu (B08), ne zapiramo obrazca
        if (created && created.queued) {
          toast('Ni signala — izmera je shranjena v telefonu in se pošlje ob povezavi.', 'ok');
          btn.disabled = false; btn.textContent = isEdit ? 'Shrani spremembe' : 'Shrani izmero';
          return;
        }
        st.client_key = '';
        S.data.measurements = null;
        toast('Izmera je shranjena.');
      }
      closeModal();
      if (currentRoute() === 'measure') renderMeasure();
      else location.hash = '#/measure';
    } catch (e) {
      toast(e.message, 'err');
      btn.disabled = false; btn.textContent = isEdit ? 'Shrani spremembe' : 'Shrani izmero';
    }
  });

  // začetno stanje
  m.querySelector('#m-dir-field').classList.toggle('hidden', !kindCfg(st.kind).area);
  setMode(st.image ? (st.outline.length ? 'measure' : 'ref') : 'ref');
  m.querySelector('#ref-cm').value = st.refCm;
  if (st.persp) {
    m.querySelector('#persp-w').value = Math.round(st.persp.wCm);
    m.querySelector('#persp-h').value = Math.round(st.persp.hCm);
  }
  if (st.image) loadImage(st.image);
  else {
    m.querySelector('#mode-hint').innerHTML = `${icon('pin', 13)} Najprej naložite fotografijo.`;
    renderOutlineInfo(); renderSegments(); renderDrawing(); updateScaleInfo();
  }
  setTimeout(resizeCanvas, 60);
  const onResize = () => {
    if (!document.body.contains(canvas)) { window.removeEventListener('resize', onResize); return; }
    resizeCanvas();
  };
  window.addEventListener('resize', onResize);
}

// ── geometrija iz orisa ─────────────────────────────────────────────────────
function measureGeo(st) {
  const scale = Number(st.scale) || 0;
  const rawPts = (st.outline || []).filter((p) => p && isFinite(p.x) && isFinite(p.y));

  const pl = planeOf(st);
  // v3.56: če se zadnja točka vrne na prvo (uporabnik klikne nazaj na začetek),
  // je oris imel stranico dolžine 0 — iz nje je nastal fantomski steber in kot 180°
  const dedupe = (arr) => {
    const out = [];
    arr.forEach((p) => {
      const last = out[out.length - 1];
      if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 1) out.push(p);
    });
    if (out.length > 2) {
      const a = out[0], z = out[out.length - 1];
      if (Math.hypot(a.x - z.x, a.y - z.y) <= 1) out.pop();
    }
    return out;
  };
  const pts = dedupe(rawPts);
  if (pts.length >= 3 && (pl || scale)) {
    const cm = pl ? pts.map((p) => applyH(pl.H, p)).filter(Boolean) : pts.map((p) => ({ x: p.x / scale, y: p.y / scale }));
    let area = 0;
    for (let i = 0; i < cm.length; i++) {
      const a = cm[i], b = cm[(i + 1) % cm.length];
      area += a.x * b.y - b.x * a.y;
    }
    area = Math.abs(area) / 2;
    const sides = [];
    for (let i = 0; i < cm.length; i++) {
      const a = cm[i], b = cm[(i + 1) % cm.length];
      sides.push(Math.hypot(b.x - a.x, b.y - a.y));
    }
    const xs = cm.map((p) => p.x), ys = cm.map((p) => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const perimCm = sides.reduce((s, v) => s + v, 0);
    // v3.13: odseki A, B, C … — vsaka stranica orisa dobi oznako in dolžino
    // v3.55: kot je NOTRANJI kot pri oglišču, kjer se stranica konča (za risbo
    // in izpis). Prej je bila to smer stranice (0°/90°/180°/270°), zato je
    // pravokotnik kazal 180° in 0° namesto 90°.
    const LBL = 'ABCDEFGHIJKL';
    let signed = 0;
    for (let i = 0; i < cm.length; i++) {
      const a = cm[i]; const b = cm[(i + 1) % cm.length];
      signed += a.x * b.y - b.x * a.y;
    }
    const ccw = signed > 0;   // v koordinatah slike je y obrnjen
    const angles = cm.map((_, i) => {
      const prev = cm[(i - 1 + cm.length) % cm.length];
      const cur = cm[i];
      const next = cm[(i + 1) % cm.length];
      const u = { x: cur.x - prev.x, y: cur.y - prev.y };
      const v = { x: next.x - cur.x, y: next.y - cur.y };
      const cross = u.x * v.y - u.y * v.x;
      const dot = u.x * v.x + u.y * v.y;
      let turn = Math.atan2(cross, dot) * 180 / Math.PI;   // zavoj med stranicama
      if (!ccw) turn = -turn;
      let inner = 180 - turn;
      if (inner <= 0) inner += 360;
      if (inner > 360) inner -= 360;
      return Math.round(inner * 10) / 10;
    });
    const sidesInfo = sides.map((v, i) => ({
      label: LBL[i] || `S${i + 1}`,
      cm: Math.round(v * 10) / 10,
      // notranji kot pri koncu te stranice
      angle: angles[i],
    }));
    const diag = (typeof MQ !== 'undefined') ? MQ.diagonalCheck(cm) : null;
    return {
      cm, sides, sidesInfo, areaCm2: area, areaM2: area / 10000,
      widthCm: maxX - minX, heightCm: maxY - minY,
      minX, minY, maxX, maxY, perimCm,
      maxSideCm: Math.max(...sides),
      widthCmBbox: maxX - minX, depthCmBbox: maxY - minY,
      diag,
      source: 'outline',
    };
  }

  // v3.56: ograja, izmerjena po odsekih (A + B + C na terenu, brez orisa).
  // Prej je rezerva sestavila pravokotnik najdaljša × višina in iz 13 m naredila
  // 20 m (višino je štela dvakrat) ter 10 stebrov namesto 13.
  // v3.58: kontrolna mera (role »check«) NI del ograje — prej je 18 m ograjo s
  // 5 m kontrolno mero spremenila v 43,2 m in 38 stebrov (navpični odseki pa
  // so izločili pogled od strani). Prav tako se izločijo odseki, ki so samo
  // referenca (s.ref).
  const realSeg = (st.segments || []).filter((s) => !s.ref && s.role !== 'check');
  if (st.kind === 'ograja' && realSeg.length) {
    const H0 = Number(st.height) || 0;
    const LBL2 = 'ABCDEFGHIJKL';
    const near = (a, b) => Math.abs(a - b) <= Math.max(3, Math.max(a, b) * 0.05);
    const items = realSeg.map((x, i) => {
      const cm = Math.round(cmOf(x, scale, st) * 10) / 10;
      const dx = Math.abs((Number(x.x2) || 0) - (Number(x.x1) || 0));
      const dy = Math.abs((Number(x.y2) || 0) - (Number(x.y1) || 0));
      return {
        cm, label: x.label || LBL2[i] || `S${i + 1}`, vertical: dy > dx, chain: !!x.chain,
        a: Math.min(Number(x.x1) || 0, Number(x.x2) || 0),
        b: Math.max(Number(x.x1) || 0, Number(x.x2) || 0),
        y: Math.min(Number(x.y1) || 0, Number(x.y2) || 0),
        idx: i,
      };
    }).filter((x) => x.cm > 0);
    if (items.length) {
      // v3.59: VERIGA POLJ — monter v načinu »Veriga« klika po vrsti od prvega do
      // zadnjega stebra, zato je vsak odsek eno polje (razmik med stebri). Prej so
      // se ta polja obravnavala kot dolžine, stebri pa so se računali iz vpisanega
      // razmika: 16 polj po 112,5 cm (18 m) je dalo 16 stebrov namesto 17, pri
      // višini 110 cm pa so se polja skoraj ujela z višino in izpadla iz dolžine.
      const chainItems = items.filter((x) => x.chain);
      if (chainItems.length >= 3 && chainItems.length === items.length) {
        const gaps = chainItems.map((x) => x.cm);
        const Lc = Math.round(gaps.reduce((a, b) => a + b, 0) * 10) / 10;
        return {
          cm: [], sides: gaps,
          sidesInfo: chainItems.map((x) => ({ label: x.label, cm: x.cm, angle: null })),
          areaCm2: 0, areaM2: 0,
          widthCm: Lc, heightCm: H0, widthCmBbox: Lc, depthCmBbox: H0,
          // najdaljša »stranica« pri verigi polj je celotna dolžina (polje je razmik,
          // ne stranica) — prej je list pisal »najdaljša stranica 1,13 m«
          maxSideCm: Lc, perimCm: Lc,
          minX: 0, minY: 0, maxX: Lc, maxY: H0,
          frameElevation: true, source: 'segments',
          chainPosts: gaps.length + 1,                 // polja + 1 = stebri
          chainSpacing: Math.round((Lc / gaps.length) * 10) / 10,
        };
      }
      // 1) višina: po vpisani višini, sicer po navpičnih odsekih, ki so med sabo
      //    enaki (v3.58: prej se je pogled od strani prepoznal samo, kadar je bila
      //    višina vpisana in se je ujemala — brez višine je 18 m ograja postala
      //    38,2 m in 33 stebrov). Navpični odsek je višina le, če je res kratek;
      //    4 m dolg odsek, ki gre »nazaj«, je del ograje (A 6 + B 4 + C 3 = 13 m).
      const verts = items.filter((x) => x.vertical);
      const vertsEqual = verts.length > 0 && verts.every((x) => near(x.cm, verts[0].cm));
      const maxHoriz = items.filter((x) => !x.vertical).reduce((a, x) => Math.max(a, x.cm), 0);
      let tall = H0 > 0 ? items.filter((x) => near(x.cm, H0)) : [];
      if (!tall.length && vertsEqual) {
        const v = verts[0].cm;
        if (H0 > 0 ? v <= H0 * 1.5 : (!maxHoriz || v <= maxHoriz * 0.5)) tall = verts;
      }
      const runs = items.filter((x) => tall.indexOf(x) < 0);
      // 2) ista linija, izmerjena dvakrat (zgoraj in spodaj), se šteje enkrat:
      //    vzporedna odseka z istim položajem (ali za višino zamaknjena) z
      //    več kot polovičnim prekrivanjem sta ena linija — vzame se daljša meritev
      const Hmerge = tall.length ? tall[0].cm : H0;
      const tolY = Math.max(5, (Hmerge || 0) * 0.15);
      const clusters = [];
      runs.slice().sort((x, y) => x.a - y.a).forEach((x) => {
        const hit = clusters.find((c) => {
          if (c.vertical !== x.vertical) return false;
          const overlap = Math.min(c.b, x.b) - Math.max(c.a, x.a);
          if (overlap <= 0.5 * Math.min(c.b - c.a, x.b - x.a)) return false;
          const dy = Math.abs((c.y || 0) - (x.y || 0));
          return dy <= tolY || (Hmerge > 0 && Math.abs(dy - Hmerge) <= tolY);
        });
        if (hit) {
          hit.b = Math.max(hit.b, x.b);
          if (x.cm > hit.cm) { hit.cm = x.cm; hit.label = x.label; }
        } else clusters.push({ ...x });
      });
      const frame = tall.length > 0 && runs.length > 0;
      // vrstni red ostane tak, kot so odseki izmerjeni (A, B, C …) — prej ga je
      // združevanje podvojenih linij premetalo po položaju na fotografiji
      // varovalka: če so vsi odseki prepoznani kot višina (npr. 16 polj po 112 cm
      // pri višini 110 cm), ne sme ostati prazen seznam — sicer so količine
      // postale -Infinity m
      const picked = clusters.length ? clusters : (runs.length ? runs : items);
      const runItems = picked.slice().sort((p, q) => p.idx - q.idx);
      const L = Math.round(runItems.reduce((a, x) => a + x.cm, 0) * 10) / 10;
      const Hcm = tall.length ? tall[0].cm : H0;
      const w = Math.max(...runItems.map((x) => x.cm));
      return {
        cm: [], sides: runItems.map((x) => x.cm),
        sidesInfo: runItems.map((x) => ({ label: x.label, cm: x.cm, angle: null })),
        areaCm2: 0, areaM2: 0,
        widthCm: w, heightCm: Hcm || H0, widthCmBbox: w, depthCmBbox: Hcm || H0,
        maxSideCm: w, perimCm: L,
        minX: 0, minY: 0, maxX: w, maxY: Hcm || H0,
        frameElevation: frame, source: 'segments',
      };
    }
  }

  // rezerva: meritve (najdaljša vodoravna in navpična)
  const real = (st.segments || []).filter((s) => !s.ref && s.role !== 'check');
  const horiz = real.filter((s) => Math.abs(s.x2 - s.x1) >= Math.abs(s.y2 - s.y1));
  const vert = real.filter((s) => Math.abs(s.y2 - s.y1) > Math.abs(s.x2 - s.x1));
  // v3.56: izmere, shranjene samo z dolžino in višino (zajem s terena brez
  // fotografije) — prej je bil list prazen, ker ni bilo ne orisa ne odsekov
  const Lm0 = Number(st.lengthCm) || 0;
  const Hm0 = Number(st.height) || 0;
  if (!horiz.length && Lm0 > 0 && Hm0 > 0) {
    return {
      cm: [{ x: 0, y: 0 }, { x: Lm0, y: 0 }, { x: Lm0, y: Hm0 }, { x: 0, y: Hm0 }],
      sides: [Lm0, Hm0, Lm0, Hm0],
      sidesInfo: [
        { label: 'A', cm: Lm0, angle: 90 }, { label: 'B', cm: Hm0, angle: 90 },
        { label: 'C', cm: Lm0, angle: 90 }, { label: 'D', cm: Hm0, angle: 90 },
      ],
      areaCm2: Lm0 * Hm0, areaM2: (Lm0 * Hm0) / 10000,
      widthCm: Lm0, heightCm: Hm0, widthCmBbox: Lm0, depthCmBbox: Hm0,
      maxSideCm: Math.max(Lm0, Hm0), perimCm: 2 * (Lm0 + Hm0),
      minX: 0, minY: 0, maxX: Lm0, maxY: Hm0,
      source: 'dims',
    };
  }
  if (!horiz.length || (!scale && !pl)) return null;
  const L = Math.max(...horiz.map((s) => cmOf(s, scale, st)));
  const D = vert.length ? Math.max(...vert.map((s) => cmOf(s, scale, st))) : Number(st.height) || 0;
  return {
    cm: [], sides: [], areaCm2: L * D, areaM2: (L * D) / 10000,
    widthCm: L, heightCm: D, maxSideCm: L, perimCm: 2 * (L + D),
    sidesInfo: [{ label: 'A', cm: Math.round(L * 10) / 10 }, { label: 'B', cm: Math.round(D * 10) / 10 }],
    minX: 0, minY: 0, maxX: L, maxY: D, source: 'segments',
  };
}

// ─── v3.13: pomožno — datum zapisa kontrole
function todayStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ─── v3.13: osnova dolžine (obseg ali najdaljša stranica) ───────────────────
// Ograja je lahko ravna (najdaljša stranica) ali lomljena/L/U (obseg odsekov A+B+C).
// v3.55: privzetek NI več »vedno obseg« — če oris izgleda kot pogled od strani,
// se šteje dolžina (glej looksLikeElevation). Izrecna izbira uporabnika ima
// prednost pred samodejno presojo.
// Ali je oris POGLED OD STRANI (dolžina × višina), ne tloris?
// Znak: dve stranici se ujemata z vneseno višino (± 5 % ali ± 3 cm), drugi dve
// sta vsaj dvakrat daljši. Takrat obseg šteje višino dvakrat in bi podvojil
// dolžino ograje (18 m → 38,2 m), zato je osnova najdaljša stranica.
function looksLikeElevation(st, geo) {
  const H = Number(st && st.height) || 0;
  const sides = ((geo && geo.sidesInfo) || []).map((x) => Number(x.cm) || 0).filter((v) => v > 0);
  if (!H || sides.length !== 4) return false;
  const tall = sides.filter((v) => Math.abs(v - H) <= Math.max(3, H * 0.05));
  const long = sides.filter((v) => v >= H * 2);
  if (tall.length !== 2) return false;
  if (long.length === 2) return true;
  // v3.56: ozek panel (npr. 0,5 × 1,1 m) — dve stranici sta višina, drugi dve
  // sta enaki in precej krajši; brez tega je 0,5 m ograja dobila 4 stebre
  const rest = sides.filter((v) => Math.abs(v - H) > Math.max(3, H * 0.05));
  return rest.length === 2 && Math.abs(rest[0] - rest[1]) < 0.5 && rest[0] * 2 <= H;
}
// v3.56: vrstica iz baze ima height_cm / post_spacing / length_cm, measureGeo pa
// bere height / spacing — zato je seznam izmer računal drugače kot urejevalnik
// (kazal je 10,18 m in 38,2 m tam, kjer je urejevalnik pravil 4,08 m in 18 m).
function sheetState(sheet) {
  const k = (sheet && sheet.kind) || 'ograja';
  const cfg = MEASURE_KINDS[k] || MEASURE_KINDS.ograja;
  return {
    id: sheet && sheet.id,
    title: (sheet && sheet.title) || '',
    notes: (sheet && sheet.notes) || '',
    kind: k,
    scale: Number(sheet && sheet.scale) || 0,
    segments: ((sheet && sheet.segments) || []).map((x) => ({ ...x })),
    outline: ((sheet && sheet.outline) || []).map((x) => ({ ...x })),
    height: Number(sheet && sheet.height_cm) || cfg.defaultHeight,
    // v3.58: ali je višina res vpisana (0 = privzeta vrednost vrste) — list naj
    // pri pogledu od strani raje uporabi izmerjeno višino odsekov
    heightGiven: Number(sheet && sheet.height_cm) > 0,
    spacing: Number(sheet && sheet.post_spacing) || cfg.spacing,
    // v3.66: nagib iz shranjene izmere (prazno = privzetek vrste)
    pad: (sheet && sheet.pad_pct !== null && sheet.pad_pct !== undefined && sheet.pad_pct !== '')
      ? Number(sheet.pad_pct) : (cfg.pad || 0),
    lengthCm: Number(sheet && sheet.length_cm) || 0,
    // v3.59: fotografija, sličica in dimenzije slike — brez tega je paket za teren
    // (ki liste gradi iz vrstic baze) kazal »brez fotografije« in ni narisal meritev
    image: (sheet && sheet.image) || '',
    thumb: (sheet && sheet.thumb) || (sheet && sheet.persp && sheet.persp.thumb) || '',
    imgW: Number(sheet && sheet.imgW) || Number(sheet && sheet.persp && sheet.persp.imgW) || 0,
    imgH: Number(sheet && sheet.imgH) || Number(sheet && sheet.persp && sheet.persp.imgH) || 0,
    persp: sheet && sheet.persp && (Array.isArray(sheet.persp.quad) || sheet.persp.imgW) ? sheet.persp : null,
    boardDir: (sheet && sheet.board_dir) || 'vzdolz',
    lengthBasis: sheet && sheet.length_basis === 'najdaljsa' ? 'najdaljsa'
      : (sheet && sheet.length_basis === 'obseg' ? 'obseg' : ''),
  };
}
// v3.56: ena pot za vse porabnike (seznam, izbira v Delavnici, terenski paket):
// vrstica iz baze -> stanje -> geometrija + popravek stare shranjene osnove
function measureContext(sheet) {
  const st = sheetState(sheet);
  const geo = measureGeo(st);
  if (st.lengthBasis === 'obseg' && geo && looksLikeElevation(st, geo)) {
    st.lengthBasis = '';      // stara izmera: obseg je bil podvojen
    st.legacyFix = true;
  }
  return { st, geo };
}
// v3.56: kartica v seznamu mora kazati isto osnovo kot urejevalnik — stare
// izmere imajo shranjeno »obseg«, čeprav je oris pogled od strani
function sheetBasis(st, geo) {
  if (st && st.lengthBasis === 'obseg' && geo && looksLikeElevation(st, geo)) return 'najdaljsa';
  return measureBasis(st, geo);
}
function measureBasis(st, geo) {
  if (st && st.lengthBasis === 'najdaljsa') return 'najdaljsa';
  if (st && st.lengthBasis === 'obseg') return 'obseg';
  // odseki s fotografije: 18 m + 1,1 m + 18 m + 1,1 m (v3.56)
  if (geo && geo.frameElevation) return 'najdaljsa';
  // ni izbire uporabnika: odloči oblika orisa
  return geo && looksLikeElevation(st, geo) ? 'najdaljsa' : 'obseg';
}
// v3.56: dolžina pri pogledu od strani = najdaljša VODORAVNA stranica (višina
// se ne šteje). Uporabljata jo količine in merilni list, da se ne razideta.
function elevLenCm(st, geo) {
  // v3.58: odseki s terena — dolžina je vsota izmerjenih linij (measureGeo jih je
  // že očistil višin, kontrolne mere in podvojenih linij)
  if (geo && geo.source === 'segments' && geo.frameElevation) return Number(geo.perimCm) || 0;
  const H = Number(st && st.height) || 0;
  const tol = Math.max(3, H * 0.05);
  const horiz = ((geo && geo.sidesInfo) || [])
    .map((x) => Number(x.cm) || 0)
    .filter((v) => v > 0 && (H <= 0 || Math.abs(v - H) > tol));
  if (horiz.length) return Math.max(...horiz);
  return (geo && (geo.maxSideCm || geo.widthCm)) || 0;
}
// v3.58: višina za list in količine — če uporabnik višine ni vpisal, se vzame
// izmerjena višina pogleda od strani (prej je list pisal privzetih 100 cm,
// čeprav so odseki kazali 110 cm)
function elevHeightCm(st, geo) {
  const stated = Number(st && st.height) || 0;
  const elev = !!(geo && (geo.frameElevation || looksLikeElevation(st, geo)));
  const measured = elev ? (Number(geo.heightCm) || 0) : 0;
  if (st && st.heightGiven === false && measured) return measured;
  return stated || Math.round(Number(geo && geo.heightCm) || 0) || 0;
}
function fenceRun(st, geo) {
  if (!geo) return { basis: 'obseg', L: 0, sides: [], posts: 0 };
  const basis = measureBasis(st, geo);
  const sides = (geo.sidesInfo || []).filter((x) => Number(x.cm) > 0);
  // v3.56: pri pogledu od strani je dolžina vodoravna stranica — prej je ozek
  // panel 0,5 × 1,1 m dobil »dolžino« 1,1 m (višino) namesto 0,5 m
  const elev = looksLikeElevation(st, geo) || (geo && geo.frameElevation);
  const L = basis === 'obseg' && geo.perimCm ? geo.perimCm : (elev ? elevLenCm(st, geo) : (geo.maxSideCm || geo.widthCm || 0));
  const spacing = Number(geo && geo.chainSpacing) || Math.max(40, Number(st.spacing) || 120);
  const closed = geo.source === 'outline';   // obris je sklenjen (tloris okoli objekta)
  // stebri: po odsekih. Pri sklenjenem orisu je vogal skupen dvema stranicama in
  // se ne šteje dvakrat, zato NI dodatnega +1 (prej je ograja okoli 18 × 10 m
  // dobila 49 stebrov namesto 48).
  const posts = Number(geo && geo.chainPosts) || (basis === 'obseg' && sides.length > 1
    ? sides.reduce((a, x) => a + Math.max(1, Math.ceil(x.cm / spacing)), 0) + (closed ? 0 : 1)
    : Math.max(2, Math.ceil(L / spacing) + 1));
  return { basis, L, sides, posts, spacing, elevation: elev };
}
// v3.55: koti so bili izračunani, a se niso nikjer videli. Na merilnem listu
// so v vrstici »Obseg« (npr. 56,00 m · koti 90·90·90·90°), v urejevalniku pa
// pri vsaki stranici — mizar jih rabi pri lomljeni ograji.
function anglesShort(geo) {
  const a = ((geo && geo.sidesInfo) || []).map((x) => x.angle).filter((v) => v != null);
  return a.length >= 3 ? ` · koti ${a.map((v) => String(v).replace('.', ',')).join(' · ')}°` : '';
}
function sidesText(sides) {
  return (sides || []).map((x) => `${x.label} ${num(x.cm / 100)} m`).join(' + ');
}

// ─── v3.13: kontrolna mera — odstopanje fotografije od mere s terena ────────
function checkSegment(st) {
  return (st.segments || []).find((s) => s.role === 'check' && !s.ref) || null;
}
function photoCmOfSeg(st, seg) {
  if (!seg) return 0;
  if (st.persp) return cmBetween(st, { x: seg.x1, y: seg.y1 }, { x: seg.x2, y: seg.y2 });
  return st.scale ? fotoCmOf(seg, st.scale) : 0;
}
function checkStat(st) {
  const seg = checkSegment(st);
  if (!seg) return null;
  const foto = photoCmOfSeg(st, seg);
  const teren = Number(seg.cm) || 0;
  if (!foto || !teren) return { teren, foto, devCm: 0, devPct: 0, ok: false, incomplete: true, label: seg.label };
  const devCm = Math.abs(foto - teren);
  const devPct = Math.round((devCm / teren) * 1000) / 10;
  return {
    teren: Math.round(teren * 10) / 10, foto: Math.round(foto * 10) / 10, devCm: Math.round(devCm * 10) / 10, devPct,
    ok: true, label: seg.label, level: devPct <= 1.5 ? 'ok' : devPct <= 3 ? 'warn' : 'bad',
  };
}
function accuracyBadge(pct, checkedAt) {
  const v = Number(pct) || 0;
  if (!v || !checkedAt) return '<span class="acc-badge acc-none">nepreverjeno</span>';
  const cls = v <= 1.5 ? 'acc-ok' : v <= 3 ? 'acc-warn' : 'acc-bad';
  return `<span class="acc-badge ${cls}">preverjeno ±${String(v).replace('.', ',')} %</span>`;
}

// ── količine (kosovnica) ──────────────────────────────────────────────────────
// v3.55: količine, ki jih pozna tudi Delavnica (nosilci pri terasi in napušču),
// se berejo iz ISTEGA modela (`wsCompute`) — ne po svoji formuli. Prej je meritev
// računala nosilce po globini (9 × 4 m = 36 m), model pa prečno po dolžini
// (11 × 3 m = 33 m), zato se list in kosovnica nista ujemala.
function measureModel(st, g) {
  if (typeof wsCompute !== 'function' || !g) return null;
  const L = Math.round(Number(g.widthCmBbox) || Number(g.maxSideCm) || 0);
  const D = Math.round(Number(g.depthCmBbox) || Number(g.heightCm) || Number(st.height) || 0);
  if (!L || !D) return null;
  const vertical = st.boardDir === 'pokoncno' || st.kind === 'fasada' || st.kind === 'pregradna';
  try {
    return wsCompute({
      system: st.kind,
      length_cm: L,
      height_cm: D,
      // v3.60: pri izmerjenih poljih (veriga) je razmik izmerjen — model (3D v
      // Delavnici, terenski paket) mora imeti isto število stebrov kot količine:
      // 18 m / 120 cm je dalo 16 stebrov, izmerjenih 112,5 cm pa 17
      post_spacing: Math.max(20, Number((g && g.chainSpacing) || st.spacing) || 40),
      post_size: st.kind === 'ograja' ? 68 : 40,
      board_w: 140,
      board_gap: st.kind === 'terasa' || st.kind === 'napusc' ? 5 : 6,
      board_dir: vertical ? 'pokoncno' : 'vzdolz',
      // v3.62: model dobi izmerjen oris (L/U) — brez njega bi 3D risba in
      // terenski paket kazala pravokotnik (12 m²) namesto izmere (8,25 m²)
      outline: (g.cm && g.cm.length >= 3) ? g.cm.map((q) => ({ x: Math.round(q.x), y: Math.round(q.y) })) : [],
      // v3.66: nagib (%) — isti padec v količinah, 3D in terenskem paketu
      pad_pct: Number(st.pad) || 0,
    });
  } catch (e) { return null; }
}

const KIND_BOQ = {
  ograja: (g, st) => {
    const run = fenceRun(st, g);
    const L = run.L;
    // v3.55: če višina ni vnesena, vzemi izmerjeno višino orisa (prej je pisalo
    // 100 cm tudi pri 110 cm visoki ograji)
    const H = Math.round(elevHeightCm(st, g)) || 100;
    const segs = run.basis === 'obseg' && run.sides.length > 1 ? ` · odseki ${sidesText(run.sides)}` : '';
    return {
      posts: run.posts,
      rows: [
        { desc: `WPC ograja DP57, ${Math.round(H)} cm (m)${segs}`, qty: L / 100, unit: 'm', price: 132 },
        { desc: `Inox stebri 60×60 z nosilci (kos)${run.basis === 'obseg' && run.sides.length > 1 ? ` · ${run.posts} kos po odsekih` : ''}`, qty: run.posts, unit: 'kos', price: 38 },
        { desc: 'Pritrditev in pribor (komplet)', qty: 1, unit: 'komplet', price: 145 },
        { desc: 'Montaža ograje (m)', qty: L / 100, unit: 'm', price: 45 },
      ],
    };
  },
  terasa: (g, st) => {
    const A = g.areaM2 || 0;
    const m = measureModel(st, g);
    const spacingCm = Math.max(20, Number(st.spacing) || 40);
    // nosilci ležijo PREČNO na deske: razmik teče po dolžini, nosilec po globini
    const joistCount = (m && m.joistCount) || (Math.floor((Number(g.widthCmBbox) || 0) / spacingCm) + 1);
    const depthM = (Number(g.depthCmBbox) || Number(st.height) || 0) / 100;
    // v3.62: isti izračun kot Delavnica — nosilci po DEJANSKEM tlorisu (L/U).
    // Prej je list množil število vrst s povprečno globino (8,25 m² → 22,69 m),
    // Delavnica pa je rezala po pravokotniku (33 m). Zdaj oba bereta wsDeckJoistPlan:
    // L 8,25 m² → 22,50 m, U 14,4 m² → 38 m, pravokotnik 12 m² → 33 m.
    const plan = typeof wsDeckJoistPlan === 'function' ? wsDeckJoistPlan(g.cm, joistCount, st.boardDir) : null;
    const bboxM2 = ((Number(g.widthCmBbox) || 0) / 100) * depthM;
    const share = bboxM2 > 0 && A > 0 ? Math.min(1, A / bboxM2) : 1;
    const joistM = plan ? plan.totalM : Math.round(joistCount * depthM * share * 100) / 100;
    let joistDesc;
    if (plan && plan.clipped) {
      joistDesc = `Nosilci 50×30 (m) · ${joistCount} vrst po tlorisu`;
    } else if (!plan && share < 0.999) {
      joistDesc = `Nosilci 50×30 (m) · ${joistCount} kos prečno, po površini`;
    } else {
      joistDesc = `Nosilci 50×30 (m) · ${joistCount} × ${String(depthM.toFixed(2)).replace('.', ',')} m prečno`;
    }
    return {
      rows: [
        { desc: 'WoodCore deska za teraso 150×25 (m², +8 %)', qty: A * 1.08, unit: 'm²', price: 98 },
        { desc: joistDesc, qty: joistM, unit: 'm', price: 6.2 },
        { desc: 'Distančniki, vijaki, letve (komplet)', qty: Math.max(1, Math.ceil(A / 6)), unit: 'komplet', price: 39 },
        { desc: 'Robna deska in zaključni rob (m)', qty: (g.perimCm || 0) / 100, unit: 'm', price: 12.5 },
        { desc: 'Montaža terase (m²)', qty: A, unit: 'm²', price: 25 },
      ],
    };
  },
  fasada: (g) => {
    const A = g.areaM2 || 0;
    return {
      rows: [
        { desc: 'Fasadna deska WoodCore (m², +8 % rezerve)', qty: A * 1.08, unit: 'm²', price: 86 },
        { desc: 'Podkonstrukcija in distančniki (m²)', qty: A, unit: 'm²', price: 24 },
        { desc: 'Vijaki in zaključni profili (m²)', qty: A, unit: 'm²', price: 7.5 },
        { desc: 'Montaža fasade (m²)', qty: A, unit: 'm²', price: 28 },
      ],
    };
  },
  pregradna: (g) => {
    const A = g.areaM2 || 0;
    return {
      rows: [
        { desc: 'Pregradna deska WoodCore (m², +8 % rezerve)', qty: A * 1.08, unit: 'm²', price: 92 },
        { desc: 'Alu podkonstrukcija in okvir (m²)', qty: A, unit: 'm²', price: 26 },
        { desc: 'Montaža pregrade (m²)', qty: A, unit: 'm²', price: 30 },
      ],
    };
  },
  napusc: (g, st) => {
    const A = g.areaM2 || 0;
    // v3.65: monter na listu vidi, koliko metrov nosilcev in koliko obešal bo
    // potreboval — prej je pisalo le »Nosilci in obešala (m²)« brez količin
    const m = measureModel(st, g);
    const joistM = (m && m.joistM) || 0;
    const joistN = (m && m.joistCount) || 0;
    const hangN = (m && m.hangers && m.hangers.qty) || 0;
    const parts = [];
    if (joistN) parts.push(`${joistN} vrst, ${String(joistM.toFixed(1)).replace('.', ',')} m`);
    if (hangN) parts.push(`${hangN} obešal`);
    // v3.66: nagib in padec — monter ve, za koliko mora biti rob nižje od stene
    const sl = m && m.slope;
    if (sl && sl.pct > 0) parts.push(`nagib ${String(sl.pct).replace('.', ',')} % (padec ${String(sl.dropCm).replace('.', ',')} cm)`);
    return {
      rows: [
        { desc: 'Stropna deska WoodCore (m², +8 % rezerve)', qty: A * 1.08, unit: 'm²', price: 78 },
        { desc: `Nosilci in obešala (m²)${parts.length ? ' · ' + parts.join(' · ') : ''}`, qty: A, unit: 'm²', price: 22 },
        { desc: 'Zaključni rob in obroba (m)', qty: (g.perimCm || 0) / 100, unit: 'm', price: 11.5 },
        { desc: 'Montaža napušča (m²)', qty: A, unit: 'm²', price: 30 },
      ],
    };
  },
};

function sheetQuantities(st, geo) {
  const fn = KIND_BOQ[st.kind] || KIND_BOQ.ograja;
  const out = fn(geo, st);
  return (out.rows || []).map((r) => ({
    ...r,
    qty: Math.round((Number(r.qty) || 0) * 100) / 100,
    sum: Math.round((Number(r.qty) || 0) * (Number(r.price) || 0) * 100) / 100,
  }));
}

// ── meritveni list (A4 landscape) ───────────────────────────────────────────
function buildSheetSvg(st) {
  const W = 1120, H = 792;
  const INK = '#1c1917', MUT = '#57534e', LINE = '#d6d2cc', ACC = '#b45309';
  const F = `font-family="Inter, system-ui, sans-serif"`;
  const cfg = kindCfg(st.kind);
  const geo = measureGeo(st);
  let el = '';

  // okvir lista
  el += `<rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>`;
  el += `<rect x="16" y="16" width="${W - 32}" height="${H - 32}" fill="none" stroke="${LINE}" stroke-width="1.5"/>`;
  el += `<text x="34" y="52" ${F} font-size="17" font-weight="700" fill="${INK}">MERITVENI LIST</text>`;
  el += `<text x="34" y="70" ${F} font-size="11.5" fill="${MUT}">${esc((st.title || 'Izmera').slice(0, 70))}</text>`;
  el += `<text x="${W - 34}" y="44" text-anchor="end" ${F} font-size="12.5" font-weight="700" fill="${ACC}">ROKSAL d.o.o. · WPC WOODCORE</text>`;
  el += `<text x="${W - 34}" y="62" text-anchor="end" ${F} font-size="10" fill="${MUT}">Ljubljanska cesta 24, Kranj · 04 201 55 20 · info@roksal.si</text>`;
  el += `<line x1="16" y1="80" x2="${W - 16}" y2="80" stroke="${LINE}" stroke-width="1"/>`;

  const area = { x: 30, y: 92, w: 660, h: 380 };
  const second = { x: 30, y: 496, w: 660, h: 214 };
  const right = { x: 706, y: 92, w: 384 };

  // ── glavni pogled
  el += `<rect x="${area.x}" y="${area.y}" width="${area.w}" height="${area.h}" fill="none" stroke="${LINE}"/>`;
  const mainView = cfg.views[0];
  let mainSvg = '';
  if (mainView === 'tloris') {
    mainSvg = geo && geo.cm.length
      ? planGroup(st, geo, area.x + 16, area.y + 26, area.w - 32, area.h - 52, true, true)
      : emptyView(area.x, area.y, area.w, area.h, 'Za tloris obrišite obris (Oris ali Pravokotnik) in kalibrirajte.');
  } else {
    // v3.58: dolžina za risbo = ista dolžina kot v količinah (elevLenCm); prej je
    // risba pri stopnicah kazala najdaljšo stranico (18 m · 16 stebrov), količine
    // pa 26 m · 23 stebrov
    const L = geo ? (Math.round(elevLenCm(st, geo)) || geo.maxSideCm || geo.widthCm || 0) : 0;
    // v3.59: pri izmerjenih poljih rišemo z izmerjenim razmikom (sicer bi risba
    // kazala 16 stebrov, količine pa 17)
    const stDraw = geo && geo.chainSpacing ? Object.assign({}, st, { spacing: geo.chainSpacing }) : st;
    mainSvg = L
      ? elevationGroup(stDraw, L, Number(st.height) || 100, area.x + 20, area.y + 30, area.w - 40, area.h - 60, true)
      : emptyView(area.x, area.y, area.w, area.h, 'Za pogled označite oris ali dolžino in kalibrirajte.');
  }
  el += `<text x="${area.x + 12}" y="${area.y + 18}" ${F} font-size="10.5" font-weight="700" fill="${MUT}">
    ${mainView === 'tloris' ? 'TLORIS' : 'POGLED'} · ${cfg.label.toUpperCase()}</text>`;
  el += mainSvg;
  // v3.55: pri lomljeni/sklenjeni ograji risba prikaže najdaljšo stranico, količine
  // pa gredo po obsegu — zato tu piše, da se 16 stebrov na risbi ne bere kot 16 v ponudbi
  const capRun = st.kind === 'ograja' && geo ? fenceRun(st, geo) : null;
  if (capRun && capRun.basis === 'obseg' && capRun.sides.length > 1) {
    el += `<text x="${area.x + area.w - 12}" y="${area.y + 18}" text-anchor="end" ${F} font-size="9" fill="${MUT}">risba: stranica A (${num((geo.maxSideCm || 0) / 100)} m) · celotna ograja po odsekih ${num(capRun.L / 100)} m · ${capRun.posts} stebrov</text>`;
  }

  // ── trak meritev: oznaka · vrednost · vir (foto / teren)
  const mlist = st.segments.filter((x) => !x.ref);
  if (mlist.length) {
    const sy = area.y + area.h - 36;
    el += `<line x1="${area.x + 8}" y1="${sy - 12}" x2="${area.x + area.w - 8}" y2="${sy - 12}" stroke="${LINE}"/>`;
    el += `<text x="${area.x + 12}" y="${sy + 2}" ${F} font-size="9" font-weight="700" fill="${MUT}">MERE</text>`;
    let cx2 = area.x + 52;
    mlist.slice(0, 8).forEach((m, i) => {
      const v = st.scale || m.cm || st.persp ? fmtCm(cmOf(m, st.scale, st)) : '—';
      const terrain = Number(m.cm) > 0;
      const t = `${i ? '· ' : ''}${i + 1} ${(m.label || '').slice(0, 16)} ${v}${terrain ? ' ✓' : ''}`;
      if (cx2 > area.x + area.w - 150) return;
      el += `<text x="${cx2}" y="${sy + 2}" ${F} font-size="8.6" fill="${terrain ? INK : MUT}" font-weight="${terrain ? 700 : 400}">${esc(t)}</text>`;
      cx2 += 16 + t.length * 4.6;
    });
    if (mlist.some((m) => Number(m.cm) > 0)) {
      el += `<text x="${area.x + 12}" y="${sy + 16}" ${F} font-size="7.6" fill="${ACC}">✓ vrednost izmerjena na terenu (meter/laser) — prednost pred fotografijo</text>`;
    }
  }

  // ── drugi pogled
  el += `<rect x="${second.x}" y="${second.y}" width="${second.w}" height="${second.h}" fill="none" stroke="${LINE}"/>`;
  const secondView = cfg.views[1];
  let secSvg = '';
  if (secondView === 'prerez') {
    // v3.66: padec na prerezu se računa z isto globino kot v modelu (ne z višino),
    // da se »padec 5 cm« na risbi ujema s količinami in 3D
    const mmSlope = (() => { try { return measureModel(st, geo); } catch (e) { return null; } })();
    const stSec = mmSlope && mmSlope.slope && mmSlope.slope.pct > 0
      ? Object.assign({}, st, { slopeDropCm: mmSlope.slope.dropCm })
      : st;
    secSvg = sectionGroup(stSec, second.x + 20, second.y + 26, second.w - 40, second.h - 40);
  }
  else if (secondView === 'tloris') {
    secSvg = geo && geo.cm.length
      ? planGroup(st, geo, second.x + 16, second.y + 22, second.w - 32, second.h - 34, false)
      : emptyView(second.x, second.y, second.w, second.h, 'Tloris ni izrisan.');
  } else {
    const L = geo ? geo.maxSideCm || geo.widthCm : 0;
    secSvg = L ? elevationGroup(st, L, Number(st.height) || 100, second.x + 20, second.y + 30, second.w - 40, second.h - 56, false)
      : emptyView(second.x, second.y, second.w, second.h, 'Pogled ni izrisan.');
  }
  el += `<text x="${second.x + 12}" y="${second.y + 18}" ${F} font-size="10.5" font-weight="700" fill="${MUT}">
    ${secondView === 'prerez' ? 'PREREZ KONSTRUKCIJE' : secondView === 'tloris' ? 'TLORIS' : 'POGLED'}</text>`;
  el += secSvg;

  // ── fotografija
  const ph = { x: right.x, y: right.y, w: right.w, h: 150 };   // v3.55: 180 → 150, da se naslovni blok prilega na list
  el += `<rect x="${ph.x}" y="${ph.y}" width="${ph.w}" height="${ph.h}" fill="none" stroke="${LINE}"/>`;
  el += `<text x="${ph.x + 10}" y="${ph.y + 16}" ${F} font-size="10.5" font-weight="700" fill="${MUT}">FOTOGRAFIJA Z MERITVAMI</text>`;
  if (st.thumb || st.image) {
    const src = st.thumb || st.image;
    const iw = ph.w - 12, ih = ph.h - 30;
    el += `<defs><clipPath id="phclip"><rect x="${ph.x + 6}" y="${ph.y + 22}" width="${iw}" height="${ih}" rx="3"/></clipPath></defs>`;
    el += `<image x="${ph.x + 6}" y="${ph.y + 22}" width="${iw}" height="${ih}" preserveAspectRatio="xMidYMid slice" href="${src}" clip-path="url(#phclip)"/>`;
    // meritve čez fotografijo
    // v3.59: meritve se čez fotografijo narišejo tudi pri perspektivi (4 točke) —
    // prej je pogoj zahteval st.scale, ki je pri perspektivi 0, zato je bila
    // fotografija brez črt in brez orisa
    if (st.imgW && st.imgH) {
      const s = Math.max(iw / st.imgW, ih / st.imgH); // slice
      const ox = ph.x + 6 + (iw - st.imgW * s) / 2;
      const oy = ph.y + 22 + (ih - st.imgH * s) / 2;
      const map = (p) => [ox + p.x * s, oy + p.y * s];
      if (st.outline.length > 1) {
        const pts = st.outline.map(map).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
        el += `<polygon points="${pts}" fill="rgba(245,158,11,.18)" stroke="#f59e0b" stroke-width="1.4"/>`;
      }
      st.segments.filter((x) => !x.ref).forEach((sg) => {
        const [x1, y1] = map({ x: sg.x1, y: sg.y1 });
        const [x2, y2] = map({ x: sg.x2, y: sg.y2 });
        el += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#0f766e" stroke-width="1.4"/>`;
      });
    }
    el += `<rect x="${ph.x + 6}" y="${ph.y + 22}" width="${iw}" height="${ih}" fill="none" stroke="${LINE}"/>`;
  } else {
    el += `<text x="${ph.x + ph.w / 2}" y="${ph.y + ph.h / 2}" text-anchor="middle" ${F} font-size="10.5" fill="#a8a29a">brez fotografije</text>`;
  }

  // ── količine
  const rows = geo ? sheetQuantities(st, geo) : [];
  const qY = ph.y + ph.h + 16;
  el += `<rect x="${right.x}" y="${qY}" width="${right.w}" height="190" fill="none" stroke="${LINE}"/>`;
  el += `<text x="${right.x + 10}" y="${qY + 16}" ${F} font-size="10.5" font-weight="700" fill="${MUT}">KOLIČINE ZA PONUDBO</text>`;
  if (!rows.length) {
    el += `<text x="${right.x + 10}" y="${qY + 40}" ${F} font-size="10" fill="#a8a29a">Ni podatkov — obrišite obris ali označite mere.</text>`;
  } else {
    rows.forEach((r, i) => {
      const y = qY + 32 + i * 26;
      el += `<line x1="${right.x + 8}" y1="${y + 20}" x2="${right.x + right.w - 8}" y2="${y + 20}" stroke="#f5f2ee"/>`;
      // v3.56: daljši opis (npr. »odseki A 6 m + B 4 m + C 3 m«) se prej ni videl,
      // ker je bil odrezan pri 46 znakih — zdaj gre v dve vrstici
      const dl = wrapText(r.desc, 52);
      el += `<text x="${right.x + 10}" y="${y}" ${F} font-size="9.6" fill="${INK}">${esc(dl[0] || '')}</text>`;
      if (dl[1]) el += `<text x="${right.x + 10}" y="${y + 10.5}" ${F} font-size="9.6" fill="${MUT}">${esc(dl[1])}</text>`;
      el += `<text x="${right.x + right.w - 10}" y="${y}" text-anchor="end" ${F} font-size="10" font-weight="700" fill="${INK}">${num(r.qty)} ${r.unit}</text>`;
    });
  }
  const total = rows.reduce((s, r) => s + (r.sum || 0), 0);
  const totY = qY + 42 + rows.length * 24;
  if (total) {
    el += `<line x1="${right.x + 8}" y1="${totY}" x2="${right.x + right.w - 8}" y2="${totY}" stroke="${LINE}"/>`;
    el += `<text x="${right.x + 10}" y="${totY + 18}" ${F} font-size="10.5" font-weight="700" fill="${INK}">Ocena vrednosti</text>`;
    el += `<text x="${right.x + right.w - 10}" y="${totY + 18}" text-anchor="end" ${F} font-size="11.5" font-weight="700" fill="${ACC}">${money(total)}</text>`;
  }

  // ── opombe / mere
  const nY = qY + 200;
  el += `<rect x="${right.x}" y="${nY}" width="${right.w}" height="84" fill="#fcfbf9" stroke="${LINE}"/>`;
  el += `<text x="${right.x + 10}" y="${nY + 16}" ${F} font-size="10.5" font-weight="700" fill="${MUT}">OPOMBE</text>`;
  const notes = (st.notes || '').trim() || 'Mere so izmerjene s fotografije in jih je treba potrditi na terenu.';
  wrapText(notes, 62).slice(0, 4).forEach((line, i) => {
    el += `<text x="${right.x + 10}" y="${nY + 34 + i * 14}" ${F} font-size="9.5" fill="${MUT}">${esc(line)}</text>`;
  });

  // ── naslovni blok
  const tbRows = [
    ['Izmera', (st.title || '—').slice(0, 40)],
    ['Vrsta', cfg.label],
    ['Površina', geo && geo.areaM2 ? `${num(geo.areaM2)} m²` : '—'],
    // v3.58: pogled od strani, izmerjen po odsekih (brez orisa), ima eno samo
    // vodoravno linijo v sidesInfo — prej je list zato pisal »Obseg 18 m« namesto
    // »Dolžina × višina 18,0 m × 1,1 m«
    [(st.kind === 'ograja' && (looksLikeElevation(st, geo) || (geo && geo.frameElevation))) ? 'Dolžina × višina' : 'Obseg',
      !geo ? '—'
        : (st.kind === 'ograja' && (looksLikeElevation(st, geo) || geo.frameElevation))
          ? `${num(elevLenCm(st, geo) / 100)} m × ${num(elevHeightCm(st, geo) / 100)} m${anglesShort(geo)}`
          : `${num(geo.perimCm / 100)} m${anglesShort(geo)}`],
    ['Najdaljša stranica', geo ? fmtCm(geo.maxSideCm) : '—'],
    // v3.55: osnova mora biti ENAKA tisti, po kateri so izračunane količine
    // (prej je list pisal »obseg 38,20 m«, količine pa so bile po 18 m)
    ['Osnova količin', st.kind === 'ograja'
      ? (measureBasis(st, geo) === 'najdaljsa'
        // v3.58: pri odsekih s terena osnova ni »najdaljša stranica«, ampak vsota
        // izmerjenih linij (prej je list pisal najdaljša stranica 18 m, količine
        // pa 26 m — bralo se je kot napaka v izračunu)
        ? (geo && geo.source === 'segments'
          ? `dolžina odsekov (${num(elevLenCm(st, geo) / 100)} m)`
          : `najdaljša stranica (${num(((geo && geo.maxSideCm) || 0) / 100)} m)`)
        : `obseg odsekov (${num(((geo && geo.perimCm) || 0) / 100)} m)`)
      : 'površina'],
    ['Natančnost', (() => { const cs = checkStat(st); return cs && cs.ok ? `±${String(cs.devPct).replace('.', ',')} % (kontrolna mera ${Math.round(cs.teren)} cm)` : 'ni preverjeno'; })()],
    ['Kalibracija', planeOf(st)
      ? `perspektiva 4 točke · ${fmtCm(st.persp.wCm)} × ${fmtCm(st.persp.hCm)}`
      : (st.scale ? `${Number(st.scale).toFixed(2)} px/cm` : '—')],
    ['Datum', fmtDate(new Date().toISOString())],
  ];
  // v3.55: naslovni blok se prilega na list (prej sta zadnja vrstica in noga
  // padli iz lista, ker je bil blok višji od razpoložljivega prostora)
  const tbRowsH = 20 + tbRows.length * 16 + 8;
  const tbY = Math.min(nY + 98, H - 16 - tbRowsH);
  el += `<rect x="${right.x}" y="${tbY}" width="${right.w}" height="${H - 16 - tbY}" fill="none" stroke="${INK}"/>`;
  tbRows.forEach(([k, v], i) => {
    const y = tbY + 20 + i * 17;
    el += `<text x="${right.x + 10}" y="${y}" ${F} font-size="9.5" fill="${MUT}">${k}</text>`;
    el += `<text x="${right.x + 118}" y="${y}" ${F} font-size="9.5" font-weight="600" fill="${INK}">${esc(String(v))}</text>`;
  });
  // noga lista: viri mer, najslabši razred, veriga in diagonale (US-6)
  let qFoot = '';
  if (typeof MQ !== 'undefined') {
    const gaps = st.segments.filter((s) => !s.ref && s.chain)
      .map((s) => cmOf(s, st.scale, st)).filter((v) => v > 0);
    const chainMeta = gaps.length >= 2
      ? MQ.chainCheck(gaps, geo ? (geo.maxSideCm || geo.perimCm || 0) : 0, Number(st.spacing) || 145) : null;
    qFoot = MQ.sheetFooterText(st, (s) => cmOf(s, st.scale, st), chainMeta, geo && geo.diag);
  }
  if (qFoot) el += `<text x="34" y="${H - 36}" ${F} font-size="8.5" fill="#78716c">${esc(qFoot)}</text>`;
  el += `<text x="34" y="${H - 24}" ${F} font-size="8.5" fill="#a8a29a">Mere v cm · risba ni v merilu · izdelano v Roksal prodajni pisarni</text>`;

  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Meritveni list ${esc(st.title || '')}">
    <rect width="${W}" height="${H}" fill="#fff"/>${el}</svg>`;
}

function emptyView(x, y, w, h, text) {
  return `<text x="${x + w / 2}" y="${y + h / 2}" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="11" fill="#a8a29a">${esc(text)}</text>`;
}

function wrapText(text, maxChars) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let cur = '';
  words.forEach((wd) => {
    if ((cur + ' ' + wd).trim().length > maxChars) { lines.push(cur.trim()); cur = wd; }
    else cur += ' ' + wd;
  });
  if (cur.trim()) lines.push(cur.trim());
  return lines;
}

// ── tloris ─────────────────────────────────────────────────────────────────
function planGroup(st, geo, x, y, w, h, detailed, withScale) {
  const F = `font-family="Inter, system-ui, sans-serif"`;
  const cm = geo.cm;
  const bw = Math.max(1, geo.maxX - geo.minX), bh = Math.max(1, geo.maxY - geo.minY);
  const k = Math.min((w - 70) / bw, (h - 70) / bh);
  const ox = x + (w - bw * k) / 2 - geo.minX * k;
  const oy = y + (h - bh * k) / 2 - geo.minY * k;
  const P = (p) => [ox + p.x * k, oy + p.y * k];
  let el = '';

  // merilo (scale bar) — da je risba berljiva tudi brez računanja
  const scaleBar = () => {
    if (!withScale) return '';
    const barCm = (geo.maxX - geo.minX) > 300 ? 100 : 50;
    const len = barCm * k;
    const sx = x + w - len - 24, sy = y + h - 18;
    let g = `<g stroke="#1c1917" stroke-width="1.1">
      <line x1="${sx}" y1="${sy}" x2="${(sx + len).toFixed(1)}" y2="${sy}"/>
      <line x1="${sx}" y1="${(sy - 4)}" x2="${sx}" y2="${(sy + 4)}"/>
      <line x1="${(sx + len).toFixed(1)}" y1="${(sy - 4)}" x2="${(sx + len).toFixed(1)}" y2="${(sy + 4)}"/>
      <line x1="${(sx + len / 2).toFixed(1)}" y1="${(sy - 3)}" x2="${(sx + len / 2).toFixed(1)}" y2="${(sy + 3)}" opacity=".6"/>
    </g>`;
    g += `<text x="${(sx + len / 2).toFixed(1)}" y="${(sy + 14).toFixed(1)}" text-anchor="middle" ${F} font-size="8.6" fill="#57534e">${barCm} cm</text>`;
    return g;
  };

  const pts = cm.map(P).map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
  el += `<defs><clipPath id="planclip"><polygon points="${pts}"/></clipPath></defs>`;
  el += `<polygon points="${pts}" fill="#fdfaf5" stroke="#1c1917" stroke-width="1.6"/>`;

  if (detailed) {
    // deske
    const step = 14; // cm
    const along = st.boardDir !== 'pocnoz';
    el += `<g clip-path="url(#planclip)" stroke="#d8b98a" stroke-width="0.7">`;
    if (along) {
      for (let yy = geo.minY + step; yy < geo.maxY; yy += step) {
        const [x1, y1] = P({ x: geo.minX - 5, y: yy });
        const [x2, y2] = P({ x: geo.maxX + 5, y: yy });
        el += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
      }
    } else {
      for (let xx = geo.minX + step; xx < geo.maxX; xx += step) {
        const [x1, y1] = P({ x: xx, y: geo.minY - 5 });
        const [x2, y2] = P({ x: xx, y: geo.maxY + 5 });
        el += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
      }
    }
    el += `</g>`;

    // nosilci (prečno na deske)
    const sCm = Math.max(20, Number(st.spacing) || 40);
    el += `<g clip-path="url(#planclip)" stroke="#8a6a45" stroke-width="1.6" opacity=".75">`;
    if (along) {
      for (let xx = geo.minX + sCm; xx < geo.maxX; xx += sCm) {
        const [x1, y1] = P({ x: xx, y: geo.minY - 5 });
        const [x2, y2] = P({ x: xx, y: geo.maxY + 5 });
        el += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
      }
    } else {
      for (let yy = geo.minY + sCm; yy < geo.maxY; yy += sCm) {
        const [x1, y1] = P({ x: geo.minX - 5, y: yy });
        const [x2, y2] = P({ x: geo.maxX + 5, y: yy });
        el += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
      }
    }
    el += `</g>`;

    // stebri pri ograji
    if (st.kind === 'ograja') {
      const spacing = Math.max(40, Number(st.spacing) || 120);
      for (let i = 0; i < cm.length; i++) {
        const a = cm[i], b = cm[(i + 1) % cm.length];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len < spacing * 0.5) continue;
        const n = Math.max(1, Math.round(len / spacing));
        for (let j = 0; j <= n; j++) {
          const t = j / n;
          const [px, py] = P({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
          el += `<rect x="${(px - 3.2).toFixed(1)}" y="${(py - 3.2).toFixed(1)}" width="6.4" height="6.4" fill="#6b7280" stroke="#374151" stroke-width="0.6"/>`;
        }
      }
    }
  }

  // pri ograji poudari linijo ograje (najdaljša stranica)
  if (st.kind === 'ograja' && cm.length >= 2) {
    let bi = 0, bl = 0;
    cm.forEach((a2, i) => {
      const b2 = cm[(i + 1) % cm.length];
      const l = Math.hypot(b2.x - a2.x, b2.y - a2.y);
      if (l > bl) { bl = l; bi = i; }
    });
    const a2 = cm[bi], b2 = cm[(bi + 1) % cm.length];
    const [ax, ay] = P(a2), [bx, by] = P(b2);
    el += `<line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="#b45309" stroke-width="4" stroke-linecap="round"/>`;
    el += `<text x="${((ax + bx) / 2).toFixed(1)}" y="${(ay - 7).toFixed(1)}" text-anchor="middle" ${F} font-size="8.5" font-weight="700" fill="#b45309">OGRAJA ${Math.round(bl)} cm</text>`;
  }

  // površina v sredini
  if (detailed && geo.areaM2) {
    const [cx, cy] = P({ x: (geo.minX + geo.maxX) / 2, y: (geo.minY + geo.maxY) / 2 });
    el += `<rect x="${(cx - 78).toFixed(1)}" y="${(cy - 24).toFixed(1)}" width="156" height="38" rx="5" fill="#fff" fill-opacity=".93" stroke="#e9dcc9"/>`;
    el += `<text x="${cx.toFixed(1)}" y="${(cy - 8).toFixed(1)}" text-anchor="middle" ${F} font-size="15" font-weight="700" fill="#b45309">${num(geo.areaM2)} m²</text>`;
    el += `<text x="${cx.toFixed(1)}" y="${(cy + 7).toFixed(1)}" text-anchor="middle" ${F} font-size="8.5" fill="#8a6a45">deske ${st.boardDir === 'pocnoz' ? 'prečno' : 'vzdolž'} · nosilci na ${Math.round(Number(st.spacing) || 40)} cm</text>`;
  }

  // kote po stranicah
  cm.forEach((a, i) => {
    const b = cm[(i + 1) % cm.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (!len) return;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    let nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
    // normala naj kaže izven poligona
    const cxp = (geo.minX + geo.maxX) / 2, cyp = (geo.minY + geo.maxY) / 2;
    if ((mx - cxp) * nx + (my - cyp) * ny < 0) { nx = -nx; ny = -ny; }
    const off = 26;
    const [ax, ay] = P({ x: a.x + nx * (off / k) * 0.6, y: a.y + ny * (off / k) * 0.6 });
    const [bx2, by2] = P({ x: b.x + nx * (off / k) * 0.6, y: b.y + ny * (off / k) * 0.6 });
    const [mxp, myp] = P({ x: mx + nx * (off / k), y: my + ny * (off / k) });
    el += `<g stroke="#57534e" stroke-width="0.7">
      <line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx2.toFixed(1)}" y2="${by2.toFixed(1)}"/>
      <line x1="${ax.toFixed(1)}" y1="${(ay - 3).toFixed(1)}" x2="${ax.toFixed(1)}" y2="${(ay + 3).toFixed(1)}"/>
      <line x1="${bx2.toFixed(1)}" y1="${(by2 - 3).toFixed(1)}" x2="${bx2.toFixed(1)}" y2="${(by2 + 3).toFixed(1)}"/>
    </g>`;
    const ang = (Math.atan2(by2 - ay, bx2 - ax) * 180) / Math.PI;
    const flip = ang > 90 || ang < -90;
    el += `<text x="${mxp.toFixed(1)}" y="${(myp + 3).toFixed(1)}" text-anchor="middle" ${F} font-size="9.5" font-weight="600" fill="#1c1917"
      transform="rotate(${(flip ? ang + 180 : ang).toFixed(1)} ${mxp.toFixed(1)} ${myp.toFixed(1)})">${Math.round(len)} cm</text>`;
  });

  // skupne mere (bounding) — samo pri nepravilnih obrisih, da se ne prekrivajo s kotami
  if (cm.length <= 4) return el + scaleBar();
  const [tx1, ty1] = P({ x: geo.minX, y: geo.minY });
  const [tx2] = P({ x: geo.maxX, y: geo.minY });
  el += `<g stroke="#a8a29a" stroke-width="0.7" stroke-dasharray="4 3">
    <line x1="${tx1.toFixed(1)}" y1="${(ty1 - 14).toFixed(1)}" x2="${tx2.toFixed(1)}" y2="${(ty1 - 14).toFixed(1)}"/></g>`;
  el += `<text x="${((tx1 + tx2) / 2).toFixed(1)}" y="${(ty1 - 18).toFixed(1)}" text-anchor="middle" ${F} font-size="9" fill="#57534e">
    ${Math.round(geo.maxX - geo.minX)} cm</text>`;

  return el + scaleBar();
}

// ── pogled (elevacija) ─────────────────────────────────────────────────────
function elevationGroup(st, Lcm, Hcm, x, y, w, h, detailed) {
  const F = `font-family="Inter, system-ui, sans-serif"`;
  const spacing = Math.max(20, Number(st.spacing) || (st.kind === 'ograja' ? 120 : 40));
  const posts = Math.max(2, Math.ceil(Lcm / spacing) + 1);
  const panels = Math.max(1, posts - 1);
  const k = Math.min((w - 60) / Lcm, (h - 70) / Hcm);
  const drawW = Lcm * k, drawH = Math.max(26, Hcm * k);
  const x0 = x + (w - drawW) / 2;
  const yBot = y + (h - drawH) / 2 + drawH;
  const yTop = yBot - drawH;
  const postW = Math.max(6, Math.min(12, drawW / (posts * 6)));
  let el = '';
  const elevScaleBar = () => {
    const barCm = Lcm > 300 ? 100 : 50;
    const len = barCm * k;
    const sx = x + w - len - 24, sy = y + h - 16;
    let g = `<g stroke="#1c1917" stroke-width="1.1">
      <line x1="${sx.toFixed(1)}" y1="${sy}" x2="${(sx + len).toFixed(1)}" y2="${sy}"/>
      <line x1="${sx.toFixed(1)}" y1="${(sy - 4)}" x2="${sx.toFixed(1)}" y2="${(sy + 4)}"/>
      <line x1="${(sx + len).toFixed(1)}" y1="${(sy - 4)}" x2="${(sx + len).toFixed(1)}" y2="${(sy + 4)}"/>
    </g>`;
    g += `<text x="${(sx + len / 2).toFixed(1)}" y="${(sy + 14).toFixed(1)}" text-anchor="middle" ${F} font-size="8.6" fill="#57534e">${barCm} cm</text>`;
    return g;
  };

  // tla
  el += `<line x1="${(x0 - 22).toFixed(1)}" y1="${yBot.toFixed(1)}" x2="${(x0 + drawW + 22).toFixed(1)}" y2="${yBot.toFixed(1)}" stroke="#b8b1a8" stroke-width="3"/>`;

  // polnila
  for (let i = 0; i < panels; i++) {
    const px1 = x0 + (drawW / panels) * i + postW / 2;
    const px2 = x0 + (drawW / panels) * (i + 1) - postW / 2;
    if (detailed) {
      const n = Math.max(3, Math.round((px2 - px1) / 15));
      for (let s = 1; s < n; s++) {
        const px = px1 + ((px2 - px1) / n) * s;
        el += `<line x1="${px.toFixed(1)}" y1="${(yTop + 8).toFixed(1)}" x2="${px.toFixed(1)}" y2="${(yBot - 8).toFixed(1)}" stroke="#c9a06a" stroke-width="1.9" opacity=".85"/>`;
      }
    }
    el += `<rect x="${px1.toFixed(1)}" y="${(yTop + 6).toFixed(1)}" width="${(px2 - px1).toFixed(1)}" height="${(drawH - 12).toFixed(1)}" fill="none" stroke="#d8cdbd" stroke-width="0.8"/>`;
  }
  // stebri
  for (let i = 0; i < posts; i++) {
    const px = x0 + (drawW / (posts - 1)) * i - postW / 2;
    el += `<rect x="${px.toFixed(1)}" y="${(yTop - 8).toFixed(1)}" width="${postW.toFixed(1)}" height="${(drawH + 14).toFixed(1)}" rx="1.5" fill="#8a8f96" stroke="#5b6167" stroke-width="0.8"/>`;
  }
  // letve
  el += `<rect x="${(x0 - postW / 2).toFixed(1)}" y="${(yTop - 10).toFixed(1)}" width="${(drawW + postW).toFixed(1)}" height="6" rx="1" fill="#7a5b3a"/>`;
  el += `<rect x="${(x0 - postW / 2).toFixed(1)}" y="${(yBot - 4).toFixed(1)}" width="${(drawW + postW).toFixed(1)}" height="5" rx="1" fill="#7a5b3a"/>`;

  // kote
  const yDim = yBot + 28;
  el += `<g stroke="#1c1917" stroke-width="0.9">
    <line x1="${x0.toFixed(1)}" y1="${yDim}" x2="${(x0 + drawW).toFixed(1)}" y2="${yDim}"/>
    <line x1="${x0.toFixed(1)}" y1="${yDim - 5}" x2="${x0.toFixed(1)}" y2="${yDim + 5}"/>
    <line x1="${(x0 + drawW).toFixed(1)}" y1="${yDim - 5}" x2="${(x0 + drawW).toFixed(1)}" y2="${yDim + 5}"/></g>`;
  el += `<text x="${(x0 + drawW / 2).toFixed(1)}" y="${(yDim - 5).toFixed(1)}" text-anchor="middle" ${F} font-size="10.5" font-weight="600" fill="#1c1917">
    ${Math.round(Lcm)} cm (${(Lcm / 100).toFixed(2).replace('.', ',')} m)</text>`;

  const xDim = x0 - 26;
  el += `<g stroke="#1c1917" stroke-width="0.9">
    <line x1="${xDim}" y1="${yTop.toFixed(1)}" x2="${xDim}" y2="${yBot.toFixed(1)}"/>
    <line x1="${xDim - 5}" y1="${yTop.toFixed(1)}" x2="${xDim + 5}" y2="${yTop.toFixed(1)}"/>
    <line x1="${xDim - 5}" y1="${yBot.toFixed(1)}" x2="${xDim + 5}" y2="${yBot.toFixed(1)}"/></g>`;
  el += `<text x="${xDim - 8}" y="${((yTop + yBot) / 2).toFixed(1)}" text-anchor="middle" transform="rotate(-90 ${xDim - 8} ${((yTop + yBot) / 2).toFixed(1)})" ${F} font-size="10" font-weight="600" fill="#1c1917">${Math.round(Hcm)} cm</text>`;

  if (detailed) {
    for (let i = 0; i < posts - 1; i++) {
      const a = x0 + (drawW / (posts - 1)) * i;
      const b = x0 + (drawW / (posts - 1)) * (i + 1);
      const yy = yBot + 14;
      el += `<g stroke="#57534e" stroke-width="0.6">
        <line x1="${a.toFixed(1)}" y1="${yy}" x2="${b.toFixed(1)}" y2="${yy}"/>
        <line x1="${a.toFixed(1)}" y1="${yy - 3}" x2="${a.toFixed(1)}" y2="${yy + 3}"/>
        <line x1="${b.toFixed(1)}" y1="${yy - 3}" x2="${b.toFixed(1)}" y2="${yy + 3}"/></g>`;
      el += `<text x="${((a + b) / 2).toFixed(1)}" y="${yy - 3}" text-anchor="middle" ${F} font-size="8" fill="#57534e">${Math.round(Lcm / (posts - 1))}</text>`;
    }
    el += `<text x="${(x0 + drawW / 2).toFixed(1)}" y="${(yTop - 16).toFixed(1)}" text-anchor="middle" ${F} font-size="9" fill="#57534e">
      ${posts} stebrov · ${panels} polj · razmik ${Math.round(Lcm / (posts - 1))} cm</text>`;
  }
  return el + elevScaleBar();
}

// ── prerez konstrukcije ────────────────────────────────────────────────────
function sectionGroup(st, x, y, w, h) {
  const F = `font-family="Inter, system-ui, sans-serif"`;
  const Hcm = Math.max(20, Number(st.height) || 40);
  const k = Math.min(1.7, (h - 54) / Hcm);      // 1 cm → k px
  const left = x + 52, right = x + w - 190;
  const groundY = y + h - 24;
  const topY = groundY - Hcm * k;               // zgornji rob deske
  const tb = Math.max(7, Math.min(13, 2.5 * k * 3));   // deska 25 mm (poudarjeno)
  const jh = Math.max(9, Math.min(15, 3 * k * 3));      // nosilec 30 mm (poudarjeno)
  const deckTop = topY;
  const joistTop = deckTop + tb;
  const joistBot = joistTop + jh;
  let el = '';

  // teren
  el += `<line x1="${left - 26}" y1="${groundY}" x2="${right + 40}" y2="${groundY}" stroke="#b8b1a8" stroke-width="2"/>`;
  el += `<g stroke="#cfc9c2" stroke-width="0.7">`;
  for (let xx = left - 26; xx < right + 40; xx += 11) el += `<line x1="${xx}" y1="${groundY + 2}" x2="${xx - 6}" y2="${groundY + 8}"/>`;
  el += `</g>`;

  // v3.66: NAGIB — prerez nariše padec. Napušč pada stran od hiše (levo je
  // višje ob steni, desno nižje na prostem robu), zato deska in nosilec nista
  // več vodoravna: premakneta se za padec (v px), oznaka pove % in cm.
  const padPct = Math.max(0, Number(st.pad) || 0);
  const slopeOn = padPct > 0 && (st.kind === 'napusc' || st.kind === 'terasa');
  const dropRealCm = slopeOn
    ? (Number(st.slopeDropCm) > 0 ? Number(st.slopeDropCm) : Math.round((padPct / 100) * Hcm * 10) / 10)
    : 0;
  // padec je pri 2 % na tlorisu le nekaj pikslov — na prerezu ga poudarimo na
  // najmanj 8 px in to tudi napišemo (mere ostanejo prave, oznaka pove, da je
  // naklon na risbi poudarjen)
  const dropRealPx = Math.round(dropRealCm * k * 10) / 10;
  const dropPx = slopeOn ? Math.max(8, dropRealPx) : 0;
  const dropEmph = slopeOn && dropPx > dropRealPx + 0.05;
  const xA = left - 8; const xB = right + 8;
  const yAt = (xx) => deckTop + (slopeOn ? ((xx - xA) / Math.max(1, xB - xA)) * dropPx : 0);

  // podpore / distančniki (pri nagibu se začnejo na nagnjenem nosilcu)
  for (let xx = left + 20; xx < right; xx += 74) {
    const jb = yAt(xx) + tb + jh;
    el += `<rect x="${xx}" y="${jb.toFixed(1)}" width="8" height="${Math.max(2, groundY - jb).toFixed(1)}" fill="#f1ece5" stroke="#b8b1a8" stroke-width="0.7"/>`;
  }
  // nosilec in deska (poligona — z nagibom se zgornji rob spusti proti robu)
  const joistPoly = slopeOn
    ? `${left},${(yAt(left) + tb).toFixed(1)} ${right},${(yAt(right) + tb).toFixed(1)} ${right},${(yAt(right) + tb + jh).toFixed(1)} ${left},${(yAt(left) + tb + jh).toFixed(1)}`
    : null;
  if (joistPoly) {
    el += `<polygon points="${joistPoly}" fill="#c8a97a" stroke="#8a6a45" stroke-width="0.9"/>`;
    el += `<polygon points="${xA},${yAt(xA).toFixed(1)} ${xB},${yAt(xB).toFixed(1)} ${xB},${(yAt(xB) + tb).toFixed(1)} ${xA},${(yAt(xA) + tb).toFixed(1)}" fill="#e0c49a" stroke="#8a6a45" stroke-width="0.9"/>`;
  } else {
    el += `<rect x="${left}" y="${joistTop}" width="${right - left}" height="${jh}" fill="#c8a97a" stroke="#8a6a45" stroke-width="0.9"/>`;
    el += `<rect x="${left - 8}" y="${deckTop}" width="${(right - left) + 16}" height="${tb}" fill="#e0c49a" stroke="#8a6a45" stroke-width="0.9"/>`;
  }

  // višina
  el += `<g stroke="#1c1917" stroke-width="0.8">
    <line x1="${left - 14}" y1="${deckTop}" x2="${left - 14}" y2="${groundY}"/>
    <line x1="${left - 19}" y1="${deckTop}" x2="${left - 9}" y2="${deckTop}"/>
    <line x1="${left - 19}" y1="${groundY}" x2="${left - 9}" y2="${groundY}"/></g>`;
  el += `<text x="${left - 22}" y="${(deckTop + groundY) / 2}" text-anchor="middle" transform="rotate(-90 ${left - 22} ${(deckTop + groundY) / 2})" ${F} font-size="9" font-weight="600" fill="#1c1917">${Math.round(Hcm)} cm</text>`;

  // oznake konstrukcije (ločene, da se ne prekrivajo)
  const lx = right + 24;
  const yDeckLbl = deckTop - 12;
  el += `<line x1="${right - 30}" y1="${deckTop + tb / 2}" x2="${right - 30}" y2="${yDeckLbl + 3}" stroke="#8a6a45" stroke-width="0.6" stroke-dasharray="2 2"/>`;
  el += `<text x="${right - 26}" y="${yDeckLbl}" ${F} font-size="8.8" fill="#57534e">deska 150×25 mm</text>`;
  el += `<line x1="${right + 6}" y1="${joistTop + jh - 2}" x2="${lx - 4}" y2="${joistTop + jh - 2}" stroke="#8a6a45" stroke-width="0.7"/>`;
  el += `<text x="${lx}" y="${joistTop + jh + 1}" ${F} font-size="8.8" fill="#57534e">podložna letev 40×30 mm</text>`;
  el += `<text x="${lx}" y="${joistTop + jh + 13}" ${F} font-size="8.2" fill="#8a6a45">razmik ${Math.round(Number(st.spacing) || 40)} cm</text>`;
  el += `<text x="${left}" y="${groundY + 18}" ${F} font-size="8.5" fill="#8a8f96">pritrditev v podlago / distančniki</text>`;
  // v3.66: oznaka nagiba na prerezu — monter vidi, za koliko je rob nižje
  if (slopeOn && dropPx >= 1) {
    const dropCm = dropRealCm;
    el += `<g stroke="#b45309" stroke-width="0.9" stroke-dasharray="3 2">
      <line x1="${xA}" y1="${yAt(xA).toFixed(1)}" x2="${xB}" y2="${(yAt(xA) + 1).toFixed(1)}"/></g>`;
    el += `<text x="${(xB + 6)}" y="${(yAt(xB) - 6).toFixed(1)}" ${F} font-size="8.6" font-weight="600" fill="#b45309">nagib ${String(padPct).replace('.', ',')} % · padec ${String(dropCm).replace('.', ',')} cm${dropEmph ? ' (poudarjeno)' : ''}</text>`;
    el += `<text x="${xA}" y="${(yAt(xA) - 6).toFixed(1)}" ${F} font-size="8.2" fill="#b45309">višje ob steni</text>`;
  }
  return el;
}
