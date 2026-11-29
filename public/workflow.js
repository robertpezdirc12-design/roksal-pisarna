/* ─── Roksal · Potek objekta — 8 korakov tehničnega paketa (v3.15) ───────────
   Ena kartica na naročilo: kje smo, kaj manjka in kaj je naslednje dejanje.
   Vsak korak ima kontrolo (zeleno / oranžno / rdeče) in natanko en gumb.
   Rdeč korak pomeni »tu se ustavi« — kdor koli odpre naročilo, v treh sekundah
   ve, kaj blokira izdelavo.                                                  */

const TP_STEPS = [
  { n: 1, key: 'izmera', label: 'Izmera', who: 'Nina / Rok' },
  { n: 2, key: 'skica', label: 'Skica', who: 'monter' },
  { n: 3, key: 'nacrt', label: 'Načrt', who: 'pisarna' },
  { n: 4, key: 'kosovnica', label: 'Kosovnica', who: 'pisarna' },
  { n: 5, key: 'ponudba', label: 'Ponudba', who: 'prodaja' },
  { n: 6, key: 'narocilnica', label: 'Naročilnica / razrez', who: 'delavnica' },
  { n: 7, key: 'montaza', label: 'Montaža', who: 'monter' },
  { n: 8, key: 'prevzem', label: 'Prevzem → garancija', who: 'pisarna' },
];

const TP_STATE = {
  ok: { label: 'v redu', cls: 'is-ok' },
  warn: { label: 'preveri', cls: 'is-warn' },
  bad: { label: 'ustavi', cls: 'is-bad' },
  todo: { label: 'še ni', cls: 'is-todo' },
  na: { label: 'ni potrebno', cls: 'is-na' },
};

const tpNum = (v) => Number(v) || 0;
const tpJson = (v, def) => {
  if (Array.isArray(v)) return v;
  try { const o = JSON.parse(v || ''); return Array.isArray(o) ? o : def; } catch (e) { return def; }
};
const tpDate = (s) => {
  if (!s) return '';
  const d = new Date(String(s).length <= 10 ? String(s) + 'T00:00:00' : String(s).replace(' ', 'T'));
  return isNaN(d.getTime()) ? String(s) : d.toLocaleDateString('sl-SI');
};

async function tpLoad() {
  const need = ['projects', 'clients', 'measurements', 'drawings', 'sketches', 'quotes', 'purchase_orders', 'schedule', 'field_reports'];
  await Promise.all(need.map((n) => (S.data[n] ? null : loadResource(n).catch(() => {}))));
}

// kje se ustavi: najprej rdeč (blokira), sicer prvi korak, ki ni v redu
function tpStuck(steps) {
  const bad = steps.filter((s) => s.state === 'bad').sort((a, b) => a.n - b.n)[0];
  if (bad) return bad;
  return steps.find((s) => s.state !== 'ok' && s.state !== 'na') || null;
}

// ── izračun 8 korakov za eno naročilo ──────────────────────────────────────
function tpSteps(projectId) {
  const pid = Number(projectId);
  const meas = (S.data.measurements || []).filter((m) => Number(m.project_id) === pid);
  const skcs = (S.data.sketches || []).filter((s) => Number(s.project_id) === pid);
  const draws = (S.data.drawings || []).filter((d) => Number(d.project_id) === pid);
  const quotes = (S.data.quotes || []).filter((q) => Number(q.project_id) === pid);
  const pos = (S.data.purchase_orders || []).filter((p) => Number(p.project_id) === pid);
  const sch = (S.data.schedule || []).filter((s) => Number(s.project_id) === pid);
  const reps = (S.data.field_reports || []).filter((r) => Number(r.project_id) === pid);
  const issued = draws.filter((d) => !!d.issued_at && ['izdan', 'izdelava', 'zakljucen'].includes(String(d.status)));
  // glavni načrt: izdan, sicer najnovejši — vse kontrole gledajo njega
  const dMain = issued.slice().sort((a, b) => tpNum(b.id) - tpNum(a.id))[0]
    || draws.slice().sort((a, b) => tpNum(b.id) - tpNum(a.id))[0] || null;
  const drawIds = draws.map((d) => Number(d.id));
  const steps = [];

  // 1 — IZMERA
  {
    const checks = [];
    const m = meas[0] || null;
    checks.push({ label: 'izmera obstaja', ok: !!m, hint: m ? m.title : 'ni izmere za to naročilo' });
    const checked = meas.some((x) => tpNum(x.accuracy_pct) > 0 && x.checked_at);
    const best = meas.slice().sort((a, b) => tpNum(a.accuracy_pct) - tpNum(b.accuracy_pct))[0];
    checks.push({
      label: 'kontrolna mera', ok: checked,
      hint: checked ? `odstopanje ±${String(tpNum(best.accuracy_pct)).replace('.', ',')} %` : 'ni preverjene kontrolne mere',
    });
    const segs = meas.some((x) => tpJson(x.segments, []).length > 1);
    const outline = meas.some((x) => tpJson(x.outline, []).length >= 3);
    checks.push({
      label: 'odseki označeni', ok: segs || outline,
      hint: segs ? 'odseki A/B/C …' : outline ? 'obris narisan' : 'brez obrisa — mere samo iz števil',
    });
    const state = !m ? 'todo' : checks.every((c) => c.ok) ? 'ok' : checks[0].ok ? 'warn' : 'todo';
    steps.push({ ...TP_STEPS[0], state, checks, action: { label: m ? 'Odpri izmere' : 'Nova izmera', href: '#/measure' } });
  }

  // 2 — SKICA
  {
    const sk = skcs[0] || null;
    const elements = sk ? tpJson(sk.elements, []).length : 0;
    const reviewed = skcs.some((x) => String(x.status) === 'pregled');
    const checks = [
      { label: 'skica obstaja', ok: !!sk, hint: sk ? (sk.title || 'skica') : 'ni skice' },
      { label: 'elementi vneseni', ok: elements > 0, hint: elements ? `${elements} elementov` : 'brez elementov (vrata, jaški, ovire)' },
      { label: 'pregledana v pisarni', ok: reviewed, hint: reviewed ? 'pregledano' : 'še ni pregledana' },
    ];
    const state = !sk ? 'todo' : (checks[1].ok && reviewed) ? 'ok' : 'warn';
    steps.push({ ...TP_STEPS[1], state, checks, action: { label: sk ? 'Odpri skice' : 'Nova skica', href: '#/sketch' } });
  }

  // 3 — NAČRT
  {
    const d = dMain;
    const rev = d ? tpNum(d.rev) || 1 : 0;
    const complete = d && tpNum(d.height_cm) > 0 && tpNum(d.post_spacing) > 0 && !!d.board_dir;
    const checks = [
      { label: 'načrt obstaja', ok: !!d, hint: d ? `${d.title} · R${rev}` : 'ni delavniškega načrta' },
      { label: 'sistem, višina, razmik, smer desk', ok: !!complete, hint: complete ? `${d.height_cm} cm · razmik ${d.post_spacing} cm · ${d.board_dir === 'pokoncno' ? 'pokončno' : 'vzdolžno'}` : 'manjkajo mere načrta' },
      { label: 'izdan delavnici', ok: issued.length > 0, hint: issued.length ? `R${rev} · ${tpDate(issued[0].issued_at)}` : 'načrt še ni izdan' },
    ];
    const state = !d ? 'todo' : !complete ? 'bad' : issued.length ? 'ok' : 'warn';
    steps.push({ ...TP_STEPS[2], state, checks, action: { label: d ? 'Odpri delavnico' : 'Nov načrt', href: '#/workshop' } });
  }

  // 4 — KOSOVNICA (količine iz risbe, ne dvojno)
  {
    const d = dMain;
    let model = null;
    try { if (d) model = wsCompute(d); } catch (e) { model = null; }
    const waste = model ? Math.round(model.wastePct) : null;
    const qWithout = quotes.filter((q) => !q.drawing_id || !drawIds.includes(Number(q.drawing_id)));
    const checks = [
      { label: 'količine iz risbe', ok: !!model && model.bom.length > 0, hint: model ? `${model.bom.length} postavk iz razrezne liste` : 'ni razrezne liste' },
      { label: 'ni dvojnega vnosa', ok: !qWithout.length, hint: qWithout.length ? `${qWithout.length} ponudb brez povezave na risbo` : 'ponudbe vezane na risbo' },
      { label: 'odpadek pod nadzorom', ok: waste !== null && waste <= 25, hint: waste === null ? 'ni razreza' : `odpad ${waste} %` },
    ];
    const state = !model ? 'todo' : (checks[0].ok && checks[1].ok && checks[2].ok) ? 'ok' : 'warn';
    steps.push({ ...TP_STEPS[3], state, checks, action: { label: 'Odpri risbo in razrez', href: '#/workshop' } });
  }

  // 5 — PONUDBA
  {
    const qPick = quotes.find((x) => String(x.status) === 'sprejeto' || x.accepted_at)
      || quotes.slice().sort((a, b) => tpNum(b.id) - tpNum(a.id))[0] || null;
    const q = qPick;
    const acc = !!q && (String(q.status) === 'sprejeto' || !!q.accepted_at);
    const rej = !!q && String(q.status) === 'zavrnjeno';
    const sent = !!q && (!!q.sent_at || acc);
    const checks = [
      { label: 'ponudba obstaja', ok: !!q, hint: q ? q.number : 'ni ponudbe' },
      { label: 'povezana na risbo', ok: !!q && Number(q.drawing_id) > 0, hint: q && q.drawing_id ? `risba #${q.drawing_id}` : 'brez povezave na risbo' },
      { label: 'poslana stranki', ok: sent, hint: sent ? (q.sent_at ? `poslana ${tpDate(q.sent_at)}` : 'potrjena s strani kupca') : 'še ni poslana' },
      { label: 'odgovor stranke', ok: acc, hint: acc ? 'sprejeta' : rej ? 'zavrnjena' : 'čaka odgovor' },
    ];
    const state = !q ? 'todo' : rej ? 'bad' : acc ? 'ok' : sent ? 'warn' : 'warn';
    steps.push({ ...TP_STEPS[4], state, checks, action: { label: q ? 'Odpri ponudbe' : 'Nova ponudba', href: '#/quotes' } });
  }

  // 6 — NAROČILNICA / RAZREZ
  {
    const po = pos[0] || null;
    const ordered = pos.some((p) => p.ordered_at || ['naroceno', 'prevzeto'].includes(String(p.status)));
    const linked = pos.some((p) => p.drawing_id && drawIds.includes(Number(p.drawing_id)));
    // v3.18: razrez mora biti brez napak (kerf, odpadek, spone, reža)
    let model6 = null;
    try { if (dMain) model6 = wsCompute(dMain); } catch (e) { model6 = null; }
    const badSan = model6 && model6.sanity ? model6.sanity.filter((w) => w.level === 'bad') : [];
    const checks = [
      { label: 'naročilnica za material', ok: !!po, hint: po ? `${po.number || 'brez številke'}` : 'ni naročilnice' },
      { label: 'naročeno po trenutni reviziji', ok: linked, hint: linked ? `povezano na risbo R${tpNum(dMain && dMain.rev) || 1}` : 'naročilnica ni vezana na risbo' },
      { label: 'razrez pripravljen', ok: !!draws.length, hint: draws.length ? 'razrezna lista v risbi' : 'ni razrezne liste' },
      { label: 'razrez brez napak', ok: !!model6 && badSan.length === 0, bad: badSan.length > 0, hint: badSan.length ? badSan[0].text : (model6 ? 'kerf, odpadek in pritrdila v redu' : 'ni razreza') },
    ];
    const state = !draws.length ? 'todo' : badSan.length ? 'bad' : ordered && linked ? 'ok' : po ? 'warn' : 'todo';
    steps.push({ ...TP_STEPS[5], state, checks, action: { label: po ? 'Odpri naročilnice' : 'Pripravi naročilnico', href: '#/orders' } });
  }

  // 7 — MONTAŽA
  {
    const term = sch.slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))[0] || null;
    const done = reps.some((r) => r.finished_at);
    const photos = reps.some((r) => tpJson(r.photos_after, []).length > 0);
    // v3.18: checklist montaže ima meritve z mejami — izven meje blokira prevzem
    const rep = reps.slice().sort((a, b) => tpNum(b.id) - tpNum(a.id))[0] || null;
    let issues = [];
    try { if (rep && typeof fpChecklistIssues === 'function') issues = fpChecklistIssues(rep); } catch (e) { issues = []; }
    // evidenca pred v3.18 nima meritev z mejami — to je opozorilo, ne blokada
    const newSchema = !!rep && tpJson(rep.checklist, []).some((c) => !!c.type);
    const checks = [
      { label: 'termin planiran', ok: !!term, hint: term ? `${tpDate(term.date)} ${term.time || ''}`.trim() : 'ni termina' },
      { label: 'shema + QR pri monterju', ok: issued.length > 0, hint: issued.length ? `izdan načrt R${tpNum(dMain && dMain.rev) || 1} z QR` : 'načrt še ni izdan' },
      { label: 'meritve z mejami', ok: newSchema && issues.length === 0, bad: issues.some((x) => x.kind === 'range'), hint: !rep ? 'ni evidence montaže' : !newSchema ? 'evidenca pred v3.18 — meritve manjkajo' : issues.length ? `${(issues.find((x) => x.kind === 'range') || issues[0]).text}${issues.length > 1 ? ` · še ${issues.length - 1} točk` : ''}` : 'vse vrednosti v mejah' },
      { label: 'poročilo s fotografijami', ok: done && photos, hint: done ? (photos ? 'poročilo in fotografije' : 'poročilo brez fotografij') : 'ni evidence montaže' },
    ];
    // vrednost izven meje blokira; manjkajoča točka je le opozorilo (delo v teku)
    const rangeBad = issues.filter((x) => x.kind === 'range');
    const state = !term ? (sch.length ? 'warn' : 'todo') : (newSchema && rangeBad.length) ? 'bad' : (done && photos && newSchema && !issues.length) ? 'ok' : 'warn';
    steps.push({ ...TP_STEPS[6], state, checks, action: { label: 'Odpri dobave in montaže', href: '#/schedule' } });
  }

  // 8 — PREVZEM → GARANCIJA
  {
    let gar = null;
    try {
      const raw = (typeof store !== 'undefined') ? store.get('roksal_garancija') : null;
      if (raw) gar = JSON.parse(raw);
    } catch (e) { gar = null; }
    const garOk = !!gar && Number(gar.projectId) === pid && !!gar.date;
    const rep = reps.find((r) => r.finished_at) || null;
    const post = meas.some((m) => String(m.status || '').toLowerCase().includes('prevzem'));
    const checks = [
      { label: 'prevzem zaprt', ok: !!rep, hint: rep ? `evidenca ${rep.number || ''} zaključena` : 'ni zaključene evidence montaže' },
      { label: 'garancijski list izdan', ok: garOk, hint: garOk ? `GL ${gar.date}${gar.amount ? ` · ${gar.amount} ${gar.unit}` : ''}` : 'garancijski list še ni pripravljen' },
    ];
    const state = garOk && rep ? 'ok' : garOk || rep ? 'warn' : 'todo';
    steps.push({ ...TP_STEPS[7], state, checks, action: { label: 'Odpri garancijo', href: '#/garancija' } });
  }

  return steps;
}

function tpSummary(steps) {
  const bad = steps.filter((s) => s.state === 'bad').length;
  const warn = steps.filter((s) => s.state === 'warn').length;
  const todo = steps.filter((s) => s.state === 'todo').length;
  const ok = steps.filter((s) => s.state === 'ok').length;
  return { bad, warn, todo, ok, done: ok === steps.length };
}

// pas z osmimi točkami (za sezname)
function tpStrip(steps) {
  return `<span class="tp-strip" title="${esc(steps.map((s) => `${s.n}. ${s.label}: ${(TP_STATE[s.state] || {}).label || s.state}`).join(' · '))}">${
    steps.map((s) => `<i class="tp-dot ${(TP_STATE[s.state] || {}).cls || ''}"></i>`).join('')}</span>`;
}

// ── kartica z 8 koraki (modal) ─────────────────────────────────────────────
function openTechPackCard(projectId) {
  const proj = (S.data.projects || []).find((p) => Number(p.id) === Number(projectId));
  if (!proj) return toast('Naročilo ni najdeno.', 'err');
  const steps = tpSteps(projectId);
  const sum = tpSummary(steps);
  const stuck = tpStuck(steps);
  const client = (S.data.clients || []).find((c) => Number(c.id) === Number(proj.client_id));

  const rowOf = (s) => {
    const st = TP_STATE[s.state] || TP_STATE.todo;
    return `<div class="tp-step ${st.cls}">
      <div class="tp-num">${s.n}</div>
      <div class="tp-main">
        <div class="tp-head">
          <b>${esc(s.label)}</b>
          <span class="tp-who">${esc(s.who)}</span>
          <span class="tp-state ${st.cls}">${esc(st.label)}</span>
        </div>
        <div class="tp-checks">${s.checks.map((c) => `<span class="tp-check ${c.ok ? 'ok' : 'no'}">
            ${c.ok ? '✓' : '✗'} ${esc(c.label)}${c.hint ? `<em>${esc(c.hint)}</em>` : ''}</span>`).join('')}</div>
      </div>
      <a class="btn btn-sm ${s.state === 'bad' || s.state === 'todo' ? 'btn-primary' : 'btn-ghost'}" href="${s.action.href}">${esc(s.action.label)}</a>
    </div>`;
  };

  const m = openModal({
    title: `Tehnični paket · ${proj.title}`,
    subtitle: `${client ? client.name + ' · ' : ''}${proj.address || 'brez naslova'} · ${sum.ok}/8 korakov v redu${sum.bad ? ` · ${sum.bad} blokira` : ''}`,
    size: 'wide',
    body: `<div class="tp-sum ${stuck ? (stuck.state === 'bad' ? 'is-bad' : stuck.state === 'warn' ? 'is-warn' : 'is-todo') : 'is-done'}">
        ${stuck
          ? `<b>Tu se ustavi: ${stuck.n}. ${esc(stuck.label)}</b>
             <span>${esc(((stuck.checks.find((c) => c.bad && !c.ok) || stuck.checks.find((c) => !c.ok)) || {}).label || '')}${(() => { const c = stuck.checks.find((x) => x.bad && !x.ok) || stuck.checks.find((x) => !x.ok); return c && c.hint ? ` — ${esc(c.hint)}` : ''; })()}</span>`
          : `<b>Vseh 8 korakov je v redu</b><span>objekt je pripravljen na izročitev</span>`}
      </div>
      <div class="tp-steps">${steps.map(rowOf).join('')}</div>`,
    footer: `<button class="btn btn-ghost" data-close>Zapri</button>
             <button class="btn btn-primary" id="tp-pack">${icon('file', 15)} Natisni tehnični paket</button>`,
  });
  m.querySelector('#tp-pack').addEventListener('click', () => openTechPack(Number(projectId), {}));
  m.querySelectorAll('.tp-step a[href^="#/"]').forEach((a) => a.addEventListener('click', () => setTimeout(closeModal, 60)));
}

// ── stran »Potek objektov« — en pogled na vsa naročila ────────────────────
async function renderPotek() {
  const view = document.getElementById('view');
  view.innerHTML = skeletonPage();
  await tpLoad();

  const projects = (S.data.projects || []).filter((p) => String(p.status || '') !== 'zakljuceno');
  const rows = projects.map((p) => ({ p, steps: tpSteps(p.id) }))
    .map((x) => ({ ...x, sum: tpSummary(x.steps), stuck: tpStuck(x.steps) }))
    .sort((a, b) => (b.sum.bad - a.sum.bad) || (b.sum.todo - a.sum.todo) || (b.sum.warn - a.sum.warn));

  const all = rows.reduce((acc, r) => ({ bad: acc.bad + r.sum.bad, todo: acc.todo + r.sum.todo, warn: acc.warn + r.sum.warn }), { bad: 0, todo: 0, warn: 0 });

  view.innerHTML = `
    <div class="page-head">
      <div><h2>Potek objektov</h2><p>Osem korakov tehničnega paketa za vsako naročilo — kje se ustavi in kaj je naslednje dejanje.</p></div>
      <div class="actions"><button class="btn btn-ghost" id="tp-refresh">${icon('trend', 16)} Osveži</button></div>
    </div>
    <div class="tp-kpis">
      <div class="tp-kpi ${all.bad ? 'k-bad' : ''}"><div class="n">${all.bad}</div><div class="l">korakov blokira</div></div>
      <div class="tp-kpi"><div class="n">${all.todo}</div><div class="l">še ne začetih</div></div>
      <div class="tp-kpi"><div class="n">${all.warn}</div><div class="l">čaka preveritev</div></div>
      <div class="tp-kpi"><div class="n">${rows.length}</div><div class="l">odprtih naročil</div></div>
    </div>
    ${rows.length ? `<div class="card"><div class="tp-list">${rows.map(({ p, steps, sum, stuck }) => `
        <button class="tp-row" data-tp-project="${p.id}">
          <span class="tp-row-main">
            <b>${esc(p.title || 'brez naziva')}</b>
            <small>${esc(p.address || 'brez naslova')} · ${sum.ok}/8 korakov</small>
          </span>
          ${tpStrip(steps)}
          <span class="tp-row-stuck ${stuck ? (TP_STATE[stuck.state] || {}).cls : 'is-ok'}">
            ${stuck ? `${stuck.n}. ${esc(stuck.label)}` : 'pripravljeno'}
          </span>
          <span class="tp-row-go">${icon('arrow', 14)}</span>
        </button>`).join('')}</div></div>`
      : `<div class="card">${emptyState('folder', 'Ni odprtih naročil', 'Ko ustvarite naročilo, se tu prikaže potek v osmih korakih.', 'Novo naročilo')}</div>`}`;

  view.querySelectorAll('[data-tp-project]').forEach((b) =>
    b.addEventListener('click', () => openTechPackCard(Number(b.dataset.tpProject))));
  const rf = document.getElementById('tp-refresh');
  if (rf) rf.addEventListener('click', () => { S.data.measurements = null; S.data.drawings = null; S.data.sketches = null; S.data.purchase_orders = null; S.data.field_reports = null; renderPotek(); });
}

// ── kartica za Moj dan (pisarna): kaj danes blokira ───────────────────────
async function renderPotekDayCard() {
  try {
    await tpLoad();
    const rows = (S.data.projects || [])
      .filter((p) => String(p.status || '') !== 'zakljuceno')
      .map((p) => ({ p, steps: tpSteps(p.id) }))
      .map((x) => ({ ...x, sum: tpSummary(x.steps), stuck: tpStuck(x.steps) }))
      .filter((x) => x.stuck && (x.stuck.state === 'bad' || x.stuck.state === 'todo' || x.stuck.state === 'warn'))
      .sort((a, b) => (b.sum.bad - a.sum.bad) || (b.sum.todo - a.sum.todo))
      .slice(0, 5);
    const host = document.getElementById('day-tp-host');
    if (!host) return;
    if (!rows.length) { host.innerHTML = ''; return; }
    host.innerHTML = `<div class="day-section"><div class="day-section-head"><h3>Tehnični paket — kje se ustavi</h3>
        <a href="#/potek" class="btn btn-ghost btn-sm">Vsi objekti ${icon('arrow', 13)}</a></div>
        <div class="tp-list is-compact">${rows.map(({ p, steps, stuck }) => `
          <button class="tp-row" data-tp-project="${p.id}">
            <span class="tp-row-main"><b>${esc(p.title || '')}</b><small>${esc((TP_STATE[stuck.state] || {}).label || '')} · ${esc(stuck.label)}</small></span>
            ${tpStrip(steps)}
            <span class="tp-row-go">${icon('arrow', 14)}</span>
          </button>`).join('')}</div></div>`;
    host.querySelectorAll('[data-tp-project]').forEach((b) => b.addEventListener('click', () => openTechPackCard(Number(b.dataset.tpProject))));
  } catch (e) { /* kartica ni nujna — Moj dan mora delovati tudi brez pravic */ }
}
