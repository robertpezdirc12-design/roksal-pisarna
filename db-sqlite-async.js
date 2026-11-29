// ── Roksal · SQLite z obljubljenim vmesnikom ────────────────────────────────
// Ista koda strežnika teče s SQLite in s PostgreSQL. Tu ovijemo sinhroni
// better-sqlite3 v async obljube — za klicatelja je razlika nevidna.
const raw = require('./db');

const prepare = (sql) => {
  const stmt = raw.prepare(sql);
  return {
    all: async (...args) => stmt.all(...args),
    get: async (...args) => stmt.get(...args),
    run: async (...args) => stmt.run(...args),
  };
};

module.exports = {
  driver: 'sqlite',
  prepare,
  exec: async (sql) => { raw.exec(sql); },
  raw,
};
