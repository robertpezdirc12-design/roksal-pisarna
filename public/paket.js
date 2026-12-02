/* ─── Roksal · Tehnični paket objekta (v3.14) ────────────────────────────────
   Ena datoteka za papir: naslovnica z indeksom, meritveni list, delavniška
   risba, kosovnica z razrezom, montažna shema in garancijski list.
   Vsaka stranica ima nogo: projekt · objekt · revizija · datum · stran x/y.
   QR na risbi, kosovnici in shemi vodi na javno stran risba.html — na terenu
   s telefonom pokaže TRENUTNO revizijo (ali »ne velja«, če je papir star).  */

const PK_INK = '#1c1917', PK_MUT = '#57534e', PK_LINE = '#d6d2cc', PK_ACC = '#b45309';
const PK_F = 'font-family="Inter, system-ui, sans-serif"';

function pkT(x, y, text, size = 10, weight = '400', anchor = 'start', fill = PK_INK) {
  return `<text x="${x}" y="${y}" ${PK_F} font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}">${esc(String(text))}</text>`;
}

// ── 1. naslovnica + indeks ──────────────────────────────────────────────────
// v3.40: stanje načrta na vsaki strani paketa (osnutek / z izjemami / potrjeno)
function pkStateLine(d, model) {
  try { return 'Stanje: ' + (typeof wsPaperState === 'function' ? wsPaperState(d, model).title : 'neznano'); }
  catch (e) { return 'Stanje: neznano'; }
}
function pkStateColor(d, model) {
  try {
    const k = typeof wsPaperState === 'function' ? wsPaperState(d, model).kind : 'draft';
    return k === 'ok' ? '#166534' : k === 'skip' ? '#92400e' : '#b91c1c';
  } catch (e) { return '#b91c1c'; }
}

// v3.68: kompaktna števila za nagib (2 % / 5 cm / 252,5 cm) — enaka oblika kot
// v modelu, da se paket in aplikacija ne razhajata v zapisu
function pkN(v) { return String(Math.round(Number(v) * 100) / 100).replace('.', ','); }

function pkCoverSvg(ctx) {
  const W = 1120, H = 792;
  const e = [];
  e.push(`<rect width="${W}" height="${H}" fill="#fff"/>`);
  e.push(`<rect x="16" y="16" width="${W - 32}" height="${H - 32}" fill="none" stroke="${PK_LINE}" stroke-width="1.5"/>`);
  e.push(`<rect x="16" y="16" width="${W - 32}" height="8" fill="${PK_ACC}"/>`);
  e.push(pkT(40, 74, 'ROKSAL d.o.o. · WPC WOODCORE', 12.5, '700', 'start', PK_ACC));
  e.push(pkT(40, 92, 'Ljubljanska cesta 24, 4000 Kranj · 04 201 55 20 · info@roksal.si', 9.5, '400', 'start', PK_MUT));
  e.push(pkT(40, 168, 'TEHNIČNI PAKET OBJEKTA', 30, '700'));
  e.push(pkT(40, 200, 'meritve · delavniške risbe · kosovnica · razrez · montažna shema · garancija', 12, '400', 'start', PK_MUT));

  const rows = [
    ['Objekt', ctx.project ? (ctx.project.title || '—') : '—'],
    ['Naslov', ctx.project ? (ctx.project.address || '—') : '—'],
    ['Kupec', ctx.client ? ctx.client.name : '—'],
    ['Revizija paketa', ctx.rev ? `R${ctx.rev}` : '—'],
    ['Datum izdelave', ctx.date],
    ['Sestavil', ctx.by || 'Roksal'],
    // v3.40: paket pove, ali so načrti potrjeni za izdelavo
    ['Pripravljenost načrtov', ctx.readyLine || '—'],
  ];
  e.push(`<rect x="40" y="232" width="520" height="${22 + rows.length * 24}" fill="#fcfbf9" stroke="${PK_LINE}"/>`);
  rows.forEach(([k, v], i) => {
    const y = 254 + i * 24;
    e.push(pkT(56, y, k, 9.4, '400', 'start', PK_MUT));
    e.push(pkT(190, y, String(v).slice(0, 44), 10.6, '600'));
  });

  // indeks z mejami strani
  const idx = ctx.index || [];
  e.push(pkT(620, 232, 'VSEBINA PAKETA', 10.5, '700', 'start', PK_MUT));
  idx.forEach((it, i) => {
    const y = 258 + i * 22;
    e.push(pkT(620, y, String(it.label), 10, '500'));
    e.push(pkT(W - 44, y, it.pages || '—', 10, '700', 'end', PK_ACC));
  });
  e.push(`<line x1="620" y1="${258 + idx.length * 22 - 8}" x2="${W - 44}" y2="${258 + idx.length * 22 - 8}" stroke="${PK_LINE}"/>`);

  if (ctx.link && typeof qrSvg === 'function') {
    const qs = 126, qx = W - 44 - qs, qy = 524;
    e.push(`<rect x="${qx - 10}" y="${qy - 10}" width="${qs + 20}" height="${qs + 44}" fill="#fff" stroke="${PK_LINE}"/>`);
    const q = qrSvg(ctx.link, qs, 2);
    e.push(`<g transform="translate(${qx},${qy})">${q.el}</g>`);
    e.push(pkT(qx + qs / 2, qy + qs + 20, 'trenutna revizija na telefonu', 8, '600', 'middle', PK_MUT));
  }

  e.push(`<rect x="40" y="560" width="520" height="150" fill="#fffaf1" stroke="#f3c98b"/>`);
  e.push(pkT(56, 586, 'KAKO SE UPORABLJA', 9.6, '700', 'start', '#92400e'));
  [
    'Vsaka stranica nosi revizijo in datum — list brez žiga ne velja za izdelavo.',
    'QR koda na risbi, kosovnici in shemi odpre trenutno revizijo na telefonu.',
    'Če je načrt medtem dobil novo revizijo, telefon pokaže »ne velja« — stari list zavrzite.',
    'Mere so iz fotografije, zato je na meritvenem listu zapisana tudi natančnost kontrole.',
  ].forEach((line, i) => e.push(pkT(56, 610 + i * 20, '· ' + line, 9, '400', 'start', '#7c4a03')));
  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Naslovnica tehničnega paketa">${e.join('')}</svg>`;
}

// ── 2. kosovnica in razrez ──────────────────────────────────────────────────
function pkBomSvg(d, model, opt = {}) {
  const W = 1120, H = 792;
  const rev = Number(d.rev) || 1;
  const e = [];
  e.push(`<rect width="${W}" height="${H}" fill="#fff"/>`);
  e.push(`<rect x="16" y="16" width="${W - 32}" height="${H - 32}" fill="none" stroke="${PK_LINE}" stroke-width="1.5"/>`);
  e.push(pkT(34, 52, 'KOSOVNICA IN RAZREZ', 17, '700'));
  e.push(pkT(34, 70, `${d.title || 'načrt'} · R${rev}`, 11, '400', 'start', PK_MUT));
  e.push(pkT(34, 84, pkStateLine(d, model), 9, '700', 'start', pkStateColor(d, model)));
  e.push(pkT(W - 34, 44, 'ROKSAL d.o.o. · WPC WOODCORE', 12, '700', 'end', PK_ACC));
  e.push(`<line x1="16" y1="84" x2="${W - 16}" y2="84" stroke="${PK_LINE}"/>`);

  // kosovnica
  e.push(pkT(34, 110, 'KOSOVNICA', 10.5, '700', 'start', PK_MUT));
  const cols = { desc: 34, qty: 600, unit: 672, price: 800, sum: 892, pct: 1000 };
  const nf = (v, d = 2) => (Math.round((Number(v) || 0) * 10 ** d) / 10 ** d).toFixed(d).replace('.', ',');
  e.push(pkT(cols.desc, 110, 'Opis', 8.4, '700', 'start', PK_MUT));
  e.push(pkT(cols.qty, 110, 'Kol.', 8.4, '700', 'end', PK_MUT));
  e.push(pkT(cols.unit, 110, 'Enota', 8.4, '700', 'end', PK_MUT));
  e.push(pkT(cols.price, 110, 'Cena', 8.4, '700', 'end', PK_MUT));
  e.push(pkT(cols.sum, 110, 'Skupaj', 8.4, '700', 'end', PK_MUT));
  e.push(pkT(cols.pct, 110, 'Delež', 8.4, '700', 'end', PK_MUT));
  e.push(`<line x1="34" y1="118" x2="${W - 34}" y2="118" stroke="${PK_INK}"/>`);
  let y = 138;
  const rows = (model.bom || []).slice(0, 16);
  rows.forEach((r) => {
    const sum = (Number(r.qty) || 0) * (Number(r.price) || 0);
    e.push(pkT(cols.desc, y, String(r.desc || '').slice(0, 76), 9.2, '400'));
    e.push(pkT(cols.qty, y, nf(r.qty, Number.isInteger(Number(r.qty)) ? 0 : 2), 9.2, '600', 'end'));
    e.push(pkT(cols.unit, y, r.unit || '', 9.2, '400', 'end', PK_MUT));
    e.push(pkT(cols.price, y, money(r.price), 9.2, '400', 'end'));
    e.push(pkT(cols.sum, y, money(sum), 9.2, '600', 'end'));
    e.push(pkT(cols.pct, y, model.material ? Math.round(sum / model.material * 100) + ' %' : '', 8.6, '400', 'end', PK_MUT));
    y += 19;
  });
  if ((model.bom || []).length > 16) e.push(pkT(34, y, `… še ${model.bom.length - 16} postavk v aplikaciji`, 8.6, '400', 'start', PK_MUT));
  e.push(`<line x1="34" y1="${y + 6}" x2="${W - 34}" y2="${y + 6}" stroke="${PK_LINE}"/>`);
  y += 26;
  e.push(pkT(cols.price, y, 'Material skupaj', 10, '700', 'end'));
  e.push(pkT(cols.sum, y, money(model.material), 11, '700', 'end'));
  e.push(pkT(cols.desc, y, `Montaža: ${nf(model.montaza.qty, 1)} ${model.montaza.unit} → ${money(model.montaza.sum)}`, 9.2, '400', 'start', PK_MUT));
  y += 20;
  // v3.68: nagib napušča tudi na kosovnici — monter in stranka vidita padec
  if (model.slope && Number(model.slope.pct) > 0) {
    e.push(pkT(cols.desc, y, `Nagib ${pkN(model.slope.pct)} % · padec ${pkN(model.slope.dropCm)} cm na ${Math.round(model.slope.depthCm)} cm globine`
      + ` · ob steni ${pkN(model.slope.highCm)} cm, na robu ${pkN(model.slope.lowCm)} cm`, 9.2, '600', 'start', PK_ACC));
  }
  y += 22;
  e.push(pkT(cols.price, y, 'Skupaj ocena', 10.6, '700', 'end'));
  e.push(pkT(cols.sum, y, money(model.total), 12, '700', 'end', PK_ACC));

  // razrez
  const cutY = y + 34;
  e.push(pkT(34, cutY, 'RAZREZ IZ PALIC', 10.5, '700', 'start', PK_MUT));
  e.push(pkT(W - 34, cutY, `${model.barsCount} palic · ${model.piecesCount} kosov · odpad ${model.wastePct.toFixed(1).replace('.', ',')} % · ${Math.round(model.kg)} kg`, 9, '600', 'end', PK_MUT));
  e.push(`<line x1="34" y1="${cutY + 8}" x2="${W - 34}" y2="${cutY + 8}" stroke="${PK_INK}"/>`);
  let cy = cutY + 28;
  Object.keys(model.bars).forEach((k) => {
    const b = model.bars[k];
    const prof = b.profile;
    if (cy > H - 120) return;
    if (b.minor) {
      e.push(pkT(34, cy, `${prof.code} · ${prof.name}`, 9, '400', 'start', PK_MUT));
      e.push(pkT(560, cy, `${b.totalPieces} kos`, 9, '600', 'end'));
      cy += 17;
      return;
    }
    e.push(pkT(34, cy, `${prof.code} · ${prof.name}`, 9.4, '700', 'start', PK_ACC));
    e.push(pkT(560, cy, `${b.barsCount} palic × ${b.stock / 10} cm`, 9, '600', 'end'));
    e.push(pkT(700, cy, `${b.totalPieces} kos`, 9, '400', 'end', PK_MUT));
    e.push(pkT(840, cy, `odpad ${Math.round(b.wastePct)} %`, 9, '400', 'end', b.wastePct > 25 ? '#b91c1c' : PK_MUT));
    e.push(pkT(W - 34, cy, `${Math.round(b.kg)} kg`, 9, '400', 'end', PK_MUT));
    cy += 15;
    const cuts = b.pieces.slice(0, 8).map((p) => `${p.len}×${p.qty}`).join(' · ');
    e.push(pkT(46, cy, cuts.slice(0, 120), 8.2, '400', 'start', '#8a827b'));
    cy += 18;
  });

  if (opt.link && typeof qrSvg === 'function') {
    const q = qrSvg(opt.link, 62, 1);
    e.push(`<g transform="translate(${W - 100},${H - 116})">${q.el}</g>`);
    e.push(pkT(W - 69, H - 44, 'trenutna revizija', 6.6, '600', 'middle', PK_MUT));
  }
  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Kosovnica in razrez">${e.join('')}</svg>`;
}

// ── 3. montažna shema ───────────────────────────────────────────────────────
function pkMountSvg(d, model, opt = {}) {
  const W = 1120, H = 792;
  // v3.68: oblika števil za pas nagiba (nf je lokalna v pkBomSvg)
  const nf = (v, dd = 2) => (Math.round((Number(v) || 0) * 10 ** dd) / 10 ** dd).toFixed(dd).replace('.', ',');
  const e = [];
  e.push(`<rect width="${W}" height="${H}" fill="#fff"/>`);
  e.push(`<rect x="16" y="16" width="${W - 32}" height="${H - 32}" fill="none" stroke="${PK_LINE}" stroke-width="1.5"/>`);
  e.push(pkT(34, 52, 'MONTAŽNA SHEMA', 17, '700'));
  e.push(pkT(34, 70, `${d.title || 'načrt'} · R${Number(d.rev) || 1}`, 11, '400', 'start', PK_MUT));
  e.push(pkT(34, 84, pkStateLine(d, model), 9, '700', 'start', pkStateColor(d, model)));
  e.push(pkT(W - 34, 44, 'ROKSAL d.o.o. · WPC WOODCORE', 12, '700', 'end', PK_ACC));
  e.push(`<line x1="16" y1="84" x2="${W - 16}" y2="84" stroke="${PK_LINE}"/>`);

  // v3.68.1: terasa in napušč nista ograja — prej je shema zanju pisala
  // »undefined st.«, »NaN cm« in »0,00 m« (segsi so ograjni). Zdaj ima ta
  // stran svojo risbo in svojo tabelo, s številkami iz istega modela.
  if (model.kind === 'deck') {
    const bx = 44, by = 130, bw = W - 88, bh = 128;
    e.push(pkT(bx, 116, 'Razpored nosilcev po tlorisu (pogled od zgoraj)', 10, '700', 'start', PK_MUT));
    e.push(`<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="#fcfaf7" stroke="${PK_LINE}"/>`);
    const nJ = Math.max(2, Math.min(40, Number(model.joistCount) || 2));
    for (let k = 0; k < nJ; k++) {
      const px = bx + (bw / (nJ - 1)) * k;
      e.push(`<line x1="${px.toFixed(1)}" y1="${by + 6}" x2="${px.toFixed(1)}" y2="${by + bh - 6}" stroke="${k === 0 || k === nJ - 1 ? PK_ACC : '#b8a48c'}" stroke-width="${k === 0 || k === nJ - 1 ? 2 : 1}"/>`);
    }
    const spacingCm = Math.round((Number(model.Wmm) || 0) / Math.max(1, nJ - 1) / 10);
    e.push(pkT(bx + bw / 2, by - 10, `A · ${(Number(model.L) / 100).toFixed(2).replace('.', ',')} m × ${(Number(model.D) / 100).toFixed(2).replace('.', ',')} m`
      + ` · ${nJ} nosilcev na ${spacingCm} cm`, 9.4, '600', 'middle', PK_ACC));
    e.push(pkT(bx + bw / 2, by + bh + 18, `${model.rows} vrst desk · ${pkN(model.areaM2)} m²`
      + (model.joistPlan && model.joistPlan.clipped ? ` (očrtano ${pkN(model.areaRectM2)} m²)` : '')
      + ` · nosilci ${pkN(model.joistM)} m · deske ${pkN(model.boardM)} m`, 8.8, '400', 'middle', PK_MUT));

    // tabela: iste postavke kot v količinah
    let ty = by + bh + 54;
    const rowsD = [
      ['Površina', `${pkN(model.areaM2)} m²`, 'Vrst desk', String(model.rows)],
      ['Nosilci', `${pkN(model.joistM)} m (${nJ} vrst, razmik ${spacingCm} cm)`, 'Deske', `${pkN(model.boardM)} m`],
      ...(model.hangers && model.hangers.qty
        ? [['Obešala', `${pkN(model.hangers.qty)} kos (na ≤ 100 cm nosilca)`, 'Na nosilec', `${pkN(model.hangers.perJoist)}`]]
        : []),
      ...((model.slope && Number(model.slope.pct) > 0)
        ? [['Nagib', `${pkN(model.slope.pct)} % · padec ${pkN(model.slope.dropCm)} cm na ${Math.round(model.slope.depthCm)} cm`,
          'Višini', `${pkN(model.slope.highCm)} / ${pkN(model.slope.lowCm)} cm`]]
        : []),
    ];
    rowsD.forEach(([l1, v1, l2, v2], idx) => {
      const yy = ty + idx * 22;
      e.push(pkT(bx, yy, l1, 9, '400', 'start', PK_MUT));
      e.push(pkT(bx + 90, yy, v1, 9.4, '600', 'start'));
      e.push(pkT(bx + 560, yy, l2, 9, '400', 'start', PK_MUT));
      e.push(pkT(bx + 650, yy, v2, 9.4, '600', 'start'));
    });
    ty += rowsD.length * 22 + 16;

    // pas s padecem (če je napušč nagnjen)
    if (model.slope && Number(model.slope.pct) > 0) {
      const sw = W - 88; const sh = 70; const sy = ty;
      const x0 = bx + 14; const x1 = bx + sw - 14;
      const dropPx = 26; const yTop = sy + 12;
      e.push(`<rect x="${bx}" y="${sy}" width="${sw}" height="${sh}" fill="#fdf6ec" stroke="#e7c79a"/>`);
      e.push(`<line x1="${x0}" y1="${yTop}" x2="${x1}" y2="${yTop + dropPx}" stroke="#b45309" stroke-width="3"/>`);
      e.push(`<line x1="${x0}" y1="${yTop}" x2="${x1}" y2="${yTop}" stroke="#b8b1a8" stroke-width="1" stroke-dasharray="4 3"/>`);
      e.push(`<line x1="${x1}" y1="${yTop}" x2="${x1}" y2="${yTop + dropPx}" stroke="#b45309" stroke-width="1"/>`);
      e.push(pkT(x0, yTop - 6, `ob steni ${pkN(model.slope.highCm)} cm`, 8.6, '600', 'start', PK_ACC));
      e.push(pkT(x1, yTop + dropPx + 12, `na prostem robu ${pkN(model.slope.lowCm)} cm`, 8.6, '600', 'end', PK_ACC));
      e.push(pkT((x0 + x1) / 2, sy + sh - 8, `nagib ${pkN(model.slope.pct)} % · padec ${pkN(model.slope.dropCm)} cm na ${Math.round(model.slope.depthCm)} cm (poudarjeno)`, 8.8, '700', 'middle', PK_ACC));
      ty = sy + sh + 16;
    }

    const notesD = [
      `Deske ${model.bw} mm, reža ${pkN(model.gap)} mm — smer desk po načrtu (polaganje vzporedno z daljšo stranico, če ni drugače označeno).`,
      model.joistPlan && model.joistPlan.clipped
        ? `Nosilci so krojení po tlorisu (L/U): ${pkN(model.joistM)} m namesto ${pkN(model.joistPlan.rectM)} m po očrtanem pravokotniku.`
        : 'Nosilci so prečni na deske in segajo po celotni globini; pritrditev na podkonstrukcijo po načrtu.',
      ...((model.hangers && model.hangers.qty)
        ? [`Obešala: ${pkN(model.hangers.qty)} kos po ${pkN(model.hangers.perJoist)} na nosilec; višino obešal nastavite po padcu.`]
        : []),
      ...((model.slope && Number(model.slope.pct) > 0)
        ? [`Napušč pada stran od hiše: ${pkN(model.slope.pct)} % = ${pkN(model.slope.dropCm)} cm na ${Math.round(model.slope.depthCm)} cm. Najnižja točka je na prostem robu.`]
        : []),
      'Pred polaganjem preverite ravnost podkonstrukcije (odstopanje pod 5 mm na 2 m).',
    ];
    e.push(pkT(bx, ty, 'OPOMBE ZA MONTAŽO', 9.4, '700', 'start', PK_MUT));
    ty += 18;
    notesD.forEach((n, i) => e.push(pkT(bx, ty + i * 15, `· ${n}`, 8.8, '400', 'start', PK_INK)));
    return e.join('');
  }

  const segs = (model.segs && model.segs.length) ? model.segs : [{ label: 'A', L: model.L, n: model.n, posts: model.posts, step: model.step, clearPanel: model.clearPanel }];
  const bx = 44, by = 130, bw = W - 88, bh = 118;
  const total = segs.reduce((a, x) => a + x.L, 0) || 1;
  let cx = bx;
  e.push(pkT(bx, 116, model.kind === 'fence' ? 'Razpored stebrov po odsekih (pogled od spredaj)' : 'Razpored nosilcev', 10, '700', 'start', PK_MUT));
  segs.forEach((sg, i) => {
    const w = Math.max(70, (sg.L / total) * (bw - 8 * (segs.length - 1)));
    e.push(`<rect x="${cx}" y="${by}" width="${w}" height="${bh}" fill="#fcfaf7" stroke="${PK_LINE}"/>`);
    const posts = Math.max(2, Math.min(26, sg.posts));
    for (let k = 0; k < posts; k++) {
      const px = cx + (w / (posts - 1)) * k;
      e.push(`<line x1="${px.toFixed(1)}" y1="${by - 4}" x2="${px.toFixed(1)}" y2="${by + bh + 4}" stroke="${k === 0 || k === posts - 1 ? PK_ACC : '#9c948c'}" stroke-width="${k === 0 || k === posts - 1 ? 2 : 1}"/>`);
    }
    e.push(pkT(cx + w / 2, by - 10, `${sg.label}`, 10, '700', 'middle', PK_ACC));
    e.push(pkT(cx + w / 2, by + bh + 20, `${(sg.L / 100).toFixed(2).replace('.', ',')} m · ${sg.posts} st. · razmik do ${Math.round(sg.step / 10)} cm`, 8.4, '400', 'middle', PK_MUT));
    if (i < segs.length - 1) e.push(`<circle cx="${(cx + w + 4).toFixed(1)}" cy="${by + bh + 34}" r="3.2" fill="${PK_ACC}"/>`);
    cx += w + 8;
  });

  // tabela odsekov
  let ty = by + bh + 66;
  e.push(pkT(bx, ty, 'Odsek', 8.6, '700', 'start', PK_MUT));
  e.push(pkT(bx + 90, ty, 'Dolžina', 8.6, '700', 'end', PK_MUT));
  e.push(pkT(bx + 180, ty, 'Polj', 8.6, '700', 'end', PK_MUT));
  e.push(pkT(bx + 260, ty, 'Stebrov', 8.6, '700', 'end', PK_MUT));
  e.push(pkT(bx + 360, ty, 'Razmik', 8.6, '700', 'end', PK_MUT));
  e.push(pkT(bx + 470, ty, 'Svetla mera polja', 8.6, '700', 'end', PK_MUT));
  e.push(`<line x1="${bx}" y1="${ty + 6}" x2="${W - 44}" y2="${ty + 6}" stroke="${PK_INK}"/>`);
  ty += 24;
  segs.forEach((sg) => {
    e.push(pkT(bx, ty, sg.label, 9.6, '700', 'start', PK_ACC));
    e.push(pkT(bx + 90, ty, `${(sg.L / 100).toFixed(2).replace('.', ',')} m`, 9.2, '600', 'end'));
    e.push(pkT(bx + 180, ty, String(sg.n), 9.2, '400', 'end'));
    e.push(pkT(bx + 260, ty, String(sg.posts), 9.2, '400', 'end'));
    e.push(pkT(bx + 360, ty, `${Math.round(sg.step / 10)} cm`, 9.2, '400', 'end'));
    e.push(pkT(bx + 470, ty, `${sg.clearPanel} mm`, 9.2, '400', 'end'));
    ty += 20;
  });
  e.push(`<line x1="${bx}" y1="${ty - 6}" x2="${W - 44}" y2="${ty - 6}" stroke="${PK_LINE}"/>`);
  ty += 12;
  e.push(pkT(bx, ty, `Skupaj: ${segs.length} odsekov · ${model.posts} stebrov · ${model.n} polj · ${(model.lineM).toFixed(2).replace('.', ',')} m`, 9.6, '700'));
  ty += 22;

  // v3.68: prerez s padecem — shema mora pokazati, za koliko je rob nižje
  if (model.slope && Number(model.slope.pct) > 0) {
    const sx = bx; const sw = W - 88; const sh = 70; const sy = ty + 10;
    const x0 = sx + 14; const x1 = sx + sw - 14;
    const dropPx = 26;                       // poudarjeno (na shemi ni v merilu)
    const yTop = sy + 12;
    e.push(`<rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" fill="#fdf6ec" stroke="#e7c79a"/>`);
    e.push(`<line x1="${x0}" y1="${yTop}" x2="${x1}" y2="${yTop + dropPx}" stroke="#b45309" stroke-width="3"/>`);
    e.push(`<line x1="${x0}" y1="${yTop}" x2="${x1}" y2="${yTop}" stroke="#b8b1a8" stroke-width="1" stroke-dasharray="4 3"/>`);
    e.push(`<line x1="${x1}" y1="${yTop}" x2="${x1}" y2="${yTop + dropPx}" stroke="#b45309" stroke-width="1"/>`);
    e.push(pkT(x0, yTop - 6, `ob steni ${pkN(model.slope.highCm)} cm`, 8.6, '600', 'start', PK_ACC));
    e.push(pkT(x1, yTop + dropPx + 12, `na prostem robu ${pkN(model.slope.lowCm)} cm`, 8.6, '600', 'end', PK_ACC));
    e.push(pkT((x0 + x1) / 2, sy + sh - 8, `nagib ${pkN(model.slope.pct)} % · padec ${pkN(model.slope.dropCm)} cm na ${Math.round(model.slope.depthCm)} cm (poudarjeno)`, 8.8, '700', 'middle', PK_ACC));
    ty = sy + sh + 16;
  }

  const notes = [
    `Stebri ${model.post || 68} mm, pritrjeni na podlago s pritrdilnim kompletom (${(model.bars['pritrdilo'] || {}).totalPieces || 0} kos).`,
    ...((model.slope && Number(model.slope.pct) > 0)
      ? [`Napušč pada stran od hiše: ${pkN(model.slope.pct)} % = ${pkN(model.slope.dropCm)} cm na ${Math.round(model.slope.depthCm)} cm. Obešala nastavite po padcu, najnižja točka je na prostem robu.`]
      : []),
    'Vogal med odsekoma je en skupni steber — ne podvajajte ga pri razporedu.',
    model.vertical ? 'Deske pokončno, reža med deskami po načrtu.' : 'Deske vodoravno, reža med deskami po načrtu.',
    'Višino prve deske od tal preverite z libelo po celotni dolžini; razlika naj bo pod 5 mm.',
    'Po montaži preverite, da so vijaki poravnani z ravnino deske in da so reže čiste.',
  ];
  e.push(`<rect x="${bx}" y="${ty}" width="${W - 88}" height="${26 + notes.length * 17}" fill="#fcfbf9" stroke="${PK_LINE}"/>`);
  e.push(pkT(bx + 12, ty + 18, 'OPOMBE ZA MONTAŽO', 9, '700', 'start', PK_MUT));
  notes.forEach((n, i) => e.push(pkT(bx + 12, ty + 38 + i * 17, '· ' + n, 8.8, '400', 'start', PK_MUT)));

  if (opt.link && typeof qrSvg === 'function') {
    const q = qrSvg(opt.link, 66, 1);
    e.push(`<g transform="translate(${W - 110},${H - 122})">${q.el}</g>`);
    e.push(pkT(W - 77, H - 46, 'trenutna revizija', 6.6, '600', 'middle', PK_MUT));
  }
  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Montažna shema">${e.join('')}</svg>`;
}

// ── sestavljanje paketa ────────────────────────────────────────────────────
async function openTechPack(projectId, opts = {}) {
  const need = ['projects', 'clients', 'measurements', 'drawings', 'field_reports'];
  await Promise.all(need.map((n) => (S.data[n] ? null : loadResource(n).catch(() => {}))));

  const project = projectId ? (S.data.projects || []).find((p) => Number(p.id) === Number(projectId)) : null;
  const client = project ? (S.data.clients || []).find((c) => Number(c.id) === Number(project.client_id)) : null;
  let drawings = (S.data.drawings || []).filter((d) => !projectId || Number(d.project_id) === Number(projectId));
  if (opts.drawing) drawings = [opts.drawing, ...drawings.filter((d) => d.id !== opts.drawing.id)];
  drawings = drawings.slice(0, 3);
  const measurements = (S.data.measurements || [])
    .filter((m) => !projectId || Number(m.project_id) === Number(projectId))
    .slice(0, 2);

  if (!drawings.length && !measurements.length) {
    toast('Za ta objekt še ni izmere ali načrta — paket bi bil prazen.', 'err');
    return;
  }

  // javne povezave (QR) za načrte
  const links = {};
  for (const d of drawings) {
    try { const sh = await api(`/drawings/${d.id}/share`, { method: 'POST', body: {} }); links[d.id] = sh.url; } catch (e) { links[d.id] = ''; }
  }

  // v3.40: povzetek pripravljenosti za naslovnico
  let readyLine = '—';
  try {
    const states = drawings.map((d) => (typeof wsPaperState === 'function' ? wsPaperState(d, wsCompute(d)).kind : 'draft'));
    const ok = states.filter((k) => k === 'ok' || k === 'skip').length;
    readyLine = states.length ? `${ok} od ${states.length} načrtov potrjenih za izdelavo` : 'brez načrtov';
  } catch (e) { readyLine = 'ni mogoče preveriti'; }

  const pages = [];
  const index = [];
  let n = 0;
  const push = (label, svg, orient) => { pages.push({ label, svg, orient: orient || 'land' }); };

  // naslovnica je vedno prva — indeks se dopolni za njo
  const coverPlaceholder = pages.length;
  pages.push({ label: 'Naslovnica in indeks', svg: '', orient: 'land' });
  index.push({ label: '1. Naslovnica in indeks', pages: '1' });
  n = 1;

  measurements.forEach((mm) => {
    try {
      // v3.58: vrstica iz baze -> stanje urejevalnika (prej je paket risal s
      // privzeto višino 100 cm in brez popravka stare osnove)
      const svg = buildSheetSvg(measureContext(mm).st);
      push(`Izmera: ${mm.title}`, svg, 'land');
      n += 1;
      index.push({ label: `${n}. Izmera — ${mm.title}`, pages: String(n) });
    } catch (e) { /* izmera brez orisa ne gre na papir */ }
  });

  drawings.forEach((d) => {
    const model = wsCompute(d);
    try {
      push(`Načrt: ${d.title}`, buildWorkshopSvg(d, model, { link: links[d.id] }), 'land');
      n += 1;
      index.push({ label: `${n}. Delavniška risba — ${d.title} (R${Number(d.rev) || 1})`, pages: String(n) });
    } catch (e) { /* preskoči */ }
    try {
      push(`Kosovnica: ${d.title}`, pkBomSvg(d, model, { link: links[d.id] }), 'land');
      n += 1;
      index.push({ label: `${n}. Kosovnica in razrez`, pages: String(n) });
    } catch (e) { /* preskoči */ }
    try {
      push(`Shema: ${d.title}`, pkMountSvg(d, model, { link: links[d.id] }), 'land');
      n += 1;
      index.push({ label: `${n}. Montažna shema`, pages: String(n) });
    } catch (e) { /* preskoči */ }
  });

  // garancijski list — le če je za ta objekt res izdan
  if (typeof garSheetA === 'function' && project) {
    try {
      const prevId = (typeof GAR !== 'undefined') ? GAR.projectId : null;
      if (typeof garLoad === 'function') garLoad();
      if (typeof GAR !== 'undefined' && Number(GAR.projectId) === Number(project.id)) {
        const gctx = garContext();
        if (gctx.project) {
          push('Garancijski list', garSheetA(gctx), 'port');
          n += 1;
          index.push({ label: `${n}. Garancijski list`, pages: String(n) });
          if (garSheetB) { push('Garancijski pogoji', garSheetB(gctx), 'port'); n += 1; }
        }
      } else if (typeof GAR !== 'undefined') { GAR.projectId = prevId; }
    } catch (e) { /* brez garancije paket še vedno velja */ }
  }

  const rev = drawings.length ? Math.max(...drawings.map((d) => Number(d.rev) || 1)) : 0;
  const cover = pkCoverSvg({
    project, client,
    rev,
    date: (typeof todayStamp === 'function') ? todayStamp() : new Date().toISOString().slice(0, 10),
    by: (S.user && S.user.name) || 'Roksal',
    readyLine,
    index,
    link: drawings.length ? links[drawings[0].id] : '',
  });
  pages[coverPlaceholder].svg = cover;

  // ── predogled + tiskanje
  const footOf = (p, i) => `Roksal · ${project ? (project.title || '') : 'brez naročila'}`
    + `${project && project.address ? ' · ' + project.address : ''}`
    + `${rev ? ' · R' + rev : ''} · ${(typeof todayStamp === 'function') ? todayStamp() : ''}`
    + ` · stran ${i + 1}/${pages.length}`;

  const m = openModal({
    title: 'Tehnični paket objekta',
    subtitle: `${project ? (project.title || 'objekt') : 'brez naročila'} · ${pages.length} strani · ${measurements.length} izmer · ${drawings.length} načrtov`,
    size: 'wide',
    body: `<div class="pk-prev">${pages.map((p, i) => `
        <div class="pk-page ${p.orient === 'port' ? 'is-port' : ''}">
          <div class="pk-label">${esc(p.label)}</div>
          <div class="pk-svg">${p.svg}</div>
          <div class="pk-foot">${esc(footOf(p, i))}</div>
        </div>`).join('')}</div>`,
    footer: `<button class="btn btn-ghost" data-close>Zapri</button>
             <button class="btn btn-ghost" id="pk-svg">${icon('file', 15)} Prenesi (SVG po straneh)</button>
             <button class="btn btn-primary" id="pk-print">${icon('file', 15)} Natisni paket / PDF</button>`,
  });

  m.querySelector('#pk-print').addEventListener('click', () => pkPrint(pages, footOf, project));
  m.querySelector('#pk-svg').addEventListener('click', () => pkDownload(pages, project));
}

// ── tiskanje: vsaka stranica s svojo lego in nogo ───────────────────────────
function pkPrint(pages, footOf, project) {
  const w = window.open('', '_blank');
  if (!w) return toast('Brskalnik je preprečil odpiranje okna — dovolite pojavna okna.', 'err');
  const doc = w.document;
  doc.title = 'Tehnični paket' + (project ? ` — ${project.title || ''}` : '');
  doc.documentElement.lang = 'sl';
  const st = doc.createElement('style');
  st.textContent = '@page land{size:A4 landscape;margin:5mm}@page port{size:A4 portrait;margin:5mm}'
    + 'body{margin:0;font-family:Inter,system-ui,sans-serif;background:#fff}'
    + '.pg{break-after:page;page-break-after:always}'
    + '.pg.land{page:land}.pg.port{page:port}'
    + '.pg:last-child{break-after:auto;page-break-after:auto}'
    + '.pg svg{width:100%;height:auto;display:block}'
    + '.pg .foot{margin-top:2mm;font-size:7pt;color:#57534e;border-top:.3pt solid #d6d2cc;padding-top:1mm}';
  doc.head.appendChild(st);
  pages.forEach((p, i) => {
    const pg = doc.createElement('div');
    pg.className = 'pg ' + (p.orient === 'port' ? 'port' : 'land');
    const holder = doc.createElement('div');
    holder.innerHTML = p.svg;
    const foot = doc.createElement('div');
    foot.className = 'foot';
    foot.textContent = footOf(p, i);
    pg.appendChild(holder);
    pg.appendChild(foot);
    doc.body.appendChild(pg);
  });
  w.focus();
  setTimeout(() => { try { w.print(); } catch (e) {} }, 450);
}

function pkDownload(pages, project) {
  try {
    const name = 'tehnicni-paket-' + ((project && project.title) || 'objekt')
      .toLowerCase().replace(/[^\w\-čšžČŠŽ ]+/g, '').trim().replace(/\s+/g, '-');
    pages.forEach((p, i) => {
      const blob = new Blob([p.svg], { type: 'image/svg+xml' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${name}-${String(i + 1).padStart(2, '0')}.svg`;
      document.body.appendChild(a); a.click(); a.remove();
    });
    toast(`${pages.length} strani prenesenih kot SVG.`);
  } catch (e) {
    toast('Prenos ni mogoč v tem predogledu — uporabite »Natisni paket«.', 'err');
  }
}
