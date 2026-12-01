// ── Roksal · polnjenje tabele profilov (F1) ────────────────────────────────
// V bazo vpiše manjkajoče profile iz `profiles-seed.js`. Kar je v bazi že,
// pusti pri miru — popravljene cene in dolžine palic so lastnikove, ne naše,
// in jih migracija ne sme prepisati (to je razlika med semenom in resnico).
//
// Uporaba:
//   node scripts/profiles-seed.js                                   (SQLite)
//   DATABASE_URL="$(cat ~/.keys/neon-conn-pooled)" node scripts/profiles-seed.js
const store = require('../store');
const SEED = require('../profiles-seed');

const dbq = {
  all: (sql, ...p) => store.prepare(sql).all(...p),
  get: (sql, ...p) => store.prepare(sql).get(...p),
  run: (sql, ...p) => store.prepare(sql).run(...p),
};
const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

(async () => {
  let added = 0; let kept = 0;
  for (const p of SEED) {
    // `ON CONFLICT DO NOTHING` namesto »najprej SELECT, potem INSERT«: kar je v
    // bazi, ostane nedotaknjeno (lastnikove cene so resnica), hkrati pa vpi
    // opravi baza sama — brez `RETURNING id`, ki ga tabela s poslovnim ključem
    // (`key`) nima.
    const res = await dbq.run(
      `INSERT INTO profiles (key, code, name, family, eur_m, eur_kos, stock_len_mm, w_mm, kgm, pack, pack_half, active, note, supplier, updated_at, updated_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT (key) DO NOTHING`,
      p.key, p.code || '', p.name || '', p.family || 'palica',
      p.eur_m, p.eur_kos, p.stock_len_mm, p.w_mm, p.kgm,
      p.pack, p.pack_half, 1, '', '', now(), 'seme');
    if (res && res.changes) added++; else kept++;
  }
  const total = await dbq.get('SELECT COUNT(*) AS n FROM profiles');
  console.log(`✓ profili: dodanih ${added}, obstoječih ${kept} (nespremenjeni) · v bazi ${total.n}`);
  process.exit(0);
})().catch((e) => { console.error('polnjenje profilov ni uspelo:', e.message); process.exit(1); });
