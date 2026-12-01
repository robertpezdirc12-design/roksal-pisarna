// v3.61: terenski paket za teraso in napušč — tloris z razporedom nosilcev,
// oznaka površine in razpored tudi na pakirni listi.
//
// Prej: meritveni list je za teraso pokazal le pravokotnik z m² (pri L-orisu dva
// »400 cm« in površino čez koto), pakirna lista pa je razpored nosilcev skrila —
// monter na strehi/terasi ni vedel, s kakšnim razmikom polagati nosilce.
// Poleg tega je checklist pri terasi zahteval »razmik stebrov največ 145 cm (ROMB-67)«.
const { chromium } = require('playwright');
const assert = require('assert');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const PID = Number(process.env.FP_PROJECT || 5);

(async () => {
  const token = (await (await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'rok@roksal.si', password: 'demo123' }),
  })).json()).token;
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
  const mk = (o) => fetch(BASE + '/api/measurements', { method: 'POST', headers: H, body: JSON.stringify(o) }).then((r) => r.json());
  const L = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 150 }, { x: 150, y: 150 }, { x: 150, y: 300 }, { x: 0, y: 300 }];
  const RECT = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }];

  const ids = [];
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 1200 } });
    await page.goto(BASE + '/');
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
    }
    await page.waitForSelector('#sidebar');
    await page.waitForTimeout(900);

    const render = async (svg) => {
      await page.setContent(`<body style="margin:0">${svg}</body>`);
      await page.waitForTimeout(250);
      return page.evaluate(() => {
        const rows = [];
        const texts = [...document.querySelectorAll('text')].map((t) => ({
          txt: t.textContent.trim(), x: +t.getAttribute('x'), anchor: t.getAttribute('text-anchor') || 'start',
          w: t.getComputedTextLength(), size: +t.getAttribute('font-size'),
        }));
        const qty = texts.filter((t) => t.anchor === 'end' && /^[\d.,]+ (m|kos|m²|komplet)$/.test(t.txt) && t.x === 758);
        const desc = texts.filter((t) => t.anchor === 'start' && t.x === 594);
        desc.forEach((d, i) => {
          const q = qty[i];
          if (q) rows.push({ desc: d.txt, descEnd: Math.round(d.x + d.w), qty: q.txt, qtyStart: Math.round(q.x - q.w), gap: Math.round(q.x - q.w - (d.x + d.w)) });
        });
        return { rows, texts };
      });
    };

    const packFor = async (id) => page.evaluate(async (args) => {
      await loadResource('measurements', true).catch(() => {});
      const ctx = fieldContext(args.pid, 0);
      const svg = buildFieldPackSvg(ctx);
      const flat = svg.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      return { svg, kind: ctx.measurement && ctx.measurement.kind, title: ctx.measurement && ctx.measurement.title, flat };
    }, { pid: PID, id });

    // ── 1. pravokotna terasa 4 × 3 m ────────────────────────────────────────
    const rect = await mk({ title: 'v361 terasa pravokotnik', kind: 'terasa', scale: 1, height_cm: 300, post_spacing: 40, project_id: PID, outline: RECT });
    ids.push(rect.id);
    let p1 = await packFor(rect.id);
    assert.equal(p1.kind, 'terasa', 'izmera je terasa: ' + p1.kind);
    assert(/Terasa 12 m² · 11 vrst nosilcev · razmik 40 cm/.test(p1.flat), 'list: površina + razpored nosilcev: ' + (p1.flat.match(/Terasa [^A-Z]{0,80}/) || [''])[0]);
    assert(/11 vrst · razmik 40 cm/.test(p1.flat), 'pakirna lista: razpored nosilcev: ' + (p1.flat.match(/\d+ vrst[^A-Z]{0,30}/) || [''])[0]);
    assert(!/po površini/.test(p1.flat), 'pravokotnik ni »po površini«');
    assert(/Razmik nosilcev/.test(p1.flat) && /največ 40 cm \(Terasa\)/.test(p1.flat), 'checklist: meje za teraso (prej ROMB-67 145 cm)');
    assert(!/ROMB-67/.test(p1.flat), 'checklist ne omenja več stebrov pri terasi');

    // dimenzije: natanko enkrat 400 cm in 300 cm, površina v tlorisu
    const r1 = await render(p1.svg);
    const c400 = r1.texts.filter((t) => t.txt === '400 cm').length;
    const c300 = r1.texts.filter((t) => t.txt === '300 cm').length;
    assert.equal(c400, 1, 'mera 400 cm enkrat (prej dvakrat): ' + c400);
    assert.equal(c300, 1, 'mera 300 cm enkrat: ' + c300);
    assert(r1.texts.some((t) => t.txt === '12 m²' && t.size === 10.5), 'površina 12 m² v tlorisu');
    assert(r1.rows.length >= 4, 'pakirna lista ima vrstice: ' + r1.rows.length);
    assert(r1.rows.every((r) => r.gap > 2), 'opis se ne zaleplja v količino: ' + JSON.stringify(r1.rows));

    // ── 2. L-terasa 8,25 m² — nosilci po površini ───────────────────────────
    const l = await mk({ title: 'v361 terasa L', kind: 'terasa', scale: 1, height_cm: 300, post_spacing: 40, project_id: PID, outline: L });
    ids.push(l.id);
    const p2 = await packFor(l.id);
    assert(/Terasa 8,25 m² · 11 vrst nosilcev · razmik 40 cm · 22,69 m po površini/.test(p2.flat), 'L: površina + 22,69 m po površini: ' + (p2.flat.match(/Terasa [^A-Z]{0,90}/) || [''])[0]);
    assert(/11 vrst · razmik 40 cm · po površini/.test(p2.flat), 'L: pakirna lista označi po površini');
    const r2 = await render(p2.svg);
    assert.equal(r2.texts.filter((t) => t.txt === '400 cm').length, 1, 'L: ena mera 400 cm (prej dve)');
    assert.equal(r2.texts.filter((t) => t.txt === '300 cm').length, 1, 'L: ena mera 300 cm');
    assert(r2.texts.some((t) => t.txt === '8,25 m²' && t.size === 10.5), 'L: površina 8,25 m² v tlorisu');
    assert(r2.texts.some((t) => /nosilci prečno na deske · razmik 40 cm/.test(t.txt)), 'L: smer nosilcev zapisana');

    // ── 3. napušč ──────────────────────────────────────────────────────────
    const n = await mk({ title: 'v361 napušč', kind: 'napusc', scale: 1, height_cm: 300, post_spacing: 40, project_id: PID, outline: RECT });
    ids.push(n.id);
    const p3 = await packFor(n.id);
    assert(/Napušč 12 m²/.test(p3.flat), 'napušč: površina na listu: ' + (p3.flat.match(/Napušč [^A-Z]{0,80}/) || [''])[0]);
    assert(/Razmik nosilcev/.test(p3.flat), 'napušč: checklist z mejami za nosilce');

    // ── 4. ograja ostane pri stebrih ────────────────────────────────────────
    const o = await mk({ title: 'v361 ograja', kind: 'ograja', scale: 1, height_cm: 110, post_spacing: 120, project_id: PID, segments: [
      { label: 'A', x1: 0, y1: 0, x2: 1800, y2: 0, cm: 1800 }, { label: 'B', x1: 0, y1: 0, x2: 0, y2: 110, cm: 110 }] });
    ids.push(o.id);
    const p4 = await packFor(o.id);
    assert(/Razmik stebrov/.test(p4.flat) && /ROMB-67/.test(p4.flat), 'ograja: checklist ostane pri stebrih (ROMB-67)');
    assert(!/vrst nosilcev/.test(p4.flat), 'ograja ne dobi razporeda nosilcev');

    console.log('  terasa 12 m² → 11 vrst · 40 cm · 33 m; L 8,25 m² → 22,69 m po površini');
    console.log(`  pakirna lista: ${r1.rows.map((r) => `${r.desc} | ${r.qty} (razmak ${r.gap}px)`).join(' · ')}`);
    console.log('✅ v3.61: terenski paket za teraso/napušč ima tloris z nosilci, površino in razpored na pakirni listi.');
  } finally {
    await browser.close();
    for (const id of ids) await fetch(BASE + '/api/measurements/' + id, { method: 'DELETE', headers: H });
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
