/* ─── Roksal · dokazna fotografija s terena (Iteracija 2, B09) ──────────────
   Vsaka slika ob zajemu dobi žig: čas, avtor, kontrolna točka, naslov, GPS
   (če je na voljo) in kratko odtisno vrednost (hash) za poznejšo primerjavo.
   Besedilo in zgoščevanje sta čista funkcija (testirana v Node); risba žiga
   na platnu je samo tanka ovojnina brez odvisnosti.                            */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EVP = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // djb2 — dovolj za kontrolni odtis (ne za varnostno kriptografijo)
  function hashHex(text) {
    let h = 5381;
    const s = String(text == null ? '' : text);
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return 'h' + h.toString(16).padStart(8, '0');
  }

  function fingerprint(meta) {
    return [
      meta.author || '', meta.point || '', meta.title || '', meta.source || '',
      meta.dimensions ? `${meta.dimensions.width}x${meta.dimensions.height}` : '',
      JSON.stringify(meta.gps || {}),
    ].join('|');
  }

  function buildMeta(meta) {
    const clean = { ...(meta || {}) };
    clean.captured_at = clean.captured_at || new Date().toISOString();
    clean.hash = hashHex(fingerprint(clean));
    return clean;
  }

  function stampLines(meta) {
    const m = meta || {};
    const d = m.captured_at ? new Date(m.captured_at) : new Date();
    const when = isNaN(d)
      ? ''
      : d.toLocaleString('sl-SI', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const loc = m.gps && isFinite(m.gps.lat) && isFinite(m.gps.lng)
      ? `GPS ${m.gps.lat.toFixed(5)}, ${m.gps.lng.toFixed(5)}`
      : 'lokacija ni zajeta';
    const lines = [
      `ROKSAL DOKAZ TERENA · ${m.source || 'foto'}`,
      `${when}${m.author ? ' · ' + m.author : ''}${m.point ? ' · ' + m.point : ''}`,
    ];
    const tail = [m.title, loc, m.hash].filter(Boolean).join(' · ');
    if (tail) lines.push(tail);
    return lines;
  }

  // Risba temnega pasu z belim besedilom na dnu slike (klicano po pomanjšanju).
  function drawStamp(canvas, lines) {
    if (!canvas || !canvas.getContext) return false;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    const list = lines || [];
    if (!list.length) return false;
    const pad = Math.max(8, Math.round(canvas.width / 140));
    const fs = Math.max(10, Math.round(canvas.width / 120));
    const lineH = fs + Math.round(fs * 0.45);
    const h = list.length * lineH + pad * 1.6;
    const y0 = canvas.height - h;
    ctx.fillStyle = 'rgba(24, 20, 16, .84)';
    ctx.fillRect(0, y0, canvas.width, h);
    ctx.fillStyle = '#faf7f2';
    ctx.font = '600 ' + fs + 'px Inter, system-ui, sans-serif';
    list.forEach((l, i) => {
      ctx.fillText(String(l).slice(0, 120), pad, y0 + pad + fs + i * lineH);
    });
    return true;
  }

  return { hashHex, fingerprint, buildMeta, stampLines, drawStamp };
});
