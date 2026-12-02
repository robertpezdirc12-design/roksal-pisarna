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
  // profili (F1): širine, palice, cene — ločena tabela, zato ločen klic
  const profileRows = await api('/profiles').catch(() => []);
  // proračun in poraba AI (F4): kartica je le tam, kjer je klic dovoljen
  const aiData = await api('/ai/budget').catch(() => null);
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


  // ── profili (v3.45) ────────────────────────────────────────────────────────
  const money3 = (v) => (v == null || v === '' ? '—' : Number(v).toLocaleString('sl-SI', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €');
  const profCard = !Array.isArray(profileRows) || !profileRows.length ? '' : `
    <div class="card" style="margin-bottom:14px" id="prof-card">
      <div class="card-head" style="padding:16px 18px 0"><div>
        <h3>Profili in palice</h3>
        <p class="sub">Širine, dolžine palic, cene in pakiranja, iz katerih delata risba in BOM. Do v3.45 so bile v kodi — zdaj jih popravite tukaj, ko dobavitelj spremeni ceno ali dolžino palice.</p>
      </div></div>
      <div class="card-body">
        <table class="tbl" style="width:100%">
          <thead><tr>
            <th>Profil</th><th class="num">Cena</th><th class="num">Palica (mm)</th>
            <th class="num">Širina (mm)</th><th class="num">Pakiranje</th><th>Aktivno</th>
          </tr></thead>
          <tbody>
            ${profileRows.map((p) => {
              const bar = p.family === 'palica';
              const price = bar ? p.eur_m : p.eur_kos;
              // prazen vnos ni napaka: pri svedrih pakiranje ni določeno in se v
              // izračunu šteje 1 kos — zato to tudi pove, namesto da bi pustil tiho prazno polje
              const input = (f, v, extra) => `<input class="input" style="width:92px;text-align:right" type="number" step="${bar && f === 'eur_m' ? '0.01' : '1'}"
                data-pk="${esc(p.key)}" data-pf="${f}" data-pv="${v == null ? '' : v}" value="${v == null ? '' : v}"
                ${v == null ? 'placeholder="ni določeno" title="Ni določeno — v izračunu se šteje 1 kos."' : ''}
                ${canWrite ? '' : 'disabled'}${extra || ''} />`;
              return `<tr${p.active ? '' : ' style="opacity:.55"'}>
                <td><b>${esc(p.code || p.key)}</b><div class="sub">${esc(p.name || '')} · ${bar ? 'palica' : 'drobni material'}</div></td>
                <td class="num">${input(bar ? 'eur_m' : 'eur_kos', price)}<div class="sub">${bar ? '€/m' : '€/kos'}</div></td>
                <td class="num">${bar ? input('stock_len_mm', p.stock_len_mm, ' min="300" max="12000"') : '<span class="sub">—</span>'}</td>
                <td class="num">${bar ? input('w_mm', p.w_mm, ' min="10" max="600"') : '<span class="sub">—</span>'}</td>
                <td class="num">${input('pack', p.pack, ' min="1" max="1000"')}</td>
                <td><input type="checkbox" data-pk="${esc(p.key)}" data-pf="active" data-pv="${p.active ? 1 : 0}" ${p.active ? 'checked' : ''} ${canWrite ? '' : 'disabled'} /></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
        <div style="display:flex;align-items:center;gap:10px;margin-top:12px">
          ${canWrite ? `<button class="btn" id="prof-save">${icon('check', 15)} Shrani profile</button>` : ''}
          <span class="sub" id="prof-msg">Spremembe veljajo za nove risbe in preračune; izdane risbe se ne spreminjajo same.</span>
        </div>
      </div>
    </div>`;

  // ── AI proračun (v3.50) ───────────────────────────────────────────────────
  const aiCard = !aiData || !aiData.ok ? '' : (() => {
    const b = aiData.budget || {};
    const u = aiData.usage || {};
    const prov = aiData.provider || {};
    const pct = b.limit_tasks > 0 ? Math.min(100, Math.round((u.tasks / b.limit_tasks) * 100)) : 0;
    const money4 = (v) => Number(v || 0).toLocaleString('sl-SI', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
    const rows = (aiData && aiData.recent) || [];
    const num = (k, v, extra) => `<input class="input" style="width:110px;text-align:right" type="number" id="ai-${k}"
      step="${k.startsWith('price') ? '0.0001' : k === 'limit_eur' ? '0.01' : '1'}" value="${v}" ${canWrite ? '' : 'disabled'}${extra || ''} />`;
    return `
    <div class="card" style="margin-bottom:14px" id="ai-card">
      <div class="card-head" style="padding:16px 18px 0"><div>
        <h3>AI proračun in poraba</h3>
        <p class="sub">Vsako pametno opravilo gre skozi gateway: meja se preveri <b>pred</b> klicem, poraba se zabeleži po opravilu.
        Zavrnjen poskus se zapiše, a ne porabi opravila.</p>
      </div></div>
      <div class="card-body">
        <div class="notice" style="border-color:#dfe6ef;background:#f6f9fc;color:#2c4a63;margin:0 0 14px">
          <div><b>Zunanji ponudnik še ni priključen.</b> Opravila zdaj opravlja lokalni preizkuševalnik — <b>${esc(prov.label || 'deterministična pravila')}</b>,
          zato je poraba v denarju <b>0,00 €</b> in štejejo opravila.
          Cene se vpišejo, ko bo model priključen (F3b) — do takrat nobenih plačanih klicev.</div>
        </div>
        <div class="set-prev" style="margin-bottom:14px">
          <div><span class="sub">Obdobje</span><b>${esc(b.period || '')}</b></div>
          <div><span class="sub">Opravila</span><b id="ai-tasks">${u.tasks || 0} / ${b.limit_tasks}</b>
            <div class="sub">${pct}% meje${u.blocked ? ' · zavrnjenih poskusov: ' + u.blocked : ''}</div></div>
          <div><span class="sub">Žetoni</span><b>${Number(u.in_tokens || 0)} + ${Number(u.out_tokens || 0)}</b></div>
          <div><span class="sub">Poraba</span><b>${money4(u.cost_eur)}</b>
            <div class="sub">od ${money4(b.limit_eur)} na mesec</div></div>
        </div>
        <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end">
          <label style="display:flex;flex-direction:column;gap:4px"><span class="sub">Meja opravil / mesec</span>${num('limit_tasks', b.limit_tasks, ' min="0" max="100000"')}</label>
          <label style="display:flex;flex-direction:column;gap:4px"><span class="sub">Meja € / mesec</span>${num('limit_eur', b.limit_eur, ' min="0" max="10000"')}</label>
          <label style="display:flex;flex-direction:column;gap:4px"><span class="sub">Cena vhod €/1k</span>${num('price_in', b.price_in, ' min="0" max="1000"')}</label>
          <label style="display:flex;flex-direction:column;gap:4px"><span class="sub">Cena izhod €/1k</span>${num('price_out', b.price_out, ' min="0" max="1000"')}</label>
          ${canWrite ? `<button class="btn" id="ai-save">${icon('check', 15)} Shrani meje</button>` : ''}
          <button class="btn btn-ghost" id="ai-test">${icon('clipboard', 15)} Preizkusi merjenje</button>
          <span class="sub" id="ai-msg"></span>
        </div>
        <p class="sub" style="margin:8px 0 0">Meja <b>0</b> pomeni izklopljeno (vse blokirano). Cene so v € na 1.000 žetonov; ob spremembi veljajo za nove klice, zgodovina obdrži ceno, ki je veljala takrat.</p>
        <div style="border-top:1px solid #e7ecf1;margin-top:14px;padding-top:14px" id="ai-prov">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
            <div>
              <b>Ponudnik modela</b>
              <div class="sub">${esc(prov.label || '')}${prov.model ? ' · ' + (prov.external ? 'model' : 'privzeti model') + ' <code>' + esc(prov.model) + '</code>' : ''}${prov.base ? ' · <code>' + esc(prov.base) + '</code>' : ''}</div>
            </div>
            <button class="btn btn-ghost" id="ai-probe" ${prov.external && canWrite ? '' : 'disabled'}>${icon('clipboard', 15)} Preveri ključ</button>
          </div>
          <div class="sub" style="margin-top:8px">${prov.external
            ? 'Zunanji model je pripravljen. »Preveri ključ« naredi en majhen klic — porabi se iz proračuna in se zabeleži.'
            : 'Zunanji model ni pripravljen' + (prov.missing && prov.missing.length ? ' — manjka: <b>' + esc(prov.missing.join(', ')) + '</b>' : '') + '. Do takrat predloge sestavljajo lokalna pravila, noben klic ne gre v svet.'}</div>
          <div class="sub" style="margin-top:6px">Prijava: ${prov.auth === 'api_key' ? 'lasten ključ <code>AI_API_KEY</code>' : prov.auth === 'vercel_oidc' ? 'Vercel OIDC žeton objave (brez ključa)' : '<code>AI_API_KEY</code>' + (prov.missing && prov.missing.some((m) => /AI_API_KEY/.test(m)) ? ' <b>(manjka)</b>' : '')}
            · <code>AI_BASE_URL</code> · <code>AI_MODEL</code> · <code>AI_ENABLED=0</code> za izklop.
            Na Vercelu ključa ne potrebujete: objava dobi <code>VERCEL_OIDC_TOKEN</code>, s katerim se prijavi na AI Gateway.
            Podrobno: <code>AI-PONUDNIK.md</code>.</div>
          <div class="sub" id="ai-probe-msg" style="margin-top:6px"></div>
        </div>
        ${rows.length ? `<table class="tbl" style="width:100%;margin-top:14px">
          <thead><tr><th>Kdaj</th><th>Opravilo</th><th>Ponudnik</th><th class="num">Žetoni</th><th class="num">Cena</th><th>Stanje</th></tr></thead>
          <tbody>${rows.slice(0, 8).map((x) => `<tr>
            <td class="sub">${esc(String(x.created_at || '').replace('T', ' ').slice(0, 16))}</td>
            <td>${esc(x.task)}</td>
            <td class="sub">${esc(x.provider)}${x.note ? ' · ' + esc(x.note) : ''}</td>
            <td class="num">${Number(x.in_tokens || 0)} + ${Number(x.out_tokens || 0)}</td>
            <td class="num">${money4(x.cost_eur)}</td>
            <td>${x.status === 'ok' ? '<span class="badge">zabeleženo</span>'
              : x.status === 'blocked' ? '<span class="badge">zavrnjeno (meja)</span>'
              : '<span class="badge">napaka</span>'}${x.created_by ? `<div class="sub">${esc(x.created_by)}</div>` : ''}</td>
          </tr>`).join('')}</tbody></table>` : '<p class="sub" style="margin-top:12px">V tem obdobju še ni bilo opravil.</p>'}
      </div>
    </div>`;
  })();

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
    ${profCard}
    ${aiCard}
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

  // ── AI: meje in preizkus merjenja ─────────────────────────────────────────
  const aiMsg = document.getElementById('ai-msg');
  const aiSave = document.getElementById('ai-save');
  if (aiSave) {
    aiSave.addEventListener('click', async () => {
      const values = {
        limit_tasks: Number(document.getElementById('ai-limit_tasks').value),
        limit_eur: Number(document.getElementById('ai-limit_eur').value),
        price_in: Number(document.getElementById('ai-price_in').value),
        price_out: Number(document.getElementById('ai-price_out').value),
      };
      aiSave.disabled = true;
      try {
        const res = await api('/ai/budget', { method: 'PUT', body: { values } });
        toast(`Meje shranjene: ${res.budget.limit_tasks} opravil in ${Number(res.budget.limit_eur).toFixed(2)} € na mesec.`);
        await renderNastavitve();
      } catch (e) {
        if (aiMsg) aiMsg.textContent = e.message;
        toast(e.message, 'err');
        aiSave.disabled = false;
      }
    });
  }
  const probe = document.getElementById('ai-probe');
  if (probe && !probe.disabled) {
    probe.addEventListener('click', async () => {
      const out = document.getElementById('ai-probe-msg');
      probe.disabled = true;
      if (out) out.textContent = 'Kličem ponudnika …';
      try {
        const r = await api('/ai/probe', { method: 'POST', body: {} });
        if (out) out.textContent = r.message || 'Ključ deluje.';
        toast(r.message || 'Ključ deluje.');
        await renderNastavitve();
      } catch (e) {
        if (out) out.textContent = e.message;
        toast(e.message, 'err');
        probe.disabled = false;
      }
    });
  }
  const aiTest = document.getElementById('ai-test');
  if (aiTest) {
    aiTest.addEventListener('click', async () => {
      aiTest.disabled = true;
      if (aiMsg) aiMsg.textContent = 'Pošiljam …';
      try {
        const r = await api('/ai/run', { method: 'POST', body: { task: 'ping', input: { text: 'preizkus merjenja' } } });
        toast(`Zabeleženo: ${r.usage.in_tokens}+${r.usage.out_tokens} žetonov, ${Number(r.usage.cost_eur).toFixed(2)} € · ostane ${r.budget.remaining_tasks} opravil.`);
        await renderNastavitve();
      } catch (e) {
        // 402 ni napaka sistema, ampak meja — mora biti razumljivo povedana
        if (aiMsg) aiMsg.textContent = e.message;
        toast(e.message, 'err');
        aiTest.disabled = false;
      }
    });
  }

  // ── shranjevanje profilov ─────────────────────────────────────────────────
  const profSave = document.getElementById('prof-save');
  if (profSave) {
    profSave.addEventListener('click', async () => {
      const byKey = {};
      view.querySelectorAll('[data-pk]').forEach((el) => {
        const k = el.dataset.pk;
        byKey[k] = byKey[k] || {};
        const v = el.type === 'checkbox' ? (el.checked ? 1 : 0) : el.value;
        byKey[k][el.dataset.pf] = v;
      });
      const changedKeys = Object.keys(byKey).filter((k) =>
        Object.keys(byKey[k]).some((f) => String(byKey[k][f]) !== String(view.querySelector(`[data-pk="${k}"][data-pf="${f}"]`).dataset.pv)));
      if (!changedKeys.length) { toast('V profilu ni sprememb.'); return; }
      profSave.disabled = true;
      profSave.textContent = 'Shranjujem …';
      let saved = 0;
      const problems = [];
      for (const k of changedKeys) {
        const body = {};
        Object.keys(byKey[k]).forEach((f) => {
          const el = view.querySelector(`[data-pk="${k}"][data-pf="${f}"]`);
          if (String(byKey[k][f]) !== String(el.dataset.pv)) body[f] = byKey[k][f];
        });
        try {
          await api('/profiles/' + encodeURIComponent(k), { method: 'PUT', body });
          saved++;
        } catch (e) {
          problems.push(k + ': ' + e.message);
        }
      }
      profSave.disabled = false;
      profSave.innerHTML = `${icon('check', 15)} Shrani profile`;
      if (problems.length) toast('Nekaterih profilov ni bilo mogoče shraniti — ' + problems.join(' · '), 'err');
      else toast(`Profili shranjeni (${saved}).`);
      if (saved) {
        await loadProfiles(true);          // risba takoj bere nove vrednosti
        renderNastavitve();
      }
    });
  }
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
