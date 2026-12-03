// ─── Roksal · strežnik (Express + SQLite + JWT) ────────────────────────────
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const path = require('path');
const crypto = require('crypto');
const db = require('./store');
const settings = require('./settings');
// Iteracija 1: čista logika kakovosti mer (enaka v brskalniku in na strežniku)
let MQ = null;
try { MQ = require('./public/measure-quality.js'); } catch (e) { MQ = null; }
// Iteracija 3: čista logika rezervacij (enaka pravila v brskalniku in na strežniku)
let RSV = null;
try { RSV = require('./public/reserve-plan.js'); } catch (e) { RSV = null; }

// ── dostop do baze (počaka — deluje enako s SQLite in s PostgreSQL/Neon) ────
const dbq = {
  all: (sql, ...p) => db.prepare(sql).all(...p),
  get: (sql, ...p) => db.prepare(sql).get(...p),
  run: (sql, ...p) => db.prepare(sql).run(...p),
  exec: (sql) => db.exec(sql),
};

const app = express();

// Express 4 ne ujame napak iz async handlerjev — ovijemo jih, da strežnik
// ne pade, ampak vrne 500 s sporočilom (pomembno tudi na Vercelu).
for (const method of ['get', 'post', 'put', 'delete']) {
  const original = app[method].bind(app);
  app[method] = (routePath, ...handlers) => original(routePath, ...handlers.map((h) => (
    typeof h === 'function' && h.length < 4
      ? (req, res, next) => Promise.resolve(h(req, res, next)).catch(next)
      : h
  )));
}
const PORT = process.env.PORT || 3000;
const DEV_SECRET = 'roksal-dev-secret-2026';
const configuredSecret = process.env.JWT_SECRET;
if ((process.env.VERCEL || process.env.NODE_ENV === 'production') &&
    (!configuredSecret || !configuredSecret.trim() || configuredSecret === DEV_SECRET)) {
  throw new Error('JWT_SECRET mora biti nastavljen in ne sme biti privzeta razvojna vrednost.');
}
const SECRET = configuredSecret || DEV_SECRET;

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

// ── javna predstavitev (stanje funkcij + video), brez prijave ───────────────
app.get(['/predstavitev', '/predstavitev/'], (req, res) => res.sendFile(path.join(__dirname, 'public', 'predstavitev.html')));

// ── preverjanje delovanja (javno, brez prijave) ─────────────────────────────
app.get('/api/health', async (req, res) => {
  let dbOk = false;
  try { dbOk = !!await dbq.get('SELECT 1 AS x'); } catch (e) { dbOk = false; }
  res.json({ ok: dbOk, app: 'roksal-pisarna', version: 'v' + require('./package.json').version, uptime: Math.round(process.uptime()), db: dbOk, driver: process.env.DATABASE_URL ? 'postgres' : 'sqlite' });
});

// ── pomočniki ────────────────────────────────────────────────────────────────
async function logActivity(user, text) {
  // v3.20.1: čas zapišemo sami — v Postgresu starejše vrstice nimajo datuma in
  // brez tega bi se uvodnik dejavnosti na plošči ustavil na njih (NULL je prvi pri DESC)
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  await dbq.run('INSERT INTO activity (user_name, text, created_at) VALUES (?,?,?)', user?.name || '', text, now);
}

async function auth(req, res, next) {
  // v3.41: dokumenti (račun, opomin, UPN QR) berejo COMPANY sinhrono — zato
  // poskrbimo, da so nastavitve prebrane, preden prva zahteva pride do njih
  try { await settings.ready(); applyCompany(); } catch (e) { /* privzete vrednosti */ }
  const h = req.headers.authorization || '';
  // Prijavni žetoni ne sodijo v URL-je ali telo zahtevkov.
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Ni prijave.' });
  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Seja je potekla. Prijavite se ponovno.' });
  }
}

const NUM_FIELDS = ['budget', 'amount', 'stock', 'price', 'min_stock', 'scale', 'height_cm', 'post_spacing',
  'length_cm', 'post_size', 'board_w', 'board_gap', 'rev', 'accuracy_pct',
  // v3.38: cela števila — PostgreSQL ne sprejme praznega niza v stolpec integer
  'code_required', 'code_attempts'];
function normalize(field, value) {
  if (field.endsWith('_id')) return value === '' || value === undefined || value === null ? null : Number(value);
  if (NUM_FIELDS.includes(field)) return Number(value) || 0;
  if (field === 'items' || field === 'segments' || field === 'outline' || field === 'persp' ||
      field === 'checklist' || field === 'photos_before' || field === 'photos_after' || field === 'rev_log' ||
      field === 'elements' || field === 'setup' || field === 'measure_meta') {
    return typeof value === 'string' ? value : JSON.stringify(value || {});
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
      // v3.62: oris (L/U) in površina sta na načrtu — brez razčlenjevanja bi
      // odjemalec dobil besedilo in risal 101 »točko« namesto 6
      return { ...r, rev_log: JSON.parse(r.rev_log || '[]'), outline: JSON.parse(r.outline || '[]') };
    }
    if (table === 'measurements') {
      return { ...r, segments: JSON.parse(r.segments || '[]'), outline: JSON.parse(r.outline || '[]'),
        persp: JSON.parse(r.persp || 'null'), measure_meta: JSON.parse(r.measure_meta || '{}') };
    }
    if (table === 'sketches') {
      return { ...r, elements: JSON.parse(r.elements || '[]'), setup: JSON.parse(r.setup || '{}') };
    }
    return r;
  });
}

// ── avtentikacija ────────────────────────────────────────────────────────────
// Izenači osnovno delo bcrypt tudi za neznani e-poštni naslov. To ne pomeni
// popolnoma enakega časa odgovora niti ne nadomesti omejevanja poskusov.
const DUMMY_PASSWORD_HASH = '$2a$10$SnrsmZGapDVreX/OVsr0FeV5LmhUocsCkKpiSCf2cfIp248dKNTku';
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  // Omejitev velikosti in tipa prepreči napake bcrypt ter pretirano delo z vhodi.
  if (typeof email !== 'string' || typeof password !== 'string' ||
      Buffer.byteLength(email, 'utf8') > 320 || Buffer.byteLength(password, 'utf8') > 1024) {
    return res.status(401).json({ error: 'Napačen e-poštni naslov ali geslo.' });
  }
  const user = await dbq.get('SELECT * FROM users WHERE email = ?', email.trim().toLowerCase());
  const valid = await bcrypt.compare(password, user?.password_hash || DUMMY_PASSWORD_HASH);
  if (!user || !valid) {
    return res.status(401).json({ error: 'Napačen e-poštni naslov ali geslo.' });
  }
  const token = jwt.sign({ id: user.id, name: user.name, email: user.email, role: user.role, color: user.color }, SECRET, { expiresIn: '12h' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role, color: user.color } });
});

app.get('/api/auth/me', auth, async (req, res) => res.json(req.user));

// ── nadzorna plošča ──────────────────────────────────────────────────────────
app.get('/api/dashboard', auth, async (req, res) => {
  const one = (sql, ...p) => dbq.get(sql, ...p);
  const all = (sql, ...p) => dbq.all(sql, ...p);

  if (req.user.role === 'monter') {
    // monter: samo njegovi termini, brez denarja
    const like = `%${String(req.user.name).toLowerCase()}%`;
    const upcoming = await all(`SELECT s.*, p.title AS project_title, p.address AS project_address,
        c.name AS client_name, c.phone AS client_phone
      FROM schedule s LEFT JOIN projects p ON p.id=s.project_id LEFT JOIN clients c ON c.id=p.client_id
      WHERE LOWER(s.crew) LIKE ? AND s.date >= date('now') ORDER BY s.date, s.time LIMIT 8`, like);
    const openTime = await one("SELECT COUNT(*) c FROM time_entries t WHERE t.schedule_id IN (SELECT id FROM schedule WHERE LOWER(crew) LIKE ?) AND (t.ended_at IS NULL OR t.ended_at='')", like);
    // preostale števce poberemo vzporedno
    const [mojiTermini, taTeden, opravljeni, odprtaSporocilaM, messages, lowStockM] = await Promise.all([
      one("SELECT COUNT(*) c FROM schedule WHERE LOWER(crew) LIKE ? AND date >= date('now')", like),
      one("SELECT COUNT(*) c FROM schedule WHERE LOWER(crew) LIKE ? AND date >= date('now','weekday 0','-6 days') AND date < date('now','weekday 0','+1 day')", like),
      one("SELECT COUNT(*) c FROM schedule WHERE LOWER(crew) LIKE ? AND status='opravljeno'", like),
      one("SELECT COUNT(*) c FROM field_messages WHERE LOWER(user_name)=? AND status<>'reseno'", String(req.user.name || '').toLowerCase()),
      all("SELECT * FROM field_messages WHERE LOWER(user_name)=? ORDER BY id DESC LIMIT 6", String(req.user.name || '').toLowerCase()),
      all('SELECT * FROM materials WHERE stock <= min_stock ORDER BY stock LIMIT 5'),
    ]);
    return res.json({
      role: 'monter',
      stats: {
        mojiTermini: mojiTermini.c,
        taTeden: taTeden.c,
        tece: openTime.c,
        opravljeni: opravljeni.c,
        odprtaSporocila: odprtaSporocilaM.c,
      },
      messages,
      upcoming,
      lowStock: lowStockM.map((m) => {
        const o = { ...m }; delete o.price; delete o.cost; return o;
      }),
      // Globalni dnevnik vsebuje podatke drugih projektov in ni primeren za teren.
      activity: [],
      pipeline: [], recentProjects: [],
    });
  }

  // poizvedbe tečejo vzporedno (v oblaku je vsak krog do baze ~nekaj ms,
  // 19 zaporednih poizvedb pa bi stran naredilo počasno)
  const [
    aktivniProjekti, novePojave, narocila, odprtePonudbe, ponudbeItems,
    prihodkiMesec, zapadliRacuni, zapadliZnesek, nizkaZaloga, skupajStrank,
    skupnaVrednost, novaSporocila, odprtaSporocila, pipeline, upcoming, lowStock,
    recentProjects, activity, fieldMessages,
    vracilaCakajo, prijaveOdprte, prijaveNove, odprtePrijave, poslanePonudbe, odprtiRacuni,
  ] = await Promise.all([
    one("SELECT COUNT(*) c FROM projects WHERE status IN ('povprasevanje','ponudba','narocilo','dobava')"),
    one("SELECT COUNT(*) c FROM projects WHERE status='povprasevanje'"),
    one("SELECT COUNT(*) c FROM projects WHERE status IN ('narocilo','dobava')"),
    one("SELECT COUNT(*) c FROM quotes WHERE status IN ('osnutek','poslano')"),
    all("SELECT items FROM quotes WHERE status IN ('osnutek','poslano','sprejeto')"),
    one("SELECT COALESCE(SUM(amount),0) s FROM invoices WHERE status='placan' AND strftime('%Y-%m', issued_date) = strftime('%Y-%m','now')"),
    one("SELECT COUNT(*) c FROM invoices WHERE status='zapadel'"),
    one("SELECT COALESCE(SUM(amount),0) s FROM invoices WHERE status='zapadel'"),
    one('SELECT COUNT(*) c FROM materials WHERE stock <= min_stock'),
    one('SELECT COUNT(*) c FROM clients'),
    one('SELECT COALESCE(SUM(budget),0) s FROM projects'),
    one("SELECT COUNT(*) c FROM field_messages WHERE status='novo'"),
    one("SELECT COUNT(*) c FROM field_messages WHERE status<>'reseno'"),
    all(`SELECT status, COUNT(*) c FROM projects GROUP BY status
      ORDER BY CASE status WHEN 'povprasevanje' THEN 1 WHEN 'ponudba' THEN 2 WHEN 'narocilo' THEN 3 WHEN 'dobava' THEN 4 ELSE 5 END`),
    all(`SELECT s.*, p.title AS project_title FROM schedule s LEFT JOIN projects p ON p.id = s.project_id
       WHERE s.date >= date('now') ORDER BY s.date, s.time LIMIT 6`),
    all('SELECT * FROM materials WHERE stock <= min_stock ORDER BY stock ASC LIMIT 6'),
    all(`SELECT p.*, c.name AS client_name FROM projects p LEFT JOIN clients c ON c.id = p.client_id
       ORDER BY p.created_at DESC LIMIT 5`),
    // v3.20.1: vrstice brez datuma (starejši vpisi) ne smejo prehiteti novih
    all(`SELECT * FROM activity
         ORDER BY CASE WHEN created_at IS NULL OR created_at = '' THEN 1 ELSE 0 END,
                  created_at DESC, id DESC LIMIT 8`),
    all(`SELECT f.*, s.title AS schedule_title, s.date AS schedule_date, s.time AS schedule_time,
        p.title AS project_title, p.address AS project_address
      FROM field_messages f LEFT JOIN schedule s ON s.id=f.schedule_id LEFT JOIN projects p ON p.id=f.project_id
      WHERE f.status <> 'reseno' ORDER BY CASE f.status WHEN 'novo' THEN 0 ELSE 1 END, f.id DESC LIMIT 6`),
    // v3.9: kaj s terena čaka pisarno
    one("SELECT COUNT(*) c FROM material_returns WHERE status='za_knjizenje'"),
    one("SELECT COUNT(*) c FROM warranty_claims WHERE status IN ('nova','v_obdelavi')"),
    one("SELECT COUNT(*) c FROM warranty_claims WHERE status='nova'"),
    all("SELECT id, number, date, status, reminded_at FROM warranty_claims WHERE status IN ('nova','v_obdelavi')"),
    all("SELECT id, number, group_no, status, created_at, sent_at, reminded_at FROM quotes WHERE status='poslano'"),
    // v3.37: kateri računi so na vrsti za opomnik
    all("SELECT id, number, amount, due_date, status, reminder_level, reminder_count FROM invoices WHERE status<>'placan'"), // odprtiRacuni
  ]);

  const dunningList = odprtiRacuni.filter((r) => invoiceDunning(r).next > 0);
  const stats = {
    aktivniProjekti: aktivniProjekti.c,
    novePojave: novePojave.c,
    narocila: narocila.c,
    odprtePonudbe: odprtePonudbe.c,
    vrednostPonudb: ponudbeItems.reduce((s, r) => s + quoteTotal(JSON.parse(r.items || '[]')), 0),
    prihodkiMesec: prihodkiMesec.s,
    zapadliRacuni: zapadliRacuni.c,
    zapadliZnesek: zapadliZnesek.s,
    nizkaZaloga: nizkaZaloga.c,
    skupajStrank: skupajStrank.c,
    skupnaVrednost: skupnaVrednost.s,
    novaSporocila: novaSporocila.c,
    odprtaSporocila: odprtaSporocila.c,
    vracilaCakajo: vracilaCakajo.c,
    prijaveOdprte: prijaveOdprte.c,
    prijaveNove: prijaveNove.c,
    prijaveOpomnik: odprtePrijave.filter((r) => claimNeedsReminder(r)).length,
    prijaveNajstarejsa: odprtePrijave.reduce((m, r) => Math.max(m, openClaimDays(r)), 0),
    // v3.37: opomniki za račune po lestvici
    racuniOpomnik: dunningList.length,
    racuniNajstarejsi: dunningList.reduce((m, r) => Math.max(m, Math.max(0, invoiceDunning(r).overdue)), 0),
    racuniOdprti: odprtiRacuni.length,
    racuniOdprtiZnesek: odprtiRacuni.reduce((a, r) => a + Number(r.amount || 0), 0),
    ...(() => {
      // različice iste ponudbe (A/B/C) štejejo enkrat — stranka odgovarja na skupino
      const groups = new Map();
      for (const r of poslanePonudbe) {
        const key = r.group_no || r.number;
        const cur = groups.get(key);
        if (!cur) { groups.set(key, { ...r }); continue; }
        if (Number(r.id) > Number(cur.id)) cur.id = r.id;
        if (String(r.reminded_at || '') > String(cur.reminded_at || '')) cur.reminded_at = r.reminded_at;
        if (!cur.sent_at) cur.sent_at = r.sent_at;
      }
      const list = [...groups.values()];
      return {
        ponudbeBrezOdgovora: list.filter((r) => quoteNeedsReminder(r)).length,
        ponudbeNajstarejsa: list.reduce((m, r) => Math.max(m, daysSince(r.sent_at || r.created_at)), 0),
      };
    })(),
  };

  res.json({ stats, pipeline, upcoming, lowStock, recentProjects, activity, fieldMessages });
});

// ── v3.12: dnevni povzetek za pisarno ───────────────────────────────────────
async function digestPayload() {
  const today = new Date().toISOString().slice(0, 10);
  const [claims, quotes, returns, invoices, msgs, todaySchedule, ratings] = await Promise.all([
    dbq.all("SELECT id, number, date, status, reminded_at FROM warranty_claims WHERE status IN ('nova','v_obdelavi')"),
    dbq.all("SELECT id, number, group_no, status, created_at, sent_at, reminded_at FROM quotes WHERE status='poslano'"),
    dbq.all("SELECT COUNT(*) c FROM material_returns WHERE status='za_knjizenje'"),
    dbq.all("SELECT id, number, amount, due_date, status, reminder_level, reminder_count FROM invoices WHERE status<>'placan'"),
    dbq.all("SELECT COUNT(*) c FROM field_messages WHERE status<>'reseno'"),
    dbq.all(`SELECT s.id, s.title, s.date, s.time, s.type, s.crew, p.address
      FROM schedule s LEFT JOIN projects p ON p.id=s.project_id WHERE s.date=? ORDER BY s.time`, today),
    dbq.all("SELECT rating FROM warranty_claims WHERE rating > 0"),
  ]);
  const groups = new Map();
  for (const r of quotes) {
    const key = r.group_no || r.number;
    const cur = groups.get(key);
    if (!cur) { groups.set(key, { ...r }); continue; }
    if (Number(r.id) > Number(cur.id)) cur.id = r.id;
    if (String(r.reminded_at || '') > String(cur.reminded_at || '')) cur.reminded_at = r.reminded_at;
    if (!cur.sent_at) cur.sent_at = r.sent_at;
  }
  const qList = [...groups.values()];
  const zapadliZnesek = invoices.reduce((a, r) => a + ((dayDelta(r.due_date) || 0) > 0 ? Number(r.amount || 0) : 0), 0);
  const ratingSum = ratings.reduce((a, r) => a + Number(r.rating || 0), 0);
  return {
    date: today,
    ponudbe: {
      brezOdgovora: qList.filter((r) => quoteNeedsReminder(r)).length,
      najstarejsa: qList.reduce((m, r) => Math.max(m, daysSince(r.sent_at || r.created_at)), 0),
    },
    prijave: {
      odprte: claims.length,
      opomnik: claims.filter((r) => claimNeedsReminder(r)).length,
      najstarejsa: claims.reduce((m, r) => Math.max(m, openClaimDays(r)), 0),
    },
    vracilaCakajo: returns[0].c,
    zapadliRacuni: invoices.filter((r) => (dayDelta(r.due_date) || 0) > 0).length,
    zapadliZnesek,
    racuni: {
      opomniki: invoices.filter((r) => invoiceDunning(r).next > 0).length,
      najstarejsa: invoices.reduce((m, r) => Math.max(m, Math.max(0, invoiceDunning(r).overdue)), 0),
    },
    odprtaSporocila: msgs[0].c,
    terminiDanes: todaySchedule,
    ocene: {
      stevilo: ratings.length,
      povprecje: ratings.length ? Math.round((ratingSum / ratings.length) * 10) / 10 : 0,
    },
  };
}

const DIGEST_ROLES = ['admin', 'prodaja', 'racunovodja'];
app.get('/api/digest', auth, async (req, res) => {
  if (!DIGEST_ROLES.includes(req.user.role)) return res.status(403).json({ error: 'Za to vlogo ni dovoljenja.' });
  res.json(await digestPayload());
});

// 4210.5 → '4.210,50'
function slMoney(n) {
  const v = Number(n) || 0;
  const [i, f] = v.toFixed(2).split('.');
  return `${i.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${f}`;
}

// 1 → 'odprta', 2 → 'odprti', 3–4 → 'odprti', 5+ → 'odprtih'
function slPlural(n, one, two, many) {
  const v = Math.abs(Math.round(Number(n) || 0));
  const t = v % 100;
  if (t === 1) return one;          // 1, 101, 1001
  if (t === 2) return two;          // 2, 102
  if (t === 3 || t === 4) return two; // 3–4, 103–104
  return many;                      // 0, 5+, 11–14
}

function digestText(d) {
  const date = new Date(`${d.date}T00:00:00Z`).toLocaleDateString('sl-SI', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const lines = [
    `Dnevni povzetek — ${date}`,
    '',
    `Ponudbe brez odgovora: ${d.ponudbe.brezOdgovora}${d.ponudbe.brezOdgovora ? ` (najstarejša ${d.ponudbe.najstarejsa} dni)` : ''}`,
    `Garancijske prijave: ${d.prijave.odprte} ${slPlural(d.prijave.odprte, 'odprta', 'odprti', 'odprtih')}${d.prijave.opomnik ? `, ${d.prijave.opomnik} brez odgovora 7+ dni` : ''}`,
    `Vračila materiala za knjiženje: ${d.vracilaCakajo}`,
    `Zapadli računi: ${d.zapadliRacuni}${d.zapadliRacuni ? ` (${slMoney(d.zapadliZnesek)} €)` : ''}${d.racuni && d.racuni.opomniki ? ` — ${d.racuni.opomniki} za opomnik, najstarejša zamuda ${d.racuni.najstarejsa} dni` : ''}`,
    `Sporočila s terena brez odgovora: ${d.odprtaSporocila}`,
    d.terminiDanes.length
      ? `Danes na terenu: ${d.terminiDanes.length} (${d.terminiDanes.slice(0, 3).map((t) => `${t.time || ''} ${t.title}`).join(' · ')})`
      : 'Danes ni terminov na terenu.',
    d.ocene.stevilo ? `Ocene strank: ${String(d.ocene.povprecje).replace('.', ',')}/5 (${d.ocene.stevilo})` : '',
    '',
    'Roksal d.o.o.',
  ].filter((l) => l !== '');
  return { subject: `Dnevni povzetek — ${date}`, body: lines.join('\n') };
}

app.post('/api/digest/send', auth, guard('notifications', 'write'), async (req, res) => {
  const d = await digestPayload();
  const { subject, body } = digestText(d);
  const recipient = String((req.body || {}).recipient || (req.user && req.user.email) || '').trim();
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(recipient)) return res.status(400).json({ error: 'Vnesite veljaven e-poštni naslov.' });
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const info = await dbq.run(`INSERT INTO notifications (schedule_id, project_id, client_id, channel, template, recipient,
      subject, body, status, error, sent_at, sent_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    null, null, null, 'email', 'dnevni_povzetek', recipient, subject, body, 'demo', '', now, req.user?.name || '');
  const rec = await dbq.get('SELECT * FROM notifications WHERE id=?', info.lastInsertRowid);
  const result = await deliverNotification(rec);
  await dbq.run('UPDATE notifications SET status=?, error=? WHERE id=?', result.status, result.error || '', rec.id);
  await logActivity(req.user, `pošlje dnevni povzetek na ${recipient}${result.status === 'poslano' ? '' : ' — zabeleženo'}`);
  res.status(201).json({ ok: true, recipient, subject, body, delivered: result.status, channel: mailChannel(),
    error: result.error || '', digest: d, notification: await dbq.get('SELECT * FROM notifications WHERE id=?', rec.id) });
});

// ── v3.10: opomniki prijav ──────────────────────────────────────────────────
const CLAIM_REMIND_DAYS = Number(process.env.CLAIM_REMIND_DAYS || 7);
const openClaimDays = (row) => {
  const t = Date.parse(String(row.date || '').slice(0, 10) + 'T00:00:00Z');
  if (!Number.isFinite(t)) return 0;
  const today = Date.parse(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
  return Math.max(0, Math.round((today - t) / 86400000));
};
const claimNeedsReminder = (row, days = CLAIM_REMIND_DAYS) => {
  if (!['nova', 'v_obdelavi'].includes(row.status)) return false;
  const open = openClaimDays(row);
  if (open < days) return false;
  const rem = String(row.reminded_at || '').slice(0, 10);
  if (!rem) return true;
  const remDays = Math.round((Date.now() - new Date(`${rem}T00:00:00Z`).getTime()) / 86400000);
  return remDays >= days;
};

// stanje pošiljanja (ali gre e-pošta v svet ali le v evidenco)
app.get('/api/mail/status', auth, guard('notifications', 'read'), (req, res) => {
  res.json({
    channel: mailChannel(),
    from: MAIL_FROM(),
    resend: !!process.env.RESEND_API_KEY,
    webhook: !!process.env.MAIL_WEBHOOK_URL,
    remind_days: CLAIM_REMIND_DAYS,
  });
});

// ── globalno iskanje ─────────────────────────────────────────────────────────
app.get('/api/search', auth, async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q) return res.json({ projects: [], clients: [], quotes: [] });
  if (q.length > 200) return res.status(400).json({ error: 'Iskalni niz je predolg.' });
  const like = `%${q}%`;
  const monter = isMonter(req);
  const crew = `%${String(req.user.name || '').toLowerCase()}%`;
  // Omejitev po pravicah mora biti v SQL pred LIMIT, ne šele po njem.
  const projects = can(req.user.role, 'projects', 'read') ? await dbq.all(
    `SELECT p.id, p.title, p.status, p.address, c.name AS client_name
     FROM projects p LEFT JOIN clients c ON c.id=p.client_id
     WHERE (p.title LIKE ? OR p.address LIKE ? OR c.name LIKE ?)
       ${monter ? 'AND EXISTS (SELECT 1 FROM schedule s WHERE s.project_id=p.id AND LOWER(s.crew) LIKE ?)' : ''}
     ORDER BY p.id DESC LIMIT 6`, like, like, like, ...(monter ? [crew] : [])
  ) : [];
  const clients = can(req.user.role, 'clients', 'read') ? await dbq.all(
    `SELECT c.id, c.name, c.city, c.phone FROM clients c
     WHERE (c.name LIKE ? OR c.city LIKE ?)
       ${monter ? 'AND EXISTS (SELECT 1 FROM projects p JOIN schedule s ON s.project_id=p.id WHERE p.client_id=c.id AND LOWER(s.crew) LIKE ?)' : ''}
     ORDER BY c.id DESC LIMIT 6`, like, like, ...(monter ? [crew] : [])
  ) : [];
  const quotes = can(req.user.role, 'quotes', 'read') ? await dbq.all(
    'SELECT id,number,status,items FROM quotes WHERE number LIKE ? ORDER BY id DESC LIMIT 6', like
  ) : [];
  // Za prikaz zneska potrebujemo postavke, a jih ne vračamo iskalniku.
  res.json({ projects, clients, quotes: quotes.map(q => ({ id: q.id, number: q.number, status: q.status, total: quoteTotal(JSON.parse(q.items || '[]')) })) });
});

// ── generični CRUD ───────────────────────────────────────────────────────────
// ── v3.37: podatki podjetja, lestvica opomnikov in prošnja za oceno ─────────
// v3.41: podatki podjetja pridejo iz zaslona Nastavitve (tabela settings), še prej
// pa iz okolja (COMPANY_*) in nazadnje iz privzetih vrednosti v settings.js.
// Objekt ostane na istem mestu, ker ga brskalnik dokumentov bere sinhrono.
const COMPANY = {
  name: 'Roksal d.o.o.',
  address: 'Ljubljanska cesta 24, Kranj',
  street: '', city: '', phone: '', email: '', bank: '', iban: '', purposeCode: '',
  ibanIsTest: true,
};
function applyCompany() {
  const v = settings.values();
  COMPANY.name = v['company.name'];
  COMPANY.street = v['company.street'];
  COMPANY.city = v['company.city'];
  COMPANY.address = `${v['company.street']}, ${v['company.city']}`;
  COMPANY.phone = v['company.phone'];
  COMPANY.email = v['company.email'];
  COMPANY.bank = v['company.bank'];
  COMPANY.iban = v['company.iban'];
  COMPANY.purposeCode = String(v['company.purpose_code'] || '').toUpperCase();
  COMPANY.ibanIsTest = settings.isDemoIban(v['company.iban']);
  return COMPANY;
}
applyCompany();            // privzete vrednosti, da je objekt uporaben takoj
settings.ready().then(applyCompany);   // in prave, ko so prebrane iz baze
const REVIEW_URL = () => String(process.env.GOOGLE_REVIEW_URL || '').trim();
// Tri stopnje opomnikov: 3 dni pred rokom, 3 dni po roku, 14 dni po roku.
// Vsaka stopnja se pošlje enkrat; plačilo ustavi vse nadaljnje.
const INVOICE_DUNNING = [
  { level: 1, offset: -3, label: 'prijazen opomnik pred zapadlostjo' },
  { level: 2, offset: 3, label: 'prvi opomnik po zapadlosti' },
  { level: 3, offset: 14, label: 'drugo opozorilo' },
];
// razlika v dneh: danes − datum (negativno = datum je v prihodnosti)
function dayDelta(dateStr) {
  const t = Date.parse(String(dateStr || '').slice(0, 10) + 'T00:00:00Z');
  if (!Number.isFinite(t)) return null;
  const today = Date.parse(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
  return Math.round((today - t) / 86400000);
}
function invoiceDunning(inv) {
  const paid = String((inv && inv.status) || '') === 'placan';
  const overdue = inv ? dayDelta(inv.due_date) : null;
  const sent = Number((inv && inv.reminder_level) || 0);
  let next = 0;
  if (inv && !paid && overdue !== null) {
    for (const d of INVOICE_DUNNING) {
      if (overdue >= d.offset && sent < d.level) next = d.level;
    }
  }
  const level = next || sent;
  return {
    paid,
    overdue: overdue === null ? 0 : overdue,
    daysToDue: overdue === null ? null : -overdue,
    sent,
    next,
    level,
    label: (INVOICE_DUNNING.find((d) => d.level === level) || {}).label || '',
    counts: inv ? Number(inv.reminder_count || 0) : 0,
  };
}
function invoiceSklic(inv) {
  return 'SI00 ' + String(inv.number || '').replace(/[^0-9]/g, '').slice(-8);
}
// datum v slovenščini (19. 11. 2026) — za e-pošto
function slDateStr(v) {
  const t = Date.parse(String(v || '').slice(0, 10) + 'T00:00:00Z');
  if (!Number.isFinite(t)) return String(v || '');
  const d = new Date(t);
  return `${d.getUTCDate()}. ${d.getUTCMonth() + 1}. ${d.getUTCFullYear()}`;
}
function invoicePayBlock(inv) {
  return [
    `Znesek: ${Number(inv.amount || 0).toFixed(2).replace('.', ',')} €`,
    `Sklic: ${invoiceSklic(inv)}`,
    `IBAN: ${COMPANY.iban} (${COMPANY.bank})`,
    inv.due_date ? `Rok plačila: ${slDateStr(inv.due_date)}` : '',
    inv.number ? `Račun: ${inv.number}` : '',
  ].filter(Boolean).join('\n');
}
function invoiceReminderText(level, inv) {
  const pay = invoicePayBlock(inv);
  const overdue = Math.max(0, dayDelta(inv.due_date) || 0);
  const head = `Pozdravljeni,
`;
  if (level === 1) {
    return [head,
      `vljudno vas opozarjamo, da računu ${inv.number} poteče plačilni rok${inv.due_date ? ' ' + slDateStr(inv.due_date) : ''}` +
        `${overdue < 0 ? ` (čez ${Math.abs(overdue)} ${Math.abs(overdue) === 1 ? 'dan' : 'dni'})` : ''}.`,
      'Če ste račun že plačali, sporočilo prezrite — plačilo se bo prikazalo v naših evidencah.',
      '', pay, '', 'Hvala za sodelovanje.', '', COMPANY.name, `${COMPANY.phone} · ${COMPANY.email}`,
    ].filter((l) => l !== '').join('\n');
  }
  if (level === 2) {
    return [head,
      `račun ${inv.number} je zapadel${inv.due_date ? ' ' + slDateStr(inv.due_date) : ''}${overdue ? ` (${overdue} ${overdue === 1 ? 'dan' : 'dni'} zamude)` : ''}, plačila pa še nismo prejeli.`,
      'Prosim, da ga poravnate v naslednjih 5 delovnih dneh. Če je pri plačilu težava (napačen sklic, odobritev, reklamacija), nam odgovorite na to sporočilo — dogovorimo se za rešitev.',
      '', pay, '', 'Hvala za razumevanje.', '', COMPANY.name, `${COMPANY.phone} · ${COMPANY.email}`,
    ].filter((l) => l !== '').join('\n');
  }
  return [head,
    `kljub opomniku račun ${inv.number} še ni poravnan — zamuda je ${overdue} ${overdue === 1 ? 'dan' : 'dni'}.`,
    'Prosimo, da znesek poravnate takoj. Po preteku roka smo dolžni obračunati zakonite zamudne obresti, nadaljnja dela na objektu pa lahko prekinemo do plačila.',
    'Če menite, da je prišlo do nesporazuma, nas pokličite — raje uredimo dogovor kot opomin.',
    '', pay, '', 'S spoštovanjem,', '', COMPANY.name, `${COMPANY.phone} · ${COMPANY.email}`,
  ].filter((l) => l !== '').join('\n');
}
function invoiceReminderSubject(level, inv) {
  if (level === 1) return `Plačilni rok računa ${inv.number}`;
  if (level === 2) return `Opomnik: račun ${inv.number} je zapadel`;
  return `Drugo opozorilo: račun ${inv.number} ni plačan`;
}

// ── v3.36: račun kot dokument — izračun osnove, DDV in skupaj iz postavk ─────
const INV_VAT_DEFAULT = 22;
function invItemsParse(raw) {
  let list = raw;
  if (typeof list === 'string') { try { list = JSON.parse(list || '[]'); } catch (e) { list = []; } }
  if (!Array.isArray(list)) list = [];
  return list.map((it) => ({
    desc: String((it && it.desc) || '').slice(0, 300),
    qty: Math.round((Number(it && it.qty) || 0) * 1000) / 1000,
    unit: String((it && it.unit) || 'kos').slice(0, 12),
    price: Math.round((Number(it && it.price) || 0) * 100) / 100,
    vat: it && it.vat != null ? Math.max(0, Math.min(50, Number(it.vat) || 0)) : INV_VAT_DEFAULT,
  })).filter((it) => it.desc || it.price);
}
// osnova, DDV (po stopnjah) in skupaj — popust velja za cel dokument
function invTotals(items, discountPct) {
  const list = invItemsParse(items);
  const byRate = {};
  let net = 0;
  list.forEach((it) => {
    const line = Math.round(it.qty * it.price * 100) / 100;
    net += line;
    byRate[it.vat] = (byRate[it.vat] || 0) + line * (it.vat / 100);
  });
  const disc = Math.max(0, Math.min(100, Number(discountPct) || 0));
  const factor = 1 - disc / 100;
  const base = Math.round(net * factor * 100) / 100;
  const vat = Math.round(Object.keys(byRate).reduce((a, k) => a + byRate[k], 0) * factor * 100) / 100;
  const rates = Object.keys(byRate).map((k) => ({
    vat: Number(k),
    base: Math.round(byRate[k] / (Number(k) / 100) * factor * 100) / 100,
    vat_amount: Math.round(byRate[k] * factor * 100) / 100,
  })).filter((r) => r.vat > 0).sort((a, b) => b.vat - a.vat);
  return { base, vat, total: Math.round((base + vat) * 100) / 100, rates, count: list.length };
}
// skupni znesek: postavke − avans (če je bil plačan)
function invNormalize(body) {
  const out = {};
  const hasItems = body.items !== undefined;
  if (hasItems) {
    const items = invItemsParse(body.items);
    const t = invTotals(items, body.discount_pct);
    const adv = Math.max(0, Math.round((Number(body.advance_amount) || 0) * 100) / 100);
    const advUsed = Math.min(adv, t.total);
    const factor = t.total > 0 ? (t.total - advUsed) / t.total : 1;
    out.items = JSON.stringify(items);
    out.discount_pct = Math.max(0, Math.min(100, Number(body.discount_pct) || 0));
    out.base = Math.round(t.base * factor * 100) / 100;
    out.vat_amount = Math.round(t.vat * factor * 100) / 100;
    out.amount = Math.round((out.base + out.vat_amount) * 100) / 100;
    out.advance_amount = advUsed;
  }
  if (body.kind !== undefined) out.kind = String(body.kind) === 'avans' ? 'avans' : 'racun';
  if (body.note !== undefined) out.note = String(body.note || '').slice(0, 500);
  return out;
}
// v3.38: strošek s fotografijo računa — shranimo le sliko, podatke vnese človek
const COST_PHOTO_MAX = 700000; // ~0,7 MB base64 (približno 500 kB slike)
function costNormalize(body) {
  const out = {};
  if (body.photo !== undefined) {
    const photo = String(body.photo || '');
    if (photo && !/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(photo)) {
      const err = new Error('Fotografija računa mora biti slika PNG, JPG ali WEBP.');
      err.status = 400;
      throw err;
    }
    if (photo.length > COST_PHOTO_MAX) {
      const err = new Error('Fotografija računa je prevelika (največ ~500 kB). Približajte ali zmanjšajte sliko.');
      err.status = 413;
      throw err;
    }
    out.photo = photo;
  }
  // vir je vedno znan: račun (s fotografijo) ali ročni vnos
  out.source = String(body.source) === 'racun' ? 'racun' : 'rocno';
  if (body.supplier !== undefined) out.supplier = String(body.supplier || '').slice(0, 120);
  return out;
}

async function nextInvoiceNumber() {
  const year = new Date().getFullYear();
  const prefix = `RAČ-${year}-`;
  const rows = await dbq.all('SELECT number FROM invoices WHERE number LIKE ?', `${prefix}%`);
  const nums = rows.map((r) => Number(String(r.number).slice(prefix.length))).filter((n) => Number.isFinite(n));
  return `${prefix}${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')}`;
}

const RESOURCES = {
  clients: {
    table: 'clients',
    fields: ['name', 'type', 'tax_no', 'email', 'phone', 'address', 'city', 'notes'],
    required: ['name'],
    label: 'stranko',
    after: async (rows) => Promise.all(rows.map(async (r) => ({
      ...r,
      project_count: (await dbq.get('SELECT COUNT(*) c FROM projects WHERE client_id=?', r.id)).c,
    }))),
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
    fields: ['project_id', 'client_id', 'drawing_id', 'number', 'status', 'items', 'notes', 'valid_until', 'variant', 'code_required'],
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
      'persp', 'notes', 'length_cm', 'system', 'substrate', 'payload', 'status', 'created_by', 'drawing_id', 'quote_id',
      'length_basis', 'accuracy_pct', 'checked_at', 'pad_pct', 'measure_meta'],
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
  offcuts: {
    table: 'offcuts',
    fields: ['profile', 'code', 'len_mm', 'qty', 'location', 'drawing_id', 'note', 'created_by'],
    required: ['profile', 'len_mm'],
    label: 'odrezek',
    writeRoles: ['admin', 'prodaja'],
  },
  drawings: {
    table: 'drawings',
    // public_token nastavlja strežnik sam (javna povezava za QR) — ni med polji urejanja,
    // da popravek načrta ne bi izbrisal QR kode s papirja. issued_at določi strežnik ob izdaji.
    fields: ['project_id', 'measurement_id', 'title', 'system', 'length_cm', 'height_cm', 'post_spacing',
      'post_size', 'board_w', 'board_gap', 'board_dir', 'status', 'rev', 'rev_note', 'rev_log', 'segments',
      'issued_at', 'notes', 'area_m2', 'outline', 'pad_pct'],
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
    join: `SELECT n.*, p.title AS project_title, c.name AS client_name
      FROM notifications n LEFT JOIN projects p ON p.id=n.project_id
      LEFT JOIN clients c ON c.id=n.client_id`,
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
    fields: ['project_id', 'kind', 'label', 'amount', 'date', 'photo', 'source', 'supplier'],
    required: ['label'],
    label: 'strošek',
    // v3.38: fotografija računa je dokazilo, ne pa vir podatkov — OCR ni vgrajen
    beforeCreate: (req, body) => costNormalize(body),
    beforeUpdate: (req, body, existing) => costNormalize({ ...existing, ...body }),
  },
  // ── v3.36: račun kot dokument ─────────────────────────────────────────────
  // Znesek, osnova in DDV se nikoli ne prepisujejo ročno: izračunajo se iz
  // postavk (vsaka ima svojo stopnjo DDV) in popusta. `amount` ostane skupni
  // znesek z DDV, ker ga seštevajo nadzorna plošča, opomniki in izvoz.
  invoices: {
    table: 'invoices',
    fields: ['project_id', 'client_id', 'number', 'amount', 'status', 'issued_date', 'due_date',
      'kind', 'quote_id', 'items', 'discount_pct', 'base', 'vat_amount', 'note', 'advance_id', 'advance_amount',
      'paid_at', 'reminded_at', 'reminder_count', 'reminder_level', 'review_sent_at'],
    required: ['number'],
    label: 'račun',
    beforeCreate: (req, body) => invNormalize(body),
    beforeUpdate: (req, body, existing) => invNormalize({ ...existing, ...body }),
  },
  // v3.8: ostanek materiala s terena — monter pove, kaj pripelje nazaj,
  // pisarna to knjiži v zalogo (en zapis = ena vrstica vračila)
  material_returns: {
    table: 'material_returns',
    fields: ['report_id', 'project_id', 'material_id', 'name', 'qty', 'unit', 'status', 'note',
      'created_by', 'created_at', 'booked_at', 'booked_by'],
    required: ['name'],
    label: 'vračilo materiala',
    join: `SELECT r.*, p.title AS project_title, p.address AS project_address, m.sku AS material_sku
      FROM material_returns r LEFT JOIN projects p ON p.id=r.project_id
      LEFT JOIN materials m ON m.id=r.material_id`,
    beforeCreate: (req, body) => ({
      status: 'za_knjizenje',
      created_by: req.user.name || '',
      created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
      booked_at: '',
      booked_by: '',
    }),
  },
  // v3.8: garancijske prijave — številka GP-letnik-zaporedna, vezana na GL- številko lista
  warranty_claims: {
    table: 'warranty_claims',
    // notify_token / notified_at / reminded_at / reminder_count nastavlja strežnik sam (obvestilo, opomnik),
    // rating / rating_text / rated_at pa samo javna stran s ključem povezave. Nobeno od teh ni med polji,
    // ki jih urejanje prepiše — sicer bi vsak popravek prijave zbrisal povezavo ali oceno stranke.
    fields: ['project_id', 'client_id', 'number', 'gl_number', 'date', 'kind', 'description',
      'photos', 'status', 'resolution', 'resolved_at', 'resolved_by', 'created_by', 'created_at'],
    required: ['description'],
    label: 'garancijsko prijavo',
    join: `SELECT w.*, p.title AS project_title, p.address AS project_address, c.name AS client_name
      FROM warranty_claims w LEFT JOIN projects p ON p.id=w.project_id
      LEFT JOIN clients c ON c.id=w.client_id`,
    beforeCreate: async (req, body) => {
      const year = new Date().getFullYear();
      let number = String(body.number || '').trim();
      if (!number) {
        const rows = await dbq.all("SELECT number FROM warranty_claims WHERE number LIKE ?", `GP-${year}-%`);
        const nums = rows.map((r) => Number(String(r.number).split('-').pop())).filter((n) => Number.isFinite(n));
        number = `GP-${year}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')}`;
      }
      return {
        number,
        status: 'nova',
        date: body.date || new Date().toISOString().slice(0, 10),
        created_by: req.user.name || '',
        created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
        resolved_at: '',
        resolved_by: '',
      };
    },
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
  offcuts:        { read: ['admin', 'prodaja', 'monter'], write: ['admin', 'prodaja'] },
  field_reports:  { read: ['admin', 'prodaja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
  field_messages: { read: ['admin', 'prodaja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
  notifications:  { read: ['admin', 'prodaja'], write: ['admin', 'prodaja'] },
  time_entries:   { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
  crew_rates:     { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'prodaja'] },
  project_costs:  { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'prodaja'] },
  suppliers:      { read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'prodaja'] },
  purchase_orders:{ read: ['admin', 'prodaja', 'racunovodja'], write: ['admin', 'prodaja'] },
  activity:       { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: [] },
  material_returns: { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
  warranty_claims:  { read: ['admin', 'prodaja', 'racunovodja', 'monter'], write: ['admin', 'prodaja', 'monter'] },
  reservations:   { read: ['admin', 'prodaja', 'monter'], write: ['admin', 'prodaja'] },
};

// monter sme zalogo popraviti, ne pa ustvarjati ali brisati materialov
const NARROW = {
  // monter zalogo popravi, strukture materiala ne ureja
  materials: { create: ['admin', 'prodaja'], update: ['admin', 'prodaja'], delete: ['admin', 'prodaja'] },
  time_entries: { create: ['admin', 'prodaja'], update: ['admin', 'prodaja'], delete: ['admin', 'prodaja'] },
  field_reports: { delete: ['admin', 'prodaja'] },
  // računovodstvo račune izda in popravi, briše pa jih le administrator (revizijska sled)
  invoices: { delete: ['admin'] },
  // monter s terena sporočilo odda; prevzem/reševanje je stvar pisarne
  field_messages: { update: ['admin', 'prodaja'], delete: ['admin', 'prodaja'] },
  // monter vračilo materiala odda; knjiži pisarna ali računovodstvo (v3.20.2),
  // popravki in brisanje pa ostanejo pisarni
  material_returns: { update: ['admin', 'prodaja', 'racunovodja'], delete: ['admin', 'prodaja'] },
  // monter prijavo odda in jo vidi; reševanje/status je stvar pisarne
  warranty_claims: { update: ['admin', 'prodaja'], delete: ['admin', 'prodaja'] },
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

async function scopeRows(resource, rows, req) {
  const user = req.user;
  if (user.role === 'monter') {
    if (resource === 'schedule') {
      const mine = rows.filter((r) => String(r.crew || '').toLowerCase().includes(String(user.name).toLowerCase()));
      return mine.map((r) => { const o = { ...r }; delete o.notify_channel; return o; });
    }
    if (resource === 'projects') {
      const mineRows = await dbq.all("SELECT DISTINCT project_id FROM schedule WHERE LOWER(crew) LIKE ?", `%${String(user.name).toLowerCase()}%`);
      const ids = new Set(mineRows.map((r) => Number(r.project_id)));
      return rows.filter((r) => ids.has(Number(r.id))).map((r) => { const o = { ...r }; delete o.budget; return o; });
    }
    if (resource === 'clients') {
      const clRows = await dbq.all(`SELECT DISTINCT p.client_id FROM projects p JOIN schedule s ON s.project_id = p.id
        WHERE LOWER(s.crew) LIKE ?`, `%${String(user.name).toLowerCase()}%`);
      const ids = new Set(clRows.map((r) => Number(r.client_id)));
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
    // v3.8: monter vidi vračila in garancijske prijave za svoje objekte
    if (resource === 'material_returns' || resource === 'warranty_claims') {
      const mineRows = await dbq.all("SELECT DISTINCT project_id FROM schedule WHERE LOWER(crew) LIKE ?", `%${String(user.name).toLowerCase()}%`);
      const ids = new Set(mineRows.map((r) => Number(r.project_id)));
      return rows.filter((r) => ids.has(Number(r.project_id)) || String(r.created_by || '').toLowerCase() === String(user.name || '').toLowerCase());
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

// Preverjanje izrecnih povezav pri terenskem vnosu; podatki avtorja niso odjemalčevi.
// Še vedno uporablja obstoječo besedilno dodelitev ekipe (ni nadomestilo za ID relacijo).
async function validateFieldWrite(req, resource, body, existing = null) {
  if (!isMonter(req)) return null;
  const guarded = ['field_messages', 'field_reports', 'material_returns', 'warranty_claims', 'measurements', 'sketches'];
  if (!guarded.includes(resource)) return null;
  const own = String(req.user.name || '').trim().toLowerCase();
  if (!own) return 'Uporabniškega imena ni mogoče preveriti.';
  const contains = crew => String(crew || '').toLowerCase().includes(own);
  const ref = (key) => {
    const v = body[key] !== undefined ? body[key] : existing && existing[key];
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(v);
    return Number.isSafeInteger(n) && n > 0 ? n : NaN;
  };
  let pid = ref('project_id');
  const sid = ['field_messages', 'field_reports'].includes(resource) ? ref('schedule_id') : null;
  const rid = resource === 'material_returns' ? ref('report_id') : null;
  const cid = resource === 'warranty_claims' ? ref('client_id') : null;
  if ([pid, sid, rid, cid].some(Number.isNaN)) return 'Povezava do zapisa ni veljavna.';
  let schedule = null;
  if (sid) {
    schedule = await dbq.get('SELECT * FROM schedule WHERE id=?', sid);
    if (!schedule || !contains(schedule.crew)) return 'Do izbranega termina nimate dostopa.';
    const schedProject = schedule.project_id ? Number(schedule.project_id) : null;
    if (pid && pid !== schedProject) return 'Termin in projekt se ne ujemata.';
    pid = schedProject; body.project_id = pid;
  }
  if (rid) {
    const report = await dbq.get('SELECT * FROM field_reports WHERE id=?', rid);
    if (!report || !contains(report.crew)) return 'Do izbranega poročila nimate dostopa.';
    const reportProject = report.project_id ? Number(report.project_id) : null;
    if (pid && pid !== reportProject) return 'Poročilo in projekt se ne ujemata.';
    pid = reportProject; body.project_id = pid;
  }
  let project = null;
  if (pid) {
    project = await dbq.get('SELECT * FROM projects WHERE id=?', pid);
    const scheduled = await dbq.all('SELECT crew FROM schedule WHERE project_id=?', pid);
    if (!project || !scheduled.some(x => contains(x.crew))) return 'Do izbranega projekta nimate dostopa.';
  }
  if (resource === 'warranty_claims' && cid) {
    if (project) {
      if (Number(project.client_id) !== cid) return 'Kupec in projekt se ne ujemata.';
    } else {
      const rows = await dbq.all('SELECT s.crew FROM projects p JOIN schedule s ON s.project_id=p.id WHERE p.client_id=?', cid);
      if (!rows.some(x => contains(x.crew))) return 'Do izbranega kupca nimate dostopa.';
    }
  }
  if (resource === 'field_reports') {
    if (body.invoice_id !== undefined && String(body.invoice_id || '') !== String(existing?.invoice_id || '')) return 'Povezavo z računom ureja pisarna.';
    body.crew = schedule ? schedule.crew : existing ? existing.crew : req.user.name;
  }
  if (resource === 'measurements' || resource === 'sketches') {
    for (const field of ['drawing_id', 'quote_id']) {
      if (body[field] !== undefined && String(body[field] || '') !== String(existing?.[field] || '')) return 'Povezave s ponudbo in načrtom ureja pisarna.';
    }
    body.created_by = existing ? existing.created_by : req.user.name;
  }
  return null;
}

// tabele, kjer monter vidi in ureja le svoje zapise
const OWN_TABLES = ['measurements', 'sketches'];
// ── v3.45 (F1): profili ────────────────────────────────────────────────────
// Profili so v bazi (širine, dolžine palic, cene, pakiranja). Risba jih bere od
// tod; konstante v public/workshop.js ostanejo kot seme in kot edini vir v
// samostojni različici brez strežnika.
const PROFILE_FIELDS = ['code', 'name', 'eur_m', 'eur_kos', 'stock_len_mm', 'w_mm', 'kgm', 'pack', 'pack_half', 'active', 'note', 'supplier'];

app.get('/api/profiles', auth, async (req, res) => {
  // cene so denar: monter jih ne vidi (enako kot pri risbah samih)
  if (!can(req.user.role, 'drawings', 'read')) return res.status(403).json({ error: 'Za to vlogo ni dovoljenja.' });
  try {
    const rows = await dbq.all('SELECT * FROM profiles ORDER BY family DESC, key');
    res.json(rows.map((r) => ({
      key: r.key, code: r.code, name: r.name, family: r.family,
      eur_m: r.eur_m == null ? null : Number(r.eur_m),
      eur_kos: r.eur_kos == null ? null : Number(r.eur_kos),
      stock_len_mm: r.stock_len_mm == null ? null : Number(r.stock_len_mm),
      w_mm: r.w_mm == null ? null : Number(r.w_mm),
      kgm: r.kgm == null ? null : Number(r.kgm),
      pack: r.pack == null ? null : Number(r.pack),
      pack_half: r.pack_half == null ? null : Number(r.pack_half),
      active: Number(r.active) ? 1 : 0,
      note: r.note || '', supplier: r.supplier || '',
      updated_at: r.updated_at, updated_by: r.updated_by || '',
      source: 'baza',
    })));
  } catch (e) {
    res.status(500).json({ error: 'Profilov ni bilo mogoče prebrati: ' + e.message });
  }
});

app.put('/api/profiles/:key', auth, async (req, res) => {
  if (req.user.role !== 'admin' && req.user.role !== 'prodaja') {
    return res.status(403).json({ error: 'Za to vlogo ni dovoljenja.' });
  }
  try {
    const row = await dbq.get('SELECT * FROM profiles WHERE key=?', String(req.params.key));
    if (!row) return res.status(404).json({ error: 'Tega profila ni v registru.' });
    const body = req.body || {};
    const clean = {};
    const errors = [];
    for (const f of PROFILE_FIELDS) {
      if (body[f] === undefined) continue;
      if (['code', 'name', 'note', 'supplier'].includes(f)) { clean[f] = String(body[f] ?? '').slice(0, 120); continue; }
      if (f === 'active') { clean[f] = Number(body[f]) ? 1 : 0; continue; }
      const v = body[f] === '' || body[f] === null ? null : Number(String(body[f]).replace(',', '.'));
      if (v !== null && (!isFinite(v) || v < 0)) { errors.push(`${f}: vrednost mora biti število ≥ 0`); continue; }
      if (f === 'stock_len_mm' && v !== null && (v < 300 || v > 12000)) errors.push('stock_len_mm: dolžina palice 300–12.000 mm');
      if (f === 'w_mm' && v !== null && (v < 10 || v > 600)) errors.push('w_mm: širina 10–600 mm');
      if ((f === 'eur_m' || f === 'eur_kos') && v !== null && v > 5000) errors.push(`${f}: cena nad 5.000 € ni verjetna`);
      if (f === 'pack' && v !== null && (v < 1 || v > 1000)) errors.push('pack: pakiranje 1–1000 kosov');
      clean[f] = v;
    }
    if (errors.length) return res.status(400).json({ error: errors.join(' · '), errors });
    if (!Object.keys(clean).length) return res.status(400).json({ error: 'Ni sprememb — pošljite vsaj eno polje.' });
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const sets = Object.keys(clean).map((f) => `${f}=?`).join(',');
    await dbq.run(`UPDATE profiles SET ${sets}, updated_at=?, updated_by=? WHERE key=?`,
      ...Object.values(clean), now, req.user.name, row.key);
    const after = await dbq.get('SELECT * FROM profiles WHERE key=?', row.key);
    await logActivity(req.user, `popravi profil ${after.code} ${after.name}`.trim());
    res.json({ ok: true, key: after.key, changed: Object.keys(clean), profile: after });
  } catch (e) {
    res.status(500).json({ error: 'Profila ni bilo mogoče shraniti: ' + e.message });
  }
});

// ── v3.44 (F0): kanonični model konstrukcije ───────────────────────────────
// Risba ostane vir za izris; ob njej teče model (nizi + elementi s stabilnimi
// ID-ji). Beremo ga ločeno, ker je to edini vir za 3D, BOM in razrez v
// naslednjih fazah — in ker ga AI ne bo smel obiti.
const canon = require('./cad/canon');
const { sceneOf } = require('./cad/scene');
const canCad = (req, res) => (can(req.user.role, 'drawings', 'read')
  ? true
  : (res.status(403).json({ error: 'Za to vlogo ni dovoljenja.' }), false));

// hash iz trenutne risbe: če se razlikuje od shranjenega, je model zastarel
function cadFreshHash(drawing) {
  try { return canon.build(drawing).construction.hash; } catch (e) { return ''; }
}

app.get('/api/cad', auth, async (req, res) => {
  if (!canCad(req, res)) return;
  try {
    const rows = await dbq.all(
      `SELECT c.*, d.title AS drawing_title, d.system AS drawing_system, d.rev AS drawing_rev,
              p.title AS project_title
       FROM constructions c
       LEFT JOIN drawings d ON d.id = c.drawing_id
       LEFT JOIN projects p ON p.id = c.project_id
       ORDER BY c.id DESC`);
    const items = [];
    for (const c of rows) {
      const parts = await dbq.get('SELECT COUNT(*) AS n FROM parts WHERE construction_id=?', c.id);
      const runsN = await dbq.get('SELECT COUNT(*) AS n FROM runs WHERE construction_id=?', c.id);
      const drawing = c.drawing_id ? await dbq.get('SELECT * FROM drawings WHERE id=?', c.drawing_id) : null;
      const fresh = drawing ? cadFreshHash(drawing) : '';
      items.push({
        id: c.id, drawing_id: c.drawing_id, title: c.title || c.drawing_title || '',
        system: c.system, status: c.status, rev: Number(c.rev),
        drawing_rev: c.drawing_rev == null ? null : Number(c.drawing_rev),
        project_id: c.project_id, project_title: c.project_title || '',
        parts: Number(parts?.n || 0), runs: Number(runsN?.n || 0),
        hash: c.hash, current_hash: fresh,
        stale: !!fresh && fresh !== c.hash,
        updated_at: c.updated_at,
      });
    }
    res.json({ items, generated_at: new Date().toISOString() });
  } catch (e) {
    res.status(500).json({ error: 'Modela ni bilo mogoče prebrati: ' + e.message });
  }
});

// ── v3.54 (F2b): 3D slika po risbi (za A4 ponudbo) ────────────────────────
// Pot mora biti VSTAVLJENA PRED `/api/cad/:id`, sicer Express vzame »scene.svg«
// kot id konstrukcije. Vrne SVG najnovejšega modela te risbe.
app.get('/api/cad/scene.svg', auth, async (req, res) => {
  if (!canCad(req, res)) return;
  try {
    const drawingId = Number(req.query.drawing || 0);
    if (!drawingId) return res.status(400).json({ error: 'Manjka risba (?drawing=).' });
    const c = await dbq.get('SELECT * FROM constructions WHERE drawing_id=? ORDER BY id DESC LIMIT 1', drawingId);
    if (!c) return res.status(404).json({ error: 'Za to risbo še ni modela — 3D predogled ni na voljo.' });
    sceneSvgResponse(res, c, await cadScenePayload(c), req.query.finish);
  } catch (e) {
    res.status(500).json({ error: 'Slike ni bilo mogoče sestaviti: ' + e.message });
  }
});

app.get('/api/cad/:id', auth, async (req, res) => {
  if (!canCad(req, res)) return;
  try {
    const c = await dbq.get('SELECT * FROM constructions WHERE id=?', Number(req.params.id));
    if (!c) return res.status(404).json({ error: 'Te konstrukcije ni.' });
    const runs = await dbq.all('SELECT * FROM runs WHERE construction_id=? ORDER BY seq', c.id);
    const parts = await dbq.all('SELECT part_id, kind, profile_key, len_mm, qty, pos_json, origin, locked FROM parts WHERE construction_id=? ORDER BY part_id', c.id);
    const derived = await dbq.all('SELECT * FROM derived WHERE construction_id=? ORDER BY kind', c.id);
    const drawing = c.drawing_id ? await dbq.get('SELECT * FROM drawings WHERE id=?', c.drawing_id) : null;
    const fresh = drawing ? cadFreshHash(drawing) : '';
    res.json({
      construction: {
        id: c.id, drawing_id: c.drawing_id, project_id: c.project_id, title: c.title,
        system: c.system, status: c.status, rev: Number(c.rev), hash: c.hash,
        params: JSON.parse(c.params_json || '{}'), source: JSON.parse(c.source_json || '{}'),
        stale: !!fresh && fresh !== c.hash, current_hash: fresh,
      },
      runs: runs.map((r) => ({
        seq: Number(r.seq), label: r.label, length_mm: Number(r.length_mm),
        height_mm: Number(r.height_mm), angle_from_prev_deg: r.angle_from_prev_deg == null ? null : Number(r.angle_from_prev_deg),
        posts_count: Number(r.posts_count), step_mm: r.step_mm == null ? null : Number(r.step_mm),
        clear_panel_mm: r.clear_panel_mm == null ? null : Number(r.clear_panel_mm),
      })),
      parts: parts.map((p) => ({
        part_id: p.part_id, kind: p.kind, profile_key: p.profile_key,
        len_mm: Number(p.len_mm), qty: Number(p.qty),
        pos: JSON.parse(p.pos_json || '{}'), origin: p.origin, locked: Number(p.locked),
      })),
      // status izpeljanke ni shranjen "za večno": če se hash modela ne ujema s
      // trenutno risbo, je izdelek zastarel — tudi če v bazi piše »fresh«
      derived: derived.map((d) => ({
        kind: d.kind, rev: Number(d.rev), hash: d.hash,
        status: (d.status === 'fresh' && fresh && fresh !== c.hash) ? 'stale' : d.status,
        generated_at: d.generated_at,
      })),
    });
  } catch (e) {
    res.status(500).json({ error: 'Konstrukcije ni bilo mogoče prebrati: ' + e.message });
  }
});

// ── v3.46 (F2): 3D scena iz modela ─────────────────────────────────────────
// Scena se sestavi iz `params_json` in `runs`, ki sta shranjena v modelu — torej
// iz ISTE revizije, iz katere je narisana 2D risba. Ko je model zastarel, scena
// NE pokaže novih mer: raje pove, da je zastarela. Tako 3D ne more tiho
// pokazati drugačne konstrukcije kot risba.
// Ena funkcija za vse tri poti (JSON za aplikacijo, SVG za A4 ponudbo, javna
// scena za stranko) — da 3D nikoli ne nastane po dveh različnih merah.
async function cadScenePayload(c) {
  const runs = await dbq.all('SELECT * FROM runs WHERE construction_id=? ORDER BY seq', c.id);
  const drawing = c.drawing_id ? await dbq.get('SELECT * FROM drawings WHERE id=?', c.drawing_id) : null;
  const fresh = drawing ? cadFreshHash(drawing) : '';
  const stale = !!fresh && fresh !== c.hash;
  const params = JSON.parse(c.params_json || '{}');
  // scena iz parametrov, shranjenih v modelu — ista revizija kot 2D risba
  const scene = sceneOf(params);
  return {
    construction_id: c.id, drawing_id: c.drawing_id, title: c.title || '',
    system: c.system, rev: Number(c.rev), stale, kind: scene.kind,
    source: 'model',
    params, runs: runs.length,
    boxes: scene.boxes, counts: scene.counts, extent: scene.extent, slope: scene.slope || null,
    note: scene.note, generated_at: new Date().toISOString(),
  };
}

app.get('/api/cad/:id/scene', auth, async (req, res) => {
  if (!canCad(req, res)) return;
  try {
    const c = await dbq.get('SELECT * FROM constructions WHERE id=?', Number(req.params.id));
    if (!c) return res.status(404).json({ error: 'Te konstrukcije ni.' });
    res.json(await cadScenePayload(c));
  } catch (e) {
    res.status(500).json({ error: 'Scene ni bilo mogoče sestaviti: ' + e.message });
  }
});

// ── v3.54 (F2b): ista scena kot slika SVG ─────────────────────────────────
// Za A4 ponudbo (natis / PDF). Nič se ne izračuna na novo: vzame se scena iz
// modela in se samo nariše. Enak pogled kot na zaslonu.
const { svgOf } = require('./cad/scene-svg');

function sceneSvgResponse(res, c, payload, finish) {
  const svg = svgOf({ boxes: payload.boxes, counts: payload.counts, extent: payload.extent }, {
    w: Number(res.req.query.w) || 760, h: Number(res.req.query.h) || 320,
    finish: finish || 'teak', rev: payload.rev, title: c.title || '',
  });
  res.set('Content-Type', 'image/svg+xml; charset=utf-8');
  res.set('Cache-Control', 'no-store');
  res.send(svg);
}

app.get('/api/cad/:id/scene.svg', auth, async (req, res) => {
  if (!canCad(req, res)) return;
  try {
    const c = await dbq.get('SELECT * FROM constructions WHERE id=?', Number(req.params.id));
    if (!c) return res.status(404).json({ error: 'Te konstrukcije ni.' });
    sceneSvgResponse(res, c, await cadScenePayload(c), req.query.finish);
  } catch (e) {
    res.status(500).json({ error: 'Slike ni bilo mogoče sestaviti: ' + e.message });
  }
});


// ponovna izgradnja modela iz risbe (za popravke po spremembi načrta)
// ── v3.47 (F3a): orodja nad modelom ───────────────────────────────────────
// Predogled / uporaba / razveljavitev. Vsa tri gredo skozi risbo (vir resnice),
// nato se model zgradi znova — orodje ne piše neposredno v model, ker bi se
// model in risba razšla.
const cadTools = require('./cad/tools');
const { buildDxf: dxfBuild } = require('./cad/dxf');

const canCadWrite = (req, res) => ((req.user.role === 'admin' || req.user.role === 'prodaja')
  ? true
  : (res.status(403).json({ error: 'Za to vlogo ni dovoljenja.' }), false));

async function profileMap() {
  const rows = await dbq.all('SELECT * FROM profiles');
  const map = {};
  rows.forEach((r) => {
    map[r.key] = {
      code: r.code, name: r.name, family: r.family,
      eur_m: r.eur_m == null ? null : Number(r.eur_m),
      eur_kos: r.eur_kos == null ? null : Number(r.eur_kos),
      stock_len_mm: r.stock_len_mm == null ? null : Number(r.stock_len_mm),
      w_mm: r.w_mm == null ? null : Number(r.w_mm),
      pack: r.pack == null ? null : Number(r.pack),
    };
  });
  return map;
}

async function cadBuildModel(c) {
  const drawing = await dbq.get('SELECT * FROM drawings WHERE id=?', c.drawing_id);
  const built = canon.build(drawing);
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  await dbq.run('UPDATE constructions SET hash=?, params_json=?, rev=?, status=?, updated_at=? WHERE id=?',
    built.construction.hash, built.construction.params_json, built.construction.rev,
    built.construction.status, now, c.id);
  await dbq.run('DELETE FROM runs WHERE construction_id=?', c.id);
  for (const r of built.runs) {
    await dbq.run(
      `INSERT INTO runs (construction_id, seq, label, length_mm, height_mm, angle_from_prev_deg, posts_count, step_mm, clear_panel_mm)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      c.id, r.seq, r.label, r.length_mm, r.height_mm, r.angle_from_prev_deg, r.posts_count, r.step_mm, r.clear_panel_mm);
  }
  await dbq.run('DELETE FROM parts WHERE construction_id=?', c.id);
  for (const p of built.parts) {
    await dbq.run(
      `INSERT INTO parts (construction_id, part_id, kind, profile_key, len_mm, qty, pos_json, origin, locked)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      c.id, p.part_id, p.kind, p.profile_key, p.len_mm, p.qty, JSON.stringify(p.pos_json), p.origin, p.locked);
  }
  await dbq.run("UPDATE derived SET rev=?, hash=?, status='fresh', generated_at=? WHERE construction_id=? AND kind='drawing'",
    built.construction.rev, built.construction.hash, now, c.id);
  return built;
}

// orodje piše v risbo: nova revizija, razlog, razveljavitev potrditve izdelave
async function writeDrawingFromTool(drawing, patch, note) {
  const rev = (Number(drawing.rev) || 1) + 1;
  const fields = ['system', 'length_cm', 'height_cm', 'post_spacing', 'post_size', 'board_w', 'board_gap', 'board_dir', 'segments'];
  const sets = [];
  const vals = [];
  fields.forEach((f) => {
    if (patch[f] !== undefined) { sets.push(`${f}=?`); vals.push(patch[f]); }
  });
  sets.push('rev=?', 'rev_note=?', "ready=''", "snapshot=''", "issued_at=''", 'updated_at=?');
  vals.push(rev, note, new Date().toISOString().slice(0, 19).replace('T', ' '));
  await dbq.run(`UPDATE drawings SET ${sets.join(', ')} WHERE id=?`, ...vals, drawing.id);
  return dbq.get('SELECT * FROM drawings WHERE id=?', drawing.id);
}

app.post('/api/cad/:id/preview', auth, async (req, res) => {
  if (!canCad(req, res)) return;
  try {
    const c = await dbq.get('SELECT * FROM constructions WHERE id=?', Number(req.params.id));
    if (!c || !c.drawing_id) return res.status(404).json({ error: 'Te konstrukcije ni.' });
    const drawing = await dbq.get('SELECT * FROM drawings WHERE id=?', c.drawing_id);
    const out = cadTools.preview(drawing, String(req.body.tool || ''), req.body.args || {}, await profileMap());
    res.json({ construction_id: c.id, drawing_id: drawing.id, base_rev: Number(drawing.rev) || 1, ...out });
  } catch (e) {
    res.status(500).json({ error: 'Predogleda ni bilo mogoče sestaviti: ' + e.message });
  }
});

app.get('/api/cad/:id/bom', auth, async (req, res) => {
  if (!canCad(req, res)) return;
  try {
    const c = await dbq.get('SELECT * FROM constructions WHERE id=?', Number(req.params.id));
    if (!c) return res.status(404).json({ error: 'Te konstrukcije ni.' });
    const parts = await dbq.all('SELECT part_id, kind, profile_key, len_mm, qty, pos_json FROM parts WHERE construction_id=?', c.id);
    const bom = cadTools.bomOf(parts.map((p) => ({ ...p, pos: JSON.parse(p.pos_json || '{}') })), await profileMap());
    res.json({ construction_id: c.id, rev: Number(c.rev), ...bom, generated_at: new Date().toISOString() });
  } catch (e) {
    res.status(500).json({ error: 'Kosovnice ni bilo mogoče sestaviti: ' + e.message });
  }
});

app.post('/api/cad/:id/apply', auth, async (req, res) => {
  if (!canCadWrite(req, res)) return;
  try {
    const c = await dbq.get('SELECT * FROM constructions WHERE id=?', Number(req.params.id));
    if (!c || !c.drawing_id) return res.status(404).json({ error: 'Te konstrukcije ni.' });
    const drawing = await dbq.get('SELECT * FROM drawings WHERE id=?', c.drawing_id);
    if (req.body.base_rev !== undefined && Number(req.body.base_rev) !== (Number(drawing.rev) || 1)) {
      return res.status(409).json({
        error: `Risba se je medtem spremenila (R${drawing.rev}). Odprite predogled znova.`,
        rev: Number(drawing.rev) || 1,
      });
    }
    const tool = String(req.body.tool || '');
    const args = req.body.args || {};
    const applied = cadTools.applyToDrawing(drawing, tool, args);
    if (applied.errors.length) return res.status(400).json({ errors: applied.errors, tool });
    const before = { system: drawing.system, length_cm: drawing.length_cm, height_cm: drawing.height_cm,
      post_spacing: drawing.post_spacing, post_size: drawing.post_size, board_w: drawing.board_w,
      board_gap: drawing.board_gap, board_dir: drawing.board_dir, segments: drawing.segments };
    const prev = cadTools.preview(drawing, tool, args, await profileMap());
    const note = String(req.body.note || '').trim();
    const after = await writeDrawingFromTool(drawing, applied.drawing, `orodje ${cadTools.TOOLS[tool].label}: ${note || applied.note}`);
    const built = await cadBuildModel(c);
    const ins = await dbq.run(
      `INSERT INTO tool_runs (construction_id, drawing_id, tool, args_json, before_json, after_json, diff_json, status, origin, created_by)
       VALUES (?,?,?,?,?,?,?,'applied',?,?)`,
      c.id, drawing.id, tool, JSON.stringify(args), JSON.stringify(before), JSON.stringify(prev.after || {}),
      JSON.stringify(prev.diff || []), String(req.body.origin || 'clovek'), req.user.name || req.user.email || '');
    await logActivity(req.user, `orodje ${cadTools.TOOLS[tool].label} na načrtu »${drawing.title}«: ${applied.note}`);
    res.json({
      ok: true, tool, rev: Number(after.rev), drawing_id: drawing.id,
      run_id: ins.lastInsertRowid == null ? null : Number(ins.lastInsertRowid),
      diff: prev.diff, model: { parts: built.parts.length, hash: built.construction.hash },
      note: applied.note,
    });
  } catch (e) {
    res.status(500).json({ error: 'Orodja ni bilo mogoče uporabiti: ' + e.message });
  }
});

app.post('/api/cad/:id/tool/:runId/undo', auth, async (req, res) => {
  if (!canCadWrite(req, res)) return;
  try {
    const c = await dbq.get('SELECT * FROM constructions WHERE id=?', Number(req.params.id));
    if (!c || !c.drawing_id) return res.status(404).json({ error: 'Te konstrukcije ni.' });
    const run = await dbq.get('SELECT * FROM tool_runs WHERE id=? AND construction_id=?', Number(req.params.runId), c.id);
    if (!run) return res.status(404).json({ error: 'Te uporabe orodja ni.' });
    if (run.status !== 'applied') return res.status(409).json({ error: 'Ta korak je že razveljavljen.' });
    const drawing = await dbq.get('SELECT * FROM drawings WHERE id=?', c.drawing_id);
    const before = JSON.parse(run.before_json || '{}');
    const patch = {};
    ['system', 'length_cm', 'height_cm', 'post_spacing', 'post_size', 'board_w', 'board_gap', 'board_dir', 'segments']
      .forEach((f) => { if (before[f] !== undefined) patch[f] = before[f]; });
    const after = await writeDrawingFromTool(drawing, patch, `razveljavitev orodja ${run.tool} (korak ${run.id})`);
    const built = await cadBuildModel(c);
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    await dbq.run("UPDATE tool_runs SET status='undone', undone_at=? WHERE id=?", now, run.id);
    await dbq.run(
      `INSERT INTO tool_runs (construction_id, drawing_id, tool, args_json, before_json, after_json, diff_json, status, origin, created_by, undo_of)
       VALUES (?,?,?,?,?,?,?,'applied',?,?,?)`,
      c.id, drawing.id, 'undo', JSON.stringify({ run: run.id }), JSON.stringify(patch), JSON.stringify({ rev: after.rev }),
      JSON.stringify([]), String(req.body.origin || 'clovek'), req.user.name || req.user.email || '', run.id);
    await logActivity(req.user, `razveljavitev orodja ${run.tool} na načrtu »${drawing.title}«`);
    res.json({ ok: true, undone: run.id, rev: Number(after.rev), model: { parts: built.parts.length, hash: built.construction.hash } });
  } catch (e) {
    res.status(500).json({ error: 'Razveljavitev ni uspela: ' + e.message });
  }
});

app.get('/api/cad/:id/tools', auth, async (req, res) => {
  if (!canCad(req, res)) return;
  try {
    const c = await dbq.get('SELECT id FROM constructions WHERE id=?', Number(req.params.id));
    if (!c) return res.status(404).json({ error: 'Te konstrukcije ni.' });
    const runs = await dbq.all('SELECT * FROM tool_runs WHERE construction_id=? ORDER BY id DESC LIMIT 50', c.id);
    res.json({
      items: runs.map((r) => ({
        id: Number(r.id), tool: r.tool, status: r.status, origin: r.origin,
        created_at: r.created_at, created_by: r.created_by, undone_at: r.undone_at,
        undo_of: r.undo_of == null ? null : Number(r.undo_of),
        diff: JSON.parse(r.diff_json || '[]'), args: JSON.parse(r.args_json || '{}'),
      })),
    });
  } catch (e) {
    res.status(500).json({ error: 'Zgodovine orodij ni bilo mogoče prebrati: ' + e.message });
  }
});

// ── v3.48 (F5): DXF izvoz razreznega lista ─────────────────────────────────
// Datoteka gre na žago, zato zastarelega modela NE izvažamo: če se hash modela
// ne ujema s trenutno risbo, bi žaga razrezala po starem načrtu. Raje 409 z
// jasnim sporočilom kot tiha napaka v proizvodnji.
app.get('/api/cad/:id/dxf', auth, async (req, res) => {
  if (!canCad(req, res)) return;
  try {
    const c = await dbq.get('SELECT * FROM constructions WHERE id=?', Number(req.params.id));
    if (!c) return res.status(404).json({ error: 'Te konstrukcije ni.' });
    const drawing = c.drawing_id ? await dbq.get('SELECT * FROM drawings WHERE id=?', c.drawing_id) : null;
    const fresh = drawing ? cadFreshHash(drawing) : '';
    const stale = !!fresh && fresh !== c.hash;
    if (stale) {
      return res.status(409).json({
        error: `Model je zastarel (risba je novejša) — DXF bi žagi poslal stare mere. Obnovite model in poskusite znova.`,
        rev: Number(c.rev), stale: true,
      });
    }
    const parts = await dbq.all('SELECT part_id, kind, profile_key, len_mm, qty FROM parts WHERE construction_id=?', c.id);
    // v3.68: nagib iz kanoničnega modela gre tudi v DXF — žaga dobi padec in
    // višini, ne le kose (iste številke kot lista razreza in paket)
    const slopeLines = (() => {
      if (!drawing) return [];
      try {
        const sum = canon.build(drawing).summary;
        if (!(Number(sum.pad_pct) > 0)) return [];
        const n2 = (v) => String(Math.round(Number(v) * 100) / 100).replace('.', ',');
        return [
          `Nagib ${n2(sum.pad_pct)} % · padec ${n2(sum.drop_cm)} cm (kot ${n2(sum.angle_deg)}°)`,
          'Visje ob steni, nizje na prostem robu - obesala nastavi po padcu.',
        ];
      } catch (e) { return []; }
    })();
    const dxf = dxfBuild({
      parts,
      profiles: await profileMap(),
      meta: {
        title: c.title || (drawing && drawing.title) || 'konstrukcija',
        rev: Number(c.rev), hash: c.hash,
        date: new Date().toISOString().slice(0, 10),
        slope_lines: slopeLines,
      },
    });
    const slug = String(c.title || 'konstrukcija').toLowerCase()
      .replace(/[čć]/g, 'c').replace(/š/g, 's').replace(/ž/g, 'z').replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'konstrukcija';
    res.setHeader('Content-Type', 'application/dxf; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="razrez-${slug}-R${Number(c.rev)}.dxf"`);
    res.send(dxf.dxf);
  } catch (e) {
    res.status(500).json({ error: 'DXF ni bil izdelan: ' + e.message });
  }
});

// ── v3.50 (F4): AI gateway — proračun, merjenje porabe, meja -----------------
// Pravilo: noben »pameten« klic ne gre mimo gatewaya, tudi ko ponudnik še ni
// priključen. Meja se preveri PRED klicem; zavrnjen poskus se zabeleži kot
// `blocked` in ne porabi opravila. Cene so privzeto 0 €/1k žetonov — zunanjega
// ponudnika ni, dokler uporabnik ne odobri modela in obsega (F3b). Zato je v
// odgovorih tudi `external: false`, da vmesnik ne more lagati o porabi.
const aiGateway = require('./cad/ai/gateway');

const canAi = (req, res) => (can(req.user.role, 'drawings', 'read')
  ? true
  : (res.status(403).json({ error: 'Za to vlogo ni dovoljenja.' }), false));

app.get('/api/ai/budget', auth, async (req, res) => {
  if (!canAi(req, res)) return;
  try {
    const period = String(req.query.period || aiGateway.period());
    const budget = await aiGateway.getBudget(dbq, period);
    const u = await aiGateway.usage(dbq, period);
    res.json({
      ok: true,
      budget,
      usage: { tasks: u.tasks, blocked: u.blocked, in_tokens: u.in_tokens, out_tokens: u.out_tokens, cost_eur: u.cost_eur },
      recent: u.recent.map((x) => ({ id: Number(x.id), task: x.task, provider: x.provider, status: x.status,
        in_tokens: Number(x.in_tokens), out_tokens: Number(x.out_tokens), cost_eur: Number(x.cost_eur),
        note: x.note, created_by: x.created_by, created_at: x.created_at })),
      by_task: u.by_task,
      limits: {
        spent_eur: u.cost_eur, tasks: u.tasks,
        remaining_eur: Math.max(0, Math.round((budget.limit_eur - u.cost_eur) * 100) / 100),
        remaining_tasks: Math.max(0, budget.limit_tasks - u.tasks),
      },
      provider: aiGateway.providerStatus(),
      tasks: Object.entries(aiGateway.TASKS).map(([k, v]) => ({ task: k, label: v.label })),
      defaults: aiGateway.DEFAULTS,
    });
  } catch (e) {
    res.status(500).json({ error: 'Proračuna ni bilo mogoče prebrati: ' + e.message });
  }
});

// piše lahko le administrator: meja porabe je denar
app.put('/api/ai/budget', auth, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Mejo proračuna spreminja le administrator.' });
  try {
    const period = String(req.body.period || aiGateway.period());
    const r = await aiGateway.setBudget(dbq, period, req.body.values || req.body, req.user);
    if (!r.ok) return res.status(400).json({ errors: r.errors, error: r.errors.join(' · ') });
    await logActivity(req.user, `spremenjena meja AI proračuna za ${period}: ${r.budget.limit_tasks} opravil, ${r.budget.limit_eur.toFixed(2)} €`);
    res.json({ ok: true, budget: r.budget });
  } catch (e) {
    res.status(500).json({ error: 'Meje ni bilo mogoče shraniti: ' + e.message });
  }
});

// Kaj točno bi šlo k ponudniku — za pregled v vmesniku. Vrne le sestavljeno
// navodilo (brez imena stranke), da lahko človek vidi, preden karkoli pošlje.
app.get('/api/ai/prompt', auth, async (req, res) => {
  if (!canAi(req, res)) return;
  try {
    const id = Number(req.query.construction_id || 0);
    const con = await dbq.get('SELECT c.*, d.title AS drawing_title FROM constructions c LEFT JOIN drawings d ON d.id=c.drawing_id WHERE c.id=?', id);
    if (!con || !con.drawing_id) return res.status(404).json({ error: 'Te konstrukcije ni.' });
    const drawing = await dbq.get('SELECT * FROM drawings WHERE id=?', con.drawing_id);
    const aiPrompt = require('./cad/ai/prompt');
    const request = String(req.query.request || 'naredi ograjo višjo na 130 cm');
    const built = aiPrompt.buildMessages(drawing, request);
    res.json({
      ok: true,
      brief: aiPrompt.drawingBrief(drawing),
      request,
      messages: built.messages,
      provider: aiGateway.providerStatus(),
      note: 'To je celotno besedilo, ki bi šlo k ponudniku. Imena stranke v njem ni.',
    });
  } catch (e) {
    res.status(500).json({ error: 'Navodila ni bilo mogoče sestaviti: ' + e.message });
  }
});

app.get('/api/ai/usage', auth, async (req, res) => {
  if (!canAi(req, res)) return;
  try {
    const period = String(req.query.period || aiGateway.period());
    const u = await aiGateway.usage(dbq, period);
    const budget = await aiGateway.getBudget(dbq, period);
    res.json({ ok: true, period, budget, ...u });
  } catch (e) {
    res.status(500).json({ error: 'Porabe ni bilo mogoče prebrati: ' + e.message });
  }
});

// Preverjanje ključa: en majhen klic skozi gateway — edini način, da se preveri,
// ali ključ dela. Zato gre skozi proračun in je zabeležen kot vsako drugo
// opravilo. Ko zunanji ponudnik ni pripravljen, se NE kliče nič: odgovor pove,
// kaj manjka (in to je tudi odgovor na »zakaj gumb ne dela«).
app.post('/api/ai/probe', auth, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Preverjanje ključa je dostopno le administratorju.' });
  try {
    const st = aiGateway.providerStatus();
    if (!st.external) {
      return res.status(400).json({
        ok: false, code: 'ai_not_configured',
        error: 'Zunanji model ni pripravljen — nič ni bilo poslano. ' + (st.reason || ''),
        provider: st,
      });
    }
    const r = await aiGateway.run(dbq, { task: 'ping', input: { text: 'preverjanje ključa' }, user: req.user });
    if (!r.ok) return res.status(r.http || 502).json({ ok: false, code: r.code, error: r.message, provider: st, budget: r.budget });
    await logActivity(req.user, `preverjen ključ zunanjega modela (${st.model}): ${r.usage.in_tokens}+${r.usage.out_tokens} žetonov, ${r.usage.cost_eur} €`);
    res.json({
      ok: true, provider: st, run_id: r.run_id, usage: r.usage, budget: r.budget,
      message: `Ključ deluje — ${st.model} je odgovoril (${r.usage.in_tokens}+${r.usage.out_tokens} žetonov, ${r.usage.cost_eur} €).`,
    });
  } catch (e) {
    res.status(500).json({ error: 'Preverjanja ni bilo mogoče izvesti: ' + e.message });
  }
});

// eno opravilo skozi gateway; za cad.edit se predlogu PRIPNE OBVEZNI predogled,
// uporabo pa vseeno potrdi človek prek /api/cad/:id/apply
app.post('/api/ai/run', auth, async (req, res) => {
  if (!canAi(req, res)) return;
  try {
    const task = String(req.body.task || '');
    const input = req.body.input || {};
    if (task === 'cad.edit') {
      const conSel = 'SELECT c.*, d.title AS drawing_title FROM constructions c LEFT JOIN drawings d ON d.id=c.drawing_id WHERE ';
      const con = input.construction_id
        ? await dbq.get(conSel + 'c.id=?', Number(input.construction_id))
        : await dbq.get(conSel + 'c.drawing_id=?', Number(input.drawing_id));
      if (!con) return res.status(404).json({ error: 'Te konstrukcije ni.' });
      const drawing = con.drawing_id ? await dbq.get('SELECT * FROM drawings WHERE id=?', con.drawing_id) : null;
      if (!drawing) return res.status(404).json({ error: 'Konstrukcija nima risbe.' });
      input.drawing_title = con.drawing_title || con.title || '';
      // model dobi samo povzetek načrta (cad/ai/prompt.js), ne cele vrstice iz baze
      input.drawing = drawing;
      const r = await aiGateway.run(dbq, { task, input, user: req.user });
      if (!r.ok) return res.status(r.http || 502).json({ ok: false, code: r.code, error: r.message, budget: r.budget });
      const sug = r.output || {};
      let preview = null;
      if (sug.tool && sug.args) {
        preview = cadTools.preview(drawing, sug.tool, sug.args, await profileMap());
      }
      await logActivity(req.user, `AI predlog za »${con.drawing_title || con.title}« (${r.usage.in_tokens}+${r.usage.out_tokens} žetonov)`);
      return res.json({
        ok: true, run_id: r.run_id, task, suggestion: sug,
        preview: preview ? { ...preview, base_rev: Number(drawing.rev) || 1 } : null,
        usage: r.usage, budget: r.budget,
        note: 'Predlog ni sprememba. Potrditev gre prek /api/cad/:id/apply z base_rev iz predogleda.',
      });
    }
    const r = await aiGateway.run(dbq, { task, input, user: req.user });
    if (!r.ok) return res.status(r.http || 502).json({ ok: false, code: r.code, error: r.message, budget: r.budget });
    res.json({ ok: true, run_id: r.run_id, task, output: r.output, usage: r.usage, budget: r.budget });
  } catch (e) {
    res.status(500).json({ error: 'Opravila ni bilo mogoče izvesti: ' + e.message });
  }
});

app.post('/api/cad/:id/rebuild', auth, async (req, res) => {
  if (req.user.role !== 'admin' && req.user.role !== 'prodaja') {
    return res.status(403).json({ error: 'Za to vlogo ni dovoljenja.' });
  }
  try {
    const c = await dbq.get('SELECT * FROM constructions WHERE id=?', Number(req.params.id));
    if (!c || !c.drawing_id) return res.status(404).json({ error: 'Te konstrukcije ni.' });
    // ista pot kot pri orodjih — ena izgradnja modela, ne dve
    const built = await cadBuildModel(c);
    await logActivity(req.user, `ponovno zgradi model konstrukcije »${c.title}« (${built.parts.length} elementov)`);
    res.json({ ok: true, rev: built.construction.rev, hash: built.construction.hash, parts: built.parts.length });
  } catch (e) {
    res.status(500).json({ error: 'Modela ni bilo mogoče znova zgraditi: ' + e.message });
  }
});

for (const [key, cfg] of Object.entries(RESOURCES)) {
  const base = `/api/${key}`;

  app.get(base, auth, guard(key, 'read'), async (req, res) => {
    let rows;
    if (cfg.join) {
      rows = await dbq.all(`${cfg.join} ORDER BY id DESC`);
    } else {
      rows = await dbq.all(`SELECT * FROM ${cfg.table} ORDER BY id DESC`);
    }
    if (cfg.after) rows = await cfg.after(rows);
    rows = await scopeRows(key, rows, req);
    res.json(withComputed(cfg.table, rows, { sig: false }));
  });

  app.get(`${base}/:id`, auth, guard(key, 'read'), async (req, res) => {
    const row = await dbq.get(`SELECT * FROM ${cfg.table} WHERE id=?`, req.params.id);
    if (!row) return res.status(404).json({ error: 'Zapis ni najden.' });
    // Enaka omejitev in odstranjevanje občutljivih polj kot na seznamu:
    // neposredni URL z ID-jem ne sme zaobiti pravic monterja.
    const visible = await scopeRows(key, [row], req);
    if (!visible.length) return res.status(404).json({ error: 'Zapis ni najden.' });
    res.json(withComputed(cfg.table, visible, { sig: true })[0]);
  });

  app.post(base, auth, guard(key, 'create'), async (req, res) => {
    const body = { ...(req.body || {}) };
    if (typeof cfg.beforeCreate === 'function') Object.assign(body, await cfg.beforeCreate(req, body));
    const fieldError = await validateFieldWrite(req, key, body);
    if (fieldError) return res.status(403).json({ error: fieldError });
    for (const f of cfg.required) {
      if (!body[f] || String(body[f]).trim() === '') {
        const labels = { title: 'Naziv', name: 'Ime', number: 'Številka', date: 'Datum' };
        return res.status(400).json({ error: `Polje »${labels[f] || f}« je obvezno.` });
      }
    }
    // čas nastanka/urejanja nastavi strežnik, če ga obrazec ne pošlje
    const stamp = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
    if (cfg.fields.includes('created_at') && !body.created_at) body.created_at = stamp();
    if (cfg.fields.includes('updated_at') && !body.updated_at) body.updated_at = body.created_at || stamp();
    if (key === 'quotes') {
      const fail = (status, message) => Object.assign(new Error(message), { status });
      try {
        const row = await db.transactionSteps(function* () {
          yield* lockQuoteOperations();
          const vals = cfg.fields.map(f => normalize(f, body[f]));
          const projectId = normalize('project_id', body.project_id);
          if (projectId && !(yield { sql: 'SELECT id FROM projects WHERE id=?', args: [projectId] })) throw fail(409, 'Povezan projekt ne obstaja več.');
          const info = yield { sql: `INSERT INTO quotes (${cfg.fields.join(',')},group_no,rev) VALUES (${cfg.fields.map(() => '?').join(',')},?,?)`, args: [...vals, body.number, 'A'], method: 'run' };
          const created = yield { sql: 'SELECT * FROM quotes WHERE id=?', args: [info.lastInsertRowid] };
          yield { sql: 'INSERT INTO activity (user_name,text) VALUES (?,?)', args: [req.user.name || '', `doda ponudbo »${created.number}«`], method: 'run' };
          return created;
        });
        return res.status(201).json(withComputed('quotes', [row])[0]);
      } catch (err) { if (err.status) return res.status(err.status).json({ error: err.message }); throw err; }
    }
    const vals = cfg.fields.map((f) => normalize(f, body[f]));
    const info = await dbq.run(`INSERT INTO ${cfg.table} (${cfg.fields.join(',')}) VALUES (${cfg.fields.map(() => '?').join(',')})`, ...vals);
    // nova ponudba je vedno svoja skupina z različico A
    if (cfg.table === 'quotes') {
      await dbq.run("UPDATE quotes SET group_no=?, rev=COALESCE(NULLIF(rev,''),'A') WHERE id=? AND (group_no IS NULL OR group_no='')", body.number, info.lastInsertRowid);
    }
    let row = await dbq.get(`SELECT * FROM ${cfg.table} WHERE id=?`, info.lastInsertRowid);
    // v3.14: načrt, ki nastane že kot »izdan«, dobi datum izdaje (žig veljavnosti na papirju)
    if (cfg.table === 'drawings' && String(row.status) === 'izdan' && !row.issued_at) {
      await dbq.run('UPDATE drawings SET issued_at=? WHERE id=?', new Date().toISOString().slice(0, 10), row.id);
      row = await dbq.get('SELECT * FROM drawings WHERE id=?', row.id);
    }
    if (cfg.table === 'field_messages') {
      const kinds = { manjka: 'manjka material', dodatno: 'dodatno delo', ovira: 'ovira na terenu', stranka: 'stranka', opomba: 'opomba' };
      await logActivity(req.user, `sporoči s terena (${kinds[row.kind] || row.kind}): ${String(row.message || '').slice(0, 70)}`);
    } else {
      await logActivity(req.user, `doda ${cfg.label} »${row.title || row.name || row.number || ''}«`);
    }
    res.status(201).json(withComputed(cfg.table, [row])[0]);
  });

  // monter ureja in briše le svoje zajeme (tuje vidi, če mu jih pisarna dodeli)
  const ownOnly = async (req, res, next) => {
    if (!isMonter(req) || (!OWN_TABLES.includes(key) && key !== 'field_reports')) return next();
    const col = key === 'field_reports' ? 'crew' : 'created_by';
    const row = await dbq.get(`SELECT ${col} FROM ${cfg.table} WHERE id=?`, req.params.id);
    if (!row) return res.status(404).json({ error: 'Zapis ni najden.' });
    const owner = String(row[col] || ''), me = String(req.user.name || '').trim().toLowerCase();
    const allowed = !!me && (key === 'field_reports' ? owner.toLowerCase().includes(me) : owner.toLowerCase() === me);
    if (!allowed) return res.status(404).json({ error: 'Zapis ni najden.' });
    req.fieldOwner = { col, value: owner };
    next();
  };

  app.put(`${base}/:id`, auth, guard(key, 'update'), ownOnly, async (req, res) => {
    const body = req.body || {};
    if (key === 'quotes') {
      const fail = (status, message) => Object.assign(new Error(message), { status });
      try {
        const row = await db.transactionSteps(function* () {
          yield* lockQuoteOperations();
          const existing = yield { sql: 'SELECT * FROM quotes WHERE id=?', args: [req.params.id] };
          if (!existing) throw fail(404, 'Zapis ni najden.');
          if (existing.accepted_at) throw fail(409, 'Spletno potrjene ponudbe ni mogoče urejati.');
          const vals = cfg.fields.map(f => normalize(f, body[f] !== undefined ? body[f] : existing[f]));
          const projectId = vals[cfg.fields.indexOf('project_id')];
          if (projectId && !(yield { sql: 'SELECT id FROM projects WHERE id=?', args: [projectId] })) throw fail(409, 'Povezan projekt ne obstaja več.');
          yield { sql: `UPDATE quotes SET ${cfg.fields.map(f => `${f}=?`).join(',')} WHERE id=?`, args: [...vals, req.params.id], method: 'run' };
          const fresh = yield { sql: 'SELECT * FROM quotes WHERE id=?', args: [req.params.id] };
          yield { sql: 'INSERT INTO activity (user_name,text) VALUES (?,?)', args: [req.user.name || '', `uredi ponudbo »${fresh.number}«`], method: 'run' };
          return fresh;
        });
        return res.json(withComputed('quotes', [row])[0]);
      } catch (err) { if (err.status) return res.status(err.status).json({ error: err.message }); throw err; }
    }
    const existing = await dbq.get(`SELECT * FROM ${cfg.table} WHERE id=?`, req.params.id);
    if (!existing) return res.status(404).json({ error: 'Zapis ni najden.' });
    const fieldError = await validateFieldWrite(req, key, body, existing);
    if (fieldError) return res.status(403).json({ error: fieldError });
    if (key === 'quotes' && existing.accepted_at) return res.status(409).json({ error: 'Spletno potrjene ponudbe ni mogoče urejati.' });
    if (key === 'materials' && Object.prototype.hasOwnProperty.call(body, 'stock')) {
      return res.status(409).json({ error: 'Zalogo spreminjajte z namenskim popravkom, ne z urejanjem materiala.' });
    }
    if (key === 'material_returns' && (existing.status !== 'za_knjizenje' || (body.status !== undefined && body.status !== 'za_knjizenje') || body.booked_at || body.booked_by)) {
      return res.status(409).json({ error: 'Vračilo knjižite z namenskim gumbom; knjiženega zapisa ni mogoče urejati.' });
    }

    // ── v3.14: izdan načrt je zaklenjen (Sklop 3)
    if (cfg.table === 'drawings') {
      const LOCKED = ['izdan', 'izdelava', 'zakljucen'];
      const dimKeys = ['system', 'length_cm', 'height_cm', 'post_spacing', 'post_size', 'board_w',
        'board_gap', 'board_dir', 'segments'];
      const pick = (k) => String(body[k] !== undefined ? body[k] : (existing[k] === null ? '' : existing[k]));
      const changed = dimKeys.filter((k) => pick(k) !== String(existing[k] === null ? '' : existing[k]));
      const revUp = Number(body.rev || 0) > Number(existing.rev || 1);
      if (LOCKED.includes(String(existing.status)) && changed.length && !revUp) {
        return res.status(409).json({
          locked: true,
          rev: Number(existing.rev) || 1,
          error: `Načrt R${Number(existing.rev) || 1} je izdan in zaklenjen — sprememba mer je mogoča le z novo revizijo (R${(Number(existing.rev) || 1) + 1}) in razlogom.`,
        });
      }
      if (revUp && !String(body.rev_note || '').trim()) {
        return res.status(400).json({ error: 'Nova revizija potrebuje razlog — vpišite ga v »Opomba k reviziji«.' });
      }
      // v3.39: potrditev »pripravljeno za izdelavo« velja le za izdano geometrijo —
      // vsaka sprememba mere, sistema ali nova revizija jo razveljavi (nov kontrolni seznam).
      if (changed.length || revUp) {
        // potrditev in posnetek veljata le za izdano geometrijo
        await dbq.run("UPDATE drawings SET ready='', snapshot='' WHERE id=?", existing.id);
      }
      // nova revizija pomeni, da prejšnja izdaja ne velja več
      if (revUp) body.issued_at = '';
      // datum izdaje zapiše strežnik ob prehodu v »izdan«
      if (String(body.status || existing.status) === 'izdan' && !existing.issued_at && !revUp) {
        body.issued_at = new Date().toISOString().slice(0, 10);
      }
    }

    if (typeof cfg.beforeUpdate === 'function') Object.assign(body, await cfg.beforeUpdate(req, body, existing));
    // Podatki materiala ne smejo prepisati sočasno spremenjene zaloge.
    const updateFields = key === 'materials' ? cfg.fields.filter(f => f !== 'stock') : cfg.fields;
    const sets = updateFields.map((f) => `${f}=?`).join(',');
    const vals = updateFields.map((f) => normalize(f, body[f] !== undefined ? body[f] : existing[f]));
    const touch = cfg.table === 'drawings' ? `, updated_at=?` : '';
    const pendingOnly = key === 'material_returns' ? " AND status='za_knjizenje'" : key === 'quotes' ? " AND (accepted_at IS NULL OR accepted_at='')" : '';
    const ownClause = req.fieldOwner ? ` AND ${req.fieldOwner.col}=?` : '';
    const result = await dbq.run(`UPDATE ${cfg.table} SET ${sets}${touch} WHERE id=?${pendingOnly}${ownClause}`, ...vals, ...(touch ? [new Date().toISOString().slice(0, 19).replace('T', ' ')] : []), req.params.id, ...(req.fieldOwner ? [req.fieldOwner.value] : []));
    if (req.fieldOwner && !result.changes) return res.status(409).json({ error: 'Zapis se je medtem spremenil. Osvežite stran.' });
    if (pendingOnly && !result.changes) return res.status(409).json({ error: key === 'quotes' ? 'Ponudba je medtem že potrjena ali odstranjena.' : 'Vračilo je medtem že knjiženo.' });
    const row = await dbq.get(`SELECT * FROM ${cfg.table} WHERE id=?`, req.params.id);
    await logActivity(req.user, `uredi ${cfg.label} »${row.title || row.name || row.number || ''}«`);
    res.json(withComputed(cfg.table, [row])[0]);
  });

  app.delete(`${base}/:id`, auth, guard(key, 'delete'), ownOnly, async (req, res) => {
    if (key === 'quotes') {
      const fail = (status, message) => Object.assign(new Error(message), { status });
      try {
        await db.transactionSteps(function* () {
          yield* lockQuoteOperations();
          const row = yield { sql: 'SELECT * FROM quotes WHERE id=?', args: [req.params.id] };
          if (!row) throw fail(404, 'Zapis ni najden.');
          const group = yield { sql: 'SELECT * FROM quotes WHERE group_no=? OR id=?', args: [row.group_no || row.number, row.id], method: 'all' };
          if (group.some(r => r.accepted_at)) throw fail(409, 'Ponudbe v skupini s spletno potrditvijo ni mogoče izbrisati.');
          const children = yield { sql: 'SELECT id FROM quotes WHERE parent_id=? LIMIT 1', args: [row.id] };
          if (children) throw fail(409, 'Ponudbe ni mogoče izbrisati, ker je osnova za druge različice.');
          yield { sql: 'DELETE FROM quotes WHERE id=?', args: [row.id], method: 'run' };
          yield { sql: 'INSERT INTO activity (user_name,text) VALUES (?,?)', args: [req.user.name || '', `izbriše ponudbo »${row.number}«`], method: 'run' };
        });
        return res.json({ ok: true });
      } catch (err) { if (err.status) return res.status(err.status).json({ error: err.message }); throw err; }
    }
    if (key === 'projects') {
      const fail = (status, message) => Object.assign(new Error(message), { status });
      try {
        await db.transactionSteps(function* () {
          yield* lockQuoteOperations();
          yield { sql: 'UPDATE projects SET id=id WHERE id=?', args: [req.params.id], method: 'run' };
          const project = yield { sql: 'SELECT * FROM projects WHERE id=?', args: [req.params.id] };
          if (!project) throw fail(404, 'Zapis ni najden.');
          // Namesto kaskadnega izbrisa ali izgube povezav v različnih bazah
          // blokiramo izbris projekta, ki že vsebuje poslovne zapise.
          const refs = [
            ['quotes','ponudbe'], ['invoices','računi'], ['schedule','termini'], ['measurements','izmere'],
            ['sketches','skice'], ['drawings','načrti'], ['field_reports','poročila'], ['field_messages','sporočila'],
            ['time_entries','evidence časa'], ['project_costs','stroški'], ['purchase_orders','naročilnice'],
            ['material_returns','vračila'], ['warranty_claims','garancijske prijave'], ['notifications','obvestila'],
          ];
          const counts = yield { sql: refs.map(([table]) => `SELECT ? AS label, COUNT(*) AS c FROM ${table} WHERE project_id=?`).join(' UNION ALL '), args: refs.flatMap(([, label]) => [label, req.params.id]), method: 'all' };
          const found = counts.filter(row => Number(row.c)).map(row => row.label);
          if (found.length) throw fail(409, `Projekta ni mogoče izbrisati, ker so nanj vezani zapisi: ${found.join(', ')}. Obrnite se na skrbnika; zapisi se ne izbrišejo samodejno.`);
          yield { sql: 'DELETE FROM projects WHERE id=?', args: [req.params.id], method: 'run' };
          yield { sql: 'INSERT INTO activity (user_name,text) VALUES (?,?)', args: [req.user.name || '', `izbriše projekt »${project.title || ''}«`], method: 'run' };
        });
        return res.json({ ok: true });
      } catch (err) { if (err.status) return res.status(err.status).json({ error: err.message }); throw err; }
    }
    const row = await dbq.get(`SELECT * FROM ${cfg.table} WHERE id=?`, req.params.id);
    if (!row) return res.status(404).json({ error: 'Zapis ni najden.' });
    const deleted = await dbq.run(`DELETE FROM ${cfg.table} WHERE id=?${key === 'quotes' ? " AND (accepted_at IS NULL OR accepted_at='')" : ''}${req.fieldOwner ? ` AND ${req.fieldOwner.col}=?` : ''}`, req.params.id, ...(req.fieldOwner ? [req.fieldOwner.value] : []));
    if (req.fieldOwner && !deleted.changes) return res.status(409).json({ error: 'Zapis se je medtem spremenil. Osvežite stran.' });
    if (key === 'quotes' && !deleted.changes) return res.status(409).json({ error: 'Spletno potrjene ponudbe ni mogoče izbrisati.' });
    await logActivity(req.user, `izbriše ${cfg.label} »${row.title || row.name || row.number || ''}«`);
    res.json({ ok: true });
  });
}

// Knjiženje vračila je ena transakcija in je varno pri ponovnem kliku.
app.post('/api/material_returns/:id/book', auth, guard('material_returns', 'update'), async (req, res) => {
  const fail = (status, message) => Object.assign(new Error(message), { status });
  try {
    const row = await db.transactionSteps(function* () {
      // Pogojni UPDATE hkrati serializira sočasne zahteve na PostgreSQL.
      const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
      const changed = yield { sql: "UPDATE material_returns SET status='knjizeno', booked_at=?, booked_by=? WHERE id=? AND status='za_knjizenje'", args: [stamp, req.user.name || '', req.params.id], method: 'run' };
      if (!changed.changes) {
        const existing = yield { sql: 'SELECT * FROM material_returns WHERE id=?', args: [req.params.id] };
        if (!existing) throw fail(404, 'Vračilo ni najdeno.');
        throw fail(409, 'Vračilo je že knjiženo ali ni pripravljeno za knjiženje.');
      }
      const entry = yield { sql: 'SELECT * FROM material_returns WHERE id=?', args: [req.params.id] };
      const qty = Number(entry.qty);
      if (!Number.isFinite(qty) || qty <= 0) throw fail(400, 'Vračilo mora imeti pozitivno količino.');
      if (entry.material_id) {
        const stock = yield { sql: 'UPDATE materials SET stock=stock+? WHERE id=?', args: [qty, entry.material_id], method: 'run' };
        if (!stock.changes) throw fail(409, 'Povezanega materiala ni več v skladišču. Vračilo ni bilo knjiženo.');
      }
      yield { sql: 'INSERT INTO activity (user_name, text) VALUES (?,?)', args: [req.user.name || '', `knjiži vračilo »${entry.name || ''}« (${qty} ${entry.unit || ''})`], method: 'run' };
      return entry;
    });
    res.json(row);
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    throw err;
  }
});

// Skupni vrstni red zaklepanja za potrditev, urejanje/ustvarjanje ponudbe in brisanje projekta.
function* lockQuoteOperations() {
  yield { sql: 'INSERT INTO quote_accept_lock (id) VALUES (?) ON CONFLICT (id) DO NOTHING', args: [1], method: 'run' };
  yield { sql: 'UPDATE quote_accept_lock SET id=id WHERE id=?', args: [1], method: 'run' };
}

// ── spletna potrditev ponudbe (v2.1) ────────────────────────────────────────
// Stranka dobi javni link/QR, potrdi s podpisom ali imenom, sistem zabeleži
// ime, datum, uro in IP naslov — dokaz soglasja za vsako reklamacijo.
const quoteByToken = async (token) =>
  token ? await dbq.get('SELECT * FROM quotes WHERE accept_token = ?', String(token)) : null;

// Pogojni zapis prepreči, da vzporedno ustvarjanje razveljavi že izdano povezavo.
async function ensureQuoteToken(id) {
  const candidate = crypto.randomBytes(12).toString('hex');
  await dbq.run("UPDATE quotes SET accept_token=? WHERE id=? AND (accept_token IS NULL OR accept_token='')", candidate, id);
  const row = await dbq.get('SELECT accept_token FROM quotes WHERE id=?', id);
  return row && row.accept_token;
}

// Skupina mora tvoriti eno povezano drevo različnih različic istega posla.
function validQuoteGroup(rows, quote) {
  if (!rows.length || rows.some(r => String(r.client_id || '') !== String(quote.client_id || '') || String(r.project_id || '') !== String(quote.project_id || ''))) return false;
  const byId = new Map(rows.map(r => [Number(r.id), r]));
  if (byId.size !== rows.length || rows.filter(r => !r.parent_id).length !== 1) return false;
  for (const row of rows) {
    let cur = row; const seen = new Set();
    while (cur.parent_id) {
      if (seen.has(Number(cur.id))) return false;
      seen.add(Number(cur.id)); cur = byId.get(Number(cur.parent_id));
      if (!cur) return false;
    }
  }
  return true;
}

// Kanonična vsebina izbrane različice: enaka funkcija za prikaz in shranjevanje.
function quoteTerms(quote, project, client, drawing) {
  const items = JSON.parse(quote.items || '[]');
  return {
    number: quote.number,
    group_no: quote.group_no || quote.number,
    model: drawing ? { system: drawing.system, length_cm: drawing.length_cm, height_cm: drawing.height_cm,
      post_spacing: drawing.post_spacing, post_size: drawing.post_size, board_w: drawing.board_w,
      board_gap: drawing.board_gap, board_dir: drawing.board_dir, title: drawing.title, rev: drawing.rev || 1 } : null,
    rev: quote.rev || 'A', variant: quote.variant || '',
    items: items.map(i => ({ desc: i.desc, qty: i.qty, unit: i.unit, price: i.price, section: i.section ? true : undefined })),
    total: quoteTotal(items), notes: quote.notes || '', valid_until: quote.valid_until || '',
    disclaimer: 'Cene so v EUR. DDV se obračuna po veljavni zakonodaji. V ceni montaže je zajeta izvedba po priloženi risbi; morebitna odstopanja na terenu se obračunajo po dogovoru.',
    client: client ? { name: client.name, city: client.city, address: client.address, tax_no: client.tax_no } : null,
    project: project ? { title: project.title, address: project.address, kind: project.kind } : null,
    company: { name: 'Roksal d.o.o.', line: 'WPC WoodCore · terase, ograje, fasade, pregradne stene, napušči',
      address: 'Ljubljanska cesta 24, 4000 Kranj', contact: '04 201 55 20 · info@roksal.si', tax_no: 'SI11223344' },
  };
}
function quoteTermsHash(terms) { return crypto.createHash('sha256').update(JSON.stringify(terms)).digest('hex'); }

async function publicQuotePayload(quote) {
  const project = quote.project_id ? await dbq.get('SELECT * FROM projects WHERE id=?', quote.project_id) : null;
  const clientId = quote.client_id || (project && project.client_id);
  const client = clientId ? await dbq.get('SELECT * FROM clients WHERE id=?', clientId) : null;
  const siblings = await dbq.all('SELECT * FROM quotes WHERE group_no = ? OR id=? ORDER BY rev', quote.group_no || quote.number, quote.id);
  if (!validQuoteGroup(siblings, quote)) return null;
  const group = await Promise.all(siblings.map(async (row) => ({
    rev: row.rev || 'A', variant: row.variant || '', number: row.number,
    total: quoteTotal(JSON.parse(row.items || '[]')), token: await ensureQuoteToken(row.id),
    status: row.status, accepted: !!row.accepted_at, accepted_at: row.accepted_at || '', is_current: row.id === quote.id,
  })));
  let drawing = quote.drawing_id ? await dbq.get('SELECT * FROM drawings WHERE id=?', quote.drawing_id) : null;
  if (!drawing && quote.project_id) drawing = await dbq.get('SELECT * FROM drawings WHERE project_id=? ORDER BY id DESC LIMIT 1', quote.project_id);
  const stored = quote.accepted_at ? await dbq.get('SELECT * FROM quote_acceptance_snapshots WHERE quote_id=?', quote.id) : null;
  const terms = stored ? JSON.parse(stored.terms_json) : quoteTerms(quote, project, client, drawing);
  if (stored && quoteTermsHash(terms) !== stored.terms_hash) throw new Error('Posnetek ponudbe ni skladen s shranjenim kontrolnim zapisom.');
  return {
    ...terms, terms_hash: stored ? stored.terms_hash : quoteTermsHash(terms), snapshot_recorded: !!stored,
    status: quote.status, group, accepted: !!quote.accepted_at, accepted_at: quote.accepted_at || '',
    accepted_by: quote.accepted_by || '', has_sig: !!quote.accepted_sig, signature: quote.accepted_sig || '',
    // v3.38: potrditev s kodo, poslano na e-pošto kupca
    code_required: !!Number(quote.code_required || 0),
    code_sent: !!quote.code_sent_at,
    code_sent_at: quote.code_sent_at || '',
    code_expires_at: quote.code_expires_at || '',
    verified_by: quote.verified_by || '',
    // naslov kupca v javnem odgovoru zamaskiramo — dovolj je namig, kam je koda šla
    code_sent_to: quote.code_sent_to ? maskEmail(quote.code_sent_to) : '',
  };
}

// ustvari (ali vrne obstoječi) token za ponudbo — samo prijavljeni
app.post('/api/quotes/:id/share', auth, guard('quotes', 'write'), async (req, res) => {
  const q = await dbq.get('SELECT * FROM quotes WHERE id=?', req.params.id);
  if (!q) return res.status(404).json({ error: 'Ponudba ni najdena.' });
  const token = await ensureQuoteToken(q.id);
  if (!token) return res.status(404).json({ error: 'Ponudba ni najdena.' });
  if (!q.accept_token) await logActivity(req.user, `ustvari spletno potrditev za ponudbo ${q.number}`);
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

// ── v3.14: tehnična mapa — javna povezava na delavniško risbo (QR na papirju) ─
// Vsaka risba dobi svoj žeton; natisnjen list nosi QR, ki na telefonu pokaže
// TRENUTNO revizijo. Če je risba medtem dobila R2, papir z R1 na telefonu
// izpiše »ne velja« — brez prijave in brez klica v pisarno.
const safeJson = (v, def) => {
  if (Array.isArray(v) || (v && typeof v === 'object')) return v;
  try { const out = JSON.parse(v || ''); return out === undefined ? def : out; } catch (e) { return def; }
};

const drawingByToken = async (token) =>
  token ? await dbq.get('SELECT * FROM drawings WHERE public_token = ?', String(token)) : null;

// ── v3.28: »shrani in nadaljuj« — koda za delo, prekinjeno na terenu ────────
// Monter shrani izmero in dobi kodo (npr. K7M-4Q2); pisarna ali drug telefon
// isto kodo vpiše in nadaljuje. Koda je naključna, brez I/O/0/1 (da se ne bere
// narobe na papirju), shranjuje se s pomišljajem.
const RESUME_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const resumeNorm = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const resumeKey = (v) => { const n = resumeNorm(v); return n.length === 6 ? `${n.slice(0, 3)}-${n.slice(3)}` : ''; };
const resumeNew = () => {
  let s = '';
  for (let i = 0; i < 6; i++) s += RESUME_ABC[crypto.randomInt(RESUME_ABC.length)];
  return `${s.slice(0, 3)}-${s.slice(3)}`;
};
const resumeStamp = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const resumeOut = (r) => ({
  code: r.code, title: r.title, system: r.system, payload: r.payload,
  user_name: r.user_name, created_at: r.created_at, updated_at: r.updated_at, used_at: r.used_at,
});
const RESUME_ROLES = ['admin', 'prodaja', 'monter'];

app.post('/api/monter/resume', auth, async (req, res) => {
  if (!RESUME_ROLES.includes(req.user.role)) return res.status(403).json({ error: 'Za to vlogo ni dovoljenja.' });
  const b = req.body || {};
  const payload = typeof b.payload === 'string' ? b.payload : JSON.stringify(b.payload || {});
  if (!payload || payload === '{}' || payload === 'null') return res.status(400).json({ error: 'Ni podatkov za shranjevanje.' });
  if (payload.length > 20000) return res.status(413).json({ error: 'Preveč podatkov za eno kodo (največ 20 kB).' });
  try { JSON.parse(payload); } catch (e) { return res.status(400).json({ error: 'Podatki niso v pravi obliki.' }); }
  const title = String(b.title || '').slice(0, 120);
  const system = String(b.system || '').slice(0, 30);
  const stamp = resumeStamp();
  const code = resumeKey(b.code);
  if (code) {
    const have = await dbq.get('SELECT * FROM monter_resume WHERE code=?', code);
    if (have) {
      await dbq.run('UPDATE monter_resume SET payload=?, title=?, system=?, updated_at=? WHERE id=?', payload, title || have.title, system || have.system, stamp, have.id);
      const row = await dbq.get('SELECT * FROM monter_resume WHERE id=?', have.id);
      return res.json(resumeOut(row));
    }
  }
  for (let i = 0; i < 10; i++) {
    const fresh = resumeNew();
    if (await dbq.get('SELECT id FROM monter_resume WHERE code=?', fresh)) continue;
    await dbq.run(
      'INSERT INTO monter_resume (code,title,system,payload,user_name,user_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)',
      fresh, title, system, payload, req.user.name || '', req.user.id || null, stamp, stamp);
    // beremo po kodi (enolična) — ne po lastInsertRowid, ker se ta med SQLite in Postgres razlikuje
    const row = await dbq.get('SELECT * FROM monter_resume WHERE code=?', fresh);
    await logActivity(req.user, `shrani izmero s kodo ${fresh}${title ? ' — ' + title : ''}`);
    return res.status(201).json(resumeOut(row));
  }
  res.status(500).json({ error: 'Kode ni bilo mogoče ustvariti — poskusi znova.' });
});

app.get('/api/monter/resume', auth, async (req, res) => {
  const rows = await dbq.all(
    'SELECT code,title,system,user_name,created_at,updated_at,used_at FROM monter_resume ORDER BY updated_at DESC, id DESC LIMIT 12');
  res.json(rows);
});

app.get('/api/monter/resume/:code', auth, async (req, res) => {
  const code = resumeKey(req.params.code);
  if (!code) return res.status(400).json({ error: 'Koda ima 6 znakov, na primer K7M-4Q2.' });
  const row = await dbq.get('SELECT * FROM monter_resume WHERE code=?', code);
  if (!row) return res.status(404).json({ error: 'Te kode ni v pisarni — preveri črke in poskusi znova.' });
  await dbq.run('UPDATE monter_resume SET used_at=? WHERE id=?', resumeStamp(), row.id);
  res.json(resumeOut(row));
});

app.post('/api/drawings/:id/share', auth, guard('drawings', 'write'), async (req, res) => {
  const d = await dbq.get('SELECT * FROM drawings WHERE id=?', req.params.id);
  if (!d) return res.status(404).json({ error: 'Načrt ni najden.' });
  let token = d.public_token;
  if (!token) {
    token = crypto.randomBytes(12).toString('hex');
    await dbq.run('UPDATE drawings SET public_token=? WHERE id=?', token, d.id);
    await logActivity(req.user, `ustvari javno povezavo na načrt »${d.title}« R${d.rev || 1}`);
  }
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0];
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
  res.json({ token, path: `/risba.html?t=${token}`, url: `${proto}://${host}/risba.html?t=${token}`, rev: Number(d.rev) || 1 });
});

app.get('/api/public/drawing/:token', async (req, res) => {
  const d = await drawingByToken(req.params.token);
  if (!d) return res.status(404).json({ error: 'Povezava ni veljavna.' });
  const mm = d.measurement_id ? await dbq.get('SELECT accuracy_pct, checked_at, length_basis, title FROM measurements WHERE id=?', Number(d.measurement_id)) : null;
  const proj = d.project_id ? await dbq.get('SELECT title, address, client_id FROM projects WHERE id=?', Number(d.project_id)) : null;
  const cli = proj && proj.client_id ? await dbq.get('SELECT name FROM clients WHERE id=?', Number(proj.client_id)) : null;
  const LOCKED = ['izdan', 'izdelava', 'zakljucen'];
  res.json({
    id: d.id,
    title: d.title,
    system: d.system,
    status: d.status,
    rev: Number(d.rev) || 1,
    rev_log: safeJson(d.rev_log, []),
    issued_at: d.issued_at || '',
    updated_at: d.updated_at || '',
    length_cm: Number(d.length_cm) || 0,
    height_cm: Number(d.height_cm) || 0,
    post_spacing: Number(d.post_spacing) || 0,
    post_size: Number(d.post_size) || 0,
    board_w: Number(d.board_w) || 0,
    board_gap: Number(d.board_gap) || 0,
    board_dir: d.board_dir || 'vzdolz',
    segments: safeJson(d.segments, []),
    notes: d.notes || '',
    project_title: proj ? proj.title : '',
    project_address: proj ? proj.address || '' : '',
    client_name: cli ? cli.name : '',
    measurement: mm ? { title: mm.title, accuracy_pct: Number(mm.accuracy_pct) || 0, checked_at: mm.checked_at || '', length_basis: mm.length_basis || '' } : null,
    valid: LOCKED.includes(String(d.status)) && !!d.issued_at,
  });
});

// ── v3.14: obvestilo o novi reviziji / izdaji (Sklop 3) ─────────────────────
// Isti kanal kot v3.11 (Obvestila) — brez novih mehanizmov: zapis je viden,
// pripisljiv in ponovno posljiv. Prejemnika sta delavnica in monter.
// v3.39: »pripravljeno za izdelavo« — kontrolni seznam pred razrezom.
// Odjemalec pošlje le izjeme (točke, ki jih ne more izpolniti) z razlogom; strežnik
// preveri, da ima vsaka izjema razlog, zabeleži kdo/kdaj in to zapiše v dejavnost.
// Iteracija 1: strežnik preveri kakovost mer povezne izmere, preden se načrt
// označi za pripravljen za razrez (mere C, ne zaprta veriga, neenake diagonale).
function measurementBlockers(mm) {
  if (!mm || !MQ) return [];
  let segments = [];
  try { segments = JSON.parse(mm.segments || '[]'); } catch (e) { segments = []; }
  let meta = {};
  try { meta = JSON.parse(mm.measure_meta || '{}'); } catch (e) { meta = {}; }
  const out = [];
  const real = segments.filter((s) => s && !s.ref && s.role !== 'check');
  const badC = real.filter((s) => {
    const cm = Number(s.cm) || 0;
    const src = MQ.inferSource(s, {});
    const tol = MQ.segTolMm(s, {}, cm);
    return cm > 0 && MQ.classOf(src, tol, cm) === 'C';
  });
  const exception = String(meta.exception || '').trim();
  if (badC.length && exception.length < 5) out.push('mere');
  if (meta.chain && meta.chain.n >= 2 && meta.chain.within === false) out.push('veriga');
  if (meta.diag && meta.diag.within === false) out.push('diagonali');
  return out;
}
const READY_KEYS = ['mere', 'pravila', 'kosi', 'narocilo', 'izmera', 'odseki', 'izdaja', 'veriga', 'diagonali'];
app.post('/api/drawings/:id/ready', auth, guard('drawings', 'write'), async (req, res) => {
  const d = await dbq.get('SELECT * FROM drawings WHERE id=?', req.params.id);
  if (!d) return res.status(404).json({ error: 'Načrt ni najden.' });
  const body = req.body || {};
  const input = body.skips && typeof body.skips === 'object' ? body.skips : {};
  const clean = {};
  for (const key of Object.keys(input)) {
    if (!READY_KEYS.includes(key)) return res.status(400).json({ error: `Neznana točka kontrolnega seznama: ${key}.` });
    const reason = String(input[key] == null ? '' : input[key]).trim();
    if (reason.length < 5) {
      return res.status(400).json({ error: 'Vsaka izjema potrebuje razlog (vsaj 5 znakov) — brez tega seznam ni verodostojen.' });
    }
    clean[key] = reason.slice(0, 200);
  }
  // v3.40: posnetek izračuna (model razreza, material, cene) ob potrditvi. Izvoz za
  // delavnico bere POSNETEK, ne živih podatkov — sicer bi delavnica po spremembi cene
  // dobila drugačno listo kot pisarna. Izračun nastane v brskalniku (strežnik ne pozna
  // modela rezov), zato strežnik preveri le obliko in velikost ter zabeleži kdo/kdaj.
  // Iteracija 1: mere zaupanja vredne, veriga zaprta, diagonale enake
  // (blokirajo razrez, dokler ni popravljeno ali podana utemeljena izjema)
  const mm = d.measurement_id ? await dbq.get('SELECT segments, measure_meta FROM measurements WHERE id=?', Number(d.measurement_id)) : null;
  const blockers = measurementBlockers(mm).filter((k) => !clean[k]);
  if (blockers.length) {
    return res.status(400).json({
      error: 'Pred potrditvijo za izdelavo manjkajo preverbe: ' + blockers.join(', ') + '. Popravi mere na terenu ali dodaj izjemo z razlogom (vsaj 5 znakov).',
      blockers,
    });
  }
  const snapIn = body.snapshot && typeof body.snapshot === 'object' ? body.snapshot : null;
  let snapshotJson = '';
  if (snapIn) {
    if (!snapIn.model || typeof snapIn.model !== 'object' || !snapIn.model.bars) {
      return res.status(400).json({ error: 'Posnetek izračuna je pomanjkljiv — izvoz brez modela rezov ne bi bil verodostojen.' });
    }
    const raw = JSON.stringify(snapIn);
    if (raw.length > 400000) {
      return res.status(413).json({ error: 'Posnetek izračuna je prevelik (več kot 400 kB) — načrt je treba razdeliti.' });
    }
    snapshotJson = raw;
  }
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const ready = { at: now, by: (req.user && req.user.name) || '', skips: clean };
  await dbq.run('UPDATE drawings SET ready=?, snapshot=?, updated_at=? WHERE id=?',
    JSON.stringify(ready), snapshotJson, now, d.id);
  const izjeme = Object.keys(clean).length;
  await logActivity(req.user, `potrdi, da je načrt »${d.title}« pripravljen za izdelavo` +
    (izjeme ? ` (izjeme: ${Object.keys(clean).join(', ')})` : ' (brez izjem)'));
  res.status(201).json({
    ok: true,
    ready,
    snapshot: snapshotJson ? { at: now, by: ready.by, rev: Number(d.rev) || 1 } : null,
  });
});

// preklic potrditve (npr. ko se delo vrne v pripravo)
app.delete('/api/drawings/:id/ready', auth, guard('drawings', 'write'), async (req, res) => {
  const d = await dbq.get('SELECT * FROM drawings WHERE id=?', req.params.id);
  if (!d) return res.status(404).json({ error: 'Načrt ni najden.' });
  await dbq.run("UPDATE drawings SET ready='', snapshot='', updated_at=? WHERE id=?",
    new Date().toISOString().slice(0, 19).replace('T', ' '), d.id);
  await logActivity(req.user, `prekliče pripravljenost za izdelavo načrta »${d.title}«`);
  res.json({ ok: true });
});

app.post('/api/drawings/:id/announce', auth, guard('drawings', 'write'), async (req, res) => {
  const d = await dbq.get('SELECT * FROM drawings WHERE id=?', req.params.id);
  if (!d) return res.status(404).json({ error: 'Načrt ni najden.' });
  const kind = String(req.body && req.body.kind || 'revizija');
  const changes = Array.isArray(req.body && req.body.changes) ? req.body.changes.filter(Boolean) : [];
  const rev = Number(d.rev) || 1;
  const log = safeJson(d.rev_log, []);
  const last = log.length ? log[log.length - 1] : null;
  const diffTxt = changes.length ? changes.join(', ') : (last && Array.isArray(last.changes) ? last.changes.join(', ') : '');
  const subject = kind === 'izdaja'
    ? `Načrt izdan: ${d.title} R${rev}`
    : `Nova revizija R${rev}: ${d.title}`;
  const body = kind === 'izdaja'
    ? `Delavnica in monter: načrt »${d.title}« je izdan v izdelavo kot R${rev}${d.issued_at ? ` (${d.issued_at})` : ''}. `
      + `Prejšnje revizije ne veljajo — natisnite R${rev}.`
    : `Delavnica in monter: načrt »${d.title}« je dobil revizijo R${rev}${diffTxt ? ` — spremenjeno: ${diffTxt}` : ''}. `
      + `Prejšnji listi (R${Math.max(1, rev - 1)}) ne veljajo več.`;
  const proj = d.project_id ? await dbq.get('SELECT client_id FROM projects WHERE id=?', Number(d.project_id)) : null;
  const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const info = await dbq.run(
    `INSERT INTO notifications (schedule_id, project_id, client_id, channel, template, recipient, subject, body, status, error, sent_at, sent_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    null, d.project_id || null, proj ? proj.client_id || null : null,
    'interno', kind === 'izdaja' ? 'risba_izdana' : 'risba_revizija',
    'delavnica + monter', subject, body, 'sent', '', stamp, req.user.name || ''
  );
  await logActivity(req.user, `${kind === 'izdaja' ? 'izda' : 'objavi revizijo'} načrta »${d.title}« R${rev}`);
  res.status(201).json({ notification: await dbq.get('SELECT * FROM notifications WHERE id=?', info.lastInsertRowid) });
});

// ── javna stran garancijske prijave (v3.9) ──────────────────────────────────
// Stranka dobi povezavo v e-pošti, ko pisarna prijavo reši. Na strani vidi
// status, kaj je bilo narejeno in svoje fotografije ter zapisnik natisne ali
// shrani kot PDF — brez prijave v aplikacijo.
const claimByToken = async (token) =>
  token ? await dbq.get('SELECT * FROM warranty_claims WHERE notify_token = ?', String(token)) : null;

async function publicClaimPayload(c) {
  const project = c.project_id ? await dbq.get('SELECT * FROM projects WHERE id=?', c.project_id) : null;
  const client = c.client_id ? await dbq.get('SELECT * FROM clients WHERE id=?', c.client_id) : null;
  let photos = [];
  if (Array.isArray(c.photos)) photos = c.photos;
  else { try { photos = JSON.parse(c.photos || '[]'); } catch (e) { photos = []; } }
  return {
    number: c.number,
    gl_number: c.gl_number,
    date: c.date,
    kind: c.kind,
    description: c.description,
    status: c.status,
    resolution: c.resolution,
    resolved_at: c.resolved_at,
    resolved_by: c.resolved_by,
    notified_at: c.notified_at,
    rating: Number(c.rating || 0),
    rating_text: c.rating_text || '',
    rated_at: c.rated_at || '',
    photos,
    client_name: client ? client.name : '',
    project_title: project ? project.title : '',
    project_address: project ? project.address : '',
    company: {
      name: 'Roksal d.o.o.',
      address: 'Ljubljanska cesta 24, 4000 Kranj',
      phone: '04 201 55 20',
      email: 'info@roksal.com',
    },
  };
}

app.get('/api/public/claim/:token', async (req, res) => {
  const c = await claimByToken(req.params.token);
  if (!c) return res.status(404).json({ error: 'Prijava ne obstaja ali je povezava preklicana.' });
  res.json(await publicClaimPayload(c));
});

// ── v3.12: ocena stranke po rešitvi (javno, prek žetona) ────────────────────
app.post('/api/public/claim/:token/rate', async (req, res) => {
  const c = await claimByToken(req.params.token);
  if (!c) return res.status(404).json({ error: 'Prijava ne obstaja ali je povezava preklicana.' });
  if (!['resena', 'zavrnjena'].includes(c.status)) {
    return res.status(409).json({ error: 'Prijava še ni zaključena — oceno lahko oddate, ko dobite odgovor.' });
  }
  const b = req.body || {};
  const rating = Math.round(Number(b.rating));
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Izberite oceno od 1 do 5 zvezdic.' });
  }
  const text = String(b.text || '').slice(0, 800);
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  if (Number(c.rating || 0) > 0) {
    return res.status(409).json({ error: 'Ocena je že oddana — hvala!', rating: Number(c.rating), rated_at: c.rated_at });
  }
  await dbq.run('UPDATE warranty_claims SET rating=?, rating_text=?, rated_at=? WHERE id=?', rating, text, now, c.id);
  await dbq.run(`INSERT INTO activity (user_name, text, created_at) VALUES (?,?,?)`,
    'Stranka', `oceni rešitev prijave ${c.number} z ${rating}/5`, now);
  res.status(201).json({ ok: true, rating, rated_at: now, text });
});

// Nadomesti oznako v urejenem besedilu ali povezavo varno pripni na konec.
function messageWithLink(body, url) {
  const text = String(body || '').replace(/\[?TU-BO-POVEZAVA\]?|\(povezava se ustvari ob pošiljanju\)/g, url);
  return text.includes(url) ? text : text.trimEnd() + '\n\nPovezava: ' + url;
}

// ── obvestilo stranki o prijavi (pisarna) ───────────────────────────────────
app.post('/api/warranty_claims/:id/notify', auth, guard('warranty_claims', 'update'), async (req, res) => {
  const c = await dbq.get('SELECT * FROM warranty_claims WHERE id=?', req.params.id);
  if (!c) return res.status(404).json({ error: 'Prijava ni najdena.' });
  const client = c.client_id ? await dbq.get('SELECT * FROM clients WHERE id=?', c.client_id) : null;
  const b = req.body || {};
  const recipient = String(b.recipient || (client && client.email) || '').trim();
  if (!recipient) return res.status(400).json({ error: 'Stranka nima e-pošte — vnesite naslov.' });

  let token = c.notify_token || '';
  if (!token) {
    token = crypto.randomBytes(12).toString('hex');
    await dbq.run('UPDATE warranty_claims SET notify_token=? WHERE id=?', token, c.id);
  }
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0];
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
  const url = `${proto}://${host}/prijava.html?t=${token}`;

  const statusLabel = { nova: 'nova', v_obdelavi: 'v obdelavi', resena: 'rešena', zavrnjena: 'zavrnjena' }[c.status] || c.status;
  const kind = b.kind === 'opomnik' ? 'opomnik' : 'obvestilo';
  if (kind === 'opomnik' && !['nova', 'v_obdelavi'].includes(c.status)) {
    return res.status(409).json({ error: 'Prijava je že rešena ali zavrnjena — opomnika ni več smiselno pošiljati.' });
  }
  const openDays = c.date ? Math.max(0, Math.round((Date.now() - new Date(`${String(c.date).slice(0, 10)}T00:00:00Z`).getTime()) / 86400000)) : 0;
  const subject = String(b.subject || (kind === 'opomnik'
    ? `Opomnik: garancijska prijava ${c.number} je v obdelavi`
    : `Garancijska prijava ${c.number} — ${statusLabel}`)).slice(0, 160);
  const text0 = String(b.body || (kind === 'opomnik' ? [
    'Pozdravljeni,',
    '',
    `opominjamo vas na garancijsko prijavo ${c.number}${c.gl_number ? ` (garancijski list ${c.gl_number})` : ''} z dne ${c.date || ''}.`,
    openDays ? `Prijava je odprta ${openDays} dni; ogled in rešitev usklajujemo.` : '',
    'Če se vam zadeva mudi, odgovorite na to sporočilo ali nas pokličite.',
    '',
    'Stanje prijave in zapisnik:',
    url,
    '',
    'Lep dan,',
    'Roksal d.o.o.',
  ] : [
    'Pozdravljeni,',
    '',
    `vaša garancijska prijava ${c.number}${c.gl_number ? ` (garancijski list ${c.gl_number})` : ''} je v stanju: ${statusLabel}.`,
    c.resolution ? `Kaj je bilo narejeno: ${c.resolution}` : '',
    '',
    'Podrobnosti in zapisnik za tisk:',
    url,
    '',
    'Lep dan,',
    'Roksal d.o.o.',
  ]).filter((l) => l !== '').join('\n'));
  const text = messageWithLink(text0, url);
  if (text.length > 2000) return res.status(400).json({ error: 'Sporočilo s povezavo je predolgo (največ 2000 znakov).' });
  // kratko besedilo za SMS/Viber (do 300 znakov)
  const sms = `${kind === 'opomnik' ? 'Opomnik' : 'Roksal'}: prijava ${c.number} je ${statusLabel}. ${url}`.slice(0, 300);

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const template = kind === 'opomnik' ? 'garancija_opomnik' : 'garancija';
  const info = await dbq.run(`INSERT INTO notifications (schedule_id, project_id, client_id, channel, template, recipient,
      subject, body, status, error, sent_at, sent_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    null, c.project_id || null, c.client_id || null, 'email', template, recipient, subject, text, 'demo', '', now, req.user?.name || '');
  const rec = await dbq.get('SELECT * FROM notifications WHERE id=?', info.lastInsertRowid);
  const result = await deliverNotification(rec);
  await dbq.run('UPDATE notifications SET status=?, error=? WHERE id=?', result.status, result.error || '', rec.id);
  if (result.status === 'poslano' && kind === 'opomnik') {
    await dbq.run('UPDATE warranty_claims SET reminded_at=?, reminder_count=COALESCE(reminder_count,0)+1 WHERE id=?', now, c.id);
    await dbq.run("UPDATE warranty_claims SET notified_at=? WHERE id=? AND (notified_at IS NULL OR notified_at='')", now, c.id);
  } else if (result.status === 'poslano') {
    await dbq.run('UPDATE warranty_claims SET notified_at=? WHERE id=?', now, c.id);
  }
  await logActivity(req.user, `${result.status === 'poslano' ? 'odda ponudniku' : 'zabeleži poskus'} ${kind === 'opomnik' ? 'opomnika za prijavo' : 'obvestila o prijavi'} ${c.number} (${result.status})`);

  const fresh = await dbq.get('SELECT notified_at, reminded_at, reminder_count FROM warranty_claims WHERE id=?', c.id);
  res.status(201).json({
    ok: true,
    kind,
    token,
    url,
    path: `/prijava.html?t=${token}`,
    recipient,
    subject,
    body: text,
    sms,
    delivered: result.status,
    channel: mailChannel(),
    error: result.error || '',
    notified_at: fresh.notified_at || '',
    reminded_at: fresh.reminded_at || '',
    reminder_count: Number(fresh.reminder_count || 0),
    notification: await dbq.get('SELECT * FROM notifications WHERE id=?', rec.id),
  });
});

// ── v3.11: opomnik ponudbi brez odgovora ────────────────────────────────────
const QUOTE_REMIND_DAYS = Number(process.env.QUOTE_REMIND_DAYS || 7);
const daysSince = (stamp) => {
  const t = Date.parse(String(stamp || '').slice(0, 10) + 'T00:00:00Z');
  if (!Number.isFinite(t)) return 0;
  const today = Date.parse(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
  return Math.max(0, Math.round((today - t) / 86400000));
};
const quoteNeedsReminder = (q, days = QUOTE_REMIND_DAYS) => {
  if (!q || q.status !== 'poslano') return false;
  const base = q.sent_at || q.created_at || '';
  if (daysSince(base) < days) return false;
  const rem = String(q.reminded_at || '').slice(0, 10);
  if (!rem) return true;
  return daysSince(rem) >= days;
};

app.post('/api/quotes/:id/remind', auth, guard('quotes', 'update'), async (req, res) => {
  const q = await dbq.get('SELECT * FROM quotes WHERE id=?', req.params.id);
  if (!q) return res.status(404).json({ error: 'Ponudba ni najdena.' });
  if (q.status === 'sprejeto') return res.status(409).json({ error: 'Ponudba je že sprejeta — opomnika ni več smiselno pošiljati.' });
  if (q.status === 'zavrnjeno') return res.status(409).json({ error: 'Ponudba je zavrnjena — opomnika ni več smiselno pošiljati.' });
  const client = q.client_id ? await dbq.get('SELECT * FROM clients WHERE id=?', q.client_id) : null;
  const b = req.body || {};
  const recipient = String(b.recipient || (client && client.email) || '').trim();
  if (!recipient) return res.status(400).json({ error: 'Stranka nima e-pošte — vnesite naslov.' });

  const token = await ensureQuoteToken(q.id);
  if (!token) return res.status(404).json({ error: 'Ponudba ni najdena.' });
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0];
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
  const url = `${proto}://${host}/potrditev.html?t=${token}`;
  const openDays = daysSince(q.sent_at || q.created_at);
  const total = quoteTotal(JSON.parse(q.items || '[]'));
  const subject = String(b.subject || `Opomnik: ponudba ${q.number} vas čaka`).slice(0, 160);
  const text0 = String(b.body || [
    'Pozdravljeni,',
    '',
    `ponudba ${q.number}${total ? ` (${total.toFixed(2).replace('.', ',')} €)` : ''} je še vedno veljavna in čaka na vaš odgovor.`,
    openDays ? `Poslali smo jo pred ${openDays} dnevi.` : '',
    q.valid_until ? `Cena velja do ${q.valid_until}.` : '',
    'Če vam kaj ni jasno ali želite drugačno izvedbo, odgovorite na to sporočilo ali nas pokličite.',
    '',
    'Ponudba in potrditev:',
    url,
    '',
    'Lep dan,',
    'Roksal d.o.o.',
  ].filter((l) => l !== '').join('\n'));
  const text = messageWithLink(text0, url);
  if (text.length > 2000) return res.status(400).json({ error: 'Sporočilo s povezavo je predolgo (največ 2000 znakov).' });
  const sms = `Roksal: ponudba ${q.number} čaka na odgovor. ${url}`.slice(0, 300);

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const info = await dbq.run(`INSERT INTO notifications (schedule_id, project_id, client_id, channel, template, recipient,
      subject, body, status, error, sent_at, sent_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    null, q.project_id || null, q.client_id || null, 'email', 'ponudba_opomnik', recipient, subject, text, 'demo', '', now, req.user?.name || '');
  const rec = await dbq.get('SELECT * FROM notifications WHERE id=?', info.lastInsertRowid);
  const result = await deliverNotification(rec);
  await dbq.run('UPDATE notifications SET status=?, error=? WHERE id=?', result.status, result.error || '', rec.id);
  if (result.status === 'poslano') await dbq.run('UPDATE quotes SET reminded_at=?, reminder_count=COALESCE(reminder_count,0)+1 WHERE id=?', now, q.id);
  await logActivity(req.user, `${result.status === 'poslano' ? 'odda ponudniku' : 'zabeleži poskus'} opomnika za ponudbo ${q.number} (${result.status})`);
  const fresh = await dbq.get('SELECT reminded_at, reminder_count FROM quotes WHERE id=?', q.id);
  res.status(201).json({
    ok: true, kind: 'opomnik', token, url, path: `/potrditev.html?t=${token}`,
    recipient, subject, body: text, sms, delivered: result.status, channel: mailChannel(),
    error: result.error || '', reminded_at: fresh.reminded_at || '',
    reminder_count: Number(fresh.reminder_count || 0), notification: await dbq.get('SELECT * FROM notifications WHERE id=?', rec.id),
  });
});

// javno: podatki ponudbe (brez prijave)
app.get('/api/public/quote/:token', async (req, res) => {
  const q = await quoteByToken(req.params.token);
  if (!q) return res.status(404).json({ error: 'Ponudba ne obstaja ali je povezava preklicana.' });
  if (!q.viewed_at) {
    await dbq.run("UPDATE quotes SET viewed_at=? WHERE id=?", new Date().toISOString().slice(0, 19).replace('T', ' '), q.id);
  }
  const payload = await publicQuotePayload(q);
  if (!payload) return res.status(409).json({ error: 'Skupina ponudbe ni usklajena. Obrnite se na pisarno.' });
  res.json(payload);
});

// ── v3.54 (F2b): javna 3D scena za stranko ─────────────────────────────────
// Stranka vidi ISTO geometrijo kot Delavnica (iz modela), ne približka iz mer.
// V odgovoru ni cen, marž ali česarkoli iz ponudbe — samo oblika in mere.
app.get('/api/public/quote/:token/scene', async (req, res) => {
  try {
    const q = await quoteByToken(req.params.token);
    if (!q) return res.status(404).json({ error: 'Ponudba ne obstaja ali je povezava preklicana.' });
    let drawing = q.drawing_id ? await dbq.get('SELECT * FROM drawings WHERE id=?', q.drawing_id) : null;
    if (!drawing && q.project_id) {
      drawing = await dbq.get('SELECT * FROM drawings WHERE project_id=? ORDER BY id DESC LIMIT 1', q.project_id);
    }
    if (!drawing) return res.status(404).json({ error: 'Za to ponudbo ni risbe — 3D predogled ni na voljo.' });
    const c = await dbq.get('SELECT * FROM constructions WHERE drawing_id=? ORDER BY id DESC LIMIT 1', drawing.id);
    if (!c) return res.status(404).json({ error: 'Model te risbe še ni izdelan — 3D predogled ni na voljo.' });
    const p = await cadScenePayload(c);
    res.json({
      ok: true, source: 'model', title: p.title, system: p.system,
      rev: p.rev, stale: p.stale, kind: p.kind,
      boxes: p.boxes, counts: p.counts, extent: p.extent, slope: p.slope, note: p.note,
      params: { length_cm: drawing.length_cm, height_cm: drawing.height_cm, post_spacing: drawing.post_spacing },
    });
  } catch (e) {
    res.status(500).json({ error: 'Scene ni bilo mogoče sestaviti.' });
  }
});

// ── v3.38: koda za potrditev ponudbe, poslana na e-pošto kupca ───────────────
const CODE_TTL_MIN = Number(process.env.QUOTE_CODE_TTL_MIN || 10);
const CODE_MAX_ATTEMPTS = 5;
const hashCodeFor = (token, code) => crypto.createHash('sha256').update(`${token}:${String(code)}`).digest('hex');
const maskEmail = (e) => {
  const s2 = String(e || '');
  const at = s2.indexOf('@');
  if (at < 1) return s2 ? s2[0] + '***' : '';
  return s2.slice(0, Math.min(2, at)) + '***' + s2.slice(at);
};
function codeStamp() { return new Date().toISOString().slice(0, 19).replace('T', ' '); }
function codeExpiry() { return new Date(Date.now() + CODE_TTL_MIN * 60000).toISOString().slice(0, 19).replace('T', ' '); }

app.post('/api/public/quote/:token/code', async (req, res) => {
  const q = await quoteByToken(req.params.token);
  if (!q) return res.status(404).json({ error: 'Ponudba ne obstaja ali je povezava preklicana.' });
  if (q.accepted_at) return res.status(409).json({ error: 'Ponudba je že potrjena.' });
  if (!Number(q.code_required || 0)) {
    return res.status(409).json({ error: 'Za to ponudbo koda ni zahtevana — potrditev gre z imenom in podpisom.' });
  }
  const project = q.project_id ? await dbq.get('SELECT * FROM projects WHERE id=?', q.project_id) : null;
  const clientId = q.client_id || (project && project.client_id);
  const client = clientId ? await dbq.get('SELECT * FROM clients WHERE id=?', clientId) : null;
  const recipient = String((client && client.email) || '').trim();
  if (!recipient) return res.status(400).json({ error: 'Ponudba nima e-pošte kupca — pisarna naj jo doda, sicer kode ni kam poslati.' });
  // prepoved prehitrega ponovnega pošiljanja (razen če je koda potekla)
  const since = q.code_sent_at ? (Date.now() - Date.parse(String(q.code_sent_at).replace(' ', 'T') + 'Z')) / 1000 : 1e9;
  if (Number.isFinite(since) && since < 45) {
    return res.status(429).json({ error: `Kodo smo pravkar poslali — poskusite znova čez ${Math.ceil(45 - since)} s.` });
  }
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const now = codeStamp();
  const expires = codeExpiry();
  await dbq.run('UPDATE quotes SET code_hash=?, code_sent_at=?, code_expires_at=?, code_attempts=0, code_sent_to=? WHERE id=?',
    hashCodeFor(req.params.token, code), now, expires, recipient, q.id);
  const subject = `Koda za potrditev ponudbe ${q.number}`;
  const body = [
    'Pozdravljeni,', '',
    `za potrditev ponudbe ${q.number} vnesite to kodo:`, '', `    ${code}`, '',
    `Koda velja ${CODE_TTL_MIN} minut in jo lahko uporabite enkrat.`,
    'Če ponudbe niste odpirali vi, sporočilo prezrite in nas pokličite.',
    '', COMPANY.name, `${COMPANY.phone} · ${COMPANY.email}`,
  ].join('\n');
  const info = await dbq.run(`INSERT INTO notifications (schedule_id, project_id, client_id, channel, template, recipient,
      subject, body, status, error, sent_at, sent_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    null, q.project_id || null, clientId || null, 'email', 'potrditev_koda', recipient, subject, body, 'demo', '', now, 'spletna potrditev');
  const rec = await dbq.get('SELECT * FROM notifications WHERE id=?', info.lastInsertRowid);
  const result = await deliverNotification(rec);
  await dbq.run('UPDATE notifications SET status=?, error=? WHERE id=?', result.status, result.error || '', rec.id);
  await logActivity({ name: 'Spletna potrditev' }, `pošlje kodo za potrditev ponudbe ${q.number} (${result.status})`);
  // Brez nastavljene pošte kode ni mogoče dostaviti: v demu jo vrnemo, da je tok mogoče
  // preizkusiti, in to tudi povemo. V produkciji se koda nikoli ne vrne v odgovoru.
  const noMail = result.status === 'demo';
  res.status(201).json({
    ok: true, sent_to: maskEmail(recipient), channel: mailChannel(), delivered: result.status,
    expires_at: expires, ttl_min: CODE_TTL_MIN, demo_code: noMail ? code : undefined,
    note: noMail ? 'Pošta ni nastavljena — v demu je koda prikazana spodaj. V pravi namestitvi pride po e-pošti.' : '',
  });
});

// javno: potrditev ponudbe (podpis ali ime + datum + ura + IP)
app.post('/api/public/quote/:token/accept', async (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim();
  const sig = String(body.signature || '');
  if (name.length < 3 || name.length > 200) return res.status(400).json({ error: 'Vnesite ime in priimek (3–200 znakov).' });
  if (!sig && !body.confirm_typed) return res.status(400).json({ error: 'Dodajte podpis ali potrdite z vpisanim imenom.' });
  if (sig.length > 400000) return res.status(413).json({ error: 'Podpis je prevelik.' });
  if (sig && !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(sig)) return res.status(400).json({ error: 'Podpis ni veljaven PNG.' });
  if (typeof body.terms_hash !== 'string' || !/^[a-f0-9]{64}$/.test(body.terms_hash)) return res.status(400).json({ error: 'Ponudbo ponovno odprite in preverite pogoje pred potrditvijo.' });
  // v3.38: če pisarna zahteva kodo, brez nje ni potrditve
  const codeGiven = String(body.code || '').trim();
  const pre = await quoteByToken(req.params.token);
  if (!pre) return res.status(404).json({ error: 'Ponudba ne obstaja ali je povezava preklicana.' });
  if (Number(pre.code_required || 0)) {
    if (!/^[0-9]{6}$/.test(codeGiven)) return res.status(400).json({ error: 'Vnesite 6-mestno kodo, ki smo jo poslali na e-pošto.' });
    if (!pre.code_hash) return res.status(409).json({ error: 'Koda še ni bila poslana — kliknite »Pošlji kodo« in jo vnesite.' });
    const expires = Date.parse(String(pre.code_expires_at || '').replace(' ', 'T') + 'Z');
    if (!Number.isFinite(expires) || expires < Date.now()) {
      return res.status(409).json({ error: 'Koda je potekla — zahtevajte novo.' });
    }
    if (Number(pre.code_attempts || 0) >= CODE_MAX_ATTEMPTS) {
      return res.status(429).json({ error: 'Preveč napačnih poskusov — zahtevajte novo kodo.' });
    }
    if (hashCodeFor(req.params.token, codeGiven) !== String(pre.code_hash)) {
      await dbq.run('UPDATE quotes SET code_attempts=COALESCE(code_attempts,0)+1 WHERE id=?', pre.id);
      const left = Math.max(0, CODE_MAX_ATTEMPTS - (Number(pre.code_attempts || 0) + 1));
      return res.status(403).json({ error: `Koda ni pravilna. ${left ? 'Preostalih poskusov: ' + left + '.' : 'Zahtevajte novo kodo.'}` });
    }
  }
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';
  const fail = (status, message) => Object.assign(new Error(message), { status });
  try {
    const result = await db.transactionSteps(function* () {
      // Ena vrstica serializira vse javne potrditve tudi med instancami.
      yield* lockQuoteOperations();
      // Zaklenemo vrstico pred branjem, da je pisarna ne more sočasno spremeniti.
      yield { sql: 'UPDATE quotes SET id=id WHERE accept_token=?', args: [req.params.token], method: 'run' };
      const q = yield { sql: 'SELECT * FROM quotes WHERE accept_token=?', args: [req.params.token] };
      if (!q) throw fail(404, 'Ponudba ne obstaja ali je povezava preklicana.');
      const group = q.group_no || q.number;
      yield { sql: 'UPDATE quotes SET id=id WHERE group_no=? OR id=?', args: [group, q.id], method: 'run' };
      const siblings = yield { sql: 'SELECT * FROM quotes WHERE group_no=? OR id=?', args: [group, q.id], method: 'all' };
      // Različice različnih kupcev/projektov niso varna skupina. Brez ugibanja.
      if (!validQuoteGroup(siblings, q))
        throw fail(409, 'Skupina ponudbe ni usklajena. Obrnite se na pisarno.');
      if (siblings.some(x => x.accepted_at)) throw fail(409, 'Ponudba ali druga različica je že potrjena. Osvežite stran in preverite stanje.');
      if (q.status === 'ni_izbrana' || q.status === 'zavrnjeno') throw fail(409, 'Te različice ni mogoče potrditi. Obrnite se na pisarno.');
      // Zaklenemo obstoječe povezane zapise pred ponovnim branjem prikazanih pogojev.
      let project = null, client = null, drawing = null;
      if (q.project_id) {
        yield { sql: 'UPDATE projects SET id=id WHERE id=?', args: [q.project_id], method: 'run' };
        project = yield { sql: 'SELECT * FROM projects WHERE id=?', args: [q.project_id] };
      }
      const clientId = q.client_id || (project && project.client_id);
      if (clientId) {
        yield { sql: 'UPDATE clients SET id=id WHERE id=?', args: [clientId], method: 'run' };
        client = yield { sql: 'SELECT * FROM clients WHERE id=?', args: [clientId] };
      }
      if (q.drawing_id) drawing = yield { sql: 'SELECT * FROM drawings WHERE id=?', args: [q.drawing_id] };
      if (!drawing && q.project_id) drawing = yield { sql: 'SELECT * FROM drawings WHERE project_id=? ORDER BY id DESC LIMIT 1', args: [q.project_id] };
      if (drawing) {
        yield { sql: 'UPDATE drawings SET id=id WHERE id=?', args: [drawing.id], method: 'run' };
        drawing = yield { sql: 'SELECT * FROM drawings WHERE id=?', args: [drawing.id] };
      }
      const terms = quoteTerms(q, project, client, drawing), hash = quoteTermsHash(terms);
      if (hash !== body.terms_hash) throw fail(409, 'Ponudba se je spremenila. Znova jo odprite in preverite pogoje pred potrditvijo.');
      yield { sql: 'INSERT INTO quote_acceptance_snapshots (quote_id,terms_hash,terms_json,accepted_at) VALUES (?,?,?,?)', args: [q.id, hash, JSON.stringify(terms), now], method: 'run' };
      const verifiedBy = Number(q.code_required || 0) ? 'email_code' : 'signature';
      const changed = yield { sql: "UPDATE quotes SET status='sprejeto', accepted_at=?, accepted_by=?, accepted_ip=?, accepted_sig=?, verified_by=?, code_hash='', code_attempts=0 WHERE id=? AND accept_token=? AND (accepted_at IS NULL OR accepted_at='')", args: [now, name, ip, sig, verifiedBy, q.id, req.params.token], method: 'run' };
      if (!changed.changes) throw fail(409, 'Stanje ponudbe se je spremenilo. Osvežite stran.');
      let advanced = false;
      if (q.project_id) {
        const change = yield { sql: "UPDATE projects SET status='narocilo' WHERE id=? AND status IN ('povprasevanje','ponudba')", args: [q.project_id], method: 'run' };
        advanced = !!change.changes;
      }
      const others = yield { sql: "UPDATE quotes SET status='ni_izbrana' WHERE group_no=? AND id<>? AND (accepted_at IS NULL OR accepted_at='')", args: [group, q.id], method: 'run' };
      const revLabel = q.rev && q.rev !== 'A' ? ` (različica ${q.rev})` : '';
      yield { sql: 'INSERT INTO activity (user_name,text) VALUES (?,?)', args: [name, `potrdi ponudbo ${q.number}${revLabel} na spletu (${now.slice(0, 16).replace('T', ' ')})${others.changes ? ` — ${others.changes} drugih različic ni izbranih` : ''}${advanced ? ' — naročilo prešlo v »Naročeno«' : ''}`], method: 'run' };
      return { ok: true, accepted_at: now, accepted_by: name, advanced, verified_by: verifiedBy };
    });
    res.json(result);
  } catch (err) { if (err.status) return res.status(err.status).json({ error: err.message }); throw err; }
});

// Pisarna lahko prebere zabeležene pogoje neodvisno od kasnejših sprememb podatkov.
app.get('/api/quotes/:id/acceptance-snapshot', auth, guard('quotes', 'read'), async (req, res) => {
  const snapshot = await dbq.get(`SELECT s.* FROM quote_acceptance_snapshots s
    JOIN quotes q ON q.id=s.quote_id WHERE q.id=? AND q.accepted_at IS NOT NULL AND q.accepted_at<>''`, req.params.id);
  if (!snapshot) return res.status(404).json({ error: 'Shranjeni posnetek potrditve ni na voljo.' });
  const terms = JSON.parse(snapshot.terms_json);
  if (quoteTermsHash(terms) !== snapshot.terms_hash) throw new Error('Posnetek ponudbe ni skladen s shranjenim kontrolnim zapisom.');
  res.json({ quote_id: snapshot.quote_id, terms_hash: snapshot.terms_hash, accepted_at: snapshot.accepted_at, terms });
});

// nova revizija ponudbe (A → B → C …) z kopijo postavk
app.post('/api/quotes/:id/revision', auth, guard('quotes', 'write'), async (req, res) => {
  const fail = (status, message) => Object.assign(new Error(message), { status });
  try {
    const row = await db.transactionSteps(function* () {
      yield* lockQuoteOperations();
      const src = yield { sql: 'SELECT * FROM quotes WHERE id=?', args: [req.params.id] };
      if (!src) throw fail(404, 'Ponudba ni najdena.');
      const group = src.group_no || src.number;
      const rows = yield { sql: 'SELECT * FROM quotes WHERE group_no=? OR id=?', args: [group, src.id], method: 'all' };
      if (!validQuoteGroup(rows, src)) throw fail(409, 'Skupina ponudbe ni usklajena. Obrnite se na skrbnika.');
      if (rows.some(r => r.accepted_at)) throw fail(409, 'Ponudba je že spletno potrjena. Za nov dogovor pripravite novo ponudbo.');
      const lastRev = rows.map(r => r.rev || 'A').sort().pop() || 'A';
      if (lastRev >= 'F') throw fail(400, 'Največ šest različic (A–F).');
      const rev = String.fromCharCode(lastRev.charCodeAt(0) + 1);
      const variant = String((req.body || {}).variant || '').trim().slice(0, 120);
      const info = yield { sql: `INSERT INTO quotes (project_id,client_id,number,status,items,notes,valid_until,group_no,rev,variant,parent_id) VALUES (?,?,?,?,?,?,?,?,?,?,?)`, args: [src.project_id,src.client_id,`${group}-${rev}`,'osnutek',src.items,src.notes,src.valid_until,group,rev,variant,src.id], method: 'run' };
      yield { sql: 'INSERT INTO activity (user_name,text) VALUES (?,?)', args: [req.user.name || '', `ustvari različico ${rev} ponudbe ${group}${variant ? ` (${variant})` : ''}`], method: 'run' };
      return yield { sql: 'SELECT * FROM quotes WHERE id=?', args: [info.lastInsertRowid] };
    });
    res.status(201).json(withComputed('quotes', [row], { sig: false })[0]);
  } catch (err) { if (err.status) return res.status(err.status).json({ error: err.message }); throw err; }
});

// ── obveščanje stranke iz termina (v2.5) ─────────────────────────────────────
// Če sta nastavljena SMS_WEBHOOK_URL / MAIL_WEBHOOK_URL, se sporočilo res odpošlje;
// sicer se zabeleži v evidenco s statusom »demo« (pripravljeno za pošiljanje).
// v3.10: pošiljanje e-pošte — Resend (api.resend.com) ali lasten webhook; brez ključa = demo
const MAIL_FROM = () => process.env.MAIL_FROM || 'Roksal d.o.o. <onboarding@resend.dev>';
function mailChannel() {
  if (process.env.RESEND_API_KEY) return 'resend';
  if (process.env.MAIL_WEBHOOK_URL) return 'webhook';
  return 'demo';
}

async function deliverNotification(rec) {
  // Resend: uradni API (https://resend.com/docs/api-reference/emails/send-email)
  if (rec.channel !== 'sms' && process.env.RESEND_API_KEY) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        },
        body: JSON.stringify({
          from: MAIL_FROM(),
          to: [rec.recipient],
          subject: rec.subject || 'Roksal d.o.o.',
          text: rec.body || '',
        }),
      });
      if (res.ok) return { status: 'poslano', error: '' };
      const detail = (await res.text().catch(() => '')).slice(0, 160);
      return { status: 'napaka', error: `Resend HTTP ${res.status} ${detail}`.slice(0, 200) };
    } catch (e) {
      return { status: 'napaka', error: e.message.slice(0, 200) };
    }
  }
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


// ── v3.11: ponovno pošiljanje zabeleženega obvestila ────────────────────────
app.post('/api/notifications/:id/resend', auth, guard('notifications', 'write'), async (req, res) => {
  const rec = await dbq.get('SELECT * FROM notifications WHERE id=?', req.params.id);
  if (!rec) return res.status(404).json({ error: 'Obvestilo ni najdeno.' });
  if (rec.channel !== 'sms' && !String(rec.recipient || '').includes('@')) {
    return res.status(400).json({ error: 'Prejemnik ni e-poštni naslov.' });
  }
  const result = await deliverNotification(rec);
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  await dbq.run('UPDATE notifications SET status=?, error=?, sent_at=?, sent_by=? WHERE id=?',
    result.status, result.error || '', now, req.user?.name || '', rec.id);
  await logActivity(req.user, `znova pošlje obvestilo »${String(rec.subject || rec.template || '').slice(0, 60)}« na ${rec.recipient}${result.status === 'poslano' ? '' : ' — zabeleženo'}`);
  res.json({ ok: true, delivered: result.status, channel: mailChannel(), error: result.error || '', sent_at: now,
    notification: await dbq.get('SELECT * FROM notifications WHERE id=?', rec.id) });
});

// ── naročilnice dobaviteljem (v2.7) ─────────────────────────────────────────
const PO_STATUS = ['osnutek', 'poslano', 'delno_prejeto', 'prejeto', 'zakljuceno', 'preklicano'];

async function poItems(poId) {
  return await dbq.all('SELECT * FROM purchase_order_items WHERE po_id=? ORDER BY id', poId);
}
async function poWithItems(row) {
  if (!row) return row;
  return poWithGivenItems(row, await poItems(row.id));
}
function poWithGivenItems(row, items) {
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

app.get('/api/purchase_orders', auth, guard('purchase_orders', 'read'), async (req, res) => {
  res.json(await Promise.all((await dbq.all(`${PO_JOIN} ORDER BY po.id DESC`)).map((r) => poWithItems(r))));
});

app.get('/api/purchase_orders/:id', auth, guard('purchase_orders', 'read'), async (req, res) => {
  const row = await dbq.get(`${PO_JOIN} WHERE po.id=?`, req.params.id);
  if (!row) return res.status(404).json({ error: 'Naročilnica ni najdena.' });
  res.json(await poWithItems(row));
});

const admitPurchaseCreate = require('./admission')();

app.post('/api/purchase_orders', auth, guard('purchase_orders', 'write'), async (req, res) => {
  const b = req.body || {}, key = b.request_key;
  if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{16,100}$/.test(key))
    return res.status(400).json({ error: 'Manjka ključ naročilnice. Osvežite aplikacijo in poskusite znova.' });
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 500)
    return res.status(400).json({ error: 'Naročilnica potrebuje vsaj eno postavko.' });
  const asId = (value) => value === null || value === undefined || value === '' ? null : Number(value);
  const validId = (id) => id === null || (Number.isSafeInteger(id) && id > 0);
  const data = {
    number: String(b.number || '').trim(), supplier_id: asId(b.supplier_id), project_id: asId(b.project_id), drawing_id: asId(b.drawing_id),
    expected_date: String(b.expected_date || ''), note: String(b.note || ''),
    items: b.items.map((i) => ({ material_id: asId(i && i.material_id), name: String(i && i.name || '').trim(), sku: String(i && i.sku || ''), unit: String(i && i.unit || 'kos'), qty: Number(i && i.qty), price: Number(i && i.price || 0), note: String(i && i.note || '') })),
  };
  if ((b.status && b.status !== 'osnutek') || data.number.length > 100 || data.note.length > 10000 ||
      !validId(data.supplier_id) || !validId(data.project_id) || !validId(data.drawing_id) ||
      data.items.some(i => !validId(i.material_id) || !i.name || !Number.isFinite(i.qty) || i.qty <= 0 || !Number.isFinite(i.price) || i.price < 0))
    return res.status(400).json({ error: 'Preverite podatke, postavke, količine in cene naročilnice.' });
  const hash = crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex');
  const fail = (status, message) => Object.assign(new Error(message), { status });
  try {
    const response = await admitPurchaseCreate(() => db.transactionSteps(function* () {
      const inserted = yield { sql: 'INSERT INTO purchase_creation_requests (request_key,request_hash) VALUES (?,?) ON CONFLICT (request_key) DO NOTHING', args: [key, hash], method: 'run' };
      if (!inserted.changes) {
        const prior = yield { sql: 'SELECT * FROM purchase_creation_requests WHERE request_key=?', args: [key] };
        if (!prior || prior.request_hash !== hash) throw fail(409, 'Ključ naročilnice je že uporabljen za druge podatke.');
        if (!prior.response_json) throw fail(409, 'Rezultat naročilnice ni potrjen. Preverite seznam.');
        return JSON.parse(prior.response_json);
      }
      // Skupna vrstica serializira dodelitev številk tudi med različnimi strežniki.
      yield { sql: 'INSERT INTO purchase_number_lock (id) VALUES (?) ON CONFLICT (id) DO NOTHING', args: [1], method: 'run' };
      yield { sql: 'UPDATE purchase_number_lock SET id=id WHERE id=?', args: [1], method: 'run' };
      for (const [table, id] of [['suppliers', data.supplier_id], ['projects', data.project_id], ['drawings', data.drawing_id]]) {
        if (id && !(yield { sql: `SELECT id FROM ${table} WHERE id=?`, args: [id] })) throw fail(400, 'Povezanega dobavitelja, projekta ali načrta ni mogoče najti.');
      }
      let number = data.number;
      const year = new Date().getFullYear();
      yield { sql: 'INSERT INTO purchase_number_counters (id) VALUES (?) ON CONFLICT (id) DO NOTHING', args: [year], method: 'run' };
      const counter = yield { sql: 'SELECT * FROM purchase_number_counters WHERE id=?', args: [year] };
      const rows = yield { sql: 'SELECT number FROM purchase_orders WHERE number LIKE ?', args: [`NAR-${year}-%`], method: 'all' };
      const maxExisting = rows.reduce((m, r) => Math.max(m, Number(String(r.number).split('-')[2]) || 0), 0);
      const previous = Number(counter.last_number || 0);
      let high = Math.max(previous, maxExisting);
      if (number) {
        if (yield { sql: 'SELECT id FROM purchase_orders WHERE number=?', args: [number] }) throw fail(409, 'Številka naročilnice že obstaja.');
        const match = number.match(new RegExp(`^NAR-${year}-(\\d+)$`));
        if (match) {
          const manual = Number(match[1]);
          if (manual <= high) throw fail(409, 'Te številke ni mogoče ponovno uporabiti.');
          high = manual;
        }
      } else {
        if (!Number.isSafeInteger(high + 1)) throw fail(409, 'Naslednje številke ni mogoče določiti.');
        number = `NAR-${year}-${String(++high).padStart(3, '0')}`;
      }
      if (!Number.isSafeInteger(high) || high > 2147483647) throw fail(400, 'Številka naročilnice je prevelika.');
      yield { sql: 'UPDATE purchase_number_counters SET last_number=? WHERE id=?', args: [high, year], method: 'run' };
      const info = yield { sql: `INSERT INTO purchase_orders (number,supplier_id,project_id,drawing_id,status,expected_date,note) VALUES (?,?,?,?,?,?,?)`, args: [number, data.supplier_id, data.project_id, data.drawing_id, 'osnutek', data.expected_date, data.note], method: 'run' };
      for (const item of data.items) {
        if (item.material_id && !(yield { sql: 'SELECT id FROM materials WHERE id=?', args: [item.material_id] })) throw fail(400, 'Materiala iz postavke ni mogoče najti.');
        yield { sql: `INSERT INTO purchase_order_items (po_id,material_id,name,sku,unit,qty,price,received_qty,note) VALUES (?,?,?,?,?,?,?,?,?)`, args: [info.lastInsertRowid, item.material_id, item.name, item.sku, item.unit, item.qty, item.price, 0, item.note], method: 'run' };
      }
      yield { sql: 'INSERT INTO activity (user_name,text) VALUES (?,?)', args: [req.user.name || '', `pripravi naročilnico ${number}`], method: 'run' };
      const row = yield { sql: `${PO_JOIN} WHERE po.id=?`, args: [info.lastInsertRowid] };
      const items = yield { sql: 'SELECT * FROM purchase_order_items WHERE po_id=? ORDER BY id', args: [info.lastInsertRowid], method: 'all' };
      const snapshot = poWithGivenItems(row, items);
      yield { sql: 'UPDATE purchase_creation_requests SET response_json=? WHERE request_key=?', args: [JSON.stringify(snapshot), key], method: 'run' };
      return snapshot;
    }));
    res.status(201).json(response);
  } catch (err) { if (err.status) { if (err.code === 'PURCHASE_CREATE_BUSY') { res.set('Retry-After', '2'); return res.status(503).json({ error: err.message, code: err.code }); } return res.status(err.status).json({ error: err.message }); } throw err; }
});

// Vsa dejanja nad obstoječo naročilnico uporabljajo isto zaklenitev glave.
// SQLite serializira pisanje; PostgreSQL zaklene vrstico do konca transakcije.
const poFail = (status, message) => Object.assign(new Error(message), { status });
function* lockPurchaseOrder(id) {
  const locked = yield { sql: 'UPDATE purchase_orders SET status=status WHERE id=?', args: [id], method: 'run' };
  if (!locked.changes) throw poFail(404, 'Naročilnica ni najdena.');
  return yield { sql: 'SELECT * FROM purchase_orders WHERE id=?', args: [id] };
}
function* purchaseSnapshot(id) {
  const row = yield { sql: `${PO_JOIN} WHERE po.id=?`, args: [id] };
  const items = yield { sql: 'SELECT * FROM purchase_order_items WHERE po_id=? ORDER BY id', args: [id], method: 'all' };
  return poWithGivenItems(row, items);
}
async function purchaseAction(req, res, makeSteps) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(404).json({ error: 'Naročilnica ni najdena.' });
  try { res.json(await db.transactionSteps(() => makeSteps(id))); }
  catch (err) { if (err.status) return res.status(err.status).json({ error: err.message }); throw err; }
}

app.put('/api/purchase_orders/:id', auth, guard('purchase_orders', 'write'), async (req, res) => {
  const b = req.body || {};
  if (b.items !== undefined && (!Array.isArray(b.items) || !b.items.length || b.items.length > 500))
    return res.status(400).json({ error: 'Naročilnica mora imeti vsaj eno veljavno postavko.' });
  if (Array.isArray(b.items) && b.items.some(i => !i || !Number.isFinite(Number(i.qty)) || Number(i.qty) <= 0 || !Number.isFinite(Number(i.price || 0)) || Number(i.price || 0) < 0 || Number(i.received_qty || 0) !== 0))
    return res.status(400).json({ error: 'Preverite količine in cene; prevzetih količin ni mogoče nastaviti ročno.' });
  return purchaseAction(req, res, function* (id) {
    const po = yield* lockPurchaseOrder(id);
    if (po.status !== 'osnutek') throw poFail(409, 'Urejati je mogoče le osnutek naročilnice.');
    const current = yield { sql: 'SELECT * FROM purchase_order_items WHERE po_id=?', args: [id], method: 'all' };
    if (current.some(i => Number(i.received_qty || 0) > 0)) throw poFail(409, 'Naročilnice z že prevzetim blagom ni mogoče urejati.');
    for (const f of ['supplier_id', 'project_id', 'drawing_id', 'expected_date', 'note']) {
      if (b[f] !== undefined) yield { sql: `UPDATE purchase_orders SET ${f}=? WHERE id=?`, args: [b[f], id], method: 'run' };
    }
    if (Array.isArray(b.items)) {
      yield { sql: 'DELETE FROM purchase_order_items WHERE po_id=?', args: [id], method: 'run' };
      for (const item of b.items) yield { sql: `INSERT INTO purchase_order_items (po_id, material_id, name, sku, unit, qty, price, received_qty, note) VALUES (?,?,?,?,?,?,?,?,?)`,
        args: [id, item.material_id || null, String(item.name || 'Postavka'), String(item.sku || ''), String(item.unit || 'kos'), Number(item.qty), Number(item.price || 0), 0, String(item.note || '')], method: 'run' };
    }
    yield { sql: 'INSERT INTO activity (user_name, text) VALUES (?,?)', args: [req.user.name || '', `uredi osnutek naročilnice ${po.number}`], method: 'run' };
    return yield* purchaseSnapshot(id);
  });
});

app.delete('/api/purchase_orders/:id', auth, guard('purchase_orders', 'write'), async (req, res) => purchaseAction(req, res, function* (id) {
  const po = yield* lockPurchaseOrder(id);
  const items = yield { sql: 'SELECT * FROM purchase_order_items WHERE po_id=?', args: [id], method: 'all' };
  if (po.status !== 'osnutek' || items.some(i => Number(i.received_qty || 0) > 0))
    throw poFail(409, 'Brišete lahko le osnutek brez prevzetega blaga.');
  // PostgreSQL shema v starejših bazah nima ON DELETE CASCADE.
  yield { sql: 'DELETE FROM purchase_order_items WHERE po_id=?', args: [id], method: 'run' };
  yield { sql: 'DELETE FROM purchase_orders WHERE id=?', args: [id], method: 'run' };
  yield { sql: 'INSERT INTO activity (user_name, text) VALUES (?,?)', args: [req.user.name || '', `izbriše osnutek naročilnice ${po.number}`], method: 'run' };
  return { ok: true };
}));

app.post('/api/purchase_orders/:id/issue', auth, guard('purchase_orders', 'write'), async (req, res) => purchaseAction(req, res, function* (id) {
  const po = yield* lockPurchaseOrder(id);
  if (po.status !== 'osnutek') throw poFail(409, 'Označite lahko le osnutek naročilnice.');
  const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
  yield { sql: "UPDATE purchase_orders SET status='poslano', ordered_at=? WHERE id=?", args: [stamp, id], method: 'run' };
  yield { sql: 'INSERT INTO activity (user_name, text) VALUES (?,?)', args: [req.user.name || '', `označi naročilnico ${po.number} kot poslano`], method: 'run' };
  return yield* purchaseSnapshot(id);
}));

app.post('/api/purchase_orders/:id/receive', auth, guard('purchase_orders', 'write'), async (req, res) => {
  const key = req.body && req.body.request_key;
  const lines = req.body && req.body.lines;
  if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{16,100}$/.test(key))
    return res.status(400).json({ error: 'Manjka ključ prevzema. Osvežite aplikacijo in poskusite znova.' });
  if (!Array.isArray(lines) || !lines.length || lines.length > 500)
    return res.status(400).json({ error: 'Vnesite postavke za prevzem.' });
  const seen = new Set(), normalized = [];
  for (const line of lines) {
    const id = Number(line && line.id), qty = Number(line && line.qty);
    if (!Number.isSafeInteger(id) || id <= 0 || !Number.isFinite(qty) || qty < 0 || seen.has(id))
      return res.status(400).json({ error: 'Preverite postavke in količine prevzema.' });
    seen.add(id); normalized.push({ id, qty });
  }
  normalized.sort((a, b) => a.id - b.id);
  if (!normalized.some(l => l.qty > 0)) return res.status(400).json({ error: 'Vnesite količino za vsaj eno postavko.' });
  const orderId = Number(req.params.id);
  if (!Number.isSafeInteger(orderId) || orderId <= 0) return res.status(404).json({ error: 'Naročilnica ni najdena.' });
  const hash = crypto.createHash('sha256').update(JSON.stringify({ orderId, lines: normalized })).digest('hex');
  const fail = (status, message) => Object.assign(new Error(message), { status });
  try {
    const result = await db.transactionSteps(function* () {
      // Unikatni ključ počaka na sočasno transakcijo z istim ključem.
      const inserted = yield { sql: 'INSERT INTO purchase_receipts (request_key, order_id, request_hash) VALUES (?,?,?) ON CONFLICT (request_key) DO NOTHING', args: [key, orderId, hash], method: 'run' };
      if (!inserted.changes) {
        const prior = yield { sql: 'SELECT * FROM purchase_receipts WHERE request_key=?', args: [key] };
        if (!prior || prior.request_hash !== hash || Number(prior.order_id) !== orderId)
          throw fail(409, 'Ključ prevzema je že uporabljen za druge podatke.');
        if (!prior.response_json) throw fail(409, 'Prevzem še ni potrjen. Preverite stanje naročilnice.');
        return JSON.parse(prior.response_json);
      }
      // Zakleni glavo naročilnice v PostgreSQL; SQLite serializira zapisovalce.
      const locked = yield { sql: 'UPDATE purchase_orders SET status=status WHERE id=?', args: [orderId], method: 'run' };
      if (!locked.changes) throw fail(404, 'Naročilnica ni najdena.');
      const po = yield { sql: 'SELECT * FROM purchase_orders WHERE id=?', args: [orderId] };
      if (['preklicano', 'zakljuceno', 'prejeto'].includes(po.status)) throw fail(409, 'Naročilnica je zaprta ali v celoti prejeta.');
      let took = 0;
      for (const line of normalized) {
        const item = yield { sql: 'SELECT * FROM purchase_order_items WHERE id=? AND po_id=?', args: [line.id, orderId] };
        if (!item) throw fail(400, 'Postavka ne pripada tej naročilnici.');
        const available = Number(item.qty) - Number(item.received_qty);
        if (!Number.isFinite(available) || line.qty > available + 1e-9)
          throw fail(409, 'Količina presega preostanek. Osvežite naročilnico in preverite dobavo.');
        if (!line.qty) continue;
        yield { sql: 'UPDATE purchase_order_items SET received_qty=COALESCE(received_qty,0)+? WHERE id=? AND po_id=?', args: [line.qty, item.id, orderId], method: 'run' };
        if (item.material_id) {
          const stock = yield { sql: 'UPDATE materials SET stock=stock+? WHERE id=?', args: [line.qty, item.material_id], method: 'run' };
          if (!stock.changes) throw fail(409, 'Povezanega materiala ni več v skladišču; prevzem ni knjižen.');
        }
        took += line.qty;
      }
      const items = yield { sql: 'SELECT * FROM purchase_order_items WHERE po_id=? ORDER BY id', args: [orderId], method: 'all' };
      const complete = items.every(i => Number(i.received_qty) >= Number(i.qty));
      const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
      yield { sql: 'UPDATE purchase_orders SET status=?, received_at=? WHERE id=?', args: [complete ? 'prejeto' : 'delno_prejeto', stamp, orderId], method: 'run' };
      yield { sql: 'INSERT INTO activity (user_name, text) VALUES (?,?)', args: [req.user.name || '', `prevzame ${took} od naročilnice ${po.number}`], method: 'run' };
      const joined = yield { sql: `${PO_JOIN} WHERE po.id=?`, args: [orderId] };
      const response = poWithGivenItems(joined, items);
      yield { sql: 'UPDATE purchase_receipts SET response_json=? WHERE request_key=?', args: [JSON.stringify(response), key], method: 'run' };
      return response;
    });
    res.json(result);
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    throw err;
  }
});

app.post('/api/purchase_orders/:id/close', auth, guard('purchase_orders', 'write'), async (req, res) => purchaseAction(req, res, function* (id) {
  const po = yield* lockPurchaseOrder(id);
  if (po.status !== 'prejeto') throw poFail(409, 'Zaključiti je mogoče le v celoti prejeto naročilnico.');
  const items = yield { sql: 'SELECT * FROM purchase_order_items WHERE po_id=?', args: [id], method: 'all' };
  if (!items.length || items.some(i => Number(i.received_qty || 0) < Number(i.qty || 0)))
    throw poFail(409, 'Naročilnica ima še neprevzete postavke.');
  yield { sql: "UPDATE purchase_orders SET status='zakljuceno' WHERE id=?", args: [id], method: 'run' };
  yield { sql: 'INSERT INTO activity (user_name, text) VALUES (?,?)', args: [req.user.name || '', `zaključi naročilnico ${po.number}`], method: 'run' };
  return yield* purchaseSnapshot(id);
}));

app.post('/api/purchase_orders/:id/cancel', auth, guard('purchase_orders', 'write'), async (req, res) => purchaseAction(req, res, function* (id) {
  const po = yield* lockPurchaseOrder(id);
  if (!['osnutek', 'poslano', 'delno_prejeto'].includes(po.status)) throw poFail(409, 'Preklicati je mogoče le odprto naročilnico.');
  yield { sql: "UPDATE purchase_orders SET status='preklicano' WHERE id=?", args: [id], method: 'run' };
  yield { sql: 'INSERT INTO activity (user_name, text) VALUES (?,?)', args: [req.user.name || '', `prekliče ostanek naročilnice ${po.number}`], method: 'run' };
  return yield* purchaseSnapshot(id);
}));

// ── čas montaže: začetek in konec (v2.6) ─────────────────────────────────────
const nowStamp = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

async function monterOwnEvent(req, ev) {
  if (req.user.role !== 'monter') return true;
  return String(ev.crew || '').toLowerCase().includes(String(req.user.name).toLowerCase());
}

app.post('/api/schedule/:id/start', auth, guard('time_entries', 'write'), async (req, res) => {
  const ev = await dbq.get('SELECT * FROM schedule WHERE id=?', req.params.id);
  if (!ev) return res.status(404).json({ error: 'Termin ni najden.' });
  if (!await monterOwnEvent(req, ev)) return res.status(403).json({ error: 'Ta termin ni vaš.' });
  const open = await dbq.get("SELECT * FROM time_entries WHERE schedule_id=? AND (ended_at IS NULL OR ended_at='') ORDER BY id DESC LIMIT 1", ev.id);
  if (open) return res.json({ ...open, running: true, existing: true });
  const crew = String((req.body && req.body.crew) || ev.crew || '').trim();
  const info = await dbq.run(`INSERT INTO time_entries (schedule_id, project_id, crew, started_at, note)
    VALUES (?,?,?,?,?)`, ev.id, ev.project_id, crew, nowStamp(), '');
  if (ev.status === 'planirano') await dbq.run("UPDATE schedule SET status='v_teku' WHERE id=?", ev.id);
  const row = await dbq.get('SELECT * FROM time_entries WHERE id=?', info.lastInsertRowid);
  await logActivity(req.user, `začne meriti čas na terminu »${ev.title}«`);
  res.status(201).json({ ...row, running: true });
});

app.post('/api/schedule/:id/stop', auth, guard('time_entries', 'write'), async (req, res) => {
  const ev = await dbq.get('SELECT * FROM schedule WHERE id=?', req.params.id);
  if (!ev) return res.status(404).json({ error: 'Termin ni najden.' });
  if (!await monterOwnEvent(req, ev)) return res.status(403).json({ error: 'Ta termin ni vaš.' });
  const open = await dbq.get("SELECT * FROM time_entries WHERE schedule_id=? AND (ended_at IS NULL OR ended_at='') ORDER BY id DESC LIMIT 1", ev.id);
  if (!open) return res.status(400).json({ error: 'Na tem terminu čas ni zagnan.' });
  const end = nowStamp();
  const minutes = Math.max(1, Math.round((new Date(end.replace(' ', 'T')) - new Date(String(open.started_at).replace(' ', 'T'))) / 60000));
  await dbq.run('UPDATE time_entries SET ended_at=?, minutes=? WHERE id=?', end, minutes, open.id);
  if (ev.status === 'v_teku') await dbq.run("UPDATE schedule SET status='planirano' WHERE id=?", ev.id);
  const row = await dbq.get('SELECT * FROM time_entries WHERE id=?', open.id);
  await logActivity(req.user, `zaključi merjenje časa na terminu »${ev.title}« (${(minutes / 60).toFixed(1).replace('.', ',')} h)`);
  res.json({ ...row, running: false, total_minutes: await dbq.get('SELECT COALESCE(SUM(minutes),0) m FROM time_entries WHERE schedule_id=?', ev.id).m });
});

app.post('/api/schedule/:id/notify', auth, guard('notifications', 'write'), async (req, res) => {
  const ev = await dbq.get('SELECT * FROM schedule WHERE id=?', req.params.id);
  if (!ev) return res.status(404).json({ error: 'Termin ni najden.' });
  const b = req.body || {};
  const channel = b.channel === 'email' ? 'email' : 'sms';
  const recipient = String(b.recipient || '').trim();
  const text = String(b.body || '').trim();
  const subject = channel === 'email' ? String(b.subject || '').trim() : '';
  if (!recipient) return res.status(400).json({ error: channel === 'sms' ? 'Vnesite telefonsko številko.' : 'Vnesite e-poštni naslov.' });
  if (text.length < 5) return res.status(400).json({ error: 'Sporočilo je prazno.' });
  if (text.length > 2000) return res.status(400).json({ error: 'Sporočilo je predolgo (največ 2000 znakov).' });

  const project = ev.project_id ? await dbq.get('SELECT * FROM projects WHERE id=?', ev.project_id) : null;
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const info = await dbq.run(`INSERT INTO notifications (schedule_id, project_id, client_id, channel, template, recipient,
      subject, body, status, error, sent_at, sent_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, 
    ev.id, ev.project_id || null, project ? project.client_id : null, channel, String(b.template || ''),
    recipient, subject, text, 'demo', '', now, req.user?.name || ''
  );
  const rec = await dbq.get('SELECT * FROM notifications WHERE id=?', info.lastInsertRowid);
  const result = await deliverNotification(rec);
  await dbq.run('UPDATE notifications SET status=?, error=? WHERE id=?', result.status, result.error || '', rec.id);
  await dbq.run("UPDATE schedule SET notified_at=?, notify_channel=? WHERE id=?", now, channel, ev.id);
  await logActivity(req.user, `obvesti stranko (${channel === 'sms' ? 'SMS' : 'e-pošta'}) o terminu »${ev.title}«${result.status === 'poslano' ? '' : ' — zabeleženo'}`);

  res.status(201).json({
    ...await dbq.get('SELECT * FROM notifications WHERE id=?', rec.id),
    delivered: result.status,
    schedule: await dbq.get('SELECT id, notified_at, notify_channel FROM schedule WHERE id=?', ev.id),
  });
});

// ── pošiljanje ponudbe stranki (e-pošta s povezavo do potrditve) ─────────────
app.post('/api/quotes/:id/send', auth, guard('quotes', 'write'), async (req, res) => {
  const q = await dbq.get('SELECT * FROM quotes WHERE id=?', req.params.id);
  if (!q) return res.status(404).json({ error: 'Ponudba ni najdena.' });
  const b = req.body || {};
  const client = q.client_id ? await dbq.get('SELECT * FROM clients WHERE id=?', q.client_id) : null;
  const project = q.project_id ? await dbq.get('SELECT * FROM projects WHERE id=?', q.project_id) : null;
  const recipient = String(b.recipient || (client && client.email) || '').trim();
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(recipient)) return res.status(400).json({ error: 'Vnesite veljaven e-poštni naslov prejemnika.' });

  // povezava za spletno potrditev (v2.1) — ustvari se ob prvem pošiljanju
  const tok = await ensureQuoteToken(q.id);
  if (!tok) return res.status(404).json({ error: 'Ponudba ni najdena.' });
  const items = JSON.parse(q.items || '[]');
  const total = quoteTotal(items);
  const subject = String(b.subject || `Ponudba ${q.number} – Roksal`).slice(0, 160);
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0];
  const host = (req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0];
  const url = `${proto}://${host}/potrditev.html?t=${tok}`;
  const body0 = String(b.body || '').trim() || [
    `Spoštovani${client ? ' ' + (client.contact || client.name) : ''},`,
    '',
    `pošiljamo vam povezavo do ponudbe ${q.number} za ${project ? project.title : 'vaše naročilo'} v skupni vrednosti ${total.toFixed(2).replace('.', ',')} €.`,
    q.valid_until ? `Ponudba velja do ${q.valid_until}.` : '',
    '',
    'Ponudbo lahko potrdite s klikom na povezavo spodaj (podpis s prstom ali miško):',
    url,
    '',
    'Za vsa vprašanja smo vam na voljo.',
    'Roksal d.o.o. · Ljubljanska cesta 24, 4000 Kranj · 04 201 55 20',
  ].filter((x) => x !== null).join('\n');
  if (body0.length < 10) return res.status(400).json({ error: 'Sporočilo je prazno.' });
  const body = messageWithLink(body0, url);
  if (body.length > 4000) return res.status(400).json({ error: 'Sporočilo je predolgo (največ 4000 znakov).' });

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const info = await dbq.run(`INSERT INTO notifications (schedule_id, project_id, client_id, channel, template, recipient,
      subject, body, status, error, sent_at, sent_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, 
    null, q.project_id || null, q.client_id || null, 'email', 'ponudba', recipient, subject, body, 'demo', '', now, req.user?.name || ''
  );
  const rec = await dbq.get('SELECT * FROM notifications WHERE id=?', info.lastInsertRowid);
  const result = await deliverNotification(rec);
  await dbq.run('UPDATE notifications SET status=?, error=? WHERE id=?', result.status, result.error || '', rec.id);
  if (result.status === 'poslano') await dbq.run("UPDATE quotes SET status=CASE WHEN status IN ('osnutek','poslano') THEN 'poslano' ELSE status END, sent_at=?, sent_to=? WHERE id=?", now, recipient, q.id);
  await logActivity(req.user, `${result.status === 'poslano' ? 'odda ponudniku' : 'zabeleži poskus'} ponudbe ${q.number} na ${recipient} (${result.status})`);

  res.status(201).json({
    quote: await dbq.get('SELECT * FROM quotes WHERE id=?', q.id),
    notification: await dbq.get('SELECT * FROM notifications WHERE id=?', rec.id),
    delivered: result.status,
    link: `/potrditev.html?t=${tok}`,
    token: tok,
  });
});

// ── hitre akcije ─────────────────────────────────────────────────────────────
// ── v3.36: račun iz ponudbe (in avansni račun iz odstotka) ──────────────────
// Ena pot, ena resnica: postavke se prepišejo iz ponudbe, osnova in DDV se
// izračunata iz njih, avans se odšteje na končnem računu. Nič se ne prepisuje.
app.post('/api/quotes/:id/invoice', auth, guard('invoices', 'create'), async (req, res) => {
  const q = await dbq.get('SELECT * FROM quotes WHERE id=?', req.params.id);
  if (!q) return res.status(404).json({ error: 'Ponudba ni najdena.' });
  if (String(q.status) !== 'sprejeto') {
    return res.status(409).json({ error: 'Račun lahko izdate le iz ponudbe s statusom »Sprejeto«.' });
  }
  const kind = String((req.body || {}).kind) === 'avans' ? 'avans' : 'racun';
  const quoteItems = invItemsParse(q.items);
  if (!quoteItems.length) return res.status(409).json({ error: 'Ponudba nima postavk — najprej jih vnesite v ponudbo.' });
  const quoteTotals = invTotals(quoteItems, 0);

  let items = quoteItems;
  let number = await nextInvoiceNumber();
  let advanceId = null;
  let advanceAmount = 0;
  let note = String((req.body || {}).note || '');
  let advPct = 0;
  let advEffRate = 0;

  if (kind === 'avans') {
    const pct = advPct = Math.max(1, Math.min(100, Number((req.body || {}).advance_pct) || 30));
    const gross = Math.round(quoteTotals.total * pct / 100 * 100) / 100;
    // efektivna stopnja ponudbe (pri enotni stopnji je točno 22 %)
    const eff = advEffRate = quoteTotals.base > 0 ? Math.round((quoteTotals.vat / quoteTotals.base) * 1000) / 10 : INV_VAT_DEFAULT;
    const net = Math.round((gross / (1 + eff / 100)) * 100) / 100;
    items = [{ desc: `Avans ${pct} % po ponudbi ${q.number}`, qty: 1, unit: 'kos', price: net, vat: eff }];
    note = note || `Avans ${pct} % od ${quoteTotals.total.toFixed(2).replace('.', ',')} € (z DDV). Avans se odšteje na končnem računu.`;
  } else {
    // plačan avans iz iste ponudbe se odšteje od končnega računa
    const adv = await dbq.get("SELECT * FROM invoices WHERE quote_id=? AND kind='avans' ORDER BY id DESC LIMIT 1", q.id);
    if (adv && String(adv.status) === 'placan' && Number(adv.amount) > 0) {
      advanceId = adv.id;
      advanceAmount = Number(adv.amount);
      note = note || `Odštet avans ${adv.number} (${advanceAmount.toFixed(2).replace('.', ',')} € z DDV).`;
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const dueDays = Math.max(0, Math.min(180, Number((req.body || {}).due_days) || 14));
  const due = new Date(Date.now() + dueDays * 86400000).toISOString().slice(0, 10);
  const totals = invTotals(items, 0);
  const factor = advanceAmount > 0 && totals.total > 0 ? (totals.total - Math.min(advanceAmount, totals.total)) / totals.total : 1;
  let base = Math.round(totals.base * factor * 100) / 100;
  let vat = Math.round(totals.vat * factor * 100) / 100;
  let amount = Math.round((base + vat) * 100) / 100;
  // Avans se izda na točno zaokrožen znesek iz odstotka: osnova in DDV se
  // poravnata tako, da seštevek zadene cent (brez 1-centnih razlik na dokumentu).
  if (kind === 'avans') {
    const gross = Math.round(quoteTotals.total * advPct / 100 * 100) / 100;
    const advBase = Math.round((gross / (1 + advEffRate / 100)) * 100) / 100;
    const advVat = Math.round((gross - advBase) * 100) / 100;
    if (gross > 0) { base = advBase; vat = advVat; amount = gross; }
  }

  const info = await dbq.run(
    `INSERT INTO invoices (project_id,client_id,number,amount,status,issued_date,due_date,kind,quote_id,items,discount_pct,base,vat_amount,note,advance_id,advance_amount)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    q.project_id || null, q.client_id || null, number, amount, 'izdan', today, due, kind, q.id,
    JSON.stringify(items), 0, base, vat, note, advanceId, Math.min(advanceAmount, totals.total));
  const row = await dbq.get('SELECT * FROM invoices WHERE id=?', info.lastInsertRowid);
  await logActivity(req.user, `${kind === 'avans' ? 'izda avansni račun' : 'izda račun'} »${number}« iz ponudbe ${q.number}`);
  res.status(201).json(withComputed('invoices', [row])[0]);
});

app.post('/api/invoices/:id/pay', auth, guard('invoices', 'write'), async (req, res) => {
  const before = await dbq.get('SELECT * FROM invoices WHERE id=?', req.params.id);
  if (!before) return res.status(404).json({ error: 'Račun ni najden.' });
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  // datum plačila se zapiše enkrat — kasnejši popravki ne prepišejo zgodovine
  await dbq.run("UPDATE invoices SET status='placan', paid_at=CASE WHEN paid_at IS NULL OR paid_at='' THEN ? ELSE paid_at END WHERE id=?", now, req.params.id);
  const row = await dbq.get('SELECT * FROM invoices WHERE id=?', req.params.id);
  await logActivity(req.user, `označi račun ${row.number} kot plačan`);
  const late = dayDelta(row.due_date);
  res.json({ ...row, lateDays: late !== null && late > 0 ? late : 0 });
});

// ── v3.37: opomnik za račun po lestvici (P1-3) ───────────────────────────────
app.get('/api/finance/config', auth, async (req, res) => {
  res.json({ review_url: REVIEW_URL(), company: COMPANY, dunning: INVOICE_DUNNING, ibanIsTest: COMPANY.ibanIsTest });
});

// ─── v3.41: nastavitve (podjetje, bančni podatki, številčenje, prag donosnosti) ─
// Berejo jih pisarna in računovodstvo; piše jih le administrator (podatki gredo
// na vsak dokument, zato ne smejo biti predmet vsakdanjega klikanja).
const SETTINGS_READ = ['admin', 'prodaja', 'racunovodja'];
app.get('/api/settings', auth, async (req, res) => {
  if (!SETTINGS_READ.includes(req.user.role)) return res.status(403).json({ error: 'Za to vlogo ni dovoljenja.' });
  await settings.refresh();
  applyCompany();
  res.json({
    values: settings.values(),
    sources: settings.sources(),
    meta: settings.DEFS.map((d) => ({ k: d.k, g: d.g, label: d.label, type: d.type, min: d.min, max: d.max, env: d.env || '', def: d.def, used: d.used || '' })),
    demoIban: settings.DEMO_IBAN,
    ibanIsTest: COMPANY.ibanIsTest,
    updated: settings.updated(),
  });
});
app.put('/api/settings', auth, async (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Nastavitve lahko spreminja le administrator — podatki gredo na vsak dokument.' });
  }
  const body = (req.body && req.body.values) || req.body || {};
  try {
    const r = await settings.save(body, req.user);
    applyCompany();
    if (r.changed.length) {
      const list = r.changed.map((c) => `${c.label} (${String(c.from) || '—'} → ${String(c.to) || '—'})`).join(', ');
      await logActivity(req.user, `spremeni nastavitve: ${list}`);
    }
    res.json({ ok: true, changed: r.changed, values: settings.values(), updated: r.updated });
  } catch (e) {
    if (e && e.status === 400) return res.status(400).json({ error: e.message, errors: e.errors || [] });
    throw e;
  }
});

app.post('/api/invoices/:id/remind', auth, guard('invoices', 'write'), async (req, res) => {
  const inv = await dbq.get('SELECT * FROM invoices WHERE id=?', req.params.id);
  if (!inv) return res.status(404).json({ error: 'Račun ni najden.' });
  if (String(inv.status) === 'placan') {
    return res.status(409).json({ error: 'Račun je že plačan — opomnika ni več smiselno pošiljati.' });
  }
  const client = inv.client_id ? await dbq.get('SELECT * FROM clients WHERE id=?', inv.client_id) : null;
  const b = req.body || {};
  const recipient = String(b.recipient || (client && client.email) || '').trim();
  if (!recipient) return res.status(400).json({ error: 'Stranka nima e-pošte — vnesite naslov.' });

  const info = invoiceDunning(inv);
  const level = Number(b.level) || info.next;
  if (![1, 2, 3].includes(level)) {
    return res.status(409).json({
      error: info.next ? `Izberite stopnjo opomnika (${info.next}).` : 'Za ta račun opomnik še ni na vrsti (rok še ni blizu).',
      next: info.next,
    });
  }
  if (level <= Number(inv.reminder_level || 0)) {
    return res.status(409).json({
      error: `Stopnja ${level} je že bila poslana ${String(inv.reminded_at || '').slice(0, 10)}. Naslednja je stopnja ${Number(inv.reminder_level || 0) + 1}.`,
      sent: Number(inv.reminder_level || 0),
    });
  }
  const subject = String(b.subject || invoiceReminderSubject(level, inv)).slice(0, 160);
  const bodyText = String(b.body || invoiceReminderText(level, inv));
  if (bodyText.length > 2000) return res.status(400).json({ error: 'Sporočilo je predolgo (največ 2000 znakov).' });
  const sms = `Roksal: račun ${inv.number}${Number(inv.amount) ? ` (${Number(inv.amount).toFixed(2).replace('.', ',')} €)` : ''} — ${level === 1 ? 'rok plačila se bliža' : level === 2 ? 'je zapadel' : 'še ni plačan'}. ${COMPANY.phone}`.slice(0, 300);

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const inserted = await dbq.run(`INSERT INTO notifications (schedule_id, project_id, client_id, channel, template, recipient,
      subject, body, status, error, sent_at, sent_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    null, inv.project_id || null, inv.client_id || null, 'email', `racun_opomnik_${level}`, recipient,
    subject, bodyText, 'demo', '', now, req.user?.name || '');
  const rec = await dbq.get('SELECT * FROM notifications WHERE id=?', inserted.lastInsertRowid);
  const result = await deliverNotification(rec);
  await dbq.run('UPDATE notifications SET status=?, error=? WHERE id=?', result.status, result.error || '', rec.id);
  // Stopnja se zabeleži ob uspešni oddaji ponudniku IN ob namestitvi brez pošte
  // (»demo«): takrat je sporočilo pripravljeno za ročno pošiljanje, opomnik pa je
  // vseeno opravljen — brez tega bi v namestitvi brez pošte lestvica obstala.
  const recorded = result.status === 'poslano' || result.status === 'demo';
  if (recorded) {
    await dbq.run('UPDATE invoices SET reminded_at=?, reminder_count=COALESCE(reminder_count,0)+1, reminder_level=? WHERE id=?', now, level, inv.id);
  }
  await logActivity(req.user, `${result.status === 'poslano' ? 'odda ponudniku' : 'zabeleži poskus'} opomnika ${level}. stopnje za račun ${inv.number} (${result.status})`);
  const fresh = await dbq.get('SELECT * FROM invoices WHERE id=?', inv.id);
  res.status(201).json({
    ok: true, kind: 'opomnik', level, label: (INVOICE_DUNNING.find((d) => d.level === level) || {}).label || '',
    recipient, subject, body: bodyText, sms, delivered: result.status, recorded, channel: mailChannel(),
    error: result.error || '', invoice: fresh, dunning: invoiceDunning(fresh),
    notification: await dbq.get('SELECT * FROM notifications WHERE id=?', rec.id),
  });
});

// ── v3.37: prošnja za oceno po plačilu (P2-8) ───────────────────────────────
app.post('/api/invoices/:id/review', auth, guard('invoices', 'write'), async (req, res) => {
  const inv = await dbq.get('SELECT * FROM invoices WHERE id=?', req.params.id);
  if (!inv) return res.status(404).json({ error: 'Račun ni najden.' });
  if (String(inv.status) !== 'placan') {
    return res.status(409).json({ error: 'Prošnjo za oceno pošljite po plačilu računa — tako ne pride pred računom.' });
  }
  const client = inv.client_id ? await dbq.get('SELECT * FROM clients WHERE id=?', inv.client_id) : null;
  const b = req.body || {};
  const recipient = String(b.recipient || (client && client.email) || '').trim();
  if (!recipient) return res.status(400).json({ error: 'Stranka nima e-pošte — vnesite naslov.' });
  const link = String(b.link || REVIEW_URL()).trim();
  if (!link) return res.status(400).json({ error: 'Povezava do ocen še ni nastavljena — vnesite jo (nastavitev GOOGLE_REVIEW_URL ali ročni vnos).' });
  if (!/^https?:\/\/[^\s]+$/i.test(link)) return res.status(400).json({ error: 'Povezava do ocen mora biti naslov http(s).' });
  const name = String((client && client.name) || '').trim();
  const subject = String(b.subject || 'Kako vam je bila všeč izvedba?').slice(0, 160);
  const bodyText = String(b.body || [
    'Pozdravljeni' + (name ? ` ${name}` : '') + ',',
    '',
    'hvala za zaupanje in za plačilo računa. Upamo, da ste z izvedbo zadovoljni.',
    'Če si vzamete minuto, nam z oceno pomagate, da nas najdejo tudi drugi:',
    link,
    '',
    'Če s čim niste zadovoljni, nam raje pišite na ' + COMPANY.email + ' — radi pridemo pogledat in uredimo.',
    '',
    'Lep dan,',
    COMPANY.name,
    `${COMPANY.phone} · ${COMPANY.email}`,
  ].filter((l) => l !== '').join('\n'));
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const inserted = await dbq.run(`INSERT INTO notifications (schedule_id, project_id, client_id, channel, template, recipient,
      subject, body, status, error, sent_at, sent_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    null, inv.project_id || null, inv.client_id || null, 'email', 'ocena', recipient,
    subject, bodyText, 'demo', '', now, req.user?.name || '');
  const rec = await dbq.get('SELECT * FROM notifications WHERE id=?', inserted.lastInsertRowid);
  const result = await deliverNotification(rec);
  await dbq.run('UPDATE notifications SET status=?, error=? WHERE id=?', result.status, result.error || '', rec.id);
  const recorded = result.status === 'poslano' || result.status === 'demo';
  if (recorded) await dbq.run('UPDATE invoices SET review_sent_at=? WHERE id=?', now, inv.id);
  await logActivity(req.user, `${result.status === 'poslano' ? 'odda ponudniku' : 'zabeleži poskus'} prošnje za oceno ob računu ${inv.number} (${result.status})`);
  res.status(201).json({
    ok: true, kind: 'ocena', recipient, subject, body: bodyText, link,
    delivered: result.status, channel: mailChannel(), error: result.error || '',
    review_sent_at: recorded ? now : '',
    notification: await dbq.get('SELECT * FROM notifications WHERE id=?', rec.id),
  });
});

// ── v3.37: izkaz stranke in plačilna disciplina (P1-4) ─────────────────────
app.get('/api/clients/:id/statement', auth, guard('invoices', 'read'), async (req, res) => {
  const client = await dbq.get('SELECT * FROM clients WHERE id=?', req.params.id);
  if (!client) return res.status(404).json({ error: 'Stranka ni najdena.' });
  const rows0 = await dbq.all('SELECT * FROM invoices WHERE client_id=? ORDER BY issued_date, id', client.id);
  const rows = rows0.map((i) => {
    const paid = String(i.status) === 'placan';
    const paaAt = String(i.paid_at || '').slice(0, 10);
    const due = String(i.due_date || '').slice(0, 10);
    const overdue = paid ? 0 : Math.max(0, dayDelta(i.due_date) || 0);
    const d = invoiceDunning(i);
    return {
      id: i.id, number: i.number, kind: i.kind === 'avans' ? 'avans' : 'racun',
      issued_date: i.issued_date || '', due_date: i.due_date || '', paid_at: paaAt,
      amount: Math.round(Number(i.amount || 0) * 100) / 100, status: i.status,
      paid, overdue, next_level: d.next, reminders: Number(i.reminder_count || 0),
      // plačano pravočasno? (primerja se datum plačila z rokom)
      on_time: paid ? Boolean(paaAt && due && paaAt <= due) : null,
      days_to_pay: paid && paaAt ? Math.max(0, (Date.parse(paaAt + 'T00:00:00Z') - Date.parse(String(i.issued_date || '').slice(0, 10) + 'T00:00:00Z')) / 86400000) : null,
    };
  });
  const open = rows.filter((r) => !r.paid);
  const paidRows = rows.filter((r) => r.paid);
  const sum = (list) => Math.round(list.reduce((a, r) => a + r.amount, 0) * 100) / 100;
  const dpp = paidRows.filter((r) => r.days_to_pay !== null).map((r) => r.days_to_pay);
  const onTimeKnown = paidRows.filter((r) => r.on_time !== null);
  res.json({
    client: { id: client.id, name: client.name, address: client.address || '', city: client.city || '', tax_no: client.tax_no || '', email: client.email || '' },
    today: new Date().toISOString().slice(0, 10),
    summary: {
      izdanih: rows.length,
      skupaj: sum(rows),
      placano: sum(paidRows),
      odprto: sum(open),
      zapadlo: sum(open.filter((r) => r.overdue > 0)),
      zapadloRacunov: open.filter((r) => r.overdue > 0).length,
      opomini: rows.reduce((a, r) => a + r.reminders, 0),
      opomnikiZdaj: open.filter((r) => r.next_level > 0).length,
      povprecnoDni: dpp.length ? Math.round((dpp.reduce((a, b) => a + b, 0) / dpp.length) * 10) / 10 : null,
      natancnost: onTimeKnown.length ? Math.round((onTimeKnown.filter((r) => r.on_time).length / onTimeKnown.length) * 100) : null,
      najdaljsaZamuda: open.reduce((m, r) => Math.max(m, r.overdue), 0),
    },
    rows,
  });
});

app.post('/api/materials/:id/adjust', auth, guard('materials', 'write'), async (req, res) => {
  const { delta, request_key: key } = req.body || {};
  const id = Number(req.params.id), n = Number(delta);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(404).json({ error: 'Material ni najden.' });
  if (delta === '' || delta === null || delta === undefined || !Number.isFinite(n) || n === 0)
    return res.status(400).json({ error: 'Vnesite veljavno neničelno spremembo zaloge.' });
  if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{16,100}$/.test(key))
    return res.status(400).json({ error: 'Manjka ključ popravka. Osvežite aplikacijo in poskusite znova.' });
  const fail = (status, message) => Object.assign(new Error(message), { status });
  try {
    const row = await db.transactionSteps(function* () {
      const inserted = yield { sql: 'INSERT INTO stock_adjustments (request_key,material_id,user_id,user_name,delta) VALUES (?,?,?,?,?) ON CONFLICT (request_key) DO NOTHING', args: [key, id, req.user.id || null, req.user.name || '', n], method: 'run' };
      if (!inserted.changes) {
        const prior = yield { sql: 'SELECT * FROM stock_adjustments WHERE request_key=?', args: [key] };
        if (!prior || Number(prior.material_id) !== id || Number(prior.delta) !== n || Number(prior.user_id) !== Number(req.user.id)) throw fail(409, 'Ključ popravka je že uporabljen za druge podatke.');
        if (!prior.response_json) throw fail(409, 'Rezultat popravka ni potrjen.');
        return JSON.parse(prior.response_json);
      }
      // Pogojni UPDATE je atomaren; ne prikrije nezadostne zaloge z 0.
      const change = yield { sql: 'UPDATE materials SET stock=stock+? WHERE id=? AND stock+?>=0', args: [n, id, n], method: 'run' };
      if (!change.changes) {
        const existing = yield { sql: 'SELECT id FROM materials WHERE id=?', args: [id] };
        if (!existing) throw fail(404, 'Material ni najden.');
        throw fail(409, 'Sprememba bi povzročila negativno zalogo. Osvežite stanje in preverite količino.');
      }
      const material = yield { sql: 'SELECT * FROM materials WHERE id=?', args: [id] };
      const after = Number(material.stock), before = after - n;
      yield { sql: 'UPDATE stock_adjustments SET before_stock=?,after_stock=?,response_json=? WHERE request_key=?', args: [before, after, JSON.stringify(material), key], method: 'run' };
      yield { sql: 'INSERT INTO activity (user_name,text) VALUES (?,?)', args: [req.user.name || '', `popravi zalogo ${material.name}: ${before} → ${after} ${material.unit || ''}`], method: 'run' };
      return material;
    });
    res.json((await scopeRows('materials', [row], req))[0]);
  } catch (err) { if (err.status) return res.status(err.status).json({ error: err.message }); throw err; }
});

// ── Iteracija 3 (B14/B15): rezervacija materiala za termin in poraba ob montaži ──
const RSV_ACTIVE = ["'rezervirano'", "'izdano'"].join(',');

app.get('/api/reservations', auth, guard('reservations', 'read'), async (req, res) => {
  let rows;
  if (req.query.schedule_id) {
    rows = await dbq.all(`SELECT r.*, m.name AS material_name, m.unit AS material_unit
      FROM material_reservations r LEFT JOIN materials m ON m.id = r.material_id
      WHERE r.schedule_id = ? ORDER BY r.id DESC`, Number(req.query.schedule_id));
  } else {
    rows = await dbq.all(`SELECT r.*, m.name AS material_name, m.unit AS material_unit
      FROM material_reservations r LEFT JOIN materials m ON m.id = r.material_id
      ORDER BY r.id DESC`);
  }
  if (req.user.role === 'monter') {
    const mine = await dbq.all('SELECT id FROM schedule WHERE LOWER(crew) LIKE ?', `%${String(req.user.name || '').toLowerCase()}%`);
    const ids = new Set(mine.map((r) => Number(r.id)));
    rows = rows.filter((r) => ids.has(Number(r.schedule_id)));
  }
  res.json(rows);
});

app.post('/api/reservations', auth, guard('reservations', 'write'), async (req, res) => {
  const b = req.body || {};
  const materialId = Number(b.material_id);
  const qty = Number(b.qty);
  if (!Number.isSafeInteger(materialId) || materialId <= 0) return res.status(400).json({ error: 'Izberite material iz zaloge.' });
  if (!Number.isFinite(qty) || qty <= 0) return res.status(400).json({ error: 'Količina mora biti pozitivna.' });
  const material = await dbq.get('SELECT * FROM materials WHERE id=?', materialId);
  if (!material) return res.status(404).json({ error: 'Material ni najden.' });
  const key = (typeof b.request_key === 'string' && /^[A-Za-z0-9_-]{16,100}$/.test(b.request_key))
    ? b.request_key
    : (RSV ? RSV.reserveKey('rsv', b.schedule_id, materialId, qty) : 'rsv-' + Date.now());
  const agg = await dbq.all(`SELECT material_id, SUM(qty) AS qty FROM material_reservations WHERE status IN (${RSV_ACTIVE}) GROUP BY material_id`);
  const reserved = (agg.find((r) => Number(r.material_id) === materialId) || {}).qty || 0;
  const check = RSV ? RSV.canReserve(material.stock, reserved, qty) : { ok: (material.stock || 0) - reserved >= qty, free: (material.stock || 0) - reserved };
  if (!check.ok) return res.status(409).json({ error: check.reason || 'Zaloga ne pokrije rezervacije.', available: check.free });

  try {
    const out = await db.transactionSteps(function* () {
      const ins = yield {
        sql: `INSERT INTO material_reservations (request_key,schedule_id,project_id,material_id,qty,unit,status,created_by,note)
              VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT (request_key) DO NOTHING`,
        args: [key, b.schedule_id || null, b.project_id || null, materialId, qty, material.unit || '',
          (RSV && RSV.STATUS.RESERVED) || 'rezervirano', req.user.name || '', b.note || ''], method: 'run',
      };
      if (!ins.changes) {
        const prior = yield { sql: 'SELECT * FROM material_reservations WHERE request_key=?', args: [key] };
        return { cached: true, row: prior };
      }
      const row = yield { sql: 'SELECT * FROM material_reservations WHERE request_key=?', args: [key] };
      yield { sql: 'INSERT INTO activity (user_name,text) VALUES (?,?)', args: [req.user.name || '', `rezervacija ${qty} ${material.unit || ''} → ${material.name}`], method: 'run' };
      return { cached: false, row };
    });
    res.json(out.row);
  } catch (err) { if (err.status) return res.status(err.status).json({ error: err.message }); throw err; }
});

app.post('/api/reservations/:id/release', auth, guard('reservations', 'write'), async (req, res) => {
  const id = Number(req.params.id);
  try {
    const row = await db.transactionSteps(function* () {
      const current = yield { sql: 'SELECT * FROM material_reservations WHERE id=?', args: [id] };
      if (!current) throw Object.assign(new Error('Rezervacija ni najdena.'), { status: 404 });
      if (current.status === (RSV && RSV.STATUS.CONSUMED)) throw Object.assign(new Error('Porabljene rezervacije ni mogoče sprostiti.'), { status: 409 });
      yield { sql: "UPDATE material_reservations SET status='sproščeno' WHERE id=?", args: [id], method: 'run' };
      yield { sql: 'INSERT INTO activity (user_name,text) VALUES (?,?)', args: [req.user.name || '', `sproščena rezervacija #${id}`], method: 'run' };
      return yield { sql: 'SELECT * FROM material_reservations WHERE id=?', args: [id] };
    });
    res.json(row);
  } catch (err) { if (err.status) return res.status(err.status).json({ error: err.message }); throw err; }
});

app.post('/api/reservations/:id/consume', auth, guard('reservations', 'write'), async (req, res) => {
  const id = Number(req.params.id);
  try {
    const out = await db.transactionSteps(function* () {
      const current = yield { sql: 'SELECT * FROM material_reservations WHERE id=?', args: [id] };
      if (!current) throw Object.assign(new Error('Rezervacija ni najdena.'), { status: 404 });
      if (current.status === (RSV && RSV.STATUS.CONSUMED)) return { cached: true, row: current };
      const delta = RSV ? RSV.stockDelta(current, 'consume') : -(Number(current.qty) || 0);
      const change = yield { sql: 'UPDATE materials SET stock=stock+? WHERE id=? AND stock+?>=0', args: [delta, current.material_id, delta], method: 'run' };
      if (!change.changes) throw Object.assign(new Error('Poraba bi povzročila negativno zalogo. Preverite stanje materiala.'), { status: 409 });
      const adjustKey = current.request_key + '-poraba';
      yield {
        sql: `INSERT INTO stock_adjustments (request_key,material_id,user_id,user_name,delta)
              VALUES (?,?,?,?,?) ON CONFLICT (request_key) DO NOTHING`,
        args: [adjustKey, current.material_id, req.user.id || null, req.user.name || '', delta], method: 'run',
      };
      yield { sql: "UPDATE material_reservations SET status='porabljeno', consumed_at=datetime('now') WHERE id=?", args: [id], method: 'run' };
      yield { sql: 'INSERT INTO activity (user_name,text) VALUES (?,?)', args: [req.user.name || '', `poraba rezervacije #${id} (${Math.abs(delta)} kos enote)`], method: 'run' };
      return { cached: false, row: yield { sql: 'SELECT * FROM material_reservations WHERE id=?', args: [id] } };
    });
    res.json(out.row);
  } catch (err) { if (err.status) return res.status(err.status).json({ error: err.message }); throw err; }
});

// ── v3.79: priloge načrta (STEP / DXF / PDF / JSON) ─────────────────────────
// Namizna SOMA izdela datoteke; pisarna jih priloži k RISBI in reviziji, pri
// kateri so nastale. Priloga ne spremeni risbe ali izračuna — je zapis, kaj je
// kdo pri kateri reviziji izdelal, da se ve, ali se ujema s trenutno risbo.
const DRAWING_FILE_KINDS = {
  step: ['step', 'stp'],
  stl: ['stl'],
  '3mf': ['3mf'],
  dxf: ['dxf'],
  pdf: ['pdf'],
  json: ['json'],
  image: ['png', 'jpg', 'jpeg', 'webp'],
};
const DRAWING_FILE_MAX = 6 * 1024 * 1024; // 6 MB po datoteki (base64 gre skozi JSON)

function drawingFileKind(name) {
  const ext = String(name || '').toLowerCase().split('.').pop();
  const kind = Object.keys(DRAWING_FILE_KINDS).find((k) => DRAWING_FILE_KINDS[k].includes(ext));
  return kind || null;
}

// Tabela se ustvari ob prvi uporabi — migracije obstoječih tabel se ne dotaknemo.
let drawingFilesReady = null;
function ensureDrawingFiles() {
  if (drawingFilesReady) return drawingFilesReady;
  const sql = process.env.DATABASE_URL
    ? `CREATE TABLE IF NOT EXISTS drawing_files (
         id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
         drawing_id integer NOT NULL,
         rev integer NOT NULL DEFAULT 1,
         kind text NOT NULL DEFAULT 'other',
         name text NOT NULL,
         mime text NOT NULL DEFAULT '',
         size integer NOT NULL DEFAULT 0,
         data text NOT NULL,
         uploaded_by text NOT NULL DEFAULT '',
         handoff text NOT NULL DEFAULT '',
         created_at text NOT NULL DEFAULT to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS'))`
    : `CREATE TABLE IF NOT EXISTS drawing_files (
         id INTEGER PRIMARY KEY AUTOINCREMENT,
         drawing_id INTEGER NOT NULL,
         rev INTEGER NOT NULL DEFAULT 1,
         kind TEXT NOT NULL DEFAULT 'other',
         name TEXT NOT NULL,
         mime TEXT DEFAULT '',
         size INTEGER NOT NULL DEFAULT 0,
         data TEXT NOT NULL,
         uploaded_by TEXT DEFAULT '',
         handoff TEXT DEFAULT '',
         created_at TEXT NOT NULL DEFAULT (datetime('now')))`;
  drawingFilesReady = Promise.resolve(dbq.exec(sql))
    // v3.87: podpis paketa ob prilogi — na obstoječih bazah stolpec dodamo;
    // če že je, baza javi napako in jo namenoma prezremo (sprememba je aditivna)
    .then(() => dbq.exec("ALTER TABLE drawing_files ADD COLUMN handoff text DEFAULT ''").catch(() => {}))
    .catch((e) => { drawingFilesReady = null; throw e; });
  return drawingFilesReady;
}

app.get('/api/drawings/:id/files', auth, async (req, res) => {
  if (!canCad(req, res)) return;
  await ensureDrawingFiles();
  const id = Number(req.params.id);
  const drawing = await dbq.get('SELECT id, rev FROM drawings WHERE id=?', id);
  if (!drawing) return res.status(404).json({ error: 'Te risbe ni.' });
  const rows = await dbq.all(
    'SELECT id, rev, kind, name, mime, size, uploaded_by, handoff, created_at FROM drawing_files WHERE drawing_id=? ORDER BY id DESC', id);
  res.json({ drawing_id: id, rev: Number(drawing.rev) || 1, files: rows });
});

app.post('/api/drawings/:id/files', auth, async (req, res) => {
  if (!canCadWrite(req, res)) return;
  await ensureDrawingFiles();
  const id = Number(req.params.id);
  const drawing = await dbq.get('SELECT id, rev FROM drawings WHERE id=?', id);
  if (!drawing) return res.status(404).json({ error: 'Te risbe ni.' });
  const name = String((req.body && req.body.name) || '').trim().slice(0, 160);
  const data = String((req.body && req.body.data) || '');
  if (!name) return res.status(400).json({ error: 'Manjka ime datoteke.' });
  const kind = drawingFileKind(name);
  if (!kind) {
    return res.status(400).json({
      error: 'Ta vrsta datoteke ne gre k načrtu. Dovoljeno: STEP/STP, STL, 3MF, DXF, PDF, JSON, slika.',
    });
  }
  if (!data) return res.status(400).json({ error: 'Datoteka je prazna.' });
  let buf;
  try { buf = Buffer.from(data, 'base64'); } catch (e) { buf = null; }
  if (!buf || !buf.length) return res.status(400).json({ error: 'Vsebine datoteke ni bilo mogoče prebrati (base64).' });
  if (buf.length > DRAWING_FILE_MAX) {
    return res.status(413).json({ error: 'Datoteka je večja od 6 MB. Velike modele shranite v mapi projekta in priložite le povzetek.' });
  }
  // revizija se zabeleži po risbi na strežniku, ne po tem, kar pošlje odjemalec
  const rev = Number(drawing.rev) || 1;
  const mime = String((req.body && req.body.mime) || '').slice(0, 100) || 'application/octet-stream';
  // v3.87: podpis paketa, iz katerega je model nastal — obliko preverimo, da v bazo
  // ne gre kar koli; brez podpisa je priloga še vedno veljavna, le označena
  const handoff = String((req.body && req.body.handoff) || '').trim().slice(0, 64);
  const handoffOk = /^RH-\d+-R\d+-[0-9a-f]{8}$/.test(handoff) ? handoff : '';
  const r = await dbq.run(
    'INSERT INTO drawing_files (drawing_id, rev, kind, name, mime, size, data, uploaded_by, handoff) VALUES (?,?,?,?,?,?,?,?,?)',
    id, rev, kind, name, mime, buf.length, data, (req.user && req.user.name) || '', handoffOk);
  res.status(201).json({
    ok: true, id: Number(r.lastInsertRowid) || null, rev, kind, name, size: buf.length, handoff: handoffOk,
    warning: kind === 'step' ? 'STEP je priloga; Roksalov izračun se s tem ne spremeni.' : '',
  });
});

app.get('/api/drawings/:id/files/:fileId', auth, async (req, res) => {
  if (!canCad(req, res)) return;
  await ensureDrawingFiles();
  const row = await dbq.get('SELECT * FROM drawing_files WHERE id=? AND drawing_id=?',
    Number(req.params.fileId), Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'Te priloge ni.' });
  const buf = Buffer.from(String(row.data || ''), 'base64');
  // ime za prenos naj bo ASCII, sicer brskalnik ime zavrže
  const safe = String(row.name || 'priloga').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.\- ]+/g, '_');
  res.setHeader('Content-Type', row.mime || 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${safe}"`);
  res.send(buf);
});

app.delete('/api/drawings/:id/files/:fileId', auth, async (req, res) => {
  if (!canCadWrite(req, res)) return;
  await ensureDrawingFiles();
  const row = await dbq.get('SELECT id, name FROM drawing_files WHERE id=? AND drawing_id=?',
    Number(req.params.fileId), Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'Te priloge ni.' });
  await dbq.run('DELETE FROM drawing_files WHERE id=?', row.id);
  res.json({ ok: true, removed: row.name });
});

// ── SPA fallback ─────────────────────────────────────────────────────────────
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

// ── obravnava napak ─────────────────────────────────────────────────────────
// Ne razkrivamo vsebine zahtevka ali internih napak v odgovoru. Tudi znane
// napake razčlenjevalnika ostanejo napake odjemalca, ne lažni strežniški 500.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Neveljaven zapis JSON.' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Zahtevek je prevelik.' });
  // v3.38: preverjanja vnosa (npr. fotografija računa) vržejo napako s statusom —
  // uporabnik mora dobiti razlog, ne splošne strežniške napake.
  if (err && err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: err.message });
  console.error('strežnik:', err && err.message ? err.message : err);
  return res.status(500).json({ error: 'Napaka na strežniku. Poskusite znova.' });
});

// Na Vercelu (in drugih brezstrežniških okoljih) aplikacijo izvozimo —
// poslušalca tam prevzame platforma. Lokalno in na VPS tečemo kot običajno.
if (process.env.VERCEL) {
  module.exports = app;
} else {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🏗️  Roksal strežnik teče na http://0.0.0.0:${PORT}`);
    console.log(`   Baza: ${process.env.DATABASE_URL ? 'PostgreSQL (Neon)' : 'SQLite (lokalna datoteka)'}`);
    console.log('   Prijava: rok@roksal.si / demo123\n');
  });
}
