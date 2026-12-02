// ── Roksal · migracija risb v kanonični model (F0) ─────────────────────────
// Za vsako risbo zgradi konstrukcijo, nize in elemente s stabilnimi ID-ji.
// Model se gradi iz ISTEGA generatorja, po katerem se riše (`cad/workshop-node.js`
// naloži `public/workshop.js`), zato migracija ne more spremeniti izrisa.
//
// Varno je poganjati večkrat:
//   • konstrukcija se posodobi, če se hash spremeni;
//   • nizi se zamenjajo (so poceni in vezani na seq);
//   • elementi se primerjajo po `part_id`: obstoječi obdržijo `created_at` in
//     `locked`, manjkajoči se dodajo, odvečni se pobrišejo.
//
// Uporaba:
//   node scripts/cad-migrate.js              (SQLite, lokalno)
//   DATABASE_URL="$(cat ~/.keys/neon-conn-pooled)" node scripts/cad-migrate.js
const store = require('../store');
const canon = require('../cad/canon');

const dbq = {
  all: (sql, ...p) => store.prepare(sql).all(...p),
  get: (sql, ...p) => store.prepare(sql).get(...p),
  run: (sql, ...p) => store.prepare(sql).run(...p),
};

const num = (v) => (v == null ? null : Number(v));
// čas raje iz JavaScripta: `datetime('now')` ni preveden v vseh poteh PostgreSQL
const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

async function migrateOne(drawing, stats) {
  const built = canon.build(drawing);
  const c = built.construction;

  let row = await dbq.get('SELECT * FROM constructions WHERE drawing_id=?', drawing.id);
  if (!row) {
    await dbq.run(
      `INSERT INTO constructions (drawing_id, project_id, title, system, status, rev, params_json, source_json, hash)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      c.drawing_id, c.project_id, c.title, c.system, c.status, c.rev, c.params_json, c.source_json, c.hash);
    row = await dbq.get('SELECT * FROM constructions WHERE drawing_id=?', drawing.id);
    stats.new_constructions++;
  } else if (row.hash !== c.hash || row.title !== c.title || num(row.rev) !== c.rev || row.status !== c.status) {
    await dbq.run(
      `UPDATE constructions SET project_id=?, title=?, system=?, status=?, rev=?, params_json=?, source_json=?, hash=?, updated_at=?
       WHERE id=?`,
      c.project_id, c.title, c.system, c.status, c.rev, c.params_json, c.source_json, c.hash, now(), row.id);
    stats.updated_constructions++;
  } else {
    stats.same_constructions++;
  }
  const cid = row.id;

  // ── nizi: zamenjaj (seq je identiteta niza) ─────────────────────────────
  await dbq.run('DELETE FROM runs WHERE construction_id=?', cid);
  for (const r of built.runs) {
    await dbq.run(
      `INSERT INTO runs (construction_id, seq, label, length_mm, height_mm, angle_from_prev_deg, posts_count, step_mm, clear_panel_mm)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      cid, r.seq, r.label, r.length_mm, r.height_mm, r.angle_from_prev_deg, r.posts_count, r.step_mm, r.clear_panel_mm);
  }

  // ── elementi: primerjaj po part_id ──────────────────────────────────────
  const existing = await dbq.all('SELECT part_id, kind, profile_key, len_mm, qty, pos_json, origin, locked FROM parts WHERE construction_id=?', cid);
  const have = new Map(existing.map((e) => [e.part_id, e]));
  const seen = new Set();
  // Nove elemente vstavljamo v paketih: ob 500 kosih je vsak posamezen INSERT
  // čez Neon (pooled) ločen krog — to je bilo 79 s za eno bazo. Paket po 100
  // pomeni 5 poizvedb namesto 500.
  const fresh = [];
  for (const p of built.parts) {
    seen.add(p.part_id);
    const old = have.get(p.part_id);
    if (!old) {
      fresh.push(p);
      stats.new_parts++;
    } else if (Number(old.len_mm) !== Number(p.len_mm) || Number(old.qty) !== Number(p.qty)
      || old.kind !== p.kind || old.profile_key !== p.profile_key) {
      // ID ostane, spremeni se le mera — stabilnost je bistvo modela
      await dbq.run('UPDATE parts SET kind=?, profile_key=?, len_mm=?, qty=?, pos_json=? WHERE construction_id=? AND part_id=?',
        p.kind, p.profile_key, p.len_mm, p.qty, JSON.stringify(p.pos_json), cid, p.part_id);
      stats.changed_parts++;
    } else {
      stats.same_parts++;
    }
  }
  const CHUNK = 100;
  for (let i = 0; i < fresh.length; i += CHUNK) {
    const chunk = fresh.slice(i, i + CHUNK);
    const values = chunk.map(() => '(?,?,?,?,?,?,?,?,?)').join(',');
    const args = [];
    chunk.forEach((p) => args.push(cid, p.part_id, p.kind, p.profile_key, p.len_mm, p.qty,
      JSON.stringify(p.pos_json), p.origin, p.locked));
    await dbq.run(
      `INSERT INTO parts (construction_id, part_id, kind, profile_key, len_mm, qty, pos_json, origin, locked)
       VALUES ${values}`, ...args);
  }
  for (const e of existing) {
    if (!seen.has(e.part_id)) {
      await dbq.run('DELETE FROM parts WHERE construction_id=? AND part_id=?', cid, e.part_id);
      stats.removed_parts++;
    }
  }

  // ── izpeljanka: risba je sveža, ker je nastala iz tega modela ───────────
  const der = await dbq.get('SELECT * FROM derived WHERE construction_id=? AND kind=?', cid, 'drawing');
  if (!der) {
    await dbq.run('INSERT INTO derived (construction_id, kind, rev, hash, status) VALUES (?,?,?,?,?)',
      cid, 'drawing', c.rev, c.hash, 'fresh');
  } else if (der.hash !== c.hash || num(der.rev) !== c.rev || der.status !== 'fresh') {
    await dbq.run('UPDATE derived SET rev=?, hash=?, status=?, generated_at=? WHERE id=?',
      c.rev, c.hash, 'fresh', now(), der.id);
  }
  stats.drawings++;
}

(async () => {
  const stats = {
    drawings: 0, new_constructions: 0, updated_constructions: 0, same_constructions: 0,
    new_parts: 0, changed_parts: 0, same_parts: 0, removed_parts: 0,
  };
  const drawings = await dbq.all('SELECT * FROM drawings ORDER BY id');
  for (const d of drawings) await migrateOne(d, stats);

  // v3.69: počisti konstrukcije, katerih risba je bila izbrisana — prej so
  // ostale kot sirote in so motile preverjanje zastarelosti (»konstrukcija ni
  // zastarela«, čeprav risbe ni več). Konstrukcije brez drawing_id (iz skic)
  // ostanejo nedotaknjene.
  const orphans = await dbq.all(
    `SELECT c.id FROM constructions c
     WHERE c.drawing_id IS NOT NULL
       AND c.drawing_id NOT IN (SELECT id FROM drawings)`);
  for (const o of orphans) {
    await dbq.run('DELETE FROM parts WHERE construction_id=?', o.id);
    await dbq.run('DELETE FROM runs WHERE construction_id=?', o.id);
    await dbq.run('DELETE FROM derived WHERE construction_id=?', o.id);
    await dbq.run('DELETE FROM constructions WHERE id=?', o.id);
  }
  if (orphans.length) stats.removed_constructions = orphans.length;

  // povzetek: model se mora ujemati z generatorjem (stebri) — če ne, je nekaj narobe
  const check = await dbq.all(
    `SELECT c.id, c.drawing_id, c.title,
            (SELECT COUNT(*) FROM parts p WHERE p.construction_id=c.id AND p.kind='post') AS posts,
            (SELECT COUNT(*) FROM runs r WHERE r.construction_id=c.id) AS runs
     FROM constructions c ORDER BY c.id`);
  console.log(`✓ risb: ${stats.drawings} · konstrukcij novih: ${stats.new_constructions}, posodobljenih: ${stats.updated_constructions}, nespremenjenih: ${stats.same_constructions}`);
  console.log(`✓ elementi: novih ${stats.new_parts}, spremenjenih ${stats.changed_parts}, nespremenjenih ${stats.same_parts}, odstranjenih ${stats.removed_parts}`);
  if (stats.removed_constructions) console.log(`· odstranjene sirote: ${stats.removed_constructions} (risba je bila izbrisana)`);
  console.log(`· konstrukcije: ${check.length} · stebrov skupaj: ${check.reduce((a, r) => a + Number(r.posts || 0), 0)} · nizov skupaj: ${check.reduce((a, r) => a + Number(r.runs || 0), 0)}`);
  process.exit(0);
})().catch((e) => { console.error('migracija ni uspela:', e); process.exit(1); });
