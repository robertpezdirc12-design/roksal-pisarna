/* ─── Roksal · Montaža (v3.6) ────────────────────────────────────────────────
   Monterjev priročnik za objekt: kaj mora držati, preden začne, koliko desk,
   letev in stebrov potrebuje, in kje se pri tej meri zalomi.

   Vsi podatki so prepisani iz uradnih virov Roksala — brez izmišljanja:
   · Navodila za montažo WPC terasnih desk (WOODCORE_navodila_za_montazo-sl.pdf):
     beton ≥ 6 cm, padec 1 cm/m, letve na 30–35 cm, reža med deskami 5–6 mm,
     odmik od zidu ≥ 6 mm, raztezek po tabeli glede na temperaturo ob montaži,
     zaključna letev največ 2 m in vijak na vsakih 30 cm, alu cev točkovno ≤ 60 cm.
   · roksal.com — prečna ograja: ROMB-67 stebri ≤ 145 cm (alu cev obvezna,
     vmesna povezava nad 145 do 180 cm, dodatni steber pri ≥ 180 cm),
     POLNA-128 ≤ 110 cm, DESKA-150 ≤ 133 cm; ročaj na 50 cm, kosi do 4 m.
   · roksal.com — fasada: macesnove letve 4×6 na 70–80 cm (romb), 4×7 + 2×7 na
     ≤ 50 cm (polna 100); skupna debelina romba na izolaciji 7,1 cm.
   · Montaža pod +5 °C ni dovoljena; neustrezno skladiščenje izniči reklamacijo.
   ─────────────────────────────────────────────────────────────────────────── */

const MZ_TABS = [
  { key: 'pogoji', label: 'Pogoji', icon: 'check' },
  { key: 'terasa', label: 'Terasa', icon: 'grid' },
  { key: 'ograja', label: 'Ograja', icon: 'railing' },
  { key: 'fasada', label: 'Fasada', icon: 'layers' },
];

// raztezek v mm po tabeli iz navodil (vzhodna/zahodna Evropa), stolpci = dolžina deske
const MZ_EXPANSION = [
  [-25, [2.27, 5.5, 8.25, 11, 11]],
  [-20, [2.5, 5, 7.5, 10, 10]],
  [-15, [2.5, 5, 7.5, 10, 10]],
  [-10, [2.25, 4.5, 6.75, 9, 9]],
  [-5, [2, 4, 6, 8, 8]],
  [0, [1.75, 3.5, 5.25, 7, 7]],
  [5, [1.75, 3.5, 5.25, 7, 7]],
  [10, [1.5, 3, 4.5, 6, 6]],
  [15, [1.25, 2.5, 3.75, 5, 5]],
  [20, [1.25, 2.5, 3.75, 5, 5]],
  [25, [1, 2, 3, 4, 4]],
  [30, [1, 1.5, 2.25, 3, 3]],
  [35, [1, 1.5, 1.8, 2, 2]],
];

const MZ_PROFILES = {
  romb67: { label: 'ROMB-67', width: 67, length: 5800, maxPost: 145, alu: true, visible: false, note: 'Deska 67 × 26 × 5800 mm z alu cevjo v sredini.' },
  polna128: { label: 'POLNA-128', width: 128, length: 2200, maxPost: 110, alu: false, visible: true, note: 'Polna deska 128 × 16,5 × 2200 mm, vidno vijačenje.' },
  deska150: { label: 'DESKA-150', width: 150, length: 4000, maxPost: 133, alu: false, visible: true, note: 'Terasna deska 150 × 25 × 4000 mm, vidno vijačenje na sredini rebra.' },
};

const MZ_KEY = 'roksal_montaza';
const MZ = {
  tab: 'pogoji',
  temp: '', slope: '10', substrate: 'beton', storage: false, gap: false, joist: false, wall: false,
  tLen: '', tWid: '', tBoard: '4000', tJoist: '33', tDir: 'vzdolz',
  rLen: '', rHei: '100', rProfile: 'romb67', rHand: true,
};

function mzLoad() {
  try {
    const raw = store.get(MZ_KEY);
    if (raw) Object.assign(MZ, JSON.parse(raw));
  } catch (e) { /* svež začetek */ }
}
function mzSave() {
  try { store.set(MZ_KEY, JSON.stringify(MZ)); } catch (e) { /* zasebni način */ }
}

/* raztezek po tabeli: najprej po temperaturi, nato po dolžini deske */
function mzReserve(tempC, meters) {
  const t = Math.max(-25, Math.min(35, Number(tempC)));
  let lo = MZ_EXPANSION[0], hi = MZ_EXPANSION[MZ_EXPANSION.length - 1];
  for (let i = 0; i < MZ_EXPANSION.length; i++) {
    if (MZ_EXPANSION[i][0] <= t) lo = MZ_EXPANSION[i];
    if (MZ_EXPANSION[i][0] >= t) { hi = MZ_EXPANSION[i]; break; }
  }
  const span = hi[0] - lo[0] || 1;
  const f = (t - lo[0]) / span;
  const col = (i) => lo[1][i] + (hi[1][i] - lo[1][i]) * f; // mm pri 1..5 m

  const m = Math.max(0.5, Math.min(5, Number(meters)));
  const nodes = [1, 2, 3, 4, 5];
  for (let i = 0; i < nodes.length - 1; i++) {
    if (m <= nodes[i + 1]) {
      const g = (m - nodes[i]) / (nodes[i + 1] - nodes[i]);
      return Math.round((col(i) + (col(i + 1) - col(i)) * g) * 10) / 10;
    }
  }
  return Math.round(col(4) * 10) / 10;
}

const mzNum = (v) => (String(v ?? '').trim() === '' ? NaN : Number(String(v).replace(',', '.')));
const mzFmt = (n, d = 0) => (Number.isFinite(n) ? n.toLocaleString('sl-SI', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');

/* ── izračuni ──────────────────────────────────────────────────────────────── */

function mzPogojiResult() {
  const items = [];
  const temp = mzNum(MZ.temp);
  if (!Number.isFinite(temp)) items.push({ bad: true, text: 'Vpiši temperaturo zraka — pod +5 °C se WoodCore ne montira.' });
  else if (temp < 5) items.push({ bad: true, text: `Ob ${mzFmt(temp)} °C je montaža prepovedana (navodila: nižje od +5 °C ni dovoljeno). Počakaj ali pokliči pisarno.` });
  else items.push({ ok: true, text: `Temperatura ${mzFmt(temp)} °C je nad mejo +5 °C.` });

  const slope = mzNum(MZ.slope);
  if (!Number.isFinite(slope)) items.push({ bad: true, text: 'Vpiši padec podlage (mm na meter) — izmeri z libelo in metrom.' });
  else if (slope < 10) items.push({ bad: true, text: `Padec ${mzFmt(slope)} mm/m je premajhen — najmanj 10 mm/m (1 cm/m). Padec naredi s podkonstrukcijo, sicer voda zastaja v deskah in ob zmrzovanju deske pokajo (garancija tega ne krije).` });
  else items.push({ ok: true, text: `Padec ${mzFmt(slope)} mm/m je zadosten (≥ 10 mm/m).` });

  const sub = { beton: 'betonska plošča ≥ 6 cm, padec stran od hiše', les: 'lesena konstrukcija — preveri, da letve ležijo po celotni dolžini', gramoz: 'gramoz/tampon — zamenjaj zgornjih 100 mm z betonom ≥ 6 cm', ravna: 'ravna plošča — padec naredi z letvami (podlaganje s PVC ploščicami ali gumo)' }[MZ.substrate];
  if (MZ.substrate === 'ravna' || MZ.substrate === 'gramoz') items.push({ warn: true, text: `Podlaga: ${sub}.` });
  else items.push({ ok: true, text: `Podlaga: ${sub}.` });

  [
    ['storage', 'Deske so bile shranjene suho, zračno, na ravni podlagi po celotni dolžini (drugače reklamacije ni).'],
    ['gap', 'Med deskami je reža 5–6 mm, ob zidu vsaj 6 mm.'],
    ['joist', 'Podložne letve so položene na 30–35 cm (sredina 33–38 cm), z gumo ali PVC ploščicami za odtok.'],
    ['wall', 'Zaključna letev ni prislonjena ob zid ali betonski robnik (voda mora odteči).'],
  ].forEach(([k, text]) => {
    if (MZ[k]) items.push({ ok: true, text });
    else items.push({ bad: true, text });
  });

  return { items, ready: items.every((i) => !i.bad), temp, slope };
}

function mzTerasaResult() {
  const L = mzNum(MZ.tLen), W = mzNum(MZ.tWid);
  if (!(L > 0) || !(W > 0)) return null;
  const boardLen = Number(MZ.tBoard) || 4000;
  const joistGap = Number(MZ.tJoist) || 33;
  const temp = mzNum(MZ.temp);
  const gapMm = 5.5;

  // deske: vrste prek širine, kosi po dolžini
  const rows = Math.ceil((W * 1000) / (150 + gapMm));
  const perRow = Math.ceil((L * 1000) / boardLen);
  const boards = rows * perRow;

  // letve: tečejo prek širine, razmak 30–35 cm
  const joistCount = Math.floor((L * 100) / joistGap) + 1; // dolžina v cm / razmik v cm
  const joistPieces = joistCount * Math.ceil((W * 1000) / 2200);

  // distančnik leži med dvema deskama na vsaki letvi (zato en manj kot je vrst)
  const clips = Math.max(0, rows - 1) * joistCount;
  const screws = clips + rows * 2; // + začetni distančniki na obeh straneh

  // zaključna letev L: dve strani, kosi največ 2 m
  const edgeM = Math.ceil((L * 2) / 2);

  const reserve = Number.isFinite(temp) ? mzReserve(temp, boardLen / 1000) : null;

  const notes = [];
  if (perRow > 1) notes.push(`Deske dolžine ${boardLen / 1000} m ne pokrijejo ${mzFmt(L, 2)} m v enem kosu — po navodilih se dolžinskim spojem izogni; če se mu ne moreš, polagaj dve deski v nasprotni smeri in podaljšaj alu cev za 3 cm na vsaki strani.`);
  if (MZ.tDir === 'precno') notes.push('Deske so prečno na padec: vsako desko odreži pod kotom 5° in ji približno 5 cm od roba z spodnje strani zvrtaj luknje fi 4,2 mm v vsak prekat, da voda odteče.');
  if (Number.isFinite(reserve) && reserve >= 4) notes.push(`Pri montaži pri ${mzFmt(temp)} °C pusti na koncih ${mzFmt(reserve, 1)} mm rezerve na vsako desko (${boardLen / 1000} m) — brez tega deske ob vročini porinejo zaključno letev.`);
  if (MZ.substrate === 'gramoz') notes.push('Zgornjih 100 mm zemlje zamenjaj z betonsko ploščo ≥ 6 cm — desk se ne polaga na prst.');
  notes.push('Letve točkovno podlagaj samo z alu cevjo, v razmaku do 60 cm; WPC letev zahteva brezhibno podlago.');

  return { rows, perRow, boards, joistCount, joistPieces, clips, screws, edgeM, reserve, notes };
}

function mzOgrajaResult() {
  const L = mzNum(MZ.rLen), H = mzNum(MZ.rHei);
  const p = MZ_PROFILES[MZ.rProfile] || MZ_PROFILES.romb67;
  if (!(L > 0) || !(H > 0)) return null;

  const maxPost = p.maxPost;
  // stebri tako, da razmik ne preseže dovoljenega
  let posts = Math.max(2, Math.ceil((L * 100) / maxPost) + 1);
  let spacing = (L * 100) / (posts - 1);
  if (spacing > maxPost) { posts += 1; spacing = (L * 100) / (posts - 1); }

  // vodoravne deske: višina / (širina profila + 5 mm reže), ročaj zasede 45 mm
  const usable = Math.max(0, H * 10 - (MZ.rHand ? 45 : 0));
  const boardsPerBay = Math.floor(usable / (p.width + 5));
  const boardPieces = boardsPerBay * (posts - 1);
  const handrailPieces = MZ.rHand ? Math.ceil((L * 100) / 400) : 0;

  const notes = [];
  if (p.alu) notes.push('ROMB-67 brez alu cevi ni dovoljen — cev je v sredini profila in je že v ceni deske.');
  if (p.alu) notes.push('Vrtaj 3,2 mm skozi romb in alu, nato luknjo v rombu povečaj na 4,2–4,5 mm (material se razteza).');
  if (p.visible) notes.push('Vidno vijačenje: luknjo predvrtaj 1 mm večjo od vijaka in vijak pelji po sredini deske (rebro).');
  if (p.alu && spacing > 145 && spacing < 180) notes.push('Razmik presega 145 cm — doda se vmesna povezava (ni privijačena v tla, ampak iz zgornje cevi).');
  if (spacing >= 180) notes.push('Razmik 180 cm in več — potreben je dodaten steber.');
  notes.push('Kadar se deske spajajo na stebru, mora biti vijak 3 cm od roba reza.');
  if (MZ.rHand) notes.push('Ročaj: vijak na vsakih 50 cm, luknja 1 mm večja, kos največ 4 m; v kotih 1 mm reže, na sredini dilatacijska reža.');

  return { posts, spacing, boardsPerBay, boardPieces, handrailPieces, profile: p, notes, over: spacing > maxPost };
}

/* ── zapiši v evidenco ─────────────────────────────────────────────────────── */

async function mzSaveReport() {
  const res = mzPogojiResult();
  const ter = mzTerasaResult();
  const ogr = mzOgrajaResult();
  const lines = [];
  lines.push('Pogoji pred montažo:');
  res.items.forEach((i) => lines.push(`${i.bad ? '✗' : i.ok ? '✓' : '!'} ${i.text}`));
  if (ter) lines.push('', `Terasa ${mzFmt(mzNum(MZ.tLen), 2)} × ${mzFmt(mzNum(MZ.tWid), 2)} m: ${mzFmt(ter.boards)} kosov desk, ${mzFmt(ter.joistPieces)} kosov letev 2,2 m, ${mzFmt(ter.clips)} distančnikov, ${mzFmt(ter.screws)} vijakov, ${mzFmt(ter.edgeM)} kosov zaključne letve${ter.reserve != null ? `, rezerva ${mzFmt(ter.reserve, 1)} mm/desko` : ''}.`);
  if (ogr) lines.push('', `Ograja ${mzFmt(mzNum(MZ.rLen), 2)} m × ${mzFmt(mzNum(MZ.rHei))} cm, profil ${ogr.profile.label}: ${ogr.posts} stebrov (razmik ${mzFmt(ogr.spacing)} cm), ${ogr.boardPieces} desk, ${ogr.handrailPieces} kosov ročaja.`);

  const number = 'MONT-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + String(Date.now()).slice(-3);
  const body = {
    number,
    crew: (S.user && S.user.name) || '',
    notes: lines.join('\n'),
    checklist: JSON.stringify({
      temp: res.temp, slope: res.slope, substrate: MZ.substrate,
      storage: !!MZ.storage, gap: !!MZ.gap, joist: !!MZ.joist, wall: !!MZ.wall,
      ready: res.ready,
    }),
    finished_at: new Date().toISOString().slice(0, 16).replace('T', ' '),
  };
  if (MZ.scheduleId) body.schedule_id = Number(MZ.scheduleId);

  const r = await api('/field_reports', { method: 'POST', offlineLabel: 'Pogoji pred montažo', body });
  if (r && r.queued) toast('Ni povezave — zapis je v telefonu in se pošlje sam.', 'warn');
  else toast('Zapisano v evidenco — pisarna vidi pogoje in izračun.');
}

/* ── tisk A4 ───────────────────────────────────────────────────────────────── */

function mzPrint() {
  const res = mzPogojiResult();
  const ter = mzTerasaResult();
  const ogr = mzOgrajaResult();
  const esc2 = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const row = (k, v) => `<tr><td class="k">${esc2(k)}</td><td>${esc2(v)}</td></tr>`;
  const html = `<!doctype html><html lang="sl"><head><meta charset="utf-8"><title>Roksal · montaža</title><style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, Segoe UI, Roboto, Arial, sans-serif; color: #1c1917; margin: 0; }
    .hd { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #b45309; padding-bottom: 5px; margin-bottom: 8px; }
    .hd h1 { font-size: 17px; margin: 0; }
    .hd p { margin: 2px 0 0; font-size: 9.5px; color: #78716c; }
    .hd .r { text-align: right; font-size: 9px; color: #57534e; line-height: 1.45; }
    .hd .r b { color: #b45309; font-size: 13px; display: block; letter-spacing: .5px; }
    .hd .r span { display: block; }
    h3 { font-size: 10px; text-transform: uppercase; letter-spacing: .4px; color: #57534e; margin: 9px 0 4px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 4px; }
    td { border: 1px solid #d6d3d1; padding: 4px 6px; font-size: 10px; vertical-align: top; }
    td.k { background: #faf9f8; width: 34%; color: #57534e; }
    ul { margin: 0; padding-left: 14px; font-size: 10px; line-height: 1.5; }
    li.bad { color: #b91c1c; } li.ok { color: #166534; }
    .foot { margin-top: 10px; border-top: 1px solid #e7e5e4; padding-top: 8px; display: flex; gap: 14px; font-size: 9.5px; color: #57534e; }
    .sig { flex: 1; display: flex; align-items: flex-end; gap: 6px; }
    .sig::after { content: ""; flex: 1; border-bottom: 1px solid #78716c; height: 16px; }
    @page { size: A4; margin: 12mm; }
  </style></head><body>
    <div class="hd">
      <div><h1>Pogoji in izračun za montažo</h1><p>Roksal d.o.o. · Ljubljanska cesta 24, 4000 Kranj · 04 201 55 20</p></div>
      <div class="r"><b>MONTAŽA</b><span>${new Date().toLocaleDateString('sl-SI')}</span><span>${esc2((S.user && S.user.name) || '')}</span></div>
    </div>
    <h3>Pogoji pred začetkom</h3>
    <ul>${res.items.map((i) => `<li class="${i.bad ? 'bad' : i.ok ? 'ok' : ''}">${esc2(i.text)}</li>`).join('')}</ul>
    <h3>Izračun</h3>
    <table>
      ${ter ? row('Terasa', `${mzFmt(mzNum(MZ.tLen), 2)} × ${mzFmt(mzNum(MZ.tWid), 2)} m`) + row('Deske', `${mzFmt(ter.boards)} kosov (${ter.rows} vrst × ${ter.perRow})`) + row('Letve 2,2 m', `${mzFmt(ter.joistPieces)} kosov (${ter.joistCount} letev)` ) + row('Distančniki / vijaki', `${mzFmt(ter.clips)} / ${mzFmt(ter.screws)}`) + row('Zaključna letev', `${mzFmt(ter.edgeM)} kosov po 2 m`) + (ter.reserve != null ? row('Rezerva za raztezek', `${mzFmt(ter.reserve, 1)} mm na desko`) : '') : row('Terasa', 'ni vnesena')}
      ${ogr ? row('Ograja', `${mzFmt(mzNum(MZ.rLen), 2)} m × ${mzFmt(mzNum(MZ.rHei))} cm · ${ogr.profile.label}`) + row('Stebri', `${ogr.posts} kosov, razmik ${mzFmt(ogr.spacing)} cm (največ ${ogr.profile.maxPost} cm)`) + row('Deske / ročaj', `${ogr.boardPieces} / ${ogr.handrailPieces} kosov`) : row('Ograja', 'ni vnesena')}
    </table>
    <h3>Opomniki z objekta</h3>
    <ul>${[...(ter ? ter.notes : []), ...(ogr ? ogr.notes : [])].map((n) => `<li>${esc2(n)}</li>`).join('')}</ul>
    <div class="foot"><div class="sig">Monter</div><div class="sig">Vodja montaže</div></div>
  </body></html>`;
  const w = window.open('', '_blank');
  if (!w) return toast('Brskalnik je blokiral okno — dovoli pojavna okna.', 'err');
  w.document.write(html);
  w.document.close();
  setTimeout(() => { try { w.focus(); w.print(); } catch (e) { /* uporabnik zaprl */ } }, 400);
}

/* ── pogled ────────────────────────────────────────────────────────────────── */

function mzField(label, id, opts = {}) {
  return `<div class="field"><label for="${id}">${label}</label>
    <input class="input" id="${id}" ${opts.type ? `type="${opts.type}"` : ''} inputmode="decimal"
      value="${esc(opts.value ?? '')}" ${opts.placeholder ? `placeholder="${esc(opts.placeholder)}"` : ''} /></div>`;
}

function mzCheck(id, label, on) {
  return `<label class="mz-check" for="${id}"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} />
    <span>${label}</span></label>`;
}

function mzPogojiHtml() {
  return `
  <div class="mz-grid">
    ${mzField('Temperatura zraka (°C)', 'mz-temp', { value: MZ.temp, placeholder: 'npr. 12' })}
    ${mzField('Padec podlage (mm/m)', 'mz-slope', { value: MZ.slope, placeholder: '10' })}
  </div>
  <div class="field"><label>Podlaga</label>
    <div class="chips" id="mz-substrate">
      ${[['beton', 'Beton ≥ 6 cm'], ['les', 'Lesena konstrukcija'], ['gramoz', 'Gramoz / tampon'], ['ravna', 'Ravna plošča']]
        .map(([k, l]) => `<button class="chip-btn ${MZ.substrate === k ? 'on' : ''}" data-sub="${k}">${l}</button>`).join('')}
    </div>
  </div>
  <div class="mz-checks">
    ${mzCheck('mz-storage', 'Deske shranjene suho in ravno', MZ.storage)}
    ${mzCheck('mz-gap', 'Reža med deskami 5–6 mm, ob zidu 6 mm', MZ.gap)}
    ${mzCheck('mz-joist', 'Letve na 30–35 cm, podložene za odtok', MZ.joist)}
    ${mzCheck('mz-wall', 'Zaključna letev ni ob zidu / robniku', MZ.wall)}
  </div>
  <div id="mz-pogoji-out"></div>`;
}

function mzTerasaHtml() {
  return `
  <div class="mz-grid">
    ${mzField('Dolžina terase (m)', 'mz-tlen', { value: MZ.tLen, placeholder: 'npr. 6,2' })}
    ${mzField('Širina terase (m)', 'mz-twid', { value: MZ.tWid, placeholder: 'npr. 3,4' })}
  </div>
  <div class="mz-grid">
    <div class="field"><label>Dolžina deske</label>
      <div class="chips" id="mz-tboard">
        ${[['4000', '4 m'], ['2200', '2,2 m']].map(([k, l]) => `<button class="chip-btn ${MZ.tBoard === k ? 'on' : ''}" data-board="${k}">${l}</button>`).join('')}
      </div></div>
    <div class="field"><label>Razmik letev (cm)</label>
      <div class="chips" id="mz-tjoist">
        ${['30', '33', '35'].map((k) => `<button class="chip-btn ${MZ.tJoist === k ? 'on' : ''}" data-joist="${k}">${k}</button>`).join('')}
      </div></div>
  </div>
  <div class="field"><label>Temperatura ob montaži (°C)</label>
    <input class="input" id="mz-temp-t" inputmode="decimal" placeholder="npr. 12" value="${esc(MZ.temp ?? '')}" />
    <p class="hint">Po tabeli iz navodil določi rezervo za raztezek na koncih desk.</p></div>
  <div class="field"><label>Smer desk glede na padec</label>
    <div class="chips" id="mz-tdir">
      ${[['vzdolz', 'Vzdolž padca'], ['precno', 'Prečno na padec']].map(([k, l]) => `<button class="chip-btn ${MZ.tDir === k ? 'on' : ''}" data-dir="${k}">${l}</button>`).join('')}
    </div>
  </div>
  <div id="mz-terasa-out"></div>`;
}

function mzOgrajaHtml() {
  return `
  <div class="mz-grid">
    ${mzField('Dolžina ograje (m)', 'mz-rlen', { value: MZ.rLen, placeholder: 'npr. 7,5' })}
    ${mzField('Višina ograje (cm)', 'mz-rhei', { value: MZ.rHei, placeholder: '100' })}
  </div>
  <div class="field"><label>Profil desk</label>
    <div class="chips" id="mz-rprofile">
      ${Object.keys(MZ_PROFILES).map((k) => `<button class="chip-btn ${MZ.rProfile === k ? 'on' : ''}" data-prof="${k}">${MZ_PROFILES[k].label}</button>`).join('')}
    </div>
    <p class="hint">${esc((MZ_PROFILES[MZ.rProfile] || MZ_PROFILES.romb67).note)} Največji razmik stebrov: <b>${(MZ_PROFILES[MZ.rProfile] || MZ_PROFILES.romb67).maxPost} cm</b>.</p>
  </div>
  <div class="mz-checks">${mzCheck('mz-rhand', 'Z ročajem (polni profil)', MZ.rHand)}</div>
  <div id="mz-ograja-out"></div>`;
}

function mzFasadaHtml() {
  return `
  <div class="mz-facts">
    <div class="card mz-fact">
      <div class="card-head"><div><h3>${icon('layers', 15)} Romb na fasadi</h3><p class="sub">Skrita pritrditev, prezračevana</p></div></div>
      <ul class="mz-list">
        <li>Izolacija, na njo <b>macesnove letve 4 × 6 cm na 70–80 cm</b>.</li>
        <li>Romb 2,6 cm + pritrdilni sistem 0,5 cm = <b>skupno 7,1 cm</b> na izolaciji.</li>
        <li>Okoli oken <b>alu pločevina 2 mm</b>, privijačena pred izolacijo.</li>
        <li>Vsaka naslednja deska se zatakne za prejšnjo in pritrdi <b>samo zgoraj</b> — spodaj ostane gibljiva.</li>
        <li>Vrtanje: skozi romb in alu <b>3,2 mm</b>, luknja v rombu <b>4,2–4,5 mm</b>.</li>
        <li>Brez alu cevi v sredini romba montaža <b>ni mogoča</b>.</li>
      </ul>
    </div>
    <div class="card mz-fact">
      <div class="card-head"><div><h3>${icon('grid', 15)} Polna deska 100</h3><p class="sub">Vidno vijačenje, mreža letev</p></div></div>
      <ul class="mz-list">
        <li>Macesnove letve <b>4 × 7 cm na 70–80 cm</b>, vijačeno v opeko.</li>
        <li>Pri pokončni postavitvi še <b>vodoravne letve 2 × 7 cm na ≤ 50 cm</b>.</li>
        <li>Okoli oken in vrat <b>črna pločevina 2 mm</b> v leseno konstrukcijo.</li>
        <li>Skupna debelina tega dela <b>1,5–2 cm</b>; izolacijo na tem delu stanjšaj za ≥ 6 cm.</li>
      </ul>
    </div>
    <div class="card mz-fact">
      <div class="card-head"><div><h3>${icon('wrench', 15)} Kubo</h3><p class="sub">Navpične letve, alu cevi</p></div></div>
      <ul class="mz-list">
        <li>Montaža na <b>alu cevi 20 × 60 × 2 mm</b> (ali 25 × 25 × 2 / 20 × 20 × 2 — vpliva na razpon).</li>
        <li>Podlaga pod letvami mora biti <b>pobarvana črno</b>.</li>
        <li>Razporeditev letev je oblikovna — <b>preveri načrt</b> pred vrtanjem.</li>
      </ul>
    </div>
    <div class="card mz-fact mz-fact-warn">
      <div class="card-head"><div><h3>${icon('alert', 15)} Kar velja za vse</h3><p class="sub">Da ne izgubiš garancije</p></div></div>
      <ul class="mz-list">
        <li>Fasada mora <b>dihati</b> — panelov za fasado ne vgrajujemo.</li>
        <li>Deske niso nosilni element (niti tramovi niti stebri).</li>
        <li>V kompozit vedno <b>večja luknja od vijaka</b> — material se razteza.</li>
        <li>Montaža pod <b>+5 °C</b> ni dovoljena.</li>
      </ul>
    </div>
  </div>`;
}

function mzRenderOut() {
  const tab = MZ.tab;
  if (tab === 'pogoji') {
    const res = mzPogojiResult();
    const el = document.getElementById('mz-pogoji-out');
    if (!el) return;
    el.innerHTML = `
      <div class="mz-verdict ${res.ready ? 'ok' : 'bad'}">
        <div class="mz-verdict-h">${icon(res.ready ? 'check' : 'alert', 18)} ${res.ready ? 'Pogoji so izpolnjeni — lahko začneš' : 'Še ni za začetek'}</div>
        <ul>${res.items.map((i) => `<li class="${i.bad ? 'bad' : i.ok ? 'ok' : 'warn'}">${esc(i.text)}</li>`).join('')}</ul>
      </div>
      <div class="mz-actions">
        <button class="btn btn-primary" id="mz-save">${icon('clipboard', 15)} Zapiši v evidenco</button>
        <button class="btn btn-ghost" id="mz-print">Natisni A4</button>
      </div>`;
    el.querySelector('#mz-save').onclick = () => mzSaveReport().catch((e) => toast(e.message, 'err'));
    el.querySelector('#mz-print').onclick = mzPrint;
  }
  if (tab === 'terasa') {
    const r = mzTerasaResult();
    const el = document.getElementById('mz-terasa-out');
    if (!el) return;
    if (!r) { el.innerHTML = `<p class="hint">Vpiši dolžino in širino terase — izračun se pokaže takoj.</p>`; return; }
    el.innerHTML = `
      <div class="mz-result">
        <div class="mz-kpi"><span>Deske</span><b>${mzFmt(r.boards)}</b><i>${r.rows} vrst × ${r.perRow}</i></div>
        <div class="mz-kpi"><span>Letve 2,2 m</span><b>${mzFmt(r.joistPieces)}</b><i>${r.joistCount} letev na ${MZ.tJoist} cm</i></div>
        <div class="mz-kpi"><span>Distančniki</span><b>${mzFmt(r.clips)}</b><i>+ ${mzFmt(r.screws)} vijakov</i></div>
        <div class="mz-kpi"><span>Zaključna letev</span><b>${mzFmt(r.edgeM)}</b><i>kosi po 2 m</i></div>
        ${r.reserve != null ? `<div class="mz-kpi mz-kpi-warm"><span>Rezerva za raztezek</span><b>${mzFmt(r.reserve, 1)} mm</b><i>na desko pri ${mzFmt(mzNum(MZ.temp))} °C</i></div>` : ''}
      </div>
      ${r.notes.length ? `<ul class="mz-notes">${r.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
      <div class="mz-actions"><button class="btn btn-ghost" id="mz-print2">Natisni A4</button></div>`;
    const b = el.querySelector('#mz-print2'); if (b) b.onclick = mzPrint;
  }
  if (tab === 'ograja') {
    const r = mzOgrajaResult();
    const el = document.getElementById('mz-ograja-out');
    if (!el) return;
    if (!r) { el.innerHTML = `<p class="hint">Vpiši dolžino in višino ograje — stebri se izračunajo po pravilih za izbrani profil.</p>`; return; }
    el.innerHTML = `
      <div class="mz-result">
        <div class="mz-kpi"><span>Stebri</span><b>${r.posts}</b><i>razmik ${mzFmt(r.spacing)} cm (največ ${r.profile.maxPost})</i></div>
        <div class="mz-kpi"><span>Deske</span><b>${mzFmt(r.boardPieces)}</b><i>${r.boardsPerBay} na polje</i></div>
        ${MZ.rHand ? `<div class="mz-kpi"><span>Ročaj</span><b>${r.handrailPieces}</b><i>kosi do 4 m</i></div>` : ''}
      </div>
      <ul class="mz-notes">${r.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
      <div class="mz-actions"><button class="btn btn-ghost" id="mz-print3">Natisni A4</button></div>`;
    const b = el.querySelector('#mz-print3'); if (b) b.onclick = mzPrint;
  }
}

function mzBind() {
  const bind = (id, key, num) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', () => {
      MZ[key] = el.value;
      mzSave();
      mzRenderOut();
    });
  };
  bind('mz-temp', 'temp');
  bind('mz-temp-t', 'temp');
  bind('mz-slope', 'slope');
  bind('mz-tlen', 'tLen');
  bind('mz-twid', 'tWid');
  bind('mz-rlen', 'rLen');
  bind('mz-rhei', 'rHei');

  ['mz-storage:storage', 'mz-gap:gap', 'mz-joist:joist', 'mz-wall:wall', 'mz-rhand:rHand'].forEach((pair) => {
    const [id, key] = pair.split(':');
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', () => { MZ[key] = el.checked; mzSave(); mzRenderOut(); });
  });

  const chip = (sel, key, attr, val, cb) => {
    document.querySelectorAll(`${sel} [${attr}]`).forEach((b) => {
      b.addEventListener('click', () => {
        MZ[key] = b.getAttribute(attr);
        mzSave();
        document.querySelectorAll(`${sel} .chip-btn`).forEach((x) => x.classList.toggle('on', x === b));
        if (cb) cb();
        mzRenderOut();
      });
    });
  };
  chip('#mz-substrate', 'substrate', 'data-sub');
  chip('#mz-tboard', 'tBoard', 'data-board');
  chip('#mz-tjoist', 'tJoist', 'data-joist');
  chip('#mz-tdir', 'tDir', 'data-dir');
  chip('#mz-rprofile', 'rProfile', 'data-prof', null, () => {
    // opomba o profilu se osveži skupaj s pogledom
    const note = document.querySelector('#mz-rprofile + .hint');
    const p = MZ_PROFILES[MZ.rProfile];
    if (note && p) note.innerHTML = `${esc(p.note)} Največji razmik stebrov: <b>${p.maxPost} cm</b>.`;
  });
}

async function renderMontaza() {
  mzLoad();
  const view = document.getElementById('view');
  const body = MZ.tab === 'pogoji' ? mzPogojiHtml()
    : MZ.tab === 'terasa' ? mzTerasaHtml()
    : MZ.tab === 'ograja' ? mzOgrajaHtml()
    : mzFasadaHtml();

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Montaža</h2>
        <p>Preveri pogoje, izračunaj deske, letve in stebre ter si zapomni, kaj pri tej meri velja —
           po uradnih navodilih Roksala. Deluje tudi brez povezave.</p>
      </div>
      <div class="page-actions">
        <a class="btn btn-ghost" href="#/garancija">${icon('file', 15)} Garancijski list</a>
        <button class="btn btn-ghost" id="mz-print-top">${icon('printer', 15)} Natisni A4</button>
      </div>
    </div>
    <div class="chips mz-tabs" id="mz-tabs">
      ${MZ_TABS.map((t) => `<button class="chip-btn ${MZ.tab === t.key ? 'on' : ''}" data-tab="${t.key}">${icon(t.icon, 14)} ${t.label}</button>`).join('')}
    </div>
    <div class="card mz-card" id="mz-body">${body}</div>`;

  document.querySelectorAll('#mz-tabs [data-tab]').forEach((b) => {
    b.addEventListener('click', () => {
      MZ.tab = b.getAttribute('data-tab');
      mzSave();
      renderMontaza();
    });
  });
  const pb = document.getElementById('mz-print-top');
  if (pb) pb.onclick = mzPrint;
  mzBind();
  mzRenderOut();
}
