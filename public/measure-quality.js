/* ─── Roksal · kakovost mer (Iteracija 1: zaupanja vredna mera) ─────────────
   Pure funkcije: vir mere, toleranca, razred A/B/C, veriga, diagonale,
   laserski parser, zgodovina stanja, CSV. Brez DOM-a, da teče tudi v testih
   Node.js in na strežniku (deljena logika med brskalnikom in API-jem).
   Vir tolerance: spec-iteracija1-meritve.md (US-1 … US-6).                  */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MQ = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ── 1. Viri in privzete tolerance ─────────────────────────────────────────
  // laser: ±2 mm (fiksna natančnost laserskega merilnika)
  // meter: ±10 mm (merilna vrv/kovinski meter, ročni vnos)
  // persp: homografija 4 vogali — 30 mm pri 1 m, sorazmerno z dolžino
  // foto : enotno merilo iz reference — 20 mm pri 1 m, sorazmerno
  // derived: izpeljana vrednost (vsota verige, površina) — RSS komponent
  const SOURCES = {
    laser: { label: 'laser', tolMmFixed: 2 },
    meter: { label: 'meter', tolMmFixed: 10 },
    persp: { label: 'foto·persp.', tolMmPerM: 30, tolMmMin: 15 },
    foto: { label: 'foto', tolMmPerM: 20, tolMmMin: 10 },
    derived: { label: 'izpeljano' },
  };

  // inferencija vira pri starih izmerah (manjkajoč source) — spec §5
  function inferSource(seg, st) {
    if (seg && typeof seg.source === 'string' && SOURCES[seg.source]) return seg.source;
    if (seg && Number(seg.cm) > 0) return 'meter'; // ročno vpisan teren
    if (st && st.persp && Array.isArray(st.persp.quad) && st.persp.quad.length === 4) return 'persp';
    if (st && Number(st.scale) > 0) return 'foto';
    return '';
  }

  // toleranca v mm za eno mero; cm je vrednost mere v cm
  function tolMmFor(source, cm) {
    const cfg = SOURCES[source];
    if (!cfg) return 0;
    if (typeof cfg.tolMmFixed === 'number') return cfg.tolMmFixed;
    if (typeof cfg.tolMmPerM === 'number') {
      const perM = Math.max(0, Number(cm) || 0) / 100;
      return Math.max(cfg.tolMmMin || 0, Math.round(cfg.tolMmPerM * perM));
    }
    return 0;
  }

  // priključena toleranca izpolnjene mere (source + tolMm, če je zapisana)
  function segTolMm(seg, st, cm) {
    if (!seg) return 0;
    if (Number(seg.tolMm) > 0) return Number(seg.tolMm);
    return tolMmFor(inferSource(seg, st), cm);
  }

  // razred zaupanja: A lasersko/merilno pri <1 %, B foto pri <3 %, sicer C
  function classOf(source, tolMm, cm) {
    const mm = Number(tolMm) || 0;
    const lengthMm = (Number(cm) || 0) * 10;
    const ratio = lengthMm > 0 ? mm / lengthMm : 1;
    if (source === 'laser') return 'A';
    if (source === 'meter') return ratio < 0.01 ? 'A' : 'B';
    if (source === 'persp' || source === 'foto') return ratio < 0.03 ? 'B' : 'C';
    return 'C';
  }

  const CLASS_LABEL = { A: 'A · zaupanja vredna', B: 'B · uporabna s kontrolo', C: 'C · groba (ponudba)' };

  function segClass(seg, st, cm) {
    const source = inferSource(seg, st);
    return classOf(source, segTolMm(seg, st, cm), cm);
  }

  // neodvisne vire združimo s kvadratnim prenosom (ne vsoto) — spec §5
  function rssTolMm(listMm) {
    const s = (listMm || []).reduce((a, v) => a + Math.pow(Number(v) || 0, 2), 0);
    return Math.round(Math.sqrt(s) * 10) / 10;
  }

  // ── 2. Veriga razmikov (US-2) ──────────────────────────────────────────────
  // gapsCm: izmerjeni razmiki polj; totalCm: celotna dolžina; maxSpacingCm:
  // največji dovoljen razmik profila (ROMB-67 145, POLNA-128 110, DESKA-150 133)
  function chainCheck(gapsCm, totalCm, maxSpacingCm) {
    const gaps = (gapsCm || []).map((v) => Number(v) || 0).filter((v) => v > 0);
    const n = gaps.length;
    const sumCm = Math.round(gaps.reduce((a, b) => a + b, 0) * 10) / 10;
    const total = Math.round(Number(totalCm) || 0);
    const deltaCm = Math.round((total - sumCm) * 10) / 10; // >0: veriga krajša
    const deltaMm = Math.round(deltaCm * 10);
    const thresholdMm = Math.max(10, Math.round(total * 0.1)); // max(10 mm, 1 %)
    const within = Math.abs(deltaMm) <= thresholdMm;
    let suggestion = null;
    if (!within && n > 0) {
      if (deltaCm < 0) {
        // vsota daljša od celote — enakomerno skrči vsak razmik
        suggestion = {
          type: 'shrink',
          adjCm: Math.round((Math.abs(deltaCm) / n) * 10) / 10,
          text: `Zmanjšaj vsak razmik za ${(Math.abs(deltaCm) / n).toFixed(1).replace('.', ',')} cm (veriga je za ${Math.abs(deltaCm).toFixed(1).replace('.', ',')} cm daljša od celote).`,
        };
      } else {
        // vsota krajša — dodaj steber v prosti razmik
        const maxS = Number(maxSpacingCm) || 145;
        const proposedGap = Math.round((sumCm / n) * 10) / 10;
        suggestion = {
          type: 'add-post',
          maxSpacingCm: maxS,
          extraGapCm: proposedGap <= maxS ? Math.round((deltaCm / 2) * 10) / 10 : 0,
          text: `Veriga je za ${deltaCm.toFixed(1).replace('.', ',')} cm krajša — dodaj steber (največji razmik profila ${maxS} cm).`,
        };
      }
    }
    return { n, sumCm, totalCm: total, deltaCm, deltaMm, thresholdMm, within, gaps, suggestion };
  }

  // enakomerna prerazporeditev pri skrčenju: vrne popravljene vrednosti
  function chainEven(gapsCm, totalCm) {
    const gaps = (gapsCm || []).map((v) => Number(v) || 0);
    const n = gaps.length;
    if (!n) return gaps;
    const target = (Number(totalCm) || 0) / n;
    return gaps.map(() => Math.round(target * 10) / 10);
  }

  // ── 3. Diagonale pravokotnika (US-3) ────────────────────────────────────────
  // quadCm: 4 točke {x,y} v cm (vrstni red okoli pravokotnika)
  function diagonalCheck(quadCm) {
    const q = Array.isArray(quadCm) ? quadCm.filter((p) => p && isFinite(p.x) && isFinite(p.y)) : [];
    if (q.length !== 4) return null;
    const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
    const d1 = dist(q[0], q[2]);
    const d2 = dist(q[1], q[3]);
    const diffMm = Math.round(Math.abs(d1 - d2) * 10);
    const within = diffMm <= 10;
    // notranji koti iz vektorjev; odstop od 90°
    const angles = q.map((p, i) => {
      const prev = q[(i - 1 + 4) % 4];
      const next = q[(i + 1) % 4];
      const ux = p.x - prev.x, uy = p.y - prev.y;
      const vx = next.x - p.x, vy = next.y - p.y;
      const dot = ux * vx + uy * vy;
      const cross = ux * vy - uy * vx;
      let deg = Math.atan2(Math.abs(cross), dot) * 180 / Math.PI;
      deg = Math.round(deg * 10) / 10;
      return { at: i, deg, dev: Math.round(Math.abs(deg - 90) * 10) / 10 };
    });
    const worstDev = Math.max(...angles.map((a) => a.dev));
    return {
      d1Cm: Math.round(d1 * 10) / 10,
      d2Cm: Math.round(d2 * 10) / 10,
      diffMm, within, angles, worstDev,
    };
  }

  // ── 4. Kakovost homografije (rezidual vogalov v px) ────────────────────────
  function homographyResidualPx(H, src, dst, applyH) {
    if (!H || !Array.isArray(src) || !Array.isArray(dst)) return null;
    let sum = 0, n = 0;
    for (let i = 0; i < src.length && i < dst.length; i++) {
      const p = typeof applyH === 'function' ? applyH(H, src[i]) : null;
      if (!p) continue;
      const dx = p.x - dst[i].x, dy = p.y - dst[i].y;
      sum += dx * dx + dy * dy; n++;
    }
    if (!n) return null;
    return Math.round(Math.sqrt(sum / n) * 100) / 100;
  }

  // ── 5. Laserski merilnik — parser besedila (US-4) ───────────────────────────
  // Sprejemi: "1.215 m", "1215", "121,5 cm", "2.45", "0.82m". Brez klica v
  // zunanje storitve; neznan vrstni niz vrne ok:false in ročni vnos ostane.
  function laserParse(rawText) {
    const raw = String(rawText == null ? '' : rawText).trim().replace(/ /g, ' ');
    if (!raw) return { ok: false, cm: 0, raw: '', reason: 'prazno' };
    const mUnit = raw.match(/(-?\d+(?:[.,]\d+)?)\s*(mm|cm|dm|m|mtr|metrov|mm|cm)\b/i);
    let val = 0, unit = '';
    if (mUnit) {
      val = parseFloat(mUnit[1].replace(',', '.'));
      unit = mUnit[2].toLowerCase();
    } else {
      const mNum = raw.match(/-?\d+(?:[.,]\d+)?/);
      if (!mNum) return { ok: false, cm: 0, raw, reason: 'številke ni' };
      val = parseFloat(mNum[0].replace(',', '.'));
      // pika vrednost pod 100 → metri (1.215); celo brez enote → mm
      unit = (mNum[0].includes('.') || val < 100) ? 'm' : 'mm';
    }
    let cm = 0;
    if (unit === 'm' || unit === 'mtr' || unit === 'metrov') cm = val * 100;
    else if (unit === 'cm') cm = val;
    else if (unit === 'dm') cm = val * 10;
    else if (unit === 'mm') cm = val / 10;
    cm = Math.round(cm * 10) / 10;
    if (!(cm > 0) || cm > 10000) return { ok: false, cm: 0, raw, reason: 'nesmiselna vrednost' };
    return { ok: true, cm, raw, unit };
  }

  // ── 6. Zgodovina stanja (US-5): kalibracija gre z undo nazaj ────────────────
  const SNAP_KEYS = ['outline', 'segments', 'scale', 'refCm', 'persp', 'perspPts',
    'height', 'spacing', 'kind', 'pad', 'boardDir', 'lengthBasis', 'lengthCm'];

  function snapshotCapture(st) {
    const out = {};
    SNAP_KEYS.forEach((k) => { out[k] = st[k] === undefined ? null : st[k]; });
    return JSON.stringify(out);
  }

  function applySnapshot(st, json) {
    const o = typeof json === 'string' ? JSON.parse(json) : (json || {});
    ['outline', 'segments', 'perspPts'].forEach((k) => { st[k] = Array.isArray(o[k]) ? o[k].map((p) => ({ ...p })) : []; });
    st.persp = o.persp ? JSON.parse(JSON.stringify(o.persp)) : null;
    ['scale', 'refCm', 'height', 'spacing', 'pad'].forEach((k) => { if (o[k] !== undefined && o[k] !== null) st[k] = Number(o[k]) || 0; });
    ['kind', 'boardDir', 'lengthBasis'].forEach((k) => { if (typeof o[k] === 'string' && o[k]) st[k] = o[k]; });
    if (typeof o.lengthCm === 'number') st.lengthCm = o.lengthCm;
    st.pending = null; st.chain = []; st.hover = null; st.cur = null;
    st._plane = null; st._planeKey = null;
  }

  // ── 7. Povzetek kakovosti in izvoz (US-1, US-6) ─────────────────────────────
  function qualitySummary(segments, cmOfSeg) {
    const list = (segments || []).filter((s) => !s.ref && s.role !== 'check');
    const bySource = {}, byClass = { A: 0, B: 0, C: 0 };
    const rows = list.map((s) => {
      const cm = Math.round(((typeof cmOfSeg === 'function' ? cmOfSeg(s) : Number(s.cm) || 0) || 0) * 10) / 10;
      const source = inferSource(s, {});
      const tol = segTolMm(s, {}, cm);
      const cls = classOf(source, tol, cm);
      bySource[source] = (bySource[source] || 0) + 1;
      byClass[cls] += 1;
      return { seg: s, cm, source, tolMm: tol, cls };
    });
    const worst = byClass.C ? 'C' : byClass.B ? 'B' : byClass.A ? 'A' : '—';
    return { rows, bySource, byClass, worst, keyBad: rows.filter((r) => r.cls === 'C' && Number(r.seg.cm) > 0) };
  }

  function sourceCountText(bySource) {
    const order = ['laser', 'meter', 'persp', 'foto'];
    const names = { laser: 'laser', meter: 'meter', persp: 'foto·persp.', foto: 'foto' };
    return order.filter((k) => bySource[k]).map((k) => `${bySource[k]}× ${names[k]}`).join(', ') || 'brez mer';
  }

  function sheetFooterText(st, cmOfSeg, chain, diag) {
    const q = qualitySummary(st.segments || [], cmOfSeg);
    let t = `Vir mer: ${sourceCountText(q.bySource)} · najslabši razred ${q.worst}`;
    if (q.worst === 'C') t += ' · mere C so za ponudbo (±2–3 cm); pred razrezom preveri z metrom/laserjem';
    if (chain && chain.n) t += ` · veriga ${chain.within ? 'zaprta' : 'NEZAPRTA'} (odstop ${chain.deltaMm} mm)`;
    if (diag) t += ` · diagonali ${diag.within ? 'enaki' : 'NEENAKI'} (${diag.diffMm} mm)`;
    return t;
  }

  function segmentsCsv(st, cmOfSeg) {
    const head = ['oznaka', 'dolzina_cm', 'vir', 'toleranca_mm', 'razred', 'opomba'];
    const q = qualitySummary(st.segments || [], cmOfSeg);
    const esc = (v) => {
      const s = String(v == null ? '' : v);
      return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [head.join(',')];
    q.rows.forEach((r) => {
      lines.push([
        r.seg.label || '', r.cm || 0, SOURCES[r.source]?.label || r.source,
        r.tolMm, r.cls, r.seg.note || '',
      ].map(esc).join(','));
    });
    return lines.join('\n');
  }

  return {
    SOURCES, CLASS_LABEL,
    inferSource, tolMmFor, segTolMm, classOf, segClass, rssTolMm,
    chainCheck, chainEven, diagonalCheck, homographyResidualPx,
    laserParse, snapshotCapture, applySnapshot,
    qualitySummary, sourceCountText, sheetFooterText, segmentsCsv,
  };
});
