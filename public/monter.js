/* ─── Roksal · Način Monter (v3.25) ──────────────────────────────────────────
   Vodeni meritev v treh korakih za nekoga, ki ni računalničar:
     1. Izberi sistem (velike kartice)   →   2. Vnesi mere (velika polja +/–)
     3. Preveri (kljukice + »pokaži mi«)  →   natisni / shrani / kopiraj.
   Vse številke (kosi, palice, pritrdila, masa in količine) se izračunajo sproti iz
   istega modela kot delavniška risba — monter in pisarna imata iste številke.  */

const MO = {
  step: 1,
  system: 'terasa',
  d: null,                 // vnesene mere (cm/mm) za izbrani sistem
  title: '',
  project_id: '',
  checks: {},              // kljukice po sistemu
  offcuts: null,           // v3.29: kaj je na polici odrezkov
  fx: null,                // katera pritrdila so odprta (»pokaži mi«)
  projects: [],
  saved: null,
};

// kljukice, ki jih monter potrdi pred zaključkom (po sistemu)
const MO_CHECKS = {
  terasa: ['Podlaga je ravna in čista (beton ≥ 6 cm)', 'Padec ≥ 1 cm/m je označen na tleh', 'Reža ob zidu 6 mm je označena', 'Razmik nosilcev preverjen (33–38 cm)'],
  ograja: ['Višina ograje izmerjena na treh mestih', 'Razmik stebrov ≤ 130 cm', 'Podlaga za sidranje pripravljena', 'Vogali in spojni stebri so označeni'],
  fasada: ['Podkonstrukcija (morale) je določena', 'Odprtine (okna, vrata) so izmerjene', 'Odmik od tal ≥ 30 cm', 'Prezračevalna reža za oblogo je predvidena'],
  stopnice: ['Višina stopnice ≤ 18 cm', 'Gaz ≥ 26 cm', 'Prehod širok ≥ 90 cm', 'Opora nosilcev na tla je pripravljena'],
  klop: ['Dolžina in globina sta preverjeni', 'Višina sedišča 42–46 cm', 'Noge se ne naslanjajo na deske terase', 'Način pritrditve v podlago je določen'],
  pregradna: ['Višina in širina sta izmerjeni', 'Prehod/vrata so označeni', 'Ojačitve pokončnikov so predvidene'],
  napusc: ['Globina napušča je izmerjena', 'Padec stran od hiše je označen', 'Kapnica je predvidena'],
};

// kratka navodila »pokaži mi« za vsako kodo pritrdila
const MO_TIP = {
  V1: 'Spono vstavi v režo med deskama in jo privij na podložno letev. Na vsakem križišču deska × letev.',
  V2: 'Zaključno letev privij skozi predvrtano luknjo na vsakih 30 cm, na vsaki drugi deski.',
  V3: 'Turbo vijak gre skozi letev v beton; predvrtaj 6 mm in pihaš prah iz luknje.',
  V4: 'Vijak skozi desko v steber/nosilec: 3 cm od roba reza, luknja 1 mm večja od vijaka.',
  V5: 'Ročaj privij na nosilno cev na vsakih 50 cm; v kotih pusti 1 mm reže.',
  V6: 'Klip natakni na moralo in ga privij skozi desko — vijačenje ostane skrito.',
  V7: 'L-kotnik pritrdi na steber, nato romb skozi alu cev (3,2 mm) in v WPC 4,2–4,5 mm.',
};

const moNum = (v) => new Intl.NumberFormat('sl-SI', { maximumFractionDigits: 1 }).format(Number(v) || 0);

function moEnsure() {
  // v3.26: oznaka sistema je v samem objektu mer — brez nje se je MO.d ob
  // vsakem osveževanju (moRefresh → moModel) ponastavil na privzete mere.
  if (!MO.d || MO.d._sys !== MO.system) {
    MO.d = { ...wsDefaults(MO.system), _sys: MO.system };
  }
  return MO.d;
}

async function renderMonter() {
  const view = document.getElementById('view');
  if (!MO.projects.length) {
    try { MO.projects = (await api('/projects')) || []; } catch (e) { MO.projects = []; }
  }
  // v3.29: odrezki s police — monterju samo za branje; kadar ni dovoljenja, ostane prazno
  try {
    let list = (S.data && S.data.offcuts) || null;
    if (!list) list = await api('/offcuts');
    const rows = Array.isArray(list) ? list : [];
    MO.offcuts = {
      count: rows.reduce((s2, o) => s2 + (Number(o.qty) || 1), 0),
      mm: rows.reduce((s2, o) => s2 + (Number(o.len_mm) || 0) * (Number(o.qty) || 1), 0),
      rows,
    };
  } catch (e) { MO.offcuts = { count: 0, mm: 0, rows: [] }; }
  moEnsure();
  view.innerHTML = `
    <div class="page-head mo-head">
      <div>
        <h2>Način Monter</h2>
        <p>Trije koraki: izberi sistem, vnesi mere, preveri. Ničesar ne računaš na pamet —
           kose, palice in vijake izračuna aplikacija, risbo dobiš na A4.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-ghost" id="mo-reset">Začni znova</button>
      </div>
    </div>
    <ol class="mo-steps" id="mo-steps">
      ${[['1', 'Izberi sistem'], ['2', 'Vnesi mere'], ['3', 'Preveri in natisni']].map(([n, l], i) => `
        <li class="mo-step ${MO.step === i + 1 ? 'on' : ''} ${MO.step > i + 1 ? 'done' : ''}" data-step="${i + 1}">
          <span class="n">${MO.step > i + 1 ? '✓' : n}</span><span class="l">${l}</span>
        </li>`).join('')}
    </ol>
    <div id="mo-body">${moBody()}</div>`;
  moBind();
}

function moBody() {
  if (MO.step === 1) return moStep1();
  if (MO.step === 2) return moStep2();
  return moStep3();
}

// ── korak 1: izbira sistema ────────────────────────────────────────────────
function moStep1() {
  const cards = [
    { key: 'terasa', icon: '▭', hint: 'deske, nosilci, zaključna letev' },
    { key: 'ograja', icon: '│', hint: 'stebri, deske, ročaj' },
    { key: 'fasada', icon: '◫', hint: 'morale, klip, obloga' },
    { key: 'stopnice', icon: '⌷', hint: '17/30, nosilca, ročaj' },
    { key: 'klop', icon: '▤', hint: 'sedišče, naslon, noge' },
  ];
  return `
    <div class="card mo-card">
      <div class="card-head"><h3>Kaj delaš?</h3><span class="muted">en klik — mere se odprejo vnaprej</span></div>
      <div class="mo-sys">
        ${cards.map((c) => `
          <button class="mo-sys-btn ${MO.system === c.key ? 'on' : ''}" data-sys="${c.key}">
            <span class="ico">${c.icon}</span>
            <b>${esc(wsSys(c.key).label)}</b>
            <span class="hint">${esc(c.hint)}</span>
          </button>`).join('')}
      </div>
    </div>
    <div class="card mo-card mo-resume-in">
      <div class="card-head"><h3>Nadaljuj s kodo</h3><span class="muted">delo s terena, prekinjeno in nadaljevano</span></div>
      <div class="mo-code-row">
        <input class="input" id="mo-code-in" maxlength="7" placeholder="K7M-4Q2" autocomplete="off"
               spellcheck="false" autocapitalize="characters" aria-label="Koda za nadaljevanje" />
        <button class="btn btn-primary" id="mo-code-go">Odpri</button>
      </div>
      <p class="mo-hint">Kodo dobiš na koncu 3. koraka (»Shrani in nadaljuj«). Vpišeš jo lahko tudi na drugem telefonu ali v pisarni.</p>
      <div id="mo-recent" class="mo-recent"></div>
    </div>`;
}

// ── korak 2: mere ──────────────────────────────────────────────────────────
function moFields(system) {
  const sys = wsSys(system);
  const f = [
    { k: 'length_cm', l: sys.dims.l, step: 5, min: 30 },
    { k: 'height_cm', l: sys.dims.h, step: 1, min: 1 },
    { k: 'post_spacing', l: sys.dims.s, step: 1, min: 5 },
  ];
  if (system === 'stopnice') f.push({ k: 'tread_cm', l: 'Gaz stopnice (cm)', step: 1, min: 20 });
  if (system === 'klop') f.push({ k: 'back_cm', l: 'Višina naslona (cm, 0 = brez)', step: 1, min: 0 });
  if (system === 'terasa' || system === 'fasada' || system === 'napusc') {
    f.push({ k: 'board_gap', l: 'Reža med deskami (mm)', step: 1, min: 3 });
  }
  return f;
}

function moStep2() {
  const d = moEnsure();
  const fields = moFields(MO.system);
  return `
    <div class="mo-two">
      <div class="card mo-card">
        <div class="card-head"><h3>Mere z metra</h3><span class="muted">${esc(wsSys(MO.system).label)}</span></div>
        <div class="mo-fields">
          ${fields.map((f) => `
            <div class="mo-field ${f.k === 'post_spacing' && WS_SPACING_PRESET[MO.system] ? 'span2' : ''}">
              <label>${esc(f.l)}</label>
              <div class="mo-input">
                <button type="button" class="mo-pm" data-dec="${f.k}" data-step="${f.step}" aria-label="manj">−</button>
                <input class="input" type="number" inputmode="decimal" name="${f.k}" value="${Number(d[f.k]) || 0}"
                       step="${f.step}" min="${f.min}" data-mo="${f.k}" />
                <button type="button" class="mo-pm" data-inc="${f.k}" data-step="${f.step}" aria-label="več">+</button>
              </div>
              ${f.k === 'post_spacing' && WS_SPACING_PRESET[MO.system] ? `
              <div class="mo-sp">
                ${WS_SPACING_PRESET[MO.system].list.map((v) => `
                  <button type="button" class="${Number(d.post_spacing) === v ? 'on' : ''} ${v === WS_SPACING_PRESET[MO.system].ok ? 'rec' : ''}"
                          data-sp="${v}">${v} cm${v === WS_SPACING_PRESET[MO.system].ok ? ' <em>predlog</em>' : ''}</button>`).join('')}
              </div>
              <div class="mo-sp-note">${esc(WS_SPACING_PRESET[MO.system].note)}</div>` : ''}
            </div>`).join('')}
          ${MO.system === 'ograja' ? `
          <div class="mo-field span2">
            <label>Na kaj pritrjuješ? (podlaga)</label>
            <select class="input" data-mo="support">
              <option value="ravne" ${d.support !== 'okrogle' ? 'selected' : ''}>Ravne površine — pravokotne cevi, letve</option>
              <option value="okrogle" ${d.support === 'okrogle' ? 'selected' : ''}>Okrogle cevi</option>
            </select>
          </div>
          <div class="mo-field span2">
            <label>Korito na ograji?</label>
            <select class="input" data-mo="trough">
              <option value="ne" ${d.trough !== 'da' ? 'selected' : ''}>Brez korita</option>
              <option value="da" ${d.trough === 'da' ? 'selected' : ''}>Da — korito (kovinska konstrukcija na 70 cm)</option>
            </select>
          </div>` : ''}
          ${(MO.offcuts && MO.offcuts.count) ? `
          <div class="mo-field span2">
            <label class="mo-switch">
              <input type="checkbox" data-mo="use_offcuts" ${d.use_offcuts ? 'checked' : ''} />
              <span>Uporabi odrezke s police (${MO.offcuts.count} kosov · ${(MO.offcuts.mm / 1000).toFixed(1).replace('.', ',')} m)</span>
            </label>
            <div class="mo-sp-note">Odrezki istega profila se porabijo pred novo palico — manj naročenega materiala.</div>
          </div>` : ''}
          <div class="mo-field span2">
            <label>Naziv / naročilo</label>
            <input class="input" type="text" data-mo="title" value="${esc(MO.title || `${wsSys(MO.system).label} – ${new Date().toLocaleDateString('sl-SI')}`)}" placeholder="npr. Terasa 34 m² – Zupan" />
          </div>
          <div class="mo-field span2">
            <label>Naročilo (neobvezno)</label>
            <select class="input" data-mo="project_id">
              <option value="">— brez —</option>
              ${MO.projects.map((p) => `<option value="${p.id}" ${String(MO.project_id) === String(p.id) ? 'selected' : ''}>${esc(p.title)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="mo-actions">
          <button class="btn btn-ghost" data-goto="1">← Nazaj</button>
          <button class="btn btn-primary btn-lg" data-goto="3">Naprej: preveri →</button>
        </div>
      </div>
      <div class="card mo-card mo-preview">
        <div class="card-head"><h3>Predogled</h3><span class="muted" id="mo-prev-hint">risba se riše sproti</span></div>
        <div id="mo-preview">${moPreviewSvg()}</div>
        <div id="mo-sum">${moSummary()}</div>
      </div>
    </div>`;
}

function moModel() {
  const d = { ...moEnsure(), system: MO.system };
  try { return wsCompute(d); } catch (e) { return null; }
}

function moPreviewSvg() {
  const m = moModel();
  if (!m) return '<div class="empty">Vnesi mere.</div>';
  return `<div class="mo-mini">${wsMiniSvg(m)}</div>`;
}

function moSummary() {
  const m = moModel();
  if (!m) return '';
  const fx = (m.fx || []).map((f) => `${wsFx(f.k).code} <b>${moNum(f.qty)}</b>`).join(' · ');
  return `
    <div class="mo-kpi">
      <div><span>Kosov</span><b>${moNum(m.piecesCount)}</b></div>
      <div><span>Palic</span><b>${moNum(m.barsCount)}</b></div>
      <div><span>Masa</span><b>${moNum(Math.round(m.kg))} kg</b></div>
      <div><span>Skupaj</span><b>${money(m.total)}</b></div>
    </div>
    <div class="mo-yield">
      <div class="mo-yield-bar"><i style="width:${Math.max(2, Math.min(100, Math.round(m.yieldPct || 0)))}%"></i></div>
      <div class="mo-yield-tx">
        <b>${moNum(Math.round(m.yieldPct || 0))} % izkoristek</b>
        <span>ostanki ${m.remnantMm ? `${(m.remnantMm / 1000).toFixed(1).replace('.', ',')} m` : '—'} · odpadek ${(m.scrapPct || 0).toFixed(1).replace('.', ',')} %</span>
      </div>
    </div>
    ${m.offcutBars ? `<div class="mo-yield-note">Iz police: ${m.offcutBars} ${m.offcutBars === 1 ? 'odrezek' : 'odrezkov'} · ${(m.offcutMm / 1000).toFixed(1).replace('.', ',')} m porabljenega materiala</div>` : ''}
    <div class="mo-fxline"><span>Pritrdila:</span> ${fx || '—'}</div>
    ${(m.warning || []).length ? `<div class="mo-warn">${m.warning.map((w) => `⚠ ${esc(w)}`).join('<br>')}</div>` : ''}`;
}

// ── korak 3: preveri + pritrdila + natisni ─────────────────────────────────
function moStep3() {
  const m = moModel();
  const checks = MO_CHECKS[MO.system] || [];
  const allChecked = checks.every((c, i) => MO.checks[MO.system + i]);
  const fx = (m && m.fx) || [];
  return `
    <div class="mo-two">
      <div class="card mo-card">
        <div class="card-head"><h3>Preveri na objektu</h3><span class="muted">kljukice so pogoj za zaključek</span></div>
        <div class="mo-checks">
          ${checks.map((c, i) => `
            <label class="mo-check ${MO.checks[MO.system + i] ? 'on' : ''}">
              <input type="checkbox" data-check="${MO.system + i}" ${MO.checks[MO.system + i] ? 'checked' : ''} />
              <span>${esc(c)}</span>
            </label>`).join('')}
        </div>
        <div class="card-head" style="margin-top:14px"><h3>Pritrdila — pokaži mi</h3><span class="muted">klikni vrstico</span></div>
        <div class="mo-fxlist">
          ${fx.length ? fx.map((f) => {
            const def = (typeof FAS !== 'undefined' && FAS.get(f.k))
              ? { ...wsFx(f.k), where: FAS.get(f.k).where, step: FAS.get(f.k).step, drill: FAS.get(f.k).drill }
              : wsFx(f.k);
            const open = MO.fx === f.k;
            const tipText = (typeof FAS !== 'undefined' && FAS.tip(f.k)) || MO_TIP[f.k] || '';
            return `<div class="mo-fxrow ${open ? 'open' : ''}">
              <button class="mo-fxbtn" data-fx="${f.k}">
                <span class="code">${def.code}</span>
                <span class="lbl">${esc(def.label)} · ${esc(def.step)}</span>
                <span class="qty">${moNum(f.qty)}×</span>
                <span class="chev">${open ? '▾' : '▸'}</span>
              </button>
              ${open ? `<div class="mo-fxcard">
                <div class="mo-fxtext">
                  <p><b>Kje:</b> ${esc(def.where)}</p>
                  <p><b>Razmak:</b> ${esc(def.step)}</p>
                  <p><b>Sveder:</b> ${esc(def.drill)}</p>
                  <p>${esc(tipText)}</p>
                </div>
                <div class="mo-fxdraw"><svg viewBox="0 0 214 124" width="214" height="124" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Detajl pritrditve">${wsDetailA(0, 0, 210, 120, m)}</svg></div>
              </div>` : ''}
            </div>`;
          }).join('') : '<div class="empty">Za ta sistem ni pritrdil.</div>'}
        </div>
        <div class="mo-actions">
          <button class="btn btn-ghost" data-goto="2">← Nazaj na mere</button>
          <button class="btn btn-primary btn-lg" id="mo-finish" ${allChecked ? '' : 'disabled'}
                  title="${allChecked ? '' : 'Najprej potrdi vse kljukice'}">Zaključi in shrani</button>
        </div>
        ${allChecked ? '' : '<p class="mo-hint">Najprej potrdi vse kljukice — tako na objektu ne pozabiš ničesar.</p>'}
      </div>
      <div class="card mo-card mo-preview">
        <div class="card-head"><h3>Risba</h3><span class="muted">${esc(wsSys(MO.system).label)}</span></div>
        <div id="mo-preview">${moPreviewSvg()}</div>
        <div id="mo-sum">${moSummary()}</div>
        <div class="mo-actions mo-actions-col">
          <button class="btn btn-ghost btn-block btn-lg" id="mo-spec">Specifikacija — natisni / shrani PDF</button>
          <button class="btn btn-ghost btn-block" id="mo-spec-html">Prenesi specifikacijo (HTML, brez signala)</button>
          <button class="btn btn-ghost btn-block" id="mo-labels">Etikete kosov (A4)</button>
          <button class="btn btn-ghost btn-block btn-lg" id="mo-print">Natisni risbo A4</button>
          <button class="btn btn-ghost btn-block" id="mo-svg">Prenesi SVG (deluje tudi brez signala)</button>
          <button class="btn btn-ghost btn-block" id="mo-copy">Kopiraj povzetek</button>
        </div>
      </div>
    </div>
    ${moRulesCard(m)}
    ${moResumeCard()}`;
}

// ── osveževanje brez ponovnega risanja celotne strani ─────────────────────
function moRefresh() {
  const p = document.getElementById('mo-preview');
  if (p) p.innerHTML = moPreviewSvg();
  const s = document.getElementById('mo-sum');
  if (s) s.innerHTML = moSummary();
  const hint = document.getElementById('mo-prev-hint');
  if (hint) {
    const m = moModel();
    hint.textContent = m ? `${moNum(m.piecesCount)} kosov · ${moNum(m.barsCount)} palic` : '';
  }
}

function moGo(step) {
  MO.step = Math.max(1, Math.min(3, Number(step) || 1));
  const steps = document.getElementById('mo-steps');
  if (steps) {
    [...steps.querySelectorAll('.mo-step')].forEach((li, i) => {
      li.classList.toggle('on', MO.step === i + 1);
      li.classList.toggle('done', MO.step > i + 1);
      const n = li.querySelector('.n');
      if (n) n.textContent = MO.step > i + 1 ? '✓' : String(i + 1);
    });
  }
  const body = document.getElementById('mo-body');
  if (body) {
    body.innerHTML = moBody();
    moBindBody();
    moBindResume();
    if (MO.step === 1) moRecentList();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function moBind() {
  document.querySelectorAll('#mo-steps .mo-step').forEach((li) => {
    li.addEventListener('click', () => {
      // nazaj je vedno dovoljeno; naprej le, če so mere vnesene
      const target = Number(li.dataset.step);
      if (target > MO.step) { const m = moModel(); if (!m) return; }
      moGo(target);
    });
  });
  const reset = document.getElementById('mo-reset');
  if (reset) reset.addEventListener('click', () => {
    MO.d = wsDefaults(MO.system); MO.checks = {}; MO.fx = null; MO.saved = null;
    moGo(1); toast('Začeto znova.', 'ok');
  });
  moBindBody();
  moBindResume();
  if (MO.step === 1) moRecentList();
}

function moBindBody() {
  const body = document.getElementById('mo-body');
  if (!body) return;
  // korak 1 — sistem
  body.querySelectorAll('[data-sys]').forEach((b) => {
    b.addEventListener('click', () => {
      MO.system = b.dataset.sys;
      MO.d = wsDefaults(MO.system);
      MO.checks = {}; MO.fx = null;
      moGo(2);
    });
  });
  // korak 2 — vnos mer
  body.querySelectorAll('[data-mo]').forEach((el) => {
    el.addEventListener('input', () => {
      const k = el.dataset.mo;
      if (k === 'title') MO.title = el.value;
      else if (k === 'project_id') MO.project_id = el.value;
      else if (el.type === 'checkbox') { MO.d[k] = el.checked; moRefresh(); }
      else if (el.tagName === 'SELECT') { MO.d[k] = el.value; moRefresh(); }
      else { MO.d[k] = Number(el.value) || 0; moRefresh(); }
    });
    el.addEventListener('change', () => { if (el.dataset.mo === 'title') MO.title = el.value; });
  });
  body.querySelectorAll('[data-sp]').forEach((b) => {
    b.addEventListener('click', () => {
      const v = Number(b.dataset.sp);
      MO.d.post_spacing = v;
      const inp = body.querySelector('input[data-mo="post_spacing"]');
      if (inp) inp.value = v;
      body.querySelectorAll('[data-sp]').forEach((x) => x.classList.toggle('on', Number(x.dataset.sp) === v));
      moRefresh();
    });
  });
  body.querySelectorAll('[data-inc],[data-dec]').forEach((b) => {
    b.addEventListener('click', () => {
      const inc = b.dataset.inc, dec = b.dataset.dec;
      const k = inc || dec;
      const step = Number(b.dataset.step) || 1;
      const cur = Number(MO.d[k]) || 0;
      const next = Math.max(0, cur + (inc ? step : -step));
      MO.d[k] = next;
      const inp = body.querySelector(`input[data-mo="${k}"]`);
      if (inp) inp.value = next;
      moRefresh();
    });
  });
  // navigacija
  body.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => moGo(b.dataset.goto)));
  // korak 3 — kljukice
  body.querySelectorAll('[data-check]').forEach((c) => {
    c.addEventListener('change', () => {
      MO.checks[c.dataset.check] = c.checked;
      const all = (MO_CHECKS[MO.system] || []).every((x, i) => MO.checks[MO.system + i]);
      const fin = document.getElementById('mo-finish');
      if (fin) fin.disabled = !all;
      const hint = body.querySelector('.mo-hint');
      if (hint) hint.style.display = all ? 'none' : '';
      c.closest('.mo-check')?.classList.toggle('on', c.checked);
    });
  });
  // »pokaži mi«
  body.querySelectorAll('[data-fx]').forEach((b) => {
    b.addEventListener('click', () => {
      MO.fx = MO.fx === b.dataset.fx ? null : b.dataset.fx;
      const box = document.getElementById('mo-body');
      if (box) { box.innerHTML = moBody(); moBindBody(); moBindResume(); if (MO.step === 1) moRecentList(); }
    });
  });
  // zaključek, tisk, izvoz
  const fin = document.getElementById('mo-finish');
  if (fin) fin.addEventListener('click', moSave);
  const sp = document.getElementById('mo-spec');
  if (sp) sp.addEventListener('click', moSpecPrint);
  const sph = document.getElementById('mo-spec-html');
  if (sph) sph.addEventListener('click', moSpecDownload);
  const lb = document.getElementById('mo-labels');
  if (lb) lb.addEventListener('click', moLabelsPrint);
  const pr = document.getElementById('mo-print');
  if (pr) pr.addEventListener('click', moPrint);
  const sv = document.getElementById('mo-svg');
  if (sv) sv.addEventListener('click', moDownload);
  const cp = document.getElementById('mo-copy');
  if (cp) cp.addEventListener('click', moCopy);
}

// ── pravila WoodCore + naročilo po pakiranjih (v3.26) ──────────────────────
function moRulesCard(m) {
  if (!m || !m.rules) return '';
  const bad = m.rules.filter((r) => r.ok === false).length;
  const minor = (m.order || []).filter((l) => l.minor);
  return `
    <div class="card mo-card mo-rulescard">
      <div class="card-head">
        <h3>Pravila WoodCore</h3>
        <span class="muted">${bad ? `${bad} ${bad === 1 ? 'opozorilo' : 'opozorila'}` : 'vse preverjeno'}</span>
      </div>
      <div class="mo-rules">
        ${m.rules.map((r) => `
          <div class="mo-rule ${r.ok === false ? 'bad' : 'ok'}">
            <span class="ico">${r.ok === false ? '⚠' : '✓'}</span>
            <div class="tx">
              <b>${esc(r.label)}</b>
              <span>${esc(r.text)}</span>
              ${r.rule ? `<em>${esc(r.rule)}</em>` : ''}
            </div>
          </div>`).join('')}
      </div>
      <div class="card-head" style="margin-top:16px">
        <h3>Naročilo materiala</h3>
        <span class="muted">† pakiranje je predpostavka — potrdi pri dobavitelju</span>
      </div>
      <table class="mo-order">
        <thead><tr><th>Koda</th><th>Artikel</th><th class="r">Min.</th><th class="r">Naroči</th></tr></thead>
        <tbody>
          ${(m.order || []).map((l) => `
            <tr>
              <td class="c">${esc(l.code || '—')}</td>
              <td>${esc(l.name)}${l.assumed ? ' <sup>†</sup>' : ''}${l.minor ? `<div class="mut">${esc(l.packText)}</div>` : ''}</td>
              <td class="r">${moNum(l.qty)}</td>
              <td class="r"><b>${moNum(l.order)}</b></td>
            </tr>`).join('')}
        </tbody>
      </table>
      <div class="mo-ship">
        <div><span>Palic</span><b>${moNum(m.shipBars || 0)}</b></div>
        <div><span>Masa palic</span><b>${moNum(Math.round(m.shipKg || 0))} kg</b></div>
        <div><span>Drobnih postavk</span><b>${moNum(minor.length)}</b></div>
      </div>
      <p class="mo-hint">Masa je masa palic; drobni material (vijaki, spone) ni vračunan.
         Pravila preverjajo objavljena navodila WoodCore — niso statični izračun.</p>
    </div>`;
}

// ── dejanja ────────────────────────────────────────────────────────────────
function moDrawing() {
  const d = {
    ...moEnsure(),
    system: MO.system,
    title: MO.title || `${wsSys(MO.system).label} – ${new Date().toLocaleDateString('sl-SI')}`,
    project_id: MO.project_id || '',
  };
  return { d, m: wsCompute(d) };
}

// ── v3.28: shrani in nadaljuj (koda) ───────────────────────────────────────

function moResumeCard() {
  const code = MO.resumeCode;
  return `
    <div class="card mo-card mo-resume-card" id="mo-resume-card">
      <div class="card-head">
        <h3>Shrani in nadaljuj</h3>
        <span class="muted">prekini na terenu — nadaljuj v pisarni</span>
      </div>
      <div id="mo-resume-body" class="mo-resume-body">
        ${code ? `
          <div class="mo-code-big">${esc(code)}</div>
          <div class="mo-code-actions">
            <button class="btn btn-primary" id="mo-code-copy">Kopiraj kodo</button>
            <button class="btn btn-ghost" id="mo-save-again">Posodobi shranjeno</button>
          </div>
          <p class="mo-hint">Kodo vpiši v pisarni ali na drugem telefonu: <b>Način Monter → Nadaljuj s kodo</b>. Velja tudi brez signala, če si shranil tudi specifikacijo.</p>`
        : `
          <p class="mo-resume-lead">Shrani trenutne mere, kljukice in naročilo. Dobiš <b>kodo s šestimi znaki</b>, s katero delo odpreš v pisarni — brez prepisovanja mer.</p>
          <button class="btn btn-primary btn-lg btn-block" id="mo-save">Shrani in nadaljuj →</button>`}
      </div>
    </div>`;
}

function moResumePanel(code) {
  const body = document.getElementById('mo-resume-body');
  if (!body) return;
  const card = document.getElementById('mo-resume-card');
  MO.resumeCode = code;
  if (card) {
    const head = card.querySelector('.card-head .muted');
    if (head) head.textContent = 'shranjeno · ' + new Date().toLocaleTimeString('sl-SI', { hour: '2-digit', minute: '2-digit' });
  }
  body.innerHTML = `
    <div class="mo-code-big">${esc(code)}</div>
    <div class="mo-code-actions">
      <button class="btn btn-primary" id="mo-code-copy">Kopiraj kodo</button>
      <button class="btn btn-ghost" id="mo-save-again">Posodobi shranjeno</button>
    </div>
    <p class="mo-hint">Kodo vpiši v pisarni ali na drugem telefonu: <b>Način Monter → Nadaljuj s kodo</b>.</p>`;
  moBindResume();
}

function moResumePayload() {
  const { d, m } = moDrawing();
  if (!m) return null;
  return {
    system: MO.system,
    d: MO.d,
    title: MO.title || d.title,
    project_id: MO.project_id || '',
    checks: MO.checks || {},
    step: MO.step,
    pieces: m.piecesCount,
    kg: Math.round(m.kg),
    saved_at: new Date().toISOString(),
  };
}

async function moResumeSave(btn) {
  const payload = moResumePayload();
  if (!payload) return toast('Najprej vnesi mere.', 'err');
  const { d } = moDrawing();
  if (btn) btn.disabled = true;
  try {
    const r = await api('/monter/resume', {
      method: 'POST',
      body: { title: d.title, system: MO.system, payload, code: MO.resumeCode || '' },
      offlineLabel: 'koda za nadaljevanje',
    });
    if (r && r.queued) { toast('Ni povezave — koda nastane, ko se telefon poveže s pisarno.', 'warn'); return; }
    if (!r || !r.code) throw new Error('Kode ni bilo mogoče dobiti.');
    moResumePanel(r.code);
    toast('Shranjeno. Koda: ' + r.code, 'ok');
  } catch (e) {
    toast(e.message || 'Shranjevanje ni uspelo.', 'err');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function moResumeOpen(raw) {
  const input = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');   // pomišljaj ni obvezen
  if (input.length !== 6) return toast('Koda ima 6 znakov, na primer K7M-4Q2.', 'err');
  const btns = [...document.querySelectorAll('#mo-code-go')];
  btns.forEach((b) => { b.disabled = true; });
  try {
    const r = await api('/monter/resume/' + encodeURIComponent(input));
    let p = {};
    try { p = JSON.parse(r.payload || '{}'); } catch (e) { p = {}; }
    const sys = WS_SYSTEMS[p.system] ? p.system : (WS_SYSTEMS[r.system] ? r.system : 'terasa');
    MO.system = sys;
    MO.d = { ...wsDefaults(sys), ...(p.d || {}), _sys: sys };
    MO.title = p.title || r.title || '';
    MO.project_id = p.project_id || '';
    MO.checks = p.checks || {};
    MO.fx = null; MO.saved = null; MO.resumeCode = r.code;
    toast('Nadaljuješ s kodo ' + r.code + ' — mere so naložene.', 'ok');
    moGo(Number(p.step) === 3 ? 3 : 2);
  } catch (e) {
    toast(e.message || 'Kode ni bilo mogoče odpreti.', 'err');
  } finally {
    btns.forEach((b) => { b.disabled = false; });
  }
}

async function moRecentList() {
  const box = document.getElementById('mo-recent');
  if (!box) return;
  try {
    const rows = await api('/monter/resume');
    const mine = (rows || []).filter((r) => r && r.code).slice(0, 3);
    if (!mine.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="mo-recent-t">Zadnje shranjeno</div>` + mine.map((r) => `
      <button class="mo-recent-row" data-code="${esc(r.code)}">
        <b>${esc(r.code)}</b>
        <span>${esc(r.title || wsSys(r.system || 'terasa').label)}</span>
        <em>${esc(String(r.updated_at || '').slice(0, 16).replace('T', ' '))}</em>
      </button>`).join('');
    box.querySelectorAll('[data-code]').forEach((b) => b.addEventListener('click', () => moResumeOpen(b.dataset.code)));
  } catch (e) { box.innerHTML = ''; }
}

function moBindResume() {
  const sv = document.getElementById('mo-save');
  if (sv) sv.addEventListener('click', () => moResumeSave(sv));
  const sv2 = document.getElementById('mo-save-again');
  if (sv2) sv2.addEventListener('click', () => moResumeSave(sv2));
  const cp = document.getElementById('mo-code-copy');
  if (cp) cp.addEventListener('click', async () => {
    const code = MO.resumeCode || '';
    try { await navigator.clipboard.writeText(code); toast('Koda ' + code + ' je kopirana.', 'ok'); }
    catch (e) { toast('Koda: ' + code, 'ok'); }
  });
  const go = document.getElementById('mo-code-go');
  if (go) go.addEventListener('click', () => moResumeOpen(document.getElementById('mo-code-in').value));
  const inp = document.getElementById('mo-code-in');
  if (inp) {
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); moResumeOpen(inp.value); } });
    inp.addEventListener('input', () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 7); });
  }
}

// v3.27: podatki, ki jih specifikacija potrebuje (naročilo, kupec, monter)
function moSpecCtx() {
  const proj = (S.data && S.data.projects || []).find((p) => String(p.id) === String(MO.project_id));
  const client = (S.data && S.data.clients || []).find((c) => String(c.id) === String(proj && proj.client_id));
  const u = (S.user && (S.user.name || S.user.email)) || '';
  return { project: proj ? proj.title : '', client: client ? client.name : '', monter: u };
}

function moSpecPrint() {
  const { d, m } = moDrawing();
  if (!m) return toast('Najprej vnesi mere.', 'err');
  wsPrintSpec(d, m, moSpecCtx());
  toast('Specifikacija je odprta — v pogovoru za tisk izberi »Shrani kot PDF«.', 'ok');
}

// v3.29: etikete kosov — iste kode kot na risbi razreza
function moLabelsPrint() {
  const { d, m } = moDrawing();
  if (!m) return toast('Najprej vnesi mere.', 'err');
  const items = wsLabelItems(m);
  if (!items.length) return toast('Za ta sistem ni kosov za etikete.', 'err');
  wsPrintLabels(d, m, { code: wsSpecCode(d, m) });
  toast('Etikete so odprte — natisni na samolepilne liste (3 × 7 na A4).', 'ok');
}

function moSpecDownload() {
  const { d, m } = moDrawing();
  if (!m) return toast('Najprej vnesi mere.', 'err');
  wsDownloadSpec(d, m, moSpecCtx());
}

function moPrint() {
  const { d, m } = moDrawing();
  const svg = buildWorkshopSvg(d, m);
  if (typeof wsPrintSvg === 'function') { wsPrintSvg(svg, d.title); return; }
  const w = window.open('', '_blank');
  if (w) { w.document.write(`<body style="margin:0">${svg}</body>`); w.print(); }
}

function moDownload() {
  const { d, m } = moDrawing();
  const svg = buildWorkshopSvg(d, m);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${(d.title || 'risba').replace(/[^\wčšžćđ\- ]+/gi, '').trim().replace(/\s+/g, '-')}.svg`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Risba je prenesena — na telefonu jo odpreš brez signala.', 'ok');
}

function moCopy() {
  const { d, m } = moDrawing();
  const fx = (m.fx || []).map((f) => `${wsFx(f.k).code} ${moNum(f.qty)}×`).join(', ');
  const lines = [
    `ROKSAL · ${wsSys(MO.system).label} — ${d.title}`,
    m.kind === 'fence' ? `Mere: ${Math.round(m.Wmm / 10)} × ${Math.round(m.Hmm / 10)} cm, stebri na ${Math.round(Number(d.post_spacing))} cm`
      : m.kind === 'stairs' ? `Mere: ${m.n} stopnic ${m.rise}/${m.tread} cm, širina ${m.Wcm} cm`
      : m.kind === 'bench' ? `Mere: ${m.Lcm} × ${m.seatH} × ${m.depth} cm${m.back ? `, naslon ${m.back} cm` : ', brez naslona'}`
      : `Mere: ${Math.round(m.Wmm / 10)} × ${Math.round((m.Dmm || m.Hmm) / 10)} cm`,
    `Material: ${moNum(m.piecesCount)} kosov · ${moNum(m.barsCount)} palic · ${moNum(Math.round(m.kg))} kg · ${money(m.total)}`,
    `Pritrdila: ${fx || '—'}`,
    `Razrez: ${Object.keys(m.bars).map((k) => `${m.bars[k].profile.code} ×${m.bars[k].totalPieces}`).join(', ')}`,
    `Pravila: ${(m.rules || []).filter((r) => r.ok === false).map((r) => '⚠ ' + r.label).join('; ') || 'vse preverjeno ✓'}`,
    `Naroči: ${(m.order || []).filter((l) => l.minor).map((l) => `${l.code} ${l.order}`).join(', ') || '—'} · masa palic ${moNum(Math.round(m.shipKg || 0))} kg`,
  ];
  const text = lines.join('\n');
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast('Povzetek je v odložišču.', 'ok')).catch(() => toast('Kopiranje ni uspelo.', 'warn'));
  else toast('Kopiranje ni podprto v tem brskalniku.', 'warn');
}

async function moSave() {
  const { d, m } = moDrawing();
  const payload = {
    ...d,
    status: 'osnutek',
    rev: 1,
    segments: JSON.stringify([]),
    rev_log: [{ rev: 1, at: new Date().toISOString().slice(0, 16).replace('T', ' '), by: (S.user && S.user.name) || '', note: 'vnos v načinu Monter', changes: [], diff: {} }],
  };
  const btn = document.getElementById('mo-finish');
  if (btn) { btn.disabled = true; btn.textContent = 'Shranjujem …'; }
  try {
    const saved = await api('/drawings', { method: 'POST', body: payload });
    S.data.drawings = [saved, ...(S.data.drawings || [])];
    MO.saved = saved;
    toast(`Načrt je shranjen — ${moNum(m.piecesCount)} kosov, ${moNum(m.barsCount)} palic. Risba čaka v Delavnici.`, 'ok');
    if (btn) { btn.textContent = 'Shranjeno ✓'; }
    setTimeout(() => { location.hash = '#/workshop'; }, 900);
  } catch (e) {
    if (btn) { btn.disabled = false; btn.textContent = 'Zaključi in shrani'; }
    toast('Shranjevanje ni uspelo: ' + (e.message || 'napaka'), 'err');
  }
}
