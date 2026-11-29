/* ─── Roksal · Garancijski list in navodila za vzdrževanje (v3.7) ───────────
   Stranka ob prevzemu prejme papir, ki ga lahko obesi na oglasno desko:
   1. stran — garancijski list (15 let na WoodCore WPC deske, pogoji, kaj krije
      in česa ne, podpisa),
   2. stran — navodila za vzdrževanje (čiščenje z vodo in visokotlačnim
      čistilcem, filci na pohištvu, praske, kaj uniči deske).

   Vsebina je prepisana iz roksal.com (terasa: pogosta vprašanja, skladiščenje,
   raztezanje) in uradnih navodil za montažo WoodCore WPC desk — brez izmišljanja.
   ─────────────────────────────────────────────────────────────────────────── */

const GAR_KEY = 'roksal_garancija';
const GAR = {
  projectId: '',
  product: 'terasa',
  shade: '',
  amount: '',
  unit: 'm²',
  date: '',
  signedBy: '',
  note: '',
  photos: false,
};

const GAR_PRODUCTS = {
  terasa: 'Terasa — WPC terasne deske',
  ograja: 'Prečna ograja — WPC deske',
  pokoncna: 'Pokončna ograja — WPC polne deske',
  fasada: 'Fasada — WPC fasadne deske',
};

// kaj garancija krije in česa ne — po pravilih s spletne strani in iz navodil
const GAR_COVERED = [
  '15 let garancije na WoodCore WPC deske (material) ob montaži po navodilih proizvajalca.',
  'Barvna obstojnost in odpornost na vlago, UV-sevanje ter biološke vplive okolja pri normalni uporabi.',
  'Napake materiala, ki se pokažejo pri rednem vzdrževanju po priloženih navodilih.',
];

const GAR_NOT_COVERED = [
  'Zastajanje vode v deskah in pokanje ob zmrzovanju, kadar padec ni bil izveden (najmanj 1 cm/m).',
  'Mehanske poškodbe: udarci, praske, ostri predmeti, ozke nogice pohištva, kamenčki na čevljih.',
  'Neustrezno skladiščenje pred montažo (deske morajo ležati suho in ravno po celotni dolžini).',
  'Montaža pod +5 °C, uporaba desk kot nosilnega elementa in odstopanja od navodil za montažo.',
];

const GAR_TERMS = [
  'Padec podlage najmanj 1 cm/m (oziroma izveden s podkonstrukcijo).',
  'Podložne letve na 30–35 cm, točkovno podlaganje le z alu cevjo (do 60 cm).',
  'Reža med deskami 5–6 mm, ob zidu in robnikih vsaj 6 mm.',
  'Deske položene po navodilih (raztezek, smer glede na padec, prepoved dolžinskih spojev, kjer je mogoče).',
  'Montaža pri temperaturi nad +5 °C.',
];

const GAR_CARE = [
  ['Čiščenje', 'Zadošča voda. Umazanijo med deskami najlažje odstranite z visokotlačnim čistilcem: curek usmerite v reže in se pomikate proti koncu terase. Zaključna letev je namerno nekaj milimetrov krajša, da voda in umazanija odtečeta.'],
  ['Pohištvo', 'Na nogice stolov in miz nalepite zaščitne filce. Pri premikanju pohištva uporabite zaščitno podlago — deske niso odporne na udarce in praske.'],
  ['Praske in poškodbe', 'Manjše praske in poškodbe roba pobrusite z brusnim papirjem granulacije 40.'],
  ['Kamenčki in pesek', 'Ostanki kamenčkov na čevljih lahko razejo površino — pred vstopom na teraso jih otresite.'],
  ['Zima', 'Deske ne smejo zadrževati vode: preverite, da so reže in odtoki prosti, sicer lahko voda v notranjosti desk ob zmrzovanju zamrzne in deske pokajo.'],
  ['Kaj ne uporabljati', 'Brez ostrih kovinskih orodij za odstranjevanje umazanije in brez močnih razredčil — z njimi poškodujete površino, česar garancija ne krije.'],
];

function garLoad() {
  try {
    const raw = store.get(GAR_KEY);
    if (raw) Object.assign(GAR, JSON.parse(raw));
  } catch (e) { /* svež obrazec */ }
  if (!GAR.date) GAR.date = new Date().toISOString().slice(0, 10);
}
function garSave() {
  try { store.set(GAR_KEY, JSON.stringify(GAR)); } catch (e) { /* zasebni način */ }
}

function garContext() {
  const projects = S.data.projects || [];
  const clients = S.data.clients || [];
  const project = projects.find((p) => Number(p.id) === Number(GAR.projectId)) || null;
  const client = project ? clients.find((c) => Number(c.id) === Number(project.client_id)) : null;
  const number = 'GL-' + String(GAR.date || new Date().toISOString().slice(0, 10)).replace(/-/g, '').slice(0, 4) +
    '-' + String(GAR.projectId || 0).padStart(3, '0');
  // v3.8: fotografije izvedbe iz evidence montaže (pred/po) — za 3. stran lista
  const reports = (S.data.field_reports || [])
    .filter((r) => Number(r.project_id) === Number(GAR.projectId) && r.finished_at)
    .sort((a, b) => String(b.finished_at).localeCompare(String(a.finished_at)));
  const report = reports[0] || null;
  let photos = [];
  if (report) {
    // strežnik vrne fotografije že razčlenjene (tabela field_reports)
    const grab = (raw) => {
      if (Array.isArray(raw)) return raw;
      try { return JSON.parse(raw || '[]'); } catch (e) { return []; }
    };
    photos = [...grab(report.photos_after), ...grab(report.photos_before)].slice(0, 6);
  }
  return { project, client, number, productLabel: GAR_PRODUCTS[GAR.product] || GAR.product, report, photos };
}

/* ── 1. stran: garancijski list ────────────────────────────────────────────── */

function garSheetA(ctx) {
  const W = 794, H = 1123;
  let e = '';
  e += fpRect(16, 16, W - 32, H - 32, 'none', FP_LINE, 0, 1.2);
  e += fpText(34, 52, 'ROKSAL', 20, '700');
  e += fpText(34, 68, 'WPC WOODCORE · KRANJ', 7.5, '600', 'start', FP_ACC, 'letter-spacing="1.2"');
  e += fpText(W - 34, 46, 'GARANCIJSKI LIST', 17, '700', 'end');
  e += fpText(W - 34, 64, `${ctx.number} · ${fmtDate(GAR.date)}`, 9, '600', 'end', FP_MUT);
  e += fpLine(16, 82, W - 16, 82);

  // podatki — oznaka nad vrednostjo, trije stolpci × dve vrstici
  const rows = [
    ['Kupec', ctx.client?.name || '—'],
    ['Objekt', ctx.project?.address || ctx.project?.title || '—'],
    ['Izdelek', ctx.productLabel],
    ['Odtenek / profil', GAR.shade || '—'],
    ['Količina', GAR.amount ? `${GAR.amount} ${GAR.unit}` : '—'],
    ['Datum predaje', fmtDate(GAR.date)],
  ];
  e += fpRect(30, 96, 734, 92, '#fcfbf9');
  rows.forEach(([k, v], i) => {
    const cx = 44 + (i % 3) * 245;
    const cy = 118 + Math.floor(i / 3) * 42;
    e += fpText(cx, cy, k, 7.2, '600', 'start', FP_MUT);
    e += fpText(cx, cy + 14, String(v).slice(0, 30), 9.2, '600');
  });

  // garancijska doba
  e += fpRect(30, 200, 734, 64, '#fffaf1', '#f3c98b', 6, 1.2);
  e += fpText(46, 226, '15 LET', 22, '700', 'start', FP_ACC);
  e += fpText(46, 246, 'garancije na WoodCore WPC deske', 10, '600', 'start', FP_INK);
  e += fpText(300, 226, 'Garancija velja za material ob montaži po navodilih proizvajalca.', 9, '400', 'start', FP_MUT);
  e += fpText(300, 242, 'Za montažo in uporabo veljajo slovenski gradbeni standardi.', 9, '400', 'start', FP_MUT);

  // pogoji
  e += fpText(34, 290, 'POGOJI, POD KATERIMI GARANCIJA VELJA', 8.5, '700', 'start', FP_MUT);
  GAR_TERMS.forEach((t, i) => {
    const y = 310 + i * 18;
    e += fpRect(36, y - 8, 9, 9, 'none', FP_MUT, 2);
    e += fpText(52, y, t, 9);
  });

  // kaj krije / ne krije — dva stolpca z enako višino
  const boxTop = 410;
  const colW = 359;
  const prep = (items) => items.map((t) => wrapText(t, 62));
  const heightOf = (lines) => 26 + lines.reduce((a, l) => a + l.length * 12 + 8, 0) + 8;
  const l1 = prep(GAR_COVERED), l2 = prep(GAR_NOT_COVERED);
  const boxH = Math.max(120, heightOf(l1), heightOf(l2));
  const drawList = (x, title, color, bg, border, lines) => {
    let out = fpRect(x, boxTop, colW, boxH, bg, border, 6, 1.1);
    out += fpText(x + 14, boxTop + 18, title, 8.5, '700', 'start', color);
    let yy = boxTop + 26;
    lines.forEach((ls) => {
      ls.forEach((line, i) => {
        out += fpText(x + 14, yy + i * 12, (i === 0 ? '• ' : '   ') + line, 8.6, '400', 'start', color);
      });
      yy += ls.length * 12 + 8;
    });
    return out;
  };
  e += drawList(30, 'GARANCIJA KRIJE', '#166534', '#f4fbf6', '#bbf0cd', l1);
  e += drawList(30 + colW + 16, 'GARANCIJA NE KRIJE', '#b91c1c', '#fef5f5', '#f6c9c9', l2);
  const listBottom = boxTop + boxH;

  // kaj stranka prejme
  let py = listBottom + 26;
  e += fpRect(30, py, 734, 74, '#fcfbf9');
  e += fpText(42, py + 20, 'STRANKA OB PREVZEMU PREJME', 8.5, '700', 'start', FP_MUT);
  ['Garancijski list (ta list)', 'Navodila za vzdrževanje (2. stran)', 'Poročilo o montaži s podpisom'].forEach((t, i) => {
    const bx = 44 + i * 245;
    e += fpRect(bx, py + 30, 10, 10, FP_INK, FP_INK, 2);
    e += `<path d="M${bx + 2} ${py + 35} l2.4 2.6 l3.6 -4.2" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>`;
    e += fpText(bx + 16, py + 39, t, 8.6, '600');
  });
  py += 92;

  // reklamacije
  e += fpRect(30, py, 734, 76, '#fcfbf9');
  e += fpText(42, py + 20, 'UVELJAVLJANJE GARANCIJE', 8.5, '700', 'start', FP_MUT);
  e += fpText(42, py + 38, 'Roksal d.o.o. · Ljubljanska cesta 24, 4000 Kranj · 04 201 55 20 · info@roksal.com', 8.8);
  e += fpText(42, py + 56, `Ob prijavi navedite številko lista ${ctx.number} in priložite fotografije.`, 8.8, '400', 'start', FP_MUT);
  py += 76;

  // podpisa
  const sy = py + 92;
  e += fpText(42, sy, 'Kraj in datum: ' + (ctx.project?.address ? ctx.project.address.split(',').pop().trim() : 'Kranj') + ', ' + fmtDate(GAR.date), 9, '400', 'start', FP_MUT);
  if (GAR.signedBy) e += fpText(430, sy - 12, GAR.signedBy, 12, '600', 'start', FP_INK);
  e += fpLine(42, sy + 46, 330, sy + 46, FP_MUT, 0.9);
  e += fpText(42, sy + 60, 'Predal: Roksal d.o.o.', 8, '600', 'start', FP_MUT);
  e += fpLine(430, sy + 46, 742, sy + 46, FP_MUT, 0.9);
  e += fpText(430, sy + 60, `Prejel kupec${GAR.signedBy ? ': ' + GAR.signedBy : ''}`, 8, '600', 'start', FP_MUT);
  if (GAR.note) {
    wrapText('Opomba: ' + GAR.note, 96).slice(0, 2).forEach((l, i) => e += fpText(42, sy + 86 + i * 13, l, 8.5, '400', 'start', FP_MUT));
  }
  e += fpText(W - 42, sy + 86, 'List je sestavljen v dveh izvodih — po en za kupca in za Roksal.', 7.5, '400', 'end', FP_MUT);

  e += fpLine(16, 1044, W - 16, 1044);
  e += fpText(34, 1062, 'Roksal d.o.o. · Ljubljanska cesta 24, 4000 Kranj · 04 201 55 20 · info@roksal.com · roksal.com', 7, '400', 'start', FP_MUT);
  e += fpText(W - 34, 1062, 'garancijski list · stran 1/2', 7, '400', 'end', FP_MUT);

  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Garancijski list">
    <rect width="${W}" height="${H}" fill="#fff"/>${e}</svg>`;
}

/* ── 2. stran: navodila za vzdrževanje ────────────────────────────────────── */

const GAR_YEAR = [
  ['Pomlad', 'Terase operemo z vodo (po potrebi visokotlačni čistilec). Pregledamo, da so reže proste in voda odteka.'],
  ['Poletje', 'Na nogice pohištva filci; senčniki in težji predmeti naj ne stojijo na deskah brez podlage.'],
  ['Jesen', 'Iz rež odstranimo listje in iglice, da voda ne zastaja. Preverimo pritrditev zaključnih letev.'],
  ['Zima', 'Snega ne odmetavamo z ostrim orodjem in ne posipamo s soljo. Preverimo, da je odtok prost.'],
];

const GAR_CALL = [
  'Deska se je dvignila, zvila ali je nastala večja špranja — priložite fotografijo in številko lista.',
  'Zaključna letev ali vijak se je sprostil — ne popravljajte sami, da ne poškodujete profila.',
  'Voda zastaja na terasi dlje kot en dan — preverimo padec in odtoke.',
];

const GAR_PREVENT = [
  'Desk ne uporabljajte kot nosilni element (cvetlični koriti, klopi brez podkonstrukcije).',
  'Brez barvanja, oljenja in premazov — WoodCore površine ne premazujemo.',
  'Brez žičnatih krtač in ostrih kovinskih orodij; za trdovratno umazanijo je dovolj voda.',
  'Cvetlični koriti in posode naj imajo podstavke, da voda ne stoji na deskah.',
];

function garSheetB(ctx) {
  const W = 794, H = 1123;
  let e = '';
  e += fpRect(16, 16, W - 32, H - 32, 'none', FP_LINE, 0, 1.2);
  e += fpText(34, 52, 'ROKSAL', 20, '700');
  e += fpText(34, 68, 'WPC WOODCORE · KRANJ', 7.5, '600', 'start', FP_ACC, 'letter-spacing="1.2"');
  e += fpText(W - 34, 46, 'NAVODILA ZA VZDRŽEVANJE', 15, '700', 'end');
  e += fpText(W - 34, 64, `${ctx.number} · ${fmtDate(GAR.date)}`, 9, '600', 'end', FP_MUT);
  e += fpLine(16, 82, W - 16, 82);

  e += fpText(34, 108, 'WoodCore WPC ne potrebuje barvanja, oljenja ali lakiranja. Dovolj je redno čiščenje z vodo.', 10, '600');
  e += fpText(34, 126, 'Ta navodila so del garancijskih pogojev in jih stranka prejme ob predaji objekta.', 9, '400', 'start', FP_MUT);

  let y = 146;
  GAR_CARE.forEach(([title, text]) => {
    const lines = wrapText(text, 100);
    const h = 24 + lines.length * 13;
    e += fpRect(30, y, 734, h, '#fcfbf9');
    e += fpText(42, y + 17, title.toUpperCase(), 8.5, '700', 'start', FP_ACC);
    lines.forEach((l, i) => e += fpText(42, y + 32 + i * 13, l, 9));
    y += h + 10;
  });

  // vzdrževanje skozi leto — štirje stolpci
  y += 22;
  e += fpText(34, y, 'VZDRŽEVANJE SKOZI LETO', 8.5, '700', 'start', FP_MUT);
  const colW = 176, gap = 10;
  GAR_YEAR.forEach(([season, text], i) => {
    const bx = 30 + i * (colW + gap);
    const lines = wrapText(text, 30);
    e += fpRect(bx, y + 10, colW, 24 + lines.length * 11.5, '#fcfbf9');
    e += fpText(bx + 10, y + 26, season, 9, '700', 'start', FP_INK);
    lines.forEach((l, li) => e += fpText(bx + 10, y + 40 + li * 11.5, l, 8.2, '400', 'start', FP_MUT));
  });
  y += 118;

  // kaj prepreči poškodbe
  e += fpText(34, y, 'ČESA NE DELATI — DA GARANCIJA OSTATNE VELJAVNA', 8.5, '700', 'start', '#b91c1c');
  GAR_PREVENT.forEach((t, i) => {
    const lines = wrapText(t, 112);
    const yy = y + 18 + i * 17;
    e += fpText(36, yy, '✕', 8.5, '700', 'start', '#b91c1c');
    e += fpText(50, yy, lines[0], 9);
    lines.slice(1).forEach((l, li) => e += fpText(50, yy + 12 + li * 12, l, 9));
    if (lines.length > 1) y += 0;
  });
  y += 18 + GAR_PREVENT.length * 17;
  const lastLines = wrapText(GAR_PREVENT[GAR_PREVENT.length - 1], 112).length;
  if (lastLines > 1) y += (lastLines - 1) * 12;

  // kdaj pokličite nas
  y += 8;
  const callLines = GAR_CALL.map((t) => wrapText(t, 100));
  const callH = 26 + callLines.reduce((a, l) => a + l.length * 12 + 6, 0);
  e += fpRect(30, y, 734, callH, '#fffaf1', '#f3c98b', 6, 1.2);
  e += fpText(42, y + 18, 'KDAJ POKLIČITE NAS', 8.5, '700', 'start', FP_ACC);
  let cy = y + 34;
  callLines.forEach((ls) => {
    ls.forEach((l, i) => e += fpText(42, cy + i * 12, (i === 0 ? '• ' : '   ') + l, 8.8));
    cy += ls.length * 12 + 6;
  });
  y += callH + 14;

  // QR + kontakt
  const qr = qrSvg('https://roksal.com/wp-content/uploads/WOODCORE_navodila_za_montazo-sl.pdf', 92);
  const boxH = Math.max(qr.size + 28, 108);
  e += fpRect(30, y, 734, boxH);
  e += fpText(42, y + 22, 'URADNA NAVODILA ZA MONTAŽO', 8.5, '700', 'start', FP_MUT);
  e += fpText(42, y + 40, 'S QR kodo odprete uradna navodila WoodCore v PDF — za montažo in kasnejša vprašanja.', 9);
  e += fpText(42, y + 58, 'Vprašanja o vzdrževanju: 04 201 55 20 · info@roksal.com', 9, '600');
  e += fpText(42, y + 82, 'Garancija: 15 let na WoodCore WPC deske · veljavna ob montaži po navodilih.', 8.8, '400', 'start', FP_MUT);
  e += fpText(42, y + 96, `Objekt: ${ctx.project?.address || '—'}`, 8.8, '400', 'start', FP_MUT);
  e += `<g transform="translate(654,${y + 14})">${qr.el}</g>`;
  y += boxH + 18;

  // podpis prevzema navodil
  e += fpLine(42, y + 30, 330, y + 30, FP_MUT, 0.9);
  e += fpText(42, y + 44, 'Kupec prejel navodila (podpis)', 8, '600', 'start', FP_MUT);
  e += fpLine(430, y + 30, 742, y + 30, FP_MUT, 0.9);
  e += fpText(430, y + 44, 'Roksal d.o.o. · monter', 8, '600', 'start', FP_MUT);

  e += fpLine(16, 1044, W - 16, 1044);
  e += fpText(34, 1062, `Roksal d.o.o. · ${ctx.client?.name ? 'kupec: ' + ctx.client.name + ' · ' : ''}${ctx.project?.address || ''}`, 7, '400', 'start', FP_MUT);
  e += fpText(W - 34, 1062, 'navodila za vzdrževanje · stran 2/2', 7, '400', 'end', FP_MUT);

  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Navodila za vzdrževanje">
    <rect width="${W}" height="${H}" fill="#fff"/>${e}</svg>`;
}

/* ── 3. stran (neobvezna): fotografije izvedbe ───────────────────────────── */
function garSheetC(ctx) {
  const W = 794, H = 1123;
  let e = '';
  e += fpRect(16, 16, W - 32, H - 32, 'none', FP_LINE, 0, 1.2);
  e += fpText(34, 52, 'ROKSAL', 20, '700');
  e += fpText(34, 68, 'WPC WOODCORE · KRANJ', 7.5, '600', 'start', FP_ACC, 'letter-spacing="1.2"');
  e += fpText(W - 34, 46, 'FOTOGRAFIJE IZVEDBE', 15, '700', 'end');
  e += fpText(W - 34, 64, `${ctx.number} · ${fmtDate(GAR.date)}`, 9, '600', 'end', FP_MUT);
  e += fpLine(16, 82, W - 16, 82);

  e += fpText(34, 108, 'Stanje objekta ob predaji — priloga h garancijskemu listu.', 10, '600');
  e += fpText(34, 126, `Objekt: ${ctx.project?.address || '—'}${ctx.project?.title ? ' · ' + ctx.project.title : ''}`, 9, '400', 'start', FP_MUT);

  const photos = (ctx.photos || []).slice(0, 6);
  const parse = (raw) => {
    if (Array.isArray(raw)) return raw;
    try { return JSON.parse(raw || '[]'); } catch (e) { return []; }
  };
  const afterCount = Math.min(parse(ctx.report?.photos_after).length, photos.length);
  const cols = photos.length <= 2 ? 1 : 2;
  const gapX = 24, gapY = 26;
  const cw = cols === 1 ? 726 : 355;
  const ch = photos.length <= 2 ? 300 : 232;
  photos.forEach((p, i) => {
    const bx = 34 + (i % cols) * (cw + gapX);
    const by = 156 + Math.floor(i / cols) * (ch + gapY);
    e += `<image x="${bx}" y="${by}" width="${cw}" height="${ch}" preserveAspectRatio="xMidYMid slice" href="${p}"/>`;
    e += fpRect(bx, by, cw, ch, 'none', FP_LINE, 4);
    e += fpText(bx, by + ch + 14, `${i + 1}. ${i < afterCount ? 'po montaži' : 'pred montažo'}`, 8, '400', 'start', FP_MUT);
  });
  if (!photos.length) {
    e += fpRect(34, 156, 726, 300, '#fcfbf9', FP_LINE, 4);
    e += fpText(W / 2, 306, 'Fotografije izvedbe niso shranjene v evidenci montaže.', 10, '400', 'middle', '#a8a29a');
  }

  // opomba + podpis pod fotografijami
  const bottom = 156 + Math.ceil(photos.length / cols) * (ch + gapY) + 6;
  const y = Math.min(Math.max(bottom, 360), 900);
  e += fpRect(30, y, 734, 96);
  e += fpText(42, y + 22, 'STANJE OBJEKTA OB PREDAJA', 8.5, '700', 'start', FP_MUT);
  e += fpText(42, y + 42, 'Fotografije so posnete ob predaji objekta in so priloga garancijskega lista.', 9);
  e += fpText(42, y + 60, 'Stranka je bila seznanjena s stanjem objekta in z navodili za vzdrževanje.', 9, '400', 'start', FP_MUT);
  e += fpLine(42, y + 168, 330, y + 168, FP_MUT, 0.9);
  e += fpText(42, y + 182, 'Kupec / naročnik', 8, '600', 'start', FP_MUT);
  e += fpLine(430, y + 168, 742, y + 168, FP_MUT, 0.9);
  e += fpText(430, y + 182, 'Roksal d.o.o. · monter', 8, '600', 'start', FP_MUT);

  e += fpLine(16, 1044, W - 16, 1044);
  e += fpText(34, 1062, `Roksal d.o.o. · ${ctx.client?.name ? 'kupec: ' + ctx.client.name + ' · ' : ''}${ctx.project?.address || ''}`, 7, '400', 'start', FP_MUT);
  e += fpText(W - 34, 1062, 'fotografije izvedbe · priloga', 7, '400', 'end', FP_MUT);
  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Fotografije izvedbe">
    <rect width="${W}" height="${H}" fill="#fff"/>${e}</svg>`;
}

function garPrint() {
  const ctx = garContext();
  const withPhotos = !!GAR.photos && (ctx.photos || []).length > 0;
  const a = garSheetA(ctx);
  const b = garSheetB(ctx);
  const c = withPhotos ? garSheetC(ctx) : '';
  const w = window.open('', '_blank');
  if (!w) return toast('Brskalnik je blokiral okno — dovoli pojavna okna.', 'err');
  const doc = w.document;
  doc.title = `Garancijski list ${ctx.number}`;
  doc.documentElement.lang = 'sl';
  const st = doc.createElement('style');
  st.textContent = '@page{size:A4 portrait;margin:6mm}body{margin:0;font-family:Inter,system-ui,sans-serif}' +
    'svg{width:100%;height:auto;display:block}svg+svg{page-break-before:always}';
  doc.head.appendChild(st);
  const holder = doc.createElement('div');
  holder.innerHTML = a + b + c;
  doc.body.appendChild(holder);
  setTimeout(() => { try { w.focus(); w.print(); } catch (e) { /* uporabnik zaprl */ } }, 400);
  toast(withPhotos
    ? 'Garancijski list je pripravljen za tisk (3 strani A4, s fotografijami).'
    : 'Garancijski list je pripravljen za tisk (2 strani A4).');
}

/* Odpri garancijski list za konkretno naročilo (iz evidence montaže ali Montaže). */
function garOpenFor(projectId, signedBy) {
  garLoad();
  GAR.projectId = String(projectId || '');
  if (signedBy) GAR.signedBy = String(signedBy).trim();
  garSave();
  if (typeof closeModal === 'function') closeModal();
  location.hash = '#/garancija?project=' + encodeURIComponent(projectId || '');
}

/* ── pogled ───────────────────────────────────────────────────────────────── */

async function renderGarancija() {
  garLoad();
  // predizbira iz povezave (#/garancija?project=3)
  const qs = (location.hash.split('?')[1] || '');
  const pParam = new URLSearchParams(qs).get('project');
  if (pParam) { GAR.projectId = pParam; garSave(); }

  try { await loadResource('field_reports'); } catch (e) { /* monter brez evidence */ }

  const view = document.getElementById('view');
  view.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Garancijski list</h2>
        <p>Stranka ob prevzemu prejme dve strani A4: garancijski list (15 let na WoodCore WPC deske,
           pogoji, kaj krije in česa ne) in navodila za vzdrževanje. Natisneš ga iz pisarne ali s terena.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-ghost" id="gar-claim">${icon('alert', 15)} Prijavi napako</button>
        <button class="btn btn-primary" id="gar-print">${icon('printer', 15)} Natisni A4</button>
      </div>
    </div>

    <div class="gar-wrap">
      <div class="card gar-form">
        <div class="card-head"><div><h3>Podatki za list</h3><p class="sub">Kar vpišeš, gre na papir.</p></div></div>
        <div class="card-body">
          <div class="field"><label for="gar-project">Naročilo / objekt</label>
            <select class="input" id="gar-project">
              <option value="">— brez naročila —</option>
              ${(S.data.projects || []).map((p) => `<option value="${p.id}" ${String(GAR.projectId) === String(p.id) ? 'selected' : ''}>${esc(p.title || '')} · ${esc(p.address || '')}</option>`).join('')}
            </select></div>
          <div class="field"><label for="gar-product">Izdelek</label>
            <select class="input" id="gar-product">
              ${Object.entries(GAR_PRODUCTS).map(([k, l]) => `<option value="${k}" ${GAR.product === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}
            </select></div>
          <div class="gar-two">
            <div class="field"><label for="gar-shade">Odtenek / profil</label>
              <input class="input" id="gar-shade" value="${esc(GAR.shade)}" placeholder="npr. Golden Oak, ROMB-67" /></div>
            <div class="field"><label for="gar-amount">Količina</label>
              <div class="gar-inline">
                <input class="input" id="gar-amount" value="${esc(GAR.amount)}" placeholder="npr. 18,5" inputmode="decimal" />
                <select class="input" id="gar-unit">
                  ${['m²', 'm', 'kos'].map((u) => `<option ${GAR.unit === u ? 'selected' : ''}>${u}</option>`).join('')}
                </select>
              </div></div>
          </div>
          <div class="gar-two">
            <div class="field"><label for="gar-date">Datum predaje</label>
              <input class="input" id="gar-date" type="date" value="${esc(GAR.date)}" /></div>
            <div class="field"><label for="gar-signed">Prejel (ime kupca)</label>
              <input class="input" id="gar-signed" value="${esc(GAR.signedBy)}" placeholder="npr. Maja Šinkovec" /></div>
          </div>
          <div class="field"><label for="gar-note">Opomba na listu (neobvezno)</label>
            <input class="input" id="gar-note" value="${esc(GAR.note)}" placeholder="npr. terasa nad garažo, odtenek po naročilu" /></div>
          <label class="gar-check">
            <input type="checkbox" id="gar-photos" ${GAR.photos ? 'checked' : ''} />
            <span>Priloži fotografije izvedbe (3. stran)</span>
          </label>
          <p class="hint" id="gar-photos-hint"></p>
          <p class="hint">List se ne shranjuje v bazo — natisneš ga in izročiš. Če ga želiš poslati po e-pošti,
             shrani tisk kot PDF.</p>
        </div>
      </div>

      <div class="gar-preview">
        <div class="gar-page" id="gar-page-a"></div>
        <div class="gar-page" id="gar-page-b"></div>
        <div class="gar-page" id="gar-page-c" style="display:none"></div>
      </div>
    </div>`;

  const upd = () => {
    const ctx = garContext();
    document.getElementById('gar-page-a').innerHTML = garSheetA(ctx);
    document.getElementById('gar-page-b').innerHTML = garSheetB(ctx);
    const cBox = document.getElementById('gar-page-c');
    const hasPhotos = (ctx.photos || []).length > 0;
    if (GAR.photos && hasPhotos) {
      cBox.style.display = '';
      cBox.innerHTML = garSheetC(ctx);
    } else {
      cBox.style.display = 'none';
      cBox.innerHTML = '';
    }
    const hint = document.getElementById('gar-photos-hint');
    if (hint) {
      hint.textContent = hasPhotos
        ? `${ctx.photos.length} fotografij iz evidence montaže (${ctx.report?.number || 'poročilo'}) — priložijo se kot 3. stran.`
        : 'Za to naročilo v evidenci montaže še ni fotografij pred/po.';
      const cb = document.getElementById('gar-photos');
      if (cb) { cb.disabled = !hasPhotos; if (!hasPhotos && cb.checked) { cb.checked = false; GAR.photos = false; } }
    }
    const btn = document.getElementById('gar-print');
    if (btn) btn.innerHTML = `${icon('printer', 15)} Natisni A4 (${(GAR.photos && hasPhotos) ? 3 : 2} strani)`;
  };
  const bindText = (id, key, ev = 'input') => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener(ev, () => { GAR[key] = el.value; garSave(); upd(); });
  };
  bindText('gar-project', 'projectId', 'change');
  bindText('gar-product', 'product', 'change');
  bindText('gar-shade', 'shade');
  bindText('gar-amount', 'amount');
  bindText('gar-unit', 'unit', 'change');
  bindText('gar-date', 'date', 'change');
  bindText('gar-signed', 'signedBy');
  bindText('gar-note', 'note');
  const ph = document.getElementById('gar-photos');
  if (ph) ph.addEventListener('change', () => { GAR.photos = ph.checked; garSave(); upd(); });
  document.getElementById('gar-print').onclick = garPrint;
  document.getElementById('gar-claim').onclick = () => {
    const ctx = garContext();
    if (typeof openClaimForProject === 'function') openClaimForProject(GAR.projectId, ctx.number);
    else toast('Stran za prijave ni naložena.', 'err');
  };
  upd();
}
