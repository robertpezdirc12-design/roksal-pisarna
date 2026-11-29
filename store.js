// ── Roksal · izbira baze ────────────────────────────────────────────────────
// Brez DATABASE_URL → SQLite (lokalno, namizna različica, testi).
// Z DATABASE_URL → PostgreSQL (Neon) v oblaku, npr. na Vercelu.
//
// Oba načina ponujata isto obljubljeno vmesnik (async):
//   db.prepare(sql).all(...) / .get(...) / .run(...)   → { changes, lastInsertRowid }
//   db.exec(sql)
module.exports = process.env.DATABASE_URL
  ? require('./db-pg')
  : require('./db-sqlite-async');
