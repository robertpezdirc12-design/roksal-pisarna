/* ─── Roksal · Moj dan (v3.3) ────────────────────────────────────────────────
   Zaslon za teren, napisan s perspektive monterja:
   - kaj me danes čaka, po vrsti (ura, objekt, naslov, stranka, ekipa),
   - en dotik: navigacija, klic stranki, štoparica, kaj peljem (A4 paket),
     evidenca montaže in sporočilo v pisarno (manjka material, ovira, dodatno delo),
   - vse je veliko in na dotik (delo z rokavicami, sonce, ena roka),
   - ko ni signala, to jasno pove in ne pretvarja, da je vse v redu.

   Namenoma brez tabel in brez cen: monter na terenu ne bere tabel in ne sme
   videti marž — bere kartice in pritiska gumbe.                                */

// ── datumi ──────────────────────────────────────────────────────────────────
function dayISO(d) {
  const x = d || new Date();
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
function dayAdd(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return dayISO(d);
}
const DAY_WEEK = ['nedelja', 'ponedeljek', 'torek', 'sreda', 'četrtek', 'petek', 'sobota'];
const dayHr = (m) => (Number(m || 0) / 60).toFixed(1).replace('.', ',');

// ── povezave, ki jih monter res uporablja ───────────────────────────────────
function telHref(phone) {
  const p = String(phone || '').replace(/[^\d+]/g, '');
  return p ? 'tel:' + p : '';
}
function mapsHref(address) {
  const q = String(address || '').trim();
  if (!q) return '';
  const full = /kranj|slovenija|si\b/i.test(q) ? q : q + ', Slovenija';
  return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(full);
}

// ── fotografija iz telefona → pomanjšan data URL (baza ne raste v neskončnost) ─
function dayPhotoDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Fotografije ni bilo mogoče prebrati.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(reader.result); // če ne uspe pomanjšati, pošlji original
      img.onload = () => {
        const max = 1100;
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        try { resolve(c.toDataURL('image/jpeg', 0.72)); } catch (e) { resolve(reader.result); }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

// ── sporočilo s terena ──────────────────────────────────────────────────────
const DAY_KINDS = {
  manjka: { label: 'Manjka material', icon: 'box' },
  dodatno: { label: 'Dodatno delo / mera', icon: 'ruler' },
  ovira: { label: 'Ovira na terenu', icon: 'alert' },
  stranka: { label: 'Stranka / dostop', icon: 'users' },
  opomba: { label: 'Opomba', icon: 'clipboard' },
};
const DAY_STATUS = { novo: 'Novo', prevzeto: 'V prevzemu', reseno: 'Rešeno' };

function openFieldMessage(scheduleId, projectId, presetKind) {
  const term = (S.data.schedule || []).find((t) => Number(t.id) === Number(scheduleId)) || {};
  let kind = presetKind || 'manjka';
  let photo = '';

  openModal({
    title: 'Sporoči v pisarno',
    subtitle: term.title ? `${term.title}${term.date ? ' · ' + fmtDate(term.date) : ''}` : 'Sporočilo s terena',
    size: '',
    body: `
      <div class="fm-kind-row" id="fmsg-kinds">
        ${Object.entries(DAY_KINDS).map(([k, v]) => `<button type="button" class="fm-kind${k === kind ? ' on' : ''}" data-kind="${k}">
          ${icon(v.icon, 15)} ${esc(v.label)}</button>`).join('')}
      </div>
      <label class="field"><span>Kaj sporočam</span>
        <textarea id="fmsg-text" rows="4" placeholder="Npr. manjkajo 3 deske 140 × 25; stranka želi še 40 cm ograje; dostop blokiran."></textarea>
      </label>
      <div class="fmsg-photo">
        <label class="btn btn-ghost btn-sm" for="fmsg-photo">${icon('camera', 15)} Dodaj fotografijo</label>
        <input type="file" id="fmsg-photo" accept="image/*" capture="environment" hidden />
        <div id="fmsg-photo-prev" class="fmsg-prev hidden"></div>
      </div>
      <p class="hint">Ob povezavi se sporočilo pošlje v pisarno. Brez povezave se shrani v telefon in čaka na pošiljanje, če lokalna shramba deluje.</p>`,
    footer: `<button class="btn btn-ghost" data-close>Prekliči</button>
             <button class="btn btn-primary" id="fmsg-send">${icon('mail', 15)} Pošlji v pisarno</button>`,
  });

  const root = document.querySelector('.modal');
  root.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => {
    kind = b.dataset.kind;
    root.querySelectorAll('[data-kind]').forEach((x) => x.classList.toggle('on', x === b));
  }));

  root.querySelector('#fmsg-photo').addEventListener('change', async (ev) => {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    try {
      photo = await dayPhotoDataUrl(f);
      const prev = root.querySelector('#fmsg-photo-prev');
      prev.classList.remove('hidden');
      prev.innerHTML = `<img src="${photo}" alt="priloga" /><button type="button" class="btn btn-ghost btn-sm" id="fmsg-photo-del">Odstrani</button>`;
      prev.querySelector('#fmsg-photo-del').addEventListener('click', () => {
        photo = '';
        prev.classList.add('hidden');
        prev.innerHTML = '';
      });
    } catch (e) { toast(e.message, 'err'); }
  });

  root.querySelector('#fmsg-send').addEventListener('click', async (ev) => {
    const message = root.querySelector('#fmsg-text').value.trim();
    if (message.length < 3) return toast('Napiši, kaj sporočaš.', 'err');
    ev.target.disabled = true;
    try {
      const row = await api('/field_messages', {
        method: 'POST',
        offlineLabel: 'Sporočilo s terena — ' + ((DAY_KINDS[kind] || {}).label || 'sporočilo'),
        body: {
          schedule_id: scheduleId || null,
          project_id: projectId || term.project_id || null,
          kind,
          message,
          photo,
        },
      });
      closeModal();
      if (row && row.queued) {
        // v3.4: brez signala — sporočilo je v telefonu in gre samo naprej
        toast('Sporočilo je shranjeno v tem brskalniku in čaka na pošiljanje. Preveri čakalno vrsto po vrnitvi povezave.');
        if (typeof updateOutboxUI === 'function') updateOutboxUI();
        if (currentRoute() === 'dan') renderDay();
        return;
      }
      toast('Sporočilo je v pisarni.');
      S.data.field_messages = [row, ...(S.data.field_messages || [])];
      if (currentRoute() === 'dan') renderDay();
    } catch (e) {
      ev.target.disabled = false;
      toast(e.message, 'err');
    }
  });
}

// ── kartica posameznega termina ─────────────────────────────────────────────
function dayCard(t, opts = {}) {
  const role = (S.user && S.user.role) || 'monter';
  const place = t.project_address || t.client_address || '';
  const tel = telHref(t.client_phone);
  const map = mapsHref(place);
  const st = typeof marginTimeInfo === 'function' ? marginTimeInfo(t) : { running: false, minutes: 0 };
  const done = t.status === 'opravljeno';
  const phone = String(t.client_phone || '').trim();
  const stoppedMsg = (S.data.field_messages || []).filter((m) => Number(m.schedule_id) === Number(t.id));

  return `<article class="day-card${opts.next ? ' next' : ''}${done ? ' done' : ''}" data-term="${t.id}">
    <div class="day-card-head">
      <div class="day-time">${esc(t.time || '—')}</div>
      <div class="day-head-main">
        <h3>${esc(t.title || 'Termin')}</h3>
        <p class="day-where">${icon('pin', 13)} ${esc(place || 'naslov ni vpisan')}${t.client_name ? ` · ${esc(t.client_name)}` : ''}</p>
      </div>
      ${opts.next ? '<span class="day-next-flag">Naslednji</span>' : done ? '<span class="day-done-flag">Opravljeno</span>' : ''}
    </div>

    <div class="day-actions">
      ${map ? `<a class="day-btn day-btn-main" href="${map}" target="_blank" rel="noopener">${icon('pin', 17)}<span>Navigiraj</span></a>` : ''}
      ${tel ? `<a class="day-btn" href="${tel}">${icon('phone', 17)}<span>Pokliči</span></a>` : ''}
      <button type="button" class="day-btn${st.running ? ' on' : ''}" data-day-time="${t.id}">
        ${icon(st.running ? 'stop' : 'clock', 17)}<span>${st.running ? 'Ustavi' : st.minutes ? 'Nadaljuj' : 'Začni'}</span>
        ${st.minutes || st.running ? `<small>${st.running ? 'teče' : ''}${st.minutes ? ' ' + dayHr(st.minutes) + ' h' : ''}</small>` : ''}
      </button>
      <button type="button" class="day-btn" data-day-pack="${t.id}">${icon('clipboard', 17)}<span>Kaj peljem</span></button>
      <button type="button" class="day-btn" data-day-report="${t.id}">${icon('camera', 17)}<span>Evidenca</span></button>
      <button type="button" class="day-btn day-btn-msg" data-day-msg="${t.id}">${icon('mail', 17)}<span>Sporoči</span></button>
    </div>

    <div class="day-meta">
      ${t.crew ? `<span>${icon('users', 12)} ${esc(t.crew)}</span>` : ''}
      ${phone ? `<span>${icon('phone', 12)} ${esc(phone)}</span>` : ''}
      ${t.notes ? `<span class="day-note">${icon('clipboard', 12)} ${esc(t.notes)}</span>` : ''}
      ${stoppedMsg.length ? `<span class="day-msg-count">${icon('mail', 12)} ${stoppedMsg.length} sporočilo${stoppedMsg.length > 1 ? 'a' : ''} v pisarni</span>` : ''}
    </div>
  </article>`;
}

// ── stran »Moj dan« ─────────────────────────────────────────────────────────
async function renderDay() {
  const view = document.getElementById('view');
  view.innerHTML = `<div class="day-wrap"><div class="day-loading">Nalagam današnje delo …</div></div>`;

  // Prazen odgovor pomeni, da terminov ni; napaka ni enaka praznemu seznamu.
  let scheduleOk = true, messagesOk = true;
  const [termsResult, messagesResult] = await Promise.all([
    api('/schedule').catch(() => { scheduleOk = false; return null; }),
    api('/field_messages').catch(() => { messagesOk = false; return null; }),
  ]);
  await loadResource('time_entries', true).catch(() => {});
  if (scheduleOk) S.data.schedule = termsResult;
  if (messagesOk) S.data.field_messages = messagesResult;
  let terms = Array.isArray(S.data.schedule) ? S.data.schedule : [];
  const messages = Array.isArray(S.data.field_messages) ? S.data.field_messages : [];
  // strežnik vrne po id (najnovejše prvo) — za teren mora biti po datumu in uri
  terms = terms.slice().sort((a, b) =>
    String(a.date + (a.time || '')).localeCompare(String(b.date + (b.time || ''))));

  const today = dayISO();
  const tomorrow = dayAdd(1);
  const weekEnd = dayAdd(7);
  const open = terms.filter((t) => t.status !== 'opravljeno' && String(t.date || '') >= today);
  const todayTerms = open.filter((t) => t.date === today);
  const tomorrowTerms = open.filter((t) => t.date === tomorrow);
  const laterTerms = open.filter((t) => t.date > tomorrow && t.date <= weekEnd);
  const doneToday = terms.filter((t) => t.date === today && t.status === 'opravljeno');
  const nextTerm = todayTerms[0] || open[0] || null;
  const nextId = nextTerm?.id;
  const remainingToday = todayTerms.filter((t) => Number(t.id) !== Number(nextId));
  const remainingTomorrow = tomorrowTerms.filter((t) => Number(t.id) !== Number(nextId));
  const remainingLater = laterTerms.filter((t) => Number(t.id) !== Number(nextId));

  const role = (S.user && S.user.role) || 'monter';
  const mine = messages.filter((m) => m.status !== 'reseno');
  const fresh = mine.filter((m) => m.status === 'novo');
  const hoursToday = (S.data.time_entries || [])
    .filter((x) => todayTerms.some((t) => Number(t.id) === Number(x.schedule_id)))
    .reduce((s, x) => s + (Number(x.minutes) || 0), 0);

  const dateLabel = new Date().toLocaleDateString('sl-SI', { weekday: 'long', day: 'numeric', month: 'long' });
  const firstName = String((S.user && S.user.name) || '').split(' ')[0];

  // med nalaganjem se je monter morda že premaknil na drugo stran —
  // takrat tega zaslona ne smemo narisati čez tistega, ki ga gleda
  if (typeof currentRoute === 'function' && currentRoute() !== 'dan') return;

  view.innerHTML = `
    <div class="day-wrap">
      <div class="day-hero">
        <div class="day-hero-top">
          <div>
            <div class="day-date">${esc(dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1))}</div>
            <h2>${esc(firstName)}, ${!scheduleOk ? 'urnika ni bilo mogoče osvežiti' : todayTerms.length ? (todayTerms.length === 1 ? 'danes imaš 1 termin' : `danes imaš ${todayTerms.length} termine`) : 'danes ni planiranega dela'}</h2>
            <p class="day-sub">${!scheduleOk ? 'Prikazani so lahko prejšnji podatki. Preveri povezavo ali pokliči v pisarno.' : todayTerms.length
              ? `Začetek ob ${esc(todayTerms[0].time || '—')} · ${esc(todayTerms[0].project_address || todayTerms[0].project_title || '')}`
              : open.length
                ? `Naslednji termin: ${esc(fmtDate(open[0].date))} ob ${esc(open[0].time || '—')} · ${esc(open[0].project_address || open[0].project_title || '')}`
                : 'Poglej planer ali se javi v pisarno.'}${hoursToday ? ` · doslej ${dayHr(hoursToday)} h` : ''}</p>
          </div>
          <div class="day-hero-actions">
            <a class="btn btn-ghost btn-sm" href="#/planer">${icon('calendar', 15)} Planer</a>
          </div>
        </div>
      </div>

      <div id="day-outbox-note" class="day-outbox hidden"></div>

      ${!scheduleOk ? `<div class="day-alert" role="status"><b>${icon('alert', 15)} Urnik ni osvežen</b><span>Podatki spodaj so lahko zastareli. Preveri v pisarni.</span><button type="button" class="btn btn-ghost btn-sm" id="day-retry">Poskusi znova</button></div>` : ''}
      ${!messagesOk ? `<div class="day-alert" role="status"><b>${icon('alert', 15)} Sporočil ni bilo mogoče osvežiti</b><span>Prikazana sporočila so lahko zastarela.</span>${scheduleOk ? '<button type="button" class="btn btn-ghost btn-sm" id="day-retry">Poskusi znova</button>' : ''}</div>` : ''}

      ${nextTerm ? `<section class="day-section" aria-label="Naslednji termin">
        <div class="day-section-head"><h3>Naslednje delo</h3><span class="day-count">${nextTerm.date === today ? 'Danes' : nextTerm.date === tomorrow ? 'Jutri' : esc(fmtDate(nextTerm.date))}</span></div>
        ${dayCard(nextTerm, { next: true })}
      </section>` : scheduleOk ? `<div class="day-empty">${icon('sun', 22)}<h4>Ni prihajajočih terminov</h4><p>Če pričakuješ delo, preveri planer ali pokliči v pisarno.</p></div>` : ''}

      <section class="day-tools" aria-label="Terenska orodja">
        <div class="day-section-head"><h3>Terenska orodja</h3></div>
        <div class="day-quick">
          <a class="day-quick-btn" href="#/capture">${icon('camera', 18)}<span>Nov zajem</span></a>
          <a class="day-quick-btn" href="#/sketch">${icon('pen', 18)}<span>Skica</span></a>
          <a class="day-quick-btn" href="#/forms">${icon('clipboard', 18)}<span>Meritveni listi</span></a>
          <a class="day-quick-btn" href="#/montaza">${icon('wrench', 18)}<span>Pogoji in izračun</span></a>
          <button type="button" class="day-quick-btn" id="day-msg-quick">${icon('mail', 18)}<span>Sporoči</span></button>
        </div>
      </section>

      ${mine.length ? `<div class="day-alert">
        <b>${icon('alert', 15)} ${fresh.length
          ? (fresh.length === 1 ? 'Eno sporočilo' : fresh.length === 2 ? 'Dve sporočili'
            : fresh.length + ' ' + slPlural(fresh.length, 'sporočilo', 'sporočili', 'sporočila', 'sporočil')) + ' pisarna še ni prevzela'
          : mine.length + ' ' + slPlural(mine.length, 'v prevzemu', 'v prevzemu', 'v prevzemu', 'v prevzemu')}</b>
        <span>Pisarna jih vidi; ko jih reši, se stanje pokaže tudi tukaj.</span>
      </div>` : ''}

      ${remainingToday.length ? `<div class="day-section">
        <div class="day-section-head"><h3>Drugi termini danes</h3><span class="day-count">${remainingToday.length}</span></div>
        ${remainingToday.map((t) => dayCard(t)).join('')}
      </div>` : ''}

      ${doneToday.length ? `<div class="day-section">
        <div class="day-section-head"><h3>Opravljeno danes</h3><span class="day-count">${doneToday.length}</span></div>
        ${doneToday.map((t) => `<div class="day-done-row">${icon('check', 15)} <b>${esc(t.title)}</b><span>${esc(t.time || '')}</span></div>`).join('')}
      </div>` : ''}

      ${remainingTomorrow.length ? `<div class="day-section">
        <div class="day-section-head"><h3>Jutri</h3><span class="day-count">${remainingTomorrow.length}</span></div>
        ${remainingTomorrow.map((t) => dayCard(t)).join('')}
      </div>` : ''}

      ${remainingLater.length ? `<div class="day-section">
        <div class="day-section-head"><h3>Ta teden</h3><span class="day-count">${remainingLater.length}</span></div>
        ${remainingLater.map((t) => `<div class="day-week-row" data-term="${t.id}">
          <div><b>${fmtDate(t.date)}</b> <span class="muted">${esc(t.time || '')}</span></div>
          <div class="day-week-title">${esc(t.title)}</div>
          <div class="muted">${esc(t.project_address || '')}</div>
        </div>`).join('')}
      </div>` : ''}

      ${messages.length ? `<div class="day-section">
        <div class="day-section-head"><h3>Moja sporočila pisarni</h3><span class="day-count">${messages.length}</span></div>
        <div class="day-msg-list">
          ${messages.slice(0, 6).map((m) => `<div class="day-msg ${m.status}">
            <div class="day-msg-top">${icon((DAY_KINDS[m.kind] || DAY_KINDS.opomba).icon, 14)}
              <b>${esc((DAY_KINDS[m.kind] || DAY_KINDS.opomba).label)}</b>
              <span class="day-msg-status">${esc(DAY_STATUS[m.status] || m.status)}</span></div>
            <p>${esc(m.message)}</p>
            <div class="day-msg-foot">${esc(m.schedule_title || m.project_title || '')}${m.created_at ? ' · ' + relTime(m.created_at) : ''}${m.resolved_by ? ' · rešil ' + esc(m.resolved_by) : ''}</div>
          </div>`).join('')}
        </div>
      </div>` : ''}

      <div id="day-tp-host"></div>

      ${role !== 'monter' ? `<p class="day-foot">Pogled s terena. Za urejanje terminov obrni na <a href="#/schedule">Dobave in montaže</a> ali <a href="#/planer">Planer</a>.</p>` : ''}
    </div>`;

  if (typeof OQ !== 'undefined') {
    OQ.count().then((n) => {
      const box = document.querySelector('#day-outbox-note');
      if (!box) return;
      box.classList.toggle('hidden', !n);
      box.innerHTML = n
        ? icon('clock', 15) + ' <b>' + n + ' ' + slPlural(n, 'vnos', 'vnosa', 'vnosi', 'vnosov') + '</b> v telefonu ' +
          slPlural(n, 'čaka', 'čakata', 'čakajo', 'čaka') + ' na pošiljanje. ' +
          '<button class="btn btn-ghost btn-sm" id="day-outbox-open">Poglej</button>'
        : '';
      const b = document.getElementById('day-outbox-open');
      if (b) b.addEventListener('click', () => openOutbox());
    }).catch(() => {});
  }
  // ── vezave ────────────────────────────────────────────────────────────────
  document.getElementById('day-retry')?.addEventListener('click', () => renderDay());
  view.querySelectorAll('[data-day-time]').forEach((b) => b.addEventListener('click', () => {
    const row = (S.data.schedule || []).find((x) => Number(x.id) === Number(b.dataset.dayTime));
    if (row && typeof marginToggleTime === 'function') marginToggleTime(row, () => renderDay());
    else toast('Merjenje časa ni na voljo.', 'err');
  }));
  view.querySelectorAll('[data-day-pack]').forEach((b) => b.addEventListener('click', () => {
    const row = (S.data.schedule || []).find((x) => Number(x.id) === Number(b.dataset.dayPack)) || {};
    if (typeof openFieldPack === 'function') openFieldPack(row.project_id, row.id);
    else toast('Terenski paket ni na voljo.', 'err');
  }));
  view.querySelectorAll('[data-day-report]').forEach((b) => b.addEventListener('click', () => {
    if (typeof openFieldReport === 'function') openFieldReport(Number(b.dataset.dayReport));
    else toast('Evidenca montaže ni na voljo.', 'err');
  }));
  view.querySelectorAll('[data-day-msg]').forEach((b) => b.addEventListener('click', () => {
    const row = (S.data.schedule || []).find((x) => Number(x.id) === Number(b.dataset.dayMsg)) || {};
    openFieldMessage(row.id, row.project_id);
  }));
  document.getElementById('day-msg-quick')?.addEventListener('click', () => {
    const row = todayTerms[0] || open[0] || {};
    openFieldMessage(row.id || null, row.project_id || null);
  });

  // v3.15: pisarna na Moj dan vidi, kje se objekti ustavljajo (monterju to ni v pomoč)
  if (role !== 'monter' && typeof renderPotekDayCard === 'function') renderPotekDayCard().catch(() => {});
}

// ── pisarna: sporočila s terena na nadzorni plošči ──────────────────────────
function fieldInboxCard(list) {
  const rows = Array.isArray(list) ? list : [];
  return `<div class="card inbox-card">
    <div class="card-head"><div><h3>Sporočila s terena</h3>
      <p class="sub">${rows.length ? rows.length + ' odprtih — monter čaka na odgovor' : 'Nič odprtega s terena'}</p></div>
      <div class="right"><a class="btn btn-ghost btn-sm" href="#/dan">${icon('sun', 13)} Moj dan</a></div></div>
    <div class="card-body tight">
      ${rows.length ? rows.map((m) => `<div class="inbox-item ${m.status}" data-inbox="${m.id}">
        <div class="inbox-ico">${icon((DAY_KINDS[m.kind] || DAY_KINDS.opomba).icon, 15)}</div>
        <div class="inbox-main">
          <div class="inbox-top"><b>${esc((DAY_KINDS[m.kind] || DAY_KINDS.opomba).label)}</b>
            <span class="inbox-status">${esc(DAY_STATUS[m.status] || m.status)}</span></div>
          <p>${esc(m.message)}</p>
          <div class="inbox-foot">
            ${esc(m.user_name || '')}${m.schedule_title ? ' · ' + esc(m.schedule_title) : ''}${m.created_at ? ' · ' + relTime(m.created_at) : ''}
          </div>
        </div>
        <div class="inbox-actions">
          ${m.status === 'novo' ? `<button class="btn btn-sm btn-ghost" data-inbox-take="${m.id}">Prevzemi</button>` : ''}
          <button class="btn btn-sm btn-primary" data-inbox-done="${m.id}">Rešeno</button>
        </div>
      </div>`).join('')
        : `<div style="padding:16px;text-align:center;color:var(--muted);font-size:13px">Terenske ekipe ne javljajo težav.</div>`}
    </div>
  </div>`;
}

async function fieldInboxSet(id, status) {
  try {
    const row = await api('/field_messages/' + id, {
      method: 'PUT',
      body: { status, resolved_at: status === 'reseno' ? new Date().toISOString().slice(0, 19).replace('T', ' ') : '', resolved_by: (S.user && S.user.name) || '' },
    });
    toast(status === 'reseno' ? 'Sporočilo označeno kot rešeno.' : 'Sporočilo prevzeto.');
    const list = (S.dashboard && S.dashboard.fieldMessages) || [];
    const i = list.findIndex((x) => Number(x.id) === Number(id));
    if (i >= 0) { if (status === 'reseno') list.splice(i, 1); else Object.assign(list[i], row); }
    renderDashboard();
  } catch (e) { toast(e.message, 'err'); }
}

function bindFieldInbox(root) {
  (root || document).querySelectorAll('[data-inbox-take]').forEach((b) =>
    b.addEventListener('click', () => fieldInboxSet(Number(b.dataset.inboxTake), 'prevzeto')));
  (root || document).querySelectorAll('[data-inbox-done]').forEach((b) =>
    b.addEventListener('click', () => fieldInboxSet(Number(b.dataset.inboxDone), 'reseno')));
}
