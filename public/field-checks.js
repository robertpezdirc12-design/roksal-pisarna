/* ─── Roksal · kontrolne mere montaže (Iteracija 2, B10) ────────────────────
   Trde meje (blokirajo oddajo) in mehka opozorila (smernica za popravo).
   Osnova: MONTAZA-v3.6 (ograja ≤150 cm, terasa ≤40 cm, fasada ≤60 cm, reža
   desk 5–8 mm). Brez DOM-a, da se meje preverjajo tudi v testih.              */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FCK = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const LIMITS = {
    ograja: { postSpacingMax: 150, label: 'ograja' },
    terasa: { postSpacingMax: 40, label: 'terasa' },
    fasada: { postSpacingMax: 60, label: 'fasada' },
    preGradna: { postSpacingMax: 120, label: 'pregradna stena' },
    pregradna: { postSpacingMax: 120, label: 'pregradna stena' },
    gapMm: { min: 5, max: 8 },
  };

  function runChecks(input) {
    const i = input || {};
    const system = i.system || 'ograja';
    const lim = LIMITS[system] || LIMITS.ograja;
    const sources = i.sources || {};
    const items = [];

    // 1) razmik stebrov/nosilcev/profilov — trda meja
    const spacing = Number(i.post_spacing) || 0;
    items.push({
      code: 'razmik-stebrov', hard: true,
      actual_cm: spacing, limit_cm: lim.postSpacingMax,
      ok: spacing <= lim.postSpacingMax,
      note: `Razmik ${spacing} cm (meja ${lim.postSpacingMax} cm za ${lim.label}).`,
    });

    // 2) reža med deskami — pri terasi/trdi podlagi trda, sicer opozorilo
    if (i.board_gap !== null && i.board_gap !== undefined && i.board_gap !== '') {
      const gap = Number(i.board_gap);
      items.push({
        code: 'reza-meddaska', hard: system === 'terasa',
        actual_mm: gap, limit_mm: `${LIMITS.gapMm.min}–${LIMITS.gapMm.max}`,
        ok: gap >= LIMITS.gapMm.min && gap <= LIMITS.gapMm.max,
        note: `Reža ${gap} mm (priporočeno ${LIMITS.gapMm.min}–${LIMITS.gapMm.max} mm).`,
      });
    }

    // 3) vir dolžinske mere — mehka (foto še gre v ponudbo, ne v razrez)
    items.push({
      code: 'vir-mere', hard: false,
      ok: ['meter', 'laser'].includes(sources.length_cm),
      note: sources.length_cm === 'foto'
        ? 'Dolžina je odčitana s fotografije — pred razrezom preveri z metrom ali laserjem.'
        : sources.length_cm === 'laser' || sources.length_cm === 'rocno'
          ? 'Dolžina ima merilni vir (meter/laser).'
          : 'Dolžina še nima potrjenega vira mere.',
    });

    // 4) podlaga — mehka opozorila za zemljo
    items.push({
      code: 'podlaga', hard: false,
      ok: i.substrate !== 'zemlja',
      note: i.substrate === 'zemlja'
        ? 'Temelj v zemlji: izkop in betoniranje po načrtu, pred vgradnjo preveri vlago.'
        : `Podlaga: ${i.substrate || 'ni določena'}.`,
    });

    // 5) fotografija dokaza — mehka (garancijski paket)
    items.push({
      code: 'fotografija', hard: false, ok: !!i.photo,
      note: i.photo ? 'Fotografija objekta je priložena.' : 'Manjka fotografija objekta — potrebna za garancijski paket.',
    });

    return { items, blockers: items.filter((x) => x.hard && !x.ok) };
  }

  return { LIMITS, runChecks };
});
