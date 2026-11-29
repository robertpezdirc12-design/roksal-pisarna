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

    ${ratingBlock(c)}

    <footer>
      ${esc(c.company.name)} · ${esc(c.company.address)}<br />
      ${esc(c.company.phone)} · ${esc(c.company.email)}
      <div class="muted" style="margin-top:8px">Garancija na WoodCore WPC deske: 15 let. Pogoji so na garancijskem listu, ki ste ga prejeli ob predaji.</div>
    </footer>`;
  document.getElementById('print').addEventListener('click', () => window.print());
  bindRating(c);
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

/* ─── v3.12: ocena stranke po rešitvi ─────────────────────────────────────── */
const STAR_LBL = { 1: 'Slabo', 2: 'Pomanjkljivo', 3: 'Dobro', 4: 'Zelo dobro', 5: 'Odlično' };

function starsHtml(val) {
  let h = '';
  for (let i = 1; i <= 5; i++) {
    h += `<button type="button" class="star ${i <= val ? 'on' : ''}" data-v="${i}" aria-label="${i} od 5 — ${STAR_LBL[i]}">
      <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M12 3.2l2.7 5.65 6.13.86-4.45 4.3 1.07 6.09L12 17.2l-5.45 2.9 1.07-6.09-4.45-4.3 6.13-.86z"
        fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg></button>`;
  }
  return h;
}

function ratingBlock(c) {
  const done = c.status === 'resena' || c.status === 'zavrnjena';
  if (!done) return '';
  if (c.rating) {
    return `<div class="card" id="rate-card">
      <h3>Vaša ocena</h3>
      <div class="stars readonly">${starsHtml(Number(c.rating))}</div>
      <p class="muted" style="margin-top:6px">Ocenili ste ${Number(c.rating)}/5 — ${esc(STAR_LBL[Number(c.rating)] || '')}${c.rated_at ? ` (${esc(fmtDate(c.rated_at))})` : ''}.</p>
      ${c.rating_text ? `<p style="margin-top:8px">„${esc(c.rating_text)}“</p>` : ''}
      <p class="muted">Hvala za oceno. Zapis ostane vezan na to prijavo.</p>
    </div>`;
  }
  return `<div class="card" id="rate-card">
    <h3>Kako smo rešili vašo prijavo?</h3>
    <p class="muted" style="margin-bottom:4px">Z eno oceno nam pomagate, da naslednjo prijavo rešimo še bolje.</p>
    <div class="stars" id="rate-stars" role="radiogroup" aria-label="Ocena rešitve">${starsHtml(0)}</div>
    <div id="rate-pick" class="muted" style="min-height:18px;margin-top:2px"></div>
    <div id="rate-extra" hidden>
      <label class="lbl" for="rate-text" style="display:block;margin-top:12px">Komentar (neobvezno)</label>
      <textarea id="rate-text" rows="3" maxlength="800" placeholder="Kaj je bilo dobro, kaj bi lahko izboljšali?"
        style="width:100%;font:inherit;padding:10px;border:1px solid var(--line);border-radius:10px;resize:vertical"></textarea>
      <div class="btns"><button class="primary" id="rate-send">Pošlji oceno</button></div>
      <div id="rate-msg" class="muted" style="margin-top:8px"></div>
    </div>
  </div>`;
}

function bindRating(c) {
  const box = document.getElementById('rate-stars');
  if (!box) return;
  const stars = [...box.querySelectorAll('.star')];
  const pick = document.getElementById('rate-pick');
  const extra = document.getElementById('rate-extra');
  const msg = document.getElementById('rate-msg');
  let val = 0;
  const paint = (n) => stars.forEach((b) => b.classList.toggle('on', Number(b.dataset.v) <= n));
  stars.forEach((b) => {
    b.addEventListener('mouseenter', () => paint(Number(b.dataset.v)));
    b.addEventListener('mouseleave', () => paint(val));
    b.addEventListener('click', () => {
      val = Number(b.dataset.v);
      paint(val);
      pick.textContent = `${val}/5 — ${STAR_LBL[val]}`;
      extra.hidden = false;
    });
  });
  document.getElementById('rate-send').addEventListener('click', async () => {
    if (!val) { pick.textContent = 'Najprej izberite zvezdice.'; return; }
    const btn = document.getElementById('rate-send');
    btn.disabled = true;
    msg.textContent = 'Pošiljam …';
    try {
      const token = new URLSearchParams(location.search).get('t') || '';
      const r = await fetch(`/api/public/claim/${encodeURIComponent(token)}/rate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: val, text: document.getElementById('rate-text').value.trim() }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || 'Ocene ni bilo mogoče shraniti.');
      c.rating = data.rating; c.rating_text = data.text || ''; c.rated_at = data.rated_at || '';
      render(c);
      document.getElementById('rate-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (e) {
      msg.textContent = e.message;
      btn.disabled = false;
    }
  });
}
