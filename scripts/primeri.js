// Primeri iz delavnice (P2-10) — študije primera iz demo načrtov.
// Številke se NE pišejo ročno: izračuna jih model v aplikaciji (wsCompute) prek
// brskalnika, ta skript pa jih zapiše v public/primeri.js. tests/primeri.test.js
// ob vsaki izdaji preveri, da so v datoteki natanko iste številke kot v modelu.
// Uporaba: node scripts/primeri.js   (strežnik teče na :3000)
//
// POZOR: primere izračuna iz TRENUTNIH demo načrtov, zato jih je treba ustvariti
// na sveži demo bazi. Če jih poženete po preizkusih, ki so načrt spremenili
// (npr. v349/v351 dvigneta višino ograje), se v primere zapišejo številke iz
// testnega stanja in CI pade na primerjavi s svežo bazo. Zato:
//   bash scripts/demo-reset.sh && node scripts/cad-migrate.js && node scripts/primeri.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const OUT = path.join(__dirname, '..', 'public', 'primeri.js');

// slovenski zapis: 1.234,5 — brez odvisnosti od ICU v okolju
function fmt(v, d = 0) {
  const n = Number(v || 0);
  const neg = n < 0;
  const s = Math.abs(n).toFixed(d);
  const [i, f] = s.split('.');
  const g = i.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (neg ? '-' : '') + g + (f ? ',' + f : '');
}
const num = (v, d = 0) => fmt(v, d);
const m1 = (mm) => fmt(Number(mm || 0) / 1000, 1);

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(BASE);
  await page.fill('#email', 'rok@roksal.si');
  await page.fill('#password', 'demo123');
  await page.click('#login-btn');
  await page.waitForTimeout(2500);
  await page.goto(BASE + '/#/workshop');
  await page.waitForTimeout(2500);

  const raw = await page.evaluate(() => {
    const pick = (title) => (S.data.drawings || []).find((d) => (d.title || '').includes(title));
    const one = (row) => {
      const off = wsCompute({ ...row, use_offcuts: true });
      const no = wsCompute({ ...row, use_offcuts: false });
      const keys = Object.keys(off.bars).filter((k) => !off.bars[k].minor && off.bars[k].totalPieces > 0);
      return {
        id: row.id, title: row.title, system: row.system, systemLabel: off.systemLabel,
        lengthCm: Number(row.length_cm) || 0, heightCm: Number(row.height_cm) || 0,
        spacingCm: Number(row.post_spacing) || 0,
        pieces: off.piecesCount, barsOff: off.barsCount, barsNo: no.barsCount,
        offcutBars: off.offcutBars || 0, offcutMm: Math.round(off.offcutMm || 0),
        yieldPct: Math.round(off.yieldPct * 10) / 10, yieldNoPct: Math.round(no.yieldPct * 10) / 10,
        remnantPct: Math.round((off.remnantPct || 0) * 10) / 10, scrapPct: Math.round((off.scrapPct || 0) * 10) / 10,
        inputMm: Math.round(off.inputMm || 0),
        remnantMm: Math.round(off.remnantMm || 0), remnantCount: off.remnantCount || 0,
        lineM: Math.round((off.lineM || 0) * 100) / 100, areaM2: Math.round((off.areaM2 || 0) * 10) / 10,
        kg: Math.round(off.kg), material: Math.round((off.parts + (off.drillsEur || 0)) * 100) / 100,
        total: Math.round(off.total * 100) / 100,
        profiles: keys.map((k) => {
          const b = off.bars[k];
          const barMm = b.barMm || 0;
          return {
            code: b.profile.code, name: b.profile.name,
            pieces: b.totalPieces, bars: b.barsCount, usedMm: Math.round(b.usedMm || 0),
            offcutMm: Math.round(b.offcutUsedMm || 0), offcutBars: b.offcutBars || 0,
            yieldPct: (barMm + (b.offcutUsedMm || 0)) ? Math.round((b.usedMm / (barMm + (b.offcutUsedMm || 0))) * 1000) / 10 : 0,
            remnantMm: Math.round(b.remnantMm || 0), remnantCount: (b.remnants || []).length,
            stockMm: (b.profile.stock || 0),
          };
        }),
      };
    };
    return { terasa: one(pick('Terasa 34')), ograja: one(pick('Ograja 18')) };
  });

  // deleži se v povedi sestavijo iz izračuna — brez ročno prepisanih odstotkov
  const yieldLine = (x) => `Izkoristek celote je ${num(x.yieldPct, 1)} %: ${num(x.remnantPct, 1)} % ostane kot uporabni ostanki (≥ 400 mm)` +
    (x.scrapPct >= 0.1 ? `, v odpadek pade ${num(x.scrapPct, 1)} %.` : `, odpadek je pod 0,1 %.`);

  // ── besedila: sestavljena iz številk, da se ne morejo razhajati z izračunom
  const t = raw.terasa, o = raw.ograja;
  const cases = [
    {
      id: 'terasa-34',
      title: t.title,
      system: t.systemLabel,
      dimens: `${num(t.areaM2, 1)} m² · deska ${num(150)} mm`,
      lead: { value: `${num(t.barsNo)} → ${num(t.barsOff)}`, unit: 'palic', label: 's polico odrezkov namesto novih palic' },
      facts: [
        ['Površina', `${num(t.areaM2, 1)} m²`],
        ['Izkoristek', `${num(t.yieldPct, 1)} %`],
        ['Uporabni ostanki', `${m1(t.remnantMm)} m v ${num(t.remnantCount)} kosih`],
        ['Masa in material', `${num(t.kg)} kg · ${num(t.material, 2)} €`],
      ],
      profiles: t.profiles.map((p) => ({
        code: p.code, name: p.name, pieces: p.pieces, bars: p.bars,
        used: m1(p.usedMm), yieldPct: p.yieldPct, remnant: `${m1(p.remnantMm)} m / ${p.remnantCount}`,
        fromShelf: p.offcutBars ? `${m1(p.offcutMm)} m (${num(p.offcutBars)} odrezkov)` : '—',
      })),
      learn: [
        `Terasa se reže iz ${num(t.barsOff)} palic namesto ${num(t.barsNo)} — ${num(t.barsNo - t.barsOff)} palic prihranijo odrezki s police (${num(t.offcutBars)} odrezkov, ${m1(t.offcutMm)} m).`,
        `${t.profiles[0].code}: ${num(t.profiles[0].pieces)} desk po 3 000 mm iz ${num(t.profiles[0].bars)} palic po 4 000 mm — na vsaki palici ostane 1 m, skupaj ${m1(t.profiles[0].remnantMm)} v ${num(t.profiles[0].remnantCount)} kosih, ki gredo nazaj na polico.`,
        `${t.profiles[1].code}: ${num(t.profiles[1].pieces)} podložnih letvic po 2 000 mm iz ${num(t.profiles[1].bars)} palic in ${num(t.profiles[1].offcutBars)} odrezkov s police — izkoristek ${num(t.profiles[1].yieldPct, 1)} %.`,
        yieldLine(t),
        `Material ${num(t.material, 2)} € za ${num(t.areaM2, 1)} m² = ${num(t.material / t.areaM2, 2)} €/m² — brez montaže.`,
      ],
      workshop: [
        'Razrezna lista z rezom 3,2 mm in kodami kosov K-01 …',
        'Etikete s QR kodo za vsako dolžino deske',
        'Excel s formulami, če kupec želi svojo tabelo',
      ],
    },
    {
      id: 'ograja-18',
      title: o.title,
      system: o.systemLabel,
      dimens: `${num(o.lineM, 2)} m · ${num(o.heightCm)} cm · steber ${num(o.spacingCm)} cm`,
      lead: { value: `${num(o.barsNo)} → ${num(o.barsOff)}`, unit: 'palic', label: 's polico odrezkov namesto novih palic' },
      facts: [
        ['Dolžina', `${num(o.lineM, 2)} m`],
        ['Izkoristek', `${num(o.yieldPct, 1)} %`],
        ['Uporabni ostanki', `${m1(o.remnantMm)} m v ${num(o.remnantCount)} kosih`],
        ['Masa in material', `${num(o.kg)} kg · ${num(o.material, 2)} €`],
      ],
      profiles: o.profiles.map((p) => ({
        code: p.code, name: p.name, pieces: p.pieces, bars: p.bars,
        used: m1(p.usedMm), yieldPct: p.yieldPct, remnant: `${m1(p.remnantMm)} m / ${p.remnantCount}`,
        fromShelf: p.offcutBars ? `${m1(p.offcutMm)} m (${num(p.offcutBars)} odrezkov)` : '—',
      })),
      learn: [
        `${num(o.lineM, 2)} m ograje se reže iz ${num(o.barsOff)} palic; brez odrezkov s police bi jih bilo ${num(o.barsNo)} (${num(o.offcutBars)} odrezkov, ${m1(o.offcutMm)} m).`,
        `Deske ${o.profiles[0].code}: ${num(o.profiles[0].pieces)} kosov iz ${num(o.profiles[0].bars)} palic — izkoristek ${num(o.profiles[0].yieldPct, 1)} %, ${m1(o.profiles[0].remnantMm)} m ostankov gre naprej v razrez.`,
        `Letev ${o.profiles[1].code}: ${num(o.profiles[1].pieces)} kosov po 3 600 mm — vsak kos je krajši od palice, zato spojev ni; spoj bi bil potreben šele pri daljši ograji.`,
        yieldLine(o),
        `Masa ${num(o.kg)} kg in ${num(o.material, 2)} € materiala: pri ${num(o.lineM, 2)} m je to ${num(o.material / o.lineM, 2)} €/m brez montaže.`,
      ],
      workshop: [
        'Razrezna lista po profilih (deska, letev, steber) z izkoristkom na profil',
        'Detajl pritrditve A in razpored stebrov na risbi A4',
        'Spoji S1–S4 narisani, če se dolžina podaljša čez palico',
      ],
    },
  ];

  const payload = {
    version: 'v' + require('../package.json').version,
    source: 'demo načrti v aplikaciji · izračun wsCompute',
    note: 'Številke so izračunane v aplikaciji iz demo načrtov; ob vsaki izdaji jih test primerja z modelom.',
    cases,
  };
  const body = `/* Samodejno ustvarjeno — ne urejaj ročno.\n   Vir: node scripts/primeri.js (model v Delavnici, demo načrti).\n   Preveri: node tests/primeri.test.js  */\nwindow.ROKSAL_PRIMERI = ${JSON.stringify(payload, null, 2)};\n`;
  fs.writeFileSync(OUT, body);
  console.log(`✓ ${path.relative(process.cwd(), OUT)} — ${cases.length} primera, ${cases.reduce((a, c) => a + c.profiles.length, 0)} vrst po profilih`);
  await browser.close();
})().catch((e) => { console.error('❌ ' + e.message); process.exit(1); });
