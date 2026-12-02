/* ─── Roksal · Terenski paket in evidenca montaže ───────────────────────────
   Terenski paket: A4, ki ga prodajna pisarna natisne za posamezno montažo —
   meritveni list, pakirna lista, checklista, primopredajni zapisnik + QR.
   Evidenca montaže: kljukice, fotografije pred/po, podpis kupca; ob zaključku
   se termin označi kot opravljen, naročilo zaključi in pripravi račun.        */

// ── v3.18: kontrolne točke z mejami ─────────────────────────────────────────
// Meje so prepisane iz navodil proizvajalca (roksal.com) — enake kot v kalkulatorju
// Montaža. Vsaka točka ima vrednost, mejo in enoto; vrednost izven meje je napaka,
// ki blokira korak 7 (Montaža) v tehničnem paketu.
const FP_LIMITS = {
  romb67:   { label: 'ROMB-67',   maxPost: 145, gapMin: 5, gapMax: 30, drill: '3,2 mm skozi alu → luknja 4,2–4,5 mm' },
  polna128: { label: 'POLNA-128', maxPost: 110, gapMin: 5, gapMax: 30, drill: '5,0×50 vidno, sveder 6,0 mm' },
  deska150: { label: 'DESKA-150', maxPost: 133, gapMin: 5, gapMax: 30, drill: '5,0×50 vidno, sveder 6,0 mm' },
  terasa:   { label: 'Terasa',    maxPost: 40,  gapMin: 5, gapMax: 6,  drill: 'spona + inox 3,9×32' },
};

// profil iz risbe projekta (sistem) in izbire v Montaži — brez ugibanja na terenu
function fpProfileFor(ctx) {
  // v3.61: če je izmera za to naročilo terasa ali napušč, veljajo meje za teraso
  // (razmik nosilcev največ 40 cm). Prej je checklist gledal le risbo projekta in
  // je pri terasi zahteval »razmik stebrov največ 145 cm (ROMB-67)«.
  const mk = (typeof S !== 'undefined' && S.data && S.data.measurements)
    ? S.data.measurements.filter((m) => Number(m.project_id) === Number(ctx.projectId)).sort((a, b) => b.id - a.id)[0]
    : null;
  if (mk && (mk.kind === 'terasa' || mk.kind === 'napusc')) {
    return { key: 'terasa', ...FP_LIMITS.terasa, system: mk.kind };
  }
  const drawings = (typeof S !== 'undefined' && S.data && S.data.drawings) ? S.data.drawings : [];
  const dr = drawings
    .filter((x) => Number(x.project_id) === Number(ctx.projectId))
    .sort((a, b) => Number(b.id) - Number(a.id))[0];
  const sys = dr?.system || 'ograja';
  if (sys === 'terasa' || sys === 'napusc') return { key: 'terasa', ...FP_LIMITS.terasa, system: sys };
  const pk = (typeof MZ !== 'undefined' && MZ.rProfile) || 'romb67';
  return { key: pk, ...(FP_LIMITS[pk] || FP_LIMITS.romb67), system: sys || 'ograja' };
}

// 12 točk: 8 kljukic + 4 meritve z mejami
function fpChecks(ctx) {
  const p = fpProfileFor(ctx || {});
  const isDeck = p.key === 'terasa';
  return [
    { key: 'substrate', label: 'Podlaga pripravljena in ravna', short: 'Podlaga ravna', type: 'bool' },
    { key: 'frame',     label: 'Podkonstrukcija po risbi',       short: 'Podkonstrukcija', type: 'bool' },
    { key: 'spacing',   label: isDeck ? 'Razmik nosilcev' : 'Razmik stebrov', short: isDeck ? 'Razmik nosilcev' : 'Razmik stebrov',
      type: 'num', unit: 'cm', min: 1, max: p.maxPost, hint: `največ ${p.maxPost} cm (${p.label})` },
    { key: 'gap',       label: 'Reža med deskami', short: 'Reža med deskami',
      type: 'num', unit: 'mm', min: p.gapMin, max: p.gapMax, hint: `${p.gapMin}–${p.gapMax} mm` },
    { key: 'ground',    label: 'Odmik od tal / zidu', short: 'Odmik od tal',
      type: 'num', unit: 'mm', min: 30, max: 999, hint: 'najmanj 30 mm' },
    { key: 'edge',      label: 'Vijak od roba deske', short: 'Vijak od roba',
      type: 'num', unit: 'mm', min: 20, max: 150, hint: 'največ 150 mm od roba' },
    { key: 'temp',      label: 'Temperatura ob montaži', short: 'Temperatura',
      type: 'num', unit: '°C', min: -20, max: 40, hint: 'za rezervo pri raztezku' },
    { key: 'fasten',    label: 'Vijačenje in luknje po predpisu', short: 'Luknje/vijaki', type: 'bool', hint: p.drill },
    { key: 'direction', label: 'Smer desk po risbi', short: 'Smer desk', type: 'bool' },
    { key: 'edges',     label: 'Zaključne letve in profili', short: 'Zaključne letve', type: 'bool' },
    { key: 'safety',    label: 'Varnost: konstrukcija trdna', short: 'Konstrukcija trdna', type: 'bool' },
    { key: 'clean',     label: 'Čiščenje in predaja kupcu', short: 'Čiščenje / predaja', type: 'bool' },
  ];
}

// preverjanje zapisa: manjkajoče meritve in vrednosti izven mej
function fpChecklistIssues(report) {
  const out = [];
  (report?.checklist || []).forEach((c) => {
    if (c.type === 'num') {
      const v = Number(c.value);
      const has = c.value !== '' && c.value != null && Number.isFinite(v);
      if (!has) { out.push({ key: c.key, label: c.label, kind: 'missing', text: `${c.label}: meritev manjka` }); return; }
      if ((c.min != null && v < c.min) || (c.max != null && v > c.max)) {
        out.push({ key: c.key, label: c.label, kind: 'range', text: `${c.label}: ${v} ${c.unit || ''} (dovoljeno ${c.min}–${c.max} ${c.unit || ''})` });
      }
      return;
    }
    if (!c.done) out.push({ key: c.key, label: c.label, kind: 'missing', text: `${c.label}: ni potrjeno` });
  });
  return out;
}

// rezerva za raztezek pri izmerjeni temperaturi (uporabi tabelo iz Montaže, če je na voljo)
function fpReserve(report, boardM) {
  const t = (report?.checklist || []).find((c) => c.key === 'temp');
  if (!t || t.value === '' || t.value == null) return null;
  if (typeof mzReserve !== 'function') return null;
  try { return mzReserve(Number(t.value), Number(boardM) || 4); } catch (e) { return null; }
}

// stare oznake (do v3.17) — berejo se naprej, da stari zapisi ne izgubijo kljukic
const FIELD_CHECKS = [
  'Podlaga pripravljena in ravna',
  'Podkonstrukcija po risbi',
  'Razmik nosilcev / stebrov po risbi',
  'Distančniki in pritrditev',
  'Smer desk po risbi',
  'Zaključne letve in profili',
  'Spoji poravnani, brez špranj',
  'Vijačenje in pritrditev po predpisu',
  'Varnost: konstrukcija trdna',
  'Čiščenje in predaja kupcu',
];

const fieldPackF = 'font-family="Inter, system-ui, sans-serif"';
const FP_INK = '#1c1917', FP_MUT = '#57534e', FP_LINE = '#d6d2cc', FP_ACC = '#b45309';

function fpText(x, y, text, size = 10, weight = '400', anchor = 'start', fill = FP_INK, extra = '') {
  return `<text x="${x}" y="${y}" ${fieldPackF} font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}" ${extra}>${esc(String(text))}</text>`;
}
// v3.61: groba širina besedila (brez merjenja v DOM-u, da deluje tudi v testih)
function fpTextWidth(text, size = 8, weight = '400') {
  const k = weight === '700' ? 1.06 : 1;
  let w = 0;
  for (const ch of String(text)) {
    // faktorji so kalibrirani na DejaVu/Inter (fallback v brskalniku), da se
    // besedilo v pakirni listi ne zaleplja v količino
    if (ch === ' ') w += 0.31 * size;
    else if (/[A-ZČŠŽ0-9×]/.test(ch)) w += 0.70 * size * k;
    else w += 0.575 * size * k;
  }
  return w;
}

function fpClip(text, maxW, size = 8, weight = '400') {
  const t = String(text);
  if (fpTextWidth(t, size, weight) <= maxW) return t;
  let out = '';
  for (const ch of t) {
    if (fpTextWidth(out + ch + '…', size, weight) > maxW) break;
    out += ch;
  }
  return out.trimEnd() + '…';
}

const fpRect = (x, y, w, h, fill = 'none', stroke = FP_LINE, rx = 0, sw = 1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
const fpLine = (x1, y1, x2, y2, stroke = FP_LINE, sw = 1, dash = '') =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;

// ── QR koda kot SVG (brez zunanjih knjižnic v ozadju — qrcode-generator) ────
function qrSvg(text, size = 78, quiet = 2) {
  try {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    const n = q.getModuleCount();
    const cell = size / (n + quiet * 2);
    let el = `<g>`;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (q.isDark(r, c)) {
          el += `<rect x="${(c + quiet) * cell}" y="${(r + quiet) * cell}" width="${cell}" height="${cell}" fill="#111"/>`;
        }
      }
    }
    return { el: el + `</g>`, size };
  } catch (e) {
    return { el: fpRect(0, 0, size, size, '#f4f1ec', FP_LINE) + fpText(size / 2, size / 2, 'QR', 9, '600', 'middle', FP_MUT), size };
  }
}

// ── pomožno: podatki za eno montažo ─────────────────────────────────────────
async function loadFieldData() {
  const need = ['projects', 'clients', 'measurements', 'schedule', 'field_reports', 'quotes', 'invoices'];
  await Promise.all(need.map((n) => (S.data[n] ? null : loadResource(n).catch(() => {}))));
}

function fieldContext(projectId, scheduleId) {
  const project = (S.data.projects || []).find((p) => p.id === Number(projectId)) || null;
  const pid = project ? project.id : (S.data.schedule || []).find((s) => s.id === Number(scheduleId))?.project_id;
  let schedule = (S.data.schedule || []).find((s) => s.id === Number(scheduleId)) || null;
  if (!schedule && pid) {
    const today = new Date().toISOString().slice(0, 10);
    const items = (S.data.schedule || []).filter((s) => Number(s.project_id) === Number(pid));
    const pick = (list) => list.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0];
    schedule = pick(items.filter((s) => s.type !== 'ogled' && s.date >= today))
      || pick(items.filter((s) => s.type !== 'ogled'))
      || pick(items)
      || null;
  }
  const client = (S.data.clients || []).find((c) => c.id === Number(project?.client_id)) || null;
  const measures = (S.data.measurements || []).filter((m) => Number(m.project_id) === Number(pid));
  const measurement = measures.sort((a, b) => b.id - a.id)[0] || null;
  const report = (S.data.field_reports || []).find((r) => Number(r.schedule_id) === Number(scheduleId)) || null;
  const quote = (S.data.quotes || [])
    .filter((q) => Number(q.project_id) === Number(pid))
    .sort((a, b) => (a.status === 'sprejeto' ? -1 : 1) - (b.status === 'sprejeto' ? -1 : 1) || b.id - a.id)[0] || null;
  const invoice = report?.invoice_id
    ? (S.data.invoices || []).find((i) => i.id === Number(report.invoice_id))
    : null;
  return { project, schedule, client, measurement, report, quote, invoice, projectId: pid };
}

function nextMnNumber() {
  const nums = (S.data.field_reports || [])
    .map((r) => String(r.number || '').match(/(\d+)$/))
    .filter(Boolean).map((m) => Number(m[1]));
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  return `MN-${new Date().getFullYear()}-${String(next).padStart(3, '0')}`;
}

// ── v3.61: terasa / napušč — površina in razpored nosilcev ─────────────────
// Monter mora na listu videti isto, kar piše v pakirni listi: koliko vrst
// nosilcev, s kakšnim razmikom in koliko metrov (pri lomljenem orisu »po površini«).
// Prej je bil list pri terasi prazen pravokotnik z m², brez razporeda nosilcev.
function fpDeckInfo(st, geo) {
  if (!st || !geo) return null;
  const isDeck = st.kind === 'terasa';
  const isSoffit = st.kind === 'napusc';
  if (!isDeck && !isSoffit) return null;
  const area = Number(geo.areaM2) || 0;
  if (!(area > 0)) return null;
  let rows = null;
  try { rows = typeof sheetQuantities === 'function' ? sheetQuantities(st, geo) : null; } catch (e) { rows = null; }
  const joistRow = (rows || []).find((r) => /Nosilci/.test(r.desc)) || null;
  const spacing = Math.max(20, Number(st.spacing) || 40);
  let count = null;
  try {
    const m = typeof measureModel === 'function' ? measureModel(st, geo) : null;
    if (m && m.joistCount) count = m.joistCount;
  } catch (e) { /* model ni na voljo — uporabi izračun spodaj */ }
  if (!count && isDeck) count = Math.floor((Number(geo.widthCmBbox) || 0) / spacing) + 1;
  // v3.65: obešala pri napušču — monter mora vedeti, koliko jih vzeti s sabo
  let hangers = 0;
  let slope = null;
  try {
    const mm = typeof measureModel === 'function' ? measureModel(st, geo) : null;
    hangers = (mm && mm.hangers && mm.hangers.qty) || 0;
    // v3.66: nagib napušča — padec gre na list (monter nastavi višino obešal)
    slope = (mm && mm.slope && mm.slope.pct > 0) ? mm.slope : null;
  } catch (e) { hangers = 0; slope = null; }
  return {
    kind: st.kind,
    label: isDeck ? 'Terasa' : 'Napušč',
    area,
    spacing,
    count,
    hangers,
    slope,
    // v3.62: nosilci po tlorisu (L/U) — besedilo v količinah je »… po tlorisu«
    perArea: !!(joistRow && /po tlorisu|po površini/.test(joistRow.desc)),
    joistM: joistRow ? Number(joistRow.qty) || 0 : 0,
    joistUnit: joistRow ? joistRow.unit : '',
  };
}

// ── v3.61: besedilo za eno vrstico (meritveni list in pakirna lista) ────────
function fpDeckText(d) {
  if (!d) return '';
  if (d.count) {
    return `${d.label} ${num(d.area)} m² · ${d.count} vrst nosilcev · razmik ${num(d.spacing)} cm`
      + (d.perArea ? ` · ${num(d.joistM)} m po tlorisu` : '')
      + (d.hangers ? ` · ${d.hangers} obešal` : '')
      + (d.slope ? ` · nagib ${num(d.slope.pct)} % (padec ${num(d.slope.dropCm)} cm)` : '');
  }
  return `${d.label} ${num(d.area)} m² · nosilci in obešala ${num(d.joistM)} ${d.joistUnit || 'm²'}`
    + (d.hangers ? ` · ${d.hangers} obešal` : '')
    + (d.slope ? ` · nagib ${num(d.slope.pct)} % (padec ${num(d.slope.dropCm)} cm)` : '');
}

// ── v3.61: tloris terase / napušča za terenski paket ────────────────────────
// Manjši in čistejši od planGroup: oris + nosilci prečno + mere + površina v
// težišču. Prej je list za L-oris dobil dve »400 cm« in oznako površine čez
// koto, zato monter ni mogel prebrati razporeda nosilcev.
function fpDeckPlan(st, geo, deck, x, y, w, h) {
  if (!st || !geo || !geo.cm || geo.cm.length < 3) return '';
  const cm = geo.cm;
  const bw = Math.max(1, geo.maxX - geo.minX);
  const bh = Math.max(1, geo.maxY - geo.minY);
  const k = Math.min((w - 46) / bw, (h - 46) / bh);
  const ox = x + (w - bw * k) / 2 - geo.minX * k;
  const oy = y + (h - bh * k) / 2 - geo.minY * k;
  const P = (p) => [ox + p.x * k, oy + p.y * k];
  const pts = cm.map(P).map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
  const cid = 'dp' + Math.random().toString(36).slice(2, 8);
  let el = `<defs><clipPath id="${cid}"><polygon points="${pts}"/></clipPath></defs>`;
  el += `<polygon points="${pts}" fill="#fdfaf5" stroke="${FP_INK}" stroke-width="1.5"/>`;

  // nosilci: prečno na smer desk (enako kot v planGroup in količinah)
  const sCm = Math.max(20, Number(st.spacing) || 40);
  const boardsAlongX = st.boardDir !== 'pokoncno';
  el += `<g clip-path="url(#${cid})" stroke="#8a6a45" stroke-width="1.4" opacity=".85">`;
  if (boardsAlongX) {
    for (let xx = geo.minX + sCm; xx < geo.maxX; xx += sCm) {
      const [x1, y1] = P({ x: xx, y: geo.minY - 6 });
      const [x2, y2] = P({ x: xx, y: geo.maxY + 6 });
      el += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
    }
  } else {
    for (let yy = geo.minY + sCm; yy < geo.maxY; yy += sCm) {
      const [x1, y1] = P({ x: geo.minX - 6, y: yy });
      const [x2, y2] = P({ x: geo.maxX + 6, y: yy });
      el += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
    }
  }
  el += `</g>`;

  // mere: širina spodaj, globina desno (samo očrtana mera, brez podvajanja)
  const [bx1, by1] = P({ x: geo.minX, y: geo.maxY });
  const [bx2] = P({ x: geo.maxX, y: geo.maxY });
  const my = by1 + 18;
  el += fpLine(bx1, my, bx2, my, FP_MUT, 0.9);
  el += fpLine(bx1, my - 4, bx1, my + 4, FP_MUT, 0.9);
  el += fpLine(bx2, my - 4, bx2, my + 4, FP_MUT, 0.9);
  el += fpText((bx1 + bx2) / 2, my - 4, `${num(Math.round(bw))} cm`, 7.6, '600', 'middle', FP_MUT);
  const [rx1, ry1] = P({ x: geo.maxX, y: geo.minY });
  const [, ry2] = P({ x: geo.maxX, y: geo.maxY });
  el += fpLine(rx1 + 18, ry1, rx1 + 18, ry2, FP_MUT, 0.9);
  el += fpLine(rx1 + 14, ry1, rx1 + 22, ry1, FP_MUT, 0.9);
  el += fpLine(rx1 + 14, ry2, rx1 + 22, ry2, FP_MUT, 0.9);
  el += `<text x="${(rx1 + 15).toFixed(1)}" y="${((ry1 + ry2) / 2).toFixed(1)}" ${fieldPackF} font-size="7.6" font-weight="600" text-anchor="middle" fill="${FP_MUT}" transform="rotate(-90 ${(rx1 + 15).toFixed(1)} ${((ry1 + ry2) / 2).toFixed(1)})">${num(Math.round(bh))} cm</text>`;

  // površina v težišču (Shoelace), z belo podlago, da je berljiva čez nosilce
  let a2 = 0, cx = 0, cy = 0;
  for (let i = 0; i < cm.length; i++) {
    const p1 = cm[i], p2 = cm[(i + 1) % cm.length];
    const cr = p1.x * p2.y - p2.x * p1.y;
    a2 += cr; cx += (p1.x + p2.x) * cr; cy += (p1.y + p2.y) * cr;
  }
  const hasC = Math.abs(a2) > 1;
  const cen = hasC ? { x: cx / (3 * a2), y: cy / (3 * a2) } : { x: (geo.minX + geo.maxX) / 2, y: (geo.minY + geo.maxY) / 2 };
  const [ccx, ccy] = P(cen);
  const label = `${num(deck ? deck.area : (Number(geo.areaM2) || 0))} m²`;
  el += `<rect x="${(ccx - 30).toFixed(1)}" y="${(ccy - 11).toFixed(1)}" width="60" height="20" rx="3" fill="#fff" fill-opacity=".9" stroke="#f0d9b8"/>`;
  el += fpText(ccx, ccy + 3.5, label, 10.5, '700', 'middle', FP_ACC);

  // smer nosilcev (zgoraj levo, da se ne prekriva z mero spodaj)
  el += fpText(x + 4, y + 9, `nosilci prečno na deske · razmik ${num(sCm)} cm`, 7, '400', 'start', FP_MUT);
  return el;
}

// ── TERENSKI PAKET (A4 pokončno) ────────────────────────────────────────────
function buildFieldPackSvg(ctx) {
  const W = 794, H = 1123;
  const { project, client, schedule, measurement, report } = ctx;
  const number = report?.number || nextMnNumber();
  const dateStr = fmtDate(schedule?.date || new Date().toISOString());
  let e = '';

  e += `<rect width="${W}" height="${H}" fill="#fff"/>`;
  e += fpRect(16, 16, W - 32, H - 32, 'none', FP_LINE, 0, 1.2);

  // glava
  e += fpText(34, 52, 'ROKSAL', 20, '700');
  e += fpText(34, 68, 'WPC WOODCORE · KRANJ', 7.5, '600', 'start', FP_ACC, 'letter-spacing="1.2"');
  e += fpText(W - 34, 44, 'TERENSKI PAKET', 16, '700', 'end');
  e += fpText(W - 34, 62, `MONTAŽA · ${number}`, 9, '600', 'end', FP_MUT);
  e += fpLine(16, 82, W - 16, 82);

  // podatki
  const y0 = 96;
  e += fpRect(30, y0, 520, 86, '#fcfbf9');
  const info = [
    ['Kupec', client?.name || '—'],
    ['Naslov', project?.address || client?.address || '—'],
    ['Telefon', client?.phone || '—'],
    ['Naročilo', project?.title || '—'],
    ['Ekipa', schedule?.crew || '—'],
    ['Termin', `${dateStr}${schedule?.time ? ' · ' + schedule.time : ''}`],
  ];
  info.forEach(([k, v], i) => {
    const cx = 42 + (i % 2) * 262;
    const cy = y0 + 20 + Math.floor(i / 2) * 24;
    e += fpText(cx, cy, k, 7.5, '600', 'start', FP_MUT);
    e += fpText(cx + 68, cy, String(v).slice(0, 34), 9, '600');
  });

  // QR
  const qx = 568, qy = y0;
  e += fpRect(qx, qy, 196, 86);
  const qr = qrSvg(`ROKSAL|${number}|P${ctx.projectId || 0}|S${schedule?.id || 0}`, 68, 2);
  e += `<g transform="translate(${qx + 9},${qy + 9})">${qr.el}</g>`;
  e += fpText(qx + 86, qy + 34, 'Skeniraj za', 7.5, '600', 'start', FP_MUT);
  e += fpText(qx + 86, qy + 46, 'evidenco montaže', 7.5, '600', 'start', FP_MUT);
  e += fpText(qx + 86, qy + 64, number, 8.5, '700', 'start', FP_ACC);

  // meritveni list
  const my = 200, mx = 30, mw = 520, mh = 250;
  e += fpRect(mx, my, mw, mh);
  e += fpText(mx + 12, my + 18, 'MERITVENI LIST', 8.5, '700', 'start', FP_MUT);
  // v3.57: ista pot kot v seznamu in Delavnici (height_cm in stara osnova)
  const mctx = measurement ? (typeof measureContext === 'function' ? measureContext(measurement) : { st: measurement, geo: measureGeo(measurement) }) : { st: null, geo: null };
  const mst = mctx.st;
  const geo = mctx.geo;
  // v3.61: terasa/napušč — površina in razpored nosilcev sta na listu, ne le v količinah
  const deck = measurement && geo ? fpDeckInfo(mst, geo) : null;
  if (measurement && geo && geo.cm.length >= 3) {
    if (deck) {
      // terasa/napušč: svoj tloris z razporedom nosilcev in površino v težišču
      e += fpDeckPlan(mst, geo, deck, mx + 14, my + 28, mw - 28, mh - 62);
      e += fpText(mx + 12, my + mh - 8, fpDeckText(deck), 7.4, '600', 'start', FP_MUT);
    } else {
      e += planGroup(mst, geo, mx + 14, my + 30, mw - 28, mh - 64, true);
      e += fpText(mx + 12, my + mh - 8, 'Mere iz fotografije — pred montažo preveri nosilce in višino zaključka.', 7.5, '400', 'start', FP_MUT);
    }
  } else if (measurement && geo) {
    // v3.13: pri ograji šteje obseg (lomljena izvedba), ne najdaljša stranica
    const run = (measurement.kind === 'ograja' && typeof fenceRun === 'function') ? fenceRun(mst, geo) : null;
    const lenTxt = run
      ? `${fmtCm(run.L)}${run.sides && run.sides.length > 1 ? ` obsega (${sidesText(run.sides)})` : ''}`
      : `${fmtCm(geo.maxSideCm)} · ${num(geo.areaM2)} m²`;
    e += fpText(mx + mw / 2, my + mh / 2, lenTxt, run ? 11 : 13, '700', 'middle', FP_ACC);
    e += fpText(mx + 12, my + mh - 8, deck ? fpDeckText(deck) : `Izmera »${measurement.title}« — brez orisa, glej prilogo.`, deck ? 7.4 : 7.5, deck ? '600' : '400', 'start', FP_MUT);
  } else {
    e += fpText(mx + mw / 2, my + mh / 2 - 6, 'Za to naročilo še ni izmere.', 10, '600', 'middle', FP_MUT);
    e += fpText(mx + mw / 2, my + mh / 2 + 10, 'Dodaj fotografijo v »Izmere iz fotografije«.', 8, '400', 'middle', '#a8a29a');
  }

  // pakirna lista
  const px = 568, py = 200;
  e += fpRect(px, py, 196, mh);
  e += fpText(px + 12, py + 18, 'PAKIRNA LISTA', 8.5, '700', 'start', FP_MUT);
  // v3.57: količine iz pretvorjenega stanja (height_cm -> height), sicer je
  // pakirna lista za monterja kazala 10,7 m in 11 stebrov namesto 4,25 m in 5
  const rows = measurement && geo ? sheetQuantities(mst, geo).slice(0, 6) : [];
  if (rows.length) {
    rows.forEach((r, i) => {
      const iy = py + 40 + i * 30;
      e += fpRect(px + 10, iy - 9, 10, 10, 'none', FP_INK, 1);
      // v3.61: opis se prej ni ujemal s količino (»WoodCore deska za teraso 150|2|2,96 m²«) —
      // zdaj se odreže glede na dejansko širino stolpca
      const qTxt = `${num(r.qty)} ${r.unit}`;
      // opis: brez oklepaja, brez »WoodCore« in brez podrobnosti za »·« (te so v vrstici
      // z razporedom nosilcev) — tako se ne zaleplja v količino
      let dTxt = r.desc.replace(/\s*\(.*?\)\s*/g, ' ').trim().replace(/^WoodCore\s+/i, '');
      dTxt = dTxt.split(' · ')[0].trim();
      e += fpText(px + 26, iy, fpClip(dTxt, 92, 7.2), 7.2);
      e += fpText(px + 190, iy, qTxt, 8, '700', 'end');
    });
  } else {
    e += fpText(px + 12, py + 44, 'Količine se izračunajo iz izmere.', 8, '400', 'start', '#a8a29a');
  }
  if (deck) {
    // v3.61: monter vidi razpored nosilcev tudi na pakirni listi
    e += fpText(px + 12, py + 208, deck.count
      ? `${deck.count} vrst · razmik ${num(deck.spacing)} cm${deck.perArea ? ' · po tlorisu' : ''}`
      : 'nosilci in obešala po m²', 7.2, '600', 'start', FP_MUT);
  }
  e += fpLine(px + 10, py + 222, px + 186, py + 222);
  e += fpText(px + 12, py + 238, 'Prevzeto / naloženo:', 7.5, '600', 'start', FP_MUT);

  // checklist — v3.18: 3 stolpci × 4 točke, meritve z mejami
  const cy0 = 462, cw = 734, ch = 250;
  const defs = fpChecks({ projectId: ctx.projectId, measurement });
  e += fpRect(30, cy0, cw, ch);
  e += fpText(42, cy0 + 18, 'CHECKLIST MONTAŽE', 8.5, '700', 'start', FP_MUT);
  e += fpText(752, cy0 + 18, 'meritve z mejami · vsaka točka = fotografija', 7.2, '400', 'end', FP_MUT);
  defs.forEach((def, i) => {
    const col = Math.floor(i / 4), row = i % 4;
    const bx = 44 + col * 244, by = cy0 + 44 + row * 48;
    const item = (report?.checklist || []).find((c) => c.key === def.key || c.label === def.label || c.label === FIELD_CHECKS[i]);
    if (item?.done) {
      e += fpRect(bx, by - 10, 12, 12, FP_INK, FP_INK, 2);
      e += `<path d="M${bx + 2.5} ${by - 4} l2.8 3 l4 -4.6" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>`;
    } else {
      e += fpRect(bx, by - 10, 12, 12, 'none', FP_INK, 2);
    }
    e += fpText(bx + 18, by, def.short, 8.4, '600');
    if (def.type === 'num') {
      const v = item && item.value !== '' && item.value != null ? `${item.value} ${def.unit}` : '';
      const bad = v && ((def.min != null && Number(item.value) < def.min) || (def.max != null && Number(item.value) > def.max));
      e += fpRect(bx + 18, by + 5, 96, 15, '#faf7f3', FP_LINE, 2);
      e += fpText(bx + 22, by + 16, v || '____', 8, '600', 'start', bad ? '#b91c1c' : '#a8a29a');
      e += fpText(bx + 120, by + 16, def.hint || '', 6.6, '400', 'start', FP_MUT);
      e += fpText(bx + 120, by + 25, item?.photo ? 'foto ✓' : 'foto', 6.4, '400', 'start', item?.photo ? '#15803d' : '#a8a29a');
    } else {
      e += fpRect(bx + 18, by + 5, 200, 15, '#faf7f3', FP_LINE, 2);
      e += fpText(bx + 22, by + 16, item?.photo ? 'fotografija priložena' : def.hint || 'foto', 6.8, '400', 'start', item?.photo ? '#15803d' : '#a8a29a');
    }
  });

  // primopredajni zapisnik
  const sy = 720;
  e += fpRect(30, sy, cw, 250, '#fcfbf9');
  e += fpText(42, sy + 18, 'PRIMOPREDAJNI ZAPISNIK', 8.5, '700', 'start', FP_MUT);
  const lines = [
    ['Opravljeno delo:', 150, report?.notes || ''],
    ['Ugotovljene pomanjkljivosti:', 200, report?.issues || ''],
    ['Rok odprave:', 110, ''],
    ['Porabljen material / odstopanja:', 215, ''],
  ];
  lines.forEach(([label, off, val], i) => {
    const ly = sy + 42 + i * 20;
    e += fpText(44, ly, label, 8, '600');
    e += fpLine(44 + off, ly, 742, ly, '#a8a29a', 0.8);
    if (val) e += fpText(48 + off, ly - 3, String(val).slice(0, 92), 7.5);
  });
  e += fpText(44, sy + 128, 'S podpisom kupec potrjuje prevzem del, prejem navodil za vzdrževanje in 15-letno garancijo na material.', 7.5, '400', 'start', FP_MUT);

  [['Monter / ekipa', schedule?.crew || ''], ['Kupec / naročnik', report?.signed_by || ''], ['Roksal d.o.o.', 'Rok Sal']]
    .forEach(([role, name], i) => {
      const sx = 44 + i * 242;
      if (i === 1 && report?.signature) {
        e += `<image x="${sx}" y="${sy + 140}" width="180" height="52" preserveAspectRatio="xMidYMid meet" href="${report.signature}"/>`;
      }
      e += fpLine(sx, sy + 192, sx + 200, sy + 192, '#57534e', 0.9);
      e += fpText(sx, sy + 206, role, 7.5, '600', 'start', FP_MUT);
      e += fpText(sx, sy + 220, name ? name.slice(0, 34) : 'ime, datum, podpis', 7, '400', 'start', name ? FP_INK : '#a8a29a');
    });

  // v3.17: pritrdila — kateri vijak gre kam in s katerim svedrom
  e += fpRect(30, 972, 734, 32, '#fffaf2', '#f0d9b8', 2);
  e += fpText(42, 986, 'PRITRDILA', 7.5, '700', 'start', FP_ACC);
  e += fpText(42, 997, '3,9×32 skrit (romb): sveder 3,2 skozi alu → luknja 4,2–4,5 v rombu · 5,0×50 vidno: sveder 6,0, ≥ 150 mm od roba · 4,2×25 ročaj/letve: sveder 5,0, na 50 cm · sponke: 20–22 kos/m², reža 5–6 mm', 6.6, '400', 'start', FP_MUT);
  e += fpLine(16, 1010, W - 16, 1010);
  e += fpText(34, 1030, 'Roksal d.o.o. · Ljubljanska cesta 24, 4000 Kranj · 04 201 55 20 · info@roksal.si', 7, '400', 'start', FP_MUT);
  e += fpText(W - 34, 1030, `list 1/1 · natisnjeno ${fmtDate(new Date().toISOString())}`, 7, '400', 'end', FP_MUT);

  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Terenski paket ${esc(number)}">
    <rect width="${W}" height="${H}" fill="#fff"/>${e}</svg>`;
}

// ── POROČILO O MONTAŽI (A4 pokončno, po zaključku) ──────────────────────────
function buildFieldReportSvg(ctx) {
  const W = 794, H = 1123;
  const { project, client, schedule, report, invoice } = ctx;
  let e = '';
  e += `<rect width="${W}" height="${H}" fill="#fff"/>`;
  e += fpRect(16, 16, W - 32, H - 32, 'none', FP_LINE, 0, 1.2);
  e += fpText(34, 52, 'ROKSAL', 20, '700');
  e += fpText(34, 68, 'WPC WOODCORE · KRANJ', 7.5, '600', 'start', FP_ACC, 'letter-spacing="1.2"');
  e += fpText(W - 34, 44, 'POROČILO O MONTAŽI', 16, '700', 'end');
  e += fpText(W - 34, 62, `${report?.number || '—'} · zaključeno ${fmtDate(report?.finished_at || new Date().toISOString())}`, 9, '600', 'end', FP_MUT);
  e += fpLine(16, 82, W - 16, 82);

  const rows = [
    ['Kupec', client?.name || '—'],
    ['Naslov', project?.address || '—'],
    ['Naročilo', project?.title || '—'],
    ['Ekipa', schedule?.crew || report?.crew || '—'],
    ['Termin', `${fmtDate(schedule?.date || '')} ${schedule?.time || ''}`],
    ['Račun', invoice ? `${invoice.number} · ${money(invoice.amount)}` : 'ni pripravljen'],
  ];
  e += fpRect(30, 96, 734, 86, '#fcfbf9');
  rows.forEach(([k, v], i) => {
    const cx = 42 + (i % 3) * 245;
    const cy = 116 + Math.floor(i / 3) * 24;
    e += fpText(cx, cy, k, 7.5, '600', 'start', FP_MUT);
    e += fpText(cx + 54, cy, String(v).slice(0, 32), 9, '600');
  });

  // checklist
  const checks = report?.checklist || [];
  e += fpRect(30, 196, 734, 190);
  e += fpText(42, 214, 'CHECKLIST MONTAŽE', 8.5, '700', 'start', FP_MUT);
  checks.forEach((c, i) => {
    const col = Math.floor(i / 4), row = i % 4;
    const bx = 44 + col * 244, by = 240 + row * 36;
    const bad = c.type === 'num' && c.value !== '' && c.value != null
      && ((c.min != null && Number(c.value) < c.min) || (c.max != null && Number(c.value) > c.max));
    if (c.type === 'num') {
      e += fpText(bx + 18, by - 2, `${c.label}: ${c.value === '' || c.value == null ? '—' : c.value + ' ' + (c.unit || '')}`, 8, bad ? '700' : '600', 'start', bad ? '#b91c1c' : FP_INK);
      e += fpText(bx + 18, by + 8, `${bad ? 'IZVEN MEJE — ' : ''}${c.hint || ''}`, 6.6, '400', 'start', bad ? '#b91c1c' : FP_MUT);
    }
    if (c.done) {
      e += fpRect(bx, by - 9, 11, 11, FP_INK, FP_INK, 2);
      e += `<path d="M${bx + 2.5} ${by - 3.5} l2.6 2.8 l3.8 -4.4" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`;
    } else {
      e += fpRect(bx, by - 9, 11, 11, 'none', '#b91c1c', 2);
    }
    e += fpText(bx + 18, by, c.label, 9, c.done ? '400' : '600', 'start', c.done ? FP_INK : '#b91c1c');
  });

  // fotografije
  const before = report?.photos_before || [];
  const after = report?.photos_after || [];
  let py = 402;
  const drawPhotos = (arr, title, startY) => {
    let out = fpText(42, startY, title, 8.5, '700', 'start', FP_MUT);
    const n = Math.min(arr.length, 3);
    for (let i = 0; i < 3; i++) {
      const bx = 42 + i * 240, by = startY + 10, bw = 224, bh = 150;
      if (arr[i]) {
        out += `<image x="${bx}" y="${by}" width="${bw}" height="${bh}" preserveAspectRatio="xMidYMid slice" href="${arr[i]}"/>`;
      } else {
        out += fpRect(bx, by, bw, bh, '#faf7f3', FP_LINE, 3);
        out += fpText(bx + bw / 2, by + bh / 2, 'ni fotografije', 8, '400', 'middle', '#a8a29a');
      }
      out += fpRect(bx, by, bw, bh, 'none', FP_LINE, 3);
    }
    return { out, next: startY + 10 + 150 + 24, count: n };
  };
  const b1 = drawPhotos(before, `FOTOGRAFIJE PRED MONTAŽO (${before.length})`, py);
  e += b1.out;
  const b2 = drawPhotos(after, `FOTOGRAFIJE PO MONTAŽI (${after.length})`, b1.next);
  e += b2.out;

  // opombe
  const ny = b2.next;
  e += fpRect(30, ny, 734, 120);
  e += fpText(42, ny + 20, 'OPRAVLJENO DELO', 8, '700', 'start', FP_MUT);
  wrapText(report?.notes || '—', 104).slice(0, 2).forEach((l, i) => e += fpText(42, ny + 38 + i * 14, l, 8.5));
  e += fpText(42, ny + 78, 'POMANJKLJIVOSTI / ODSTOPANJA', 8, '700', 'start', FP_MUT);
  wrapText(report?.issues || 'brez pomanjkljivosti', 104).slice(0, 2).forEach((l, i) => e += fpText(42, ny + 94 + i * 14, l, 8.5));

  // podpis
  const sigY = ny + 134;
  e += fpRect(30, sigY, 734, 130, '#fcfbf9');
  e += fpText(42, sigY + 20, 'POTRDITEV PREVZEMA', 8, '700', 'start', FP_MUT);
  if (report?.signature) {
    e += `<image x="${44}" y="${sigY + 26}" width="200" height="60" preserveAspectRatio="xMidYMid meet" href="${report.signature}"/>`;
  }
  e += fpLine(44, sigY + 96, 300, sigY + 96, '#57534e', 0.9);
  e += fpText(44, sigY + 110, `Kupec / naročnik${report?.signed_by ? ': ' + report.signed_by : ''}`, 8, '600', 'start', FP_MUT);
  e += fpLine(430, sigY + 96, 742, sigY + 96, '#57534e', 0.9);
  e += fpText(430, sigY + 110, 'Roksal d.o.o. · monter / ekipa', 8, '600', 'start', FP_MUT);
  e += fpText(42, sigY + 124, 'Stranka je prejela navodila za vzdrževanje. Garancija na material: 15 let.', 7.5, '400', 'start', FP_MUT);

  // v3.17: pritrdila — kateri vijak gre kam in s katerim svedrom
  e += fpRect(30, 972, 734, 32, '#fffaf2', '#f0d9b8', 2);
  e += fpText(42, 986, 'PRITRDILA', 7.5, '700', 'start', FP_ACC);
  e += fpText(42, 997, '3,9×32 skrit (romb): sveder 3,2 skozi alu → luknja 4,2–4,5 v rombu · 5,0×50 vidno: sveder 6,0, ≥ 150 mm od roba · 4,2×25 ročaj/letve: sveder 5,0, na 50 cm · sponke: 20–22 kos/m², reža 5–6 mm', 6.6, '400', 'start', FP_MUT);
  e += fpLine(16, 1010, W - 16, 1010);
  e += fpText(34, 1030, 'Roksal d.o.o. · Ljubljanska cesta 24, 4000 Kranj · 04 201 55 20 · info@roksal.si', 7, '400', 'start', FP_MUT);
  e += fpText(W - 34, 1030, `poročilo ${report?.number || ''} · list 1/1`, 7, '400', 'end', FP_MUT);

  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Poročilo o montaži">
    <rect width="${W}" height="${H}" fill="#fff"/>${e}</svg>`;
}

function printSvg(svg, title) {
  const w = window.open('', '_blank');
  if (!w) return toast('Brskalnik je preprečil odpiranje okna — uporabite Prenesi SVG.', 'err');
  // Dokument sestavimo prek DOM-a, brez gnezdenih oznak v besedilu kode,
  // zato se enotna datoteka ne more zlomiti v predogledih, ki drugače berejo HTML.
  const doc = w.document;
  doc.title = title || 'Roksal';
  doc.documentElement.lang = 'sl';
  const st = doc.createElement('style');
  st.textContent = '@page{size:A4 portrait;margin:6mm}' +
    'body{margin:0;font-family:Inter,system-ui,sans-serif}svg{width:100%;height:auto}';
  doc.head.appendChild(st);
  const holder = doc.createElement('div');
  holder.innerHTML = svg;
  doc.body.appendChild(holder);
  w.focus();
  setTimeout(() => { try { w.print(); } catch (e) {} }, 350);
}

function downloadSvg(svg, name) {
  try {
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (name || 'roksal').replace(/[^\w\-čšžČŠŽ ]+/g, '').trim().replace(/\s+/g, '-') + '.svg';
    document.body.appendChild(a); a.click(); a.remove();
    toast('Datoteka je prenesena.');
  } catch (e) { toast('Prenos ni mogoč v tem predogledu — uporabite Natisni.', 'err'); }
}

// ── modal: predogled terenskega paketa ──────────────────────────────────────
async function openFieldPack(projectId, scheduleId) {
  await loadFieldData();
  const ctx = fieldContext(projectId, scheduleId);
  if (!ctx.project && !ctx.schedule) return toast('Ni podatkov za paket.', 'err');

  const svg = buildFieldPackSvg(ctx);
  const m = openModal({
    title: 'Terenski paket',
    subtitle: `${ctx.report?.number || nextMnNumber()} · ${ctx.project?.title || ''}`,
    size: 'full',
    body: `<div class="pack-note">${icon('alert', 15)}
        <div>En list za ekipo: meritveni list, pakirna lista, checklista in primopredajni zapisnik.
        Natisnite ga ali pošljite ekipi — QR vodi nazaj v evidenco montaže.</div></div>
      <div class="pack-preview" id="pack-preview">${svg}</div>`,
    footer: `<button class="btn btn-ghost" data-close>Zapri</button>
             <button class="btn btn-ghost" id="pack-svg">${icon('arrow', 15)} Prenesi SVG</button>
             <button class="btn btn-primary" id="pack-print">${icon('file', 15)} Natisni / PDF</button>`,
  });
  m.querySelector('#pack-print').addEventListener('click', () => printSvg(svg, `Terenski paket ${ctx.report?.number || ''}`));
  m.querySelector('#pack-svg').addEventListener('click', () => downloadSvg(svg, `terenski-paket-${ctx.project?.title || 'roksal'}`));
}

// ── modal: evidenca montaže ─────────────────────────────────────────────────
async function openFieldReport(scheduleId) {
  await loadFieldData();
  const schedule = (S.data.schedule || []).find((s) => s.id === Number(scheduleId));
  if (!schedule) return toast('Termin ne obstaja.', 'err');
  const ctx = fieldContext(schedule.project_id, scheduleId);
  const rep = ctx.report;
  const st = {
    checklist: fpChecks(ctx).map((def, i) => {
      const found = (rep?.checklist || []).find((c) => c.key === def.key
        || c.label === def.label || c.label === FIELD_CHECKS[i]);
      return {
        ...def,
        done: !!(found && found.done) || (found && found.value !== '' && found.value != null && def.type === 'num'),
        photo: found?.photo || '',
        value: found && found.value != null ? found.value : '',
      };
    }),
    before: [...(rep?.photos_before || [])],
    after: [...(rep?.photos_after || [])],
    signature: rep?.signature || '',
    signedBy: rep?.signed_by || '',
    issues: rep?.issues || '',
    notes: rep?.notes || '',
    invoice: true,
  };

  const body = `
    <div class="fr-grid">
      <div class="stack">
        <div class="card">
          <div class="card-head"><h3>${esc(ctx.project?.title || 'Montaža')}</h3>
            <span class="badge b-blue" style="margin-left:auto">${esc(schedule.crew || 'brez ekipe')}</span></div>
          <div class="card-body">
            <div class="fr-meta">
              <div><span>Kupec</span><b>${esc(ctx.client?.name || '—')}</b></div>
              <div><span>Naslov</span><b>${esc(ctx.project?.address || '—')}</b></div>
              <div><span>Termin</span><b>${fmtDate(schedule.date)} ${esc(schedule.time || '')}</b></div>
              <div><span>Telefon</span><b>${esc(ctx.client?.phone || '—')}</b></div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>Checklista</h3>
            <span class="muted" style="margin-left:auto;font-size:12px" id="fr-check-count"></span></div>
          <div class="card-body" style="padding:6px 0">
            <div id="fr-checks"></div>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>Fotografije</h3></div>
          <div class="card-body">
            <div class="fr-photos-head"><b>Pred montažo</b>
              <button class="btn btn-ghost btn-sm" data-add-photos="before">${icon('plus', 13)} Dodaj</button></div>
            <div class="fr-photo-grid" id="fr-before"></div>
            <div class="fr-photos-head" style="margin-top:14px"><b>Po montaži</b>
              <button class="btn btn-ghost btn-sm" data-add-photos="after">${icon('plus', 13)} Dodaj</button></div>
            <div class="fr-photo-grid" id="fr-after"></div>
            <input type="file" accept="image/*" multiple class="hidden" id="fr-file-before" />
            <input type="file" accept="image/*" multiple class="hidden" id="fr-file-after" />
          </div>
        </div>
      </div>

      <div class="stack">
        <div class="card">
          <div class="card-head"><h3>Podpis kupca</h3>
            <button class="btn btn-ghost btn-sm" id="sig-clear" style="margin-left:auto">Počisti</button></div>
          <div class="card-body">
            <div class="sig-wrap"><canvas id="sig-pad" width="640" height="220"></canvas>
              <span class="sig-hint" id="sig-hint">podpiši s prstom ali miško</span></div>
            <div class="field" style="margin-top:10px;margin-bottom:0"><label>Ime podpisnika</label>
              <input class="input" id="fr-signed-by" value="${esc(st.signedBy)}" placeholder="npr. Marko Zupan" /></div>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>Zaključek</h3></div>
          <div class="card-body">
            <div class="field"><label>Opravljeno delo (opombe)</label>
              <textarea class="input" id="fr-notes" placeholder="Kaj je bilo narejeno …">${esc(st.notes)}</textarea></div>
            <div class="field"><label>Pomanjkljivosti / odstopanja</label>
              <textarea class="input" id="fr-issues" placeholder="npr. manjka 1 deska, dokup 2 m">${esc(st.issues)}</textarea></div>
            <label class="fr-check-row" style="border:0;padding:4px 0">
              <input type="checkbox" id="fr-invoice" ${st.invoice ? 'checked' : ''} />
              <span>Ob zaključku pripravi račun iz ponudbe${ctx.quote ? ` (${money(ctx.quote.total)})` : ' (ni sprejete ponudbe)'}</span>
            </label>
            <div class="hint" style="margin-top:6px">Zaključek označi termin kot opravljen; če so vse montaže naročila opravljene, se naročilo zaključi.</div>
          </div>
        </div>

        <!-- v3.8: ostanek materiala — pisarna ga knjiži nazaj v zalogo -->
        <div class="card" id="fr-vracila"><div class="card-body"><p class="sub" style="margin:0">Nalagam ostanek materiala …</p></div></div>
      </div>
    </div>`;

  const m = openModal({
    title: 'Evidenca montaže',
    subtitle: `${rep?.number || nextMnNumber()} · ${ctx.project?.title || ''}`,
    size: 'full',
    body,
    footer: `<button class="btn btn-ghost" data-close>Prekliči</button>
             <button class="btn btn-ghost" id="fr-pack">${icon('file', 15)} Terenski paket</button>
             <button class="btn btn-ghost" id="fr-gar">${icon('file', 15)} Garancijski list</button>
             <button class="btn btn-ghost" id="fr-save">Shrani osnutek</button>
             <button class="btn btn-primary" id="fr-finish">${icon('check', 15)} Zaključi montažo</button>`,
  });

  // v3.8: vračilo materiala (kartica se napolni, ko so vira naloženi)
  if (typeof mountVracilaBox === 'function') {
    mountVracilaBox(m.querySelector('#fr-vracila'), schedule.project_id).catch(() => {});
  } else {
    const host = m.querySelector('#fr-vracila');
    if (host) host.remove();
  }

  // ── checklista
  const checksBox = m.querySelector('#fr-checks');
  const checkBad = (c) => {
    if (c.type !== 'num') return false;
    if (c.value === '' || c.value == null) return false;
    const v = Number(c.value);
    return (c.min != null && v < c.min) || (c.max != null && v > c.max);
  };
  const renderChecks = () => {
    checksBox.innerHTML = st.checklist.map((c, i) => `
      <label class="fr-check-row ${checkBad(c) ? 'is-bad' : ''}">
        <input type="checkbox" data-chk="${i}" ${c.done ? 'checked' : ''} />
        <span>${esc(c.label)}</span>
        ${c.type === 'num' ? `<input class="input fr-check-num" data-chk-val="${i}" type="number" step="any"
            value="${c.value === '' || c.value == null ? '' : esc(String(c.value))}" placeholder="—" />
          <em class="fr-check-unit">${esc(c.unit || '')}</em>
          <i class="fr-check-lim">${esc(c.hint || '')}</i>` : ''}
        <button class="btn btn-ghost btn-sm" data-chk-photo="${i}" title="Dodaj fotografijo k točki">
          ${c.photo ? icon('check', 13) + ' foto' : icon('plus', 13)}
        </button>
        ${c.photo ? `<img class="fr-mini" src="${c.photo}" alt="" />` : ''}
      </label>`).join('');
    const done = st.checklist.filter((c) => c.done).length;
    m.querySelector('#fr-check-count').textContent = `${done}/${st.checklist.length} opravljeno`;
    checksBox.querySelectorAll('[data-chk]').forEach((cb) => cb.addEventListener('change', (ev) => {
      st.checklist[Number(ev.target.dataset.chk)].done = ev.target.checked;
      const done = st.checklist.filter((c) => c.done).length;
      m.querySelector('#fr-check-count').textContent = `${done}/${st.checklist.length} opravljeno`;
    }));
    checksBox.querySelectorAll('[data-chk-val]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const i = Number(inp.dataset.chkVal);
        const c = st.checklist[i];
        c.value = inp.value === '' ? '' : Number(inp.value);
        if (c.value !== '') c.done = true;
        renderChecks();
      });
    });
    checksBox.querySelectorAll('[data-chk-photo]').forEach((b) => b.addEventListener('click', (ev) => {
      ev.preventDefault();
      const i = Number(b.dataset.chkPhoto);
      pickPhoto(false).then((data) => {
        if (!data) return;
        st.checklist[i].photo = data;
        st.checklist[i].done = true;
        renderChecks();
      });
    }));
  };

  // ── fotografije
  const renderPhotos = () => {
    ['before', 'after'].forEach((kind) => {
      const grid = m.querySelector(kind === 'before' ? '#fr-before' : '#fr-after');
      const arr = st[kind];
      grid.innerHTML = arr.length
        ? arr.map((src, i) => `<div class="fr-photo"><img src="${src}" alt="" />
            <button data-del-photo="${kind}:${i}" title="Odstrani">${icon('x', 12)}</button></div>`).join('')
        : `<div class="fr-photo empty">ni fotografije</div>`;
      grid.querySelectorAll('[data-del-photo]').forEach((b) => b.addEventListener('click', () => {
        const [k, i] = b.dataset.delPhoto.split(':');
        st[k].splice(Number(i), 1);
        renderPhotos();
      }));
    });
  };

  function pickPhoto(single = true) {
    return new Promise((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/*';
      if (!single) inp.multiple = false;
      inp.onchange = () => {
        const file = inp.files?.[0];
        if (!file) return resolve('');
        const r = new FileReader();
        r.onload = () => {
          const im = new Image();
          im.onload = () => {
            const maxW = 760;
            const sc = Math.min(1, maxW / im.naturalWidth);
            const c = document.createElement('canvas');
            c.width = Math.round(im.naturalWidth * sc);
            c.height = Math.round(im.naturalHeight * sc);
            c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
            resolve(c.toDataURL('image/jpeg', 0.72));
          };
          im.src = r.result;
        };
        r.readAsDataURL(file);
      };
      inp.click();
    });
  }

  async function pickMany(kind) {
    const inp = m.querySelector(kind === 'before' ? '#fr-file-before' : '#fr-file-after');
    const files = Array.from(inp.files || []);
    for (const file of files) {
      // eslint-disable-next-line no-await-in-loop
      const data = await new Promise((resolve) => {
        const r = new FileReader();
        r.onload = () => {
          const im = new Image();
          im.onload = () => {
            const maxW = 760;
            const sc = Math.min(1, maxW / im.naturalWidth);
            const c = document.createElement('canvas');
            c.width = Math.round(im.naturalWidth * sc);
            c.height = Math.round(im.naturalHeight * sc);
            c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
            resolve(c.toDataURL('image/jpeg', 0.72));
          };
          im.src = r.result;
        };
        r.readAsDataURL(file);
      });
      st[kind].push(data);
    }
    inp.value = '';
    renderPhotos();
  }

  m.querySelectorAll('[data-add-photos]').forEach((b) => b.addEventListener('click', () => {
    const kind = b.dataset.addPhotos;
    m.querySelector(kind === 'before' ? '#fr-file-before' : '#fr-file-after').click();
  }));
  m.querySelector('#fr-file-before').addEventListener('change', () => pickMany('before'));
  m.querySelector('#fr-file-after').addEventListener('change', () => pickMany('after'));

  // ── podpis
  const pad = m.querySelector('#sig-pad');
  const sctx = pad.getContext('2d');
  sctx.lineWidth = 2.4;
  sctx.lineCap = 'round';
  sctx.strokeStyle = '#1c1917';
  let drawing = false, hasInk = false, last = null;
  const hint = m.querySelector('#sig-hint');
  const padPos = (ev) => {
    const r = pad.getBoundingClientRect();
    return { x: ((ev.clientX - r.left) / r.width) * pad.width, y: ((ev.clientY - r.top) / r.height) * pad.height };
  };
  const loadSig = () => {
    if (!st.signature) return;
    const im = new Image();
    im.onload = () => {
      sctx.clearRect(0, 0, pad.width, pad.height);
      sctx.drawImage(im, 0, 0, pad.width, pad.height);
      hasInk = true;
      hint.classList.add('hidden');
    };
    im.src = st.signature;
  };
  pad.addEventListener('pointerdown', (ev) => {
    drawing = true;
    last = padPos(ev);
    pad.setPointerCapture?.(ev.pointerId);
    hint.classList.add('hidden');
  });
  pad.addEventListener('pointermove', (ev) => {
    if (!drawing) return;
    const p = padPos(ev);
    sctx.beginPath();
    sctx.moveTo(last.x, last.y);
    sctx.lineTo(p.x, p.y);
    sctx.stroke();
    last = p;
    hasInk = true;
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((e) => pad.addEventListener(e, () => { drawing = false; }));
  m.querySelector('#sig-clear').addEventListener('click', () => {
    sctx.clearRect(0, 0, pad.width, pad.height);
    hasInk = false;
    st.signature = '';
    hint.classList.remove('hidden');
  });
  loadSig();

  // ── shranjevanje
  const collect = () => ({
    checklist: st.checklist,
    photos_before: st.before,
    photos_after: st.after,
    signature: hasInk ? pad.toDataURL('image/png') : '',
    signed_by: m.querySelector('#fr-signed-by').value.trim(),
    issues: m.querySelector('#fr-issues').value,
    notes: m.querySelector('#fr-notes').value,
    crew: schedule.crew || '',
    schedule_id: schedule.id,
    project_id: schedule.project_id || '',
    number: rep?.number || nextMnNumber(),
  });

  async function saveReport(finish) {
    const payload = collect();
    payload.finished_at = finish ? new Date().toISOString().slice(0, 19).replace('T', ' ') : '';
    let saved;
    const label = 'Evidenca montaže — ' + (ctx.project?.title || 'termin');
    if (rep) saved = await api(`/field_reports/${rep.id}`, { method: 'PUT', offlineLabel: label, body: payload });
    else saved = await api('/field_reports', { method: 'POST', offlineLabel: label, body: payload });
    S.data.field_reports = null;
    return saved;
  }

  m.querySelector('#fr-save').addEventListener('click', async () => {
    const btn = m.querySelector('#fr-save');
    btn.disabled = true;
    try {
      const saved = await saveReport(false);
      toast(saved && saved.queued
        ? 'Osnutek je shranjen v telefonu — v pisarno gre, ko pride signal.'
        : 'Osnutek evidence je shranjen.');
      if (saved && saved.queued && typeof updateOutboxUI === 'function') updateOutboxUI();
      closeModal();
      if (currentRoute() === 'schedule') renderListPage(ALL_CFG.schedule);
    } catch (e) { toast(e.message, 'err'); }
    btn.disabled = false;
  });

  // v3.7: stranka ob prevzemu prejme garancijski list + navodila za vzdrževanje
  const garBtn = m.querySelector('#fr-gar');
  if (garBtn) garBtn.addEventListener('click', () => {
    const who = m.querySelector('#fr-signed-by')?.value || '';
    if (typeof garOpenFor === 'function') garOpenFor(schedule.project_id, who);
    else { closeModal(); location.hash = '#/garancija?project=' + encodeURIComponent(schedule.project_id || ''); }
  });

  m.querySelector('#fr-pack').addEventListener('click', () => {
    const svg = buildFieldPackSvg(fieldContext(schedule.project_id, schedule.id));
    printSvg(svg, 'Terenski paket');
  });

  m.querySelector('#fr-finish').addEventListener('click', async () => {
    const btn = m.querySelector('#fr-finish');
    if (!hasInk && !st.signature) return toast('Dodajte podpis kupca (ali shranite kot osnutek).', 'err');
    if (!m.querySelector('#fr-signed-by').value.trim()) return toast('Vnesite ime podpisnika.', 'err');
    // v3.18: meritve izven mej — montaža se ne zaključi brez potrditve
    const issues = fpChecklistIssues({ checklist: st.checklist });
    if (issues.length && !window.__frAckBad) {
      confirmDialog({
        title: 'Checklist ni v mejah',
        text: `<b>${issues.length}</b> točk manjka ali je izven meje:<br>${issues.slice(0, 6).map((x) => '• ' + esc(x.text)).join('<br>')}${issues.length > 6 ? '<br>…' : ''}<br><br>Ali vseeno zaključite montažo? Razlog zapišite v opombe.`,
        confirmLabel: 'Vseeno zaključi',
        onConfirm: () => { window.__frAckBad = true; btn.click(); window.__frAckBad = false; },
      });
      return;
    }
    btn.disabled = true; btn.textContent = 'Zaključujem …';
    try {
      const saved = await saveReport(true);
      if (saved && saved.queued) {
        // v3.4: brez signala. Evidenca (s podpisom) je v telefonu; termin in
        // morebitni račun sta delo pisarne, zato tu ne obljubljamo ničesar.
        if (typeof updateOutboxUI === 'function') updateOutboxUI();
        closeModal();
        toast('Evidenca je shranjena v telefonu. Termin in račun uredi pisarna, ko prejme vnos.');
        if (currentRoute() === 'schedule') renderListPage(ALL_CFG.schedule);
        return;
      }
      // termin → opravljeno
      await api(`/schedule/${schedule.id}`, { method: 'PUT', body: { ...schedule, status: 'opravljeno' } });
      S.data.schedule = null;

      // vsi termini montaže tega naročila opravljeni? → naročilo zaključeno
      await loadResource('schedule', true).catch(() => {});
      const sc = (S.data.schedule || []).filter((s) => Number(s.project_id) === Number(schedule.project_id));
      const work = sc.filter((s) => s.type !== 'ogled');
      const allDone = work.length > 0 && work.every((s) => s.status === 'opravljeno');
      if (allDone && schedule.project_id) {
        await api(`/projects/${schedule.project_id}`, { method: 'PUT', body: { ...(ctx.project || {}), status: 'zakljuceno' } });
        S.data.projects = null;
      }

      // račun iz sprejete ponudbe
      let invoice = null;
      if (m.querySelector('#fr-invoice').checked && ctx.quote && schedule.project_id) {
        if (!S.data.invoices) await loadResource('invoices').catch(() => {});
        const nums = (S.data.invoices || []).map((i) => String(i.number || '').match(/(\d+)$/)).filter(Boolean).map((x) => Number(x[1]));
        const nextN = (nums.length ? Math.max(...nums) : 0) + 1;
        const due = new Date(Date.now() + 8 * 864e5).toISOString().slice(0, 10);
        invoice = await api('/invoices', {
          method: 'POST',
          body: {
            project_id: schedule.project_id,
            client_id: ctx.project?.client_id || '',
            number: `RAČ-${new Date().getFullYear()}-${String(nextN).padStart(3, '0')}`,
            amount: Math.round((ctx.quote.total || 0) * 100) / 100,
            status: 'izdan',
            issued_date: new Date().toISOString().slice(0, 10),
            due_date: due,
          },
        });
        S.data.invoices = null;
        if (saved?.id) {
          await api(`/field_reports/${saved.id}`, { method: 'PUT', body: { ...saved, invoice_id: invoice.id } });
          S.data.field_reports = null;
        }
      }

      // poročilo za tisk
      await loadFieldData();
      const freshCtx = fieldContext(schedule.project_id, schedule.id);
      const svg = buildFieldReportSvg(freshCtx);
      closeModal();
      openModal({
        title: 'Montaža zaključena',
        subtitle: `${saved?.number || ''} · ${ctx.project?.title || ''}`,
        size: 'full',
        body: `<div class="pack-note">${icon('check', 15)}
            <div>Termin je označen kot <b>opravljeno</b>.${allDone ? ' Naročilo je <b>zaključeno</b>.' : ''}
            ${invoice ? ` Pripravljen račun <b>${esc(invoice.number)}</b> (${money(invoice.amount)}).` : ''}</div></div>
          <div class="pack-preview">${svg}</div>`,
        footer: `<button class="btn btn-ghost" data-close>Zapri</button>
                 <button class="btn btn-ghost" id="fr-gar">${icon('file', 15)} Garancijski list</button>
                 <button class="btn btn-ghost" id="fr-dl">${icon('arrow', 15)} Prenesi SVG</button>
                 <button class="btn btn-primary" id="fr-print">${icon('file', 15)} Natisni / PDF</button>`,
      });
      const mm = document.getElementById('modal-root');
      mm.querySelector('#fr-print').addEventListener('click', () => printSvg(svg, 'Poročilo o montaži'));
      mm.querySelector('#fr-dl').addEventListener('click', () => downloadSvg(svg, `porocilo-${saved?.number || 'montaza'}`));
      // v3.7: stranka ob prevzemu prejme garancijski list in navodila za vzdrževanje
      const gb = mm.querySelector('#fr-gar');
      if (gb) gb.addEventListener('click', () => {
        // modal evidence je ob zaključku že zaprt — ime vzamemo iz shranjene evidence
        const who = (m.querySelector('#fr-signed-by')?.value || '') || (saved && saved.signed_by) || '';
        if (typeof garOpenFor === 'function') garOpenFor(schedule.project_id, who);
        else { closeModal(); location.hash = '#/garancija?project=' + encodeURIComponent(schedule.project_id || ''); }
      });
      toast('Montaža zaključena.');
      if (currentRoute() === 'schedule') renderListPage(ALL_CFG.schedule);
      if (currentRoute() === 'invoices') renderListPage(ALL_CFG.invoices);
    } catch (e) {
      toast(e.message, 'err');
      btn.disabled = false;
      btn.innerHTML = `${icon('check', 15)} Zaključi montažo`;
    }
  });

  renderChecks();
  renderPhotos();
}
