// Zgradi public/local-api.js — vgrajeno demo zaledje, ki se uporabi,
// kadar strežnik ni dosegljiv (predogledi brez omrežja, datoteka file://).
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const root = __dirname;
// Demo mora vedno nastati iz nove izolirane baze. Lokalna roksal.db lahko
// vsebuje prave stranke, podpise in javne žetone in je ne smemo objaviti.
const os = require('os');
const { spawnSync } = require('child_process');
const demoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'roksal-demo-'));
const env = { ...process.env, DATA_DIR: demoDir };
delete env.DATABASE_URL;
try {
  const init = spawnSync(process.execPath, ['-e', "require('./db').close()"], { cwd: root, env, encoding: 'utf8' });
  if (init.status !== 0) throw new Error('Ustvarjanje izolirane demo baze ni uspelo: ' + (init.stderr || init.error || 'neznana napaka'));
} catch (err) {
  fs.rmSync(demoDir, { recursive: true, force: true });
  throw err;
}
const dbPath = path.join(demoDir, 'roksal.db');
let seed = { clients: [], projects: [], quotes: [], schedule: [], materials: [], invoices: [], measurements: [], field_reports: [], field_messages: [], drawings: [], sketches: [], notifications: [], time_entries: [], crew_rates: [], project_costs: [], suppliers: [], purchase_orders: [], purchase_order_items: [], activity: [], material_returns: [], warranty_claims: [], monter_resume: [] };

if (fs.existsSync(dbPath)) {
  const db = new Database(dbPath, { readonly: true });
  const all = (t) => db.prepare(`SELECT * FROM ${t} ORDER BY id`).all();
  seed = {
    clients: all('clients'),
    projects: all('projects'),
    quotes: all('quotes').map((q) => ({ ...q, items: JSON.parse(q.items || '[]') })),
    schedule: all('schedule'),
    materials: all('materials'),
    invoices: all('invoices'),
    measurements: all('measurements').map((m) => ({ ...m, segments: JSON.parse(m.segments || '[]'), outline: JSON.parse(m.outline || '[]'), persp: JSON.parse(m.persp || 'null') })),
    drawings: all('drawings').map((d) => ({ ...d, rev_log: JSON.parse(d.rev_log || '[]') })),
    sketches: all('sketches').map((k) => ({ ...k, elements: JSON.parse(k.elements || '[]'), setup: JSON.parse(k.setup || '{}') })),
    field_reports: all('field_reports').map((r) => ({ ...r, checklist: JSON.parse(r.checklist || '[]'), photos_before: JSON.parse(r.photos_before || '[]'), photos_after: JSON.parse(r.photos_after || '[]') })),
    field_messages: all('field_messages'),
    notifications: all('notifications'),
    time_entries: all('time_entries'),
    crew_rates: all('crew_rates'),
    project_costs: all('project_costs'),
    suppliers: all('suppliers'),
    purchase_orders: all('purchase_orders'),
    purchase_order_items: all('purchase_order_items'),
    activity: all('activity'),
    material_returns: all('material_returns'),
    warranty_claims: all('warranty_claims').map((w) => ({ ...w, photos: JSON.parse(w.photos || '[]') })),
    monter_resume: (() => { try { const t = all('monter_resume'); return t; } catch (e) { return []; } })(),
  };
  db.close();
}
fs.rmSync(demoDir, { recursive: true, force: true });

const js = `/* Vgrajeno demo zaledje — posnema REST API aplikacije Roksal.
   Uporabi se samodejno, kadar strežnik ni dosegljiv.                        */
(function () {
  const SEED = ${JSON.stringify(seed)};
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const DB = clone(SEED);
  const receiptRequests = new Map();
  const creationRequests = new Map();
  const stockRequests = new Map();
  let nextId = 1 + Math.max(0, ...[].concat(...Object.values(DB).map((arr) => arr.map((r) => r.id || 0))));
  const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
  const quoteTotal = (items) => (Array.isArray(items) ? items : []).reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
  const USER = { id: 1, name: 'Rok Sal', email: 'rok@roksal.si', role: 'admin', color: '#b45309' };
  const NUM_FIELDS = ['budget', 'amount', 'stock', 'price', 'min_stock', 'scale', 'height_cm', 'post_spacing', 'length_cm', 'post_size', 'board_w', 'board_gap', 'rev', 'accuracy_pct'];
  const log = (text) => DB.activity.unshift({ id: nextId++, user_name: USER.name, text, created_at: now() });

  const CFG = {
    clients: { fields: ['name', 'type', 'tax_no', 'email', 'phone', 'address', 'city', 'notes'], required: ['name'], label: 'kupca' },
    projects: { fields: ['client_id', 'title', 'kind', 'status', 'address', 'description', 'start_date', 'end_date', 'budget'], required: ['title'], label: 'naročilo' },
    quotes: { fields: ['project_id', 'client_id', 'number', 'status', 'items', 'notes', 'valid_until', 'variant'], required: ['number'], label: 'ponudbo' },
    /* potrditev ponudbe je v samostojni različici samo za prikaz (brez javne strani) */
    materials: { fields: ['name', 'sku', 'category', 'stock', 'unit', 'price', 'min_stock'], required: ['name'], label: 'material' },
    schedule: { fields: ['project_id', 'title', 'date', 'time', 'crew', 'type', 'status', 'notes'], required: ['title', 'date'], label: 'termin' },
    invoices: { fields: ['project_id', 'client_id', 'number', 'amount', 'status', 'issued_date', 'due_date'], required: ['number'], label: 'račun' },
    measurements: { fields: ['project_id', 'title', 'image', 'scale', 'segments', 'kind', 'outline', 'board_dir', 'height_cm', 'post_spacing', 'persp', 'notes', 'length_cm', 'system', 'substrate', 'payload', 'status', 'created_by', 'drawing_id', 'quote_id', 'length_basis', 'accuracy_pct', 'checked_at'], required: ['title'], label: 'izmero' },
    sketches: { fields: ['project_id', 'title', 'elements', 'setup', 'system', 'notes', 'status', 'created_by', 'drawing_id', 'quote_id'], required: ['title'], label: 'skico' },
    drawings: { fields: ['project_id', 'measurement_id', 'title', 'system', 'length_cm', 'height_cm', 'post_spacing', 'post_size', 'board_w', 'board_gap', 'board_dir', 'status', 'rev', 'rev_note', 'rev_log', 'segments', 'issued_at', 'notes'], required: ['title'], label: 'načrt' },
    field_reports: { fields: ['schedule_id', 'project_id', 'number', 'crew', 'checklist', 'photos_before', 'photos_after', 'signature', 'signed_by', 'issues', 'notes', 'invoice_id', 'finished_at'], required: ['number'], label: 'poročilo' },
    field_messages: { fields: ['schedule_id', 'project_id', 'user_id', 'user_name', 'kind', 'message', 'photo', 'status', 'resolved_at', 'resolved_by'], required: ['message'], label: 'sporočilo s terena' },
    notifications: { fields: ['schedule_id', 'project_id', 'client_id', 'channel', 'template', 'recipient', 'subject', 'body', 'status', 'error', 'sent_at', 'sent_by'], required: ['channel', 'recipient', 'body'], label: 'obvestilo' },
    time_entries: { fields: ['schedule_id', 'project_id', 'crew', 'started_at', 'ended_at', 'minutes', 'note'], required: ['started_at'], label: 'vnos časa' },
    crew_rates: { fields: ['name', 'rate', 'active'], required: ['name'], label: 'urno postavko' },
    project_costs: { fields: ['project_id', 'kind', 'label', 'amount', 'date'], required: ['label'], label: 'strošek' },
    suppliers: { fields: ['name', 'contact', 'email', 'phone', 'address', 'city', 'tax_no', 'lead_days', 'notes'], required: ['name'], label: 'dobavitelja' },
    material_returns: { fields: ['report_id', 'project_id', 'material_id', 'name', 'qty', 'unit', 'status', 'note', 'created_by', 'created_at', 'booked_at', 'booked_by'], required: ['name'], label: 'vračilo materiala' },
    warranty_claims: { fields: ['project_id', 'client_id', 'number', 'gl_number', 'date', 'kind', 'description', 'photos', 'status', 'resolution', 'resolved_at', 'resolved_by', 'created_by', 'created_at', 'notify_token', 'notified_at', 'reminded_at', 'reminder_count'], required: ['description'], label: 'garancijsko prijavo' },
  };
  const clientName = (id) => (DB.clients.find((c) => c.id === Number(id)) || {}).name || null;
  const token = () => Math.random().toString(16).slice(2, 10) + Math.random().toString(16).slice(2, 10);
  const demoOpenDays = (stamp) => {
    const t = Date.parse(String(stamp || '').slice(0, 10) + 'T00:00:00Z');
    if (!Number.isFinite(t)) return 0;
    return Math.max(0, Math.round((Date.parse(new Date().toISOString().slice(0, 10) + 'T00:00:00Z') - t) / 86400000));
  };
  const projectTitle = (id) => (DB.projects.find((p) => p.id === Number(id)) || {}).title || null;
  // v3.37: enaka lestvica opomnikov kot na strežniku (demo)
  const demoDueDays = (inv) => {
    const t = Date.parse(String((inv && inv.due_date) || '').slice(0, 10) + 'T00:00:00Z');
    if (!Number.isFinite(t)) return 0;
    return Math.round((Date.parse(new Date().toISOString().slice(0, 10) + 'T00:00:00Z') - t) / 86400000);
  };
  const demoDunning = (inv) => {
    const paid = String((inv && inv.status) || '') === 'placan';
    const overdue = inv && inv.due_date ? demoDueDays(inv) : 0;
    const sent = Number((inv && inv.reminder_level) || 0);
    let next = 0;
    if (inv && !paid) {
      [[1, -3], [2, 3], [3, 14]].forEach(([lvl, off]) => { if (overdue >= off && sent < lvl) next = lvl; });
    }
    return { paid, overdue, sent, next, level: next || sent, counts: Number((inv && inv.reminder_count) || 0) };
  };
  const FINANCE_COMPANY = { name: 'Roksal d.o.o.', address: 'Ljubljanska cesta 24, Kranj', phone: '04 201 55 20',
    email: 'info@roksal.si', bank: 'A Banka d.d.', iban: 'SI56 0000 0000 0000 000' };

  function normalize(field, value) {
    if (field.endsWith('_id')) return value === '' || value === undefined || value === null ? null : Number(value);
    if (NUM_FIELDS.includes(field)) return Number(value) || 0;
    if (field === 'persp') return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
    if (field === 'items' || field === 'segments' || field === 'outline' || field === 'rev_log' ||
        field === 'checklist' || field === 'photos_before' || field === 'photos_after' || field === 'elements') return Array.isArray(value) ? value : [];
    if (field === 'setup') return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    return value === undefined || value === null ? '' : value;
  }
  const decorate = (res, rows) => rows.map((r) => {
    const out = { ...r };
    if (res === 'projects') out.client_name = clientName(r.client_id);
    if (res === 'quotes') { out.items = Array.isArray(r.items) ? r.items : []; out.total = quoteTotal(out.items); out.has_sig = !!r.accepted_sig; }
    if (res === 'notifications') {
      out.client_name = clientName(r.client_id);
      out.project_title = projectTitle(r.project_id);
    }
    if (res === 'schedule') {
      const p = DB.projects.find((x) => x.id === Number(r.project_id)) || {};
      const c = DB.clients.find((x) => x.id === Number(p.client_id)) || {};
      out.project_title = p.title || null;
      out.project_address = p.address || null;
      out.client_id = c.id || null;
      out.client_name = c.name || null;
      out.client_email = c.email || null;
      out.client_phone = c.phone || null;
      out.client_address = c.address || null;
    }
    if (res === 'invoices') out.client_name = clientName(r.client_id);
    if (res === 'clients') out.project_count = DB.projects.filter((p) => p.client_id === r.id).length;
    if (res === 'drawings') { out.rev_log = Array.isArray(r.rev_log) ? r.rev_log : []; out.project_title = projectTitle(r.project_id); }
    if (res === 'sketches') { out.elements = Array.isArray(r.elements) ? r.elements : []; out.setup = r.setup && typeof r.setup === 'object' ? r.setup : {}; out.project_title = projectTitle(r.project_id); }
    if (res === 'measurements') { out.segments = Array.isArray(r.segments) ? r.segments : []; out.outline = Array.isArray(r.outline) ? r.outline : []; out.persp = r.persp && typeof r.persp === 'object' && !Array.isArray(r.persp) ? r.persp : null; out.project_title = projectTitle(r.project_id); }
    return out;
  });

  // poslane ponudbe, ena vrstica na skupino (group_no) — najstarejši datum pošiljanja
  function groupQuotes() {
    const map = new Map();
    for (const q of DB.quotes) {
      if (q.status !== 'poslano') continue;
      const key = q.group_no || q.number;
      const cur = map.get(key);
      if (!cur) { map.set(key, { ...q }); continue; }
      if (String(q.reminded_at || '') > String(cur.reminded_at || '')) cur.reminded_at = q.reminded_at;
      if (q.sent_at && (!cur.sent_at || q.sent_at < cur.sent_at)) cur.sent_at = q.sent_at;
    }
    return [...map.values()];
  }

  function dashboard() {
    const stats = {
      aktivniProjekti: DB.projects.filter((p) => ['povprasevanje', 'ponudba', 'narocilo', 'dobava'].includes(p.status)).length,
      novePojave: DB.projects.filter((p) => p.status === 'povprasevanje').length,
      narocila: DB.projects.filter((p) => ['narocilo', 'dobava'].includes(p.status)).length,
      odprtePonudbe: DB.quotes.filter((q) => ['osnutek', 'poslano'].includes(q.status)).length,
      vrednostPonudb: DB.quotes.filter((q) => ['osnutek', 'poslano', 'sprejeto'].includes(q.status)).reduce((s, q) => s + quoteTotal(q.items || []), 0),
      prihodkiMesec: DB.invoices.filter((i) => i.status === 'placan' && String(i.issued_date).slice(0, 7) === new Date().toISOString().slice(0, 7)).reduce((s, i) => s + i.amount, 0),
      zapadliRacuni: DB.invoices.filter((i) => i.status === 'zapadel').length,
      zapadliZnesek: DB.invoices.filter((i) => i.status === 'zapadel').reduce((s, i) => s + i.amount, 0),
      nizkaZaloga: DB.materials.filter((m) => m.stock <= m.min_stock).length,
      skupajStrank: DB.clients.length,
      skupnaVrednost: DB.projects.reduce((s, p) => s + Number(p.budget || 0), 0),
      novaSporocila: DB.field_messages.filter((m) => m.status === 'novo').length,
      odprtaSporocila: DB.field_messages.filter((m) => m.status !== 'reseno').length,
      vracilaCakajo: DB.material_returns.filter((r) => r.status === 'za_knjizenje').length,
      prijaveOdprte: DB.warranty_claims.filter((c) => ['nova', 'v_obdelavi'].indexOf(c.status) >= 0).length,
      prijaveNove: DB.warranty_claims.filter((c) => c.status === 'nova').length,
      prijaveOpomnik: DB.warranty_claims.filter((c) => ['nova', 'v_obdelavi'].indexOf(c.status) >= 0 && (demoOpenDays(c.date) >= 7) && (!c.reminded_at || demoOpenDays(c.reminded_at) >= 7)).length,
      prijaveNajstarejsa: DB.warranty_claims.filter((c) => ['nova', 'v_obdelavi'].indexOf(c.status) >= 0).reduce((m, c) => Math.max(m, demoOpenDays(c.date)), 0),
      // različice iste ponudbe (A/B/C) štejejo enkrat — ključ je group_no
      ponudbeBrezOdgovora: groupQuotes().filter((q) => demoOpenDays(q.sent_at || q.created_at) >= 7 && (!q.reminded_at || demoOpenDays(q.reminded_at) >= 7)).length,
      ponudbeNajstarejsa: groupQuotes().reduce((m, q) => Math.max(m, demoOpenDays(q.sent_at || q.created_at)), 0),
    };
    const order = ['povprasevanje', 'ponudba', 'narocilo', 'dobava', 'zakljuceno'];
    const pipeline = order.map((status) => ({ status, c: DB.projects.filter((p) => p.status === status).length })).filter((x) => x.c);
    const today = new Date().toISOString().slice(0, 10);
    const upcoming = DB.schedule.filter((s) => s.date >= today)
      .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).slice(0, 6)
      .map((s) => ({ ...s, project_title: projectTitle(s.project_id) }));
    const lowStock = DB.materials.filter((m) => m.stock <= m.min_stock).sort((a, b) => a.stock - b.stock).slice(0, 6);
    const recentProjects = [...DB.projects].sort((a, b) => b.id - a.id).slice(0, 5).map((p) => ({ ...p, client_name: clientName(p.client_id) }));
    const fieldMessages = DB.field_messages.filter((m) => m.status !== 'reseno').slice(0, 6);
    return { stats, pipeline, upcoming, lowStock, recentProjects, activity: DB.activity.slice(0, 8), fieldMessages };
  }

  // ── v3.12: dnevni povzetek (zrcalo strežnika) ─────────────────────────────
  function demoDigest() {
    const st = dashboard();
    const today = new Date().toISOString().slice(0, 10);
    const termini = DB.schedule.filter((s) => s.date === today)
      .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))
      .map((s) => ({ id: s.id, title: s.title, date: s.date, time: s.time, type: s.type, crew: s.crew, address: (DB.projects.find((p) => p.id === Number(s.project_id)) || {}).address || '' }));
    const rated = DB.warranty_claims.filter((c) => Number(c.rating) > 0);
    const sum = rated.reduce((a, c) => a + Number(c.rating), 0);
    return {
      date: today,
      ponudbe: { brezOdgovora: st.stats.ponudbeBrezOdgovora, najstarejsa: st.stats.ponudbeNajstarejsa },
      prijave: { odprte: st.stats.prijaveOdprte, opomnik: st.stats.prijaveOpomnik, najstarejsa: st.stats.prijaveNajstarejsa },
      vracilaCakajo: st.stats.vracilaCakajo,
      zapadliRacuni: st.stats.zapadliRacuni,
      zapadliZnesek: st.stats.zapadliZnesek,
      odprtaSporocila: st.stats.odprtaSporocila,
      terminiDanes: termini,
      ocene: { stevilo: rated.length, povprecje: rated.length ? Math.round((sum / rated.length) * 10) / 10 : 0 },
    };
  }

  const slMoney = (n) => {
    const v = Math.abs(Number(n) || 0);
    const parts = v.toFixed(2).split('.');
    const i = parts[0];
    let out = '';
    for (let k = 0; k < i.length; k++) {
      out += i[k];
      const rest = i.length - k - 1;
      if (rest > 0 && rest % 3 === 0) out += '.';
    }
    return out + ',' + parts[1];
  };
  const slPlural = (n, one, two, many) => {
    const t = Math.abs(Math.round(Number(n) || 0)) % 100;
    if (t === 1) return one;
    if (t === 2 || t === 3 || t === 4) return two;
    return many;
  };

  function demoDigestText(d) {
    const dt = new Date(d.date + 'T00:00:00Z');
    const date = dt.toLocaleDateString('sl-SI', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const lines = ['Dnevni povzetek — ' + date, '',
      'Ponudbe brez odgovora: ' + d.ponudbe.brezOdgovora + (d.ponudbe.brezOdgovora ? ' (najstarejša ' + d.ponudbe.najstarejsa + ' dni)' : ''),
      'Garancijske prijave: ' + d.prijave.odprte + ' ' + slPlural(d.prijave.odprte, 'odprta', 'odprti', 'odprtih') + (d.prijave.opomnik ? ', ' + d.prijave.opomnik + ' brez odgovora 7+ dni' : ''),
      'Vračila materiala za knjiženje: ' + d.vracilaCakajo,
      'Zapadli računi: ' + d.zapadliRacuni + (d.zapadliRacuni ? ' (' + slMoney(d.zapadliZnesek) + ' €)' : ''),
      'Sporočila s terena brez odgovora: ' + d.odprtaSporocila,
      d.terminiDanes.length
        ? 'Danes na terenu: ' + d.terminiDanes.length + ' (' + d.terminiDanes.slice(0, 3).map((t) => (t.time || '') + ' ' + t.title).join(' · ') + ')'
        : 'Danes ni terminov na terenu.',
      d.ocene.stevilo ? 'Ocene strank: ' + String(d.ocene.povprecje).replace('.', ',') + '/5 (' + d.ocene.stevilo + ')' : '',
      '', 'Roksal d.o.o.'];
    return { subject: 'Dnevni povzetek — ' + date, body: lines.filter((l) => l !== '').join('\\n') };
  }

  // ── pravice po vlogah (zrcalo strežnika) ────────────────────────────────
  const POLICY = {
    clients: { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja'] },
    projects: { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja'] },
    quotes: { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'prodaja'] },
    schedule: { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja'] },
    materials: { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
    invoices: { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'racunovodja'] },
    measurements: { read: ['admin', 'prodaja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
    sketches: { read: ['admin', 'prodaja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
    drawings: { read: ['admin', 'prodaja'], write: ['admin', 'prodaja'] },
    field_reports: { read: ['admin', 'prodaja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
    field_messages: { read: ['admin', 'prodaja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
    material_returns: { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
    warranty_claims: { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
    notifications: { read: ['admin', 'prodaja'], write: ['admin', 'prodaja'] },
    time_entries: { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
    crew_rates: { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'prodaja'] },
    project_costs: { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'prodaja'] },
    suppliers: { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'prodaja'] },
    purchase_orders: { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'prodaja'] },
    activity: { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: [] },
  };
  const NARROW = {
  // monter zalogo popravi, strukture materiala ne ureja
  materials: { create: ['admin', 'prodaja'], update: ['admin', 'prodaja'], delete: ['admin', 'prodaja'] },
  time_entries: { create: ['admin', 'prodaja'], update: ['admin', 'prodaja'], delete: ['admin', 'prodaja'] },
  field_reports: { delete: ['admin', 'prodaja'] },
  field_messages: { update: ['admin', 'prodaja'], delete: ['admin', 'prodaja'] },
  // računovodstvo račune izda in popravi, briše pa jih le administrator (revizijska sled)
  invoices: { delete: ['admin'] },
  // monter vračilo vpiše, knjiži pa pisarna; prijavo vpiše, rešuje pa pisarna
  material_returns: { update: ['admin', 'prodaja'], delete: ['admin', 'prodaja'] },
  warranty_claims: { update: ['admin', 'prodaja'], delete: ['admin', 'prodaja'] },
};
  const can = (res, act) => {
    if (USER.role === 'admin') return true;
    if (!POLICY[res]) return false;
    if (act === 'read') return POLICY[res].read.indexOf(USER.role) >= 0;
    const narrow = NARROW[res] && NARROW[res][act];
    if (narrow) return narrow.indexOf(USER.role) >= 0;
    return POLICY[res].write.indexOf(USER.role) >= 0;
  };

  function scopeList(res, rows) {
    if (USER.role !== 'monter') return rows;
    if (res === 'schedule') return rows.filter((r) => String(r.crew || '').toLowerCase().indexOf(String(USER.name).toLowerCase()) >= 0);
    if (res === 'materials') return rows.map((r) => { const o = { ...r }; delete o.price; delete o.cost; return o; });
    if (res === 'time_entries' || res === 'field_reports') return rows.filter((r) => String(r.crew || '').toLowerCase().indexOf(String(USER.name).toLowerCase()) >= 0);
    if (res === 'material_returns' || res === 'warranty_claims') {
      const ids = DB.schedule.filter(r => String(r.crew || '').toLowerCase().includes(String(USER.name).toLowerCase())).map(r => Number(r.project_id));
      return rows.filter(r => ids.includes(Number(r.project_id)) || String(r.created_by || '').toLowerCase() === String(USER.name).toLowerCase());
    }
    if (res === 'field_messages') {
      const me = String(USER.name).toLowerCase();
      return rows.filter((r) => String(r.user_name || '').toLowerCase() === me);
    }
    if (res === 'sketches' || res === 'measurements') {
      const me = String(USER.name).toLowerCase();
      return rows.filter((r) => r.created_by && String(r.created_by).toLowerCase() === me);
    }
    if (res === 'projects') {
      const ids = DB.schedule.filter((r) => String(r.crew || '').toLowerCase().indexOf(String(USER.name).toLowerCase()) >= 0)
        .map((r) => Number(r.project_id));
      return rows.filter((r) => ids.indexOf(Number(r.id)) >= 0).map((r) => { const o = { ...r }; delete o.budget; return o; });
    }
    if (res === 'clients') {
      const projIds = DB.schedule.filter((r) => String(r.crew || '').toLowerCase().indexOf(String(USER.name).toLowerCase()) >= 0)
        .map((r) => Number(r.project_id));
      const cIds = DB.projects.filter((p) => projIds.indexOf(Number(p.id)) >= 0).map((p) => Number(p.client_id));
      return rows.filter((r) => cIds.indexOf(Number(r.id)) >= 0);
    }
    return rows;
  }

  function validateFieldWrite(res, b, existing) {
    if (USER.role !== 'monter' || ['field_messages','field_reports','material_returns','warranty_claims','measurements','sketches'].indexOf(res) < 0) return '';
    const own = String(USER.name || '').trim().toLowerCase();
    const contains = (v) => !!own && String(v || '').toLowerCase().includes(own);
    const ref = (k) => { const v = b[k] !== undefined ? b[k] : existing && existing[k]; if (v === '' || v == null) return null; const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : NaN; };
    let pid = ref('project_id');
    const sid = ['field_messages','field_reports'].includes(res) ? ref('schedule_id') : null;
    const rid = res === 'material_returns' ? ref('report_id') : null;
    const cid = res === 'warranty_claims' ? ref('client_id') : null;
    if ([pid,sid,rid,cid].some(Number.isNaN)) return 'Povezava do zapisa ni veljavna.';
    let schedule = null;
    if (sid) { schedule = DB.schedule.find(x => x.id === sid); if (!schedule || !contains(schedule.crew)) return 'Do izbranega termina nimate dostopa.'; const p = schedule.project_id ? Number(schedule.project_id) : null; if (pid && pid !== p) return 'Termin in projekt se ne ujemata.'; pid = p; b.project_id = pid; }
    if (rid) { const report = DB.field_reports.find(x => x.id === rid); if (!report || !contains(report.crew)) return 'Do izbranega poročila nimate dostopa.'; const p = report.project_id ? Number(report.project_id) : null; if (pid && pid !== p) return 'Poročilo in projekt se ne ujemata.'; pid = p; b.project_id = pid; }
    let project = null;
    if (pid) { project = DB.projects.find(x => x.id === pid); if (!project || !DB.schedule.some(x => Number(x.project_id) === pid && contains(x.crew))) return 'Do izbranega projekta nimate dostopa.'; }
    if (res === 'warranty_claims' && cid) {
      if (project && Number(project.client_id) !== cid) return 'Kupec in projekt se ne ujemata.';
      if (!project && !DB.projects.some(p => Number(p.client_id) === cid && DB.schedule.some(x => Number(x.project_id) === p.id && contains(x.crew)))) return 'Do izbranega kupca nimate dostopa.';
    }
    if (res === 'field_reports') { if (b.invoice_id !== undefined && String(b.invoice_id || '') !== String((existing && existing.invoice_id) || '')) return 'Povezavo z računom ureja pisarna.'; b.crew = schedule ? schedule.crew : existing ? existing.crew : USER.name; }
    if (res === 'measurements' || res === 'sketches') {
      for (const f of ['drawing_id','quote_id']) if (b[f] !== undefined && String(b[f] || '') !== String((existing && existing[f]) || '')) return 'Povezave s ponudbo in načrtom ureja pisarna.';
      b.created_by = existing ? existing.created_by : USER.name;
    }
    return '';
  }

  // kode za »shrani in nadaljuj« preživijo osvežitev strani (demo brez strežnika)
  const RESUME_LS = 'roksal-monter-resume-v1';
  function saveResume() { try { localStorage.setItem(RESUME_LS, JSON.stringify(DB.monter_resume)); } catch (e) {} }
  (function loadResume() {
    try {
      const saved = JSON.parse(localStorage.getItem(RESUME_LS) || 'null');
      if (Array.isArray(saved) && saved.length) DB.monter_resume = saved;
    } catch (e) {}
  })();

  function handle(method, url, body) {
    const u = new URL(url, 'http://local');
    const parts = u.pathname.replace(/^\\/api\\/?/, '').split('/').filter(Boolean);
    const b = body || {};

    if (parts[0] === 'auth' && parts[1] === 'login') {
      const email = String(b.email || '').trim().toLowerCase();
      const ok = ['rok@roksal.si', 'nina@roksal.si', 'petra@roksal.si', 'igor@roksal.si'].includes(email) && b.password === 'demo123';
      if (!ok) return [401, { error: 'Napačen e-poštni naslov ali geslo. (Demo: rok@roksal.si / demo123)' }];
      const names = { 'rok@roksal.si': 'Rok Sal', 'nina@roksal.si': 'Nina Zupan', 'petra@roksal.si': 'Petra Horvat', 'igor@roksal.si': 'Igor Lozar' };
      const roles = { 'rok@roksal.si': 'admin', 'nina@roksal.si': 'prodaja', 'petra@roksal.si': 'racunovodja', 'igor@roksal.si': 'monter' };
      const user = { id: 1, name: names[email], email, role: roles[email], color: '#b45309' };
      Object.assign(USER, user);
      return [200, { token: 'demo-token', user }];
    }
    if (parts[0] === 'auth' && parts[1] === 'me') return [200, USER];
    if (parts[0] === 'dashboard') {
      if (USER.role === 'monter') {
        const like = String(USER.name).toLowerCase();
        const mine = DB.schedule.filter((r) => String(r.crew || '').toLowerCase().indexOf(like) >= 0);
        const today = new Date().toISOString().slice(0, 10);
        return [200, {
          role: 'monter',
          stats: {
            mojiTermini: mine.filter((r) => r.date >= today).length,
            taTeden: mine.filter((r) => r.date >= today && r.date <= new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10)).length,
            tece: DB.time_entries.filter((t) => !t.ended_at && t.schedule_id && mine.some((m) => m.id === t.schedule_id)).length,
            opravljeni: mine.filter((r) => r.status === 'opravljeno').length,
          },
          upcoming: mine.filter((r) => r.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 8)
            .map((r) => { const p = DB.projects.find((x) => x.id === Number(r.project_id)) || {}; const c = DB.clients.find((x) => x.id === Number(p.client_id)) || {};
              return { ...r, project_title: p.title || null, project_address: p.address || '', client_name: c.name || null, client_phone: c.phone || '' }; }),
          lowStock: DB.materials.filter((m) => Number(m.stock) <= Number(m.min_stock)).slice(0, 5).map((m) => { const o = { ...m }; delete o.price; delete o.cost; return o; }),
          activity: [], pipeline: [], recentProjects: [],
        }];
      }
      return [200, dashboard()];
    }
    if (parts[0] === 'digest' && !parts[1]) return USER.role === 'monter' ? [403, { error: 'Za to vlogo ni dovoljenja.' }] : [200, demoDigest()];
    if (parts[0] === 'digest' && parts[1] === 'send') {
      if (!can('notifications', 'write')) return [403, { error: 'Za to vlogo ni dovoljenja.' }];
      const d = demoDigest();
      const t = demoDigestText(d);
      const recipient = String(b.recipient || USER.email || '').trim();
      if (!/^[^@ ]+@[^@ ]+[.][a-z]{2,}$/i.test(recipient)) return [400, { error: 'Vnesite veljaven e-poštni naslov.' }];
      const now2 = now();
      DB.notifications.unshift({ id: nextId++, schedule_id: null, project_id: null, client_id: null, channel: 'email',
        template: 'dnevni_povzetek', recipient, subject: t.subject, body: t.body, status: 'demo', error: '',
        sent_at: now2, sent_by: USER.name, created_at: now2 });
      log('pošlje dnevni povzetek na ' + recipient);
      return [201, { ok: true, recipient, subject: t.subject, body: t.body, delivered: 'demo', channel: 'demo', error: '', digest: d,
        notification: DB.notifications[0] }];
    }
    // v3.28: shrani in nadaljuj — koda (v demo načinu shranjena v telefonu)
    if (parts[0] === 'monter' && parts[1] === 'resume') {
      if (!['admin', 'prodaja', 'monter'].includes(USER.role)) return [403, { error: 'Za to vlogo ni dovoljenja.' }];
      const norm = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const key6 = (v) => { const n = norm(v); return n.length === 6 ? n.slice(0, 3) + '-' + n.slice(3) : ''; };
      if (method === 'GET' && parts[2]) {
        const c = key6(parts[2]);
        if (!c) return [400, { error: 'Koda ima 6 znakov, na primer K7M-4Q2.' }];
        const row = DB.monter_resume.find((x) => x.code === c);
        if (!row) return [404, { error: 'Te kode ni v pisarni — preveri črke in poskusi znova.' }];
        row.used_at = now();
        saveResume();
        return [200, row];
      }
      if (method === 'GET') {
        return [200, DB.monter_resume.slice().sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))).slice(0, 12)
          .map((x) => { const o = { ...x }; delete o.payload; return o; })];
      }
      if (method === 'POST') {
        const payload = typeof b.payload === 'string' ? b.payload : JSON.stringify(b.payload || {});
        if (!payload || payload === '{}') return [400, { error: 'Ni podatkov za shranjevanje.' }];
        if (payload.length > 20000) return [413, { error: 'Preveč podatkov za eno kodo (največ 20 kB).' }];
        const stamp2 = now();
        const given = key6(b.code);
        const have = given ? DB.monter_resume.find((x) => x.code === given) : null;
        if (have) {
          have.payload = payload; have.title = String(b.title || have.title || ''); have.system = String(b.system || have.system || '');
          have.updated_at = stamp2; saveResume();
          return [200, { ...have }];
        }
        const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let code = '';
        for (let t = 0; t < 10 && !code; t++) {
          let raw = '';
          for (let i = 0; i < 6; i++) raw += ABC[Math.floor(Math.random() * ABC.length)];
          const c = raw.slice(0, 3) + '-' + raw.slice(3);
          if (!DB.monter_resume.some((x) => x.code === c)) code = c;
        }
        const row = { id: nextId++, code, title: String(b.title || '').slice(0, 120), system: String(b.system || '').slice(0, 30),
          payload, user_name: USER.name, user_id: USER.id || null, created_at: stamp2, updated_at: stamp2, used_at: '' };
        DB.monter_resume.unshift(row);
        saveResume();
        log('shrani izmero s kodo ' + code);
        return [201, row];
      }
    }
    if (parts[0] === 'search') {
      const q = (u.searchParams.get('q') || '').trim().toLowerCase();
      if (!q) return [200, { projects: [], clients: [], quotes: [] }];
      if (q.length > 200) return [400, { error: 'Iskalni niz je predolg.' }];
      const has = (v) => String(v || '').toLowerCase().includes(q);
      const projects = can('projects', 'read') ? scopeList('projects', DB.projects).filter((p) => has(p.title) || has(p.address) || has(clientName(p.client_id))).sort((a, b) => b.id - a.id).slice(0, 6).map((p) => ({ id: p.id, title: p.title, status: p.status, address: p.address, client_name: clientName(p.client_id) })) : [];
      const clients = can('clients', 'read') ? scopeList('clients', DB.clients).filter((c) => has(c.name) || has(c.city)).sort((a, b) => b.id - a.id).slice(0, 6).map((c) => ({ id: c.id, name: c.name, city: c.city, phone: c.phone })) : [];
      const quotes = can('quotes', 'read') ? DB.quotes.filter((x) => has(x.number)).sort((a, b) => b.id - a.id).slice(0, 6).map((x) => ({ id: x.id, number: x.number, status: x.status, total: quoteTotal(x.items) })) : [];
      return [200, { projects, clients, quotes }];
    }
    if (parts[0] === 'quotes' && parts[1] && parts[2] === 'send') {
      if (!can('quotes', 'write')) return [403, { error: 'Za to vlogo ni dovoljenja.' }];
      const q = DB.quotes.find((x) => x.id === Number(parts[1]));
      if (!q) return [404, { error: 'Ponudba ni najdena.' }];
      const client = DB.clients.find((c) => c.id === Number(q.client_id)) || {};
      const recipient = String(b.recipient || client.email || '').trim();
      if (!/^[^@ ]+@[^@ ]+[.][a-z]{2,}$/i.test(recipient)) return [400, { error: 'Vnesite veljaven e-poštni naslov prejemnika.' }];
      if (!q.accept_token) q.accept_token = token();
      const now2 = now();
      const path = '/potrditev.html?t=' + q.accept_token;
      let body2 = String(b.body || '').split('(povezava se ustvari ob pošiljanju)').join(path);
      if (!body2.includes(path)) body2 += '\\n\\nPovezava: ' + path;
      DB.notifications.unshift({ id: nextId++, schedule_id: null, project_id: q.project_id || null, client_id: q.client_id || null,
        channel: 'email', template: 'ponudba', recipient, subject: String(b.subject || ('Ponudba ' + q.number + ' – Roksal')),
        body: body2, status: 'demo', error: '', sent_at: now2, sent_by: USER.name, created_at: now2 });
      log('zabeleži poskus ponudbe ' + q.number + ' na ' + recipient + ' (demo)');
      return [201, { quote: decorate('quotes', [q])[0], delivered: 'demo', link: '/potrditev.html?t=' + q.accept_token, token: q.accept_token }];
    }
    // v3.14: javna povezava na risbo (QR na papirju) — demo
    if (parts[0] === 'drawings' && parts[1] && parts[2] === 'share') {
      const d = DB.drawings.find((x) => x.id === Number(parts[1]));
      if (!d) return [404, { error: 'Načrt ni najden.' }];
      if (!d.public_token) d.public_token = token();
      return [200, { token: d.public_token, path: '/risba.html?t=' + d.public_token, url: '', rev: Number(d.rev) || 1 }];
    }
    if (parts[0] === 'public' && parts[1] === 'drawing' && parts[2]) {
      const d = DB.drawings.find((x) => x.public_token === String(parts[2]));
      if (!d) return [404, { error: 'Povezava ni veljavna.' }];
      const mm = d.measurement_id ? DB.measurements.find((x) => x.id === Number(d.measurement_id)) : null;
      const proj = d.project_id ? DB.projects.find((x) => x.id === Number(d.project_id)) : null;
      const cli = proj ? DB.clients.find((c) => c.id === Number(proj.client_id)) : null;
      const revLog = Array.isArray(d.rev_log) ? d.rev_log : [];
      return [200, {
        id: d.id, title: d.title, system: d.system, status: d.status, rev: Number(d.rev) || 1,
        rev_log: revLog, issued_at: d.issued_at || '', updated_at: d.updated_at || '',
        length_cm: Number(d.length_cm) || 0, height_cm: Number(d.height_cm) || 0,
        post_spacing: Number(d.post_spacing) || 0, post_size: Number(d.post_size) || 0,
        board_w: Number(d.board_w) || 0, board_gap: Number(d.board_gap) || 0, board_dir: d.board_dir || 'vzdolz',
        segments: typeof d.segments === 'string' ? JSON.parse(d.segments || '[]') : (d.segments || []),
        notes: d.notes || '', project_title: proj ? proj.title : '', project_address: proj ? (proj.address || '') : '',
        client_name: cli ? cli.name : '',
        measurement: mm ? { title: mm.title, accuracy_pct: Number(mm.accuracy_pct) || 0, checked_at: mm.checked_at || '', length_basis: mm.length_basis || 'obseg' } : null,
        valid: ['izdan', 'izdelava', 'zakljucen'].indexOf(String(d.status)) >= 0 && !!d.issued_at,
      }];
    }
    if (parts[0] === 'drawings' && parts[1] && parts[2] === 'announce') {
      if (!can('drawings', 'write')) return [403, { error: 'Za to vlogo ni dovoljenja.' }];
      const d = DB.drawings.find((x) => x.id === Number(parts[1]));
      if (!d) return [404, { error: 'Načrt ni najden.' }];
      const kind = String((b && b.kind) || 'revizija');
      const changes = Array.isArray(b && b.changes) ? b.changes : [];
      const rev = Number(d.rev) || 1;
      const proj = d.project_id ? DB.projects.find((x) => x.id === Number(d.project_id)) : null;
      const now2 = now();
      const subject = kind === 'izdaja' ? ('Načrt izdan: ' + d.title + ' R' + rev) : ('Nova revizija R' + rev + ': ' + d.title);
      const body2 = kind === 'izdaja'
        ? ('Delavnica in monter: načrt »' + d.title + '« je izdan v izdelavo kot R' + rev + '. Prejšnje revizije ne veljajo.')
        : ('Delavnica in monter: načrt »' + d.title + '« je dobil revizijo R' + rev + (changes.length ? (' — spremenjeno: ' + changes.join(', ')) : '') + '.');
      DB.notifications.unshift({ id: nextId++, schedule_id: null, project_id: d.project_id || null,
        client_id: proj ? proj.client_id || null : null, channel: 'interno',
        template: kind === 'izdaja' ? 'risba_izdana' : 'risba_revizija', recipient: 'delavnica + monter',
        subject: subject, body: body2, status: 'sent', error: '', sent_at: now2, sent_by: USER.name, created_at: now2 });
      return [201, { notification: DB.notifications[0] }];
    }
    if (parts[0] === 'quotes' && parts[1] && parts[2] === 'share') {
      if (!can('quotes', 'write')) return [403, { error: 'Za to vlogo ni dovoljenja.' }];
      const q = DB.quotes.find((x) => x.id === Number(parts[1]));
      if (!q) return [404, { error: 'Ponudba ni najdena.' }];
      if (!q.accept_token) { q.accept_token = token(); q.viewed_at = q.viewed_at || ''; }
      return [200, {
        token: q.accept_token, path: '/potrditev.html?t=' + q.accept_token, url: '',
        accepted: !!q.accepted_at, accepted_at: q.accepted_at || '', accepted_by: q.accepted_by || '',
        accepted_ip: q.accepted_ip || '', viewed_at: q.viewed_at || '', has_sig: !!q.accepted_sig,
      }];
    }
    // v3.11: opomnik ponudbi brez odgovora
    if (parts[0] === 'quotes' && parts[1] && parts[2] === 'remind') {
      if (!can('quotes', 'update')) return [403, { error: 'Za to vlogo ni dovoljenja.' }];
      const q = DB.quotes.find((x) => x.id === Number(parts[1]));
      if (!q) return [404, { error: 'Ponudba ni najdena.' }];
      if (['sprejeto', 'zavrnjeno'].indexOf(q.status) >= 0) return [409, { error: 'Ponudba je zaključena — opomnika ni več smiselno pošiljati.' }];
      const client = DB.clients.find((c) => c.id === Number(q.client_id)) || {};
      const recipient = String(b.recipient || client.email || '').trim();
      if (!recipient) return [400, { error: 'Stranka nima e-pošte — vnesite naslov.' }];
      if (!q.accept_token) q.accept_token = token();
      const path = '/potrditev.html?t=' + q.accept_token;
      const now2 = now();
      const subject = String(b.subject || ('Opomnik: ponudba ' + q.number + ' vas čaka'));
      let body2 = String(b.body || '').split('[TU-BO-POVEZAVA]').join(path).split('TU-BO-POVEZAVA').join(path);
      if (!body2.includes(path)) body2 += '\\n\\nPovezava: ' + path;
      DB.notifications.unshift({ id: nextId++, schedule_id: null, project_id: q.project_id || null, client_id: q.client_id || null,
        channel: 'email', template: 'ponudba_opomnik', recipient, subject, body: body2, status: 'demo', error: '',
        sent_at: now2, sent_by: USER.name, created_at: now2 });
      log('pošlje opomnik za ponudbo ' + q.number + ' na ' + recipient);
      return [201, { ok: true, kind: 'opomnik', token: q.accept_token, url: path, path, recipient, subject, body: body2,
        sms: ('Roksal: ponudba ' + q.number + ' čaka na odgovor. ' + path).slice(0, 300),
        delivered: 'demo', channel: 'demo', error: '', reminded_at: q.reminded_at || '', reminder_count: Number(q.reminder_count || 0) }];
    }
    // v3.11: ponovno pošiljanje obvestila (v samostojni različici le zabeležimo)
    if (parts[0] === 'notifications' && parts[1] && parts[2] === 'resend') {
      if (!can('notifications', 'write')) return [403, { error: 'Za to vlogo ni dovoljenja.' }];
      const rec = DB.notifications.find((n) => n.id === Number(parts[1]));
      if (!rec) return [404, { error: 'Obvestilo ni najdeno.' }];
      rec.status = 'demo'; rec.error = ''; rec.sent_at = now(); rec.sent_by = USER.name;
      log('znova pošlje obvestilo »' + String(rec.subject || '').slice(0, 50) + '« na ' + rec.recipient);
      return [200, { ok: true, delivered: 'demo', channel: 'demo', error: '', sent_at: rec.sent_at }];
    }
    // v3.9: obvestilo stranki iz garancijske prijave (samostojna različica — brez pošte)
    if (parts[0] === 'warranty_claims' && parts[1] && parts[2] === 'notify') {
      if (!can('warranty_claims', 'update')) return [403, { error: 'Za to vlogo ni dovoljenja.' }];
      const c = DB.warranty_claims.find((x) => x.id === Number(parts[1]));
      if (!c) return [404, { error: 'Prijava ni najdena.' }];
      const client = DB.clients.find((x) => x.id === Number(c.client_id)) || {};
      const recipient = String(b.recipient || client.email || '').trim();
      if (!recipient) return [400, { error: 'Stranka nima e-pošte — vnesite naslov.' }];
      if (!c.notify_token) c.notify_token = token();
      const path = '/prijava.html?t=' + c.notify_token;
      const kind = b.kind === 'opomnik' ? 'opomnik' : 'obvestilo';
      const subject = String(b.subject || (kind === 'opomnik'
        ? 'Opomnik: garancijska prijava ' + c.number + ' je v obdelavi'
        : 'Garancijska prijava ' + c.number + ' – Roksal'));
      let body2 = String(b.body || '').split('[TU-BO-POVEZAVA]').join(path).split('TU-BO-POVEZAVA').join(path);
      if (!body2.includes(path)) body2 += '\\n\\nPovezava: ' + path;
      const now2 = now();
      DB.notifications.unshift({ id: nextId++, schedule_id: null, project_id: c.project_id || null, client_id: c.client_id || null,
        channel: 'email', template: kind === 'opomnik' ? 'garancija_opomnik' : 'garancija', recipient, subject, body: body2,
        status: 'demo', error: '', sent_at: now2, sent_by: USER.name, created_at: now2 });
      log((kind === 'opomnik' ? 'pošlje opomnik stranki za prijavo ' : 'pošlje obvestilo o prijavi ') + c.number + ' na ' + recipient);
      return [201, { ok: true, kind, token: c.notify_token, url: path, path, recipient, subject, body: body2,
        sms: ('Roksal: prijava ' + c.number + '. ' + path).slice(0, 300),
        delivered: 'demo', channel: 'demo', error: '', notified_at: c.notified_at || '',
        reminded_at: c.reminded_at || '', reminder_count: Number(c.reminder_count || 0) }];
    }
    if (parts[0] === 'purchase_orders') {
      if (!can('purchase_orders', method === 'GET' ? 'read' : 'write')) return [403, { error: 'Za to vlogo ni dovoljenja.' }];
      const poItems = (id) => DB.purchase_order_items.filter((i) => i.po_id === Number(id));
      const withItems = (po) => {
        if (!po) return po;
        const items = poItems(po.id);
        const sup = DB.suppliers.find((x) => x.id === Number(po.supplier_id)) || {};
        const pr = DB.projects.find((x) => x.id === Number(po.project_id)) || {};
        const dr = DB.drawings.find((x) => x.id === Number(po.drawing_id)) || {};
        const total = items.reduce((s2, i) => s2 + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
        const openQty = items.reduce((s2, i) => s2 + Math.max(0, (Number(i.qty) || 0) - (Number(i.received_qty) || 0)), 0);
        return { ...po, items, supplier_name: sup.name || null, supplier_email: sup.email || '',
          project_title: pr.title || null, drawing_title: dr.title || null, drawing_rev: dr.rev || null,
          total: Math.round(total * 100) / 100, open_qty: Math.round(openQty * 100) / 100,
          late: !!po.expected_date && po.expected_date < new Date().toISOString().slice(0, 10) && ['prejeto', 'zakljuceno', 'preklicano'].indexOf(po.status) < 0 };
      };
      const nextNo = () => {
        const y = new Date().getFullYear();
        const max = DB.purchase_orders.filter((p) => String(p.number || '').indexOf('NAR-' + y + '-') === 0)
          .reduce((m, p) => Math.max(m, Number(String(p.number).split('-')[2]) || 0), 0);
        return 'NAR-' + y + '-' + String(max + 1).padStart(3, '0');
      };
      if (!parts[1]) {
        if (method === 'GET') return [200, DB.purchase_orders.slice().sort((a, b) => b.id - a.id).map(withItems)];
        const key = b.request_key;
        const signature = JSON.stringify({ ...b, request_key: undefined });
        if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{16,100}$/.test(key)) return [400, { error: 'Manjka ključ naročilnice.' }];
        if (creationRequests.has(key)) {
          const prior = creationRequests.get(key);
          return prior.signature === signature ? [201, clone(prior.response)] : [409, { error: 'Ključ naročilnice je že uporabljen za druge podatke.' }];
        }
        const items = Array.isArray(b.items) ? b.items : [];
        if (!items.length || items.length > 500 || (b.status && b.status !== 'osnutek') || items.some((i) => !i || !String(i.name || '').trim() || !Number.isFinite(Number(i.qty)) || Number(i.qty) <= 0 || !Number.isFinite(Number(i.price || 0)) || Number(i.price || 0) < 0 || (i.material_id && !DB.materials.some((m) => m.id === Number(i.material_id))))) return [400, { error: 'Preverite postavke, količine in cene naročilnice.' }];
        if (b.supplier_id && !DB.suppliers.some((x) => x.id === Number(b.supplier_id)) || b.project_id && !DB.projects.some((x) => x.id === Number(b.project_id)) || b.drawing_id && !DB.drawings.some((x) => x.id === Number(b.drawing_id))) return [400, { error: 'Povezanega podatka ni mogoče najti.' }];
        if (b.number && DB.purchase_orders.some((p) => p.number === b.number)) return [409, { error: 'Številka naročilnice že obstaja.' }];
        const po = { id: nextId++, number: b.number || nextNo(), supplier_id: b.supplier_id || null,
          project_id: b.project_id || null, drawing_id: b.drawing_id || null, status: 'osnutek',
          expected_date: b.expected_date || '', ordered_at: '', received_at: '', note: b.note || '', created_at: now() };
        DB.purchase_orders.unshift(po);
        items.forEach((i) => DB.purchase_order_items.push({ id: nextId++, po_id: po.id, material_id: i.material_id || null,
          name: String(i.name || 'Postavka'), sku: String(i.sku || ''), unit: String(i.unit || 'kos'),
          qty: Number(i.qty), price: Number(i.price) || 0, received_qty: 0, note: String(i.note || '') }));
        log('pripravi naročilnico ' + po.number);
        const response = clone(withItems(po)); creationRequests.set(key, { signature, response });
        return [201, response];
      }
      const po = DB.purchase_orders.find((p) => p.id === Number(parts[1]));
      if (!po) return [404, { error: 'Naročilnica ni najdena.' }];
      if (method === 'GET') return [200, withItems(po)];
      if (method === 'DELETE') {
        if (po.status !== 'osnutek' || poItems(po.id).some((i) => Number(i.received_qty) > 0)) return [409, { error: 'Brišete lahko le osnutek brez prevzetega blaga.' }];
        DB.purchase_orders = DB.purchase_orders.filter((p) => p.id !== po.id);
        DB.purchase_order_items = DB.purchase_order_items.filter((i) => i.po_id !== po.id);
        log('izbriše naročilnico ' + po.number);
        return [200, { ok: true }];
      }
      if (method === 'PUT') {
        if (po.status !== 'osnutek' || poItems(po.id).some((i) => Number(i.received_qty) > 0)) return [409, { error: 'Urejati je mogoče le osnutek brez prevzetega blaga.' }];
        if (b.items !== undefined && (!Array.isArray(b.items) || !b.items.length || b.items.length > 500 || b.items.some((i) => !i || !Number.isFinite(Number(i.qty)) || Number(i.qty) <= 0 || !Number.isFinite(Number(i.price || 0)) || Number(i.price || 0) < 0 || Number(i.received_qty || 0) !== 0))) return [400, { error: 'Preverite postavke naročilnice.' }];
        if (Array.isArray(b.items)) {
          DB.purchase_order_items = DB.purchase_order_items.filter((i) => i.po_id !== po.id);
          b.items.forEach((i) => DB.purchase_order_items.push({ id: nextId++, po_id: po.id, material_id: i.material_id || null, name: String(i.name || 'Postavka'), sku: String(i.sku || ''), unit: String(i.unit || 'kos'), qty: Number(i.qty), price: Number(i.price || 0), received_qty: 0, note: String(i.note || '') }));
        }
        ['supplier_id', 'project_id', 'drawing_id', 'expected_date', 'note'].forEach((f) => { if (b[f] !== undefined) po[f] = b[f]; });
        log('uredi osnutek naročilnice ' + po.number);
        return [200, withItems(po)];
      }
      if (parts[2] === 'issue') {
        if (po.status !== 'osnutek') return [409, { error: 'Označite lahko le osnutek naročilnice.' }];
        po.status = 'poslano'; po.ordered_at = now();
        log('označi naročilnico ' + po.number + ' kot poslano');
        return [200, withItems(po)];
      }
      if (parts[2] === 'receive') {
        const key = b.request_key, lines = Array.isArray(b.lines) ? b.lines : [];
        if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{16,100}$/.test(key)) return [400, { error: 'Manjka ključ prevzema.' }];
        const signature = JSON.stringify({ order: po.id, lines: lines.map((l) => ({ id: Number(l.id), qty: Number(l.qty) })).sort((a, b) => a.id - b.id) });
        if (receiptRequests.has(key)) {
          const prior = receiptRequests.get(key);
          return prior.signature === signature ? [200, clone(prior.response)] : [409, { error: 'Ključ je že uporabljen za druge podatke.' }];
        }
        if (['preklicano', 'zakljuceno', 'prejeto'].indexOf(po.status) >= 0) return [409, { error: 'Naročilnica je zaprta.' }];
        if (!lines.length || lines.length > 500) return [400, { error: 'Vnesite postavke za prevzem.' }];
        const seen = new Set(), prepared = [];
        for (const l of lines) {
          const id = Number(l.id), q = Number(l.qty);
          if (!Number.isSafeInteger(id) || id <= 0 || !Number.isFinite(q) || q < 0 || seen.has(id)) return [400, { error: 'Preverite postavke in količine prevzema.' }];
          seen.add(id);
          const it = DB.purchase_order_items.find((x) => x.id === id && x.po_id === po.id);
          if (!it) return [400, { error: 'Postavka ne pripada tej naročilnici.' }];
          if (q > Number(it.qty) - Number(it.received_qty) + 1e-9) return [409, { error: 'Količina presega preostanek.' }];
          const mat = it.material_id && DB.materials.find((x) => x.id === Number(it.material_id));
          if (it.material_id && !mat) return [409, { error: 'Materiala ni več v skladišču.' }];
          prepared.push({ it, mat, q });
        }
        let took = 0;
        for (const x of prepared) { x.it.received_qty = Number(x.it.received_qty) + x.q; if (x.mat) x.mat.stock = Number(x.mat.stock) + x.q; took += x.q; }
        if (!took) return [400, { error: 'Vnesite količino za vsaj eno postavko.' }];
        po.status = poItems(po.id).every((i) => Number(i.received_qty) >= Number(i.qty)) ? 'prejeto' : 'delno_prejeto';
        po.received_at = now();
        log('prevzame ' + took + ' na ' + po.number);
        const response = clone(withItems(po));
        receiptRequests.set(key, { signature, response });
        return [200, response];
      }
      if (parts[2] === 'close') { if (po.status !== 'prejeto' || !poItems(po.id).length || poItems(po.id).some((i) => Number(i.received_qty || 0) < Number(i.qty || 0))) return [409, { error: 'Zaključiti je mogoče le v celoti prejeto naročilnico.' }]; po.status = 'zakljuceno'; log('zaključi naročilnico ' + po.number); return [200, withItems(po)]; }
      if (parts[2] === 'cancel') { if (['osnutek', 'poslano', 'delno_prejeto'].indexOf(po.status) < 0) return [409, { error: 'Preklicati je mogoče le odprto naročilnico.' }]; po.status = 'preklicano'; log('prekliče ostanek naročilnice ' + po.number); return [200, withItems(po)]; }
      return [400, { error: 'Neznana akcija naročilnice.' }];
    }
    if (parts[0] === 'schedule' && parts[1] && (parts[2] === 'start' || parts[2] === 'stop')) {
      const ev = DB.schedule.find((x) => x.id === Number(parts[1]));
      if (!ev) return [404, { error: 'Termin ni najden.' }];
      const open = DB.time_entries.find((t) => t.schedule_id === ev.id && !t.ended_at);
      if (USER.role === 'monter' && String(ev.crew || '').toLowerCase().indexOf(String(USER.name).toLowerCase()) < 0) {
        return [403, { error: 'Ta termin ni vaš.' }];
      }
      if (parts[2] === 'start') {
        if (open) return [200, { ...open, running: true, existing: true }];
        const row = { id: nextId++, schedule_id: ev.id, project_id: ev.project_id || null,
          crew: String(b.crew || ev.crew || ''), started_at: now(), ended_at: '', minutes: 0, note: '', created_at: now() };
        DB.time_entries.unshift(row);
        if (ev.status === 'planirano') ev.status = 'v_teku';
        log('začne meriti čas na terminu »' + ev.title + '«');
        return [201, { ...row, running: true }];
      }
      if (!open) return [400, { error: 'Na tem terminu čas ni zagnan.' }];
      open.ended_at = now();
      open.minutes = Math.max(1, Math.round((new Date(open.ended_at.replace(' ', 'T')) - new Date(String(open.started_at).replace(' ', 'T'))) / 60000));
      if (ev.status === 'v_teku') ev.status = 'planirano';
      const total = DB.time_entries.filter((t) => t.schedule_id === ev.id).reduce((s2, t) => s2 + (Number(t.minutes) || 0), 0);
      log('zaključi merjenje časa na terminu »' + ev.title + '« (' + (open.minutes / 60).toFixed(1).replace('.', ',') + ' h)');
      return [200, { ...open, running: false, total_minutes: total }];
    }
    if (parts[0] === 'schedule' && parts[1] && parts[2] === 'notify') {
      const ev = DB.schedule.find((x) => x.id === Number(parts[1]));
      if (!ev) return [404, { error: 'Termin ni najden.' }];
      const channel = b.channel === 'email' ? 'email' : 'sms';
      const rec = {
        id: nextId++, schedule_id: ev.id, project_id: ev.project_id || null, client_id: null,
        channel, template: String(b.template || ''), recipient: String(b.recipient || ''),
        subject: channel === 'email' ? String(b.subject || '') : '', body: String(b.body || ''),
        status: 'demo', error: '', sent_at: now(), sent_by: USER.name, created_at: now(),
      };
      if (!rec.recipient) return [400, { error: channel === 'sms' ? 'Vnesite telefonsko številko.' : 'Vnesite e-poštni naslov.' }];
      if (rec.body.trim().length < 5) return [400, { error: 'Sporočilo je prazno.' }];
      DB.notifications.unshift(rec);
      ev.notified_at = rec.sent_at;
      ev.notify_channel = channel;
      log('obvesti stranko (' + (channel === 'sms' ? 'SMS' : 'e-pošta') + ') o terminu »' + ev.title + '« — zabeleženo');
      return [201, { ...rec, delivered: 'demo', schedule: { id: ev.id, notified_at: ev.notified_at, notify_channel: ev.notify_channel } }];
    }
    if (parts[0] === 'quotes' && parts[1] && parts[2] === 'revision') {
      if (!can('quotes', 'write')) return [403, { error: 'Za to vlogo ni dovoljenja.' }];
      const src = DB.quotes.find((x) => x.id === Number(parts[1]));
      if (!src) return [404, { error: 'Ponudba ni najdena.' }];
      const group = src.group_no || src.number;
      const rows = DB.quotes.filter((x) => (x.group_no || x.number) === group);
      if (rows.some((r) => r.accepted_at)) return [409, { error: 'Ponudba je že spletno potrjena. Za nov dogovor pripravite novo ponudbo.' }];
      const last = rows.map((r) => r.rev || 'A').sort().pop() || 'A';
      if (last >= 'F') return [400, { error: 'Največ šest različic (A–F).' }];
      const rev = String.fromCharCode(last.charCodeAt(0) + 1);
      const row = {
        id: nextId++, created_at: now(), project_id: src.project_id, client_id: src.client_id,
        number: group + '-' + rev, status: 'osnutek', items: clone(src.items || []), notes: src.notes || '',
        valid_until: src.valid_until || '', group_no: group, rev, variant: String(b.variant || '').trim(), parent_id: src.id,
        accept_token: '', accepted_at: '', accepted_by: '', accepted_ip: '', accepted_sig: '', viewed_at: '',
      };
      DB.quotes.unshift(row);
      log('ustvari različico ' + rev + ' ponudbe ' + group + (row.variant ? ' (' + row.variant + ')' : ''));
      return [201, decorate('quotes', [row])[0]];
    }
    if (parts[0] === 'invoices' && parts[1] && parts[2] === 'pay') {
      const inv = DB.invoices.find((i) => i.id === Number(parts[1]));
      if (!inv) return [404, { error: 'Zapis ni najden.' }];
      inv.status = 'placan'; if (!inv.paid_at) inv.paid_at = now();
      log('označi račun ' + inv.number + ' kot plačan');
      return [200, { ...inv, lateDays: Math.max(0, demoDueDays(inv)) }];
    }
    if (parts[0] === 'finance' && parts[1] === 'config') {
      return [200, { review_url: '', company: FINANCE_COMPANY,
        dunning: [{ level: 1, offset: -3, label: 'prijazen opomnik pred zapadlostjo' },
          { level: 2, offset: 3, label: 'prvi opomnik po zapadlosti' },
          { level: 3, offset: 14, label: 'drugo opozorilo' }] }];
    }
    if (parts[0] === 'invoices' && parts[1] && parts[2] === 'remind' && method === 'POST') {
      if (!can('invoices', 'write')) return [403, { error: 'Za to vlogo ni dovoljenja.' }];
      const inv = DB.invoices.find((i) => i.id === Number(parts[1]));
      if (!inv) return [404, { error: 'Račun ni najden.' }];
      if (inv.status === 'placan') return [409, { error: 'Račun je že plačan — opomnika ni več smiselno pošiljati.' }];
      const level = Number(b.level);
      if ([1, 2, 3].indexOf(level) < 0) return [409, { error: 'Izberite stopnjo opomnika (1–3).' }];
      if (level <= Number(inv.reminder_level || 0)) return [409, { error: 'Stopnja ' + level + ' je že bila poslana.' }];
      const recipient = String(b.recipient || (DB.clients.find((c) => c.id === Number(inv.client_id)) || {}).email || '').trim();
      if (!recipient) return [400, { error: 'Stranka nima e-pošte — vnesite naslov.' }];
      const rec = { id: nextId++, schedule_id: null, project_id: inv.project_id || null, client_id: inv.client_id || null,
        channel: 'email', template: 'racun_opomnik_' + level, recipient, subject: String(b.subject || ''),
        body: String(b.body || ''), status: 'demo', error: '', sent_at: now(), sent_by: USER.name, created_at: now() };
      DB.notifications.unshift(rec);
      inv.reminded_at = now(); inv.reminder_count = Number(inv.reminder_count || 0) + 1; inv.reminder_level = level;
      log('zabeleži ' + level + '. opomnik za račun ' + inv.number);
      return [201, { ok: true, kind: 'opomnik', level, recipient, subject: rec.subject, body: rec.body,
        sms: 'Roksal: račun ' + inv.number + ' — opomnik.', delivered: 'demo', channel: 'demo', error: '',
        invoice: inv, dunning: demoDunning(inv), notification: rec }];
    }
    if (parts[0] === 'invoices' && parts[1] && parts[2] === 'review' && method === 'POST') {
      if (!can('invoices', 'write')) return [403, { error: 'Za to vlogo ni dovoljenja.' }];
      const inv = DB.invoices.find((i) => i.id === Number(parts[1]));
      if (!inv) return [404, { error: 'Račun ni najden.' }];
      if (inv.status !== 'placan') return [409, { error: 'Prošnjo za oceno pošljite po plačilu računa.' }];
      const link = String(b.link || '').trim();
      if (!/^https?:\\/\\/[^\\s]+$/i.test(link)) return [400, { error: 'Povezava do ocen mora biti naslov http(s).' }];
      inv.review_sent_at = now();
      log('zabeleži prošnjo za oceno ob računu ' + inv.number);
      return [201, { ok: true, kind: 'ocena', recipient: String(b.recipient || ''), subject: String(b.subject || ''),
        body: String(b.body || ''), link, delivered: 'demo', channel: 'demo', error: '', review_sent_at: inv.review_sent_at }];
    }
    if (parts[0] === 'clients' && parts[1] && parts[2] === 'statement') {
      const client = DB.clients.find((c) => c.id === Number(parts[1]));
      if (!client) return [404, { error: 'Stranka ni najdena.' }];
      const rows = DB.invoices.filter((i) => Number(i.client_id) === Number(client.id)).map((i) => {
        const paid = String(i.status) === 'placan';
        const paaAt = String(i.paid_at || '').slice(0, 10);
        const due = String(i.due_date || '').slice(0, 10);
        return { id: i.id, number: i.number, kind: i.kind === 'avans' ? 'avans' : 'racun',
          issued_date: i.issued_date || '', due_date: i.due_date || '', paid_at: paaAt,
          amount: Math.round(Number(i.amount || 0) * 100) / 100, status: i.status, paid,
          overdue: paid ? 0 : Math.max(0, demoDueDays(i)), next_level: demoDunning(i).next,
          reminders: Number(i.reminder_count || 0),
          on_time: paid ? Boolean(paaAt && due && paaAt <= due) : null,
          days_to_pay: paid && paaAt ? Math.max(0, Math.round((Date.parse(paaAt + 'T00:00:00Z') - Date.parse(String(i.issued_date || '').slice(0, 10) + 'T00:00:00Z')) / 86400000)) : null };
      });
      const open = rows.filter((r) => !r.paid), paidRows = rows.filter((r) => r.paid);
      const sum = (l) => Math.round(l.reduce((a, r) => a + r.amount, 0) * 100) / 100;
      const dpp = paidRows.filter((r) => r.days_to_pay !== null).map((r) => r.days_to_pay);
      const onTime = paidRows.filter((r) => r.on_time !== null);
      return [200, { client: { id: client.id, name: client.name, address: client.address || '', city: client.city || '', tax_no: client.tax_no || '', email: client.email || '' },
        today: new Date().toISOString().slice(0, 10),
        summary: { izdanih: rows.length, skupaj: sum(rows), placano: sum(paidRows), odprto: sum(open),
          zapadlo: sum(open.filter((r) => r.overdue > 0)), zapadloRacunov: open.filter((r) => r.overdue > 0).length,
          opomini: rows.reduce((a, r) => a + r.reminders, 0), opomnikiZdaj: open.filter((r) => r.next_level > 0).length,
          povprecnoDni: dpp.length ? Math.round((dpp.reduce((a, b2) => a + b2, 0) / dpp.length) * 10) / 10 : null,
          natancnost: onTime.length ? Math.round((onTime.filter((r) => r.on_time).length / onTime.length) * 100) : null,
          najdaljsaZamuda: open.reduce((m, r) => Math.max(m, r.overdue), 0) },
        rows }];
    }
    if (parts[0] === 'material_returns' && parts[1] && parts[2] === 'book' && method === 'POST') {
      if (!can('material_returns', 'update')) return [403, { error: 'Za to vlogo ni dovoljenja.' }];
      const r = DB.material_returns.find((x) => x.id === Number(parts[1]));
      if (!r) return [404, { error: 'Vračilo ni najdeno.' }];
      if (r.status !== 'za_knjizenje') return [409, { error: 'Vračilo je že knjiženo.' }];
      const qty = Number(r.qty);
      if (!Number.isFinite(qty) || qty <= 0) return [400, { error: 'Vračilo mora imeti pozitivno količino.' }];
      const mat = r.material_id && DB.materials.find((m) => m.id === Number(r.material_id));
      if (r.material_id && !mat) return [409, { error: 'Povezanega materiala ni več v skladišču.' }];
      if (mat) mat.stock = Number(mat.stock || 0) + qty;
      r.status = 'knjizeno'; r.booked_at = now(); r.booked_by = USER.name || '';
      log('knjiži vračilo »' + r.name + '«');
      return [200, { ...r }];
    }
    if (parts[0] === 'materials' && parts[1] && parts[2] === 'adjust' && method === 'POST') {
      if (!can('materials', 'write')) return [403, { error: 'Za to vlogo ni dovoljenja.' }];
      const id = Number(parts[1]), delta = Number(b.delta), key = b.request_key;
      if (b.delta === '' || b.delta == null || !Number.isFinite(delta) || delta === 0 || typeof key !== 'string' || !/^[A-Za-z0-9_-]{16,100}$/.test(key)) return [400, { error: 'Neveljavna sprememba ali ključ.' }];
      const prior = stockRequests.get(key);
      if (prior) {
        if (prior.id !== id || prior.delta !== delta || prior.user !== USER.id) return [409, { error: 'Ključ je že uporabljen.' }];
        return [200, scopeList('materials', [{ ...prior.row }])[0]];
      }
      const m = DB.materials.find((x) => x.id === id);
      if (!m) return [404, { error: 'Zapis ni najden.' }];
      if (Number(m.stock) + delta < 0) return [409, { error: 'Sprememba bi povzročila negativno zalogo.' }];
      m.stock = Number(m.stock) + delta;
      stockRequests.set(key, { id, delta, user: USER.id, row: { ...m } });
      log('popravi zalogo ' + m.name);
      return [200, scopeList('materials', [{ ...m }])[0]];
    }

    const cfg = CFG[parts[0]];
    if (!cfg) return [404, { error: 'Neznana pot.' }];
    const list = DB[parts[0]];
    // pravice po vlogah: branje in pisanje ločeno
    const act = method === 'GET' ? 'read' : method === 'POST' ? 'create' : method === 'DELETE' ? 'delete' : 'update';
    if (!can(parts[0], act)) return [403, { error: 'Za to vlogo ni dovoljenja.' }];

    if (method === 'GET' && !parts[1]) return [200, decorate(parts[0], scopeList(parts[0], [...list].sort((a, c) => c.id - a.id)))];
    if (method === 'GET') {
      const row = list.find((r) => r.id === Number(parts[1]));
      const visible = row ? scopeList(parts[0], [row]) : [];
      return visible.length ? [200, decorate(parts[0], visible)[0]] : [404, { error: 'Zapis ni najden.' }];
    }
    if (method === 'POST') {
      const fieldError = validateFieldWrite(parts[0], b, null); if (fieldError) return [403, { error: fieldError }];
      for (const f of cfg.required) {
        if (!b[f] || String(b[f]).trim() === '') {
          const labels = { title: 'Naziv', name: 'Ime', number: 'Številka', date: 'Datum' };
          return [400, { error: 'Polje »' + (labels[f] || f) + '« je obvezno.' }];
        }
      }
      if (parts[0] === 'quotes' && b.project_id && !DB.projects.some(p => p.id === Number(b.project_id))) return [409, { error: 'Povezan projekt ne obstaja več.' }];
      const row = { id: nextId++, created_at: now(), rev: 'A' };
      cfg.fields.forEach((f) => { row[f] = normalize(f, b[f]); });
      if (parts[0] === 'quotes') row.group_no = row.number;
      if (parts[0] === 'field_messages') { row.user_id = USER.id || null; row.user_name = USER.name || ''; row.status = 'novo'; row.resolved_at = null; row.resolved_by = null; }
      // v3.14: načrt, ki nastane kot »izdan«, dobi datum izdaje
      if (parts[0] === 'drawings' && String(row.status) === 'izdan' && !row.issued_at) row.issued_at = new Date().toISOString().slice(0, 10);
      // v3.8: številka garancijske prijave in začetno stanje (kot na strežniku)
      if (parts[0] === 'warranty_claims') {
        const year = new Date().getFullYear();
        if (!row.number) {
          const nums = DB.warranty_claims.map((w) => Number(String(w.number || '').split('-').pop())).filter((n) => Number.isFinite(n));
          row.number = 'GP-' + year + '-' + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0');
        }
        row.status = 'nova';
        row.date = row.date || new Date().toISOString().slice(0, 10);
        row.created_by = USER.name || '';
        row.resolved_at = '';
        row.resolved_by = '';
      }
      if (parts[0] === 'material_returns') {
        row.status = 'za_knjizenje';
        row.created_by = USER.name || '';
        row.booked_at = '';
        row.booked_by = '';
      }
      list.unshift(row);
      log('doda ' + cfg.label + ' »' + (row.title || row.name || row.number) + '«');
      return [201, decorate(parts[0], [row])[0]];
    }
    // Monter lahko ureja samo zapise, ki jih tudi vidi; prazno avtorstvo ni dovoljenje.
    if (USER.role === 'monter' && ['measurements','sketches','field_reports'].includes(parts[0]) && (method === 'PUT' || method === 'DELETE')) {
      const row = list.find(r => r.id === Number(parts[1]));
      if (!row || !scopeList(parts[0], [row]).length) return [404, { error: 'Zapis ni najden.' }];
    }
    if (method === 'PUT') {
      const row = list.find((r) => r.id === Number(parts[1]));
      if (!row) return [404, { error: 'Zapis ni najden.' }];
      const fieldError = validateFieldWrite(parts[0], b, row); if (fieldError) return [403, { error: fieldError }];
      if (parts[0] === 'quotes' && row.accepted_at) return [409, { error: 'Spletno potrjene ponudbe ni mogoče urejati.' }];
      if (parts[0] === 'quotes' && b.project_id && !DB.projects.some(p => p.id === Number(b.project_id))) return [409, { error: 'Povezan projekt ne obstaja več.' }];
      if (parts[0] === 'materials' && Object.prototype.hasOwnProperty.call(b, 'stock')) return [409, { error: 'Zalogo spreminjajte z namenskim popravkom.' }];
      cfg.fields.filter((f) => !(parts[0] === 'materials' && f === 'stock')).forEach((f) => { row[f] = normalize(f, b[f] !== undefined ? b[f] : row[f]); });
      log('uredi ' + cfg.label + ' »' + (row.title || row.name || row.number) + '«');
      return [200, decorate(parts[0], [row])[0]];
    }
    if (method === 'DELETE') {
      const i = list.findIndex((r) => r.id === Number(parts[1]));
      if (i < 0) return [404, { error: 'Zapis ni najden.' }];
      if (parts[0] === 'quotes') {
        const row = list[i], group = row.group_no || row.number;
        if (list.some(r => (r.group_no || r.number) === group && r.accepted_at)) return [409, { error: 'Ponudbe v skupini s spletno potrditvijo ni mogoče izbrisati.' }];
        if (list.some(r => Number(r.parent_id) === Number(row.id))) return [409, { error: 'Ponudbe ni mogoče izbrisati, ker je osnova za druge različice.' }];
      }
      if (parts[0] === 'projects') {
        const refs = [['quotes','ponudbe'],['invoices','računi'],['schedule','termini'],['measurements','izmere'],['sketches','skice'],['drawings','načrti'],['field_reports','poročila'],['field_messages','sporočila'],['time_entries','evidence časa'],['project_costs','stroški'],['purchase_orders','naročilnice'],['material_returns','vračila'],['warranty_claims','garancijske prijave'],['notifications','obvestila']];
        const found = refs.filter(([table]) => (DB[table] || []).some(r => Number(r.project_id) === Number(parts[1]))).map(([,label]) => label);
        if (found.length) return [409, { error: 'Projekta ni mogoče izbrisati, ker so nanj vezani zapisi: ' + found.join(', ') + '. Obrnite se na skrbnika; zapisi se ne izbrišejo samodejno.' }];
      }
      const [row] = list.splice(i, 1);
      log('izbriše ' + cfg.label + ' »' + (row.title || row.name || row.number) + '«');
      return [200, { ok: true }];
    }
    return [404, { error: 'Neznana pot.' }];
  }

  window.RoksalLocal = { handle: handle, user: () => USER };
})();
`;

fs.writeFileSync(path.join(root, 'public', 'local-api.js'), js);
console.log('✓ public/local-api.js (' + Math.round(js.length / 1024) + ' kB)');
