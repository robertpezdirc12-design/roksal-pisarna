/* ─── Roksal · Obvestila (v3.11) ────────────────────────────────────────────
   Evidenca sporočil: ponudba, opomnik, garancijska prijava … Vsako
   sporočilo ima prejemnika, zadevo, celo besedilo in status pošiljanja
   (poslano / zabeleženo / napaka). Iz seznama ga lahko znova pošlješ ali
   kopiraš besedilo, ko ga pošlješ z drugega programa (SMS, Viber).
   ─────────────────────────────────────────────────────────────────────────── */

const NOTIFY_TPL = {
  ponudba: { label: 'Ponudba', cls: 'b-blue' },
  ponudba_opomnik: { label: 'Opomnik ponudbe', cls: 'b-amber' },
  garancija: { label: 'Garancijska prijava', cls: 'b-green' },
  garancija_opomnik: { label: 'Opomnik prijave', cls: 'b-amber' },
  opomnik: { label: 'Opomnik pred montažo', cls: 'b-blue' },
  potrditev: { label: 'Potrditev termina', cls: 'b-green' },
  prestavitev: { label: 'Prestavitev termina', cls: 'b-amber' },
  zakljucek: { label: 'Zaključek del', cls: 'b-green' },
  prosto: { label: 'Ročno sporočilo', cls: 'b-gray' },
  risba_revizija: { label: 'Nova revizija načrta', cls: 'b-amber' },
  risba_izdana: { label: 'Načrt izdan', cls: 'b-green' },
};
const NOTIFY_ST = {
  poslano: { label: 'Poslano', cls: 'b-green' },
  demo: { label: 'Zabeleženo', cls: 'b-amber' },
  napaka: { label: 'Napaka', cls: 'b-red' },
  sent: { label: 'Poslano', cls: 'b-green' },
};

function notifyTpl(t) {
  return NOTIFY_TPL[t] || { label: t || 'Sporočilo', cls: 'b-gray' };
}
function notifyStatus(st) {
  return NOTIFY_ST[st] || { label: st || '—', cls: 'b-gray' };
}
function notifyWhen(r) {
  const s = String(r.sent_at || r.created_at || '').slice(0, 16).replace('T', ' ');
  return s ? `${fmtDate(s)} ${s.slice(11, 16)}` : '—';
}

async function renderObvestila() {
  const view = document.getElementById('view');
  view.innerHTML = skeletonPage();
  await loadResource('notifications');
  if (!S.ui.obvestila) S.ui.obvestila = { q: '', filter: '', tpl: '' };
  const ui = S.ui.obvestila;

  const all = () => (S.data.notifications || []).slice()
    .sort((a, b) => String(b.sent_at || b.created_at || '').localeCompare(String(a.sent_at || a.created_at || '')));

  const kpi = () => {
    const rows = all();
    const sent = rows.filter((r) => ['poslano', 'sent'].includes(r.status)).length;
    const demo = rows.filter((r) => r.status === 'demo').length;
    const err = rows.filter((r) => r.status === 'napaka').length;
    return `<div class="cl-kpis">
      <div class="mz-kpi"><span>Poslano</span><b>${sent}</b><i>oddano ponudniku ali zabeleženo interno; dostava ni potrjena</i></div>
      <div class="mz-kpi"><span>Zabeleženo</span><b>${demo}</b><i>zabeleženo brez potrjenega pošiljanja</i></div>
      <div class="mz-kpi"><span>Napake</span><b>${err}</b><i>poskusite znova</i></div>
      <div class="mz-kpi"><span>Skupaj</span><b>${rows.length}</b><i>sporočil v evidenci</i></div>
    </div>`;
  };

  const draw = async () => {
    if (!S.data.notifications) { try { await loadResource('notifications'); } catch (e) { /* brez */ } }
    const rows0 = all();
    let rows = rows0.filter((r) => !ui.filter || (ui.filter === 'poslano' && r.status === 'sent') || (r.status || 'demo') === ui.filter);
    if (ui.tpl) rows = rows.filter((r) => String(r.template || '') === ui.tpl);
    const q = (ui.q || '').toLowerCase().trim();
    if (q) {
      rows = rows.filter((r) => ['recipient', 'subject', 'body', 'client_name', 'project_title']
        .some((f) => String(r[f] ?? '').toLowerCase().includes(q)));
    }
    const tpls = [...new Set(rows0.map((r) => String(r.template || '')).filter(Boolean))];
    const chips = [['', 'Vse'], ['poslano', 'Poslano'], ['demo', 'Zabeleženo'], ['napaka', 'Napake']];
    view.innerHTML = `
      <div class="page-head">
        <div><h2>Obvestila</h2>
          <p>Evidenca sporočil: status »poslano« ne potrjuje dostave ali branja. »Zabeleženo« ne pomeni, da je bilo sporočilo poslano.</p></div>
        <div class="page-actions">
          <button class="btn btn-ghost" id="nt-refresh">${icon('clock', 15)} Osveži</button>
        </div>
      </div>
      ${kpi()}
      <div class="card">
        <div class="toolbar">
          <div class="search">${icon('search')}<input id="nt-q" type="search" placeholder="Iskanje po prejemniku, zadevi, besedilu …" value="${esc(ui.q)}" /></div>
          <div class="chips" id="nt-filters">${chips.map(([v, l]) =>
            `<button class="chip-btn ${ui.filter === v ? 'active' : ''}" data-f="${v}">${l}</button>`).join('')}</div>
          ${tpls.length > 1 ? `<div class="chips nt-tpls" id="nt-tpls">
            <button class="chip-btn ${!ui.tpl ? 'active' : ''}" data-t="">Vse vrste</button>
            ${tpls.map((t) => `<button class="chip-btn ${ui.tpl === t ? 'active' : ''}" data-t="${esc(t)}">${esc(notifyTpl(t).label)}</button>`).join('')}
          </div>` : ''}
          <span class="count-info">${rows.length} od ${rows0.length}</span>
        </div>
        <div class="table-wrap">${rows.length ? `<table class="tbl">
          <thead><tr><th>Kdaj</th><th>Prejemnik</th><th>Zadeva</th><th>Vrsta</th><th>Status</th><th></th></tr></thead>
          <tbody>${rows.map((r) => {
            const st = notifyStatus(r.status);
            const tp = notifyTpl(r.template);
            return `<tr data-nt-row="${r.id}">
              <td><div class="strong nowrap">${esc(notifyWhen(r))}</div>
                <div class="sub">${esc(r.channel === 'sms' ? 'SMS' : r.channel === 'interno' ? 'Interno (Obvestila)' : 'E-pošta')}${r.sent_by ? ' · ' + esc(r.sent_by) : ''}</div></td>
              <td><div class="strong">${esc(r.recipient || '—')}</div>
                <div class="sub">${esc(r.client_name || r.project_title || '')}</div></td>
              <td><div class="nt-subj">${esc(r.subject || '(brez zadeve)')}</div>
                <div class="sub">${esc(String(r.body || '').replace(/\s+/g, ' ').slice(0, 80))}</div></td>
              <td><span class="badge ${tp.cls}">${esc(tp.label)}</span></td>
              <td><span class="badge ${st.cls}">${esc(st.label)}</span>
                ${r.error ? `<div class="sub" style="color:#b91c1c">${esc(String(r.error).slice(0, 40))}</div>` : ''}</td>
              <td class="actions"><div class="row-actions">
                <button class="btn btn-ghost btn-sm" data-nt-open="${r.id}" title="Odpri">${icon('file', 14)}</button>
                ${can('notifications', 'write') && !['sms', 'interno'].includes(r.channel) ? `<button class="btn btn-ghost btn-sm" data-nt-resend="${r.id}" title="Pošlji znova">${icon('mail', 14)}</button>` : ''}
              </div></td>
            </tr>`;
          }).join('')}</tbody></table>`
        : `<div class="empty"><div class="ico-wrap">${icon('bell', 24)}</div><h4>Ni obvestil</h4>
            <p>Ko pošlješ ponudbo, opomnik ali obvestilo o garancijski prijavi, se sporočilo pojavi tukaj — z besedilom in statusom.</p></div>`}</div>
      </div>`;

    view.querySelector('#nt-q')?.addEventListener('input', (e) => { ui.q = e.target.value; draw(); });
    view.querySelectorAll('#nt-filters .chip-btn').forEach((b) => b.addEventListener('click', () => { ui.filter = b.dataset.f; draw(); }));
    view.querySelectorAll('#nt-tpls .chip-btn').forEach((b) => b.addEventListener('click', () => { ui.tpl = b.dataset.t; draw(); }));
    view.querySelector('#nt-refresh')?.addEventListener('click', async () => {
      S.data.notifications = null;
      await loadResource('notifications', true).catch(() => {});
      toast('Osveženo.');
      draw();
    });
    view.querySelectorAll('[data-nt-open]').forEach((b) => b.addEventListener('click', () => openNotifyDetail(Number(b.dataset.ntOpen), draw)));
    view.querySelectorAll('[data-nt-resend]').forEach((b) => b.addEventListener('click', () => resendNotify(Number(b.dataset.ntResend), draw)));
  };
  await draw();
}

function notifyRow(id) {
  return (S.data.notifications || []).find((x) => Number(x.id) === Number(id));
}

function openNotifyDetail(id, done) {
  const r = notifyRow(id);
  if (!r) return;
  const st = notifyStatus(r.status);
  const tp = notifyTpl(r.template);
  const m = openModal({
    title: r.subject || '(brez zadeve)',
    subtitle: `${r.recipient || '—'} · ${notifyWhen(r)}`,
    size: 'lg',
    body: `<div class="claim-meta">
        <div><span class="lbl">Vrsta</span><span class="badge ${tp.cls}">${esc(tp.label)}</span></div>
        <div><span class="lbl">Status</span><span class="badge ${st.cls}">${esc(st.label)}</span></div>
        <div><span class="lbl">Kanal</span><b>${esc(r.channel === 'sms' ? 'SMS' : r.channel === 'interno' ? 'Interno (Obvestila)' : 'E-pošta')}</b></div>
        <div><span class="lbl">Poslal</span><b>${esc(r.sent_by || '—')}</b></div>
      </div>
      ${r.error ? `<div class="claim-block cl-warn"><h4>Napaka pri pošiljanju</h4><p>${esc(r.error)}</p></div>` : ''}
      <div class="claim-block"><h4>Besedilo</h4>
        <pre class="nt-body">${esc(r.body || '')}</pre></div>
      ${r.client_name || r.project_title ? `<div class="claim-block"><h4>Povezava v aplikaciji</h4>
        <p>${esc(r.client_name || '')}${r.client_name && r.project_title ? ' · ' : ''}${esc(r.project_title || '')}</p></div>` : ''}`,
    footer: `<button class="btn btn-ghost" id="ntd-copy">${icon('file', 15)} Kopiraj besedilo</button>
             ${can('notifications', 'write') && !['sms', 'interno'].includes(r.channel) ? `<button class="btn btn-ghost" id="ntd-resend">${icon('mail', 15)} Pošlji znova</button>` : ''}
             <button class="btn btn-primary" data-close>Zapri</button>`,
  });
  m.querySelector('#ntd-copy')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(r.body || ''); toast('Besedilo je kopirano.'); }
    catch (e) { toast('Kopiranje ni dovoljeno — označi besedilo ročno.', 'err'); }
  });
  m.querySelector('#ntd-resend')?.addEventListener('click', async () => {
    closeModal();
    await resendNotify(id, done);
  });
}

async function resendNotify(id, done) {
  const r = notifyRow(id);
  if (!r) return;
  try {
    const res = await api(`/notifications/${id}/resend`, { method: 'POST', body: {} });
    S.data.notifications = null;
    if (res.delivered === 'poslano') toast(`Sporočilo oddano ponudniku za ${r.recipient}. Dostava ni potrjena.`);
    else if (res.delivered === 'demo') toast('Sporočilo je le zabeleženo, ni bilo poslano. Pošljite ga ločeno.');
    else if (res.delivered === 'napaka') toast(`Pošiljanje ni uspelo${res.error ? ': ' + res.error : '.'} Preverite podatke pred ponovnim poskusom.`, 'err');
    else toast('Izid pošiljanja ni znan. Preverite evidenco pred ponovnim poskusom.', 'err');
    if (typeof done === 'function') await done();
    else if (currentRoute() === 'obvestila') await renderObvestila();
  } catch (e) {
    toast(e.message, 'err');
  }
}
