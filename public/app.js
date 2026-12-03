/* ─── Roksal · aplikacija (vanilla JS SPA) ────────────────────────────────── */
'use strict';

// ── varno shranjevanje ───────────────────────────────────────────────────────
// V vdelanih predogledih (sandbox iframe) je localStorage lahko blokiran,
// zato ob napaki samodejno preklopimo na shranjevanje v pomnilniku.
const MEM = {};
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return MEM[k] ?? null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { MEM[k] = v; } },
  del(k) { try { localStorage.removeItem(k); } catch { delete MEM[k]; } },
};

// ── stanje ───────────────────────────────────────────────────────────────────
const APP_VERSION = 'v3.97.0';

const S = {
  token: store.get('roksal_token') || null,
  user: null,
  data: { clients: null, projects: null, quotes: null, materials: null, schedule: null, invoices: null, measurements: null, drawings: null, offcuts: null, material_returns: null, warranty_claims: null, purchase_orders: null, notifications: null },
  dashboard: null,
  ui: {},
  shellReady: false,
  localMode: false,
};

const STATUS = {
  project: {
    povprasevanje: { label: 'Povpraševanje', cls: 'b-purple' },
    ponudba: { label: 'Ponudba poslana', cls: 'b-blue' },
    narocilo: { label: 'Naročeno', cls: 'b-amber' },
    dobava: { label: 'Dobava / montaža', cls: 'b-amber' },
    zakljuceno: { label: 'Zaključeno', cls: 'b-green' },
  },
  quote: {
    osnutek: { label: 'Osnutek', cls: 'b-gray' },
    poslano: { label: 'Poslano', cls: 'b-blue' },
    sprejeto: { label: 'Sprejeto', cls: 'b-green' },
    zavrnjeno: { label: 'Zavrnjeno', cls: 'b-red' },
    ni_izbrana: { label: 'Ni izbrana', cls: 'b-gray' },
  },
  invoice: {
    izdan: { label: 'Izdan', cls: 'b-blue' },
    placan: { label: 'Plačan', cls: 'b-green' },
    zapadel: { label: 'Zapadel', cls: 'b-red' },
  },
  schedule: {
    planirano: { label: 'Planirano', cls: 'b-blue' },
    v_teku: { label: 'V teku', cls: 'b-amber' },
    opravljeno: { label: 'Opravljeno', cls: 'b-green' },
  },
};

// ── ikone ────────────────────────────────────────────────────────────────────
const ICONS = {
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 8.6a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
  folder: '<path d="M4 7a2 2 0 0 1 2-2h3l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
  calendar: '<path d="M8 2v4M16 2v4M3 10h18"/><rect x="3" y="4" width="18" height="18" rx="2"/>',
  box: '<path d="M21 8v8a2 2 0 0 1-1 1.73l-7 4a2 2 0 0 1-2 0l-7-4A2 2 0 0 1 3 16V8a2 2 0 0 1 1-1.73l7-4a2 2 0 0 1 2 0l7 4A2 2 0 0 1 21 8z"/><path d="M3.3 7 12 12l8.7-5M12 22V12"/>',
  receipt: '<path d="M4 2h16v20l-3-2-3 2-3-2-3 2-3-2V2z"/><path d="M8 7h8M8 11h8M8 15h5"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.4 2.6a2 2 0 0 1 2.8 2.8L12 14.6l-3.6.9.9-3.6z"/>',
  trash: '<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  star: '<path d="m12 3 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.8 6.2 20.9l1.1-6.5L2.6 9.8l6.5-.9z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2.5"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  cart: '<circle cx="9" cy="20" r="1.6"/><circle cx="18" cy="20" r="1.6"/><path d="M2 3h3l2.6 11.4A2 2 0 0 0 9.5 16h8.4a2 2 0 0 0 2-1.6L21.5 7H6"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  trend: '<path d="m23 6-9.5 9.5-5-5L1 18"/><path d="M17 6h6v6"/>',
  railing: '<path d="M4 3v18M20 3v18M4 8h16M4 16h16M9 8v8M15 8v8"/>',
  layers: '<path d="m12 2 9 5-9 5-9-5 9-5zM3 12l9 5 9-5M3 17l9 5 9-5"/>',
  euro: '<path d="M18 6a6 6 0 1 0 0 12M4 10h9M4 14h9"/>',
  arrow: '<path d="M5 12h14M12 5l7 7-7 7"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>',
  truck: '<path d="M10 17h4V5H2v12h3M14 9h4l4 4v4h-3"/><circle cx="7.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  camera: '<path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.2"/>',
  clipboard: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M9 10h6M9 14h6M9 18h3"/>',
  ruler: '<rect x="2" y="9" width="20" height="6" rx="1.5"/><path d="M6 9v3M10 9v3M14 9v3M18 9v3"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 1 0 5 5L21 21l-3 .5-9.7-9.7a4 4 0 0 1-5-5l3.2 3.2 2.8-2.8z"/>',
  bell: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5V8z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  layers: '<path d="M12 3 3 8l9 5 9-5-9-5z"/><path d="m3 13 9 5 9-5"/><path d="m3 18 9 5 9-5"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 20h1M17 21h1M21 17h1"/>',
  send: '<path d="M21 3L10.6 13.4"/><path d="M21 3l-6.6 18-3.8-7.6L3 9.6 21 3z"/>',
  hand: '<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6"/><path d="M11 11V4.5a1.5 1.5 0 0 1 3 0V11"/><path d="M14 11V6a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6h-1a5 5 0 0 1-4-2l-3-4a1.6 1.6 0 0 1 2.6-1.8L8 14"/>',
  printer: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 17h10v4H7z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
};
const icon = (name, size = 18, sw = 1.8) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;

// ── pomožne funkcije ─────────────────────────────────────────────────────────
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EUR = new Intl.NumberFormat('sl-SI', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const EUR2 = new Intl.NumberFormat('sl-SI', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 });
const money = (n) => EUR.format(Number(n) || 0);
const money2 = (n) => EUR2.format(Number(n) || 0);
const num = (n) => new Intl.NumberFormat('sl-SI', { maximumFractionDigits: 2 }).format(Number(n) || 0);

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'avg', 'sep', 'okt', 'nov', 'dec'];
function fmtDate(iso) {
  if (!iso) return '—';
  const p = String(iso).slice(0, 10).split('-');
  if (p.length !== 3) return iso;
  return `${Number(p[2])}. ${Number(p[1])}. ${p[0]}`;
}
function fmtDateShort(iso) {
  if (!iso) return '—';
  const p = String(iso).slice(0, 10).split('-');
  if (p.length !== 3) return iso;
  return `${Number(p[2])}. ${MONTHS[Number(p[1]) - 1]}`;
}
function dayMonth(iso) {
  const p = String(iso || '').slice(0, 10).split('-');
  return { d: Number(p[2]) || '–', m: MONTHS[(Number(p[1]) || 1) - 1] || '' };
}
function relTime(sqlDate) {
  if (!sqlDate) return '';
  const d = new Date(String(sqlDate).replace(' ', 'T') + (String(sqlDate).includes('Z') ? '' : 'Z'));
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return 'pravkar';
  if (diff < 3600) return `pred ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `pred ${Math.floor(diff / 3600)} h`;
  if (diff < 172800) return 'včeraj';
  if (diff < 604800) return `pred ${Math.floor(diff / 86400)} dnevi`;
  return fmtDate(sqlDate);
}
const initials = (name) =>
  String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const AV_COLORS = ['#b45309', '#1d4ed8', '#157f3d', '#6d28d9', '#be123c', '#0f766e', '#a16207', '#4338ca'];
const avColor = (str) => AV_COLORS[Math.abs([...String(str)].reduce((a, c) => a + c.charCodeAt(0), 0)) % AV_COLORS.length];
const avatar = (name, cls = 'avatar') =>
  `<div class="${cls}" style="background:${avColor(name)}">${esc(initials(name))}</div>`;
const badge = (map, key) => {
  const s = map[key] || { label: key || '—', cls: 'b-gray' };
  return `<span class="badge ${s.cls}">${esc(s.label)}</span>`;
};
function plural(n, one, two, few, many) {
  const m = n % 100;
  if (m === 1) return `${n} ${one}`;
  if (m === 2) return `${n} ${two}`;
  if (m === 3 || m === 4) return `${n} ${few}`;
  return `${n} ${many}`;
}

const optList = (obj) => Object.entries(obj).map(([k, v]) => ({ value: k, label: v.label }));

// ── API ──────────────────────────────────────────────────────────────────────
// Če strežnik ni dosegljiv (predogled brez omrežja, datoteka file://),
// aplikacija samodejno uporabi vgrajeno demo zaledje (public/local-api.js).
function useLocalBackend(reason) {
  if (!window.RoksalLocal) return null;
  if (!S.localMode) {
    S.localMode = true;
    const el = document.getElementById('mode-note');
    if (el) el.classList.remove('hidden');
    setTimeout(() => toast('Strežnik ni dosegljiv — uporabljam vgrajene demo podatke.'), 400);
    if (reason) console.info('[Roksal] lokalni način:', reason);
  }
  return window.RoksalLocal;
}

// Ali smo v pravi seji s strežnikom (ne v samostojni/demo različici)?
// slovenska dvojina: 1 vnos, 2 vnosa, 3–4 vnosi, 5+ vnosov
function slPlural(n, one, two, few, many) {
  const k = Math.abs(Number(n) || 0);
  if (k === 1) return one;
  if (k === 2) return two;
  if (k === 3 || k === 4) return few;
  return many;
}

// ── v3.4 / Iteracija 2: čakalna vrsta za brez signala ───────────────────────
// Vrsta sprejema sporočila, evidence montaže ter zajeme/izmere (B08). Vsak vnos
// dobi ključ client_key, da ponovni klik ne ustvari dvojnika.
function offlineQueueable(path, method = 'POST') {
  if (typeof OQR !== 'undefined') return OQR.canQueue(path, method);
  if (!path || method === 'GET' || method === 'DELETE') return false;
  if (path.startsWith('/auth/')) return false;
  if (method === 'POST' && path === '/field_messages') return true;
  if (path === '/field_reports') return true;
  if (method === 'PUT' && /^\/field_reports\/\d+$/.test(path)) return true;
  if (method === 'POST' && path === '/measurements') return true;
  return false;
}

async function updateOutboxUI() {
  const bar = document.getElementById('offline-bar');
  const n = typeof OQ !== 'undefined' ? await OQ.count() : 0;
  if (bar) {
    const q = bar.querySelector('#offline-q');
    const btn = bar.querySelector('#offline-q-btn');
    if (q) {
      q.textContent = n
        ? n + ' ' + slPlural(n, 'vnos', 'vnosa', 'vnosi', 'vnosov') + ' v telefonu ' +
          slPlural(n, 'čaka', 'čakata', 'čakajo', 'čaka') + ' na pošiljanje.'
        : '';
      q.classList.toggle('hidden', !n);
    }
    if (btn) {
      btn.classList.toggle('hidden', !n);
      btn.innerHTML = icon('send', 14) + ' Pošlji zdaj';
    }
  }
  const badge = document.getElementById('outbox-badge');
  if (badge) {
    badge.textContent = n ? String(n) : '';
    badge.classList.toggle('hidden', !n);
  }
  return n;
}

// pošlji, kar čaka (ročno ali samodejno ob vrnitvi povezave)
let outboxBusy = false;
async function flushOutbox(manual = false) {
  if (typeof OQ === 'undefined' || outboxBusy) return;
  const n = await OQ.count();
  if (!n) { updateOutboxUI(); return; }
  outboxBusy = true;
  try {
    const r = await OQ.flush(() => S.token, S.user && S.user.id);
    await updateOutboxUI();
    if (r.sent) {
      // osveži tisto, kar je monter pravkar videl
      if (S.data) { S.data.field_messages = null; S.data.field_reports = null; S.data.measurements = null; }
      S.dashboard = null;
      toast(r.sent === 1 ? 'Vnos je poslan v pisarno.'
        : r.sent + ' ' + slPlural(r.sent, 'vnos', 'vnosa', 'vnosi', 'vnosov') + ' ' +
          slPlural(r.sent, 'je poslan', 'sta poslana', 'so poslani', 'je poslanih') + ' v pisarno.');
      const key = currentRoute();
      if (key === 'dan' && typeof renderDay === 'function') renderDay();
      else if (key === 'dashboard' && typeof renderDashboard === 'function') renderDashboard();
      else if (key === 'measure' && typeof renderMeasure === 'function') renderMeasure();
    } else if (r.left && manual && !r.blocked && !r.rejected) {
      toast('Vnosi ostanejo v telefonu. Preverite povezavo ali čakalno vrsto.', 'err');
    }
    if (r.blocked) toast('Nekaterih vnosov ni mogoče poslati s tem računom. Preverite ali izvozite jih v čakalni vrsti.', 'err');
    if (r.rejected) {
      toast(r.rejected === 1 ? 'En vnos je pisarna zavrnila — poglej čakalno vrsto.'
        : r.rejected + ' ' + slPlural(r.rejected, 'vnos', 'vnosa', 'vnosi', 'vnosov') + ' ' +
          slPlural(r.rejected, 'je pisarna zavrnila', 'je pisarna zavrnila', 'je pisarna zavrnila', 'je pisarna zavrnila') + ' — poglej čakalno vrsto.', 'err');
    }
  } catch (e) {
    if (manual) toast(e.message || 'Pošiljanje ni uspelo.', 'err');
  }
  outboxBusy = false;
}

async function openOutbox() {
  const rows = await OQ.all();
  const fmt = (t) => {
    const d = new Date(t);
    return d.toLocaleString('sl-SI', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
  };
  // Stari vnosi nimajo ID: samo ujemajoče ime omogoča ročni izvoz, ne samodejnega pošiljanja.
  const mayManage = (r) => r.owner_id ? String(r.owner_id) === String((S.user || {}).id || '') : !!r.who && String(r.who).toLowerCase() === String((S.user || {}).name || '').toLowerCase();
  const body = rows.length
    ? `<div class="outbox-list">${rows.map((r) => `
        <div class="outbox-row">
          <div class="outbox-main">
            <b>${esc(r.label || r.path)}</b>
            <span class="muted">${esc(fmt(r.ts))}${r.who ? ' · ' + esc(r.who) : ''}${r.kind && typeof OQR !== 'undefined' && OQR.KIND_LABEL[r.kind] ? ' · ' + OQR.KIND_LABEL[r.kind] : ''}${r.tries ? ' · poskusi: ' + r.tries : ''}</span>
            ${r.error ? `<span class="outbox-err">${icon('alert', 13)} ${esc(r.error)}</span>` : !r.owner_id ? `<span class="outbox-err">${icon('alert', 13)} Starega vnosa brez potrjenega avtorja ni mogoče samodejno poslati.</span>` : !mayManage(r) ? `<span class="outbox-err">${icon('alert', 13)} Prijavite se kot avtor vnosa.</span>` : `<span class="outbox-wait">${icon('clock', 13)} čaka na pošiljanje</span>`}
          </div>
          ${mayManage(r) ? `<button class="btn btn-ghost" data-export="${esc(r.id)}">Izvozi</button>
          <button class="btn btn-ghost" data-drop="${esc(r.id)}" data-path="${esc(r.path)}">Zavrzi</button>` : '<span class="muted">Vnos drugega uporabnika</span>'}
        </div>`).join('')}</div>
        <p class="muted" style="margin-top:12px">Vnosi so shranjeni samo v tem brskalniku na tej napravi, dokler niso poslani ali zavrženi. Izbris podatkov brskalnika jih lahko odstrani. Samodejno pošiljanje potrebuje povezavo in račun avtorja; preverite tudi morebitno napako. Izvoz vsebuje osebne podatke; shranite ga varno. Ob izgubljenem odgovoru strežnika lahko ponovni poskus ustvari dvojnik; pred ponovnim pošiljanjem preverite s pisarno.</p>`
    : `<div class="empty"><div class="ico-wrap">${icon('check', 24)}</div>
        <h4>Čakalna vrsta je prazna</h4><p>V tem brskalniku ni čakajočih vnosov. To ne potrjuje, da so bili vsi vnosi poslani v pisarno.</p></div>`;
  const m = openModal({
    title: 'Čakalna vrsta',
    subtitle: rows.length ? rows.length + ' ' + slPlural(rows.length, 'vnos', 'vnosa', 'vnosi', 'vnosov') + ' v telefonu' : 'Ni čakajočih vnosov',
    body,
    footer: `<button class="btn btn-ghost" data-close>Zapri</button>
             ${rows.length ? `<button class="btn btn-primary" id="outbox-send">${icon('send', 15)} Pošlji zdaj</button>` : ''}`,
    onMount(el) {
      el.querySelectorAll('[data-export]').forEach((b) => b.addEventListener('click', () => {
        const row = rows.find(r => String(r.id) === b.dataset.export);
        if (!row || !mayManage(row)) return;
        const file = new Blob([JSON.stringify({ path: row.path, method: row.method, body: row.body, who: row.who, created_at: row.ts }, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(file), a = document.createElement('a');
        a.href = url; a.download = 'roksal-terenski-vnos.json'; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }));
      el.querySelectorAll('[data-drop]').forEach((b) => b.addEventListener('click', async () => {
        const row = rows.find(r => String(r.id) === b.dataset.drop);
        if (!row || !mayManage(row)) return;
        if (!window.confirm('Zavržem ta vnos? Izbrisan bo iz tega brskalnika in ga iz čakalne vrste ne bo mogoče poslati.')) return;
        await OQ.remove(isNaN(Number(b.dataset.drop)) ? b.dataset.drop : Number(b.dataset.drop));
        await updateOutboxUI();
        toast('Vnos zavržen.');
        closeModal(); openOutbox();
      }));
      const send = el.querySelector('#outbox-send');
      if (send) send.addEventListener('click', async () => {
        send.disabled = true; send.textContent = 'Pošiljam …';
        await flushOutbox(true);
        closeModal(); openOutbox();
      });
    },
  });
  return m;
}

function setConnection(ok) {
  const wasLive = S.liveServer;
  if (ok) S.liveServer = true;
  const bar = document.getElementById('offline-bar');
  if (!bar) return;
  if (ok) {
    bar.classList.add('hidden');
    if (wasLive === false && S.liveServer) {
      toast('Povezava je spet vzpostavljena.');
      flushOutbox();          // v3.4: kar je nastalo brez signala, gre zdaj samo naprej
    }
    updateOutboxUI();
    return;
  }
  if (bar.classList.contains('hidden')) {
    bar.classList.remove('hidden');
    toast('Ni povezave. Sporočila, evidence, zajemi in izmere se shranijo v telefon in pošljejo ob povezavi.', 'err');
    updateOutboxUI();
  }
}

window.addEventListener('online', () => {
  if (S.liveServer) setConnection(true);
  flushOutbox();
});
window.addEventListener('offline', () => { if (S.liveServer) setConnection(false); });
window.addEventListener('roksal-outbox', () => { updateOutboxUI(); });
document.addEventListener('click', (e) => {
  if (e.target.closest('#offline-q-btn')) { e.preventDefault(); flushOutbox(true); return; }
  if (e.target.closest('#outbox-btn')) { e.preventDefault(); openOutbox(); }
});

function localCall(path, opts = {}) {
  const local = useLocalBackend();
  if (!local) throw new Error('Povezava s strežnikom ni mogoča.');
  let body = null;
  const raw = opts.body;
  if (typeof raw === 'string') { try { body = JSON.parse(raw); } catch (e) { body = null; } }
  else if (raw && typeof raw === 'object') body = raw;
  const [status, data] = local.handle(opts.method || 'GET', '/api' + path, body);
  if (status >= 400) { const error = new Error(data.error || 'Nekaj je šlo narobe.'); error.status = status; throw error; }
  return data;
}

async function api(path, opts = {}) {
  const init = {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(S.token ? { Authorization: 'Bearer ' + S.token } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  };

  if (S.localMode) return localCall(path, opts);

  let res;
  try {
    res = await fetch('/api' + path, init);
  } catch (e) {
    // Prava seja (enkrat smo že dobili odgovor strežnika): v nobenem primeru ne
    // smemo tiho prikazati demo podatkov — monter mora vedeti, kaj se je zgodilo.
    if (S.liveServer) {
      setConnection(false);
      // v3.4: vnose, ki ne potrebujejo odgovora strežnika, shranimo v telefon in
      // jih pošljemo, ko se povezava vrne (monterju ni treba ničesar prepisovati)
      if (offlineQueueable(path, init.method)) {
        const rule = typeof OQR !== 'undefined' ? OQR.ruleFor(path, init.method) : null;
        const row = await OQ.add({
          path, method: init.method, body: opts.body,
          label: opts.offlineLabel || (rule ? OQR.queueLabel(opts.body, rule) : path),
          kind: rule ? rule.kind : '',
          client_key: opts.clientKey || '',
          who: (S.user && S.user.name) || '', owner_id: S.user && S.user.id,
        });
        updateOutboxUI();
        return { queued: true, offline: true, queue_id: row && row.id, client_key: row.client_key, kind: row.kind, label: opts.offlineLabel || '' };
      }
      throw new Error('Ni povezave s pisarno. Vnos ni bil shranjen — poskusi znova, ko boš imel signal.');
    }
    return localCall(path, opts); // samostojna/demo različica brez strežnika
  }

  if (res.ok || res.status === 400 || res.status === 401 || res.status === 403 || res.status === 404) setConnection(true);

  // strežnik lahko vrne HTML (napačna pot, posrednik) — takrat preklopimo
  const type = res.headers && res.headers.get ? (res.headers.get('content-type') || '') : '';
  if (!type.includes('json') && res.status !== 204) {
    if (S.liveServer) {
      setConnection(false);
      throw new Error('Strežnik je vrnil nepričakovan odgovor (' + res.status + '). Poskusi znova.');
    }
    const local = useLocalBackend('odgovor ni JSON (' + res.status + ')');
    if (local) return localCall(path, opts);
  }

  if (res.status === 401) {
    if (path.startsWith('/auth/login')) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Napačen e-poštni naslov ali geslo.');
    }
    logout(true);
    throw new Error('Seja je potekla. Prijavite se znova.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const error = new Error(data.error || 'Nekaj je šlo narobe.'); error.status = res.status; error.code = data.code; throw error; }
  return data;
}

// ── obvestila ────────────────────────────────────────────────────────────────
function toast(msg, type = 'ok') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `${icon(type === 'err' ? 'alert' : 'check', 16)}<span>${esc(msg)}</span>`;
  document.getElementById('toasts').appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 220);
  }, 3400);
}

// ── modal ────────────────────────────────────────────────────────────────────
let modalEsc = null;
function closeModal() {
  document.getElementById('modal-root').innerHTML = '';
  if (modalEsc) document.removeEventListener('keydown', modalEsc);
  modalEsc = null;
  document.body.style.overflow = '';
}
function openModal({ title, subtitle = '', body, footer = '', size = '', onMount }) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="overlay" data-overlay>
      <div class="modal ${size}" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div><h3>${esc(title)}</h3>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div>
          <button class="x" data-close aria-label="Zapri">${icon('x', 17)}</button>
        </div>
        <div class="modal-body">${body}</div>
        ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
      </div>
    </div>`;
  document.body.style.overflow = 'hidden';
  root.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeModal));
  root.querySelector('[data-overlay]').addEventListener('mousedown', (e) => {
    if (e.target.dataset.overlay !== undefined) closeModal();
  });
  modalEsc = (e) => { if (e.key === 'Escape') closeModal(); };
  document.addEventListener('keydown', modalEsc);
  if (onMount) onMount(root.firstElementChild);
  return root.firstElementChild;
}

function confirmDialog({ title, text, confirmLabel = 'Izbriši', busyLabel = 'Brišem …', danger = true, onConfirm }) {
  const m = openModal({
    title,
    size: 'slim',
    body: `<p style="margin:0;color:var(--ink-soft);font-size:14px;line-height:1.6">${text}</p>`,
    footer: `<button class="btn btn-ghost" data-close>Prekliči</button>
             <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm>${esc(confirmLabel)}</button>`,
  });
  m.querySelector('[data-confirm]').addEventListener('click', async () => {
    const btn = m.querySelector('[data-confirm]');
    btn.disabled = true;
    btn.textContent = busyLabel;
    try { await onConfirm(); closeModal(); }
    catch (e) { toast(e.message, 'err'); btn.disabled = false; btn.textContent = confirmLabel; }
  });
}

// ── prijava ──────────────────────────────────────────────────────────────────
// v3.4: seja obstaja, strežnika pa ni (klet, garaža, hrib). Ne kažemo demo
// podatkov in ne sprašujemo za geslo — povemo, kaj je, in ponudimo »poskusi znova«.
function renderOfflineBoot() {
  S.shellReady = false;
  document.getElementById('root').innerHTML = `
    <div class="auth-wrap">
      <div class="auth-visual">
        <div class="auth-brand">
          <div class="logo-mark">${icon('railing', 23, 2)}</div>
          <div><h1>Roksal</h1><p>Balkonske ograje WPC · Kranj</p></div>
        </div>
        <div>
          <h2>Ni povezave s <span>pisarno</span>.</h2>
          <p class="lead">Aplikacija se ni mogla povezati s strežnikom. Ko prideš na signal, pritisni »Poskusi znova« — prijava ostane, ničesar ne izgubiš.</p>
          <div class="auth-points">
            <div class="auth-point"><span class="dot">${icon('clock', 14)}</span><span>Vnosi, ki čakajo v telefonu, se pošljejo sami</span></div>
            <div class="auth-point"><span class="dot">${icon('phone', 14)}</span><span>Če je nujno, pokliči v pisarno: 04 201 55 20</span></div>
          </div>
        </div>
        <div class="auth-foot">Roksal d.o.o. · Ljubljanska cesta 24, 4000 Kranj · info@roksal.si<br/>
          <span style="opacity:.75">Aplikacija ${APP_VERSION} · prodajna pisarna</span></div>
      </div>
      <div class="auth-form-side">
        <div class="auth-card">
          <h3>Brez povezave</h3>
          <p class="sub">Strežnik v pisarni ni dosegljiv.</p>
          <div id="offline-boot-q" class="outbox-chip" style="margin-bottom:12px"></div>
          <button class="btn btn-primary btn-block" id="offline-retry" type="button">Poskusi znova</button>
          <button class="btn btn-ghost btn-block" id="offline-logout" type="button" style="margin-top:9px">Odjava</button>
          <div class="demo-box" style="margin-top:14px">
            <p>Zakaj ne kažemo podatkov</p>
            <div class="demo-row"><b>Pošteno stanje</b><span>Stari podatki s terena bi bili zavajajoči</span></div>
            <div class="demo-row"><b>Vnosi v telefonu</b><span>ostanejo in se pošljejo ob signalu</span></div>
          </div>
        </div>
      </div>
    </div>`;
  // v3.19.1: health-check lahko pade, še preden se naloži offline-queue.js
  // (OQ takrat še ne obstaja) — zato počakamo nanj, namesto da čip ostane prazen.
  (function fillOfflineBootQ(tries) {
    if (!document.getElementById('offline-boot-q')) return;
    if (typeof OQ === 'undefined') {
      if ((tries || 0) < 50) setTimeout(() => fillOfflineBootQ((tries || 0) + 1), 100);
      return;
    }
    OQ.count().then((n) => {
      const q = document.getElementById('offline-boot-q');
      if (!q) return;
      q.textContent = n
        ? n + ' ' + slPlural(n, 'vnos', 'vnosa', 'vnosi', 'vnosov') + ' v tem telefonu ' +
          slPlural(n, 'čaka', 'čakata', 'čakajo', 'čaka') + ' na pošiljanje.'
        : 'V telefonu ne čaka noben vnos.';
    }).catch(() => {});
  })(0);
  document.getElementById('offline-retry').addEventListener('click', async (e) => {
    e.target.disabled = true; e.target.textContent = 'Poskušam …';
    await boot();
  });
  document.getElementById('offline-logout').addEventListener('click', () => logout(true));
}

// ── v3.31: stanje funkcij (javne oznake) + 2-minutni video ──────────────────
function openStanjeModal() {
  const S2 = window.ROKSAL_STANJE;
  if (!S2) return toast('Seznam stanja ni naložen.', 'err');
  const groups = ['danes', 'delno', 'razvoj', 'ni'].map((st) => ({
    st, d: S2.byKey[st], list: S2.FEATURES.filter((f) => f.st === st),
  })).filter((g) => g.list.length);
  openModal({
    title: 'Stanje funkcij',
    subtitle: `${APP_VERSION} · vsaka funkcija nosi oznako »na voljo zdaj«, »delno« ali »v razvoju«`,
    size: 'wide',
    body: `
      <div style="display:grid;grid-template-columns:1.15fr .85fr;gap:16px;align-items:start" class="stanje-grid">
        <div>
          ${groups.map((g) => `
            <div style="margin-bottom:14px">
              <div style="display:flex;align-items:center;gap:9px;margin-bottom:7px">
                <span class="badge ${g.d.cls}">${g.d.label}</span>
                <span class="muted" style="font-size:12px">${g.list.length}</span>
              </div>
              ${g.list.map((f) => `
                <div style="border:1px solid var(--line-soft);border-radius:10px;padding:9px 11px;margin-bottom:6px">
                  <div style="display:flex;gap:10px;align-items:baseline">
                    <b style="font-size:13.5px">${esc(f.name)}</b>
                    <span class="badge ${g.d.cls}" style="margin-left:auto;flex:none">${g.d.label}</span>
                  </div>
                  <div class="muted" style="font-size:12px;margin-top:2px;line-height:1.45">${esc(f.note)}</div>
                </div>`).join('')}
            </div>`).join('')}
        </div>
        <div>
          <video controls playsinline preload="metadata" poster="/video/poster.png"
                 style="width:100%;border-radius:10px;border:1px solid var(--line-soft);background:#000">
            <source src="/video/predstavitev.webm" type="video/webm" />
            <a href="/video/predstavitev.webm">Prenesi video</a>
          </video>
          <p class="muted" style="font-size:12px;margin:8px 0 12px;line-height:1.5">
            2 minuti, brez zvoka: prijava → delavnica in cene → razrez in etikete → monter na terenu.</p>
          <div class="notice" style="margin:0">
            ${icon('alert', 14)}
            <div style="font-size:12.5px;line-height:1.5"><b>Kaj aplikacija ne dela:</b> ne meri namesto vas, ne računa
            statike in ne potrjuje nosilnosti obstoječe konstrukcije. Pakiranja so predpostavka (†).</div>
          </div>
          <a class="btn btn-ghost btn-block" style="margin-top:10px" href="/predstavitev.html" target="_blank" rel="noopener">Javna stran s stanjem →</a>
        </div>
      </div>`,
    footer: `<button class="btn btn-ghost" data-close>Zapri</button>`,
  });
}

function renderLogin() {
  S.shellReady = false;
  const root = document.getElementById('root');
  root.innerHTML = `
  <div class="auth-wrap">
    <div class="auth-visual">
      <div class="auth-brand">
        <div class="logo-mark">${icon('railing', 23, 2)}</div>
        <div><h1>Roksal</h1><p>Balkonske ograje WPC · Kranj</p></div>
      </div>
      <div>
        <h2>Ograje, ki <span>držijo obljubo</span>.</h2>
        <p class="lead">Prodajna pisarna na enem mestu: povpraševanja, ponudbe, naročila, dobave in montaže — od prvega klica do plačanega računa.</p>
        <div class="auth-points">
          <div class="auth-point"><span class="dot">${icon('folder', 14)}</span><span>Povpraševanja in naročila od klica do dobave</span></div>
          <div class="auth-point"><span class="dot">${icon('file', 14)}</span><span>Ponudbe z vrsticami, izračunom in sledenjem</span></div>
          <div class="auth-point"><span class="dot">${icon('box', 14)}</span><span>Zaloga WoodCore desk, profilov in podkonstrukcije</span></div>
        </div>
      </div>
      <div class="auth-foot">Roksal d.o.o. · Ljubljanska cesta 24, 4000 Kranj · info@roksal.si · 04 201 55 20<br/>
        <span style="opacity:.75">Aplikacija ${APP_VERSION} · prodajna pisarna</span></div>
    </div>

    <div class="auth-form-side">
      <div class="auth-card">
        <h3>Dobrodošli nazaj</h3>
        <p class="sub">Prijavite se v svoj delovni prostor.</p>
        <div class="form-error" id="login-err" role="alert" aria-live="assertive"></div>
        <form id="login-form">
          <div class="field">
            <label for="email">E-pošta</label>
            <input class="input" id="email" type="email" autocomplete="username" required />
          </div>
          <div class="field">
            <label for="password">Geslo</label>
            <input class="input" id="password" type="password" autocomplete="current-password" required />
          </div>
          <button class="btn btn-primary btn-block" type="submit" id="login-btn">Prijava</button>
        </form>
        <div id="mode-note" class="mode-note ${S.localMode ? '' : 'hidden'}">
          ${icon('alert', 14)} <span>Strežnik ni dosegljiv — aplikacija uporablja <b>vgrajene demo podatke</b>. Vse deluje, spremembe pa se hranijo do osvežitve strani.</span>
        </div>
        <button type="button" class="btn btn-ghost btn-block" id="demo-login" style="margin-top:9px">
          ${icon('alert', 14)} Vstopi brez strežnika (demo)
        </button>
        <p style="font-size:12.5px;color:var(--mut);margin:12px 0 0;text-align:center">
          <a href="/predstavitev.html" target="_blank" rel="noopener" style="color:#1f3d2b;font-weight:600">Kaj deluje danes (in kaj ne) →</a>
        </p>
        <details class="demo-box">
          <summary>Podatki za predstavitveno različico</summary>
          <p>Uporabite samo za demo okolje, ne za produkcijsko delo.</p>
          <div class="demo-row"><b>Vodja prodaje</b><span>rok@roksal.si · demo123</span></div>
          <div class="demo-row"><b>Prodaja</b><span>nina@roksal.si · demo123</span></div>
          <div class="demo-row"><b>Računovodstvo</b><span>petra@roksal.si · demo123</span></div>
          <div class="demo-row"><b>Monter</b><span>igor@roksal.si · demo123</span></div>
          <div class="demo-row" style="border-top:1px solid var(--line-soft);margin-top:6px;padding-top:8px">
            <b>Vsaka vloga vidi svoj del</b><span>monter brez cen in marž</span></div>
        </details>
      </div>
    </div>
  </div>`;

  // Prijava ne sme biti odvisna od oddaje obrazca: v peskovnikih predogledov
  // je oddaja obrazca lahko blokirana (manjka dovoljenje allow-forms).
  const btn = document.getElementById('login-btn');
  let busy = false;
  async function submitLogin(e) {
    if (e) e.preventDefault();
    if (busy) return;
    busy = true;
    const err = document.getElementById('login-err');
    err.classList.remove('show');
    btn.disabled = true;
    btn.textContent = 'Prijavljam …';
    try {
      const data = await api('/auth/login', {
        method: 'POST',
        body: { email: document.getElementById('email').value, password: document.getElementById('password').value },
      });
      S.token = data.token;
      S.user = data.user;
      store.set('roksal_token', data.token);
      if (!S.localMode) store.del('roksal_demo');
      S.data = { clients: null, projects: null, quotes: null, materials: null, schedule: null, invoices: null };
      S.dashboard = null;
      S.shellReady = false;
      if (!location.hash || location.hash === '#/login') {
        location.hash = (S.user && S.user.role === 'monter') ? '#/dan' : '#/dashboard';
      }
      await boot();
    } catch (ex) {
      err.textContent = ex.message;
      err.classList.add('show');
      btn.disabled = false;
      btn.textContent = 'Prijava';
      busy = false;
    }
  }

  document.getElementById('login-form').addEventListener('submit', submitLogin);
  btn.addEventListener('click', submitLogin);
  document.getElementById('demo-login').addEventListener('click', () => {
    // prisilen vstop v vgrajene demo podatke (če strežnik ni dosegljiv)
    S.localMode = !!window.RoksalLocal;
    store.set('roksal_demo', '1');
    document.getElementById('email').value = 'rok@roksal.si';
    document.getElementById('password').value = 'demo123';
    submitLogin();
  });
  document.getElementById('password').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); submitLogin(); }
  });
}

function logout(silent = false) {
  S.token = null; S.user = null; S.shellReady = false;
  S.data = { clients: null, projects: null, quotes: null, materials: null, schedule: null, invoices: null, measurements: null, drawings: null };
  S.dashboard = null;
  store.del('roksal_token');
  store.del('roksal_demo');
  document.getElementById('modal-root').innerHTML = '';
  if (!silent) toast('Odjavljeni ste.');
  renderLogin();
}

// ── ogrodje ──────────────────────────────────────────────────────────────────
// ── pravice po vlogah (v2.8) — zrcalo strežnika ─────────────────────────────
const POLICY = {
  clients: { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja'] },
  projects: { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja'] },
  quotes: { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'prodaja'] },
  schedule: { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja'] },
  materials: { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
  material_returns: { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
  warranty_claims: { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
  invoices: { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'racunovodja'] },
  measurements: { read: ['admin', 'prodaja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
  sketches: { read: ['admin', 'prodaja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
  drawings: { read: ['admin', 'prodaja'], write: ['admin', 'prodaja'] },
  offcuts: { read: ['admin', 'prodaja', 'monter'], write: ['admin', 'prodaja'] },
  field_reports: { read: ['admin', 'prodaja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
  field_messages: { read: ['admin', 'prodaja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
  notifications: { read: ['admin', 'prodaja'], write: ['admin', 'prodaja'] },
  time_entries: { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
  crew_rates: { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'prodaja'] },
  project_costs: { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'prodaja'] },
  suppliers: { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'prodaja'] },
  purchase_orders: { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'prodaja'] },
  activity: { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: [] },
  settings: { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin'] },
};
// monter zalogo popravi (PATCH /adjust), materiala pa ne ustvari, uredi ali izbriše
const NARROW = {
  materials: { create: ['admin', 'prodaja'], update: ['admin', 'prodaja'], delete: ['admin', 'prodaja'] },
  time_entries: { create: ['admin', 'prodaja'], update: ['admin', 'prodaja'], delete: ['admin', 'prodaja'] },
  field_reports: { delete: ['admin', 'prodaja'] },
  field_messages: { update: ['admin', 'prodaja'], delete: ['admin', 'prodaja'] },
  invoices: { delete: ['admin'] },
  // monter vračilo vpiše, knjiži pa pisarna ali računovodstvo (v3.20.2);
  // prijavo vpiše monter, rešuje pa pisarna
  material_returns: { update: ['admin', 'prodaja', 'racunovodja'], delete: ['admin', 'prodaja'] },
  warranty_claims: { update: ['admin', 'prodaja'], delete: ['admin', 'prodaja'] },
};

function can(resource, action = 'read') {
  const role = (S.user && S.user.role) || 'prodaja';
  if (role === 'admin') return true;
  const p = POLICY[resource];
  if (!p) return false;
  if (action === 'read') return p.read.includes(role);
  const narrow = NARROW[resource] && NARROW[resource][action];
  if (narrow) return narrow.includes(role);
  return p.write.includes(role);
}
const ROLE_LABEL = { admin: 'Administrator', prodaja: 'Prodaja', racunovodja: 'Računovodstvo', monter: 'Monter' };

const NAV = [
  { key: 'dan', label: 'Moj dan', icon: 'sun' },
  { key: 'dashboard', label: 'Nadzorna plošča', icon: 'grid' },
  { key: 'capture', label: 'Zajem s terena', icon: 'camera' },
  { key: 'monter', label: 'Način Monter', icon: 'ruler' },
  { key: 'sketch', label: 'Skica s terena', icon: 'pen' },
  { key: 'forms', label: 'Meritveni listi', icon: 'clipboard' },
  { key: 'montaza', label: 'Montaža', icon: 'wrench' },
  { key: 'garancija', label: 'Garancijski list', icon: 'file' },
  { key: 'garancije', label: 'Garancijske prijave', icon: 'alert' },
  { key: 'projects', label: 'Naročila', icon: 'folder' },
  { key: 'clients', label: 'Kupci', icon: 'users' },
  { key: 'quotes', label: 'Ponudbe', icon: 'file' },
  { key: 'measure', label: 'Izmere', icon: 'ruler' },
  { key: 'workshop', label: 'Delavnica', icon: 'layers' },
  { key: 'soma', label: 'SOMA — pomočnik', icon: 'wrench' },
  { key: 'potek', label: 'Potek objektov', icon: 'check' },
  { key: 'schedule', label: 'Dobave in montaže', icon: 'truck' },
  { key: 'planer', label: 'Planer', icon: 'calendar' },
  { key: 'margins', label: 'Čas in marža', icon: 'clock' },
  { key: 'materials', label: 'Skladišče', icon: 'box' },
  { key: 'orders', label: 'Naročilnice', icon: 'cart' },
  { key: 'invoices', label: 'Računi', icon: 'receipt' },
  { key: 'obvestila', label: 'Obvestila', icon: 'bell' },
  { key: 'nastavitve', label: 'Nastavitve', icon: 'gear' },
];
const NAV_ROLE = {
  monter: ['dan', 'monter', 'capture', 'sketch', 'forms', 'montaza', 'garancija', 'garancije', 'schedule', 'planer', 'materials', 'dashboard'],
  racunovodja: ['dashboard', 'projects', 'clients', 'quotes', 'schedule', 'planer', 'margins', 'materials', 'orders', 'invoices', 'nastavitve'],
};
function navForRole() {
  const role = (S.user && S.user.role) || 'prodaja';
  const allow = NAV_ROLE[role];
  const list = allow ? NAV.filter((n) => allow.includes(n.key)) : NAV.slice();
  // monterju je domači zaslon »Moj dan«; nadzorna plošča s statistiko mu v meniju ni v pomoč
  return role === 'monter' ? list.filter((n) => n.key !== 'dashboard') : list;
}

function buildShell() {
  if (S.shellReady) return;
  document.getElementById('root').innerHTML = `
  <div class="app">
    <aside class="sidebar" id="sidebar">
      <div class="brand">
        <div class="logo-mark">${icon('railing', 21, 2)}</div>
        <div><h1>Roksal</h1><p>WPC ograje · Kranj</p></div>
      </div>
      <div class="nav-label">Delovni prostor</div>
      <nav class="nav" id="nav">
        ${navForRole().map((n) => `<a href="#/${n.key}" data-nav="${n.key}">${icon(n.icon)}<span>${n.label}</span><span class="count hidden" data-count="${n.key}"></span></a>`).join('')}
      </nav>
      <div class="sidebar-foot">
        <div style="font-size:10.5px;color:#6f6862;padding:0 10px 8px;letter-spacing:.3px">
          Roksal ${APP_VERSION} · prodajna pisarna
        </div>
        <button class="btn btn-ghost btn-sm btn-block" id="side-stanje" style="margin-bottom:8px;color:#cfc7bf;border-color:#3b3531">${icon('check', 13)} Stanje funkcij · video</button>
        ${can('quotes', 'write') ? `<div class="sidebar-card">
          <p>Sezona 2026/27</p>
          <small id="side-season">Nova ponudba v manj kot minuti.</small>
          <button class="btn btn-sm" id="side-cta">${icon('plus', 14)} Nova ponudba</button>
        </div>` : `<div class="sidebar-card">
          <p>${esc(ROLE_LABEL[(S.user && S.user.role) || ''] || 'Vaša vloga')}</p>
          <small id="side-season">${(S.user && S.user.role) === 'monter' ? 'Vaši termini, ura in material — brez cen.' : 'Pregled računov in izvoz za računovodstvo.'}</small>
        </div>`}
      </div>
    </aside>

    <div class="main">
      <div id="offline-bar" class="offline-bar hidden" role="status" aria-live="polite">
        ${icon('alert', 16)} <b>Brez povezave s pisarno.</b>
        <span>Zajem, izmere, sporočila in evidence se shranijo v telefon in pošljejo ob povezavi.</span>
        <span id="offline-q" class="outbox-chip hidden"></span>
        <button id="offline-q-btn" class="btn btn-ghost btn-sm hidden" type="button">${icon('send', 14)} Pošlji zdaj</button>
      </div>
      <header class="topbar">
        <button class="btn btn-ghost btn-icon menu-btn" id="menu-btn" aria-label="Meni">${icon('menu', 18)}</button>
        <div class="topbar-title" id="crumb">Nadzorna plošča</div>
        <div class="search-wrap">
          ${icon('search')}
          <input id="global-search" type="search" placeholder="${(S.user && S.user.role) === 'monter' ? 'Iskanje terminov, strank …' : (S.user && S.user.role) === 'racunovodja' ? 'Iskanje računov, kupcev …' : 'Iskanje naročil, kupcev, ponudb …'}" autocomplete="off" />
          <div id="search-results" class="hidden"></div>
        </div>
        <button class="btn btn-ghost btn-icon outbox-btn" id="outbox-btn" title="Čakalna vrsta — vnosi brez signala" aria-label="Čakalna vrsta">
          ${icon('clock', 18)}<span id="outbox-badge" class="outbox-badge hidden"></span>
        </button>
        <button class="btn btn-ghost btn-icon touch-btn" id="touch-btn" title="Veliki gumbi (rokavice, sonce)" aria-label="Veliki gumbi">${icon('hand', 18)}</button>
        <div class="user-wrap">
          <button class="user-btn" id="user-btn">
            ${avatar(S.user.name)}
            <span class="uname">${esc(S.user.name.split(' ')[0])}</span>
            ${icon('chevron', 14)}
          </button>
          <div id="user-dd" class="hidden"></div>
        </div>
      </header>
      <main class="content" id="view"></main>
    </div>
  </div>`;

  S.shellReady = true;
  document.getElementById('menu-btn').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });
  // veliki gumbi za delo z rokavicami / na soncu — izbira se zapomni
  const touchBtn = document.getElementById('touch-btn');
  const applyTouch = (on) => {
    document.body.classList.toggle('touch-big', on);
    touchBtn?.classList.toggle('on', on);
    try { localStorage.setItem('roksal.touchbig', on ? '1' : ''); } catch (e) { /* zasebni način */ }
  };
  touchBtn?.addEventListener('click', () => applyTouch(!document.body.classList.contains('touch-big')));
  try { if (localStorage.getItem('roksal.touchbig') === '1') applyTouch(true); } catch (e) { /* nič */ }
  // Terenska številčna polja: na dotiku decimalna tipkovnica, brez upravitelja gesel
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (el && el.matches && el.matches('input[type="number"]')) {
      if (!el.hasAttribute('inputmode')) el.setAttribute('inputmode', 'decimal');
      el.setAttribute('autocomplete', 'off');
      el.setAttribute('spellcheck', 'false');
    }
  });
  document.getElementById('side-stanje')?.addEventListener('click', () => openStanjeModal());
  document.getElementById('side-cta')?.addEventListener('click', () => {
    location.hash = '#/quotes';
    setTimeout(() => openForm(QUOTE_CFG), 60);
  });
  const userBtn = document.getElementById('user-btn');
  const dd = document.getElementById('user-dd');
  const renderDD = () => {
    const roleLabel = ROLE_LABEL[S.user.role] || S.user.role;
    dd.innerHTML = `
      <div class="dropdown">
        <div class="dd-head"><b>${esc(S.user.name)}</b><span>${esc(S.user.email)}</span>
          <div style="margin-top:7px"><span class="badge b-amber">${esc(roleLabel)}</span></div>
        </div>
        <button data-dd="profile">${icon('user', 15)} Moj profil</button>
        <button data-dd="logout" class="danger">${icon('logout', 15)} Odjava</button>
      </div>`;
    dd.querySelector('[data-dd="profile"]').addEventListener('click', () => { dd.classList.add('hidden'); profileModal(); });
    dd.querySelector('[data-dd="logout"]').addEventListener('click', () => logout());
  };
  userBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (dd.classList.contains('hidden')) { renderDD(); dd.classList.remove('hidden'); }
    else dd.classList.add('hidden');
  });
  document.addEventListener('click', () => {
    // po odjavi teh elementov ni več — klik na prijavni zaslon ne sme vreči napake
    dd.classList.add('hidden');
    document.getElementById('search-results')?.classList.add('hidden');
  });
  bindGlobalSearch();
  bindKeyboard();
}

// ── različice ponudbe (A/B/C) ───────────────────────────────────────────────
function quoteSiblings(q) {
  const g = q.group_no || q.number;
  return (S.data.quotes || [])
    .filter((x) => (x.group_no || x.number) === g)
    .sort((a, b) => String(a.rev || 'A').localeCompare(String(b.rev || 'A')));
}

// v seznamu pokažemo samo najnovejšo različico vsake ponudbe
function quoteLatest(rows) {
  const groups = new Map();
  (rows || []).forEach((r) => {
    const g = r.group_no || r.number;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(r);
  });
  const out = [];
  groups.forEach((list) => {
    // če je katera različica potrjena, pokaži njo; sicer najnovejšo
    const accepted = list.find((x) => x.accepted_at);
    const sorted = list.slice().sort((a, b) => String(a.rev || 'A').localeCompare(String(b.rev || 'A')));
    out.push(accepted || sorted.pop());
  });
  return out.sort((a, b) => b.id - a.id);
}

function revChip(rev) {
  const r = rev || 'A';
  return `<span class="rev-chip" title="različica ${esc(r)}">${esc(r)}</span>`;
}

function quoteTotalOf(q) {
  return (q.items || []).reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
}

async function openQuoteRevisions(quote) {
  const sibs = quoteSiblings(quote);
  const base = sibs[0] || quote;
  const baseTotal = quoteTotalOf(base);
  const acceptedOne = sibs.find((x) => x.accepted_at);

  const rows = sibs.map((q) => {
    const total = quoteTotalOf(q);
    const diff = total - baseTotal;
    const isLatest = q.id === sibs[sibs.length - 1].id;
    return `<tr data-id="${q.id}"${q.id === quote.id ? ' style="background:#fcfbf9"' : ''}>
      <td style="width:44px">${revChip(q.rev)}</td>
      <td>
        <div class="strong">${esc(q.variant || 'Osnovna izvedba')}</div>
        <div class="sub">${esc(q.number)} · ${(() => { const n = (q.items || []).filter((i) => !i.section).length;
          return n + ' ' + slPlural(n, 'postavka', 'postavki', 'postavke', 'postavk'); })()}${isLatest ? ' · najnovejša' : ''}</div>
      </td>
      <td class="num"><div class="strong">${money2(total)}</div>
        ${diff ? `<div class="sub" style="color:${diff > 0 ? 'var(--red)' : 'var(--green)'}">${diff > 0 ? '+' : ''}${money2(diff)}</div>` : '<div class="sub">osnova</div>'}</td>
      <td>${badge(STATUS.quote, q.status)}${q.accepted_at ? `<div class="sub">${esc((q.accepted_by || '').slice(0, 20))} · ${fmtDate(q.accepted_at)}</div>` : ''}</td>
      <td class="actions"><div class="row-actions">
        <button data-rev-open="${q.id}" title="Odpri različico">${icon('edit', 15)}</button>
        <button data-rev-link="${q.id}" title="Povezava za potrditev">${icon('qr', 15)}</button>
      </div></td>
    </tr>`;
  }).join('');

  const m = openModal({
    title: `Različice ponudbe · ${base.group_no || base.number}`,
    subtitle: `${sibs.length} ${sibs.length === 1 ? 'različica' : sibs.length === 2 ? 'različici' : 'različice'} · stranka potrdi eno, ostale samodejno odpadejo`,
    size: 'wide',
    body: `
      ${acceptedOne ? `<div class="share-ok" style="margin-bottom:14px">${icon('check', 16)}
        <div><b>Izbrana različica ${esc(acceptedOne.rev)} — ${esc(acceptedOne.variant || 'osnovna izvedba')}</b>
        <div>${esc(acceptedOne.accepted_by || '')} · ${fmtDate(acceptedOne.accepted_at)} · ${money2(quoteTotalOf(acceptedOne))}</div></div></div>` : ''}
      <div class="table-wrap"><table class="tbl rev-table">
        <thead><tr><th>Razl.</th><th>Kaj je drugače</th><th style="text-align:right">Znesek</th><th>Status</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      <div class="field" style="margin:16px 0 0">
        <label>Nova različica — kaj je drugače</label>
        <div style="display:flex;gap:8px">
          <input class="input" id="rev-variant" placeholder="npr. Teak deska, alu zaključki, brez montaže" />
          <button class="btn btn-ghost" id="rev-create" style="white-space:nowrap">${icon('plus', 15)} Ustvari</button>
        </div>
        <div class="sub" style="margin-top:6px">Nova različica dobi kopijo postavk trenutne in oznako ${esc(String.fromCharCode(65 + Math.min(5, sibs.length)))}.</div>
      </div>`,
    footer: `<button class="btn btn-ghost" data-close>Zapri</button>
             <button class="btn btn-ghost" id="rev-3d">${icon('box', 15)} 3D predogled</button>
             <button class="btn btn-primary" id="rev-share-all">${icon('qr', 15)} Povezava za vse različice</button>`,
  });

  m.querySelectorAll('[data-rev-open]').forEach((b) => b.addEventListener('click', () => {
    const row = sibs.find((x) => x.id === Number(b.dataset.revOpen));
    closeModal();
    setTimeout(() => openForm(QUOTE_CFG, row), 80);
  }));
  m.querySelectorAll('[data-rev-link]').forEach((b) => b.addEventListener('click', () => {
    const row = sibs.find((x) => x.id === Number(b.dataset.revLink));
    closeModal();
    setTimeout(() => openQuoteShare(row), 80);
  }));

  m.querySelector('#rev-3d').addEventListener('click', () => {
    closeModal();
    setTimeout(() => openQuote3D(quote), 80);
  });

  m.querySelector('#rev-share-all').addEventListener('click', () => {
    const latest = sibs[sibs.length - 1];
    closeModal();
    setTimeout(() => openQuoteShare(latest), 80);
  });

  m.querySelector('#rev-create').addEventListener('click', async () => {
    const variant = m.querySelector('#rev-variant').value.trim();
    try {
      const created = await api(`/quotes/${sibs[sibs.length - 1].id}/revision`, { method: 'POST', body: { variant } });
      S.data.quotes = null;
      await loadResource('quotes', true);
      closeModal();
      toast(`Različica ${created.rev} je ustvarjena.`);
      if (currentRoute() === 'quotes') await renderListPage(QUOTE_CFG);
      const fresh = (S.data.quotes || []).find((x) => x.id === created.id) || created;
      setTimeout(() => openForm(QUOTE_CFG, fresh), 120);
    } catch (e) {
      toast(e.message, 'err');
    }
  });
}

// ── delavniške risbe za 3D predogled ───────────────────────────────────────
function drawingOptions() {
  const list = S.data.drawings || [];
  return list.map((d) => ({
    value: d.id,
    label: `${d.title} · R${d.rev || 1} · ${(WS_SYSTEMS && WS_SYSTEMS[d.system] ? WS_SYSTEMS[d.system].label : d.system)}`,
  }));
}

function quoteDrawing(quote) {
  const list = S.data.drawings || [];
  if (quote.drawing_id) {
    const d = list.find((x) => x.id === Number(quote.drawing_id));
    if (d) return d;
  }
  if (quote.project_id) {
    const own = list.filter((x) => x.project_id === quote.project_id).sort((a, b) => b.id - a.id);
    if (own.length) return own[0];
  }
  return null;
}

function quoteModel(quote) {
  const d = quoteDrawing(quote);
  if (!d) return null;
  return {
    system: d.system, length_cm: d.length_cm, height_cm: d.height_cm, post_spacing: d.post_spacing,
    post_size: d.post_size, board_w: d.board_w, board_gap: d.board_gap, board_dir: d.board_dir,
    title: d.title, rev: d.rev || 1, drawing_id: d.id,
  };
}

// 3D predogled — tako ponudbo vidi stranka
async function openQuote3D(quote) {
  if (!S.data.drawings) { try { await loadResource('drawings'); } catch (e) { /* brez */ } }
  const model = quoteModel(quote);
  if (!model) {
    return toast('Ponudba ni povezana z delavniško risbo. Izberite risbo v obrazcu ponudbe.', 'err');
  }
  const fin = (window.Quote3D && Quote3D.finishes) || { teak: { label: 'Teak' }, rjava: { label: 'Rjava' }, antracit: { label: 'Antracit' } };
  const swatches = Object.keys(fin).map((k, i) => {
    const c = { teak: '#b98a5e', rjava: '#7d5238', antracit: '#57534e' }[k] || '#b98a5e';
    return `<button class="sw ${i === 0 ? 'on' : ''}" data-finish="${k}" title="${esc(fin[k].label)}" style="background:${c}"></button>`;
  }).join('');

  // v3.46 (F2): 3D iz modela. Če ima risba konstrukcijo, scena pride s strežnika
  // in je sestavljena iz ISTE revizije kot 2D risba — zato se število stebrov in
  // kosov v 3D ne more razlikovati od risbe. Brez modela (samostojna različica,
  // izpad) ostane dosedanji izračun iz parametrov risbe.
  let scena = null;
  try {
    if (!S.cadItems) S.cadItems = (await api('/cad')).items || [];
    const con = (S.cadItems || []).find((c) => c.drawing_id === model.drawing_id);
    if (con) scena = await api('/cad/' + con.id + '/scene');
  } catch (e) { scena = null; }

  const m = openModal({
    title: `3D predogled · ${quote.group_no || quote.number}`,
    subtitle: scena
      ? `${scena.title || model.title} · model R${scena.rev}${scena.stale ? ' (zastarel)' : ''} — ista revizija kot risba`
      : `${model.title} · R${model.rev} — stranka to vidi na povezavi za potrditev`,
    size: 'wide',
    body: `
      <div class="v3-stage"><canvas id="v3-office"></canvas></div>
      <div class="v3-barrow">
        <button class="btn btn-ghost btn-sm" id="v3-auto">Ustavi vrtenje</button>
        <button class="btn btn-ghost btn-sm" id="v3-reset">Ponastavi pogled</button>
        <span class="v3-swatches"><span class="sub" style="margin-right:4px">Izvedba</span>${swatches}</span>
      </div>
      <div class="sub" id="v3-office-meta" style="margin-top:8px"></div>`,
    footer: `<button class="btn btn-ghost" data-close>Zapri</button>
             ${scena ? `<button class="btn btn-ghost" id="v3-dxf">${icon('file', 15)} DXF za žago</button>` : ''}
             <button class="btn btn-primary" id="v3-office-share">${icon('qr', 15)} Povezava za stranko</button>`,
  });

  let viewer = null;
  try {
    if (scena && Array.isArray(scena.boxes) && scena.boxes.length) {
      viewer = Quote3D.mountBoxes(m.querySelector('#v3-office'), scena.boxes, { auto: true, finish: 'teak', counts: scena.counts });
    } else {
      viewer = Quote3D.mount(m.querySelector('#v3-office'), model, { auto: true, finish: 'teak' });
    }
  } catch (e) {
    toast('3D predogleda ni mogoče prikazati.', 'err');
    return;
  }
  const i = viewer.info;
  const fmtM = (cm) => (Number(cm) / 100).toFixed(2).replace('.', ',') + ' m';
  const parts = model.system === 'ograja'
    ? [`dolžina ${fmtM(model.length_cm)}`, `višina ${fmtM(model.height_cm)}`, `${i.posts} stebrov`, `${i.boards} desk`]
    : (model.system === 'terasa' || model.system === 'napusc')
      ? [`${(Number(model.length_cm) / 100).toFixed(1).replace('.', ',')} × ${(Number(model.height_cm) / 100).toFixed(1).replace('.', ',')} m`, `${i.boards} desk`, `${i.joists} nosilcev`]
      : [`dolžina ${fmtM(model.length_cm)}`, `višina ${fmtM(model.height_cm)}`, `${i.boards} desk`, `${i.profiles || i.posts} profilov`];
  const fmt2 = (m) => Number(m || 0).toFixed(2).replace('.', ',') + ' m';
  m.querySelector('#v3-office-meta').textContent = scena
    ? `${parts.join(' · ')} · model R${scena.rev} · ${fmt2(scena.extent.w)} × ${fmt2(scena.extent.h)}`
      // v3.67: nagib je v opisu 3D tudi s številkami (padec, višina ob steni/na robu)
      + (scena.slope && scena.slope.pct > 0
        ? ` · nagib ${String(scena.slope.pct).replace('.', ',')} % (padec ${String(Math.round(scena.slope.dropMm) / 10).replace('.', ',')} cm)`
        : '')
      + (scena.note ? ' · ' + scena.note : '')
      + (scena.stale ? ' · POZOR: model je zastarel, risba je novejša — obnovite ga v Delavnici.' : '')
    : parts.join(' · ') + ` · risba R${model.rev}`;

  const autoBtn = m.querySelector('#v3-auto');
  autoBtn.addEventListener('click', () => {
    const on = viewer.toggle();
    autoBtn.textContent = on ? 'Ustavi vrtenje' : 'Zaženi vrtenje';
    autoBtn.classList.toggle('btn-primary', !on);
  });
  m.querySelector('#v3-reset').addEventListener('click', () => viewer.reset());
  m.querySelectorAll('.sw').forEach((b) => b.addEventListener('click', () => {
    m.querySelectorAll('.sw').forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
    viewer.setFinish(b.dataset.finish);
  }));
  m.querySelector('#v3-office-share').addEventListener('click', () => {
    closeModal();
    setTimeout(() => openQuoteShare(quote), 80);
  });

  // DXF pride iz modela (v3.48). Če je model zastarel, strežnik ne izvozi in
  // pove zakaj — datoteka za žago se ne sme tiho narediti po starih merah.
  const dxfBtn = m.querySelector('#v3-dxf');
  if (dxfBtn) {
    dxfBtn.addEventListener('click', async () => {
      const old = dxfBtn.innerHTML;
      dxfBtn.disabled = true;
      dxfBtn.textContent = 'Pripravljam …';
      try {
        const r = await fetch('/api/cad/' + scena.construction_id + '/dxf', {
          headers: S.token ? { Authorization: 'Bearer ' + S.token } : {},
        });
        if (!r.ok) {
          let msg = 'DXF ni bil izdelan.';
          try { const j = await r.json(); if (j && j.error) msg = j.error; } catch (e) { /* brez */ }
          toast(msg, 'err');
          return;
        }
        const blob = await r.blob();
        const cd = r.headers.get('Content-Disposition') || '';
        const mt = /filename="([^"]+)"/.exec(cd);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = mt ? mt[1] : 'razrez.dxf';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        toast('DXF za žago je pripravljen (' + Math.round(blob.size / 1024) + ' kB).');
      } catch (e) {
        toast('DXF ni bil izdelan: ' + e.message, 'err');
      } finally {
        dxfBtn.disabled = false;
        dxfBtn.innerHTML = old;
      }
    });
  }
}

// ── QR koda (za ponudbe, terenske pakete …) ─────────────────────────────────
function qrMarkup(text, size = 140) {
  try {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    const n = q.getModuleCount();
    const cell = size / (n + 4);
    let el = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (q.isDark(r, c)) el += `<rect x="${((c + 2) * cell).toFixed(2)}" y="${((r + 2) * cell).toFixed(2)}" width="${cell.toFixed(2)}" height="${cell.toFixed(2)}" fill="#1c1917"/>`;
      }
    }
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="QR koda za potrditev ponudbe">${el}</svg>`;
  } catch (e) {
    return `<div class="muted" style="font-size:12px">QR koda ni na voljo.</div>`;
  }
}

// ── spletna potrditev ponudbe (link + QR + podpis stranke) ──────────────────
async function openQuoteShare(quote) {
  let info;
  try {
    info = await api(`/quotes/${quote.id}/share`, { method: 'POST', body: {} });
  } catch (e) {
    return toast(e.message, 'err');
  }
  const base = (location.protocol === 'http:' || location.protocol === 'https:')
    ? location.origin
    : (info.url || '').replace(/\/potrditev[^]*$/, '');
  const link = base ? base + info.path : (info.url || info.path);
  const accepted = info.accepted;
  let sig = '', snapshot = null, snapshotState = 'unknown';
  if (accepted) {
    try {
      const full = await api(`/quotes/${quote.id}`);
      sig = full.accepted_sig || '';
    } catch (e) { /* brez podpisa */ }
    if (!S.localMode) {
      try { snapshot = await api(`/quotes/${quote.id}/acceptance-snapshot`); snapshotState = 'available'; }
      catch (e) { snapshotState = e.status === 404 ? 'missing' : 'unknown'; }
    }
  }

  const m = openModal({
    title: `Spletna potrditev · ${quote.number}`,
    subtitle: accepted
      ? `Potrjeno ${fmtDate(info.accepted_at)} ob ${esc(String(info.accepted_at).slice(11, 16))} — ${esc(info.accepted_by)}`
      : 'Stranka odpre povezavo ali poskenira QR kodo ter potrdi s podpisom.',
    size: 'share',
    body: `
      <div class="share-grid">
        <div class="share-qr">
          ${qrMarkup(link, 152)}
          <div class="share-qr-cap">Skenirajte za potrditev</div>
        </div>
        <div style="min-width:0">
          ${accepted ? `
            <div class="share-ok">
              ${icon('check', 16)}
              <div><b>Ponudba je potrjena</b>
                <div>${esc(info.accepted_by)} · ${fmtDate(info.accepted_at)} ob ${esc(String(info.accepted_at).slice(11, 16))}</div>
                ${info.accepted_ip ? `<div class="muted" style="font-size:12px">IP: ${esc(info.accepted_ip)}</div>` : ''}
              </div>
            </div>
            <div class="sub" style="margin-top:10px">${snapshotState === 'available' ? `Posnetek potrjenih pogojev je shranjen · ${money(snapshot.terms.total)}. Odprite stran za pregled.` : snapshotState === 'missing' ? 'Za to starejšo potrditev posnetek pogojev ni na voljo.' : 'Shranitve posnetka trenutno ni mogoče preveriti.'}</div>
            ${sig ? `<div style="margin-top:10px"><div class="sub">Podpis stranke</div>
              <img src="${esc(sig)}" alt="podpis stranke" style="max-height:84px;border:1px solid var(--line);border-radius:8px;background:#fff;margin-top:4px" /></div>` : ''}
          ` : `
            <div class="share-steps">
              ${quoteSiblings(quote).length > 1 ? `<div style="color:var(--amber);font-weight:650">Ponudba ima ${quoteSiblings(quote).length} različice — ista povezava odpre zavihke A/B/C, stranka potrdi eno.</div>` : ''}
              <div><b>1.</b> Pošljite povezavo stranki (e-pošta, SMS, Viber) ali ji pokažite QR kodo.</div>
              <div><b>2.</b> Stranka vidi ponudbo s postavkami in zneskom — brez prijave.</div>
              <div><b>3.</b> Potrdi s podpisom; zabeležijo se ime, datum, ura in IP naslov.</div>
            </div>
          `}
          <div class="field" style="margin-top:14px;margin-bottom:0"><label>Povezava za stranko</label>
            <div style="display:flex;gap:8px">
              <input class="input" id="share-link" readonly value="${esc(link)}" style="font-size:12.5px" />
              <button class="btn btn-primary" id="share-copy" style="white-space:nowrap">${icon('link', 15)} Kopiraj</button>
            </div>
          </div>
          ${S.localMode ? `<div class="notice" style="margin-top:12px">${icon('alert', 16)}<div>Samostojna različica nima strežnika: povezava in QR delujeta, ko aplikacija teče prek <code>node server.js</code> oziroma na strežniku.</div></div>` : ''}
        </div>
      </div>`,
    footer: `<button class="btn btn-ghost" data-close>Zapri</button>
             <button class="btn btn-ghost" id="share-refresh">${icon('arrow', 15)} Preveri stanje</button>
             ${S.localMode ? '' : `<button class="btn btn-primary" id="share-open">${icon('qr', 15)} Odpri stran</button>`}`,
  });

  m.querySelector('#share-copy').addEventListener('click', async () => {
    const input = m.querySelector('#share-link');
    try {
      await navigator.clipboard.writeText(input.value);
      toast('Povezava je kopirana.');
    } catch (e) {
      input.select();
      toast('Kopirajte povezavo z Ctrl+C.', 'err');
    }
  });
  m.querySelector('#share-refresh')?.addEventListener('click', async () => {
    S.data.quotes = null;
    closeModal();
    try {
      await loadResource('quotes', true);
      const fresh = (S.data.quotes || []).find((q) => q.id === quote.id);
      if (fresh) openQuoteShare(fresh);
      if (currentRoute() === 'quotes') await renderListPage(QUOTE_CFG);
      toast(fresh?.accepted_at ? 'Ponudba je potrjena.' : 'Ponudba še ni potrjena.');
    } catch (e) {
      toast(e.message, 'err');
    }
  });
  m.querySelector('#share-open')?.addEventListener('click', () => window.open(link, '_blank'));
}

function profileModal() {
  openModal({
    title: 'Moj profil',
    subtitle: 'Podatki prijavljenega uporabnika',
    body: `
      <div style="display:flex;gap:14px;align-items:center;margin-bottom:18px">
        ${avatar(S.user.name, 'avatar').replace('class="avatar"', 'class="avatar" style="width:52px;height:52px;font-size:17px;border-radius:14px"')}
        <div><div style="font-weight:650;font-size:16px">${esc(S.user.name)}</div>
        <div class="muted" style="font-size:13px">${esc(S.user.email)}</div></div>
      </div>
      <div class="divider"></div>
      <div class="demo-row"><b>Vloga</b><span>${ROLE_LABEL[S.user.role] || S.user.role}</span></div>
      <div class="demo-row"><b>Podjetje</b><span>Roksal d.o.o., Kranj</span></div>
      <div class="demo-row"><b>Seja</b><span>12 ur · varna</span></div>`,
    footer: `<button class="btn btn-ghost" data-close>Zapri</button>`,
  });
}

function bindKeyboard() {
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      document.getElementById('global-search')?.focus();
    }
  });
}

// ── globalno iskanje ─────────────────────────────────────────────────────────
let searchTimer = null;
function bindGlobalSearch() {
  const input = document.getElementById('global-search');
  const box = document.getElementById('search-results');
  input.addEventListener('click', (e) => e.stopPropagation());
  input.addEventListener('input', () => {
    clearTimeout(searchTimer);
    const q = input.value.trim();
    if (!q) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    box.innerHTML = `<div class="sr-empty">Iščem …</div>`;
    searchTimer = setTimeout(async () => {
      try {
        const r = await api('/search?q=' + encodeURIComponent(q));
        if (input.value.trim() !== q || box.classList.contains('hidden')) return;
        const groups = [];
        if (r.projects.length) groups.push(`<div class="sr-group"><div class="sr-label">Projekti</div>${r.projects.map((p) =>
          `<div class="sr-item" data-type="project" data-id="${p.id}"><div><div class="t">${esc(p.title)}</div><div class="m">${esc(p.client_name || '')} · ${esc(p.address || '')}</div></div>${badge(STATUS.project, p.status)}</div>`).join('')}</div>`);
        if (r.clients.length) groups.push(`<div class="sr-group"><div class="sr-label">Kupci</div>${r.clients.map((c) =>
          `<div class="sr-item" data-type="client" data-id="${c.id}"><div><div class="t">${esc(c.name)}</div><div class="m">${esc(c.city || '')} · ${esc(c.phone || '')}</div></div>${icon('arrow', 14)}</div>`).join('')}</div>`);
        if (r.quotes.length) groups.push(`<div class="sr-group"><div class="sr-label">Ponudbe</div>${r.quotes.map((q) =>
          `<div class="sr-item" data-type="quote" data-id="${q.id}"><div><div class="t">${esc(q.number)}</div><div class="m">${money(q.total)}</div></div>${badge(STATUS.quote, q.status)}</div>`).join('')}</div>`);
        box.innerHTML = groups.length ? groups.join('') : `<div class="sr-empty">Ni zadetkov za »${esc(q)}«</div>`;
        box.querySelectorAll('.sr-item').forEach((el) => {
          el.addEventListener('click', async () => {
            const { type, id } = el.dataset;
            box.classList.add('hidden');
            input.value = '';
            await goToRecord(type, Number(id));
          });
        });
      } catch (e) {
        if (input.value.trim() !== q || box.classList.contains('hidden')) return;
        box.innerHTML = `<div class="sr-empty">${esc(e.message)}</div>`;
      }
    }, 220);
  });
}

async function goToRecord(type, id) {
  const map = { project: ['projects', PROJECT_CFG], client: ['clients', CLIENT_CFG], quote: ['quotes', QUOTE_CFG] };
  const [route, cfg] = map[type];
  location.hash = '#/' + route;
  await loadResource(cfg.endpoint);
  const row = (S.data[cfg.endpoint] || []).find((r) => r.id === id);
  if (row) setTimeout(() => openForm(cfg, row), 80);
}

// ── nalaganje podatkov ───────────────────────────────────────────────────────
async function loadResource(name, force = false) {
  // vloga brez pravice do branja tega vira ne kliče strežnika — ni 403 v konzoli
  if (!can(name, 'read')) { if (!S.data[name]) S.data[name] = []; return S.data[name]; }
  if (S.data[name] && !force) return S.data[name];
  const rows = await api('/' + name);
  S.data[name] = rows;
  return rows;
}
async function loadDashboard(force = true) {
  if (S.dashboard && !force) return S.dashboard;
  S.dashboard = await api('/dashboard');
  updateCounts();
  return S.dashboard;
}
function updateCounts() {
  if (!S.dashboard) return;
  const st = S.dashboard.stats;
  const map = {
    dan: st.novaSporocila,
    projects: st.aktivniProjekti,
    quotes: st.odprtePonudbe,
    materials: st.nizkaZaloga,
    invoices: st.zapadliRacuni,
  };
  Object.entries(map).forEach(([k, v]) => {
    const el = document.querySelector(`[data-count="${k}"]`);
    if (!el) return;
    if (!v) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.textContent = v > 99 ? '99+' : v;
    el.style.background = k === 'materials' || k === 'invoices' ? 'rgba(185,28,28,.28)' : '';
  });
}

// ── usmerjanje ───────────────────────────────────────────────────────────────
const ROUTE_VIEWS = {
  dan: () => (typeof renderDay === 'function' ? renderDay() : missingModule('day.js')),
  dashboard: () => renderDashboard(),
  capture: () => (typeof renderCapture === 'function' ? renderCapture() : missingModule('capture.js')),
  sketch: () => (typeof renderSketch === 'function' ? renderSketch() : missingModule('sketch.js')),
  forms: () => (typeof renderForms === 'function' ? renderForms() : missingModule('forms.js')),
  montaza: () => (typeof renderMontaza === 'function' ? renderMontaza() : missingModule('montaza.js')),
  garancija: () => (typeof renderGarancija === 'function' ? renderGarancija() : missingModule('garancija.js')),
  garancije: () => (typeof renderGarancije === 'function' ? renderGarancije() : missingModule('garancije.js')),
  projects: () => renderListPage(PROJECT_CFG),
  clients: () => renderClients(),
  quotes: () => renderListPage(QUOTE_CFG),
  measure: () => (typeof renderMeasure === 'function' ? renderMeasure() : missingModule('measure.js')),
  workshop: () => (typeof renderWorkshop === 'function' ? renderWorkshop() : missingModule('workshop.js')),
  soma: () => (typeof renderSoma === 'function' ? renderSoma() : missingModule('soma.js')),
  monter: () => (typeof renderMonter === 'function' ? renderMonter() : missingModule('monter.js')),
  potek: () => (typeof renderPotek === 'function' ? renderPotek() : missingModule('workflow.js')),
  schedule: () => renderListPage(SCHEDULE_CFG),
  planer: () => renderPlanner(),
  margins: () => (typeof renderMargins === 'function' ? renderMargins() : missingModule('margins.js')),
  materials: () => renderListPage(MATERIAL_CFG),
  orders: () => (typeof renderOrders === 'function' ? renderOrders() : missingModule('orders.js')),
  invoices: async () => { await renderListPage(INVOICE_CFG); if (typeof addAccountingButton === 'function') addAccountingButton(); },
  obvestila: () => (typeof renderObvestila === 'function' ? renderObvestila() : missingModule('obvestila.js')),
  nastavitve: () => (typeof renderNastavitve === 'function' ? renderNastavitve() : missingModule('settings.js')),
};
const CRUMBS = {
  dan: 'Moj dan — kaj me čaka na terenu',
  dashboard: 'Nadzorna plošča', capture: 'Zajem s terena — fotografija, mere, material, montaža', projects: 'Naročila', clients: 'Kupci', quotes: 'Ponudbe',
  schedule: 'Dobave in montaže', planer: 'Planer — teden in ekipe', margins: 'Čas in marža — ure, stroški, marža', materials: 'Skladišče', orders: 'Naročilnice — dobava materiala', invoices: 'Računi', measure: 'Izmere iz fotografije',
  workshop: 'Delavnica — risbe in razrez',
  soma: 'SOMA — pomočnik za dele: pripravi paket in primerjaj rezultat',
  potek: 'Potek objektov — osem korakov tehničnega paketa',
  sketch: 'Skica s terena — ročno risanje z orodji, ki vstavljajo',
  monter: 'Način Monter — izberi, vnesi mere, preveri in natisni',
  montaza: 'Montaža — pogoji, razmiki in izračun za objekt',
  garancija: 'Garancijski list in navodila za vzdrževanje — za stranko',
  garancije: 'Garancijske prijave strank — GL- številka, fotografije, rešitev',
  obvestila: 'Obvestila — kaj je stranka prejela in kaj je treba poslati znova',
  nastavitve: 'Nastavitve — podjetje in banka, številčenje, prag donosnosti',
};

function currentRoute() {
  const k = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
  return ROUTE_VIEWS[k] ? k : 'dashboard';
}

// vloga brez dostopa do strani dobi razlago, ne prazne strani
function routeAllowed(key) {
  const role = (S.user && S.user.role) || 'prodaja';
  const allow = NAV_ROLE[role];
  if (!allow) return true;
  return allow.includes(key) || key === 'login';
}

function renderNoAccess(key) {
  const view = document.getElementById('view');
  const nav = NAV.find((n) => n.key === key) || { label: key };
  view.innerHTML = `<div class="card"><div class="empty" style="padding:34px">
    <div class="ico-wrap">${icon('lock', 24)}</div>
    <h4>Stran »${esc(nav.label)}« ni na voljo za vlogo ${esc(ROLE_LABEL[(S.user && S.user.role) || ''] || '')}</h4>
    <p>Vaša vloga vidi le dela, ki jih potrebuje. Če menite, da bi morali do nje imeti dostop,
    prosite administratorja, da vam doda pravico.</p>
    <a class="btn btn-primary" href="#/dashboard">Nazaj na nadzorno ploščo</a></div></div>`;
}

function missingModule(name) {
  const view = document.getElementById('view');
  const html = `<div class="card"><div class="empty"><div class="ico-wrap">${icon('alert', 24)}</div>
    <h4>Manjka datoteka ${esc(name)}</h4>
    <p>Stran se ni naložila v celoti — najpogosteje zato, ker je predogled odprt brez omrežja
    ali iz starega predpomnilnika. Osveži s Ctrl+Shift+R, odpri <b>standalone/Roksal-demo.html</b>
    (deluje brez strežnika) ali zaženi <code>node server.js</code>.</p>
    <button class="btn btn-primary" onclick="location.reload()">Poskusi znova</button></div></div>`;
  if (view) view.innerHTML = html;
  else {
    const root = document.getElementById('root');
    if (root) root.innerHTML = html;
  }
}

async function boot() {
  if (!S.token) return renderLogin();
  if (!S.user) {
    // v3.4: če je seja shranjena in tečeva prek http(s), najprej preverimo strežnik;
    // brez njega NE preklopimo tiho na demo podatke (to je bila past na terenu).
    // (vgrajena demo seja prek »Vstopi brez strežnika« je izjema — tam strežnika ni po definiciji)
    const demoSession = store.get('roksal_demo') === '1';
    if (!demoSession && /^https?:/.test(location.protocol)) {
      const alive = await fetch('/api/health', { cache: 'no-store' }).then((r) => r.ok).catch(() => false);
      if (!alive) { S.liveServer = true; renderOfflineBoot(); return; }
      S.liveServer = true;
    }
    S.user = await api('/auth/me');
  }
  buildShell();
  // nastavitve so potrebne pri prvem izrisu (številčenje, prag, proračun ur) —
  // zato jih počakamo, ne le sprožimo; drugače stran izriše privzete vrednosti
  if (typeof loadSettingsClient === 'function') { try { await loadSettingsClient(); } catch (e) {} }
  // profili (širine, palice, cene) so v bazi — risba jih mora imeti, preden se
  // prvič izriše, sicer bi kazala privzete vrednosti iz kode
  if (typeof loadProfiles === 'function') { try { await loadProfiles(); } catch (e) {} }
  loadResource('clients').catch(() => {});
  loadResource('projects').catch(() => {});
  if (!location.hash || location.hash === '#/login') {
    location.hash = (S.user && S.user.role === 'monter') ? '#/dan' : '#/dashboard';
  }
  await route();
  // v3.4: kar je od prejšnje seje ostalo v telefonu, gre takoj naprej
  updateOutboxUI();
  flushOutbox();
}

async function route() {
  const key = currentRoute();
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === key));
  // drobtinica se nastavi tudi na zaklenjeni strani, da uporabnik ve, kam je kliknil
  const crumbEl = document.getElementById('crumb');
  if (crumbEl && CRUMBS[key]) crumbEl.textContent = CRUMBS[key];
  if (!routeAllowed(key)) { renderNoAccess(key); return; }
  document.getElementById('sidebar')?.classList.remove('open');
  const view = document.getElementById('view');
  view.innerHTML = '';
  window.scrollTo({ top: 0 });
  try {
    await ROUTE_VIEWS[key]();
  } catch (e) {
    view.innerHTML = `<div class="card"><div class="empty"><div class="ico-wrap">${icon('alert', 24)}</div>
      <h4>Podatkov ni bilo mogoče naložiti</h4><p>${esc(e.message)}</p>
      <button class="btn btn-primary" onclick="location.reload()">Poskusi znova</button></div></div>`;
  }
}

window.addEventListener('hashchange', () => { if (S.user) route(); });

// ── skeleta ──────────────────────────────────────────────────────────────────
function skeletonPage() {
  return `
    <div class="page-head"><div><div class="skeleton" style="width:180px;height:26px"></div>
    <div class="skeleton" style="width:280px;height:14px;margin-top:9px"></div></div></div>
    <div class="card">
      <div class="toolbar"><div class="skeleton" style="width:250px;height:34px"></div>
      <div class="skeleton" style="width:150px;height:30px;border-radius:999px"></div></div>
      ${Array.from({ length: 6 }).map(() => `
        <div class="sk-row">
          <div class="skeleton" style="width:34px;height:34px;border-radius:9px"></div>
          <div style="flex:1"><div class="skeleton" style="width:38%;height:12px"></div>
          <div class="skeleton" style="width:24%;height:10px;margin-top:7px"></div></div>
          <div class="skeleton" style="width:76px;height:22px;border-radius:999px"></div>
          <div class="skeleton" style="width:60px;height:14px"></div>
        </div>`).join('')}
    </div>`;
}
function skeletonDashboard() {
  return `
    <div class="page-head"><div><div class="skeleton" style="width:220px;height:28px"></div>
    <div class="skeleton" style="width:320px;height:14px;margin-top:9px"></div></div></div>
    <div class="stat-grid">${Array.from({ length: 4 }).map(() => `
      <div class="card" style="padding:16px"><div class="skeleton" style="width:34px;height:34px;border-radius:10px"></div>
      <div class="skeleton" style="width:60%;height:10px;margin-top:16px"></div>
      <div class="skeleton" style="width:45%;height:24px;margin-top:9px"></div>
      <div class="skeleton" style="width:70%;height:10px;margin-top:9px"></div></div>`).join('')}</div>
    <div class="dash-grid"><div class="card" style="padding:18px">
      ${Array.from({ length: 5 }).map(() => `<div class="sk-row" style="padding:12px 0;border:0">
      <div class="skeleton" style="width:44px;height:44px;border-radius:10px"></div>
      <div style="flex:1"><div class="skeleton" style="width:50%;height:12px"></div>
      <div class="skeleton" style="width:30%;height:10px;margin-top:6px"></div></div></div>`).join('')}
    </div><div class="card" style="padding:18px"><div class="skeleton" style="width:100%;height:220px"></div></div></div>`;
}

// ── nadzorna plošča ──────────────────────────────────────────────────────────
function renderMonterDashboard(d) {
  const view = document.getElementById('view');
  const st = d.stats || {};
  const terms = d.upcoming || [];
  const hour = new Date().getHours();
  const greet = hour < 11 ? 'Dobro jutro' : hour < 18 ? 'Dober dan' : 'Dober večer';
  view.innerHTML = `
    <div class="page-head">
      <div><h2>${greet}, ${esc((S.user.name || '').split(' ')[0])}.</h2>
      <p>Vaši termini, ura in material — brez cen in marž, tako kot mora biti na terenu — ${new Date().toLocaleDateString('sl-SI', { weekday: 'long', day: 'numeric', month: 'long' })}</p></div>
      <div class="actions"><a class="btn btn-ghost" href="#/planer">${icon('calendar', 16)} Planer</a>
        <a class="btn btn-ghost" href="#/schedule">${icon('truck', 16)} Moji termini</a>
        <a class="btn btn-primary" href="#/capture">${icon('camera', 16)} Nov zajem s terena</a></div>
    </div>
    <div class="stat-grid">
      <div class="stat tone-amber"><div class="ico">${icon('calendar', 17)}</div>
        <div class="label">Moji termini</div><div class="value">${st.mojiTermini || 0}</div>
        <div class="meta">${icon('sun', 12)} prihajajoči</div></div>
      <div class="stat tone-blue"><div class="ico">${icon('truck', 17)}</div>
        <div class="label">Ta teden</div><div class="value">${st.taTeden || 0}</div>
        <div class="meta">na koledarju</div></div>
      <div class="stat tone-green"><div class="ico">${icon('clock', 17)}</div>
        <div class="label">Štoparica</div><div class="value">${st.tece || 0}</div>
        <div class="meta">${st.tece ? 'merjenje poteka' : 'nič ne teče'}</div></div>
      <div class="stat"><div class="ico">${icon('check', 17)}</div>
        <div class="label">Opravljeni</div><div class="value">${st.opravljeni || 0}</div>
        <div class="meta">skupno</div></div>
    </div>
    <div class="card" style="border-left:3px solid var(--amber)">
      <div class="card-head"><div><h3>Prišel si s terena? Naredi zajem.</h3>
        <p class="sub">Slikaj površino, vpiši dve meri in dobiš plan, material, vijake in korake montaže — brez ročnih skic.</p></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <a class="btn btn-primary btn-sm" href="#/capture">${icon('camera', 15)} Začni zajem</a>
          <a class="btn btn-ghost btn-sm" href="#/sketch">${icon('pen', 15)} Nariši skico</a>
        </div></div>
      <div class="cap-quick" style="margin-top:2px">
        <span class="cap-chip">${icon('ruler', 13)} mere z metra</span>
        <span class="cap-chip">${icon('box', 13)} koliko materiala</span>
        <span class="cap-chip">${icon('wrench', 13)} kateri vijaki in na koliko</span>
        <span class="cap-chip">${icon('clipboard', 13)} koraki montaže</span>
        <span class="cap-chip">${icon('pen', 13)} skica na praznem listu</span>
      </div>
    </div>
    <div class="card"><div class="card-head"><div><h3>Kje sem v prihodnjih dneh</h3>
      <p class="sub">Klik na termin odpre koledar; uro zaženeš s štoparico na kartici.</p></div></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Datum</th><th>Termin</th><th>Stranka</th><th>Naslov</th><th>Ekipa</th><th>Status</th></tr></thead><tbody>
      ${terms.length ? terms.map((t) => `<tr><td><b>${fmtDate(t.date)}</b><div class="sub">${esc(t.time || '')}</div></td>
        <td>${esc(t.title)}</td><td>${esc(t.client_name || '—')}</td>
        <td>${esc(t.project_address || '')}<div class="sub">${esc(t.client_phone || '')}</div></td>
        <td>${esc(t.crew || '')}</td><td>${badge(STATUS.schedule, t.status)}</td></tr>`).join('')
        : '<tr><td colspan="6"><div class="empty" style="padding:22px"><p class="sub">Ta teden nimate terminov.</p></div></td></tr>'}
      </tbody></table></div></div>
    <div class="card" style="margin-top:14px"><div class="card-head"><div><h3>Material, ki ga zmanjkuje</h3>
      <p class="sub">Povejte v pisarno, da naročijo — v skladišču lahko zalogo tudi sami popravite.</p></div></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Material</th><th>Kategorija</th><th class="num">Zaloga</th><th class="num">Minimum</th></tr></thead><tbody>
      ${(d.lowStock || []).length ? d.lowStock.map((m) => `<tr><td>${esc(m.name)}<div class="sub">${esc(m.sku || '')}</div></td>
        <td>${esc(m.category || '')}</td><td class="num" style="color:#b91c1c;font-weight:650">${m.stock} ${esc(m.unit)}</td>
        <td class="num">${m.min_stock}</td></tr>`).join('')
        : '<tr><td colspan="4"><div class="empty" style="padding:18px"><p class="sub">Zaloge so nad minimumom.</p></div></td></tr>'}
      </tbody></table></div></div>`;
}

async function renderDashboard() {
  const view = document.getElementById('view');
  view.innerHTML = skeletonDashboard();
  const d = await loadDashboard(true);
  if (d.role === 'monter' || (S.user && S.user.role === 'monter')) return renderMonterDashboard(d);
  // v3.12: dnevni povzetek (kaj danes čaka pisarno)
  let digest = null;
  try { digest = await api('/digest'); } catch (e) { digest = null; }
  const st = d.stats;
  const hour = new Date().getHours();
  const greet = hour < 11 ? 'Dobro jutro' : hour < 18 ? 'Dober dan' : 'Dober večer';
  const maxPipe = Math.max(1, ...d.pipeline.map((p) => p.c));
  const pipeColors = { povprasevanje: '#6d28d9', ponudba: '#1d4ed8', narocilo: '#b45309', dobava: '#92400e', zakljuceno: '#157f3d' };

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h2>${greet}, ${esc(S.user.name.split(' ')[0])}.</h2>
        <p>Tukaj je pregled prodaje in naročil — ${new Date().toLocaleDateString('sl-SI', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      </div>
      <div class="actions">
        <button class="btn btn-ghost" id="dash-measure">${icon('ruler', 16)} Izmera iz fotografije</button>
        <button class="btn btn-ghost" id="dash-new-client">${icon('users', 16)} Nov kupec</button>
        <button class="btn btn-primary" id="dash-new-project">${icon('plus', 16)} Novo povpraševanje</button>
      </div>
    </div>

    <section class="dashboard-priorities" aria-label="Pisarniški dnevni pregled">
      ${digest ? digestCard(digest) : `<div class="card"><div class="card-body"><b>Dnevnega povzetka ni bilo mogoče naložiti.</b><p class="muted">Opravila v povzetku niso preverjena. Preostali podatki spodaj so iz nadzorne plošče.</p><button class="btn btn-ghost btn-sm" id="dash-retry-digest" type="button">Poskusi znova</button></div></div>`}
    </section>
    <div class="stat-grid">
      <div class="stat tone-amber">
        <div class="ico">${icon('folder', 17)}</div>
        <div class="label">Aktivna naročila</div>
        <div class="value">${st.aktivniProjekti}</div>
        <div class="meta">${icon('sun', 12)} ${st.novePojave} novih povpraševanj</div>
      </div>
      <div class="stat tone-blue">
        <div class="ico">${icon('file', 17)}</div>
        <div class="label">Odprte ponudbe</div>
        <div class="value">${st.odprtePonudbe}</div>
        <div class="meta">${icon('euro', 12)} ${money(st.vrednostPonudb)} skupaj</div>
      </div>
      <div class="stat tone-green">
        <div class="ico">${icon('trend', 17)}</div>
        <div class="label">Prihodki ta mesec</div>
        <div class="value">${money(st.prihodkiMesec)}</div>
        <div class="meta">${icon('check', 12)} ${st.narocila || 0} naročil v izvedbi · ${st.skupajStrank} kupcev</div>
      </div>
      <div class="stat tone-red">
        <div class="ico">${icon('receipt', 17)}</div>
        <div class="label">Zapadli računi</div>
        <div class="value">${st.zapadliRacuni}</div>
        <div class="meta"><span class="low">${money(st.zapadliZnesek)}</span> za izterjavo</div>
      </div>
    </div>

    <div class="dash-grid">
      <div class="stack">
        <div class="card">
          <div class="card-head">
            <div><h3>Dobave in montaže</h3><p class="sub">Naslednji termini</p></div>
            <div class="right"><a href="#/schedule" class="btn btn-ghost btn-sm">Vsi termini ${icon('arrow', 13)}</a></div>
          </div>
          ${d.upcoming.length ? `<div class="tl">${d.upcoming.map((s) => {
            const dm = dayMonth(s.date);
            return `<div class="tl-item">
              <div class="tl-date"><b>${dm.d}</b><span>${dm.m}</span></div>
              <div class="tl-body">
                <div class="t">${esc(s.title)}</div>
                <div class="m">${icon('clock', 12)} ${esc(s.time)} ${s.crew ? `· ${esc(s.crew)}` : ''}</div>
                <div class="m">${esc(s.project_title || '')}</div>
              </div>
              <div>${badge(STATUS.schedule, s.status)}</div>
            </div>`;
          }).join('')}</div>` : emptyState('calendar', 'Ni planiranih terminov', 'Dodajte montažo ali ogled v koledar.', 'Nov termin', 'dash-add-term')}
        </div>

        <div class="card">
          <div class="card-head">
            <div><h3>Zadnja naročila</h3><p class="sub">Sveže dodana in posodobljena</p></div>
            <div class="right"><a href="#/projects" class="btn btn-ghost btn-sm">Vsa naročila ${icon('arrow', 13)}</a></div>
          </div>
          <div class="card-body tight">
            ${d.recentProjects.map((p) => `
              <div class="mini-row">
                <div class="thumb">${icon('railing', 15)}</div>
                <div style="min-width:0;flex:1">
                  <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.title)}</div>
                  <div class="muted" style="font-size:12px">${esc(p.client_name || 'Brez kupca')} · ${esc(p.address || '')}</div>
                </div>
                <div class="meta">${badge(STATUS.project, p.status)}<b style="margin-top:4px">${money(p.budget)}</b></div>
              </div>`).join('')}
          </div>
        </div>
      </div>

      <div class="stack">

        <div class="card">
          <div class="card-head"><div><h3>Prodajni lijak</h3><p class="sub">Naročila po statusu</p></div></div>
          <div class="card-body">
            <div class="pipe">
              ${d.pipeline.map((p) => {
                const label = STATUS.project[p.status]?.label || p.status;
                return `<div class="pipe-row">
                  <div class="lbl"><span>${esc(label)}</span><b>${p.c}</b></div>
                  <div class="bar"><span style="width:${(p.c / maxPipe) * 100}%;background:${pipeColors[p.status] || '#b45309'}"></span></div>
                </div>`;
              }).join('')}
            </div>
            <div class="divider"></div>
            <div class="demo-row"><b>Skupna vrednost naročil</b><span>${money(st.skupnaVrednost)}</span></div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div><h3>Nizka zaloga</h3><p class="sub">${st.nizkaZaloga} materialov pod minimum</p></div>
            <div class="right"><a href="#/materials" class="btn btn-ghost btn-sm">${icon('box', 13)}</a></div>
          </div>
          <div class="card-body tight">
            ${d.lowStock.length ? d.lowStock.map((m) => `
              <div class="mini-row">
                <div class="thumb">${icon('layers', 15)}</div>
                <div style="min-width:0;flex:1">
                  <div style="font-weight:600;font-size:12.5px">${esc(m.name)}</div>
                  <div class="muted" style="font-size:11.5px">${esc(m.sku)}</div>
                </div>
                <div class="meta"><b class="${m.stock <= 0 ? 'low' : ''}">${num(m.stock)} ${esc(m.unit)}</b><small>min ${num(m.min_stock)}</small></div>
              </div>`).join('') : `<div style="padding:18px;text-align:center;color:var(--muted);font-size:13px">Vse zaloge so nad minimumom ✓</div>`}
          </div>
        </div>

        ${typeof fieldInboxCard === 'function' ? fieldInboxCard(d.fieldMessages || []) : ''}

        <div class="card">
          <div class="card-head"><div><h3>Aktivnost</h3><p class="sub">Spremembe v delovnem prostoru</p></div></div>
          <div class="feed">
            ${d.activity.map((a) => `
              <div class="feed-item"><div class="feed-dot"></div>
                <div><div class="txt"><b>${esc(a.user_name || 'Sistem')}</b> ${esc(a.text)}</div>
                <div class="time">${relTime(a.created_at)}</div></div>
              </div>`).join('') || `<div style="padding:20px;text-align:center;color:var(--muted);font-size:13px">Ni aktivnosti.</div>`}
          </div>
        </div>
      </div>
    </div>`;

  document.getElementById('dash-measure').addEventListener('click', () => {
    if (typeof openMeasureEditor === 'function' && typeof buildDrawingSvg === 'function') openMeasureEditor();
    else location.hash = '#/measure';
  });
  document.getElementById('dash-new-project').addEventListener('click', () => openForm(PROJECT_CFG));
  document.getElementById('dash-new-client').addEventListener('click', () => openForm(CLIENT_CFG));
  document.getElementById('dash-add-term')?.addEventListener('click', () => openForm(SCHEDULE_CFG));
  document.getElementById('dg-send')?.addEventListener('click', () => openDigestSend());
  document.getElementById('dash-retry-digest')?.addEventListener('click', () => renderDashboard());
  if (typeof bindFieldInbox === 'function') bindFieldInbox(document.getElementById('view'));
}

function emptyState(ic, title, text, btn, id = '') {
  return `<div class="empty">
    <div class="ico-wrap">${icon(ic, 24)}</div>
    <h4>${esc(title)}</h4><p>${esc(text)}</p>
    ${btn ? `<button class="btn btn-primary" ${id ? `id="${id}"` : 'data-empty-add'}>${icon('plus', 15)} ${esc(btn)}</button>` : ''}
  </div>`;
}

// ── konfiguracije ────────────────────────────────────────────────────────────
// v3.41: predpona in širina številke sta nastavljivi (Nastavitve → Številčenje).
// Brez nastavitev ostane staro vedenje: PON-2026-017.
// v3.42: štejejo le številke v pravi obliki (PON-2026-045). Prej je vsaka številka,
// ki se je končala s cifro (tudi »TEST-PON-88425b023586« iz testov), dvignila števec
// v nedogled — zato je nova ponudba dobila PON-2026-23587. Predpona se pri tem ne
// upošteva, da zamenjava predpone ne začne številčenja znova.
function nextNumber(endpoint, prefix) {
  const year = new Date().getFullYear();
  const st = S.settings || {};
  const isInv = endpoint === 'invoices';
  const pre = (isInv ? st['numbering.invoice_prefix'] : st['numbering.quote_prefix']) || prefix;
  const pad = Math.max(1, Math.min(6, Number(st['numbering.pad']) || 3));
  const yearly = String(st['numbering.yearly'] == null ? '1' : st['numbering.yearly']) !== '0';
  const nums = (S.data[endpoint] || [])
    .map((r) => String(r.number || '').trim().match(/^[^\s-]+-(\d{4})-(\d+)$/))
    .filter(Boolean)
    .filter((m) => !yearly || Number(m[1]) === year)
    .map((m) => Number(m[2]));
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  return `${pre}-${year}-${String(next).padStart(pad, '0')}`;
}

const clientOptions = () => (S.data.clients || []).map((c) => ({ value: c.id, label: c.name }));
const projectOptions = () => (S.data.projects || []).map((p) => ({ value: p.id, label: p.title }));

const KINDS = [
  { value: 'terasa', label: 'Terasa' },
  { value: 'ograja', label: 'Ograja' },
  { value: 'fasada', label: 'Fasada' },
  { value: 'pregradna', label: 'Pregradna stena' },
  { value: 'napusc', label: 'Napušč / strop' },
];
const kindLabel = (k) => (KINDS.find((x) => x.value === k) || {}).label || '—';

const PROJECT_CFG = {
  endpoint: 'projects', label: 'naročilo', singular: 'Naročilo', icon: 'folder',
  title: 'Naročila', subtitle: 'Od povpraševanja do dobave in montaže.',
  filters: [{ value: '', label: 'Vsi' }, ...optList(STATUS.project)],
  filterKey: 'status', statusMap: STATUS.project,
  searchFields: ['title', 'client_name', 'address', 'description', 'kind'],
  empty: { icon: 'folder', title: 'Še ni naročil', text: 'Dodajte prvo povpraševanje in spremljajte ga do dobave.', btn: 'Novo povpraševanje' },
  fields: [
    { name: 'title', label: 'Naziv naročila', type: 'text', required: true, span: 'full', placeholder: 'npr. Terasa 34 m² – Zupan' },
    { name: 'client_id', label: 'Kupec', type: 'select', options: clientOptions, emptyLabel: '— brez kupca —' },
    { name: 'kind', label: 'Vrsta izdelka', type: 'select', options: () => KINDS, default: 'terasa' },
    { name: 'status', label: 'Status', type: 'select', options: () => optList(STATUS.project), default: 'povprasevanje' },
    { name: 'address', label: 'Naslov izvedbe', type: 'text', span: 'full', placeholder: 'Ulica, kraj' },
    { name: 'start_date', label: 'Začetek', type: 'date' },
    { name: 'end_date', label: 'Zaključek', type: 'date' },
    { name: 'budget', label: 'Vrednost (€)', type: 'number', step: '0.01', default: 0 },
    { name: 'description', label: 'Opis del', type: 'textarea', span: 'full', placeholder: 'Vrsta ograje, barva, dolžina, posebnosti …' },
  ],
  columns: [
    { label: 'Naročilo', render: (r) => `<div class="strong">${esc(r.title)}</div><div class="sub">${esc(kindLabel(r.kind))} · ${esc(r.address || '—')}</div>` },
    { label: 'Kupec', render: (r) => r.client_name ? `<div style="display:flex;align-items:center;gap:8px">${avatar(r.client_name)}<span>${esc(r.client_name)}</span></div>` : '<span class="muted">—</span>' },
    { label: 'Status', render: (r) => badge(STATUS.project, r.status) },
    { label: 'Termin', render: (r) => `<span class="num">${fmtDateShort(r.start_date)}${r.end_date ? ' – ' + fmtDateShort(r.end_date) : ''}</span>` },
    { label: 'Vrednost', cls: 'num', render: (r) => `<div class="strong">${money(r.budget)}</div>` },
  ],
};

const CLIENT_CFG = {
  endpoint: 'clients', label: 'kupca', singular: 'Kupec', icon: 'users',
  title: 'Kupci', subtitle: 'Fizične osebe in podjetja — kontakti, naslovi in zgodovina naročil.',
  searchFields: ['name', 'email', 'phone', 'city', 'address', 'notes'],
  fields: [
    { name: 'name', label: 'Ime in priimek / naziv podjetja', type: 'text', required: true, span: 'full', placeholder: 'npr. Marko Zupan ali Podjetje d.o.o.' },
    { name: 'type', label: 'Tip kupca', type: 'select', options: () => [{ value: 'fizicna', label: 'Fizična oseba' }, { value: 'podjetje', label: 'Podjetje (B2B)' }, { value: 'izvajalec', label: 'Izvajalec / partner' }], default: 'fizicna' },
    { name: 'tax_no', label: 'Davčna številka', type: 'text', placeholder: 'SI12345678' },
    { name: 'email', label: 'E-pošta', type: 'email', placeholder: 'ime@primer.si' },
    { name: 'phone', label: 'Telefon', type: 'tel', placeholder: '041 555 210' },
    { name: 'address', label: 'Naslov', type: 'text', span: 'full' },
    { name: 'city', label: 'Kraj', type: 'text' },
    { name: 'notes', label: 'Opombe', type: 'textarea', span: 'full', placeholder: 'Posebnosti, želje, dostop …' },
  ],
};

const QUOTE_CFG = {
  endpoint: 'quotes', label: 'ponudbo', singular: 'Ponudba', icon: 'file',
  title: 'Ponudbe', subtitle: 'Ponudbe v m² / m z izračunom, veljavnostjo in statusom.',
  filters: [{ value: '', label: 'Vse' }, ...optList(STATUS.quote)],
  visible: (rows) => quoteLatest(rows),
  preload: ['drawings'],
  filterKey: 'status', statusMap: STATUS.quote,
  searchFields: ['number', 'client_name', 'project_title'],
  empty: { icon: 'file', title: 'Še ni ponudb', text: 'Ustvarite prvo ponudbo z vrsticami in samodejnim izračunom.', btn: 'Nova ponudba' },
  afterDraw: (body) => {
    body.querySelectorAll('[data-q-remind]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      quoteSendReminder(Number(b.dataset.qRemind));
    }));
  },
  fields: [
    { name: 'number', label: 'Številka ponudbe', type: 'text', required: true, placeholder: 'PON-2026-017', default: () => nextNumber('quotes', 'PON') },
    { name: 'status', label: 'Status', type: 'select', options: () => optList(STATUS.quote), default: 'osnutek' },
    { name: 'project_id', label: 'Projekt', type: 'select', options: projectOptions, emptyLabel: '— brez projekta —' },
    { name: 'client_id', label: 'Kupec', type: 'select', options: clientOptions, emptyLabel: '— brez kupca —' },
    { name: 'valid_until', label: 'Veljavna do', type: 'date' },
    { name: 'variant', label: 'Različica — kaj je drugače', type: 'text', placeholder: 'npr. Teak deska, alu zaključki' },
    { name: 'drawing_id', label: 'Delavniška risba (3D predogled)', type: 'select', options: drawingOptions, emptyLabel: '— brez risbe —' },
    { name: 'items', label: 'Postavke', type: 'items', span: 'full' },
    { name: 'notes', label: 'Opombe / pogoji', type: 'textarea', span: 'full' },
  ],
  columns: [
    { label: 'Ponudba', render: (r) => {
      const sibs = quoteSiblings(r);
      const multi = sibs.length > 1;
      return `<div class="strong nowrap" style="display:flex;align-items:center;gap:6px">${esc(r.group_no || r.number)}${multi || (r.rev && r.rev !== 'A') ? revChip(r.rev) : ''}</div>
        <div class="sub">${esc(projectTitle(r.project_id))}${multi ? ` · ${sibs.length} različice · ${esc(r.variant || 'osnovna')}` : (r.variant ? ` · ${esc(r.variant)}` : '')}</div>`;
    } },
    // v3.11: ponudba brez odgovora — koliko dni in ali je čas za opomnik
    { label: 'Odgovor', render: (r) => {
      if (r.status !== 'poslano') return '<span class="muted">—</span>';
      const days = quoteOpenDays(r);
      const late = quoteNeedsReminder(r);
      const rem = Number(r.reminder_count || 0);
      return `<div class="strong ${late ? 'cl-remind' : ''}" style="white-space:nowrap">${days} ${days === 1 ? 'dan' : days === 2 ? 'dneva' : 'dni'}</div>
        <div class="sub">${rem ? `${rem}× opomnik · ${esc(fmtDate(r.reminded_at))}` : (late ? 'brez opomnika' : 'čaka odgovor')}</div>
        ${late && can('quotes', 'update') ? `<button class="btn btn-ghost btn-sm" data-q-remind="${r.id}" style="margin-top:4px">${icon('mail', 13)} Pošlji opomnik</button>` : ''}`;
    } },
    { label: 'Kupec', render: (r) => clientName(r.client_id) !== '—' ? `<div style="display:flex;align-items:center;gap:8px">${avatar(clientName(r.client_id))}<span>${esc(clientName(r.client_id))}</span></div>` : '<span class="muted">—</span>' },
    { label: 'Status', render: (r) => badge(STATUS.quote, r.status) },
    { label: 'Postavk', cls: 'num', render: (r) => { const n = (r.items || []).filter((i) => !i.section).length; const ns = (r.items || []).filter((i) => i.section).length;
      return `<span class="muted">${n}${ns ? `<div class="sub">${ns} ${slPlural(ns, 'razdelek', 'razdelka', 'razdelki', 'razdelkov')}</div>` : ''}</span>`; } },
    { label: 'Veljavna do', cls: 'num', render: (r) => fmtDate(r.valid_until) },
    { label: 'Potrditev', cls: 'num', render: (r) => r.accepted_at
      ? `<span style="color:var(--green);font-weight:650;display:inline-flex;align-items:center;gap:4px">${icon('check', 12)} ${fmtDateShort(r.accepted_at)}</span>
         <div class="sub">${esc((r.accepted_by || '').slice(0, 22))}</div>`
      : r.status === 'sprejeto' ? '<span class="muted" title="potrjeno brez spletne sledi">po dogovoru</span>'
      : (r.viewed_at ? '<span class="muted">odprta</span>' : '<span class="muted">—</span>') },
    { label: 'Znesek', cls: 'num', render: (r) => {
      const below = typeof minOrderBelow === 'function' && minOrderBelow(r.total);
      return `<div class="strong">${money2(r.total)}</div>${below ? `<div class="sub" style="color:#b45309">pod pragom ${money2(minOrderEur())}</div>` : ''}`;
    } },
  ],
};

const SCHEDULE_CFG = {
  endpoint: 'schedule', label: 'termin', singular: 'Termin', icon: 'truck',
  title: 'Dobave in montaže', subtitle: 'Dobave materiala, montaže in ogledi pri kupcih — tedenski pregled je v Planerju.',
  filters: [{ value: '', label: 'Vsi' }, ...optList(STATUS.schedule)],
  filterKey: 'status', statusMap: STATUS.schedule,
  preload: ['time_entries'],
  searchFields: ['title', 'crew', 'project_title', 'notes', 'date'],
  empty: { icon: 'calendar', title: 'Ni terminov', text: 'Načrtujte dobavo, montažo ali ogled pri kupcu.', btn: 'Nov termin' },
  fields: [
    { name: 'title', label: 'Naziv termina', type: 'text', required: true, span: 'full', placeholder: 'npr. Montaža terase – dan 1' },
    { name: 'project_id', label: 'Naročilo', type: 'select', options: projectOptions, emptyLabel: '— brez naročila —' },
    { name: 'type', label: 'Vrsta', type: 'select', options: () => [{ value: 'dobava', label: 'Dobava materiala' }, { value: 'montaza', label: 'Montaža' }, { value: 'ogled', label: 'Ogled / izmere' }], default: 'montaza' },
    { name: 'date', label: 'Datum', type: 'date', required: true, default: () => new Date().toISOString().slice(0, 10) },
    { name: 'time', label: 'Ura', type: 'time', default: '08:00' },
    { name: 'status', label: 'Status', type: 'select', options: () => optList(STATUS.schedule), default: 'planirano' },
    { name: 'crew', label: 'Ekipa', type: 'text', span: 'full', placeholder: 'Janez Novak, Rok Sal' },
    { name: 'notes', label: 'Opombe', type: 'textarea', span: 'full' },
  ],
  columns: [
    { label: 'Datum', render: (r) => `<div class="strong">${fmtDate(r.date)}</div>
        <div class="sub">${esc(r.time || '')}${r.notified_at ? ` · <span style="color:#15703a;font-weight:650" title="Stranka obveščena ${esc(String(r.notified_at).slice(0, 16))}">${icon('bell', 11)} ${esc(String(r.notified_at).slice(11, 16))}</span>` : ''}</div>` },
    { label: 'Termin', render: (r) => `<div class="strong">${esc(r.title)}</div><div class="sub">${esc(r.project_title || '')}</div>` },
    { label: 'Vrsta', render: (r) => `<span class="badge b-gray">${{ dobava: 'Dobava', montaza: 'Montaža', ogled: 'Ogled' }[r.type] || '—'}</span>` },
    { label: 'Ekipa', render: (r) => r.crew ? `<div style="display:flex;align-items:center;gap:8px">${avatar(r.crew.split(',')[0].trim())}<span>${esc(r.crew)}</span></div>` : '<span class="muted">—</span>' },
    { label: 'Čas', cls: 'num', render: (r) => {
      const st = typeof marginTimeInfo === 'function' ? marginTimeInfo(r) : { minutes: 0, running: false };
      if (!st.minutes && !st.running) return '<span class="muted">—</span>';
      const h = (st.minutes / 60).toFixed(1).replace('.', ',');
      return `<div class="strong">${h} h</div>${st.running ? '<div class="sub" style="color:#b45309;font-weight:650">● teče</div>' : ''}`;
    } },
    { label: 'Status', render: (r) => badge(STATUS.schedule, r.status) },
  ],
};

const MATERIAL_CFG = {
  endpoint: 'materials', label: 'material', singular: 'Material', icon: 'box',
  title: 'Skladišče', subtitle: 'Zaloga WoodCore desk, profilov, podkonstrukcije in pribora.',
  filters: [{ value: '', label: 'Vsi' }],
  filterKey: 'category',
  searchFields: ['name', 'sku', 'category'],
  empty: { icon: 'box', title: 'Ni materialov', text: 'Dodajte materiale in spremljajte zalogo.', btn: 'Nov material' },
  fields: [
    { name: 'name', label: 'Naziv materiala', type: 'text', required: true, span: 'full', placeholder: 'WoodCore deska za teraso 140×25 – hrast' },
    { name: 'sku', label: 'Koda (SKU)', type: 'text', placeholder: 'WC-TER-140-H' },
    { name: 'category', label: 'Kategorija', type: 'select', options: () => ['Deske', 'Profili', 'Podkonstrukcija', 'Pribor', 'Drugo'].map((c) => ({ value: c, label: c })), default: 'Deske' },
    { name: 'stock', label: 'Zaloga', type: 'number', step: '0.01', default: 0 },
    { name: 'unit', label: 'Enota', type: 'select', options: () => ['m²', 'm', 'kos', 'paket', 'komplet', 'kg'].map((u) => ({ value: u, label: u })), default: 'm²' },
    { name: 'price', label: 'Cena (€ / enoto)', type: 'number', step: '0.01', default: 0, hideFor: ['monter'] },
    { name: 'min_stock', label: 'Minimalna zaloga', type: 'number', step: '0.01', default: 0 },
  ],
  columns: [
    { label: 'Material', render: (r) => `<div class="strong">${esc(r.name)}</div><div class="sub">${esc(r.sku || '')}</div>` },
    { label: 'Kategorija', render: (r) => `<span class="badge b-gray">${esc(r.category)}</span>` },
    { label: 'Zaloga', cls: 'num', render: (r) => stockCell(r) },
    { label: 'Min.', cls: 'num', render: (r) => `<span class="muted">${num(r.min_stock)} ${esc(r.unit)}</span>` },
    { label: 'Cena', cls: 'num', hideFor: ['monter'], render: (r) => money2(r.price) },
  ],
};

const INVOICE_CFG = {
  endpoint: 'invoices', label: 'račun', singular: 'Račun', icon: 'receipt',
  title: 'Računi', subtitle: 'Izdani računi, plačila in zapadlosti.',
  filters: [{ value: '', label: 'Vsi' }, ...optList(STATUS.invoice)],
  filterKey: 'status', statusMap: STATUS.invoice,
  searchFields: ['number', 'client_name', 'project_title'],
  empty: { icon: 'receipt', title: 'Ni računov', text: 'Izdajte prvi račun za zaključen projekt.', btn: 'Nov račun' },
  fields: [
    { name: 'number', label: 'Številka računa', type: 'text', required: true, placeholder: 'RAČ-2026-034', default: () => nextNumber('invoices', 'RAČ') },
    { name: 'status', label: 'Status', type: 'select', options: () => optList(STATUS.invoice), default: 'izdan' },
    { name: 'project_id', label: 'Projekt', type: 'select', options: projectOptions, emptyLabel: '— brez projekta —' },
    { name: 'client_id', label: 'Kupec', type: 'select', options: clientOptions, emptyLabel: '— brez kupca —' },
    { name: 'kind', label: 'Vrsta', type: 'select', options: [{ value: 'racun', label: 'Račun' }, { value: 'avans', label: 'Avansni račun' }], default: 'racun' },
    { name: 'amount', label: 'Znesek (€) — izračunan iz postavk', type: 'number', step: '0.01', default: 0 },
    { name: 'discount_pct', label: 'Popust (%)', type: 'number', step: '0.1', default: 0 },
    { name: 'issued_date', label: 'Datum izdaje', type: 'date', default: () => new Date().toISOString().slice(0, 10) },
    { name: 'due_date', label: 'Rok plačila', type: 'date' },
    { name: 'note', label: 'Opomba', type: 'text' },
  ],
  columns: [
    { label: 'Račun', render: (r) => `<div class="strong">${esc(r.number)}${r.kind === 'avans' ? ' <span class="b-amber" style="font-size:10px;padding:1px 6px;border-radius:6px;vertical-align:2px">avans</span>' : ''}</div><div class="sub">${esc(projectTitle(r.project_id))}${Number(r.discount_pct) > 0 ? ` · popust ${String(Number(r.discount_pct)).replace('.', ',')} %` : ''}</div>` },
    { label: 'Kupec', render: (r) => clientName(r.client_id) !== '—' ? `<div style="display:flex;align-items:center;gap:8px">${avatar(clientName(r.client_id))}<span>${esc(clientName(r.client_id))}</span></div>` : '<span class="muted">—</span>' },
    { label: 'Status', render: (r) => badge(STATUS.invoice, r.status) },
    { label: 'Izdan', cls: 'num', render: (r) => fmtDate(r.issued_date) },
    // v3.37: kdaj je račun zapadel in katera stopnja opomnika je na vrsti
    { label: 'Zapade', cls: 'num', render: (r) => {
      const d = typeof dunInfo === 'function' ? dunInfo(r) : { overdue: 0, next: 0, counts: Number(r.reminder_count || 0) };
      const late = d.overdue > 0;
      const rem = d.counts;
      return `<span class="${late ? 'low' : ''}">${fmtDate(r.due_date)}</span>
        ${late ? `<div class="sub cl-remind">${d.overdue} ${d.overdue === 1 ? 'dan' : d.overdue === 2 ? 'dneva' : 'dni'} zamude</div>` : ''}
        ${rem ? `<div class="sub">${rem}× opomnik${r.reminder_level ? ` · ${r.reminder_level}. stopnja` : ''}</div>` : ''}
        ${d.next && can('invoices', 'write') ? `<button class="btn btn-ghost btn-sm" data-inv-remind="${r.id}" style="margin-top:4px">${icon('mail', 13)} Opomnik</button>` : ''}`;
    } },
    { label: 'Znesek', cls: 'num', render: (r) => `<div class="strong">${money2(r.amount)}</div>${Number(r.advance_amount) > 0 ? `<div class="sub">z avansom ${money2(r.advance_amount)}</div>` : ''}` },
  ],
};

const ALL_CFG = { projects: PROJECT_CFG, clients: CLIENT_CFG, quotes: QUOTE_CFG, schedule: SCHEDULE_CFG, materials: MATERIAL_CFG, invoices: INVOICE_CFG };

function clientName(id) { return (S.data.clients || []).find((c) => c.id === Number(id))?.name || '—'; }
function projectTitle(id) { return (S.data.projects || []).find((p) => p.id === Number(id))?.title || 'Brez projekta'; }

// Ključ popravka ostane v istem brskalniku, dokler strežnik ne potrdi izida.
const stockInFlight = new Set();
function stockPendingKey(id) { return `roksal.pendingStock.${S.localMode ? 'demo' : 'live'}.${(S.user || {}).id || ''}.${id}`; }
function stockPending(id) {
  const text = store.get(stockPendingKey(id));
  if (!text) return null;
  try { const p = JSON.parse(text); return p && typeof p.request_key === 'string' && Number.isFinite(Number(p.delta)) ? p : { corrupted: true }; }
  catch (_) { return { corrupted: true }; }
}
function stockCell(m) {
  const low = m.stock <= m.min_stock;
  const writable = can('materials', 'write');
  const pending = writable && stockPending(m.id);
  const busy = stockInFlight.has(Number(m.id));
  const value = `<span class="${low ? 'low' : ''}" style="min-width:58px;text-align:right;display:flex;flex-direction:column">
      <b style="font-size:13px">${num(m.stock)} ${esc(m.unit)}</b>${low ? `<small style="font-size:10.5px;color:var(--red)">pod minimum</small>` : ''}</span>`;
  if (!writable) return value;
  if (pending) return `<div style="display:flex;align-items:center;gap:6px;justify-content:flex-end">${value}${pending.corrupted
    ? '<small>Preverite s skrbnikom</small>'
    : `<button class="btn btn-ghost btn-sm" data-stock-retry="${m.id}" ${busy ? 'disabled' : ''}>${busy ? 'Preverjam …' : 'Preveri popravek'}</button>`}</div>`;
  return `<div style="display:flex;align-items:center;gap:6px;justify-content:flex-end">
    <button class="btn btn-ghost btn-icon" style="width:32px;height:32px;border-radius:6px" data-stock="-1" data-id="${m.id}" title="Odvzemi 1" aria-label="Odvzemi 1 za ${esc(m.name)}" ${busy ? 'disabled' : ''}>–</button>
    ${value}
    <button class="btn btn-ghost btn-icon" style="width:32px;height:32px;border-radius:6px" data-stock="1" data-id="${m.id}" title="Dodaj 1" aria-label="Dodaj 1 za ${esc(m.name)}" ${busy ? 'disabled' : ''}>+</button>
  </div>`;
}

// Enak vir kartic se uporablja pri prvem izrisu in ponovnem prikazu po popravku zaloge.
function materialMobileCards(rows) {
  const role = (S.user || {}).role;
  return `<div class="material-mobile" aria-label="Materiali in zaloga">${rows.map((r) => `
    <article class="material-mobile-card" data-material-card="${r.id}">
      <div class="material-mobile-top"><div><h3>${esc(r.name)}</h3><div class="sub">${esc(r.sku || 'Brez kode')} · ${esc(r.category || 'Brez kategorije')}</div></div></div>
      <div class="material-mobile-stock"><span>Zaloga</span>${stockCell(r)}</div>
      <div class="material-mobile-meta"><span>Minimum: ${num(r.min_stock)} ${esc(r.unit)}</span>${role !== 'monter' ? `<span>Cena: ${money2(r.price)} / ${esc(r.unit)}</span>` : ''}</div>
      ${rowActions('materials', r) ? `<div class="material-mobile-actions">${rowActions('materials', r)}</div>` : ''}
    </article>`).join('')}</div>`;
}

// ── seznam (generična stran) ─────────────────────────────────────────────────
// ── akcije v vrstici tabele (en vir za oba izrisa) ─────────────────────────
function rowActions(endpoint, r) {
  const btns = [];
  const role = (S.user && S.user.role) || 'prodaja';
  const writable = can(endpoint, 'write');
  // monter v skladišču vidi le popravek zaloge, pri terminih pa le štoparico in paket
  if (role === 'monter') {
    if (endpoint === 'materials') {
      // Popravek je že na gumbih +/− v stolpcu zaloge.
      return '';
    }
    if (endpoint === 'schedule') {
      btns.push(`<button data-pack="${r.id}" title="Terenski paket (A4)">${icon('clipboard', 15)}</button>`);
      btns.push(`<button data-report="${r.id}" title="Evidenca montaže">${icon('camera', 15)}</button>`);
      const st = typeof marginTimeInfo === 'function' ? marginTimeInfo(r) : { running: false };
      btns.push(`<button data-time="${r.id}" title="${st.running ? 'Ustavi merjenje časa' : 'Začni merjenje časa'}"${st.running ? ' style="color:#b45309"' : ''}>${icon(st.running ? 'stop' : 'clock', 15)}</button>`);
      return btns.join('');
    }
    if (!writable) return btns.join('');
  }
  if (endpoint === 'invoices') {
    btns.push(`<button data-invedit="${r.id}" title="Postavke računa (osnova, DDV, popust)">${icon('layers', 15)}</button>`);
    btns.push(`<button data-invprint="${r.id}" title="Predogled in tisk računa">${icon('file', 15)}</button>`);
    if (can('invoices', 'write') && r.status !== 'placan') {
      btns.push(`<button data-pay="${r.id}" title="Označi kot plačano">${icon('check', 15)}</button>`);
    }
    if (can('invoices', 'write') && r.status === 'placan') {
      btns.push(`<button data-inv-review="${r.id}" title="Prošnja za oceno stranke"${r.review_sent_at ? ' style="color:#b45309"' : ''}>${icon('star', 15)}</button>`);
    }
  }
  if (endpoint === 'quotes' && writable) {
    const sibs = quoteSiblings(r);
    btns.push(`<button data-revs="${r.id}" title="Različice ponudbe (A/B/C)"${sibs.length > 1 ? ' style="color:var(--amber)"' : ''}>${icon('layers', 15)}</button>`);
    btns.push(`<button data-share="${r.id}" title="Spletna potrditev (link + QR)"${r.accepted_at ? ' style="color:#15703a"' : ''}>${icon('qr', 15)}</button>`);
    btns.push(`<button data-sendq="${r.id}" title="Pošlji ponudbo po e-pošti"${r.sent_at ? ' style="color:#15703a"' : ''}>${icon('mail', 15)}</button>`);
    if (!r.accepted_at) {
      btns.push(`<button data-q-code="${r.id}" title="${Number(r.code_required) ? 'Koda pri potrditvi je zahtevana — klikni za izklop' : 'Zahtevaj kodo po e-pošti pri potrditvi'}"${Number(r.code_required) ? ' style="color:#15703a"' : ''}>${icon('lock', 15)}</button>`);
    }
    if (String(r.status) === 'sprejeto') {
      btns.push(`<button data-invfrom="${r.id}" title="Račun iz ponudbe (ali avans)" style="color:#15703a">${icon('receipt', 15)}</button>`);
    }
  }
  if (endpoint === 'projects') {
    btns.push(`<button data-tp="${r.id}" title="Potek objekta — 8 korakov tehničnega paketa">${icon('layers', 15)}</button>`);
    btns.push(`<button data-techpack="${r.id}" title="Tehnični paket objekta (izmere + risbe + kosovnica + garancija)">${icon('file', 15)}</button>`);
    btns.push(`<button data-pack="${r.id}" title="Terenski paket (A4)">${icon('clipboard', 15)}</button>`);
  }
  if (endpoint === 'schedule') {
    btns.push(`<button data-pack="${r.id}" title="Terenski paket (A4)">${icon('clipboard', 15)}</button>`);
    if (can('field_reports', 'write')) btns.push(`<button data-report="${r.id}" title="Evidenca montaže">${icon('camera', 15)}</button>`);
    if (can('schedule', 'write')) btns.push(`<button data-notify="${r.id}" title="Obvesti stranko (SMS / e-pošta)"${r.notified_at ? ' style="color:#15703a"' : ''}>${icon('bell', 15)}</button>`);
    if (can('time_entries', 'write')) {
      const tst = typeof marginTimeInfo === 'function' ? marginTimeInfo(r) : { running: false, minutes: 0 };
      btns.push(`<button data-time="${r.id}" title="${tst.running ? 'Ustavi merjenje časa' : 'Začni merjenje časa'}"${tst.running ? ' style="color:#b45309"' : ''}>${icon(tst.running ? 'stop' : 'clock', 15)}</button>`);
    }
  }
  // urejanje in brisanje le, če ima vloga pravico pisanja (sicer bi strežnik vrnil 403)
  if (can(endpoint, 'update')) btns.push(`<button data-edit="${r.id}" title="Uredi">${icon('edit', 15)}</button>`);
  if (can(endpoint, 'delete')) btns.push(`<button class="danger" data-del="${r.id}" title="Izbriši">${icon('trash', 15)}</button>`);
  return btns.join('');
}

// ── pošiljanje ponudbe po e-pošti (v3.2) ─────────────────────────────────────
function quotePdfHtml(r, scene3d) {
  const items = r.items || [];
  const total = items.reduce((s2, i) => s2 + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
  const client = (S.data.clients || []).find((c) => c.id === Number(r.client_id)) || {};
  const proj = (S.data.projects || []).find((p) => p.id === Number(r.project_id)) || {};
  let lineNo = 0;
  const rows = items.map((i) => {
    if (i.section) {
      return `<tr class="sec"><td colspan="5">${esc(i.desc || '')}</td></tr>`;
    }
    lineNo += 1;
    return `<tr><td class="c">${lineNo}</td><td>${esc(i.desc)}</td>
      <td class="r">${num(i.qty)} ${esc(i.unit || '')}</td><td class="r">${money2(i.price)}</td>
      <td class="r">${money2((Number(i.qty) || 0) * (Number(i.price) || 0))}</td></tr>`;
  }).join('');
  return `<!doctype html><html lang="sl"><head><meta charset="utf-8"><title>Ponudba ${esc(r.number)}</title>
  <style>
    @page { size: A4; margin: 16mm 14mm; }
    body { font-family: Arial, Helvetica, sans-serif; color: #1c1917; font-size: 11.5px; }
    .hd { display:flex; justify-content:space-between; border-bottom:2px solid #b45309; padding-bottom:8px; margin-bottom:14px }
    .hd h1 { font-size: 18px; margin: 0 } .hd .sub { color:#78716c; font-size: 11px; margin-top:3px }
    .brand { text-align:right; font-size:11px; color:#57534e; line-height:1.5 }
    .brand b { color:#b45309; font-size:15px; display:block }
    .two { display:flex; gap:20px; margin-bottom:12px }
    .two > div { flex:1 } .two h4 { margin:0 0 3px; font-size:10px; text-transform:uppercase; letter-spacing:.4px; color:#78716c }
    table { width:100%; border-collapse:collapse; margin: 8px 0 10px }
    th { background:#faf9f8; text-align:left; font-size:10px; text-transform:uppercase; letter-spacing:.3px; color:#57534e; border-bottom:1px solid #d6d3d1; padding:6px }
    td { border-bottom:1px solid #e7e5e4; padding:6px; vertical-align:top }
    .c { width:26px; color:#a8a29e } .r { text-align:right; white-space:nowrap }
    tr.sec td { background:#f6f4f1; font-weight:700; font-size:11px; text-transform:uppercase; letter-spacing:.4px; color:#57534e; padding:7px 8px }
    .tot { display:flex; justify-content:flex-end; gap:24px; font-size:13px; margin-top:6px }
    .tot b { font-size:15px }
    .notes { margin-top:14px; padding:8px 10px; background:#fbfaf9; border:1px solid #efeceb; border-radius:6px; font-size:11px; white-space:pre-wrap }
    .foot { margin-top:16px; color:#78716c; font-size:9.5px; border-top:1px solid #e7e5e4; padding-top:8px }
    .v3 { margin-top:12px; border:1px solid #efeceb; border-radius:6px; padding:8px 10px 4px; background:#fbfaf9; break-inside:avoid }
    .v3 h5 { margin:0 0 4px; font-size:9.5px; text-transform:uppercase; letter-spacing:.4px; color:#78716c }
    .v3 .cap { margin:2px 0 0; font-size:9.5px; color:#78716c }
    .v3 svg { display:block; width:100%; height:auto }
  </style></head><body>
  <div class="hd"><div><h1>Ponudba ${esc(r.number)}</h1>
    <div class="sub">${[proj.title ? esc(proj.title) : '', r.valid_until ? 'veljavna do ' + fmtDate(r.valid_until) : 'veljavna 30 dni', r.status === 'poslano' ? 'poslano ' + (r.sent_at ? fmtDate(String(r.sent_at).slice(0, 10)) : '') : ''].filter(Boolean).join(' · ')}</div></div>
    <div class="brand"><b>ROKSAL</b>WPC ograje · Kranj<br>Ljubljanska cesta 24, 4000 Kranj<br>04 201 55 20 · info@roksal.si<br>SI11223344</div></div>
  <div class="two"><div><h4>Kupec</h4><b>${esc(client.name || '—')}</b><br>${esc(client.address || '')}${client.city ? ', ' + esc(client.city) : ''}<br>${esc(client.email || '')}</div>
    <div><h4>Objekt</h4><b>${esc(proj.title || '—')}</b><br>${esc(proj.address || '')}<br>${r.drawing_id ? 'Delavniška risba #' + r.drawing_id : ''}</div></div>
  <table><thead><tr><th class="c">#</th><th>Postavka</th><th class="r">Količina</th><th class="r">Cena</th><th class="r">Skupaj</th></tr></thead>
    <tbody>${rows}</tbody></table>
  <div class="tot"><span>Skupaj brez DDV:</span><b>${money2(total)}</b></div>
  <div class="tot" style="color:#78716c"><span>DDV 22 %:</span><span>${money2(total * 0.22)}</span></div>
  <div class="tot"><span>Za plačilo:</span><b>${money2(total * 1.22)}</b></div>
  ${scene3d ? `<div class="v3"><h5>3D predogled konstrukcije</h5>${scene3d.svg}<div class="cap">${esc(scene3d.caption)}</div></div>` : ''}
  ${r.notes ? `<div class="notes">${esc(r.notes)}</div>` : ''}
  <div class="foot">Ponudba velja ${r.valid_until ? 'do ' + fmtDate(r.valid_until) : '30 dni'}. Cene so v EUR. Plačilo po izvedbi na TRR SI56 0000 0000 0000 000; sklic SI00 ${esc(r.number)}.
    Reklamacije v 8 dneh. Roksal d.o.o. · matična št. 1234567 · davčna št. SI11223344.</div>
  </body></html>`;
}

// ── v3.54 (F2b): 3D slika v A4 ponudbi ───────────────────────────────────
// Sceno nariše strežnik iz ISTE revizije kot risba in razrez; tu jo samo
// vstavimo v natisljivi dokument. Če modela ni, se ponudba natisne brez slike
// (in brez izmišljene risbe).
async function quoteSceneSvg(r) {
  if (!r.drawing_id) return null;
  const rev = r.rev || 'A';
  let res;
  try {
    res = await fetch('/api/cad/scene.svg?drawing=' + encodeURIComponent(r.drawing_id) + '&w=760&h=300', {
      headers: S.token ? { Authorization: 'Bearer ' + S.token } : {},
    });
  } catch (e) { return null; }
  if (!res || !res.ok) return null;
  let svg = '';
  try { svg = await res.text(); } catch (e) { return null; }
  if (!svg || svg.indexOf('<svg') !== 0) return null;
  const m = svg.match(/data-rev="(\d*)"/);
  const modelRev = m && m[1] ? m[1] : '';
  const bits = [];
  if (modelRev) bits.push('model R' + modelRev);
  if (S.data && S.data.drawings) {
    const d = (S.data.drawings || []).find((x) => Number(x.id) === Number(r.drawing_id));
    if (d && d.title) bits.push(d.title);
    // revizijo risbe izpišemo le, če se od modela razlikuje — sicer je ponovitev
    if (d && d.rev && String(d.rev) !== String(modelRev)) bits.push('risba R' + d.rev);
  }
  bits.push('različica ' + rev);
  bits.push('ista revizija kot risba in razrez');
  return { svg, caption: bits.join(' · ') };
}

async function quotePrint(r) {
  const scene3d = await quoteSceneSvg(r);   // nikoli ne blokira tiskanja, če spodleti
  const w = window.open('', '_blank');
  if (!w) return toast('Brskalnik je blokiral okno — dovoli pojavna okna.', 'err');
  w.document.write(quotePdfHtml(r, scene3d));
  w.document.close();
  setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 350);
}

function messageDeliveryInfo(res) {
  const err = res.error || (res.notification && res.notification.error) || '';
  if (res.delivered === 'poslano') return 'Oddano ponudniku. Dostava in branje nista potrjena.';
  if (res.delivered === 'demo') return 'Samo zabeleženo v Obvestilih, ni poslano. Pošljite ločeno.';
  if (res.delivered === 'napaka') return 'Pošiljanje ni potrjeno' + (err ? ': ' + err : '.') + ' Pred ponovitvijo preverite Obvestila in pri prejemniku.';
  return 'Izid ni potrjen. Pred ponovitvijo preverite Obvestila in pri prejemniku.';
}

function openQuoteSend(r) {
  if (!S.data.clients) { loadResource('clients').catch(() => {}); }
  const client = (S.data.clients || []).find((c) => c.id === Number(r.client_id)) || {};
  const total = (r.items || []).reduce((s2, i) => s2 + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
  const link = r.accept_token ? `${location.origin}/potrditev.html?t=${r.accept_token}` : '(povezava se ustvari ob pošiljanju)';
  const bodyDefault = `Spoštovani${client.contact ? ' ' + client.contact : ''},

pošiljamo vam povezavo do ponudbe ${r.number} v skupni vrednosti ${total.toFixed(2).replace('.', ',')} €${r.valid_until ? `, veljavno do ${fmtDate(r.valid_until)}` : ''}.

Ponudbo lahko potrdite s klikom na povezavo spodaj (podpis s prstom ali miško):
${r.accept_token ? link : '(povezava se ustvari ob pošiljanju)'}

Za vsa vprašanja smo vam na voljo.
Roksal d.o.o. · Ljubljanska cesta 24, 4000 Kranj · 04 201 55 20`;
  const m = openModal({
    title: `Pošlji ponudbo ${r.number}`,
    subtitle: 'Aplikacija doda povezavo, ne pa priponke PDF. Ponudba se označi kot poslana, ko jo ponudnik sprejme; to še ne potrjuje dostave.',
    size: 'wide',
    body: `<div class="form-grid">
      <div class="field"><label>Prejemnik</label>
        <input class="input" id="qs-to" type="email" value="${esc(client.email || '')}" placeholder="ime@primer.si" /></div>
      <div class="field"><label>Zadeva</label>
        <input class="input" id="qs-subject" value="Ponudba ${esc(r.number)} – Roksal" /></div>
      <div class="field span-full"><label>Sporočilo</label>
        <textarea class="input" id="qs-body" rows="9">${esc(bodyDefault)}</textarea></div>
      <div class="field span-full">
        <div class="muted" style="font-size:12px">Povezava za potrditev: <b>${esc(r.accept_token ? '/potrditev.html?t=' + r.accept_token : 'ustvari se ob pošiljanju')}</b>
        ${r.sent_at ? ` · ponudba je bila poslana ${fmtDate(r.sent_at)} na ${esc(r.sent_to || '')}` : ''}</div>
      </div>
      <div class="field span-full" id="qs-err"></div>
    </div>`,
    footer: `<button class="btn btn-ghost" data-close>Prekliči</button>
             <button class="btn btn-ghost" id="qs-pdf">${icon('file', 15)} Natisni / PDF</button>
             <button class="btn btn-primary" id="qs-send">${icon('mail', 15)} Pošlji</button>`,
  });
  m.querySelector('#qs-pdf').addEventListener('click', () => quotePrint(r));
  m.querySelector('#qs-send').addEventListener('click', async () => {
    const btn = m.querySelector('#qs-send');
    const err = m.querySelector('#qs-err');
    const to = m.querySelector('#qs-to').value.trim();
    const subject = m.querySelector('#qs-subject').value.trim();
    const body = m.querySelector('#qs-body').value;
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(to)) { err.innerHTML = '<div class="form-error show">Vnesite veljaven e-poštni naslov.</div>'; return; }
    btn.disabled = true; btn.textContent = 'Pošiljam …';
    try {
      const res = await api(`/quotes/${r.id}/send`, { method: 'POST', body: { recipient: to, subject, body } });
      S.data.quotes = null;
      closeModal();
      const result = messageDeliveryInfo(res);
      toast(result, res.delivered === 'poslano' || res.delivered === 'demo' ? 'ok' : 'err');
      openModal({ title: 'Izid pošiljanja ponudbe', subtitle: to, body: `<p class="hint" role="status">${esc(result)}</p><p class="hint">Ponovni poskus iz Obvestil ne posodobi samodejno statusa ponudbe. Po ročnem pošiljanju preverite in po potrebi uredite status ponudbe.</p>`, footer: '<button class="btn btn-primary" data-close>Zapri</button>' });
      if (currentRoute() === 'quotes') await renderListPage(QUOTE_CFG);
    } catch (e) {
      err.innerHTML = `<div class="form-error show">${esc(e.message)}. Izid morda ni potrjen; pred ponovnim pošiljanjem preverite Obvestila in pri prejemniku.</div>`;
      btn.disabled = false; btn.textContent = 'Pošlji';
    }
  });
}

function bindRowActions(root, endpoint) {
  root.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
    const cfg = ALL_CFG[endpoint] || { endpoint };
    const row = (S.data[endpoint] || []).find((x) => x.id === Number(b.dataset.edit));
    if (row) openForm(cfg, row);
  }));
  root.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
    const cfg = ALL_CFG[endpoint];
    if (cfg) deleteRow(cfg, Number(b.dataset.del));
  }));
  root.querySelectorAll('[data-pay]').forEach((b) => b.addEventListener('click', () => markPaid(Number(b.dataset.pay))));
  root.querySelectorAll('[data-invedit]').forEach((b) => b.addEventListener('click', () => {
    if (typeof invEdit === 'function') invEdit(Number(b.dataset.invedit));
    else toast('Modul računov ni naložen.', 'err');
  }));
  root.querySelectorAll('[data-invprint]').forEach((b) => b.addEventListener('click', () => {
    const row = (S.data.invoices || []).find((x) => x.id === Number(b.dataset.invprint));
    if (row && typeof invPrint === 'function') invPrint(row);
  }));
  root.querySelectorAll('[data-q-code]').forEach((b) => b.addEventListener('click', async (e) => {
    e.stopPropagation();
    await toggleQuoteCode(Number(b.dataset.qCode));
  }));
  root.querySelectorAll('[data-inv-remind]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (typeof openInvoiceReminder === 'function') openInvoiceReminder(Number(b.dataset.invRemind));
    else toast('Modul opomnikov ni naložen.', 'err');
  }));
  root.querySelectorAll('[data-inv-review]').forEach((b) => b.addEventListener('click', () => {
    if (typeof openReviewRequest === 'function') openReviewRequest(Number(b.dataset.invReview));
    else toast('Modul opomnikov ni naložen.', 'err');
  }));
  root.querySelectorAll('[data-client-statement]').forEach((b) => b.addEventListener('click', () => {
    if (typeof openClientStatement === 'function') openClientStatement(Number(b.dataset.clientStatement));
    else toast('Modul opomnikov ni naložen.', 'err');
  }));
  root.querySelectorAll('[data-invfrom]').forEach((b) => b.addEventListener('click', () => {
    if (typeof invFromQuote === 'function') invFromQuote(Number(b.dataset.invfrom));
    else toast('Modul računov ni naložen.', 'err');
  }));
  root.querySelectorAll('[data-notify]').forEach((b) => b.addEventListener('click', () => {
    const row = (S.data.schedule || []).find((x) => x.id === Number(b.dataset.notify));
    if (row && typeof openNotify === 'function') openNotify(row);
  }));
  root.querySelectorAll('[data-time]').forEach((b) => b.addEventListener('click', () => {
    const row = (S.data.schedule || []).find((x) => x.id === Number(b.dataset.time));
    if (row && typeof marginToggleTime === 'function') marginToggleTime(row, () => redrawList('schedule'));
  }));
  root.querySelectorAll('[data-sendq]').forEach((b) => b.addEventListener('click', () => {
    const row = (S.data.quotes || []).find((x) => x.id === Number(b.dataset.sendq));
    if (row && typeof openQuoteSend === 'function') openQuoteSend(row);
  }));
  root.querySelectorAll('[data-revs]').forEach((b) => b.addEventListener('click', () => {
    const row = (S.data.quotes || []).find((x) => x.id === Number(b.dataset.revs));
    if (row) openQuoteRevisions(row);
  }));
  root.querySelectorAll('[data-share]').forEach((b) => b.addEventListener('click', () => {
    const row = (S.data.quotes || []).find((x) => x.id === Number(b.dataset.share));
    if (row) openQuoteShare(row);
  }));
  root.querySelectorAll('[data-stock]').forEach((b) => b.addEventListener('click', () => adjustStock(Number(b.dataset.id), Number(b.dataset.stock))));
  root.querySelectorAll('[data-stock-retry]').forEach((b) => b.addEventListener('click', () => adjustStock(Number(b.dataset.stockRetry), null)));
  root.querySelectorAll('[data-tp]').forEach((b) => b.addEventListener('click', () => {
    if (typeof openTechPackCard === 'function') openTechPackCard(Number(b.dataset.tp));
    else toast('Modul poteka ni naložen.', 'err');
  }));
  root.querySelectorAll('[data-techpack]').forEach((b) => b.addEventListener('click', () => {
    openTechPack(Number(b.dataset.techpack), {});
  }));
  root.querySelectorAll('[data-pack]').forEach((b) => b.addEventListener('click', () => {
    if (endpoint === 'schedule') {
      const row = (S.data.schedule || []).find((x) => x.id === Number(b.dataset.pack));
      openFieldPack(row?.project_id, Number(b.dataset.pack));
    } else {
      openFieldPack(Number(b.dataset.pack), null);
    }
  }));
  root.querySelectorAll('[data-report]').forEach((b) => b.addEventListener('click', () => openFieldReport(Number(b.dataset.report))));
}

// polja in stolpci, ki jih določena vloga ne sme videti (npr. monter ne vidi cen)
function visibleFor(cfg, role) {
  return (cfg || []).filter((x) => !(x.hideFor && x.hideFor.indexOf(role) >= 0));
}

async function renderListPage(cfg) {
  const view = document.getElementById('view');
  view.innerHTML = skeletonPage();
  await loadResource(cfg.endpoint);
  // dodatni viri so neobvezni: če vloga zanje nima pravice, stran še vedno deluje
  if (cfg.preload) for (const p of cfg.preload) { try { await loadResource(p); } catch (e) { /* brez */ } }
  if (!S.ui[cfg.endpoint]) S.ui[cfg.endpoint] = { q: '', filter: '' };
  const ui = S.ui[cfg.endpoint];

  let filters = cfg.filters;
  if (cfg.endpoint === 'materials') {
    const cats = [...new Set((S.data.materials || []).map((m) => m.category))];
    filters = [{ value: '', label: 'Vsi' }, ...cats.map((c) => ({ value: c, label: c }))];
  }

  const addBtnId = `add-${cfg.endpoint}`;
  const canWrite = can(cfg.endpoint, 'create');
  view.innerHTML = `
    <div class="page-head">
      <div><h2>${esc(cfg.title)}</h2><p>${esc(cfg.subtitle)}</p></div>
      <div class="actions">${canWrite ? `<button class="btn btn-primary" id="${addBtnId}">${icon('plus', 16)} ${esc(cfg.empty.btn)}</button>` : ''}</div>
    </div>
    <div class="card">
      <div class="toolbar">
        <div class="search">${icon('search')}<input id="list-q" type="search" placeholder="Iskanje …" value="${esc(ui.q)}" /></div>
        ${filters && filters.length > 1 ? `<div class="chips" id="list-filters">${filters.map((f) =>
          `<button class="chip-btn ${ui.filter === f.value ? 'active' : ''}" data-f="${esc(f.value)}">${esc(f.label)}</button>`).join('')}</div>` : ''}
        <span class="count-info" id="list-count"></span>
      </div>
      <div class="table-wrap" id="list-body"></div>
    </div>`;

  // v3.8: vračila materiala s terena (kartica nad tabelo skladišča)
  if (cfg.endpoint === 'materials' && typeof renderVracilaCard === 'function') {
    renderVracilaCard().then(() => {
      if (typeof renderReorderCard === 'function' && can('purchase_orders', 'write')) renderReorderCard().catch(() => {});
    }).catch(() => {});
  }

  const body = document.getElementById('list-body');
  const countEl = document.getElementById('list-count');

  const draw = () => {
    const all = S.data[cfg.endpoint] || [];
    const q = ui.q.toLowerCase().trim();
    let rows = all.filter((r) => {
      const matchQ = !q || cfg.searchFields.some((f) => String(r[f] ?? '').toLowerCase().includes(q));
      const matchF = !ui.filter || String(r[cfg.filterKey]) === ui.filter;
      return matchQ && matchF;
    });
    rows = sortRows(cfg.endpoint, rows);
    const scope = cfg.visible ? cfg.visible(all) : all;
    if (cfg.visible) rows = cfg.visible(rows);
    countEl.textContent = q || ui.filter ? `${rows.length} od ${scope.length}` : `${scope.length} zapisov`;

    if (!all.length) {
      body.innerHTML = `<div class="empty"><div class="ico-wrap">${icon(cfg.empty.icon, 24)}</div>
        <h4>${esc(cfg.empty.title)}</h4><p>${esc(cfg.empty.text)}</p>
        ${canWrite ? `<button class="btn btn-primary" data-empty-add>${icon('plus', 15)} ${esc(cfg.empty.btn)}</button>` : ''}</div>`;
      body.querySelector('[data-empty-add]')?.addEventListener('click', () => openForm(cfg));
      return;
    }
    if (!rows.length) {
      body.innerHTML = `<div class="empty"><div class="ico-wrap">${icon('search', 24)}</div>
        <h4>Ni zadetkov</h4><p>Poskusite z drugim iskalnim nizom ali filtrom.</p>
        <button class="btn btn-ghost" data-clear>Počisti iskanje</button></div>`;
      body.querySelector('[data-clear]').addEventListener('click', () => {
        ui.q = ''; ui.filter = '';
        document.getElementById('list-q').value = '';
        document.querySelectorAll('#list-filters .chip-btn').forEach((b) => b.classList.toggle('active', b.dataset.f === ''));
        draw();
      });
      return;
    }

    body.innerHTML = `<table class="tbl ${cfg.endpoint === 'materials' ? 'material-desktop-table' : ''}">
      <thead><tr>${visibleFor(cfg.columns, (S.user || {}).role).map((c) => `<th ${c.cls ? `style="text-align:right"` : ''}>${esc(c.label)}</th>`).join('')}<th></th></tr></thead>
      <tbody>${rows.map((r) => `<tr data-row="${r.id}">
        ${visibleFor(cfg.columns, (S.user || {}).role).map((c) => `<td class="${c.cls || ''}">${c.render(r)}</td>`).join('')}
        <td class="actions"><div class="row-actions">${rowActions(cfg.endpoint, r)}</div></td>
      </tr>`).join('')}</tbody></table>${cfg.endpoint === 'materials' ? materialMobileCards(rows) : ''}`;

    bindRowActions(body, cfg.endpoint);
    if (typeof cfg.afterDraw === 'function') cfg.afterDraw(body);
  };

  document.getElementById(addBtnId)?.addEventListener('click', () => openForm(cfg));
  document.getElementById('list-q').addEventListener('input', (e) => { ui.q = e.target.value; draw(); });
  document.querySelectorAll('#list-filters .chip-btn').forEach((b) => b.addEventListener('click', () => {
    ui.filter = b.dataset.f;
    document.querySelectorAll('#list-filters .chip-btn').forEach((x) => x.classList.toggle('active', x === b));
    draw();
  }));
  draw();
}

// ── planer tedna z ekipami (v2.4) ─────────────────────────────────────────
const PL_TYPE = { dobava: 'Dobava', montaza: 'Montaža', ogled: 'Ogled' };
const PL_TYPE_COLOR = { dobava: '#0e7490', montaza: '#b45309', ogled: '#7c3aed' };
const PL_DAYS = ['pon', 'tor', 'sre', 'čet', 'pet', 'sob', 'ned'];
const PL_MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'avg', 'sep', 'okt', 'nov', 'dec'];
const PL_NO_CREW = 'Brez ekipe';

function plDay(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}
function plWeekStart(base) {
  const d = new Date(base);
  const wd = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - wd);
  d.setHours(0, 0, 0, 0);
  return d;
}
function plAddDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
function plWeekNo(d) {
  const t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = (t.getDay() + 6) % 7;
  t.setDate(t.getDate() - day + 3);
  const firstThu = new Date(t.getFullYear(), 0, 4);
  const fday = (firstThu.getDay() + 6) % 7;
  firstThu.setDate(firstThu.getDate() - fday + 3);
  return 1 + Math.round((t - firstThu) / 604800000);
}
function plLead(crew) {
  const first = String(crew || '').split(',')[0].trim();
  return first || PL_NO_CREW;
}
function plMembers(crew) {
  return String(crew || '').split(',').map((x) => x.trim()).filter(Boolean);
}
function plCrewColor(name) {
  const palette = ['#b45309', '#0e7490', '#7c3aed', '#15803d', '#be123c', '#4d7c0f', '#a16207'];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 997;
  return palette[h % palette.length];
}

async function renderPlanner() {
  const view = document.getElementById('view');
  view.innerHTML = skeletonPage();
  await loadResource('schedule');
  await loadResource('projects');
  await loadResource('clients');
  try { await loadResource('notifications', true); } catch (e) { S.data.notifications = []; }
  try { await loadResource('time_entries', true); } catch (e) { S.data.time_entries = []; }
  if (!S.ui.planer) S.ui.planer = { week: 0, auto: true };
  const ui = S.ui.planer;

  let root = null;
  let dragGhost = null;

  const draw = () => {
    const today = new Date();
    const weekStart = plAddDays(plWeekStart(today), ui.week * 7);
    const days = Array.from({ length: 7 }, (_, i) => plAddDays(weekStart, i));
    const todayIso = plDay(today);

    const all = S.data.schedule || [];
    const leads = [...new Set(all.map((r) => plLead(r.crew)))].sort((a, b) => {
      if (a === PL_NO_CREW) return 1;
      if (b === PL_NO_CREW) return -1;
      return a.localeCompare(b, 'sl');
    });

    const inWeek = all.filter((r) => days.some((d) => plDay(d) === r.date));

    // ob prvem obisku: če ta teden nima terminov, skoči na najbližji teden z delom
    if (ui.auto && inWeek.length === 0) {
      ui.auto = false;
      const upcoming = all.map((r) => r.date).filter((x) => x && x >= todayIso).sort()[0];
      if (upcoming) {
        const diffDays = Math.round((new Date(upcoming + 'T00:00:00') - weekStart) / 86400000);
        const wk = Math.floor(diffDays / 7);
        if (wk > 0 && wk <= 6) { ui.week = wk; return draw(); }
      }
    }
    const byCell = {};
    inWeek.forEach((r) => {
      const key = `${r.date}|${plLead(r.crew)}`;
      (byCell[key] = byCell[key] || []).push(r);
    });
    Object.keys(byCell).forEach((k) => byCell[k].sort((a, b) => String(a.time || '').localeCompare(String(b.time || ''))));

    // neplanirana naročila (brez termina)
    const planned = new Set(all.map((r) => r.project_id));
    const backlog = (S.data.projects || [])
      .filter((p) => ['narocilo', 'ponudba', 'dobava'].includes(p.status) && !planned.has(p.id))
      .slice(0, 8);

    const weekLabel = `${weekStart.getDate()}. ${PL_MONTHS[weekStart.getMonth()]} – ${days[6].getDate()}. ${PL_MONTHS[days[6].getMonth()]} ${days[6].getFullYear()}`;

    view.innerHTML = `
      <div class="page-head">
        <div><h2>Planer montaž</h2>
          <p>Povlecite kartico v drug dan ali k drugi ekipi — sprememba se shrani takoj.</p></div>
        <div class="actions">
          <div class="pl-nav">
            <button class="btn btn-ghost btn-sm" id="pl-prev" title="Prejšnji teden">${icon('arrow', 15, 2, 'rotate(180 12 12)')}</button>
            <button class="btn btn-ghost btn-sm" id="pl-today">Ta teden</button>
            <button class="btn btn-ghost btn-sm" id="pl-next" title="Naslednji teden">${icon('arrow', 15)}</button>
          </div>
          <button class="btn btn-primary" id="pl-new">${icon('plus', 16)} Nov termin</button>
        </div>
      </div>

      <div class="card pl-wrap">
        <div class="pl-weekbar">
          <div class="pl-weekinfo">
            <b>${esc(weekLabel)}</b>
            <span class="sub">teden ${plWeekNo(weekStart)} · ${inWeek.length} ${inWeek.length === 1 ? 'termin' : inWeek.length === 2 ? 'termina' : inWeek.length < 5 ? 'termini' : 'terminov'} · ${leads.length} ${leads.length === 1 ? 'ekipa' : leads.length === 2 ? 'ekipi' : leads.length < 5 ? 'ekipe' : 'ekip'}</span>
          </div>
          <div class="pl-notifybar">
            ${(() => {
              const pending = inWeek.filter((r) => !r.notified_at && r.date >= todayIso);
              return pending.length
                ? `<span class="pl-pending">${icon('bell', 13)} ${pending.length} ${pending.length === 1 ? 'termin brez obvestila' : pending.length === 2 ? 'termina brez obvestila' : pending.length < 5 ? 'termini brez obvestila' : 'terminov brez obvestila'}</span>
                   <button class="btn btn-ghost btn-sm" id="pl-notify-all">${icon('bell', 14)} Obvesti</button>`
                : `<span class="pl-pending ok">${icon('check', 13)} vsi termini tega tedna so obveščeni</span>`;
            })()}
          </div>
          <div class="pl-legend">
            ${Object.keys(PL_TYPE).map((k) => `<span class="pl-leg"><i style="background:${PL_TYPE_COLOR[k]}"></i>${PL_TYPE[k]}</span>`).join('')}
            <span class="pl-leg"><i class="done"></i>Opravljeno</span>
          </div>
        </div>

        <div class="pl-scroll" id="pl-scroll">
          <div class="pl-grid" id="pl-grid">
            <div class="pl-corner">Ekipa</div>
            ${days.map((d, i) => {
              const iso = plDay(d);
              const n = inWeek.filter((r) => r.date === iso).length;
              return `<div class="pl-day ${iso === todayIso ? 'today' : ''} ${i >= 5 ? 'weekend' : ''}">
                <div class="pl-dname">${PL_DAYS[i]}</div>
                <div class="pl-dnum">${d.getDate()}. ${PL_MONTHS[d.getMonth()]}</div>
                ${n ? `<div class="pl-dcount">${n}</div>` : ''}
              </div>`;
            }).join('')}
            ${leads.map((lead) => `
              <div class="pl-crew" title="${esc(lead)}">
                <span class="pl-dot" style="background:${plCrewColor(lead)}"></span>
                <span class="pl-cname">${esc(lead)}</span>
                <span class="pl-ccount">${inWeek.filter((r) => plLead(r.crew) === lead).length}</span>
              </div>
              ${days.map((d) => {
                const iso = plDay(d);
                const list = byCell[`${iso}|${lead}`] || [];
                return `<div class="pl-cell ${iso === todayIso ? 'today' : ''}" data-cell="1" data-date="${iso}" data-crew="${esc(lead === PL_NO_CREW ? '' : lead)}">
                  ${list.map((r) => plCard(r)).join('')}
                  <button class="pl-add" data-add="1" data-date="${iso}" data-crew="${esc(lead === PL_NO_CREW ? '' : lead)}" title="Nov termin ta dan">${icon('plus', 13)}</button>
                </div>`;
              }).join('')}
            `).join('')}
          </div>
        </div>
      </div>

      ${backlog.length ? `
      <div class="card pl-backlog">
        <div class="pl-backlog-head">
          <div><h3>Neplanirano</h3><p class="sub">Naročila brez termina — povlecite v teden, da ustvarite montažo.</p></div>
          <span class="chip">${backlog.length}</span>
        </div>
        <div class="pl-backlog-list">
          ${backlog.map((p) => `
            <div class="pl-src" data-proj="${p.id}" data-title="${esc(p.title)}" title="Povlecite v teden">
              ${icon('folder', 14)}<span>${esc(p.title)}</span>
              <b>${money2(p.budget || 0)}</b>
            </div>`).join('')}
        </div>
      </div>` : ''}
      <div class="card pl-hist-card">
        <div class="pl-backlog-head">
          <div><h3>Zadnja obvestila</h3><p class="sub">Evidenca SMS in e-pošte; status pošiljanja ne potrjuje dostave.</p></div>
          <span class="chip">${(S.data.notifications || []).length}</span>
        </div>
        ${typeof notifyHistoryHtml === 'function' ? notifyHistoryHtml(S.data.notifications, 5) : ''}
      </div>
      <div class="pl-hint">Namig: klik na kartico odpre termin, povlecite v drug dan ali k drugi ekipi pa ga prestavite. Na telefonu se mreža drsno pomika vodoravno.</div>
    `;

    root = view;

    // ── navigacija po tednih
    view.querySelector('#pl-prev').addEventListener('click', () => { ui.week -= 1; draw(); });
    view.querySelector('#pl-next').addEventListener('click', () => { ui.week += 1; draw(); });
    view.querySelector('#pl-today').addEventListener('click', () => { ui.week = 0; draw(); });
    view.querySelector('#pl-new').addEventListener('click', () => {
      const day = days[Math.max(0, (new Date().getDay() + 6) % 7)];
      openForm(SCHEDULE_CFG, null, { date: plDay(ui.week === 0 ? day : days[0]), time: '08:00' });
    });

    const bulkBtn = view.querySelector('#pl-notify-all');
    if (bulkBtn) bulkBtn.addEventListener('click', () => {
      if (typeof notifyBulk === 'function') notifyBulk(inWeek.filter((r) => r.date >= todayIso));
    });

    // ── nov termin iz prazne celice
    view.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      openForm(SCHEDULE_CFG, null, { date: b.dataset.date, crew: b.dataset.crew, time: '08:00' });
    }));

    // ── vlečenje
    // ── klik na zvonec = obvesti stranko
    view.querySelectorAll('[data-pl-notify]').forEach((b) => {
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const row = (S.data.schedule || []).find((x) => x.id === Number(b.dataset.plNotify));
        if (row && typeof openNotify === 'function') openNotify(row);
      });
    });

    // ── klik na štoparico = merjenje časa
    view.querySelectorAll('[data-pl-time]').forEach((b) => {
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const row = (S.data.schedule || []).find((x) => x.id === Number(b.dataset.plTime));
        if (row && typeof marginToggleTime === 'function') marginToggleTime(row, () => renderPlanner());
      });
    });

    view.querySelectorAll('.pl-card').forEach((card) => startPlDrag(card, view, draw, 'schedule'));
    view.querySelectorAll('.pl-src').forEach((card) => startPlDrag(card, view, draw, 'project'));
  };

  const plCard = (r) => {
    const done = r.status === 'opravljeno';
    const color = PL_TYPE_COLOR[r.type] || '#78716c';
    const members = plMembers(r.crew);
    return `<div class="pl-card ${done ? 'done' : ''}" data-id="${r.id}" data-type="${esc(r.type || '')}"
        style="--pl-color:${color}" title="${esc(r.title)}${r.crew ? ' · ' + esc(r.crew) : ''}">
      <div class="pl-card-top"><span class="pl-time">${esc(r.time || '—')}</span>
        <span class="pl-type">${PL_TYPE[r.type] || 'Termin'}</span>
        ${r.notified_at
          ? `<span class="pl-bell" data-pl-notify="${r.id}" title="Stranka obveščena ${esc(String(r.notified_at).slice(0, 16))} · ${esc(r.notify_channel === 'email' ? 'e-pošta' : 'SMS')} — klikni za novo obvestilo">${icon('bell', 10)}</span>`
          : `<span class="pl-bell off" data-pl-notify="${r.id}" title="Stranka še ni obveščena — pošlji SMS ali e-pošto">${icon('bell', 10)}</span>`}
        ${done ? `<span class="pl-check">${icon('check', 11)}</span>` : ''}</div>
      <div class="pl-title">${esc(r.title)}</div>
      ${members.length > 1 ? `<div class="pl-members">${members.slice(1).map((m) => `<span>${esc(m)}</span>`).join('')}</div>` : ''}
      ${(() => { const st = typeof marginTimeInfo === 'function' ? marginTimeInfo(r) : { minutes: 0, running: false };
        const h = (st.minutes / 60).toFixed(1).replace('.', ',');
        const label = st.running ? '● teče · ustavi' : (st.minutes ? h + ' h · dodaj' : 'zaženi uro');
        return `<span class="pl-timer${st.running ? ' on' : ''}${st.minutes && !st.running ? ' has' : ''}" data-pl-time="${r.id}" title="${st.running ? 'Ustavi merjenje časa' : 'Začni merjenje časa'}">${icon(st.running ? 'stop' : 'clock', 10)} ${label}</span>`; })()}
    </div>`;
  };

  draw();

    window.onNotifySaved = () => {
    if (currentRoute() === 'planer') renderPlanner();
  };

  // ── pomožne funkcije za vlečenje ──────────────────────────────────────
  function cellAt(x, y) {
    const el = document.elementFromPoint(x, y);
    return el ? el.closest('[data-cell]') : null;
  }

  function startPlDrag(card, view, redraw, kind) {
    card.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      const startX = e.clientX, startY = e.clientY;
      let moved = false, ghost = null;

      const onMove = (ev) => {
        const dx = ev.clientX - startX, dy = ev.clientY - startY;
        if (!moved && Math.hypot(dx, dy) < 6) return;
        if (!moved) {
          moved = true;
          const rect = card.getBoundingClientRect();
          ghost = document.createElement('div');
          ghost.className = 'pl-ghost';
          ghost.innerHTML = card.innerHTML;
          ghost.style.width = rect.width + 'px';
          document.body.appendChild(ghost);
          document.body.classList.add('pl-dragging');
          card.classList.add('pl-src-active');
        }
        ghost.style.left = ev.clientX - 40 + 'px';
        ghost.style.top = ev.clientY - 26 + 'px';
        view.querySelectorAll('.pl-cell.over').forEach((c) => c.classList.remove('over'));
        const cell = cellAt(ev.clientX, ev.clientY);
        if (cell) cell.classList.add('over');
      };

      const onUp = async (ev) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        document.body.classList.remove('pl-dragging');
        if (ghost) ghost.remove();
        card.classList.remove('pl-src-active');
        view.querySelectorAll('.pl-cell.over').forEach((c) => c.classList.remove('over'));

        if (!moved) {
          if (kind === 'schedule') openForm(SCHEDULE_CFG, (S.data.schedule || []).find((x) => x.id === Number(card.dataset.id)));
          return;
        }
        const cell = cellAt(ev.clientX, ev.clientY);
        if (!cell) return;
        const date = cell.dataset.date;
        const crewLead = cell.dataset.crew || '';

        if (kind === 'project') {
          const pid = Number(card.dataset.proj);
          const title = card.dataset.title;
          try {
            const created = await api('/schedule', {
              method: 'POST',
              body: {
                title: `Montaža – ${title}`, project_id: pid, type: 'montaza', date,
                time: '08:00', status: 'planirano', crew: crewLead, notes: '',
              },
            });
            (S.data.schedule = S.data.schedule || []).unshift(created);
            redraw();
            toast(`Termin ustvarjen: ${fmtDate(date)} · ${crewLead || 'brez ekipe'}`);
          } catch (err) {
            toast(err.message, 'err');
          }
          return;
        }

        const row = (S.data.schedule || []).find((x) => x.id === Number(card.dataset.id));
        if (!row) return;
        if (row.date === date && plLead(row.crew) === (crewLead || PL_NO_CREW)) return;
        const before = { date: row.date, crew: row.crew };
        const others = plMembers(row.crew).slice(1);
        row.date = date;
        row.crew = [crewLead, ...others].filter(Boolean).join(', ');
        redraw();
        try {
          await api(`/schedule/${row.id}`, { method: 'PUT', body: row });
          toast(`Premaknjeno: ${esc(row.title)} → ${fmtDate(date)}${crewLead ? ' · ' + crewLead : ''}`);
        } catch (err) {
          row.date = before.date;
          row.crew = before.crew;
          redraw();
          toast(`Premik ni uspel: ${err.message}`, 'err');
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  }
}

// ── kupci (kartice) ────────────────────────────────────────────────────────
async function renderClients() {
  const view = document.getElementById('view');
  view.innerHTML = skeletonPage();
  await loadResource('clients');
  await loadResource('projects');
  // v3.37: izkaz stranke in opozorilo na zapadle račune
  if (can('invoices', 'read')) { try { await loadResource('invoices'); } catch (e) { /* brez */ } }
  if (!S.ui.clients) S.ui.clients = { q: '' };
  const ui = S.ui.clients;

  view.innerHTML = `
    <div class="page-head">
      <div><h2>Kupci</h2><p>Fizične osebe in podjetja — kontakti, naslovi in zgodovina naročil.</p></div>
      <div class="actions"><button class="btn btn-primary" id="add-client">${icon('plus', 16)} Nov kupec</button></div>
    </div>
    <div class="card" style="margin-bottom:16px">
      <div class="toolbar" style="border:0">
        <div class="search">${icon('search')}<input id="client-q" type="search" placeholder="Išči po imenu, kraju, davčni številki …" value="${esc(ui.q)}" /></div>
        <span class="count-info" id="client-count"></span>
      </div>
    </div>
    <div id="client-grid"></div>`;

  const grid = document.getElementById('client-grid');
  const countEl = document.getElementById('client-count');

  const draw = () => {
    const all = S.data.clients || [];
    const q = ui.q.toLowerCase().trim();
    const rows = all.filter((c) => !q || CLIENT_CFG.searchFields.some((f) => String(c[f] ?? '').toLowerCase().includes(q)));
    countEl.textContent = q ? `${rows.length} od ${all.length}` : plural(all.length, 'kupec', 'kupca', 'kupci', 'kupcev');

    if (!all.length) {
      grid.innerHTML = `<div class="card">${emptyState('users', 'Še ni kupcev', 'Dodajte prvega kupca ali podjetje in mu dodelite naročilo.', 'Nov kupec')}</div>`;
      grid.querySelector('[data-empty-add]')?.addEventListener('click', () => openForm(CLIENT_CFG));
      return;
    }
    if (!rows.length) {
      grid.innerHTML = `<div class="card">${emptyState('search', 'Ni zadetkov', 'Poskusite z drugim iskalnim nizom.')}</div>`;
      return;
    }
    grid.innerHTML = `<div class="grid-cards">${rows.map((c) => {
      const projs = (S.data.projects || []).filter((p) => p.client_id === c.id);
      const value = projs.reduce((s, p) => s + p.budget, 0);
      const typeLabel = { fizicna: 'Fizična oseba', podjetje: 'Podjetje', izvajalec: 'Izvajalec' }[c.type] || 'Fizična oseba';
      return `<div class="client-card">
        <div class="top">${avatar(c.name, 'avatar')}
          <div style="min-width:0"><h4>${esc(c.name)}</h4>
            <div class="loc">${esc(c.city || 'Kraj ni vpisan')} <span class="badge ${c.type === 'fizicna' ? 'b-gray' : 'b-blue'}" style="margin-left:6px">${typeLabel}</span></div>
          </div>
        </div>
        <div class="lines">
          ${c.email ? `<div>${icon('mail')} ${esc(c.email)}</div>` : ''}
          ${c.phone ? `<div>${icon('phone')} ${esc(c.phone)}</div>` : ''}
          ${c.address ? `<div>${icon('pin')} ${esc(c.address)}${c.city ? ', ' + esc(c.city) : ''}</div>` : ''}
          ${c.tax_no ? `<div>${icon('receipt')} ${esc(c.tax_no)}</div>` : ''}
        </div>
        ${c.notes ? `<div style="margin-top:11px;font-size:12.5px;color:var(--muted);border-left:2px solid var(--line);padding-left:9px">${esc(c.notes)}</div>` : ''}
        ${(() => {
          const invs = (S.data.invoices || []).filter((i) => Number(i.client_id) === Number(c.id));
          const late = invs.filter((i) => i.status !== 'placan' && typeof dunInfo === 'function' && dunInfo(i).overdue > 0);
          const openAmount = invs.filter((i) => i.status !== 'placan').reduce((s2, i) => s2 + Number(i.amount || 0), 0);
          if (!invs.length) return '';
          return `<div class="lines" style="border-top:1px solid var(--line);padding-top:9px;margin-top:2px">
            <div>${icon('receipt')} ${plural(invs.length, 'račun', 'računa', 'računi', 'računov')} · odprto ${money(openAmount)}
              ${late.length ? `<span class="badge b-red" style="margin-left:6px">${late.length} ${late.length === 1 ? 'zapadel' : late.length === 2 ? 'zapadla' : 'zapadlih'}</span>` : ''}</div>
          </div>`;
        })()}
        <div class="foot">
          <span class="mini">${plural(projs.length, 'naročilo', 'naročili', 'naročila', 'naročil')} · ${money(value)}</span>
          <div class="acts">
            ${can('invoices', 'read') ? `<button class="btn btn-ghost btn-icon" data-client-statement="${c.id}" title="Izkaz stranke in plačilna disciplina">${icon('file', 14)}</button>` : ''}
            <button class="btn btn-ghost btn-icon" data-edit="${c.id}" title="Uredi">${icon('edit', 14)}</button>
            <button class="btn btn-ghost btn-icon" data-del="${c.id}" title="Izbriši" style="color:var(--red)">${icon('trash', 14)}</button>
          </div>
        </div>
      </div>`;
    }).join('')}</div>`;

    grid.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      const c = (S.data.clients || []).find((x) => x.id === Number(b.dataset.edit));
      if (c) openForm(CLIENT_CFG, c);
    }));
    grid.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => deleteRow(CLIENT_CFG, Number(b.dataset.del))));
    grid.querySelectorAll('[data-client-statement]').forEach((b) => b.addEventListener('click', () => {
      if (typeof openClientStatement === 'function') openClientStatement(Number(b.dataset.clientStatement));
      else toast('Modul izkazov ni naložen.', 'err');
    }));
  };

  document.getElementById('add-client').addEventListener('click', () => openForm(CLIENT_CFG));
  document.getElementById('client-q').addEventListener('input', (e) => { ui.q = e.target.value; draw(); });
  draw();
}

// ── obrazec (ustvari / uredi) ────────────────────────────────────────────────
function fieldHTML(f, row, prefill) {
  const val = row
    ? (row[f.name] ?? '')
    : (prefill && prefill[f.name] !== undefined
      ? prefill[f.name]
      : (typeof f.default === 'function' ? f.default() : (f.default ?? '')));
  const span = f.span === 'full' ? 'full' : '';
  const req = f.required ? '<span class="req">*</span>' : '';
  if (f.type === 'textarea') {
    return `<div class="field ${span}"><label for="f-${f.name}">${esc(f.label)} ${req}</label>
      <textarea class="input" id="f-${f.name}" name="${f.name}" placeholder="${esc(f.placeholder || '')}">${esc(val)}</textarea></div>`;
  }
  if (f.type === 'select') {
    const opts = f.options ? f.options() : [];
    return `<div class="field ${span}"><label for="f-${f.name}">${esc(f.label)} ${req}</label>
      <select class="input" id="f-${f.name}" name="${f.name}">
        ${f.emptyLabel ? `<option value="">${esc(f.emptyLabel)}</option>` : ''}
        ${opts.map((o) => `<option value="${esc(o.value)}" ${String(val) === String(o.value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
      </select></div>`;
  }
  if (f.type === 'items') {
    return `<div class="field full"><label>${esc(f.label)}</label>
      <div class="items-editor" id="items-editor">
        <div class="items-head"><span>Opis</span><span>Kol.</span><span>Enota</span><span style="text-align:right">Cena</span><span></span></div>
        <div id="items-rows"></div>
        <div class="items-total"><span>Skupaj</span><b id="items-total">0,00 €</b></div>
        <div id="items-warn"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="add-item" id="add-item">${icon('plus', 14)} Dodaj postavko</button>
          <button type="button" class="add-item" id="add-section">${icon('layers', 14)} Dodaj razdelek</button>
        </div>
      </div>
      <div class="hint">Znesek se izračuna samodejno (količina × cena). Razdelek (npr. »Material«, »Montaža«) samo razdeli postavke in ne vpliva na seštevek.</div></div>`;
  }
  const step = f.step ? `step="${f.step}"` : '';
  return `<div class="field ${span}"><label for="f-${f.name}">${esc(f.label)} ${req}</label>
    <input class="input" id="f-${f.name}" name="${f.name}" type="${f.type}" ${step}
      placeholder="${esc(f.placeholder || '')}" value="${esc(val)}" ${f.required ? 'required' : ''} /></div>`;
}

function openForm(cfg, row = null, prefill = null) {
  const isEdit = !!row;
  const acceptedNote = (cfg.endpoint === 'quotes' && row?.accepted_at) ? `
      <div class="notice" style="margin-bottom:14px;border-color:#bfe6c9;background:#eefaf1;color:#14532d">
        ${icon('check', 16)}<div><b>Ponudba je potrjena na spletu</b> — ${esc(row.accepted_by || '')} · ${fmtDate(row.accepted_at)} ob ${esc(String(row.accepted_at).slice(11, 16))}${row.accepted_ip ? ` · IP ${esc(row.accepted_ip)}` : ''}</div>
      </div>` : '';
  const body = `
    <form id="crud-form" novalidate>
      ${acceptedNote}
      <div class="form-error" id="form-err"></div>
      ${isEdit && cfg.endpoint === 'materials' ? '<p class="hint">Zalogo spremenite ločeno z gumboma +/− v skladišču.</p>' : ''}
      <div class="form-grid">${visibleFor(cfg.fields, (S.user || {}).role).filter((f) => !(isEdit && cfg.endpoint === 'materials' && f.name === 'stock')).map((f) => fieldHTML(f, row, prefill)).join('')}</div>
    </form>`;
  const m = openModal({
    title: isEdit ? `Uredi ${cfg.singular.toLowerCase()}` : `Nov ${cfg.singular.toLowerCase()}`,
    subtitle: isEdit ? `#${row.id} · spremembe se shranijo takoj` : 'Izpolnite podatke in shranite.',
    body,
    size: cfg.fields.some((f) => f.type === 'items') ? 'wide' : '',
    footer: `<button class="btn btn-ghost" data-close>Prekliči</button>
             <button class="btn btn-primary" id="save-btn">${isEdit ? 'Shrani spremembe' : 'Ustvari'}</button>`,
    onMount: (root) => {
      const itemsEditor = root.querySelector('#items-editor');
      if (itemsEditor) initItemsEditor(itemsEditor, row?.items || []);
      setTimeout(() => root.querySelector('.form-grid input, .form-grid select')?.focus(), 60);
    },
  });

  m.querySelector('#crud-form').addEventListener('submit', (e) => e.preventDefault());
  m.querySelector('#save-btn').addEventListener('click', async () => {
    const form = m.querySelector('#crud-form');
    const err = m.querySelector('#form-err');
    const payload = {};
    // skrita polja (npr. cena pri monterju) se ne pošiljajo — obstoječa vrednost ostane
    const hidden = (cfg.fields || []).filter((f) => f.hideFor && f.hideFor.indexOf((S.user || {}).role) >= 0).map((f) => f.name);
    for (const f of cfg.fields) {
      if (hidden.indexOf(f.name) >= 0 || (isEdit && cfg.endpoint === 'materials' && f.name === 'stock')) continue;
      if (f.type === 'items') {
        payload.items = collectItems(m.querySelector('#items-editor'));
      } else {
        const el = form.querySelector(`[name="${f.name}"]`);
        payload[f.name] = el ? el.value : '';
      }
    }
    for (const f of cfg.fields) {
      if (hidden.indexOf(f.name) >= 0) continue;
      if (f.required && !String(payload[f.name] ?? '').trim()) {
        err.textContent = `Polje »${f.label}« je obvezno.`;
        err.classList.add('show');
        form.querySelector(`[name="${f.name}"]`)?.focus();
        return;
      }
    }
    const btn = m.querySelector('#save-btn');
    btn.disabled = true;
    btn.textContent = 'Shranjujem …';
    try {
      if (isEdit) {
        const updated = await api(`/${cfg.endpoint}/${row.id}`, { method: 'PUT', body: payload });
        const list = S.data[cfg.endpoint] || [];
        const i = list.findIndex((x) => x.id === row.id);
        if (i >= 0) S.data[cfg.endpoint][i] = { ...list[i], ...updated };
        toast(`${cfg.singular} je posodobljen.`);
      } else {
        const created = await api(`/${cfg.endpoint}`, { method: 'POST', body: payload });
        S.data[cfg.endpoint] = [created, ...(S.data[cfg.endpoint] || [])];
        toast(`${cfg.singular} je ustvarjen.`);
      }
      closeModal();
      await refreshAfterChange(cfg);
    } catch (e) {
      err.textContent = e.message;
      err.classList.add('show');
      btn.disabled = false;
      btn.textContent = isEdit ? 'Shrani spremembe' : 'Ustvari';
    }
  });
}

// urejevalnik postavk
function initItemsEditor(root, items) {
  const rows = root.querySelector('#items-rows');
  const totalEl = root.querySelector('#items-total');

  const recalc = () => {
    let t = 0;
    rows.querySelectorAll('.item-row').forEach((r) => {
      if (r.dataset.section) return; // razdelek ne prispeva k seštevku
      const qty = Number(r.querySelector('[data-k="qty"]').value) || 0;
      const price = Number(r.querySelector('[data-k="price"]').value) || 0;
      const amt = qty * price;
      t += amt;
      r.querySelector('.amt').textContent = money2(amt);
    });
    totalEl.textContent = money2(t);
    // v3.41: prag donosnosti — opozorilo, ne blokada (nastavitev v Nastavitvah)
    const warnEl = root.querySelector('#items-warn');
    if (warnEl) warnEl.innerHTML = (typeof minOrderWarningHtml === 'function') ? minOrderWarningHtml(t) : '';
  };

  const addRow = (item = {}) => {
    const row = document.createElement('div');
    const isSection = !!(item && item.section);
    row.className = 'item-row' + (isSection ? ' item-section' : '');
    row.dataset.section = isSection ? '1' : '';
    row.innerHTML = isSection
      ? `<input class="input" data-k="desc" placeholder="Naziv razdelka (npr. Material)" value="${esc(item.desc || '')}" />
         <span class="sec-tag">razdelek</span>
         <button type="button" class="del" title="Odstrani razdelek">${icon('trash', 14)}</button>
         <div class="amt" style="display:none"></div>`
      : `<input class="input" data-k="desc" placeholder="Opis postavke" value="${esc(item.desc || '')}" />
         <input class="input" data-k="qty" type="number" step="0.01" min="0" value="${item.qty ?? 1}" />
         <input class="input" data-k="unit" placeholder="m" value="${esc(item.unit || 'kos')}" />
         <input class="input" data-k="price" type="number" step="0.01" min="0" value="${item.price ?? 0}" />
         <button type="button" class="del" title="Odstrani">${icon('trash', 14)}</button>
         <div class="amt" style="grid-column:1/-1;display:none">0,00 €</div>`;
    row.querySelector('.del').addEventListener('click', () => { row.remove(); recalc(); });
    row.querySelectorAll('input').forEach((i) => i.addEventListener('input', recalc));
    rows.appendChild(row);
    recalc();
  };

  (items.length ? items : [{ desc: '', qty: 1, unit: 'm', price: 0 }]).forEach(addRow);
  root.querySelector('#add-item').addEventListener('click', () => {
    addRow();
    rows.lastElementChild.querySelector('[data-k="desc"]').focus();
  });
  root.querySelector('#add-section')?.addEventListener('click', () => {
    addRow({ section: true, desc: '' });
    rows.lastElementChild.querySelector('[data-k="desc"]').focus();
  });
  recalc();
}
function collectItems(root) {
  if (!root) return [];
  return [...root.querySelectorAll('.item-row')].map((r) => {
    const desc = r.querySelector('[data-k="desc"]').value;
    if (r.dataset.section) return { section: true, desc: String(desc).trim(), qty: 0, unit: '', price: 0 };
    return {
      desc,
      qty: Number(r.querySelector('[data-k="qty"]').value) || 0,
      unit: r.querySelector('[data-k="unit"]').value,
      price: Number(r.querySelector('[data-k="price"]').value) || 0,
    };
  }).filter((i) => (i.section ? String(i.desc || '').trim() : (i.desc.trim() || i.price)));
}

// ── brisanje (optimistično) ──────────────────────────────────────────────────
function deleteRow(cfg, id) {
  const list = S.data[cfg.endpoint] || [];
  const row = list.find((r) => r.id === id);
  if (!row) return;
  const name = row.title || row.name || row.number || `#${id}`;
  confirmDialog({
    title: `Izbriši ${cfg.singular.toLowerCase()}?`,
    text: `Ali ste prepričani, da želite izbrisati <b>${esc(name)}</b>? Tega dejanja ni mogoče razveljaviti.${cfg.endpoint === 'projects' ? ' Projekt s povezanimi poslovnimi zapisi ne bo izbrisan.' : ''}`,
    confirmLabel: 'Izbriši',
    onConfirm: async () => {
      if (cfg.endpoint === 'projects') {
        try { await api(`/projects/${id}`, { method: 'DELETE' }); }
        catch (e) {
          if (!e.status || e.status >= 500) throw new Error('Izid brisanja ni potrjen. Osvežite seznam in preverite stanje, preden poskusite znova.');
          throw e;
        }
        S.data.projects = (S.data.projects || []).filter(r => r.id !== id);
        redrawList('projects');
        toast('Projekt je izbrisan.');
        try { await refreshAfterChange(cfg); } catch (_) { toast('Projekt je izbrisan, vendar osvežitev podatkov ni uspela.', 'err'); }
        return;
      }
      const backup = [...list];
      S.data[cfg.endpoint] = list.filter((r) => r.id !== id);
      redrawList(cfg.endpoint); // optimistično: vrstica izgine takoj
      try {
        await api(`/${cfg.endpoint}/${id}`, { method: 'DELETE' });
        toast(`${cfg.singular} je izbrisan.`);
        await refreshAfterChange(cfg);
      } catch (e) {
        S.data[cfg.endpoint] = backup;
        redrawList(cfg.endpoint);
        throw e;
      }
    },
  });
}

// ── hitre akcije (optimistične) ──────────────────────────────────────────────
function markPaid(id) {
  const list = S.data.invoices || [];
  const row = list.find((r) => r.id === id);
  if (!row) return;
  const prev = row.status;
  row.status = 'placan';
  redrawList('invoices');
  toast('Račun označen kot plačan.');
  api(`/invoices/${id}/pay`, { method: 'POST' })
    .then(() => loadDashboard(true).catch(() => {}))
    .catch((e) => {
      row.status = prev;
      redrawList('invoices');
      toast(e.message, 'err');
    });
}

async function adjustStock(id, delta) {
  if (stockInFlight.has(id)) return;
  const row = (S.data.materials || []).find((r) => Number(r.id) === id);
  if (!row) return;
  let pending = stockPending(id);
  if (pending && pending.corrupted) return toast('Shranjeni popravek je poškodovan. Pred nadaljevanjem preverite stanje s skrbnikom.', 'err');
  if (!pending) {
    if (delta !== 1 && delta !== -1) return;
    if (!window.crypto || !window.crypto.getRandomValues) return toast('Za varen popravek je potrebna povezava HTTPS.', 'err');
    const bytes = new Uint8Array(16); window.crypto.getRandomValues(bytes);
    pending = { delta, request_key: Array.from(bytes, x => x.toString(16).padStart(2, '0')).join('') };
    try {
      const text = JSON.stringify(pending);
      localStorage.setItem(stockPendingKey(id), text);
      if (localStorage.getItem(stockPendingKey(id)) !== text) throw new Error('shramba');
    } catch (_) { return toast('Popravek ni poslan: brskalnik ne omogoča shranjevanja.', 'err'); }
  }
  stockInFlight.add(id); redrawList('materials');
  try {
    await api(`/materials/${id}/adjust`, { method: 'POST', body: pending });
    localStorage.removeItem(stockPendingKey(id));
    try { await loadResource('materials', true); }
    catch (_) { toast('Popravek je potrjen, vendar svežega stanja ni mogoče naložiti. Osvežite stran.', 'err'); }
    loadDashboard(true).catch(() => {});
  } catch (e) {
    if ([400, 403, 404, 409].includes(e.status)) {
      localStorage.removeItem(stockPendingKey(id));
      toast(e.message, 'err');
      await loadResource('materials', true).catch(() => {});
    } else {
      toast('Izid popravka ni potrjen. Uporabite »Preveri popravek«; ne vpisujte novega popravka.', 'err');
    }
  } finally { stockInFlight.delete(id); redrawList('materials'); }
}

// termini: najprej prihajajoči (po datumu), nato pretekli
function sortRows(endpoint, rows) {
  if (endpoint !== 'schedule') return rows;
  const today = new Date().toISOString().slice(0, 10);
  const key = (r) => `${r.date || ''} ${r.time || ''}`;
  const fut = rows.filter((r) => (r.date || '') >= today).sort((a, b) => key(a).localeCompare(key(b)));
  const past = rows.filter((r) => (r.date || '') < today).sort((a, b) => key(b).localeCompare(key(a)));
  return [...fut, ...past];
}

function redrawList(endpoint) {
  const cfg = ALL_CFG[endpoint];
  if (!cfg) return;
  if (endpoint === 'clients') { if (currentRoute() === 'clients') renderClients(); return; }
  if (currentRoute() === endpoint) {
    // ponovno izriši samo tabelo brez skeleta
    const body = document.getElementById('list-body');
    if (!body) return;
    const ui = S.ui[endpoint] || { q: '', filter: '' };
    const all = S.data[endpoint] || [];
    const q = ui.q.toLowerCase().trim();
    let rows = all.filter((r) => {
      const matchQ = !q || cfg.searchFields.some((f) => String(r[f] ?? '').toLowerCase().includes(q));
      const matchF = !ui.filter || String(r[cfg.filterKey]) === ui.filter;
      return matchQ && matchF;
    });
    if (!rows.length) { renderListPage(cfg); return; }
    rows = sortRows(endpoint, rows);
    body.innerHTML = `<table class="tbl ${cfg.endpoint === 'materials' ? 'material-desktop-table' : ''}">
      <thead><tr>${visibleFor(cfg.columns, (S.user || {}).role).map((c) => `<th ${c.cls ? 'style="text-align:right"' : ''}>${esc(c.label)}</th>`).join('')}<th></th></tr></thead>
      <tbody>${rows.map((r) => `<tr data-row="${r.id}">
        ${visibleFor(cfg.columns, (S.user || {}).role).map((c) => `<td class="${c.cls || ''}">${c.render(r)}</td>`).join('')}
        <td class="actions"><div class="row-actions">${rowActions(endpoint, r)}</div></td>
      </tr>`).join('')}</tbody></table>${cfg.endpoint === 'materials' ? materialMobileCards(rows) : ''}`;
    bindRowActions(body, endpoint);
  }
}

async function refreshAfterChange(cfg) {
  const refreshing = loadResource(cfg.endpoint, true).catch(() => {});
  if (cfg.endpoint === 'clients') {
    await refreshing;
    if (currentRoute() === 'clients') await renderClients();
  } else if (currentRoute() === cfg.endpoint) {
    await refreshing;
    await renderListPage(cfg);
  } else {
    await refreshing;
  }
  loadDashboard(true).catch(() => {});
}

// ── vidne napake ─────────────────────────────────────────────────────────────
window.addEventListener('error', (e) => {
  if (!e.message || /Script error/i.test(e.message)) return;
  console.error(e.error || e.message);
  const box = document.getElementById('toasts');
  if (box) toast('Napaka: ' + e.message, 'err');
});
window.addEventListener('unhandledrejection', (e) => {
  const msg = e.reason && e.reason.message ? e.reason.message : String(e.reason || '');
  if (!msg) return;
  console.error(e.reason);
  const box = document.getElementById('toasts');
  if (box) toast('Napaka: ' + msg, 'err');
});

// ── zagon ────────────────────────────────────────────────────────────────────
(async function start() {
  if (S.token) {
    try {
      await boot();
      return;
    } catch {
      S.token = null;
      store.del('roksal_token');
    }
  }
  renderLogin();
})();

/* ─── v3.11: ponudbe brez odgovora — opomnik stranki ─────────────────────── */
const QUOTE_REMIND_DAYS = 7;
function quoteOpenDays(q) {
  const base = String((q && (q.sent_at || q.created_at)) || '').slice(0, 10);
  const t = Date.parse(base + 'T00:00:00Z');
  if (!Number.isFinite(t)) return 0;
  const today = Date.parse(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
  return Math.max(0, Math.round((today - t) / 86400000));
}
function quoteNeedsReminder(q) {
  if (!q || q.status !== 'poslano') return false;
  if (quoteOpenDays(q) < QUOTE_REMIND_DAYS) return false;
  const rem = String(q.reminded_at || '').slice(0, 10);
  if (!rem) return true;
  return Math.round((Date.now() - Date.parse(rem + 'T00:00:00Z')) / 86400000) >= QUOTE_REMIND_DAYS;
}

// v3.38: pisarna odloči, ali potrditev zahteva kodo po e-pošti
async function toggleQuoteCode(id) {
  const q = (S.data.quotes || []).find((x) => Number(x.id) === Number(id));
  if (!q) return;
  if (q.accepted_at) return toast('Ponudba je že potrjena — kode ni več smiselno zahtevati.', 'warn');
  const client = (S.data.clients || []).find((c) => Number(c.id) === Number(q.client_id)) || {};
  const next = Number(q.code_required) ? 0 : 1;
  if (next && !client.email) {
    return toast('Kupec nima e-pošte — kode ni kam poslati. Najprej dodajte e-pošto kupca.', 'err');
  }
  try {
    const res = await api(`/quotes/${q.id}`, { method: 'PUT', body: { code_required: next } });
    const i = (S.data.quotes || []).findIndex((x) => x.id === q.id);
    if (i >= 0) S.data.quotes[i] = { ...S.data.quotes[i], ...res };
    toast(next
      ? `Potrditev ponudbe ${q.number} bo zahtevala kodo, poslano na ${client.email}.`
      : `Potrditev ponudbe ${q.number} gre znova z imenom in podpisom.`);
    if (currentRoute() === 'quotes') await renderListPage(QUOTE_CFG);
  } catch (e) {
    toast(e.message || 'Nastavitve ni bilo mogoče shraniti.', 'err');
  }
}

async function quoteSendReminder(id) {
  const q = (S.data.quotes || []).find((x) => Number(x.id) === Number(id));
  if (!q) return;
  const client = (S.data.clients || []).find((x) => Number(x.id) === Number(q.client_id)) || {};
  const days = quoteOpenDays(q);
  const total = (q.items || []).reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
  const lines = [
    'Pozdravljeni,',
    '',
    `ponudba ${q.number || ''}${total ? ` (${total.toFixed(2).replace('.', ',')} €)` : ''} je še vedno veljavna in čaka na vaš odgovor.`,
    days ? `Poslali smo jo pred ${days} dnevi.` : '',
    q.valid_until ? `Cena velja do ${fmtDate(q.valid_until)}.` : '',
    'Če vam kaj ni jasno ali želite drugačno izvedbo, odgovorite na to sporočilo ali nas pokličite.',
    '',
    'Ponudba in potrditev (povezava se ustvari ob pošiljanju):',
    'TU-BO-POVEZAVA',
    '',
    'Lep dan,',
    'Roksal d.o.o.',
  ].filter((l) => l !== '').join('\n');

  const m = openModal({
    title: `Opomnik stranki — ${q.number || ''}`,
    subtitle: `Ponudba poslana ${Number(q.reminder_count || 0) ? `· ${q.reminder_count}. opomnik` : `${days} dni brez odgovora`}`,
    size: 'lg',
    body: `<div class="form-grid">
        <div class="field"><label for="qr-to">Prejemnik</label>
          <input class="input" id="qr-to" value="${esc(client.email || '')}" placeholder="ime@primer.si" /></div>
        <div class="field"><label for="qr-subj">Zadeva</label>
          <input class="input" id="qr-subj" value="${esc(`Opomnik: ponudba ${q.number || ''} vas čaka`)}" /></div>
        <div class="field span-full cl-full"><label for="qr-body">Sporočilo</label>
          <textarea class="input" id="qr-body" rows="10">${esc(lines)}</textarea></div>
      </div>
      <div class="hint">Stranka v povezavi vidi ponudbo in jo lahko potrdi s podpisom ali vpisanim imenom.
        Števec opomnikov se poveča le ob uspešni oddaji ponudniku; dostava ni potrjena.</div>`,
    footer: `<button class="btn btn-ghost" data-close>Prekliči</button>
             <button class="btn btn-primary" id="qr-send">${icon('mail', 15)} Pošlji opomnik</button>`,
  });
  m.querySelector('#qr-send').addEventListener('click', async () => {
    const btn = m.querySelector('#qr-send');
    btn.disabled = true;
    try {
      const res = await api(`/quotes/${q.id}/remind`, {
        method: 'POST',
        body: {
          recipient: m.querySelector('#qr-to').value.trim(),
          subject: m.querySelector('#qr-subj').value.trim(),
          body: m.querySelector('#qr-body').value,
        },
      });
      S.data.quotes = null;
      closeModal();
      const result = messageDeliveryInfo(res);
      toast(result, res.delivered === 'poslano' || res.delivered === 'demo' ? 'ok' : 'err');
      openModal({
        title: 'Opomnik pripravljen',
        subtitle: `${q.number || ''} · ${res.recipient}${res.reminder_count ? ` · ${res.reminder_count}. opomnik` : ''}`,
        body: `<div class="field"><label for="qr-link">Javna povezava do ponudbe</label>
            <input class="input" id="qr-link" value="${esc(res.url)}" readonly /></div>
          ${res.sms ? `<div class="field" style="margin-top:10px"><label for="qr-sms">Kratko besedilo za SMS / Viber</label>
            <textarea class="input" id="qr-sms" rows="3" readonly>${esc(res.sms)}</textarea></div>` : ''}
          <p class="hint" style="margin-top:2px">${esc(result)} Ponovno pošiljanje iz Obvestil ne spremeni samodejno števca opomnikov.</p>`,
        footer: `<button class="btn btn-ghost" id="qr-copy-sms">${icon('bell', 15)} Kopiraj za SMS</button>
                 <button class="btn btn-ghost" id="qr-copy">${icon('file', 15)} Kopiraj povezavo</button>
                 <button class="btn btn-primary" data-close>Zapri</button>`,
      });
      document.getElementById('qr-copy')?.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(res.url); toast('Povezava je kopirana.'); }
        catch (e) { document.getElementById('qr-link')?.select(); toast('Označi in kopiraj ročno.', 'err'); }
      });
      document.getElementById('qr-copy-sms')?.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(res.sms || res.url); toast('Besedilo za SMS je kopirano.'); }
        catch (e) { document.getElementById('qr-sms')?.select(); toast('Označi in kopiraj ročno.', 'err'); }
      });
      if (currentRoute() === 'quotes') await renderListPage(QUOTE_CFG);
    } catch (e) {
      toast((e.message || 'Napaka') + '. Izid morda ni potrjen; pred ponovitvijo preverite Obvestila in pri prejemniku.', 'err');
      btn.disabled = false;
    }
  });
}


/* ─── v3.12: dnevni povzetek pisarni ─────────────────────────────────────── */

function digestCard(d) {
  if (!d) return '';
  const rows = [
    { n: d.ponudbe.brezOdgovora, t: 'Ponudbe za preverjanje odziva', s: 'izpolnjujejo pogoje za opomnik', href: '#/quotes' },
    { n: d.prijave.odprte, t: 'Garancijske prijave', s: `${d.prijave.opomnik} za opomnik`, href: '#/garancije' },
    { n: d.vracilaCakajo, t: 'Vračila za knjiženje', s: 'skladišče', href: '#/materials' },
    { n: d.zapadliRacuni, t: 'Zapadli računi', s: `${num(Math.round(Number(d.zapadliZnesek || 0)))} €${d.racuni && d.racuni.opomniki ? ` · ${d.racuni.opomniki} za opomnik` : ''}`, href: '#/invoices' },
    { n: d.odprtaSporocila, t: 'Odprta sporočila s terena', s: 'preglejte stanje', href: '#/dan' },
  ].filter((r) => Number(r.n) > 0 && routeAllowed(r.href.slice(2)));
  const dateLbl = fmtDate(d.date);
  return `<div class="card pulse-card digest-card">
    <div class="card-head"><div><h3>Pregled za pisarno</h3>
      <p class="sub">${dateLbl}${d.ocene && d.ocene.stevilo ? ` · ocene strank ${String(d.ocene.povprecje).replace('.', ',')}/5 (${d.ocene.stevilo})` : ''}</p></div>
      ${can('notifications', 'write') ? `<div class="right"><button class="btn btn-ghost btn-sm" id="dg-send">${icon('mail', 14)} Pošlji</button></div>` : ''}</div>
    <div class="card-body tight">
      ${rows.length ? rows.map((r) => `<a class="pulse-row on" href="${r.href}">
        <span class="pulse-main"><b>${esc(r.t)}</b><i>${esc(r.s)}</i></span>
        <span class="pulse-n">${r.n}</span></a>`).join('')
      : `<div class="pulse-row"><span class="pulse-main"><b>Ni odprtih postavk v tem pregledu</b><i>Preverjene so samo prikazane vrste opravil, do katerih imate dostop.</i></span>
          <span class="pulse-n" style="color:#15803d">✓</span></div>`}
      ${d.terminiDanes && d.terminiDanes.length ? `<div class="digest-terms">
        <div class="sub" style="margin:10px 0 4px">Danes na terenu (${d.terminiDanes.length})</div>
        ${d.terminiDanes.slice(0, 3).map((t) => `<div class="sub">· ${esc(t.time || '')} ${esc(t.title || '')}${t.crew ? ' — ' + esc(t.crew) : ''}</div>`).join('')}
      </div>` : ''}
    </div>
  </div>`;
}

async function openDigestSend() {
  const d = await api('/digest').catch(() => null);
  if (!d) return toast('Povzetka ni mogoče sestaviti.', 'err');
  const m = openModal({
    title: 'Dnevni povzetek na e-pošto',
    subtitle: fmtDate(d.date),
    size: 'lg',
    body: `<div class="field"><label for="dg-to">Prejemnik</label>
        <input class="input" id="dg-to" value="${esc((S.user && S.user.email) || '')}" placeholder="ime@roksal.si" /></div>
      <div class="hint">Povzetek sestavi aplikacija iz trenutnega stanja: ponudbe za opomnik, prijave, vračila, zapadli računi, sporočila s terena in današnji termini. Pošiljanje je odvisno od nastavitve ponudnika.</div>
      <p class="hint hidden" id="dg-error" role="alert"></p>`,
    footer: `<button class="btn btn-ghost" data-close>Prekliči</button>
             <button class="btn btn-primary" id="dg-go">${icon('mail', 15)} Pošlji povzetek</button>`,
  });
  m.querySelector('#dg-go').addEventListener('click', async () => {
    const btn = m.querySelector('#dg-go');
    btn.disabled = true;
    try {
      const res = await api('/digest/send', { method: 'POST', body: { recipient: m.querySelector('#dg-to').value.trim() } });
      closeModal();
      const status = res.delivered;
      const result = status === 'poslano'
        ? 'Povzetek je oddan ponudniku e-pošte. Dostava in branje nista potrjena.'
        : status === 'demo'
          ? 'Povzetek je le zabeležen v Obvestilih, ni bil poslan. Besedilo lahko kopirate in pošljete ločeno.'
          : status === 'napaka'
            ? 'Pošiljanje ni potrjeno zaradi napake. Pred ponovnim poskusom preverite Obvestila in pri prejemniku, ali je sporočilo že prispelo.'
            : 'Izida pošiljanja ni mogoče potrditi. Pred ponovnim poskusom preverite Obvestila in pri prejemniku.';
      toast(result, status === 'poslano' || status === 'demo' ? 'ok' : 'err');
      openModal({
        title: status === 'poslano' ? 'Oddano ponudniku' : status === 'demo' ? 'Povzetek je zabeležen' : 'Pošiljanje ni potrjeno',
        subtitle: res.recipient,
        body: `<p class="hint" role="status">${esc(result)}${status === 'napaka' && res.error ? ' Razlog: ' + esc(res.error) : ''}</p>
          <div class="claim-block"><h4>Besedilo</h4><pre class="nt-body">${esc(res.body)}</pre></div>`,
        footer: `<button class="btn btn-ghost" id="dg-copy">${icon('file', 15)} Kopiraj</button>
                 <button class="btn btn-primary" data-close>Zapri</button>`,
      });
      document.getElementById('dg-copy')?.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(res.body); toast('Povzetek je kopiran.'); }
        catch (e) { toast('Kopiranje ni dovoljeno — označi besedilo ročno.', 'err'); }
      });
    } catch (e) {
      const warning = m.querySelector('#dg-error');
      warning.textContent = 'Odgovora ni bilo mogoče potrditi: ' + (e.message || 'napaka povezave') + '. Pred ponovnim pošiljanjem preverite Obvestila in pri prejemniku, ali je povzetek že prispel.';
      warning.classList.remove('hidden');
      toast('Izid pošiljanja ni potrjen. Preverite Obvestila.', 'err');
      btn.disabled = false;
    }
  });
}
