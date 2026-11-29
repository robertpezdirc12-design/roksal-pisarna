// Omejimo lokalno čakanje pred pridobitvijo povezave: čakajoči ustvarjalci
// ne zasedejo celotnega PG poola, medtem ko druga instanca drži SQL zaklep.
// To ni porazdeljeni zaklep; transakcijski zaklep v bazi ostaja nujen.
function createAdmissionQueue(maxWaiting = 32, waitMs = 10000) {
  let busy = false;
  const waiting = [];
  const overloaded = () => Object.assign(new Error('Veliko naročilnic se ustvarja hkrati. Poskusite znova z isto zahtevo.'), { status: 503, code: 'PURCHASE_CREATE_BUSY' });
  function advance() {
    const next = waiting.shift();
    if (!next) { busy = false; return; }
    clearTimeout(next.timer);
    next.resolve(release);
  }
  function release() { advance(); }
  async function acquire() {
    if (!busy) { busy = true; return release; }
    if (waiting.length >= maxWaiting) throw overloaded();
    return new Promise((resolve, reject) => {
      const entry = { resolve, reject, timer: null };
      entry.timer = setTimeout(() => {
        const index = waiting.indexOf(entry);
        if (index >= 0) { waiting.splice(index, 1); reject(overloaded()); }
      }, waitMs);
      waiting.push(entry);
    });
  }
  return async (fn) => {
    const done = await acquire();
    try { return await fn(); } finally { done(); }
  };
}
module.exports = createAdmissionQueue;
