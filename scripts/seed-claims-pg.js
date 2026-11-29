#!/usr/bin/env node
// v3.9: demo garancijske prijave + vračilo materiala v bazo (samo če je tabela prazna).
const { Pool } = require('pg');
const URL = process.env.DATABASE_URL;
if (!URL) { console.error('Manjka DATABASE_URL.'); process.exit(1); }
const pool = new Pool({ connectionString: URL, ssl: /neon\.tech|sslmode=require/.test(URL) ? { rejectUnauthorized: false } : undefined, max: 2 });

const day = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

(async () => {
  const year = new Date().getFullYear();
  const claims = await pool.query('SELECT count(*) c FROM warranty_claims');
  if (Number(claims.rows[0].c) === 0) {
    const p1 = (await pool.query("SELECT * FROM projects WHERE status='zakljuceno' AND kind IN ('terasa','napusc','fasada','pregradna') ORDER BY id DESC LIMIT 1")).rows[0]
      || (await pool.query("SELECT * FROM projects WHERE status='zakljuceno' ORDER BY id DESC LIMIT 1")).rows[0];
    const p2 = (await pool.query("SELECT * FROM projects WHERE status='zakljuceno' AND kind='ograja' ORDER BY id DESC LIMIT 1")).rows[0];
    if (p1) {
      await pool.query(`INSERT INTO warranty_claims (project_id, client_id, number, gl_number, date, kind, description, photos, status, resolution, resolved_at, resolved_by, created_by, created_at)
        VALUES ($1,$2,$3,$4,$5,'material',$6,'[]','v_obdelavi','','','','Nina Zupan', now() - interval '12 days')`,
        [p1.id, p1.client_id, `GP-${year}-001`, `GL-${year}-002`, day(12),
         'Na zaključnem robu obloge se je po nekaj mesecih dvignila deska — višina približno 7 mm. Prosimo za ogled.']);
    }
    if (p2) {
      await pool.query(`INSERT INTO warranty_claims (project_id, client_id, number, gl_number, date, kind, description, photos, status, resolution, resolved_at, resolved_by, created_by, created_at)
        VALUES ($1,$2,$3,$4,$5,'material',$6,'[]','resena',$7,$8,'Rok Sal','Nina Zupan', now() - interval '14 days')`,
        [p2.id, p2.client_id, `GP-${year}-002`, `GL-${year}-001`, day(14),
         'Po neurju je ena ograja popustila na pritrditvi ob stebru.',
         'Pritrditev ob stebru je bila obnovljena in ograja poravnana. Stranka je bila obveščena po e-pošti.', day(9)]);
    }
    console.log('✓ garancijske prijave:', (await pool.query('SELECT count(*) c FROM warranty_claims')).rows[0].c);
  } else {
    console.log('– prijave že obstajajo:', claims.rows[0].c);
  }

  const rets = await pool.query('SELECT count(*) c FROM material_returns');
  if (Number(rets.rows[0].c) === 0) {
    const sc = (await pool.query("SELECT * FROM schedule WHERE crew LIKE '%Igor%' ORDER BY date, time LIMIT 1")).rows[0];
    const mat = (await pool.query("SELECT * FROM materials WHERE sku='DS-KOS'")).rows[0]
      || (await pool.query('SELECT * FROM materials ORDER BY id LIMIT 1')).rows[0];
    if (sc && mat) {
      await pool.query(`INSERT INTO material_returns (project_id, material_id, name, qty, unit, status, note, created_by, created_at)
        VALUES ($1,$2,$3,$4,$5,'za_knjizenje',$6,'Igor Lozar', now() - interval '1 day')`,
        [sc.project_id, mat.id, mat.name, 6, mat.unit || 'kos', 'Ostanek od zaključka montaže — 6 kosov v originalni embalaži.']);
      console.log('✓ vračilo materiala: 1 (čaka na knjiženje)');
    }
  } else {
    console.log('– vračila že obstajajo:', rets.rows[0].c);
  }
  await pool.end();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
