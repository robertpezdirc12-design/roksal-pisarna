/* ─── Roksal · revija kataloga: BOM profili ↔ dejanska zaloga (Iteracija 3, B12)
   Čisti modul brez DOM-a. Poveže izračun materiala (profili, ki jih riše delavnica)
   s knjigo zaloge (materiali). Cilj: pred oddajo v razrez videti, kateri profil nima
   materiala, katera enota je dvomljiva in kaj je pod minimumom. Dobaviteljev cenik
   nato napolni te vrstice; modul le preverja skladnost.                                   */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CAT = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const BOM_FAMILIES = ['palica', 'deska', 'profili', 'pritrdila'];

  function norm(s) { return String(s == null ? '' : s).trim().toLowerCase(); }

  // material ustreza profilu, če je enaka šifra (sku/key/code) ali se ime ujema s kodo
  function matches(profile, material) {
    if (!profile || !material) return false;
    if (norm(material.sku) && (norm(material.sku) === norm(profile.key) || norm(material.sku) === norm(profile.code))) return true;
    if (profile.code && norm(material.name).includes(norm(profile.code))) return true;
    if (profile.key && norm(material.name).includes(norm(profile.key).replace(/-bar$/, ''))) return true;
    return false;
  }

  function audit(input) {
    const i = input || {};
    const profiles = Array.isArray(i.profiles) ? i.profiles : [];
    const materials = Array.isArray(i.materials) ? i.materials : [];
    const issues = [];

    // 1) aktivni profil BOM brez materiala v zalogi (napaka — razrez brez blaga)
    profiles.forEach((p) => {
      if (p.active === 0 || p.active === false) return;
      if (p.family && !BOM_FAMILIES.includes(norm(p.family))) return;
      const hit = materials.find((m) => matches(p, m));
      if (!hit) issues.push({
        code: 'missing-mapping', severity: 'error', ref: p.key || p.code || p.name,
        note: `Profil »${p.name || p.code}« nima vezanega materiala v zalogi (preveri šifro SKU).`,
      });
    });

    // 2) dvomljiva enota: palica po dolžini, zaloga pa številka kosov brez dolžine
    materials.forEach((m) => {
      if (norm(m.unit) === 'kos' && norm(m.name).includes('palica')) {
        issues.push({
          code: 'unit-mismatch', severity: 'warn', ref: m.sku || m.name,
          note: `Material »${m.name}« je palica, enota pa je kos — uskladi z dobaviteljem (palica/m/paket).`,
        });
      }
    });

    // 3) pod minimalno zalogo (opozorilo za naročilo)
    materials.forEach((m) => {
      const stock = Number(m.stock) || 0;
      const min = Number(m.min_stock) || 0;
      if (min > 0 && stock < min) issues.push({
        code: 'low-stock', severity: 'warn', ref: m.sku || m.name,
        note: `Zaloga »${m.name}« je ${stock} ${m.unit || ''}, pod minimumom ${min} ${m.unit || ''}.`,
      });
    });

    // 4) podvojena šifra SKU (napaka — dvojnika v BOM in zalogi)
    const seen = new Map();
    materials.forEach((m) => {
      const sku = norm(m.sku);
      if (!sku) return;
      if (seen.has(sku)) issues.push({
        code: 'duplicate-sku', severity: 'error', ref: sku,
        note: `Šifra ${sku} se pojavi večkrat v zalogi.`,
      });
      else seen.set(sku, true);
    });

    const errors = issues.filter((x) => x.severity === 'error');
    const warnings = issues.filter((x) => x.severity === 'warn');
    return {
      ok: errors.length === 0,
      issues, errors, warnings,
      summary: {
        profiles: profiles.length,
        materials: materials.length,
        missing: errors.filter((e) => e.code === 'missing-mapping').length,
        lowStock: warnings.filter((w) => w.code === 'low-stock').length,
      },
    };
  }

  return { audit, matches, BOM_FAMILIES };
});
