/* ─── Roksal · Nastavitve (v3.41) ───────────────────────────────────────────
   En zaslon za tisto, kar je bilo prej v kodi in okolju: podatki podjetja in
   banke (gredo na vsak dokument in v UPN QR), številčenje dokumentov, prag
   donosnosti naročila. Piše lahko le administrator; vsaka sprememba gre v
   dejavnost. Kar še ni nastavljivo, je na dnu strani povedano — ne skrito.  */

const SETTINGS_GROUPS = [
  { g: 'company', title: 'Podjetje in banka', sub: 'Ti podatki so na ponudbah, računih, opominih, garancijah in v UPN QR kodi.' },
  { g: 'numbering', title: 'Številčenje dokumentov', sub: 'Predlog številke, ki ga aplikacija ponudi pri novem dokumentu.' },
  { g: 'money', title: 'Prag donosnosti naročila', sub: 'Opozorilo pri ponudbi, ne blokada: majhno naročilo nosi enako pripravo in pot kot veliko.' },
];

function settingsDefs() {
  const d = (typeof window !== 'undefined' && window.ROKSAL_SETTINGS_DEFS) || {};
  return d.DEFS || [];
}
function settingsMeta() {
  const d = (typeof window !== 'undefined' && window.ROKSAL_SETTINGS_DEFS) || {};
  return d;
}
function setVal(k, fallback) {
  const v = (S.settings || {})[k];
  return v === undefined || v === null || v === '' ? (fallback === undefined ? '' : fallback) : v;
}
function setNum(k) { return Number(String(setVal(k, '0')).replace(',', '.')) || 0; }

// ── branje nastavitev (enkrat na sejo; prisiljeno ob vstopu na zaslon) ──────
async function loadSettingsClient(force) {
  if (S.settingsLoaded && !force) return S.settings || {};
  try {
    const r = await api('/settings');
    S.settings = r.values || {};
    S.settingsSources = r.sources || {};
    S.settingsUpdated = r.updated || {};
    S.ibanIsTest = !!r.ibanIsTest;
    S.settingsLoaded = true;
  } catch (e) {
    // monter in okolja brez pravic: uporabi privzete vrednosti, brez motenja
    if (!S.settings) {
      S.settings = {};
      settingsDefs().forEach((d) => { S.settings[d.k] = d.def; });
    }
  }
  return S.settings || {};
}

// ── prag donosnosti: opozorilo, ki ga uporablja urejevalnik ponudbe ────────
function minOrderEur() { return setNum('money.min_order_eur'); }
function travelCostEur() { return setNum('money.travel_cost_eur'); }
function minOrderBelow(total) {
  const min = minOrderEur();
  return min > 0 && Number(total || 0) > 0 && Number(total) < min;
}
// HTML opozorila pod seštevkom postavk (prazno = v redu ali izklopljeno)
function minOrderWarningHtml(total) {
  const min = minOrderEur();
  if (!min || !(Number(total) > 0) || Number(total) >= min) return '';
  const travel = travelCostEur();
  const manjka = min - Number(total);
  return `<div class="min-warn" role="status">
    <b>Pod pragom ${money2(min)}:</b>
    ${travel > 0
      ? `priprava in pot (ocena ${money2(travel)}) pobereta ves dobiček tega posla — do praga manjka ${money2(manjka)}.`
      : `naročilo ne pokrije priprave in poti — do praga manjka ${money2(manjka)}.`}
    Dvigni ceno ali združi z drugim delom. <span class="sub">Prag je v Nastavitvah; to je opozorilo, ne blokada.</span>
  </div>`;
}

// ── predlog številke z vrednostmi iz obrazca (pred shranjevanjem) ──────────
function settingsPreviewNumber(kind, vals) {
  const v = vals || S.settings || {};
  const prefix = (kind === 'invoices' ? v['numbering.invoice_prefix'] : v['numbering.quote_prefix']) || (kind === 'invoices' ? 'RAČ' : 'PON');
  const pad = Math.max(1, Math.min(6, Number(v['numbering.pad']) || 3));
  const yearly = String(v['numbering.yearly'] == null ? '1' : v['numbering.yearly']) !== '0';
  const year = new Date().getFullYear();
  // enako pravilo kot nextNumber: štejejo le številke v obliki PON-2026-045
  const nums = (S.data[kind] || [])
    .map((r) => String(r.number || '').trim().match(/^[^\s-]+-(\d{4})-(\d+)$/))
    .filter(Boolean)
    .filter((m) => !yearly || Number(m[1]) === year)
    .map((m) => Number(m[2]));
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  return `${prefix}-${year}-${String(next).padStart(pad, '0')}`;
}

// ── zaslon ────────────────────────────────────────────────────────────────
async function renderNastavitve() {
  const view = document.getElementById('view');
  view.innerHTML = '<div class="card" style="padding:22px"><p class="sub">Berem nastavitve …</p></div>';
  // predogled številčenja potrebuje obstoječe številke dokumentov
  await Promise.all([loadResource('quotes').catch(() => {}), loadResource('invoices').catch(() => {})]);
  const r = await api('/settings').catch((e) => ({ error: e.message }));
  if (r.error) {
    view.innerHTML = `<div class="card"><div class="empty" style="padding:30px">
      <div class="ico-wrap">${icon('lock', 24)}</div>
      <h4>Nastavitve niso na voljo</h4><p>${esc(r.error)}</p></div></div>`;
    return;
  }
  S.settings = r.values || {};
  S.settingsSources = r.sources || {};
  S.settingsUpdated = r.updated || {};
  S.settingsLoaded = true;
  const meta = r.meta || settingsDefs();
  const sources = r.sources || {};
  const canWrite = can('settings', 'write');

  const fieldHTML = (d) => {
    const v = r.values[d.k] == null ? '' : String(r.values[d.k]);
    const src = sources[d.k] || 'privzeto';
    const srcBadge = src === 'nastavitve' ? ''
      : `<span class="set-src" title="${src === 'okolje' ? 'vrednost iz spremenljivke okolja' : 'privzeta vrednost v kodi'}">${src === 'okolje' ? 'iz okolja' : 'privzeto'}</span>`;
    if (d.type === 'bool') {
      const on = String(v) === '1' || String(v) === 'true';
      return `<label class="set-row"><span class="set-lab">${esc(d.label)} ${srcBadge}</span>
        <input type="checkbox" data-set="${esc(d.k)}" ${on ? 'checked' : ''} ${canWrite ? '' : 'disabled'} />
        <span class="sub">${esc(d.used || '')}</span></label>`;
    }
    const type = d.type === 'num' || d.type === 'int' ? 'number' : 'text';
    const step = d.type === 'num' ? ' step="0.01"' : '';
    const extra = d.type === 'int' ? ' min="' + d.min + '" max="' + d.max + '"' : '';
    return `<div class="field">
      <label for="set-${esc(d.k)}">${esc(d.label)} ${srcBadge}</label>
      <input class="input" id="set-${esc(d.k)}" data-set="${esc(d.k)}" type="${type}"${step}${extra}
        value="${esc(v)}" ${canWrite ? '' : 'disabled'} />
      <div class="hint">${esc(d.used || '')}${d.env ? ` · okolje: <code>${esc(d.env)}</code>` : ''}</div>
    </div>`;
  };

  const sections = SETTINGS_GROUPS.map((g) => {
    const fields = meta.filter((d) => d.g === g.g);
    if (!fields.length) return '';
    const inner = fields.map(fieldHTML).join('');
    return `<div class="card" style="margin-bottom:14px">
      <div class="card-head" style="padding:16px 18px 0"><div><h3>${esc(g.title)}</h3><p class="sub">${esc(g.sub)}</p></div></div>
      <div class="card-body set-grid">${inner}</div>
    </div>`;
  }).join('');

  const upd = r.updated && r.updated.at
    ? `Nazadnje spremenjeno ${esc(String(r.updated.at).replace('T', ' ').slice(0, 16))}${r.updated.by ? ' (' + esc(r.updated.by) + ')' : ''}.`
    : 'Od v3.41 naprej so te vrednosti v bazi; prej so bile v kodi in okolju.';

  view.innerHTML = `
    <div class="page-head">
      <div><h2>Nastavitve</h2>
        <p>Podatki, ki gredo na vsak dokument, številčenje in prag donosnosti. ${canWrite ? '' : 'Spreminja jih lahko le administrator.'}</p></div>
      <div class="actions">
        ${canWrite ? `<button class="btn btn-primary" id="set-save">${icon('check', 15)} Shrani nastavitve</button>` : ''}
      </div>
    </div>
    ${r.ibanIsTest ? `<div class="notice" style="border-color:#f3d6a8;background:#fff8ec;color:#8a5a00;margin-bottom:14px">
      <div><b>Preizkusni IBAN.</b> Dokler v polju IBAN ni pravega računa, dokumenti in UPN QR koda nosijo opozorilo
      »Preizkusni IBAN — koda ni za pravo plačilo.« Vnesite IBAN iz pogodbe z banko (preveri se kontrolna številka).</div></div>` : ''}
    ${sections}
    <div class="card" style="margin-bottom:14px">
      <div class="card-head" style="padding:16px 18px 0"><div><h3>Predogled številčenja</h3>
        <p class="sub">Kaj bo aplikacija predlagala pri naslednjem dokumentu — s trenutnimi vrednostmi v obrazcu.</p></div></div>
      <div class="card-body"><div class="set-prev">
        <div><span class="sub">Naslednja ponudba</span><b id="set-prev-q">${esc(settingsPreviewNumber('quotes'))}</b></div>
        <div><span class="sub">Naslednji račun</span><b id="set-prev-i">${esc(settingsPreviewNumber('invoices'))}</b></div>
      </div></div>
    </div>
    <div class="card">
      <div class="card-head" style="padding:16px 18px 0"><div><h3>Kaj še ni nastavljivo</h3>
        <p class="sub">Povedano zato, da ne bi kdo iskal po nastavitvah — te stvari so še vedno v kodi.</p></div></div>
      <div class="card-body">
        <ul class="set-list">
          <li><b>Plačilni rok</b> se vpiše na vsakem računu posebej; <b>tri stopnje opomnikov</b> (−3, +3, +14 dni) so del postopka in se ne spreminjajo po dokumentu.</li>
          <li><b>Standardna besedila</b> na ponudbi in računu so v kodi (<code>server.js</code>); urejanje besedil je predvideno v naslednji različici.</li>
          <li><b>Urne postavke ekip</b> se urejajo tam, kjer se uporabljajo — v <a href="#/margins">Čas in marža → Urne postavke</a>.</li>
          <li><b>Cene materiala</b> so v <a href="#/materials">Skladišču</a>, ne v nastavitvah.</li>
        </ul>
        <p class="sub" style="margin-top:10px">${upd}</p>
      </div>
    </div>`;

  if (!canWrite) return;
  const readDraft = () => {
    const out = {};
    view.querySelectorAll('[data-set]').forEach((el) => {
      out[el.dataset.set] = el.type === 'checkbox' ? (el.checked ? '1' : '0') : el.value;
    });
    return out;
  };
  const refreshPreview = () => {
    const v = readDraft();
    const q = document.getElementById('set-prev-q');
    const i = document.getElementById('set-prev-i');
    if (q) q.textContent = settingsPreviewNumber('quotes', v);
    if (i) i.textContent = settingsPreviewNumber('invoices', v);
  };
  view.querySelectorAll('[data-set]').forEach((el) => el.addEventListener('input', refreshPreview));
  const saveBtn = document.getElementById('set-save');
  saveBtn.addEventListener('click', async () => {
    saveBtn.disabled = true;
    saveBtn.textContent = 'Shranjujem …';
    try {
      const res = await api('/settings', { method: 'PUT', body: { values: readDraft() } });
      S.settings = res.values || S.settings;
      S.settingsSources = null;
      await loadSettingsClient(true);
      toast(res.changed && res.changed.length
        ? `Nastavitve shranjene (${res.changed.length} ${res.changed.length === 1 ? 'sprememba' : res.changed.length === 2 ? 'spremembi' : 'spremembe'}).`
        : 'Nastavitve so shranjene — vrednosti se niso spremenile.');
      await renderNastavitve();
    } catch (e) {
      toast(e.message, 'err');
      saveBtn.disabled = false;
      saveBtn.textContent = 'Shrani nastavitve';
    }
  });
}
