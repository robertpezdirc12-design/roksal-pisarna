/* ─── Roksal · Vračilo materiala s terena (v3.8) ────────────────────────────
   Monter ob koncu montaže pove, kaj mu je ostalo in kar pripelje nazaj v
   skladišče. Vsaka vrstica je zapis `material_returns` s statusom
   `za_knjizenje`; pisarna ga na strani Skladišče s klikom »Knjiži v zalogo«
   doda k zalogi materiala (`materials.stock`) in zapis zapre.

   Zakaj tako: prej je ostanek obstajal samo v glavi monterja in na pakirni
   listi — zaloga v aplikaciji se s terenom ni ujemala.
   ─────────────────────────────────────────────────────────────────────────── */

const VRACILA_STATUS = { za_knjizenje: 'za knjiženje', knjizeno: 'knjiženo' };

function vracilaAll() {
  return (S.data.material_returns || []).slice();
}
function vracilaForProject(projectId) {
  return vracilaAll().filter((r) => Number(r.project_id) === Number(projectId));
}
function vracilaPending() {
  return vracilaAll().filter((r) => (r.status || 'za_knjizenje') === 'za_knjizenje');
}

async function loadVracila() {
  if (!S.data.material_returns) await loadResource('material_returns').catch(() => {});
  return S.data.material_returns || [];
}

// ── kartica v evidenci montaže: kaj bo monter pripeljal nazaj ───────────────
// Obrazec je namerno *v kartici* in ne v novem modalnem oknu — evidenca
// montaže je modal, ki bi ga drugo okno zaprlo (in monter bi izgubil kljukice).
async function mountVracilaBox(host, projectId) {
  if (!host) return;
  let list = [];
  let mats = [];
  let mode = 'list';
  const rows = [{ material_id: '', name: '', qty: '', unit: 'kos', open: false }];

  const reload = async () => {
    try { await loadVracila(); list = vracilaForProject(projectId); } catch (e) { list = []; }
  };
  await reload();

  const rowHtml = (r, i) => `
    <div class="vr-form-row" data-i="${i}">
      <select class="input vr-mat" data-i="${i}">
        <option value="">— izberi material —</option>
        ${mats.map((m) => `<option value="${m.id}" data-unit="${esc(m.unit || 'kos')}" ${String(r.material_id) === String(m.id) ? 'selected' : ''}>${esc(m.name)}${m.sku ? ' · ' + esc(m.sku) : ''}</option>`).join('')}
        <option value="drugo" ${r.material_id === 'drugo' ? 'selected' : ''}>— drugo (vpišem sam) —</option>
      </select>
      <input class="input vr-name" data-i="${i}" placeholder="naziv" value="${esc(r.name)}" ${r.material_id && r.material_id !== 'drugo' ? 'style="display:none"' : ''} />
      <input class="input vr-qty" data-i="${i}" inputmode="decimal" placeholder="kol." value="${esc(r.qty)}" />
      <select class="input vr-unit" data-i="${i}">
        ${['kos', 'm', 'm²', 'paket', 'kg'].map((u) => `<option ${r.unit === u ? 'selected' : ''}>${u}</option>`).join('')}
      </select>
      ${rows.length > 1 ? `<button class="btn btn-ghost btn-sm vr-del" data-i="${i}" title="Odstrani vrstico">✕</button>` : '<span></span>'}
    </div>`;

  const listHtml = () => `
    <div class="card-head">
      <h3>Ostanek materiala</h3>
      <button class="btn btn-ghost btn-sm" id="vr-add" style="margin-left:auto">${icon('plus', 14)} Dodaj</button>
    </div>
    <div class="card-body">
      ${list.length ? `<div class="vr-list">${list.map((r) => `
        <div class="vr-row">
          <span class="vr-name">${esc(r.name)}</span>
          <span class="vr-qty">${num(r.qty)} ${esc(r.unit || '')}</span>
          <span class="badge ${(r.status === 'knjizeno') ? 'b-green' : 'b-amber'}">${esc(VRACILA_STATUS[r.status] || r.status)}</span>
        </div>`).join('')}</div>`
      : `<p class="sub" style="margin:0">Nič za vračilo. Če ti je ostalo desk, letev ali vijakov, jih vpiši — pisarna jih doda nazaj v zalogo.</p>`}
      <div class="hint" style="margin-top:8px">Vpišeš le ostanek, ki ga pripelješ nazaj. Pisarna ga knjiži v Skladišču.</div>
    </div>`;

  const formHtml = () => `
    <div class="card-head"><h3>Vračilo materiala</h3>
      <button class="btn btn-ghost btn-sm" id="vr-cancel" style="margin-left:auto">Prekliči</button></div>
    <div class="card-body">
      <div id="vr-rows">${rows.map(rowHtml).join('')}</div>
      <button class="btn btn-ghost btn-sm" id="vr-add-row" style="margin-top:8px">${icon('plus', 14)} Še ena vrstica</button>
      <div class="field" style="margin-top:10px;margin-bottom:0"><label>Opomba (neobvezno)</label>
        <input class="input" id="vr-note" placeholder="npr. 2 deski sta počeni, vračam 6 celih" /></div>
      <button class="btn btn-primary btn-sm" id="vr-save" style="margin-top:12px;width:100%">${icon('check', 14)} Shrani vračilo</button>
      <div class="hint" style="margin-top:8px">Zapis gre pisarni v Skladišče; ko ga potrdi, se zaloga poveča.</div>
    </div>`;

  const bindForm = () => {
    const box = host.querySelector('#vr-rows');
    const redraw = () => { box.innerHTML = rows.map(rowHtml).join(''); bindForm(); };
    box.querySelectorAll('.vr-mat').forEach((el) => el.addEventListener('change', (e) => {
      const i = Number(e.target.dataset.i);
      const opt = e.target.selectedOptions[0];
      rows[i].material_id = e.target.value;
      if (e.target.value && e.target.value !== 'drugo') {
        rows[i].name = opt.textContent.split(' · ')[0];
        rows[i].unit = opt.dataset.unit || 'kos';
      } else if (e.target.value === 'drugo') {
        rows[i].name = '';
      }
      redraw();
    }));
    box.querySelectorAll('.vr-name').forEach((el) => el.addEventListener('input', (e) => { rows[Number(e.target.dataset.i)].name = e.target.value; }));
    box.querySelectorAll('.vr-qty').forEach((el) => el.addEventListener('input', (e) => { rows[Number(e.target.dataset.i)].qty = e.target.value; }));
    box.querySelectorAll('.vr-unit').forEach((el) => el.addEventListener('change', (e) => { rows[Number(e.target.dataset.i)].unit = e.target.value; }));
    box.querySelectorAll('.vr-del').forEach((el) => el.addEventListener('click', (e) => {
      rows.splice(Number(e.currentTarget.dataset.i), 1);
      box.innerHTML = rows.map(rowHtml).join('');
      bindForm();
    }));
    host.querySelector('#vr-add-row').addEventListener('click', () => {
      rows.push({ material_id: '', name: '', qty: '', unit: 'kos' });
      box.innerHTML = rows.map(rowHtml).join('');
      bindForm();
    });
    host.querySelector('#vr-cancel').addEventListener('click', () => { mode = 'list'; draw(); });
    host.querySelector('#vr-save').addEventListener('click', async () => {
      const note = host.querySelector('#vr-note').value.trim();
      const valid = rows.filter((r) => r.name.trim() && Number(String(r.qty).replace(',', '.')) > 0);
      if (!valid.length) return toast('Vpiši vsaj eno vrstico z nazivom in količino.', 'err');
      const btn = host.querySelector('#vr-save');
      btn.disabled = true;
      let queued = false;
      try {
        for (const r of valid) {
          const saved = await api('/material_returns', {
            method: 'POST',
            offlineLabel: 'Vračilo materiala',
            body: {
              project_id: projectId || '',
              material_id: r.material_id && r.material_id !== 'drugo' ? Number(r.material_id) : '',
              name: r.name.trim(),
              qty: Number(String(r.qty).replace(',', '.')),
              unit: r.unit || 'kos',
              note,
            },
          });
          if (saved && saved.queued) queued = true;
        }
        S.data.material_returns = null;
        toast(queued ? 'Vračilo je shranjeno v telefonu — gre v skladišče, ko pride signal.'
          : `Shranjeno za knjiženje: ${valid.length} ${valid.length === 1 ? 'vrstica' : 'vrstice'}.`);
        if (typeof updateOutboxUI === 'function') updateOutboxUI();
        await reload();
        rows.length = 0;
        rows.push({ material_id: '', name: '', qty: '', unit: 'kos' });
        mode = 'list';
        draw();
      } catch (e) {
        toast(e.message, 'err');
        btn.disabled = false;
      }
    });
  };

  const draw = () => {
    host.innerHTML = mode === 'list' ? listHtml() : formHtml();
    if (mode === 'list') {
      host.querySelector('#vr-add').addEventListener('click', async () => {
        if (!mats.length) {
          try { if (!S.data.materials) await loadResource('materials'); mats = S.data.materials || []; } catch (e) { mats = []; }
        }
        mode = 'form';
        draw();
      });
    } else {
      bindForm();
    }
  };
  draw();
}

// ── kartica na strani Skladišče: čaka na knjiženje ──────────────────────────
async function renderVracilaCard() {
  const view = document.getElementById('view');
  if (!view) return;
  const host = document.createElement('div');
  host.className = 'card vr-card';
  host.id = 'vracila-card';
  const head = view.querySelector('.page-head');
  if (head && head.nextSibling) view.insertBefore(host, head.nextSibling);
  else view.appendChild(host);

  let list = [];
  try { list = await loadVracila(); } catch (e) { /* brez */ }
  const canBook = typeof can === 'function' && can('materials', 'update');

  const draw = async () => {
    if (!S.data.material_returns || S.data.material_returns === null) {
      try { list = await loadVracila(); } catch (e) { list = []; }
    }
    const pending = list.filter((r) => (r.status || 'za_knjizenje') === 'za_knjizenje');
    host.dataset.pending = String(pending.length);
    if (!pending.length) {
      host.innerHTML = `<div class="card-body vr-empty">${icon('check', 15)}
        <div><b>Vsa vračila so knjižena.</b> Ko monter s terena pripelje ostanek, se pojavi tukaj.</div></div>`;
      return;
    }
    const total = pending.length;
    host.innerHTML = `
      <div class="card-head"><h3>Vračila s terena <span class="badge b-amber">${total}</span></h3>
        <span class="sub" style="margin-left:auto">${canBook ? 'Knjiži v zalogo, ko material pripeljejo' : 'Knjiženje opravi pisarna'}</span></div>
      <div class="table-wrap"><table class="tbl">
        <thead><tr><th>Material</th><th>Objekt</th><th style="text-align:right">Količina</th><th>Vpisal</th><th></th></tr></thead>
        <tbody>${pending.map((r) => `<tr>
          <td><div class="strong">${esc(r.name)}</div><div class="sub">${esc(r.material_sku || '')}</div></td>
          <td>${esc(r.project_title || '—')}<div class="sub">${esc(r.project_address || '')}</div></td>
          <td class="num">${num(r.qty)} ${esc(r.unit || '')}</td>
          <td>${esc(r.created_by || '—')}<div class="sub">${fmtDate(r.created_at)}</div></td>
          <td class="actions"><div class="row-actions">
            ${canBook ? `<button class="btn btn-ghost btn-sm" data-book="${r.id}">${icon('check', 14)} Knjiži</button>` : ''}
            <button class="btn btn-ghost btn-sm" data-drop="${r.id}" title="Prekliči vračilo">✕</button>
          </div></td>
        </tr>`).join('')}</tbody></table></div>`;

    host.querySelectorAll('[data-book]').forEach((b) => b.addEventListener('click', () => bookReturn(Number(b.dataset.book), draw)));
    host.querySelectorAll('[data-drop]').forEach((b) => b.addEventListener('click', () => dropReturn(Number(b.dataset.drop), draw)));
  };
  await draw();
}

async function bookReturn(id, done) {
  const r = vracilaAll().find((x) => Number(x.id) === Number(id));
  if (!r) return;
  const btn = document.querySelector(`[data-book="${id}"]`);
  if (btn) btn.disabled = true;
  try {
    if (r.material_id) {
      const mat = (S.data.materials || []).find((x) => Number(x.id) === Number(r.material_id));
      if (mat) {
        const stock = Number(mat.stock || 0) + Number(r.qty || 0);
        await api(`/materials/${mat.id}`, { method: 'PUT', body: { ...mat, stock: Math.round(stock * 100) / 100 } });
        S.data.materials = null;
      }
    }
    const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
    await api(`/material_returns/${r.id}`, {
      method: 'PUT',
      body: { ...r, status: 'knjizeno', booked_at: stamp, booked_by: (S.user || {}).name || '' },
    });
    S.data.material_returns = null;
    list = [];
    toast(r.material_id ? `Knjiženo v zalogo: ${r.name} +${num(r.qty)} ${r.unit || ''}.`
      : 'Zapis zaprt. Material ni povezan s šifro — zalogo popravi ročno.');
    if (done) await done();
  } catch (e) {
    toast(e.message, 'err');
    if (btn) btn.disabled = false;
  }
}

async function dropReturn(id, done) {
  try {
    await api(`/material_returns/${id}`, { method: 'DELETE' });
    S.data.material_returns = null;
    toast('Vračilo preklicano.');
    if (done) await done();
  } catch (e) { toast(e.message, 'err'); }
}


/* ── predlog naročilnice: material pod minimumom (v3.9) ────────────────────
   Ko se po knjiženju vračil pokaže, da je zaloge premalo, pisarna ne rabi
   iskati po dobaviteljih: tu je seznam in en klik za osnutek naročilnice. */
async function renderReorderCard() {
  const view = document.getElementById('view');
  if (!view) return;
  if (!S.data.materials) { try { await loadResource('materials'); } catch (e) { return; } }
  const low = (S.data.materials || []).filter((m) => Number(m.stock) <= Number(m.min_stock || 0) && Number(m.min_stock || 0) > 0);
  if (!low.length) return;

  const host = document.createElement('div');
  host.className = 'card reorder-card';
  host.id = 'reorder-card';
  const anchor = document.getElementById('vracila-card');
  if (anchor && anchor.nextSibling) view.insertBefore(host, anchor.nextSibling);
  else {
    const head = view.querySelector('.page-head');
    if (head && head.nextSibling) view.insertBefore(host, head.nextSibling);
    else view.appendChild(host);
  }

  const qtyFor = (m) => {
    const min = Number(m.min_stock || 0);
    const stock = Number(m.stock || 0);
    const need = Math.ceil((min - stock) * 100) / 100;
    return need > 0 ? need : min;
  };

  host.innerHTML = `
    <div class="card-head"><div><h3>Zaloga pod minimumom <span class="badge b-red">${low.length}</span></h3>
      <p class="sub">Predlog naročilnice — količine dopolniš do minimuma</p></div>
      <div class="right"><button class="btn btn-primary btn-sm" id="ro-make">${icon('cart', 14)} Ustvari osnutek</button></div></div>
    <div class="table-wrap"><table class="tbl">
      <thead><tr><th>Material</th><th style="text-align:right">Zaloga</th><th style="text-align:right">Min.</th><th style="text-align:right">Naroči</th></tr></thead>
      <tbody>${low.map((m) => `<tr>
        <td><div class="strong">${esc(m.name)}</div><div class="sub">${esc(m.sku || '')}</div></td>
        <td class="num">${num(m.stock)} ${esc(m.unit || '')}</td>
        <td class="num muted">${num(m.min_stock)} ${esc(m.unit || '')}</td>
        <td class="num"><input class="input ro-qty" data-id="${m.id}" value="${qtyFor(m)}" inputmode="decimal" style="width:96px;text-align:right" /></td>
      </tr>`).join('')}</tbody></table></div>`;

  host.querySelector('#ro-make').addEventListener('click', async () => {
    const btn = host.querySelector('#ro-make');
    btn.disabled = true;
    try {
      const items = [...host.querySelectorAll('.ro-qty')].map((el) => {
        const m = low.find((x) => String(x.id) === String(el.dataset.id));
        const qty = Number(String(el.value).replace(',', '.'));
        return m && qty > 0 ? { material_id: m.id, name: m.name, sku: m.sku || '', unit: m.unit || 'kos', qty, price: Number(m.price || 0) } : null;
      }).filter(Boolean);
      if (!items.length) throw new Error('Vpiši vsaj eno količino.');
      const po = await api('/purchase_orders', {
        method: 'POST',
        body: { status: 'osnutek', note: 'Predlog iz skladišča — zaloga pod minimumom', items },
      });
      S.data.purchase_orders = null;
      toast(`Osnutek naročilnice ${po.number || ''} je pripravljen.`);
      location.hash = '#/orders';
    } catch (e) {
      toast(e.message, 'err');
      btn.disabled = false;
    }
  });
}
