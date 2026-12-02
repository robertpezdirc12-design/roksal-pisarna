// ── Roksal · 3D scena iz modela (F2) ──────────────────────────────────────
// Scena se NE računa po svojih formulah. Vzame isti generator, po katerem se
// riše 2D (`wsFenceModel`/`wsDeckModel` prek `modelFor`), in iz njegovih vrst,
// stebrov, nosilcev ter kosov razreza sestavi škatle v metrih. Zato velja:
//   · število stebrov v 3D = število stebrov na risbi,
//   · število kosov deske v 3D = število kosov v razrezu (isti `bars`),
//   · fasada nima stebrov, ker jih nima tudi risba.
// Prva različica je klicala `quote3d.build` — in ta za fasado izmisli 25
// stebrov, ker pozna le ograjo in teraso. To je natanko napaka, ki se ji F0
// izogiba, zato scena zdaj bere generator risbe, ne svojega.
const { modelFor } = require('./workshop-node');
const { value } = require('./workshop-node');

const r1 = (v) => Math.round(Number(v || 0) * 1000) / 1000;   // m, na mm natančno

// debeline, ki jih ime profila pove (D150 = deska 150×25, Z45 = letev 45×55)
function thicknessOf(profileKey, fallback) {
  const name = String((value('WS_P') || {})[profileKey] && value('WS_P')[profileKey].name || '');
  const m = name.match(/[×x](\d{1,3})\b/);
  if (m) return Number(m[1]);
  return fallback;
}
function widthOf(profileKey, fallback) {
  const w = (value('WS_W') || {})[profileKey];
  return w ? Number(w) : fallback;
}

// kosi razreza po profilu: natanko tisto, kar gre na žago
function piecesOf(bars, key) {
  const grp = (bars || {})[key];
  const list = grp && Array.isArray(grp.bars) ? grp.bars : [];
  const out = [];
  list.forEach((bar) => (bar.cuts || []).forEach((cut) => out.push(Number(cut.len) || 0)));
  return out;
}

function boxesForFence(fm) {
  const boxes = [];
  const counts = { posts: 0, rails: 0, boards: 0, joists: 0, hangers: 0 };
  const H = Number(fm.Hmm) || 0;
  const post = Number(fm.post) || 68;
  const topRail = Number(fm.topRail) || 60;
  const botRail = Number(fm.botRail) || 40;
  const railW = widthOf('letva60', 45);
  const railT = thicknessOf('letva60', 55);
  const boardW = Number(fm.bw) || 150;
  const boardT = thicknessOf('deska140', 25);

  // nizi: vsak odsek risbe se postavi v vrsto (kota med nizi risba ne hrani)
  const segs = Array.isArray(fm.segs) && fm.segs.length
    ? fm.segs.map((s, i) => ({ label: s.label || 'ABCDEFGHIJKL'[i], L: Number(s.L) * 10, posts: Number(s.posts) || 0,
        // dolžina niza je v cm, razmik in čisto polje pa že v mm (tako jih piše
        // generator) — prva različica je razmik še enkrat pomnožila z 10
        step: Number(s.step) || 0, clearPanel: Number(s.clearPanel) || 0 }))
    : [{ label: 'A', L: Number(fm.Wmm) || 0, posts: Math.max(0, (Number(fm.posts) || 1) - 1),
        step: Number(fm.step) || 0, clearPanel: Number(fm.clearPanel) || 0 }];
  const extra = Math.max(0, (Number(fm.posts) || 0) - segs.reduce((a, s) => a + s.posts, 0));

  const boardPieces = piecesOf(fm.bars, 'deska140');
  const railPieces = piecesOf(fm.bars, 'letva60');
  let bp = 0; let rp = 0;
  let x0 = 0;

  segs.forEach((s, si) => {
    const L = s.L;
    // stebri: po razmiku + zaključni (pri več nizih gre zadnji v zadnji niz)
    const nPost = s.posts + (si === segs.length - 1 ? extra : 0) + 0;
    const span = nPost > 1 ? L / (nPost - 1) : L;
    for (let i = 0; i < nPost; i++) {
      const cx = x0 + (nPost > 1 ? i * span : L / 2);
      // cx je v mm — v metre gre šele tu (prva različica je steber pustila v mm
      // in scena je merila 18 km; ujel jo je preizkus razpona)
      boxes.push({ x: (cx - post / 2) / 1000, y: -post / 2000, z: 0, w: post / 1000, d: post / 1000, h: H / 1000, mat: 'alu' });
      boxes.push({ x: (cx - post / 2) / 1000 - 0.01, y: -post / 2000 - 0.01, z: H / 1000, w: (post + 20) / 1000, d: (post + 20) / 1000, h: 0.02, mat: 'dark' });
      counts.posts++;
    }
    // letve: zgoraj in spodaj. Kjer risba pozna mesta spajanja (`railSplices`),
    // jih uporabimo; sicer (več nizov) kose razdelimo enakomerno med letve — v
    // obeh primerih je kosov v 3D natanko toliko, kot jih je na žagi.
    const splices = Array.isArray(fm.railSplices) ? fm.railSplices.map(Number).filter((v) => v > 0) : [];
    const railsHere = 2;
    const perRail = railPieces.length ? Math.max(1, Math.round(railPieces.length / (railsHere * segs.length))) : 0;
    [H - topRail, 0].forEach((z) => {
      const h = z === 0 ? botRail : topRail;
      const bounds = splices.length
        ? [0].concat(splices.filter((v) => v < L)).concat([L])
        : (() => { const b = [0]; for (let i = 1; i < perRail; i++) b.push(Math.round((L * i) / perRail)); b.push(L); return b; })();
      for (let i = 0; i < bounds.length - 1; i++) {
        const w = bounds[i + 1] - bounds[i];
        if (w <= 0) continue;
        if (railPieces.length) rp++;
        const x = x0 + bounds[i];
        boxes.push({ x: x / 1000, y: -railT / 2000, z: z / 1000, w: w / 1000, d: railT / 1000, h: h / 1000, mat: 'alu' });
        counts.rails++;
      }
      // pri več nizih se mesta spajanja ponovijo v vsakem nizu — zato jih
      // porabimo točno toliko, kolikor jih razrez za ta niz prinese
    });
    // deske: po vrstah od spodaj navzgor, med stebri (polja) — natanko tako,
    // kot jih riše 2D: 15 polj × 6 vrst = 90 kosov, ne »približno do konca«
    const rows = Array.isArray(fm.boards) ? fm.boards : [];
    const panels = s.posts || Math.max(1, Math.round(L / (s.step || L)));
    const panelW = s.clearPanel || Math.max(1, (s.step || L) - post);
    const stepMm = s.step || (L / panels);
    rows.forEach((row) => {
      const z = (Number(fm.botRail) || 0) + Number(row.y || 0);
      const h = Number(row.h || boardW);
      for (let i = 0; i < panels; i++) {
        let x = x0 + i * stepMm + post / 2;
        let left = panelW;
        let guard = 0;
        while (left > 1 && guard++ < 20) {
          const len = boardPieces.length ? boardPieces[bp++] || boardPieces[0] : panelW;
          const w = Math.min(len, left);
          boxes.push({ x: x / 1000, y: -boardT / 2000, z: z / 1000, w: w / 1000, d: boardT / 1000, h: h / 1000, mat: 'wood' });
          counts.boards++;
          x += w;
          left -= w;
        }
      }
    });
    x0 += L;
  });

  return { boxes, counts, multi: segs.length > 1 };
}

function boxesForDeck(fm) {
  const boxes = [];
  const counts = { posts: 0, rails: 0, boards: 0, joists: 0 };
  // fasada je panel v navpični ravnini (deske tečejo po višini), terasa in
  // napušč ležita — ista vrsta modela, druga lega
  // `fm.system` je opis sistema (wsSys), ne ime: fasada ima kind 'wall',
  // terasa in napušč 'deck' — zato se lega odloči po tem, ne po imenu
  const vertical = !!fm.system && fm.system.kind === 'wall';
  const W = Number(fm.Wmm) || 0;          // dolžina (x)
  const D = Number(fm.Dmm) || 0;          // globina (y)
  const boardW = Number(fm.bw) || 150;
  const boardT = thicknessOf('deska140', 25);
  const jT = widthOf('nosilec', 40);
  const jH = 100;                          // višina nosilca (P40) — spodaj pove opomba
  const rows = Array.isArray(fm.boards) ? fm.boards : [];
  const joists = Array.isArray(fm.joists) ? fm.joists : [];
  const boardPieces = piecesOf(fm.bars, 'deska140');
  let bp = 0;
  // v3.64: če ima načrt izmerjen oris (L/U), 3D ne riše več polnega pravokotnika —
  // nosilci in deske se narišejo samo tam, kjer v orisu res ležijo
  const jPlan = fm.joistPlan || null;
  const bPlan = fm.boardPlan || null;
  const hasOutline = !!(jPlan && jPlan.positions && jPlan.clipped);

  if (hasOutline) {
    jPlan.positions.forEach((pos) => {
      (pos.runs || []).forEach(([a, b]) => {
        const lenMm = Math.max(0, (b - a) * 10);
        if (lenMm < 1) return;
        if (vertical) {
          boxes.push({ x: (pos.at * 10) / 1000, y: -jH / 2000, z: (a * 10) / 1000, w: jT / 1000, d: jH / 1000, h: lenMm / 1000, mat: 'alu' });
        } else {
          boxes.push({ x: (pos.at * 10) / 1000, y: (a * 10) / 1000, z: -jH / 1000, w: jT / 1000, d: lenMm / 1000, h: jH / 1000, mat: 'alu' });
        }
        counts.joists++;
      });
    });
  } else {
    // nosilci: prečno na deske (kot na risbi), po celotni globini
    joists.forEach((j) => {
      if (vertical) {
        // navpična podkonstrukcija: nosilec gre po višini, za deske
        boxes.push({ x: (Number(j.x) || 0) / 1000, y: -jH / 2000, z: 0, w: jT / 1000, d: jH / 1000, h: D / 1000, mat: 'alu' });
      } else {
        boxes.push({ x: (Number(j.x) || 0) / 1000, y: 0, z: -jH / 1000, w: jT / 1000, d: D / 1000, h: jH / 1000, mat: 'alu' });
      }
      counts.joists++;
    });
  }

  // v3.69: OBEŠALA pri napušču — vidni kosi. Postavljena so po istem pravilu
  // kot jih šteje model (na ≤ 100 cm vsakega nosilca, vsaj 2), zato se število
  // v 3D ujema s kosovnico; sponke visijo pod nosilcem in so vidne od spodaj.
  const pad2 = (!vertical && fm.slope && Number(fm.slope.pct) > 0) ? Number(fm.slope.pct) : 0;
  const hangerSpots = [];
  if (!vertical && fm.hangers && Number(fm.hangers.qty) > 0) {
    const hookW = 0.03;
    const hooks = (xM, a, b) => {
      const lenCm = Math.max(0, b - a);
      if (lenCm < 1) return;
      const n = Math.max(2, Math.ceil(lenCm / 100) + 1);
      for (let i = 0; i < n; i++) {
        const yCm = a + (lenCm * i) / (n - 1);
        hangerSpots.push({ x: xM, y: yCm * 10 / 1000, z: -jH / 1000 - 0.03, hookW });
      }
    };
    if (hasOutline) {
      jPlan.positions.forEach((pos) => (pos.runs || []).forEach(([a, b]) => hooks((pos.at * 10) / 1000, a, b)));
    } else {
      joists.forEach((j) => hooks((Number(j.x) || 0) / 1000, 0, D / 10));
    }
    hangerSpots.forEach((h) => {
      // sponka ostane znotraj tlorisa (sicer bi razširila mere scene)
      const xm = Math.min(Math.max(h.x, h.hookW / 2), W / 1000 - h.hookW / 2);
      const ym = Math.min(Math.max(h.y, 0), D / 1000 - h.hookW);
      const z = h.z - (pad2 / 100) * (ym + h.hookW / 2);
      boxes.push({ x: xm - h.hookW / 2, y: ym, z, w: h.hookW, d: h.hookW, h: 0.03, mat: 'steel' });
    });
  }

  if (hasOutline && bPlan && Array.isArray(bPlan.rows)) {
    bPlan.rows.forEach((row) => {
      const y = Number(row.y || 0) / 100;   // cm → m (v3.64: prej /1000, vrste so se zlepile)
      const h = boardW;
      (row.runs || []).forEach(([a, b]) => {
        const lenMm = Math.max(0, (b - a) * 10);
        if (lenMm < 1) return;
        if (vertical) {
          boxes.push({ x: (a * 10) / 1000, y: -boardT / 2000, z: y, w: lenMm / 1000, d: boardT / 1000, h: h / 1000, mat: 'wood' });
        } else {
          boxes.push({ x: (a * 10) / 1000, y, z: 0, w: lenMm / 1000, d: h / 1000, h: boardT / 1000, mat: 'wood' });
        }
        counts.boards++;
      });
    });
  } else {
    // deske: vrste po globini, vsaka čez celotno dolžino (splits po kosih razreza)
    rows.forEach((row) => {
      const y = Number(row.y || 0);
      const h = Number(row.h || boardW);
      let x = 0;
      let guard = 0;
      while (x < W - 1 && guard++ < 400) {
        const len = boardPieces.length ? boardPieces[bp++] || boardPieces[0] : Math.min(W, 4000);
        const w = Math.min(len, W - x);
        if (vertical) {
          // deska stoji: dolžina po x, višina po z, debelina po y
          boxes.push({ x: x / 1000, y: -boardT / 2000, z: y / 1000, w: w / 1000, d: boardT / 1000, h: h / 1000, mat: 'wood' });
        } else {
          boxes.push({ x: x / 1000, y: y / 1000, z: 0, w: w / 1000, d: h / 1000, h: boardT / 1000, mat: 'wood' });
        }
        counts.boards++;
        x += w;
      }
    });
  }
  // v3.66: NAGIB — napušč pada stran od hiše. 3D kose po globini razdeli in jih
  // spusti za padec (striženje; kosi v 3D so poravnani s koordinatnimi osmi, zato
  // vrtenja ne moremo uporabiti). Terasa ima nagib 0 in ostane nespremenjena.
  const pad = (!vertical && fm.slope && Number(fm.slope.pct) > 0) ? Number(fm.slope.pct) : 0;
  if (pad > 0) {
    const tan = pad / 100;
    const sheared = [];
    boxes.forEach((b) => {
      const parts = Math.max(1, Math.ceil(b.d / 0.6));
      const step = b.d / parts;
      for (let i = 0; i < parts; i++) {
        const y = b.y + i * step;
        sheared.push(Object.assign({}, b, { y, d: step, z: b.z - tan * (y + step / 2) }));
      }
    });
    boxes.length = 0;
    sheared.forEach((b) => boxes.push(b));
    // v3.68: oznaki višin — pri steni in na prostem robu stoji pokončen
    // označevalnik v velikosti padea, da je razlika vidna tudi brez merjenja
    const dropM = (tan * (D || 0)) / 1000;        // padec v m (D je v mm)
    if (dropM > 0.005) {
      const mx = Math.max(0.02, ((W || 0) / 1000) * 0.02);
      const md = Math.min(0.06, (D || 0) / 1000);
      // ob steni: merilo od spodnje ploskve navzdol; na robu: enako merilo, a
      // za padec nižje — razlika med njima je natanko padec
      boxes.push({ x: 0, y: 0, z: -dropM, w: mx, d: md, h: dropM, mat: 'dark' });
      boxes.push({ x: 0, y: ((D || 0) / 1000) - md, z: -2 * dropM, w: mx, d: md, h: dropM, mat: 'dark' });
    }
  }

  counts.hangers = hangerSpots.length;
  return { boxes, counts, multi: false, outline: hasOutline,
    slope: { pct: pad, dropMm: Math.round((pad / 100) * (D || 0) * 10) / 10 } };
}

// `params` = shranjeni parametri modela (params_json); scena je zato iz iste
// revizije kot 2D risba, tudi če je bila risba medtem spremenjena
function sceneOf(params) {
  const p = Object.assign({}, params || {});
  if (Array.isArray(p.segments) && p.segments.length) p.segments = p.segments;
  const fm = modelFor(p);
  const built = fm && fm.kind === 'fence' ? boxesForFence(fm) : boxesForDeck(fm);
  const boxes = built.boxes;
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
  boxes.forEach((b) => {
    minX = Math.min(minX, b.x); maxX = Math.max(maxX, b.x + b.w);
    minY = Math.min(minY, b.y); maxY = Math.max(maxY, b.y + b.d);
    minZ = Math.min(minZ, b.z); maxZ = Math.max(maxZ, b.z + b.h);
  });
  const ok = boxes.length > 0;
  const extent = ok
    ? { w: r1(maxX - minX), d: r1(maxY - minY), h: r1(maxZ - minZ) }
    : { w: 0, d: 0, h: 0 };
  const notes = [];
  if (built.multi) notes.push('Nizi so postavljeni v ravno vrsto — kota med nizi risba še ne hrani.');
  if (fm && (fm.kind !== 'fence')) notes.push('Višina nosilca v 3D je 100 mm (v risbi je podkonstrukcija označena, ne merjena).');
  // v3.66: nagib napušča je v 3D prikazan s padec (striženje kosov)
  if (built.counts && built.counts.hangers) {
    notes.push(`Obešala so v 3D prikazana kot ${built.counts.hangers} jeklenih sponk pod nosilci (na ≤ 100 cm).`);
  }
  if (built.slope && built.slope.pct > 0) {
    notes.push(`Nagib ${String(built.slope.pct).replace('.', ',')} % je v 3D prikazan kot padec ${String(Math.round(built.slope.dropMm) / 10).replace('.', ',')} cm proti prostemu robu; temni merili ob steni in na robu kažeta razliko.`);
  }
  notes.push('3D prikaže deske, letve, stebre in nosilce; pritrdila so v kosovnici.');
  return {
    boxes, counts: built.counts, extent, note: notes.join(' '),
    slope: built.slope || { pct: 0, dropMm: 0 },
    kind: (fm && fm.system && fm.system.kind) || '', system: (fm && fm.system && fm.system.label) || '',
  };
}

module.exports = { sceneOf };
