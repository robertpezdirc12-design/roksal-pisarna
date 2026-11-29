#!/usr/bin/env node
// Počisti sledi preizkusov v bazi (izbriše testne vnose, vrne stanja).
const { Pool } = require('pg');
const URL = process.env.DATABASE_URL;
if (!URL) { console.error('Manjka DATABASE_URL.'); process.exit(1); }
const pool = new Pool({ connectionString: URL, ssl: /neon\.tech|sslmode=require/.test(URL) ? { rejectUnauthorized: false } : undefined, max: 2 });

(async () => {
  const out = [];
  const steps = [
    ["DELETE FROM field_messages WHERE message LIKE '%test%' OR message LIKE '%PG test%'", 'testna sporočila'],
    ["DELETE FROM field_reports WHERE number LIKE 'MN-TEST%'", 'testne evidence'],
    ["UPDATE schedule SET status='planirano' WHERE id IN (1,2) AND status NOT IN ('planirano')", 'stanje terminov'],
    ["UPDATE materials SET stock=900 WHERE sku='DS-KOS'", 'zaloga DS-KOS'],
    ["UPDATE invoices SET status='izdan' WHERE id=4", 'račun 4'],
  ];
  for (const [sql, label] of steps) {
    const r = await pool.query(sql);
    out.push(`${label}: ${r.rowCount}`);
  }
  console.log(out.join(' | '));
  console.log('time_entries:', (await pool.query('SELECT count(*) c FROM time_entries')).rows[0].c);
  await pool.end();
})();
