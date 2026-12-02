/* ─── Roksal · SOMA (v3.77) ────────────────────────────────────────────────────
   SOMA je ločena namizna aplikacija (Electron + Python/CadQuery + OpenCascade),
   ki z agentom modelira parametrične dele in izvozi STEP/DXF/risbe/BOM. Tu je
   SAMO stik z njo — nič iz SOMA ne teče v brskalniku, nič od Roksala se ne
   spreminja:

     1. »Pripravi paket za SOMA« — iz načrta v Delavnici sestavi datoteke, ki jih
        SOMA že zna prebrati (mapa `inputs/`), in jih prenese kot .zip:
          inputs/roksal.json   mere z VIROM (v3.76), komponente, pravila
          NOTES.md             kaj je treba vedeti (material, proces, opozorila)
          AGENTS.md            pravila za agenta (SOMA nima peskovnika)
          parts.csv            kosi iz razreza za križno preverjanje
     2. »Priloži rezultat iz SOMA« — prebere JSON, ki ga SOMA vrne (BOM / inspect),
        in ga PRIMERJA z našim izračunom. Nič ne zapiše; prilaganje datotek na
        načrt pride v naslednji fazi, ko se dogovorimo o obliki.

   Zakaj datoteke in ne klic: SOMA sama v `docs/EXTERNAL-BRIDGES.md` določa
   »every bridge is a file handoff« in »no --http transport, ever«. Zato tudi tu
   ni odjemalca, ključa ali sinhronizacije — samo datoteke.

   Licenca: SOMA je GPL-3.0 (z »Model Exception«: modeli in izvozi so last
   naročnika). Ker nobene kode SOMA ne prenašamo v Roksal, licenca ne sega na
   Roksal Pisarno. */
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

  function packageFiles(d) {
    const handoff = buildHandoff(d);
    return {
      handoff,
      files: [
        { name: 'inputs/roksal.json', content: JSON.stringify(handoff, null, 2) },
        { name: 'NOTES.md', content: notesMd(d, handoff) },
        { name: 'AGENTS.md', content: AGENTS_MD },
        { name: 'parts.csv', content: partsCsv(d) },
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

  function fileNameFor(d) {
    const base = String(d.title || 'nacrt').replace(/[^\wčšžćđČŠŽ -]+/gi, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'nacrt';
    return 'roksal-soma-' + base + '-R' + (Number(d.rev) || 1) + '.zip';
  }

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

  // ── stran ────────────────────────────────────────────────────────────────
  const TMP = { drawingId: null, result: null, compared: null };

  async function renderSoma() {
    const view = document.getElementById('view');
    try { await loadResource('drawings', true); } catch (e) { /* brez povezave ostane seznam prazen */ }
    const rows = (typeof S !== 'undefined' && S.data && S.data.drawings) ? S.data.drawings : [];
    view.innerHTML = `
      <div class="page-head">
        <div><h2>SOMA — pomočnik za dele</h2><p>Pripravi paket za namizno aplikacijo SOMA in primerjaj, kar vrne. Roksal ostane vir resnice.</p></div>
        <div class="actions">
          <span class="badge b-gray" title="SOMA je ločena aplikacija; nobena njena koda ne teče v Roksalu">ločena aplikacija</span>
        </div>
      </div>

      <div class="notice">
        ${icon('layers', 16)}
        <div><b>Kaj je SOMA:</b> namizni program (CadQuery + OpenCascade), kjer agent napiše model kot Python in izvozi
        <b>STEP</b>, <b>DXF</b> in risbe. Roksal ne modelira pravih teles (pritrdila, konzole, priključki) — SOMA jih lahko.
        Povezava je <b>izmenjava datotek</b>: nič iz SOMA ne teče v pisarni, noben ključ ni shranjen in ni sinhronizacije.
        Mere v paketu nosijo svoj vir (izmerjeno / privzeto / ocena) — agent mora privzeto vprašati, ne ugibati.</div>
      </div>

      <div class="card">
        <div class="card-head"><h3>1 · Pripravi paket za SOMA</h3><span class="sub">iz načrta v Delavnici</span></div>
        ${rows.length ? `<table class="tbl">
          <thead><tr><th>Načrt</th><th>Sistem</th><th>Rev.</th><th class="num">Kosi</th><th class="num">Palice</th><th></th></tr></thead>
          <tbody>${rows.map((d) => {
            const m = (typeof wsCompute === 'function') ? wsCompute(d) : {};
            const sys = (typeof wsSys === 'function' ? wsSys(d.system) : { label: d.system });
            return `<tr>
              <td><b>${esc(d.title || '')}</b><div class="sub">${esc(d.project_title || 'brez naročila')}</div></td>
              <td>${esc(sys.label || '')}</td>
              <td>R${Number(d.rev) || 1}</td>
              <td class="num">${num(m.piecesCount || 0)}</td>
              <td class="num">${num(m.barsCount || 0)}</td>
              <td class="right"><button class="btn btn-ghost btn-sm" data-soma-pack="${d.id}">${icon('file', 14)} Paket (.zip)</button></td>
            </tr>`;
          }).join('')}</tbody></table>` : emptyState('layers', 'Še ni načrtov', 'Najprej ustvarite načrt v Delavnici.', 'Odpri Delavnico')}
      </div>

      <div class="card">
        <div class="card-head"><h3>2 · Priloži rezultat iz SOMA</h3><span class="sub">primerjava, nič se ne zapiše</span></div>
        <p class="sub">Izberi <code>.json</code>, ki ga vrne SOMA (BOM / inspect). Prepoznamo, kar je v datoteki; česar ne, povemo.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <input class="input" type="file" id="soma-file" accept=".json,.step,.stp,.dxf,.pdf" style="max-width:340px" />
          <select class="input" id="soma-drawing" style="max-width:320px">
            <option value="">— primerjaj z načrtom —</option>
            ${rows.map((d) => `<option value="${d.id}">${esc(d.title || '')}</option>`).join('')}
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
        <p class="sub" style="margin-top:8px">Licenca: SOMA je GPL-3.0 z »Model Exception« — kar z njo narediš (modeli, STEP, risbe), ostane tvoje.
        Ker njene kode ne prenašamo v Roksal, licenca ne sega na Roksal Pisarno.</p>
      </div>`;

    view.querySelectorAll('[data-soma-pack]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.somaPack);
        const d = rows.find((x) => Number(x.id) === id);
        if (!d) return toast('Načrta ni več v seznamu — osveži stran.', 'err');
        try {
          const pkg = packageFiles(d);
          download(fileNameFor(d), zip(pkg.files));
          const assumed = pkg.handoff.source_summary.assumed || 0;
          toast('Paket za SOMA je pripravljen' + (assumed ? ` · ${assumed} mer ni izmerjenih (označeno v NOTES.md)` : '') + '.', assumed ? 'warn' : 'ok');
        } catch (e) { toast('Paketa ni bilo mogoče sestaviti: ' + e.message, 'err'); }
      });
    });

    const fileInput = view.querySelector('#soma-file');
    const sel = view.querySelector('#soma-drawing');
    const out = view.querySelector('#soma-result');
    const handle = async () => {
      const f = fileInput && fileInput.files && fileInput.files[0];
      if (!f) return;
      const isJson = /\.json$/i.test(f.name);
      if (!isJson) {
        out.innerHTML = `<div class="notice">${icon('file', 16)}<div><b>${esc(f.name)}</b> — ${num(Math.round(f.size / 1024))} kB.
          Tovrstnih datotek še ne prilagamo na načrt; prilaganje pride v naslednji fazi. Za primerjavo izberi JSON iz SOMA.</div></div>`;
        return;
      }
      const text = await f.text();
      const res = readSomaJson(text);
      if (!res.ok) { out.innerHTML = `<div class="notice">${icon('alert', 16)}<div>${esc(res.error)}</div></div>`; return; }
      const dId = Number(sel && sel.value) || null;
      const d = dId ? rows.find((x) => Number(x.id) === dId) : null;
      const cmp = d ? compareWithModel(res, d) : null;
      TMP.result = res; TMP.compared = cmp;
      out.innerHTML = `
        <div class="sub">Prepoznano: <b>${res.parts.length}</b> postavk · ${res.dims.length} mer · shema <code>${esc(res.schema || 'ni navedena')}</code></div>
        ${res.parts.length ? `<table class="tbl" style="margin-top:8px">
          <thead><tr><th>Postavka iz SOMA</th><th class="num">Kos</th><th class="num">Dolžina</th><th>Ključ</th></tr></thead>
          <tbody>${res.parts.slice(0, 25).map((p) => `<tr><td>${esc(p.name || '—')}</td><td class="num">${num(p.qty)}</td><td class="num">${p.len_mm ? num(p.len_mm) + ' mm' : '—'}</td><td class="sub">${esc(p.from)}</td></tr>`).join('')}</tbody></table>` : ''}
        ${cmp ? `<table class="tbl" style="margin-top:10px">
          <thead><tr><th>Primerjava</th><th class="num">Roksal</th><th class="num">SOMA</th><th>Opomba</th></tr></thead>
          <tbody>
            <tr><td>Kosi</td><td class="num">${num(cmp.ours.pieces)}</td><td class="num">${num(cmp.theirs.qty)}</td><td class="sub">${cmp.ours.pieces === cmp.theirs.qty ? 'ujema se' : 'razlika — preveri, ali SOMA šteje drugače (npr. samo obdelovance)'}</td></tr>
            <tr><td>Postavke</td><td class="num">—</td><td class="num">${num(cmp.theirs.parts)}</td><td class="sub">SOMA združuje po delu, Roksal po kosu</td></tr>
            <tr><td>Skupna dolžina kosov</td><td class="num">—</td><td class="num">${cmp.theirs.lenMm ? num(Math.round(cmp.theirs.lenMm / 10) / 100) + ' m' : '—'}</td><td class="sub">${cmp.theirs.lenMm ? 'iz dolžin v datoteki' : 'dolžine niso navedene'}</td></tr>
          </tbody></table>` : '<p class="sub">Za primerjavo izberi načrt.</p>'}
        <p class="sub" style="margin-top:8px">To je <b>branje</b>. Nič ni bilo shranjeno; prilaganje rezultatov na načrt pride, ko se dogovorimo o obliki.</p>`;
    };
    if (fileInput) fileInput.addEventListener('change', handle);
    if (sel) sel.addEventListener('change', handle);
  }

  window.renderSoma = renderSoma;
  window.SOMA = { HANDOFF_SCHEMA, buildHandoff, packageFiles, zip, readSomaJson, compareWithModel, srcInfo };
})();
