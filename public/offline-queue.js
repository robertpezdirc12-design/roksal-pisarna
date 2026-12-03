// ── Roksal · čakalna vrsta za brez signala (v3.4) ───────────────────────────
// Monter na terenu pogosto nima signala (klet, garaža, hrib). Kar vpiše, se shrani
// V TELEFON (IndexedDB) in se samodejno pošlje v pisarno, ko se povezava vrne.
//
// Zakaj IndexedDB: sporočila imajo lahko fotografijo (base64, tudi po 200 kB) —
// localStorage ima ~5 MB in bi se hitro napolnil.
//
// Kaj gre v vrsto: samo vnosi, ki ne potrebujejo odgovora strežnika (sporočilo s
// terena, evidenca montaže). Zajem/meritve potrebujejo id iz odgovora, zato tam
// ostane jasno opozorilo »ni shranjeno« namesto lažnega občutka varnosti.

const OQ = (() => {
  const DB_NAME = 'roksal_outbox';
  const STORE = 'items';
  const LS_KEY = 'roksal.outbox.fallback';
  let dbp = null;
  let memory = [];           // zasilna kopija, če IndexedDB ni na voljo
  let usingMemory = false;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve) => {
      try {
        if (!window.indexedDB) { usingMemory = true; memory = lsRead(); return resolve(null); }
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) {
            const st = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
            st.createIndex('ts', 'ts');
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => { usingMemory = true; memory = lsRead(); resolve(null); };
        req.onblocked = () => { usingMemory = true; memory = lsRead(); resolve(null); };
      } catch (e) {
        usingMemory = true; memory = lsRead();
        resolve(null);
      }
    });
    return dbp;
  }

  function lsRead() {
    try { return JSON.parse(localStorage.getItem(LS_KEY) || '[]'); } catch (e) { return []; }
  }
  function lsWrite(rows) {
    localStorage.setItem(LS_KEY, JSON.stringify(rows));
  }

  function emit() {
    try { window.dispatchEvent(new CustomEvent('roksal-outbox', { detail: { count: memory.length } })); } catch (e) { /* nič */ }
  }

  async function tx(mode, fn) {
    const db = await open();
    if (!db) return null;
    return new Promise((resolve, reject) => {
      let t;
      try { t = db.transaction(STORE, mode); } catch (e) { return reject(e); }
      const out = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }

  // ── dodaj v vrsto ─────────────────────────────────────────────────────────
  // client_key prepreči dvojnik ob ponovnem kliku (mreža je izpadla, gumb pa
  // je ostal aktiven). kind: sporocilo | evidenca | zajem.
  async function findByKey(clientKey) {
    if (!clientKey) return null;
    const rows = await all();
    return rows.find((r) => r.client_key === clientKey) || null;
  }

  async function add(item) {
    if (item.client_key) {
      const existing = await findByKey(item.client_key);
      if (existing) return existing;
    }
    const row = {
      path: item.path,
      method: item.method || 'POST',
      body: item.body === undefined ? null : item.body,
      label: item.label || item.path,
      kind: item.kind || '',
      client_key: item.client_key || '',
      status: 'queued',
      who: item.who || '',
      owner_id: item.owner_id == null ? '' : String(item.owner_id),
      ts: Date.now(),
      tries: 0,
      error: '',
    };
    const fail = () => new Error('Vnosa ni bilo mogoče shraniti v telefon. Ne zapiraj obrazca; preveri prostor in povezavo.');
    const db = await open();
    if (!db) {
      row.id = 'm' + Date.now() + Math.random().toString(36).slice(2, 6);
      const next = [...memory, row];
      try { lsWrite(next); } catch (e) { throw fail(); }
      memory = next; emit();
      return row;
    }
    try {
      const id = await new Promise((resolve, reject) => {
        const t = db.transaction(STORE, 'readwrite');
        const req = t.objectStore(STORE).add(row);
        let id;
        req.onsuccess = () => { id = req.result; };
        t.oncomplete = () => resolve(id);
        t.onerror = () => reject(t.error || req.error);
        t.onabort = () => reject(t.error || req.error);
      });
      row.id = id; emit(); return row;
    } catch (e) {
      // Če obstoječa baza odpove (npr. kvota), ne preklopimo na drugo vrsto,
      // saj bi s tem skrili čakajoče vnose in lahko izgubili podatke.
      throw fail();
    }
  }

  // ── seznam ────────────────────────────────────────────────────────────────
  async function all() {
    if (usingMemory) return memory.slice().sort((a, b) => a.ts - b.ts);
    try {
      const db = await open();
      if (!db) return lsRead();
      return await new Promise((resolve, reject) => {
        const t = db.transaction(STORE, 'readonly');
        const r = t.objectStore(STORE).getAll();
        r.onsuccess = () => resolve((r.result || []).sort((a, b) => a.ts - b.ts));
        r.onerror = () => reject(r.error);
      });
    } catch (e) {
      return lsRead();
    }
  }

  async function count() {
    try { return (await all()).length; } catch (e) { return 0; }
  }

  async function remove(id) {
    if (usingMemory) {
      memory = memory.filter((r) => r.id !== id); lsWrite(memory); emit();
      return;
    }
    try {
      await tx('readwrite', (st) => st.delete(id));
    } catch (e) { /* nič */ }
    emit();
  }

  async function update(id, patch) {
    const rows = await all();
    const row = rows.find((r) => r.id === id);
    if (!row) return;
    const next = { ...row, ...patch };
    if (usingMemory) {
      memory = memory.map((r) => (r.id === id ? next : r));
      lsWrite(memory);
      emit();
      return;
    }
    try {
      await tx('readwrite', (st) => st.put(next));
    } catch (e) { /* nič */ }
    emit();
  }

  async function clear() {
    memory = []; try { lsWrite(memory); } catch (e) { /* ni rezervne shrambe */ }
    try {
      const db = await open();
      if (db) await new Promise((res) => {
        const t = db.transaction(STORE, 'readwrite');
        t.objectStore(STORE).clear();
        t.oncomplete = res; t.onerror = res; t.onabort = res;
      });
    } catch (e) { /* nič */ }
    emit();
  }

  // ── pošlji vse, kar čaka ──────────────────────────────────────────────────
  // getToken: () => S.token  (token se lahko med sejo obnovi)
  // Vrne { sent, failed, left }.
  async function flush(getToken, ownerId) {
    const rows = await all();
    if (!rows.length) return { sent: 0, failed: 0, left: 0 };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { sent: 0, failed: 0, left: rows.length };
    }
    const token = typeof getToken === 'function' ? getToken() : getToken;
    let sent = 0, failed = 0, lost = 0, blocked = 0;
    const owner = ownerId == null ? '' : String(ownerId);
    for (const row of rows) {
      if (!owner || !row.owner_id || String(row.owner_id) !== owner) {
        await update(row.id, { error: row.owner_id ? 'Vnos pripada drugemu uporabniku. Prijavite se kot njegov avtor.' : 'Staremu vnosu ni mogoče zanesljivo določiti avtorja. Izvozite ga in preverite s pisarno.' });
        blocked++; continue;
      }
      try {
        const res = await fetch('/api' + row.path, {
          method: row.method,
          headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
          body: row.body ? JSON.stringify(row.body) : undefined,
        });
        if (res.ok) { await remove(row.id); sent++; continue; }
        if (res.status === 401) {
          // Seja je potekla — vrstica naj ostane, monter se mora prijaviti
          await update(row.id, { error: 'prijava je potekla' });
          failed++;
          break;
        }
        if (res.status >= 400 && res.status < 500) {
          // strežnik je vnos zavrnil (npr. manjka obvezen podatek) — tu ne pomaga
          // čakanje; vrstica ostane z razlogom, da jo monter vidi in zavrže.
          const data = await res.json().catch(() => ({}));
          await update(row.id, { error: data.error || 'strežnik je vnos zavrnil (' + res.status + ')' });
          failed++;
          lost++;
          continue;
        }
        // 5xx → poskusi pozneje
        await update(row.id, { tries: (row.tries || 0) + 1, error: 'strežnik ni na voljo' });
        failed++;
      } catch (e) {
        await update(row.id, { tries: (row.tries || 0) + 1, error: 'ni povezave' });
        failed++;
        break; // brez povezave — nima smisla poskušati naprej
      }
    }
    const left = (await all()).length;
    return { sent, failed, left, rejected: lost, blocked };
  }

  return { add, all, count, remove, update, clear, flush, emit, findByKey };
})();
