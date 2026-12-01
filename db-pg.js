// ── Roksal · PostgreSQL (Neon) ──────────────────────────────────────────────
// Ista koda strežnika teče s SQLite (lokalno/namizno) in s PostgreSQL v oblaku.
// Ta datoteka doda tanek sloj, ki poskrbi za razlike v jeziku SQL:
//   • ? → $1, $2, …
//   • LIKE → ILIKE (SQLite primerja brez velikih/malih črk)
//   • date('now'), strftime(…), MAX(0, …) → ustrezne PostgreSQL funkcije
//   • INSERT … RETURNING id (namesto lastInsertRowid)
//
// Zakaj tako: poslovna logika ostane na enem mestu, razlika med bazama pa je
// skrita tukaj — namesto dveh kopij strežnika, ki se s časom razkrojita.

const { Pool, types } = require('pg');

// Števila naj pridejo kot števila (COUNT in SUM v PostgreSQL privzeto vmeta
// besedilo — v vmesniku bi se prikazalo »9« namesto 9, seštevanje pa bi šlo po nizih)
types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));   // int8
types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));   // numeric

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL ni nastavljen.');

const pool = new Pool({
  connectionString,
  ssl: /sslmode=require|neon\.tech/.test(connectionString) ? { rejectUnauthorized: false } : undefined,
  max: Number(process.env.PG_POOL_MAX || (process.env.VERCEL ? 2 : 8)),
  idleTimeoutMillis: 20000,
  connectionTimeoutMillis: 15000,
  keepAlive: true,
  // na povezavi, ki jo je zaprla platforma (serverless), ne padi
  allowExitOnIdle: true,
});

pool.on('error', (e) => console.warn('PG pool:', e.message));

// ── prevod SQLite → PostgreSQL ──────────────────────────────────────────────
function weekday0(base) {
  // SQLite »weekday 0«: naslednja nedelja (ali danes, če je že nedelja)
  const d = new Date(base);
  const add = (7 - d.getUTCDay()) % 7;
  d.setUTCDate(d.getUTCDate() + add);
  return d;
}
function ymd(d) {
  return d.toISOString().slice(0, 10);
}
function plusDays(d, n) {
  const x = new Date(d);
  x.setUTCDate(x.getUTCDate() + n);
  return x;
}

function translate(input) {
  let sql = String(input);
  const now = new Date();

  // datumi (SQLite) → PostgreSQL / izračunano v JS
  sql = sql.replace(/date\('now','weekday 0','-6 days'\)/g, `'${ymd(plusDays(weekday0(now), -6))}'`);
  sql = sql.replace(/date\('now','weekday 0','\+1 day'\)/g, `'${ymd(plusDays(weekday0(now), 1))}'`);
  sql = sql.replace(/date\('now','\+(\d+) days?'\)/g, (m, n) => `'${ymd(plusDays(now, Number(n)))}'`);
  sql = sql.replace(/date\('now','-(\d+) days?'\)/g, (m, n) => `'${ymd(plusDays(now, -Number(n)))}'`);
  sql = sql.replace(/date\('now'\)/g, `to_char(current_date,'YYYY-MM-DD')`);
  sql = sql.replace(/strftime\('%Y-%m'\s*,\s*'now'\)/g, `to_char(current_date,'YYYY-MM')`);
  sql = sql.replace(/strftime\('%Y-%m'\s*,\s*([A-Za-z_][\w.]*)\)/g, `substr($1,1,7)`);
  sql = sql.replace(/datetime\('now'\)/g, 'now()');
  sql = sql.replace(/MAX\(0,/g, 'GREATEST(0,');

  // LIKE je v SQLite brez velikih/malih črk → ILIKE
  sql = sql.replace(/(\s)LIKE(\s)/g, '$1ILIKE$2');

  // ? → $1, $2 … (samo zunaj nizov)
  let out = '';
  let n = 0;
  let i = 0;
  while (i < sql.length) {
    const c = sql[i];
    if (c === "'") {
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === "'" && sql[j + 1] === "'") { j += 2; continue; }
        if (sql[j] === "'") break;
        j += 1;
      }
      out += sql.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (c === '?') {
      n += 1;
      out += '$' + n;
      i += 1;
      continue;
    }
    out += c;
    i += 1;
  }
  return { text: out, count: n };
}

function normalizeParams(args) {
  return args.map((v) => {
    if (v === undefined || v === null) return null;
    if (typeof v === 'boolean') return v;
    if (v instanceof Date) return v.toISOString().slice(0, 19).replace('T', ' ');
    if (typeof v === 'object') return JSON.stringify(v);
    return v;
  });
}

async function query(sql, args) {
  const { text } = translate(sql);
  return pool.query(text, normalizeParams(args || []));
}

const prepare = (sql) => ({
  async all(...args) {
    const res = await query(sql, args);
    return res.rows;
  },
  async get(...args) {
    const res = await query(sql, args);
    return res.rows[0] || undefined;
  },
  async run(...args) {
    let statement = sql;
    const isInsert = /^\s*insert\s/i.test(statement);
    // RETURNING id doda le, kadar ga klicatelj ne določi sam IN tabela ni brez id
    // (INSERT … ON CONFLICT je tipično za tabele s poslovnim ključem, npr. settings)
    if (isInsert && !/returning/i.test(statement) && !/on\s+conflict/i.test(statement)) {
      statement = statement + ' RETURNING id';
    }
    const res = await query(statement, args);
    return {
      changes: res.rowCount || 0,
      lastInsertRowid: res.rows[0] ? res.rows[0].id : undefined,
    };
  },
});

async function exec(sql) {
  await pool.query(sql);
}

module.exports = {
  driver: 'pg',
  transactionSteps: async (makeSteps) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const gen = makeSteps();
      let step = gen.next();
      while (!step.done) {
        const { sql, args = [], method = 'get' } = step.value;
        let text = translate(sql).text;
        if (method === 'run' && /^\s*insert\s/i.test(text) && !/returning/i.test(text)) text += ' RETURNING id';
        const result = await client.query(text, normalizeParams(args));
        const value = method === 'get' ? result.rows[0] : method === 'all' ? result.rows : { changes: result.rowCount, lastInsertRowid: result.rows[0]?.id };
        step = gen.next(value);
      }
      await client.query('COMMIT');
      return step.value;
    } catch (err) {
      try { await client.query('ROLLBACK'); } catch (_) { /* preserve original error */ }
      throw err;
    } finally { client.release(); }
  },
  prepare,
  exec,
  query: (sql, args) => query(sql, args),
  pool,
};
