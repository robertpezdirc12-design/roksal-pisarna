// ─── Roksal · nastavitve (v3.41) ────────────────────────────────────────────
// Ena tabela ključ/vrednost, iz katere se berejo podatki podjetja, številčenje
// dokumentov in prag donosnosti. Vrstni red veljavnosti:
//   nastavitve v bazi  →  spremenljivka okolja  →  privzeta vrednost v kodi.
// Tako ostanejo obstoječe namestitve (COMPANY_* v okolju) nespremenjene, lastnik
// pa lahko vse od v3.41 popravi sam v zaslonu Nastavitve, brez razvijalca.
// Definicije polj so v public/settings-defs.js — ista datoteka velja v brskalniku.
const db = require('./store');
const defs = require('./public/settings-defs');

// enak vmesnik kot v server.js — deluje s SQLite in s PostgreSQL/Neon
const dbq = {
  all: (sql, ...p) => db.prepare(sql).all(...p),
  get: (sql, ...p) => db.prepare(sql).get(...p),
  run: (sql, ...p) => db.prepare(sql).run(...p),
};

const { DEFS, DEMO_IBAN, ibanOk, cleanIban, isDemoIban, checkValue } = defs;
const BY_KEY = {};
DEFS.forEach((d) => { BY_KEY[d.k] = d; });

let cache = {};          // samo vrednosti iz baze
let updated = { at: '', by: '' };
let readyPromise = null;

const envOf = (d) => (d.env ? String(process.env[d.env] || '').trim() : '');
const valueOf = (d) => {
  const db = String(cache[d.k] == null ? '' : cache[d.k]).trim();
  if (db !== '') return db;
  const env = envOf(d);
  if (env !== '') return env;
  return d.def;
};
const sourceOf = (d) => {
  const db = String(cache[d.k] == null ? '' : cache[d.k]).trim();
  if (db !== '') return 'nastavitve';
  if (envOf(d) !== '') return 'okolje';
  return 'privzeto';
};

function values() {
  const out = {};
  DEFS.forEach((d) => { out[d.k] = valueOf(d); });
  return out;
}
function sources() {
  const out = {};
  DEFS.forEach((d) => { out[d.k] = sourceOf(d); });
  return out;
}

// ── branje in pisanje ───────────────────────────────────────────────────────
async function load() {
  try {
    const rows = await dbq.all('SELECT key, value, updated_at, updated_by FROM settings');
    cache = {};
    let at = '', by = '';
    (rows || []).forEach((r) => {
      cache[r.key] = r.value;
      if (String(r.updated_at || '') > at) { at = String(r.updated_at); by = String(r.updated_by || ''); }
    });
    updated = { at, by };
  } catch (e) {
    // brez tabele (stara baza) aplikacija teče naprej s privzetimi vrednostmi
    cache = {};
    updated = { at: '', by: '' };
  }
  return values();
}
function ready() {
  if (!readyPromise) readyPromise = load().catch(() => values());
  return readyPromise;
}
function refresh() { readyPromise = load().catch(() => values()); return readyPromise; }

async function save(patch, user) {
  const body = patch && typeof patch === 'object' ? patch : {};
  const errors = [];
  const clean = {};
  const unknown = [];
  Object.keys(body).forEach((k) => {
    const d = BY_KEY[k];
    // neznanega ključa ne spustimo tiho — pomeni, da sta stran in strežnik različnih
    // različic; tiha izguba vnosa je slabša od zavrnitve
    if (!d) { unknown.push(k); return; }
    const msg = checkValue(d, body[k]);
    if (msg) errors.push({ key: k, label: d.label, error: msg });
    else clean[k] = String(body[k] == null ? '' : body[k]).trim();
  });
  if (unknown.length) {
    const e = new Error(`Te nastavitve strežnik ne pozna: ${unknown.join(', ')} — osvežite stran (Ctrl+Shift+R), da se naloži ista različica.`);
    e.status = 400;
    e.errors = unknown.map((k) => ({ key: k, label: k, error: 'neznana nastavitev' }));
    throw e;
  }
  if (errors.length) {
    const e = new Error(errors.map((x) => `${x.label}: ${x.error}`).join(' '));
    e.status = 400;
    e.errors = errors;
    throw e;
  }
  const before = values();
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const who = (user && (user.name || user.email)) || '';
  for (const k of Object.keys(clean)) {
    const d = BY_KEY[k];
    // vrednost, enaka okolju ali privzeti, se ne shranjuje — sicer bi prvi »Shrani«
    // v bazo zapisal vse privzete vrednosti in bi poznejša sprememba COMPANY_* v okolju
    // tiho prenehala veljati
    const fallback = String(envOf(d) || d.def);
    if (clean[k] === '' || clean[k] === fallback) {
      // prazno polje = vrni se na vrednost iz okolja oz. privzeto
      await dbq.run('DELETE FROM settings WHERE key=?', k);
    } else if (process.env.DATABASE_URL) {
      // RETURNING key je tu zato, ker sloj PostgreSQL sicer sam doda »RETURNING id« —
      // tabela settings pa stolpca id nima (v3.41, ulovljeno s pg-smoke na Neonu)
      await dbq.run(
        `INSERT INTO settings (key, value, updated_at, updated_by) VALUES (?,?,?,?)
         ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=EXCLUDED.updated_at, updated_by=EXCLUDED.updated_by
         RETURNING key`,
        k, clean[k], now, who);
    } else {
      await dbq.run(
        `INSERT INTO settings (key, value, updated_at, updated_by) VALUES (?,?,?,?)
         ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at, updated_by=excluded.updated_by
         RETURNING key`,
        k, clean[k], now, who);
    }
  }
  await refresh();
  const after = values();
  const changed = Object.keys(clean).filter((k) => String(before[k]) !== String(after[k]));
  return { changed: changed.map((k) => ({ key: k, label: BY_KEY[k].label, from: before[k], to: after[k] })), updated };
}

module.exports = {
  DEFS, DEMO_IBAN, cleanIban, ibanOk, isDemoIban, checkValue,
  values, sources, updated: () => updated, load, ready, refresh, save,
};
