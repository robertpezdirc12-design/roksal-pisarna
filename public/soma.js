/* ─── Roksal · SOMA delovni prostor (v3.78) ───────────────────────────────────
   SOMA je v Roksalu STRAN, ki se odpre s klikom v meniju — delovni prostor z
   3D pogledom sestava, seznamom delov, merami, ki jih lahko spreminjaš, in
   izvozi (DXF, STL, paket za namizno SOMA). Nič ne teče zunaj pisarne.

   Kaj je tu in kaj ni:
     · geometrija sestava pride iz Roksalovega generatorja (`Quote3D.build`, isti
       parametri kot Delavnica) — to je pregled sestava, ne B-rep model;
     · količine, palice, masa in cena pridejo iz `wsCompute` (Roksal ostane vir
       resnice); sprememba mere je PREDOGLED in se ne zapiše v načrt;
     · pravi B-rep (STEP, CadQuery/OpenCascade, pritrdila in konzole, ki jih
       Roksal ne modelira) izdela namizna SOMA iz paketa `roksal-soma-*.zip`.
       Njena koda se v Roksal ne prenaša (GPL-3.0) in tu ne teče.

   Povezava z namizno SOMA ostaja izmenjava datotek (`docs/EXTERNAL-BRIDGES.md`:
   »every bridge is a file handoff«). */
(function () {
  'use strict';

  const HANDOFF_SCHEMA = 'roksal.soma/1';

  // ── mapiranje naših virov mer (v3.76) v SOMA handoff ──────────────────────
  // SOMA pozna: measured | assumed | standard; confidence: high | medium | low.
  const SRC_MAP = {
    rocno: { source: 'measured', confidence: 'high', note: 'vpisano/preverjeno z metrom' },
    meritev: { source: 'measured', confidence: 'high', note: 'izmerjeno' },
    foto: { source: 'measured', confidence: 'low', note: 'odčitano s fotografije — preveri z metrom' },
    'dimenzija na risbi': { source: 'measured', confidence: 'medium', note: 'dimenzija na risbi' },
    'iz risbe (brez dimenzije)': { source: 'measured', confidence: 'low', note: 'iz risbe brez dimenzije' },
    izracun: { source: 'measured', confidence: 'medium', note: 'izračunano iz drugih mer' },
    privzeto: { source: 'assumed', confidence: 'low', note: 'privzetek programa — ni izmerjeno' },
    ni_zabelezen: { source: 'assumed', confidence: 'low', note: 'vir ni zabeležen' },
    pisarna: { source: 'assumed', confidence: 'medium', note: 'vpisano v pisarni, brez izmere' },
    ai: { source: 'assumed', confidence: 'low', note: 'AI predlog — ni izmerjeno, potrebna potrditev' },
  };

  function srcInfo(raw) {
    return SRC_MAP[raw] || { source: 'assumed', confidence: 'low', note: 'vir ni znan' };
  }

  function dimsOf(d) {
    // viri mer pridejo iz Delavnice (v3.76); če modula ni, ga ne izmišljamo
    let rows = [];
    try { rows = (typeof wsDimSources === 'function' ? wsDimSources(d) : { rows: [] }).rows || []; } catch (e) { rows = []; }
    const val = {
      length_cm: Number(d.length_cm) || 0,
      height_cm: Number(d.height_cm) || 0,
      post_spacing: Number(d.post_spacing) || 0,
      board_w: Number(d.board_w) || 0,
      board_gap: Number(d.board_gap) || 0,
    };
    const label = {
      length_cm: 'Dolžina', height_cm: 'Višina / globina', post_spacing: 'Razmik stebrov',
      board_w: 'Širina deske', board_gap: 'Reža med deskami',
    };
    const unit = { length_cm: 'cm', height_cm: 'cm', post_spacing: 'cm', board_w: 'mm', board_gap: 'mm' };
    return rows.map((r) => {
      const info = srcInfo(r.src);
      return {
        id: r.key,
        label: label[r.key] || r.key,
        value: val[r.key],
        unit: unit[r.key] || 'mm',
        source: info.source,
        confidence: info.confidence,
        roksal_source: r.src,
        note: info.note,
      };
    }).filter((x) => x.value > 0);
  }

  // ── sestava handoff datoteke ──────────────────────────────────────────────
  // ── podpis paketa (v3.87) ────────────────────────────────────────────────
  // Paket gre iz pisarne, model se vrne — in takrat mora biti jasno, IZ KATEREGA
  // paketa je nastal. Podpis je kratek in ponovljiv: izpeljan iz mer in virov
  // (ne iz ure), zato je isti na obeh straneh in ga človek lahko prepiše.
  function fnv8(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = (h + (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24)) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  }

  function handoffSignature(d) {
    const drawingId = Number(d && d.id) || 0;
    const rev = Number(d && d.rev) || 1;
    let dims = [];
    try { dims = dimsOf(d) || []; } catch (e) { dims = []; }
    const basis = JSON.stringify({
      drawing: drawingId,
      rev,
      system: String((d && d.system) || ''),
      values: dims.map((x) => [x.id, x.value, x.source]),
    });
    const hash = fnv8(basis);
    return { id: 'RH-' + drawingId + '-R' + rev + '-' + hash, hash, rev, drawing_id: drawingId || null };
  }

  function buildHandoff(d) {
    const m = (typeof wsCompute === 'function') ? wsCompute(d) : {};
    const sys = (typeof wsSys === 'function' ? wsSys(d.system) : { label: d.system || '' });
    const code = (typeof wsSpecCode === 'function') ? wsSpecCode(d, m) : String(d.title || '');
    const dims = dimsOf(d);
    const features = [];
    if (Number(d.post_size) > 0) {
      features.push({ kind: 'post', size_mm: Number(d.post_size), spacing_cm: Number(d.post_spacing) || 0,
        note: 'steber profila; prerez po profilu iz Roksalove knjižnice' });
    }
    if (Number(d.board_w) > 0) {
      features.push({ kind: 'board', width_mm: Number(d.board_w), gap_mm: Number(d.board_gap) || 0,
        direction: d.board_dir === 'pokoncno' ? 'vertical' : 'horizontal' });
    }
    if (Number(d.post_size) > 0) {
      features.push({ kind: 'bracket', target: 'post base', note: 'konzola/sidro stebra — del, ki ga Roksal ne modelira v 3D' });
    }
    const rules = [];
    (m.rules || []).forEach((r) => { if (r && r.text) rules.push((r.ok ? '' : 'POZOR — ne velja: ') + r.code + ': ' + r.text); });
    const srcCount = dims.reduce((acc, x) => { acc[x.source] = (acc[x.source] || 0) + 1; return acc; }, {});
    return {
      schema: HANDOFF_SCHEMA,
      signature: handoffSignature(d),
      product: `${sys.label || d.system} ${Math.round(Number(d.length_cm) || 0)} × ${Math.round(Number(d.height_cm) || 0)} cm`,
      unit: 'mm',
      project: {
        code,
        title: String(d.title || ''),
        revision: Number(d.rev) || 1,
        system: String(d.system || ''),
        roksal_drawing_id: Number(d.id) || null,
        created_at: new Date().toISOString(),
      },
      dimensions: dims,
      features,
      rules: rules.slice(0, 20),
      required_outputs: ['step', 'dxf'],
      notes: [
        'Mere nosijo vir in zanesljivost. `assumed` pomeni, da mera NI izmerjena — agent naj jo vpraša, ne ugiba.',
        'Roksal ostane vir resnice za količine in razrez; SOMA naj izdela geometrijo dela (STEP/DXF).',
        'Cene, kupci in ponudbe niso del te datoteke in ne smejo priti v noben model.',
      ],
      source_summary: srcCount,
    };
  }

  function notesMd(d, handoff) {
    const m = (typeof wsCompute === 'function') ? wsCompute(d) : {};
    const lines = [
      '# ' + (d.title || 'Načrt') + ' — navodila za SOMA',
      '',
      'Naročilo: ' + (d.project_title || 'brez naročila'),
      'Sistem: ' + (handoff.project.system || '') + ' · revizija R' + handoff.project.revision,
      'Koda: ' + handoff.project.code,
      '',
      '## Kaj naj nastane',
      '- Geometrija za dele, ki jih Roksal ne modelira v 3D (pritrdila, konzole, priključki).',
      '- Izvoz: STEP (in DXF, če je del raven).',
      '',
      '## Mere',
      'Vse mere so v `inputs/roksal.json` z virom:',
    ];
    handoff.dimensions.forEach((x) => lines.push(`- ${x.label}: ${x.value} ${x.unit} — ${x.source} (${x.confidence})${x.note ? ' · ' + x.note : ''}`));
    if (handoff.source_summary.assumed) {
      lines.push('', '**Pozor:** ' + handoff.source_summary.assumed + ' mer je `assumed` (niso izmerjene). Pred izdelavo jih potrdi človek.');
    }
    lines.push('', '## Pravila izračuna (Roksal)');
    (handoff.rules.length ? handoff.rules : ['ni posebnih pravil']).forEach((r) => lines.push('- ' + r));
    lines.push('', '## Razrez (za križno preverjanje)', 'Kosi so v `parts.csv` — ' + (Number(m.piecesCount) || 0) + ' kosov, ' + (Number(m.barsCount) || 0) + ' palic v Roksalovem razrezu.');
    lines.push('', 'Roksal ostane vir resnice za količine; SOMA naj ne spreminja razreza.');
    return lines.join('\n');
  }

  const AGENTS_MD = [
    '# Pravila za agenta (Roksal → SOMA)',
    '',
    '1. Preberi `inputs/roksal.json` in `NOTES.md`. Mere z `source: "assumed"` niso izmerjene — vprašaj, ne ugibaj.',
    '2. Zapiši model v `model.py` s `param()` za vse mere iz handoffa, da jih je mogoče spreminjati.',
    '3. Zaženi `soma build`, nato `soma inspect` in preveri gabarite proti `inputs/roksal.json`.',
    '4. Izvozi `soma export --format step` (in `dxf`, če je del raven) v `exports/`.',
    '5. Ne dodajaj kupcev, cen ali osebnih podatkov v model.',
    '6. Ne spreminjaj Roksalovega razreza — ta ostane v Roksalu.',
  ].join('\n');

  function partsCsv(d) {
    const m = (typeof wsCompute === 'function') ? wsCompute(d) : {};
    const rows = [['profil', 'kod', 'dolzina_mm', 'kos']];
    Object.keys(m.bars || {}).forEach((k) => {
      const b = m.bars[k];
      if (!b || b.minor) return;
      (b.pieces || []).forEach((p) => {
        rows.push([(b.profile && b.profile.name) || k, p.code || '', Math.round(Number(p.len) || 0), 1]);
      });
    });
    return rows.map((r) => r.map((c) => (/[",;\n]/.test(String(c)) ? '"' + String(c).replace(/"/g, '""') + '"' : c)).join(';')).join('\n');
  }

  // ── minimalen ZIP (STORE, brez stiskanja) — brez zunanjih knjižnic ────────
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(buf) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function zip(files) {
    const enc = new TextEncoder();
    const chunks = [];
    const central = [];
    let offset = 0;
    files.forEach((f) => {
      const name = enc.encode(f.name);
      const data = enc.encode(String(f.content));
      const crc = crc32(data);
      const local = new Uint8Array(30 + name.length);
      const dv = new DataView(local.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);          // version needed
      dv.setUint16(6, 0x0800, true);      // UTF-8 flag
      dv.setUint16(8, 0, true);           // store
      dv.setUint16(10, 0, true);          // time
      dv.setUint16(12, 0, true);          // date
      dv.setUint32(14, crc, true);
      dv.setUint32(18, data.length, true);
      dv.setUint32(22, data.length, true);
      dv.setUint16(26, name.length, true);
      dv.setUint16(28, 0, true);
      local.set(name, 30);
      chunks.push(local, data);
      const cen = new Uint8Array(46 + name.length);
      const cv = new DataView(cen.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cen.set(name, 46);
      central.push(cen);
      offset += local.length + data.length;
    });
    const cenSize = central.reduce((s, c) => s + c.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cenSize, true);
    ev.setUint32(16, offset, true);
    const all = chunks.concat(central, [eocd]);
    const total = all.reduce((s, c) => s + c.length, 0);
    const out = new Uint8Array(total);
    let p = 0;
    all.forEach((c) => { out.set(c, p); p += c.length; });
    return out;
  }

  // tehnični list za paket: izračun + predpostavke (brez skritih številk)
  function tehnikaSheet(d, over) {
    let m = {};
    try { m = (typeof wsCompute === 'function') ? wsCompute(d) : {}; } catch (e) { m = {}; }
    const sec = (typeof sectionsOf === 'function') ? sectionsOf(m) : {};
    const sections = {
      post: sec.post ? { w: sec.post.w, h: sec.post.h } : null,
      rail: sec.rail ? { w: sec.rail.w, h: sec.rail.h } : null,
      board: sec.board ? { w: sec.board.w, h: sec.board.h } : null,
    };
    if (typeof TEHNIKA === 'undefined') return { schema: 'roksal.tehnika/1', error: 'modul tehnike ni naložen' };
    const out = TEHNIKA.compute(d, m, sections, over);
    return {
      schema: 'roksal.tehnika/1',
      note: 'Ocena z zapisanimi predpostavkami. Ni statični izračun; za gradbeno dovoljenje je potreben pooblaščen statik.',
      drawing_id: Number(d && d.id) || null,
      revision: Number(d && d.rev) || 1,
      wind_pressure_pa: out.q,
      geometry: out.geometry,
      assumptions: Object.assign({}, out.opts),
      checks: out.rows.map((r) => ({
        key: r.key, label: r.label, value: r.value, unit: r.unit,
        limit: r.limit, utilization_pct: r.pct, ok: r.ok, formula: r.formula,
      })),
      applicable: out.applicable,
      applicable_note: out.why || '',
      verdict: { ok: out.ok, worst: out.worst },
      // v3.91: inverz preverb — največji razmik stebrov in katera preverba ga omeji
      max_spacing: (() => {
        const mx = (typeof TEHNIKA !== 'undefined' && TEHNIKA.maxSpacing) ? TEHNIKA.maxSpacing(d, m, sections, over) : null;
        if (!mx) return null;
        return {
          applicable: mx.applicable,
          applicable_note: mx.why || '',
          s_max_cm: mx.s_max_cm,
          current_cm: mx.current_cm,
          ok: mx.ok,
          utilization_pct: mx.pct,
          governing: mx.governing,
          by_check: (mx.rows || []).map((r) => ({ key: r.key, label: r.label, s_max_cm: r.cm })),
          note: 'Meja po istem modelu in istih predpostavkah (†). Ni priporočilo za gradnjo; potrdi pri statiku.',
        };
      })(),
      // v3.92: računske variante (ena sprememba naenkrat) — ne cena, le meja
      variants: (() => {
        const vr = (typeof TEHNIKA !== 'undefined' && TEHNIKA.variants) ? TEHNIKA.variants(d, m, sections, over) : null;
        if (!vr) return null;
        return {
          applicable: vr.applicable,
          current_cm: vr.current_cm,
          any_fix: !!vr.anyFix,
          items: (vr.items || []).map((i) => ({ key: i.key, label: i.label, changes: i.changes, s_max_cm: i.s_max_cm, governing: i.governing, ok: i.ok })),
          note: 'Računske variante, ne ponudba: cena in dobavljivost se tu ne izračunata.',
        };
      })(),
    };
  }

  function packageFiles(d) {
    const handoff = buildHandoff(d);
    return {
      handoff,
      files: [
        { name: 'inputs/roksal.json', content: JSON.stringify(handoff, null, 2) },
        // v3.87: podpis stoji tudi kot ločena datoteka — namizna SOMA ga lahko
        // prepiše v glavo izvoza in Roksal ob vrnitvi ve, iz katerega paketa je
        { name: 'signature.json', content: JSON.stringify({
          schema: 'roksal.soma-signature/1',
          signature: handoff.signature ? handoff.signature.id : '',
          hash: handoff.signature ? handoff.signature.hash : '',
          drawing_id: handoff.project ? handoff.project.roksal_drawing_id : null,
          revision: handoff.project ? handoff.project.revision : 1,
          note: 'Podpis je izpeljan iz mer in njihovih virov. Če se mere spremenijo, se podpis spremeni.',
        }, null, 2) },
        { name: 'NOTES.md', content: notesMd(d, handoff) },
        { name: 'AGENTS.md', content: AGENTS_MD },
        { name: 'parts.csv', content: partsCsv(d) },
        // v3.88: tehnični pregled gre s paketom — namizna SOMA vidi iste predpostavke
        { name: 'inputs/tehnika.json', content: JSON.stringify(tehnikaSheet(d), null, 2) },
        { name: '.gitignore', content: 'output/\nexports/\n*.step\n*.stl\n.soma/env/\n' },
      ],
    };
  }

  function download(name, bytes, type) {
    const blob = new Blob([bytes], { type: type || 'application/zip' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  // ime datoteke je čisto ASCII: brskalnik ime s šumniki v `download` zavrže
  // (prenos se potem imenuje »download«), zato č/š/ž prepišemo.
  const ASCII = { 'č': 'c', 'š': 's', 'ž': 'z', 'ć': 'c', 'đ': 'd', 'Č': 'C', 'Š': 'S', 'Ž': 'Z', 'Ć': 'C', 'Đ': 'D' };
  function baseName(d) {
    const base = String(d.title || 'nacrt')
      .replace(/[čšžćđČŠŽĆĐ]/g, (ch) => ASCII[ch] || ch)
      .replace(/[^\w -]+/g, '')
      .trim().replace(/\s+/g, '-').slice(0, 60) || 'nacrt';
    return 'roksal-soma-' + base + '-R' + (Number(d.rev) || 1);
  }
  function fileNameFor(d) { return baseName(d) + '.zip'; }

  // ── branje odgovora iz SOMA ───────────────────────────────────────────────
  // Sheme SOMA ne poznamo vnaprej in si je ne izmišljamo: prepoznamo, kar je v
  // datoteki, in povemo, česar nismo prepoznali.
  function readSomaJson(text) {
    let obj = null;
    try { obj = JSON.parse(text); } catch (e) { return { ok: false, error: 'Datoteka ni JSON.' }; }
    const arr = [];
    const push = (x, kind) => { if (x && typeof x === 'object') arr.push({ kind, x }); };
    ['parts', 'items', 'bom', 'components', 'rows'].forEach((k) => {
      if (Array.isArray(obj && obj[k])) obj[k].forEach((x) => push(x, k));
    });
    const parts = arr.map(({ kind, x }) => {
      const name = x.name || x.part || x.designation || x.title || x.label || '';
      const qty = Number(x.qty != null ? x.qty : (x.quantity != null ? x.quantity : x.count)) || 0;
      const len = Number(x.length_mm || x.length || x.len || 0) || 0;
      return { from: kind, name: String(name), qty, len_mm: len };
    }).filter((p) => p.name || p.qty);
    const dims = [];
    ['dimensions', 'measures', 'bbox'].forEach((k) => {
      if (Array.isArray(obj && obj[k])) obj[k].forEach((d) => dims.push({ id: d.id || d.name || '', value: Number(d.value || d.mm || 0), unit: d.unit || 'mm' }));
      else if (obj && obj[k] && typeof obj[k] === 'object') {
        Object.keys(obj[k]).forEach((kk) => { const v = Number(obj[k][kk]); if (isFinite(v)) dims.push({ id: kk, value: v, unit: 'mm' }); });
      }
    });
    const known = (obj && (obj.schema || obj.version || obj.generator)) || '';
    return { ok: true, schema: String(known), parts, dims, keys: Object.keys(obj || {}).slice(0, 20), raw: obj };
  }

  function compareWithModel(res, d) {
    const m = (typeof wsCompute === 'function') ? wsCompute(d) : {};
    const ours = { pieces: Number(m.piecesCount) || 0, bars: Number(m.barsCount) || 0, kg: Math.round(Number(m.kg) || 0) };
    const theirs = {
      parts: res.parts.length,
      qty: res.parts.reduce((s, p) => s + p.qty, 0),
      lenMm: res.parts.reduce((s, p) => s + p.qty * p.len_mm, 0),
    };
    return { ours, theirs };
  }

  // ═══ v3.78 · delovni prostor ══════════════════════════════════════════════
  // Skupine delov v sestavu. Geometrijo sestavi Roksalov generator (`Quote3D`),
  // tu jo samo označimo, da jo je mogoče izbrati in poudariti.
  const GROUPS = {
    posts: { label: 'Stebri in profili', color: '#a3a09b' },
    rails: { label: 'Letve in nosilci', color: '#8d8d92' },
    boards: { label: 'Deske', color: '#b98a5e' },
    fix: { label: 'Kapice, noge, obrobe', color: '#3f3f42' },
  };
  const GROUP_ORDER = ['posts', 'rails', 'boards', 'fix'];

  function groupOf(b) {
    if (b.mat === 'wood') return 'boards';
    if (b.mat === 'dark') return 'fix';
    if (b.mat === 'alu' && Number(b.h) > 0.45) return 'posts';
    return 'rails';
  }

  // ── pravi prerezi (v3.79) ────────────────────────────────────────────────
  // Prerez ni izmišljen: preberemo ga iz imena profila v Roksalovi knjižnici
  // (»Deska WoodCore 150×25« → 150 × 25 mm), zato je v 3D res toliko, kolikor
  // je na razrezu. Če profila ni, ostane mera iz risbe in to je vidno.
  function parseSection(name) {
    const mt = String(name || '').match(/(\d+(?:[.,]\d+)?)\s*[×x]\s*(\d+(?:[.,]\d+)?)/);
    if (!mt) return null;
    const a = Number(String(mt[1]).replace(',', '.'));
    const b = Number(String(mt[2]).replace(',', '.'));
    if (!(a > 0) || !(b > 0)) return null;
    return { w: a, h: b };
  }

  function sectionsOf(m) {
    const out = { post: null, board: null, rail: null, joist: null, source: {} };
    Object.keys((m && m.bars) || {}).forEach((k) => {
      const b = m.bars[k];
      if (!b || b.minor || !b.profile) return;
      const sec = parseSection(b.profile.name);
      if (!sec) return;
      let slot = null;
      if (/^steber/.test(k)) slot = 'post';
      else if (/^(deska|polna|romb|kubo|rocaj|morala)/.test(k)) slot = 'board';
      else if (/^letva/.test(k)) slot = 'rail';
      else if (/^(nosilec|aluProfil)/.test(k)) slot = 'joist';
      if (slot && !out[slot]) { out[slot] = sec; out.source[slot] = b.profile.name; }
    });
    return out;
  }

  const mm = (v) => Math.max(0.004, Number(v) / 1000);

  // Sestav za pregled: škatle s PRAVIM prerezom in skupino (brez hevristike).
  function somaBuild(d, m) {
    const sec = sectionsOf(m);
    const system = d.system || 'ograja';
    const L = Math.max(0.5, (Number(d.length_cm) || 100) / 100);
    const H = Math.max(0.4, (Number(d.height_cm) || 110) / 100);
    const spc = Math.max(0.2, (Number(d.post_spacing) || 120) / 100);
    const post = sec.post || { w: Number(d.post_size) || 68, h: Number(d.post_size) || 68 };
    const board = sec.board || { w: Number(d.board_w) || 140, h: 25 };
    const rail = sec.rail || { w: 45, h: 55 };
    const joist = sec.joist || { w: 20, h: 60 };
    const gap = Math.max(0, (Number(d.board_gap) || 0) / 1000);
    const vertical = d.board_dir === 'pokoncno';
    const B = [];
    const put = (x, y, z, w, dd, h, g) => B.push({ x, y, z, w, d: dd, h, g });
    const bw = mm(board.w), bt = mm(board.h);
    const pw = mm(post.w), pd = mm(post.h);
    const railH = mm(Math.min(rail.w, rail.h)), railD = mm(Math.max(rail.w, rail.h));

    if (system === 'ograja') {
      const n = Math.max(1, Math.ceil(L / spc));
      const step = L / n;
      const clearH = Math.max(0.2, H - railD - railD);
      for (let i = 0; i <= n; i++) {
        const px = -L / 2 + i * step;
        put(px - pw / 2, -pd / 2, 0, pw, pd, H, 'posts');
        put(px - pw / 2 - 0.01, -pd / 2 - 0.01, H, pw + 0.02, pd + 0.02, 0.02, 'fix');
      }
      put(-L / 2, -railD / 2, H - railD, L, railD, railH, 'rails');
      put(-L / 2, -railD / 2, railD, L, railD, railH, 'rails');
      if (!vertical) {
        const rows = Math.max(1, Math.floor((clearH + gap) / (bw + gap)));
        for (let r = 0; r < rows; r++) {
          const z = railH + railD + r * (bw + gap);
          for (let f = 0; f < n; f++) {
            const cx = -L / 2 + f * step + step / 2;
            put(cx - Math.max(0.05, step - pw - 0.01) / 2, -bt / 2, z, Math.max(0.05, step - pw - 0.01), bt, bw, 'boards');
          }
        }
      } else {
        const cols = Math.max(1, Math.floor((L + gap) / (bw + gap)));
        for (let c = 0; c < cols; c++) put(-L / 2 + c * (bw + gap), -bt / 2, railH + railD, bw, bt, clearH, 'boards');
      }
    } else if (system === 'terasa' || system === 'napusc') {
      const depth = Math.max(0.6, H);
      const jS = Math.max(0.2, spc);
      const jCount = Math.max(2, Math.floor(depth / jS) + 1);
      const deckZ = system === 'napusc' ? 2.45 : 0.32;
      const jh = mm(Math.max(joist.w, joist.h)), jw = mm(Math.min(joist.w, joist.h));
      for (let j = 0; j < jCount; j++) {
        const jy = -depth / 2 + (j * depth) / (jCount - 1);
        put(-L / 2, jy - jw / 2, deckZ - jh, L, jw, jh, 'rails');
      }
      put(-L / 2, -depth / 2 - jw / 2, deckZ - jh, jw, depth + jw, jh, 'rails');
      put(L / 2 - jw, -depth / 2 - jw / 2, deckZ - jh, jw, depth + jw, jh, 'rails');
      if (system !== 'napusc') {
        [[-L / 2 + 0.06, -depth / 2 + 0.06], [L / 2 - 0.06, -depth / 2 + 0.06],
         [-L / 2 + 0.06, depth / 2 - 0.06], [L / 2 - 0.06, depth / 2 - 0.06]].forEach((p) => {
          put(p[0] - 0.05, p[1] - 0.05, 0, 0.1, 0.1, deckZ - jh, 'fix');
        });
      } else {
        const nC = Math.max(2, Math.round(L / 3));
        for (let k = 0; k < nC; k++) {
          const nx = -L / 2 + (k * L) / (nC - 1);
          put(nx - 0.06, depth / 2 - 0.12, 0, 0.12, 0.12, deckZ - jh, 'fix');
        }
      }
      const rowsD = Math.max(1, Math.floor((depth + gap) / (bw + gap)));
      for (let rr = 0; rr < rowsD; rr++) put(-L / 2, -depth / 2 + rr * (bw + gap), deckZ, L, bw, bt, 'boards');
    } else {
      const wallH = Math.max(0.5, H);
      const profCount = Math.max(2, Math.ceil(L / Math.max(0.4, spc)) + 1);
      for (let q = 0; q < profCount; q++) {
        const ax = -L / 2 + (q * L) / (profCount - 1);
        put(ax - pw / 2, -0.03, 0, pw, 0.05, wallH, 'posts');
      }
      put(-L / 2, -0.03, 0, L, 0.07, mm(Math.max(rail.w, rail.h)) * 0.8, 'rails');
      put(-L / 2, -0.03, wallH - mm(Math.max(rail.w, rail.h)) * 0.8, L, 0.07, mm(Math.max(rail.w, rail.h)) * 0.8, 'rails');
      if (vertical !== false) {
        const colsW = Math.max(1, Math.floor((L + gap) / (bw + gap)));
        for (let cw = 0; cw < colsW; cw++) put(-L / 2 + cw * (bw + gap), -0.03, 0.02, bw, bt * 0.9, wallH - 0.04, 'boards');
      } else {
        const rowsW = Math.max(1, Math.floor((wallH + gap) / (bw + gap)));
        for (let rw = 0; rw < rowsW; rw++) put(-L / 2, -0.03, 0.02 + rw * (bw + gap), L, bt * 0.9, bw, 'boards');
      }
    }
    return { boxes: B, sections: sec };
  }

  function somaScene(d) {
    let m = {};
    try { m = (typeof wsCompute === 'function') ? wsCompute(d) : {}; } catch (err) { m = {}; }
    const built = somaBuild(d, m);
    return { boxes: built.boxes, sections: built.sections, counts: {} };
  }

  function sectionsText(scene) {
    const s = (scene && scene.sections) || {};
    const out = [];
    if (s.post) out.push('Steber ' + s.post.w + '×' + s.post.h + ' mm');
    if (s.board) out.push('Deska ' + s.board.w + '×' + s.board.h + ' mm');
    if (s.rail) out.push('Letev ' + s.rail.w + '×' + s.rail.h + ' mm');
    if (s.joist) out.push('Nosilec ' + s.joist.w + '×' + s.joist.h + ' mm');
    return out.length ? out.join(' · ') : 'prereza ni v knjižnici profilov — mere iz risbe';
  }

  const DIM_FIELDS = [
    { key: 'length_cm', label: 'Dolžina', unit: 'cm', min: 50, max: 4000, step: 10 },
    { key: 'height_cm', label: 'Višina / globina', unit: 'cm', min: 40, max: 400, step: 5 },
    { key: 'post_spacing', label: 'Razmik stebrov', unit: 'cm', min: 40, max: 400, step: 5 },
    { key: 'board_w', label: 'Širina deske', unit: 'mm', min: 60, max: 300, step: 5 },
    { key: 'board_gap', label: 'Reža med deskami', unit: 'mm', min: 0, max: 40, step: 1 },
  ];

  function n(v) { return (typeof num === 'function') ? num(v) : String(v); }
  function e(v) { return (typeof esc === 'function') ? esc(v) : String(v); }
  function ok(msg, kind) { if (typeof toast === 'function') toast(msg, kind || 'ok'); }

  // ── izvozi ───────────────────────────────────────────────────────────────
  // DXF (R12, AC1009): vsak kos iz razreza je pravokotnik z kodo na svojem
  // sloju (profil). To je risba za žago, ne B-rep; STEP izdela namizna SOMA.
  function dxfOf(m) {
    const out = [];
    const put = (...v) => v.forEach((x) => out.push(String(x)));
    put('0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '0', 'ENDSEC');
    put('0', 'SECTION', '2', 'ENTITIES');
    let y = 0;
    let boxes = 0;
    Object.keys(m.bars || {}).forEach((k) => {
      const b = m.bars[k];
      if (!b || b.minor) return;
      const layer = String((b.profile && b.profile.code) || k).toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'KOS';
      const w = Number(b.profile && b.profile.w) || 60;
      (b.pieces || []).forEach((p) => {
        const len = Math.max(1, Math.round(Number(p.len) || 0));
        const qty = Math.max(1, Number(p.qty) || 1);
        for (let q = 0; q < qty; q++) {
          const x0 = 0, x1 = len, y0 = y, y1 = y + w;
          const line = (ax, ay, bx, by) => put('0', 'LINE', '8', layer, '10', ax, '20', ay, '11', bx, '21', by);
          line(x0, y0, x1, y0); line(x1, y0, x1, y1); line(x1, y1, x0, y1); line(x0, y1, x0, y0);
          put('0', 'TEXT', '8', layer, '10', x0 + 5, '20', y0 + Math.max(8, w * 0.35), '40', 12,
            '1', String(p.code || p.codes && p.codes[q] || ''));
          boxes++;
          y += w + 25;
        }
      });
    });
    put('0', 'ENDSEC', '0', 'EOF');
    return { text: out.join('\r\n') + '\r\n', boxes };
  }

  // STL (binarno): trikotniki iz škatel sestava — primerno za ogled/tisk,
  // ne za CNC. Mere v mm.
  function stlOf(boxes, title) {
    const tris = [];
    const push = (a, b, c) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      tris.push({ n: [nx / l, ny / l, nz / l], v: [a, b, c] });
    };
    boxes.forEach((box) => {
      const x0 = box.x * 1000, x1 = (box.x + box.w) * 1000;
      const y0 = box.y * 1000, y1 = (box.y + box.d) * 1000;
      const z0 = box.z * 1000, z1 = (box.z + box.h) * 1000;
      const v = [
        [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
        [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
      ];
      [[4, 5, 6], [4, 6, 7], [0, 2, 1], [0, 3, 2], [0, 1, 5], [0, 5, 4],
       [2, 3, 7], [2, 7, 6], [1, 2, 6], [1, 6, 5], [3, 0, 4], [3, 4, 7]].forEach((t) => push(v[t[0]], v[t[1]], v[t[2]]));
    });
    const buf = new ArrayBuffer(84 + tris.length * 50);
    const dv = new DataView(buf);
    const head = ('Roksal SOMA - ' + String(title || '').replace(/[^\x20-\x7E]/g, '-') + ' - mm').slice(0, 79);
    for (let i = 0; i < head.length; i++) dv.setUint8(i, head.charCodeAt(i) & 0x7F);
    dv.setUint32(80, tris.length, true);
    let off = 84;
    tris.forEach((t) => {
      t.n.forEach((c) => { dv.setFloat32(off, c, true); off += 4; });
      t.v.forEach((p) => p.forEach((c) => { dv.setFloat32(off, c, true); off += 4; }));
      dv.setUint16(off, 0, true); off += 2;
    });
    return new Uint8Array(buf);
  }

  // ═══ v3.80 · funkcije delovnega prostora ═════════════════════════════════
  // Kar SOMA zna (model, pregled, kosovnica, risbe, izvozi, navodila agentu),
  // tu teče v pisarni — razen B-rep jedra (CadQuery/OpenCascade) in reševalnika
  // FEM, ki ju brskalnik ne more pognati; to ostane namizni SOMA.

  function ext3d(boxes) {
    const e2 = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
    (boxes || []).forEach((b) => {
      e2.x0 = Math.min(e2.x0, b.x); e2.x1 = Math.max(e2.x1, b.x + b.w);
      e2.y0 = Math.min(e2.y0, b.y); e2.y1 = Math.max(e2.y1, b.y + b.d);
      e2.z0 = Math.min(e2.z0, b.z); e2.z1 = Math.max(e2.z1, b.z + b.h);
    });
    if (!boxes || !boxes.length) return null;
    return e2;
  }

  // ── 3MF (mesh v zipu) — pravi format za tisk in ogled ────────────────────
  function threeMfOf(boxes, title) {
    const verts = [];
    const index = new Map();
    const tris = [];
    const vid = (x, y, z) => {
      const key = x.toFixed(2) + ',' + y.toFixed(2) + ',' + z.toFixed(2);
      if (index.has(key)) return index.get(key);
      index.set(key, verts.length);
      verts.push([x, y, z]);
      return verts.length - 1;
    };
    (boxes || []).forEach((b) => {
      const x0 = b.x * 1000, x1 = (b.x + b.w) * 1000;
      const y0 = b.y * 1000, y1 = (b.y + b.d) * 1000;
      const z0 = b.z * 1000, z1 = (b.z + b.h) * 1000;
      const v = [
        vid(x0, y0, z0), vid(x1, y0, z0), vid(x1, y1, z0), vid(x0, y1, z0),
        vid(x0, y0, z1), vid(x1, y0, z1), vid(x1, y1, z1), vid(x0, y1, z1),
      ];
      [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4],
       [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]].forEach((t) => {
        tris.push([v[t[0]], v[t[1]], v[t[2]]]);
      });
    });
    const model = '<?xml version="1.0" encoding="UTF-8"?>\n'
      + '<model unit="millimeter" xml:lang="sl-SI" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n'
      + '  <metadata name="Title">' + String(title || 'Roksal').replace(/[<&>]/g, '') + '</metadata>\n'
      + '  <resources>\n    <object id="1" type="model">\n      <mesh>\n        <vertices>\n'
      + verts.map((v) => '          <vertex x="' + v[0].toFixed(2) + '" y="' + v[1].toFixed(2) + '" z="' + v[2].toFixed(2) + '"/>').join('\n')
      + '\n        </vertices>\n        <triangles>\n'
      + tris.map((t) => '          <triangle v1="' + t[0] + '" v2="' + t[1] + '" v3="' + t[2] + '"/>').join('\n')
      + '\n        </triangles>\n      </mesh>\n    </object>\n  </resources>\n  <build>\n    <item objectid="1"/>\n  </build>\n</model>\n';
    const ct = '<?xml version="1.0" encoding="UTF-8"?>\n'
      + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n'
      + '  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n'
      + '  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n'
      + '</Types>\n';
    const rels = '<?xml version="1.0" encoding="UTF-8"?>\n'
      + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n'
      + '  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n'
      + '</Relationships>\n';
    return { bytes: zip([
      { name: '[Content_Types].xml', content: ct },
      { name: '_rels/.rels', content: rels },
      { name: '3D/3dmodel.model', content: model },
    ]), vertices: verts.length, triangles: tris.length };
  }

  // ── risba (SVG): tri poglede iz istega sestava ──────────────────────────
  function svgDrawingOf(scene, d) {
    const boxes = (scene && scene.boxes) || [];
    const ex = ext3d(boxes);
    if (!ex) return { svg: '', views: 0 };
    const CELL_W = 410, CELL_H = 205, PAD = 62, GAP = 14, TOP = 62;
    const views = [
      { key: 'front', label: 'Nariv (dolžina × višina)', a: 'x', b: 'z', aw: ex.x1 - ex.x0, bw: ex.z1 - ex.z0 },
      { key: 'top', label: 'Tloris (dolžina × globina)', a: 'x', b: 'y', aw: ex.x1 - ex.x0, bw: ex.y1 - ex.y0 },
      { key: 'side', label: 'Stran (globina × višina)', a: 'y', b: 'z', aw: ex.y1 - ex.y0, bw: ex.z1 - ex.z0 },
    ];
    const totalW = CELL_W * 3 + GAP * 2 + PAD * 2;
    const totalH = TOP + CELL_H + 30;
    const n2 = (v) => String(Math.round(Number(v) * 10) / 10).replace('.', ',');
    const parts = [];
    views.forEach((v2, i) => {
      const ox = PAD + i * (CELL_W + GAP);
      const avail_w = CELL_W - 56, avail_h = CELL_H - 74;
      const scale = Math.max(0.0001, Math.min(avail_w / Math.max(0.001, v2.aw), avail_h / Math.max(0.001, v2.bw)));
      const dw = v2.aw * scale, dh = v2.bw * scale;
      const x0 = ox + 40;
      const y0 = TOP + 22 + (avail_h - dh) / 2;
      const origin = { x: ex.x0, y: ex.y0, z: ex.z0 };
      const sizeKey = { x: 'w', y: 'd', z: 'h' };
      const rects = boxes.map((b) => {
        const a0 = b[v2.a] - origin[v2.a], b0 = b[v2.b] - origin[v2.b];
        const a1 = a0 + b[sizeKey[v2.a]], b1 = b0 + b[sizeKey[v2.b]];
        const rx = x0 + a0 * scale, ry = y0 + (v2.bw - b1) * scale;
        return `<rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${Math.max(0.7, (a1 - a0) * scale).toFixed(1)}" height="${Math.max(0.7, (b1 - b0) * scale).toFixed(1)}" fill="#ece7df" stroke="#3f3f42" stroke-width="0.45"/>`;
      }).join('');
      parts.push(`<g>
        <text x="${x0}" y="${TOP - 10}" font-size="11.5" fill="#57534e">${v2.label}</text>
        <rect x="${x0}" y="${y0}" width="${dw.toFixed(1)}" height="${dh.toFixed(1)}" fill="none" stroke="#a8a29e" stroke-width="0.5" stroke-dasharray="4 3"/>
        ${rects}
        <line x1="${x0}" y1="${(y0 + dh + 12).toFixed(1)}" x2="${(x0 + dw).toFixed(1)}" y2="${(y0 + dh + 12).toFixed(1)}" stroke="#b45309" stroke-width="0.8"/>
        <line x1="${x0}" y1="${(y0 + dh + 8).toFixed(1)}" x2="${x0}" y2="${(y0 + dh + 16).toFixed(1)}" stroke="#b45309" stroke-width="0.8"/>
        <line x1="${(x0 + dw).toFixed(1)}" y1="${(y0 + dh + 8).toFixed(1)}" x2="${(x0 + dw).toFixed(1)}" y2="${(y0 + dh + 16).toFixed(1)}" stroke="#b45309" stroke-width="0.8"/>
        <text x="${(x0 + dw / 2).toFixed(1)}" y="${(y0 + dh + 26).toFixed(1)}" font-size="10.5" text-anchor="middle" fill="#b45309">${n2(v2.aw * 1000)} mm</text>
        <line x1="${(x0 - 12).toFixed(1)}" y1="${y0.toFixed(1)}" x2="${(x0 - 12).toFixed(1)}" y2="${(y0 + dh).toFixed(1)}" stroke="#b45309" stroke-width="0.8"/>
        <text x="${(x0 - 16).toFixed(1)}" y="${(y0 + dh / 2).toFixed(1)}" font-size="10.5" text-anchor="end" fill="#b45309">${n2(v2.bw * 1000)} mm</text>
      </g>`);
    });
    const title = String((d && d.title) || 'Načrt');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">
      <rect width="100%" height="100%" fill="#fffdfa"/>
      <text x="${PAD - 40}" y="24" font-size="13" font-weight="600" fill="#1c1917">${title} · R${Number(d && d.rev) || 1}</text>
      ${parts.join('\n')}
    </svg>`;
    return { svg, views: 3 };
  }

  // ── model.py za namizno SOMA (CadQuery) ─────────────────────────────────
  function modelPyOf(d, m, scene) {
    const sec = (scene && scene.sections) || sectionsOf(m || {});
    const mmv = (v) => String(Math.round(Number(v) * 10) / 10);
    const post = sec.post || { w: Number(d.post_size) || 68, h: Number(d.post_size) || 68 };
    const board = sec.board || { w: Number(d.board_w) || 140, h: 25 };
    const rail = sec.rail || { w: 45, h: 55 };
    const lines = [
      '# Roksal → SOMA · model.py (predloga, ki jo izdela Roksal Pisarna)',
      '# Načrt: ' + String(d.title || '') + ' · R' + (Number(d.rev) || 1),
      '# Sistem: ' + String(d.system || '') + ' · mere v mm',
      '# Preveri z:  soma build  →  soma inspect  →  soma export --format step',
      '# Mere z virom `assumed` v inputs/roksal.json NISO izmerjene — vprašaj, ne ugibaj.',
      'import cadquery as cq',
      '',
      'L = ' + mmv((Number(d.length_cm) || 0) * 10) + '   # dolžina (cm → mm)',
      'H = ' + mmv((Number(d.height_cm) || 0) * 10) + '   # višina / globina (cm → mm)',
      'SPACING = ' + mmv((Number(d.post_spacing) || 0) * 10) + '   # razmik stebrov',
      'POST_W = ' + mmv(post.w) + '   # prerez stebra iz knjižnice profilov',
      'POST_H = ' + mmv(post.h),
      'BOARD_W = ' + mmv(board.w) + '   # širina deske',
      'BOARD_T = ' + mmv(board.h) + '   # debelina deske',
      'RAIL_W = ' + mmv(rail.w) + '   # zaključna letev',
      'RAIL_H = ' + mmv(rail.h),
      'GAP = ' + mmv(Number(d.board_gap) || 0) + '   # reža med deskami',
      '',
      'def post(i):',
      '    """steber: pokončen kvader na vsakem razmiku"""',
      '    return (cq.Workplane("XY")',
      '            .box(POST_W, POST_H, H)',
      '            .translate((i * SPACING, 0, H / 2)))',
      '',
      'def board(i, z):',
      '    """deska: vodoravna deska med stebri"""',
      '    span = min(SPACING, L) - POST_W',
      '    return (cq.Workplane("XY")',
      '            .box(span, BOARD_T, BOARD_W)',
      '            .translate((i * SPACING + span / 2, 0, z)))',
      '',
      'def build():',
      '    n = int(-(-L // SPACING)) + 1        # stebri vključno z obema koncema',
      '    model = cq.Workplane("XY")',
      '    for i in range(n):',
      '        model = model.union(post(i))',
      '    model = model.union(cq.Workplane("XY").box(L, RAIL_H, RAIL_W).translate((L / 2, 0, H - RAIL_W / 2)))',
      '    model = model.union(cq.Workplane("XY").box(L, RAIL_H, RAIL_W).translate((L / 2, 0, RAIL_W / 2)))',
      '    rows = max(1, int((H - 2 * RAIL_W + GAP) // (BOARD_W + GAP)))',
      '    for r in range(rows):',
      '        for i in range(n - 1):',
      '            model = model.union(board(i, RAIL_W + BOARD_W / 2 + r * (BOARD_W + GAP)))',
      '    return model',
      '',
      'if __name__ == "__main__":',
      '    show_object(build())   # v SOMA: soma build && soma export --format step',
      '',
    ];
    return lines.join('\n');
  }

  // ── pregled (kot `soma inspect`): kaj se ujema in kaj ne ───────────────
  function inspectRows(d, m, scene) {
    const ex = ext3d((scene && scene.boxes) || []);
    const rows = [];
    const push = (label, ok, text) => rows.push({ label, ok, text });
    const Lmm = (Number(d.length_cm) || 0) * 10;
    const Hmm = (Number(d.height_cm) || 0) * 10;
    if (ex) {
      const gx = (ex.x1 - ex.x0) * 1000, gz = (ex.z1 - ex.z0) * 1000;
      const okL = Math.abs(gx - Lmm) <= Math.max(50, Lmm * 0.03);
      const okH = Math.abs(gz - Hmm) <= Math.max(50, Hmm * 0.10);
      push('Dolžina sestava', okL, `sestav ${Math.round(gx)} mm · načrt ${Math.round(Lmm)} mm`);
      push('Višina sestava', okH, `sestav ${Math.round(gz)} mm · načrt ${Math.round(Hmm)} mm`);
    } else {
      push('Gabariti', false, 'sestava ni bilo mogoče izmeriti');
    }
    push('Kosi v razrezu', Number(m.piecesCount) > 0, n(Number(m.piecesCount) || 0) + ' kosov · ' + n(Number(m.barsCount) || 0) + ' palic');
    push('Masa', Number(m.kg) > 0, n(Math.round(Number(m.kg) || 0)) + ' kg');
    const y = Number(m.yieldPct) || 0;
    push('Izkoristek materiala', y >= 70, (Math.round(y * 10) / 10) + ' % (meja 70 %)');
    const assumed = (typeof wsDimSources === 'function' ? (wsDimSources(d) || {}).rows || [] : []).filter((r) => {
      const info = srcInfo(r.src);
      return info.source !== 'measured';
    });
    push('Izmerjene mere', assumed.length === 0, assumed.length
      ? assumed.length + ' mer ni izmerjenih (' + assumed.map((r) => r.key).join(', ') + ')'
      : 'vse kritične mere imajo zabeležen vir izmere');
    const rules = (m.rules || []);
    const bad = rules.filter((r) => r && !r.ok);
    push('Pravila izračuna', bad.length === 0, rules.length ? (rules.length - bad.length) + ' / ' + rules.length + ' velja' : 'ni posebnih pravil');
    (scene && scene.boxes ? [scene.boxes.length] : []).forEach(() => {});
    push('Sestav (deli v 3D)', ((scene && scene.boxes) || []).length > 0, n(((scene && scene.boxes) || []).length) + ' delov v pogledu');
    return rows;
  }

  function agentPrompt(d, m, scene) {
    const sec = (scene && scene.sections) || {};
    return [
      'Naloga: izdelaj model za načrt "' + String(d.title || '') + '" (R' + (Number(d.rev) || 1) + ').',
      'Sistem: ' + String(d.system || '') + '; mere v mm: dolžina ' + Math.round((Number(d.length_cm) || 0) * 10) +
        ', višina ' + Math.round((Number(d.height_cm) || 0) * 10) + ', razmik stebrov ' + Math.round((Number(d.post_spacing) || 0) * 10) + '.',
      'Prerez: ' + (sec.post ? 'steber ' + sec.post.w + '×' + sec.post.h + ', ' : '') +
        (sec.board ? 'deska ' + sec.board.w + '×' + sec.board.h + ', ' : '') +
        (sec.rail ? 'letva ' + sec.rail.w + '×' + sec.rail.h + '.' : 'deska po risbi.'),
      'Pravila iz Roksala: ' + ((m.rules || []).filter((r) => r && r.text).map((r) => (r.ok ? '' : 'NE VELJA: ') + r.code).join(', ') || 'brez posebnih pravil') + '.',
      'Ne spreminjaj količin ali razreza — te vodi Roksal. Cene in kupcev ne vnašaj.',
      'Vrni: model.py (CadQuery), nato `soma build`, `soma inspect` in `soma export --format step`.',
    ].join('\n');
  }

  // ═══ v3.81 · pogled na priloženi model (STL / 3MF / STEP) ═══════════════
  // Priloga, ki jo vrne namizna SOMA, se ne le shrani — iz nje se izriše
  // mreža, da vidiš ISTO, kar je prišlo nazaj, ne le naše škatle.

  function parseStl(buf) {
    const tris = [];
    const dv = new DataView(buf.buffer ? buf.buffer : buf, buf.byteOffset || 0, buf.byteLength);
    const n = dv.byteLength >= 84 ? dv.getUint32(80, true) : 0;
    if (n > 0 && 84 + n * 50 === dv.byteLength) {
      // binarni STL
      let off = 84;
      for (let i = 0; i < n; i++) {
        off += 12; // normala
        const a = [dv.getFloat32(off, true), dv.getFloat32(off + 4, true), dv.getFloat32(off + 8, true)];
        const b = [dv.getFloat32(off + 12, true), dv.getFloat32(off + 16, true), dv.getFloat32(off + 20, true)];
        const c = [dv.getFloat32(off + 24, true), dv.getFloat32(off + 28, true), dv.getFloat32(off + 32, true)];
        off += 38;
        tris.push({ a, b, c });
      }
      return { tris, format: 'STL (binarni)' };
    }
    // ASCII STL
    const text = new TextDecoder('utf-8').decode(new Uint8Array(buf));
    if (!/vertex/i.test(text)) return { tris: [], format: 'STL' };
    const nums = text.match(/vertex\s+(-?[\d.eE+]+)\s+(-?[\d.eE+]+)\s+(-?[\d.eE+]+)/g) || [];
    const pts = nums.map((l) => l.trim().split(/\s+/).slice(1).map(Number));
    for (let i = 0; i + 2 < pts.length; i += 3) tris.push({ a: pts[i], b: pts[i + 1], c: pts[i + 2] });
    return { tris, format: 'STL (ASCII)' };
  }

  // minimalno branje ZIP-a: shranjene (0) in stisnjene (8) datoteke
  async function unzipEntries(buf) {
    const dv = new DataView(buf);
    const u8 = new Uint8Array(buf);
    const eocd = (() => {
      for (let i = u8.length - 22; i >= 0; i--) if (u8[i] === 0x50 && u8[i + 1] === 0x4b && u8[i + 2] === 0x05 && u8[i + 3] === 0x06) return i;
      return -1;
    })();
    if (eocd < 0) throw new Error('to ni zip');
    const count = dv.getUint16(eocd + 10, true);
    let off = dv.getUint32(eocd + 16, true);
    const out = {};
    for (let i = 0; i < count; i++) {
      const method = dv.getUint16(off + 10, true);
      const csize = dv.getUint32(off + 20, true);
      const nameLen = dv.getUint16(off + 28, true);
      const extraLen = dv.getUint16(off + 30, true);
      const commentLen = dv.getUint16(off + 32, true);
      const localOff = dv.getUint32(off + 42, true);
      const name = new TextDecoder('utf-8').decode(u8.slice(off + 46, off + 46 + nameLen));
      const lNameLen = dv.getUint16(localOff + 26, true);
      const lExtraLen = dv.getUint16(localOff + 28, true);
      const start = localOff + 30 + lNameLen + lExtraLen;
      const raw = u8.slice(start, start + csize);
      if (method === 0) out[name] = raw;
      else if (method === 8 && typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        const stream = new Blob([raw]).stream().pipeThrough(ds);
        out[name] = new Uint8Array(await new Response(stream).arrayBuffer());
      }
      off += 46 + nameLen + extraLen + commentLen;
    }
    return out;
  }

  async function parse3mf(buf) {
    const files = await unzipEntries(buf);
    const key = Object.keys(files).find((k) => /3dmodel\.model$/i.test(k)) || Object.keys(files).find((k) => /\.model$/i.test(k));
    if (!key) throw new Error('v 3MF ni datoteke .model');
    const xml = new TextDecoder('utf-8').decode(files[key]);
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const vs = [...doc.getElementsByTagName('vertex')].map((v) => [
      Number(v.getAttribute('x')) || 0, Number(v.getAttribute('y')) || 0, Number(v.getAttribute('z')) || 0,
    ]);
    const ts = [...doc.getElementsByTagName('triangle')];
    const tris = ts.map((t) => ({
      a: vs[Number(t.getAttribute('v1'))], b: vs[Number(t.getAttribute('v2'))], c: vs[Number(t.getAttribute('v3'))],
    })).filter((t) => t.a && t.b && t.c);
    const unit = (doc.documentElement.getAttribute('unit') || 'millimeter');
    return { tris, format: '3MF (' + unit + ')' };
  }

  // STEP: B-repa v brskalniku ne izrisujemo; iz točk povemo le gabarite.
  function stepBbox(buf) {
    const text = new TextDecoder('utf-8').decode(new Uint8Array(buf));
    const pts = [];
    const re = /CARTESIAN_POINT\s*\(\s*'[^']*'\s*,\s*\(\s*(-?[\d.eE+-]+)\s*,\s*(-?[\d.eE+-]+)\s*,\s*(-?[\d.eE+-]+)/g;
    let m;
    while ((m = re.exec(text)) !== null) pts.push([Number(m[1]), Number(m[2]), Number(m[3])]);
    return { points: pts.length, bbox: meshStats(pts.map((p) => ({ a: p, b: p, c: p }))) };
  }

  // ── STEP: žični model iz robov (v3.85) ──────────────────────────────────
  // Brskalnik B-repa ne izriše, a STEP nosi oglišča (VERTEX_POINT) in robove
  // (EDGE_CURVE). Iz njih sestavimo žični model: premice narišemo točno,
  // krivulje (krožnice, B-splajne) kot tetivo med oglišči — in to tudi povemo.
  function parseStepWire(buf) {
    const text = new TextDecoder('utf-8').decode(new Uint8Array(buf));
    const ent = new Map();
    const re = /#(\d+)\s*=\s*([A-Z_0-9]+)\s*\(([\s\S]*?)\)\s*;/g;
    let m;
    while ((m = re.exec(text)) !== null) ent.set(Number(m[1]), { t: m[2], body: m[3] });
    const pts = new Map();
    ent.forEach((v, id) => {
      if (v.t !== 'CARTESIAN_POINT') return;
      const nums = (v.body.match(/-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?/g) || []).map(Number);
      if (nums.length >= 3) pts.set(id, [nums[0], nums[1], nums[2]]);
    });
    const verts = new Map();
    ent.forEach((v, id) => {
      if (v.t !== 'VERTEX_POINT') return;
      const r = v.body.match(/#(\d+)/);
      if (r && pts.has(Number(r[1]))) verts.set(id, pts.get(Number(r[1])));
    });
    const segs = [];
    const kinds = {};
    ent.forEach((v) => {
      if (v.t !== 'EDGE_CURVE') return;
      const refs = [...v.body.matchAll(/#(\d+)/g)].map((x) => Number(x[1]));
      const a = verts.get(refs[0]), b = verts.get(refs[1]);
      const curve = refs[2] != null ? ent.get(refs[2]) : null;
      const ck = curve ? curve.t : 'NEZNANO';
      kinds[ck] = (kinds[ck] || 0) + 1;
      if (a && b) segs.push({ a, b, straight: /^(LINE|POLYLINE)$/.test(ck) });
    });
    const straight = segs.filter((x) => x.straight).length;
    return {
      points: pts.size,
      vertices: verts.size,
      segs,
      edges: segs.length,
      straight,
      curved: segs.length - straight,
      kinds,
      bbox: pts.size ? meshStats([...pts.values()].map((p) => ({ a: p, b: p, c: p }))) : null,
    };
  }

  function meshStats(tris) {
    const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
    tris.forEach((t) => [t.a, t.b, t.c].forEach((p) => {
      b.x0 = Math.min(b.x0, p[0]); b.x1 = Math.max(b.x1, p[0]);
      b.y0 = Math.min(b.y0, p[1]); b.y1 = Math.max(b.y1, p[1]);
      b.z0 = Math.min(b.z0, p[2]); b.z1 = Math.max(b.z1, p[2]);
    }));
    if (!tris.length) return null;
    return { w: b.x1 - b.x0, d: b.y1 - b.y0, h: b.z1 - b.z0, box: b };
  }

  // prostornina mreže (izrek divergence) — v mm³
  function meshVolume(tris) {
    let v = 0;
    tris.forEach((t) => {
      const [ax, ay, az] = t.a, [bx, by, bz] = t.b, [cx, cy, cz] = t.c;
      v += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    });
    return Math.abs(v);
  }

  // ── otočja v mreži (v3.84) ────────────────────────────────────────────────
  // Mreža iz SOMA ni seznam delov, je lupina. A vsako sklenjeno telo je v mreži
  // ločeno otočje: točke, ki se dotikajo, združimo (varjenje na toleranco) in
  // preštejemo otočja. Tako lahko trikotnike pošteno primerjamo s kosi — a le
  // toliko, kolikor SOMA res izvozi ločenih teles (združena mreža jih ima manj).
  function meshIslands(tris, tolMm) {
    const q = Math.max(0.05, Number(tolMm) || 1);      // varjenje: 1 mm
    const parent = [];
    const find = (i) => {
      while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
      return i;
    };
    const uni = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; };
    const seen = new Map();
    const tri = tris.map((t) => [t.a, t.b, t.c].map((p) => {
      const k = Math.round(p[0] / q) + ',' + Math.round(p[1] / q) + ',' + Math.round(p[2] / q);
      let id = seen.get(k);
      if (id === undefined) { id = parent.length; parent.push(id); seen.set(k, id); }
      return id;
    }));
    tri.forEach((ids) => { uni(ids[0], ids[1]); uni(ids[1], ids[2]); });
    const groups = new Map();
    tris.forEach((t, i) => {
      const r = find(tri[i][0]);
      if (!groups.has(r)) groups.set(r, []);
      groups.get(r).push(t);
    });
    return [...groups.values()].map((list) => {
      const st = meshStats(list);
      return { tris: list.length, w: st.w, d: st.d, h: st.h, volume: meshVolume(list) };
    }).sort((a, b) => b.volume - a.volume);
  }

  // Sklenjena telesa v SESTAVU (v3.84): ista presoja kot pri mreži.
  // Deli, ki se dotikajo (ali prekrivajo) do 1 mm, so v modelu eno telo — in
  // v mreži se zlijejo v eno otočje. Zato obe strani združimo enako in šele
  // nato primerjamo: telo proti otočju, po merah in prostornini.
  const GROUP_LABEL = { posts: 'Stebri', boards: 'Deske', rails: 'Letve in nosilci', fix: 'Pritrdila in pokrovi' };
  function groupLabel(k) { return GROUP_LABEL[k] || 'Ostalo'; }

  function clusterBoxes(boxes, tolMm) {
    const t = Math.max(0, Number(tolMm) || 1);
    const n = boxes.length;
    const parent = Array.from({ length: n }, (_, i) => i);
    const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    const uni = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; };
    const a = boxes.map((b) => ({
      x0: b.x * 1000, x1: (b.x + b.w) * 1000,
      y0: b.y * 1000, y1: (b.y + b.d) * 1000,
      z0: b.z * 1000, z1: (b.z + b.h) * 1000, g: b.g || 'other',
    }));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const A = a[i], B = a[j];
        const hit = A.x0 <= B.x1 + t && B.x0 <= A.x1 + t
          && A.y0 <= B.y1 + t && B.y0 <= A.y1 + t
          && A.z0 <= B.z1 + t && B.z0 <= A.z1 + t;
        if (hit) uni(i, j);
      }
    }
    const byRoot = new Map();
    for (let i = 0; i < n; i++) {
      const r = find(i);
      if (!byRoot.has(r)) byRoot.set(r, []);
      byRoot.get(r).push(i);
    }
    return [...byRoot.values()].map((idx) => {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity, vol = 0;
      const groups = {};
      idx.forEach((i) => {
        const b = a[i], w = boxes[i];
        x0 = Math.min(x0, b.x0); x1 = Math.max(x1, b.x1);
        y0 = Math.min(y0, b.y0); y1 = Math.max(y1, b.y1);
        z0 = Math.min(z0, b.z0); z1 = Math.max(z1, b.z1);
        vol += w.w * w.d * w.h * 1e9;
        groups[b.g] = (groups[b.g] || 0) + 1;
      });
      return { parts: idx.length, w: x1 - x0, d: y1 - y0, h: z1 - z0, volume: vol, groups };
    });
  }

  // ── profil materiala po dolžini (v3.84) ─────────────────────────────────
  // Sklenjenih teles NE štejemo kot delov: sestav je eno telo, ker se deli
  // dotikajo (preveri clusterBoxes). Namesto tega obe strani razrežemo na enake
  // odseke po daljši osi in primerjamo PROSTORNINO v vsakem odseku — to pove,
  // KJE se model in sestav razlikujeta (npr. manjka 3 deske na koncu).
  function clipTri(t, lo, hi, ax) {
    // trikotnik odrežemo na pas lo ≤ x[ax] ≤ hi (Sutherland–Hodgman po eni osi)
    const res = [];
    const cut = (poly, keep) => {
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const A = poly[i], B = poly[(i + 1) % poly.length];
        const da = A[ax] - keep, db = B[ax] - keep;
        const ina = keep === lo ? da >= 0 : da <= 0;
        const inb = keep === lo ? db >= 0 : db <= 0;
        if (ina) out.push(A);
        if (ina !== inb) {
          const k = da / (da - db);
          out.push([A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k]);
        }
      }
      return out;
    };
    let poly = [t.a, t.b, t.c];
    poly = cut(poly, lo);
    if (!poly.length) return res;
    poly = cut(poly, hi);
    return poly;
  }

  // prostornina odseka brez kapic: polje F vzdolž osi, ki ni os odsekov
  // (na rezalnih ploskvah ima n_y = 0, zato jih ni treba zapirati) —
  // prispevek ploskve = ploščina × koordinata težišča × komponenta normale
  // v3.89: težišče se računa po izbrani osi (0 = x, 1 = y, 2 = z) — prerez po
  // višini potrebuje polje po x, prerez po dolžini polje po y.
  function polyAreaCentroid(poly, f) {
    const F = f === 0 ? 0 : f === 2 ? 2 : 1;
    let area = 0, cf = 0, cy = 0;
    for (let i = 1; i + 1 < poly.length; i++) {
      const a = poly[0], b = poly[i], c = poly[i + 1];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const cx = uy * vz - uz * vy, cyy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      const ar = Math.hypot(cx, cyy, cz) / 2;
      area += ar;
      cf += ar * ((a[F] + b[F] + c[F]) / 3);
      cy += ar * ((a[1] + b[1] + c[1]) / 3);
    }
    return { area, c: area ? cf / area : 0, cy: area ? cy / area : 0 };
  }

  // v3.89: prerez po poljubni osi. 'auto' = daljša vodoravna (kot v3.84),
  // 'z' = višina (0 = tla). Ista metoda: telo razrežemo na pasove in v vsakem
  // primerjamo prostornino; pas, kjer je ena stran prazna, pove, kaj manjka.
  function volumeProfile(boxes, tris, n, axis) {
    const K = Math.max(3, Math.min(24, Number(n) || 10));
    const all = meshStats(tris);
    const fromBoxes = meshStats((boxes || []).map((b) => ({
      a: [b.x * 1000, b.y * 1000, b.z * 1000],
      b: [(b.x + b.w) * 1000, (b.y + b.d) * 1000, (b.z + b.h) * 1000],
      c: [(b.x + b.w) * 1000, b.y * 1000, b.z * 1000],
    })));
    if (!all || !fromBoxes) return null;
    const wantZ = axis === 'z' || axis === 2 || axis === 'visina' || axis === 'višina';
    const ax = wantZ ? 2 : (fromBoxes.w >= fromBoxes.d ? 0 : 1);   // os pasov
    const ky = ['x', 'y', 'z'][ax];
    const k0 = ky + '0', k1 = ky + '1';
    const lo = Math.min(all.box[k0], fromBoxes.box[k0]);
    const hi = Math.max(all.box[k1], fromBoxes.box[k1]);
    const step = (hi - lo) / K;
    if (!(step > 0)) return null;
    const ours = new Array(K).fill(0);
    const theirs = new Array(K).fill(0);
    (boxes || []).forEach((b) => {
      const e = [b.x * 1000, (b.x + b.w) * 1000, b.y * 1000, (b.y + b.d) * 1000, b.z * 1000, (b.z + b.h) * 1000];
      const a0 = e[2 * ax], a1 = e[2 * ax + 1];
      const d0 = e[2 * ((ax + 1) % 3) + 1] - e[2 * ((ax + 1) % 3)], d1 = e[2 * ((ax + 2) % 3) + 1] - e[2 * ((ax + 2) % 3)];
      const cross = Math.max(0, d0) * Math.max(0, d1);
      for (let i = 0; i < K; i++) {
        const s0 = lo + i * step, s1 = s0 + step;
        const ov = Math.min(a1, s1) - Math.max(a0, s0);
        if (ov > 0) ours[i] += ov * cross;
      }
    });
    // polje teče po osi, ki ni os pasov; na rezalnih ploskvah ima n_f = 0,
    // zato kapic ni treba zapirati
    const fy = ax === 2 ? 0 : (ax === 0 ? 1 : 0);
    tris.forEach((t) => {
      const ux = t.b[0] - t.a[0], uy = t.b[1] - t.a[1], uz = t.b[2] - t.a[2];
      const vx = t.c[0] - t.a[0], vy = t.c[1] - t.a[1], vz = t.c[2] - t.a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      const comp = (fy === 0 ? nx : ny) / len;      // komponenta enotske normale
      if (!comp) return;                            // ploskev vzporedna z osjo polja
      const t0 = [t.a, t.b, t.c].reduce((m, p) => Math.min(m, p[ax]), Infinity);
      const tmax = [t.a, t.b, t.c].reduce((m, p) => Math.max(m, p[ax]), -Infinity);
      for (let i = 0; i < K; i++) {
        const s0 = lo + i * step, s1 = s0 + step;
        if (tmax <= s0 || t0 >= s1) continue;
        const poly = clipTri(t, s0, s1, ax);
        if (poly.length < 3) continue;
        const ac = polyAreaCentroid(poly, fy);
        theirs[i] += ac.area * ac.c * comp;
      }
    });
    const rows = [];
    for (let i = 0; i < K; i++) {
      const o = ours[i], th = Math.abs(theirs[i]);
      const diff = th - o;
      const pct = o > 0 ? (diff / o) * 100 : (th > 0 ? 100 : 0);
      const tiny = o < 1e-6 && th < 1e-6;
      rows.push({
        i, from: lo + i * step, to: lo + (i + 1) * step,
        ours: o, theirs: th, diff, pct,
        emptyOurs: o < 1e-6 && th >= 1e-6,     // v sestavu je, v modelu ni
        emptyTheirs: th < 1e-6 && o >= 1e-6,   // v modelu je, v sestavu ni
        ok: tiny || Math.abs(diff) <= Math.max(o * 0.15, 1e-3 * Math.max(1, boxes.length)),
      });
    }
    const bad = rows.filter((r) => !r.ok).length;
    const axisLabel = ax === 2 ? 'višina' : (ax === 0 ? 'dolžina' : 'globina');
    return { axis: axisLabel, axisKey: ky, rows, bad, ok: bad === 0 };
  }

  // v3.89: prerez po višini (os Z, 0 = tla) — pove, kateri pas manjka
  function heightProfile(boxes, tris, n) {
    return volumeProfile(boxes, tris, n, 'z');
  }

  function shellInfo(boxes, tris) {
    // Koliko sklenjenih teles je v sestavu in koliko otočij v mreži — pove,
    // zakaj števila delov iz mreže ne štejemo: deli se dotikajo, zato se
    // otočja in škatle združujejo po svoje in njihovo število ni mera kakovosti.
    const sh = clusterBoxes(boxes, 1);
    return { shells: sh.length, parts: (boxes || []).length, islands: tris ? meshIslands(tris).length : 0 };
  }

  function boxesVolume(boxes) {
    return (boxes || []).reduce((s, b) => s + b.w * b.d * b.h * 1e9, 0); // m³ → mm³
  }

  // Primerjava: kaj je prišlo iz SOMA proti temu, kar računa Roksal.
  // Gabarit je trd dokaz; prostornina pove, ali je model res istega obsega.
  // Števila trikotnikov NI mogoče primerjati s kosi — to tudi povemo.
  function compareMesh(scene, tris) {
    const boxes = (scene && scene.boxes) || [];
    const mine = meshStats((boxes || []).map((b) => ({
      a: [b.x * 1000, b.y * 1000, b.z * 1000],
      b: [(b.x + b.w) * 1000, (b.y + b.d) * 1000, (b.z + b.h) * 1000],
      c: [(b.x + b.w) * 1000, b.y * 1000, b.z * 1000],
    })));
    const theirs = meshStats(tris);
    if (!mine || !theirs) return null;
    const rows = [
      { key: 'w', label: 'Dolžina', ours: mine.w, theirs: theirs.w },
      { key: 'd', label: 'Globina', ours: mine.d, theirs: theirs.d },
      { key: 'h', label: 'Višina', ours: mine.h, theirs: theirs.h },
    ].map((r) => {
      const tol = Math.max(50, r.ours * 0.02);           // 2 % ali 50 mm
      const diff = r.theirs - r.ours;
      return { ...r, diff, ok: Math.abs(diff) <= tol, pct: r.ours ? (diff / r.ours) * 100 : 0 };
    });
    const volOurs = boxesVolume(boxes);
    const volTheirs = meshVolume(tris);
    const volDiff = volOurs ? ((volTheirs - volOurs) / volOurs) * 100 : 0;
    const volOk = Math.abs(volDiff) <= 10;
    return {
      rows,
      ok: rows.every((r) => r.ok),
      volume: { ours: volOurs, theirs: volTheirs, pct: volDiff, ok: volOk },
      parts: boxes.length,
      tris: tris.length,
      kosi: shellInfo(boxes, tris),
      profile: volumeProfile(boxes, tris, 10),
      // v3.89: prerez po višini — pove, kateri pas (npr. zgornja deska) manjka
      height: heightProfile(boxes, tris, 10),
      // če se višina ujema z globino Roksala bolj kot z višino, je model leže
      turned: (() => {
        const hd = Math.abs(theirs.h - mine.h), dd = Math.abs(theirs.h - mine.d);
        return { lying: hd > Math.max(50, mine.h * 0.05) && dd < hd / 2 };
      })(),
    };
  }

  // izris mreže (trikotniki, slikarjev algoritem) — brez knjižnic
  function mountMesh(canvas, tris, opts) {
    const ctx = canvas.getContext('2d');
    const st = meshStats(tris);
    if (!st) return null;
    const cx = (st.box.x0 + st.box.x1) / 2, cy = (st.box.y0 + st.box.y1) / 2, cz = (st.box.z0 + st.box.z1) / 2;
    const radius = Math.max(1, Math.hypot(st.w, st.d, st.h) / 2);
    const cam = { yaw: -0.55, pitch: 0.32, zoom: 1 };
    let fitScale = Math.min(canvas.clientWidth || 640, canvas.clientHeight || 320) * 0.42 / radius;
    let size = { w: canvas.clientWidth || 640, h: canvas.clientHeight || 320 };
    let drag = false, lx = 0, ly = 0, raf = 0, running = true, idle = 0;

    function project(x, y, z) {
      const x0 = x - cx, y0 = y - cy, z0 = z - cz;
      const ca = Math.cos(cam.yaw), sa = Math.sin(cam.yaw);
      const xr = x0 * ca - y0 * sa, yr = x0 * sa + y0 * ca;
      const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      const ys = z0 * cp - yr * sp;
      const depth = yr * cp + z0 * sp;
      const focal = radius * 3.2;
      const f = focal / (focal + depth);
      const s = fitScale * cam.zoom * f;
      return { x: size.w / 2 + xr * s, y: size.h / 2 - ys * s, d: depth };
    }

    function draw() {
      ctx.clearRect(0, 0, size.w, size.h);
      const faces = [];
      const L = [-0.45, -0.55, 0.7];
      tris.forEach((t) => {
        const p = [project(t.a[0], t.a[1], t.a[2]), project(t.b[0], t.b[1], t.b[2]), project(t.c[0], t.c[1], t.c[2])];
        const ux = t.b[0] - t.a[0], uy = t.b[1] - t.a[1], uz = t.b[2] - t.a[2];
        const vx = t.c[0] - t.a[0], vy = t.c[1] - t.a[1], vz = t.c[2] - t.a[2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const nl = Math.hypot(nx, ny, nz) || 1;
        const lam = Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2]) / nl);
        const k = 0.45 + 0.55 * lam;
        faces.push({ p, d: (p[0].d + p[1].d + p[2].d) / 3, fill: 'rgb(' + Math.round(150 * k) + ',' + Math.round(130 * k) + ',' + Math.round(105 * k) + ')' });
      });
      faces.sort((a, b) => b.d - a.d);
      faces.forEach((f) => {
        ctx.beginPath();
        ctx.moveTo(f.p[0].x, f.p[0].y);
        ctx.lineTo(f.p[1].x, f.p[1].y);
        ctx.lineTo(f.p[2].x, f.p[2].y);
        ctx.closePath();
        ctx.fillStyle = f.fill;
        ctx.fill();
      });
    }

    // merilo iz gabarita: dolg in plitek sestav (18 m ograja) mora zapolniti platno
    function fitToBox() {
      fitScale = Math.min(size.w, size.h) * 0.42 / radius;
      const corners = [];
      [st.box.x0, st.box.x1].forEach((x) => [st.box.y0, st.box.y1].forEach((y) => [st.box.z0, st.box.z1].forEach((z) => corners.push(project(x, y, z)))));
      const xs = corners.map((c) => c.x), ys = corners.map((c) => c.y);
      const extX = Math.max(1e-6, Math.max.apply(null, xs) - Math.min.apply(null, xs));
      const extY = Math.max(1e-6, Math.max.apply(null, ys) - Math.min.apply(null, ys));
      const base = Math.min(size.w, size.h) * 0.42 / radius;
      const factor = Math.min((size.w * 0.88) / extX, (size.h * 0.82) / extY);
      fitScale = base * Math.max(0.05, Math.min(factor, 14));
    }

    function resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      size = { w: canvas.clientWidth || 640, h: canvas.clientHeight || 320 };
      canvas.width = Math.round(size.w * dpr);
      canvas.height = Math.round(size.h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fitToBox();
      draw();
    }

    canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', (e) => { drag = true; lx = e.clientX; ly = e.clientY; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* brez zajema */ } canvas.style.cursor = 'grabbing'; });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      cam.yaw += (e.clientX - lx) * 0.008;
      cam.pitch = Math.max(0.05, Math.min(0.95, cam.pitch + (e.clientY - ly) * 0.005));
      lx = e.clientX; ly = e.clientY; idle = performance.now(); draw();
    });
    const stop = () => { drag = false; canvas.style.cursor = 'grab'; idle = performance.now(); };
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.zoom = Math.max(0.5, Math.min(2.6, cam.zoom * (e.deltaY > 0 ? 0.92 : 1.08))); draw(); }, { passive: false });
    function loop(t) {
      if (!running) return;
      if (canvas.isConnected === false) { running = false; return; }
      if (!drag && t - idle > 1800) { cam.yaw += 0.003; draw(); }
      raf = requestAnimationFrame(loop);
    }
    resize();
    raf = requestAnimationFrame(loop);
    return { stats: st, tris: tris.length, destroy: () => { running = false; cancelAnimationFrame(raf); } };
  }

  // ── žični model (v3.85): robovi STEP datoteke, brez B-rep ploskev ────────
  function mountWire(canvas, segs) {
    const ctx = canvas.getContext('2d');
    const pts = [];
    segs.forEach((sg) => { pts.push(sg.a, sg.b); });
    const st = meshStats(pts.map((p) => ({ a: p, b: p, c: p })));
    if (!st) return null;
    const cx = (st.box.x0 + st.box.x1) / 2, cy = (st.box.y0 + st.box.y1) / 2, cz = (st.box.z0 + st.box.z1) / 2;
    const radius = Math.max(1, Math.hypot(st.w, st.d, st.h) / 2);
    const cam = { yaw: -0.55, pitch: 0.32, zoom: 1 };
    let fitScale = Math.min(canvas.clientWidth || 640, canvas.clientHeight || 320) * 0.42 / radius;
    let size = { w: canvas.clientWidth || 640, h: canvas.clientHeight || 320 };
    let drag = false, lx = 0, ly = 0, raf = 0, running = true, idle = 0;

    function project(x, y, z) {
      const x0 = x - cx, y0 = y - cy, z0 = z - cz;
      const ca = Math.cos(cam.yaw), sa = Math.sin(cam.yaw);
      const xr = x0 * ca - y0 * sa, yr = x0 * sa + y0 * ca;
      const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      const ys = z0 * cp - yr * sp;
      const depth = yr * cp + z0 * sp;
      const focal = radius * 3.2;
      const f = focal / (focal + depth);
      const s = fitScale * cam.zoom * f;
      return { x: size.w / 2 + xr * s, y: size.h / 2 - ys * s, d: depth };
    }

    function draw() {
      ctx.clearRect(0, 0, size.w, size.h);
      const lines = segs.map((sg) => {
        const p = project(sg.a[0], sg.a[1], sg.a[2]);
        const q = project(sg.b[0], sg.b[1], sg.b[2]);
        return { p, q, d: (p.d + q.d) / 2, straight: sg.straight !== false };
      });
      lines.sort((a, b) => b.d - a.d);
      const dMin = Math.min(...lines.map((l) => l.d)), dMax = Math.max(...lines.map((l) => l.d));
      const span = Math.max(1e-6, dMax - dMin);
      lines.forEach((l) => {
        const k = 1 - (l.d - dMin) / span;               // bližje = temnejše
        ctx.beginPath();
        ctx.moveTo(l.p.x, l.p.y);
        ctx.lineTo(l.q.x, l.q.y);
        ctx.strokeStyle = l.straight
          ? 'rgb(' + Math.round(60 + 90 * (1 - k)) + ',' + Math.round(52 + 78 * (1 - k)) + ',' + Math.round(44 + 66 * (1 - k)) + ')'
          : 'rgba(180,83,9,.85)';                        // krivulje (tetive) v jantarni
        ctx.lineWidth = l.straight ? 1 : 1.3;
        ctx.stroke();
      });
    }

    function fitToBox() {
      fitScale = Math.min(size.w, size.h) * 0.42 / radius;
      const corners = [];
      [st.box.x0, st.box.x1].forEach((x) => [st.box.y0, st.box.y1].forEach((y) => [st.box.z0, st.box.z1].forEach((z) => corners.push(project(x, y, z)))));
      const xs = corners.map((c) => c.x), ys = corners.map((c) => c.y);
      const extX = Math.max(1e-6, Math.max.apply(null, xs) - Math.min.apply(null, xs));
      const extY = Math.max(1e-6, Math.max.apply(null, ys) - Math.min.apply(null, ys));
      const base = Math.min(size.w, size.h) * 0.42 / radius;
      fitScale = base * Math.max(0.05, Math.min(Math.min((size.w * 0.88) / extX, (size.h * 0.82) / extY), 14));
    }

    function resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      size = { w: canvas.clientWidth || 640, h: canvas.clientHeight || 320 };
      canvas.width = Math.round(size.w * dpr);
      canvas.height = Math.round(size.h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fitToBox();
      draw();
    }

    canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', (e) => { drag = true; lx = e.clientX; ly = e.clientY; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* brez zajema */ } canvas.style.cursor = 'grabbing'; });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      cam.yaw += (e.clientX - lx) * 0.008;
      cam.pitch = Math.max(0.05, Math.min(0.95, cam.pitch + (e.clientY - ly) * 0.005));
      lx = e.clientX; ly = e.clientY; idle = performance.now(); draw();
    });
    const stop = () => { drag = false; canvas.style.cursor = 'grab'; idle = performance.now(); };
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.zoom = Math.max(0.5, Math.min(2.6, cam.zoom * (e.deltaY > 0 ? 0.92 : 1.08))); draw(); }, { passive: false });
    function loop(t) {
      if (!running) return;
      if (canvas.isConnected === false) { running = false; return; }
      if (!drag && t - idle > 1800) { cam.yaw += 0.003; draw(); }
      raf = requestAnimationFrame(loop);
    }
    resize();
    raf = requestAnimationFrame(loop);
    return { stats: st, edges: segs.length, destroy: () => { running = false; cancelAnimationFrame(raf); } };
  }

  // ── stanje strani ────────────────────────────────────────────────────────
  const W = { drawingId: null, overrides: {}, focus: null, view: null, cache: {} };

  function effDrawing(d) {
    const o = Object.assign({}, d);
    Object.keys(W.overrides).forEach((k) => { o[k] = W.overrides[k]; });
    return o;
  }
  function hasOverrides() { return Object.keys(W.overrides).length > 0; }

  function summaryHtml(m, base, d) {
    const rows = [
      ['Kosi', n(m.piecesCount || 0)],
      ['Palice', n(m.barsCount || 0)],
      ['Masa', n(Math.round(Number(m.kg) || 0)) + ' kg'],
      ['Material', (typeof money === 'function' ? money(Number(m.total) || 0) : (Number(m.total) || 0).toFixed(2) + ' €')],
    ];
    let delta = '';
    if (base && hasOverrides()) {
      const dp = (Number(m.piecesCount) || 0) - (Number(base.piecesCount) || 0);
      const db = (Number(m.barsCount) || 0) - (Number(base.barsCount) || 0);
      const de = (Number(m.total) || 0) - (Number(base.total) || 0);
      const f = (v) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v);
      delta = `<div class="sub" style="margin-top:10px">Razlika do načrta: <b>${f(dp)}</b> kosov · <b>${f(db)}</b> palic · <b>${f(Math.round(de * 100) / 100)}</b> €</div>`;
    }
    return `
      <div class="sub">Rezultat izračuna</div>
      <table class="tbl" style="margin-top:6px">
        <tbody>${rows.map((r) => `<tr><td>${r[0]}</td><td class="num"><b>${r[1]}</b></td></tr>`).join('')}</tbody>
      </table>
      ${delta}
      <p class="sub" style="margin-top:10px">Količine računa Roksal (${e((d && d.title) || '')}). Predogled spremembe mere se <b>ne</b> zapiše v načrt.</p>
      <div class="sub" style="margin-top:10px;border-top:1px solid var(--line);padding-top:8px">
        <b>STEP</b> izdela namizna SOMA iz paketa (<code>.zip</code>) — CadQuery/OpenCascade in pritrdila, ki jih Roksal ne modelira.
      </div>`;
  }

  function groupsHtml(scene) {
    const counts = {};
    scene.boxes.forEach((b) => { counts[b.g] = (counts[b.g] || 0) + 1; });
    const rows = GROUP_ORDER.filter((k) => counts[k]).map((k) => {
      const g = GROUPS[k];
      const on = W.focus === k;
      return `<button class="soma-grp" data-grp="${k}" aria-pressed="${on ? 'true' : 'false'}"
        style="display:flex;align-items:center;gap:8px;width:100%;text-align:left;padding:7px 8px;margin-bottom:4px;border-radius:8px;cursor:pointer;
        border:1px solid ${on ? 'var(--accent, #c2410c)' : 'var(--line)'};background:${on ? 'rgba(194,65,12,.07)' : 'transparent'};font:inherit">
        <span style="width:10px;height:10px;border-radius:3px;background:${g.color};flex:none"></span>
        <span style="flex:1">${g.label}</span><span class="sub">${counts[k]}</span>
      </button>`;
    }).join('');
    return rows || '<div class="sub">Sestava ni bilo mogoče sestaviti.</div>';
  }

  function dimsHtml(d) {
    let srcRows = [];
    try { srcRows = (typeof wsDimSources === 'function' ? wsDimSources(d) : { rows: [] }).rows || []; } catch (err) { srcRows = []; }
    const srcOf = {};
    srcRows.forEach((r) => { srcOf[r.key] = r.src; });
    return DIM_FIELDS.map((f) => {
      const v = Number(d[f.key]);
      if (!isFinite(v) || v <= 0) return '';
      const info = srcInfo(srcOf[f.key]);
      const chip = info.source === 'measured'
        ? `<span class="badge b-green" title="${e(info.note)}">izmerjeno</span>`
        : `<span class="badge b-amber" title="${e(info.note)}">ni izmerjeno</span>`;
      return `<label style="display:block;margin-bottom:8px">
        <span class="sub" style="display:flex;align-items:center;gap:6px;justify-content:space-between">
          <span>${f.label}</span>${chip}
        </span>
        <span style="display:flex;align-items:center;gap:6px">
          <input class="input" type="number" data-ws-dim="${f.key}" value="${v}" min="${f.min}" max="${f.max}" step="${f.step}"
            style="width:100%;padding:5px 8px" />
          <span class="sub">${f.unit}</span>
        </span>
      </label>`;
    }).join('');
  }

  function mountView(canvas, scene) {
    if (!canvas || typeof Quote3D === 'undefined') return;
    if (W.view && W.view.destroy) { try { W.view.destroy(); } catch (err) { /* prejšnji pogled je že končan */ } }
    // izbrana skupina obdrži barvo, ostalo je sivo — da je videti, kaj je izbrano
    const focus = W.focus;
    const MAT_OF = { posts: 'alu', rails: 'steel', boards: 'wood', fix: 'dark' };
    let list = scene.boxes.map((b) => ({
      x: b.x, y: b.y, z: b.z, w: b.w, d: b.d, h: b.h,
      mat: (!focus || b.g === focus) ? (b.mat || MAT_OF[b.g] || 'alu') : 'steel',
    }));
    let extent = 0;
    list.forEach((b) => { extent = Math.max(extent, b.w, b.d, b.h); });
    if (!list.length) return;
    W.view = Quote3D.mountBoxes(canvas, list, { finish: 'teak', auto: true, counts: {} });
  }

  // ── stran ────────────────────────────────────────────────────────────────
  async function renderSoma() {
    const view = document.getElementById('view');
    try { await loadResource('drawings', true); } catch (err) { /* brez povezave ostane seznam prazen */ }
    try { await loadResource('offcuts', true); } catch (err) { /* polica ni obvezna */ }
    const rows = (typeof S !== 'undefined' && S.data && S.data.drawings) ? S.data.drawings : [];
    if (!rows.length) {
      view.innerHTML = `<div class="page-head"><div><h2>SOMA — delovni prostor</h2></div></div>
        <div class="card">${(typeof emptyState === 'function')
          ? emptyState('layers', 'Še ni načrtov', 'Najprej ustvarite načrt v Delavnici.', 'Odpri Delavnico')
          : '<p class="sub">Še ni načrtov.</p>'}</div>`;
      return;
    }
    if (!W.drawingId || !rows.some((x) => Number(x.id) === Number(W.drawingId))) {
      W.drawingId = Number(rows[0].id);
      W.overrides = {}; W.focus = null;
    }

    view.innerHTML = `
      <div class="page-head">
        <div><h2>SOMA — delovni prostor</h2>
          <p>Odpri načrt, poglej sestav v 3D, spremeni mero in izvozi. Vse teče v Roksalu.</p></div>
        <div class="actions">
          <span class="badge b-green" title="Vmesnik in izračun tečeta v Roksal Pisarni; nič se ne pošilja nikamor">v Roksalu</span>
        </div>
      </div>

      <div class="card" style="padding:0;overflow:hidden">
        <div style="display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--line);flex-wrap:wrap">
          <select class="input" id="soma-ws-drawing" style="max-width:320px;padding:5px 8px">
            ${rows.map((d) => `<option value="${d.id}"${Number(d.id) === Number(W.drawingId) ? ' selected' : ''}>${e(d.title || '')} · R${Number(d.rev) || 1}</option>`).join('')}
          </select>
          <span class="sub" id="soma-ws-sys"></span>
          <div style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn btn-ghost btn-sm" id="soma-ws-reset">${icon('arrow', 14)} Vrni na načrt</button>
            <button class="btn btn-ghost btn-sm" id="soma-ws-dxf">${icon('file', 14)} DXF</button>
            <button class="btn btn-ghost btn-sm" id="soma-ws-stl">${icon('box', 14)} STL</button>
            <button class="btn btn-ghost btn-sm" id="soma-ws-3mf">${icon('box', 14)} 3MF</button>
            <button class="btn btn-primary btn-sm" id="soma-ws-pack">${icon('send', 14)} Paket za SOMA</button>
          </div>
        </div>
        <div id="soma-tabs" style="display:flex;gap:2px;padding:6px 12px 0;border-bottom:1px solid var(--line);flex-wrap:wrap;background:#faf9f7">
          ${[['model', 'Model'], ['inspect', 'Preveri'], ['bom', 'Kosovnica'], ['draw', 'Risbe'], ['export', 'Izvozi'], ['agent', 'Agent']]
            .map((t, i) => `<button class="soma-tab" data-tab="${t[0]}" aria-selected="${i === 0 ? 'true' : 'false'}"
              style="border:0;background:transparent;padding:8px 12px;border-radius:8px 8px 0 0;cursor:pointer;font:inherit;color:#57534e;
              ${i === 0 ? 'background:#fff;color:#1c1917;font-weight:600;box-shadow:0 -1px 0 var(--line) inset;' : ''}">${t[1]}</button>`).join('')}
        </div>
        <div class="soma-panel" data-panel="model" style="display:grid;grid-template-columns:240px minmax(0,1fr) 240px">
          <div style="border-right:1px solid var(--line);padding:12px" id="soma-ws-left">
            <div class="sub" style="margin-bottom:6px">Sestav</div>
            <div id="soma-ws-groups"></div>
            <div class="sub" style="margin:14px 0 6px">Mere <span id="soma-ws-chip"></span></div>
            <div id="soma-ws-dims"></div>
            <div class="sub" id="soma-ws-sections" style="margin-top:10px;border-top:1px solid var(--line);padding-top:8px"></div>
          </div>
          <div style="position:relative;background:#faf9f7">
            <canvas id="soma-canvas" style="display:block;width:100%;height:430px;touch-action:none"></canvas>
            <div class="sub" style="position:absolute;left:12px;bottom:6px;pointer-events:none">vleci = vrtenje · kolesce = približaj</div>
          </div>
          <div style="border-left:1px solid var(--line);padding:12px" id="soma-ws-summary"></div>
        </div>

        <div class="soma-panel" data-panel="inspect" style="display:none;padding:14px">
          <div class="sub" style="margin-bottom:8px">Pregled sestava in izračuna — kot <code>soma inspect</code>, s pravili iz Roksala. Nič se ne popravi samo.</div>
          <div id="soma-inspect"></div>
        </div>

        <div class="soma-panel" data-panel="bom" style="display:none;padding:14px">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;flex-wrap:wrap">
            <div class="sub">Postavke iz Roksalovega izračuna; SOMA jih uporabi za križno preverjanje.</div>
            <button class="btn btn-ghost btn-sm" id="soma-ws-csv" style="margin-left:auto">${icon('file', 14)} parts.csv</button>
          </div>
          <div id="soma-ws-bom"></div>
        </div>

        <div class="soma-panel" data-panel="draw" style="display:none;padding:14px">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;flex-wrap:wrap">
            <div class="sub">Trije pogledi iz istega sestava (nariv, tloris, stran) z merami v mm — kot risba v SOMA.</div>
            <button class="btn btn-ghost btn-sm" id="soma-ws-svg" style="margin-left:auto">${icon('file', 14)} Prenesi SVG</button>
            <button class="btn btn-ghost btn-sm" id="soma-ws-print">${icon('printer', 14)} Natisni</button>
          </div>
          <div id="soma-draw" style="overflow:auto;border:1px solid var(--line);border-radius:10px;background:#fffdfa"></div>
        </div>

        <div class="soma-panel" data-panel="export" style="display:none;padding:14px">
          <div id="soma-export"></div>
        </div>

        <div class="soma-panel" data-panel="agent" style="display:none;padding:14px">
          <div class="sub" style="margin-bottom:8px">Navodilo za agenta (SOMA ima svoj MCP strežnik; klic ostane zunaj pisarne).</div>
          <textarea id="soma-agent" class="input" rows="8" style="width:100%;font-family:ui-monospace,monospace;font-size:12px"
            ></textarea>
          <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
            <button class="btn btn-ghost btn-sm" id="soma-agent-copy">${icon('file', 14)} Kopiraj navodilo</button>
            <span class="sub" id="soma-agent-state"></span>
          </div>
          <div class="sub" style="margin-top:12px;border-top:1px solid var(--line);padding-top:10px">
            <b>Kaj teče tu in kaj v namizni SOMA:</b> model, pregled, kosovnica, risbe in izvozi (STL, 3MF, DXF, SVG) tečejo v pisarni.
            <b>B-rep jedro</b> (CadQuery/OpenCascade → STEP) in <b>FEM</b> tečeta v namizni aplikaciji, ker brskalnik ne more poganjati Python jedra.
          </div>
        </div>
      </div>

      <div class="card" id="soma-tehnika">
        <div class="card-head"><h3>Tehnični pregled</h3>
          <span class="sub" id="soma-teh-sub">veter · upogib · poves · steber · sidra — ocena z zapisanimi predpostavkami</span></div>
        <div id="soma-tehnika-body"><p class="sub">Računam …</p></div>
      </div>

      <div class="card">
        <div class="card-head"><h3>3 · Priloge načrta</h3><span class="sub">STEP · DXF · PDF · JSON — hrani se revizija, pri kateri je datoteka nastala</span></div>
        <div id="soma-files"><p class="sub">Nalagam …</p></div>
        <div style="display:flex;gap:10px;align-items:center;margin-top:12px;flex-wrap:wrap">
          <input class="input" type="file" id="soma-attach" accept=".step,.stp,.stl,.3mf,.dxf,.pdf,.json,.png,.jpg,.jpeg" style="max-width:360px" />
          <span class="sub">največ 6 MB · priloga ne spremeni risbe ne izračuna</span>
        </div>
      </div>

      <div class="card" id="soma-mesh-card" style="display:none">
        <div class="card-head">
          <h3>Pogled na priloženi model</h3>
          <span class="sub" id="soma-mesh-title"></span>
          <div style="margin-left:auto;display:flex;gap:8px">
            <button class="btn btn-ghost btn-sm" id="soma-mesh-reset">${icon('arrow', 14)} Osveži pogled</button>
            <button class="btn btn-ghost btn-sm" id="soma-mesh-close">${icon('x', 14)} Zapri</button>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:minmax(0,1fr) 280px">
          <div style="position:relative;background:#faf9f7;border-right:1px solid var(--line)">
            <canvas id="soma-mesh" style="display:block;width:100%;height:400px;touch-action:none"></canvas>
            <div class="sub" style="position:absolute;left:12px;bottom:8px;pointer-events:none">vleci = vrtenje · kolesce = približaj</div>
          </div>
          <div style="padding:12px" id="soma-mesh-info"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h3>1 · Pripravi paket za SOMA</h3><span class="sub">iz načrta v Delavnici · za namizno aplikacijo</span></div>
        ${rows.length ? `<table class="tbl">
          <thead><tr><th>Načrt</th><th>Sistem</th><th>Rev.</th><th class="num">Kosi</th><th class="num">Palice</th><th></th></tr></thead>
          <tbody>${rows.map((d) => {
            const m = (typeof wsCompute === 'function') ? wsCompute(d) : {};
            const sys = (typeof wsSys === 'function' ? wsSys(d.system) : { label: d.system });
            return `<tr>
              <td><b>${e(d.title || '')}</b><div class="sub">${e(d.project_title || 'brez naročila')}</div>
                <div class="sub" style="font-family:ui-monospace,Menlo,monospace">${e(handoffSignature(d).id)}</div></td>
              <td>${e(sys.label || '')}</td>
              <td>R${Number(d.rev) || 1}</td>
              <td class="num">${n(m.piecesCount || 0)}</td>
              <td class="num">${n(m.barsCount || 0)}</td>
              <td class="right"><button class="btn btn-ghost btn-sm" data-soma-pack="${d.id}">${icon('file', 14)} Paket (.zip)</button></td>
            </tr>`;
          }).join('')}</tbody></table>` : ''}
        <p class="sub" style="margin-top:8px">Paket nese mere z virom, pravila in razrez v mapo <code>inputs/</code>, ki jo namizna SOMA prebere.
        Namizna SOMA je <b>ločena aplikacija</b>; njena koda se v Roksal ne prenaša (GPL-3.0 z Model Exception).</p>
      </div>

      <div class="card">
        <div class="card-head"><h3>2 · Priloži rezultat iz SOMA</h3><span class="sub">primerjava, nič se ne zapiše</span></div>
        <p class="sub">Izberi <code>.json</code>, ki ga vrne SOMA (BOM / inspect). Prepoznamo, kar je v datoteki; česar ne, povemo.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <input class="input" type="file" id="soma-file" accept=".json,.step,.stp,.dxf,.pdf" style="max-width:340px" />
          <select class="input" id="soma-drawing" style="max-width:320px">
            <option value="">— primerjaj z načrtom —</option>
            ${rows.map((d) => `<option value="${d.id}">${e(d.title || '')}</option>`).join('')}
          </select>
        </div>
        <div id="soma-result" style="margin-top:12px"></div>
      </div>

      <div class="card">
        <div class="card-head"><h3>Kaj je v paketu</h3></div>
        <table class="tbl">
          <thead><tr><th>Datoteka</th><th>Kaj vsebuje</th></tr></thead>
          <tbody>
            <tr><td><code>inputs/roksal.json</code></td><td>mere z virom in zanesljivostjo, komponente, pravila izračuna, koda načrta in revizija</td></tr>
            <tr><td><code>NOTES.md</code></td><td>kaj naj nastane, opozorila na neizmerjene mere, razrez za križno preverjanje</td></tr>
            <tr><td><code>AGENTS.md</code></td><td>pravila za agenta: privzeto vprašaj, ne ugibaj; ne vnašaj cen in kupcev</td></tr>
            <tr><td><code>parts.csv</code></td><td>kosi iz razreza (profil, koda, dolžina) za primerjavo</td></tr>
          </tbody>
        </table>
      </div>`;

    const canvas = view.querySelector('#soma-canvas');
    const elGroups = view.querySelector('#soma-ws-groups');
    const elDims = view.querySelector('#soma-ws-dims');
    const elSum = view.querySelector('#soma-ws-summary');
    const elBom = view.querySelector('#soma-ws-bom');
    const elChip = view.querySelector('#soma-ws-chip');
    const elSys = view.querySelector('#soma-ws-sys');
    const selDraw = view.querySelector('#soma-ws-drawing');

    function currentDrawing() {
      return rows.find((x) => Number(x.id) === Number(W.drawingId)) || rows[0];
    }

    // ── zavihki ─────────────────────────────────────────────────────────
    const elInspect = view.querySelector('#soma-inspect');
    const elDraw = view.querySelector('#soma-draw');
    const elExport = view.querySelector('#soma-export');
    const elAgent = view.querySelector('#soma-agent');
    let TAB = 'model';

    function showTab(key) {
      TAB = key;
      view.querySelectorAll('.soma-tab').forEach((b) => {
        const on = b.dataset.tab === key;
        b.setAttribute('aria-selected', on ? 'true' : 'false');
        b.style.background = on ? '#fff' : 'transparent';
        b.style.color = on ? '#1c1917' : '#57534e';
        b.style.fontWeight = on ? '600' : '400';
        b.style.boxShadow = on ? '0 -1px 0 var(--line) inset' : 'none';
      });
      view.querySelectorAll('.soma-panel').forEach((p2) => { p2.style.display = p2.dataset.panel === key ? (key === 'model' ? 'grid' : 'block') : 'none'; });
      if (key === 'model' && W.cache && W.cache.scene) setTimeout(() => mountView(canvas, W.cache.scene), 30);
    }
    view.querySelectorAll('.soma-tab').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

    function exportRowsHtml(d0, scene) {
      const rows = [
        ['DXF (R12)', 'kosi razreza s kodami za žago', 'dxf'],
        ['STL (binarni)', 'mreža za ogled in tisk', 'stl'],
        ['3MF', 'mreža v zipu (tisk, ogled v brskalniku)', '3mf'],
        ['SVG risba', 'trije pogledi z merami v mm', 'svg'],
        ['model.py', 'predloga CadQuery za namizno SOMA', 'py'],
        ['parts.csv', 'kosi razreza za križno preverjanje', 'csv'],
        ['Paket .zip', 'inputs/roksal.json · NOTES.md · AGENTS.md · parts.csv', 'zip'],
      ];
      return `<table class="tbl">
        <thead><tr><th>Izvoz</th><th>Kaj dobiš</th><th></th></tr></thead>
        <tbody>${rows.map((r) => `<tr><td><b>${r[0]}</b></td><td class="sub">${r[1]}</td>
          <td class="right"><button class="btn btn-ghost btn-sm" data-exp="${r[2]}">${icon('file', 13)} Izvozi</button></td></tr>`).join('')}</tbody></table>
        <div class="notice" style="margin-top:12px">${icon('alert', 16)}<div><b>STEP</b> v pisarni še ne nastane: zanj je potrebno B-rep jedro
        (CadQuery/OpenCascade), ki teče le v namizni SOMA. Iz pisarne dobiš <b>model.py</b>, mere in pravila, nazaj pa priložiš STEP k risbi
        (razdelek »Priloge načrta«). Tako je izvor resnice še vedno v Roksalu, geometrija pa v SOMA.</div></div>`;
    }

    function renderPanels(d0, now, scene) {
      if (elInspect) {
        const rows = inspectRows(d0, now, scene);
        const ok = rows.filter((r) => r.ok).length;
        elInspect.innerHTML = `<div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap">
            <span class="badge ${ok === rows.length ? 'b-green' : 'b-amber'}">${ok} / ${rows.length} preverjanj velja</span>
            <span class="sub">vir: Roksalov izračun in prerera sestava</span></div>
          <table class="tbl"><thead><tr><th>Preverjanje</th><th>Stanje</th><th>Kaj pove</th></tr></thead>
          <tbody>${rows.map((r) => `<tr><td><b>${e(r.label)}</b></td>
            <td><span class="badge ${r.ok ? 'b-green' : 'b-amber'}">${r.ok ? 'velja' : 'preveri'}</span></td>
            <td class="sub">${e(r.text)}</td></tr>`).join('')}</tbody></table>`;
      }
      if (elDraw) {
        const dw = svgDrawingOf(scene, d0);
        elDraw.innerHTML = dw.svg || '<p class="sub" style="padding:12px">Risbe ni mogoče sestaviti.</p>';
        W.draw = dw;
      }
      if (elExport) elExport.innerHTML = exportRowsHtml(d0, scene);
      if (elAgent) {
        elAgent.value = agentPrompt(d0, W.cache && W.cache.now ? W.cache.now : {}, scene);
        const st = view.querySelector('#soma-agent-state');
        if (st) st.textContent = 'Modeliranje v pisarni ni priključeno na model — navodilo prenesi v SOMA ali v svojega agenta.';
      }
    }

    function paint(full) {
      const d0 = currentDrawing();
      const d = effDrawing(d0);
      const base = (typeof wsCompute === 'function') ? wsCompute(d0) : {};
      let now = base;
      let scene = { boxes: [] };
      try {
        now = (typeof wsCompute === 'function') ? wsCompute(d) : {};
        scene = somaScene(d);
      } catch (err) {
        if (typeof toast === 'function') toast('Sestava se ni sestavila: ' + err.message, 'err');
      }
      const sys = (typeof wsSys === 'function' ? wsSys(d.system) : { label: d.system || '' });
      if (elSys) elSys.textContent = (sys.label || '') + ' · ' + n(Number(d.length_cm) || 0) + ' × ' + n(Number(d.height_cm) || 0) + ' cm';
      if (full) {
        elGroups.innerHTML = groupsHtml(scene);
        elDims.innerHTML = dimsHtml(d0);
      }
      elChip.innerHTML = hasOverrides()
        ? '<span class="badge b-amber" title="Sprememba velja le za ta pogled; načrt ostane nespremenjen">predogled</span>'
        : '';
      elSum.innerHTML = summaryHtml(now, base, d0);
      const bom = (now && now.bom) || [];
      elBom.innerHTML = bom.length
        ? `<table class="tbl"><thead><tr><th>Postavka</th><th class="num">Količina</th><th class="num">Cena/enoto</th></tr></thead>
           <tbody>${bom.map((b) => `<tr><td>${e(b.desc)}</td><td class="num">${n(Math.round((Number(b.qty) || 0) * 100) / 100)} ${e(b.unit || '')}</td><td class="num">${Number(b.price) ? (typeof money === 'function' ? money(Number(b.price)) : Number(b.price).toFixed(2) + ' €') : '—'}</td></tr>`).join('')}</tbody></table>`
        : '<p class="sub">Kosovnice ni bilo mogoče sestaviti.</p>';
      const elSec = document.getElementById('soma-ws-sections');
      if (elSec) elSec.textContent = 'Prerez: ' + sectionsText(scene);
      if (TAB === 'model') mountView(canvas, scene);
      W.cache = { d0, d, base, now, scene };
      renderPanels(d0, now, scene);
    }

    paint(true);

    if (selDraw) {
      selDraw.addEventListener('change', () => {
        W.drawingId = Number(selDraw.value);
        W.overrides = {}; W.focus = null;
        paint(true);
        renderTehnika();   // tehnični pregled je vezan na risbo
        loadFiles();       // priloge so vezane na risbo, ne na stran
      });
    }

    if (elGroups) {
      elGroups.addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-grp]');
        if (!btn) return;
        const k = btn.dataset.grp;
        W.focus = W.focus === k ? null : k;
        paint(true);
      });
    }

    if (elDims) {
      elDims.addEventListener('change', (ev) => {
        const inp = ev.target.closest('[data-ws-dim]');
        if (!inp) return;
        const key = inp.dataset.wsDim;
        const val = Number(inp.value);
        const d0 = currentDrawing();
        if (!isFinite(val) || val <= 0) { delete W.overrides[key]; paint(true); return; }
        if (Math.abs(val - Number(d0[key])) < 1e-9) delete W.overrides[key];
        else W.overrides[key] = val;
        paint(true);
        renderTehnika();   // v3.91: sprememba mere (npr. razmika) mora osvežiti tudi tehnični pregled
      });
    }

    const resetBtn = view.querySelector('#soma-ws-reset');
    if (resetBtn) resetBtn.addEventListener('click', () => {
      W.overrides = {}; W.focus = null;
      paint(true);
      renderTehnika();
      ok('Nazaj na mere iz načrta.');
    });

    const dxfBtn = view.querySelector('#soma-ws-dxf');
    if (dxfBtn) dxfBtn.addEventListener('click', () => {
      const d = currentDrawing();
      const m = W.cache.now || ((typeof wsCompute === 'function') ? wsCompute(effDrawing(d)) : {});
      const dxf = dxfOf(m);
      download(baseName(d) + '.dxf', dxf.text, 'application/dxf');
      ok('DXF za žago: ' + n(dxf.boxes) + ' kosov (kosi iz Roksalovega razreza).');
    });

    const stlBtn = view.querySelector('#soma-ws-stl');
    if (stlBtn) stlBtn.addEventListener('click', () => {
      const d = currentDrawing();
      const scene = (W.cache.scene && W.cache.scene.boxes) ? W.cache.scene : somaScene(effDrawing(d));
      if (!scene.boxes.length) return ok('Sestava ni sestavljena.', 'err');
      download(baseName(d) + '.stl', stlOf(scene.boxes, d.title), 'model/stl');
      ok('STL: ' + n(scene.boxes.length * 12) + ' trikotnikov (ogled/tisk, ne za CNC — za CNC je DXF).');
    });

    const packBtn = view.querySelector('#soma-ws-pack');
    if (packBtn) packBtn.addEventListener('click', () => {
      const d = currentDrawing();
      try {
        const pkg = packageFiles(effDrawing(d));
        download(fileNameFor(d), zip(pkg.files));
        const assumed = pkg.handoff.source_summary.assumed || 0;
        ok('Paket za namizno SOMA je pripravljen' + (assumed ? ` · ${assumed} mer ni izmerjenih (označeno v NOTES.md)` : '') + '.', assumed ? 'warn' : 'ok');
      } catch (err) { ok('Paketa ni bilo mogoče sestaviti: ' + err.message, 'err'); }
    });

    view.querySelectorAll('[data-soma-pack]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.somaPack);
        const d = rows.find((x) => Number(x.id) === id);
        if (!d) return ok('Načrta ni več v seznamu — osveži stran.', 'err');
        try {
          const pkg = packageFiles(d);
          download(fileNameFor(d), zip(pkg.files));
          const assumed = pkg.handoff.source_summary.assumed || 0;
          ok('Paket za SOMA je pripravljen' + (assumed ? ` · ${assumed} mer ni izmerjenih (označeno v NOTES.md)` : '') + '.', assumed ? 'warn' : 'ok');
        } catch (err) { ok('Paketa ni bilo mogoče sestaviti: ' + err.message, 'err'); }
      });
    });

    // ── izvozi (v3.80): 3MF, risba SVG, model.py, parts.csv ─────────────
    function doExport(kind) {
      const d = currentDrawing();
      const scene = (W.cache && W.cache.scene) || somaScene(effDrawing(d));
      const m = (W.cache && W.cache.now) || {};
      try {
        if (kind === 'dxf') {
          const dxf = dxfOf(m);
          download(baseName(d) + '.dxf', dxf.text, 'application/dxf');
          return ok('DXF: ' + n(dxf.boxes) + ' kosov.');
        }
        if (kind === 'stl') {
          download(baseName(d) + '.stl', stlOf(scene.boxes, d.title), 'model/stl');
          return ok('STL: ' + n(scene.boxes.length * 12) + ' trikotnikov.');
        }
        if (kind === '3mf') {
          const f = threeMfOf(scene.boxes, d.title);
          download(baseName(d) + '.3mf', f.bytes, 'model/3mf');
          return ok('3MF: ' + n(f.vertices) + ' točk · ' + n(f.triangles) + ' trikotnikov.');
        }
        if (kind === 'svg') {
          const dw = svgDrawingOf(scene, d);
          download(baseName(d) + '-risba.svg', dw.svg, 'application/octet-stream');
          return ok('Risba SVG: ' + dw.views + ' pogledi.');
        }
        if (kind === 'py') {
          download(baseName(d) + '-model.py', modelPyOf(effDrawing(d), m, scene), 'application/octet-stream');
          return ok('model.py je pripravljen — v SOMA: soma build → soma export --format step.');
        }
        if (kind === 'csv') {
          download(baseName(d) + '-parts.csv', partsCsv(effDrawing(d)), 'application/octet-stream');
          return ok('parts.csv je pripravljen.');
        }
        if (kind === 'zip') {
          const pkg = packageFiles(effDrawing(d));
          download(fileNameFor(d), zip(pkg.files));
          const assumed = pkg.handoff.source_summary.assumed || 0;
          return ok('Paket za namizno SOMA' + (assumed ? ` · ${assumed} mer ni izmerjenih` : '') + '.', assumed ? 'warn' : 'ok');
        }
      } catch (err) { ok('Izvoz ni uspel: ' + err.message, 'err'); }
    }

    // delegirano: seznam izvozov se ob vsakem prerisu znova nariše, zato
    // poslušalec stoji na strani in ne na gumbih
    view.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-exp]');
      if (b && view.contains(b)) doExport(b.dataset.exp);
    });
    const b3mf = view.querySelector('#soma-ws-3mf');
    if (b3mf) b3mf.addEventListener('click', () => doExport('3mf'));
    const bSvg = view.querySelector('#soma-ws-svg');
    if (bSvg) bSvg.addEventListener('click', () => doExport('svg'));
    const bCsv = view.querySelector('#soma-ws-csv');
    if (bCsv) bCsv.addEventListener('click', () => doExport('csv'));
    const bPrint = view.querySelector('#soma-ws-print');
    if (bPrint) bPrint.addEventListener('click', () => {
      const d = currentDrawing();
      const dw = W.draw || svgDrawingOf((W.cache && W.cache.scene) || somaScene(effDrawing(d)), d);
      const w2 = window.open('', '_blank');
      if (!w2) return ok('Brskalnik je preprečil odpiranje okna za tisk.', 'err');
      w2.document.write('<html><head><title>' + e(String(d.title || 'Risba')) + '</title></head><body style="margin:12px">' + dw.svg + '</body></html>');
      w2.document.close();
      w2.focus();
      setTimeout(() => { try { w2.print(); } catch (e2) { /* uporabnik natisne ročno */ } }, 300);
    });
    const bCopy = view.querySelector('#soma-agent-copy');
    if (bCopy) bCopy.addEventListener('click', async () => {
      const ta = view.querySelector('#soma-agent');
      try { await navigator.clipboard.writeText(ta.value); ok('Navodilo za agenta je kopirano.'); }
      catch (err) { ta.select(); ok('Kopiraj z Ctrl+C (brskalnik ni dovolil samodejnega kopiranja).', 'warn'); }
    });

    // ── priloge načrta (v3.79) ──────────────────────────────────────────
    const elFiles = view.querySelector('#soma-files');
    const attachInput = view.querySelector('#soma-attach');

    function kb(n2) {
      const b2 = Number(n2 || 0);
      if (!b2) return '0 kB';
      if (b2 < 1024) return b2 + ' B';
      return n(Math.round(b2 / 1024)) + ' kB';
    }

    // ── Tehnični pregled (v3.88) ───────────────────────────────────────────
    // Ocena z zapisanimi predpostavkami: veter, upogib in poves letve, napetost
    // stebra, sila na sidro. Ni statični izračun — vrednosti ne gredo v ceno.
    const elTeh = view.querySelector('#soma-tehnika-body');
    let TEH = { vRef: 25, sigmaDov: 12, eModul: 9000 };

    function tehnikaData() {
      const d0 = currentDrawing();
      const d = effDrawing(d0);
      let m = {};
      try { m = (typeof wsCompute === 'function') ? wsCompute(d) : {}; } catch (e) { m = {}; }
      const sec = (typeof sectionsOf === 'function') ? sectionsOf(m) : {};
      const sections = {
        post: sec.post ? { w: sec.post.w, h: sec.post.h } : null,
        rail: sec.rail ? { w: sec.rail.w, h: sec.rail.h } : null,
        board: sec.board ? { w: sec.board.w, h: sec.board.h } : null,
      };
      const out = (typeof TEHNIKA !== 'undefined') ? TEHNIKA.compute(d, m, sections, TEH) : null;
      // v3.91: inverz — največji razmik stebrov, pri katerem preverbe še zdrže
      const max = (typeof TEHNIKA !== 'undefined' && TEHNIKA.maxSpacing) ? TEHNIKA.maxSpacing(d, m, sections, TEH) : null;
      // v3.92: kaj pomaga pri razmiku iz načrta (računske variante, ne ponudba)
      const vars = (typeof TEHNIKA !== 'undefined' && TEHNIKA.variants) ? TEHNIKA.variants(d, m, sections, TEH) : null;
      return { d, m, out, max, vars };
    }

    function renderTehnika() {
      if (!elTeh) return;
      const { out, max, vars } = tehnikaData();
      if (!out) { elTeh.innerHTML = '<p class="sub">Tehničnega pregleda ni mogoče izračunati.</p>'; return; }
      const f = (v) => (Math.round(Number(v) * 10) / 10).toString().replace('.', ',');
      const fv = (v) => (Math.abs(Number(v)) < 1 ? (Math.round(Number(v) * 100) / 100).toString().replace('.', ',') : f(v));
      const tehSub = document.getElementById('soma-teh-sub');
      if (tehSub) tehSub.textContent = out.model === 'cladding'
        ? 'veter · sesanje na oblogo · pritrditev · sidra v podlago — ocena z zapisanimi predpostavkami'
        : 'veter · upogib · poves · steber · sidra — ocena z zapisanimi predpostavkami';
      elTeh.innerHTML = `
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-bottom:10px">
          ${[['vRef', 'Veter', 'm/s'], ['sigmaDov', 'Dovoljeno σ', 'MPa'], ['eModul', 'E', 'MPa']]
            .map(([k, label, unit]) => `<label class="sub" style="display:flex;flex-direction:column;gap:2px">${e(label)} †
              <span style="display:flex;align-items:center;gap:4px">
                <input class="input" data-teh="${k}" value="${TEH[k]}" style="width:78px;padding:4px 6px" />
                <span class="sub">${e(unit)}</span></span></label>`).join('')}
          <span class="badge ${!out.applicable ? 'b-gray' : out.ok ? 'b-green' : 'b-amber'}">${!out.applicable
            ? 'ni merodajno za ta sistem'
            : out.ok ? 'v mejah predpostavk' : 'presega predpostavke (' + e(out.worst.label) + ' ' + out.worst.pct + ' %)'}</span>
          <span class="sub">${out.model === 'cladding'
            ? 'veter <b>' + n(out.q) + ' Pa</b> → sesanje na oblogo <b>' + n(out.pressure) + ' Pa</b> · podkonstrukcija ' + f(out.geometry.spacing) + ' m · višina ' + f(out.geometry.height) + ' m'
            : 'vetrni tlak <b>' + n(out.q) + ' Pa</b> · razmik ' + f(out.geometry.spacing) + ' m · višina ' + f(out.geometry.height) + ' m'}</span>
        </div>
        ${out.applicable ? '' : `<div class="notice" style="margin-bottom:10px;border-left:3px solid #b45309"><div><b>Ta ocena za izbrani sistem ni merodajna.</b>
          ${e(out.why)} Številke spodaj so prikazane le kot <b>informacija</b>, ne kot sodba o varnosti.</div></div>`}
        <table class="tbl" style="${out.applicable ? '' : 'opacity:.62'}">
          <thead><tr><th>Kaj</th><th class="num">Izračun</th><th class="num">Meja</th><th class="num">Izkoristek</th></tr></thead>
          <tbody>${out.rows.map((r) => `<tr>
            <td><b>${e(r.label)}</b><div class="sub">${e(r.formula)}</div></td>
            <td class="num"><b>${fv(r.value)}</b> ${e(r.unit)}</td>
            <td class="num sub">${fv(r.limit)} ${e(r.unit)}</td>
            <td class="num"><span class="badge ${r.ok ? 'b-green' : 'b-amber'}">${r.pct} %</span></td>
          </tr>`).join('')}</tbody>
        </table>
        ${(max && max.applicable) ? `
        <div style="margin-top:12px;border-top:1px solid var(--line);padding-top:10px">
          <div class="sub">Največji razmik stebrov po teh predpostavkah</div>
          <div style="display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;margin-top:4px">
            <b style="font-size:20px">${n(max.s_max_cm)} cm</b>
            <span class="badge ${max.ok ? 'b-green' : 'b-amber'}">${max.ok
              ? 'načrt ima ' + n(max.current_cm) + ' cm — v mejah (' + n(max.pct) + ' % meje)'
              : 'načrt ima ' + n(max.current_cm) + ' cm — ' + n(max.pct) + ' % meje, preveč'}</span>
            <span class="sub">merodajno: <b>${e(max.governing.label)}</b></span>
          </div>
          <div class="sub" style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">
            ${max.rows.map((r) => `<span class="badge ${r.key === max.governing.key ? 'b-amber' : 'b-gray'}">${e(r.label.split(' — ')[0])} ${n(r.cm)} cm</span>`).join('')}
          </div>
          ${max.ok ? '' : `<p class="sub" style="margin-top:6px;color:#92400e">Razmik v načrtu je večji od te meje — bodisi zmanjšaj razmik, ojačaj profil ali predvidi več sider. <b>Končno odločitev potrdi statik.</b></p>`}
          <p class="sub" style="margin-top:6px">Meja velja ob zapisanih predpostavkah (†) in <b>ni priporočilo za gradnjo</b>; izračunana je po istem modelu kot tabela zgoraj. Ne vpliva na ceno, razrez ali risbo.</p>
        </div>` : ''}
        ${(vars && vars.applicable && max && !max.ok) ? `
        <div style="margin-top:12px;border-top:1px solid var(--line);padding-top:10px">
          <div class="sub">Kaj pomaga pri razmiku <b>${n(vars.current_cm)} cm</b> — ena sprememba naenkrat</div>
          <table class="tbl" style="margin-top:6px">
            <thead><tr><th>Varianta</th><th class="num">Meja</th><th class="num">Sodba</th></tr></thead>
            <tbody>${vars.items.map((v) => `<tr>
              <td>${v.key === 'osnova' ? '<b>' + e(v.label) + '</b>' : e(v.label)}<div class="sub">${e(v.changes.join(' · '))}${v.key === 'osnova' ? '' : ' · merodajno: ' + e(v.governing)}</div></td>
              <td class="num"><b>${n(v.s_max_cm)}</b> cm</td>
              <td class="num"><span class="badge ${v.ok ? 'b-green' : 'b-gray'}">${v.key === 'osnova' ? (v.ok ? 'zadostuje' : 'ne zadostuje') : v.ok ? 'zadostuje' : 'še vedno premalo'}</span></td>
            </tr>`).join('')}</tbody>
          </table>
          ${vars.anyFix
            ? `<p class="sub" style="margin-top:6px">Zadostuje: <b>${vars.items.filter((v) => v.key !== 'osnova' && v.ok).map((v) => e(v.label)).join(' · ')}</b>. Katera rešitev je prava, je odločitev <b>statika in ponudbe</b> — tu je le meja.</p>`
            : `<p class="sub" style="margin-top:6px;color:#92400e">Nobena od teh računskih variant ne doseže razmika iz načrta — <b>zmanjšaj razmik</b> ali poišči drugo rešitev s statikom.</p>`}
          <p class="sub" style="margin-top:6px">Variante so <b>računske</b> in ne ponudba: cena, dobavljivost in razrez se tu ne izračunajo. Material in pritrdila potrdi dobavitelj (†), rešitev statik.</p>
        </div>` : ''}
        ${out.note ? `<p class="sub" style="margin-top:10px;color:#92400e"><b>Meja tega modela:</b> ${e(out.note)}</p>` : ''}
        <details style="margin-top:10px"><summary class="sub" style="cursor:pointer">Predpostavke († — potrdi pri dobavitelju / statiku)</summary>
          <div class="sub" style="margin-top:6px">${(typeof TEHNIKA !== 'undefined' ? TEHNIKA.assumptions(out.opts) : []).map(([k, v]) => `${e(k)}: <b>${e(v)}</b>`).join(' · ')}</div>
        </details>
        <p class="sub" style="margin-top:10px"><b>To ni statični izračun.</b> Koeficienti so predpostavke in so vidni; ocena pove, kje je rezerva in kje meja.
        Za gradbeno dovoljenje ali sporno podlago je potreben <b>pooblaščen statik</b>. Vrednosti ne vplivajo na ceno, razrez ali risbo —
        Roksal ostane vir resnice o količinah.</p>`;
    }

    if (elTeh) {
      elTeh.addEventListener('input', (ev) => {
        const el = ev.target.closest('[data-teh]');
        if (!el) return;
        const v = Number(el.value);
        if (!(v > 0)) return;
        TEH[el.dataset.teh] = v;
        renderTehnika();
      });
    }

    async function loadFiles() {
      if (!elFiles) return;
      elFiles.innerHTML = '<p class="sub">Nalagam …</p>';
      let res;
      try { res = await api('/drawings/' + Number(W.drawingId) + '/files'); } catch (err) {
        elFiles.innerHTML = `<div class="notice">${icon('alert', 16)}<div>Prilog ni bilo mogoče prebrati: ${e(err.message)}</div></div>`;
        return;
      }
      // v3.90: seznam se prebere enkrat, filter in risanje tabele sta ločena —
      // filter je pogled, ne zahteva in ne spremeni ničesar na strežniku
      if (W.filtFor !== W.drawingId) { W.filt = { kind: '', rev: '' }; W.filtFor = W.drawingId; }
      W.filesCache = { list: (res && res.files) || [], cur: Number(res && res.rev) || 1, curSig: (W.cache && W.cache.d) ? handoffSignature(W.cache.d).id : '' };
      renderFiles();
    }

    function renderFiles() {
      if (!elFiles || !W.filesCache) return;
      const list = W.filesCache.list;
      const cur = W.filesCache.cur;
      if (!list.length) {
        elFiles.innerHTML = '<p class="sub">K temu načrtu še ni prilog. Spodaj priloži STEP/DXF/PDF, ki ga izdela namizna SOMA.</p>';
        return;
      }
      // v3.86: priloga iz druge revizije ni enaka napaki — a mora biti vidna
      const older = list.filter((f) => Number(f.rev) < cur).length;
      const newer = list.filter((f) => Number(f.rev) > cur).length;
      const curSig = W.filesCache.curSig;
      const otherPkg = list.filter((f) => f.handoff && curSig && f.handoff !== curSig).length;
      const bits = [];
      if (older) bits.push(`<b>${older}</b> ${older === 1 ? 'priloga je iz starejše revizije' : 'prilog je iz starejših revizij'}`);
      if (newer) bits.push(`<b>${newer}</b> iz novejše revizije od načrta`);
      if (otherPkg) bits.push(`<b>${otherPkg}</b> iz drugega paketa (mere ali revizija so se od takrat spremenile)`);
      const summary = bits.length
        ? `<div class="notice" style="margin:10px 0;border-left:3px solid #b45309">
            <div>${bits.join(' · ')}.
            Načrt je <b>R${cur}</b>${curSig ? `, trenutni paket <code>${e(curSig)}</code>` : ''} — priloga je zapis tistega trenutka; preden se nanjo opreš, jo izvozi znova.</div></div>`
        : '';
      // ── v3.90 filter: vrsta + revizija ────────────────────────────────
      const F = W.filt || { kind: '', rev: '' };
      const kindOf = (x) => String(x.kind || '').toLowerCase();
      const revOf = (x) => Number(x.rev) || 1;
      const kinds = [...new Set(list.map(kindOf))].sort();
      const cntKind = (k) => list.filter((x) => kindOf(x) === k).length;
      const curN = list.filter((x) => revOf(x) === cur).length;
      const shown = list.filter((x) => {
        if (F.kind && kindOf(x) !== F.kind) return false;
        if (F.rev === 'cur' && revOf(x) !== cur) return false;
        if (F.rev === 'old' && revOf(x) >= cur) return false;
        if (F.rev === 'new' && revOf(x) <= cur) return false;
        return true;
      });
      const filtering = !!(F.kind || F.rev);
      const bar = `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 8px">
        <span class="sub">Prikaži:</span>
        <select class="input" data-filt="kind" style="max-width:150px;padding:4px 8px">
          <option value="">vse vrste (${list.length})</option>
          ${kinds.map((k) => `<option value="${e(k)}"${F.kind === k ? ' selected' : ''}>${e(k.toUpperCase())} (${cntKind(k)})</option>`).join('')}
        </select>
        <select class="input" data-filt="rev" style="max-width:190px;padding:4px 8px">
          <option value="">vse revizije (${list.length})</option>
          <option value="cur"${F.rev === 'cur' ? ' selected' : ''}>R${cur} — trenutna (${curN})</option>
          <option value="old"${F.rev === 'old' ? ' selected' : ''}>starejše od R${cur} (${older})</option>
          <option value="new"${F.rev === 'new' ? ' selected' : ''}>novejše od R${cur} (${newer})</option>
        </select>
        ${filtering ? `<button class="btn btn-ghost btn-sm" data-filt-clear="1">počisti filter</button>` : ''}
        <span class="sub">Prikazanih <b>${n(shown.length)}</b> od <b>${n(list.length)}</b></span>
      </div>
      ${filtering && shown.length < list.length ? `<p class="sub" style="margin:0 0 8px">Skritih <b>${n(list.length - shown.length)}</b> — filter spremeni le pogled; priloge ostanejo pri načrtu.</p>` : ''}`;
      if (!shown.length) {
        elFiles.innerHTML = summary + bar + `<div class="notice">${icon('alert', 16)}<div>Po tem filtru ni nobene priloge. <button class="btn btn-ghost btn-sm" data-filt-clear="1">počisti filter</button></div></div>`;
        return;
      }
      elFiles.innerHTML = summary + bar + `<table class="tbl">
        <thead><tr><th>Datoteka</th><th>Vrsta</th><th>Revizija</th><th class="num">Velikost</th><th>Kdo · kdaj</th><th></th></tr></thead>
        <tbody>${shown.map((f) => {
          const fr = Number(f.rev) || 1;
          const isOld = fr < cur, isNew = fr > cur;
          return `<tr data-file="${f.id}">
            <td><b>${e(f.name)}</b>${isOld ? `<div class="sub" style="color:#92400e">nastalo pri R${fr} — načrt je zdaj R${cur}; <b>model je starejši od načrta</b></div>`
              : isNew ? `<div class="sub" style="color:#92400e">nastalo pri R${fr} — načrt je R${cur}; <b>datoteka je novejša od načrta</b></div>` : ''}
              ${f.handoff ? `<div class="sub" style="font-family:ui-monospace,Menlo,monospace;${curSig && f.handoff !== curSig ? 'color:#92400e' : ''}">
                ${curSig && f.handoff !== curSig ? 'iz drugega paketa: ' : 'iz paketa: '}${e(f.handoff)}</div>`
                : (curSig ? `<div class="sub">brez podpisa paketa (priloženo brez povezave)</div>` : '')}</td>
            <td><span class="badge b-gray">${e(String(f.kind || '').toUpperCase())}</span></td>
            <td>R${Number(f.rev) || 1}</td>
            <td class="num">${kb(f.size)}</td>
            <td class="sub">${e(f.uploaded_by || '—')} · ${e(String(f.created_at || '').slice(0, 16))}</td>
            <td class="right" style="white-space:nowrap">
              ${['stl', '3mf', 'step'].includes(String(f.kind)) ? `<button class="btn btn-ghost btn-sm" data-file-view="${f.id}" data-file-kind="${f.kind}" data-file-name="${e(f.name)}" data-file-rev="${fr}" data-file-cur="${cur}" data-file-handoff="${e(f.handoff || '')}">${icon('box', 13)} Poglej</button>` : ''}
              <button class="btn btn-ghost btn-sm" data-file-get="${f.id}">${icon('file', 13)} Prenesi</button>
              <button class="btn btn-ghost btn-sm" data-file-del="${f.id}" title="odstrani prilogo">${icon('trash', 13)}</button>
            </td>
          </tr>`;
        }).join('')}</tbody></table>`;
    }

    async function uploadFile(file) {
      if (!file) return;
      const buf = await file.arrayBuffer();
      if (buf.byteLength > 6 * 1024 * 1024) return ok('Datoteka je večja od 6 MB.', 'err');
      let binary = '';
      const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      try {
        const r = await api('/drawings/' + Number(W.drawingId) + '/files', {
          method: 'POST',
          body: {
            name: file.name, mime: file.type || 'application/octet-stream', data: btoa(binary),
            // v3.87: s prilogo gre podpis paketa, iz katerega je model nastal
            handoff: (W.cache && W.cache.d) ? handoffSignature(W.cache.d).id : '',
          },
        });
        ok('Priloga »' + file.name + '« je shranjena k R' + (Number(r && r.rev) || 1) + '.');
        await loadFiles();
      } catch (err) { ok('Priloge ni bilo mogoče shraniti: ' + err.message, 'err'); }
    }

    if (attachInput) attachInput.addEventListener('change', () => {
      const f = attachInput.files && attachInput.files[0];
      uploadFile(f);
      attachInput.value = '';
    });

    // ── pogled na priloženi model (v3.81) ───────────────────────────────
    const meshCard = view.querySelector('#soma-mesh-card');
    const meshCanvas = view.querySelector('#soma-mesh');
    const meshInfo = view.querySelector('#soma-mesh-info');
    const meshTitle = view.querySelector('#soma-mesh-title');
    let MESH = null;

    function closeMesh() {
      if (MESH && MESH.destroy) { try { MESH.destroy(); } catch (err) { /* pogled je že končan */ } }
      MESH = null;
      if (meshCard) meshCard.style.display = 'none';
    }
    const meshClose = view.querySelector('#soma-mesh-close');
    if (meshClose) meshClose.addEventListener('click', closeMesh);
    const meshReset = view.querySelector('#soma-mesh-reset');
    if (meshReset) meshReset.addEventListener('click', () => {
      if (!meshCard || meshCard.style.display === 'none') return;
      if (MESH && MESH.destroy) MESH.destroy();
      MESH = null;
      const last = W.lastMesh;
      if (last) showMesh(last.name, last.tris, last.format, last.note, (W.cache && W.cache.scene) || null);
    });

    function pkgNoteHtml() {
      const pi = W.pkgInfo;
      if (!pi) return '';
      return `<div class="notice" style="margin-bottom:10px;border-left:3px solid ${pi.other ? '#b45309' : '#15803d'};background:${pi.other ? '#fffbeb' : '#f0fdf4'}">
        <div>${pi.other
          ? `<b>Priloga je iz drugega paketa</b> — model je nastal iz paketa <code>${e(pi.file)}</code>, trenutni paket načrta je <code>${e(pi.cur)}</code>.
             Mere ali revizija so se od takrat spremenili: primerjaj z razlogom ali izvozi model znova.`
          : `<b>Isti paket</b> — model je nastal iz paketa <code>${e(pi.file)}</code>, ki je še vedno trenutni.`}</div></div>`;
    }

    function revNoteHtml() {
      const ri = W.revInfo;
      if (!ri) return '';
      const older = ri.rev < ri.cur;
      return `<div class="notice" style="margin-bottom:10px;border-left:3px solid #b45309;background:#fffbeb">
        <div><b>${older ? 'Priloga je starejša od načrta' : 'Priloga je novejša od načrta'}</b> — datoteka je nastala pri
        <b>R${ri.rev}</b>, načrt je <b>R${ri.cur}</b>. ${older
          ? 'Model je bil izdelan iz prejšnje revizije: kar tu vidiš, ni nujno današnja risba. Izvozi ga znova, preden se nanj opreš.'
          : 'Preveri, ali je bila ta revizija objavljena (ali je bila pomotoma priložena druga risba).'}
        <b>Roksal ostane vir resnice.</b></div></div>`;
    }

    function showMesh(name, tris, format, note, sceneForCmp) {
      if (!meshCard || !meshCanvas) return;
      if (MESH && MESH.destroy) MESH.destroy();
      MESH = null;
      meshCard.style.display = '';
      if (meshTitle) meshTitle.textContent = name + ' · ' + format;
      const st = meshStats(tris);
      MESH = mountMesh(meshCanvas, tris);
      const f = (v) => (Math.round(Number(v) * 10) / 10).toString().replace('.', ',');
      const ml = (v) => (Math.round(Number(v) / 100) / 10).toString().replace('.', ',').replace(/^-/, '\u2212');
      const cmp = sceneForCmp ? compareMesh(sceneForCmp, tris) : null;
      W.lastCmp = cmp ? { name, tris, format, note, scene: sceneForCmp } : null;
      meshInfo.innerHTML = `
        ${revNoteHtml()}${pkgNoteHtml()}
        <div class="sub">Kaj je v prilogi</div>
        <div style="margin-top:8px">
          ${[['Trikotnikov', n(tris.length)], ['Gabarit', st ? f(st.w) + ' × ' + f(st.d) + ' × ' + f(st.h) + ' mm' : '—'], ['Oblika', format]]
            .map((r) => `<div style="display:flex;gap:8px;justify-content:space-between;align-items:baseline;padding:7px 0;border-bottom:1px solid var(--line)">
              <span class="sub">${e(r[0])}</span><b style="text-align:right;overflow-wrap:anywhere">${e(r[1])}</b></div>`).join('')}
        </div>
        ${note ? `<p class="sub" style="margin-top:10px">${note}</p>` : ''}
        ${cmp ? `
        <div class="sub" style="margin-top:14px;border-top:1px solid var(--line);padding-top:10px">Primerjava z Roksalom</div>
        <div style="margin-top:4px">
          <span class="badge ${cmp.ok ? 'b-green' : 'b-amber'}">${cmp.ok ? 'gabarit se ujema' : 'gabarit se razhaja'}</span>
          <span class="badge ${cmp.volume.ok ? 'b-green' : 'b-amber'}" style="margin-left:6px">prostornina ${cmp.volume.pct > 0 ? '+' : ''}${f(cmp.volume.pct)} %</span>
        </div>
        <div style="margin-top:8px">
          ${cmp.rows.map((r) => `<div style="display:flex;gap:8px;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--line)">
            <span class="sub">${r.label}</span>
            <span style="text-align:right"><b>${f(r.theirs)}</b> <span class="sub">/ ${f(r.ours)} mm</span>
              <span class="badge ${r.ok ? 'b-green' : 'b-amber'}" style="margin-left:6px">${r.diff > 0 ? '+' : ''}${f(r.diff)}</span></span>
          </div>`).join('')}
          <div style="display:flex;gap:8px;justify-content:space-between;padding:6px 0">
            <span class="sub">Prostornina</span>
            <span style="text-align:right"><b>${f(cmp.volume.theirs / 1e9)}</b> <span class="sub">/ ${f(cmp.volume.ours / 1e9)} m³</span></span>
          </div>
        </div>
        ${cmp.ok && cmp.volume.ok ? '' : `<p class="sub" style="margin-top:8px;color:#92400e">Razlika je večja od tolerance (2 % ali 50 mm; prostornina 10 %).
        Preveri, ali je SOMA modelirala drugo revizijo ali drugačen obseg — priloga je zapis, Roksal ostane vir resnice.</p>`}
        ${cmp.profile ? `
        <div class="sub" style="margin-top:14px;border-top:1px solid var(--line);padding-top:10px">Kje se razlikuje — material po ${e(cmp.profile.axis === 'globina' ? 'globini' : 'dolžini')}</div>
        <div style="margin-top:4px"><span class="badge ${cmp.profile.ok ? 'b-green' : 'b-amber'}">${cmp.profile.ok ? 'profil se ujema' : (cmp.profile.bad === 1 ? 'razhaja v 1 odseku' : cmp.profile.bad === 2 ? 'razhaja v 2 odsekih' : 'razhaja v ' + n(cmp.profile.bad) + ' odsekih')}</span></div>
        <div style="margin-top:6px">
          ${cmp.profile.rows.map((r) => `<div style="display:flex;gap:6px;justify-content:space-between;align-items:baseline;padding:3px 0;border-bottom:1px solid var(--line);font-size:11.5px;white-space:nowrap">
            <span class="sub" style="font-size:11.5px">${ml(r.from)}–${ml(r.to)} m</span>
            <span style="text-align:right"><b>${f(r.theirs / 1e6)}</b> <span class="sub">/ ${f(r.ours / 1e6)} L</span>
              <span class="badge ${r.ok ? 'b-green' : 'b-amber'}" style="margin-left:5px">${r.diff > 0 ? '+' : ''}${f(r.pct)} %</span></span>
          </div>`).join('')}
        </div>
        ${cmp.profile.ok ? '' : `<p class="sub" style="margin-top:8px;color:#92400e">Odseki, ki razhajajo, kažejo, <b>kje</b> model ni enak sestavu — poglej, ali manjka kos, ali je SOMA modelirala drugačen obseg. Priloga je zapis; Roksal ostane vir resnice.</p>`}
        ${cmp.height ? `
        <div class="sub" style="margin-top:14px;border-top:1px solid var(--line);padding-top:10px">Kje se razlikuje — material po višini</div>
        ${cmp.turned && cmp.turned.lying ? `
        <div style="margin-top:4px"><span class="badge b-amber">ni merodajno — model je leže</span></div>
        <p class="sub" style="margin-top:6px">Priloga je visoka <b>${f((cmp.rows.find((r) => r.key === 'h') || {}).theirs || 0)} mm</b>, sestav <b>${f((cmp.rows.find((r) => r.key === 'h') || {}).ours || 0)} mm</b> — a njena višina se ujema z <b>globino</b> sestava (${f((cmp.rows.find((r) => r.key === 'd') || {}).ours || 0)} mm).
        Model je torej izvožen leže; prerez po višini ne bi povedal ničesar, zato ga ne kažemo. <b>Obrni model v SOMA in ga izvozi znova</b> — Roksal ostane vir resnice.</p>
        ` : `
        <div style="margin-top:4px"><span class="badge ${cmp.height.ok ? 'b-green' : 'b-amber'}">${cmp.height.ok ? 'prerez po višini se ujema' : (cmp.height.bad === 1 ? 'razhaja v 1 pasu' : cmp.height.bad === 2 ? 'razhaja v 2 pasovih' : 'razhaja v ' + n(cmp.height.bad) + ' pasovih')}</span></div>
        <div style="margin-top:6px">
          ${cmp.height.rows.map((r) => `<div style="display:flex;gap:6px;justify-content:space-between;align-items:baseline;padding:3px 0;border-bottom:1px solid var(--line);font-size:11.5px;gap:6px">
            <span class="sub" style="font-size:11.5px;white-space:nowrap">${n(Math.round(r.from))}–${n(Math.round(r.to))} mm</span>
            <span style="text-align:right"><b>${f(r.theirs / 1e6)}</b> <span class="sub">/ ${f(r.ours / 1e6)} L</span>
              ${r.emptyOurs ? '<span class="badge b-amber" style="margin-left:5px">v modelu prazno</span>'
                : r.emptyTheirs ? '<span class="badge b-amber" style="margin-left:5px">v sestavu prazno</span>'
                : `<span class="badge ${r.ok ? 'b-green' : 'b-amber'}" style="margin-left:5px">${r.diff > 0 ? '+' : ''}${f(r.pct)} %</span>`}</span>
          </div>`).join('')}
        </div>
        ${cmp.height.ok ? '' : `<p class="sub" style="margin-top:8px;color:#92400e">Pas, ki pri eni strani manjka, pove, <b>kateri del</b> ni prišel v model (npr. zgornja deska ali ograja nad višino modela). Model je zapis; Roksal ostane vir resnice.</p>`}
        <p class="sub" style="margin-top:6px">Višina je os <b>Z</b>, 0 = tla.</p>
        `}
        ` : ''}
        <p class="sub" style="margin-top:8px"><b>Delov iz mreže ne štejemo:</b> ker se deli dotikajo, se otočja združujejo — ta sestav ima <b>${n(cmp.kosi.islands)}</b> otočij za <b>${n(cmp.kosi.parts)}</b> delov, zato število otočij <b>ni mera</b>. Mera je material v odsekih (L = dm³, toleranca 15 %).</p>
        ` : ''}
        <p class="sub" style="margin-top:8px">Trikotnikov <b>${n(cmp.tris)}</b> ne primerjamo s kosi (<b>${n(cmp.parts)}</b> delov v sestavu) — mreža in razrez nista ista mera.</p>` : ''}
        <p class="sub" style="margin-top:10px">To je <b>mreža iz priloge</b>, ne Roksalov sestav — vidiš natanko to, kar je vrnila SOMA.
        Zapisi se ne prepišejo v risbo.</p>`;
      meshCard.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }

    async function viewAttachment(id, kind, name, rev, cur, handoff) {
      // v3.86: iz katere revizije je datoteka — pove se v pogledu, ne le v seznamu
      W.revInfo = (rev && cur && Number(rev) !== Number(cur)) ? { rev: Number(rev), cur: Number(cur) } : null;
      // v3.87: in iz katerega paketa
      const curSig = (W.cache && W.cache.d) ? handoffSignature(W.cache.d).id : '';
      W.pkgInfo = handoff ? { file: String(handoff), cur: curSig, other: !!(curSig && String(handoff) !== curSig) } : null;
      try {
        const r = await fetch('/api/drawings/' + Number(W.drawingId) + '/files/' + id, {
          headers: S && S.token ? { Authorization: 'Bearer ' + S.token } : {},
        });
        if (!r.ok) throw new Error('priloge ni bilo mogoče prebrati (' + r.status + ')');
        const buf = await r.arrayBuffer();
        if (kind === 'stl') {
          const p = parseStl(new Uint8Array(buf));
          if (!p.tris.length) throw new Error('v STL ni trikotnikov');
          W.lastMesh = { name, tris: p.tris, format: p.format, note: '' };
          showMesh(name, p.tris, p.format, '', (W.cache && W.cache.scene) || null);
          return ok('Pogled: ' + n(p.tris.length) + ' trikotnikov iz priloge.');
        }
        if (kind === '3mf') {
          const p = await parse3mf(buf);
          if (!p.tris.length) throw new Error('v 3MF ni mreže');
          W.lastMesh = { name, tris: p.tris, format: p.format, note: '' };
          showMesh(name, p.tris, p.format, '', (W.cache && W.cache.scene) || null);
          return ok('Pogled: ' + n(p.tris.length) + ' trikotnikov iz 3MF.');
        }
        // STEP: ploskev ne izrišemo, a robove (EDGE_CURVE) lahko — žični model
        const wire = parseStepWire(buf);
        const sb = { points: wire.points, bbox: wire.bbox };
        const f = (v) => (Math.round(Number(v) * 10) / 10).toString().replace('.', ',');
        if (meshCard) {
          meshCard.style.display = '';
          if (MESH && MESH.destroy) { MESH.destroy(); MESH = null; }
          if (meshCanvas) { const c2 = meshCanvas.getContext('2d'); c2.clearRect(0, 0, meshCanvas.width, meshCanvas.height); }
          if (meshTitle) meshTitle.textContent = name + ' · STEP';
          if (wire.segs.length && meshCanvas) {
            MESH = mountWire(meshCanvas, wire.segs);
            W.lastWire = { name, wire };
          } else W.lastWire = null;
          const rows = [['Točk v datoteki', n(sb.points)]];
          if (wire.edges) rows.push(['Robov', n(wire.edges) + (wire.curved ? ' (premice ' + n(wire.straight) + ' · krivulje ' + n(wire.curved) + ')' : ' (vse premice)')]);
          if (wire.vertices) rows.push(['Oglišč', n(wire.vertices)]);
          rows.push(['Gabarit', sb.bbox ? f(sb.bbox.w) + ' × ' + f(sb.bbox.d) + ' × ' + f(sb.bbox.h) + ' mm' : '—']);
          rows.push(['Oblika', 'STEP (B-rep)']);
          meshInfo.innerHTML = `
            ${revNoteHtml()}${pkgNoteHtml()}
            <div class="sub">Kaj je v prilogi</div>
            <div style="margin-top:8px">
              ${rows.map((r) => `<div style="display:flex;gap:8px;justify-content:space-between;align-items:baseline;padding:7px 0;border-bottom:1px solid var(--line)">
                <span class="sub">${e(r[0])}</span><b style="text-align:right;overflow-wrap:anywhere">${e(r[1])}</b></div>`).join('')}
            </div>
            ${wire.segs.length ? `<p class="sub" style="margin-top:10px"><b>Žični model:</b> narisani so robovi iz datoteke.
              ${wire.curved ? 'Krivulje (' + n(wire.curved) + ') so narisane kot <b>tetiva med oglišči</b> — niso točna oblika.' : 'Vsi robovi so premice in so narisani točno.'}
              To je pomoč pri orientaciji, <b>ne B-rep geometrija</b> in ne vpliva na izračun.</p>` : ''}
            <p class="sub" style="margin-top:10px"><b>B-rep teles brskalnik ne izriše</b> — za trdno geometrijo je potrebno jedro
            CadQuery/OpenCascade v namizni SOMA. ${wire.segs.length ? 'Tu so prikazani robovi in gabariti iz točk v datoteki.' : 'Tu so prikazani le gabariti iz točk v datoteki.'}</p>`;
          meshCard.scrollIntoView({ block: 'center', behavior: 'smooth' });
          return ok(wire.segs.length
            ? 'STEP: žični model (' + n(wire.edges) + ' robov, ' + n(sb.points) + ' točk); ploskve se v pisarni ne izrisujejo.'
            : 'STEP: gabariti prebrani (' + n(sb.points) + ' točk); telesa se v pisarni ne izrisujejo.');
        }
      } catch (err) { ok('Pogleda ni bilo mogoče pripraviti: ' + err.message, 'err'); }
    }
    const meshCardDefault = meshCard;
    if (meshCardDefault) meshCardDefault.style.display = 'none';

    // v3.90: filter (vrsta, revizija) — samo pogled
    if (elFiles) elFiles.addEventListener('change', (ev) => {
      const sel = ev.target.closest('[data-filt]');
      if (!sel) return;
      if (!W.filt) W.filt = { kind: '', rev: '' };
      W.filt[sel.dataset.filt] = sel.value;
      renderFiles();
    });

    if (elFiles) elFiles.addEventListener('click', async (ev) => {
      const clr = ev.target.closest('[data-filt-clear]');
      if (clr) { W.filt = { kind: '', rev: '' }; renderFiles(); return; }
      const viewBtn = ev.target.closest('[data-file-view]');
      if (viewBtn) return viewAttachment(Number(viewBtn.dataset.fileView), viewBtn.dataset.fileKind, viewBtn.dataset.fileName,
        Number(viewBtn.dataset.fileRev) || 0, Number(viewBtn.dataset.fileCur) || 0, viewBtn.dataset.fileHandoff || '');
      const get = ev.target.closest('[data-file-get]');
      const del = ev.target.closest('[data-file-del]');
      if (get) {
        const fid = Number(get.dataset.fileGet);
        try {
          const r = await fetch('/api/drawings/' + Number(W.drawingId) + '/files/' + fid, {
            headers: S && S.token ? { Authorization: 'Bearer ' + S.token } : {},
          });
          if (!r.ok) throw new Error('prenos ni uspel (' + r.status + ')');
          const blob = await r.blob();
          const cd = r.headers.get('Content-Disposition') || '';
          const mt = cd.match(/filename="([^"]+)"/);
          download(mt ? mt[1] : 'priloga', await blob.arrayBuffer(), blob.type || 'application/octet-stream');
          ok('Priloga je prenesena.');
        } catch (err) { ok('Prenosa ni bilo mogoče izvesti: ' + err.message, 'err'); }
        return;
      }
      if (del) {
        const fid = Number(del.dataset.fileDel);
        try {
          await api('/drawings/' + Number(W.drawingId) + '/files/' + fid, { method: 'DELETE' });
          ok('Priloga je odstranjena.');
          await loadFiles();
        } catch (err) { ok('Priloge ni bilo mogoče odstraniti: ' + err.message, 'err'); }
      }
    });

    renderTehnika();
    loadFiles();

    const fileInput = view.querySelector('#soma-file');
    const sel = view.querySelector('#soma-drawing');
    const out = view.querySelector('#soma-result');
    const handle = async () => {
      const f = fileInput && fileInput.files && fileInput.files[0];
      if (!f) return;
      const isJson = /\.json$/i.test(f.name);
      if (!isJson) {
        out.innerHTML = `<div class="notice">${icon('file', 16)}<div><b>${e(f.name)}</b> — ${n(Math.round(f.size / 1024))} kB.
          Tovrstnih datotek še ne prilagamo na načrt; prilaganje pride v naslednji fazi. Za primerjavo izberi JSON iz SOMA.</div></div>`;
        return;
      }
      const text = await f.text();
      const res = readSomaJson(text);
      if (!res.ok) { out.innerHTML = `<div class="notice">${icon('alert', 16)}<div>${e(res.error)}</div></div>`; return; }
      const dId = Number(sel && sel.value) || null;
      const d = dId ? rows.find((x) => Number(x.id) === dId) : null;
      const cmp = d ? compareWithModel(res, d) : null;
      out.innerHTML = `
        <div class="sub">Prepoznano: <b>${res.parts.length}</b> postavk · ${res.dims.length} mer · shema <code>${e(res.schema || 'ni navedena')}</code></div>
        ${res.parts.length ? `<table class="tbl" style="margin-top:8px">
          <thead><tr><th>Postavka iz SOMA</th><th class="num">Kos</th><th class="num">Dolžina</th><th>Ključ</th></tr></thead>
          <tbody>${res.parts.slice(0, 25).map((p) => `<tr><td>${e(p.name || '—')}</td><td class="num">${n(p.qty)}</td><td class="num">${p.len_mm ? n(p.len_mm) + ' mm' : '—'}</td><td class="sub">${e(p.from)}</td></tr>`).join('')}</tbody></table>` : ''}
        ${cmp ? `<table class="tbl" style="margin-top:10px">
          <thead><tr><th>Primerjava</th><th class="num">Roksal</th><th class="num">SOMA</th><th>Opomba</th></tr></thead>
          <tbody>
            <tr><td>Kosi</td><td class="num">${n(cmp.ours.pieces)}</td><td class="num">${n(cmp.theirs.qty)}</td><td class="sub">${cmp.ours.pieces === cmp.theirs.qty ? 'ujema se' : 'razlika — preveri, ali SOMA šteje drugače (npr. samo obdelovance)'}</td></tr>
            <tr><td>Postavke</td><td class="num">—</td><td class="num">${n(cmp.theirs.parts)}</td><td class="sub">SOMA združuje po delu, Roksal po kosu</td></tr>
            <tr><td>Skupna dolžina kosov</td><td class="num">—</td><td class="num">${cmp.theirs.lenMm ? n(Math.round(cmp.theirs.lenMm / 10) / 100) + ' m' : '—'}</td><td class="sub">${cmp.theirs.lenMm ? 'iz dolžin v datoteki' : 'dolžine niso navedene'}</td></tr>
          </tbody></table>` : '<p class="sub">Za primerjavo izberi načrt.</p>'}
        <p class="sub" style="margin-top:8px">To je <b>branje</b>. Nič ni bilo shranjeno; prilaganje rezultatov na načrt pride, ko se dogovorimo o obliki.</p>`;
    };
    if (fileInput) fileInput.addEventListener('change', handle);
    if (sel) sel.addEventListener('change', handle);
  }

  window.renderSoma = renderSoma;
  window.SOMA = {
    HANDOFF_SCHEMA, buildHandoff, packageFiles, zip, readSomaJson, compareWithModel, srcInfo,
    somaScene, dxfOf, stlOf, GROUPS, groupOf, meshIslands, clusterBoxes, volumeProfile, heightProfile, shellInfo, compareMesh, polyAreaCentroid, parseStepWire,
    handoffSignature, fnv8, tehnikaSheet, sectionsOf,
  };
})();
