/* ─── Roksal · javna stran garancijske prijave (v3.9) ───────────────────────
   Stranka odpre povezavo iz e-pošte (`prijava.html?t=…`), vidi stanje prijave,
   kaj je bilo narejeno in svoje fotografije; zapisnik natisne ali shrani kot
   PDF. Povezava je naključni žeton — brez prijave, brez seznama drugih prijav.
   ─────────────────────────────────────────────────────────────────────────── */

const STATUS = {
  nova: { label: 'Prijava prejeta', cls: 'b-nova' },
  v_obdelavi: { label: 'V obdelavi', cls: 'b-v_obdelavi' },
  resena: { label: 'Rešena', cls: 'b-resena' },
  zavrnjena: { label: 'Zavrnjena', cls: 'b-zavrnjena' },
};
const KIND = {
  material: 'Material (deska, profil)',
  montaza: 'Montaža (lega, pritrditev)',
  drugo: 'Drugo',
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (d) => {
  if (!d) return '—';
  const s = String(d).slice(0, 10).split('-');
  return s.length === 3 ? `${Number(s[2])}. ${Number(s[1])}. ${s[0]}` : String(d);
};
const fmtDateTime = (d) => (d && String(d).length > 10 ? `${fmtDate(d)} ob ${String(d).slice(11, 16)}` : fmtDate(d));

function render(c) {
  const st = STATUS[c.status] || { label: c.status || '—', cls: 'b-nova' };
  const done = c.status === 'resena' || c.status === 'zavrnjena';
  const app = document.getElementById('app');
  document.title = `Garancijska prijava ${c.number || ''} — Roksal`;
  app.innerHTML = `
    <div class="card">
      <div class="head">
        <div>
          <h2>Garancijska prijava ${esc(c.number || '')}</h2>
          <div class="num">${esc(fmtDate(c.date))}${c.gl_number ? ` · garancijski list ${esc(c.gl_number)}` : ''}</div>
        </div>
        <div style="text-align:right">
          <span class="badge ${st.cls}">${esc(st.label)}</span>
          ${c.notified_at ? `<div class="muted" style="font-size:12px;margin-top:6px">Povezavo smo vam poslali ${esc(fmtDate(c.notified_at))}</div>` : ''}
        </div>
      </div>
      <div class="grid">
        <div><div class="lbl">Stranka</div><div class="val">${esc(c.client_name || '—')}</div></div>
        <div><div class="lbl">Objekt</div><div class="val">${esc(c.project_address || c.project_title || '—')}</div></div>
        <div><div class="lbl">Kaj je prijavljeno</div><div class="val">${esc(KIND[c.kind] || c.kind || '—')}</div></div>
      </div>
      <div class="btns">
        <button class="primary" id="print">Natisni zapisnik / shrani PDF</button>
      </div>
    </div>

    <div class="card">
      <h3>Opis prijave</h3>
      <p>${esc(c.description || '—')}</p>
      ${c.photos && c.photos.length ? `<div class="photos">${c.photos.map((p, i) =>
        `<img src="${p}" alt="fotografija ${i + 1}" />`).join('')}</div>` : ''}
    </div>

    <div class="card">
      <h3>Kaj se dogaja</h3>
      <div class="steps">
        <div class="step on"><span class="dot"></span><div><b>Prijava prejeta</b> — ${esc(fmtDate(c.date))}</div></div>
        <div class="step ${c.status !== 'nova' ? 'on' : ''}"><span class="dot"></span><div><b>V obdelavi</b> — prijavo pregledamo in se dogovorimo za ogled</div></div>
        <div class="step ${done ? 'on' : ''}"><span class="dot"></span><div><b>Rešitev</b>${c.resolved_at ? ` — ${esc(fmtDate(c.resolved_at))}` : ''}</div></div>
      </div>
      <div style="margin-top:16px">
        <h3>Odgovor Roksala</h3>
        <p>${esc(c.resolution || 'Prijava je v obdelavi — odgovor in termin vam sporočimo.')}</p>
        ${c.resolved_by ? `<div class="muted">Zapisal: ${esc(c.resolved_by)}</div>` : ''}
      </div>
    </div>

    <footer>
      ${esc(c.company.name)} · ${esc(c.company.address)}<br />
      ${esc(c.company.phone)} · ${esc(c.company.email)}
      <div class="muted" style="margin-top:8px">Garancija na WoodCore WPC deske: 15 let. Pogoji so na garancijskem listu, ki ste ga prejeli ob predaji.</div>
    </footer>`;
  document.getElementById('print').addEventListener('click', () => window.print());
}

(async () => {
  const token = new URLSearchParams(location.search).get('t') || '';
  const app = document.getElementById('app');
  if (!token) {
    app.innerHTML = '<div class="card"><p class="err">Povezava ni popolna — odprite jo iz e-pošte, ki ste jo prejeli od Roksala.</p></div>';
    return;
  }
  try {
    const r = await fetch('/api/public/claim/' + encodeURIComponent(token));
    if (!r.ok) throw new Error(r.status === 404 ? 'Prijava ne obstaja ali je povezava preklicana.' : 'Prijave ni bilo mogoče naložiti.');
    render(await r.json());
  } catch (e) {
    app.innerHTML = `<div class="card"><p class="err">${esc(e.message)}</p>
      <p class="muted">Pišite nam na info@roksal.com ali pokličite 04 201 55 20.</p></div>`;
  }
})();
