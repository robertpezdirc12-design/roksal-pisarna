// ── Roksal · DXF izvoz (F5) ───────────────────────────────────────────────
// Iz kanoničnega modela naredi datoteko, ki jo žaga ali CNC odpre brez
// pretvorbe: vsak kos je pravokotnik v milimetrih z oznako (profil, dolžina,
// ID elementa). Ni optimizacije razporeditve — kosi so zloženi v vrstah po
// vrstnem redu modela, ker bi vsaka »pametna« razporeditev pomenila svojo
// resnico o tem, kaj gre na katero palico. Razrez ostane v Delavnici.
//
// Zakaj R12 (AC1009): to je najbolj razširjen zapis, ki ga odprejo tudi
// starejše žage in vsi pregledovalniki. Uporabljamo le LINE in TEXT, ker
// LWPOLYLINE v R12 ne obstaja.
const W = 12;              // širina stolpca za oznake (mm)
const ROW_GAP = 100;       // razmik med vrstami kosov (mm)
const X0 = 20;             // zamik od roba lista (mm)
const Y0 = 20;

// debelina/širina profila za izris: iz profilov v bazi (ista resnica kot risba)
function widthOfProfile(prof, key, fallback) {
  const p = prof && prof[key];
  const w = p && p.w_mm != null ? Number(p.w_mm) : null;
  return w && w > 0 ? w : fallback;
}

// kosi za žago: stebri (cela dolžina) in kosi razreza — točno to, kar model
// našteje; pritrdila in vijaki na žago ne gredo
function piecesOf(parts) {
  const out = [];
  (parts || []).forEach((p) => {
    if (p.kind !== 'cut' && p.kind !== 'post') return;
    const qty = Math.max(1, Number(p.qty) || 1);
    for (let i = 0; i < qty; i++) {
      out.push({
        part_id: qty > 1 ? `${p.part_id}·${i + 1}` : p.part_id,
        profile_key: p.profile_key, kind: p.kind,
        len_mm: Number(p.len_mm) || 0,
      });
    }
  });
  return out.sort((a, b) => (b.len_mm - a.len_mm)
    || String(a.profile_key).localeCompare(String(b.profile_key))
    || String(a.part_id).localeCompare(String(b.part_id)));
}

const n2 = (v) => (Math.round(Number(v) * 100) / 100).toFixed(2);

function line(x1, y1, x2, y2, layer) {
  return [
    '0', 'LINE', '8', layer,
    '10', n2(x1), '20', n2(y1), '30', '0.0',
    '11', n2(x2), '21', n2(y2), '31', '0.0',
  ].join('\n') + '\n';
}

function text(x, y, h, s, layer) {
  // DXF ne pozna šumnikov v vseh kodnih tabelah; zapis je ASCII, zato jih
  // zamenjamo vnaprej, da oznaka na žagi ne postane „?”.
  const ascii = String(s).replace(/[čć]/gi, 'c').replace(/[š]/gi, 's')
    .replace(/[ž]/gi, 'z').replace(/[đ]/gi, 'd')
    .replace(/[ČĆ]/g, 'C').replace(/Š/g, 'S').replace(/Ž/g, 'Z')
    .replace(/×/g, 'x').replace(/–/g, '-').replace(/[^\x20-\x7e]/g, '');
  return [
    '0', 'TEXT', '8', layer,
    '10', n2(x), '20', n2(y), '30', '0.0',
    '40', n2(h), '1', ascii,
  ].join('\n') + '\n';
}

function rect(x, y, w, h, layer) {
  return line(x, y, x + w, y, layer)
    + line(x + w, y, x + w, y + h, layer)
    + line(x + w, y + h, x, y + h, layer)
    + line(x, y + h, x, y, layer);
}

// glava datoteke: kaj je to, iz katere revizije, kdaj in iz katerega modela
function header(meta) {
  return [
    ['ROKSAL - RAZREZNI LIST', 8],
    [`${meta.title || 'konstrukcija'}`, 6],
    [`model R${meta.rev} · ${meta.pieces} kosov · ${meta.length_mm} mm skupaj`, 4],
    [`povezava ${String(meta.hash || '').slice(0, 8)} · ${meta.date}`, 3.5],
    ['mere v mm · 1 enota = 1 mm', 3.5],
    // v3.68: nagib napušča gre na žago — padec in višini ob steni / na robu
    ...((meta.slope_lines || []).map((line) => [line, 3.5])),
  ];
}

// ── sestava datoteke ──────────────────────────────────────────────────────
function buildDxf({ parts, profiles, meta }) {
  const pieces = piecesOf(parts);
  const m = Object.assign({ pieces: pieces.length, length_mm: 0 }, meta || {});
  m.length_mm = pieces.reduce((a, p) => a + p.len_mm, 0);

  const out = [];
  // glava
  out.push('0\nSECTION\n2\nHEADER\n');
  out.push('9\n$ACADVER\n1\nAC1009\n');
  out.push('9\n$INSUNITS\n70\n4\n');      // 4 = milimetri
  out.push('0\nENDSEC\n');
  // plasti
  out.push('0\nSECTION\n2\nTABLES\n');
  out.push('0\nTABLE\n2\nLAYER\n70\n3\n');
  [['KOSI', 7], ['OZNAKE', 8], ['GLAVA', 9]].forEach(([name, color]) => {
    out.push(`0\nLAYER\n2\n${name}\n70\n0\n62\n${color}\n6\nCONTINUOUS\n`);
  });
  out.push('0\nENDTAB\n0\nENDSEC\n');
  // vsebina
  out.push('0\nSECTION\n2\nENTITIES\n');

  // glava lista
  let y = -40;
  header(m).forEach(([s, h]) => { out.push(text(X0, y, h, s, 'GLAVA')); y -= (h + 4); });

  // kosi: ena vrstica na kos, dolžina vodoravno, širina profila navpično
  let cy = Y0 + 60;
  let rowH = 0;
  let x = X0;
  const maxX = 1200;          // širina lista (mm) — le za preglednost, ne za optimalno razporeditev
  pieces.forEach((p) => {
    const prof = profiles && profiles[p.profile_key];
    const h = widthOfProfile(profiles, p.profile_key, p.kind === 'post' ? 68 : 140);
    const w = Math.max(1, p.len_mm);
    if (x + w > maxX && x > X0) { x = X0; cy += rowH + ROW_GAP; rowH = 0; }
    out.push(rect(x, cy, w, h, 'KOSI'));
    const label = `${(prof && prof.code) || p.profile_key} ${Math.round(w)} mm${p.kind === 'post' ? ' steber' : ''}`;
    out.push(text(x, cy + h + 12, Math.max(3, Math.min(8, h * 0.5)), label, 'OZNAKE'));
    out.push(text(x, cy - 10, 3, p.part_id, 'OZNAKE'));
    x += w + 40;
    rowH = Math.max(rowH, h);
  });

  out.push('0\nENDSEC\n0\nEOF\n');
  return {
    dxf: out.join(''),
    pieces: pieces.length,
    length_mm: m.length_mm,
    rows: 0,
    layers: ['KOSI', 'OZNAKE', 'GLAVA'],
    slope_lines: (m.slope_lines || []).length,
  };
}

module.exports = { buildDxf, piecesOf, widthOfProfile };
