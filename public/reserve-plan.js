/* ─── Roksal · načrt rezervacije in porabe materiala (Iteracija 3, B14/B15) ────
   Čista logika (brez DOM-a in SQL-a), da jo testiramo v Node.js:
   - koliko je še prosto po obstoječih rezervacijah,
   - ali lahko rezerviramo količino,
   - idempotentni ključ (ponovni klik ne naredi dvojne rezervacije),
   - prehodi statusa: rezervirano → izdano/porabljeno/sproščeno.
   Strežnik (server.js) uporablja enaka pravila prek SQL; modul je edini vir
   mejnikov in imen statusov.                                                */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RSV = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STATUS = {
    RESERVED: 'rezervirano',
    ISSUED: 'izdano',
    CONSUMED: 'porabljeno',
    RELEASED: 'sproščeno',
  };
  // aktivne rezervacije zmanjšujejo prosto zalogo; sproščene in porabljene ne
  const ACTIVE = [STATUS.RESERVED, STATUS.ISSUED];

  function hash(str) {
    let h = 5381;
    const s = String(str == null ? '' : str);
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }

  // povzetek rezerviranih količin po materialu (samo aktivni statusi)
  function aggregate(rows) {
    const map = new Map();
    (rows || []).forEach((r) => {
      if (!ACTIVE.includes(r.status)) return;
      const id = Number(r.material_id);
      if (!id) return;
      map.set(id, (map.get(id) || 0) + (Number(r.qty) || 0));
    });
    return map;
  }

  function reservedFor(rows, materialId) {
    return aggregate(rows).get(Number(materialId)) || 0;
  }

  function available(stock, reserved) {
    return Math.max(0, (Number(stock) || 0) - (Number(reserved) || 0));
  }

  // qty > 0; prosto mora pokriti povpraševanje
  function canReserve(stock, reserved, qty) {
    const q = Number(qty);
    if (!Number.isFinite(q) || q <= 0) return { ok: false, reason: 'Količina mora biti pozitivna.' };
    const free = available(stock, reserved);
    if (free + 1e-9 < q) return { ok: false, reason: `Na voljo ${round2(free)}, zahtevano ${round2(q)}.`, free, need: q };
    return { ok: true, free, need: q };
  }

  // determinističen ključ: enak termin + material + količina = ena rezervacija
  function reserveKey(kind, scheduleId, materialId, qty) {
    const base = [kind || 'rsv', 's' + (Number(scheduleId) || 0), 'm' + (Number(materialId) || 0), 'q' + Number(qty || 0)].join('-');
    return base + '-' + hash(base);
  }

  // poraba ob montaži zalogo zmanjša za -qty; sprostitev zaloge ne spreminja
  function stockDelta(row, action) {
    if (action === 'consume' || action === STATUS.CONSUMED) return -(Number(row.qty) || 0);
    return 0;
  }

  function nextStatus(current, action) {
    if (action === 'release') return STATUS.RELEASED;
    if (action === 'issue') return STATUS.ISSUED;
    if (action === 'consume') return STATUS.CONSUMED;
    return current;
  }

  function round2(v) { return Math.round(Number(v) * 100) / 100; }

  return { STATUS, ACTIVE, aggregate, reservedFor, available, canReserve, reserveKey, stockDelta, nextStatus };
});
