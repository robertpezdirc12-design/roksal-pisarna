#!/usr/bin/env node
// ── Prenos podatkov iz lokalne SQLite baze v PostgreSQL (Neon) ──────────────
// Zagon: DATABASE_URL="postgresql://…" node scripts/pg-import.js
// Ustvari tabele (pg-schema.sql) in prepiše vse vrstice. Id-ji se ohranijo,
// ker se vrstice prenesejo po vrstnem redu in z enakimi vrednostmi.
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const { Pool } = require('pg');

const ROOT = path.resolve(__dirname, '..');
const SQLITE = process.env.SQLITE_PATH || path.join(ROOT, 'data', 'roksal.db');
const URL = process.env.DATABASE_URL;
if (!URL) { console.error('Manjka DATABASE_URL.'); process.exit(1); }

const pool = new Pool({
  connectionString: URL,
  ssl: /neon\.tech|sslmode=require/.test(URL) ? { rejectUnauthorized: false } : undefined,
  max: 2,
});
const lite = new Database(SQLITE, { readonly: true });
const NUMERIC = /integer|real|numeric|double/i;

(async () => {
  await pool.query(fs.readFileSync(path.join(ROOT, 'pg-schema.sql'), 'utf8'));
  console.log('✓ shema pripravljena');

  const tables = lite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((t) => t.name);
  let total = 0;
  for (const table of tables) {
    const cols = lite.prepare(`PRAGMA table_info(${table})`).all();
    const rows = lite.prepare(`SELECT * FROM ${table} ORDER BY id`).all();
    await pool.query(`DELETE FROM ${table}`);
    if (!rows.length) { console.log(`  ${table}: 0`); continue; }
    const colsCsv = cols.map((c) => c.name).join(',');
    const placeholders = cols.map((_, i) => '$' + (i + 1)).join(',');
    const sql = `INSERT INTO ${table} (${colsCsv}) VALUES (${placeholders})`;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const row of rows) {
        const vals = cols.map((c) => {
          const v = row[c.name];
          if (c.name === 'id' || NUMERIC.test(c.type || '')) {
            return v === '' || v === null || v === undefined ? null : Number(v);
          }
          return v === null || v === undefined ? '' : v;
        });
        await client.query(sql, vals);
      }
      const maxId = rows.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0);
      if (maxId) await client.query(`SELECT setval(pg_get_serial_sequence('${table}','id'), ${maxId})`).catch(() => {});
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw new Error(`${table}: ${e.message}`);
    } finally {
      client.release();
    }
    total += rows.length;
    console.log(`  ${table}: ${rows.length}`);
  }
  console.log(`✓ prenesenih ${total} vrstic v ${tables.length} tabel`);
  await pool.end();
})().catch(async (e) => {
  console.error('✗', e.message);
  await pool.end().catch(() => {});
  process.exit(1);
});
