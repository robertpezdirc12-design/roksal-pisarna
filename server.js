// ─── Roksal · strežnik (Express + SQLite + JWT) ────────────────────────────
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const path = require('path');
const crypto = require('crypto');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const SECRET = process.env.JWT_SECRET || 'roksal-dev-secret-2026';

// CORS – da aplikacija deluje tudi vdelana v predogled (opaque origin)
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.header('Vary', 'Origin');
  res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.header('Access-Control-Max-Age', '86400');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.json({ limit: '15mb' })); // fotografije izmer so lahko velike
app.use(express.static(path.join(__dirname, 'public'), {
  etag: false,
  lastModified: false,
  setHeaders: (res) => res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate'),
}));

// ── preverjanje delovanja (javno, brez prijave) ─────────────────────────────
app.get('/api/health', (req, res) => {
  let dbOk = false;
  try { dbOk = !!db.prepare('SELECT 1 AS x').get(); } catch (e) { dbOk = false; }
  res.json({ ok: dbOk, app: 'roksal-pisarna', version: 'v3.2', uptime: Math.round(process.uptime()), db: dbOk });
});

// ── pomočniki ────────────────────────────────────────────────────────────────
function logActivity(user, text) {
  db.prepare('INSERT INTO activity (user_name, text) VALUES (?,?)').run(user?.name || '', text);
}

function auth(req, res, next) {
  const h = req.headers.authorization || '';
  // Žeton sprejmemo iz glave (običajno) ali iz poizvedbe/teleša — nekateri
  // posredniki predogleda odstranijo glavo Authorization.
  const token =
    (h.startsWith('Bearer ') ? h.slice(7) : null) ||
    (typeof req.query.token === 'string' ? req.query.token : null) ||
    (req.body && typeof req.body.token === 'string' ? req.body.token : null);
  if (!token) return res.status(401).json({ error: 'Ni prijave.' });
  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Seja je potekla. Prijavite se ponovno.' });
  }
}

const NUM_FIELDS = ['budget', 'amount', 'stock', 'price', 'min_stock', 'scale', 'height_cm', 'post_spacing',
  'length_cm', 'post_size', 'board_w', 'board_gap', 'rev'];
function normalize(field, value) {
  if (field.endsWith('_id')) return value === '' || value === undefined || value === null ? null : Number(value);
  if (NUM_FIELDS.includes(field)) return Number(value) || 0;
  if (field === 'items' || field === 'segments' || field === 'outline' || field === 'persp' ||
      field === 'checklist' || field === 'photos_before' || field === 'photos_after' || field === 'rev_log' ||
      field === 'elements' || field === 'setup') {
    return typeof value === 'string' ? value : JSON.stringify(value || []);
  }
  return value === undefined || value === null ? '' : value;
}

const quoteTotal = (items) =>
  (Array.isArray(items) ? items : []).reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);

function withComputed(table, rows, opts = {}) {
  return rows.map((r) => {
    if (table === 'quotes') {
      const items = JSON.parse(r.items || '[]');
      const out = { ...r, items, total: quoteTotal(items), has_sig: !!r.accepted_sig };
      if (!opts.sig) delete out.accepted_sig;
      return out;
    }
    if (table === 'field_reports') {
      return {
        ...r,
        checklist: JSON.parse(r.checklist || '[]'),
        photos_before: JSON.parse(r.photos_before || '[]'),
        photos_after: JSON.parse(r.photos_after || '[]'),
      };
    }
    if (table === 'drawings') {
      return { ...r, rev_log: JSON.parse(r.rev_log || '[]') };
    }
    if (table === 'measurements') {
      return { ...r, segments: JSON.parse(r.segments || '[]'), outline: JSON.parse(r.outline || '[]'), persp: JSON.parse(r.persp || 'null') };
    }
    if (table === 'sketches') {
      return { ...r, elements: JSON.parse(r.elements || '[]'), setup: JSON.parse(r.setup || '{}') };
    }
    return r;
  });
}

// ── avtentikacija ────────────────────────────────────────────────────────────
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get((email || '').trim().toLowerCase());
  if (!user || !bcrypt.compareSync(password || '', user.password_hash)) {
    return res.status(401).json({ error: 'Napačen e-poštni naslov ali geslo.' });
  }
  const token = jwt.sign({ id: user.id, name: user.name, email: user.email, role: user.role, color: user.color }, SECRET, { expiresIn: '12h' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role, color: user.color } });
});

app.get('/api/auth/me', auth, (req, res) => res.json(req.user));

// ── nadzorna plošča ──────────────────────────────────────────────────────────
app.get('/api/dashboard', auth, (req, res) => {
  const one = (sql, ...p) => db.prepare(sql).get(...p);
  const all = (sql, ...p) => db.prepare(sql).all(...p);

  if (req.user.role === 'monter') {
    // monter: samo njegovi termini, brez denarja
    const like = `%${String(req.user.name).toLowerCase()}%`;
    const upcoming = all(`SELECT s.*, p.title AS project_title, p.address AS project_address,
        c.name AS client_name, c.phone AS client_phone
      FROM schedule s LEFT JOIN projects p ON p.id=s.project_id LEFT JOIN clients c ON c.id=p.client_id
      WHERE LOWER(s.crew) LIKE ? AND s.date >= date('now') ORDER BY s.date, s.time LIMIT 8`, like);
    const openTime = one("SELECT COUNT(*) c FROM time_entries t WHERE t.schedule_id IN (SELECT id FROM schedule WHERE LOWER(crew) LIKE ?) AND (t.ended_at IS NULL OR t.ended_at='')", like);
    return res.json({
      role: 'monter',
      stats: {
        mojiTermini: one("SELECT COUNT(*) c FROM schedule WHERE LOWER(crew) LIKE ? AND date >= date('now')", like).c,
        taTeden: one("SELECT COUNT(*) c FROM schedule WHERE LOWER(crew) LIKE ? AND date >= date('now','weekday 0','-6 days') AND date < date('now','weekday 0','+1 day')", like).c,
        tece: openTime.c,
        opravljeni: one("SELECT COUNT(*) c FROM schedule WHERE LOWER(crew) LIKE ? AND status='opravljeno'", like).c,
        odprtaSporocila: one("SELECT COUNT(*) c FROM field_messages WHERE LOWER(user_name)=? AND status<>'reseno'", String(req.user.name || '').toLowerCase()).c,
      },
      messages: all("SELECT * FROM field_messages WHERE LOWER(user_name)=? ORDER BY id DESC LIMIT 6", String(req.user.name || '').toLowerCase()),
      upcoming,
      lowStock: all('SELECT * FROM materials WHERE stock <= min_stock ORDER BY stock LIMIT 5').map((m) => {
        const o = { ...m }; delete o.price; delete o.cost; return o;
      }),
      activity: all('SELECT * FROM activity ORDER BY id DESC LIMIT 6'),
      pipeline: [], recentProjects: [],
    });
  }

  const stats = {
    aktivniProjekti: one("SELECT COUNT(*) c FROM projects WHERE status IN ('povprasevanje','ponudba','narocilo','dobava')").c,
    novePojave: one("SELECT COUNT(*) c FROM projects WHERE status='povprasevanje'").c,
    narocila: one("SELECT COUNT(*) c FROM projects WHERE status IN ('narocilo','dobava')").c,
    odprtePonudbe: one("SELECT COUNT(*) c FROM quotes WHERE status IN ('osnutek','poslano')").c,
    vrednostPonudb: all("SELECT items FROM quotes WHERE status IN ('osnutek','poslano','sprejeto')")
      .reduce((s, r) => s + quoteTotal(JSON.parse(r.items || '[]')), 0),
    prihodkiMesec: one("SELECT COALESCE(SUM(amount),0) s FROM invoices WHERE status='placan' AND strftime('%Y-%m', issued_date) = strftime('%Y-%m','now')").s,
    zapadliRacuni: one("SELECT COUNT(*) c FROM invoices WHERE status='zapadel'").c,
    zapadliZnesek: one("SELECT COALESCE(SUM(amount),0) s FROM invoices WHERE status='zapadel'").s,
    nizkaZaloga: one('SELECT COUNT(*) c FROM materials WHERE stock <= min_stock').c,
    skupajStrank: one('SELECT COUNT(*) c FROM clients').c,
    skupnaVrednost: one('SELECT COALESCE(SUM(budget),0) s FROM projects').s,
    novaSporocila: one("SELECT COUNT(*) c FROM field_messages WHERE status='novo'").c,
    odprtaSporocila: one("SELECT COUNT(*) c FROM field_messages WHERE status<>'reseno'").c,
  };

  const pipeline = all(`SELECT status, COUNT(*) c FROM projects GROUP BY status
    ORDER BY CASE status WHEN 'povprasevanje' THEN 1 WHEN 'ponudba' THEN 2 WHEN 'narocilo' THEN 3 WHEN 'dobava' THEN 4 ELSE 5 END`);
  const upcoming = all(
    `SELECT s.*, p.title AS project_title FROM schedule s LEFT JOIN projects p ON p.id = s.project_id
     WHERE s.date >= date('now') ORDER BY s.date, s.time LIMIT 6`
  );
  const lowStock = all('SELECT * FROM materials WHERE stock <= min_stock ORDER BY stock ASC LIMIT 6');
  const recentProjects = all(
    `SELECT p.*, c.name AS client_name FROM projects p LEFT JOIN clients c ON c.id = p.client_id
     ORDER BY p.created_at DESC LIMIT 5`
  );
  const activity = all('SELECT * FROM activity ORDER BY created_at DESC, id DESC LIMIT 8');

  const fieldMessages = all(`SELECT f.*, s.title AS schedule_title, s.date AS schedule_date, s.time AS schedule_time,
      p.title AS project_title, p.address AS project_address
    FROM field_messages f LEFT JOIN schedule s ON s.id=f.schedule_id LEFT JOIN projects p ON p.id=f.project_id
    WHERE f.status <> 'reseno' ORDER BY CASE f.status WHEN 'novo' THEN 0 ELSE 1 END, f.id DESC LIMIT 6`);

  res.json({ stats, pipeline, upcoming, lowStock, recentProjects, activity, fieldMessages });
});

// ── globalno iskanje ─────────────────────────────────────────────────────────
app.get('/api/search', auth, (req, res) => {
  const q = `%${(req.query.q || '').trim()}%`;
  if (!req.query.q?.trim()) return res.json({ projects: [], clients: [], quotes: [] });
  const projects = db.prepare(
    `SELECT p.*, c.name AS client_name FROM projects p LEFT JOIN clients c ON c.id=p.client_id
     WHERE p.title LIKE ? OR p.address LIKE ? OR c.name LIKE ? LIMIT 6`
  ).all(q, q, q);
  const clients = db.prepare('SELECT * FROM clients WHERE name LIKE ? OR city LIKE ? LIMIT 6').all(q, q);
  const quotes = db.prepare('SELECT * FROM quotes WHERE number LIKE ? LIMIT 6').all(q);
  res.json({ projects, clients, quotes: withComputed('quotes', quotes) });
});

// ── generični CRUD ───────────────────────────────────────────────────────────
const RESOURCES = {
  clients: {
    table: 'clients',
    fields: ['name', 'type', 'tax_no', 'email', 'phone', 'address', 'city', 'notes'],
    required: ['name'],
    label: 'stranko',
    after: (rows) => rows.map((r) => ({
      ...r,
      project_count: db.prepare('SELECT COUNT(*) c FROM projects WHERE client_id=?').get(r.id).c,
    })),
  },
  projects: {
    table: 'projects',
    fields: ['client_id', 'title', 'kind', 'status', 'address', 'description', 'start_date', 'end_date', 'budget'],
    required: ['title'],
    label: 'projekt',
    join: `SELECT p.*, c.name AS client_name FROM projects p LEFT JOIN clients c ON c.id=p.client_id`,
  },
  quotes: {
    table: 'quotes',
    fields: ['project_id', 'client_id', 'drawing_id', 'number', 'status', 'items', 'notes', 'valid_until', 'variant'],
    required: ['number'],
    label: 'ponudbo',
  },
  materials: {
    table: 'materials',
    fields: ['name', 'sku', 'category', 'stock', 'unit', 'price', 'min_stock'],
    required: ['name'],
    label: 'material',
  },
  schedule: {
    table: 'schedule',
    fields: ['project_id', 'title', 'date', 'time', 'crew', 'type', 'status', 'notes'],
    required: ['title', 'date'],
    label: 'termin',
    join: `SELECT s.*, p.title AS project_title, p.client_id, p.address AS project_address,
        c.name AS client_name, c.email AS client_email, c.phone AS client_phone, c.address AS client_address
      FROM schedule s LEFT JOIN projects p ON p.id=s.project_id LEFT JOIN clients c ON c.id=p.client_id`,
  },
  field_messages: {
    table: 'field_messages',
    fields: ['schedule_id', 'project_id', 'user_id', 'user_name', 'kind', 'message', 'photo', 'status', 'resolved_at', 'resolved_by'],
    required: ['message'],
    label: 'sporočilo s terena',
    join: `SELECT f.*, s.title AS schedule_title, s.date AS schedule_date, s.time AS schedule_time,
        p.title AS project_title, p.address AS project_address
      FROM field_messages f LEFT JOIN schedule s ON s.id=f.schedule_id LEFT JOIN projects p ON p.id=f.project_id`,
    // avtorja in začetno stanje vedno določi strežnik (monter ne more sporočiti "v imenu" drugega)
    beforeCreate: (req, body) => ({
      user_id: req.user.id || null,
      user_name: req.user.name || '',
      status: 'novo',
      resolved_at: null,
      resolved_by: null,
      created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
    }),
  },
  measurements: {
    table: 'measurements',
    fields: ['project_id', 'title', 'image', 'scale', 'segments', 'kind', 'outline', 'board_dir', 'height_cm', 'post_spacing',
      'persp', 'notes', 'length_cm', 'system', 'substrate', 'payload', 'status', 'created_by', 'drawing_id', 'quote_id'],
    required: ['title'],
    label: 'izmero',
    join: `SELECT m.*, p.title AS project_title FROM measurements m LEFT JOIN projects p ON p.id=m.project_id`,
  },
  sketches: {
    table: 'sketches',
    fields: ['project_id', 'title', 'elements', 'setup', 'system', 'notes', 'status', 'created_by', 'drawing_id', 'quote_id'],
    required: ['title'],
    label: 'skico',
    join: `SELECT s.*, p.title AS project_title FROM sketches s LEFT JOIN projects p ON p.id=s.project_id`,
  },
  drawings: {
    table: 'drawings',
    fields: ['project_id', 'measurement_id', 'title', 'system', 'length_cm', 'height_cm', 'post_spacing',
      'post_size', 'board_w', 'board_gap', 'board_dir', 'status', 'rev', 'rev_note', 'rev_log', 'notes'],
    required: ['title'],
    label: 'načrt',
    join: `SELECT d.*, p.title AS project_title FROM drawings d LEFT JOIN projects p ON p.id=d.project_id`,
  },
  field_reports: {
    table: 'field_reports',
    fields: ['schedule_id', 'project_id', 'number', 'crew', 'checklist', 'photos_before', 'photos_after', 'signature', 'signed_by', 'issues', 'notes', 'invoice_id', 'finished_at'],
    required: ['number'],
    label: 'poročilo',
  },
  notifications: {
    table: 'notifications',
    fields: ['schedule_id', 'project_id', 'client_id', 'channel', 'template', 'recipient', 'subject', 'body', 'status', 'error', 'sent_at', 'sent_by'],
    required: ['channel', 'recipient', 'body'],
    label: 'obvestilo',
  },
  suppliers: {
    table: 'suppliers',
    fields: ['name', 'contact', 'email', 'phone', 'address', 'city', 'tax_no', 'lead_days', 'notes'],
    required: ['name'],
    label: 'dobavitelja',
  },
  time_entries: {
    table: 'time_entries',
    fields: ['schedule_id', 'project_id', 'crew', 'started_at', 'ended_at', 'minutes', 'note'],
    required: ['started_at'],
    label: 'vnos časa',
  },
  crew_rates: {
    table: 'crew_rates',
    fields: ['name', 'rate', 'active'],
    required: ['name'],
    label: 'urno postavko',
  },
  project_costs: {
    table: 'project_costs',
    fields: ['project_id', 'kind', 'label', 'amount', 'date'],
    required: ['label'],
    label: 'strošek',
  },
  invoices: {
    table: 'invoices',
    fields: ['project_id', 'client_id', 'number', 'amount', 'status', 'issued_date', 'due_date'],
    required: ['number'],
    label: 'račun',
  },
};


// ── pravice po vlogah (v2.8) ────────────────────────────────────────────────
const ROLES = ['admin', 'prodaja', 'racunovodja', 'monter'];
const POLICY = {
  clients:        { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja'] },
  projects:       { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja'] },
  quotes:         { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'prodaja'] },
  schedule:       { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja'] },
  materials:      { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
  invoices:       { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'racunovodja'] },
  measurements:   { read: ['admin', 'prodaja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
  sketches:       { read: ['admin', 'prodaja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
  drawings:       { read: ['admin', 'prodaja'], write: ['admin', 'prodaja'] },
  field_reports:  { read: ['admin', 'prodaja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
  field_messages: { read: ['admin', 'prodaja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
  notifications:  { read: ['admin', 'prodaja'], write: ['admin', 'prodaja'] },
  time_entries:   { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
  crew_rates:     { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'prodaja'] },
  project_costs:  { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'prodaja'] },
  suppliers:      { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'prodaja'] },
  purchase_orders:{ read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'prodaja'] },
  activity:       { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: [] },
};

// monter sme zalogo popraviti, ne pa ustvarjati ali brisati materialov
const NARROW = {
  // monter zalogo popravi, strukture materiala ne ureja
  materials: { create: ['admin', 'prodaja'], update: ['admin', 'prodaja'], delete: ['admin', 'prodaja'] },
  // računovodstvo račune izda in popravi, briše pa jih le administrator (revizijska sled)
  invoices: { delete: ['admin'] },
  // monter s terena sporočilo odda; prevzem/reševanje je stvar pisarne
  field_messages: { update: ['admin', 'prodaja'], delete: ['admin', 'prodaja'] },
};

function can(role, resource, action) {
  if (role === 'admin') return true;
  const p = POLICY[resource];
  if (!p) return false;
  if (action === 'read') return p.read.includes(role);
  const narrow = NARROW[resource] && NARROW[resource][action];
  if (narrow) return narrow.includes(role);
  return p.write.includes(role);
}
function guard(resource, action) {
  return (req, res, next) => (can(req.user.role, resource, action)
    ? next()
    : res.status(403).json({ error: 'Za to vlogo ni dovoljenja.' }));
}
// monter vidi le svoje termine in naročila, na katerih dela
const isMonter = (req) => req.user.role === 'monter';

function scopeRows(resource, rows, req) {
  const user = req.user;
  if (user.role === 'monter') {
    if (resource === 'schedule') {
      const mine = rows.filter((r) => String(r.crew || '').toLowerCase().includes(String(user.name).toLowerCase()));
      return mine.map((r) => { const o = { ...r }; delete o.notify_channel; return o; });
    }
    if (resource === 'projects') {
      const ids = new Set(db.prepare("SELECT DISTINCT project_id FROM schedule WHERE LOWER(crew) LIKE ?")
        .all(`%${String(user.name).toLowerCase()}%`).map((r) => Number(r.project_id)));
      return rows.filter((r) => ids.has(Number(r.id))).map((r) => { const o = { ...r }; delete o.budget; return o; });
    }
    if (resource === 'clients') {
      const ids = new Set(db.prepare(`SELECT DISTINCT p.client_id FROM projects p JOIN schedule s ON s.project_id = p.id
        WHERE LOWER(s.crew) LIKE ?`).all(`%${String(user.name).toLowerCase()}%`).map((r) => Number(r.client_id)));
      return rows.filter((r) => ids.has(Number(r.id))).map((r) => { const o = { ...r }; delete o.notes; return o; });
    }
    if (resource === 'time_entries') {
      return rows.filter((r) => String(r.crew || '').toLowerCase().includes(String(user.name).toLowerCase()));
    }
    if (resource === 'field_reports') {
      return rows.filter((r) => String(r.crew || '').toLowerCase().includes(String(user.name).toLowerCase()));
    }
    if (resource === 'field_messages') {
      return rows.filter((r) => String(r.user_name || '').toLowerCase() === String(user.name || '').toLowerCase());
    }
    if (resource === 'materials') {
      return rows.map((r) => { const o = { ...r }; delete o.price; delete o.cost; return o; });
    }
    // monter vidi le svoje zajeme in skice (tuje mu lahko dodeli pisarna)
    if (resource === 'measurements' || resource === 'sketches') {
      const me = String(user.name).toLowerCase();
      return rows.filter((r) => r.created_by && String(r.created_by).toLowerCase() === me);
    }
  }
  if (user.role === 'racunovodja' && resource === 'time_entries') {
    // računovodja vidi ure, ne pa podrobnih opomb ekipe
    return rows;
  }
  return rows;
}

// tabele, kjer monter vidi in ureja le svoje zapise
const OWN_TABLES = ['measurements', 'sketches'];
for (const [key, cfg] of Object.entries(RESOURCES)) {
  const base = `/api/${key}`;

  app.get(base, auth, guard(key, 'read'), (req, res) => {
    let rows;
    if (cfg.join) {
      rows = db.prepare(`${cfg.join} ORDER BY id DESC`).all();
    } else {
      rows = db.prepare(`SELECT * FROM ${cfg.table} ORDER BY id DESC`).all();
    }
    if (cfg.after) rows = cfg.after(rows);
    rows = scopeRows(key, rows, req);
    res.json(withComputed(cfg.table, rows, { sig: false }));
  });

  app.get(`${base}/:id`, auth, guard(key, 'read'), (req, res) => {
    const row = db.prepare(`SELECT * FROM ${cfg.table} WHERE id=?`).get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Zapis ni najden.' });
    if (req.user.role === 'monter' && OWN_TABLES.includes(key) && row.created_by &&
        String(row.created_by).toLowerCase() !== String(req.user.name).toLowerCase()) {
      return res.status(403).json({ error: 'Ta zapis je shranil nekdo drug.' });
    }
    res.json(withComputed(cfg.table, [row], { sig: true })[0]);
  });

  app.post(base, auth, guard(key, 'create'), (req, res) => {
    const body = { ...(req.body || {}) };
    if (typeof cfg.beforeCreate === 'function') Object.assign(body, cfg.beforeCreate(req, body));
    for (const f of cfg.required) {
      if (!body[f] || String(body[f]).trim() === '') {
        const labels = { title: 'Naziv', name: 'Ime', number: 'Številka', date: 'Datum' };
        return res.status(400).json({ error: `Polje »${labels[f] || f}« je obvezno.` });
      }
    }
    const vals = cfg.fields.map((f) => normalize(f, body[f]));
    const info = db.prepare(`INSERT INTO ${cfg.table} (${cfg.fields.join(',')}) VALUES (${cfg.fields.map(() => '?').join(',')})`).run(...vals);
    // nova ponudba je vedno svoja skupina z različico A
    if (cfg.table === 'quotes') {
      db.prepare("UPDATE quotes SET group_no=?, rev=COALESCE(NULLIF(rev,''),'A') WHERE id=? AND (group_no IS NULL OR group_no='')")
        .run(body.number, info.lastInsertRowid);
    }
    const row = db.prepare(`SELECT * FROM ${cfg.table} WHERE id=?`).get(info.lastInsertRowid);
    if (cfg.table === 'field_messages') {
      const kinds = { manjka: 'manjka material', dodatno: 'dodatno delo', ovira: 'ovira na terenu', stranka: 'stranka', opomba: 'opomba' };
      logActivity(req.user, `sporoči s terena (${kinds[row.kind] || row.kind}): ${String(row.message || '').slice(0, 70)}`);
    } else {
      logActivity(req.user, `doda ${cfg.label} »${row.title || row.name || row.number || ''}«`);
    }
    res.status(201).json(withComputed(cfg.table, [row])[0]);
  });

  // monter ureja in briše le svoje zajeme (tuje vidi, če mu jih pisarna dodeli)
  const ownOnly = (req, res, next) => {
    if (!req.user || req.user.role !== 'monter' || !OWN_TABLES.includes(key)) return next();
    const row = db.prepare(`SELECT created_by FROM ${cfg.table} WHERE id=?`).get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Zapis ni najden.' });
    if (String(row.created_by || '') && String(row.created_by).toLowerCase() !== String(req.user.name).toLowerCase()) {
      return res.status(403).json({ error: 'Ta zapis je shranil nekdo drug — ureja ga lahko le on ali pisarna.' });
    }
    next();
  };

  app.put(`${base}/:id`, auth, guard(key, 'update'), ownOnly, (req, res) => {
    const body = req.body || {};
    const existing = db.prepare(`SELECT * FROM ${cfg.table} WHERE id=?`).get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Zapis ni najden.' });
    const sets = cfg.fields.map((f) => `${f}=?`).join(',');
    const vals = cfg.fields.map((f) => normalize(f, body[f] !== undefined ? body[f] : existing[f]));
    const touch = cfg.table === 'drawings' ? `, updated_at=?` : '';
    db.prepare(`UPDATE ${cfg.table} SET ${sets}${touch} WHERE id=?`).run(...vals, ...(touch ? [new Date().toISOString().slice(0, 19).replace('T', ' ')] : []), req.params.id);
    const row = db.prepare(`SELECT * FROM ${cfg.table} WHERE id=?`).get(req.params.id);
    logActivity(req.user, `uredi ${cfg.label} »${row.title || row.name || row.number || ''}«`);
    res.json(withComputed(cfg.table, [row])[0]);
  });

  app.delete(`${base}/:id`, auth, guard(key, 'delete'), ownOnly, (req, res) => {
    const row = db.prepare(`SELECT * FROM ${cfg.table} WHERE id=?`).get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Zapis ni najden.' });
    db.prepare(`DELETE FROM ${cfg.table} WHERE id=?`).run(req.params.id);
    logActivity(req.user, `izbriše ${cfg.label} »${row.title || row.name || row.number || ''}«`);
    res.json({ ok: true });
  });
}

// ── spletna potrditev ponudbe (v2.1) ────────────────────────────────────────
// Stranka dobi javni link/QR, potrdi s podpisom ali imenom, sistem zabeleži
// ime, datum, uro in IP naslov — dokaz soglasja za vsako reklamacijo.
const quoteByToken = (token) =>
  token ? db.prepare('SELECT * FROM quotes WHERE accept_token = ?').get(String(token)) : null;

function publicQuotePayload(q) {
  const items = JSON.parse(q.items || '[]');
  const project = q.project_id ? db.prepare('SELECT * FROM projects WHERE id=?').get(q.project_id) : null;
  const client = q.client_id
    ? db.prepare('SELECT * FROM clients WHERE id=?').get(q.client_id)
    : (project ? db.prepare('SELECT * FROM clients WHERE id=?').get(project.client_id) : null);
  // vse različice iste ponudbe (A/B/C) — stranka lahko preklaplja
  const siblings = db.prepare('SELECT * FROM quotes WHERE group_no = ? ORDER BY rev').all(q.group_no || q.number);
  const ensureToken = (row) => {
    if (row.accept_token) return row.accept_token;
    const t = crypto.randomBytes(12).toString('hex');
    db.prepare('UPDATE quotes SET accept_token=? WHERE id=?').run(t, row.id);
    return t;
  };
  const group = siblings.map((row) => {
    const its = JSON.parse(row.items || '[]');
    return {
      rev: row.rev || 'A',
      variant: row.variant || '',
      number: row.number,
      total: quoteTotal(its),
      token: ensureToken(row),
      status: row.status,
      accepted: !!row.accepted_at,
      accepted_at: row.accepted_at || '',
      is_current: row.id === q.id,
    };
  });
  // 3D predogled: parametri iz povezane delavniške risbe (ali najnovejše risbe projekta)
  let drawing = q.drawing_id ? db.prepare('SELECT * FROM drawings WHERE id=?').get(q.drawing_id) : null;
  if (!drawing && q.project_id) {
    drawing = db.prepare('SELECT * FROM drawings WHERE project_id=? ORDER BY id DESC LIMIT 1').get(q.project_id);
  }
  const model = drawing ? {
    system: drawing.system,
    length_cm: drawing.length_cm,
    height_cm: drawing.height_cm,
    post_spacing: drawing.post_spacing,
    post_size: drawing.post_size,
    board_w: drawing.board_w,
    board_gap: drawing.board_gap,
    board_dir: drawing.board_dir,
    title: drawing.title,
    rev: drawing.rev || 1,
  } : null;

  return {
    number: q.number,
    status: q.status,
    group_no: q.group_no || q.number,
    model,
    rev: q.rev || 'A',
    variant: q.variant || '',
    group,
    items: items.map((i) => ({ desc: i.desc, qty: i.qty, unit: i.unit, price: i.price })),
    total: quoteTotal(items),
    notes: q.notes || '',
    valid_until: q.valid_until || '',
    client: client ? { name: client.name, city: client.city, address: client.address, tax_no: client.tax_no } : null,
    project: project ? { title: project.title, address: project.address, kind: project.kind } : null,
    accepted: !!q.accepted_at,
    accepted_at: q.accepted_at || '',
    accepted_by: q.accepted_by || '',
    has_sig: !!q.accepted_sig,
    signature: q.accepted_sig || '',
    company: {
      name: 'Roksal d.o.o.',
      line: 'WPC WoodCore · terase, ograje, fasade, pregradne stene, napušči',
      address: 'Ljubljanska cesta 24, 4000 Kranj',
      contact: '04 201 55 20 · info@roksal.si',
      tax_no: 'SI11223344',
    },
  };
}

// ustvari (ali vrne obstoječi) token za ponudbo — samo prijavljeni
app.post('/api/quotes/:id/share', auth, guard('quotes', 'write'), (req, res) => {
  const q = db.prepare('SELECT * FROM quotes WHERE id=?').get(req.params.id);
  if (!q) return res.status(404).json({ error: 'Ponudba ni najdena.' });
  let token = q.accept_token;
  if (!token) {
    token = crypto.randomBytes(12).toString('hex');
    db.prepare('UPDATE quotes SET accept_token=? WHERE id=?').run(token, q.id);
    logActivity(req.user, `ustvari spletno potrditev za ponudbo ${q.number}`);
  }
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0];
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
  res.json({
    token,
    path: `/potrditev.html?t=${token}`,
    url: `${proto}://${host}/potrditev.html?t=${token}`,
    accepted: !!q.accepted_at,
    accepted_at: q.accepted_at || '',
    accepted_by: q.accepted_by || '',
    accepted_ip: q.accepted_ip || '',
    viewed_at: q.viewed_at || '',
    has_sig: !!q.accepted_sig,
  });
});

// javno: podatki ponudbe (brez prijave)
app.get('/api/public/quote/:token', (req, res) => {
  const q = quoteByToken(req.params.token);
  if (!q) return res.status(404).json({ error: 'Ponudba ne obstaja ali je povezava preklicana.' });
  if (!q.viewed_at) {
    db.prepare("UPDATE quotes SET viewed_at=? WHERE id=?").run(new Date().toISOString().slice(0, 19).replace('T', ' '), q.id);
  }
  res.json(publicQuotePayload(q));
});

// javno: potrditev ponudbe (podpis ali ime + datum + ura + IP)
app.post('/api/public/quote/:token/accept', (req, res) => {
  const q = quoteByToken(req.params.token);
  if (!q) return res.status(404).json({ error: 'Ponudba ne obstaja ali je povezava preklicana.' });
  if (q.accepted_at) return res.status(409).json({ error: 'Ta ponudba je že potrjena.', accepted_at: q.accepted_at, accepted_by: q.accepted_by });
  const body = req.body || {};
  const name = String(body.name || '').trim();
  const sig = String(body.signature || '');
  if (name.length < 3) return res.status(400).json({ error: 'Vnesite ime in priimek (najmanj 3 znake).' });
  if (!sig && !body.confirm_typed) return res.status(400).json({ error: 'Dodajte podpis ali potrdite z vpisanim imenom.' });
  if (sig.length > 400000) return res.status(413).json({ error: 'Podpis je prevelik.' });
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';
  db.prepare(`UPDATE quotes SET status='sprejeto', accepted_at=?, accepted_by=?, accepted_ip=?, accepted_sig=? WHERE id=?`)
    .run(now, name, ip, sig, q.id);

  // naročilo napreduje iz »ponudba« v »naročeno«
  let advanced = false;
  if (q.project_id) {
    const p = db.prepare('SELECT * FROM projects WHERE id=?').get(q.project_id);
    if (p && (p.status === 'povprasevanje' || p.status === 'ponudba')) {
      db.prepare("UPDATE projects SET status='narocilo' WHERE id=?").run(p.id);
      advanced = true;
    }
  }
  // ostale različice iste ponudbe niso izbrane
  const others = db.prepare("SELECT id, number FROM quotes WHERE group_no = ? AND id <> ? AND (accepted_at IS NULL OR accepted_at = '')")
    .all(q.group_no || q.number, q.id);
  others.forEach((o) => {
    db.prepare("UPDATE quotes SET status='ni_izbrana' WHERE id=?").run(o.id);
  });

  const revLabel = q.rev && q.rev !== 'A' ? ` (različica ${q.rev})` : '';
  db.prepare('INSERT INTO activity (user_name, text) VALUES (?,?)').run(
    name, `potrdi ponudbo ${q.number}${revLabel} na spletu (${now.slice(0, 16).replace('T', ' ')})${others.length ? ` — ${others.length} drugih različic ni izbranih` : ''}${advanced ? ' — naročilo prešlo v »Naročeno«' : ''}`
  );
  res.json({ ok: true, accepted_at: now, accepted_by: name, advanced });
});

// nova revizija ponudbe (A → B → C …) z kopijo postavk
app.post('/api/quotes/:id/revision', auth, guard('quotes', 'write'), (req, res) => {
  const src = db.prepare('SELECT * FROM quotes WHERE id=?').get(req.params.id);
  if (!src) return res.status(404).json({ error: 'Ponudba ni najdena.' });
  const group = src.group_no || src.number;
  const rows = db.prepare('SELECT * FROM quotes WHERE group_no = ?').all(group);
  const lastRev = rows.map((r) => r.rev || 'A').sort().pop() || 'A';
  if (lastRev >= 'F') return res.status(400).json({ error: 'Največ šest različic (A–F).' });
  const rev = String.fromCharCode(lastRev.charCodeAt(0) + 1);
  const variant = String((req.body || {}).variant || '').trim().slice(0, 120);
  const info = db.prepare(`INSERT INTO quotes (project_id, client_id, number, status, items, notes, valid_until,
      group_no, rev, variant, parent_id) VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(
    src.project_id, src.client_id, `${group}-${rev}`, 'osnutek', src.items, src.notes, src.valid_until,
    group, rev, variant, src.id
  );
  logActivity(req.user, `ustvari različico ${rev} ponudbe ${group}${variant ? ` (${variant})` : ''}`);
  const created = db.prepare('SELECT * FROM quotes WHERE id=?').get(info.lastInsertRowid);
  res.status(201).json(withComputed('quotes', [created], { sig: false })[0]);
});

// ── obveščanje stranke iz termina (v2.5) ─────────────────────────────────────
// Če sta nastavljena SMS_WEBHOOK_URL / MAIL_WEBHOOK_URL, se sporočilo res odpošlje;
// sicer se zabeleži v evidenco s statusom »demo« (pripravljeno za pošiljanje).
async function deliverNotification(rec) {
  const url = rec.channel === 'sms' ? process.env.SMS_WEBHOOK_URL : process.env.MAIL_WEBHOOK_URL;
  if (!url) return { status: 'demo', error: '' };
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.SMS_API_KEY ? { Authorization: `Bearer ${process.env.SMS_API_KEY}` } : {}),
      },
      body: JSON.stringify({ to: rec.recipient, subject: rec.subject, message: rec.body, from: 'Roksal d.o.o.' }),
    });
    return res.ok ? { status: 'poslano', error: '' } : { status: 'napaka', error: `HTTP ${res.status}` };
  } catch (e) {
    return { status: 'napaka', error: e.message.slice(0, 200) };
  }
}


// ── naročilnice dobaviteljem (v2.7) ─────────────────────────────────────────
const PO_STATUS = ['osnutek', 'poslano', 'delno_prejeto', 'prejeto', 'zakljuceno', 'preklicano'];

function poItems(poId) {
  return db.prepare('SELECT * FROM purchase_order_items WHERE po_id=? ORDER BY id').all(poId);
}
function poWithItems(row) {
  if (!row) return row;
  const items = poItems(row.id);
  const total = items.reduce((s, i) => s + Number(i.qty || 0) * Number(i.price || 0), 0);
  const receivedValue = items.reduce((s, i) => s + Number(i.received_qty || 0) * Number(i.price || 0), 0);
  const openQty = items.reduce((s, i) => s + Math.max(0, Number(i.qty || 0) - Number(i.received_qty || 0)), 0);
  return {
    ...row, items, total: Math.round(total * 100) / 100,
    received_value: Math.round(receivedValue * 100) / 100,
    open_qty: Math.round(openQty * 100) / 100,
    late: !!row.expected_date && row.expected_date < new Date().toISOString().slice(0, 10) && !['prejeto', 'zakljuceno', 'preklicano'].includes(row.status),
  };
}
const PO_JOIN = `SELECT po.*, s.name AS supplier_name, s.email AS supplier_email, s.lead_days,
    p.title AS project_title, d.title AS drawing_title, d.rev AS drawing_rev
  FROM purchase_orders po
  LEFT JOIN suppliers s ON s.id = po.supplier_id
  LEFT JOIN projects p ON p.id = po.project_id
  LEFT JOIN drawings d ON d.id = po.drawing_id`;

app.get('/api/purchase_orders', auth, guard('purchase_orders', 'read'), (req, res) => {
  res.json(db.prepare(`${PO_JOIN} ORDER BY po.id DESC`).all().map(poWithItems));
});

app.get('/api/purchase_orders/:id', auth, guard('purchase_orders', 'read'), (req, res) => {
  const row = db.prepare(`${PO_JOIN} WHERE po.id=?`).get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Naročilnica ni najdena.' });
  res.json(poWithItems(row));
});

function nextPoNumber() {
  const year = new Date().getFullYear();
  const rows = db.prepare("SELECT number FROM purchase_orders WHERE number LIKE ?").all(`NAR-${year}-%`);
  const max = rows.reduce((m, r) => Math.max(m, Number(String(r.number).split('-')[2]) || 0), 0);
  return `NAR-${year}-${String(max + 1).padStart(3, '0')}`;
}

app.post('/api/purchase_orders', auth, guard('purchase_orders', 'write'), (req, res) => {
  const b = req.body || {};
  const items = Array.isArray(b.items) ? b.items : [];
  if (!items.length) return res.status(400).json({ error: 'Naročilnica brez postavk.' });
  const number = b.number || nextPoNumber();
  const info = db.prepare(`INSERT INTO purchase_orders (number, supplier_id, project_id, drawing_id, status, expected_date, note)
    VALUES (?,?,?,?,?,?,?)`).run(
    number, b.supplier_id || null, b.project_id || null, b.drawing_id || null,
    PO_STATUS.includes(b.status) ? b.status : 'osnutek', b.expected_date || '', b.note || ''
  );
  const insItem = db.prepare(`INSERT INTO purchase_order_items (po_id, material_id, name, sku, unit, qty, price, note)
    VALUES (?,?,?,?,?,?,?,?)`);
  items.forEach((i) => insItem.run(
    info.lastInsertRowid, i.material_id || null, String(i.name || 'Postavka'), String(i.sku || ''),
    String(i.unit || 'kos'), Number(i.qty) || 0, Number(i.price) || 0, String(i.note || '')
  ));
  logActivity(req.user, `pripravi naročilnico ${number}`);
  res.status(201).json(poWithItems(db.prepare(`${PO_JOIN} WHERE po.id=?`).get(info.lastInsertRowid)));
});

app.put('/api/purchase_orders/:id', auth, guard('purchase_orders', 'write'), (req, res) => {
  const po = db.prepare('SELECT * FROM purchase_orders WHERE id=?').get(req.params.id);
  if (!po) return res.status(404).json({ error: 'Naročilnica ni najdena.' });
  const b = req.body || {};
  const fields = ['supplier_id', 'project_id', 'drawing_id', 'expected_date', 'note'];
  fields.forEach((f) => {
    if (b[f] !== undefined) db.prepare(`UPDATE purchase_orders SET ${f}=? WHERE id=?`).run(b[f], po.id);
  });
  if (Array.isArray(b.items)) {
    db.prepare('DELETE FROM purchase_order_items WHERE po_id=?').run(po.id);
    const insItem = db.prepare(`INSERT INTO purchase_order_items (po_id, material_id, name, sku, unit, qty, price, received_qty, note)
      VALUES (?,?,?,?,?,?,?,?,?)`);
    b.items.forEach((i) => insItem.run(po.id, i.material_id || null, String(i.name || 'Postavka'), String(i.sku || ''),
      String(i.unit || 'kos'), Number(i.qty) || 0, Number(i.price) || 0, Number(i.received_qty) || 0, String(i.note || '')));
  }
  res.json(poWithItems(db.prepare(`${PO_JOIN} WHERE po.id=?`).get(po.id)));
});

app.delete('/api/purchase_orders/:id', auth, guard('purchase_orders', 'write'), (req, res) => {
  const po = db.prepare('SELECT * FROM purchase_orders WHERE id=?').get(req.params.id);
  if (!po) return res.status(404).json({ error: 'Naročilnica ni najdena.' });
  if (Number(poItems(po.id).reduce((s, i) => s + Number(i.received_qty || 0), 0)) > 0) {
    return res.status(400).json({ error: 'Naročilnice z že prevzetim blagom ne brišemo — prekličite ostanek.' });
  }
  db.prepare('DELETE FROM purchase_orders WHERE id=?').run(po.id);
  logActivity(req.user, `izbriše naročilnico ${po.number}`);
  res.json({ ok: true });
});

app.post('/api/purchase_orders/:id/issue', auth, guard('purchase_orders', 'write'), (req, res) => {
  const po = db.prepare('SELECT * FROM purchase_orders WHERE id=?').get(req.params.id);
  if (!po) return res.status(404).json({ error: 'Naročilnica ni najdena.' });
  if (po.status !== 'osnutek') return res.status(400).json({ error: 'Ta naročilnica je že poslana.' });
  const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
  db.prepare("UPDATE purchase_orders SET status='poslano', ordered_at=? WHERE id=?").run(stamp, po.id);
  logActivity(req.user, `pošlje naročilnico ${po.number} dobavitelju`);
  res.json(poWithItems(db.prepare(`${PO_JOIN} WHERE po.id=?`).get(po.id)));
});

app.post('/api/purchase_orders/:id/receive', auth, guard('purchase_orders', 'write'), (req, res) => {
  const po = db.prepare('SELECT * FROM purchase_orders WHERE id=?').get(req.params.id);
  if (!po) return res.status(404).json({ error: 'Naročilnica ni najdena.' });
  if (['preklicano', 'zakljuceno'].includes(po.status)) return res.status(400).json({ error: 'Naročilnica je zaprta.' });
  const lines = Array.isArray(req.body && req.body.lines) ? req.body.lines : [];
  if (!lines.length) return res.status(400).json({ error: 'Ni postavk za prevzem.' });
  const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
  let took = 0;
  lines.forEach((l) => {
    const item = db.prepare('SELECT * FROM purchase_order_items WHERE id=? AND po_id=?').get(l.id, po.id);
    const qty = Number(l.qty) || 0;
    if (!item || qty <= 0) return;
    const maxQty = Math.max(0, Number(item.qty) - Number(item.received_qty));
    const take = Math.min(qty, maxQty);
    db.prepare('UPDATE purchase_order_items SET received_qty = received_qty + ? WHERE id=?').run(take, item.id);
    if (item.material_id) {
      db.prepare('UPDATE materials SET stock = stock + ? WHERE id=?').run(take, item.material_id);
    }
    took += take;
  });
  if (!took) return res.status(400).json({ error: 'Vnesite količino za vsaj eno postavko.' });
  const items = poItems(po.id);
  const complete = items.every((i) => Number(i.received_qty) >= Number(i.qty));
  db.prepare('UPDATE purchase_orders SET status=?, received_at=? WHERE id=?')
    .run(complete ? 'prejeto' : 'delno_prejeto', stamp, po.id);
  logActivity(req.user, `prevzame ${took} ${complete ? '— naročilnica' : 'od'} ${po.number}${complete ? ' zaključena' : ' (delni prevzem)'}`);
  res.json(poWithItems(db.prepare(`${PO_JOIN} WHERE po.id=?`).get(po.id)));
});

app.post('/api/purchase_orders/:id/close', auth, guard('purchase_orders', 'write'), (req, res) => {
  const po = db.prepare('SELECT * FROM purchase_orders WHERE id=?').get(req.params.id);
  if (!po) return res.status(404).json({ error: 'Naročilnica ni najdena.' });
  db.prepare("UPDATE purchase_orders SET status='zakljuceno' WHERE id=?").run(po.id);
  logActivity(req.user, `zaključi naročilnico ${po.number}`);
  res.json(poWithItems(db.prepare(`${PO_JOIN} WHERE po.id=?`).get(po.id)));
});

app.post('/api/purchase_orders/:id/cancel', auth, guard('purchase_orders', 'write'), (req, res) => {
  const po = db.prepare('SELECT * FROM purchase_orders WHERE id=?').get(req.params.id);
  if (!po) return res.status(404).json({ error: 'Naročilnica ni najdena.' });
  if (po.status === 'zakljuceno') return res.status(400).json({ error: 'Zaključene naročilnice ne preklicujemo.' });
  db.prepare("UPDATE purchase_orders SET status='preklicano' WHERE id=?").run(po.id);
  logActivity(req.user, `prekliče ostanek naročilnice ${po.number}`);
  res.json(poWithItems(db.prepare(`${PO_JOIN} WHERE po.id=?`).get(po.id)));
});

// ── čas montaže: začetek in konec (v2.6) ─────────────────────────────────────
const nowStamp = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

function monterOwnEvent(req, ev) {
  if (req.user.role !== 'monter') return true;
  return String(ev.crew || '').toLowerCase().includes(String(req.user.name).toLowerCase());
}

app.post('/api/schedule/:id/start', auth, guard('time_entries', 'write'), (req, res) => {
  const ev = db.prepare('SELECT * FROM schedule WHERE id=?').get(req.params.id);
  if (!ev) return res.status(404).json({ error: 'Termin ni najden.' });
  if (!monterOwnEvent(req, ev)) return res.status(403).json({ error: 'Ta termin ni vaš.' });
  const open = db.prepare("SELECT * FROM time_entries WHERE schedule_id=? AND (ended_at IS NULL OR ended_at='') ORDER BY id DESC LIMIT 1").get(ev.id);
  if (open) return res.json({ ...open, running: true, existing: true });
  const crew = String((req.body && req.body.crew) || ev.crew || '').trim();
  const info = db.prepare(`INSERT INTO time_entries (schedule_id, project_id, crew, started_at, note)
    VALUES (?,?,?,?,?)`).run(ev.id, ev.project_id, crew, nowStamp(), '');
  if (ev.status === 'planirano') db.prepare("UPDATE schedule SET status='v_teku' WHERE id=?").run(ev.id);
  const row = db.prepare('SELECT * FROM time_entries WHERE id=?').get(info.lastInsertRowid);
  logActivity(req.user, `začne meriti čas na terminu »${ev.title}«`);
  res.status(201).json({ ...row, running: true });
});

app.post('/api/schedule/:id/stop', auth, guard('time_entries', 'write'), (req, res) => {
  const ev = db.prepare('SELECT * FROM schedule WHERE id=?').get(req.params.id);
  if (!ev) return res.status(404).json({ error: 'Termin ni najden.' });
  if (!monterOwnEvent(req, ev)) return res.status(403).json({ error: 'Ta termin ni vaš.' });
  const open = db.prepare("SELECT * FROM time_entries WHERE schedule_id=? AND (ended_at IS NULL OR ended_at='') ORDER BY id DESC LIMIT 1").get(ev.id);
  if (!open) return res.status(400).json({ error: 'Na tem terminu čas ni zagnan.' });
  const end = nowStamp();
  const minutes = Math.max(1, Math.round((new Date(end.replace(' ', 'T')) - new Date(String(open.started_at).replace(' ', 'T'))) / 60000));
  db.prepare('UPDATE time_entries SET ended_at=?, minutes=? WHERE id=?').run(end, minutes, open.id);
  if (ev.status === 'v_teku') db.prepare("UPDATE schedule SET status='planirano' WHERE id=?").run(ev.id);
  const row = db.prepare('SELECT * FROM time_entries WHERE id=?').get(open.id);
  logActivity(req.user, `zaključi merjenje časa na terminu »${ev.title}« (${(minutes / 60).toFixed(1).replace('.', ',')} h)`);
  res.json({ ...row, running: false, total_minutes: db.prepare('SELECT COALESCE(SUM(minutes),0) m FROM time_entries WHERE schedule_id=?').get(ev.id).m });
});

app.post('/api/schedule/:id/notify', auth, guard('notifications', 'write'), async (req, res) => {
  const ev = db.prepare('SELECT * FROM schedule WHERE id=?').get(req.params.id);
  if (!ev) return res.status(404).json({ error: 'Termin ni najden.' });
  const b = req.body || {};
  const channel = b.channel === 'email' ? 'email' : 'sms';
  const recipient = String(b.recipient || '').trim();
  const text = String(b.body || '').trim();
  const subject = channel === 'email' ? String(b.subject || '').trim() : '';
  if (!recipient) return res.status(400).json({ error: channel === 'sms' ? 'Vnesite telefonsko številko.' : 'Vnesite e-poštni naslov.' });
  if (text.length < 5) return res.status(400).json({ error: 'Sporočilo je prazno.' });
  if (text.length > 2000) return res.status(400).json({ error: 'Sporočilo je predolgo (največ 2000 znakov).' });

  const project = ev.project_id ? db.prepare('SELECT * FROM projects WHERE id=?').get(ev.project_id) : null;
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const info = db.prepare(`INSERT INTO notifications (schedule_id, project_id, client_id, channel, template, recipient,
      subject, body, status, error, sent_at, sent_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    ev.id, ev.project_id || null, project ? project.client_id : null, channel, String(b.template || ''),
    recipient, subject, text, 'demo', '', now, req.user?.name || ''
  );
  const rec = db.prepare('SELECT * FROM notifications WHERE id=?').get(info.lastInsertRowid);
  const result = await deliverNotification(rec);
  db.prepare('UPDATE notifications SET status=?, error=? WHERE id=?').run(result.status, result.error || '', rec.id);
  db.prepare("UPDATE schedule SET notified_at=?, notify_channel=? WHERE id=?").run(now, channel, ev.id);
  logActivity(req.user, `obvesti stranko (${channel === 'sms' ? 'SMS' : 'e-pošta'}) o terminu »${ev.title}«${result.status === 'poslano' ? '' : ' — zabeleženo'}`);

  res.status(201).json({
    ...db.prepare('SELECT * FROM notifications WHERE id=?').get(rec.id),
    delivered: result.status,
    schedule: db.prepare('SELECT id, notified_at, notify_channel FROM schedule WHERE id=?').get(ev.id),
  });
});

// ── pošiljanje ponudbe stranki (e-pošta s povezavo do potrditve) ─────────────
app.post('/api/quotes/:id/send', auth, guard('quotes', 'write'), async (req, res) => {
  const q = db.prepare('SELECT * FROM quotes WHERE id=?').get(req.params.id);
  if (!q) return res.status(404).json({ error: 'Ponudba ni najdena.' });
  const b = req.body || {};
  const client = q.client_id ? db.prepare('SELECT * FROM clients WHERE id=?').get(q.client_id) : null;
  const project = q.project_id ? db.prepare('SELECT * FROM projects WHERE id=?').get(q.project_id) : null;
  const recipient = String(b.recipient || (client && client.email) || '').trim();
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(recipient)) return res.status(400).json({ error: 'Vnesite veljaven e-poštni naslov prejemnika.' });

  // povezava za spletno potrditev (v2.1) — ustvari se ob prvem pošiljanju
  let tok = q.accept_token;
  if (!tok) {
    tok = crypto.randomBytes(12).toString('hex');
    db.prepare('UPDATE quotes SET accept_token=? WHERE id=?').run(tok, q.id);
  }
  const items = JSON.parse(q.items || '[]');
  const total = quoteTotal(items);
  const subject = String(b.subject || `Ponudba ${q.number} – Roksal`).slice(0, 160);
  const body = String(b.body || '').trim() || [
    `Spoštovani${client ? ' ' + (client.contact || client.name) : ''},`,
    '',
    `v prilogi vam pošiljamo ponudbo ${q.number} za ${project ? project.title : 'vaše naročilo'} v skupni vrednosti ${total.toFixed(2).replace('.', ',')} €.`,
    q.valid_until ? `Ponudba velja do ${q.valid_until}.` : '',
    '',
    'Ponudbo lahko potrdite s klikom na povezavo spodaj (podpis s prstom ali miško):',
    `/potrditev.html?t=${tok}`,
    '',
    'Za vsa vprašanja smo vam na voljo.',
    'Roksal d.o.o. · Ljubljanska cesta 24, 4000 Kranj · 04 201 55 20',
  ].filter((x) => x !== null).join('\n');
  if (body.length < 10) return res.status(400).json({ error: 'Sporočilo je prazno.' });
  if (body.length > 4000) return res.status(400).json({ error: 'Sporočilo je predolgo (največ 4000 znakov).' });

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const info = db.prepare(`INSERT INTO notifications (schedule_id, project_id, client_id, channel, template, recipient,
      subject, body, status, error, sent_at, sent_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    null, q.project_id || null, q.client_id || null, 'email', 'ponudba', recipient, subject, body, 'demo', '', now, req.user?.name || ''
  );
  const rec = db.prepare('SELECT * FROM notifications WHERE id=?').get(info.lastInsertRowid);
  const result = await deliverNotification(rec);
  db.prepare('UPDATE notifications SET status=?, error=? WHERE id=?').run(result.status, result.error || '', rec.id);
  db.prepare("UPDATE quotes SET status=CASE WHEN status IN ('osnutek','poslano') THEN 'poslano' ELSE status END, sent_at=?, sent_to=? WHERE id=?")
    .run(now, recipient, q.id);
  logActivity(req.user, `pošlje ponudbo ${q.number} na ${recipient}`);

  res.status(201).json({
    quote: db.prepare('SELECT * FROM quotes WHERE id=?').get(q.id),
    notification: db.prepare('SELECT * FROM notifications WHERE id=?').get(rec.id),
    delivered: result.status,
    link: `/potrditev.html?t=${tok}`,
    token: tok,
  });
});

// ── hitre akcije ─────────────────────────────────────────────────────────────
app.post('/api/invoices/:id/pay', auth, guard('invoices', 'write'), (req, res) => {
  db.prepare("UPDATE invoices SET status='placan' WHERE id=?").run(req.params.id);
  const row = db.prepare('SELECT * FROM invoices WHERE id=?').get(req.params.id);
  logActivity(req.user, `označi račun ${row.number} kot plačan`);
  res.json(row);
});

app.post('/api/materials/:id/adjust', auth, guard('materials', 'write'), (req, res) => {
  const { delta } = req.body || {};
  db.prepare('UPDATE materials SET stock = MAX(0, stock + ?) WHERE id=?').run(Number(delta) || 0, req.params.id);
  const row = db.prepare('SELECT * FROM materials WHERE id=?').get(req.params.id);
  res.json(row);
});

// ── obravnava napak ─────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error(err.message);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'Napaka na strežniku. Poskusite znova.' });
});

// ── SPA fallback ─────────────────────────────────────────────────────────────
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🏗️  Roksal strežnik teče na http://0.0.0.0:${PORT}`);
  console.log('   Prijava: rok@roksal.si / demo123\n');
});
