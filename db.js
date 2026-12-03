// ─── Roksal · baza SQLite (shema + demo podatki za prodajno pisarno) ────────
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = path.join(DATA_DIR, 'roksal.db');

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'prodaja',
  color TEXT NOT NULL DEFAULT '#b45309',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'fizicna',
  tax_no TEXT DEFAULT '',
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  address TEXT DEFAULT '',
  city TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'terasa',
  status TEXT NOT NULL DEFAULT 'povprasevanje',
  address TEXT DEFAULT '',
  description TEXT DEFAULT '',
  start_date TEXT DEFAULT '',
  end_date TEXT DEFAULT '',
  budget REAL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS quotes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
  client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'osnutek',
  items TEXT NOT NULL DEFAULT '[]',
  notes TEXT DEFAULT '',
  valid_until TEXT DEFAULT '',
  group_no TEXT DEFAULT '',
  rev TEXT DEFAULT 'A',
  variant TEXT DEFAULT '',
  parent_id INTEGER,
  drawing_id INTEGER,
  accept_token TEXT DEFAULT '',
  accepted_at TEXT DEFAULT '',
  accepted_by TEXT DEFAULT '',
  accepted_ip TEXT DEFAULT '',
  accepted_sig TEXT DEFAULT '',
  viewed_at TEXT DEFAULT '',
  sent_at TEXT DEFAULT '',
  sent_to TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  reminded_at TEXT DEFAULT '',
  reminder_count INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS materials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  sku TEXT DEFAULT '',
  category TEXT DEFAULT 'Deske',
  stock REAL NOT NULL DEFAULT 0,
  unit TEXT DEFAULT 'm²',
  price REAL NOT NULL DEFAULT 0,
  min_stock REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS schedule (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  time TEXT DEFAULT '08:00',
  crew TEXT DEFAULT '',
  type TEXT NOT NULL DEFAULT 'montaza',
  notified_at TEXT DEFAULT '',
  notify_channel TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'planirano',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
  client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  number TEXT NOT NULL,
  amount REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'izdan',
  issued_date TEXT DEFAULT '',
  due_date TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS measurements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  image TEXT DEFAULT '',
  scale REAL DEFAULT 0,
  segments TEXT NOT NULL DEFAULT '[]',
  kind TEXT NOT NULL DEFAULT 'ograja',
  outline TEXT NOT NULL DEFAULT '[]',
  pad_pct REAL DEFAULT 0,
  board_dir TEXT NOT NULL DEFAULT 'vzdolz',
  height_cm REAL NOT NULL DEFAULT 100,
  post_spacing REAL NOT NULL DEFAULT 120,
  persp TEXT DEFAULT '',
  accuracy_pct REAL DEFAULT 0,
  checked_at TEXT DEFAULT '',
  length_basis TEXT DEFAULT 'obseg',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);


CREATE TABLE IF NOT EXISTS field_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  schedule_id INTEGER REFERENCES schedule(id) ON DELETE CASCADE,
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  number TEXT NOT NULL DEFAULT '',
  crew TEXT DEFAULT '',
  checklist TEXT NOT NULL DEFAULT '[]',
  photos_before TEXT NOT NULL DEFAULT '[]',
  photos_after TEXT NOT NULL DEFAULT '[]',
  signature TEXT DEFAULT '',
  signed_by TEXT DEFAULT '',
  issues TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  invoice_id INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
  finished_at TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);


CREATE TABLE IF NOT EXISTS sketches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  elements TEXT NOT NULL DEFAULT '[]',
  setup TEXT DEFAULT '',
  system TEXT NOT NULL DEFAULT 'ograja',
  notes TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'osnutek',
  created_by TEXT DEFAULT '',
  drawing_id INTEGER,
  quote_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS offcuts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile TEXT NOT NULL DEFAULT 'deska140',
  code TEXT NOT NULL DEFAULT '',
  len_mm REAL NOT NULL DEFAULT 0,
  qty INTEGER NOT NULL DEFAULT 1,
  location TEXT DEFAULT '',
  drawing_id INTEGER REFERENCES drawings(id) ON DELETE SET NULL,
  note TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS drawings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  measurement_id INTEGER REFERENCES measurements(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  system TEXT NOT NULL DEFAULT 'ograja',
  length_cm REAL NOT NULL DEFAULT 0,
  height_cm REAL NOT NULL DEFAULT 0,
  post_spacing REAL NOT NULL DEFAULT 120,
  post_size REAL NOT NULL DEFAULT 68,
  board_w REAL NOT NULL DEFAULT 140,
  board_gap REAL NOT NULL DEFAULT 8,
  board_dir TEXT NOT NULL DEFAULT 'vzdolz',
  status TEXT NOT NULL DEFAULT 'osnutek',
  rev INTEGER NOT NULL DEFAULT 1,
  rev_note TEXT DEFAULT '',
  rev_log TEXT NOT NULL DEFAULT '[]',
  segments TEXT NOT NULL DEFAULT '[]',
  public_token TEXT NOT NULL DEFAULT '',
  issued_at TEXT NOT NULL DEFAULT '',
  ready TEXT NOT NULL DEFAULT '',
  snapshot TEXT NOT NULL DEFAULT '',
  pad_pct REAL DEFAULT 0,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- v3.3: sporočila s terena (monter → pisarna) in odgovor pisarne
CREATE TABLE IF NOT EXISTS field_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  schedule_id INTEGER,
  project_id INTEGER,
  user_id INTEGER,
  user_name TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'opomba',
  message TEXT NOT NULL DEFAULT '',
  photo TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'novo',
  resolved_at TEXT,
  resolved_by TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_field_messages_status ON field_messages(status);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  schedule_id INTEGER,
  project_id INTEGER,
  client_id INTEGER,
  channel TEXT NOT NULL DEFAULT 'sms',
  template TEXT DEFAULT '',
  recipient TEXT DEFAULT '',
  subject TEXT DEFAULT '',
  body TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'demo',
  error TEXT DEFAULT '',
  sent_at TEXT DEFAULT '',
  sent_by TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  contact TEXT DEFAULT '',
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  address TEXT DEFAULT '',
  city TEXT DEFAULT '',
  tax_no TEXT DEFAULT '',
  lead_days INTEGER DEFAULT 5,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT DEFAULT '',
  supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  drawing_id INTEGER REFERENCES drawings(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'osnutek',
  expected_date TEXT DEFAULT '',
  ordered_at TEXT DEFAULT '',
  received_at TEXT DEFAULT '',
  note TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS purchase_order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  po_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  material_id INTEGER REFERENCES materials(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  sku TEXT DEFAULT '',
  unit TEXT DEFAULT 'kos',
  qty REAL NOT NULL DEFAULT 0,
  price REAL NOT NULL DEFAULT 0,
  received_qty REAL NOT NULL DEFAULT 0,
  note TEXT DEFAULT ''
);

-- Trdno shranjeni ključi za varno ponavljanje prevzema naročilnice.
CREATE TABLE IF NOT EXISTS purchase_creation_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_key TEXT NOT NULL UNIQUE,
  request_hash TEXT NOT NULL,
  response_json TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS quote_acceptance_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quote_id INTEGER NOT NULL UNIQUE,
  terms_hash TEXT NOT NULL,
  terms_json TEXT NOT NULL,
  accepted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quote_accept_lock (id INTEGER PRIMARY KEY);

CREATE TABLE IF NOT EXISTS purchase_number_lock (id INTEGER PRIMARY KEY);
CREATE TABLE IF NOT EXISTS purchase_number_counters (id INTEGER PRIMARY KEY, last_number INTEGER NOT NULL DEFAULT 0);

CREATE TABLE IF NOT EXISTS purchase_receipts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_key TEXT NOT NULL UNIQUE,
  order_id INTEGER NOT NULL,
  request_hash TEXT NOT NULL,
  response_json TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS time_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  schedule_id INTEGER,
  project_id INTEGER,
  crew TEXT DEFAULT '',
  started_at TEXT NOT NULL,
  ended_at TEXT DEFAULT '',
  minutes REAL DEFAULT 0,
  note TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- v3.41: nastavitve (podatki podjetja, številčenje dokumentov, prag donosnosti)
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS crew_rates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  rate REAL NOT NULL DEFAULT 22,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS project_costs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER,
  kind TEXT NOT NULL DEFAULT 'drugo',
  label TEXT DEFAULT '',
  amount REAL NOT NULL DEFAULT 0,
  date TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);


CREATE TABLE IF NOT EXISTS material_returns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  report_id INTEGER REFERENCES field_reports(id) ON DELETE CASCADE,
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  material_id INTEGER REFERENCES materials(id) ON DELETE SET NULL,
  name TEXT DEFAULT '',
  qty REAL NOT NULL DEFAULT 0,
  unit TEXT DEFAULT 'kos',
  status TEXT DEFAULT 'za_knjizenje',
  note TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  booked_at TEXT DEFAULT '',
  booked_by TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS warranty_claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  number TEXT NOT NULL DEFAULT '',
  gl_number TEXT DEFAULT '',
  date TEXT DEFAULT '',
  kind TEXT DEFAULT 'material',
  description TEXT DEFAULT '',
  photos TEXT NOT NULL DEFAULT '[]',
  status TEXT DEFAULT 'nova',
  resolution TEXT DEFAULT '',
  resolved_at TEXT DEFAULT '',
  resolved_by TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  notify_token TEXT DEFAULT '',
  notified_at TEXT DEFAULT '',
  reminded_at TEXT DEFAULT '',
  reminder_count INTEGER DEFAULT 0,
  rating INTEGER DEFAULT 0,
  rating_text TEXT DEFAULT '',
  rated_at TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS stock_adjustments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_key TEXT NOT NULL UNIQUE,
  material_id INTEGER NOT NULL,
  user_id INTEGER,
  user_name TEXT NOT NULL DEFAULT '',
  delta REAL NOT NULL,
  before_stock REAL,
  after_stock REAL,
  response_json TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Iteracija 3 (B14/B15): rezervacija materiala za termin in poraba ob montaži.
-- request_key je idempotentni ključ; statusi: rezervirano, izdano, porabljeno, sproščeno.
CREATE TABLE IF NOT EXISTS material_reservations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_key TEXT NOT NULL UNIQUE,
  schedule_id INTEGER REFERENCES schedule(id) ON DELETE SET NULL,
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  qty REAL NOT NULL,
  unit TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'rezervirano',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  consumed_at TEXT DEFAULT '',
  note TEXT DEFAULT ''
);

-- v3.28: shrani in nadaljuj — monterjevo delo s kodo, ki jo vpiše pisarna
CREATE TABLE IF NOT EXISTS monter_resume (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  title TEXT DEFAULT '',
  system TEXT DEFAULT '',
  payload TEXT NOT NULL,
  user_name TEXT DEFAULT '',
  user_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  used_at TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_name TEXT DEFAULT '',
  text TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

// migracije za baze, ustvarjene pred v1.9 (dodajanje stolpcev brez izgube podatkov)
try {
  const cols = db.prepare('PRAGMA table_info(measurements)').all().map((c) => c.name);
  if (!cols.includes('persp')) db.exec("ALTER TABLE measurements ADD COLUMN persp TEXT DEFAULT ''");
  // v2.9: zajem s terena — sistem, mere, izračun materiala in vijačenja, stanje
  const add29 = [
    ['length_cm', 'REAL DEFAULT 0'],
    ['system', "TEXT DEFAULT 'ograja'"],
    ['substrate', "TEXT DEFAULT 'beton'"],
    ['payload', "TEXT DEFAULT '{}'"],
    ['status', "TEXT DEFAULT 'osnutek'"],
    ['created_by', "TEXT DEFAULT ''"],
  ];
  for (const [name, type] of add29) {
    if (!cols.includes(name)) db.exec(`ALTER TABLE measurements ADD COLUMN ${name} ${type}`);
  }
  // v3.13: kontrolna mera (odstopanje meritve v %) in odseki pri načrtu
  [['accuracy_pct', 'REAL DEFAULT 0'], ['checked_at', "TEXT DEFAULT ''"], ['length_basis', "TEXT DEFAULT 'obseg'"]].forEach(([name, type]) => {
    if (!cols.includes(name)) db.exec(`ALTER TABLE measurements ADD COLUMN ${name} ${type}`);
  });
  // Iteracija 1 (zaupanja vredna mera): kakovost mer — viri, razredi, veriga,
  // diagonale, utemeljitev izjeme. Vse kot en JSON, brez novih tabel.
  if (!cols.includes('measure_meta')) db.exec("ALTER TABLE measurements ADD COLUMN measure_meta TEXT DEFAULT '{}'");
} catch (e) { console.error('migracija measurements:', e.message); }

// migracija v3.13: odseki (A/B/C) pri delavniški risbi
try {
  const dcols = db.prepare('PRAGMA table_info(drawings)').all().map((c) => c.name);
  if (!dcols.includes('segments')) db.exec("ALTER TABLE drawings ADD COLUMN segments TEXT DEFAULT '[]'");
  // migracija v3.14: javna povezava (QR na papirju) in datum izdaje (zaklep)
  if (!dcols.includes('public_token')) db.exec("ALTER TABLE drawings ADD COLUMN public_token TEXT DEFAULT ''");
  if (!dcols.includes('issued_at')) db.exec("ALTER TABLE drawings ADD COLUMN issued_at TEXT DEFAULT ''");
} catch (e) { console.error('migracija drawings:', e.message); }

// migracija v3.9: obvestilo stranki o rešeni garancijski prijavi
try {
  const wcols = db.prepare('PRAGMA table_info(warranty_claims)').all().map((c) => c.name);
  [['notify_token', "TEXT DEFAULT ''"], ['notified_at', "TEXT DEFAULT ''"],
   ['reminded_at', "TEXT DEFAULT ''"], ['reminder_count', 'INTEGER DEFAULT 0'],
   ['rating', 'INTEGER DEFAULT 0'], ['rating_text', "TEXT DEFAULT ''"], ['rated_at', "TEXT DEFAULT ''"]].forEach(([name, type]) => {
    if (!wcols.includes(name)) db.exec(`ALTER TABLE warranty_claims ADD COLUMN ${name} ${type}`);
  });
} catch (e) { console.error('migracija warranty_claims:', e.message); }

// migracija v2.1: spletna potrditev ponudbe (token, podpis, sled)
try {
  const qcols = db.prepare('PRAGMA table_info(quotes)').all().map((c) => c.name);
  const add = [
    ['accept_token', "TEXT DEFAULT ''"],
    ['accepted_at', "TEXT DEFAULT ''"],
    ['accepted_by', "TEXT DEFAULT ''"],
    ['accepted_ip', "TEXT DEFAULT ''"],
    ['accepted_sig', "TEXT DEFAULT ''"],
    ['viewed_at', "TEXT DEFAULT ''"],
  ];
  add.forEach(([name, type]) => {
    if (!qcols.includes(name)) db.exec(`ALTER TABLE quotes ADD COLUMN ${name} ${type}`);
  });
} catch (e) { console.error('migracija quotes (potrditev):', e.message); }

// migracija v2.5: obveščanje stranke iz termina
try {
  const scols = db.prepare('PRAGMA table_info(schedule)').all().map((c) => c.name);
  [['notified_at', "TEXT DEFAULT ''"], ['notify_channel', "TEXT DEFAULT ''"]].forEach(([name, type]) => {
    if (!scols.includes(name)) db.exec(`ALTER TABLE schedule ADD COLUMN ${name} ${type}`);
  });
} catch (e) { console.error('migracija schedule (obvestila):', e.message); }

// migracija v2.2: revizije ponudbe A/B/C
try {
  const qcols = db.prepare('PRAGMA table_info(quotes)').all().map((c) => c.name);
  [
    ['group_no', "TEXT DEFAULT ''"],
    ['rev', "TEXT DEFAULT 'A'"],
    ['variant', "TEXT DEFAULT ''"],
    ['parent_id', 'INTEGER'],
    ['drawing_id', 'INTEGER'],
  ].forEach(([name, type]) => {
    if (!qcols.includes(name)) db.exec(`ALTER TABLE quotes ADD COLUMN ${name} ${type}`);
  });
  // vsaka obstoječa ponudba je svoja skupina z različico A
  db.exec("UPDATE quotes SET group_no = number WHERE group_no IS NULL OR group_no = ''");
  db.exec("UPDATE quotes SET rev = 'A' WHERE rev IS NULL OR rev = ''");
} catch (e) { console.error('migracija quotes (revizije):', e.message); }

// v2.7 — naročilnice: dobavitelj, nabavna cena in dolžina palice na materialu
try {
  const mcols = db.prepare('PRAGMA table_info(materials)').all().map((c) => c.name);
  [['supplier_id', 'INTEGER'], ['cost', 'REAL DEFAULT 0'], ['bar_mm', 'REAL DEFAULT 0']].forEach(([name, type]) => {
    if (!mcols.includes(name)) db.exec(`ALTER TABLE materials ADD COLUMN ${name} ${type}`);
  });
} catch (e) { console.error('migracija materials (naročilnice):', e.message); }

// v2.5 — obvestila: stolpca error in sent_by sta dodana tudi na obstoječih bazah
try {
  const ncols = db.prepare('PRAGMA table_info(notifications)').all().map((c) => c.name);
  [['error', "TEXT DEFAULT ''"], ['sent_by', "TEXT DEFAULT ''"], ['subject', "TEXT DEFAULT ''"]].forEach(([name, type]) => {
    if (!ncols.includes(name)) db.exec(`ALTER TABLE notifications ADD COLUMN ${name} ${type}`);
  });
} catch (e) { console.error('migracija notifications:', e.message); }

function seed() {
  if (db.prepare('SELECT COUNT(*) c FROM users').get().c > 0) return;

  const hash = (pw) => bcrypt.hashSync(pw, 10);
  const insUser = db.prepare('INSERT INTO users (name,email,password_hash,role,color) VALUES (?,?,?,?,?)');
  insUser.run('Rok Sal', 'rok@roksal.si', hash('demo123'), 'admin', '#b45309');
  insUser.run('Nina Zupan', 'nina@roksal.si', hash('demo123'), 'prodaja', '#1d4ed8');
  insUser.run('Petra Horvat', 'petra@roksal.si', hash('demo123'), 'racunovodja', '#15703a');

  // ── kupci: fizične osebe + podjetja (tudi hrvaški trg) ────────────────────
  const insClient = db.prepare('INSERT INTO clients (name,type,tax_no,email,phone,address,city,notes) VALUES (?,?,?,?,?,?,?,?)');
  const clients = [
    ['Marko Zupan', 'fizicna', '', 'marko.zupan@gmail.com', '041 555 210', 'Ulica herojev 12', 'Kranj', 'Terasa ob hiši, želi barvo hrast.'],
    ['Ana Kovač', 'fizicna', '', 'ana.kovac@outlook.com', '031 204 887', 'Gorenjska cesta 4', 'Škofja Loka', 'Povpraševanje prišlo s spleta.'],
    ['Pizzeria Olivia', 'podjetje', 'SI44128763', 'info@pizzeria-olivia.si', '04 201 88 12', 'Glavni trg 8', 'Kranj', 'Letna terasa, montaža izven obratovalnega časa.'],
    ['Sunrose 7 d.o.o.', 'podjetje', 'SI11820455', 'recepcija@sunrose7.si', '04 572 90 10', 'Ribno 12', 'Bled', 'Hotel — večji projekt, napušč in terasa.'],
    ['Franci Hočevar', 'fizicna', '', 'franci.hocevar@siol.net', '040 812 340', 'Bled 22', 'Bled', 'Ograja ob jezeru, pogled na otok.'],
    ['Gradnja Novak d.o.o.', 'podjetje', 'SI88203417', 'narocila@gradnjanovak.si', '041 330 220', 'Poslovna cona 3', 'Kranj', 'B2B izvajalec — naroča material brez montaže.'],
    ['Vesna Dolinar', 'fizicna', '', 'vesna.dolinar@hotmail.com', '070 441 208', 'Ulica Alojzija Bitenc 18', 'Kranj', ''],
    ['Ivan Horvat', 'fizicna', '', 'ivan.horvat@gmail.com', '+385 91 555 2210', 'Ilica 42', 'Zagreb', 'Hrvaški trg — dostava v Zagreb.'],
    ['Hotel Ribno', 'podjetje', 'SI22908741', 'nabava@hotel-ribno.si', '04 578 90 20', 'Izletniška 44', 'Ribno', 'Fasada objekta, 120 m².'],
    ['Maja Šinkovec', 'fizicna', '', 'maja.sinkovec@gmail.com', '051 330 129', 'Cesta talcev 7', 'Kranj', ''],
  ];
  const clientIds = clients.map((c) => insClient.run(...c).lastInsertRowid);

  // ── naročila / projekti po tipu izdelka ──────────────────────────────────
  const insProject = db.prepare(
    'INSERT INTO projects (client_id,title,kind,status,address,description,start_date,end_date,budget) VALUES (?,?,?,?,?,?,?,?,?)'
  );
  const projects = [
    [clientIds[0], 'Terasa 34 m² – Zupan', 'terasa', 'narocilo', 'Ulica herojev 12, Kranj', 'WoodCore deska 140×25, hrast, montaža.', '2026-12-07', '2026-12-10', 4890],
    [clientIds[1], 'Terasa 22 m² – Kovač', 'terasa', 'narocilo', 'Gorenjska cesta 4, Škofja Loka', 'Deska antracit, podkonstrukcija na beton.', '2026-12-14', '2026-12-16', 3120],
    [clientIds[2], 'Letna terasa 48 m² – Pizzeria Olivia', 'terasa', 'dobava', 'Glavni trg 8, Kranj', 'Montaža v dveh fazah, izven obratovalnega časa.', '2026-11-30', '2026-12-03', 7250],
    [clientIds[3], 'Napušč in strop 25 m² – Sunrose 7', 'napusc', 'zakljuceno', 'Ribno 12, Bled', 'Zaključne letve, montaža z ekipo.', '2026-10-12', '2026-10-16', 4380],
    [clientIds[4], 'Ograja 18 m – Hočevar', 'ograja', 'ponudba', 'Bled 22, Bled', 'Prečna ograja DP57, hrast, inox stebri.', '2026-12-18', '2026-12-20', 3960],
    [clientIds[5], 'Ograja 26 m – Gradnja Novak (dobava)', 'ograja', 'ponudba', 'Poslovna cona 3, Kranj', 'B2B dobava materiala brez montaže.', '', '', 4210],
    [clientIds[6], 'Ograja 9 m – Dolinar', 'ograja', 'zakljuceno', 'Ulica Alojzija Bitenc 18, Kranj', 'Pokončna ograja, antracit.', '2026-10-20', '2026-10-22', 1980],
    [clientIds[7], 'Terasa 40 m² – Horvat (Zagreb)', 'terasa', 'povprasevanje', 'Ilica 42, Zagreb', 'Povpraševanje s spleta, dostava v Zagreb.', '', '', 0],
    [clientIds[8], 'Fasada 120 m² – Hotel Ribno', 'fasada', 'povprasevanje', 'Izletniška 44, Ribno', 'Fasadna deska, potrebna tudi podkonstrukcija.', '', '', 0],
    [clientIds[9], 'Fasada 60 m² – Šinkovec', 'fasada', 'povprasevanje', 'Cesta talcev 7, Kranj', 'Ogled dogovorjen, čaka na meritve.', '', '', 0],
    [clientIds[3], 'Pregradna stena 12 m² – Sunrose 7', 'pregradna', 'ponudba', 'Ribno 12, Bled', 'Zapiranje nadstreška.', '', '', 2140],
  ];
  const projectIds = projects.map((p) => insProject.run(...p).lastInsertRowid);

  // ── ponudbe (v m² / m) ───────────────────────────────────────────────────
  const insQuote = db.prepare(
    'INSERT INTO quotes (project_id,client_id,number,status,items,notes,valid_until) VALUES (?,?,?,?,?,?,?)'
  );
  const q = (desc, qty, unit, price) => ({ desc, qty, unit, price });
  const sec = (desc) => ({ section: true, desc, qty: 0, unit: '', price: 0 });
  const quoteRows = [
    [projectIds[0], clientIds[0], 'PON-2026-041', 'sprejeto', [
      q('WoodCore deska za teraso 140×25 – hrast (m²)', 34, 'm²', 98),
      q('Podkonstrukcija in distančniki (m²)', 34, 'm²', 22),
      q('Inox vijaki in pribor (komplet)', 1, 'komplet', 145),
      q('Montaža (m²)', 34, 'm²', 25),
    ], 'Garancija 15 let na material. Rok dobave 10 delovnih dni.', '2026-12-20'],
    [projectIds[1], clientIds[1], 'PON-2026-042', 'sprejeto', [
      q('WoodCore deska za teraso 140×25 – antracit (m²)', 22, 'm²', 98),
      q('Podkonstrukcija in distančniki (m²)', 22, 'm²', 22),
      q('Montaža (m²)', 22, 'm²', 25),
    ], '', '2026-12-18'],
    [projectIds[2], clientIds[2], 'PON-2026-038', 'sprejeto', [
      q('WoodCore deska za teraso 140×25 (m²)', 48, 'm²', 96),
      q('Podkonstrukcija (m²)', 48, 'm²', 22),
      q('Montaža v dveh fazah (m²)', 48, 'm²', 30),
    ], 'Montaža izven obratovalnega časa.', '2026-11-25'],
    // v3.38: ponudba z razdelki — razdelek ni postavka in ne šteje v skupni znesek
    [projectIds[4], clientIds[4], 'PON-2026-043', 'poslano', [
      sec('1. Material in dobava'),
      q('Ograja DP57 prečna – hrast (m)', 18, 'm', 132),
      q('Inox stebri 60×60 (kos)', 16, 'kos', 38),
      sec('2. Izvedba na objektu'),
      q('Montaža (m)', 18, 'm', 45),
    ], 'Cena velja ob prevzemu do 15. 12.', '2026-12-15'],
    [projectIds[5], clientIds[5], 'PON-2026-044', 'poslano', [
      q('Ograja DP57 pokončna – antracit (m)', 26, 'm', 118),
      q('Stebri in pribor (komplet)', 1, 'komplet', 420),
    ], 'B2B dobava brez montaže, prevzem v skladišču Kranj.', '2026-12-12'],
    [projectIds[10], clientIds[3], 'PON-2026-045', 'osnutek', [
      q('Fasadna deska WoodCore (m²)', 12, 'm²', 86),
      q('Podkonstrukcija (m²)', 12, 'm²', 24),
      q('Montaža (m²)', 12, 'm²', 28),
    ], 'Predračun za zapiranje nadstreška.', '2026-12-22'],
  ];
  quoteRows.forEach((row) => {
    const [pid, cid, num, status, items, notes, valid] = row;
    insQuote.run(pid, cid, num, status, JSON.stringify(items), notes, valid);
  });
  // v3.38: pri eni poslani ponudbi je potrditev zavarovana s kodo po e-pošti
  db.prepare("UPDATE quotes SET code_required=1 WHERE number='PON-2026-043'").run();

  // ── skladišče ────────────────────────────────────────────────────────────
  const insMat = db.prepare('INSERT INTO materials (name,sku,category,stock,unit,price,min_stock) VALUES (?,?,?,?,?,?,?)');
  [
    ['WoodCore deska za teraso 140×25 – hrast', 'WC-TER-140-H', 'Deske', 320, 'm²', 38.5, 80],
    ['WoodCore deska za teraso 140×25 – antracit', 'WC-TER-140-A', 'Deske', 64, 'm²', 38.5, 80],
    ['WoodCore deska za teraso 140×25 – siva', 'WC-TER-140-S', 'Deske', 180, 'm²', 38.5, 60],
    ['Ograja DP57 prečna – hrast', 'WC-OGR-DP57-H', 'Profili', 96, 'm', 44, 40],
    ['Ograja DP57 pokončna – antracit', 'WC-OGR-DP57-A', 'Profili', 31, 'm', 42, 40],
    ['Fasadna deska WoodCore 155×20', 'WC-FAS-155', 'Deske', 240, 'm²', 34, 100],
    ['Podkonstrukcija ALU 40×30', 'ALU-POD-4030', 'Podkonstrukcija', 210, 'm', 6.9, 80],
    ['Distančniki 4 mm (paket 100)', 'DIS-4-100', 'Podkonstrukcija', 12, 'paket', 12.5, 15],
    ['Inox vijak A2 5×50 (paket 100)', 'VIJ-A2-550', 'Pribor', 26, 'paket', 18.9, 10],
    ['Inox steber 60×60', 'STB-INOX-60', 'Pribor', 48, 'kos', 38, 20],
    ['Zaključna letev 20×20 – hrast', 'WC-LET-20-H', 'Profili', 150, 'm', 6.4, 50],
    ['Čistilo za WPC (1 l)', 'CIS-WPC-1', 'Pribor', 8, 'kos', 14.9, 6],
  ].forEach((m) => insMat.run(...m));

  // ── dobave in montaže ────────────────────────────────────────────────────
  const insSch = db.prepare('INSERT INTO schedule (project_id,title,date,time,crew,type,status,notes) VALUES (?,?,?,?,?,?,?,?)');
  [
    [projectIds[2], 'Montaža terase – dan 1 (Pizzeria Olivia)', '2026-11-30', '07:00', 'Igor Lozar, Marko Vidmar', 'montaza', 'planirano', 'Začetek pred odprtjem lokala.'],
    [projectIds[2], 'Montaža terase – dan 2', '2026-12-01', '07:00', 'Igor Lozar, Marko Vidmar', 'montaza', 'planirano', ''],
    [projectIds[0], 'Dostava materiala – Zupan', '2026-12-07', '08:00', 'Skladišče Kranj', 'dobava', 'planirano', '34 m² desk + podkonstrukcija.'],
    [projectIds[0], 'Montaža terase – Zupan', '2026-12-08', '08:00', 'Igor Lozar, Tilen Štrukelj', 'montaza', 'planirano', ''],
    [projectIds[1], 'Dostava materiala – Kovač', '2026-12-14', '08:00', 'Skladišče Kranj', 'dobava', 'planirano', ''],
    [projectIds[1], 'Montaža terase – Kovač', '2026-12-15', '08:00', 'Marko Vidmar', 'montaza', 'planirano', ''],
    [projectIds[4], 'Ogled in izmere – Hočevar', '2026-12-02', '10:00', 'Nina Zupan', 'ogled', 'planirano', 'Stranka pošlje fotografijo balkona.'],
    [projectIds[3], 'Prevzem napušča – Sunrose 7', '2026-11-20', '09:00', 'Igor Lozar', 'ogled', 'opravljeno', 'Stranka zadovoljna, podpisano.'],
  ].forEach((s) => insSch.run(...s));

  // ── računi ──────────────────────────────────────────────────────────────
  // v3.36: računi imajo postavke z lastno stopnjo DDV — osnova, DDV in znesek
  // se iz njih izračunajo, da je demo enak dejanskemu izračunu v aplikaciji.
  const insInv = db.prepare(`INSERT INTO invoices
    (project_id,client_id,number,amount,status,issued_date,due_date,kind,items,discount_pct,base,vat_amount,note,advance_amount)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const invSeed = [
    { p: projectIds[3], c: clientIds[3], no: 'RAČ-2026-071', st: 'placan', iss: '2026-10-16', due: '2026-10-30',
      note: 'Napušč Sunrose 7 — dobava in montaža v enem dnevu.',
      items: [
        { desc: 'Letve WoodCore 160 (opeka) — 42 m²', qty: 42, unit: 'm²', price: 52, vat: 22 },
        { desc: 'Podkonstrukcija alu 60 × 40 — 38 m', qty: 38, unit: 'm', price: 7.9, vat: 22 },
        { desc: 'Nerjaveč pritrdilni set A2', qty: 42, unit: 'kos', price: 6.4, vat: 22 },
        { desc: 'Montaža napušča, ekipa 2 (9,5 % — stanovanjski objekt)', qty: 1, unit: 'kos', price: 780, vat: 9.5 },
      ] },
    { p: projectIds[6], c: clientIds[6], no: 'RAČ-2026-064', st: 'placan', iss: '2026-10-22', due: '2026-11-05',
      note: '',
      items: [
        { desc: 'Deske WoodCore 140 — terasa 24 m²', qty: 24, unit: 'm²', price: 58, vat: 22 },
        { desc: 'Alu podkonstrukcija z nastavki', qty: 24, unit: 'kos', price: 9.5, vat: 22 },
        { desc: 'Montaža in čiščenje', qty: 1, unit: 'kos', price: 290, vat: 9.5 },
      ] },
    { p: projectIds[2], c: clientIds[2], no: 'RAČ-2026-069', st: 'placan', iss: '2026-11-10', due: '2026-11-24',
      note: 'Pizzeria Olivia — terasa pred gostinskim lokalom.',
      items: [
        { desc: 'Deske WoodCore 140 — 34 m²', qty: 34, unit: 'm²', price: 62, vat: 22 },
        { desc: 'Podkonstrukcija, pritrdila, vijaki', qty: 34, unit: 'kos', price: 11, vat: 22 },
        { desc: 'Montaža 2 dni, ekipa 3', qty: 2, unit: 'dan', price: 420, vat: 22 },
      ] },
    { p: projectIds[0], c: clientIds[0], no: 'RAČ-2026-074', st: 'izdan', iss: '2026-11-25', due: '2026-12-09',
      note: 'Terasa Zupan — 5 % popust za takojšnje plačilo.',
      discount: 5,
      items: [
        { desc: 'Deske WoodCore 140 — 34 m²', qty: 34, unit: 'm²', price: 54, vat: 22 },
        { desc: 'Alu pritrdila in distančniki', qty: 34, unit: 'kos', price: 4.2, vat: 22 },
        { desc: 'Montaža terase', qty: 1, unit: 'kos', price: 320, vat: 9.5 },
      ] },
    { p: projectIds[5], c: clientIds[5], no: 'RAČ-2026-070', st: 'zapadel', iss: '2026-11-05', due: '2026-11-19',
      note: 'Ogled zaključen, plačilo še ni prispelo.',
      items: [
        { desc: 'Ograja WoodCore, steklena polnila — 12 m', qty: 12, unit: 'm', price: 110, vat: 22 },
        { desc: 'Deske WoodCore 140 — 48 m²', qty: 48, unit: 'm²', price: 56, vat: 22 },
        { desc: 'Montaža ograje in terase', qty: 1, unit: 'kos', price: 420, vat: 9.5 },
      ] },
    // avansni račun: 30 % od posla, ločen dokument, ki se odšteje na končnem računu
    { p: projectIds[0], c: clientIds[0], no: 'RAČ-2026-075', st: 'placan', iss: '2026-11-18', due: '2026-11-25',
      kind: 'avans', note: 'Avans 30 % po ponudbi za teraso Zupan; odšteje se na končnem računu.',
      items: [{ desc: 'Avans 30 % po ponudbi (terasa Zupan)', qty: 1, unit: 'kos', price: 640, vat: 22 }] },
    // ta račun namenoma nima postavk: prikazuje zasilni izračun 22 % pri starih računih
    { p: projectIds[10], c: clientIds[3], no: 'RAČ-2026-073', st: 'izdan', iss: '2026-11-26', due: '2026-12-10', amountOnly: 2140, note: 'Uvoz iz starega programa (brez postavk).' },
  ];
  const invTot = (items, disc) => {
    const f = 1 - (Number(disc) || 0) / 100;
    let net = 0;
    let vat = 0;
    items.forEach((it) => { const line = it.qty * it.price; net += line; vat += line * (it.vat / 100); });
    const base = Math.round(net * f * 100) / 100;
    const v = Math.round(vat * f * 100) / 100;
    return { base, vat: v, amount: Math.round((base + v) * 100) / 100 };
  };
  invSeed.forEach((r) => {
    if (r.amountOnly) {
      insInv.run(r.p, r.c, r.no, r.amountOnly, r.st, r.iss, r.due, 'racun', '[]', 0, 0, 0, r.note || '', 0);
      return;
    }
    const t = invTot(r.items, r.discount);
    insInv.run(r.p, r.c, r.no, t.amount, r.st, r.iss, r.due, r.kind || 'racun', JSON.stringify(r.items),
      Number(r.discount) || 0, t.base, t.vat, r.note || '', 0);
  });
  // v3.37: pri plačanih računih zapišemo datum plačila (za plačilno disciplino),
  // pri zapadlem računu pa zgodovino opomnikov, da je lestvica vidna v demu.
  const dayPlus = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 19).replace('T', ' ');
  [
    ['RAČ-2026-071', 9], ['RAČ-2026-064', 12], ['RAČ-2026-069', 16], ['RAČ-2026-075', 6],
  ].forEach(([no, days]) => {
    const row = db.prepare('SELECT id, issued_date FROM invoices WHERE number=?').get(no);
    if (row) db.prepare("UPDATE invoices SET paid_at=? WHERE id=?").run(dayPlus(String(row.issued_date).slice(0, 10), days), row.id);
  });
  const late = db.prepare("SELECT id FROM invoices WHERE number='RAČ-2026-070'").get();
  if (late) {
    db.prepare("UPDATE invoices SET reminder_count=1, reminder_level=1, reminded_at=? WHERE id=?")
      .run(dayPlus('2026-11-17', 0), late.id);
  }

  // ── izmera iz fotografije (za prodajo) ──────────────────────────────────
  try {
    const imgPath = path.join(__dirname, 'seed', 'balcony-dataurl.txt');
    if (fs.existsSync(imgPath)) {
      const img = fs.readFileSync(imgPath, 'utf8').trim();
      const segments = [
        { label: 'Širina ograje', x1: 205, y1: 424, x2: 1062, y2: 430 },
        { label: 'Višina ograje', x1: 330, y1: 300, x2: 330, y2: 512 },
        { label: 'Razmik stebrov', x1: 330, y1: 300, x2: 652, y2: 300 },
      ];
      const outline = [
        { x: 205, y: 300 }, { x: 1062, y: 300 }, { x: 1062, y: 512 }, { x: 205, y: 512 },
      ];
      db.prepare(`INSERT INTO measurements (project_id,title,image,scale,segments,kind,outline,board_dir,height_cm,post_spacing,notes)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(
        projectIds[4], 'Ograja – Hočevar (foto stranke)', img, 2.1, JSON.stringify(segments),
        'ograja', JSON.stringify(outline), 'vzdolz', 100, 120,
        'Stranka poslala fotografijo; mere preveriti ob ogledu.'
      );
    }
  } catch (e) { console.warn('demo izmera ni bila dodana:', e.message); }

  // ── v2.9: demo zajem s terena (monterjev tok, brez fotografije) ─────────
  try {
    const has = db.prepare("SELECT COUNT(*) c FROM measurements WHERE created_by<>''").get().c;
    if (!has) {
      const pl = JSON.stringify({
        dims: { system: 'ograja', length_cm: 425, height_cm: 110, post_spacing: 120, board_w: 140, board_gap: 8, board_dir: 'vzdolz' },
        sources: { length_cm: 'rocno', height_cm: 'rocno' },
        quad: [],
      });
      db.prepare(`INSERT INTO measurements (project_id,title,image,scale,segments,kind,outline,board_dir,height_cm,post_spacing,notes,
        length_cm,system,substrate,payload,status,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
        projectIds[4], 'Zajem s terena — balkon Hočevar', '', 0, '[]', 'ograja', '[]', 'vzdolz', 110, 120,
        'Izmerjeno z metrom ob ogledu; deske pokončno po želji stranke.', 425, 'ograja', 'beton', pl, 'oddano', 'Igor Lozar');
    }
  } catch (e) { console.warn('demo zajem ni bil dodan:', e.message); }

  // ── poročilo o montaži (zaključen prevzem Sunrose 7) ────────────────────
  try {
    const done = db.prepare("SELECT * FROM schedule WHERE status='opravljeno' LIMIT 1").get();
    if (done) {
      const checks = [
        'Podlaga pripravljena in ravna', 'Podkonstrukcija po risbi', 'Razmik nosilcev po risbi',
        'Distančniki in pritrditev', 'Smer desk po risbi', 'Zaključne letve in profili',
        'Spoji poravnani, brez špranj', 'Vijačenje po predpisu', 'Varnost: konstrukcija trdna',
        'Čiščenje in predaja kupcu',
      ].map((label, i) => ({ key: 'c' + i, label, done: i < 9 }));
      db.prepare(`INSERT INTO field_reports (schedule_id,project_id,number,crew,checklist,photos_before,photos_after,signature,signed_by,issues,notes,finished_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,datetime('now','-9 days'))`).run(
        done.id, done.project_id, 'MN-2026-014', done.crew || 'Igor Lozar', JSON.stringify(checks),
        '[]', '[]', '', 'Recepcija Sunrose 7', '', 'Prevzem opravljen brez pripomb; stranka podpisala zapisnik na papirju.'
      );
    }
  } catch (e) { console.warn('demo poročilo ni bilo dodano:', e.message); }

  // ── aktivnost ───────────────────────────────────────────────────────────
  const insAct = db.prepare("INSERT INTO activity (user_name,text,created_at) VALUES (?,?,datetime('now',?))");
  insAct.run('Nina Zupan', 'doda ponudbo PON-2026-045 za Sunrose 7', '-35 minutes');
  insAct.run('Rok Sal', 'ustvari povpraševanje »Fasada 120 m² – Hotel Ribno«', '-2 hours');
  insAct.run('Petra Horvat', 'izda račun RAČ-2026-074 za Marka Zupana', '-5 hours');
  insAct.run('Nina Zupan', 'pošlje ponudbo PON-2026-043 za Francija Hočevarja', '-1 day');
  insAct.run('Igor Lozar', 'zaključi montažo napušča Sunrose 7', '-2 days');

  console.log('✓ Demo podatki vstavljeni');
}

// ─── demo delavniški načrti (v2.0) ──────────────────────────────────────────
// Dodajo se tudi v obstoječe baze, ker niso del začetnega sejanja uporabnikov.
// ── v3.0: demo ročna skica (monterjev risalni list) ──────────────────────
function seedSketches() {
  try {
    const project = db.prepare('SELECT id FROM projects ORDER BY id LIMIT 1 OFFSET 4').get();
    const projectId = project ? project.id : null;
    const hasSk = db.prepare('SELECT COUNT(*) c FROM sketches').get().c;
    if (!hasSk) {
      const el = [
        { type: 'post', x: 90, y: 120 }, { type: 'post', x: 330, y: 120 },
        { type: 'post', x: 570, y: 120 }, { type: 'post', x: 810, y: 120 },
        { type: 'board', x1: 90, y1: 160, x2: 810, y2: 160, w: 140 },
        { type: 'board', x1: 90, y1: 190, x2: 810, y2: 190, w: 140 },
        { type: 'board', x1: 90, y1: 220, x2: 810, y2: 220, w: 140 },
        { type: 'dim', x1: 90, y1: 70, x2: 810, y2: 70 },
        { type: 'dim', x1: 850, y1: 120, x2: 850, y2: 250 },
        { type: 'text', x: 120, y: 300, text: 'beton, 4 vložki M10 na steber' },
        { type: 'symbol', x: 760, y: 60, kind: 'zleb' },
      ];
      const setup = JSON.stringify({ px_per_m: 60, grid_cm: 25, snap: true, grid: true, canvas_h: 420 });
      db.prepare(`INSERT INTO sketches (project_id,title,elements,setup,system,notes,status,created_by)
        VALUES (?,?,?,?,?,?,?,?)`).run(
        projectId, 'Skica — ograja ob terasi, Žabnica', JSON.stringify(el), setup, 'ograja',
        'Risano na terenu s prstom; leva stran ob žlebu, stranka želi 5 mm režo.', 'oddano', 'Igor Lozar');
    }
  } catch (e) { console.warn('demo skica ni bila dodana:', e.message); }

}

function seedDrawings() {
  try {
    const have = db.prepare('SELECT COUNT(*) c FROM drawings').get().c;
    if (have > 0) return;
    const proj = (title) => (db.prepare('SELECT id FROM projects WHERE title = ?').get(title) || {}).id || null;
    const ins = db.prepare(`INSERT INTO drawings
      (project_id, measurement_id, title, system, length_cm, height_cm, post_spacing, post_size,
       board_w, board_gap, board_dir, status, rev, rev_note, rev_log, notes)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    ins.run(proj('Ograja 18 m – Hočevar'), 1, 'Ograja 18 m – Hočevar', 'ograja',
      1800, 110, 120, 68, 140, 8, 'vzdolz', 'izdan', 2, 'R2 – višina znižana s 120 na 110 cm',
      JSON.stringify([
        { rev: 1, at: '2026-11-24', note: 'prva izdaja po meritvi' },
        { rev: 2, at: '2026-11-26', note: 'R2 – višina znižana s 120 na 110 cm' },
      ]), 'Pritrditev na betonsko ploščo; barva hrast; inox stebri.');
    ins.run(proj('Terasa 34 m² – Zupan'), null, 'Terasa 34 m² – Zupan', 'terasa',
      600, 400, 40, 30, 140, 5, 'vzdolz', 'izdelava', 1, 'prva izdaja',
      JSON.stringify([{ rev: 1, at: '2026-11-27', note: 'prva izdaja po meritvi' }]),
      'Deska hrast; podkonstrukcija na beton; odvod vode proti travniku.');
    ins.run(proj('Fasada 120 m² – Hotel Ribno'), null, 'Fasada 120 m² – Hotel Ribno', 'fasada',
      1200, 400, 50, 40, 140, 6, 'pokoncno', 'osnutek', 1, 'za predračun',
      JSON.stringify([{ rev: 1, at: '2026-11-28', note: 'osnutek za ponudbo' }]),
      'Fasadna deska antracit; podkonstrukcija alu; dostop z odra.');
    console.log('✓ Demo delavniški načrti vstavljeni');
  } catch (e) { console.warn('demo načrti niso bili dodani:', e.message); }
}

// ─── demo: odrezki na polici (v3.31) ───────────────────────────────────────
// Ostanki prejšnjih razrezov; ≥ 400 mm so uporabni in se porabijo pred novo palico.
function seedOffcuts() {
  try {
    const have = db.prepare('SELECT COUNT(*) c FROM offcuts').get().c;
    if (have) return;
    const dr = db.prepare("SELECT id FROM drawings WHERE title LIKE 'Terasa%' LIMIT 1").get() || {};
    const rows = [
      ['nosilec', 'P40-2000', 2000, 14, 'polica A2', 'ostanek podkonstrukcije'],
      ['deska140', 'D150-1200', 1200, 12, 'polica A1', 'ostanek desk pri ograji 18 m'],
      ['letva60', 'Z45-900', 900, 4, 'polica A3', 'ostanek zaključnih letev'],
      ['steber68', 'S68-700', 700, 2, 'polica B1', 'ostanek stebrov'],
    ];
    const ins = db.prepare(`INSERT INTO offcuts (profile,code,len_mm,qty,location,drawing_id,note,created_by)
      VALUES (?,?,?,?,?,?,?,?)`);
    rows.forEach((r) => ins.run(r[0], r[1], r[2], r[3], r[4], dr.id || null, r[5], 'Igor Lozar'));
    console.log('✓ Demo odrezki na polici vstavljeni');
  } catch (e) { console.warn('demo odrezki niso bili dodani:', e.message); }
}

// ─── demo: poslana obvestila strankam (v2.5) ──────────────────────────────
function seedNotifications() {
  try {
    const have = db.prepare('SELECT COUNT(*) c FROM notifications').get().c;
    if (have) return;
    const rows = db.prepare(`SELECT s.*, p.client_id, p.title AS project_title, p.address AS project_address,
        c.name AS client_name, c.email AS client_email, c.phone AS client_phone, c.type AS client_type FROM schedule s
      LEFT JOIN projects p ON p.id = s.project_id LEFT JOIN clients c ON c.id = p.client_id
      WHERE s.date >= '2026-11-30' ORDER BY s.date LIMIT 2`).all();
    if (!rows.length) return;
    const ins = db.prepare(`INSERT INTO notifications (schedule_id, project_id, client_id, channel, template, recipient,
        subject, body, status, sent_at, sent_by) VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
    rows.forEach((r, i) => {
      const channel = i === 0 ? 'sms' : 'email';
      const when = `${Number(r.date.slice(8, 10))}. ${Number(r.date.slice(5, 7))}. ${r.date.slice(0, 4)}`;
      const who = r.client_type === 'podjetje' ? (r.client_name || 'stranka') : ((r.client_name || '').split(' ')[0] || 'stranka');
      const body = channel === 'sms'
        ? `Roksal: ${who}, ${when} ob ${r.time} prihajamo na ${r.project_address || 'dogovorjeni naslov'}. Ekipa: ${r.crew}. Za spremembo pokličite 04 201 55 20.`
        : `Spoštovani,\n\npotrjujemo dogovorjeni termin.\n\nTermin: ${r.title}\nDatum: ${when} ob ${r.time}\nNaslov: ${r.project_address || 'po dogovoru'}\nEkipa: ${r.crew}\n\nZa spremembo pokličite 04 201 55 20 ali odgovorite na to sporočilo.\n\nLep dan,\nRoksal d.o.o.`;
      ins.run(r.id, r.project_id, r.client_id, channel, i === 0 ? 'opomnik' : 'potrditev',
        channel === 'sms' ? (r.client_phone || '') : (r.client_email || ''),
        channel === 'sms' ? '' : `Potrditev termina – ${r.title}`, body, 'demo',
        '2026-11-28 16:20:00', 'Nina Zupan');
      db.prepare('UPDATE schedule SET notified_at=?, notify_channel=? WHERE id=?').run('2026-11-28 16:20', channel, r.id);
    });
    console.log(`✓ Demo obvestila: ${rows.length} (SMS + e-pošta)`);
  } catch (e) { console.warn('demo obvestila niso bila dodana:', e.message); }
}

// ─── demo: revizije ponudbe A/B/C (v2.2) ──────────────────────────────────
function seedQuoteRevisions() {
  try {
    const has = db.prepare("SELECT COUNT(*) c FROM quotes WHERE rev <> 'A'").get().c;
    if (has) return;
    const base = db.prepare("SELECT * FROM quotes WHERE status = 'poslano' AND number = 'PON-2026-043'").get()
      || db.prepare("SELECT * FROM quotes WHERE status = 'poslano' ORDER BY id DESC LIMIT 1").get();
    if (!base) return;
    const items = JSON.parse(base.items || '[]');
    const total = items.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
    const insert = db.prepare(`INSERT INTO quotes (project_id, client_id, number, status, items, notes, valid_until,
        group_no, rev, variant, parent_id) VALUES (?,?,?,?,?,?,?,?,?,?,?)`);

    // B: alu zaključni profili + skrita pritrditev
    const itemsB = items.concat([{ desc: 'Alu zaključni profil, skrita pritrditev (m)', qty: 18, unit: 'm', price: 12.5 }]);
    insert.run(base.project_id, base.client_id, `${base.number}-B`, 'poslano', JSON.stringify(itemsB),
      (base.notes || '') + '\nRazličica B: alu zaključni profili in skrita pritrditev — brez vidnih vijakov.',
      base.valid_until, base.group_no || base.number, 'B', 'Alu zaključki, skrita pritrditev', base.id);

    // v3.38: razdelek brez postavk (npr. po odstranitvi montaže) v različici ne ostane
    const tidy = (list) => {
      const out = [];
      list.forEach((it, i) => {
        if (!it.section) { out.push(it); return; }
        let j = i + 1; let has = false;
        while (j < list.length && !list[j].section) { has = true; j++; }
        if (has) out.push(it);
      });
      return out;
    };

    // C: samo dobava, montažo izvede kupec
    const itemsC = tidy(items.filter((i) => !/montaž/i.test(i.desc)));
    insert.run(base.project_id, base.client_id, `${base.number}-C`, 'poslano', JSON.stringify(itemsC),
      (base.notes || '') + '\nRazličica C: samo dobava materiala, montažo izvede kupec po priloženi risbi.',
      base.valid_until, base.group_no || base.number, 'C', 'Samo dobava, brez montaže', base.id);

    db.prepare("UPDATE quotes SET group_no=?, variant=? WHERE id=?").run(base.group_no || base.number, 'Osnovna izvedba', base.id);
    db.prepare('INSERT INTO activity (user_name, text) VALUES (?,?)').run('Rok Sal',
      `pripravi različice ponudbe ${base.group_no || base.number}: A osnovna, B alu zaključki, C samo dobava`);
    console.log(`✓ Demo revizije ponudbe ${base.group_no || base.number} (A/B/C) · A ${total.toFixed(2)} €`);
  } catch (e) { console.warn('demo revizije niso bile dodane:', e.message); }
}

// ─── demo: poveži ponudbo z delavniško risbo (3D predogled, v2.3) ──────────
function seedQuoteDrawing() {
  try {
    let linked = 0;
    // 1) skupina PON-2026-043 → risba ograje
    const d = db.prepare("SELECT * FROM drawings WHERE system = 'ograja' ORDER BY id LIMIT 1").get();
    if (d) {
      linked += db.prepare("UPDATE quotes SET drawing_id=? WHERE group_no = 'PON-2026-043' AND drawing_id IS NULL").run(d.id).changes;
    }
    // 2) ostale ponudbe: risba istega naročila, če obstaja
    db.prepare('SELECT * FROM quotes WHERE drawing_id IS NULL AND project_id IS NOT NULL').all().forEach((q) => {
      const dr = db.prepare('SELECT id FROM drawings WHERE project_id=? ORDER BY id DESC LIMIT 1').get(q.project_id);
      if (dr) linked += db.prepare('UPDATE quotes SET drawing_id=? WHERE id=?').run(dr.id, q.id).changes;
    });
    if (linked) console.log(`✓ Demo 3D: ${linked} ponudb povezanih z delavniškimi risbami`);
  } catch (e) { console.warn('demo 3D povezava ni bila dodana:', e.message); }
}

// ─── demo: potrjena ponudba (v2.1) ─────────────────────────────────────────
function seedQuoteAcceptance() {
  try {
    // samo enkrat: če je katera koli ponudba že potrjena, ne dodajaj več
    const any = db.prepare("SELECT COUNT(*) c FROM quotes WHERE accepted_at IS NOT NULL AND accepted_at <> ''").get().c;
    if (any) return;
    const q = db.prepare("SELECT * FROM quotes WHERE status='sprejeto' ORDER BY id LIMIT 1").get();
    if (!q) return;
    const token = require('crypto').randomBytes(12).toString('hex');
    db.prepare(`UPDATE quotes SET accept_token=?, accepted_at=?, accepted_by=?, accepted_ip=?, viewed_at=?
      WHERE id=?`).run(token, '2026-11-25 09:14:22', 'Recepcija Sunrose 7', '93.103.42.118', '2026-11-25 09:11:05', q.id);
    console.log('✓ Demo potrditev ponudbe', q.number);
  } catch (e) { console.warn('demo potrditev ni bila dodana:', e.message); }
}

// ─── demo: urni postavke ekip (v2.6) ──────────────────────────────────────
function seedCrewRates() {
  try {
    const have = db.prepare('SELECT COUNT(*) c FROM crew_rates').get().c;
    if (have) return;
    const names = new Set();
    db.prepare('SELECT crew FROM schedule').all().forEach((r) => {
      String(r.crew || '').split(',').map((x) => x.trim()).filter(Boolean).forEach((n) => names.add(n));
    });
    const ins = db.prepare('INSERT OR IGNORE INTO crew_rates (name, rate) VALUES (?,?)');
    const known = { 'Igor Lozar': 24, 'Marko Vidmar': 21, 'Nina Zupan': 25, 'Skaldisce Kranj': 18, 'Skladišče Kranj': 18 };
    let n = 0;
    names.forEach((name) => { ins.run(name, known[name] || 22); n++; });
    if (n) console.log(`✓ Demo urne postavke ekip (${n})`);
  } catch (e) { console.warn('urne postavke niso bile dodane:', e.message); }
}

// ─── demo: zabeležen čas in drugi stroški (v2.6) ──────────────────────────
function seedTimeAndCosts() {
  try {
    // nabavna cena postavk (za maržo): material ~58 % prodajne cene, montaža brez nabavne
    let touched = 0;
    db.prepare('SELECT id, items FROM quotes').all().forEach((q) => {
      let items;
      try { items = JSON.parse(q.items || '[]'); } catch (e) { return; }
      let changed = false;
      items.forEach((it) => {
        if (it.cost !== undefined && it.cost !== null) return;
        const isWork = /montaž|montaz|delo|vgradnj/i.test(String(it.desc || ''));
        it.cost = isWork ? 0 : Math.round(Number(it.price || 0) * 0.58 * 100) / 100;
        changed = true;
      });
      if (changed) { db.prepare('UPDATE quotes SET items=? WHERE id=?').run(JSON.stringify(items), q.id); touched++; }
    });
    if (touched) console.log(`✓ Demo nabavne cene na ${touched} ponudbah`);

    if (!db.prepare('SELECT COUNT(*) c FROM time_entries').get().c) {
      const ins = db.prepare(`INSERT INTO time_entries (schedule_id, project_id, crew, started_at, ended_at, minutes, note)
        VALUES (?,?,?,?,?,?,?)`);
      // zaključen napušč Sunrose 7 — dve ekipi, dva dni
      const ev = db.prepare("SELECT * FROM schedule WHERE title LIKE '%Prevzem napušča%' LIMIT 1").get();
      if (ev) {
        ins.run(ev.id, ev.project_id, 'Igor Lozar', '2026-11-16 07:05', '2026-11-16 12:35', 330, 'Montaža podkonstrukcije');
        ins.run(ev.id, ev.project_id, 'Igor Lozar, Marko Vidmar', '2026-11-17 07:10', '2026-11-17 11:40', 270, 'Deske in zaključne letve');
      }
      // ograja Dolinar (zaključeno, brez termina v koledarju)
      const pr = db.prepare("SELECT * FROM projects WHERE title LIKE '%Dolinar%' LIMIT 1").get();
      if (pr) {
        ins.run(null, pr.id, 'Marko Vidmar', '2026-10-20 08:00', '2026-10-20 15:30', 450, 'Postavitev stebrov in ograje');
      }
      // letna terasa Pizzeria Olivia — priprava in nakladanje pred montažo
      const pizz = db.prepare("SELECT * FROM projects WHERE title LIKE '%Pizzeria%' LIMIT 1").get();
      if (pizz) {
        ins.run(null, pizz.id, 'Igor Lozar, Marko Vidmar', '2026-11-27 07:00', '2026-11-27 12:30', 330, 'Priprava materiala in nakladanje');
      }
      // ograja Hočevar — ogled in izmere
      const hoc = db.prepare("SELECT * FROM projects WHERE title LIKE '%Hočevar%' LIMIT 1").get();
      if (hoc) {
        ins.run(null, hoc.id, 'Nina Zupan', '2026-11-26 09:00', '2026-11-26 11:00', 120, 'Ogled in izmere pri stranki');
      }
      console.log('✓ Demo zabeležen čas montaž');
    }

    if (!db.prepare('SELECT COUNT(*) c FROM project_costs').get().c) {
      const ins = db.prepare('INSERT INTO project_costs (project_id, kind, label, amount, date) VALUES (?,?,?,?,?)');
      const pid = (needle) => (db.prepare('SELECT id FROM projects WHERE title LIKE ? LIMIT 1').get('%' + needle + '%') || {}).id;
      const p4 = pid('Sunrose');       // napušč (zaključeno)
      const p3 = pid('Pizzeria');      // letna terasa
      const p5 = pid('Hočevar');       // ograja Bled
      const p7 = pid('Dolinar');
      if (p4) { ins.run(p4, 'prevoz', 'Prevoz materiala Ribno – 2 vožnji', 84, '2026-11-16'); ins.run(p4, 'najem', 'Najem odra 2 dni', 120, '2026-11-16'); }
      if (p3) ins.run(p3, 'najem', 'Najem odra in zaščitne mreže', 180, '2026-11-30');
      if (p5) ins.run(p5, 'prevoz', 'Prevoz materiala Bled', 62, '2026-12-18');
      if (p7) ins.run(p7, 'drugo', 'Barva in pribor', 46, '2026-10-20');
      console.log('✓ Demo drugi stroški po naročilih');
    }
  } catch (e) { console.warn('demo čas/stroški niso bili dodani:', e.message); }
}

// v3.71: materiali za kode iz razrezne liste, ki jih register še ni imel.
// Nabavna cena je izpeljana iz cenika Delavnice (prodajna ÷ 1,62), zato se
// cena v naročilnici in v ponudbi ne razhajata. Zaloga je 0 — vnese se s prevzemom.
const MAT_371 = [
  ['Deska WoodCore 150×25 – palica 4 m', 'D150-BAR', 'Deske', 0, 'kos', 33.83, 0, 'WoodCore'],
  ['Deska WoodCore 90×25 – palica 3 m', 'D90-BAR', 'Deske', 0, 'kos', 17.41, 0, 'WoodCore'],
  ['Zaključna letev 45×55 – palica 4 m', 'Z45-BAR', 'Profili', 0, 'kos', 20.99, 0, 'WoodCore'],
  ['Macesnova morala 40×60 – palica 4 m', 'ML46-BAR', 'Profili', 0, 'kos', 12.84, 0, 'WoodCore'],
  ['Podložna letev 40×30 – palica 2,2 m', 'P40-BAR', 'Podkonstrukcija', 0, 'kos', 8.42, 0, 'AluTrade'],
  ['Alu cev 20×60×2 – palica 6 m', 'AC20-BAR', 'Podkonstrukcija', 0, 'kos', 34.81, 0, 'AluTrade'],
  ['Deska ROMB 67×26 – palica 5,8 m', 'RM67-BAR', 'Deske', 0, 'kos', 39.38, 0, 'WoodCore'],
  ['Polna deska 128×16,5 – palica 2,2 m', 'PL128-BAR', 'Deske', 0, 'kos', 16.98, 0, 'WoodCore'],
  ['Polna deska 100×12 – palica 5,8 m', 'PL100-BAR', 'Deske', 0, 'kos', 32.94, 0, 'WoodCore'],
  ['Polna deska 57×32 – palica 5,8 m', 'PL57-BAR', 'Deske', 0, 'kos', 37.23, 0, 'WoodCore'],
  ['Deska KUBO 80×42 – palica 5,8 m', 'KB80-BAR', 'Deske', 0, 'kos', 46.54, 0, 'WoodCore'],
  ['Ročaj WoodCore 92×45 – palica 5,8 m', 'R92-BAR', 'Deske', 0, 'kos', 50.84, 0, 'WoodCore'],
  ['Kniping vijak inox 3,9×32 (kos)', 'V39-KOS', 'Pribor', 0, 'kos', 0.15, 200, 'Inox'],
  ['Vijak inox 4,2×25 (kos)', 'V42-KOS', 'Pribor', 0, 'kos', 0.1, 100, 'Inox'],
  ['Turbo vijak za beton 6,7×80 (kos)', 'T67-KOS', 'Pribor', 0, 'kos', 0.34, 100, 'Inox'],
  ['Sveder 3,2 mm (kos)', 'SV32-KOS', 'Pribor', 0, 'kos', 1.48, 4, 'Inox'],
  ['Sveder 4,2 mm (kos)', 'SV42-KOS', 'Pribor', 0, 'kos', 1.6, 4, 'Inox'],
  ['Sveder 5,0 mm (kos)', 'SV50-KOS', 'Pribor', 0, 'kos', 1.73, 2, 'Inox'],
  ['Sveder 6,0 mm (kos)', 'SV60-KOS', 'Pribor', 0, 'kos', 1.91, 2, 'Inox'],
  ['L-kotnik inox (kos)', 'LK-KOS', 'Pribor', 0, 'kos', 1.17, 100, 'Inox'],
  ['Fasadni klip (kos)', 'KL-KOS', 'Pribor', 0, 'kos', 0.37, 500, 'Pribor'],
];

// ─── demo: dobavitelji, nabavni material in naročilnice (v2.7) ────────────
function seedSupply() {
  try {
    // 1) dobavitelji
    if (!db.prepare('SELECT COUNT(*) c FROM suppliers').get().c) {
      const ins = db.prepare(`INSERT INTO suppliers (name, contact, email, phone, address, city, tax_no, lead_days, notes)
        VALUES (?,?,?,?,?,?,?,?,?)`);
      ins.run('WoodCore Balkan d.o.o.', 'Miha Kos', 'narocila@woodcore-balkan.si', '01 555 21 40', 'Poslovna cona 8', 'Ljubljana', 'SI33445511', 5, 'Deske in profili, prevoz vsak torek in četrtek.');
      ins.run('AluTrade SI d.o.o.', 'Sara Vidmar', 'prodaja@alutrade.si', '01 724 88 10', 'Obrtna ulica 3', 'Domžale', 'SI11902384', 7, 'Podkonstrukcija, alu profili; palice 6000 mm.');
      ins.run('Inox Line d.o.o.', 'Primož Zajc', 'info@inoxline.si', '04 201 92 70', 'Savska cesta 12', 'Kranj', 'SI44205631', 3, 'Inox stebri, vijaki; dostava v Kranju v 2–3 dneh.');
      ins.run('Pribor Commerce d.o.o.', 'Nina Košir', 'narocila@pribor-commerce.si', '03 891 22 40', 'Šenčurska 21', 'Šenčur', 'SI77120944', 2, 'Sponе, distančniki, pritrdilni kompleti.');
      console.log('✓ Demo dobavitelji (4)');
    }
    const sup = (needle) => (db.prepare('SELECT id FROM suppliers WHERE name LIKE ? LIMIT 1').get('%' + needle + '%') || {}).id;

    // 2) nabavni material po kodah razrezne liste (SKU = koda profila + -BAR / -KOS)
    const mats = [
      ['WoodCore deska 140×25 hrast – palica 3 m', 'D140-BAR', 'Deske', 42, 'kos', 41.1, 0, 'WoodCore'],
      ['WoodCore deska 140×25 antracit – palica 3 m', 'D140A-BAR', 'Deske', 8, 'kos', 41.1, 0, 'WoodCore'],
      ['WoodCore deska 90×25 – palica 3 m', 'D90-BAR', 'Deske', 15, 'kos', 28.2, 0, 'WoodCore'],
      ['Zaključna letev 60×25 – palica 4 m', 'L60-BAR', 'Profili', 12, 'kos', 34, 0, 'WoodCore'],
      ['Inox steber 68×68 – palica 3 m', 'S68-BAR', 'Profili', 6, 'kos', 37.8, 0, 'Inox'],
      ['Nosilec 50×30 – palica 6 m', 'N50-BAR', 'Podkonstrukcija', 20, 'kos', 37.2, 0, 'AluTrade'],
      ['Alu profil 40×40 – palica 6 m', 'A40-BAR', 'Podkonstrukcija', 14, 'kos', 56.4, 0, 'AluTrade'],
      ['Vijak inox A2 5×50 (paket 100)', 'V50-100', 'Pribor', 26, 'paket', 12.9, 0, 'Inox'],
      ['Spona za desko (kos)', 'SP-KOS', 'Pribor', 2400, 'kos', 0.24, 0, 'Pribor'],
      ['Pritrdilni komplet za steber (kos)', 'PK-KOS', 'Pribor', 40, 'kos', 6.2, 0, 'Pribor'],
      ['Distančnik podkonstrukcije (kos)', 'DS-KOS', 'Pribor', 900, 'kos', 0.6, 0, 'Pribor'],
      // v3.70: obešalo se kupuje v paketu 50 kosov († dogovor z dobaviteljem).
      // Enota materiala je »paket« — tako so zaloga, naročanje in prevzem v isti
      // enoti kot pri V50-100 (10 % marža ostane v postavki »Nosilci in obešala (m²)«).
      ['Obešalo za napušč – nastavljivo (paket 50 kosov)', 'OB-PAK', 'Pribor', 0, 'paket', 210, 0, 'Inox'],
      // v3.71: vse ostale kode iz razrezne liste (palice + drobni material), da
      // nobena vrstica naročilnice ne pade več na »-BAR« brez dobavitelja in cene
    ].concat(MAT_371);
    const insMat = db.prepare(`INSERT INTO materials (name, sku, category, stock, unit, price, min_stock, supplier_id, cost, bar_mm)
      VALUES (?,?,?,?,?,?,?,?,?,?)`);
    let added = 0;
    mats.forEach(([name, sku, cat, stock, unit, cost, minStock, supplier]) => {
      if (db.prepare('SELECT id FROM materials WHERE sku=?').get(sku)) return;
      const sell = Math.round(cost * 1.62 * 100) / 100;
      const barM = String(name).match(/(\d+(?:,\d+)?) m$/);
      const bar = /BAR$/.test(sku) ? Math.round(Number(barM ? barM[1].replace(',', '.') : 3) * 1000) : 0;
      insMat.run(name, sku, cat, stock, unit, sell, minStock || 0, sup(supplier), cost, bar);
      added++;
    });
    if (added) console.log(`✓ Demo nabavni materiali (${added})`);

    // 3) obstoječim materialom dobavitelj + nabavna cena, če še nimajo
    db.prepare("SELECT * FROM materials WHERE supplier_id IS NULL OR supplier_id = 0 OR cost IS NULL OR cost = 0").all().forEach((m) => {
      const s2 = /desk|fasad/i.test(m.name) ? sup('WoodCore') : /alu|podkonstr/i.test(m.name) ? sup('AluTrade') : /vijak|inox|steber/i.test(m.name) ? sup('Inox') : sup('Pribor');
      db.prepare('UPDATE materials SET supplier_id=?, cost=? WHERE id=?').run(s2, Math.round(Number(m.price) * 0.62 * 100) / 100, m.id);
    });

    // 4) demo naročilnice
    if (!db.prepare('SELECT COUNT(*) c FROM purchase_orders').get().c) {
      const proj = (needle) => (db.prepare('SELECT * FROM projects WHERE title LIKE ? LIMIT 1').get('%' + needle + '%') || {});
      const matBy = (sku) => db.prepare('SELECT * FROM materials WHERE sku=?').get(sku) || {};
      const insPO = db.prepare(`INSERT INTO purchase_orders (number, supplier_id, project_id, drawing_id, status, expected_date, ordered_at, received_at, note)
        VALUES (?,?,?,?,?,?,?,?,?)`);
      const insItem = db.prepare(`INSERT INTO purchase_order_items (po_id, material_id, name, sku, unit, qty, price, received_qty, note)
        VALUES (?,?,?,?,?,?,?,?,?)`);

      // a) poslana naročilnica za ograjo Hočevar (risba R2)
      const hoc = proj('Hočevar');
      const dr = db.prepare('SELECT * FROM drawings WHERE project_id=? ORDER BY id LIMIT 1').get(hoc.id) || {};
      const po1 = insPO.run('NAR-2026-016', sup('WoodCore'), hoc.id || null, dr.id || null, 'poslano',
        '2026-12-03', '2026-11-27 09:12', '', 'Palice za ograjo 18 m; dostava na Bled.').lastInsertRowid;
      const d140 = matBy('D140-BAR');
      const l60 = matBy('L60-BAR');
      insItem.run(po1, d140.id || null, d140.name || 'WoodCore deska 140×25 hrast – palica 3 m', 'D140-BAR', 'kos', 14, Number(d140.cost || 41.1), 0, 'Razrez po R2');
      insItem.run(po1, l60.id || null, l60.name || 'Zaključna letev 60×25 – palica 4 m', 'L60-BAR', 'kos', 4, Number(l60.cost || 34), 0, 'Zaključne letve');

      // b) delno prejeta naročilnica pri Inox Line (ograja Hočevar)
      const s68 = matBy('S68-BAR');
      const po2 = insPO.run('NAR-2026-017', sup('Inox'), hoc.id || null, dr.id || null, 'delno_prejeto',
        '2026-11-26', '2026-11-24 08:40', '', 'Stebri – dostava v dveh delih.').lastInsertRowid;
      insItem.run(po2, s68.id || null, s68.name || 'Inox steber 68×68 – palica 3 m', 'S68-BAR', 'kos', 8, Number(s68.cost || 37.8), 4, 'Prva pošiljka 4 kosi');
      const pk = matBy('PK-KOS');
      insItem.run(po2, pk.id || null, pk.name || 'Pritrdilni komplet za steber (kos)', 'PK-KOS', 'kos', 16, Number(pk.cost || 6.2), 16, '');

      // c) zaključena naročilnica za teraso Zupan
      const zup = proj('Zupan');
      const po3 = insPO.run('NAR-2026-018', sup('AluTrade'), zup.id || null, null, 'zakljuceno',
        '2026-11-18', '2026-11-12 10:05', '2026-11-18 14:20', 'Podkonstrukcija za teraso 34 m².').lastInsertRowid;
      const n50 = matBy('N50-BAR');
      insItem.run(po3, n50.id || null, n50.name || 'Nosilec 50×30 – palica 6 m', 'N50-BAR', 'kos', 9, Number(n50.cost || 37.2), 9, '');
      console.log('✓ Demo naročilnice (3)');
    }
  } catch (e) { console.warn('demo dobava ni bila dodana:', e.message); }
}

// ─── demo: uporabniki po vlogah (v2.8) ────────────────────────────────────
function seedUsers() {
  try {
    const ins = db.prepare('INSERT OR IGNORE INTO users (name,email,password_hash,role,color) VALUES (?,?,?,?,?)');
    const hash = (pw) => bcrypt.hashSync(pw, 10);
    const have = db.prepare('SELECT COUNT(*) c FROM users').get().c;
    if (!have) return;
    if (!db.prepare('SELECT id FROM users WHERE email=?').get('igor@roksal.si')) {
      ins.run('Igor Lozar', 'igor@roksal.si', hash('demo123'), 'monter', '#0e7490');
      console.log('✓ Demo uporabnik monter (Igor Lozar)');
    }
    // vloge uskladimo z dokumentacijo
    const roles = { 'rok@roksal.si': 'admin', 'nina@roksal.si': 'prodaja', 'petra@roksal.si': 'racunovodja', 'igor@roksal.si': 'monter' };
    Object.keys(roles).forEach((email) => {
      db.prepare('UPDATE users SET role=? WHERE email=? AND role<>?').run(roles[email], email, roles[email]);
    });
  } catch (e) { console.warn('demo uporabniki niso bili usklajeni:', e.message); }
}

// ── v3.3: demo sporočila s terena ───────────────────────────────────────────
function seedFieldMessages() {
  try {
    if (db.prepare('SELECT COUNT(*) c FROM field_messages').get().c > 0) return;
    const sc = db.prepare("SELECT * FROM schedule WHERE crew LIKE '%Igor%' ORDER BY date, time LIMIT 2").all();
    if (!sc.length) return;
    const ins = db.prepare(`INSERT INTO field_messages (schedule_id, project_id, user_id, user_name, kind, message, photo, status, resolved_at, resolved_by, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,datetime('now',?))`);
    ins.run(sc[0].id, sc[0].project_id, 4, 'Igor Lozar', 'manjka',
      'Na objektu manjkata 2 deski 140 × 25 — potrebujem ju do 9. ure, da zaključim ograjo.',
      '', 'novo', null, null, '-2 hours');
    ins.run(sc[0].id, sc[0].project_id, 4, 'Igor Lozar', 'dodatno',
      'Stranka želi še 40 cm ograje ob stopnicah — izmerjeno 40 × 100 cm, material po istem razrezu.',
      '', 'prevzeto', null, 'Rok Sal', '-1 hours');
    if (sc[1]) {
      ins.run(sc[1].id, sc[1].project_id, 4, 'Igor Lozar', 'ovira',
        'Pred vhodom parkiran avto stranke; dostop z orodjem možen le skozi dvorišče. Klical sem, gospa pravi, da bo avto premaknila do 8. ure.',
        '', 'reseno', "datetime('now','-1 day')", 'Nina Zupan', '-1 day');
    }
    console.log('✓ Demo sporočila s terena');
  } catch (e) { console.warn('demo sporočila s terena:', e.message); }
}

// ── v3.9: demo garancijske prijave in vračilo z terena ──────────────────────
// ── v3.11: demo ponudba brez odgovora (za opomnik) ─────────────────────────
function seedQuoteAge() {
  try {
    const q = db.prepare("SELECT * FROM quotes WHERE status='poslano' AND (reminded_at IS NULL OR reminded_at='') ORDER BY id LIMIT 1").get();
    if (!q) return;
    // poslana 12 dni nazaj, brez opomnika — na seznamu in nadzorni plošči se vidi »opomnik«
    db.prepare("UPDATE quotes SET sent_at=datetime('now','-12 days') WHERE number LIKE ? OR group_no = ? OR number = ?")
      .run(q.number.split('-').slice(0, 3).join('-') + '%', q.group_no || q.number, q.number);
    console.log('✓ Demo ponudba brez odgovora (' + q.number + ')');
  } catch (e) { console.warn('demo ponudba brez odgovora:', e.message); }
}

function seedClaims() {
  try {
    if (db.prepare('SELECT COUNT(*) c FROM warranty_claims').get().c > 0) return;
    const year = new Date().getFullYear();
    const day = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
    const ins = db.prepare(`INSERT INTO warranty_claims (project_id, client_id, number, gl_number, date, kind, description, photos, status, resolution, resolved_at, resolved_by, created_by, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'Nina Zupan',datetime('now',?))`);
    // 1) v obdelavi: stranka javi dvignjeno desko na zaključeni terasi
    const p1 = db.prepare("SELECT * FROM projects WHERE status='zakljuceno' AND kind IN ('terasa','napusc','fasada','pregradna') ORDER BY id DESC LIMIT 1").get()
      || db.prepare("SELECT * FROM projects WHERE status='zakljuceno' ORDER BY id DESC LIMIT 1").get();
    if (p1) {
      ins.run(p1.id, p1.client_id, `GP-${year}-001`, `GL-${year}-002`, day(12), 'material',
        'Na zaključnem robu obloge se je po nekaj mesecih dvignila deska — višina približno 7 mm. Prosimo za ogled.',
        '[]', 'v_obdelavi', '', '', '', '-12 days');
    }
    // 2) rešena: poškodovana ograja po neurju, pritrditev obnovljena
    const p2 = db.prepare("SELECT * FROM projects WHERE status='zakljuceno' AND kind='ograja' ORDER BY id DESC LIMIT 1").get();
    if (p2) {
      ins.run(p2.id, p2.client_id, `GP-${year}-002`, `GL-${year}-001`, day(14), 'material',
        'Po neurju je ena ograja popustila na pritrditvi ob stebru.',
        '[]', 'resena',
        'Pritrditev ob stebru je bila obnovljena in ograja poravnana. Stranka je bila obveščena po e-pošti.',
        day(9), 'Rok Sal', '-14 days');
    }
    // 3) rešena in ocenjena: zamenjana deska na fasadi (ocena 3/5 — stranka je čakala na dobavo)
    const p3 = db.prepare("SELECT * FROM projects WHERE status='zakljuceno' AND kind='fasada' ORDER BY id DESC LIMIT 1").get()
      || db.prepare("SELECT * FROM projects WHERE status='zakljuceno' ORDER BY id DESC LIMIT 1").get();
    if (p3) {
      ins.run(p3.id, p3.client_id, `GP-${year}-003`, `GL-${year}-003`, day(46), 'material',
        'Na fasadi se je ob oknu odluščil zaključni profil — prosimo za pregled.',
        '[]', 'resena',
        'Profil je bil zamenjan in zatesnjen. Dobava nadomestnega profila je vzela 10 dni.',
        day(30), 'Rok Sal', '-46 days');
    }
    // 4) rešena, ocena še ni oddana — na javni povezavi se pokažejo zvezdice
    ins.run(p3 ? p3.id : null, p3 ? p3.client_id : null, `GP-${year}-004`, `GL-${year}-002`, day(6), 'montaza',
      'Zaključni rob obloge se je na enem mestu dvignil — prosimo za ogled.',
      '[]', 'resena',
      'Rob je bil ponovno pritrjen in zatesnjen. Stranka je prejela potrdilo o odpravi napake.',
      day(1), 'Rok Sal', '-6 days');

    // v3.12: ocene strank (oddane na javni povezavi prijave)
    const rate = db.prepare('UPDATE warranty_claims SET rating=?, rating_text=?, rated_at=? WHERE number=?');
    rate.run(5, 'Ekipa je prišla v dveh dneh, ograja je kot nova. Hvala!', day(8), `GP-${year}-002`);
    rate.run(3, 'Rešitev je dobra, le na nadomestni profil smo čakali predolgo.', day(29), `GP-${year}-003`);
    // javna povezava za prijavo, ki čaka na oceno (za preizkus zvezdic v demu)
    const waiting = db.prepare("SELECT id, notify_token FROM warranty_claims WHERE number=? ").get(`GP-${year}-004`);
    if (waiting && !waiting.notify_token) {
      const tok = Array.from({ length: 24 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
      db.prepare('UPDATE warranty_claims SET notify_token=? WHERE id=?').run(tok, waiting.id);
    }
    if (db.prepare('SELECT COUNT(*) c FROM warranty_claims').get().c > 0) console.log('✓ Demo garancijske prijave');
  } catch (e) { console.warn('demo garancijske prijave:', e.message); }
}

function seedReturns() {
  try {
    if (db.prepare('SELECT COUNT(*) c FROM material_returns').get().c > 0) return;
    const sc = db.prepare("SELECT * FROM schedule WHERE crew LIKE '%Igor%' ORDER BY date, time LIMIT 1").get();
    const mat = db.prepare("SELECT * FROM materials WHERE sku='DS-KOS'").get() || db.prepare('SELECT * FROM materials LIMIT 1').get();
    if (!sc || !mat) return;
    db.prepare(`INSERT INTO material_returns (project_id, material_id, name, qty, unit, status, note, created_by, created_at)
      VALUES (?,?,?,?,?,?,?,?,datetime('now','-1 day'))`)
      .run(sc.project_id, mat.id, mat.name, 6, mat.unit || 'kos', 'za_knjizenje',
        'Ostanek od zaključka montaže — 6 kosov v originalni embalaži.', 'Igor Lozar');
    console.log('✓ Demo vračilo materiala (čaka na knjiženje)');
  } catch (e) { console.warn('demo vračilo materiala:', e.message); }
}

// migracija v3.41: nastavitve (starejše baze tabele še nimajo)
try {
  db.exec(`CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT '',
    updated_by TEXT NOT NULL DEFAULT ''
  )`);
} catch (e) { console.error('migracija v3.41:', e.message); }

// migracija v3.62: terasa/napušč — izmerjen oris in površina v načrtu, da
// Delavnica reže nosilce po tlorisu (L/U), ne po očrtanem pravokotniku
try {
  const dcols62 = db.prepare('PRAGMA table_info(drawings)').all().map((c) => c.name);
  if (!dcols62.includes('area_m2')) db.exec('ALTER TABLE drawings ADD COLUMN area_m2 REAL DEFAULT 0');
  if (!dcols62.includes('outline')) db.exec("ALTER TABLE drawings ADD COLUMN outline TEXT DEFAULT '[]'");
} catch (e) { console.error('migracija v3.62:', e.message); }

// migracija v3.70: material za obešala (kupljen paket 50 kosov) — brez njega
// naročilnica obešal ni imela dobavitelja, zaloge in cene
try {
  const hasOB = db.prepare("SELECT id FROM materials WHERE sku='OB-PAK'").get();
  const supOB = db.prepare("SELECT id FROM suppliers WHERE name LIKE '%Inox%'").get();
  // prazna baza: dobaviteljev še ni, zato tu ne vsiljujemo vrstice —
  // seme (seedSupply) jo doda z istim dobaviteljem in nabavno ceno
  if (!hasOB && supOB) {
    db.prepare(`INSERT INTO materials (name, sku, category, stock, unit, price, min_stock, supplier_id, cost, bar_mm)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).run('Obešalo za napušč – nastavljivo (paket 50 kosov)', 'OB-PAK', 'Pribor', 0, 'paket', 340.2, 0, supOB.id, 210, 0);
  }
  // v3.70 še ni bila izdana: v razvojnih bazah počistimo vmesno vrstico OB-KOS
  // (kos), ki bi seštela zalogo v napačni enoti; naročil, ki bi jo že vsebovale, ne brišemo
  db.prepare(`DELETE FROM materials WHERE sku='OB-KOS'
    AND id NOT IN (SELECT material_id FROM purchase_order_items WHERE material_id IS NOT NULL)`).run();
} catch (e) { console.error('migracija v3.70:', e.message); }

// migracija v3.71: material za vse kode iz razrezne liste — brez njih je
// naročilnica zanje pisala »-BAR« brez dobavitelja, zaloge in cene
try {
  const supOf = (needle) => (db.prepare('SELECT id FROM suppliers WHERE name LIKE ? LIMIT 1').get('%' + needle + '%') || {}).id;
  const insM = db.prepare(`INSERT INTO materials (name, sku, category, stock, unit, price, min_stock, supplier_id, cost, bar_mm)
    VALUES (?,?,?,?,?,?,?,?,?,?)`);
  // prazna baza: dobaviteljev še ni — vrstice doda seme (seedSupply)
  if (db.prepare('SELECT COUNT(*) c FROM suppliers').get().c) {
    MAT_371.forEach(([name, sku, category, stock, unit, cost, minStock, supplier]) => {
      if (db.prepare('SELECT id FROM materials WHERE sku=?').get(sku)) return;
      const bar = /-BAR$/.test(sku) ? Math.round(Number(String(name).match(/(\d+(?:,\d+)?) m$/) ? String(String(name).match(/(\d+(?:,\d+)?) m$/)[1]).replace(',', '.') : 0) * 1000) : 0;
      insM.run(name, sku, category, stock, unit, Math.round(cost * 1.62 * 100) / 100, minStock || 0, supOf(supplier) || null, cost, bar);
    });
  }
} catch (e) { console.error('migracija v3.71:', e.message); }

// migracija v3.66: nagib napušča (%) — padec stran od hiše gre z izmere v načrt,
// v 3D in na terenski paket; 0 pomeni ravno (terasa)
try {
  const dcols66 = db.prepare('PRAGMA table_info(drawings)').all().map((c) => c.name);
  if (!dcols66.includes('pad_pct')) db.exec('ALTER TABLE drawings ADD COLUMN pad_pct REAL DEFAULT 0');
  const mcols66 = db.prepare('PRAGMA table_info(measurements)').all().map((c) => c.name);
  if (!mcols66.includes('pad_pct')) db.exec('ALTER TABLE measurements ADD COLUMN pad_pct REAL DEFAULT 0');
} catch (e) { console.error('migracija v3.66:', e.message); }

// migracija v3.40: nespremenljiv posnetek izračuna ob izdaji (izvoz za delavnico
// bere posnetek, ne živih podatkov — cene se medtem lahko spremenijo)
try {
  const dcols40 = db.prepare('PRAGMA table_info(drawings)').all().map((c) => c.name);
  if (!dcols40.includes('snapshot')) db.exec("ALTER TABLE drawings ADD COLUMN snapshot TEXT NOT NULL DEFAULT ''");
} catch (e) { console.error('migracija v3.40:', e.message); }

// migracija v3.39: »pripravljeno za izdelavo« (kontrolni seznam pred razrezom)
try {
  const dcols39 = db.prepare('PRAGMA table_info(drawings)').all().map((c) => c.name);
  if (!dcols39.includes('ready')) db.exec("ALTER TABLE drawings ADD COLUMN ready TEXT NOT NULL DEFAULT ''");
} catch (e) { console.error('migracija v3.39:', e.message); }

// migracija v3.38: potrditev ponudbe s kodo po e-pošti + fotografija računa pri stroških
try {
  const qcols38 = db.prepare('PRAGMA table_info(quotes)').all().map((c) => c.name);
  [
    ['code_required', 'INTEGER DEFAULT 0'],
    ['code_hash', "TEXT DEFAULT ''"],
    ['code_sent_at', "TEXT DEFAULT ''"],
    ['code_expires_at', "TEXT DEFAULT ''"],
    ['code_attempts', 'INTEGER DEFAULT 0'],
    ['code_sent_to', "TEXT DEFAULT ''"],
    ['verified_by', "TEXT DEFAULT ''"],
  ].forEach(([name, type]) => {
    if (!qcols38.includes(name)) db.exec(`ALTER TABLE quotes ADD COLUMN ${name} ${type}`);
  });
  const ccols38 = db.prepare('PRAGMA table_info(project_costs)').all().map((c) => c.name);
  [
    ['photo', "TEXT DEFAULT ''"],
    ['source', "TEXT DEFAULT 'rocno'"],
    ['supplier', "TEXT DEFAULT ''"],
  ].forEach(([name, type]) => {
    if (!ccols38.includes(name)) db.exec(`ALTER TABLE project_costs ADD COLUMN ${name} ${type}`);
  });
} catch (e) { console.error('migracija v3.38:', e.message); }

// migracija v3.37: opomniki, datum plačila in prošnja za oceno pri računih
try {
  const icols37 = db.prepare('PRAGMA table_info(invoices)').all().map((c) => c.name);
  [
    ['paid_at', "TEXT DEFAULT ''"],
    ['reminded_at', "TEXT DEFAULT ''"],
    ['reminder_count', 'INTEGER DEFAULT 0'],
    ['reminder_level', 'INTEGER DEFAULT 0'],
    ['review_sent_at', "TEXT DEFAULT ''"],
  ].forEach(([name, type]) => {
    if (!icols37.includes(name)) db.exec(`ALTER TABLE invoices ADD COLUMN ${name} ${type}`);
  });
} catch (e) { console.error('migracija invoices (opomniki):', e.message); }

// migracija v3.36 mora teči pred semenom: demo računi imajo postavke
// migracija v3.36: račun kot dokument (postavke, DDV po postavki, popust, avans)
try {
  const icols = db.prepare('PRAGMA table_info(invoices)').all().map((c) => c.name);
  [
    ['kind', "TEXT DEFAULT 'racun'"],
    ['quote_id', 'INTEGER'],
    ['items', "TEXT DEFAULT '[]'"],
    ['discount_pct', 'REAL DEFAULT 0'],
    ['base', 'REAL DEFAULT 0'],
    ['vat_amount', 'REAL DEFAULT 0'],
    ['note', "TEXT DEFAULT ''"],
    ['advance_id', 'INTEGER'],
    ['advance_amount', 'REAL DEFAULT 0'],
  ].forEach(([name, type]) => {
    if (!icols.includes(name)) db.exec(`ALTER TABLE invoices ADD COLUMN ${name} ${type}`);
  });
} catch (e) { console.error('migracija invoices (račun kot dokument):', e.message); }

seed();
seedSketches();
seedDrawings();
seedOffcuts();
seedQuoteRevisions();
seedQuoteDrawing();
seedQuoteAcceptance();
seedNotifications();
seedCrewRates();
seedTimeAndCosts();
seedSupply();
seedUsers();
seedFieldMessages();
seedQuoteAge();
seedClaims();
seedReturns();

// migracija: povezava skice z risbo in ponudbo (v3.1)
try {
  const cols = db.prepare('PRAGMA table_info(sketches)').all().map((c) => c.name);
  [['drawing_id', 'INTEGER'], ['quote_id', 'INTEGER']].forEach(([name, type]) => {
    if (!cols.includes(name)) db.exec(`ALTER TABLE sketches ADD COLUMN ${name} ${type}`);
  });
} catch (e) { console.warn('migracija sketches:', e.message); }


// migracija v3.2: pošiljanje ponudbe + povezava zajema z risbo in ponudbo
try {
  const qc = db.prepare('PRAGMA table_info(quotes)').all().map((c) => c.name);
  [['sent_at', 'TEXT'], ['sent_to', 'TEXT'],
   ['reminded_at', "TEXT DEFAULT ''"], ['reminder_count', 'INTEGER DEFAULT 0']].forEach(([n, t]) => { if (!qc.includes(n)) db.exec(`ALTER TABLE quotes ADD COLUMN ${n} ${t}`); });
  const mc = db.prepare('PRAGMA table_info(measurements)').all().map((c) => c.name);
  [['drawing_id', 'INTEGER'], ['quote_id', 'INTEGER']].forEach(([n, t]) => { if (!mc.includes(n)) db.exec(`ALTER TABLE measurements ADD COLUMN ${n} ${t}`); });
} catch (e) { console.warn('migracija quotes + measurements:', e.message); }

// ── migracija v3.44 (F0): kanonični model konstrukcije ─────────────────────
// Risba ostane, kakršna je (izris se ne spremeni). Ob njej nastane model:
// nizi + elementi s stabilnimi ID-ji, iz katerih se bodo v naslednjih fazah
// računali 2D, 3D, BOM in razrez. Brez teh tabel bi vsaka naslednja faza
// spet izumila svojo resnico — točno tisto, čemur se hočemo izogniti.
db.exec(`
CREATE TABLE IF NOT EXISTS constructions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  drawing_id INTEGER,
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL DEFAULT '',
  system TEXT NOT NULL DEFAULT 'ograja',
  status TEXT NOT NULL DEFAULT 'osnutek',
  rev INTEGER NOT NULL DEFAULT 1,
  params_json TEXT NOT NULL DEFAULT '{}',
  source_json TEXT NOT NULL DEFAULT '{}',
  hash TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS constructions_drawing ON constructions(drawing_id);

CREATE TABLE IF NOT EXISTS runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  construction_id INTEGER NOT NULL REFERENCES constructions(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL DEFAULT 1,
  label TEXT NOT NULL DEFAULT 'A',
  length_mm REAL NOT NULL DEFAULT 0,
  height_mm REAL NOT NULL DEFAULT 0,
  angle_from_prev_deg REAL,
  posts_count INTEGER NOT NULL DEFAULT 0,
  step_mm REAL,
  clear_panel_mm REAL
);
CREATE UNIQUE INDEX IF NOT EXISTS runs_u ON runs(construction_id, seq);

CREATE TABLE IF NOT EXISTS parts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  construction_id INTEGER NOT NULL REFERENCES constructions(id) ON DELETE CASCADE,
  part_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'cut',
  profile_key TEXT NOT NULL DEFAULT '',
  len_mm REAL NOT NULL DEFAULT 0,
  qty INTEGER NOT NULL DEFAULT 1,
  pos_json TEXT NOT NULL DEFAULT '{}',
  origin TEXT NOT NULL DEFAULT 'rule',
  locked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS parts_u ON parts(construction_id, part_id);

CREATE TABLE IF NOT EXISTS deps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  construction_id INTEGER NOT NULL REFERENCES constructions(id) ON DELETE CASCADE,
  from_part TEXT NOT NULL,
  to_part TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'aligns'
);

CREATE TABLE IF NOT EXISTS derived (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  construction_id INTEGER NOT NULL REFERENCES constructions(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'drawing',
  rev INTEGER NOT NULL DEFAULT 1,
  hash TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'fresh',
  generated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS derived_u ON derived(construction_id, kind);

-- v3.47 (F3a): orodja nad modelom. Vsak klic, ki je spremenil risbo, pusti
-- zapis: kaj je bilo predlog, kaj je bilo prej in kaj potem. Razveljavitev ne
-- briše zapisa, ampak doda novega — revizijska sled se ne prepisuje.
CREATE TABLE IF NOT EXISTS tool_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  construction_id INTEGER NOT NULL REFERENCES constructions(id) ON DELETE CASCADE,
  drawing_id INTEGER,
  tool TEXT NOT NULL,
  args_json TEXT NOT NULL DEFAULT '{}',
  before_json TEXT NOT NULL DEFAULT '{}',
  after_json TEXT NOT NULL DEFAULT '{}',
  diff_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'applied',
  origin TEXT NOT NULL DEFAULT 'clovek',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT NOT NULL DEFAULT '',
  undone_at TEXT NOT NULL DEFAULT '',
  undo_of INTEGER
);
CREATE INDEX IF NOT EXISTS tool_runs_c ON tool_runs(construction_id, id);

-- v3.50 (F4): proračun in merjenje porabe za AI opravila. Vsak poskus (tudi
-- zavrnjen) pusti vrstico — zavrnjeni so blocked in ne porabijo opravila.
-- Cena je zabeležena ob klicu, zato kasnejša sprememba cenika ne prepiše
-- zgodovine. Privzeto cenik 0 €/1k: zunanji ponudnik še ni priključen.
CREATE TABLE IF NOT EXISTS ai_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  period TEXT NOT NULL,
  task TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'mock',
  model TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ok',
  in_tokens INTEGER NOT NULL DEFAULT 0,
  out_tokens INTEGER NOT NULL DEFAULT 0,
  cost_eur REAL NOT NULL DEFAULT 0,
  ms INTEGER NOT NULL DEFAULT 0,
  error TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ai_runs_p ON ai_runs(period, id);

CREATE TABLE IF NOT EXISTS ai_budget (
  period TEXT PRIMARY KEY,
  limit_eur REAL NOT NULL DEFAULT 10,
  limit_tasks INTEGER NOT NULL DEFAULT 200,
  price_in_per_1k REAL NOT NULL DEFAULT 0,
  price_out_per_1k REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT ''
);
`);
try { db.prepare('SELECT 1 FROM constructions LIMIT 1').get(); } catch (e) { console.warn('migracija constructions:', e.message); }

// ── migracija v3.45 (F1): profili iz kode v bazo ──────────────────────────
// Doslej so bili profili (širine, dolžine palic, cene, pakiranja) konstante v
// `public/workshop.js` — novega profila ali popravljene cene dobavitelja ni bilo
// mogoče vnesti brez razvijalca. Zdaj so v bazi; konstante ostanejo kot seme in
// kot edini vir v samostojni različici brez strežnika.
db.exec(`
CREATE TABLE IF NOT EXISTS profiles (
  key TEXT PRIMARY KEY,
  code TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  family TEXT NOT NULL DEFAULT 'palica',
  eur_m REAL,
  eur_kos REAL,
  stock_len_mm REAL,
  w_mm REAL,
  kgm REAL,
  pack INTEGER,
  pack_half INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  note TEXT DEFAULT '',
  supplier TEXT DEFAULT '',
  updated_at TEXT DEFAULT (datetime('now')),
  updated_by TEXT DEFAULT ''
);
`);
try { db.prepare('SELECT 1 FROM profiles LIMIT 1').get(); } catch (e) { console.warn('migracija profiles:', e.message); }

module.exports = db;
