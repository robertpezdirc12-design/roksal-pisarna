/* ─── Roksal · Delavnica (v2.0) ──────────────────────────────────────────────
   Parametrični načrt izdelka: iz nekaj mer nastane delavniška risba A4 z
   razrezno listo (dolžine, kosi, masa, odpad) in količinami za ponudbo.
   Zasnovano po načelu CAD60: risba ni narisana, ampak izračunana iz modela.  */

// ── register profilov (masa na meter, cena, dolžina palice) ──────────────────
const WS_P = {
  // v3.22: mere in dolžine palic usklajene s programom na roksal.com
  // (ključi ostanejo enaki, da se shranjena dela in modeli ne prelomijo)
  deska140: { code: 'D150', name: 'Deska WoodCore 150×25', kgm: 5.0, eurM: 13.7, stock: 4000 },
  deska90:  { code: 'D90',  name: 'Deska WoodCore 90×25',  kgm: 3.0, eurM: 9.4,  stock: 3000 },
  letva60:  { code: 'Z45',  name: 'Zaključna letev 45×55', kgm: 2.0, eurM: 8.5, stock: 4000 },
  steber68: { code: 'S68',  name: 'Alu steber 68×68 (barvan)', kgm: 3.2, eurM: 12.6, stock: 3000 },
  nosilec:  { code: 'P40',  name: 'Podložna letev 40×30 (2200 mm)', kgm: 1.0, eurM: 6.2, stock: 2200 },
  aluProfil:{ code: 'AC20', name: 'Alu cev 20×60×2 (kubo, podkonstrukcija)', kgm: 1.6, eurM: 9.4, stock: 6000 },
  // profili za ograje in fasade (v3.22) — za izračun in ponudbo izdelka
  romb67:   { code: 'RM67', name: 'Deska ROMB 67×26 (z alu cevjo, 5800)', kgm: 2.2, eurM: 11.0, stock: 5800 },
  polna128: { code: 'PL128',name: 'Polna deska 128×16,5 (2200)', kgm: 3.6, eurM: 12.5, stock: 2200 },
  polna100: { code: 'PL100',name: 'Polna deska 100×12 (5800)', kgm: 2.1, eurM: 9.2,  stock: 5800 },
  polna57:  { code: 'PL57', name: 'Polna deska 57×32 (5800)', kgm: 2.2, eurM: 10.4, stock: 5800 },
  kubo80:   { code: 'KB80', name: 'Deska KUBO 80×42 (z alu cevjo, 5800)', kgm: 3.1, eurM: 13.0, stock: 5800 },
  rocaj92:  { code: 'R92',  name: 'Ročaj WoodCore 92×45 (5800)', kgm: 3.4, eurM: 14.2, stock: 5800 },
  morala46: { code: 'ML46', name: 'Macesnova morala 40×60 (fasada)', kgm: 1.4, eurM: 5.2, stock: 4000 },
  // vijaki: vsak detajl ima svoj vijak in svoj sveder
  vijak39:  { code: 'V39',  name: 'Kniping vijak inox 3,9×32 (skrito, romb)', kgm: 0, eurKos: 0.24 },
  vijak50:  { code: 'V50',  name: 'Vijak inox 5,0×50 (vidno)', kgm: 0, eurKos: 0.28 },
  vijak42:  { code: 'V42',  name: 'Vijak inox 4,2×25 (ročaj, letve)', kgm: 0, eurKos: 0.16 },
  vijak60:  { code: 'T67',  name: 'Turbo vijak za beton 6,7×80', kgm: 0, eurKos: 0.55 },
  sv32:     { code: 'SV32', name: 'Sveder 3,2 mm (skozi alu / romb)', kgm: 0, eurKos: 2.4 },
  sv42:     { code: 'SV42', name: 'Sveder 4,2 mm (luknja v rombu)', kgm: 0, eurKos: 2.6 },
  sv50:     { code: 'SV50', name: 'Sveder 5,0 mm (vidno, ročaj)', kgm: 0, eurKos: 2.8 },
  sv60:     { code: 'SV60', name: 'Sveder 6,0 mm (polna deska)', kgm: 0, eurKos: 3.1 },
  spona:    { code: 'SP',   name: 'Spona za desko', kgm: 0, eurKos: 0.45 },
  pritrdilo:{ code: 'PK',   name: 'Pritrdilni komplet za steber', kgm: 0, eurKos: 9.5 },
  distancnik:{code: 'DS',   name: 'Distančnik podkonstrukcije', kgm: 0, eurKos: 1.1 },
  kotnik:   { code: 'LK',   name: 'L-kotnik inox (romb, skrito)', kgm: 0, eurKos: 1.9 },
  klip:     { code: 'KL',   name: 'Fasadni klip (skrito vijačenje)', kgm: 0, eurKos: 0.6 },
  // v3.65: obešala za napušč — količina gre v razrez in na pakirno listo;
  // cena je ŽE v postavki »Nosilci in obešala (m²)«, zato tu 0 € (brez dvojnega
  // štetja v ponudbi)
  obesalo:  { code: 'OB',   name: 'Obešalo za napušč (nastavljivo)', kgm: 0, eurKos: 0 },
};

// ── v3.22: pravila pritrditve (vir: roksal.com in navodila WoodCore) ─────────
// Vsako pritrdilo ima kodo (V1 … V6), ki je enaka na risbi, v tabeli in v legendi.
const WS_FXL = {
  V1: { code: 'V1', sym: 'clip',    label: 'Spona + inox vijak 3,9×32', where: 'stik deska × podložna letev', step: 'na vsakem križišču', drill: 'predvrtaj 3,2 mm', material: 'spona' },
  V2: { code: 'V2', sym: 'screw',   label: 'Inox vijak 4,2×25',          where: 'zaključna letev / letve',     step: 'na 30 cm',             drill: 'predvrtaj 3,2 mm', material: 'vijak42' },
  V3: { code: 'V3', sym: 'anchor',  label: 'Turbo vijak 6,7×80',         where: 'podložna letev → beton',      step: 'na vsakem stiku letve', drill: 'predvrtaj 6,0 mm', material: 'vijak60' },
  V4: { code: 'V4', sym: 'screw',   label: 'Inox vijak 4,5×40',          where: 'deska → steber (vidno)',      step: 'vsak steber, 3 cm od roba', drill: 'luknja +1 mm', material: 'vijak50' },
  V5: { code: 'V5', sym: 'screw',   label: 'Inox vijak 4,2×25',          where: 'ročaj → nosilna cev',         step: 'na 50 cm',             drill: 'luknja 1 mm večja', material: 'vijak42' },
  V6: { code: 'V6', sym: 'clip',    label: 'Fasadni klip + vijak 4,5×40', where: 'deska → morala',             step: 'na vsaki morali',      drill: 'predvrtaj 3,2 mm', material: 'vijak50' },
  V7: { code: 'V7', sym: 'bracket', label: 'L-kotnik + kniping vijak 3,9', where: 'steber → romb (skrito)',     step: 'levo in desno na steber', drill: '3,2 → 4,2–4,5 mm', material: 'vijak39' },
};

const wsFx = (k) => WS_FXL[k] || { code: k, label: '', where: '', step: '', drill: '', sym: 'screw' };

// simbol pritrdila na risbi (majhen, berljiv tudi v tisku)
function wsFxSym(kind, x, y, r = 2.1) {
  const c = '#b45309';
  const cx = Number(x).toFixed(2), cy = Number(y).toFixed(2);
  if (kind === 'clip') return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c}" opacity="0.85"/>`;
  if (kind === 'screw') return `<g stroke="${c}" stroke-width="0.7" fill="none"><circle cx="${cx}" cy="${cy}" r="${r}"/><line x1="${(+cx - r / 2).toFixed(2)}" y1="${(+cy - r / 2).toFixed(2)}" x2="${(+cx + r / 2).toFixed(2)}" y2="${(+cy + r / 2).toFixed(2)}"/></g>`;
  if (kind === 'anchor') return `<polygon points="${(+cx).toFixed(2)},${(+cy - r).toFixed(2)} ${(+cx + r).toFixed(2)},${(+cy + r).toFixed(2)} ${(+cx - r).toFixed(2)},${(+cy + r).toFixed(2)}" fill="none" stroke="${c}" stroke-width="0.7"/>`;
  if (kind === 'bracket') return `<rect x="${(+cx - r).toFixed(2)}" y="${(+cy - r).toFixed(2)}" width="${(2 * r).toFixed(2)}" height="${(2 * r).toFixed(2)}" fill="none" stroke="${c}" stroke-width="0.7"/>`;
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${c}" stroke-width="0.7"/>`;
}

// v3.22: širina deske se pripne na širino, ki jo profil res ima v ceniku
// (150 terasa, 128/100/57 polne, 67 romb, 90 ozka) — da risba in razrez ne
// računata z mero, ki je ni na zalogi
const WS_BOARD_W = [57, 67, 90, 100, 128, 150];
function wsSnapBoardW(v) {
  const n = Number(v) || 150;
  const hit = WS_BOARD_W
    .filter((x) => Math.abs(x - n) <= 12)
    .sort((a, b) => Math.abs(a - n) - Math.abs(b - n))[0];
  return hit || n;   // najbližja zaloga; 140 → 150 (ne 128)
}

const WS_SYSTEMS = {
  ograja: {
    label: 'Ograja', kind: 'fence',
    dims: { l: 'Dolžina ograje (cm)', h: 'Višina ograje (cm)', s: 'Razmik stebrov (cm)' },
    defaults: { length_cm: 1800, height_cm: 110, post_spacing: 120, board_w: 150, board_gap: 8, post_size: 68, board_dir: 'vzdolz', support: 'ravne', trough: 'ne' },
    montaza: { unit: 'm', price: 45 },
  },
  terasa: {
    label: 'Terasa', kind: 'deck',
    dims: { l: 'Dolžina (cm)', h: 'Globina (cm)', s: 'Razmik nosilcev (cm)' },
    defaults: { length_cm: 600, height_cm: 400, post_spacing: 35, board_w: 150, board_gap: 5, post_size: 30, board_dir: 'vzdolz' },
    montaza: { unit: 'm²', price: 25 },
  },
  fasada: {
    label: 'Fasada', kind: 'wall',
    dims: { l: 'Širina (cm)', h: 'Višina (cm)', s: 'Razmik podkonstrukcije (cm)' },
    defaults: { length_cm: 800, height_cm: 300, post_spacing: 50, board_w: 150, board_gap: 6, post_size: 40, board_dir: 'pokoncno' },
    montaza: { unit: 'm²', price: 28 },
  },
  pregradna: {
    label: 'Pregradna stena', kind: 'wall',
    dims: { l: 'Širina (cm)', h: 'Višina (cm)', s: 'Razmik pokončnikov (cm)' },
    defaults: { length_cm: 400, height_cm: 220, post_spacing: 120, board_w: 150, board_gap: 6, post_size: 60, board_dir: 'pokoncno' },
    montaza: { unit: 'm²', price: 30 },
  },
  stopnice: {
    label: 'Stopnice', kind: 'stairs',
    dims: { l: 'Širina stopnic (cm)', h: 'Število stopnic', s: 'Višina stopnice (cm)' },
    defaults: { length_cm: 100, height_cm: 5, post_spacing: 17, board_w: 150, board_gap: 5, post_size: 60, board_dir: 'vzdolz', tread_cm: 30 },
    montaza: { unit: 'm', price: 140 },
  },
  klop: {
    label: 'Klop', kind: 'bench',
    dims: { l: 'Dolžina klopa (cm)', h: 'Višina sedišča (cm)', s: 'Globina sedišča (cm)' },
    defaults: { length_cm: 200, height_cm: 45, post_spacing: 45, board_w: 150, board_gap: 5, post_size: 60, board_dir: 'vzdolz', back_cm: 28 },
    montaza: { unit: 'm', price: 55 },
  },
  napusc: {
    label: 'Napušč / strop', kind: 'deck',
    dims: { l: 'Dolžina (cm)', h: 'Globina (cm)', s: 'Razmik nosilcev (cm)' },
    // v3.66: nagib — napušč pada stran od hiše, da voda ne teče nazaj po steni
    defaults: { length_cm: 500, height_cm: 250, post_spacing: 40, board_w: 150, board_gap: 5, post_size: 30, board_dir: 'vzdolz', pad_pct: 2 },
    montaza: { unit: 'm²', price: 30 },
    padDefault: 2,
  },
};
const wsSys = (k) => WS_SYSTEMS[k] || WS_SYSTEMS.ograja;
const wsDefaults = (k) => ({ ...wsSys(k).defaults });

const WS_STATUS = {
  osnutek: { label: 'Osnutek', cls: 'b-gray' },
  izdan: { label: 'Izdan delavnici', cls: 'b-blue' },
  izdelava: { label: 'V izdelavi', cls: 'b-amber' },
  zakljucen: { label: 'Zaključen', cls: 'b-green' },
};

// ── v3.16: razrez po pravilih žage ──────────────────────────────────────────
// Debelina lista (kerf) se odšteje pri vsakem rezu — brez tega je kos, ki se
// prilega "točno do konca palice", v delavnici 3 mm prekratek.
const WS_KERF = 3.2;      // mm — 2,5 ročna žaga / 3,2 mizna in panelna / 4,0 panelna z širokim listom
const WS_REMNANT = 400;   // mm — odrezek, ki se shrani in porabi naprej (< 400 mm gre v odpad)
const WS_WASTE_MAX = 12;  // % — ciljna meja odpadka (best-fit + odrezki)

// ── v3.17: pravila pritrdil (en vir resnice za delavnico in Montažo) ─────────
// Terasa/ograja: sponke po geometriji — (vrst - 1) × število nosilcev + 2 na vrsto
// (enako kot montaza.js:141–142, kar da 20–22 kos/m² pri 5 mm reži in letvah 400 mm).
const WS_FIX = {
  sponaPerRowEnd: 2,      // zaključna sponka na vsakem koncu vrste
  screwPerSpona: 1,       // 1 inox vijak na sponko
  screwPerBoardSupport: 2,// ograja: 2 vijaka na desko na vsak steber (zgoraj/spodaj)
  handrailSpacingMm: 500, // ročaj: vijak na vsakih 50 cm
  reserve: 0.03,          // 3 % rezerve na drobni material (izguba, padci)
  holesPerDrill: 70,      // 1 sveder ≈ 70 vrtin (alu/kompozit)
};
const wsFixQty = (qty) => Math.ceil(qty * (1 + WS_FIX.reserve));

// kje gre katero pritrdilo in s katerim svedrom (vir: navodila proizvajalca)
const WS_FIXINFO = {
  vijak39: { where: 'skrit spoj pri rombu (skozi alu cev)', drill: '3,2 mm + luknja 4,2–4,5 mm' },
  vijak50: { where: 'vidno vijačenje (polna deska, fasada)', drill: '6,0 mm (1 mm več od vijaka)' },
  vijak42: { where: 'ročaj in zaključne letve (na 50 cm)', drill: '5,0 mm' },
  vijak60: { where: 'podkonstrukcija / sidranje v podlago', drill: '8,0 mm' },
  spona:   { where: 'terasa — spoj med dvema deskama', drill: 'vijak 3,9×32 skozi spono' },
  pritrdilo:{ where: 'pritrdilni komplet stebra', drill: 'po navodilih kompleta' },
  distancnik:{ where: 'podkonstrukcija — distančnik pod nosilcem', drill: '—' },
};
const wsFixInfo = (k) => WS_FIXINFO[k] || { where: '—', drill: '—' };
// koda pritrdila na risbi (V1 … V7) za material iz razrezne liste
const wsCodeFor = (matKey) => {
  const hit = Object.keys(WS_FXL).find((f) => WS_FXL[f].material === matKey);
  return hit ? WS_FXL[hit].code : '';
};

// ── v3.26: pravila montaže + pakiranja + naročilo ───────────────────────────
// Vir pravil: roksal.com (pogosta vprašanja) in navodila WoodCore. Pravila
// preverjajo OBJAVLJENA montažna pravila — niso statični izračun in ne
// nadomeščajo odgovornega projektanta.
const WS_GAP = { fence: [5, 30], deck: [3, 8], wall: [6, 10], stairs: [5, 30], bench: [3, 10] };
const WS_POST_MAX = { precna: 145, pokoncna: 200 };
const WS_DECK_JOIST = [33, 38];   // cm — dovoljen razmik nosilcev (priporočilo 33–35)
const WS_WALL_MORALE = 75;        // cm — macesnova morala pri fasadi
const WS_FACADE_SPACING = { polna100: 50, romb67: 80, kubo80: 100 };

function wsRules(d, m) {
  const out = [];
  const add = (code, label, ok, text, rule) => out.push({ code, label, ok, text, rule });
  const kind = m.kind || 'fence';
  const gap = Number(d.board_gap) || 0;
  const S = Math.round(Number(d.post_spacing) || 0);

  // R1 — reža med deskami (raztezanje WPC)
  const lim = WS_GAP[kind] || WS_GAP.fence;
  add('R1', 'Reža med deskami', gap >= lim[0] && gap <= lim[1],
    `Vnešeno ${gap} mm; dovoljeno ${lim[0]}–${lim[1]} mm.`,
    'Ograja 0,5–3 cm · terasa 3–8 mm · fasada 6–10 mm.');

  if (kind === 'fence') {
    // R2 — razmak stebrov glede na smer desk
    const dir = m.vertical ? 'pokoncna' : 'precna';
    const maxS = WS_POST_MAX[dir];
    add('R2', `Razmak stebrov (${m.vertical ? 'pokončna' : 'prečna'} postavitev)`, S <= maxS,
      `Stebri na ${S} cm; največ ${maxS} cm.`,
      'Prečna postavitev 133–145 cm · pokončna 200 cm.');

    // R3 — ročaj: vijačenje in odvod kondenza
    add('R3', 'Ročaj — vijačenje in kondenz', true,
      'V5 na vsakih 50 cm od zgoraj navzdol; v spodnjo steno ročaja zvrtaj luknje Ø5 na 50 cm za odvod kondenza.',
      'Lepljenje ročaja ni dovoljeno (raztezanje materiala); spoj naj bo do 4 m.');

    // R4 — romb in skrito vijačenje
    const skrito = Number(m.bw) <= 70;
    add('R4', 'Romb in skrito vijačenje', true,
      skrito
        ? `ROMB ${m.bw} mm: vijačenje samo skozi alu cev (SV32 → luknja 4,2 mm), zunaj L-kotnik.`
        : `Deska ${m.bw} mm: obvezno vidno vijačenje skozi desko; notranje vijačenje ni dovoljeno.`,
      'Notranje vijačenje dovoljeno samo pri ROMB in KUBO (imata alu cev).');

    // R5 — podlaga
    if (d.support === 'okrogle') {
      add('R5', 'Podlaga za pritrditev', false,
        'Montaža na okrogle cevi NI dovoljena — WPC potrebuje ravno pritrdilno površino.',
        'Če so cevi okrogle, je treba dodati ravne nosilce ali novo konstrukcijo.');
    } else {
      add('R5', 'Podlaga za pritrditev', true,
        'Ravne pritrdilne površine (pravokotne cevi, letve) — pogoj za pritrditev desk.', '');
    }

    // R6 — korita
    if (d.trough === 'da') {
      add('R6', 'Korito na ograji', true,
        'Za korito pripravi kovinsko konstrukcijo v razmaku 70 cm.',
        'Korito se ne pritrjuje na WPC deske, ampak na svojo konstrukcijo.');
    }
  }

  if (kind === 'deck') {
    add('R2', 'Razmik nosilcev', S >= 33 && S <= WS_DECK_JOIST[1],
      `Nosilci na ${S} cm; priporočilo 33–35 cm, dovoljeno do ${WS_DECK_JOIST[1]} cm.`,
      'Gostejši nosilci preprečijo zvijanje desk; pri 40 cm se deska sčasoma posede.');
  }

  if (kind === 'wall') {
    add('R2', 'Razmik podkonstrukcije', S <= WS_WALL_MORALE,
      `Podkonstrukcija na ${S} cm; pri macesnovi morali do ${WS_WALL_MORALE} cm.`,
      'Fasadni profili WoodCore: polna 100 → 50 cm, ROMB → 80 cm, KUBO → 100 cm.');
  }

  return out;
}

// ── pakiranja drobnega materiala ───────────────────────────────────────────
// OPOMBA: velikosti pakiranj so PREDPOSTAVKA (200/100, 50/25 …). V aplikaciji
// so označene z † in jih je treba potrditi pri dobavitelju, preden se uporabijo
// za resnično naročilo.
// Predlagani razmiki (cm) za monterja: aplikacija ponudi standard, monter izbere.
// `ok` je vrednost, ki jo aplikacija nastavi sama (predlog); `list` so hitre izbire.
const WS_SPACING_PRESET = {
  terasa: { ok: 35, list: [33, 35, 38, 40], note: 'Predlog 35 cm. Priporočilo 33–35 cm, dovoljeno do 38 cm; 40 cm = opozorilo.' },
  ograja: { ok: 133, list: [120, 133, 145], note: 'Predlog 133 cm. Prečno 133–145 cm, pokončno do 200 cm.' },
  fasada: { ok: 50, list: [50, 80, 100], note: 'Predlog 50 cm (polna deska). Romb do 80 cm, Kubo do 100 cm.' },
  napusc: { ok: 35, list: [33, 35, 40], note: 'Predlog 35 cm. Priporočilo 33–35 cm, dovoljeno do 38 cm.' },
};

const WS_PACK = {
  spona:     { pack: 200, half: 100 },
  vijak39:   { pack: 200, half: 100 },
  vijak42:   { pack: 200, half: 100 },
  // v3.71: vijak 5,0×50 je v registru materiala pakiran po 100 (V50-100), zato
  // Delavnica ne sme več računati paketov po 200 in ne nudi polovičk — iste
  // številke kot v naročilnici (804 kos → 9 × 100)
  vijak50:   { pack: 100, half: 100 },
  vijak60:   { pack: 50,  half: 25 },
  kotnik:    { pack: 50,  half: 25 },
  distancnik:{ pack: 50,  half: 25 },
  klip:      { pack: 100, half: 50 },
  pritrdilo: { pack: 10,  half: 5 },
  // v3.70: obešala se kupijo v paketih po 50 kosov († predpostavka, enaka kot
  // pri drugih pakiranjih — potrdi pri dobavitelju); 45 kosov = 1 paket
  obesalo:   { pack: 50,  half: 25 },
};

// najmanjše naročilo, ki pokrije količino (velika + pol pakiranja)
function wsPacks(qty, key) {
  const q = Math.max(0, Math.ceil(Number(qty) || 0));
  if (!q) return { qty: 0, order: 0, packs: [], text: '—' };
  const p = WS_PACK[key];
  if (!p) return { qty: q, order: q, packs: [{ n: q, size: 1 }], text: `${q} kos` };
  const maxFull = Math.ceil(q / p.pack) + 1;
  let best = null;
  // od največjih pakiranj navzdol: pri enaki količini zmaga polno pakiranje
  for (let full = maxFull; full >= 0; full--) {
    for (let halfN = 0; halfN <= 2; halfN++) {
      const order = full * p.pack + halfN * p.half;
      if (order < q) continue;
      const packs = [];
      if (full) packs.push({ n: full, size: p.pack });
      if (halfN) packs.push({ n: halfN, size: p.half });
      if (!best || order < best.order) {
        best = { qty: q, order, packs, text: `${packs.map((x) => `${x.n} × ${x.size}`).join(' + ')}${packs.length ? ` (${order} kos)` : ''}` };
      }
    }
  }
  return best || { qty: q, order: q, packs: [], text: `${q} kos` };
}

// naročilo: palice po merah + drobni material po pakiranjih + svedri
function wsOrder(m) {
  const lines = [];
  Object.keys(m.bars || {}).forEach((k) => {
    const b = m.bars[k];
    const prof = b.profile || {};
    if (prof.eurKos != null) {
      const pk = wsPacks(b.totalPieces, k);
      lines.push({ code: prof.code, name: prof.name, qty: pk.qty, order: pk.order, packs: pk.packs, packText: pk.text, minor: true, assumed: !!WS_PACK[k] });
    } else {
      lines.push({ code: prof.code, name: prof.name, qty: b.barsCount, order: b.barsCount, packs: [], packText: `${b.barsCount} × palica`, minor: false, assumed: false });
    }
  });
  (m.drills || []).forEach((dr) => {
    lines.push({ code: WS_P[dr.key].code, name: WS_P[dr.key].name, qty: dr.qty, order: dr.qty, packs: [], packText: `${dr.qty} kos`, minor: true, assumed: false });
  });
  return lines;
}

// ── v3.34: DETAJL B — skupni rez glava–rep (2D, brez 3D) ────────────────────
// Dve letvi položeni druga za drugo: en prehod rezila odreže oba 45° zaključka.
// Kos 2 po rezu obrnemo — dobimo zrcalni zaključek za drugi krak vogala.
function wsDetailB(x, y, w, h, m) {
  const F = 'font-family="Inter, system-ui, sans-serif"';
  const ink = '#1c1917', mut = '#57534e', acc = '#b45309';
  const sc = m.sharedCuts || {};
  let g = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fcfbf9" stroke="#d6d2cc"/>`;
  g += `<text x="${x + 8}" y="${y + 14}" ${F} font-size="8.4" font-weight="700" fill="${mut}">DETAIL B · skupni rez glava–rep (45°)</text>`;
  // letev v tlorisu: dva kosa položena glava–rep, med njima en prehod rezila
  const x0 = x + 12, T0 = y + 36, bw = 20;
  const len = Math.min(160, Math.max(96, w * 0.36));
  const s2 = Math.round(bw * 0.55);                 // vodoravni zamik poševnega reza
  const kerf = 7;                                   // rezerva za rez (grafično poudarjena)
  const xm = x0 + Math.round(len * 0.56);           // konec prvega kosa (na poševnem rezu)
  const xe = x0 + len;                              // konec drugega kosa
  g += `<polygon points="${x0},${T0} ${xm},${T0} ${xm + s2},${T0 + bw} ${x0},${T0 + bw}" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.6"/>`;
  g += `<polygon points="${xm + kerf},${T0} ${xe},${T0} ${xe},${T0 + bw} ${xm + s2 + kerf},${T0 + bw}" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.6"/>`;
  // en rez skozi oba kosa
  g += `<line x1="${xm}" y1="${T0 - 4}" x2="${xm + s2 + kerf}" y2="${T0 + bw + 4}" stroke="${acc}" stroke-width="1.4" stroke-dasharray="4 2"/>`;
  g += `<text x="${xm + s2 / 2 + kerf / 2 + 4}" y="${T0 - 7}" ${F} font-size="6.8" font-weight="700" fill="${acc}">EN REZ</text>`;
  g += `<text x="${x0}" y="${T0 + bw + 12}" ${F} font-size="6.8" fill="${mut}">kos 1 · ${sc.w || 45} × 55</text>`;
  g += `<text x="${xm + kerf + 12}" y="${T0 + bw + 12}" ${F} font-size="6.8" fill="${mut}">kos 2 · obrni ↻</text>`;
  g += `<text x="${x0}" y="${T0 + bw + 22}" ${F} font-size="6.8" fill="${mut}">rezerva za rez ${String(sc.kerf || 3.2).replace('.', ',')} mm</text>`;
  // desno: kaj to pomeni za ta načrt
  const tx = x0 + len + 30;
  g += `<text x="${tx}" y="${T0 + 4}" ${F} font-size="7.4" font-weight="700" fill="${ink}">${sc.cornersTxt} × 2 letvi = ${sc.pairsTxt}</text>`;
  g += `<text x="${tx}" y="${T0 + 15}" ${F} font-size="7.2" fill="${mut}">${sc.cutsTxt} (iz ${sc.cutsTotal})</text>`;
  g += `<text x="${tx}" y="${T0 + 26}" ${F} font-size="7.2" fill="${mut}">≈ ${sc.savedMm} mm manj odpada</text>`;
  g += `<text x="${tx}" y="${T0 + 37}" ${F} font-size="7.2" fill="${mut}">≈ ${sc.savedSec} s manj žaganja</text>`;
  g += `<text x="${tx}" y="${T0 + 50}" ${F} font-size="6.6" font-weight="700" fill="${acc}">količine palic se ne spremenijo</text>`;
  g += `<text x="${tx}" y="${T0 + 59}" ${F} font-size="6.6" fill="${mut}">prihranjen material ostane kot ostanek</text>`;
  return g;
}

// ── v3.33: Excel z živimi formulami (brez knjižnic in brez strežnika) ──────
// XLSX = zip z XML. Zip pišemo sami (brez stiskanja), zato datoteka nastane tudi
// na terenu brez povezave. Vsote so formule, ne prepisane številke.
const WS_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function wsCrc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = WS_CRC[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function wsZip(files) {
  const enc = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  files.forEach((f) => {
    const nameB = enc.encode(f.name);
    const dataB = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const crc = wsCrc32(dataB);
    const local = new Uint8Array(30 + nameB.length);
    const dv = new DataView(local.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);          // različica
    dv.setUint16(6, 0x0800, true);      // imena v UTF-8
    dv.setUint16(8, 0, true);           // brez stiskanja
    dv.setUint16(10, 0, true);          // ura
    dv.setUint16(12, 0x21, true);       // datum (1980-01-01)
    dv.setUint32(14, crc, true);
    dv.setUint32(18, dataB.length, true);
    dv.setUint32(22, dataB.length, true);
    dv.setUint16(26, nameB.length, true);
    dv.setUint16(28, 0, true);
    local.set(nameB, 30);
    parts.push(local, dataB);
    const cd = new Uint8Array(46 + nameB.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x21, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataB.length, true);
    cv.setUint32(24, dataB.length, true);
    cv.setUint16(28, nameB.length, true);
    cv.setUint32(42, offset, true);
    cd.set(nameB, 46);
    central.push(cd);
    offset += local.length + dataB.length;
  });
  const cdSize = central.reduce((a, x) => a + x.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  const all = parts.concat(central, [end]);
  const total = all.reduce((a, x) => a + x.length, 0);
  const out = new Uint8Array(total);
  let p = 0;
  all.forEach((x) => { out.set(x, p); p += x.length; });
  return out;
}
const wsXmlEsc = (v) => String(v == null ? '' : v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function wsColName(n) {
  let s2 = '';
  let x = n;
  while (x > 0) { const r = (x - 1) % 26; s2 = String.fromCharCode(65 + r) + s2; x = Math.floor((x - 1) / 26); }
  return s2;
}
// rows: [[{v, f, s, t}] ...] — v = vrednost, f = formula (brez =), s = slog
function wsSheetXml(rows, cols) {
  const body = rows.map((cells, ri) => {
    const r = ri + 1;
    const cs = cells.map((c, ci) => {
      if (!c) return '';
      const ref = wsColName(ci + 1) + r;
      const st = c.s ? ` s="${c.s}"` : '';
      if (c.f) {
        return `<c r="${ref}"${st}><f>${wsXmlEsc(c.f)}</f>${c.v != null ? `<v>${c.v}</v>` : ''}</c>`;
      }
      if (c.v == null || c.v === '') return `<c r="${ref}"${st}/>`;
      if (c.t === 'str' || typeof c.v === 'string') return `<c r="${ref}"${st} t="inlineStr"><is><t>${wsXmlEsc(c.v)}</t></is></c>`;
      return `<c r="${ref}"${st}><v>${c.v}</v></c>`;
    }).join('');
    return `<row r="${r}">${cs}</row>`;
  }).join('');
  const colXml = cols ? `<cols>${cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"/></sheetViews>${colXml}<sheetData>${body}</sheetData></worksheet>`;
}
const WS_XL_STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="0.0%"/><numFmt numFmtId="166" formatCode="#,##0"/></numFmts>
<fonts count="4">
<font><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="14"/><color rgb="FF1F3D2B"/><name val="Calibri"/></font>
<font><sz val="9"/><color rgb="FF57534E"/><name val="Calibri"/></font>
</fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFEDEAE4"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>
<border><left/><right/><top style="thin"><color rgb="FF9C948C"/></top><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="8">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

// sestavi .xlsx: Razrez (postavke s formulami) + Povzetek (vsote kot formule)
function wsXlsxBlob(row, model, opt = {}) {
  const rev = Number(row.rev) || 1;
  const dt = new Date();
  const date = `${dt.getDate()}. ${dt.getMonth() + 1}. ${dt.getFullYear()}`;
  const sys = wsSys(row.system);
  const keys = Object.keys(model.bars).filter((k) => !model.bars[k].minor);
  const minor = Object.keys(model.bars).filter((k) => model.bars[k].minor);

  const rows1 = [];
  rows1.push([{ v: 'ROKSAL d.o.o. · WPC WOODCORE', s: 5 }]);
  rows1.push([{ v: 'Ljubljanska cesta 24, 4000 Kranj · 04 201 55 20 · info@roksal.si', s: 7 }]);
  rows1.push([]);
  rows1.push([{ v: `Razrezna lista — ${row.title || 'načrt'}`, s: 1 }]);
  rows1.push([{ v: `${sys.label} · R${rev} · ${date} · rez ${String(WS_KERF).replace('.', ',')} mm`, s: 7 }]);
  // v3.40: stanje načrta je tudi v datoteki — da se razrezna lista osnutka ne zamenja s potrjeno
  rows1.push([{ v: 'Stanje: ' + wsPaperShort(row, model) + ((opt && opt.snap) ? ' · podatki iz posnetka ob potrditvi' : ' · živi izračun'), s: 7 }]);
  ((opt && opt.drift) || []).forEach((d) => {
    rows1.push([{ v: `Sprememba od izdaje: ${d.label} ${d.was} → ${d.now}`, s: 7 }]);
  });
  // v3.67: nagib v glavi razrezne liste (ista vrstica kot na tisku)
  wsSlopeLines(model).forEach((line) => rows1.push([{ v: line, s: 7 }]));
  rows1.push([]);
  const head = ['Koda', 'Profil', 'Dolžina (mm)', 'Kosov', 'Skupaj (m)', 'Masa (kg/m)', 'Masa (kg)', 'Cena (€/m)', 'Vrednost (€)'];
  rows1.push(head.map((h) => ({ v: h, s: 3 })));
  let r = rows1.length;              // 1-based številka vrstice = dolžina
  const firstData = r + 1;
  keys.forEach((k) => {
    const b = model.bars[k];
    b.pieces.forEach((p) => {
      r++;
      rows1.push([
        { v: b.profile.code, s: 0 },
        { v: b.profile.name, s: 0 },
        { v: Math.round(p.len), s: 6 },
        { v: p.qty, s: 6 },
        { f: `C${r}/1000*D${r}`, v: Math.round((p.len / 1000) * p.qty * 1000) / 1000, s: 2 },
        { v: b.profile.kgm || 0, s: 2 },
        { f: `E${r}*F${r}`, v: Math.round((p.len / 1000) * p.qty * (b.profile.kgm || 0) * 100) / 100, s: 2 },
        { v: b.profile.eurM || 0, s: 2 },
        { f: `E${r}*H${r}`, v: Math.round((p.len / 1000) * p.qty * (b.profile.eurM || 0) * 100) / 100, s: 2 },
      ]);
    });
  });
  const lastData = r;
  minor.forEach((k) => {
    const b = model.bars[k];
    r++;
    rows1.push([
      { v: b.profile.code, s: 0 },
      { v: b.profile.name, s: 0 },
      { v: '', s: 0 },
      { v: b.totalPieces, s: 6 },
      { v: '', s: 0 },
      { v: '', s: 0 },
      { v: '', s: 0 },
      { v: b.profile.eurKos || 0, s: 2 },
      { f: `D${r}*H${r}`, v: Math.round((b.totalPieces || 0) * (b.profile.eurKos || 0) * 100) / 100, s: 2 },
    ]);
  });
  const lastAll = r;
  r += 1;
  rows1.push([
    { v: 'Skupaj', s: 1 },
    { v: '', s: 0 }, { v: '', s: 0 },
    { f: `SUM(D${firstData}:D${lastAll})`, v: model.piecesCount + (model.minorCount || 0), s: 6 },
    { f: `SUM(E${firstData}:E${lastAll})`, v: Math.round((model.usedMm / 1000) * 1000) / 1000, s: 2 },
    { v: '', s: 0 },
    { f: `SUM(G${firstData}:G${lastAll})`, v: Math.round(model.kg * 100) / 100, s: 2 },
    { v: '', s: 0 },
    { f: `SUM(I${firstData}:I${lastAll})`, v: Math.round(model.parts * 100) / 100, s: 2 },
  ]);
  const totalRow = r;

  const rows2 = [];
  rows2.push([{ v: 'Povzetek načrta', s: 5 }]);
  rows2.push([{ v: `${sys.label} · ${row.title || ''} · R${rev} · ${date}`, s: 7 }]);
  rows2.push([]);
  rows2.push([{ v: 'Postavka', s: 3 }, { v: 'Vrednost', s: 3 }, { v: 'Enota', s: 3 }]);
  const kv = [
    ['Kosov skupaj', { f: `'Razrez'!D${totalRow}`, v: model.piecesCount }, 'kos'],
    ['Kupljenih palic', { v: model.barsCount }, 'kos'],
    ['Dolžina kosov', { f: `'Razrez'!E${totalRow}`, v: Math.round(model.usedMm) / 1000, s: 2 }, 'm'],
    ['Izkoristek', { v: Math.round((model.yieldPct || 0) * 10) / 1000, s: 4 }, '%'],
    ['Uporabni ostanki', { v: Math.round(model.remnantMm) / 1000, s: 2 }, 'm'],
    ['Odpadek', { v: Math.round((model.scrapPct || 0) * 10) / 1000, s: 4 }, '%'],
    ['Material', { f: `'Razrez'!I${totalRow}`, v: Math.round(model.parts * 100) / 100, s: 2 }, '€'],
    ['Montaža', { v: Math.round(model.montaza.sum * 100) / 100, s: 2 }, '€'],
    ['Skupaj', { f: `B${rows2.length + 7}+B${rows2.length + 8}`, v: Math.round(model.total * 100) / 100, s: 2 }, '€'],
  ];
  kv.forEach(([label, cell, unit]) => {
    rows2.push([{ v: label, s: 0 }, cell, { v: unit, t: 'str', s: 7 }]);
  });
  // v3.67: nagib tudi v povzetku (Excel) — monter ga bere iz zadnjega lista
  if (model.slope && Number(model.slope.pct) > 0) {
    rows2.push([]);
    rows2.push([{ v: 'Nagib in padec', s: 3 }, { v: 'Vrednost', s: 3 }, { v: 'Enota', s: 3 }]);
    rows2.push([{ v: 'Nagib', s: 0 }, { v: Math.round(model.slope.pct * 100) / 100, s: 2 }, { v: '%', t: 'str', s: 7 }]);
    rows2.push([{ v: 'Padec na globini', s: 0 }, { v: Math.round(model.slope.dropCm * 10) / 10, s: 2 }, { v: 'cm', t: 'str', s: 7 }]);
    rows2.push([{ v: 'Globina (tek padea)', s: 0 }, { v: Math.round(model.slope.depthCm), s: 6 }, { v: 'cm', t: 'str', s: 7 }]);
    rows2.push([{ v: 'Kot', s: 0 }, { v: Math.round(model.slope.angleDeg * 100) / 100, s: 2 }, { v: '°', t: 'str', s: 7 }]);
    rows2.push([{ v: 'Višina ob steni', s: 0 }, { v: Math.round(model.slope.highCm * 10) / 10, s: 2 }, { v: 'cm', t: 'str', s: 7 }]);
    rows2.push([{ v: 'Višina na prostem robu', s: 0 }, { v: Math.round(model.slope.lowCm * 10) / 10, s: 2 }, { v: 'cm', t: 'str', s: 7 }]);
    if (model.slope.warn) rows2.push([{ v: 'Opozorilo', s: 0 }, { v: model.slope.warn, t: 'str', s: 7 }]);
  }
  rows2.push([]);
  rows2.push([{ v: 'Pakiranja in postavke so ocena; pakiranje je predpostavka (†) — potrdi pri dobavitelju.', s: 7 }]);

  const files = [
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>` },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>` },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="Razrez" sheetId="1" r:id="rId1"/><sheet name="Povzetek" sheetId="2" r:id="rId2"/></sheets>
<calcPr calcId="124519" fullCalcOnLoad="1"/></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>` },
    { name: 'xl/styles.xml', data: WS_XL_STYLES },
    { name: 'xl/worksheets/sheet1.xml', data: wsSheetXml(rows1, [9, 34, 13, 8, 11, 11, 11, 11, 12]) },
    { name: 'xl/worksheets/sheet2.xml', data: wsSheetXml(rows2, [26, 14, 8]) },
  ];
  return wsZip(files);
}

function wsDownloadXlsx(row, model, opt = {}) {
  try {
    const bytes = wsXlsxBlob(row, model, opt);
    const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = ('razrez-' + (row.title || 'nacrt')).replace(/[^\w\-čšžČŠŽ ]+/g, '').trim().replace(/\s+/g, '-') + '.xlsx';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Excel je prenesen — vsote so žive formule, ne prepisane številke.', 'ok');
  } catch (e) {
    toast('Prenosa ni mogoče pripraviti: ' + e.message, 'err');
  }
}

// ── v3.32: formule v merah in spoj kosov, daljših od palice ────────────────
// Polje v delavnici sprejme »=L/5+20« (L = dolžina, H = višina, S = razmik).
// Računamo le z + − × ÷ in oklepaji — nič eval(), nič dostopa do objekta.
function wsEvalFormula(expr, vars) {
  const src = String(expr || '').replace(/^=/, '').replace(/,/g, '.').replace(/\s+/g, '');
  if (!src) return null;
  let i = 0;
  const num = () => {
    const m = /^\d+(\.\d+)?/.exec(src.slice(i));
    if (!m) return null;
    i += m[0].length;
    return Number(m[0]);
  };
  const primary = () => {
    if (src[i] === '(') { i++; const v = sum(); if (src[i] === ')') i++; return v; }
    if (src[i] === '-') { i++; const v = primary(); return v == null ? null : -v; }
    if (src[i] === '+') { i++; return primary(); }
    const m = /^[A-Za-z]+/.exec(src.slice(i));
    if (m) {
      i += m[0].length;
      const k = m[0].toUpperCase();
      const v = vars && vars[k];
      return v == null ? null : Number(v);
    }
    return num();
  };
  const product = () => {
    let v = primary();
    if (v == null) return null;
    while (src[i] === '*' || src[i] === '/' || src[i] === '×' || src[i] === ':') {
      const op = src[i]; i++;
      const r = primary();
      if (r == null) return null;
      if (op === '/' || op === ':') { if (!r) return null; v /= r; } else v *= r;
    }
    return v;
  };
  const sum = () => {
    let v = product();
    if (v == null) return null;
    while (src[i] === '+' || src[i] === '-') {
      const op = src[i]; i++;
      const r = product();
      if (r == null) return null;
      v = op === '+' ? v + r : v - r;
    }
    return v;
  };
  const v = sum();
  if (v == null || i !== src.length || !isFinite(v)) return null;
  return Math.round(v * 100) / 100;
}

// Spoj kosa, daljšega od palice: prvi del = polna palica (ali poravnana s stebrom),
// zadnji = ostanek. Če poravnava ne doda dela, jo uporabimo — sicer enakomerna delitev.
function wsSplicePlan(len, stock, snap) {
  const L = Math.round(Number(len) || 0);
  const st = Math.round(Number(stock) || 0);
  if (!(L > st) || !(st > 0)) return { segs: [L], splices: [], snapped: false, same: true };
  const eqN = Math.ceil(L / st);
  const eqLen = Math.ceil(L / eqN);
  const equal = [];
  for (let i = 0; i < eqN; i++) equal.push(i === eqN - 1 ? Math.max(1, L - eqLen * (eqN - 1)) : eqLen);
  // poravnava: spoj pade na najbližji večkratnik razmika (steber), a ne krajši od 60 % palice
  const sn = Math.round(Number(snap) || 0);
  if (!(sn > 0)) return { segs: equal, splices: cum(equal), snapped: false, same: false };
  const out = [];
  let pos = 0;
  while (L - pos > st) {
    let cut = st;
    const near = Math.floor(st / sn) * sn;
    if (near >= st * 0.6 && near > 0) cut = near;
    out.push(cut);
    pos += cut;
  }
  out.push(L - pos);
  if (out.some((x) => !(x > 0) || x > st)) return { segs: equal, splices: cum(equal), snapped: false, same: false };
  if (out.length > equal.length) return { segs: equal, splices: cum(equal), snapped: false, same: false };
  return { segs: out, splices: cum(out), snapped: out.some((x, idx) => x !== equal[idx]), same: out.length === equal.length };
  function cum(arr) { const r = []; let a = 0; for (let k = 0; k < arr.length - 1; k++) { a += arr[k]; r.push(a); } return r; }
}

// ── v3.34: skupni rezi glava–rep pri 45° zaključkih (P2-6) ──────────────────
// Na vsakem vogalu lomljene ograje se zaključka letve stikata pod 45°. Če kosa
// položimo glava–rep, en prehod rezila odreže OBA zaključka: en rez manj in ena
// zagozda manj v odpad. Ker je to ocena za delavnico (ne 3D), so številke
// izpeljane iz širine profila in rezerve za rez — in tako tudi zapisane.
const WS_MITER = { kerfMm: 3.2, sawSec: 20 };   // rezerva za rez in približen čas enega reza
// slovenska dvojina: 1 par · 2 para · 3–4 pari · 5+ parov
function wsSlo(n, forms) {
  const x = Math.abs(Math.round(Number(n) || 0));
  if (x % 100 === 1) return forms[0];
  if (x % 100 === 2) return forms[1];
  if (x % 100 === 3 || x % 100 === 4) return forms[2];
  return forms[3];
}
function wsSharedCuts(m) {
  if (!m) return null;
  const segs = (m.segs || []).filter((s) => Number(s.L) > 0);
  if (m.kind !== 'fence' || segs.length < 2) return null;
  const w = Math.round(Number((typeof WS_W === 'object' && WS_W && WS_W.letva60) || 45));
  const rails = 2;                                  // zgornja in spodnja letev
  const corners = segs.length - 1;                  // vogal = skupni steber
  const pairs = corners * rails;
  // pri 45° je odrezana zagozda dolga toliko kot širina profila
  const wedge = Math.round(w * Math.tan(Math.PI / 4));
  const perPair = Math.round((wedge + WS_MITER.kerfMm) * 10) / 10;
  const joints = [];
  for (let i = 0; i < corners; i++) joints.push(`${segs[i].label}–${segs[i + 1].label}`);
  const cornersTxt = `${corners} ${wsSlo(corners, ['vogal', 'vogala', 'vogali', 'vogalov'])}`;
  const pairsTxt = `${pairs} ${wsSlo(pairs, ['par', 'para', 'pari', 'parov'])}`;
  const cutsTxt = `${pairs} ${wsSlo(pairs, ['rez', 'reza', 'rezi', 'rezov'])} manj`;
  return {
    corners, rails, pairs, w, wedge, kerf: WS_MITER.kerfMm, perPair,
    cutsSaved: pairs, cutsTotal: pairs * 2,
    savedMm: Math.round(pairs * perPair),
    savedSec: pairs * WS_MITER.sawSec,
    joints, label: joints.join(', '), cornersTxt, pairsTxt, cutsTxt,
  };
}

// ── v3.31: cene z enotami — €/m ↔ €/m² ↔ €/kos ↔ €/paket ───────────────────
// Register nosi ceno €/m (palice) ali €/kos (drobni material). Prodaja jo lahko
// prepiše v svoji enoti; pretvorba gre prek širine deske in dolžine palice, zato
// je ista cena v vseh enotah enaka. Pakiranje je predpostavka (†).
const WS_W = {   // koristna širina v mm — osnova za m²
  deska140: 150, deska90: 90, letva60: 45, steber68: 68, nosilec: 40, aluProfil: 60,
  romb67: 67, polna128: 128, polna100: 100, polna57: 57, kubo80: 80, rocaj92: 92, morala46: 40,
};
const WS_BARPACK = {  // † predpostavka pakiranja palic — potrdi pri dobavitelju
  deska140: 6, deska90: 8, letva60: 10, steber68: 4, nosilec: 10, aluProfil: 10,
  romb67: 6, polna128: 10, polna100: 8, polna57: 8, kubo80: 6, rocaj92: 6, morala46: 10,
};
const WS_UNIT_LABEL = { m: '€/m', m2: '€/m²', kos: '€/kos', paket: '€/paket †' };
const WS_PBOOK_KEY = 'roksal_pbook_v1';
let WS_PBOOK_CACHE = null;

function wsPBook() {
  if (WS_PBOOK_CACHE) return WS_PBOOK_CACHE;
  try { WS_PBOOK_CACHE = JSON.parse(localStorage.getItem(WS_PBOOK_KEY) || '{}') || {}; } catch (e) { WS_PBOOK_CACHE = {}; }
  return WS_PBOOK_CACHE;
}
function wsPBookSave(book) {
  WS_PBOOK_CACHE = book || {};
  try { localStorage.setItem(WS_PBOOK_KEY, JSON.stringify(WS_PBOOK_CACHE)); } catch (e) { /* zasebni način */ }
}
function wsWidthM(key) { return (WS_W[key] || 0) / 1000; }
function wsPackOf(key) { return (WS_PACK[key] && WS_PACK[key].pack) || WS_BARPACK[key] || 1; }
function wsBarM(key) { return ((WS_P[key] || {}).stock || 0) / 1000; }

// cena v katerikoli enoti → osnovna cena (€/m za palice, €/kos za drobni material)
function wsPriceBase(key, unit, value) {
  const v = Number(value);
  if (!(v >= 0)) return null;
  const prof = WS_P[key] || {};
  if (prof.eurKos != null) {                 // drobni material: kos ↔ paket
    if (unit === 'kos') return v;
    if (unit === 'paket') return v / wsPackOf(key);
    return null;
  }
  const barM = wsBarM(key);
  const w = wsWidthM(key);
  if (!barM) return null;
  if (unit === 'm') return v;
  if (unit === 'm2') return w ? v * w : null;
  if (unit === 'kos') return v / barM;
  if (unit === 'paket') return v / (wsPackOf(key) * barM);
  return null;
}
// osnovna cena → enota, ki jo želi uporabnik
function wsPriceIn(key, unit) { return wsBaseToUnit(key, unit, wsBaseRate(key)); }
function wsBaseToUnit(key, unit, base) {
  if (base == null) return null;
  const prof = WS_P[key] || {};
  if (prof.eurKos != null) {
    if (unit === 'kos') return base;
    if (unit === 'paket') return base * wsPackOf(key);
    return null;
  }
  const w = wsWidthM(key);
  if (unit === 'm') return base;
  if (unit === 'm2') return w ? base / w : null;
  if (unit === 'kos') return base * wsBarM(key);
  if (unit === 'paket') return base * wsBarM(key) * wsPackOf(key);
  return null;
}
// osnovna cena, kot jo trenutno upošteva izračun (knjiga cen → register)
function wsBaseRate(key) {
  const prof = WS_P[key];
  if (!prof) return null;
  const pb = wsPBook()[key];
  if (pb) {
    // izrecno prazna cena = postavka brez cene (ne pade nazaj na register)
    if (pb.value == null || pb.value === '') return 0;
    const base = wsPriceBase(key, pb.unit, pb.value);
    if (base != null) return base;
  }
  return prof.eurKos != null ? prof.eurKos : (prof.eurM != null ? prof.eurM : null);
}
// profil s cenami iz knjige — uporablja ga wsBars (zato cene tečejo v vse izračune)
function wsProf(key) {
  const prof = WS_P[key] || { stock: 3000 };
  const pb = wsPBook()[key];
  if (!pb) return prof;
  if (pb.value == null || pb.value === '') return prof.eurKos != null ? { ...prof, eurKos: 0 } : { ...prof, eurM: 0 };
  const base = wsPriceBase(key, pb.unit, pb.value);
  if (base == null) return prof;
  return prof.eurKos != null ? { ...prof, eurKos: base } : { ...prof, eurM: base };
}
// kaj je v knjigi za ta profil (ali privzeto iz registra)
function wsPriceEntry(key) {
  const prof = WS_P[key] || {};
  const pb = wsPBook()[key];
  if (pb) {
    const none = pb.value == null || pb.value === '';
    return { unit: pb.unit || 'm', value: none ? 0 : Number(pb.value) || 0, src: none ? 'brez cene' : (pb.src || 'ročno'), manual: true };
  }
  if (prof.eurKos != null) return { unit: 'kos', value: prof.eurKos, src: 'register', manual: false };
  return { unit: 'm', value: prof.eurM || 0, src: 'register', manual: false };
}
// postavke za pogovorno okno: kaj vsebuje ta načrt, s količino v izbrani enoti
function wsPriceRows(model, row) {
  const out = [];
  Object.keys(model.bars || {}).forEach((k) => {
    const b = model.bars[k];
    const prof = WS_P[k] || {};
    if (!prof.code) return;
    const e = wsPriceEntry(k);
    const qtyUnit = e.unit === 'm' ? (b.usedMm || 0) / 1000
      : e.unit === 'm2' ? ((b.usedMm || 0) / 1000) * wsWidthM(k)
      : e.unit === 'paket' ? Math.ceil((b.minor ? b.totalPieces : b.barsCount) / wsPackOf(k))
      : b.minor ? (b.totalPieces || 0) : (b.barsCount || 0);
    out.push({
      key: k, code: prof.code, name: prof.name, minor: !!b.minor,
      unit: e.unit, value: e.value, qty: Math.round(qtyUnit * 100) / 100,
      sum: Math.round((e.value || 0) * qtyUnit * 100) / 100, src: e.src, manual: e.manual,
      has: e.value > 0,
    });
  });
  out.sort((a, b) => (a.minor ? 1 : 0) - (b.minor ? 1 : 0) || a.code.localeCompare(b.code));
  const priced = out.filter((r) => r.has).length;
  return {
    rows: out,
    total: out.length,
    priced,
    missing: out.length - priced,
    sum: Math.round(out.reduce((s, r) => s + (r.has ? r.sum : 0), 0) * 100) / 100,
    text: `ocenjeno ${priced} od ${out.length} postavk`,
  };
}

// ── zadnja ponudba: kateri artikel ustreza kateremu profilu ────────────────
function wsQuoteList(projectId) {
  let q = [];
  try { q = (typeof S !== 'undefined' && S.data && Array.isArray(S.data.quotes)) ? S.data.quotes.slice() : []; } catch (e) { q = []; }
  // le ponudbe, vezane na obstoječi projekt — cene iz »sivih« zapisov ne smejo v izračun
  let projIds = null;
  try { projIds = new Set(((S.data && S.data.projects) || []).map((p) => Number(p.id))); } catch (e) { projIds = null; }
  const priced = q.filter((x) => Array.isArray(x.items)
    && x.items.some((i) => Number(i.price) > 0)
    && (!projIds || !projIds.size || (x.project_id && projIds.has(Number(x.project_id)))));
  priced.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')) || (b.id - a.id));
  // najprej ponudbe istega projekta, nato ostale (novejše prve)
  if (projectId) {
    const same = priced.filter((x) => Number(x.project_id) === Number(projectId));
    return same.concat(priced.filter((x) => Number(x.project_id) !== Number(projectId)));
  }
  return priced;
}
function wsQuoteLast(projectId) { return wsQuoteList(projectId)[0] || null; }
const WS_MATCH = {
  deska140: [/140\s*[×x]\s*25/i, /150\s*[×x]\s*25/i, /deska.{0,24}(terasa|teraso|obloga)/i],
  deska90: [/90\s*[×x]\s*25/i, /deska.{0,16}90/i],
  letva60: [/letva/i, /45\s*[×x]\s*55/i],
  steber68: [/steber/i, /68\s*[×x]\s*68/i, /60\s*[×x]\s*60/i],
  nosilec: [/podkonstrukcij/i, /nosilec/i, /40\s*[×x]\s*30/i],
  aluProfil: [/alu\s*(cev|profil)/i, /20\s*[×x]\s*60/i],
  romb67: [/romb/i],
  polna128: [/polna\s*deska/i, /128/i],
  kubo80: [/kubo/i],
  rocaj92: [/ročaj/i, /92/i],
  morala46: [/morala/i],
};
function wsQuoteUnitBase(key, item) {
  // cena artikla iz ponudbe → osnovna cena za profil (€/m ali €/kos)
  const u = String(item.unit || '').toLowerCase();
  const price = Number(item.price) || 0;
  if (!(price > 0)) return null;
  const prof = WS_P[key] || {};
  if (prof.eurKos != null) return (u === 'kos' || u === 'kom' || u === 'komplet') ? price : null;
  if (u === 'm²' || u === 'm2') return wsWidthM(key) ? price * wsWidthM(key) : null;
  if (u === 'm' || u === 'tm' || u === 'm1') return price;
  if (u === 'kos') return wsBarM(key) ? price / wsBarM(key) : null;
  return null;
}
// prepiši cene iz najnovejše ponudbe, ki ima prepoznane artikle
function wsUseLastQuote(model, projectId) {
  const list = wsQuoteList(projectId);     // vse ponudbe s cenami; vzamemo tisto z največ ujemanji
  if (!list.length) return { ok: false, reason: 'V pisarni še ni ponudbe s cenami.' };
  const keys = Object.keys(model.bars || {}).filter((k) => WS_P[k] && WS_P[k].code);
  let best = null;
  list.forEach((q) => {
    const found = {};
    keys.forEach((k) => {
      if (wsPBook()[k]) return;                    // ročno ceno spoštujemo
      const pats = WS_MATCH[k] || [];
      if (!pats.length) return;
      for (const it of q.items) {
        if (!(Number(it.price) > 0)) continue;
        if (wsQuoteUnitBase(k, it) == null) continue;
        if (pats.some((re) => re.test(String(it.desc || '')))) { found[k] = it; break; }
      }
    });
    const n = Object.keys(found).length;
    if (n && (!best || n > best.n)) best = { q, found, n };
  });
  if (!best) return { ok: false, reason: `V zadnjih ponudbah (${list.length}) ni prepoznanih artiklov za ta načrt.` };
  const book = { ...wsPBook() };
  const used = [];
  Object.keys(best.found).forEach((k) => {
    const hit = best.found[k];
    const u = String(hit.unit || '').toLowerCase();
    const unit = (u === 'm²' || u === 'm2') ? 'm2' : (u === 'kos' || u === 'kom' || u === 'komplet') ? 'kos' : 'm';
    book[k] = { unit, value: Number(hit.price), src: `ponudba ${best.q.number}` };   // cena ostane v enoti ponudbe
    used.push({ key: k, desc: hit.desc, price: Number(hit.price), unit });
  });
  wsPBookSave(book);
  return { ok: true, matched: best.n, total: keys.length, number: best.q.number, used };
}
function wsPricesReset(model) {
  const book = { ...wsPBook() };
  Object.keys(model.bars || {}).forEach((k) => { delete book[k]; });
  wsPBookSave(book);
}

// ── v3.31: pogovorno okno »Cene in enote« ──────────────────────────────────
function wsOpenPrices(model, row) {
  const info = wsPriceRows(model, row);
  const q = wsQuoteLast();
  const body = `
    <p class="hint" style="margin:0 0 10px">
      Cena je v eni enoti, izračun pa jo preračuna v ostale: <b>€/m²</b> (površina deske),
      <b>€/kos</b> (ena palica oziroma en kos drobnega materiala) in <b>€/paket</b> †
      (pakiranje je predpostavka — potrdi pri dobavitelju). Pretvorba uporabi širino profila
      in dolžino palice, zato je skupni znesek v vseh enotah enak.
    </p>
    <div class="ws-price-head">
      <b>${esc(info.text)}</b>
      <span class="muted">${info.missing ? `manjka ${info.missing} — ocena materiala je prenizka` : 'vse postavke imajo ceno'}</span>
      <span class="ws-price-sum">${money(info.sum)}</span>
    </div>
    <div class="table-wrap"><table class="tbl ws-price-tbl">
      <thead><tr><th>Artikel</th><th class="r">Količina</th><th>Enota</th><th class="r">Cena</th><th class="r">Skupaj</th><th>Vir</th></tr></thead>
      <tbody>${info.rows.map((r) => `
        <tr data-pk="${r.key}" data-unit="${r.unit}">
          <td class="strong">${esc(r.code)}<div class="sub" style="font-size:11px">${esc(r.name)}</div></td>
          <td class="r">${num(r.qty)}</td>
          <td><select class="input ws-pu" data-pk="${r.key}" style="min-width:104px">
            ${Object.keys(WS_UNIT_LABEL).filter((u) => (r.minor ? ['kos', 'paket'] : ['m', 'm2', 'kos', 'paket']).includes(u))
              .map((u) => `<option value="${u}" ${u === r.unit ? 'selected' : ''}>${WS_UNIT_LABEL[u]}</option>`).join('')}
          </select></td>
          <td class="r"><input class="input ws-pv" data-pk="${r.key}" type="number" step="0.01" min="0"
              value="${r.value ? String(Math.round(r.value * 100) / 100) : ''}" placeholder="—" style="width:96px;text-align:right" /></td>
          <td class="r strong">${r.has ? money(r.sum) : '—'}</td>
          <td class="muted" style="font-size:11px">${esc(r.src)}</td>
        </tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="4">Material po cenah (brez montaže)</td><td class="r strong">${money(info.sum)}</td><td></td></tr></tfoot>
    </table></div>
    ${q ? `<p class="hint" style="margin-top:10px">Zadnja ponudba v pisarni: <b>${esc(q.number)}</b> (${esc(String(q.created_at || '').slice(0, 10))}).</p>` : ''}`;
  const m2 = openModal({
    title: 'Cene in enote',
    subtitle: `${row && row.title ? row.title : 'načrt'} · ${info.text}`,
    size: 'wide',
    body,
    footer: `<button class="btn btn-ghost" data-close>Zapri</button>
             <button class="btn btn-ghost" id="ws-pr-reset">Ponastavi na register</button>
             <button class="btn btn-ghost" id="ws-pr-quote" ${q ? '' : 'disabled'}>Uporabi cene iz zadnje ponudbe</button>
             <button class="btn btn-primary" id="ws-pr-save">Shrani cene</button>`,
  });
  // lokalna delovna kopija knjige
  const draft = {};
  const readDraft = () => {
    m2.querySelectorAll('tr[data-pk]').forEach((tr) => {
      const k = tr.dataset.pk;
      const unit = tr.querySelector('.ws-pu').value;
      const raw = tr.querySelector('.ws-pv').value;
      if (raw === '') { draft[k] = { unit, value: '', src: 'brez cene' }; return; }
      draft[k] = { unit, value: Number(raw), src: 'ročno' };
    });
    return draft;
  };
  const recalc = () => {
    const book = { ...wsPBook(), ...readDraft() };
    wsPBookSave(book);
    const info2 = wsPriceRows(model, row);
    m2.querySelector('.ws-price-head b').textContent = info2.text;
    m2.querySelector('.ws-price-head .muted').textContent = info2.missing ? `manjka ${info2.missing} — ocena materiala je prenizka` : 'vse postavke imajo ceno';
    m2.querySelector('.ws-price-sum').textContent = money(info2.sum);
    m2.querySelector('tfoot td.r').textContent = money(info2.sum);
    info2.rows.forEach((r) => {
      const tr = m2.querySelector(`tr[data-pk="${r.key}"]`);
      if (!tr) return;
      tr.querySelector('td.r.strong').textContent = r.has ? money(r.sum) : '—';
    });
  };
  m2.querySelectorAll('.ws-pu').forEach((sel) => sel.addEventListener('change', () => {
    // zamenjava enote: cena ostane ista, spremeni se le zapis (npr. 13,7 €/m → 91,3 €/m²)
    const k = sel.dataset.pk;
    const tr = m2.querySelector(`tr[data-pk="${k}"]`);
    const inp = tr.querySelector('.ws-pv');
    const oldUnit = tr.dataset.unit || 'm';
    const newUnit = sel.value;
    const book = { ...wsPBook() };
    m2.querySelectorAll('tr[data-pk]').forEach((row2) => {
      const k2 = row2.dataset.pk;
      const raw = row2.querySelector('.ws-pv').value;
      book[k2] = { unit: row2.dataset.unit || row2.querySelector('.ws-pu').value, value: raw === '' ? '' : Number(raw), src: 'ročno' };
    });
    if (inp.value !== '' && Number(inp.value) > 0) {
      const base = wsPriceBase(k, oldUnit, Number(inp.value));
      const conv = base == null ? null : wsBaseToUnit(k, newUnit, base);
      book[k] = { unit: newUnit, value: conv == null ? Number(inp.value) : Math.round(conv * 100) / 100, src: 'ročno' };
    } else {
      book[k] = { unit: newUnit, value: '', src: 'brez cene' };
    }
    wsPBookSave(book);
    m2.remove();
    wsOpenPrices(model, row);
  }));
  m2.querySelectorAll('.ws-pv').forEach((inp) => inp.addEventListener('input', recalc));
  m2.querySelector('#ws-pr-reset').addEventListener('click', () => {
    wsPricesReset(model);
    m2.remove();
    toast('Cene so vrnjene na register.', 'ok');
    wsOpenPrices(model, row);
  });
  m2.querySelector('#ws-pr-quote').addEventListener('click', () => {
    const res = wsUseLastQuote(model, row && row.project_id);
    if (!res.ok) return toast(res.reason, 'err');
    m2.remove();
    toast(`Cene iz ponudbe ${res.number}: ${res.matched} od ${res.total} postavk.`, 'ok');
    wsOpenPrices(model, row);
  });
  m2.querySelector('#ws-pr-save').addEventListener('click', () => {
    recalc();
    m2.remove();
    toast('Cene so shranjene — izračun jih upošteva takoj.', 'ok');
  });
}

// ── v3.29: etikete kosov za delavnico (A4, 3 × 7) ──────────────────────────
// Vsaka etiketa = ena dolžina profila (vsi kosi te dolžine), s kodo QR, ki nosi
// oznake kosov. Kode so iste kot na risbi razreza (K-01, K-02 …).
function wsLabelItems(m) {
  const items = [];
  Object.keys(m.bars || {}).forEach((k) => {
    const b = m.bars[k];
    if (b.minor || !b.pieces) return;
    b.pieces.forEach((p) => {
      const codes = p.codes || [];
      if (!codes.length) return;
      const first = codes[0];
      const last = codes[codes.length - 1];
      items.push({
        key: k,
        profCode: (b.profile && b.profile.code) || k,
        name: (b.profile && b.profile.name) || k,
        len: p.len,
        qty: p.qty || codes.length,
        codeRange: codes.length === 1 ? first : `${first} … ${last}`,
        codes,
      });
    });
  });
  items.sort((a, b) => a.profCode.localeCompare(b.profCode) || b.len - a.len);
  return items;
}

function wsLabelsHtml(d, m, opt) {
  const o = opt || {};
  const code = o.code || wsSpecCode(d, m);
  const esc2 = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const items = o.items || wsLabelItems(m);
  const qr = (txt) => (typeof qrMarkup === 'function' ? qrMarkup(txt, 84) : '');
  const label = (it) => `
    <div class="lb">
      <div class="lb-top"><b>${esc2(it.profCode)}</b><span>${Number(it.len).toLocaleString('sl-SI')} mm</span><em>×${it.qty}</em></div>
      <div class="lb-name">${esc2(it.name)}</div>
      <div class="lb-bot">
        <div class="lb-qr">${qr(`${it.codes.join(' ')}|${it.profCode}|${it.len}`)}</div>
        <div class="lb-meta">
          <div class="lb-codes">${esc2(it.codeRange)}</div>
          <div class="lb-proj">${esc2((d.title || '').slice(0, 26))}</div>
          <div class="lb-code">${esc2(code)}</div>
        </div>
      </div>
    </div>`;
  const total = items.reduce((s2, it) => s2 + it.qty, 0);
  return `<!doctype html>
<html lang="sl"><head><meta charset="utf-8" /><title>${esc2(code)} — etikete kosov</title>
<style>
  @page { size: A4 portrait; margin: 8mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 9pt/1.25 Inter, "Segoe UI", system-ui, sans-serif; color: #1c1917; background: #fff; }
  .head { display: flex; justify-content: space-between; align-items: baseline; margin: 0 0 4mm; }
  .head b { font-size: 12pt; letter-spacing: .1em; color: #1f3d2b; }
  .head span { font-size: 8pt; color: #57534e; }
  .grid { display: grid; grid-template-columns: repeat(3, 62mm); gap: 3mm 4mm; }
  .lb { width: 62mm; height: 36mm; border: 1px dashed #c9c2b8; border-radius: 2mm; padding: 2mm 2.5mm; overflow: hidden;
        break-inside: avoid; page-break-inside: avoid; }
  .lb-top { display: flex; align-items: baseline; gap: 2mm; }
  .lb-top b { font-size: 11pt; letter-spacing: .04em; }
  .lb-top span { font-size: 11pt; font-weight: 700; margin-left: auto; }
  .lb-top em { font-style: normal; font-size: 9pt; font-weight: 700; background: #1f3d2b; color: #fff; border-radius: 999px; padding: .3mm 1.6mm; }
  .lb-name { font-size: 7.5pt; color: #44403c; margin-top: .6mm; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-bot { display: flex; gap: 2mm; margin-top: 1.4mm; align-items: center; }
  .lb-qr svg { width: 15mm; height: 15mm; display: block; }
  .lb-meta { font-size: 7pt; color: #57534e; line-height: 1.35; overflow: hidden; }
  .lb-codes { font-weight: 700; color: #1c1917; font-size: 8pt; }
  .lb-code { color: #a8a29a; }
  .foot { margin-top: 4mm; font-size: 7.5pt; color: #78716c; display: flex; justify-content: space-between; }
  .noprint { text-align: center; margin: 0 0 4mm; }
  .noprint button { font: inherit; padding: 2.4mm 5mm; border-radius: 2mm; border: 0; background: #1f3d2b; color: #fff; cursor: pointer; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } .noprint { display: none !important; } }
</style></head>
<body>
  <div class="noprint"><button onclick="window.print()">Natisni etikete</button></div>
  <div class="head">
    <b>ROKSAL · ETIKETE KOSOV</b>
    <span>${esc2((d.title || '').slice(0, 40))} · ${esc2(code)} · ${total} kosov · ${items.length} oznak</span>
  </div>
  <div class="grid">${items.map(label).join('') || '<p>Za ta načrt ni kosov za etikete.</p>'}</div>
  <div class="foot"><span>Koda QR nosi oznake kosov — iste so na risbi razreza.</span><span>Roksal · WoodCore</span></div>
</body></html>`;
}

function wsPrintLabels(d, m, opt) {
  const w = window.open('', '_blank');
  if (!w) return toast('Brskalnik je preprečil odpiranje okna — uporabi »Prenesi etikete«.', 'err');
  w.document.open();
  w.document.write(wsLabelsHtml(d, m, opt));
  w.document.close();
  w.focus();
  setTimeout(() => { try { w.print(); } catch (e) {} }, 500);
  return w;
}

function wsDownloadLabels(d, m, opt) {
  try {
    const html = wsLabelsHtml(d, m, opt);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(d.title || 'etikete').replace(/[^\wčšžćđ\- ]+/gi, '').trim().replace(/\s+/g, '-')}-etikete.html`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Etikete so prenesene — natisni jih na samolepilne liste.', 'ok');
  } catch (e) {
    toast('Prenos ni mogoč v tem predogledu.', 'err');
  }
}

// ── v3.27: specifikacija materiala (samostojen dokument, A4) ───────────────
// Dokument je namenjen tiskanju in pošiljanju: izmera, izračun, pravila,
// naročilo po pakiranjih in masa. Narejen je kot samostojna HTML stran z
// vgrajenim CSS — deluje brez interneta in brez knjižnic.
const WS_SPEC_PREFIX = { ograja: 'ORG', terasa: 'TER', fasada: 'FAS', pregradna: 'PRE', stopnice: 'STO', klop: 'KLO', napusc: 'NAP' };

function wsSpecCode(d, m) {
  const t = String(d.title || '') + '|' + (m.system || '') + '|' + [d.length_cm, d.height_cm, d.post_spacing].join('-');
  let h = 0;
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) % 100000;
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `SP-${WS_SPEC_PREFIX[m.system] || 'SPE'}-${dd}${mm}-${String(h).padStart(5, '0').slice(-3)}`;
}

function wsSpecIzmere(d, m) {
  const sys = wsSys(m.system);
  const rows = [
    [sys.dims.l, `${num(d.length_cm)} cm`],
    [sys.dims.h, `${num(d.height_cm)} cm`],
    [sys.dims.s, `${num(d.post_spacing)} cm`],
  ];
  if (m.system === 'stopnice') rows.push(['Gaz stopnice', `${num(d.tread_cm)} cm`]);
  if (m.system === 'klop') rows.push(['Naslon', Number(d.back_cm) > 0 ? `${num(d.back_cm)} cm` : 'brez naslona']);
  if (['terasa', 'fasada', 'napusc', 'pregradna', 'stopnice', 'klop'].includes(m.system)) {
    rows.push(['Reža med deskami', `${num(d.board_gap)} mm`]);
  }
  rows.push(['Deska', `${num(d.board_w)} mm`]);
  rows.push(['Smer desk', d.board_dir === 'pokoncno' ? 'pokončno' : 'vzdolž']);
  if (m.system === 'ograja') {
    rows.push(['Podlaga za pritrditev', d.support === 'okrogle' ? 'okrogle cevi (!)' : 'ravne površine']);
    if (d.trough === 'da') rows.push(['Korito', 'da — kovinska konstrukcija na 70 cm']);
  }
  return rows;
}

function wsSpecHtml(d, m, opt) {
  const o = opt || {};
  const sys = wsSys(m.system);
  const code = o.code || wsSpecCode(d, m);
  const date = (o.date || new Date()).toLocaleDateString('sl-SI');
  const esc2 = (v) => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const mone = (typeof money === 'function') ? money : (v) => num(v) + ' €';
  const num2 = (v) => Number(v || 0).toLocaleString('sl-SI', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num1 = (v) => Number(v || 0).toLocaleString('sl-SI', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const izmere = wsSpecIzmere(d, m);
  const rules = m.rules || [];
  const bad = rules.filter((r) => r.ok === false);
  const order = m.order || [];
  const ship = {
    bars: m.shipBars != null ? m.shipBars : m.barsCount,
    kg: m.shipKg != null ? m.shipKg : m.kg,
    minor: order.filter((l) => l.minor).length,
  };
  const proj = o.project || '';
  const client = o.client || '';
  const monter = o.monter || '';

  const kv = (rows) => `
    <table class="kv">
      ${rows.map(([k, v]) => `<tr><th>${esc2(k)}</th><td>${esc2(v)}</td></tr>`).join('')}
    </table>`;

  const calcRows = [
    ['Kosov skupaj', `${num(m.piecesCount)} kos`],
    ...(m.kind === 'fence' ? [['Dolžina (obseg)', `${num2(m.lineM)} m`]] : []),
    ['Površina', `${num2(m.areaM2)} m²`],
    // v3.62: pri lomljenem orisu pokaži še očrtano površino, da je razlika jasna
    ...((m.joistPlan && m.joistPlan.clipped) ? [
      ['Očrtano (pravokotnik)', `${num2(m.areaRectM2)} m²`],
      ['Nosilci po tlorisu', `${num2(m.joistM)} m (očrtano ${num2(m.joistPlan.rectM)} m)`],
    ] : []),
    ...((m.boardPlan) ? [['Deske po tlorisu', `${num2(m.boardM)} m · ${m.boardPlan.pieces} kosov (${num2(m.boardPlan.areaM2)} m²)`]] : []),
    ['Palic (kupljenih)', `${num(m.barsCount)} kos`],
    ['Vir mer', (() => { const x = wsMereText(d); return x.text + (x.bad.length ? ` — ni izmerjeno: ${x.bad.join(', ')}` : ''); })()],
    ['Izkoristek', `${num1(m.yieldPct)} %`],
    ['Uporabni ostanki', m.remnantMm ? `${num2(m.remnantMm / 1000)} m (${num(m.remnantCount)} kosov)` : '—'],
    ['Odpadek', `${num1(m.scrapPct)} %`],
    ...(m.offcutBars ? [['Iz police porabljeno', `${num2(m.offcutMm / 1000)} m (${num(m.offcutBars)} odrezkov)`]] : []),
    ...((() => {
      const imp = wsOffcutImpact(d, m);
      // v3.74: povej, koliko palic se s tem prihrani (»8 namesto 12«)
      return imp && imp.savedBars ? [['S police prihranjeno', `${num(imp.savedBars)} palic (${num(imp.bareBars)} → ${num(imp.bars)})`]] : [];
    })()),
    ...((m.splices && m.splices.length) ? [['Spoji kosov', `${num(m.splices.reduce((a, x) => a + x.qty, 0))} kosov iz delov po ${num(m.splices[0].len)} mm`]] : []),
    ...((m.sharedCuts && m.sharedCuts.pairs) ? [['Skupni rezi 45°', `${m.sharedCuts.pairsTxt} (${m.sharedCuts.cornersTxt} × 2 letvi) · ${m.sharedCuts.cutsTxt} · ≈ ${num(m.sharedCuts.savedMm)} mm`]] : []),
    ['Masa palic', `${num(Math.round(m.kg))} kg`],
    ['Material (ocena)', mone(m.material)],
    [`Montaža (${m.montaza.unit})`, `${num(m.montaza.qty)} ${m.montaza.unit} · ${mone(m.montaza.sum)}`],
    ['Skupaj (ocena)', mone(m.total)],
  ];

  const ruleRows = rules.map((r) => `
    <tr class="${r.ok === false ? 'bad' : 'ok'}">
      <td class="mk">${r.ok === false ? '⚠' : '✓'}</td>
      <td><b>${esc2(r.label)}</b><div class="mut">${esc2(r.text)}</div>${r.rule ? `<div class="mut2">${esc2(r.rule)}</div>` : ''}</td>
    </tr>`).join('');

  const fxRows = ((m.fx || []).length ? m.fx : []).map((f) => {
    const def = (typeof wsFx === 'function') ? wsFx(f.k) : { code: f.k, label: '', where: '', step: '', drill: '' };
    const how = [def.where, def.step, def.drill && def.drill !== '—' ? 'sveder ' + def.drill : ''].filter(Boolean).join(' · ');
    return `
    <tr>
      <td class="c">${esc2(def.code)}</td>
      <td>${esc2(def.label || f.k)}</td>
      <td class="mut">${esc2(how)}</td>
      <td class="r b">${num(f.qty)}</td>
    </tr>`;
  }).join('') || '<tr><td colspan="4" class="mut">Za ta sistem ni pritrdil.</td></tr>';

  const orderRows = order.map((l) => `
    <tr>
      <td class="c">${esc2(l.code)}</td>
      <td>${esc2(l.name)}${l.assumed ? ' <sup>†</sup>' : ''}${l.minor && l.packs && l.packs.length ? `<div class="mut2">${esc2(l.packText)}</div>` : ''}</td>
      <td class="r">${num(l.qty)}</td>
      <td class="r b">${num(l.order)}</td>
    </tr>`).join('');

  return `<!doctype html>
<html lang="sl"><head><meta charset="utf-8" />
<title>${esc2(code)} — specifikacija materiala</title>
<style>
  @page { size: A4 portrait; margin: 10mm 12mm 9mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 10.5pt/1.45 Inter, "Segoe UI", system-ui, -apple-system, sans-serif; color: #1c1917; background: #fff; }
  .sheet { max-width: 190mm; margin: 0 auto; padding: 0; }
  header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1f3d2b; padding-bottom: 4mm; }
  .brand b { display: block; font-size: 15pt; letter-spacing: .12em; color: #1f3d2b; }
  .brand span { font-size: 8.5pt; text-transform: uppercase; letter-spacing: .1em; color: #57534e; }
  .meta { text-align: right; font-size: 8.5pt; color: #57534e; line-height: 1.6; }
  .meta b { color: #1c1917; font-size: 10pt; letter-spacing: .04em; }
  h1 { font-size: 15pt; margin: 5mm 0 1mm; }
  .sub { margin: 0 0 2.5mm; font-size: 9pt; color: #57534e; }
  h2 { font-size: 10pt; text-transform: uppercase; letter-spacing: .08em; color: #1f3d2b;
       margin: 3.5mm 0 1.5mm; border-bottom: 1px solid #e7e3de; padding-bottom: 1.2mm; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; }
  table { width: 100%; border-collapse: collapse; }
  .kv th, .kv td { text-align: left; padding: .75mm 0; font-size: 9pt; line-height: 1.35; vertical-align: top; border-bottom: 1px solid #f2efeb; }
  .kv th { color: #57534e; font-weight: 500; width: 52%; }
  .kv td { font-weight: 600; text-align: right; }
  .rules td { padding: .9mm 0; border-bottom: 1px solid #f2efeb; vertical-align: top; font-size: 9.2pt; line-height: 1.35; }
  .rules .mk { width: 7mm; font-size: 11pt; color: #16a34a; }
  .rules tr.bad .mk { color: #b45309; }
  .mut { color: #44403c; }
  .mut2 { color: #78716c; font-size: 8.5pt; }
  .ord th { font-size: 8pt; text-transform: uppercase; letter-spacing: .06em; color: #57534e;
            text-align: left; padding: 1.4mm 1.5mm; border-bottom: 1.4px solid #d6d2cc; }
  .ord td { padding: 1.5mm 1.5mm; border-bottom: 1px solid #f2efeb; font-size: 9.5pt; vertical-align: top; }
  .ord .c { font-family: ui-monospace, Menlo, monospace; font-size: 8.5pt; color: #57534e; width: 16mm; }
  .ord .r { text-align: right; white-space: nowrap; width: 18mm; }
  .ord .b { font-weight: 700; }
  .ord.fx td { font-size: 9pt; }
  .ord.fx .mut { color: #44403c; font-size: 8.8pt; }
  .ord tfoot td { border-top: 1.4px solid #d6d2cc; border-bottom: 0; font-weight: 700; }
  .ship { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; margin-top: 3mm; }
  .ship div { border: 1px solid #e7e3de; border-radius: 2mm; padding: 2.5mm 3mm; }
  .ship span { display: block; font-size: 8pt; color: #57534e; }
  .ship b { font-size: 12pt; }
  .note { margin-top: 5mm; font-size: 8.5pt; color: #57534e; line-height: 1.5; }
  .note b { color: #b45309; }
  .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 12mm; margin-top: 10mm; }
  .sign div { border-top: 1px solid #1c1917; padding-top: 1.5mm; font-size: 8.5pt; color: #57534e; }
  .foot { margin-top: 6mm; border-top: 1px solid #e7e3de; padding-top: 2mm; font-size: 7.5pt; color: #78716c;
          display: flex; justify-content: space-between; }
  .tot { background: #f7f6f4; }
  .pb { break-before: page; page-break-before: always; }
  .ord tr, .ship, .sign, .note { break-inside: avoid; page-break-inside: avoid; }
  .pg { display: flex; justify-content: space-between; font-size: 7.5pt; color: #78716c;
        margin-top: 4mm; border-top: 1px solid #e7e3de; padding-top: 1.5mm; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } .noprint { display: none !important; } }
  .noprint { text-align: center; margin: 6mm 0; }
  .noprint button { font: inherit; padding: 3mm 6mm; border-radius: 2mm; border: 0; background: #1f3d2b; color: #fff; cursor: pointer; }
</style></head>
<body>
<div class="sheet">
  <div class="noprint"><button onclick="window.print()">Natisni / shrani kot PDF</button></div>

  <header>
    <div class="brand"><b>ROKSAL</b><span>WoodCore · specifikacija materiala</span></div>
    <div class="meta">
      Št. <b>${esc2(code)}</b><br />
      Datum: ${esc2(date)}<br />
      Sistem: ${esc2(sys.label)}
    </div>
  </header>

  <h1>${esc2(sys.label)}${(() => {
    const rest = String(d.title || '').replace(new RegExp('^' + sys.label + '\\s*[–-]\\s*', 'i'), '').trim();
    return rest && rest.toLowerCase() !== sys.label.toLowerCase() ? ' — ' + esc2(rest) : '';
  })()}</h1>
  <p class="sub">${[
    proj ? 'Naročilo: ' + esc2(proj) : '',
    client ? 'Kupec: ' + esc2(client) : '',
    monter ? 'Izmeril: ' + esc2(monter) : '',
  ].filter(Boolean).join(' · ') || 'Izmera s terena'}</p>

  <h2>Izmera in izračun</h2>
  <div class="cols">
    ${kv(izmere)}
    ${kv(calcRows)}
  </div>

  <h2>Pravila montaže ${bad.length ? `— ${bad.length} opozoril` : '— vse v redu'}</h2>
  <table class="rules">${ruleRows}</table>

  <div class="pg">
    <span>Roksal · WoodCore — specifikacija ${esc2(code)}</span>
    <span>Stran 1 / 2</span>
  </div>

  <div class="pb"></div>
  <h2>Naročilo materiala</h2>
  <table class="ord">
    <thead><tr><th>Koda</th><th>Artikel</th><th class="r">Min.</th><th class="r">Naroči</th></tr></thead>
    <tbody>${orderRows}</tbody>
    <tfoot><tr><td colspan="2">Skupaj kosov za naročilo</td><td class="r"></td><td class="r">${num(m.orderPcs)}</td></tr></tfoot>
  </table>
  <h2>Pritrdila in svedri</h2>
  <table class="ord fx">
    <thead><tr><th>Koda</th><th>Pritrdilo</th><th>Kje in kako</th><th class="r">Kos</th></tr></thead>
    <tbody>${fxRows}</tbody>
  </table>

  <div class="ship">
    <div><span>Palic</span><b>${num(ship.bars)}</b></div>
    <div><span>Masa palic</span><b>${num(Math.round(ship.kg))} kg</b></div>
    <div><span>Drobnih postavk</span><b>${num(ship.minor)}</b></div>
  </div>

  <p class="note">
    <b>†</b> Pakiranje je predpostavka — <b>potrdi pri dobavitelju</b>. Količine so minimalne; zaokrožene so na
    pakiranje (spone, vijaki, pritrdilni kompleti).<br />
    Masa velja za palice; drobni material (vijaki, spone) ni vračunan.<br />
    <b>Izkoristek</b> = dolžina vseh kosov ÷ (kupljene palice + material s police).
    <b>Uporabni ostanki</b> so
    odrezki ≥ ${num(400)} mm, ki gredo nazaj na polico in se porabijo prvi; <b>odpadek</b> je
    tisto, kar ostane pod to mero (vključno z rezom ${num(3.2)} mm na vsak rez) in se meri
    <b>od kupljenih palic</b> — zato se z izkoristkom ne sešteva v 100 %.<br />
    Pravila preverjajo objavljena navodila WoodCore — niso statični izračun in ne nadomeščajo odgovornega
    projektanta ali preverbe nosilnosti obstoječe konstrukcije.
  </p>

  <div class="sign">
    <div>Izmeril / monter</div>
    <div>Naročnik / potrditev</div>
  </div>

  <div class="pg">
    <span>Roksal · WoodCore — specifikacija ${esc2(code)}</span>
    <span>Stran 2 / 2</span>
  </div>
</div>
</body></html>`;
}

// odpre dokument v novem oknu in ponudi tisk/PDF
function wsPrintSpec(d, m, opt) {
  const w = window.open('', '_blank');
  if (!w) return toast('Brskalnik je preprečil odpiranje okna — uporabi »Prenesi HTML«.', 'err');
  w.document.open();
  w.document.write(wsSpecHtml(d, m, opt));
  w.document.close();
  w.focus();
  setTimeout(() => { try { w.print(); } catch (e) {} }, 500);
  return w;
}

// prenos dokumenta (deluje tudi brez interneta in brez tiska)
function wsDownloadSpec(d, m, opt) {
  try {
    const html = wsSpecHtml(d, m, opt);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(d.title || 'specifikacija').replace(/[^\wčšžćđ\- ]+/gi, '').trim().replace(/\s+/g, '-')}-specifikacija.html`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Specifikacija je prenesena — odpreš jo tudi brez signala.', 'ok');
  } catch (e) {
    toast('Prenos ni mogoč v tem predogledu.', 'err');
  }
}

// Razrez: best-fit decreasing + kerf + kode kosov + odrezki.
// pieces: [{ key, len, qty }] — dolžine v mm
function wsBars(pieces, opt) {
  const o = opt || {};
  const kerf = o.kerf != null ? o.kerf : WS_KERF;
  const trim = o.trim || 0;          // dodatek za obrez na kos (mm)
  const out = {};
  const byKey = {};
  let codeN = 0;
  const nextCode = () => 'K-' + String(++codeN).padStart(2, '0');

  pieces.forEach((p) => {
    if (!(Number(p.qty) > 0)) return;
    (byKey[p.key] = byKey[p.key] || []).push({
      len: Math.round(Number(p.len) || 0),
      qty: Math.round(p.qty),
      segs: Array.isArray(p.segs) ? p.segs.map((x) => Math.round(Number(x) || 0)) : undefined,
    });
  });

  Object.keys(byKey).forEach((key) => {
    const prof = wsProf(key);          // v3.31: cene iz knjige cen (€/m², €/kos, €/paket)
    const stock = prof.stock || 3000;
    const src = byKey[key];

    // drobni material (vijaki, spone, pritrdila): brez razreza palic
    if (prof.eurKos != null) {
      const qty = src.reduce((s, p) => s + p.qty, 0);
      out[key] = {
        key, profile: prof, stock: 0, bars: [], barsCount: 0, usedMm: 0, wasteMm: 0,
        wastePct: 0, barMm: 0, kerfMm: 0, remnantMm: 0, remnants: [], wasteEur: 0,
        pieces: [{ len: 0, qty }], totalPieces: qty,
        kg: 0, eur: qty * prof.eurKos, minor: true,
      };
      return;
    }

    const list = [];
    src.forEach((p) => {
      if (!(p.len > 0)) return;
      const need = p.len + trim;
      // kos, daljši od palice: razdeli na enake dele, ki se prilegajo palici.
      // Prvi kos se meri od konca palice (brez reza), zato je meja kar stock.
      if (Array.isArray(p.segs) && p.segs.length) {
        // v3.32: model lahko predpiše dele (spoj poravnan s stebrom)
        p.segs.forEach((seg) => {
          for (let i = 0; i < p.qty; i++) list.push({ len: Math.round(seg), base: p.len, split: p.segs.length > 1 });
        });
        return;
      }
      const plan = (need > stock) ? wsSplicePlan(need, stock, o.snap) : { segs: [need] };
      if (plan.segs.length > 1) {
        plan.segs.forEach((seg) => {
          for (let i = 0; i < p.qty; i++) list.push({ len: seg, base: p.len, split: true });
        });
      } else {
        for (let i = 0; i < p.qty; i++) list.push({ len: need, base: p.len, split: false });
      }
    });
    list.sort((a, b) => b.len - a.len);

    // v3.29: najprej odrezki s police (isti profil, dovolj dolg kos) — vsak odrezek
    // je »palica« s svojo kapaciteto in se ne šteje med kupljene palice.
    const poolSrc = o.offcuts || (typeof WS_OFFCUT_POOL !== 'undefined' ? WS_OFFCUT_POOL : []) || [];
    const bins = [];
    poolSrc.filter((x) => String(x.key) === String(key) && Number(x.len) > 0).forEach((x) => {
      const n = Math.max(1, Math.round(Number(x.qty) || 1));
      for (let i = 0; i < n; i++) bins.push({ cuts: [], used: 0, kerfMm: 0, cap: Math.round(Number(x.len)), offcut: true });
    });
    bins.sort((a, b) => a.cap - b.cap);        // tesni odrezki prvi, da ostanejo dolgi za dolge kose

    // best-fit decreasing: kos gre v palico/odrezek z najmanjšim preostankom, ki še
    // ustreza (vključno z debelino lista za nov rez)
    list.forEach((piece) => {
      let best = null;
      let bestLeft = Infinity;
      for (let i = 0; i < bins.length; i++) {
        const b = bins[i];
        const cap = b.cap || stock;
        const k = b.cuts.length ? kerf : 0;   // rez je potreben le pred naslednjim kosom
        const after = b.used + k + piece.len;
        if (after <= cap && cap - after < bestLeft) { best = b; bestLeft = cap - after; }
      }
      if (!best) { best = { cuts: [], used: 0, kerfMm: 0, cap: stock }; bins.push(best); }
      const kAdd = best.cuts.length ? kerf : 0;
      best.cuts.push({ len: piece.len, code: nextCode(), split: piece.split, base: piece.base });
      best.used += kAdd + piece.len;
      best.kerfMm += kAdd;
    });

    // izračun po palicah: izraba, kerf, preostanek, odrezek (prazni odrezki odpadejo)
    const used = bins.filter((b) => b.cuts.length > 0);
    const remnants = [];
    used.forEach((b, bi) => {
      b.no = bi + 1;
      b.cutMm = b.cuts.reduce((s, c) => s + c.len, 0);
      b.kerfMm = Math.round(b.kerfMm * 10) / 10;
      b.leftMm = Math.round(((b.cap || stock) - b.used) * 10) / 10;
      b.wasteMm = b.leftMm;
      b.isRemnant = !b.offcut && b.leftMm >= WS_REMNANT;   // iz odrezka ne nastane nov odrezek
      if (b.isRemnant) remnants.push({ len: b.leftMm, bar: b.no });
    });

    const purchased = used.filter((b) => !b.offcut).length;
    const usedMm = used.reduce((s, b) => s + b.cutMm, 0);
    const kerfMm = used.reduce((s, b) => s + b.kerfMm, 0);
    const barMm = purchased * stock;
    const offcutsUsed = used.filter((b) => b.offcut);
    const wasteMm = Math.max(0, Math.round((used.filter((b) => !b.offcut).reduce((s2, b) => s2 + b.leftMm, 0)) * 10) / 10);
    const remnantMm = Math.round(remnants.reduce((s, r) => s + r.len, 0) * 10) / 10;

    // združeni kosi po dolžini — vsak kos ima kodo, ki je ista kot na nalepki
    const byLen = {};
    used.forEach((b) => b.cuts.forEach((c) => {
      const e = (byLen[c.len] = byLen[c.len] || { len: c.len, qty: 0, codes: [], split: false, base: c.base });
      e.qty += 1;
      e.codes.push(c.code);
      if (c.split) e.split = true;
    }));

    out[key] = {
      key, profile: prof, stock, bars: used, barsCount: purchased,
      offcutBars: offcutsUsed.length,
      offcutUsedMm: Math.round(offcutsUsed.reduce((s2, b) => s2 + b.cutMm, 0) * 10) / 10,
      offcutList: offcutsUsed.map((b) => ({ cap: b.cap, cutMm: b.cutMm, codes: b.cuts.map((c) => c.code) })),
      usedMm, kerfMm, barMm,
      wasteMm, wastePct: barMm ? (wasteMm / barMm) * 100 : 0,
      scrapMm: Math.max(0, Math.round((wasteMm - remnantMm) * 10) / 10),
      scrapPct: barMm ? (Math.max(0, wasteMm - remnantMm) / barMm) * 100 : 0,
      remnantMm, remnantCount: remnants.length, remnants,
      remnantEur: prof.eurM ? (remnantMm / 1000) * prof.eurM : 0,
      wasteEur: prof.eurM ? (wasteMm / 1000) * prof.eurM : 0,
      pieces: Object.keys(byLen).map((l) => byLen[l]).sort((a, b) => a.len - b.len),
      totalPieces: list.length,
      kg: prof.kgm ? (usedMm / 1000) * prof.kgm : 0,
      eur: (usedMm / 1000) * (prof.eurM || 0),
    };
  });
  return out;
}

// ── v3.19: primerjava dolžin zaloge (kaj bi naredila druga palica) ──────────
// Za glavni profil preizkusimo 2200 / 3000 / 4000 / 5800 mm in pokažemo
// palice, odpadek in ceno — odločitev o nabavi naj temelji na številu, ne občutku.
const WS_STOCK_OPTIONS = [2200, 3000, 4000, 5800];
function wsDominantProfile(model) {
  let best = null;
  Object.keys(model.bars || {}).forEach((k) => {
    const b = model.bars[k];
    if (b.minor || !b.usedMm) return;
    if (!best || b.usedMm > best.usedMm) best = { key: k, ...b };
  });
  return best;
}
// cena palic = koliko denarja gre za nabavo (palice × dolžina × cena/m)
function wsBarCost(model) {
  return Object.keys(model.bars || {}).reduce((s, k) => {
    const b = model.bars[k];
    if (b.minor || !b.barsCount) return s;
    return s + (b.barsCount * (b.stock / 1000)) * (b.profile.eurM || 0);
  }, 0);
}
function wsStockCompare(d, model) {
  const dom = wsDominantProfile(model);
  if (!dom) return [];
  const prof = WS_P[dom.key];
  const oldStock = prof.stock;
  const out = [];
  try {
    WS_STOCK_OPTIONS.forEach((st) => {
      if (st === oldStock) {
        out.push({ stock: st, current: true, bars: model.barsCount, wastePct: model.wastePct, wasteEur: model.wasteEur, barCost: wsBarCost(model), material: model.material });
        return;
      }
      prof.stock = st;
      let m2 = null;
      try { m2 = wsCompute(d); } catch (e) { m2 = null; }
      if (m2) out.push({ stock: st, current: false, bars: m2.barsCount, wastePct: m2.wastePct, wasteEur: m2.wasteEur, barCost: wsBarCost(m2), material: m2.material });
    });
  } finally { prof.stock = oldStock; }
  // najboljša varianta: najmanj palic, nato najcenejša nabava
  const best = out.slice().sort((a, b) => a.bars - b.bars || a.barCost - b.barCost)[0];
  out.forEach((o) => { o.best = best && o.stock === best.stock; });
  return out;
}
// opozorilo, če je zaloga krajša od kosa ali če obstaja bistveno boljša dolžina
function wsStockAdvice(d, model) {
  const cmp = wsStockCompare(d, model);
  if (cmp.length < 2) return null;
  const cur = cmp.find((c) => c.current);
  const best = cmp.filter((c) => c.best)[0];
  if (!cur || !best || best.stock === cur.stock) return null;
  const saveBars = cur.bars - best.bars;
  if (saveBars < 2 && Math.abs(cur.wasteEur - best.wasteEur) < 20) return null;
  return {
    level: 'warn',
    text: `Zaloga ${cur.stock} mm: ${cur.bars} palic, ${Math.round(cur.wastePct)} % odpadka. Pri zalogi ${best.stock} mm bi bilo ${best.bars} palic (${saveBars > 0 ? '−' + saveBars : '+' + Math.abs(saveBars)}) in ${Math.round(best.wastePct)} % odpadka.`,
    hint: `Razlika v materialu ${Math.round(cur.wasteEur - best.wasteEur)} € — preveri, katero dolžino ima dobavitelj na zalogi.`,
  };
}

// ── v3.19: register odrezkov (ostanki ≥ 400 mm se porabijo naprej) ──────────
function wsOffcutsAvailable(profileKey) {
  const list = (typeof S !== 'undefined' && S.data && S.data.offcuts) ? S.data.offcuts : [];
  return list.filter((o) => String(o.profile) === String(profileKey));
}
function wsOffcutSuggestion(model) {
  const dom = wsDominantProfile(model);
  const all = (typeof S !== 'undefined' && S.data && S.data.offcuts) ? S.data.offcuts : [];
  if (!all.length) return null;
  // najprej odrezki istega profila, sicer vsi (z oznako, da niso nujno uporabni)
  const same = dom ? all.filter((o) => String(o.profile) === String(dom.key)) : [];
  const use = same.length ? same : all;
  const mm = use.reduce((s, o) => s + (Number(o.len_mm) || 0) * (Number(o.qty) || 1), 0);
  const eur = use.reduce((s, o) => s + ((Number(o.len_mm) || 0) / 1000) * ((WS_P[o.profile] || {}).eurM || 0) * (Number(o.qty) || 1), 0);
  return {
    profile: same.length ? dom.key : null,
    sameProfile: !!same.length,
    count: use.reduce((s, o) => s + (Number(o.qty) || 1), 0),
    mm,
    eur,
  };
}
// v3.73: ostanki z razreza gredo na polico zbrani po dolžini (24 × 1500 mm = en vnos
// s količino 24), koda pa nosi dolžino (D150-1500) — tako se na polici vidi, kaj je
// uporabno. Istega razreza ne vpičemo dvakrat: kar je za ta načrt že na polici,
// preskočimo in to tudi povemo.
async function wsSaveRemnants(model, row) {
  const all = Object.keys(model.bars || {})
    .filter((k) => !model.bars[k].minor)
    .flatMap((k) => (model.bars[k].remnants || []).map((r) => ({
      key: k,
      len: Math.round(Number(r.lenMm != null ? r.lenMm : r.len) || 0),
    })))
    .filter((r) => r.len >= WS_REMNANT);
  if (!all.length) return { saved: 0, skipped: 0, added: [] };

  let existing = [];
  try { existing = (await loadResource('offcuts', true)) || []; } catch (e) { existing = (S.data && S.data.offcuts) || []; }
  const drawingId = row && row.id ? Number(row.id) : 0;

  // združi po (profil, dolžina)
  const groups = new Map();
  all.forEach((r) => {
    const k = r.key + '|' + r.len;
    const g = groups.get(k) || { key: r.key, len: r.len, qty: 0 };
    g.qty += 1;
    groups.set(k, g);
  });

  let saved = 0; let skipped = 0; const added = [];
  for (const g of groups.values()) {
    const have = (existing || [])
      .filter((o) => String(o.profile) === String(g.key) && Number(o.len_mm) === Number(g.len) && Number(o.drawing_id || 0) === drawingId)
      .reduce((s2, o) => s2 + Number(o.qty || 1), 0);
    const missing = g.qty - have;
    if (missing <= 0) { skipped += g.qty; continue; }
    const p2 = WS_P[g.key] || {};
    try {
      await api('/offcuts', { method: 'POST', body: {
        profile: g.key, code: `${p2.code || g.key}-${g.len}`, len_mm: g.len, qty: missing,
        location: 'delavnica', drawing_id: drawingId || null,
        note: `razrez${row && row.title ? ' · ' + row.title : ''} (${g.qty}× ${g.len} mm)`,
      } });
      saved += missing;
      added.push({ key: g.key, len: g.len, qty: missing });
    } catch (e) { /* ena napaka ne ustavi ostalih */ }
  }
  try { await loadResource('offcuts', true); } catch (e) { /* brez povezave */ }
  return { saved, skipped, added };
}

async function wsOpenOffcuts(model, row) {
  let list = [];
  try { list = await loadResource('offcuts', true); } catch (e) { list = (S.data.offcuts || []); }
  const dom = wsDominantProfile(model);
  const key = dom ? dom.key : 'deska140';
  const prof = WS_P[key];
  const rows = (list || []).slice().sort((a, b) => String(a.profile).localeCompare(String(b.profile)) || Number(b.len_mm) - Number(a.len_mm));
  const totalMm = rows.reduce((s, o) => s + (Number(o.len_mm) || 0) * (Number(o.qty) || 1), 0);
  const m = openModal({
    title: 'Register odrezkov',
    subtitle: `${rows.length} vnosov · ${Math.round(totalMm)} mm uporabnega materiala · ${money(rows.reduce((s2, o) => s2 + ((Number(o.len_mm) || 0) / 1000) * ((WS_P[o.profile] || {}).eurM || 0) * (Number(o.qty) || 1), 0))}`,
    size: 'wide',
    body: `<p class="hint" style="margin:0 0 10px">Odrezki ≥ ${WS_REMNANT} mm se shranijo in porabijo pred novo palico. Ob zaključku razreza jih dodajte s spodnjim gumbom.</p>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Koda</th><th>Dolžina</th><th>Kos</th><th>Lokacija</th><th>Načrt</th><th></th></tr></thead>
      <tbody>${rows.length ? rows.map((o) => `<tr>
        <td class="strong">${esc(o.code || '—')}<div class="sub" style="font-size:11px">${esc((WS_P[o.profile] || {}).name || o.profile)}</div></td>
        <td>${num(o.len_mm)} mm</td>
        <td>${num(o.qty || 1)}</td>
        <td>${esc(o.location || '—')}</td>
        <td>${esc(o.drawing_title || (o.drawing_id ? 'R#' + o.drawing_id : '—'))}</td>
        <td><button class="btn btn-ghost btn-icon" data-off-del="${o.id}" style="color:#b91c1c">${icon('trash', 14)}</button></td>
      </tr>`).join('') : '<tr><td colspan="6" class="muted">Registriranih odrezkov ni. Shranite jih iz razreza.</td></tr>'}</tbody></table></div>`,
    footer: `<button class="btn btn-ghost" data-close>Zapri</button>
             <button class="btn btn-primary" id="off-save-remnants">Shrani odrezke tega razreza${(() => {
               const all = Object.keys(model.bars || {}).filter((k) => !model.bars[k].minor)
                 .flatMap((k) => (model.bars[k].remnants || []));
               const mm = all.reduce((s2, r) => s2 + (Number(r.len) || 0), 0);
               return all.length ? ` (${all.length} kosov · ${(Math.round(mm / 100) / 10).toFixed(1).replace('.', ',')} m)` : '';
             })()}</button>`,
  });
  m.querySelector('#off-save-remnants').addEventListener('click', async () => {
    const btn = m.querySelector('#off-save-remnants');
    btn.disabled = true;
    const r = await wsSaveRemnants(model, row);
    if (!r.saved && !r.skipped) { btn.disabled = false; return toast('Ta razrez nima odrezkov ≥ ' + WS_REMNANT + ' mm.', 'err'); }
    toast(r.saved
      ? `${r.saved} odrezkov shranjenih na polico${r.skipped ? ', ' + r.skipped + ' jih je bilo že tam' : ''}.`
      : `Vsi odrezki tega razreza so že na polici (${r.skipped}).`);
    closeModal();
  });
  m.querySelectorAll('[data-off-del]').forEach((btn) => btn.addEventListener('click', async () => {
    btn.disabled = true;
    try { await api(`/offcuts/${btn.dataset.offDel}`, { method: 'DELETE' }); await loadResource('offcuts', true); closeModal(); toast('Odrezek je odstranjen.'); }
    catch (e) { toast(e.message, 'err'); btn.disabled = false; }
  }));
}

// v3.74: koliko palic prihranijo odrezki s police — vzporedni izračun brez njih,
// da številka ni ugibanje (»8 palic namesto 12«). Vrne null, če police ne uporabimo.
function wsOffcutImpact(d, m) {
  if (!m || !num(m.offcutBars)) return null;
  let bare = null;
  try { bare = wsCompute(Object.assign({}, d, { use_offcuts: false })); } catch (e) { return null; }
  if (!bare) return null;
  const savedBars = Math.max(0, num(bare.barsCount) - num(m.barsCount));
  const savedMm = Math.max(0, Math.round((num(bare.barMm) - num(m.barMm)) * 10) / 10);
  return { savedBars, savedMm, bareBars: Number(bare.barsCount) || 0, bars: Number(m.barsCount) || 0 };
}

// ── v3.16: sanity opozorila razreza (kar bi monterja ali žago ustavilo) ──────
// Vrne [{ level: 'bad' | 'warn', text, hint }]
function wsSanity(model) {
  const out = [];
  if (!model || !model.bars) return out;
  const bars = Object.keys(model.bars).map((k) => model.bars[k]).filter((b) => !b.minor);

  // 1. odpadek nad ciljem — ločeno: nerabni odpad (izguba) in odrezki (zaloga)
  const scrapPct = model.scrapPct != null ? model.scrapPct : model.wastePct;
  if (scrapPct > WS_WASTE_MAX) {
    out.push({
      level: scrapPct > 18 ? 'bad' : 'warn',
      text: `Nerabni odpad ${scrapPct.toFixed(1).replace('.', ',')} % je nad ciljem ${WS_WASTE_MAX} %.`,
      hint: 'Preveri, ali je zaloga prave dolžine (daljša palica = manj odpadka) in ali so kosi združeni smiselno.',
    });
  } else if (model.wastePct > WS_WASTE_MAX) {
    out.push({
      level: 'warn',
      text: `Odpad ${model.wastePct.toFixed(1).replace('.', ',')} % — ves je v odrezkih (${model.remnantCount} kosov · ${(model.remnantMm / 1000).toFixed(1).replace('.', ',')} m).`,
      hint: 'Nerabnega odpada ni; odrezke shrani in porabi naprej (register odrezkov je v v3.19).',
    });
  }

  // 2. palica brez rezerve (kos se prilega le brez dodatka)
  bars.forEach((b) => {
    (b.bars || []).forEach((bar) => {
      if (bar.leftMm >= 0 && bar.leftMm < 20 && bar.cuts.length > 1) {
        out.push({
          level: 'warn',
          text: `${b.profile.code} palica ${bar.no}: preostanek le ${Math.round(bar.leftMm)} mm (${bar.cuts.length} rezov × ${WS_KERF} mm).`,
          hint: 'Rez preveri na žagi — palica gre skozi brez rezerve za ravnanje roba.',
        });
      }
    });
  });

  // 3. kosi, razdeljeni na odseke (spoj na terenu)
  bars.forEach((b) => {
    // v3.32: kosi, ki so razdeljeni na dele (spoj) — označeni v pieces[].split
    const split = (b.pieces || []).filter((p) => p.split).reduce((s2, p) => s2 + p.qty, 0);
    if (split > 0) {
      out.push({
        level: 'warn',
        text: `${b.profile.code}: ${split} kosov je daljših od palice — spoj na ${(model.railSplices && model.railSplices.length) ? model.railSplices.map((x) => num(x)).join(' / ') + ' mm (poravnan s stebrom)' : 'označenem mestu'}.`,
        hint: 'Preveri, ali je spoj predviden v risbi (in ali je na spoju steber oz. nosilec).',
      });
    }
  });

  // 3b. palice, porabljene do konca (kos = dolžina palice, brez dodatka za obrez)
  bars.forEach((b) => {
    const full = (b.bars || []).filter((bar) => bar.cuts.length === 1 && Math.abs(bar.cutMm - b.stock) < 1);
    if (full.length) {
      out.push({
        level: 'warn',
        text: `${b.profile.code}: ${full.length} palic porabljenih do konca (kos = ${b.stock} mm = zaloga) — ni dodatka za obrez.`,
        hint: 'Preveri dejansko dolžino zaloge; krajša palica pomeni, da kos ne gre skozi. Rešitev je daljša zaloga.',
      });
    }
  });

  // 4. spone / vijaki: primerjava z geometrijo (predpis 20–22 kos/m²)
  const spona = model.bars.spona;
  if (spona && model.areaM2) {
    const perM2 = spona.totalPieces / model.areaM2;
    if (perM2 < 18 || perM2 > 24) {
      const geo = Math.round(model.areaM2 * 21);
      out.push({
        level: perM2 > 24 ? 'bad' : 'warn',
        text: `Sponke ${perM2.toFixed(1).replace('.', ',')} kos/m² — predpis 20–22 (${num(spona.totalPieces)} kos proti ${num(geo)} po geometriji).`,
        hint: 'Količina sponk je v tem koraku še ocena; popravek količin je v v3.17.',
      });
    }
  }

  // 5. reža med deskami
  const gap = Number(model.gap);
  if (model.kind === 'deck' && gap > 0 && (gap < 4 || gap > 8)) {
    out.push({
      level: 'warn',
      text: `Reža med deskami ${num(gap)} mm — za teraso je predpis 5–6 mm (raztezek).`,
      hint: 'Premajhna reža pri vročini zapre deske, prevelika pusti vijake vidne.',
    });
  }
  return out;
}

function wsSegs(d) {
  let raw = d && d.segments;
  if (typeof raw === 'string') { try { raw = JSON.parse(raw || '[]'); } catch (e) { raw = []; } }
  if (!Array.isArray(raw)) return [];
  // prenaša oba zapisa: {label, length_cm} (iz izmere) in {label, cm} (iz urejevalnika)
  return raw
    .map((x, i) => ({
      label: String((x && x.label) || 'ABCDEFGHIJKL'[i] || 'S' + (i + 1)),
      cm: Number(x && (x.cm || x.length_cm)) || 0,
    }))
    .filter((x) => x.cm > 0);
}

// ── model: ograja ───────────────────────────────────────────────────────────
function wsFenceModel(d) {
  const segs0 = wsSegs(d).map((x, i) => ({ ...x, label: x.label || 'ABCDEFGHIJKL'[i] }));
  const multi = segs0.length > 1;
  const L = multi ? segs0.reduce((a, x) => a + x.cm, 0) : Math.max(50, Number(d.length_cm) || 100); // cm
  const H = Math.max(40, Number(d.height_cm) || 110);      // cm
  const S = Math.max(40, Number(d.post_spacing) || 120);   // cm
  const post = Math.max(30, Number(d.post_size) || 68);    // mm
  const bw = Math.max(40, wsSnapBoardW(d.board_w));       // mm
  const gap = Math.max(0, Number(d.board_gap) || 8);       // mm
  const vertical = d.board_dir === 'pokoncno';
  const Wmm = L * 10, Hmm = H * 10;

  // polja in stebri: pri odsekih se vsak odsek deli sam, vogal med odsekoma je en steber
  const runs = multi ? segs0.map((x) => ({ label: x.label, cm: x.cm, n: Math.max(1, Math.ceil(x.cm / S)) }))
    : [{ label: 'A', cm: L, n: Math.max(1, Math.ceil(L / S)) }];
  const n = runs.reduce((a, r) => a + r.n, 0);
  const step = Wmm / n;                                   // povprečno polje (za enojno izvedbo)
  const posts = multi ? runs.reduce((a, r) => a + r.n, 0) + 1 : runs[0].n + 1;
  const clearPanel = Math.round((runs[0].cm * 10) / runs[0].n - post);
  const topRail = 60, botRail = 40;
  const clearH = Math.round(Hmm - topRail - botRail);
  const segInfo = runs.map((r) => ({
    label: r.label, L: r.cm, n: r.n, posts: r.n,
    step: Math.round((r.cm * 10) / r.n),
    clearPanel: Math.round((r.cm * 10) / r.n - post),
  }));

  const pieces = [];
  const boards = [];
  const skrito = bw <= 70;   // romb (67 mm) = skrito vijačenje prek alu cevi in L-kotnikov
  if (!vertical) {
    const rows = Math.max(1, Math.floor((clearH + gap) / (bw + gap)));
    const usedH = rows * bw + (rows - 1) * gap;
    for (let r = 0; r < rows; r++) boards.push({ y: usedH - (r + 1) * bw - r * gap, h: bw });
    runs.forEach((r) => {
      const rmm = Math.round(r.cm * 10);
      const panelLen = Math.round(rmm / r.n - post);
      pieces.push({ key: 'deska140', len: panelLen, qty: rows * r.n });
      pieces.push({ key: 'letva60', len: rmm, qty: 2 });
      // V2 zaključni letvi (zgoraj/spodaj): vijak na 30 cm
      pieces.push({ key: 'vijak42', len: 1, qty: wsFixQty(2 * (Math.ceil(rmm / 300) + 1)) });
      // V5 ročaj: vijak na vsakih 50 cm (navodilo proizvajalca)
      pieces.push({ key: 'vijak42', len: 1, qty: wsFixQty(Math.ceil(rmm / WS_FIX.handrailSpacingMm) + 1) });
      if (skrito) {
        // romb brez alu cevi ni mogoč; skrito vijačenje prek L-kotnikov
        pieces.push({ key: 'aluProfil', len: panelLen, qty: rows * r.n });
        pieces.push({ key: 'kotnik', len: 1, qty: rows * r.n * 2 });
        pieces.push({ key: 'vijak39', len: 1, qty: wsFixQty(rows * r.n * 2) });
      }
    });
    pieces.push({ key: 'steber68', len: Math.round(Hmm), qty: posts });
    if (!skrito) pieces.push({ key: 'vijak50', len: 1, qty: wsFixQty(rows * n * WS_FIX.screwPerBoardSupport * 2) });
    pieces.push({ key: 'pritrdilo', len: 1, qty: posts });
    return {
      kind: 'fence', L, H, Wmm, Hmm, n, step, posts, post, clearPanel, bw, gap, vertical,
      // v3.22: kotnik + kniping vijak na vsakem stebru z vsake strani, ročaj na 50 cm
      fx: [
        { k: 'V2', qty: 2 * (Math.ceil(Wmm / 300) + 1) },
        { k: skrito ? 'V7' : 'V4', qty: rows * (n + 1) * 2 },
        { k: 'V5', qty: Math.ceil(Wmm / WS_FIX.handrailSpacingMm) + 1 },
      ],
      rows, clearH, topRail, botRail, boards, multi, segs: segInfo,
      railSplices: multi ? [] : wsSplicePlan(Math.round(runs[0].cm * 10), WS_P.letva60.stock, Math.round(step)).splices,
      bars: wsBars(pieces, { snap: Math.round(step) }),
      areaM2: (Wmm * Hmm) / 1e6,
      lineM: Wmm / 1000,
      wastePct: 0,
      notes: [`Ostanek višine nad deskami: ${Math.round(clearH - usedH)} mm (zaprt z letvijo).`]
        .concat(multi ? [`Odseki: ${segInfo.map((x) => `${x.label} ${(x.L / 100).toFixed(2).replace('.', ',')} m`).join(' + ')} — razrez poteka čez vse odseke, ostanki se porabijo.`] : []),
      warning: clearPanel < 2 * bw ? ['Svetla širina polja je manjša od 2 desk — preverite razmik stebrov.'] : [],
    };
  }
  // pokončne deske
  const cols = Math.max(1, Math.floor((Wmm + gap) / (bw + gap)));
  for (let c = 0; c < cols; c++) boards.push({ x: c * (bw + gap), h: bw });
  runs.forEach((r) => {
    const c2 = Math.max(1, Math.floor((r.cm * 10 + gap) / (bw + gap)));
    const rmm = Math.round(r.cm * 10);
    pieces.push({ key: 'deska140', len: clearH, qty: c2 });
    pieces.push({ key: 'letva60', len: rmm, qty: 2 });
    pieces.push({ key: 'vijak42', len: 1, qty: wsFixQty(2 * (Math.ceil(rmm / 300) + 1)) });
    pieces.push({ key: 'vijak42', len: 1, qty: wsFixQty(Math.ceil(rmm / WS_FIX.handrailSpacingMm) + 1) });
    if (skrito) {
      pieces.push({ key: 'aluProfil', len: clearH, qty: c2 });
      pieces.push({ key: 'kotnik', len: 1, qty: c2 * 2 });
      pieces.push({ key: 'vijak39', len: 1, qty: wsFixQty(c2 * 2) });
    }
  });
  pieces.push({ key: 'steber68', len: Math.round(Hmm), qty: posts });
  if (!skrito) pieces.push({ key: 'vijak50', len: 1, qty: wsFixQty(cols * WS_FIX.screwPerBoardSupport * 2) });
  pieces.push({ key: 'pritrdilo', len: 1, qty: posts });
  return {
    kind: 'fence', L, H, Wmm, Hmm, n, step, posts, post, clearPanel, bw, gap, vertical,
    fx: [
      { k: 'V2', qty: 2 * (Math.ceil(Wmm / 300) + 1) },
      { k: skrito ? 'V7' : 'V4', qty: cols * 4 },
      { k: 'V5', qty: Math.ceil(Wmm / WS_FIX.handrailSpacingMm) + 1 },
    ],
    rows: 1, cols, clearH, topRail, botRail, boards, multi, segs: segInfo,
    bars: wsBars(pieces, { snap: Math.round(step) }), areaM2: (Wmm * Hmm) / 1e6, lineM: Wmm / 1000,
    notes: [`Pokončne deske: ${cols} kos po ${Math.round(clearH)} mm.`], warning: [],
  };
}

const wsNum2 = (v) => Number(v || 0).toLocaleString('sl-SI', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ── v3.63: deske po tlorisu ─────────────────────────────────────────────────
// Deske tečejo v vrstah; pri L/U orisu vsaka vrsta ni enako dolga. Prej je
// Delavnica za 8,25 m² teraso narezala 19 vrst × 2 kosa po 2,00 m = 76 m desk,
// pakirna lista pa je pisala 8,91 m² (8,25 + 8 %). Zdaj se dolžine berejo iz
// orisa — enako kot pri nosilcih (wsDeckJoistPlan).
function wsDeckBoardPlan(outline, rows, bwMm, gapMm, boardsAlongX) {
  const o = wsDeckOutlinePts(outline && outline.pts ? outline.pts : outline);
  if (!o) return null;
  const alongCm = boardsAlongX ? o.wCm : o.hCm;     // dolžina deske
  const acrossCm = boardsAlongX ? o.hCm : o.wCm;    // smer vrst
  const stock = (typeof WS_P !== 'undefined' && WS_P.deska140 && WS_P.deska140.stock) || 3000;
  const groups = [];
  const rowRuns = [];          // v3.64: tudi za 3D — kje se vrsta začne in konča
  let totalMm = 0;
  for (let r = 0; r < rows; r++) {
    const at = ((r * (bwMm + gapMm) + bwMm / 2) / 10);   // sredina vrste v cm
    if (at > acrossCm) break;
    // deske vzdolž X → vrsta je vodoravna: x-odseke iščemo pri danem y (zamenjane osi)
    const pts = boardsAlongX ? o.pts.map((q) => ({ x: q.y, y: q.x })) : o.pts;
    const runs = wsDeckLineRuns(pts, Math.max(1e-4, Math.min(alongCm - 1e-4, at)));
    if (runs.length) rowRuns.push({ y: (r * (bwMm + gapMm)) / 10, runs });
    runs.forEach(([a, b]) => {
      const full = Math.round((b - a) * 10);              // mm
      if (full < 50) return;
      const parts = Math.max(1, Math.ceil(full / stock));
      const len = Math.round(full / parts);
      const hit = groups.find((g) => g.lenMm === len);
      if (hit) hit.qty += parts; else groups.push({ lenMm: len, qty: parts });
      totalMm += full;
    });
  }
  if (!groups.length) return null;
  groups.sort((a, b) => b.lenMm - a.lenMm);
  return {
    groups, rows: rowRuns, totalMm, totalM: Math.round((totalMm / 1000) * 100) / 100,
    pieces: groups.reduce((s2, g) => s2 + g.qty, 0),
    areaM2: Math.round((totalMm / 1000) * (bwMm / 1000) * 100) / 100,
  };
}

// ── v3.62: nosilci po dejanskem tlorisu (L/U oris) ──────────────────────────
// Do zdaj je Delavnica poznala le pravokotnik: pri L-terasi 8,25 m² je dobila
// 33 m nosilcev in površino 12 m², meritveni list pa 22,69 m in 8,25 m².
// Ta funkcija je edini vir resnice: iz orisa (v cm) in števila vrst izračuna,
// koliko je vsak nosilec dolg, koliko metrov je skupaj in koliko je površina.
function wsDeckOutlinePts(raw) {
  const arr = Array.isArray(raw) ? raw : (typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch (e) { return []; } })() : []);
  const pts = arr
    .map((p) => ({ x: Number(p && p.x), y: Number(p && p.y) }))
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (pts.length < 3) return null;
  // ploščina (Shoelace) — brez nje oris ni uporaben
  let a2 = 0;
  for (let i = 0; i < pts.length; i++) {
    const p1 = pts[i], p2 = pts[(i + 1) % pts.length];
    a2 += p1.x * p2.y - p2.x * p1.y;
  }
  if (Math.abs(a2) / 2 < 100) return null;   // < 0,01 m² — verjetno napaka pri risanju
  const minX = Math.min(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  return {
    pts: pts.map((p) => ({ x: p.x - minX, y: p.y - minY })),   // izhodišče v zgornji levi vogal
    areaCm2: Math.abs(a2) / 2,
    wCm: Math.max(...pts.map((p) => p.x)) - minX,
    hCm: Math.max(...pts.map((p) => p.y)) - minY,
  };
}

// presečišča navpične premice x z orisom (even-odd) → seznam odsekov [y1,y2]
function wsDeckLineRuns(pts, x) {
  const ys = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    if ((a.x <= x && b.x > x) || (b.x <= x && a.x > x)) {
      ys.push(a.y + ((x - a.x) * (b.y - a.y)) / (b.x - a.x));
    }
  }
  ys.sort((m, n) => m - n);
  const runs = [];
  for (let i = 0; i + 1 < ys.length; i += 2) {
    if (ys[i + 1] - ys[i] > 0.5) runs.push([ys[i], ys[i + 1]]);
  }
  return runs;
}

// count = število vrst (enako kot doslej: floor(W/S)+1), porazdeljeno enakomerno
function wsDeckJoistPlan(outline, count, boardDir) {
  const o = wsDeckOutlinePts(outline && outline.pts ? outline.pts : outline);
  if (!o) return null;
  const vertical = boardDir === 'pokoncno';   // deske pokončno → nosilci vodoravno
  const alongCm = vertical ? o.hCm : o.wCm;  // os, po kateri teče razmik
  const n = Math.max(2, Math.round(count) || 2);
  const positions = [];
  let totalCm = 0;
  for (let i = 0; i < n; i++) {
    const at = Math.min(alongCm, (i * alongCm) / (n - 1));
    // robna nosilca ležita točno na robu orisa — tam ray-cast ne najde presečišča,
    // zato ju vzorčimo malenkost znotraj in vzamemo daljši odsek (v3.62: prej je
    // pravokotna terasa 4 × 3 m dobila 10 vrst po 3 m namesto 11 = 33 m)
    const runsAt = (x) => {
      const xx = Math.max(1e-4, Math.min(alongCm - 1e-4, x));
      return vertical ? wsDeckLineRuns(o.pts.map((p) => ({ x: p.y, y: p.x })), xx) : wsDeckLineRuns(o.pts, xx);
    };
    let runs = runsAt(at);
    let lenCm = runs.reduce((s, r) => s + (r[1] - r[0]), 0);
    if (!(lenCm > 0)) {
      const alt = runsAt(at + 1e-3).concat(runsAt(at - 1e-3));
      const altLen = alt.reduce((s, r) => s + (r[1] - r[0]), 0);
      if (altLen > lenCm) { runs = alt; lenCm = altLen; }
    }
    positions.push({ at, runs, lenCm });
    totalCm += lenCm;
  }
  // enake dolžine združi (za razrez); daljše od palice razdeli na enake dele,
  // enako kot pri pravokotni terasi (joistSegs)
  const stock = (typeof WS_P !== 'undefined' && WS_P.nosilec && WS_P.nosilec.stock) || 6000;
  const groups = [];
  positions.forEach((p) => {
    if (!(p.lenCm > 0)) return;
    const full = Math.round(p.lenCm * 10);                 // mm
    const parts = Math.max(1, Math.ceil(full / stock));
    const len = Math.round(full / parts);
    const hit = groups.find((g) => g.lenMm === len);
    if (hit) hit.qty += parts; else groups.push({ lenMm: len, qty: parts });
  });
  groups.sort((a, b) => b.lenMm - a.lenMm);
  return {
    pts: o.pts, areaCm2: o.areaCm2, wCm: o.wCm, hCm: o.hCm,
    count: n, positions, groups,
    totalCm, totalM: Math.round((totalCm / 100) * 100) / 100,
    rectM: Math.round((n * (vertical ? o.wCm : o.hCm)) / 100 * 100) / 100,
    clipped: positions.some((p) => (vertical ? Math.abs(p.lenCm - o.wCm) : Math.abs(p.lenCm - o.hCm)) > 0.5),
  };
}

// ── model: terasa / napušč ──────────────────────────────────────────────────
function wsDeckModel(d, system) {
  // v3.66: `system` pride včasih kot ključ (»napusc« iz obrazca/izmere), včasih
  // kot opis sistema (wsSys objekt iz modelFor/kanona) — obešala in privzeti
  // nagib se morata odločiti po ključu, sicer ju kanon ni videl
  const sysKey = typeof system === 'string' ? system : String((system && system.key) || d.system || '');
  const isNapusc = sysKey === 'napusc' || (system && system.label === 'Napušč / strop');
  const L = Math.max(50, Number(d.length_cm) || 400);
  const D = Math.max(50, Number(d.height_cm) || 300);
  const S = Math.max(20, Number(d.post_spacing) || 40);
  const bw = Math.max(40, wsSnapBoardW(d.board_w));
  const gap = Math.max(0, Number(d.board_gap) || 5);
  const Wmm = L * 10, Dmm = D * 10;

  const rows = Math.max(1, Math.floor((Dmm + gap) / (bw + gap)));
  const usedD = rows * bw + (rows - 1) * gap;
  const segs = Math.max(1, Math.ceil(Wmm / (WS_P.deska140.stock || 3000)));
  const segLen = Math.round(Wmm / segs);
  // v3.17: nosilci so PREČNI na deske — razmak teče po dolžini (W), nosilec leži po globini (D).
  // Prej je bil razmak izračunan po globini in narisan po dolžini, zato so bile sponke napačne.
  const joistCount = Math.max(2, Math.floor(Wmm / (S * 10)) + 1);
  const joistSegs = Math.max(1, Math.ceil(Dmm / (WS_P.nosilec.stock || 6000)));
  const joistLen = Math.round(Dmm / joistSegs);

  const boards = [];
  for (let r = 0; r < rows; r++) boards.push({ y: r * (bw + gap), h: bw });
  const joists = [];
  for (let i = 0; i < joistCount; i++) joists.push({ x: Math.min(Wmm, (i * Wmm) / (joistCount - 1)) });

  // v3.62: če ima načrt izmerjen oris (L/U), se nosilci režejo po tlorisu —
  // enaki številki kot na meritvenem listu in terenskem paketu
  const plan = wsDeckJoistPlan(d.outline, joistCount, d.board_dir);
  const joistPieces = plan
    ? plan.groups.map((g) => ({ key: 'nosilec', len: g.lenMm, qty: g.qty }))
    : [{ key: 'nosilec', len: joistLen, qty: joistCount * joistSegs }];
  // brez orisa: vsak nosilec je sestavljen iz joistSegs kosov (joistLen), zato je
  // skupna dolžina joistCount × globina — prej je bilo 11 × 1,50 m = 16,5 m
  // namesto 33 m, medtem ko je list pisal 33 m
  const joistM = plan ? plan.totalM
    : Math.round(joistCount * ((d.board_dir === 'pokoncno' ? Wmm : Dmm) / 1000) * 100) / 100;
  // v3.63: ista logika za deske — dolžine po orisu (L/U)
  const boardPlanRaw = wsDeckBoardPlan(d.outline, rows, bw, gap, d.board_dir !== 'pokoncno');
  // pravokotnik ostane po starem (enaki kosi in enaka razrezna lista) — tloris
  // uporabimo le, kadar se dolžine desk od očrtanega pravokotnika res razlikujejo
  const boardPlan = (boardPlanRaw && Math.abs(boardPlanRaw.totalM - (rows * segs * segLen) / 1000) > 0.5)
    ? boardPlanRaw : null;
  const boardPieces = boardPlan
    ? boardPlan.groups.map((g) => ({ key: 'deska140', len: g.lenMm, qty: g.qty }))
    : [{ key: 'deska140', len: segLen, qty: rows * segs }];
  // v3.65: napušč visi — obešala na vsak nosilec, na ≤ 100 cm dolžine
  // (terasa leži na podkonstrukciji, zato obešal nima)
  const hangers = (() => {
    if (!isNapusc) return { qty: 0, perJoist: 0 };
    const runs = plan ? plan.positions : [];
    let qty = 0;
    runs.forEach((pos) => {
      (pos.runs || []).forEach(([a, b]) => {
        const lenCm = Math.max(0, b - a);
        if (lenCm < 1) return;
        qty += Math.max(2, Math.ceil(lenCm / 100) + 1);
      });
    });
    if (!plan) qty = joistCount * 2;
    return { qty, perJoist: joistCount ? Math.round((qty / joistCount) * 10) / 10 : 0 };
  })();
  // v3.66: NAGIB — napušč pada stran od hiše. Višina se meri po globini, zato je
  // padec = globina × nagib; tloris (površina, deske, nosilci) se s tem ne
  // spremeni, ker so to projekcije — spremeni se višina ob steni in na robu.
  const padDef = isNapusc ? 2 : 0;
  const padPct = (() => {
    const raw = d.pad_pct;
    if (raw === null || raw === undefined || raw === '') return padDef;
    const n = Number(raw);
    if (!Number.isFinite(n)) return padDef;
    return Math.max(0, Math.min(20, Math.round(n * 100) / 100));
  })();
  // globina, po kateri teče padec: pri orisu dejanski tloris, sicer globina načrta
  const slopeDepthCm = plan ? Math.round(plan.hCm) : D;
  const dropCm = Math.round(slopeDepthCm * padPct) / 100;
  const slope = {
    pct: padPct,
    depthCm: slopeDepthCm,
    dropCm: Math.round(dropCm * 10) / 10,
    angleDeg: Math.round(Math.atan(padPct / 100) * (180 / Math.PI) * 100) / 100,
    // ob steni je deska višje, na prostem robu nižje (globina + padec nazaj gor)
    highCm: Math.round((D + dropCm / 2) * 10) / 10,
    lowCm: Math.round((D - dropCm / 2) * 10) / 10,
    warn: padPct > 0 && (padPct < 1.5 || padPct > 5)
      ? `Nagib ${String(padPct).replace('.', ',')} % je zunaj priporočila 1,5–5 % — preveri odvod vode.`
      : '',
  };
  const pieces = [
    ...boardPieces,
    ...joistPieces,
    ...(hangers.qty ? [{ key: 'obesalo', len: 1, qty: hangers.qty }] : []),
    { key: 'spona', len: 1, qty: wsFixQty(Math.max(0, rows - 1) * joistCount + rows * WS_FIX.sponaPerRowEnd) },
    { key: 'vijak39', len: 1, qty: wsFixQty((Math.max(0, rows - 1) * joistCount + rows * WS_FIX.sponaPerRowEnd) * WS_FIX.screwPerSpona) },
    { key: 'distancnik', len: 1, qty: (joistCount - 1) * (joistSegs + 1) },
  ];
  return {
    kind: 'deck', system, systemKey: sysKey, L, D, Wmm, Dmm, rows, cols: joistCount, bw, gap, usedD,
    // v3.22: pritrdila, izračunana iz geometrije (koda = enaka kot na risbi)
    fx: [
      { k: 'V1', qty: Math.max(0, rows - 1) * joistCount + rows * WS_FIX.sponaPerRowEnd },
      { k: 'V2', qty: Math.ceil((2 * (Wmm + Dmm)) / 300) },
      { k: 'V3', qty: joistCount * joistSegs * 2 },
    ],
    boards, joists, joistCount,
    areaM2: plan ? plan.areaCm2 / 1e4 : (Wmm * Dmm) / 1e6,
    areaRectM2: (Wmm * Dmm) / 1e6,
    outlineMm: plan ? plan.pts.map((p) => ({ x: p.x * 10, y: p.y * 10 })) : null,
    joistM, joistPlan: plan, lineM: 0,
    bars: wsBars(pieces, { snap: Math.round((S || 0) * 10) }),   // spoj na nosilcu
    boardPlan, hangers, slope, padPct,
    boardM: boardPlan ? boardPlan.totalM : Math.round((rows * segs * segLen) / 1000 * 100) / 100,
    notes: [
      boardPlan
        ? `Deske: ${rows} vrst po tlorisu — ${wsNum2(boardPlan.totalM)} m (${boardPlan.pieces} kosov, ${wsNum2(boardPlan.areaM2)} m²).`
        : `Deske ${rows} vrst × ${segs} kos (${segLen} mm) — skupaj ${rows * segs} kos.`,
      plan
        ? `Nosilci: ${joistCount} vrst po tlorisu — ${wsNum2(plan.totalM)} m (očrtano bi bilo ${wsNum2(plan.rectM)} m), razmik ${Math.round(Wmm / Math.max(1, joistCount - 1))} mm.`
        : `Nosilci: ${joistCount} × ${joistLen} mm, razmik ${Math.round(Wmm / Math.max(1, joistCount - 1))} mm (prečno na deske).`,
      ...(hangers.qty ? [`Obešala: ${hangers.qty} kos (na ≤ 100 cm vsakega nosilca, ${hangers.perJoist} na nosilec).`] : []),
      ...(slope.pct > 0 ? [`Nagib: ${wsNum2(slope.pct)} % — padec ${wsNum2(slope.dropCm)} cm na ${slope.depthCm} cm globine (kot ${String(slope.angleDeg).replace('.', ',')}°), ob steni ${wsNum2(slope.highCm)} cm, na robu ${wsNum2(slope.lowCm)} cm.`] : []),
      ...(slope.warn ? [slope.warn] : []),
    ],
    warning: Dmm - usedD > bw ? [] : [],
  };
}

// ── model: fasada / pregradna stena ─────────────────────────────────────────
function wsWallModel(d, system) {
  const L = Math.max(50, Number(d.length_cm) || 400);
  const H = Math.max(50, Number(d.height_cm) || 250);
  const S = Math.max(20, Number(d.post_spacing) || 50);
  const bw = Math.max(40, wsSnapBoardW(d.board_w));
  const gap = Math.max(0, Number(d.board_gap) || 6);
  const post = Math.max(30, Number(d.post_size) || 40);
  const Wmm = L * 10, Hmm = H * 10;
  const vertical = d.board_dir !== 'vzdolz';

  const pieces = [];
  const boards = [];
  if (vertical) {
    const cols = Math.max(1, Math.floor((Wmm + gap) / (bw + gap)));
    for (let c = 0; c < cols; c++) boards.push({ x: c * (bw + gap), w: bw });
    const nMorV = Math.max(2, Math.ceil(Hmm / 750) + 1);   // morale vodoravno, na ~75 cm višine
    pieces.push({ key: 'deska140', len: Math.round(Hmm), qty: cols });
    pieces.push({ key: 'morala46', len: Math.round(Wmm), qty: nMorV });
    pieces.push({ key: 'vijak50', len: 1, qty: wsFixQty(cols * nMorV) });
    pieces.push({ key: 'klip', len: 1, qty: cols * nMorV });
    pieces.push({ key: 'distancnik', len: 1, qty: cols * 2 });
    return {
      kind: 'wall', system, L, H, Wmm, Hmm, bw, gap, post, vertical, cols,
      fx: [
        { k: 'V6', qty: cols * Math.max(2, Math.ceil(Hmm / 750) + 1) },
        { k: 'V3', qty: Math.max(2, Math.ceil(Wmm / 750) + 1) * 3 },
      ],
      morales: Math.max(2, Math.ceil(Hmm / 750) + 1),
      rows: 0, boards, postsN: Math.max(2, Math.ceil(L / S) + 1), clearH: Math.round(Hmm),
      areaM2: (Wmm * Hmm) / 1e6, lineM: 0, bars: wsBars(pieces, { snap: 0 }),
      notes: [`Pokončne deske: ${cols} kos × ${Math.round(Hmm)} mm, reža ${gap} mm.`], warning: [],
    };
  }
  const rows = Math.max(1, Math.floor((Hmm + gap) / (bw + gap)));
  for (let r = 0; r < rows; r++) boards.push({ y: r * (bw + gap), h: bw });
  const segs = Math.max(1, Math.ceil(Wmm / (WS_P.deska140.stock || 3000)));
  const nMorH = Math.max(2, Math.ceil(Wmm / 750) + 1);
  pieces.push({ key: 'deska140', len: Math.round(Wmm / segs), qty: rows * segs });
  pieces.push({ key: 'morala46', len: Math.round(Hmm), qty: nMorH });
  pieces.push({ key: 'vijak50', len: 1, qty: wsFixQty(rows * segs * nMorH) });
  pieces.push({ key: 'klip', len: 1, qty: rows * segs * nMorH });
  return {
    kind: 'wall', system, L, H, Wmm, Hmm, bw, gap, post, vertical, cols: 0, rows, boards,
    fx: [
      { k: 'V6', qty: rows * segs * Math.max(2, Math.ceil(Wmm / 750) + 1) },
      { k: 'V3', qty: Math.max(2, Math.ceil(Wmm / 750) + 1) * 3 },
    ],
    postsN: Math.max(2, Math.ceil(L / S) + 1), clearH: rows * bw + (rows - 1) * gap,
    areaM2: (Wmm * Hmm) / 1e6, lineM: 0, bars: wsBars(pieces, { snap: 0 }),
    notes: [`Vodoravne deske: ${rows} vrst × ${segs} kos.`], warning: [],
  };
}

// ── v3.24: STOPNICE — širina, število stopnic, višina (17) in gaz (30) ─────
// Stopnica = 2 deski po 150 mm (gaz 30 cm), položeni prek širine stopnic.
// Nosilca sta 2 (morala 40×60), ročaj je opcijski (privzeto zraven).
function wsStairsModel(d) {
  const Wcm = Math.max(50, Number(d.length_cm) || 100);          // širina stopnic (cm)
  const n = Math.max(1, Math.round(Number(d.height_cm) || 5));   // število stopnic
  const rise = Math.max(10, Number(d.post_spacing) || 17);       // višina stopnice (cm)
  const tread = Math.max(20, Number(d.tread_cm) || 30);          // gaz (cm)
  const bw = Math.max(40, wsSnapBoardW(d.board_w));
  const gap = Math.max(0, Number(d.board_gap) || 5);
  const Wmm = Wcm * 10;
  const riseMm = Math.round(rise * 10), treadMm = Math.round(tread * 10);
  const totalRise = riseMm * n, totalGoing = treadMm * n;
  const slopeMm = Math.round(Math.sqrt(totalRise * totalRise + totalGoing * totalGoing));
  const perStep = Math.max(1, Math.ceil((treadMm + gap) / (bw + gap)));
  const boardsTotal = perStep * n;
  const handrail = d.handrail !== false;

  const pieces = [];
  pieces.push({ key: 'deska140', len: Math.round(Wmm), qty: boardsTotal });
  pieces.push({ key: 'morala46', len: slopeMm + 120, qty: 2 });               // 2 nosilca
  if (handrail) pieces.push({ key: 'rocaj92', len: slopeMm + 300, qty: 1 });
  pieces.push({ key: 'vijak50', len: 1, qty: wsFixQty(boardsTotal * 2) });     // V4: deska → nosilec
  pieces.push({ key: 'vijak60', len: 1, qty: wsFixQty(4) });                   // V3: nosilec → tla
  if (handrail) pieces.push({ key: 'vijak42', len: 1, qty: wsFixQty(Math.ceil(slopeMm / 500) + 1) });

  const fx = [
    { k: 'V4', qty: boardsTotal * 2 },
    { k: 'V3', qty: 4 },
  ];
  if (handrail) fx.push({ k: 'V5', qty: Math.ceil(slopeMm / 500) + 1 });

  const warn = [];
  if (rise > 18) warn.push(`Višina stopnice ${rise} cm je več kot 18 cm — preveri udobje in soglasje stranke.`);
  if (tread < 26) warn.push(`Gaz ${tread} cm je manj kot 26 cm — stopnica bo strma.`);
  if (totalRise > 3000) warn.push(`Skupna višina ${Math.round(totalRise / 10)} cm — potrebna je vmesna podesta ali dodatna opora.`);

  return {
    kind: 'stairs', system: 'stopnice',
    Wcm, n, rise, tread, bw, gap, Wmm, Dmm: totalGoing, Hmm: totalRise, riseMm, treadMm, totalRise, totalGoing, slopeMm,
    perStep, boardsTotal, handrail, post: 60, postsN: 2,
    areaM2: (Wmm * (totalGoing + 100)) / 1e6,
    lineM: Wmm / 1000,
    boards: [], rows: n, cols: 1, clearH: totalRise,
    fx, bars: wsBars(pieces, { snap: 0 }),
    notes: [
      `${n} stopnic ${rise}/${tread} cm · širina ${Wcm} cm · ${perStep} deski na stopnico (${boardsTotal} kos).`,
      `Nosilca 2 × morala 40×60, dolžina ${Math.round((slopeMm + 120) / 10)} cm; ${handrail ? 'ročaj WoodCore 92×45' : 'brez ročaja'}.`,
      warn.length ? warn[0] : 'Višina ≤ 18 cm in gaz ≥ 26 cm — v skladu z navodili.',
    ],
    warning: warn,
  };
}

// ── v3.24: KLOP — dolžina, višina sedišča, globina, naslon ─────────────────
function wsBenchModel(d) {
  const Lcm = Math.max(60, Number(d.length_cm) || 200);
  const seatH = Math.max(35, Number(d.height_cm) || 45);   // višina sedišča (cm)
  const depth = Math.max(30, Number(d.post_spacing) || 45);
  // 0 = brez naslona (zato ne sme pasti na privzeto vrednost)
  const backRaw = d.back_cm;
  const back = (backRaw === '' || backRaw == null) ? 28 : Math.max(0, Number(backRaw) || 0);
  const bw = Math.max(40, wsSnapBoardW(d.board_w));
  const gap = Math.max(0, Number(d.board_gap) || 5);
  const Lmm = Lcm * 10;
  const seatBoards = Math.max(1, Math.ceil((depth * 10 + gap) / (bw + gap)));
  const backBoards = back > 0 ? Math.max(1, Math.ceil((back * 10 + gap) / (bw + gap))) : 0;
  const legs = Lcm >= 250 ? 3 : 2;
  const boards = seatBoards + backBoards;

  const pieces = [];
  pieces.push({ key: 'deska140', len: Math.round(Lmm), qty: boards });
  pieces.push({ key: 'morala46', len: Math.round(seatH * 10), qty: legs });   // noge 40×60
  pieces.push({ key: 'morala46', len: Math.round(Math.min(Lmm, depth * 10)), qty: 2 }); // prečke
  pieces.push({ key: 'spona', len: 1, qty: wsFixQty(Math.max(1, seatBoards - 1) * legs * 2) });
  pieces.push({ key: 'vijak50', len: 1, qty: wsFixQty(boards * legs * 2) });

  return {
    kind: 'bench', system: 'klop',
    Lcm, seatH, depth, back, bw, gap, Lmm,
    Wmm: Lmm, Dmm: Math.round(depth * 10), Hmm: Math.round((seatH + back) * 10),
    seatBoards, backBoards, boards, legs, post: 60, postsN: legs,
    areaM2: (Lmm * depth * 10) / 1e6,
    lineM: Lmm / 1000,
    rows: boards, cols: 1,
    fx: [
      { k: 'V1', qty: Math.max(1, seatBoards - 1) * legs * 2 },
      { k: 'V4', qty: boards * legs * 2 },
    ],
    bars: wsBars(pieces, { snap: 0 }),
    notes: [
      `Sedišče ${seatBoards} desk × ${Math.round(depth)} cm globine, ${back ? `naslon ${backBoards} deski (${back} cm)` : 'brez naslona'}.`,
      `${legs} nogi 40×60 (${Math.round(seatH)} cm), ${boards} desk skupaj, reža ${gap} mm.`,
      'Spone V1 med deskami, vijaki V4 skozi desko v nogo (luknja +1 mm).',
    ],
    warning: back && back > 45 ? ['Naslon nad 45 cm — preveri, da ne ovira naslona za hrbet pri sedenju.'] : [],
  };
}

// ── skupni izračun: model + masa + cena + količine za ponudbo ───────────────
// v3.29: odrezki s police se porabijo pred novo palico (nastavi jih wsCompute)
let WS_OFFCUT_POOL = [];
// v3.74: v pisarni so odrezki s police privzeto vklopljeni — če kos gre iz ostanka,
// naj se to vidi v izračunu in v ceni. Kdor želi brez (ali teren, kjer je izbira
// uporabnikova), poda use_offcuts: false/true in izbira ostane njegova.
let WS_OFFCUTS_DEFAULT = true;

function wsCompute(d) {
  const system = WS_SYSTEMS[d.system] ? d.system : 'ograja';
  // odrezki se upoštevajo le, ko uporabnik to želi (in ko so naloženi)
  try {
    // register odrezkov: v pisarni S.data.offcuts, na terenu pa MO.offcuts.rows
    let list = (typeof S !== 'undefined' && S.data && Array.isArray(S.data.offcuts) && S.data.offcuts.length) ? S.data.offcuts : null;
    if (!list && typeof MO !== 'undefined' && MO && MO.offcuts && Array.isArray(MO.offcuts.rows)) list = MO.offcuts.rows;
    const wantOffcuts = (d.use_offcuts === undefined || d.use_offcuts === null) ? WS_OFFCUTS_DEFAULT : !!d.use_offcuts;
    WS_OFFCUT_POOL = (wantOffcuts && list) ? list.map((x) => ({ key: x.profile, len: Number(x.len_mm) || 0, qty: Number(x.qty) || 1 })) : [];
  } catch (e) { WS_OFFCUT_POOL = []; }
  const sys = wsSys(system);
  let m;
  if (sys.kind === 'fence') m = wsFenceModel(d);
  else if (sys.kind === 'deck') m = wsDeckModel(d, system);
  else if (sys.kind === 'stairs') m = wsStairsModel(d);
  else if (sys.kind === 'bench') m = wsBenchModel(d);
  else m = wsWallModel(d, system);

  m.system = system;
  m.systemLabel = sys.label;
  const keys = Object.keys(m.bars);
  m.kg = keys.reduce((s, k) => s + m.bars[k].kg, 0);
  m.parts = keys.reduce((s, k) => s + m.bars[k].eur, 0);
  m.barsCount = keys.reduce((s, k) => s + m.bars[k].barsCount, 0);
  m.piecesCount = keys.reduce((s, k) => s + (m.bars[k].minor ? 0 : m.bars[k].totalPieces), 0);
  m.minorCount = keys.reduce((s, k) => s + (m.bars[k].minor ? m.bars[k].totalPieces : 0), 0);
  const usable = keys.reduce((s, k) => s + m.bars[k].usedMm, 0);
  const barMm = keys.reduce((s, k) => s + (m.bars[k].barMm || 0), 0);
  m.wastePct = barMm ? (keys.reduce((s, k) => s + m.bars[k].wasteMm, 0) / barMm) * 100 : 0;
  m.totalMm = usable;
  // v3.16: kerf, odrezki in odpadek v € (za odločitev, ne le za informacijo)
  m.kerfMm = keys.reduce((s, k) => s + (m.bars[k].kerfMm || 0), 0);
  m.remnantMm = keys.reduce((s, k) => s + (m.bars[k].remnantMm || 0), 0);
  m.remnantCount = keys.reduce((s, k) => s + ((m.bars[k].remnants || []).length), 0);
  m.wasteEur = keys.reduce((s, k) => s + (m.bars[k].wasteEur || 0), 0);
  m.scrapMm = keys.reduce((s, k) => s + (m.bars[k].scrapMm || 0), 0);
  m.scrapPct = barMm ? (m.scrapMm / barMm) * 100 : 0;
  m.remnantEur = keys.reduce((s, k) => s + (m.bars[k].remnantEur || 0), 0);
  // v3.29: izkoristek (kosi / kupljene palice), uporabni ostanki in odpadek ločeno
  m.barMm = barMm;                       // kupljene palice
  m.usedMm = usable;                     // dolžina vseh kosov
  // v3.32: kosi, daljši od palice — kje je spoj in iz koliko delov je kos
  m.splices = [];
  keys.forEach((k) => {
    const b = m.bars[k];
    ((b.pieces || []).filter((p) => p.split && (p.codes || []).length)).forEach((p) => {
      m.splices.push({ code: (b.profile || {}).code || k, len: p.len, qty: p.qty || (p.codes || []).length });
    });
  });
  // v3.34: vogali lomljene ograje — koliko rezov prihrani rez glava–rep
  m.sharedCuts = wsSharedCuts(m);
  m.offcutBars = keys.reduce((s, k) => s + (m.bars[k].offcutBars || 0), 0);  m.offcutMm = keys.reduce((s, k) => s + (m.bars[k].offcutUsedMm || 0), 0);
  // v3.29: vhod v izračun so kupljene palice + material s police, zato izkoristek ≤ 100 %
  m.inputMm = barMm + m.offcutMm;
  m.yieldPct = m.inputMm ? (usable / m.inputMm) * 100 : 100;
  m.remnantPct = m.inputMm ? (m.remnantMm / m.inputMm) * 100 : 0;
  m.sanity = [];

  const mont = sys.montaza;
  const qty = mont.unit === 'm' ? m.lineM : m.areaM2;
  m.montaza = { qty: Math.round(qty * 100) / 100, unit: mont.unit, price: mont.price, sum: Math.round(qty * mont.price * 100) / 100 };
  m.material = Math.round((m.parts + m.drillsEur) * 100) / 100;
  m.total = Math.round((m.parts + m.drillsEur + m.montaza.sum) * 100) / 100;

  // v3.17: svedri — koliko vrtin, toliko svedrov (1 sveder ≈ 70 vrtin)
  const holes = {
    sv32: (m.bars.vijak39 ? m.bars.vijak39.totalPieces : 0),                    // skozi alu
    sv42: (m.bars.vijak39 ? m.bars.vijak39.totalPieces : 0),                    // luknja v rombu
    sv50: (m.bars.vijak42 ? m.bars.vijak42.totalPieces : 0),                    // ročaj / letve
    sv60: ((m.bars.vijak50 ? m.bars.vijak50.totalPieces : 0) + (m.bars.vijak60 ? m.bars.vijak60.totalPieces : 0)),
  };
  m.drills = Object.keys(holes).filter((k) => holes[k] > 0).map((k) => ({
    key: k,
    name: WS_P[k].name,
    holes: holes[k],
    qty: Math.max(1, Math.ceil(holes[k] / WS_FIX.holesPerDrill)),
    eur: Math.max(1, Math.ceil(holes[k] / WS_FIX.holesPerDrill)) * WS_P[k].eurKos,
  }));
  m.drillsEur = m.drills.reduce((s2, d) => s2 + d.eur, 0);
  // material in skupaj se obračunata šele zdaj, ko so znani svedri
  m.material = Math.round((m.parts + m.drillsEur) * 100) / 100;
  m.total = Math.round((m.parts + m.drillsEur + m.montaza.sum) * 100) / 100;

  // količine za ponudbo
  const rows = [];
  keys.forEach((k) => {
    const b = m.bars[k];
    const prof = b.profile;
    if (prof.eurKos != null) {
      rows.push({ desc: prof.name + ' (kos)', qty: b.totalPieces, unit: 'kos', price: prof.eurKos });
    } else {
      rows.push({ desc: prof.name + ' (m)', qty: Math.round((b.usedMm / 1000) * 100) / 100, unit: 'm', price: prof.eurM });
    }
  });
  m.drills.forEach((d) => rows.push({ desc: `${d.name} (kos)`, qty: d.qty, unit: 'kos', price: WS_P[d.key].eurKos }));
  rows.push({ desc: `Montaža ${sys.label.toLowerCase()} (${mont.unit})`, qty: m.montaza.qty, unit: mont.unit, price: mont.price });
  m.bom = rows;
  m.warning = m.warning || [];
  m.sanity = wsSanity(m);
  // v3.26: pravila montaže, naročilo po pakiranjih, masa pošiljke
  m.rules = wsRules(d, m);
  m.rulesFail = m.rules.filter((r) => r.ok === false).length;
  m.order = wsOrder(m);
  m.orderPcs = m.order.reduce((s3, l) => s3 + (l.order || 0), 0);
  m.shipKg = m.kg;                 // masa palic (drobni material ni vračunan)
  m.shipBars = m.barsCount;
  return m;
}

// ── A4 delavniška risba (ležeče) ────────────────────────────────────────────
function buildWorkshopSvg(d, model, opt = {}) {
  const W = 1120, H = 792;
  const INK = '#1c1917', MUT = '#57534e', LINE = '#d6d2cc', ACC = '#b45309';
  const F = 'font-family="Inter, system-ui, sans-serif"';
  const m = model || wsCompute(d);
  const sys = wsSys(m.system);
  const rev = Number(d.rev) || 1;
  const el = [];

  const t = (x, y, text, size = 10, weight = '400', anchor = 'start', fill = INK, extra = '') =>
    `<text x="${x}" y="${y}" ${F} font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}" ${extra}>${esc(String(text))}</text>`;

  // okvir
  el.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>`);
  el.push(`<rect x="16" y="16" width="${W - 32}" height="${H - 32}" fill="none" stroke="${LINE}" stroke-width="1.5"/>`);
  el.push(t(34, 50, 'DELAVNIŠKA RISBA', 17, '700'));
  el.push(t(34, 68, `${sys.label} · ${d.title || 'brez naziva'}`, 11.5, '400', 'start', MUT));
  el.push(t(W - 34, 44, 'ROKSAL d.o.o. · WPC WOODCORE', 12.5, '700', 'end', ACC));
  el.push(t(W - 34, 62, 'Ljubljanska cesta 24, Kranj · 04 201 55 20 · info@roksal.si', 10, '400', 'end', MUT));
  el.push(`<rect x="${W - 34 - 54}" y="70" width="54" height="0" fill="none"/>`);
  el.push(t(W - 34, 78, `R${rev}`, 13, '700', 'end', INK));
  el.push(t(34, 82, 'Pred razrezom preveri mere in zadnjo izdano revizijo.', 9, '700', 'start', '#b91c1c'));
  el.push(t(W - 96, 82, 'Mere v mm · tloris shematski · merilna palica pri tlorisu', 8.2, '400', 'end', MUT));
  el.push(`<line x1="16" y1="88" x2="${W - 16}" y2="88" stroke="${LINE}" stroke-width="1"/>`);

  // ── razporeditev
  const main = { x: 30, y: 100, w: 662, h: 396 };
  const second = { x: 30, y: 508, w: 662, h: 172 };
  const notes = { x: 30, y: 692, w: 662, h: 68 };
  const right = { x: 706, y: 100, w: 384 };
  const cutBox = { x: right.x, y: right.y, w: right.w, h: 366 };
  const sumBox = { x: right.x, y: 478, w: right.w, h: 118 };
  const tbBox = { x: right.x, y: 608, w: right.w, h: 152 };

  // ── glavni pogled
  el.push(`<rect x="${main.x}" y="${main.y}" width="${main.w}" height="${main.h}" fill="none" stroke="${LINE}"/>`);
  const multi = !!(m.multi && m.segs && m.segs.length > 1) && m.kind === 'fence';
  const mainLabel = m.kind === 'fence' ? (multi ? 'POGLED · razvito po odsekih' : 'POGLED')
    : m.kind === 'deck' ? 'TLORIS' : m.kind === 'stairs' ? 'POGLED S STRANI' : m.kind === 'bench' ? 'POGLED IN PROFIL' : 'POGLED';
  const mainSub = m.kind === 'wall' ? 'razpored desk'
    : m.kind === 'deck' ? 'razpored desk in nosilcev'
    : m.kind === 'stairs' ? `${m.n} stopnic ${m.rise}/${m.tread} cm · širina ${m.Wcm} cm`
    : m.kind === 'bench' ? `sedišče ${m.seatBoards} desk · ${m.seatH} cm · ${m.back ? 'z naslonom' : 'brez naslona'}`
    : 'razpored stebrov in desk';
  el.push(t(main.x + 12, main.y + 18, `${mainLabel} · ${mainSub}`, 10.5, '700', 'start', MUT));
  let draw = '';
  if (multi) {
    // razviti pogled: odseki drug ob drugem, širina sorazmerna z dolžino
    const bx = main.x + 24, by = main.y + 56, bw2 = main.w - 48;
    const gapS = 7;
    const stripH = 148, yTop = by;
    const avail = bw2 - gapS * (m.segs.length - 1);
    const total = m.segs.reduce((a, x) => a + x.L, 0) || 1;
    let cx = bx;
    m.segs.forEach((sg, i) => {
      const wSeg = Math.max(34, (sg.L / total) * avail);
      const sub = wsFenceModel({ ...d, segments: [], length_cm: sg.L });
      // shematski pogled odseka: steber = pokončna črta, deska = vodoravna
      draw += `<rect x="${cx}" y="${yTop}" width="${wSeg}" height="${stripH}" fill="#fcfaf7" stroke="${LINE}"/>`;
      const rowsB = Math.max(1, Math.min(12, sub.rows || 6));
      for (let r = 1; r < rowsB; r++) {
        const yy = yTop + (stripH / rowsB) * r;
        draw += `<line x1="${cx + 1}" y1="${yy.toFixed(1)}" x2="${(cx + wSeg - 1).toFixed(1)}" y2="${yy.toFixed(1)}" stroke="#e7ded2" stroke-width="1"/>`;
      }
      const pcs = Math.max(2, Math.min(28, sub.posts));
      for (let k = 0; k < pcs; k++) {
        const px = cx + (wSeg / (pcs - 1)) * k;
        draw += `<line x1="${px.toFixed(1)}" y1="${yTop - 3}" x2="${px.toFixed(1)}" y2="${yTop + stripH + 3}" stroke="${k === 0 || k === pcs - 1 ? ACC : '#9c948c'}" stroke-width="${k === 0 || k === pcs - 1 ? 2 : 1}"/>`;
      }
      // vogal med odsekoma = skupni steber
      if (i < m.segs.length - 1) draw += `<circle cx="${(cx + wSeg + gapS / 2).toFixed(1)}" cy="${yTop + stripH + 11}" r="3.2" fill="${ACC}"/>`;
      draw += t(cx + wSeg / 2, yTop - 9, `${sg.label}`, 10, '700', 'middle', ACC);
      draw += t(cx + wSeg / 2, yTop + stripH + 26, `${(sg.L / 100).toFixed(2).replace('.', ',')} m · ${sub.posts} st.`, 8.4, '400', 'middle', MUT);
      draw += t(cx + wSeg / 2, yTop + stripH + 38, `${sub.n} polj`, 8.0, '400', 'middle', '#8a827b');
      cx += wSeg + gapS;
    });
    draw += t(bx, yTop + stripH + 62, 'RAZVITO — odseki po meritvi, koti med njimi so označeni s točko (skupni steber). Skupna dolžina ' +
      (m.lineM).toFixed(2).replace('.', ',') + ' m, ' + m.posts + ' stebrov, ' + m.n + ' polj.', 8.6, '400', 'start', MUT);
    if (m.sharedCuts && m.sharedCuts.pairs) {
      el.push(wsDetailB(main.x + 24, main.y + 286, main.w - 48, 100, m));
    }
  } else if (m.kind === 'fence') draw = wsDrawFence(main.x + 24, main.y + 34, main.w - 48, main.h - 74, m, 1);
  else if (m.kind === 'deck') draw = wsDrawDeck(main.x + 24, main.y + 34, main.w - 48, main.h - 74, m, 1);
  else if (m.kind === 'stairs') draw = wsDrawStairs(main.x + 24, main.y + 34, main.w - 48, main.h - 74, m);
  else if (m.kind === 'bench') draw = wsDrawBench(main.x + 24, main.y + 34, main.w - 48, main.h - 74, m);
  else draw = wsDrawWall(main.x + 24, main.y + 34, main.w - 48, main.h - 74, m, 1);
  el.push(draw);

  // ── prerez
  el.push(`<rect x="${second.x}" y="${second.y}" width="${second.w}" height="${second.h}" fill="none" stroke="${LINE}"/>`);
  el.push(t(second.x + 12, second.y + 18, 'PREREZ · sestava', 10.5, '700', 'start', MUT));
  // v3.22: prerez (2 stolpca) + detajl pritrditve (1 stolpec)
  const secW = Math.round((second.w - 48) * 0.66);
  el.push(wsDrawSection(second.x + 24, second.y + 30, secW, second.h - 44, m));
  el.push(wsDetailA(second.x + 24 + secW + 10, second.y + 30, second.w - 48 - secW - 10, second.h - 44, m));

  // ── opombe + revizije (levo) + tabela pritrdil (desno)
  const notesW = 352;
  el.push(`<rect x="${notes.x}" y="${notes.y}" width="${notesW}" height="${notes.h}" fill="#fcfbf9" stroke="${LINE}"/>`);
  const fxCfg = { x: notes.x + notesW + 10, y: notes.y, w: notes.w - notesW - 10, h: notes.h };
  el.push(`<rect x="${fxCfg.x}" y="${fxCfg.y}" width="${fxCfg.w}" height="${fxCfg.h}" fill="#fff" stroke="${LINE}"/>`);
  el.push(t(fxCfg.x + 8, fxCfg.y + 14, 'PRITRDILA — KJE IN KAKO', 8.6, '700', 'start', INK));
  el.push(t(fxCfg.x + fxCfg.w - 8, fxCfg.y + 14, 'KOS', 7.4, '700', 'end', MUT));
  const fxList = (m.fx || []).slice(0, 4);
  fxList.forEach((f, i) => {
    const yy = fxCfg.y + 28 + i * 12;
    const def = wsFx(f.k);
    el.push(t(fxCfg.x + 8, yy, def.code, 7.8, '700', 'start', ACC));
    el.push(t(fxCfg.x + 26, yy, `${def.label} · ${def.step}`, 7.2, '400', 'start', INK));
    el.push(t(fxCfg.x + fxCfg.w - 8, yy, String(Math.round(f.qty)), 7.8, '700', 'end', INK));
  });
  if (!fxList.length) el.push(t(fxCfg.x + 8, fxCfg.y + 30, 'Pritrdila niso določena.', 7.4, '400', 'start', MUT));
  el.push(t(notes.x + 10, notes.y + 16, 'OPOMBE IN TEHNOLOGIJA', 9.6, '700', 'start', MUT));
  const stockSet = Object.keys(m.bars).filter((k) => !m.bars[k].minor && m.bars[k].stock)
    .map((k) => `${m.bars[k].profile.code} ${m.bars[k].stock / 10} cm`).join(' · ');
  const revLine = (Array.isArray(d.rev_log) && d.rev_log.length)
    ? 'Revizije: ' + d.rev_log.slice(-3).map((r) => `R${r.rev} ${r.at || ''} ${r.note || ''}`.trim()).join(' · ')
    : `Revizija R${rev}`;
  // zadnja vrstica je vedno namenjena revizijam — da delavnica vidi zgodovino sprememb
  const noteLines = [].concat(m.notes || []).concat([
    stockSet ? `Razrez iz palic: ${stockSet}. Mere v mm, risba ni v merilu.` : 'Mere v mm; risba ni v merilu.',
    d.notes ? String(d.notes).slice(0, 120) : '',
  ]).filter(Boolean).slice(0, 3).concat([revLine.slice(0, 160)]);
  const qrW = opt.link ? 74 : 0;   // QR ostane v opombah (levo)
  noteLines.slice(0, 4).forEach((line, i) => {
    const cut = qrW ? line.slice(0, 64) : line.slice(0, 96);
    el.push(t(notes.x + 10, notes.y + 32 + i * 12, '· ' + cut, 8.2, '400', 'start', MUT));
  });
  if (opt.link && typeof qrSvg === 'function') {
    const qs = 46, qx = notes.x + notesW - qs - 10, qy = notes.y + 8;
    const q = qrSvg(opt.link, qs, 1);
    el.push(`<g transform="translate(${qx},${qy})">${q.el}</g>`);
    el.push(t(qx + qs / 2, qy + qs + 8, 'preveri revizijo', 6.4, '600', 'middle', MUT));
  }

  // ── razrezna lista
  el.push(`<rect x="${cutBox.x}" y="${cutBox.y}" width="${cutBox.w}" height="${cutBox.h}" fill="none" stroke="${LINE}"/>`);
  el.push(t(cutBox.x + 10, cutBox.y + 17, 'RAZREZNA LISTA', 10.5, '700'));
  el.push(t(cutBox.x + cutBox.w - 10, cutBox.y + 17, `${m.barsCount} palic · ${m.piecesCount} kosov`, 8.6, '600', 'end', MUT));
  const cX = { code: cutBox.x + 10, name: cutBox.x + 44, len: cutBox.x + 286, qty: cutBox.x + 324, m: cutBox.x + 376 };
  let cy = cutBox.y + 34;
  el.push(t(cX.code, cy, 'KODA', 7.8, '700', 'start', MUT));
  el.push(t(cX.name, cy, 'PROFIL', 7.8, '700', 'start', MUT));
  el.push(t(cX.len, cy, 'mm', 7.8, '700', 'end', MUT));
  el.push(t(cX.qty, cy, 'KOS', 7.8, '700', 'end', MUT));
  el.push(t(cX.m, cy, 'M', 7.8, '700', 'end', MUT));
  cy += 5;
  el.push(`<line x1="${cutBox.x + 8}" y1="${cy}" x2="${cutBox.x + cutBox.w - 8}" y2="${cy}" stroke="${LINE}"/>`);
  cy += 13;

  Object.keys(m.bars).forEach((k) => {
    const b = m.bars[k];
    const prof = b.profile;
    el.push(t(cX.code, cy, prof.code || k, 8.4, '700', 'start', ACC));
    const nm = prof.name.length > 38 ? prof.name.slice(0, 37) + '…' : prof.name;
    if (b.minor) {
      el.push(t(cX.name, cy, nm, 8.4));
      el.push(t(cX.qty, cy, String(b.totalPieces), 8.4, '700', 'end'));
      el.push(t(cX.m, cy, '—', 8.2, '400', 'end', MUT));
      cy += 13;
      return;
    }
    b.pieces.forEach((p, i) => {
      if (i === 0) el.push(t(cX.name, cy, nm, 8.4));
      else el.push(t(cX.name, cy, 'iste dolžine v palicah', 7.4, '400', 'start', '#a8a29a'));
      el.push(t(cX.len, cy, `${p.len}`, 8.4, '600', 'end'));
      el.push(t(cX.qty, cy, `${p.qty}`, 8.4, '700', 'end'));
      el.push(t(cX.m, cy, `${(p.len * p.qty / 1000).toFixed(2).replace('.', ',')} m`, 8.2, '400', 'end', MUT));
      cy += 13;
    });
    el.push(t(cX.name, cy - 2, `palice ${b.stock / 10} cm × ${b.barsCount} · odpad ${Math.round(b.wastePct)} %${prof.kgm ? ' · ' + Math.round(b.kg) + ' kg' : ''}`, 7.4, '400', 'start', '#8a827b'));
    cy += 11;
    el.push(`<line x1="${cutBox.x + 8}" y1="${cy - 4}" x2="${cutBox.x + cutBox.w - 8}" y2="${cy - 4}" stroke="#f1eeea"/>`);
    cy += 3;
  });

  // ── povzetek: masa, material, montaža, skupaj
  el.push(`<rect x="${sumBox.x}" y="${sumBox.y}" width="${sumBox.w}" height="${sumBox.h}" fill="none" stroke="${LINE}"/>`);
  el.push(t(sumBox.x + 10, sumBox.y + 17, 'POVZETEK', 10.5, '700'));
  const sumRows = [
    ...(m.kind === 'fence' ? [['Dolžina (obseg)', `${m.lineM.toFixed(2).replace('.', ',')} m`]] : []),
    ['Površina', `${m.areaM2.toFixed(2).replace('.', ',')} m²`],
    ['Masa (brez vijakov)', `${Math.round(m.kg)} kg`],
    ['Material', money(m.material)],
    [`Montaža (${m.montaza.unit})`, `${num(m.montaza.qty)} ${m.montaza.unit} · ${money(m.montaza.sum)}`],
    ['Skupaj ocena', money(m.total)],
  ];
  sumRows.forEach(([k, v], i) => {
    const y = sumBox.y + 34 + i * 16;
    const strong = i === sumRows.length - 1;
    el.push(t(sumBox.x + 10, y, k, strong ? 10 : 9, strong ? '700' : '400', 'start', strong ? INK : MUT));
    el.push(t(sumBox.x + sumBox.w - 10, y, v, strong ? 10.5 : 9, strong ? '700' : '600', 'end', strong ? ACC : INK));
  });

  // ── naslovni blok
  el.push(`<rect x="${tbBox.x}" y="${tbBox.y}" width="${tbBox.w}" height="${tbBox.h}" fill="none" stroke="${INK}"/>`);
  const proj = (S.data.projects || []).find((p) => p.id === Number(d.project_id));
  const client = (S.data.clients || []).find((c) => c.id === Number(proj?.client_id));
  const tb = [
    ['Naročilo', (proj?.title || d.project_title || '—').slice(0, 42)],
    ['Kupec', (client?.name || '—').slice(0, 34)],
    ['Sistem', sys.label],
    ['Mere', m.kind === 'fence'
      ? `${Math.round(m.Wmm)} × ${Math.round(m.Hmm)} mm · ${m.posts} stebrov ${m.post} mm`
      : `${Math.round(m.Wmm)} × ${Math.round(m.Dmm || m.Hmm)} mm`],
    ['Specifikacija', (typeof wsSpecCode === 'function' ? wsSpecCode(d, m) : '—')],
    ['Revizija', `R${rev} · ${fmtDate(d.updated_at || d.created_at || new Date().toISOString())}`],
    ['Izdaja', d.issued_at ? fmtDate(d.issued_at) : '— (osnutek)'],
  ];
  // v3.21: vrstice naslovnega bloka so zgostene, da se ne prekrivajo z žigom veljavnosti
  // v3.27: sedma vrstica (št. specifikacije) — vrstice so malo gostejše, da se
  // blok še vedno konča nad črto žiga
  const tbStep = tb.length > 6 ? 12.6 : 15;
  tb.forEach(([k, v], i) => {
    const y = tbBox.y + (tb.length > 6 ? 12 : 15) + i * tbStep;
    el.push(t(tbBox.x + 8, y, k, 8.6, '400', 'start', MUT));
    el.push(t(tbBox.x + 78, y, v, 8.8, '600'));
  });
  el.push(`<line x1="${tbBox.x}" y1="${tbBox.y + 108}" x2="${tbBox.x + tbBox.w}" y2="${tbBox.y + 108}" stroke="${INK}"/>`);
  // v3.14: žig veljavnosti — na papirju mora pisati, katera revizija velja
  const validNow = !!d.issued_at && ['izdan', 'izdelava', 'zakljucen'].includes(String(d.status));
  const stampY = tbBox.y + 103;
  el.push(`<line x1="${tbBox.x + 6}" y1="${stampY - 11}" x2="${tbBox.x + tbBox.w - 6}" y2="${stampY - 11}" stroke="#e7e2da"/>`);
  // v3.40: na papirju piše tudi, ali je načrt potrjen za izdelavo (ne le, da je izdan)
  let pst = null;
  try { pst = typeof wsPaperState === 'function' ? wsPaperState(d, model) : null; } catch (e) { pst = null; }
  if (validNow && pst && pst.kind === 'ok') {
    el.push(t(tbBox.x + 8, stampY, `${(WS_STATUS[d.status] || {}).label || 'Izdano'} · R${rev} · POTRJENO ZA IZDELAVO`, 8.6, '700', 'start', '#166534'));
  } else if (validNow && pst && pst.kind === 'skip') {
    el.push(t(tbBox.x + 8, stampY, `${(WS_STATUS[d.status] || {}).label || 'Izdano'} · R${rev} · POTRJENO Z IZJEMAMI`, 8.6, '700', 'start', '#b45309'));
  } else if (validNow) {
    el.push(t(tbBox.x + 8, stampY, `${(WS_STATUS[d.status] || {}).label || 'Izdano'} · R${rev} · NI POTRJENO ZA IZDELAVO`, 8.6, '700', 'start', ACC));
  } else {
    el.push(t(tbBox.x + 8, stampY, `NI IZDANO · R${rev} — preveri v pisarni`, 8.6, '700', 'start', ACC));
  }
  el.push(t(tbBox.x + 8, tbBox.y + 122, `Izdelal: ${(S.user && S.user.name) || 'Roksal'}`, 8.4, '400', 'start', MUT));
  el.push(t(tbBox.x + tbBox.w - 8, tbBox.y + 122, `List 1/1 · ${APP_VERSION}`, 8.4, '400', 'end', MUT));
  el.push(t(tbBox.x + 8, tbBox.y + 138, 'Roksal d.o.o. · WPC WoodCore terase, ograje, fasade', 7.8, '400', 'start', '#a8a29a'));

  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Delavniška risba ${esc(d.title || '')}">
    <defs><pattern id="ws-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#d6d2cc" stroke-width="1"/></pattern></defs><rect width="${W}" height="${H}" fill="#fff"/>${el.join('')}</svg>`;
}


// ── v3.21: pomožne risarske funkcije (kotne verige, merilna palica) ─────────
// Veriga kot: črtice na vsaki točki, mere tam kjer je dovolj prostora, sicer ena
// skupna oznaka (tipično). Uporablja se za razmike nosilcev in sestavo prereza.
function wsDimChain(pts, y, fmt, opt = {}) {
  const c = '#57534e', F = 'font-family="Inter, system-ui, sans-serif"';
  if (!Array.isArray(pts) || pts.length < 2) return '';
  const minGap = opt.minGap || 26;
  let g = `<line x1="${pts[0]}" y1="${y}" x2="${pts[pts.length - 1]}" y2="${y}" stroke="${c}" stroke-width="0.7"/>`;
  pts.forEach((p) => { g += `<line x1="${p.toFixed(2)}" y1="${y - 3}" x2="${p.toFixed(2)}" y2="${y + 3}" stroke="${c}" stroke-width="0.7"/>`; });
  let skipped = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const wpx = pts[i + 1] - pts[i];
    const mid = (pts[i] + pts[i + 1]) / 2;
    if (wpx < minGap) { skipped++; continue; }
    g += `<text x="${mid.toFixed(2)}" y="${y - 4}" ${F} font-size="6.6" font-weight="600" text-anchor="middle" fill="#1c1917">${esc(fmt(i, wpx))}</text>`;
  }
  if (skipped && opt.note) {
    g += `<text x="${((pts[0] + pts[pts.length - 1]) / 2).toFixed(2)}" y="${y + 10}" ${F} font-size="6.4" font-weight="600" text-anchor="middle" fill="#8a827b">${esc(opt.note)}</text>`;
  }
  return g;
}

// Grafična merilna palica (0 – m) v istem merilu kot risba
function wsScaleBar(x, y, widthPx, meters) {
  const half = widthPx / 2;
  const lbl = (m) => (Math.round(m * 100) / 100).toString().replace('.', ',') + ' m';
  return `<g>
    <rect x="${x}" y="${y}" width="${half}" height="4.5" fill="#1c1917" stroke="#1c1917" stroke-width="0.5"/>
    <rect x="${x + half}" y="${y}" width="${half}" height="4.5" fill="#fff" stroke="#1c1917" stroke-width="0.5"/>
    <text x="${x}" y="${y + 13}" font-family="Inter, system-ui, sans-serif" font-size="6.4" text-anchor="middle" fill="#57534e">0</text>
    <text x="${x + half}" y="${y + 13}" font-family="Inter, system-ui, sans-serif" font-size="6.4" text-anchor="middle" fill="#57534e">${esc(lbl(meters / 2))}</text>
    <text x="${x + widthPx}" y="${y + 13}" font-family="Inter, system-ui, sans-serif" font-size="6.4" text-anchor="middle" fill="#57534e">${esc(lbl(meters))}</text>
  </g>`;
}

// Vodilna črtica od oznake do detajla na risbi (kot v delavniških risbah)
function wsLeader(tx, ty, ax, ay) {
  return `<polyline points="${tx},${ty} ${tx - 7},${ty} ${(ax).toFixed(2)},${(ay).toFixed(2)}" fill="none" stroke="#c3bdb4" stroke-width="0.6"/>` +
    `<circle cx="${(ax).toFixed(2)}" cy="${(ay).toFixed(2)}" r="1.5" fill="#57534e"/>`;
}

// ── risanje: ograja (pogled) ────────────────────────────────────────────────
function wsDimH(x1, x2, y, label, opts = {}) {
  const { small = false, above = false } = opts;
  const c = '#57534e';
  return `<g stroke="${c}" stroke-width="0.7" fill="none">
    <line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}"/>
    <line x1="${x1}" y1="${y - 3}" x2="${x1}" y2="${y + 3}"/>
    <line x1="${x2}" y1="${y - 3}" x2="${x2}" y2="${y + 3}"/>
  </g>
  <text x="${(x1 + x2) / 2}" y="${above ? y - 4 : y - 4}" font-family="Inter, system-ui, sans-serif" font-size="${small ? 7.4 : 8.4}"
    font-weight="600" text-anchor="middle" fill="#1c1917">${esc(label)}</text>`;
}

function wsDrawFence(x, y, w, h, m, detail = 1) {
  const padL = 44, padB = 30, padT = 10;
  const availW = w - padL - 12, availH = h - padB - padT;
  const s = Math.min(availW / m.Wmm, availH / m.Hmm);
  const ox = x + padL, oy = y + padT + Math.max(0, (availH - m.Hmm * s) / 2);
  const X = (mm) => ox + mm * s, Y = (mm) => oy + (m.Hmm - mm) * s;
  let g = '';

  // tla
  g += `<line x1="${X(-100)}" y1="${Y(0)}" x2="${X(m.Wmm + 100)}" y2="${Y(0)}" stroke="#1c1917" stroke-width="1.1"/>`;
  g += `<line x1="${X(-100)}" y1="${Y(0) + 4}" x2="${X(m.Wmm + 100)}" y2="${Y(0) + 4}" stroke="#1c1917" stroke-width="0.5" stroke-dasharray="6 4"/>`;

  // stebri
  for (let i = 0; i <= m.n; i++) {
    const cxp = i * m.step;
    g += `<rect x="${X(cxp - m.post / 2)}" y="${Y(m.Hmm)}" width="${Math.max(2, m.post * s)}" height="${m.Hmm * s}" fill="#e7e2da" stroke="#1c1917" stroke-width="0.8"/>`;
    g += `<text x="${X(cxp)}" y="${Y(0) + 15}" font-family="Inter, system-ui, sans-serif" font-size="6.4" text-anchor="middle" fill="#8a827b">P${i + 1}</text>`;
  }

  if (!m.vertical) {
    // letve
    g += `<rect x="${X(0)}" y="${Y(m.Hmm)}" width="${m.Wmm * s}" height="${m.topRail * s}" fill="#c9b291" stroke="#1c1917" stroke-width="0.7"/>`;
    g += `<rect x="${X(0)}" y="${Y(m.botRail)}" width="${m.Wmm * s}" height="${m.botRail * s}" fill="#c9b291" stroke="#1c1917" stroke-width="0.7"/>`;
    // deske po poljih
    for (let i = 0; i < m.n; i++) {
      const x1 = i * m.step + m.post / 2, x2 = (i + 1) * m.step - m.post / 2;
      m.boards.forEach((b) => {
        const yy = m.botRail + b.y;
        g += `<rect x="${X(x1)}" y="${Y(yy + b.h)}" width="${(x2 - x1) * s}" height="${b.h * s}" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.45"/>`;
      });
    }
    // v3.32: mesta spojev na letvi (poravnana s stebri)
    (m.railSplices || []).forEach((at, i) => {
      const xx = X(at);
      g += `<line x1="${xx}" y1="${Y(m.Hmm)}" x2="${xx}" y2="${Y(m.Hmm - m.topRail)}" stroke="#b45309" stroke-width="1.2" stroke-dasharray="2 1.6"/>`;
      g += `<text x="${xx}" y="${Y(m.Hmm) - 3}" font-family="Inter, system-ui, sans-serif" font-size="5.4" text-anchor="middle" fill="#b45309">S${i + 1}</text>`;
    });
    // kote: polja spodaj + skupna dolžina zgoraj
    for (let i = 0; i < m.n; i++) {
      if (m.n > 12 && i % 2) continue;
      g += wsDimH(X(i * m.step), X((i + 1) * m.step), Y(0) + 26, String(Math.round(m.step)), { small: true });
    }
    g += wsDimH(X(0), X(m.Wmm), Y(m.Hmm) - 8, `${Math.round(m.Wmm)} mm (${(m.Wmm / 1000).toFixed(2).replace('.', ',')} m)`);
      // v3.22: pritrditev desk na steber — ikona se ujema s kodo v tabeli
    const skritoR = (m.fx || []).some((f) => f.k === 'V7');
    for (let i = 0; i <= m.n; i++) {
      const cxp = i * m.step;
      if (skritoR) {
        const yy = Y(m.botRail + m.clearH / 2);
        g += wsFxSym('bracket', X(cxp - m.post / 2 - 3), yy, 1.9);
        g += wsFxSym('bracket', X(cxp + m.post / 2 + 3), yy, 1.9);
      } else {
        (m.boards || []).forEach((b, bi) => {
          if (bi % 2) return;                       // vsaka druga deska (berljivost)
          g += wsFxSym('screw', X(cxp), Y(b.y + b.h / 2), 1.7);
        });
      }
    }
    // V2 — zaključni letvi: vijak na 30 cm (spodaj prikazano na spodnji letvi)
    for (let mm = 150; mm < m.Wmm; mm += 300) {
      g += wsFxSym('screw', X(mm), Y(m.botRail * 0.5), 1.4);
    }
    // V5 — ročaj: vijak na vsakih 50 cm, od zgoraj skozi ročaj
    const railY = Y(m.Hmm - m.topRail / 2);
    for (let mm = 0; mm <= m.Wmm; mm += WS_FIX.handrailSpacingMm) {
      g += wsFxSym('screw', X(mm), railY, 1.7);
    }
    g += `<text x="${X(m.Wmm * 0.5)}" y="${railY - 5}" font-family="Inter, system-ui, sans-serif" font-size="6.6" font-weight="700" text-anchor="middle" fill="#b45309">V5 · na 50 cm</text>`;
    g += `<text x="${X(m.step * 0.5)}" y="${Y(m.botRail + m.clearH / 2) + 3}" font-family="Inter, system-ui, sans-serif" font-size="6.6" font-weight="700" text-anchor="middle" fill="#b45309">V4</text>`;
    // višina levo
    g += `<line x1="${X(0) - 26}" y1="${Y(0)}" x2="${X(0) - 26}" y2="${Y(m.Hmm)}" stroke="#57534e" stroke-width="0.7"/>`;
    g += `<text x="${X(0) - 30}" y="${Y(m.Hmm / 2)}" transform="rotate(-90 ${X(0) - 30} ${Y(m.Hmm / 2)})" font-family="Inter, system-ui, sans-serif" font-size="8.4" font-weight="600" text-anchor="middle" fill="#1c1917">${Math.round(m.Hmm)}</text>`;
  } else {
    m.boards.forEach((b) => {
      g += `<rect x="${X(b.x)}" y="${Y(m.clearH + m.botRail)}" width="${b.h * s}" height="${m.clearH * s}" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.45"/>`;
    });
    g += wsDimH(X(0), X(m.Wmm), Y(m.Hmm) - 8, `${Math.round(m.Wmm)} mm`);
    g += `<text x="${X(0) - 30}" y="${Y(m.Hmm / 2)}" transform="rotate(-90 ${X(0) - 30} ${Y(m.Hmm / 2)})" font-family="Inter, system-ui, sans-serif" font-size="8.4" font-weight="600" text-anchor="middle" fill="#1c1917">${Math.round(m.Hmm)}</text>`;
  }
  return g;
}

// ── risanje: terasa / napušč (tloris) ───────────────────────────────────────
function wsDrawDeck(x, y, w, h, m) {
  const padL = 46, padT = 12, padR = 118, padB = 62;
  const availW = w - padL - padR, availH = h - padT - padB;
  const s = Math.min(availW / m.Wmm, availH / m.Dmm);
  const ox = x + padL, oy = y + padT;
  const X = (mm) => ox + mm * s, Y = (mm) => oy + mm * s;
  const F = 'font-family="Inter, system-ui, sans-serif"';
  let g = '';

  // v3.62: če ima načrt izmerjen oris (L/U), se vse riše znotraj orisa —
  // prej je bila risba vedno pravokotnik in nosilci so sekali tudi »prazni« del
  const clipId = 'wsdeckclip' + (m.title ? String(m.title).replace(/[^a-z0-9]/gi, '').slice(0, 8) : '0');
  const hasClip = Array.isArray(m.outlineMm) && m.outlineMm.length >= 3;
  const polyPts = hasClip ? m.outlineMm.map((p) => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ') : '';
  if (hasClip) {
    g += `<defs><clipPath id="${clipId}"><polygon points="${polyPts}"/></clipPath></defs>`;
    g += `<polygon points="${polyPts}" fill="#faf7f2" stroke="none"/>`;
  } else {
    g += `<rect x="${X(0)}" y="${Y(0)}" width="${m.Wmm * s}" height="${m.Dmm * s}" fill="#faf7f2" stroke="#1c1917" stroke-width="0.9"/>`;
  }
  g += hasClip ? `<g clip-path="url(#${clipId})">` : '';
  // deske — vodoravne
  m.boards.forEach((b) => {
    g += `<rect x="${X(0)}" y="${Y(b.y)}" width="${m.Wmm * s}" height="${Math.max(1, b.h * s)}" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.35"/>`;
  });
  // nosilci (prečno na deske) — črtkano ČEZ deske, da so vidni (v3.21: prej so bili pod njimi)
  // oznake vrst (N1, N2 …) gredo IZVEN orisa — znotraj clipPath bi jih odrezalo
  let joistLabels = '';
  m.joists.forEach((j, i) => {
    g += `<line x1="${X(j.x)}" y1="${Y(0)}" x2="${X(j.x)}" y2="${Y(m.Dmm)}" stroke="#b45309" stroke-width="0.7" stroke-dasharray="6 3" opacity="0.75"/>`;
    joistLabels += `<text x="${X(j.x)}" y="${Y(m.Dmm) + 11}" ${F} font-size="5.6" text-anchor="middle" fill="#b45309">N${i + 1}</text>`;
  });

  // v3.21: ostanek globine (zadnja deska se po potrebi obreže) — šrafirano in kotirano
  const restMm = Math.round(m.Dmm - m.usedD);
  if (restMm >= 5) {
    const ry = Y(m.usedD);
    g += `<rect x="${X(0)}" y="${ry}" width="${m.Wmm * s}" height="${Math.max(2, restMm * s)}" fill="url(#ws-hatch)" stroke="#a8a29a" stroke-width="0.5" stroke-dasharray="3 2"/>`;
  }

  // v3.22: PRITRDILA — simboli na risbi (koda V1 … V3 je ista kot v tabeli)
  // V1: spona na vsakem križišču deska × nosilec
  m.joists.forEach((j) => {
    m.boards.forEach((b) => {
      g += wsFxSym('clip', X(j.x), Y(b.y + b.h / 2), 0.85);
    });
  });
  // V2: zaključna letev L — vijak na 30 cm po levem in desnem robu
  for (let mm = 150; mm < m.Dmm; mm += 300) {
    g += wsFxSym('screw', X(0) + 4, Y(mm), 1.5);
    g += wsFxSym('screw', X(m.Wmm) - 4, Y(mm), 1.5);
  }
  // V3: turbo vijak v beton — na vsakem nosilcu (zgoraj ob robu)
  m.joists.forEach((j) => {
    g += wsFxSym('anchor', X(j.x), Y(0) + 5, 2.0);
    g += wsFxSym('anchor', X(j.x), Y(m.Dmm) - 5, 2.0);
  });
  if (hasClip) {
    // zapri skupino, obrobek orisa in površina v težišču
    g += `</g>`;
    g += joistLabels;
    joistLabels = '';
    g += `<polygon points="${polyPts}" fill="none" stroke="#1c1917" stroke-width="1.1"/>`;
    let a2 = 0, cx = 0, cy = 0;
    const pts = m.outlineMm;
    for (let i = 0; i < pts.length; i++) {
      const p1 = pts[i], p2 = pts[(i + 1) % pts.length];
      const cr = p1.x * p2.y - p2.x * p1.y;
      a2 += cr; cx += (p1.x + p2.x) * cr; cy += (p1.y + p2.y) * cr;
    }
    if (Math.abs(a2) > 1) {
      const [gx, gy] = [X(cx / (3 * a2)), Y(cy / (3 * a2))];
      const txt = `${m.areaM2.toFixed(2).replace('.', ',')} m²`;
      g += `<rect x="${(gx - 22).toFixed(1)}" y="${(gy - 8).toFixed(1)}" width="44" height="16" rx="3" fill="#fff" fill-opacity=".92" stroke="#f0d9b8"/>`;
      g += `<text x="${gx.toFixed(1)}" y="${(gy + 3.5).toFixed(1)}" ${F} font-size="8.6" font-weight="700" text-anchor="middle" fill="#b45309">${txt}</text>`;
    }
  }
  g += joistLabels;
  // oznake kod (ena pojavitev je dovolj, ostalo je v tabeli)
  const labFx = (kind, x, y, code) => `<text x="${x}" y="${y}" font-family="Inter, system-ui, sans-serif" font-size="6.6" font-weight="700" fill="#b45309">${code}</text>`;
  const midJ = m.joists[Math.floor(m.joists.length / 2)] || { x: 0 };
  const midB = m.boards[Math.floor(m.boards.length / 2)] || { y: 0, h: m.bw };
  g += labFx('clip', X(midJ.x) + 3, Y(midB.y + midB.h / 2) - 2.5, 'V1');
  g += labFx('screw', X(m.Wmm) - 16, Y(m.Dmm * 0.5) + 8, 'V2');
  g += labFx('anchor', X(midJ.x) + 4, Y(0) + 8, 'V3');

  // kotna veriga razmikov nosilcev (v mm), pod tlorisom
  const jx = m.joists.map((j) => X(j.x));
  const spacing = Math.round(m.Wmm / Math.max(1, m.joistCount - 1));
  g += wsDimH(X(0), X(m.Wmm), Y(m.Dmm) + 24, `${Math.round(m.Wmm)} mm (${(m.Wmm / 1000).toFixed(2).replace('.', ',')} m)`);
  g += wsDimChain(jx, Y(m.Dmm) + 40, () => String(spacing), { minGap: 24, note: `razmik ${spacing} mm × ${Math.max(1, m.joistCount - 1)} polj (tipično)` });

  // globina (levo, navpično)
  g += `<line x1="${X(0) - 26}" y1="${Y(0)}" x2="${X(0) - 26}" y2="${Y(m.Dmm)}" stroke="#57534e" stroke-width="0.7"/>`;
  g += `<line x1="${X(0) - 29}" y1="${Y(0)}" x2="${X(0) - 23}" y2="${Y(0)}" stroke="#57534e" stroke-width="0.7"/>`;
  g += `<line x1="${X(0) - 29}" y1="${Y(m.Dmm)}" x2="${X(0) - 23}" y2="${Y(m.Dmm)}" stroke="#57534e" stroke-width="0.7"/>`;
  g += `<text x="${X(0) - 30}" y="${Y(m.Dmm / 2)}" transform="rotate(-90 ${X(0) - 30} ${Y(m.Dmm / 2)})" ${F} font-size="8.4" font-weight="600" text-anchor="middle" fill="#1c1917">${Math.round(m.Dmm)}</text>`;

  // legenda z izvodi (vsaka oznaka pokaže na svoj detajl)
  const lx = X(m.Wmm) + 16;
  const bMid = m.boards[Math.floor(m.boards.length / 2)] || { y: 0, h: m.bw };
  const jMid = m.joists[Math.max(1, Math.floor(m.joists.length / 3))] || { x: 0 };
  const row1 = m.boards[Math.min(m.boards.length - 1, 3)] || bMid;
  const row2 = m.boards[Math.min(m.boards.length - 1, 4)] || bMid;
  const rows = [
    { label: `deska ${m.bw}×25 (vodoravno)`, color: '#57534e', ax: X(m.Wmm * 0.94), ay: Y(row1.y + row1.h / 2) },
    { label: 'podložna letev 40×30 (prečno)', color: '#b45309', ax: X(m.joists[m.joists.length - 2] ? m.joists[m.joists.length - 2].x : m.Wmm), ay: Y(m.Dmm * 0.5) },
    { label: `reža ${m.gap} mm`, color: '#8a827b', ax: X(m.Wmm * 0.94), ay: Y(row2.y - m.gap / 2) },
  ];
  // ostanek globine (če ostane) dobi oznako z izvodom, ne besedila čez tloris
  if (restMm >= 5) rows.push({ label: `ostanek ${restMm} mm (obrez)`, color: '#8a827b', ax: X(m.Wmm * 0.94), ay: Y(m.usedD + restMm / 2) });
  rows.forEach((r, i) => {
    const ty = Y(0) + 14 + i * 15;
    g += `<text x="${lx}" y="${ty}" ${F} font-size="7" fill="${r.color}">${esc(r.label)}</text>`;
    g += wsLeader(lx - 2, ty - 2, r.ax, r.ay);
  });

  // merilna palica (v merilu te risbe)
  const pxPerM = 1000 * s;
  const barM = [0.25, 0.5, 1, 2, 5].find((v) => v * pxPerM >= 55) || 5;
  g += wsScaleBar(X(0), Y(m.Dmm) + 52, pxPerM * barM, barM);
  return g;
}

// ── risanje: fasada / pregradna (pogled) ────────────────────────────────────
function wsDrawWall(x, y, w, h, m) {
  const padL = 46, padT = 12, padB = 56, padR = 104;
  const availW = w - padL - padR, availH = h - padT - padB;
  const s = Math.min(availW / m.Wmm, availH / m.Hmm);
  const ox = x + padL, oy = y + padT + availH - m.Hmm * s;
  const X = (mm) => ox + mm * s, Y = (mm) => oy + (m.Hmm - mm) * s;
  const F = 'font-family="Inter, system-ui, sans-serif"';
  let g = '';

  g += `<rect x="${X(0)}" y="${Y(m.Hmm)}" width="${m.Wmm * s}" height="${m.Hmm * s}" fill="#faf7f2" stroke="#1c1917" stroke-width="0.9"/>`;
  if (m.vertical) {
    m.boards.forEach((b) => {
      g += `<rect x="${X(b.x)}" y="${Y(m.Hmm)}" width="${Math.max(1, b.w * s)}" height="${m.Hmm * s}" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.35"/>`;
    });
  } else {
    m.boards.forEach((b) => {
      g += `<rect x="${X(0)}" y="${Y(b.y + b.h)}" width="${m.Wmm * s}" height="${Math.max(1, b.h * s)}" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.35"/>`;
    });
  }
  // v3.22: morale podkonstrukcije + V6 na vsakem križišču deska × morala
  // pokončne deske → morale vodoravno; vodoravne deske → morale navpično
  const nMor = Math.max(2, Number(m.morales) || Math.ceil(m.Wmm / 750) + 1);
  if (m.vertical) {
    const stepMM = m.Hmm / (nMor - 1);
    const nB = (m.boards || []).length;
    const stride = Math.max(1, Math.ceil((nB * nMor) / 130));   // berljivost: največ ~130 simbolov
    for (let i = 0; i < nMor; i++) {
      const yy = Y(i * stepMM);
      g += `<line x1="${X(0)}" y1="${yy.toFixed(2)}" x2="${X(m.Wmm)}" y2="${yy.toFixed(2)}" stroke="#b45309" stroke-width="0.6" stroke-dasharray="6 3" opacity="0.5"/>`;
      (m.boards || []).forEach((b, bi) => {
        if (bi % stride) return;
        g += wsFxSym('clip', X(b.x + b.w / 2), yy, 0.9);
      });
    }
    g += `<text x="${X(0) + 3}" y="${Y(m.Hmm) - 4}" font-family="Inter, system-ui, sans-serif" font-size="6.6" font-weight="700" fill="#b45309">V6 · morale vodoravno, na ${Math.round(m.Hmm / (nMor - 1) / 10)} cm (${nMor} vrst)</text>`;
  } else {
    const stride2 = Math.max(1, Math.ceil(((m.boards || []).length * nMor) / 130));
    for (let i = 0; i < nMor; i++) {
      const xx = X((i * m.Wmm) / (nMor - 1));
      g += `<line x1="${xx.toFixed(2)}" y1="${Y(m.Hmm)}" x2="${xx.toFixed(2)}" y2="${Y(0)}" stroke="#b45309" stroke-width="0.6" stroke-dasharray="6 3" opacity="0.5"/>`;
      (m.boards || []).forEach((b, bi) => {
        if (bi % stride2) return;
        g += wsFxSym('clip', xx, Y(b.y + b.h / 2), 0.9);
      });
    }
    g += `<text x="${X(0) + 3}" y="${Y(m.Hmm) - 4}" font-family="Inter, system-ui, sans-serif" font-size="6.6" font-weight="700" fill="#b45309">V6 · morale navpično na ${Math.round(m.Wmm / Math.max(1, nMor - 1) / 10)} cm</text>`;
  }
  // tla
  g += `<line x1="${X(0) - 10}" y1="${Y(0)}" x2="${X(m.Wmm) + 10}" y2="${Y(0)}" stroke="#1c1917" stroke-width="1"/>`;
  // kote
  g += wsDimH(X(0), X(m.Wmm), Y(0) + 20, `${Math.round(m.Wmm)} mm (${(m.Wmm / 1000).toFixed(2).replace('.', ',')} m)`);
  g += `<line x1="${X(0) - 26}" y1="${Y(0)}" x2="${X(0) - 26}" y2="${Y(m.Hmm)}" stroke="#57534e" stroke-width="0.7"/>`;
  g += `<line x1="${X(0) - 29}" y1="${Y(0)}" x2="${X(0) - 23}" y2="${Y(0)}" stroke="#57534e" stroke-width="0.7"/>`;
  g += `<line x1="${X(0) - 29}" y1="${Y(m.Hmm)}" x2="${X(0) - 23}" y2="${Y(m.Hmm)}" stroke="#57534e" stroke-width="0.7"/>`;
  g += `<text x="${X(0) - 30}" y="${Y(m.Hmm / 2)}" transform="rotate(-90 ${X(0) - 30} ${Y(m.Hmm / 2)})" ${F} font-size="8.4" font-weight="600" text-anchor="middle" fill="#1c1917">${Math.round(m.Hmm)}</text>`;

  // v3.21/v3.22: kotna veriga razmika podkonstrukcije pod pogledom
  // pri steni je to razmik moral (izračunan iz modela), sicer vnos uporabnika
  const sMm = m.kind === 'wall'
    ? Math.round((m.vertical ? m.Hmm : m.Wmm) / Math.max(1, (Number(m.morales) || 2) - 1))
    : Math.round(Number(m.__s || 60) * 10);
  const nProf = Math.max(2, Math.min(40, Math.round(m.Wmm / Math.max(50, sMm)) + 1));
  const pts = [];
  for (let i = 0; i < nProf; i++) pts.push(X(Math.min(m.Wmm, (i * m.Wmm) / (nProf - 1))));
  g += wsDimChain(pts, Y(0) + 36, () => String(sMm), { minGap: 26, note: `${m.kind === 'wall' ? 'razmik moral' : 'razmik profilov'} ${sMm} mm × ${nProf - 1} polj (tipično)` });

  // izvoda: deska in profil
  const bMid = m.boards[Math.floor(m.boards.length / 2)] || { x: 0, w: 200, y: 0, h: 200 };
  const lx = X(m.Wmm) + 14;
  const axBoard = m.vertical ? X(bMid.x + (bMid.w || 200) / 2) : X(m.Wmm * 0.93);
  const ayBoard = m.vertical ? Y(m.Hmm * 0.55) : Y(bMid.y + bMid.h / 2);
  g += `<text x="${lx}" y="${Y(m.Hmm) + 16}" ${F} font-size="7" fill="#57534e">deska ${m.bw} (${m.vertical ? 'pokončno' : 'vodoravno'})</text>`;
  g += wsLeader(lx - 2, Y(m.Hmm) + 14, axBoard, ayBoard);
  g += `<text x="${lx}" y="${Y(m.Hmm) + 31}" ${F} font-size="7" fill="#b45309">${m.kind === 'wall' ? 'morala 40×60' : `profil ${m.post}`} · razmik ${Math.round(sMm / 10)} cm</text>`;
  g += wsLeader(lx - 2, Y(m.Hmm) + 29, X(m.Wmm * 0.97), Y(m.Hmm * 0.66));

  // merilna palica
  const pxPerM = 1000 * s;
  const barM = [0.25, 0.5, 1, 2, 5].find((v) => v * pxPerM >= 55) || 5;
  g += wsScaleBar(X(0), Y(0) + 50, pxPerM * barM, barM);
  return g;
}


// ── v3.24: STOPNICE — vzdolžni pogled s kotami 17/30 in pritrdili ──────────
function wsDrawStairs(x, y, w, h, m) {
  const F = 'font-family="Inter, system-ui, sans-serif"';
  const ink = '#1c1917', mut = '#57534e', acc = '#b45309';
  const n = m.n, r = m.riseMm, g = m.treadMm;
  const going = n * g, rise = n * r;
  const padL = 54, padB = 52, padT = 46, padR = 30;
  const topMm = rise + (m.handrail ? 1000 : 100);   // ročaj gre v isto merilo, da ne uide iz okvirja
  const k = Math.max(0.02, Math.min((w - padL - padR) / going, (h - padB - padT) / Math.max(topMm, 1)));
  const X = (mm) => x + padL + mm * k;
  const Y = (mm) => y + h - padB - mm * k;
  let out = '';

  // poševni nosilec (2 × morala 40×60) pod stopnicami
  out += `<line x1="${X(-90)}" y1="${Y(-30)}" x2="${X(going + 60)}" y2="${Y(rise - 20)}" stroke="#e7e2da" stroke-width="${Math.max(5, 60 * k)}" stroke-linecap="butt"/>`;
  out += `<line x1="${X(-90)}" y1="${Y(-30)}" x2="${X(going + 60)}" y2="${Y(rise - 20)}" stroke="#9c948c" stroke-width="0.7" stroke-dasharray="4 3"/>`;

  // stopnice: stopniščna linija z debelino deske 25 mm
  const pts = [`${X(0)},${Y(0)}`];
  for (let i = 0; i < n; i++) {
    pts.push(`${X(i * g)},${Y((i + 1) * r)}`);
    pts.push(`${X((i + 1) * g)},${Y((i + 1) * r)}`);
  }
  out += `<polyline points="${pts.join(' ')}" fill="none" stroke="${ink}" stroke-width="${Math.max(4, 25 * k)}" stroke-linejoin="miter" stroke-linecap="butt"/>`;
  out += `<polyline points="${pts.join(' ')}" fill="none" stroke="#a98c62" stroke-width="0.8"/>`;

  // pritrdila: V4 na vsaki stopnici, V3 na konceh nosilca
  for (let i = 0; i < n; i++) {
    out += wsFxSym('screw', X(i * g + g * 0.5), Y((i + 1) * r - 10), 2.0);
  }
  out += wsFxSym('anchor', X(20), Y(10), 2.2);
  out += wsFxSym('anchor', X(going - 20), Y(rise - 10), 2.2);
  out += `<text x="${(X(g * 0.5) + 4).toFixed(1)}" y="${(Y(r) + 8).toFixed(1)}" ${F} font-size="6.4" font-weight="700" fill="${acc}">V4</text>`;

  // ročaj + 2 stebrička
  if (m.handrail) {
    const hr = 900;
    out += `<line x1="${X(0)}" y1="${Y(r + hr)}" x2="${X(going)}" y2="${Y(rise + hr)}" stroke="${acc}" stroke-width="${Math.max(3, 45 * k)}" stroke-linecap="round" opacity="0.85"/>`;
    [0.06, 0.94].forEach((f) => {
      const px = going * f;
      out += `<line x1="${X(px)}" y1="${Y(px / going * rise)}" x2="${X(px)}" y2="${Y(px / going * rise + hr)}" stroke="#57534e" stroke-width="1.8"/>`;
    });
    const hrx = (X(going * 0.5) + X(going * 0.5 + 1)) / 2;
    out += `<text x="${(X(going * 0.55)).toFixed(1)}" y="${(Y(rise * 0.55 + hr) - 5).toFixed(1)}" ${F} font-size="6.8" font-weight="700" fill="${acc}">ročaj · V5 na 50 cm</text>`;
  }

  // tla
  out += `<line x1="${X(-90)}" y1="${Y(0)}" x2="${X(going + 90)}" y2="${Y(0)}" stroke="${ink}" stroke-width="1"/>`;
  // kote
  out += wsDimH(X(0), X(going), Y(0) + 26, `${going} mm (${(going / 1000).toFixed(2).replace('.', ',')} m)`);
  out += `<line x1="${X(0) - 28}" y1="${Y(0)}" x2="${X(0) - 28}" y2="${Y(rise)}" stroke="${mut}" stroke-width="0.7"/>`;
  out += `<line x1="${X(0) - 31}" y1="${Y(0)}" x2="${X(0) - 25}" y2="${Y(0)}" stroke="${mut}" stroke-width="0.7"/>`;
  out += `<line x1="${X(0) - 31}" y1="${Y(rise)}" x2="${X(0) - 25}" y2="${Y(rise)}" stroke="${mut}" stroke-width="0.7"/>`;
  out += `<text x="${X(0) - 32}" y="${Y(rise / 2)}" transform="rotate(-90 ${X(0) - 32} ${Y(rise / 2)})" ${F} font-size="8" font-weight="600" text-anchor="middle" fill="${ink}">${rise}</text>`;
  // prva stopnica: 17 / 30
  out += `<text x="${(X(g * 0.5)).toFixed(1)}" y="${(Y(r) + 18).toFixed(1)}" ${F} font-size="7.2" font-weight="700" text-anchor="middle" fill="${acc}">${m.rise}/${m.tread}</text>`;
  out += `<text x="${X(0)}" y="${Y(rise) - 10}" ${F} font-size="7.4" font-weight="700" fill="${ink}">${n} stopnic · širina ${m.Wcm} cm · ${m.perStep} deski na stopnico</text>`;

  // ── čelni pogled: širina stopnic + 2 nosilca (zapolni desni del lista)
  const fx2 = x + w - 150;
  const kW = Math.max(0.02, Math.min(140 / Math.max(m.Wmm, 1), 120 / Math.max(rise * 0.5, 1)));
  const CX = (mm) => fx2 + 10 + mm * kW;
  const CY = (mm) => y + h - padB - mm * kW * 0.6;
  out += `<line x1="${CX(-30)}" y1="${CY(0)}" x2="${CX(m.Wmm + 30)}" y2="${CY(0)}" stroke="${ink}" stroke-width="1"/>`;
  // 2 nosilca (60 mm) pod stopnicami
  [0, m.Wmm - 60].forEach((mm) => {
    out += `<rect x="${CX(mm)}" y="${CY(0) - 14}" width="${Math.max(4, 60 * kW)}" height="14" fill="#e7e2da" stroke="${ink}" stroke-width="0.6"/>`;
  });
  // najvišja stopnica prek celotne širine
  out += `<rect x="${CX(0)}" y="${CY(0) - 18}" width="${Math.max(10, m.Wmm * kW)}" height="5" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.6"/>`;
  out += wsDimH(CX(0), CX(m.Wmm), CY(0) + 26, `${m.Wcm} cm`);
  out += `<text x="${CX(0)}" y="${CY(0) - 28}" ${F} font-size="7.4" font-weight="700" fill="${ink}">POGLED SPREDAJ</text>`;
  out += `<text x="${CX(0)}" y="${CY(0) + 40}" ${F} font-size="6.8" fill="${mut}">nosilca 40×60 · od roba 6 cm</text>`;
  return out;
}

// ── v3.24: KLOP — pogled s strani (profil) + čelni pogled ──────────────────
function wsDrawBench(x, y, w, h, m) {
  const F = 'font-family="Inter, system-ui, sans-serif"';
  const ink = '#1c1917', mut = '#57534e', acc = '#b45309';
  const sideW = Math.round((w - 40) * 0.46);
  const frontX = x + sideW + 40;
  const padB = 42, padT = 34;
  const Hmm = (m.seatH + m.back) * 10;
  const k = Math.max(0.02, Math.min((h - padB - padT) / Math.max(Hmm + 100, 1), (sideW - 70) / Math.max(m.depth * 10, 1)));
  const X = (mm) => x + 46 + mm * k;
  const Y = (mm) => y + h - padB - mm * k;
  let out = '';

  // ── profil
  out += `<line x1="${X(-60)}" y1="${Y(0)}" x2="${X(m.depth * 10 + 120)}" y2="${Y(0)}" stroke="${ink}" stroke-width="1"/>`;
  // noga 40×60
  out += `<rect x="${X(0)}" y="${Y(m.seatH * 10)}" width="${Math.max(6, 60 * k)}" height="${Math.max(6, m.seatH * 10 * k)}" fill="#e7e2da" stroke="${ink}" stroke-width="0.6"/>`;
  // sedišče: 3 deske po 150 mm
  for (let i = 0; i < m.seatBoards; i++) {
    out += `<rect x="${X(i * (m.bw + m.gap))}" y="${Y(m.seatH * 10 + 25)}" width="${Math.max(5, m.bw * k)}" height="${Math.max(4, 25 * k)}" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.6"/>`;
    if (i) out += wsFxSym('clip', X(i * (m.bw + m.gap) - m.gap * k / 2), Y(m.seatH * 10 + 12), 1.6);
  }
  // naslon (navpično ob zadnjem robu)
  for (let i = 0; i < m.backBoards; i++) {
    out += `<rect x="${X(m.depth * 10 - 25)}" y="${Y(m.seatH * 10 + m.back * 10 - i * (m.bw + m.gap))}" width="${Math.max(4, 25 * k)}" height="${Math.max(5, m.bw * k)}" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.6"/>`;
  }
  // vijaki v nogo
  out += wsFxSym('screw', X(30), Y(m.seatH * 10 - 40), 2.0);
  out += `<text x="${(X(0) + 6).toFixed(1)}" y="${(Y(m.seatH * 10 - 40) + 10).toFixed(1)}" ${F} font-size="6.4" font-weight="700" fill="${acc}">V4</text>`;
  // kote profila
  out += `<line x1="${X(0) - 26}" y1="${Y(0)}" x2="${X(0) - 26}" y2="${Y(m.seatH * 10)}" stroke="${mut}" stroke-width="0.7"/>`;
  out += `<text x="${X(0) - 28}" y="${Y(m.seatH * 10 / 2)}" ${F} font-size="7" fill="${mut}" text-anchor="middle" transform="rotate(-90 ${X(0) - 28} ${Y(m.seatH * 10 / 2)})">${m.seatH} cm</text>`;
  out += wsDimH(X(0), X(m.depth * 10), Y(0) + 24, `${Math.round(m.depth)} cm globina`);
  if (m.back) out += `<text x="${X(m.depth * 10 + 4)}" y="${Y(m.seatH * 10 + m.back * 10) + 4}" ${F} font-size="7" fill="${mut}">naslon ${Math.round(m.back)}</text>`;
  out += `<text x="${X(0)}" y="${Y(Hmm) - 12}" ${F} font-size="7.6" font-weight="700" fill="${ink}">PROFIL</text>`;

  // ── čelni pogled (dolžina)
  const fw = w - (frontX - x) - 20;
  const kf = Math.max(0.02, Math.min(fw / Math.max(m.Lmm, 1), (h - padB - padT) / Math.max(Hmm, 1)));
  const FX = (mm) => frontX + 16 + mm * kf;
  const FY = (mm) => y + h - padB - mm * kf;
  out += `<line x1="${FX(-40)}" y1="${FY(0)}" x2="${FX(m.Lmm + 40)}" y2="${FY(0)}" stroke="${ink}" stroke-width="1"/>`;
  // noge (2 ali 3)
  const legPos = m.legs === 3 ? [0.06, 0.5, 0.94] : [0.08, 0.92];
  legPos.forEach((f) => {
    out += `<rect x="${FX(m.Lmm * f) - Math.max(3, 30 * kf)}" y="${FY(m.seatH * 10)}" width="${Math.max(6, 60 * kf)}" height="${Math.max(6, m.seatH * 10 * kf)}" fill="#e7e2da" stroke="${ink}" stroke-width="0.6"/>`;
  });
  // sedišče (vrsta desk) + naslon
  out += `<rect x="${FX(0)}" y="${FY(m.seatH * 10 + 25)}" width="${Math.max(10, m.Lmm * kf)}" height="${Math.max(5, 25 * kf + 3)}" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.7"/>`;
  if (m.back) out += `<rect x="${FX(0)}" y="${FY(m.seatH * 10 + m.back * 10)}" width="${Math.max(10, m.Lmm * kf)}" height="${Math.max(4, 25 * kf + 2)}" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.7"/>`;
  out += wsDimH(FX(0), FX(m.Lmm), FY(0) + 24, `${m.Lmm} mm (${(m.Lmm / 1000).toFixed(2).replace('.', ',')} m)`);
  out += `<text x="${FX(0)}" y="${FY(Hmm) - 12}" ${F} font-size="7.6" font-weight="700" fill="${ink}">POGLED SPREDAJ</text>`;
  return out;
}

// ── v3.22: detajl A — povečan prikaz pritrditve (1:2), da monter vidi, kam gre vijak
function wsDetailA(x, y, w, h, m) {
  const F = 'font-family="Inter, system-ui, sans-serif"';
  const ink = '#1c1917', mut = '#57534e', acc = '#b45309';
  let g = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fcfbf9" stroke="#d6d2cc"/>`;
  const title = m.kind === 'deck' ? 'DETAJL A · deska × podložna letev'
    : m.kind === 'fence' ? 'DETAJL A · steber × deska'
    : m.kind === 'stairs' ? 'DETAJL A · deska stopnice × nosilec'
    : m.kind === 'bench' ? 'DETAJL A · sedišče × noga'
    : 'DETAJL A · deska × morala';
  g += `<text x="${x + 8}" y="${y + 13}" ${F} font-size="7.6" font-weight="700" fill="${mut}">${title}</text>`;
  const L = x + 14, T = y + 24;              // levi zgornji kot risbe
  if (m.kind === 'deck') {
    const bw = Math.min(58, Math.round(w * 0.26)), bh = 16, gap = 9;
    // dve deski z režo
    g += `<rect x="${L}" y="${T}" width="${bw}" height="${bh}" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.6"/>`;
    g += `<rect x="${L + bw + gap}" y="${T}" width="${bw}" height="${bh}" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.6"/>`;
    // podložna letev pod obema deskama
    const jy = T + bh, jw = bw + gap + 24, jx = L + bw - 12;
    g += `<rect x="${jx}" y="${jy}" width="${jw}" height="${20}" fill="#e7e2da" stroke="${ink}" stroke-width="0.6"/>`;
    // spona v reži + vijak skozi spono v letev
    const cx = L + bw + gap / 2;
    g += `<polygon points="${cx - 3.6},${T + 3} ${cx + 3.6},${T + 3} ${cx + 2.6},${jy} ${cx - 2.6},${jy}" fill="${acc}" opacity="0.4" stroke="${acc}" stroke-width="0.45"/>`;
    g += `<line x1="${cx}" y1="${T + 1}" x2="${cx}" y2="${jy + 14}" stroke="${acc}" stroke-width="1.1"/>`;
    g += `<circle cx="${cx}" cy="${jy + 14}" r="1.5" fill="${acc}"/>`;
    // oznake pod risbo
    const ly = jy + 34;
    g += `<text x="${L}" y="${ly}" ${F} font-size="6.8" fill="${mut}">deska ${m.bw} × 25 mm</text>`;
    g += `<text x="${L}" y="${ly + 9}" ${F} font-size="6.8" fill="${mut}">reža ${Number(m.gap) || 0} mm (5–6 mm)</text>`;
    g += `<text x="${L}" y="${ly + 18}" ${F} font-size="6.8" fill="${mut}">podložna letev 40 × 30 mm</text>`;
    g += `<text x="${L}" y="${ly + 28}" ${F} font-size="6.9" font-weight="700" fill="${acc}">V1 spona + vijak 3,9×32</text>`;
    return g;
  }
  if (m.kind === 'fence') {
    const skrito = (m.fx || []).some((f) => f.k === 'V7');
    const postW = 26, postH = Math.min(64, h - 60);
    g += `<rect x="${L}" y="${T}" width="${postW}" height="${postH}" fill="#e7e2da" stroke="${ink}" stroke-width="0.7"/>`;
    g += `<text x="${L + postW / 2}" y="${T + postH + 9}" ${F} font-size="6.4" text-anchor="middle" fill="${mut}">steber ${m.post}</text>`;
    const bx2 = L + postW + 30;
    const bw2 = Math.max(40, Math.min(70, w - (bx2 - x) - 16));
    g += `<rect x="${bx2}" y="${T + 20}" width="${bw2}" height="16" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.6"/>`;
    if (skrito) {
      g += `<polyline points="${L + postW + 1},${T + 30} ${L + postW + 1},${T + 44} ${bx2},${T + 44}" fill="none" stroke="${acc}" stroke-width="1"/>`;
      g += `<line x1="${L + postW - 7}" y1="${T + 30}" x2="${L + postW + 10}" y2="${T + 30}" stroke="${acc}" stroke-width="1"/>`;
    } else {
      // vidni vijak skozi desko v steber
      g += `<line x1="${bx2 + 6}" y1="${T + 24}" x2="${bx2 + 6}" y2="${T + 34}" stroke="${acc}" stroke-width="1"/>`;
      g += `<line x1="${L + postW - 8}" y1="${T + 28}" x2="${bx2 + 12}" y2="${T + 28}" stroke="${acc}" stroke-width="1"/>`;
      g += `<circle cx="${bx2 + 6}" cy="${T + 24}" r="1.4" fill="${acc}"/>`;
    }
    g += `<text x="${bx2}" y="${T + 15}" ${F} font-size="6.6" fill="${mut}">deska ${m.bw}${skrito ? ' (skrito)' : ' (vidno)'}</text>`;
    g += `<text x="${L}" y="${T + postH + 22}" ${F} font-size="6.9" font-weight="700" fill="${acc}">${skrito ? 'V7 L-kotnik + kniping vijak 3,9' : 'V4 vijak 4,5×40 skozi desko'}</text>`;
    g += `<text x="${L}" y="${T + postH + 31}" ${F} font-size="6.6" fill="${mut}">vijak 3 cm od roba reza, luknja +1 mm</text>`;
    return g;
  }
  if (m.kind === 'stairs') {
    // poševni nosilec + deska stopnice + vijak od spodaj
    const ang = Math.atan2(m.totalRise, m.totalGoing) * 180 / Math.PI;
    g += `<rect x="${L}" y="${T + 26}" width="70" height="14" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.6"/>`;
    g += `<g transform="rotate(${(-ang).toFixed(1)} ${L + 35} ${T + 44})"><rect x="${L + 6}" y="${T + 36}" width="76" height="12" fill="#e7e2da" stroke="${ink}" stroke-width="0.6"/></g>`;
    g += `<line x1="${L + 35}" y1="${T + 30}" x2="${L + 35}" y2="${T + 52}" stroke="${acc}" stroke-width="1.1"/>`;
    g += `<circle cx="${L + 35}" cy="${T + 30}" r="1.6" fill="${acc}"/>`;
    g += `<text x="${L}" y="${T + 70}" ${F} font-size="6.8" fill="${mut}">deska 150 (gaz 30 cm)</text>`;
    g += `<text x="${L}" y="${T + 79}" ${F} font-size="6.8" fill="${mut}">nosilec 40 × 60 (2×)</text>`;
    g += `<text x="${L}" y="${T + 90}" ${F} font-size="6.9" font-weight="700" fill="${acc}">V4 vijak 4,5×40 od spodaj</text>`;
    return g;
  }
  if (m.kind === 'bench') {
    // noga 40×60 + sedišče iz desk + spona med deskama
    g += `<rect x="${L}" y="${T + 8}" width="16" height="52" fill="#e7e2da" stroke="${ink}" stroke-width="0.7"/>`;
    for (let i = 0; i < Math.min(3, m.seatBoards); i++) {
      g += `<rect x="${L + 18 + i * 17}" y="${T + 8}" width="15" height="14" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.5"/>`;
      if (i) g += wsFxSym('clip', L + 18 + i * 17 - 1, T + 15, 1.4);
    }
    g += wsFxSym('screw', L + 8, T + 30, 1.8);
    g += `<text x="${L}" y="${T + 74}" ${F} font-size="6.8" fill="${mut}">noga 40 × 60 mm</text>`;
    g += `<text x="${L}" y="${T + 83}" ${F} font-size="6.8" fill="${mut}">sedišče ${m.seatBoards} × deska 150</text>`;
    g += `<text x="${L}" y="${T + 94}" ${F} font-size="6.9" font-weight="700" fill="${acc}">V1 spona · V4 vijak skozi desko</text>`;
    return g;
  }
  const bw3 = Math.min(58, w - 76);
  g += `<rect x="${L}" y="${T}" width="14" height="44" fill="#e7e2da" stroke="${ink}" stroke-width="0.6"/>`;
  g += `<text x="${L + 7}" y="${T + 54}" ${F} font-size="6.2" text-anchor="middle" fill="${mut}">morala</text>`;
  g += `<rect x="${L + 20}" y="${T}" width="${bw3}" height="14" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.6"/>`;
  g += `<circle cx="${L + 27}" cy="${T + 7}" r="2" fill="${acc}" opacity="0.85"/>`;
  g += `<text x="${L + 22}" y="${T + 26}" ${F} font-size="6.8" font-weight="700" fill="${acc}">V6 fasadni klip + vijak</text>`;
  g += `<text x="${L}" y="${T + 66}" ${F} font-size="6.6" fill="${mut}">morale 40 × 60 mm na 70–80 cm</text>`;
  return g;
}

// ── risanje: prerez ─────────────────────────────────────────────────────────
// v3.21: sestava je narisana v pravih razmerjih (deska 25, nosilec 30, ležalnik),
// s tlemi in kotno verigo debelin — delavnica iz prereza razbere višino sestave.
function wsDrawSection(x, y, w, h, m) {
  const F = 'font-family="Inter, system-ui, sans-serif"';
  const boxH = Math.max(110, Math.min(h - 4, 132));
  const gapBetween = 14;
  const boxW = Math.floor((w - gapBetween) / 2);
  const gapMm = Number(m.gap) || 0;
  let g = '';

  // ── levo: prerez skozi deske (vrstni red desk in reže)
  const A = { x, y, w: boxW, h: boxH };
  g += `<rect x="${A.x}" y="${A.y}" width="${A.w}" height="${A.h}" fill="#fcfbf9" stroke="#d6d2cc"/>`;
  g += `<text x="${A.x + 8}" y="${A.y + 13}" ${F} font-size="7.6" font-weight="700" fill="#57534e">PREREZ DESK</text>`;
  const stack = Math.min(5, Math.max(3, Math.round((A.h - 46) / 22)));
  const bh = Math.min(13, (A.h - 50) / (stack * 2 - 1));
  let by = A.y + A.h - 18 - bh;
  const bottomBoardY = by;
  for (let i = 0; i < stack; i++) {
    g += `<rect x="${A.x + 40}" y="${by}" width="96" height="${bh}" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.6"/>`;
    // reža med deskama je vidna kot tanka vrzel
    if (i < stack - 1) g += `<line x1="${A.x + 40}" y1="${by - bh + bh}" x2="${A.x + 136}" y2="${by - bh + bh}" stroke="#fff" stroke-width="0.8"/>`;
    by -= bh + Math.max(2, bh * 0.22);   // v3.21: reža je tanka, ne enaka debelini
  }
  const topBoardY = by + bh + Math.max(2, bh * 0.22);
  g += `<line x1="${A.x + 146}" y1="${bottomBoardY + bh}" x2="${A.x + 146}" y2="${topBoardY}" stroke="#b45309" stroke-width="0.6"/>`;
  [[bottomBoardY + bh], [topBoardY]].forEach(([yy]) => {
    g += `<line x1="${A.x + 143}" y1="${yy}" x2="${A.x + 149}" y2="${yy}" stroke="#b45309" stroke-width="0.6"/>`;
  });
  g += `<text x="${A.x + 152}" y="${bottomBoardY + 3}" ${F} font-size="7" fill="#b45309">${stack}× ${m.bw}</text>`;
  g += `<text x="${A.x + 152}" y="${topBoardY + 8}" ${F} font-size="7" fill="#b45309">reža ${gapMm}</text>`;
  // tla / podkonstrukcija pod deskami
  const gy = bottomBoardY + bh + 12;
  g += `<line x1="${A.x + 24}" y1="${gy}" x2="${A.x + Math.min(150, A.w - 14)}" y2="${gy}" stroke="#1c1917" stroke-width="1"/>`;
  for (let i = 0; i < 9; i++) {
    const hx = A.x + 28 + i * 12;
    if (hx > A.x + Math.min(146, A.w - 18)) break;
    g += `<line x1="${hx}" y1="${gy + 5}" x2="${hx + 5}" y2="${gy}" stroke="#c3bdb4" stroke-width="0.7"/>`;
  }
  g += `<text x="${A.x + 8}" y="${A.y + 26}" ${F} font-size="6.8" fill="#57534e">deska ${m.bw}×25 · reža ${gapMm} mm</text>`;

  // ── desno: sestava tlakovanja v pravih razmerjih
  const B = { x: x + boxW + gapBetween, y, w: boxW, h: boxH };
  g += `<rect x="${B.x}" y="${B.y}" width="${B.w}" height="${B.h}" fill="#fcfbf9" stroke="#d6d2cc"/>`;
  g += `<text x="${B.x + 8}" y="${B.y + 13}" ${F} font-size="7.6" font-weight="700" fill="#57534e">${m.kind === 'deck' ? 'SESTAVA TLAKOVANJA' : 'PODPORA IN PRITRDITEV'}</text>`;
  const ix = B.x + 26;
  if (m.kind === 'deck') {
    const tBoard = 25, tJoist = 30, tFoot = 40;              // mm
    const totalMm = tBoard + tJoist + tFoot;
    const k = Math.min(1.05, (B.h - 62) / totalMm);           // px na mm
    const wBoard = 118, wJoist = wBoard * (50 / 140), wFoot = wBoard * (60 / 140);
    const groundY = B.y + B.h - 26;
    const footTop = groundY - tFoot * k;
    const joistTop = footTop - tJoist * k;
    const boardTop = joistTop - tBoard * k;
    const cx = ix + wBoard / 2;
    // tla
    g += `<line x1="${ix - 6}" y1="${groundY}" x2="${ix + wBoard + 30}" y2="${groundY}" stroke="#1c1917" stroke-width="1"/>`;
    for (let i = 0; i < 12; i++) {
      const hx = ix - 2 + i * 14;
      if (hx > ix + wBoard + 26) break;
      g += `<line x1="${hx}" y1="${groundY + 5}" x2="${hx + 5}" y2="${groundY}" stroke="#c3bdb4" stroke-width="0.7"/>`;
    }
    // ležalnik / distančnik
    g += `<polygon points="${cx - wFoot / 2},${groundY} ${cx + wFoot / 2},${groundY} ${cx + wFoot / 2 - 4},${footTop} ${cx - wFoot / 2 + 4},${footTop}" fill="#efeae2" stroke="#a8a29a" stroke-width="0.6"/>`;
    // nosilec
    g += `<rect x="${cx - wJoist / 2}" y="${joistTop}" width="${wJoist}" height="${tJoist * k}" fill="#e7e2da" stroke="#1c1917" stroke-width="0.6"/>`;
    // deska (z režo nakazano z navpično črto)
    g += `<rect x="${ix}" y="${boardTop}" width="${wBoard}" height="${tBoard * k}" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.6"/>`;
    g += `<line x1="${ix + wBoard * 0.62}" y1="${boardTop}" x2="${ix + wBoard * 0.62}" y2="${boardTop + tBoard * k}" stroke="#a98c62" stroke-width="0.4" stroke-dasharray="2 2"/>`;
    // kotna veriga debelin (desno od sestave)
    const dx = ix + wBoard + 14;
    const dimSeg = (y1, y2, label) => `<g stroke="#57534e" stroke-width="0.6" fill="none">
        <line x1="${dx}" y1="${y1}" x2="${dx}" y2="${y2}"/>
        <line x1="${dx - 3}" y1="${y1}" x2="${dx + 3}" y2="${y1}"/>
        <line x1="${dx - 3}" y1="${y2}" x2="${dx + 3}" y2="${y2}"/></g>
      <text x="${dx + 5}" y="${(y1 + y2) / 2 + 2.5}" ${F} font-size="6.6" font-weight="600" fill="#1c1917">${esc(label)}</text>`;
    g += dimSeg(boardTop, joistTop, '25');
    g += dimSeg(joistTop, footTop, '30');
    g += dimSeg(footTop, groundY, String(tFoot));
    // oznake z izvodi
    g += `<text x="${dx + 20}" y="${boardTop + 3}" ${F} font-size="6.6" fill="#57534e">deska ${m.bw}×25</text>`;
    g += `<text x="${dx + 20}" y="${joistTop + 8}" ${F} font-size="6.6" fill="#57534e">levtev 40×30</text>`;
    g += `<text x="${dx + 20}" y="${footTop + 10}" ${F} font-size="6.6" fill="#57534e">distančnik</text>`;
    g += `<text x="${B.x + 8}" y="${B.y + B.h - 5}" ${F} font-size="7.2" fill="#57534e">višina sestave ${totalMm} mm · razmik nosilcev ${Math.round(Number(m.__s || 40))} cm</text>`;
  } else {
    const pw = 34;
    g += `<rect x="${ix}" y="${B.y + 26}" width="${pw}" height="${B.h - 52}" fill="#e7e2da" stroke="#1c1917" stroke-width="0.7"/>`;
    g += `<rect x="${ix + pw + 8}" y="${B.y + 26}" width="9" height="${B.h - 52}" fill="#f0e0c4" stroke="#a98c62" stroke-width="0.6"/>`;
    g += `<line x1="${ix}" y1="${B.y + 26 + (B.h - 52) / 2}" x2="${ix + pw}" y2="${B.y + 26 + (B.h - 52) / 2}" stroke="#b45309" stroke-width="0.5" stroke-dasharray="3 2"/>`;
    g += `<line x1="${ix + pw + 8}" y1="${B.y + 26}" x2="${ix + pw + 8}" y2="${B.y + B.h - 26}" stroke="#a98c62" stroke-width="0.4" stroke-dasharray="2 3"/>`;
    g += `<text x="${ix + pw + 24}" y="${B.y + 36}" ${F} font-size="7" fill="#57534e">${m.kind === 'fence' ? 'steber' : m.kind === 'stairs' ? 'nosilec' : m.kind === 'bench' ? 'noga' : 'morala'} ${m.kind === 'fence' ? m.post : '40×60'} mm</text>`;
    g += `<text x="${ix + pw + 24}" y="${B.y + 48}" ${F} font-size="7" fill="#57534e">deska ${m.bw} mm</text>`;
    g += `<line x1="${ix - 6}" y1="${B.y + B.h - 26}" x2="${ix + pw + 40}" y2="${B.y + B.h - 26}" stroke="#1c1917" stroke-width="1"/>`;
    for (let i = 0; i < 8; i++) {
      const hx = ix - 2 + i * 12;
      if (hx > ix + pw + 36) break;
      g += `<line x1="${hx}" y1="${B.y + B.h - 21}" x2="${hx + 5}" y2="${B.y + B.h - 26}" stroke="#c3bdb4" stroke-width="0.7"/>`;
    }
    g += `<text x="${B.x + 8}" y="${B.y + B.h - 5}" ${F} font-size="7.2" fill="#57534e">pritrditev: ${(m.fx || []).map((f) => wsFx(f.k).code).join(' · ') || '—'} · sidranje v podlago</text>`;
  }
  return g;
}

/* ── UI ───────────────────────────────────────────────────────────────────── */
// ── mini predogled za urejevalnik ───────────────────────────────────────────
function wsMiniSvg(m) {
  const W = 620, H = 300;
  let body = '';
  if (m.kind === 'fence') body = wsDrawFence(28, 26, W - 70, H - 60, m, 0);
  else if (m.kind === 'deck') body = wsDrawDeck(28, 22, W - 70, H - 56, m);
  else if (m.kind === 'stairs') body = wsDrawStairs(28, 22, W - 70, H - 56, m);
  else if (m.kind === 'bench') body = wsDrawBench(28, 22, W - 70, H - 56, m);
  else body = wsDrawWall(28, 22, W - 70, H - 56, m);
  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Predogled načrta">
    <defs><pattern id="ws-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#d6d2cc" stroke-width="1"/></pattern></defs><rect width="${W}" height="${H}" fill="#fff"/>${body}</svg>`;
}

// ─── v3.13: ali je meritev, iz katere je načrt, preverjena (kontrolna mera)
// v3.76: vir vsake kritične mere (issue #2, §8 — »nikoli ne izmišljuj gotovosti«).
// Vir pride iz zajema (teren: `payload.sources`) ali iz risanja (»z risbe«); če ga
// ni, je mera privzeta in tega ne skrivamo. Ocena (AI) nikoli ne šteje kot mera.
const WS_SRC_LABEL = {
  rocno: 'ročni vnos',
  foto: 's fotografije',
  'dimenzija na risbi': 'z risbe (dimenzija)',
  'iz risbe (brez dimenzije)': 'z risbe (brez dimenzije)',
  privzeto: 'privzeto (ni izmerjeno)',
  pisarna: 'vpisano v pisarni (brez izmere)',
  ni_zabelezen: 'vir ni zabeležen',
  izracun: 'izračunano',
  ai: 'AI-ocena (ni izmerjeno)',
  meritev: 'izmerjeno',
};
const WS_CRIT_DIMS = [['length_cm', 'dolžina'], ['height_cm', 'višina'], ['post_spacing', 'razmik stebrov'], ['board_w', 'širina deske'], ['board_gap', 'reža med deskami']];
function wsDimSources(d) {
  const DATA = (typeof S !== 'undefined' && S.data) || {};
  const all = DATA.measurements || [];
  const parseSrc = (x) => {
    try { return (JSON.parse((x && x.payload) || '{}').sources) || {}; } catch (e) { return {}; }
  };
  let mm = all.find((x) => Number(x.id) === Number(d && d.measurement_id)) || null;
  let viaProject = false;
  // načrt, ki ni izrecno povezan z izmero, si pomaga z izmero istega naročila —
  // a le z tisto, ki ima zabeležen vir; sicer bi si izmislili poreklo
  if (!mm && d && d.project_id) {
    const cands = all.filter((x) => Number(x.project_id) === Number(d.project_id) && Object.keys(parseSrc(x)).length)
      .sort((a, b) => Number(b.id) - Number(a.id));
    if (cands.length) { mm = cands[0]; viaProject = true; }
  }
  let src = parseSrc(mm);
  const rows = WS_CRIT_DIMS.map(([key, label]) => {
    // brez povezane izmere mere niso izmerjene — tudi če so vpisane v pisarni
    const raw = src[key] || (mm ? 'ni_zabelezen' : 'pisarna');
    const text = WS_SRC_LABEL[raw] || raw;
    return { key, label, src: raw, text, ok: !!src[key] && raw !== 'privzeto' && raw !== 'ai' };
  });
  return { measurement: mm, viaProject, rows, critical: rows.filter((r) => r.key === 'length_cm' || r.key === 'height_cm') };
}
// ena vrstica za dokumente: kaj je izmerjeno in kaj ni
function wsMereText(d) {
  const s = wsDimSources(d);
  const parts = s.critical.map((c) => `${c.label} — ${c.text}`);
  const bad = s.critical.filter((c) => !c.ok);
  const mm = s.measurement;
  const acc = mm && Number(mm.accuracy_pct) > 0 && mm.checked_at
    ? `kontrolna mera ±${String(mm.accuracy_pct).replace('.', ',')} % (${String(mm.checked_at).slice(0, 10)})`
    : 'kontrolna mera ni zabeležena';
  return { text: parts.join(' · ') + ' · ' + acc, bad: bad.map((b) => b.label), ok: bad.length === 0 };
}
function wsAccuracyBadge(d) {
  const mm = (S.data.measurements || []).find((x) => Number(x.id) === Number(d.measurement_id));
  if (!mm) return `<span class="acc-badge acc-none">${d.measurement_id ? 'podatki izmere niso na voljo' : 'brez povezane izmere'}</span>`;
  const pct = Number(mm.accuracy_pct) || 0;
  if (!pct || !mm.checked_at) return '<span class="acc-badge acc-none">meritev ni preverjena</span>';
  const cls = pct <= 1.5 ? 'acc-ok' : pct <= 3 ? 'acc-warn' : 'acc-bad';
  return `<span class="acc-badge ${cls}">kontrolna mera ±${String(pct).replace('.', ',')} %</span>`;
}
function wsNeedsAccuracyCheck(d) {
  const mm = (S.data.measurements || []).find((x) => Number(x.id) === Number(d.measurement_id));
  if (!mm) return false;
  return !(Number(mm.accuracy_pct) > 0 && mm.checked_at);
}

// ─── v3.14: zaklep izdanega načrta in razlika med revizijama (Sklop 3) ──────
const WS_LOCKED = ['izdan', 'izdelava', 'zakljucen'];
const wsLocked = (row) => !!row && WS_LOCKED.includes(String(row.status));

function wsFmtDelta(cm) {
  const v = Number(cm) || 0;
  return (v > 0 ? '+' : '−') + Math.abs(v).toFixed(0).replace('.', ',') + ' cm';
}
// kaj se je med dvema različicama načrta zares spremenilo (mere + denar)
function wsDiff(row, v) {
  const changes = [];
  const diff = {};
  const numKeys = [
    ['length_cm', 'dolžina', 'cm'], ['height_cm', 'višina', 'cm'],
    ['post_spacing', 'razmik stebrov', 'cm'], ['post_size', 'steber', 'mm'],
    ['board_w', 'deska', 'mm'], ['board_gap', 'reža', 'mm'],
  ];
  numKeys.forEach(([k, label, unit]) => {
    const a = Number(row[k]) || 0, b = Number(v[k]) || 0;
    if (a === b) return;
    const d = b - a;
    diff[k] = d;
    changes.push(unit === 'cm' && Math.abs(d) >= 100
      ? `${label} ${(d > 0 ? '+' : '−')}${(Math.abs(d) / 100).toFixed(2).replace('.', ',')} m`
      : `${label} ${(d > 0 ? '+' : '−')}${Math.abs(d)} ${unit}`);
  });
  if (String(row.board_dir || '') !== String(v.board_dir || '')) {
    diff.board_dir = v.board_dir;
    changes.push(`smer desk: ${v.board_dir === 'pokoncno' ? 'pokončno' : 'vzdolžno'}`);
  }
  if (String(row.system || '') !== String(v.system || '')) {
    diff.system = v.system;
    changes.push(`sistem: ${wsSys(v.system).label}`);
  }
  const segA = wsSegs(row), segB = wsSegs(v);
  const key = (arr) => arr.map((x) => `${x.label}:${Math.round(x.cm)}`).join('|');
  if (key(segA) !== key(segB)) {
    diff.segments = segB.map((x) => ({ label: x.label, cm: x.cm }));
    const txt = (arr) => arr.map((x) => `${x.label} ${(x.cm / 100).toFixed(2).replace('.', ',')}`).join(' + ') || 'brez';
    changes.push(`odseki: ${txt(segA)} → ${txt(segB)}`);
  }
  // denar: primerjaj oceno izdelave
  try {
    const before = wsCompute(row), after = wsCompute({ ...row, ...v });
    const dP = Math.round(after.total - before.total);
    if (dP !== 0) { diff.price = dP; changes.push(`cena ${dP > 0 ? '+' : '−'}${Math.abs(dP)} €`); }
    if (after.posts !== before.posts && after.kind === 'fence') {
      diff.posts = after.posts - before.posts;
      const d = diff.posts;
      changes.push(`stebri ${d > 0 ? '+' : '−'}${Math.abs(d)}`);
    }
  } catch (e) { /* ocena ni uspela — razlika mer je dovolj */ }
  return { changes, diff };
}

// ── seznam načrtov ──────────────────────────────────────────────────────────
async function renderWorkshop() {
  const view = document.getElementById('view');
  view.innerHTML = skeletonPage();
  await loadResource('drawings');
  await Promise.all([
    !S.data.projects ? loadResource('projects').catch(() => {}) : Promise.resolve(),
    !S.data.measurements ? loadResource('measurements').catch(() => {}) : Promise.resolve(),
    !S.data.quotes ? loadResource('quotes').catch(() => {}) : Promise.resolve(),  // v3.31: cene iz zadnje ponudbe
  ]);
  if (!S.data.offcuts) loadResource('offcuts').catch(() => {}); // v3.19: register odrezkov

  view.innerHTML = `
    <div class="page-head">
      <div><h2>Delavnica</h2><p>Delavniške risbe in razrezne liste — iz meritev, brez ročnega risanja.</p></div>
      <div class="actions">
        <button class="btn btn-ghost" id="ws-pack-all">${icon('file', 16)} Tehnični paket</button>
        <button class="btn btn-ghost" id="ws-from-measure">${icon('ruler', 16)} Iz izmere</button>
        <button class="btn btn-primary" id="ws-new">${icon('plus', 16)} Nov načrt</button>
      </div>
    </div>

    <div class="notice">
      ${icon('layers', 16)}
      <div><b>Kako deluje:</b> izberete sistem in vpišete mere (ali jih prepišete iz izmere) — aplikacija sama
      sestavi <b>delavniško risbo A4</b>: pogled/tloris z razporedom stebrov in desk, prerez sestave,
      <b>razrezno listo</b> z dolžinami, številom kosov, palicami in <b>odpadkom</b>, maso ter oceno
      materiala in montaže. Vsaka sprememba mer dvigne revizijo (R1 → R2), da delavnica ne izdela stare različice.</div>
    </div>

    <div id="ws-list"></div>`;

  const packBtn = document.getElementById('ws-pack-all');
  if (packBtn) packBtn.addEventListener('click', () => {
    const rows = S.data.drawings || [];
    if (!rows.length) return toast('Najprej ustvarite načrt.', 'err');
    const withProject = rows.find((d) => d.project_id);
    openTechPack(withProject ? withProject.project_id : null, { drawing: rows[0] });
  });
  const list = document.getElementById('ws-list');
  const draw = () => {
    const rows = S.data.drawings || [];
    if (!rows.length) {
      list.innerHTML = `<div class="card">${emptyState('layers', 'Še ni delavniških načrtov', 'Ustvarite prvi načrt iz sistema in mer — risba in razrezna lista nastaneta samodejno.', 'Nov načrt')}</div>`;
      list.querySelector('[data-empty-add]')?.addEventListener('click', () => openWorkshopEditor());
      return;
    }
    const groups = [
      { title: 'Izdano in v izdelavi', rows: rows.filter((d) => ['izdan', 'izdelava'].includes(d.status)) },
      { title: 'Osnutki in ostali načrti', rows: rows.filter((d) => !['izdan', 'izdelava'].includes(d.status)) },
    ];
    list.innerHTML = `<p class="muted">Status izdaje ni potrditev mer. Pred izdelavo preverite mere in zadnjo izdano revizijo pri monterju in pisarni.</p>${groups.filter((g) => g.rows.length).map((g) => `<section class="ws-list-group"><h3>${g.title} <span class="muted">(${g.rows.length})</span></h3><div class="grid-cards">${g.rows.map((d) => {
      const m = wsCompute(d);
      const sys = wsSys(d.system);
      const st = WS_STATUS[d.status] || WS_STATUS.osnutek;
      const dims = m.kind === 'fence'
        ? `${Math.round(m.Wmm / 10)} × ${Math.round(m.Hmm / 10)} cm`
        : `${Math.round(m.Wmm / 10)} × ${Math.round((m.Dmm || m.Hmm) / 10)} cm`;
      return `<div class="measure-card">
        <div class="thumb-m" style="background:linear-gradient(160deg,#f6f1e8,#efe7da)">
          <div style="position:absolute;inset:8px;display:grid;place-items:center">${wsMiniSvg(m)}</div>
          <span class="pill">R${Number(d.rev) || 1}</span>
          <span class="pill" style="bottom:auto;top:10px">${esc(sys.label)}</span>
        </div>
        <div class="mc-body">
          <h4>${esc(d.title)}</h4>
          <div class="muted" style="font-size:12.5px">${esc(d.project_title || 'Brez naročila')} · ${dims}${m.segs && m.segs.length > 1 ? ` · odseki ${m.segs.map((x) => x.label).join('+')}` : ''}</div>
          <div style="margin-top:4px">${wsAccuracyBadge(d)} · ${d.issued_at ? `Zabeležena izdaja ${esc(fmtDate(d.issued_at))}` : 'Datum izdaje ni zabeležen'}</div>
          <div class="mc-meta">
            <span>${icon('layers', 13)} ${m.barsCount} palic · ${m.piecesCount} kosov</span>
            <span>${icon('box', 13)} ${Math.round(m.kg)} kg</span>
            <span title="odpad skupaj / od tega nerabno" style="${(m.scrapPct || 0) > 8 ? 'color:#b91c1c;font-weight:650' : (m.scrapPct || 0) > 2 ? 'color:#b45309;font-weight:600' : 'color:#15803d'}">${icon('trend', 13)} odpad ${Math.round(m.wastePct)} % · nerabno ${Math.round(m.scrapPct || 0)} %</span>
          </div>
          <div class="ws-foot">
            <div class="r1">
              <span class="badge ${st.cls}">${esc(st.label)}</span>
              ${wsReadyChip(d, m)}
              <b>${money(m.total)}</b>
            </div>
            <div class="r2">
              <button class="btn btn-ghost btn-sm" data-sheet="${d.id}">${icon('file', 14)} Risba</button>
              <button class="btn btn-ghost btn-sm" data-model="${d.id}" title="Predogled spremembe, potrditev in razveljavitev">${icon('layers', 14)} Model</button>
              <button class="btn btn-ghost btn-sm" data-edit="${d.id}">${icon('edit', 14)} Uredi</button>
              <button class="btn btn-ghost btn-icon" data-del="${d.id}" style="color:#b91c1c" aria-label="Izbriši">${icon('trash', 14)}</button>
            </div>
          </div>
        </div>
      </div>`;
    }).join('')}</div></section>`).join('')}`;

    list.querySelectorAll('[data-sheet]').forEach((b) => b.addEventListener('click', () => {
      const d = (S.data.drawings || []).find((x) => x.id === Number(b.dataset.sheet));
      if (d) openWorkshopSheet(d);
    }));
    list.querySelectorAll('[data-model]').forEach((b) => b.addEventListener('click', () => {
      const d = (S.data.drawings || []).find((x) => x.id === Number(b.dataset.model));
      if (d && typeof openCadTools === 'function') openCadTools(d);
      else toast('Urejanje modela v tej različici ni na voljo.', 'err');
    }));
    list.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      const d = (S.data.drawings || []).find((x) => x.id === Number(b.dataset.edit));
      if (d) openWorkshopEditor(d);
    }));
    list.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
      const id = Number(b.dataset.del);
      const d = (S.data.drawings || []).find((x) => x.id === id);
      confirmDialog({
        title: 'Izbriši načrt?',
        text: `Ali želite izbrisati <b>${esc(d.title)}</b> (R${Number(d.rev) || 1})? Risba in razrezna lista bosta izgubljeni.`,
        onConfirm: async () => {
          S.data.drawings = (S.data.drawings || []).filter((x) => x.id !== id);
          draw();
          try {
            await api(`/drawings/${id}`, { method: 'DELETE' });
            toast('Načrt je izbrisan.');
          } catch (e) {
            await loadResource('drawings', true);
            draw();
            throw e;
          }
        },
      });
    }));
  };
  // v3.49: orodja vmesnik po vsaki spremembi osveži tudi ta seznam
  window.redrawWorkshopList = draw;

  document.getElementById('ws-new').addEventListener('click', () => openWorkshopEditor());
  document.getElementById('ws-from-measure').addEventListener('click', () => openWorkshopPicker());
  draw();
}

// ── izbira izmere za prenos mer ─────────────────────────────────────────────
function openWorkshopPicker() {
  const rows = (S.data.measurements || []).map((mm) => {
    // v3.57: izmera iz baze ima height_cm/post_spacing, measureGeo bere height/
    // spacing — brez pretvorbe je bila dolžina podvojena (10,18 m) ali prazna
    const ctx = typeof measureContext === 'function' ? measureContext(mm) : { st: mm, geo: measureGeo(mm) };
    const st = ctx.st;
    const geo = ctx.geo;
    const runMM = geo && mm.kind === 'ograja' ? fenceRun(st, geo) : null;
    const L = runMM ? Math.round(runMM.L) : (geo ? Math.round(elevLenCm(st, geo) || geo.widthCm) : 0);
    return `<div class="sr-item" data-pick="${mm.id}" style="cursor:pointer">
      <div><div class="t">${esc(mm.title)}</div><div class="m">${esc(mm.project_title || 'Brez naročila')} · ${L ? L + ' × ' + Math.round(mm.height_cm) + ' cm' : 'brez orisa'}</div></div>
      ${icon('arrow', 14)}</div>`;
  }).join('');
  const m = openModal({
    title: 'Načrt iz izmere',
    subtitle: 'Mere se prepišejo iz meritvenega lista — preverite jih pred izdajo delavnici.',
    body: rows ? `<div class="sr-group">${rows}</div>` : `<div class="sr-empty">Ni izmer. Najprej ustvarite izmero iz fotografije.</div>`,
    footer: `<button class="btn btn-ghost" data-close>Prekliči</button>`,
  });
  m.querySelectorAll('[data-pick]').forEach((el) => el.addEventListener('click', () => {
    const mm = (S.data.measurements || []).find((x) => x.id === Number(el.dataset.pick));
    if (!mm) return;
    const ctx = typeof measureContext === 'function' ? measureContext(mm) : { st: mm, geo: measureGeo(mm) };
    const st = ctx.st;
    const geo = ctx.geo;
    // v3.13: dolžina po izbrani osnovi (obseg / najdaljša stranica) + odseki A/B/C
    let lengthCm = 0;
    let segs = [];
    if (geo) {
      if (mm.kind === 'ograja' && typeof fenceRun === 'function') {
        const run = fenceRun(st, geo);
        lengthCm = Math.round(run.L);
        if (run.basis === 'obseg' && geo.sidesInfo && geo.sidesInfo.length > 1) {
          segs = geo.sidesInfo.map((x) => ({ label: x.label, cm: Math.round(x.cm) }));
        }
      } else {
        lengthCm = Math.round(elevLenCm(st, geo) || geo.widthCm);
      }
    }
    closeModal();
    openWorkshopEditor(null, {
      measurement_id: mm.id,
      project_id: mm.project_id || '',
      title: mm.title,
      system: mm.kind,
      length_cm: lengthCm,
      height_cm: Number(mm.height_cm) || 0,
      post_spacing: Number(mm.post_spacing) || 0,
      segments: segs,
      accuracy_pct: Number(mm.accuracy_pct) || 0,
      // v3.66: nagib gre z izmere v Delavnico (napušč privzeto 2 %)
      pad_pct: mm.pad_pct == null || mm.pad_pct === '' ? undefined : Number(mm.pad_pct),
    });
  }));
}

// ── urejevalnik načrta z živim izračunom ────────────────────────────────────
function openWorkshopEditor(row = null, preset = null) {
  const isEdit = !!row;
  const src = { ...(preset || {}), ...(row || {}) };
  const system0 = WS_SYSTEMS[src.system] ? src.system : 'ograja';
  const base = { ...wsDefaults(system0), ...src };
  // v3.62: oris izmere (L/U) — obdrži se, dokler se dolžina/globina ne spremeni
  const outline0 = (() => {
    const o = wsDeckOutlinePts(src.outline);
    return o ? o.pts.map((q) => ({ x: Math.round(q.x), y: Math.round(q.y) })) : [];
  })();
  if (!base.title) base.title = `${wsSys(system0).label} – ${(S.data.clients || []).find((c) => c.id === Number(((S.data.projects || []).find((p) => p.id === Number(src.project_id)) || {}).client_id))?.name || 'nov načrt'}`;
  const projOptions = (S.data.projects || []).map((p) => ({ value: p.id, label: p.title }));

  // v3.32: polje je besedilno, da sprejme tudi formulo (»=L/5+20«); številke vnaša številska tipkovnica
  const numField = (name, label, val, step = 1, hint = '') => `
    <div class="field"><label>${esc(label)}</label>
      <input class="input" type="text" inputmode="decimal" autocomplete="off" data-step="${step}" data-num="1"
             name="${name}" value="${Number(val) || 0}" />
      ${hint ? `<div class="hint">${esc(hint)}</div>` : ''}</div>`;

  const body = `
    <form id="ws-form" novalidate>
      <div id="ws-lock-bar"></div>
      <div class="form-error" id="ws-err"></div>
      <div class="form-grid">
        <div class="field" style="grid-column:1/-1"><label>Naziv načrta</label>
          <input class="input" name="title" value="${esc(base.title)}" placeholder="npr. Ograja 18 m – Hočevar" /></div>
        <div class="field"><label>Sistem izdelka</label>
          <select class="input" name="system">${Object.keys(WS_SYSTEMS).map((k) =>
            `<option value="${k}" ${k === system0 ? 'selected' : ''}>${esc(WS_SYSTEMS[k].label)}</option>`).join('')}</select></div>
        <div class="field"><label>Naročilo</label>
          <select class="input" name="project_id"><option value="">— brez naročila —</option>
            ${projOptions.map((pr) => `<option value="${pr.value}" ${Number(src.project_id) === Number(pr.value) ? 'selected' : ''}>${esc(pr.label)}</option>`).join('')}</select></div>
        ${numField('length_cm', 'Dolžina (cm)', base.length_cm, 1, 'skupna dolžina izvedbe')}
        ${numField('height_cm', 'Višina / globina (cm)', base.height_cm, 1, 'pri terasi in napušču je to globina')}
        ${numField('post_spacing', 'Razmik stebrov / nosilcev (cm)', base.post_spacing, 1)}
        ${numField('post_size', 'Steber / profil (mm)', base.post_size, 1)}
        ${numField('board_w', 'Širina deske (mm)', base.board_w, 1)}
        ${numField('board_gap', 'Reža med deskami (mm)', base.board_gap, 0.5)}
        ${numField('pad_pct', 'Nagib (%)', base.pad_pct != null ? base.pad_pct : (wsSys(system0).padDefault || 0), 0.5, 'napušč: padec stran od hiše, priporočilo 1,5–5 %')}
        ${numField('tread_cm', 'Gaz stopnice (cm)', base.tread_cm != null ? base.tread_cm : 30, 1, 'samo stopnice: 26–30 cm')}
        ${numField('back_cm', 'Višina naslona (cm)', base.back_cm != null ? base.back_cm : 28, 1, 'samo klop: 0 = brez naslona')}
        <div class="field"><label>Smer desk</label>
          <select class="input" name="board_dir">
            <option value="vzdolz" ${base.board_dir !== 'pokoncno' ? 'selected' : ''}>Vodoravno (vzdolž)</option>
            <option value="pokoncno" ${base.board_dir === 'pokoncno' ? 'selected' : ''}>Pokončno</option>
          </select></div>
        <div class="field"><label>Status</label>
          <select class="input" name="status">${Object.keys(WS_STATUS).map((k) =>
            `<option value="${k}" ${(src.status || 'osnutek') === k ? 'selected' : ''}>${esc(WS_STATUS[k].label)}</option>`).join('')}</select></div>
        <div class="field" style="grid-column:1/-1" id="ws-segs-field"><label>Odseki <span class="muted">— pri lomljeni (L/U) ograji; vogal med odsekoma je en steber</span></label>
          <div id="ws-segs" class="ws-segs"></div>
          <div style="display:flex;gap:8px;align-items:center;margin-top:6px">
            <button type="button" class="btn btn-sm btn-ghost" id="ws-seg-add">${icon('plus', 13)} Dodaj odsek</button>
            <span class="hint" id="ws-seg-total"></span>
          </div></div>
        <div class="field" style="grid-column:1/-1"><label>Opomba k reviziji / tehnologiji</label>
          <input class="input" name="rev_note" value="${esc(src.rev_note || '')}" placeholder="npr. R2 – kupec znižal ograjo na 100 cm" /></div>
        <div class="field" style="grid-column:1/-1"><label>Opombe za delavnico</label>
          <textarea class="input" name="notes" rows="2" placeholder="npr. pritrditev na betonsko ploščo, barva antracit …">${esc(base.notes || '')}</textarea></div>
      </div>

      <div class="ws-preview">
        <div class="ws-preview-draw" id="ws-mini"></div>
        <div class="ws-preview-calc" id="ws-calc"></div>
      </div>
    </form>`;

  const m = openModal({
    title: isEdit ? `Uredi načrt · R${Number(row.rev) || 1}` : 'Nov delavniški načrt',
    subtitle: isEdit ? 'Sprememba mer samodejno dvigne revizijo in osveži razrezno listo.' : 'Vpišite mere — risba in razrezna lista nastaneta samodejno.',
    body,
    size: 'full',
    footer: `<button class="btn btn-ghost" data-close>Prekliči</button>
             <button class="btn btn-ghost" id="ws-save-preview">${icon('file', 15)} Shrani in odpri risbo</button>
             <button class="btn btn-primary" id="ws-save">${isEdit ? 'Shrani (nova revizija)' : 'Ustvari načrt'}</button>`,
  });

  const form = m.querySelector('#ws-form');

  // ── v3.14: izdan načrt je zaklenjen; mere odpre le »Nova revizija« z razlogom
  let revise = !isEdit;                     // pri novem načrtu je urejanje vedno dovoljeno
  const lockedRow = isEdit && wsLocked(row);
  const dimFields = () => ['system', 'length_cm', 'height_cm', 'post_spacing', 'post_size', 'board_w', 'board_gap', 'board_dir', 'tread_cm', 'back_cm'];
  const applyLock = () => {
    const bar = m.querySelector('#ws-lock-bar');
    const on = lockedRow && !revise;
    dimFields().forEach((k) => {
      const el = form.querySelector(`[name="${k}"]`);
      if (el) { el.disabled = on; el.style.background = on ? '#f7f4ef' : ''; }
    });
    form.querySelector('#ws-seg-add').style.display = on ? 'none' : '';
    form.querySelectorAll('#ws-segs input, #ws-segs button').forEach((el) => { el.disabled = on; });
    const st = form.querySelector('[name="status"]');
    if (st) st.disabled = on;
    const btn = m.querySelector('#ws-save');
    if (btn) btn.textContent = on ? 'Zaklenjeno' : (isEdit && revise ? 'Shrani novo revizijo' : isEdit ? 'Shrani' : 'Ustvari načrt');
    btn.disabled = on;
    m.querySelector('#ws-save-preview').disabled = on;
    bar.innerHTML = on
      ? `<div class="ws-lock">${icon('lock', 14) || ''}
          <div><b>Načrt R${Number(row.rev) || 1} je ${esc((WS_STATUS[row.status] || {}).label || 'izdan')} — mere so zaklenjene.</b>
          <div class="muted" style="font-size:12.5px">Delavnica izdeluje po tej reviziji. Sprememba mer je mogoča le z novo revizijo (R${(Number(row.rev) || 1) + 1}) in obveznim razlogom.</div></div>
          <button type="button" class="btn btn-sm btn-primary" id="ws-revise">${icon('plus', 13)} Nova revizija</button></div>`
      : (isEdit && revise
        ? `<div class="ws-lock is-revise">${icon('alert', 14) || ''}
            <div><b>Nova revizija R${(Number(row.rev) || 1) + 1}</b>
            <div class="muted" style="font-size:12.5px">Vpišite razlog spremembe — ob shranjevanju gre obvestilo v Obvestila (delavnica + monter), prejšnji listi ne veljajo več.</div></div></div>`
        : '');
    if (on) {
      bar.querySelector('#ws-revise').addEventListener('click', () => {
        revise = true;
        applyLock();
        // razlog mora biti nov — stara opomba ne sme tiho postati razlog nove revizije
        const noteEl = form.querySelector('[name="rev_note"]');
        if (noteEl) { noteEl.value = ''; noteEl.placeholder = 'razlog spremembe (obvezno) — npr. kupec podaljšal za 40 cm'; noteEl.focus(); }
        refresh();
      });
    }
  };

  // ── v3.13: odseki (A/B/C …)
  let segs = wsSegs(src);
  const segBox = m.querySelector('#ws-segs');
  const renderSegs = () => {
    const multi = segs.length > 1;
    segBox.innerHTML = segs.length
      ? segs.map((x, i) => `<div class="ws-seg-row" data-seg="${i}">
          <span class="ws-seg-l">${esc(x.label)}</span>
          <input class="input" type="number" min="10" step="1" data-seg-len="${i}" value="${Math.round(x.cm)}" />
          <span class="muted">cm</span>
          <button type="button" class="btn btn-ghost btn-icon" data-seg-del="${i}" style="color:#b91c1c">${icon('trash', 13)}</button>
        </div>`).join('')
      : `<div class="hint">Brez odsekov — načrt je ena ravna izvedba z dolžino, ki jo vpišete zgoraj.</div>`;
    const lenInput = form.querySelector('[name="length_cm"]');
    if (lenInput) {
      lenInput.readOnly = multi;
      lenInput.style.background = multi ? '#f7f4ef' : '';
      if (multi) lenInput.value = Math.round(segs.reduce((a, x) => a + x.cm, 0));
    }
    m.querySelector('#ws-seg-total').textContent = multi
      ? `Skupaj ${num(segs.reduce((a, x) => a + x.cm, 0) / 100)} m · ${segs.length} odseki`
      : '';
    segBox.querySelectorAll('[data-seg-len]').forEach((inp) => inp.addEventListener('input', () => {
      const i = Number(inp.dataset.segLen);
      segs[i].cm = Number(inp.value) || 0;
      const lenInput2 = form.querySelector('[name="length_cm"]');
      if (segs.length > 1 && lenInput2) lenInput2.value = Math.round(segs.reduce((a, x) => a + x.cm, 0));
      m.querySelector('#ws-seg-total').textContent = segs.length > 1
        ? `Skupaj ${num(segs.reduce((a, x) => a + x.cm, 0) / 100)} m · ${segs.length} odseki` : '';
      refresh();
    }));
    segBox.querySelectorAll('[data-seg-del]').forEach((b) => b.addEventListener('click', () => {
      segs = segs.filter((_, i) => i !== Number(b.dataset.segDel));
      segs.forEach((x, i) => { x.label = 'ABCDEFGHIJKL'[i] || 'S' + (i + 1); });
      renderSegs(); refresh();
    }));
  };
  m.querySelector('#ws-seg-add').addEventListener('click', () => {
    const i = segs.length;
    segs.push({ label: 'ABCDEFGHIJKL'[i] || 'S' + (i + 1), cm: 0 });
    renderSegs(); refresh();
  });

  // v3.32: polje sprejme formulo »=L/5+20« (L = dolžina, H = višina, S = razmik stebrov)
  const FORMULA_FIELDS = ['length_cm', 'height_cm', 'post_spacing', 'post_size', 'board_w', 'board_gap', 'tread_cm', 'back_cm', 'pad_pct'];
  const evalFields = () => {
    const raw = {};
    FORMULA_FIELDS.forEach((k) => { const el = form.querySelector(`[name="${k}"]`); raw[k] = el ? el.value : ''; });
    const vars = {};
    const out = {};
    // najprej dolžina in višina (na njih se sklicujejo ostala polja), nato ostalo
    const order = ['length_cm', 'height_cm', ...FORMULA_FIELDS.filter((k) => k !== 'length_cm' && k !== 'height_cm')];
    order.forEach((k) => {
      const val = raw[k];
      if (typeof val === 'string' && val.trim().startsWith('=')) {
        const r = wsEvalFormula(val, vars);
        out[k] = r == null ? 0 : r;
        if (r == null) out[k + '_err'] = true;
      } else {
        out[k] = Number(val) || 0;
      }
      vars[k === 'length_cm' ? 'L' : k === 'height_cm' ? 'H' : k === 'post_spacing' ? 'S' : k.toUpperCase()] = out[k];
    });
    return out;
  };

  const read = () => {
    const v = {};
    ['title', 'system', 'project_id', 'length_cm', 'height_cm', 'post_spacing', 'post_size', 'board_w', 'board_gap', 'board_dir', 'status', 'rev_note', 'notes', 'tread_cm', 'back_cm']
      .forEach((k) => { const el = form.querySelector(`[name="${k}"]`); v[k] = el ? el.value : ''; });
    v.pad_pct = Number(form.querySelector('[name="pad_pct"]')?.value) || 0;
    const ev = evalFields();
    FORMULA_FIELDS.forEach((k) => { v[k] = Number(ev[k]) || 0; });
    v.measurement_id = src.measurement_id || null;
    const sameSize = Math.round(Number(v.length_cm)) === Math.round(Number(base.length_cm))
      && Math.round(Number(v.height_cm)) === Math.round(Number(base.height_cm));
    v.outline = (outline0.length >= 3 && sameSize) ? outline0 : [];
    const good = segs.filter((x) => x.cm > 0);
    v.segments = good;
    if (good.length > 1) v.length_cm = good.reduce((a, x) => a + x.cm, 0);
    return v;
  };

  const refresh = () => {
    // formula: pod poljem pokaži izračunano vrednost (ali opozorilo)
    const ev = evalFields();
    FORMULA_FIELDS.forEach((k) => {
      const el = form.querySelector(`[name="${k}"]`);
      if (!el) return;
      const box = el.closest('.field') || el.parentElement;
      let hint = box.querySelector('.ws-fx-hint');
      const isFx = String(el.value || '').trim().startsWith('=');
      if (!isFx) { if (hint) hint.remove(); return; }
      if (!hint) {
        hint = document.createElement('div');
        hint.className = 'ws-fx-hint';
        hint.style.cssText = 'font-size:11.5px;margin-top:3px';
        box.appendChild(hint);
      }
      if (ev[k + '_err']) { hint.textContent = 'Formula ni veljavna — uporabi številke, L, H, S, + − × ÷ in oklepaje.'; hint.style.color = '#b91c1c'; }
      else { hint.textContent = `= ${String(ev[k]).replace('.', ',')}`; hint.style.color = '#15703a'; }
    });
    const v = read();
    const model = wsCompute(v);
    m.querySelector('#ws-mini').innerHTML = wsMiniSvg(model);
    const sys = wsSys(v.system);
    const rows = [
      [sys.kind === 'fence' ? 'Polj / stebrov' : sys.kind === 'deck' ? 'Vrst desk / nosilcev' : 'Desk / profilov',
        sys.kind === 'fence' ? `${model.n} / ${model.posts}` : sys.kind === 'deck' ? `${model.rows} / ${model.joistCount}` : `${model.cols || model.rows} / ${model.postsN}`],
      ['Svetla mera', sys.kind === 'fence' ? `${model.clearPanel} × ${model.clearH} mm` : `${Math.round((model.Dmm || model.Hmm))} mm globina`],
      // v3.62: pri lomljenem orisu (L/U) pokaži še izmerjeno površino in nosilce
      ...(sys.kind === 'deck' ? [['Površina', `${num(model.areaM2)} m²${(model.joistPlan && model.joistPlan.clipped) ? ` (očrtano ${num(model.areaRectM2)} m²)` : ''}`]] : []),
      ...((model.boardPlan) ? [['Deske po tlorisu', `${num(model.boardM)} m · ${model.boardPlan.pieces} kosov (${num(model.boardPlan.areaM2)} m²)`]] : []),
      ...((model.hangers && model.hangers.qty) ? [['Obešala', `${num(model.hangers.qty)} kos · na ≤ 100 cm (${num(model.hangers.perJoist)} / nosilec)`]] : []),
      ...((model.slope && model.slope.pct > 0) ? [['Nagib', `${num(model.slope.pct)} % · padec ${num(model.slope.dropCm)} cm na ${model.slope.depthCm} cm (kot ${String(model.slope.angleDeg).replace('.', ',')}°)`]] : []),
      ...((model.joistPlan && model.joistPlan.clipped) ? [['Nosilci po tlorisu', `${num(model.joistM)} m (očrtano ${num(model.joistPlan.rectM)} m)`]] : []),
      ['Kosi / palice', `${model.piecesCount} / ${model.barsCount}`],
      ['Odpad', `${model.wastePct.toFixed(1).replace('.', ',')} % · ${money(model.wasteEur)}`],
      ['Od tega nerabno', `${num(Math.round(model.scrapMm || 0))} mm · ${money((model.wasteEur || 0) - (model.remnantEur || 0))}`],
      ['Rezi (kerf)', `${num(model.kerfMm)} mm · ${String(WS_KERF).replace('.', ',')} mm/rez`],
      ['Odrezki (uporabno)', model.remnantCount ? `${model.remnantCount} × · ${num(model.remnantMm)} mm · ${money(model.remnantEur)}` : '—'],
      ['Zaloga', (() => {
        try {
          if (model.barsCount > 80) return '—  (prevelik načrt za primerjavo v živo)';
          const cmp = wsStockCompare(v, model);
          const best = cmp.filter((c) => c.best)[0];
          if (!best) return '—';
          return best.current ? `${best.stock} mm (najboljša izbira)` : `${best.stock} mm → ${best.bars} palic (zdaj ${model.barsCount})`;
        } catch (e) { return '—'; }
      })()],
      ['Odrezki v registru', (() => {
        try {
          const s2 = wsOffcutSuggestion(model);
          return s2 ? `${s2.count} × · ${Math.round(s2.mm)} mm · ${money(s2.eur)}${s2.sameProfile ? '' : ' (drug profil)'}` : '—';
        } catch (e) { return '—'; }
      })()],
      ['Pritrdila', (() => {
        const fx = ['spona', 'vijak39', 'vijak50', 'vijak42', 'vijak60'].filter((k) => model.bars[k] && model.bars[k].totalPieces);
        if (!fx.length) return '—';
        return fx.map((k) => `${WS_P[k].code} ${num(model.bars[k].totalPieces)}`).join(' · ') + (model.drills.length ? ` · svedri ${model.drills.length}` : '');
      })()],
      ['Masa', `${Math.round(model.kg)} kg`],
      ['Material', money(model.material)],
      ['Montaža', `${num(model.montaza.qty)} ${model.montaza.unit} · ${money(model.montaza.sum)}`],
      ['Skupaj', money(model.total)],
    ];
    m.querySelector('#ws-calc').innerHTML = `
      <div class="ws-calc-head">Izračun v živo</div>
      ${rows.map(([k, val], i) => `<div class="ws-row ${i === rows.length - 1 ? 'total' : ''}"><span>${esc(k)}</span><b>${esc(val)}</b></div>`).join('')}
      ${(() => { try { const p = wsPriceRows(model); return `<button class="btn btn-ghost btn-block" id="ws-prices" style="margin:6px 0 4px">${icon('euro', 13)} Cene in enote · ${esc(p.text)}</button>`; } catch (e) { return ''; } })()}
      ${model.warning && model.warning.length ? `<div class="ws-warn">${icon('alert', 13)} ${esc(model.warning[0])}</div>` : ''}
      ${(model.sanity || []).slice(0, 2).map((w) => `<div class="ws-warn ${w.level === 'bad' ? 'is-bad' : ''}">${icon('alert', 13)} ${esc(w.text)}</div>`).join('')}`;
  };

  form.addEventListener('input', refresh);
  form.addEventListener('change', refresh);

  const save = async (openAfter) => {
    const v = read();
    const err = m.querySelector('#ws-err');
    // v3.13: risba, ki gre v izdelavo, naj ne temelji na nepreverjeni meritvi
    if (['izdan', 'izdelava'].includes(v.status) && !save._ack && wsNeedsAccuracyCheck({ measurement_id: src.measurement_id })) {
      confirmDialog({
        title: 'Meritev ni preverjena',
        text: 'Izmera, iz katere je ta načrt, nima <b>kontrolne mere</b> — odstopanje ni znano. Ali vseeno izdate risbo v izdelavo?',
        confirmLabel: 'Vseeno izdaj',
        onConfirm: async () => { save._ack = true; await save(openAfter); },
      });
      return;
    }
    if (!v.title.trim()) {
      err.textContent = 'Vnesite naziv načrta.';
      err.classList.add('show');
      return;
    }
    if (!(v.length_cm > 0) || !(v.height_cm > 0)) {
      err.textContent = 'Dolžina in višina morata biti večji od 0.';
      err.classList.add('show');
      return;
    }
    // ── v3.14: revizija z razliko — vsaka sprememba mer dvigne R, zapiše razliko
    const by = (typeof S !== 'undefined' && S.user && S.user.name) || '';
    const stamp = (typeof todayStamp === 'function') ? todayStamp() : new Date().toISOString().slice(0, 10);
    const d = isEdit ? wsDiff(row, v) : { changes: [], diff: {} };
    let rev = isEdit ? Number(row.rev) || 1 : 1;
    let log = (isEdit && Array.isArray(row.rev_log)) ? row.rev_log.slice() : [];
    let revChanged = false;
    if (isEdit) {
      if (d.changes.length) {
        if (!String(v.rev_note || '').trim()) {
          err.textContent = `Sprememba mer (${d.changes.slice(0, 2).join(', ')}) zahteva razlog — vpišite »Opomba k reviziji«.`;
          err.classList.add('show');
          return;
        }
        rev += 1;
        revChanged = true;
        log.push({ rev, at: stamp, by, note: v.rev_note, changes: d.changes, diff: d.diff });
      } else if (v.rev_note && log.length && log[log.length - 1].rev === rev) {
        log[log.length - 1].note = v.rev_note;
      }
    } else {
      log = [{ rev: 1, at: stamp, by, note: v.rev_note || 'prva izdaja', changes: [], diff: {} }];
    }
    const planArea = v.outline.length ? (wsDeckOutlinePts(v.outline) || {}).areaCm2 / 1e4 : 0;
    const payload = { ...v, segments: JSON.stringify(v.segments || []), rev, rev_log: log,
      outline: JSON.stringify(v.outline || []), area_m2: planArea ? Math.round(planArea * 100) / 100 : 0 };
    const btn = m.querySelector('#ws-save');
    btn.disabled = true;
    btn.textContent = 'Shranjujem …';
    try {
      let saved;
      if (isEdit) {
        saved = await api(`/drawings/${row.id}`, { method: 'PUT', body: payload });
        const list = S.data.drawings || [];
        const i = list.findIndex((x) => x.id === row.id);
        if (i >= 0) list[i] = { ...list[i], ...saved };
        toast(`Načrt je shranjen${rev > (Number(row.rev) || 1) ? ` — nova revizija R${rev}` : ''}.`);
      } else {
        saved = await api('/drawings', { method: 'POST', body: payload });
        S.data.drawings = [saved, ...(S.data.drawings || [])];
        toast('Načrt je ustvarjen — risba in razrezna lista sta pripravljeni.');
      }
      // ── obvestilo v Obvestila (Sklop 3): revizija ali izdaja
      const issuedNow = String(v.status) === 'izdan' && (!isEdit || String(row.status) !== 'izdan');
      try {
        if (revChanged) await api(`/drawings/${saved.id}/announce`, { method: 'POST', body: { kind: 'revizija', changes: d.changes } });
        else if (issuedNow) await api(`/drawings/${saved.id}/announce`, { method: 'POST', body: { kind: 'izdaja' } });
      } catch (e) { /* obvestilo ne sme preprečiti shranjevanja risbe */ }
      if (revChanged) {
        const last = log[log.length - 1];
        toast(`Nova revizija R${rev}: ${(last.changes || []).join(', ')} — obvestilo poslano delavnici.`);
      }
      closeModal();
      if (currentRoute() === 'workshop') await renderWorkshop();
      if (openAfter) openWorkshopSheet(saved);
    } catch (e) {
      err.textContent = e.message;
      err.classList.add('show');
      btn.disabled = false;
      btn.textContent = isEdit ? 'Shrani (nova revizija)' : 'Ustvari načrt';
    }
  };

  // v3.31: cene in enote — gumb se ob vnosu znova nariše, zato delegacija na obrazcu
  form.addEventListener('click', (ev) => {
    const b = ev.target.closest && ev.target.closest('#ws-prices');
    if (!b) return;
    ev.preventDefault();
    wsOpenPrices(wsCompute(read()), row);
  });
  m.querySelector('#ws-save').addEventListener('click', () => save(false));
  m.querySelector('#ws-save-preview').addEventListener('click', () => save(true));
  renderSegs();
  applyLock();
  refresh();
  setTimeout(() => form.querySelector('[name="title"]')?.focus(), 60);
}

// ── v3.39: pripravljeno za izdelavo (kontrolni seznam pred razrezom) ────────
// Pravilo iz tuje prakse: če mora delavnica klicati in spraševati, dokumentacija
// ni dovolj dobra. Seznam preveri, ali ima načrt vse, kar potrebuje izdelava:
// mere, pravila programa, kose s kodami, povezavo na naročilo, izmero in izdajo.
function wsReadyBadge(row, model) {
  const checks = wsReadyChecks(row, model);
  const saved = wsReadySaved(row);
  if (wsReadyOk(checks)) {
    return `<span class="badge b-green">✓ pripravljeno za izdelavo</span>` +
      (saved && saved.at ? ` <span class="sub">${esc(String(saved.at).slice(0, 16).replace('T', ' '))}${saved.by ? ' · ' + esc(saved.by) : ''}${Object.keys(saved.skips || {}).length ? ' · izjeme: ' + Object.keys(saved.skips).length : ''}</span>` : '');
  }
  const missing = checks.filter((c) => !c.ok && !c.skipped).length;
  return `<span class="badge b-amber">ni pripravljeno — ${missing} ${missing === 1 ? 'točka' : missing === 2 ? 'točki' : missing < 5 ? 'točke' : 'točk'}</span>`;
}

function wsReadyChip(row, model) {
  const checks = wsReadyChecks(row, model);
  if (wsReadyOk(checks)) return '<span class="badge b-green">✓ za izdelavo</span>';
  const missing = checks.filter((c) => !c.ok && !c.skipped).length;
  return `<span class="badge b-amber">ni pripravljeno · ${missing}</span>`;
}

function wsReadySaved(row) {
  try {
    const r = JSON.parse((row && row.ready) || '');
    return r && typeof r === 'object' ? r : null;
  } catch (e) { return null; }
}

function wsReadyChecks(row, model) {
  const d = row || {};
  const rules = (model && model.rules) || [];
  const failed = rules.filter((r) => !r.ok);
  const data = (typeof S !== 'undefined' && S.data) || {};
  const proj = (data.projects || []).find((p) => Number(p.id) === Number(d.project_id));
  const meas = (data.measurements || []).filter((m) => Number(m.project_id) === Number(d.project_id));
  const saved = wsReadySaved(d);
  const skips = (saved && saved.skips) || {};
  const mk = (key, label, ok, detail, fix) => ({
    key, label, ok,
    detail, fix,
    skipped: !!skips[key],
    reason: skips[key] || '',
  });
  const lengthM = (Number(d.length_cm) || 0) / 100;
  return [
    mk('mere', 'Mere linije in višine',
      Number(d.length_cm) > 0 && Number(d.height_cm) > 0,
      `${Number(d.length_cm) || 0} cm × ${Number(d.height_cm) || 0} cm${lengthM ? ` · ${lengthM.toFixed(2).replace('.', ',')} m` : ''}`,
      'Uredite načrt in vnesite dolžino ter višino.'),
    mk('pravila', 'Pravila programa (R1–R6)',
      rules.length > 0 && failed.length === 0,
      failed.length
        ? 'Ne velja: ' + failed.map((r) => r.code).join(', ') + ' — ' + failed[0].text
        : `${rules.length} pravil preverjenih, vsa veljajo.`,
      'Popravite vrednost, ki jo pravilo označi (reža, razmik stebrov, podlaga).'),
    mk('kosi', 'Kosi in kode za delavnico',
      Number(model && model.piecesCount) > 0,
      `${Number(model && model.piecesCount) || 0} kosov · ${Number(model && model.barsCount) || 0} palic · ${Math.round(Number(model && model.kg) || 0)} kg`,
      'Preverite sistem in mere — brez kosov ni razrezne liste.'),
    mk('narocilo', 'Povezava z naročilom in stranko',
      !!proj,
      proj ? proj.title : 'Načrt ni povezan z naročilom.',
      'Uredite načrt in v polju »Naročilo« izberite projekt.'),
    mk('izmera', 'Vir mer — mere niso privzete',
      (() => { const m2 = wsMereText(d); return m2.ok; })(),
      (() => {
        const m2 = wsMereText(d);
        return m2.text + (m2.bad.length ? ` — ni izmerjeno: ${m2.bad.join(', ')}` : '');
      })(),
      'Mere vnesite iz zajema na terenu ali jih prepišite iz izmere; privzete vrednosti programa niso meritev. Če je bila merjena na papirju, to zapišite kot izjemo z razlogom.'),
    mk('odseki', 'Vsota odsekov = skupna dolžina',
      (() => {
        let segs = [];
        try { segs = JSON.parse(d.segments || '[]'); } catch (e) { segs = []; }
        if (!Array.isArray(segs) || segs.length < 2) return true;
        const sum = segs.reduce((a2, x) => a2 + (Number(x.cm) || 0), 0);
        return Math.abs(sum - (Number(d.length_cm) || 0)) <= 1;
      })(),
      (() => {
        let segs = [];
        try { segs = JSON.parse(d.segments || '[]'); } catch (e) { segs = []; }
        if (!Array.isArray(segs) || segs.length < 2) return 'načrt brez odsekov (ena ravna linija)';
        const sum = segs.reduce((a2, x) => a2 + (Number(x.cm) || 0), 0);
        return `${segs.length} odsekov · vsota ${Math.round(sum)} cm · dolžina ${Math.round(Number(d.length_cm) || 0)} cm`;
      })(),
      'Odseki se morajo seštevati v skupno dolžino (±1 cm) — sicer se izmera in risba razhajata.'),
    mk('izdaja', 'Izdana revizija',
      !!d.issued_at,
      d.issued_at ? `izdano ${String(d.issued_at).slice(0, 16).replace('T', ' ')}` : 'Načrt še ni izdan.',
      'Izdajte načrt v urejevalniku — delavnica ne sme dobiti osnutka.'),
  ];
}

const wsReadyOk = (checks) => checks.every((c) => c.ok || c.skipped);

function openWsReady(row, model, onDone) {
  const checks = wsReadyChecks(row, model);
  const saved = wsReadySaved(row);
  const done = wsReadyOk(checks);
  const rows = checks.map((c) => {
    const state = c.ok ? 'ok' : (c.skipped ? 'skip' : 'no');
    const badge = state === 'ok'
      ? '<span class="badge b-green">✓</span>'
      : state === 'skip' ? '<span class="badge b-amber">izjema</span>' : '<span class="badge b-red">manjka</span>';
    return `<tr data-rk="${c.key}">
      <td style="width:34px">${badge}</td>
      <td><b>${esc(c.label)}</b><div class="sub">${esc(c.detail || '')}</div>
        ${c.skipped ? `<div class="sub" style="color:#b45309">Razlog: ${esc(c.reason)}</div>` : ''}</td>
      <td style="width:46%">${state === 'ok' ? '<span class="sub">izpolnjeno</span>'
        : `<input class="input" data-rk-input="${c.key}" placeholder="razlog izjeme (npr. merjeno na papirju)" value="${esc(c.reason || '')}" />
           <div class="sub">${esc(c.fix || '')}</div>`}</td>
    </tr>`;
  }).join('');
  const m = openModal({
    title: 'Pripravljeno za izdelavo · ' + row.title,
    subtitle: `Kontrolni seznam pred razrezom · R${Number(row.rev) || 1}${saved && saved.at ? ' · nazadnje potrjeno ' + String(saved.at).slice(0, 16).replace('T', ' ') + (saved.by ? ' (' + saved.by + ')' : '') : ''}`,
    size: 'wide',
    body: `<div class="notice"><div><b>${done ? 'Vse točke so izpolnjene ali obrazložene.' : 'Manjkajoče točke so označene — brez njih izvoz razrezne liste ni mogoč.'}</b>
        Točke, ki jih ne morete izpolniti, označite z <b>razlogom</b> (izjema ostane zapisana v dejavnosti).</div></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th></th><th>Točka</th><th>Stanje / izjema</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="hint">Potrditev velja za to izdajo (R${Number(row.rev) || 1}). Sprememba mere, sistema ali nove revizije jo razveljavi.</p>`,
    footer: `<button class="btn btn-ghost" data-close>Zapri</button>
      ${saved ? '<button class="btn btn-ghost" id="ws-ready-clear">Prekliči potrditev</button>' : ''}
      <button class="btn btn-primary" id="ws-ready-save">${icon('check', 15)} Potrdi pripravljenost</button>`,
  });
  m.querySelector('#ws-ready-save').addEventListener('click', async () => {
    const skips = {};
    m.querySelectorAll('[data-rk-input]').forEach((i) => {
      const v = i.value.trim();
      if (v) skips[i.dataset.rkInput] = v;
    });
    const missing = checks.filter((c) => !c.ok && !skips[c.key]);
    if (missing.length) {
      toast('Dopolnite ali obrazložite: ' + missing.map((c) => c.label).join(', '), 'err');
      return;
    }
    try {
      // v3.40: ob potrditvi se shrani posnetek izračuna — izvoz za delavnico bere tega
      const res = await api(`/drawings/${row.id}/ready`, {
        method: 'POST',
        body: { skips, snapshot: { rev: Number(row.rev) || 1, model } },
      });
      const target = (S.data.drawings || []).find((x) => Number(x.id) === Number(row.id));
      if (target) {
        target.ready = JSON.stringify(res.ready);
        target.snapshot = res.snapshot
          ? JSON.stringify({ at: res.snapshot.at, by: res.snapshot.by, rev: res.snapshot.rev, model })
          : '';
      }
      closeModal();
      toast('Načrt je označen kot pripravljen za izdelavo.', 'ok');
      if (typeof renderWorkshop === 'function' && currentRoute() === 'workshop') await renderWorkshop();
      if (onDone) onDone();
    } catch (e) { toast(e.message, 'err'); }
  });
  const clearBtn = m.querySelector('#ws-ready-clear');
  if (clearBtn) clearBtn.addEventListener('click', async () => {
    try {
      await api(`/drawings/${row.id}/ready`, { method: 'DELETE' });
      const target = (S.data.drawings || []).find((x) => Number(x.id) === Number(row.id));
      if (target) { target.ready = ''; target.snapshot = ''; }
      closeModal();
      toast('Potrditev je preklicana.');
      if (typeof renderWorkshop === 'function' && currentRoute() === 'workshop') await renderWorkshop();
    } catch (e) { toast(e.message, 'err'); }
  });
}

// ── v3.40: žig stanja na papirju + posnetek ob izdaji ───────────────────────
// Pravilo: kdor dobi list v roke, mora na njem videti, ali sme rezati. Zato stanje
// (osnutek / potrjeno z izjemami / potrjeno) ni le v aplikaciji, ampak na vsakem
// natisnjenem listu, na nalepkah in na risbi. Izvoz za delavnico bere POSNETEK
// izračuna iz trenutka potrditve, ne živih podatkov.

// posnetek modela, shranjen ob potrditvi; velja le za isto revizijo
function wsSnapshot(row) {
  try {
    const s = JSON.parse((row && row.snapshot) || 'null');
    if (!s || !s.model || !s.model.bars) return null;
    if (Number(s.rev) !== (Number(row.rev) || 1)) return null;
    return s;
  } catch (e) { return null; }
}

// kateri model gre v izvoz: posnetek, če obstaja, sicer živ izračun
function wsExportModel(row, live) {
  const snap = wsSnapshot(row);
  return { model: snap ? snap.model : live, snap, source: snap ? 'snapshot' : 'live' };
}

// razlika med izdanim posnetkom in trenutnim izračunom (cene, količine)
function wsModelDrift(snapModel, live) {
  if (!snapModel || !live) return [];
  const rows = [
    ['Palic', Math.round(Number(snapModel.barsCount) || 0), Math.round(Number(live.barsCount) || 0)],
    ['Kosov', Math.round(Number(snapModel.piecesCount) || 0), Math.round(Number(live.piecesCount) || 0)],
    ['Masa (kg)', Math.round(Number(snapModel.kg) || 0), Math.round(Number(live.kg) || 0)],
    ['Material (€)', Math.round(Number(snapModel.parts) || 0), Math.round(Number(live.parts) || 0)],
    ['Skupaj (€)', Math.round(Number(snapModel.total) || 0), Math.round(Number(live.total) || 0)],
  ];
  return rows.filter((r) => r[1] !== r[2]).map((r) => ({ label: r[0], was: r[1], now: r[2] }));
}

// opis stanja za tisk: { kind, title, lines[], cls }
function wsPaperState(row, model) {
  const checks = wsReadyChecks(row, model || { bars: {} });
  const saved = wsReadySaved(row);
  const snap = wsSnapshot(row);
  const missing = checks.filter((c) => !c.ok && !c.skipped);
  const skips = (saved && saved.skips) || {};
  const skipKeys = Object.keys(skips);
  const rev = Number(row.rev) || 1;
  const when = saved && saved.at ? String(saved.at).slice(0, 16).replace('T', ' ') : '';
  const who = (saved && saved.by) || '';
  // potrjeno je le tisto, kar je pisarna res potrdila — izpolnjene točke same po sebi
  // še niso potrditev (drugače bi vsak načrt z lepimi podatki izgledal potrjen)
  if (!saved || !wsReadyOk(checks)) {
    return {
      kind: 'draft', cls: 'draft',
      title: 'OSNUTEK — NI POTRJENO ZA IZDELAVO',
      lines: [
        missing.length
          ? `R${rev} · manjka ${missing.length} ${missing.length === 1 ? 'točka' : missing.length === 2 ? 'točki' : 'točk'}: ` +
            missing.map((c) => c.label).join(', ')
          : `R${rev} · vse točke so izpolnjene, a načrt še ni potrjen`,
        'List je za pripravo. Za razrez ga mora pisarna potrditi (Delavnica → Pripravljeno za izdelavo).',
      ],
    };
  }
  if (skipKeys.length) {
    return {
      kind: 'skip', cls: 'skip',
      title: `POTRJENO Z IZJEMAMI · R${rev}`,
      lines: [
        `${when}${who ? ' · ' + who : ''}${snap ? ' · podatki iz posnetka ob potrditvi' : ''}`,
        'Izjeme: ' + skipKeys.map((k) => `${k} (${skips[k]})`).join(' · '),
      ],
    };
  }
  return {
    kind: 'ok', cls: 'ok',
    title: `POTRJENO ZA IZDELAVO · R${rev}`,
    lines: [
      `${when}${who ? ' · ' + who : ''}${snap ? ' · podatki iz posnetka ob potrditvi' : ''}`,
      'Mere, pravila programa, kosi, naročilo, izmera in izdaja so preverjeni.',
    ],
  };
}

// majhen žig za nalepke in kompaktne izvoze (ena vrstica)
function wsPaperShort(row, model) {
  const st = wsPaperState(row, model);
  return st.kind === 'draft' ? `R${Number(row.rev) || 1} · OSNUTEK — NE REZATI`
    : st.kind === 'skip' ? `R${Number(row.rev) || 1} · POTRJENO Z IZJEMAMI`
      : `R${Number(row.rev) || 1} · POTRJENO ZA IZDELAVO`;
}

// HTML trak za natisljive liste
function wsStampHtml(row, model) {
  const st = wsPaperState(row, model);
  return `<div class="stamp stamp-${st.cls}"><b>${esc(st.title)}</b>` +
    st.lines.map((l) => `<span>${esc(l)}</span>`).join('') + '</div>';
}

// ── predogled risbe + tiskanje + izvozi ─────────────────────────────────────
async function openWorkshopSheet(row) {
  const model = wsCompute(row);
  // v3.14: javna povezava za QR na papirju (trenutna revizija na telefonu)
  let link = '';
  try { const sh = await api(`/drawings/${row.id}/share`, { method: 'POST', body: {} }); link = sh.url; } catch (e) { link = ''; }
  const svg = buildWorkshopSvg(row, model, { link });
  const rev = Number(row.rev) || 1;
  const log = (Array.isArray(row.rev_log) ? row.rev_log.slice() : []).reverse();
  const hist = log.length ? log : [{ rev: 1, at: row.created_at || '', note: 'prva izdaja' }];
  const histHtml = `<div class="ws-hist">
    <div class="ws-hist-title">Revizije načrta — pred izdelavo preverite zadnjo izdano</div>
    ${hist.map((r) => {
      const cur = Number(r.rev) === rev;
      const ch = Array.isArray(r.changes) && r.changes.length ? r.changes.join(' · ') : (r.note || '');
      return `<div class="ws-hist-row ${cur ? 'is-cur' : 'is-old'}">
        <span class="ws-hist-r">R${Number(r.rev) || 1}</span>
        <span class="ws-hist-date">${esc(r.at || '')}</span>
        <span class="ws-hist-note">${esc(ch)}</span>
        <span class="badge ${cur ? 'b-green' : 'b-gray'}">${cur ? 'trenutna' : 'prejšnja'}</span></div>`;
    }).join('')}
  </div>`;
  const m = openModal({
    title: `Delavniška risba · ${row.title}`,
    subtitle: `${wsSys(row.system).label} · R${rev} · ${model.piecesCount} kosov · ${Math.round(model.kg)} kg${wsLocked(row) ? ' · zaklenjeno' : ''}`,
    body: `<div class="notice"><div><b>Pred razrezom preverite mere in zadnjo izdano revizijo.</b> Status ali kontrolna mera ne pomeni ločene potrditve monterja in pisarne. ${wsAccuracyBadge(row)}
        <div style="margin-top:6px">${wsReadyBadge(row, model)}</div></div></div><div class="ws-sheet">${svg}</div>${histHtml}`,
    size: 'wide',
    footer: `<button class="btn btn-ghost" data-close>Zapri</button>
             <button class="btn btn-ghost" id="ws-ready">${icon('check', 15)} Pripravljeno za izdelavo</button>
             <button class="btn btn-ghost" id="ws-off">${icon('box', 15)} Odrezki</button>
             <button class="btn btn-ghost" id="ws-cut">${icon('file', 15)} Lista razreza + nalepke</button>
             <button class="btn btn-ghost" id="ws-xlsx">${icon('file', 15)} Excel s formulami</button>
             <button class="btn btn-ghost" id="ws-csv">${icon('file', 15)} Razrez (CSV)</button>
             <button class="btn btn-ghost" id="ws-dl">${icon('file', 15)} Prenesi SVG</button>
             <button class="btn btn-ghost" id="ws-quote">${icon('file', 15)} V ponudbo</button>
             <button class="btn btn-ghost" id="ws-pack">${icon('file', 15)} Tehnični paket</button>
             <button class="btn btn-primary" id="ws-print">${icon('file', 15)} Natisni / PDF</button>`,
  });
  const packBtn = m.querySelector('#ws-pack');
  if (packBtn) packBtn.addEventListener('click', () => openTechPack(row.project_id || null, { drawing: row }));
  m.querySelector('#ws-print').addEventListener('click', () => wsPrintSvg(svg, `Delavniška risba ${row.title}`));
  m.querySelector('#ws-dl').addEventListener('click', () => {
    try {
      const blob = new Blob([svg], { type: 'image/svg+xml' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = ('delavniska-' + row.title).replace(/[^\w\-čšžČŠŽ ]+/g, '').trim().replace(/\s+/g, '-') + '.svg';
      document.body.appendChild(a); a.click(); a.remove();
      toast('Risba je prenesena.');
    } catch (e) {
      toast('Prenos ni mogoč v tem predogledu — uporabite Natisni.', 'err');
    }
  });
  // v3.40: izvoz bere posnetek ob potrditvi (če obstaja), sicer živ izračun
  const exportSrc = wsExportModel(row, model);
  const drift = exportSrc.snap ? wsModelDrift(exportSrc.snap.model, model) : [];
  const exportMeta = { snap: exportSrc.snap, drift, row };
  if (drift.length) {
    const box = m.querySelector('.notice div');
    if (box) {
      box.insertAdjacentHTML('beforeend',
        `<div class="sub" style="margin-top:6px;color:#b45309"><b>Podatki so se od izdaje spremenili:</b> ` +
        drift.map((d) => `${esc(d.label)} ${d.was} → ${d.now}`).join(' · ') +
        `. Izvoz uporabi izdano stanje (R${Number(row.rev) || 1}); za novo stanje izdajte novo revizijo.</div>`);
    }
  }

  // v3.39: izvozi za delavnico so mogoči šele po kontrolnem seznamu
  const gate = (label, fn) => {
    const checks = wsReadyChecks(row, model);
    if (!wsReadyOk(checks)) {
      toast(`${label} je zaklenjena — najprej potrdite kontrolni seznam.`, 'warn');
      openWsReady(row, model, () => { closeModal(); openWorkshopSheet(row); });
      return;
    }
    fn();
  };
  m.querySelector('#ws-ready').addEventListener('click', () => openWsReady(row, model, () => { closeModal(); openWorkshopSheet(row); }));
  m.querySelector('#ws-cut').addEventListener('click', () => gate('Lista razreza', () => wsPrintHtml(wsCutSheetHtml(row, exportSrc.model, exportMeta), `Lista razreza ${row.title}`)));
  m.querySelector('#ws-off').addEventListener('click', () => wsOpenOffcuts(wsCompute(row), row));
  const xlsxBtn = m.querySelector('#ws-xlsx');
  if (xlsxBtn) xlsxBtn.addEventListener('click', () => gate('Excel s formulami', () => wsDownloadXlsx(row, exportSrc.model, exportMeta)));
  m.querySelector('#ws-csv').addEventListener('click', () => gate('Razrez (CSV)', () => wsDownloadCsv(row, exportSrc.model, exportMeta)));
  m.querySelector('#ws-quote').addEventListener('click', () => wsToQuote(row, model));
}

// ── v3.16: lista razreza po palicah + nalepke kosov (A4) ────────────────────
// v3.67: nagib za izvoze (tisk, CSV, XLSX) — en vir, iste številke kot na
// meritvenem listu, v izračunu in v 3D (nobena datoteka ne sme imeti svojega padea)
function wsSlopeLines(model) {
  const s = model && model.slope;
  if (!s || !(Number(s.pct) > 0)) return [];
  const n2 = (v) => String(Math.round(Number(v) * 100) / 100).replace('.', ',');
  return [
    `Nagib ${n2(s.pct)} % · padec ${n2(s.dropCm)} cm na ${s.depthCm} cm globine (kot ${n2(s.angleDeg)}°)`,
    `Ob steni ${n2(s.highCm)} cm, na prostem robu ${n2(s.lowCm)} cm — obešala nastavi po padcu.`,
  ].concat(s.warn ? [s.warn] : []);
}

function wsCutSheetHtml(row, model, opt = {}) {
  const esc2 = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',');
  const rev = Number(row.rev) || 1;
  const sys = wsSys(row.system);
  const keys = Object.keys(model.bars).filter((k) => !model.bars[k].minor);
  const minor = Object.keys(model.bars).filter((k) => model.bars[k].minor);
  const dt = new Date();
  const date = `${dt.getDate()}. ${dt.getMonth() + 1}. ${dt.getFullYear()}`;

  let barsHtml = '';
  keys.forEach((k) => {
    const b = model.bars[k];
    barsHtml += `<tr class="grp"><td colspan="5">${esc2(b.profile.code)} · ${esc2(b.profile.name)} · zaloga ${b.stock} mm · ${b.barsCount} palic</td></tr>`;
    b.bars.forEach((bar) => {
      const cutSum = bar.cutMm;
      const util = (cutSum / b.stock) * 100;
      const cuts = bar.cuts.map((c) => `<span class="cut">${esc2(c.code)}<b>${c.len}</b></span>`).join('');
      barsHtml += `<tr>
        <td class="c">${bar.no}</td>
        <td class="cuts">${cuts}</td>
        <td class="r">${cutSum} mm</td>
        <td class="r">${f1(util)} %</td>
        <td class="r ${bar.isRemnant ? 'rem' : ''}">${bar.leftMm} mm${bar.isRemnant ? ' → odrezek' : ''}</td>
      </tr>`;
    });
  });

  const san = (model.sanity || []).map((w) => `<li class="${w.level}">${esc2(w.text)}${w.hint ? ` <i>${esc2(w.hint)}</i>` : ''}</li>`).join('');

  // nalepke: vsak kos dobi svojo nalepko (3 stolpci × 9 vrst na stran)
  const labels = [];
  keys.forEach((k) => {
    const b = model.bars[k];
    b.pieces.forEach((p) => p.codes.forEach((code) => labels.push({ code, len: p.len, prof: b.profile.code })));
  });
  const labelHtml = labels.map((l) => `<div class="lbl">
      <div class="lbl-code">${esc2(l.code)}</div>
      <div class="lbl-len">${l.len} mm</div>
      <div class="lbl-meta">${esc2(l.prof)} · ${esc2(row.title)} · ${esc2(wsPaperShort(row, model))}</div>
    </div>`).join('');

  return `<!doctype html><html lang="sl"><head><meta charset="utf-8"><title>Lista razreza — ${esc2(row.title)}</title>
<style>
  @page { size: A4 portrait; margin: 10mm }
  * { box-sizing: border-box }
  body { margin: 0; font-family: Inter, system-ui, sans-serif; color: #1c1917; font-size: 10px }
  h1 { font-size: 16px; margin: 0 0 2px }
  .sub { color: #57534e; font-size: 10.5px; margin-bottom: 8px }
  .sum { display: flex; gap: 6px; flex-wrap: wrap; margin: 8px 0 10px }
  .kpi { border: 1px solid #d6d2cc; border-radius: 4px; padding: 4px 7px; min-width: 92px }
  .kpi span { display: block; color: #78716c; font-size: 8px; text-transform: uppercase; letter-spacing: .04em }
  .kpi b { font-size: 12px }
  .kpi.over b { color: #b91c1c }
  .kpi.ok b { color: #15803d }
  table { width: 100%; border-collapse: collapse }
  th { text-align: left; font-size: 8px; text-transform: uppercase; letter-spacing: .05em; color: #78716c; border-bottom: 1px solid #1c1917; padding: 3px 4px }
  td { padding: 3px 4px; border-bottom: 1px solid #e7e5e4; vertical-align: top }
  tr.grp td { background: #f5f5f4; font-weight: 650; font-size: 9.5px; padding: 4px }
  td.c { width: 26px; text-align: center; color: #57534e }
  td.r { text-align: right; white-space: nowrap }
  td.rem { color: #b45309; font-weight: 600 }
  .cut { display: inline-block; border: 1px solid #d6d2cc; border-radius: 3px; padding: 1px 4px; margin: 0 3px 3px 0; background: #fafaf9 }
  .cut b { margin-left: 4px }
  .slope { margin: 8px 0 0; padding: 6px 9px; border: 1px solid #e7c79a; background: #fdf6ec; font-size: 9px; color: #92400e }
  .slope b { display: block; font-size: 10px; margin-bottom: 2px; color: #b45309 }
  .slope .warn { color: #b91c1c; font-weight: 600 }
  ul.san { margin: 8px 0 0; padding-left: 16px; font-size: 9px }
  ul.san li { margin-bottom: 3px }
  ul.san li.bad { color: #b91c1c }
  ul.san li.warn { color: #92400e }
  ul.san i { color: #57534e }
  .minor { margin-top: 8px; font-size: 9px; color: #57534e }
  table.fix { margin-top: 10px }
  table.fix td { font-size: 9px }
  table.fix tr.drill td { color: #57534e; font-style: italic }
  table.stock tr.cur td { background: #f5f5f4 }
  table.stock tr.best td { background: #f0fdf4; font-weight: 600 }
  .lbl-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; page-break-before: always }
  .lbl { border: 1px dashed #a8a29a; border-radius: 3px; padding: 3mm; height: 24mm; overflow: hidden }
  .lbl-code { font-size: 18px; font-weight: 700; letter-spacing: .02em }
  .lbl-len { font-size: 15px; font-weight: 600 }
  .lbl-meta { font-size: 7.5px; color: #57534e; margin-top: 1mm }
  .hint { margin-top: 10px; font-size: 8px; color: #78716c }
  .stamp { border: 1.5px solid; border-radius: 4px; padding: 5px 8px; margin: 0 0 8px }
  .stamp b { display: block; font-size: 11.5px; letter-spacing: .02em }
  .stamp span { display: block; font-size: 8.6px; margin-top: 1px }
  .stamp-ok { border-color: #15803d; background: #f0fdf4; color: #14532d }
  .stamp-skip { border-color: #b45309; background: #fffbeb; color: #78350f }
  .stamp-draft { border-color: #b91c1c; background: #fef2f2; color: #7f1d1d }
  .drift { border-left: 3px solid #b45309; background: #fffbeb; padding: 4px 8px; margin: 0 0 8px; font-size: 8.6px; color: #78350f }
</style></head><body>
${wsStampHtml(row, model)}
${(() => {
  const dr = (opt && opt.drift) || [];
  if (!dr.length) return '';
  return `<div class="drift"><b>Podatki so se od izdaje spremenili</b> — ` +
    dr.map((d) => `${esc2(d.label)}: izdano ${d.was} → zdaj ${d.now}`).join(' · ') +
    `. Ta lista je iz izdanega stanja (R${rev}); za novo stanje izdajte novo revizijo in natisnite znova.</div>`;
})()}
<h1>Lista razreza · ${esc2(row.title)}</h1>
<div class="sub">${esc2(sys.label)} · R${rev} · ${esc2(row.project_title || 'brez naročila')} · ${date} · debelina lista ${f1(WS_KERF)} mm</div>
<div class="sub"><b>Status: ${esc2((WS_STATUS[row.status] || {}).label || 'neznan')} · ${row.issued_at ? 'izdano ' + esc2(fmtDate(row.issued_at)) : 'datum izdaje ni zabeležen'}. Pred razrezom preveri mere in zadnjo izdano revizijo pri monterju in pisarni.</b></div>
<div class="sub">${(() => {
  const ms = (typeof S !== 'undefined' && S.data && S.data.measurements) ? S.data.measurements : [];
  const mm = ms.find((x) => Number(x.id) === Number(row.measurement_id));
  if (!mm) return row.measurement_id ? 'meritev: podatki povezane izmere niso na voljo — preveri pred razrezom' : 'meritev: načrt ni vezan na izmero — mere preveri pred razrezom';
  const pct = Number(mm.accuracy_pct) || 0;
  return pct > 0 && mm.checked_at
    ? `meritev: kontrolna mera ±${f1(pct)} % · preverjeno ${esc2(mm.checked_at)}`
    : 'meritev: brez kontrolne mere (odstopanje ni znano) — pred razrezom preveri glavne mere';
})()}</div>
${(() => { const x = wsMereText(row); return `<div class="sub" style="${x.bad.length ? 'color:#b45309;font-weight:600' : ''}"><b>Mere:</b> ${esc2(x.text)}${x.bad.length ? ` — <b>ni izmerjeno: ${esc2(x.bad.join(', '))}</b>` : ''}</div>`; })()}
<div class="sum">
  <div class="kpi"><span>Palic</span><b>${num(model.barsCount)}</b></div>
  <div class="kpi"><span>Kosov</span><b>${num(model.piecesCount)}</b></div>
  <div class="kpi ${model.wastePct > WS_WASTE_MAX ? 'over' : 'ok'}"><span>Odpadek</span><b>${f1(model.wastePct)} %</b></div>
  <div class="kpi"><span>Vrednost odpadka</span><b>${money(model.wasteEur)}</b></div>
  <div class="kpi"><span>Rezi (kerf)</span><b>${num(model.kerfMm)} mm</b></div>
  <div class="kpi"><span>Odrezki (uporabno)</span><b>${num(model.remnantCount)} kosov · ${(model.remnantMm / 1000).toFixed(1).replace('.', ',')} m</b></div>
  <div class="kpi"><span>Nerabni odpad</span><b>${num(model.scrapMm)} mm · ${(model.scrapPct || 0).toFixed(1).replace('.', ',')} %</b></div>
  ${(() => {
    try {
      const imp = wsOffcutImpact({ ...row }, model);
      if (!imp || !(imp.savedBars > 0)) return '';
      return `<div class="kpi ok"><span>S police prihranjeno</span><b>${num(imp.savedBars)} palic (${num(imp.bareBars)} → ${num(imp.bars)})</b></div>`;
    } catch (e) { return ''; }
  })()}
</div>
${(() => {
  const sl = wsSlopeLines(model);
  if (!sl.length) return '';
  return `<div class="slope"><b>Nagib in padec</b>` +
    sl.map((x, i) => `<div class="${i === sl.length - 1 && model.slope.warn ? 'warn' : ''}">${esc2(x)}</div>`).join('') +
    `</div>`;
})()}
<table>
  <thead><tr><th>#</th><th>Rezi po vrsti (koda + mm)</th><th>Izraba</th><th>%</th><th>Ostanek</th></tr></thead>
  <tbody>${barsHtml || '<tr><td colspan="5">Ni palic.</td></tr>'}</tbody>
</table>
${minor.length ? `<table class="fix"><thead><tr><th>Pritrdilo</th><th>Koda</th><th>Na risbi</th><th class="r">Količina</th><th>Kje</th><th>Sveder</th></tr></thead><tbody>
${minor.map((k) => {
  const b = model.bars[k];
  const fi = wsFixInfo(k);
  const vc = wsCodeFor(k);
  return `<tr><td>${esc2(b.profile.name)}</td><td class="c">${esc2(b.profile.code)}</td><td class="c">${vc ? `<b style="color:#b45309">${vc}</b>` : '—'}</td><td class="r">${num(b.totalPieces)} kos</td><td>${esc2(fi.where)}</td><td>${esc2(fi.drill)}</td></tr>`;
}).join('')}
${(model.drills || []).map((d) => `<tr class="drill"><td>${esc2(d.name)}</td><td class="c">${esc2(WS_P[d.key].code)}</td><td class="c">—</td><td class="r">${num(d.qty)} kos</td><td>do ${WS_FIX.holesPerDrill} vrtin na sveder (${num(d.holes)} vrtin)</td><td>—</td></tr>`).join('')}
</tbody></table>` : ''}
${san ? `<ul class="san">${san}</ul>` : ''}
${(() => {
  let cmp = [];
  try { cmp = wsStockCompare({ ...row }, model); } catch (e) { cmp = []; }
  if (cmp.length < 2) return '';
  return `<table class="fix stock"><thead><tr><th>Zaloga</th><th class="r">Palic</th><th class="r">Odpadek</th><th class="r">Vrednost odpadka</th><th class="r">Nabava palic</th><th></th></tr></thead><tbody>
  ${cmp.map((c) => `<tr class="${c.current ? 'cur' : ''} ${c.best ? 'best' : ''}">
    <td>${c.stock} mm</td><td class="r">${num(c.bars)}</td><td class="r">${f1(c.wastePct)} %</td>
    <td class="r">${money(c.wasteEur)}</td><td class="r">${money(c.barCost || 0)}</td>
    <td>${c.best ? '<b>najbolje</b>' : c.current ? 'zdaj' : ''}</td></tr>`).join('')}
  </tbody></table><div class="hint" style="margin-top:2px">Primerjava dolžin zaloge za glavni profil — palice štejejo tudi reze (kerf ${String(WS_KERF).replace('.', ',')} mm).</div>`;
})()}
<div class="hint">Rezi se izvajajo po vrsti od leve proti desni; ostanek pod ${WS_REMNANT} mm gre v odpad, večji se shrani kot odrezek in se porabi naprej. Vsaka koda (K-xx) ima svojo nalepko na naslednji strani — nalepko prilepite na kos takoj po rezu.</div>
<div class="lbl-grid">${labelHtml || ''}</div>
</body></html>`;
}

function wsPrintHtml(html, title) {
  const w = window.open('', '_blank');
  if (!w) return toast('Brskalnik je preprečil odpiranje okna — dovolite pojavna okna.', 'err');
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.document.title = title || 'Roksal';
  w.focus();
  setTimeout(() => { try { w.print(); } catch (e) {} }, 400);
}

function wsPrintSvg(svg, title) {
  const w = window.open('', '_blank');
  if (!w) return toast('Brskalnik je preprečil odpiranje okna — uporabite Prenesi SVG.', 'err');
  const doc = w.document;
  doc.title = title || 'Roksal';
  doc.documentElement.lang = 'sl';
  const st = doc.createElement('style');
  st.textContent = '@page{size:A4 landscape;margin:6mm}body{margin:0;font-family:Inter,system-ui,sans-serif}svg{width:100%;height:auto}';
  doc.head.appendChild(st);
  const holder = doc.createElement('div');
  holder.innerHTML = svg;
  doc.body.appendChild(holder);
  w.focus();
  setTimeout(() => { try { w.print(); } catch (e) {} }, 350);
}

function wsDownloadCsv(row, model, opt = {}) {
  const lines = [['Koda', 'Profil', 'Dolzina (mm)', 'Kos', 'Kode kosov', 'Palice', 'Odpad (%)', 'Masa (kg)']];
  // v3.40: stanje + vir podatkov v glavi datoteke
  const metaRows = [['Stanje', wsPaperShort(row, model), 'Revizija', 'R' + (Number(row.rev) || 1),
    'Vir', (opt && opt.snap) ? 'posnetek ob potrditvi' : 'zivi izracun']];
  ((opt && opt.drift) || []).forEach((d) => metaRows.push(['Sprememba od izdaje', d.label, 'izdano', d.was, 'zdaj', d.now]));
  // v3.67: nagib gre tudi v CSV — monter po njem nastavi višino obešal
  const sl = wsSlopeLines(model);
  if (sl.length) {
    metaRows.push(['Nagib (%)', String(model.slope.pct).replace('.', ','), 'padec (cm)', String(model.slope.dropCm).replace('.', ','),
      'globina (cm)', model.slope.depthCm, 'kot (°)', String(model.slope.angleDeg).replace('.', ',')]);
    metaRows.push(['Višina', 'ob steni', String(model.slope.highCm).replace('.', ','), 'na robu', String(model.slope.lowCm).replace('.', ',')]);
    if (model.slope.warn) metaRows.push(['Opozorilo', model.slope.warn]);
  }
  Object.keys(model.bars).forEach((k) => {
    const b = model.bars[k];
    if (b.minor) {
      lines.push([b.profile.code, b.profile.name, '', b.totalPieces, '', '', '', '']);
      return;
    }
    b.pieces.forEach((p, i) => {
      lines.push([b.profile.code, b.profile.name, p.len, p.qty, (p.codes || []).join(' '), i === 0 ? b.barsCount : '', i === 0 ? Math.round(b.wastePct) : '', i === 0 ? b.kg.toFixed(1) : '']);
    });
  });
  lines.push([]);
  lines.push(['Skupaj kosov', model.piecesCount, 'palic', model.barsCount, 'odpad %', model.wastePct.toFixed(1), 'masa kg', Math.round(model.kg)]);
  lines.push(['Kerf (mm/rez)', (typeof WS_KERF !== 'undefined' ? WS_KERF : ''), 'kerf skupaj mm', Math.round(model.kerfMm || 0), 'odrezki kos', model.remnantCount || 0, 'odrezki mm', Math.round(model.remnantMm || 0), 'odpad EUR', Math.round(model.wasteEur || 0)]);
  (model.sanity || []).forEach((w) => lines.push(['Opozorilo', w.text, '', '', '', '', '', '']));
  lines.push(['Ocena materiala', model.material, 'montaza', model.montaza.sum, 'skupaj', model.total]);
  const all = metaRows.concat([[]], lines);
  const csv = all.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
  try {
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = ('razrez-' + row.title).replace(/[^\w\-čšžČŠŽ ]+/g, '').trim().replace(/\s+/g, '-') + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    toast('Razrezna lista je prenesena (CSV za Excel).');
  } catch (e) {
    toast('Prenos ni mogoč v tem predogledu.', 'err');
  }
}

async function wsToQuote(row, model) {
  try {
    if (!S.data.quotes) { try { await loadResource('quotes', true); } catch (e) {} }
    const proj = (S.data.projects || []).find((p) => p.id === Number(row.project_id));
    const created = await api('/quotes', {
      method: 'POST',
      body: {
        number: nextNumber('quotes', 'PON'),
        project_id: row.project_id || null,
        client_id: proj?.client_id || null,
        status: 'osnutek',
        notes: `Količine iz delavniške risbe »${row.title}« (R${Number(row.rev) || 1}). Razrezna lista priložena.`,
        items: model.bom.map((r) => ({ desc: r.desc, qty: r.qty, unit: r.unit, price: r.price })),
      },
    });
    S.data.quotes = null;
    toast(`Ponudba ${created.number} je ustvarjena iz načrta.`);
    closeModal();
    location.hash = '#/quotes';
  } catch (e) {
    toast(e.message, 'err');
  }
}
