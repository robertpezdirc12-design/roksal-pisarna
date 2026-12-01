/* ─── Roksal · profili iz baze (v3.45) ────────────────────────────────────────
   Profili (širine, dolžine palic, cene, pakiranja) so od v3.45 v bazi. Risba
   jih bere od tod; konstante v workshop.js (WS_P, WS_W, WS_BARPACK, WS_PACK)
   ostanejo kot seme in kot edini vir v samostojni različici brez strežnika.

   Zakaj prelivanje namesto prepisa: `workshop.js` bere profile na 26 mestih.
   Če bi jih prepisali na klicnih mestih, bi ob vsaki spremembi tvegali, da se
   eno mesto pozabi — in risba bi kazala drugačno ceno kot BOM. Zato vrednosti
   iz baze previdno prelijemo v obstoječe objekte: koda ostane ista, resnica pa
   je v bazi. */
(function () {
  'use strict';

  const FIELDS = {
    eur_m: (p, v) => { p.eurM = v; },
    eur_kos: (p, v) => { p.eurKos = v; },
    stock_len_mm: (p, v) => { p.stock = v; },
    kgm: (p, v) => { p.kgm = v; },
  };

  // prelij vrednosti iz baze v konstante, ki jih uporablja workshop.js
  function wsApplyProfiles(list) {
    let applied = 0;
    (list || []).forEach((row) => {
      if (!row || !row.key) return;
      if (typeof WS_P === 'undefined' || !WS_P[row.key]) return;   // neznan profil ne vpliva na risbo
      const p = WS_P[row.key];
      if (row.code) p.code = row.code;
      if (row.name) p.name = row.name;
      Object.keys(FIELDS).forEach((f) => {
        if (row[f] !== null && row[f] !== undefined) FIELDS[f](p, Number(row[f]));
      });
      if (row.w_mm !== null && row.w_mm !== undefined && typeof WS_W === 'object') WS_W[row.key] = Number(row.w_mm);
      if (row.pack !== null && row.pack !== undefined) {
        if (typeof WS_BARPACK === 'object') WS_BARPACK[row.key] = Number(row.pack);
        if (typeof WS_PACK === 'object' && WS_PACK[row.key]) WS_PACK[row.key].pack = Number(row.pack);
      }
      // neaktiven profil ostane v risbi (obstoječa dela se ne smejo pokvariti),
      // le označen je — da ga pisarna ne ponudi za novega, hkrati pa se ne zgodi
      // nič tiho
      p.inactive = row.active === 0;
      if (row.note) p.note = row.note;
      applied++;
    });
    if (typeof S !== 'undefined') {
      S.profiles = list || [];
      S.profilesLoaded = true;
      S.profilesApplied = applied;
    }
    return applied;
  }

  let pending = null;
  async function loadProfiles(force) {
    if (typeof S === 'undefined') return [];
    if (S.profilesLoaded && !force) return S.profiles || [];
    if (pending && !force) return pending;
    pending = (async () => {
      try {
        const rows = await api('/profiles');
        wsApplyProfiles(rows);
        return rows;
      } catch (e) {
        // brez strežnika (samostojna različica) ostanejo konstante iz workshop.js
        S.profilesLoaded = true;
        S.profiles = [];
        return [];
      } finally {
        pending = null;
      }
    })();
    return pending;
  }

  window.wsApplyProfiles = wsApplyProfiles;
  window.loadProfiles = loadProfiles;
})();
