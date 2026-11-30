/* ─── Roksal · Garancijske prijave (v3.8) ───────────────────────────────────
   Stranka pokliče »deska se je dvignila« — prej je to ostalo v e-pošti ali na
   listku. Zdaj je prijava zapis s številko `GP-letnik-zaporedna`, vezan na
   naročilo in na `GL-` številko garancijskega lista, ki ga je stranka prejela
   ob prevzemu (v3.7). Monter jo odda s terena s fotografijami, pisarna jo
   vzame v obdelavo in zapiše rešitev; vse skupaj se natisne kot zapisnik A4.
   ─────────────────────────────────────────────────────────────────────────── */

const CLAIM_STATUS = {
  nova: { label: 'Nova', cls: 'b-amber' },
  v_obdelavi: { label: 'V obdelavi', cls: 'b-blue' },
  resena: { label: 'Rešena', cls: 'b-green' },
  zavrnjena: { label: 'Zavrnjena', cls: 'b-gray' },
};
const CLAIM_KIND = {
  material: 'Material (deska, profil)',
  montaza: 'Montaža (lega, pritrditev)',
  drugo: 'Drugo',
};

function claimStatus(s) {
  return CLAIM_STATUS[s] || { label: s || '—', cls: 'b-gray' };
}
function claimsAll() {
  return (S.data.warranty_claims || []).slice();
}

/* v3.10: koliko dni je prijava odprta in ali je čas za opomnik */
const CLAIM_REMIND_DAYS = 7;
function claimOpenDays(c) {
  const d = String(c && c.date || '').slice(0, 10);
  const t = Date.parse(d + 'T00:00:00Z');
  if (!Number.isFinite(t)) return 0;
  const today = Date.parse(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
  return Math.max(0, Math.round((today - t) / 86400000));
}
function claimNeedsReminder(c) {
  if (!c || !['nova', 'v_obdelavi'].includes(c.status)) return false;
  const open = claimOpenDays(c);
  if (open < CLAIM_REMIND_DAYS) return false;
  const rem = String(c.reminded_at || '').slice(0, 10);
  if (!rem) return true;
  return Math.round((Date.now() - Date.parse(rem + 'T00:00:00Z')) / 86400000) >= CLAIM_REMIND_DAYS;
}

/* Kartica za nadzorno ploščo pisarne: kaj s terena čaka (v3.9). */
function fieldPulseCard(st) {
  const s = st || {};
  const rows = [
    { key: 'vracila', n: Number(s.vracilaCakajo || 0), t: 'Vračila materiala', d: 'čaka na knjiženje v zalogo', href: '#/materials', icon: 'box' },
    { key: 'prijave', n: Number(s.prijaveOdprte || 0), t: 'Garancijske prijave', d: `${Number(s.prijaveNove || 0)} novih · odprte`, href: '#/garancije', icon: 'alert' },
    { key: 'opomniki', n: Number(s.prijaveOpomnik || 0), t: 'Prijave brez odgovora', d: `${Number(s.prijaveNajstarejsa || 0)} dni najstarejša · pošlji opomnik`, href: '#/garancije', icon: 'clock' },
    { key: 'ponudbe', n: Number(s.ponudbeBrezOdgovora || 0), t: 'Ponudbe brez odgovora', d: `${Number(s.ponudbeNajstarejsa || 0)} dni najstarejša · opomnik`, href: '#/quotes', icon: 'mail' },
    { key: 'racuni', n: Number(s.racuniOpomnik || 0), t: 'Računi za opomnik', d: `${Number(s.racuniNajstarejsi || 0)} dni najstarejša zamuda · lestvica`, href: '#/invoices', icon: 'receipt' },
    { key: 'sporocila', n: Number(s.odprtaSporocila || 0), t: 'Sporočila s terena', d: 'monterji čakajo na odgovor', href: '#/dan', icon: 'bell' },
  ];
  const total = rows.reduce((a, r) => a + r.n, 0);
  return `<div class="card pulse-card">
    <div class="card-head"><div><h3>S terena</h3>
      <p class="sub">${total ? `${total} stvari čaka pisarno` : 'Vse s terena je urejeno'}</p></div>
      <div class="right">${total ? '<span class="badge b-amber">' + total + '</span>' : '<span class="badge b-green">čisto</span>'}</div></div>
    <div class="card-body tight">
      ${rows.map((r) => `<a class="pulse-row ${r.n ? 'on' : ''}" href="${r.href}">
        <span class="pulse-ico">${icon(r.icon, 15)}</span>
        <span class="pulse-main"><b>${esc(r.t)}</b><i>${esc(r.d)}</i></span>
        <span class="pulse-n">${r.n}</span>
      </a>`).join('')}
    </div>
  </div>`;
}

async function renderGarancije() {
  const view = document.getElementById('view');
  view.innerHTML = skeletonPage();
  await loadResource('warranty_claims');
  for (const p of ['projects', 'clients']) { try { await loadResource(p); } catch (e) { /* brez */ } }
  if (!S.ui.claims) S.ui.claims = { filter: '', q: '' };
  const ui = S.ui.claims;

  const analysis = () => {
    const all = claimsAll();
    if (!all.length) return '';
    const projects = S.data.projects || [];
    const byKind = {};
    all.forEach((c) => {
      const p = projects.find((x) => Number(x.id) === Number(c.project_id));
      const k = (p && p.kind) || 'neznano';
      byKind[k] = (byKind[k] || 0) + 1;
    });
    const KIND_LABEL = { terasa: 'Terasa', ograja: 'Ograja', fasada: 'Fasada', drugo: 'Drugo', neznano: 'Brez naročila' };
    const kindRows = Object.entries(byKind).sort((a, b) => b[1] - a[1]);
    const byType = {};
    all.forEach((c) => { byType[c.kind || 'drugo'] = (byType[c.kind || 'drugo'] || 0) + 1; });
    const solved = all.filter((c) => c.status === 'resena' && c.resolved_at && c.date);
    const days = solved.map((c) => {
      const a = new Date(c.date + 'T00:00:00');
      const b = new Date(String(c.resolved_at).slice(0, 10) + 'T00:00:00');
      return Math.max(0, Math.round((b - a) / 864e5));
    });
    const avg = days.length ? Math.round(days.reduce((x, y) => x + y, 0) / days.length) : null;
    const max = Math.max(...kindRows.map(([, n]) => n));
    return `<div class="card cl-analysis">
      <div class="card-head"><div><h3>Kje se prijave pojavljajo</h3>
        <p class="sub">Po vrsti objekta${avg != null ? (avg < 1 ? ' · rešeno še isti dan' : ` · povprečno rešeno v ${avg} ${avg === 1 ? 'dnevu' : avg === 2 ? 'dneh' : avg < 5 ? 'dneh' : 'dneh'}`) : ''}</p></div></div>
      <div class="card-body">
        <div class="cl-bars">
          ${kindRows.map(([k, n]) => `<div class="cl-bar">
            <span class="cl-bar-l">${esc(KIND_LABEL[k] || k)}</span>
            <span class="cl-bar-t"><i style="width:${Math.round((n / max) * 100)}%"></i></span>
            <span class="cl-bar-n">${n}</span>
          </div>`).join('')}
        </div>
        <div class="cl-legend">${Object.entries(byType).map(([k, n]) =>
          `<span><b>${n}</b> ${esc(CLAIM_KIND[k] ? CLAIM_KIND[k].split(' (')[0] : k)}</span>`).join('')}</div>
      </div>
    </div>`;
  };

  const kpi = () => {
    const all = claimsAll();
    const c = (s) => all.filter((x) => (x.status || 'nova') === s).length;
    return `<div class="cl-kpis">
      <div class="mz-kpi"><span>Odprte</span><b>${c('nova') + c('v_obdelavi')}</b><i>${c('nova')} novih · ${c('v_obdelavi')} v obdelavi</i></div>
      <div class="mz-kpi"><span>Rešene</span><b>${c('resena')}</b><i>v celotni zgodovini</i></div>
      <div class="mz-kpi"><span>Zavrnjene</span><b>${c('zavrnjena')}</b><i>izven garancije</i></div>
      <div class="mz-kpi"><span>Skupaj</span><b>${all.length}</b><i>prijav v evidenci</i></div>
      ${ratedKpi(all)}
    </div>`;
  };

  const ratedKpi = (all) => {
    const rated = all.filter((x) => Number(x.rating) > 0);
    if (!rated.length) return `<div class="mz-kpi"><span>Ocena strank</span><b>—</b><i>še brez ocen</i></div>`;
    const avg = Math.round((rated.reduce((a, x) => a + Number(x.rating), 0) / rated.length) * 10) / 10;
    const good = rated.filter((x) => Number(x.rating) >= 4).length;
    return `<div class="mz-kpi kpi-rating"><span>Ocena strank</span>
      <b>${String(avg).replace('.', ',')}<small>/5</small></b>
      <i>${rated.length} ${rated.length === 1 ? 'ocena' : rated.length === 2 ? 'oceni' : rated.length < 5 ? 'ocene' : 'ocen'} · ${good} × 4–5</i></div>`;
  };

  const draw = async () => {
    if (!S.data.warranty_claims) { try { await loadResource('warranty_claims'); } catch (e) { /* brez */ } }
    const all = claimsAll();
    let rows = all.filter((r) => !ui.filter || (r.status || 'nova') === ui.filter);
    const q = (ui.q || '').toLowerCase().trim();
    if (q) {
      rows = rows.filter((r) => ['number', 'gl_number', 'client_name', 'project_title', 'project_address', 'description']
        .some((f) => String(r[f] ?? '').toLowerCase().includes(q)));
    }
    const chips = [['', 'Vse'], ['nova', 'Nove'], ['v_obdelavi', 'V obdelavi'], ['resena', 'Rešene'], ['zavrnjena', 'Zavrnjene']];
    view.innerHTML = `
      <div class="page-head">
        <div><h2>Garancijske prijave</h2>
          <p>Prijave strank z garancijskega lista (<b>GL-</b> številka) — kdo, kaj, kdaj in kako je rešeno.</p></div>
        <div class="page-actions">
          <button class="btn btn-primary" id="cl-new">${icon('plus', 15)} Nova prijava</button>
        </div>
      </div>
      ${kpi()}
      ${analysis()}
      <div class="card">
        <div class="toolbar">
          <div class="search">${icon('search')}<input id="cl-q" type="search" placeholder="Iskanje po številki, kupcu, opisu …" value="${esc(ui.q)}" /></div>
          <div class="chips" id="cl-filters">${chips.map(([v, l]) =>
            `<button class="chip-btn ${ui.filter === v ? 'active' : ''}" data-f="${v}">${l}</button>`).join('')}</div>
          <span class="count-info">${rows.length} od ${all.length}</span>
        </div>
        <div class="table-wrap">${rows.length ? `<table class="tbl">
          <thead><tr><th>Prijava</th><th>Stranka / objekt</th><th>Kaj</th><th>Datum</th><th>Status</th><th></th></tr></thead>
          <tbody>${rows.map((r) => {
            const st = claimStatus(r.status);
            return `<tr data-cl="${r.id}">
              <td><div class="strong cl-num">${esc(r.number || '—')}</div><div class="sub cl-num">${esc(r.gl_number ? 'list ' + r.gl_number : 'brez GL')}</div></td>
              <td><div class="strong">${esc(r.client_name || '—')}</div><div class="sub">${esc(r.project_title || r.project_address || '')}</div></td>
              <td><div class="cl-desc">${esc(String(r.description || '').slice(0, 90))}</div>
                  <div class="sub">${esc(CLAIM_KIND[r.kind] || r.kind || '')}</div></td>
              <td>${fmtDate(r.date)}
                ${['nova', 'v_obdelavi'].includes(r.status) && claimOpenDays(r) ? `<div class="sub ${claimNeedsReminder(r) ? 'cl-remind' : ''}">${claimOpenDays(r)} dni odprta${claimNeedsReminder(r) ? ' · opomnik' : ''}</div>` : ''}</td>
              <td><span class="badge ${st.cls}">${esc(st.label)}</span>
                ${Number(r.rating) > 0 ? `<div class="cl-stars-row">${starsText(r.rating)}<span>${Number(r.rating)}/5</span></div>` : ''}</td>
              <td class="actions"><div class="row-actions">
                <button class="btn btn-ghost btn-sm" data-cl-open="${r.id}" title="Odpri">${icon('file', 14)}</button>
                ${can('warranty_claims', 'update') ? `<button class="btn btn-ghost btn-sm" data-cl-resolve="${r.id}" title="Reši">${icon('check', 14)}</button>` : ''}
              </div></td>
            </tr>`;
          }).join('')}</tbody></table>`
        : `<div class="empty"><div class="ico-wrap">${icon('check', 24)}</div><h4>Ni prijav</h4>
           <p>Ko stranka javi napako na prevzetem objektu, prijavo vpišeš tukaj — s fotografijami in GL- številko lista.</p>
           <button class="btn btn-primary" id="cl-new-empty">${icon('plus', 15)} Nova prijava</button></div>`}</div>
      </div>`;

    view.querySelector('#cl-new')?.addEventListener('click', () => openClaimForm(null, null, draw));
    view.querySelector('#cl-new-empty')?.addEventListener('click', () => openClaimForm(null, null, draw));
    view.querySelector('#cl-q')?.addEventListener('input', (e) => { ui.q = e.target.value; draw(); });
    view.querySelectorAll('#cl-filters .chip-btn').forEach((b) => b.addEventListener('click', () => { ui.filter = b.dataset.f; draw(); }));
    view.querySelectorAll('[data-cl-open]').forEach((b) => b.addEventListener('click', () => openClaimView(Number(b.dataset.clOpen), draw)));
    view.querySelectorAll('[data-cl-resolve]').forEach((b) => b.addEventListener('click', () => openClaimResolve(Number(b.dataset.clResolve), draw)));
  };
  await draw();
}

/* ── nova prijava ─────────────────────────────────────────────────────────── */
async function openClaimForm(prefillProject, prefillGl, done) {
  for (const p of ['projects', 'clients']) { try { await loadResource(p); } catch (e) { /* brez */ } }
  const projects = S.data.projects || [];
  let photos = [];

  const m = openModal({
    title: 'Nova garancijska prijava',
    subtitle: 'Kaj je narobe in na katerem objektu',
    size: 'lg',
    body: `
      <div class="form-grid">
        <div class="field span-full"><label for="cl-project">Naročilo / objekt</label>
          <select class="input" id="cl-project">
            <option value="">— brez naročila —</option>
            ${projects.map((p) => `<option value="${p.id}" ${String(prefillProject) === String(p.id) ? 'selected' : ''}>${esc(p.title || '')} · ${esc(p.address || '')}</option>`).join('')}
          </select></div>
        <div class="field"><label for="cl-gl">GL- številka lista</label>
          <input class="input" id="cl-gl" value="${esc(prefillGl || '')}" placeholder="GL-2026-003" /></div>
        <div class="field"><label for="cl-date">Datum prijave</label>
          <input class="input" id="cl-date" type="date" value="${new Date().toISOString().slice(0, 10)}" /></div>
        <div class="field span-full"><label for="cl-kind">Kaj javlja stranka</label>
          <select class="input" id="cl-kind">
            ${Object.entries(CLAIM_KIND).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}
          </select></div>
        <div class="field span-full"><label for="cl-desc">Opis</label>
          <textarea class="input" id="cl-desc" placeholder="npr. dve deski sta se dvignili ob robu terase, špranja 8 mm"></textarea></div>
        <div class="field span-full"><label>Fotografije</label>
          <div class="cl-photos" id="cl-photos"></div>
          <input type="file" id="cl-file" accept="image/*" multiple style="display:none" />
          <button class="btn btn-ghost btn-sm" id="cl-add-photo" style="margin-top:8px">${icon('camera', 14)} Dodaj fotografijo</button></div>
      </div>`,
    footer: `<button class="btn btn-ghost" data-close>Prekliči</button>
             <button class="btn btn-primary" id="cl-save">${icon('check', 15)} Shrani prijavo</button>`,
  });

  const drawPhotos = () => {
    const box = m.querySelector('#cl-photos');
    box.innerHTML = photos.map((p, i) => `<div class="cl-thumb"><img src="${p}" alt="fotografija ${i + 1}" />
      <button class="cl-x" data-i="${i}" title="Odstrani">✕</button></div>`).join('');
    box.querySelectorAll('.cl-x').forEach((b) => b.addEventListener('click', () => {
      photos.splice(Number(b.dataset.i), 1); drawPhotos();
    }));
  };
  drawPhotos();
  m.querySelector('#cl-add-photo').addEventListener('click', () => m.querySelector('#cl-file').click());
  m.querySelector('#cl-file').addEventListener('change', async (e) => {
    for (const f of [...e.target.files].slice(0, 4 - photos.length)) {
      try {
        const url = typeof dayPhotoDataUrl === 'function' ? await dayPhotoDataUrl(f)
          : await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f); });
        photos.push(url);
      } catch (err) { toast('Fotografije ni bilo mogoče prebrati.', 'err'); }
    }
    e.target.value = '';
    drawPhotos();
  });

  m.querySelector('#cl-save').addEventListener('click', async () => {
    const desc = m.querySelector('#cl-desc').value.trim();
    if (!desc) return toast('Vpiši, kaj je narobe.', 'err');
    const projectId = m.querySelector('#cl-project').value;
    const project = projects.find((p) => String(p.id) === String(projectId));
    const btn = m.querySelector('#cl-save');
    btn.disabled = true;
    try {
      const saved = await api('/warranty_claims', {
        method: 'POST',
        offlineLabel: 'Garancijska prijava',
        body: {
          project_id: projectId || '',
          client_id: project ? project.client_id : '',
          gl_number: m.querySelector('#cl-gl').value.trim(),
          date: m.querySelector('#cl-date').value,
          kind: m.querySelector('#cl-kind').value,
          description: desc,
          photos: JSON.stringify(photos),
        },
      });
      S.data.warranty_claims = null;
      closeModal();
      toast(saved && saved.queued ? 'Prijava je shranjena v telefonu — gre v pisarno, ko pride signal.'
        : `Prijava ${saved.number || ''} je vpisana.`);
      if (typeof updateOutboxUI === 'function') updateOutboxUI();
      if (typeof done === 'function') await done();
    } catch (e) {
      toast(e.message, 'err');
      btn.disabled = false;
    }
  });
}

/* ── odpri prijavo (pogled + tisk) ────────────────────────────────────────── */
/* ─── v3.12: ocena stranke po rešitvi ─────────────────────────────────────── */
const RATE_LBL = { 1: 'Slabo', 2: 'Pomanjkljivo', 3: 'Dobro', 4: 'Zelo dobro', 5: 'Odlično' };
function starsText(n) {
  const v = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
  return `<span class="cl-stars" title="${v}/5${RATE_LBL[v] ? ' — ' + RATE_LBL[v] : ''}">${'★'.repeat(v)}${'☆'.repeat(5 - v)}</span>`;
}

async function openClaimView(id, done) {
  const c = claimsAll().find((x) => Number(x.id) === Number(id));
  if (!c) return;
  let photos = [];
  if (Array.isArray(c.photos)) photos = c.photos;
  else { try { photos = JSON.parse(c.photos || '[]'); } catch (e) { photos = []; } }
  const st = claimStatus(c.status);

  const m = openModal({
    title: `Prijava ${c.number || ''}`,
    subtitle: `${c.client_name || ''}${c.project_address ? ' · ' + c.project_address : ''}`,
    size: 'full',
    body: `<div class="claim-view">
        <div class="claim-meta">
          <div><span class="lbl">Status</span><span class="badge ${st.cls}">${esc(st.label)}</span></div>
          <div><span class="lbl">GL- list</span><b>${esc(c.gl_number || '—')}</b></div>
          <div><span class="lbl">Datum prijave</span><b>${fmtDate(c.date)}</b></div>
          <div><span class="lbl">Kaj</span><b>${esc(CLAIM_KIND[c.kind] || c.kind || '—')}</b></div>
          <div><span class="lbl">Vpisal</span><b>${esc(c.created_by || '—')}</b></div>
        </div>
        <div class="claim-block"><h4>Opis</h4><p>${esc(c.description || '—')}</p></div>
        ${c.resolution ? `<div class="claim-block"><h4>Rešitev</h4><p>${esc(c.resolution)}</p>
          <div class="sub">${esc(c.resolved_by || '')} · ${fmtDate(c.resolved_at)}</div></div>` : ''}
        ${Number(c.rating) > 0 ? `<div class="claim-block claim-rating"><h4>Ocena stranke</h4>
          <div class="cl-stars-big">${starsText(c.rating)}<b>${Number(c.rating)}/5</b>
            <span class="sub">${esc(RATE_LBL[Number(c.rating)] || '')}${c.rated_at ? ` · ${fmtDate(c.rated_at)}` : ''}</span></div>
          ${c.rating_text ? `<p class="claim-quote">„${esc(c.rating_text)}“</p>` : ''}</div>`
        : (['resena', 'zavrnjena'].includes(c.status) ? `<div class="claim-block"><h4>Ocena stranke</h4>
          <p class="sub">Stranka še ni ocenila rešitve — oceno odda na javni povezavi prijave.</p></div>` : '')}
        ${c.notified_at ? `<div class="claim-block"><h4>Stranka obveščena</h4>
          <p>${fmtDate(c.notified_at)} — stranka je prejela povezavo do prijave.</p></div>` : ''}
        ${Number(c.reminder_count || 0) > 0 ? `<div class="claim-block"><h4>Opomniki</h4>
          <p>${Number(c.reminder_count)} × poslan opomnik · zadnji ${fmtDate(c.reminded_at)}</p></div>` : ''}
        ${claimNeedsReminder(c) ? `<div class="claim-block cl-warn"><h4>Čas za opomnik</h4>
          <p>Prijava je odprta ${claimOpenDays(c)} dni${c.reminded_at ? `, zadnji opomnik ${fmtDate(c.reminded_at)}` : ', stranka še ni bila opomnjenа'}. Pošlji opomnik, da vedo, da smo na vezi.</p></div>` : ''}
        ${photos.length ? `<div class="claim-photos">${photos.map((p, i) =>
          `<img src="${p}" alt="fotografija ${i + 1}" />`).join('')}</div>` : ''}
      </div>`,
    footer: `<button class="btn btn-ghost" data-close>Zapri</button>
             <button class="btn btn-ghost" id="cl-print">${icon('printer', 15)} Natisni zapisnik</button>
             ${can('warranty_claims', 'update') ? `<button class="btn btn-ghost" id="cl-notify">${icon('mail', 15)} Obvesti stranko</button>` : ''}
             ${can('warranty_claims', 'update') && ['nova', 'v_obdelavi'].includes(c.status) ? `<button class="btn btn-ghost" id="cl-remind">${icon('bell', 15)} Pošlji opomnik</button>` : ''}
             ${can('warranty_claims', 'update') ? `<button class="btn btn-primary" id="cl-res">${icon('check', 15)} Reši prijavo</button>` : ''}`,
  });
  m.querySelector('#cl-print').addEventListener('click', () => printSvg(claimSvg(c, photos), `Prijava ${c.number || ''}`));
  m.querySelector('#cl-res')?.addEventListener('click', () => openClaimResolve(id, done));
  m.querySelector('#cl-notify')?.addEventListener('click', () => openClaimNotify(c, done));
  m.querySelector('#cl-remind')?.addEventListener('click', () => openClaimNotify(c, done, 'opomnik'));
}

/* ── obvestilo stranki (pisarna) + javna povezava ─────────────────────────── */
async function openClaimNotify(claim, done, kind) {
  const reminder = kind === 'opomnik';
  try { if (!S.data.clients) await loadResource('clients'); } catch (e) { /* brez */ }
  const client = (S.data.clients || []).find((x) => Number(x.id) === Number(claim.client_id)) || null;
  const st = claimStatus(claim.status);
  const days = claimOpenDays(claim);
  const lines = (reminder ? [
    'Pozdravljeni,',
    '',
    `opominjamo vas na garancijsko prijavo ${claim.number || ''}${claim.gl_number ? ` (garancijski list ${claim.gl_number})` : ''} z dne ${fmtDate(claim.date)}.`,
    days ? `Prijava je odprta ${days} dni; ogled in rešitev usklajujemo.` : '',
    'Če se vam zadeva mudi, odgovorite na to sporočilo ali nas pokličite.',
    '',
    'Stanje prijave in zapisnik (povezava se ustvari ob pošiljanju):',
    'TU-BO-POVEZAVA',
    '',
    'Lep dan,',
    'Roksal d.o.o.',
  ] : [
    'Pozdravljeni,',
    '',
    `vaša garancijska prijava ${claim.number || ''}${claim.gl_number ? ` (garancijski list ${claim.gl_number})` : ''} je v stanju: ${st.label.toLowerCase()}.`,
    claim.resolution ? `Kaj je bilo narejeno: ${claim.resolution}` : '',
    '',
    'Podrobnosti in zapisnik (povezava se ustvari ob pošiljanju):',
    'TU-BO-POVEZAVA',
    '',
    'Lep dan,',
    'Roksal d.o.o.',
  ]).filter((l) => l !== '').join('\n');

  const m = openModal({
    title: `${reminder ? 'Opomnik stranki' : 'Obvesti stranko'} — ${claim.number || ''}`,
    subtitle: reminder ? `Prijava je odprta ${days} dni${Number(claim.reminder_count || 0) ? ` · ${claim.reminder_count}. opomnik` : ''}` : 'E-pošta s povezavo do prijave in zapisnika',
    size: 'lg',
    body: `<div class="form-grid">
        <div class="field"><label for="nt-to">Prejemnik</label>
          <input class="input" id="nt-to" value="${esc((client && client.email) || '')}" placeholder="ime@primer.si" /></div>
        <div class="field"><label for="nt-subj">Zadeva</label>
          <input class="input" id="nt-subj" value="${esc(reminder ? `Opomnik: garancijska prijava ${claim.number || ''} je v obdelavi` : `Garancijska prijava ${claim.number || ''} — ${st.label.toLowerCase()}`)}" /></div>
        <div class="field span-full cl-full"><label for="nt-body">Sporočilo</label>
          <textarea class="input" id="nt-body" rows="10">${esc(lines)}</textarea></div>
      </div>
      <div class="hint">${reminder
        ? 'Števec opomnikov se poveča le ob uspešni oddaji ponudniku; dostava ni potrjena. Priporočilo: po 7 dneh brez odgovora.'
        : 'Stranka v povezavi vidi stanje prijave, odgovor in svoje fotografije ter zapisnik natisne ali shrani kot PDF.'}
        Povezava je naključna in ne kaže drugih prijav.</div>`,
    footer: `<button class="btn btn-ghost" data-close>Prekliči</button>
             <button class="btn btn-primary" id="nt-send">${icon('mail', 15)} Pošlji</button>`,
  });
  m.querySelector('#nt-send').addEventListener('click', async () => {
    const btn = m.querySelector('#nt-send');
    btn.disabled = true;
    try {
      const res = await api(`/warranty_claims/${claim.id}/notify`, {
        method: 'POST',
        body: {
          kind: reminder ? 'opomnik' : 'obvestilo',
          recipient: m.querySelector('#nt-to').value.trim(),
          subject: m.querySelector('#nt-subj').value.trim(),
          body: m.querySelector('#nt-body').value,
        },
      });
      S.data.warranty_claims = null;
      closeModal();
      const result = messageDeliveryInfo(res);
      toast(result, res.delivered === 'poslano' || res.delivered === 'demo' ? 'ok' : 'err');
      openModal({
        title: res.kind === 'opomnik' ? 'Opomnik pripravljen' : 'Povezava za stranko',
        subtitle: `${claim.number || ''} · ${res.recipient}${res.reminder_count ? ` · ${res.reminder_count}. opomnik` : ''}`,
        body: `<div class="field"><label for="nt-link">Javna povezava</label>
            <input class="input" id="nt-link" value="${esc(res.url)}" readonly /></div>
          ${res.sms ? `<div class="field" style="margin-top:10px"><label for="nt-sms">Kratko besedilo za SMS / Viber</label>
            <textarea class="input" id="nt-sms" rows="3" readonly>${esc(res.sms)}</textarea></div>` : ''}
          <p class="hint" style="margin-top:2px">${esc(result)} ${res.kind === 'opomnik' ? 'Ponovno pošiljanje iz Obvestil ne spremeni samodejno števca opomnikov.' : ''}${/^https?:\/\//.test(res.url || '') ? '' : ' Samostojna različica (brez strežnika) povezave ne more odpreti — na strežniku je povezava polna.'}</p>`,
        footer: `<button class="btn btn-ghost" id="nt-copy-sms">${icon('bell', 15)} Kopiraj za SMS</button>
                 <button class="btn btn-ghost" id="nt-copy">${icon('file', 15)} Kopiraj povezavo</button>
                 <button class="btn btn-primary" data-close>Zapri</button>`,
      });
      document.getElementById('nt-copy')?.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(res.url); toast('Povezava je kopirana.'); }
        catch (e) { document.getElementById('nt-link')?.select(); toast('Označi in kopiraj ročno.', 'err'); }
      });
      document.getElementById('nt-copy-sms')?.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(res.sms || res.url); toast('Besedilo za SMS je kopirano.'); }
        catch (e) { document.getElementById('nt-sms')?.select(); toast('Označi in kopiraj ročno.', 'err'); }
      });
      if (typeof done === 'function') await done();
    } catch (e) {
      toast((e.message || 'Napaka') + '. Izid morda ni potrjen; pred ponovitvijo preverite Obvestila in pri prejemniku.', 'err');
      btn.disabled = false;
    }
  });
}

/* ── reševanje prijave (pisarna) ──────────────────────────────────────────── */
function openClaimResolve(id, done) {
  const c = claimsAll().find((x) => Number(x.id) === Number(id));
  if (!c) return;
  const m = openModal({
    title: `Reši prijavo ${c.number || ''}`,
    subtitle: `${c.client_name || ''} · ${c.project_address || ''}`,
    body: `<div class="field"><label for="rs-status">Status</label>
        <select class="input" id="rs-status">
          ${Object.entries(CLAIM_STATUS).map(([k, v]) => `<option value="${k}" ${c.status === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}
        </select></div>
      <div class="field"><label for="rs-text">Kaj je bilo narejeno / odgovor stranki</label>
        <textarea class="input" id="rs-text" placeholder="npr. zamenjani 2 deski, pritrditev popravljena 12. 3. 2027">${esc(c.resolution || '')}</textarea></div>
      <div class="hint">Status in rešitev se zapišeta v evidenco; zapisnik lahko natisneš stranki.</div>`,
    footer: `<button class="btn btn-ghost" data-close>Prekliči</button>
             <button class="btn btn-primary" id="rs-save">${icon('check', 15)} Shrani</button>`,
  });
  m.querySelector('#rs-save').addEventListener('click', async () => {
    const status = m.querySelector('#rs-status').value;
    const btn = m.querySelector('#rs-save');
    btn.disabled = true;
    try {
      const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
      await api(`/warranty_claims/${c.id}`, {
        method: 'PUT',
        body: {
          ...c,
          status,
          resolution: m.querySelector('#rs-text').value.trim(),
          resolved_at: status === 'resena' || status === 'zavrnjena' ? stamp : '',
          resolved_by: (S.user || {}).name || '',
        },
      });
      S.data.warranty_claims = null;
      closeModal();
      toast('Prijava je posodobljena.');
      if (typeof done === 'function') await done();
    } catch (e) { toast(e.message, 'err'); btn.disabled = false; }
  });
}

/* ── zapisnik A4 ──────────────────────────────────────────────────────────── */
function claimSvg(c, photos) {
  const W = 794, H = 1123;
  const st = claimStatus(c.status);
  let e = '';
  e += fpRect(16, 16, W - 32, H - 32, 'none', FP_LINE, 0, 1.2);
  e += fpText(34, 52, 'ROKSAL', 20, '700');
  e += fpText(34, 68, 'WPC WOODCORE · KRANJ', 7.5, '600', 'start', FP_ACC, 'letter-spacing="1.2"');
  e += fpText(W - 34, 46, 'ZAPISNIK O GARANCIJSKI PRIJAVI', 14, '700', 'end');
  e += fpText(W - 34, 64, `${c.number || ''} · ${fmtDate(c.date)}`, 9, '600', 'end', FP_MUT);
  e += fpLine(16, 82, W - 16, 82);

  const rows = [
    ['Stranka', c.client_name || '—'],
    ['Objekt', c.project_address || c.project_title || '—'],
    ['Garancijski list', c.gl_number || '—'],
    ['Vrsta prijave', CLAIM_KIND[c.kind] || c.kind || '—'],
    ['Status', st.label],
    ['Vpisal', c.created_by || '—'],
  ];
  e += fpRect(30, 96, 734, 92, '#fcfbf9');
  rows.forEach(([k, v], i) => {
    const cx = 44 + (i % 3) * 245;
    const cy = 118 + Math.floor(i / 3) * 42;
    e += fpText(cx, cy, k, 7.2, '600', 'start', FP_MUT);
    e += fpText(cx, cy + 14, String(v).slice(0, 30), 9.2, '600');
  });

  e += fpText(34, 214, 'OPIS PRIJAVE', 8.5, '700', 'start', FP_MUT);
  const descLines = wrapText(c.description || '—', 104).slice(0, 8);
  const descH = Math.max(64, 26 + descLines.length * 14);
  e += fpRect(30, 224, 734, descH, '#fff');
  descLines.forEach((l, i) => e += fpText(42, 244 + i * 14, l, 9));
  let y = 224 + descH + 30;

  const pics = (photos || []).slice(0, 3);
  if (pics.length) {
    e += fpText(34, y, 'FOTOGRAFIJE', 8.5, '700', 'start', FP_MUT);
    pics.forEach((p, i) => {
      const bx = 42 + i * 240;
      e += `<image x="${bx}" y="${y + 10}" width="224" height="150" preserveAspectRatio="xMidYMid slice" href="${p}"/>`;
      e += fpRect(bx, y + 10, 224, 150, 'none', FP_LINE, 3);
    });
    y += 186;
  }

  e += fpText(34, y, 'REŠITEV / ODGOVOR STRANKI', 8.5, '700', 'start', FP_MUT);
  const resLines = wrapText(c.resolution || 'v obdelavi', 104).slice(0, 6);
  const resH = Math.max(64, 26 + resLines.length * 14);
  e += fpRect(30, y + 10, 734, resH, '#fff');
  resLines.forEach((l, i) => e += fpText(42, y + 30 + i * 14, l, 9));
  if (c.resolved_by) e += fpText(42, y + 22 + resH, `${c.resolved_by} · ${fmtDate(c.resolved_at)}`, 8, '400', 'start', FP_MUT);
  y += resH + 40;

  e += fpText(34, y, 'Zapisnik je povzetek prijave; garancijski pogoji so na garancijskem listu.', 8, '400', 'start', FP_MUT);
  const sy = Math.min(Math.max(y + 70, 800), 920);
  e += fpLine(42, sy, 330, sy, FP_MUT, 0.9);
  e += fpText(42, sy + 14, 'Stranka / naročnik', 8, '600', 'start', FP_MUT);
  e += fpLine(430, sy, 742, sy, FP_MUT, 0.9);
  e += fpText(430, sy + 14, 'Roksal d.o.o.', 8, '600', 'start', FP_MUT);

  e += fpLine(16, 1044, W - 16, 1044);
  e += fpText(34, 1062, 'Roksal d.o.o. · Ljubljanska cesta 24, 4000 Kranj · 04 201 55 20 · info@roksal.com', 7, '400', 'start', FP_MUT);
  e += fpText(W - 34, 1062, `prijava ${c.number || ''} · zapisnik 1/1`, 7, '400', 'end', FP_MUT);
  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Zapisnik o garancijski prijavi">
    <rect width="${W}" height="${H}" fill="#fff"/>${e}</svg>`;
}

/* Povezava z garancijskega lista: »Prijavi napako« za isti objekt. */
function openClaimForProject(projectId, glNumber) {
  if (typeof openClaimForm === 'function') return openClaimForm(projectId, glNumber, null);
  toast('Obrazec za prijavo ni na voljo.', 'err');
}
