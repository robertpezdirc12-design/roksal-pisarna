/* ─── Roksal · Tehnični pregled (v3.88) ───────────────────────────────────────
   Tehnične stvari iz SOMA, ki jih pisarna zmore sama — a pošteno:
     · vetrni tlak iz referenčne hitrosti vetra (0,5·ρ·v² × sunki × koeficient sile),
     · upogib in poves letve med stebroma (nosilec na dveh podporah),
     · napetost stebra ob vetru in lastni teži (vpeto v podnožje),
     · natezna sila na sidro iz momenta v podnožju.

   Kaj to JE in kaj NI:
     · JE ocena z ZAPISANIMI predpostavkami — vsak koeficient je viden in ga je
       mogoče spremeniti; rezultat pove, kje je rezerva in kje meja;
     · NI statični izračun in ne nadomešča pooblaščenega statika ali preverbe
       nosilnosti obstoječe konstrukcije;
     · vrednosti se NE uporabljajo pri ceni in ne spreminjajo risbe.

   Privzete vrednosti so predpostavke (ne meritve) — v UI so označene s † in jih
   je treba potrditi pri dobavitelju materiala oziroma pri statiku. */
(function () {
  'use strict';

  const DEFAULTS = {
    vRef: 25,          // m/s — referenčna hitrost vetra († Slovenija, do ~500 m n.v., odprt teren)
    rho: 1.25,         // kg/m³ — gostota zraka
    kGust: 1.6,        // † sunki vetra in izpostavljenost (odprt teren)
    cNet: 1.3,         // † koeficient sile za prostostoječo ograjo/deske
    sigmaDov: 12,      // MPa — † dovoljena upogibna napetost (WPC/les, vključen varnostni faktor)
    eModul: 9000,      // MPa — † modul elastičnosti
    deflLimit: 300,    // poves ≤ L/300
    anchorDov: 6,      // kN — † dovoljena natezna sila enega sidra
    anchorsPerPost: 2, // † število sider na steber (podnožje)
  };

  const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
  const r1 = (v) => Math.round(v * 10) / 10;
  const r2 = (v) => Math.round(v * 100) / 100;

  function options(over) {
    const o = Object.assign({}, DEFAULTS, over || {});
    ['vRef', 'sigmaDov', 'eModul', 'kGust', 'cNet', 'anchorDov'].forEach((k) => { o[k] = num(o[k], DEFAULTS[k]); });
    return o;
  }

  // vetrni tlak [Pa] = 0,5·ρ·v²·k·c
  function windPressure(o) {
    return 0.5 * o.rho * o.vRef * o.vRef * o.kGust * o.cNet;
  }

  /* Vhod:
       d — načrt (post_spacing, height_cm, …)
       m — model iz wsCompute (za težo; ne obvezen)
       sections — { post:{w,h}, rail:{w,h} } v mm (iz knjižnice profilov)
     Izhod: vrstice s formulo, vrednostjo, mejo in izkoristkom. */
  // Za katere sisteme je ta ocena merodajna in za katere ne — pove se v UI,
  // namesto da bi kazali številko, ki ne velja (npr. fasada je pritrjena na objekt).
  function applicability(d) {
    const sys = String((d && d.system) || '');
    if (sys === 'ograja' || sys === 'napusc') return { ok: true, why: '' };
    if (sys === 'fasada' || sys === 'zid') {
      return {
        ok: false,
        why: 'Fasada je pritrjena na objekt: veter prevzame objekt in podkonstrukcija. Ocena na prostostoječem stebru tu ni merodajna in je ne izpisujemo kot sodbo.',
      };
    }
    if (sys === 'terasa') {
      return {
        ok: false,
        why: 'Pri terasi je merodajna pohodna obremenitev in razpon nosilcev med podporami, ki ga načrt ne poda. Ta ocena (veter na steber) tu ni merodajna.',
      };
    }
    return { ok: false, why: 'Za ta sistem Roksal še nima zapisanega modela obremenitve — zato ocene ne izpisujemo.' };
  }

  function compute(d, m, sections, over) {
    const o = options(over);
    const app = applicability(d);
    const sec = sections || {};
    const post = sec.post || { w: 68, h: 68, assumed: true };
    const rail = sec.rail || { w: 45, h: 55, assumed: true };
    const s = num(Number(d && d.post_spacing) / 100, 1.2);   // razmik stebrov [m]
    const H = num(Number(d && d.height_cm) / 100, 1.1);      // višina [m]
    const q = windPressure(o);                               // [Pa] = [N/m²]

    // ── letva: nosi pas višine H/2 (dve letvi, vsaka polovico panela)
    const wRail = (q * (H / 2)) / 1000;                      // [kN/m]
    const L = s * 1000;                                      // [mm]
    const bRail = Math.min(rail.w, rail.h), hRail = Math.max(rail.w, rail.h);
    const Wrail = (bRail * hRail * hRail) / 6;               // [mm³]
    const Irail = (bRail * Math.pow(hRail, 3)) / 12;         // [mm⁴]
    const Mrail = (wRail * s * s) / 8;                       // [kNm]
    const sigmaRail = (Mrail * 1e6) / Wrail;                 // [MPa] = N·mm/mm³
    const wRailNmm = (q * (H / 2)) / 1000;                   // [N/mm]
    const fRail = (5 * wRailNmm * Math.pow(L, 4)) / (384 * o.eModul * Irail); // [mm]
    const fLimit = L / o.deflLimit;

    // ── steber: vpeto v podnožje, veter na pas širine s + lastna teža
    const wPost = (q * s) / 1000;                            // [kN/m]
    const Mpost = (wPost * H * H) / 2;                       // [kNm]
    const bPost = Math.min(post.w, post.h), hPost = Math.max(post.w, post.h);
    const Apost = post.w * post.h;                           // [mm²]
    const Wpost = (bPost * hPost * hPost) / 6;               // [mm³]
    const kg = Number(m && m.kg) || 0;
    const bars = Number(m && m.barsCount) || 0;
    // teža, ki pade na en steber: skupna masa palic / število stebrov iz modela (če je)
    const posts = Math.max(1, Math.round(s > 0 ? (num(Number(d && d.length_cm) / 100, 9) / s) + 1 : 1));
    const N = ((kg / posts) * 9.81) / 1000;                  // [kN]
    const sigmaPost = (Mpost * 1e6) / Wpost + (N * 1000) / Apost; // [MPa]

    // ── sidro: natezna sila iz momenta v podnožju (rok hPost/2)
    const T = Mpost / (hPost / 1000 / 2);                    // [kN]
    const Tper = T / o.anchorsPerPost;                       // [kN] na sidro

    const c = (v, dg) => String((dg === 2 ? r2(v) : r1(v))).replace('.', ',');   // decimalna vejica v izpisih
    const rows = [
      {
        key: 'letva-upogib', label: 'Letva — upogib', unit: 'MPa',
        value: r1(sigmaRail), limit: o.sigmaDov, ratio: sigmaRail / o.sigmaDov,
        formula: `M = w·L²/8 = ${c(Mrail, 2)} kNm · σ = M/W = ${c(sigmaRail)} MPa`,
      },
      {
        key: 'letva-poves', label: 'Letva — poves', unit: 'mm',
        value: r1(fRail), limit: r1(fLimit), ratio: fRail / fLimit,
        formula: `f = 5wL⁴/(384EI) = ${c(fRail)} mm · meja L/${o.deflLimit} = ${c(fLimit)} mm`,
      },
      {
        key: 'steber', label: 'Steber — napetost', unit: 'MPa',
        value: r1(sigmaPost), limit: o.sigmaDov, ratio: sigmaPost / o.sigmaDov,
        formula: `σ = M/W + N/A ; M = ${c(Mpost, 2)} kNm, N = ${c(N, 2)} kN`,
      },
      {
        key: 'sidro', label: 'Sidro — natezna sila', unit: 'kN',
        value: r1(Tper), limit: o.anchorDov, ratio: Tper / o.anchorDov,
        formula: `T = M/(h/2) / ${o.anchorsPerPost} sider = ${c(Tper)} kN`,
      },
    ];
    rows.forEach((r) => {
      r.ok = r.ratio <= 1;
      r.pct = Math.round(r.ratio * 100);
    });
    const worst = rows.reduce((a, b) => (b.ratio > a.ratio ? b : a), rows[0]);
    return {
      opts: o,
      applicable: app.ok,
      why: app.why,
      q: Math.round(q),
      rows,
      worst: { key: worst.key, label: worst.label, pct: worst.pct, ok: worst.ok },
      ok: rows.every((r) => r.ok),
      geometry: { spacing: s, height: H, span: L, rail: { w: rail.w, h: rail.h }, post: { w: post.w, h: post.h } },
      assumed: {
        sections: !!(rail.assumed || post.assumed),
        note: 'koeficienti so predpostavke (†)',
      },
    };
  }

  /* v3.91: inverz preverjanj — NAJVEČJI razmik stebrov, pri katerem vse štiri
     preverbe še zdržijo. Izhodišče je isti model kot v compute(); tu ga rešimo
     po razmiku s. Rezultat je ocena z istimi predpostavkami (†), ne priporočilo
     za gradnjo — pove, katera preverba je merodajna in kje je meja. */
  function maxSpacing(d, m, sections, over) {
    const o = options(over);
    const app = applicability(d);
    const sec = sections || {};
    const post = sec.post || { w: 68, h: 68, assumed: true };
    const rail = sec.rail || { w: 45, h: 55, assumed: true };
    const H = num(Number(d && d.height_cm) / 100, 1.1);
    const q = windPressure(o);                               // [Pa] = [N/m²]
    const bRail = Math.min(rail.w, rail.h), hRail = Math.max(rail.w, rail.h);
    const Wrail = (bRail * hRail * hRail) / 6;               // [mm³]
    const Irail = (bRail * Math.pow(hRail, 3)) / 12;         // [mm⁴]
    const bPost = Math.min(post.w, post.h), hPost = Math.max(post.w, post.h);
    const Apost = post.w * post.h;                           // [mm²]
    const Wpost = (bPost * hPost * hPost) / 6;               // [mm³]
    const kg = Number(m && m.kg) || 0;
    const sNow = num(Number(d && d.post_spacing) / 100, 1.2);
    const posts = Math.max(1, Math.round((num(Number(d && d.length_cm) / 100, 9) / sNow) + 1));
    const N = ((kg / posts) * 9.81);                         // [N] na steber
    const cap = (v) => (v > 0 ? v : 0);

    // 1) letva — upogib: σ = M/W, M = (q·H/2)·s²/8  →  s = √(8·σ_dov·W / (q·H/2))
    const wkN = (q * (H / 2)) / 1000;                        // [kN/m]
    const sRailSig = wkN > 0 ? Math.sqrt((8 * o.sigmaDov * Wrail) / 1e6 / wkN) : 0;
    // 2) letva — poves: f = 5wL⁴/(384EI) ≤ L/defl  →  L = ∛(384·E·I / (defl·5·w))
    const wNmm = (q * (H / 2)) / 1000;                       // [N/mm]
    const sRailDef = (wNmm > 0 && o.eModul > 0 && Irail > 0)
      ? Math.cbrt((384 * o.eModul * Irail) / (o.deflLimit * 5 * wNmm)) / 1000 : 0;
    // 3) steber — σ = M/W + N/A ; M = q·s·H²/2  →  s = (σ_dov − N/A)·2·W / (q·H²·1000)
    const sPost = q > 0 ? cap(((o.sigmaDov - N / Apost) * 2 * Wpost) / (q * H * H * 1000)) : 0;
    // 4) sidro — T/sidro = M/(h/2)/n ≤ T_dov  →  s = T_dov·(h/2)·n·2 / (q·H²)
    const sAnch = q > 0 ? (o.anchorDov * 1000 * (hPost / 2000) * o.anchorsPerPost * 2) / (q * H * H) : 0;

    const rows = [
      { key: 'letva-upogib', label: 'Letva — upogib', s: sRailSig },
      { key: 'letva-poves', label: 'Letva — poves', s: sRailDef },
      { key: 'steber', label: 'Steber — napetost', s: sPost },
      { key: 'sidro', label: 'Sidro — natezna sila', s: sAnch },
    ].map((r) => ({ ...r, cm: Math.floor(r.s * 100) }));       // navzdol na cm
    const worst = rows.reduce((a, b) => (b.s < a.s ? b : a), rows[0]);
    const sMax = worst.s;
    return {
      applicable: app.ok,
      why: app.why,
      q: Math.round(q),
      rows,
      governing: { key: worst.key, label: worst.label, cm: worst.cm },
      s_max_m: Math.round(sMax * 1000) / 1000,
      s_max_cm: worst.cm,
      current_cm: Math.round(sNow * 100),
      ok: sNow <= sMax + 1e-9,
      ratio: sMax > 0 ? sNow / sMax : Infinity,
      pct: sMax > 0 ? Math.round((sNow / sMax) * 100) : 999,
      geometry: { height: H, rail: { w: rail.w, h: rail.h }, post: { w: post.w, h: post.h } },
    };
  }

  /* v3.92: »kaj pomaga« — iste preverbe, a z eno spremembo naenkrat. Pisarna po
     »145 % meje« vpraša: kaj naj naredim, da 120 cm zdrži? Variante so računske,
     ne ponudba: cena ostane v ponudbi, tu je le meja in katera preverba jo da. */
  function variants(d, m, sections, over) {
    const sec = sections || {};
    const post = sec.post || { w: 68, h: 68 };
    const rail = sec.rail || { w: 45, h: 55 };
    const base = maxSpacing(d, m, sections, over);
    const list = [
      { key: 'osnova', label: 'Kot v načrtu', changes: [], over: {}, sections },
      { key: 'sidra3', label: '3 sidra na steber', changes: ['3 namesto 2 sider'], over: { anchorsPerPost: 3 }, sections },
      { key: 'sidro12', label: 'Močnejše sidro', changes: ['12 kN namesto 6 kN'], over: { anchorDov: 12 }, sections },
      { key: 'steber80', label: 'Debelejši steber', changes: [post.w + '×' + post.h + ' → 80×80 mm'], over: {}, sections: Object.assign({}, sec, { post: { w: 80, h: 80, assumed: true } }) },
      { key: 'letva60', label: 'Močnejša letva', changes: [Math.max(rail.w, rail.h) + ' → 60 mm višine'], over: {}, sections: Object.assign({}, sec, { rail: { w: Math.min(rail.w, rail.h), h: 60, assumed: true } }) },
      { key: 'sidra-povecana', label: '3 sidra + močnejše', changes: ['3 sidra po 12 kN'], over: { anchorsPerPost: 3, anchorDov: 12 }, sections },
    ];
    const items = list.map((v) => {
      const r = maxSpacing(d, m, v.sections, Object.assign({}, over || {}, v.over));
      return {
        key: v.key, label: v.label, changes: v.changes,
        s_max_cm: r.s_max_cm, governing: r.governing.label,
        ok: r.ok, pct: r.pct,
      };
    });
    const fixes = items.filter((i) => i.key !== 'osnova' && i.ok);
    return { applicable: base.applicable, why: base.why, current_cm: base.current_cm, base, items, fixes: fixes.map((f) => f.key), anyFix: fixes.length > 0 };
  }

  function assumptions(o) {
    return [
      ['Referenčna hitrost vetra', o.vRef + ' m/s'],
      ['Sunki in izpostavljenost (k)', String(o.kGust)],
      ['Koeficient sile (c)', String(o.cNet)],
      ['Dovoljena upogibna napetost', o.sigmaDov + ' MPa'],
      ['Modul elastičnosti', o.eModul + ' MPa'],
      ['Meja povesa', 'L/' + o.deflLimit],
      ['Dovoljena sila sidra', o.anchorDov + ' kN × ' + o.anchorsPerPost],
    ];
  }

  const API = { DEFAULTS, options, compute, maxSpacing, variants, assumptions, windPressure, applicability };
  if (typeof window !== 'undefined') window.TEHNIKA = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
