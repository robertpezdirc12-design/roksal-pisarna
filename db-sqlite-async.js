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
  // Generator steps run synchronously within one SQLite transaction, so no
  // unrelated async request can interleave on the shared connection.
  transactionSteps: async (makeSteps) => raw.transaction(() => {
    const gen = makeSteps();
    let step = gen.next();
    while (!step.done) {
      const { sql, args = [], method = 'get' } = step.value;
      const result = raw.prepare(sql)[method](...args);
      step = gen.next(result);
    }
    return step.value;
  })(),
  raw,
};
