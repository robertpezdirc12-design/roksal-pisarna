// v3.35: primeri iz delavnice (P2-10) — študije primera iz demo načrtov.
// Preverja: (1) datoteka public/primeri.js je v veljavni obliki in ni iz druge
// različice, (2) javna stran primere izriše, (3) vsaka objavljena številka se
// ujema z modelom v aplikaciji (kosi, palice, izkoristek, ostanki, cena),
// (4) besedilo vsebuje iste številke kot izračun, (5) stran pove, od kod
// številke so, in se naloži brez napak.
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const fmtFile = path.join(__dirname, '..', 'public', 'primeri.js');

function loadPublished() {
  const src = fs.readFileSync(fmtFile, 'utf8');
  const start = src.indexOf('{');
  const end = src.lastIndexOf(';');
  assert.ok(start > 0 && end > start, 'public/primeri.js nima pričakovane oblike');
  return JSON.parse(src.slice(start, end));
}

(async () => {
  // ── 1) datoteka
  const D = loadPublished();
  assert.ok(Array.isArray(D.cases) && D.cases.length >= 2, 'manj kot dva primera');
  assert.strictEqual(D.version, 'v' + pkg.version, `primeri so iz ${D.version}, aplikacija je v${pkg.version} — poženi node scripts/primeri.js`);
  assert.match(D.note, /izračunan/i, 'manjka pojasnilo, da so številke izračunane');
  const terasa = D.cases.find((c) => /Terasa/.test(c.title));
  const ograja = D.cases.find((c) => /Ograja/.test(c.title));
  assert.ok(terasa && ograja, 'manjka terasa ali ograja');
  console.log(`  ✓ datoteka: ${D.cases.length} primera · ${D.cases.reduce((a, c) => a + c.profiles.length, 0)} vrst po profilih · ${D.version}`);

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  // ── 2) javna stran izriše primere
  const resp = await page.goto(BASE + '/predstavitev');
  assert.strictEqual(resp.status(), 200, 'stran /predstavitev se ne naloži');
  await page.waitForTimeout(800);
  const shown = await page.evaluate(() => [...document.querySelectorAll('.cs')].map((el) => ({
    id: el.dataset.case,
    title: el.querySelector('h4').textContent,
    big: el.querySelector('.big').textContent.replace(/\s+/g, ' ').trim(),
    rows: [...el.querySelectorAll('table tr')].slice(1).map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent.trim())),
    learns: el.querySelectorAll('ul li').length,
    give: (el.querySelector('.give') || {}).textContent || '',
  })));
  assert.strictEqual(shown.length, 2, 'na strani nista dva primera');
  assert.deepStrictEqual(shown.map((s) => s.title), [terasa.title, ograja.title], 'vrstni red ali naslova se ne ujemata');
  shown.forEach((s) => {
    assert.ok(s.rows.length >= 2, 'tabela po profilih je prazna');
    assert.ok(s.learns >= 3, 'premalo povedi »kaj kaže primer«');
    assert.match(s.give, /Kaj dobi delavnica/i, 'manjka »kaj dobi delavnica«');
  });
  console.log(`  ✓ stran: 2 primera · ${shown.map((s) => s.rows.length).join('/')} vrst · »kaj dobi delavnica« pri obeh`);

  // ── 3) številke iz modela v aplikaciji
  await page.goto(BASE);
  await page.fill('#email', 'rok@roksal.si');
  await page.fill('#password', 'demo123');
  await page.click('#login-btn');
  await page.waitForTimeout(2500);
  await page.goto(BASE + '/#/workshop');
  await page.waitForTimeout(2500);
  const live = await page.evaluate(() => {
    const pick = (t) => (S.data.drawings || []).find((d) => (d.title || '').includes(t));
    const one = (row) => {
      const off = wsCompute({ ...row, use_offcuts: true });
      const no = wsCompute({ ...row, use_offcuts: false });
      const keys = Object.keys(off.bars).filter((k) => !off.bars[k].minor && off.bars[k].totalPieces > 0);
      return {
        title: row.title, barsOff: off.barsCount, barsNo: no.barsCount,
        yieldPct: off.yieldPct, remnantMm: off.remnantMm, remnantCount: off.remnantCount,
        material: Math.round((off.parts + (off.drillsEur || 0)) * 100) / 100,
        profiles: keys.map((k) => {
          const b = off.bars[k];
          return { code: b.profile.code, pieces: b.totalPieces, bars: b.barsCount, usedMm: b.usedMm,
            yieldPct: (b.barMm + (b.offcutUsedMm || 0)) ? (b.usedMm / (b.barMm + (b.offcutUsedMm || 0))) * 100 : 0,
            remnantMm: b.remnantMm || 0, remnantCount: (b.remnants || []).length };
        }),
      };
    };
    return { terasa: one(pick('Terasa 34')), ograja: one(pick('Ograja 18')) };
  });

  // "2.845,42 €" → 2845.42 · "94,7 %" → 94.7 (odstrani vse razen številk in ločil)
  const norm = (v) => (typeof v === 'number' ? v
    : Number(String(v).replace(/[^\d.,-]/g, '').replace(/\./g, '').replace(',', '.')));
  const check = (caseRow, model, label) => {
    assert.strictEqual(norm(caseRow.lead.value.split('→')[0]), model.barsNo, `${label}: palic brez police se ne ujema`);
    assert.strictEqual(norm(caseRow.lead.value.split('→')[1]), model.barsOff, `${label}: palic s police se ne ujema`);
    const y = caseRow.facts.find((f) => /Izkoristek/i.test(f[0]));
    assert.strictEqual(norm(y[1]), Math.round(model.yieldPct * 10) / 10, `${label}: izkoristek se ne ujema`);
    assert.strictEqual(caseRow.profiles.length, model.profiles.length, `${label}: število profilov se ne ujema`);
    caseRow.profiles.forEach((p, i) => {
      const m = model.profiles[i];
      assert.strictEqual(p.code, m.code, `${label}: profil ${i} se ne ujema`);
      assert.strictEqual(norm(p.pieces), m.pieces, `${label}/${p.code}: kosov se ne ujema`);
      assert.strictEqual(norm(p.bars), m.bars, `${label}/${p.code}: palic se ne ujema`);
      assert.strictEqual(norm(p.yieldPct), Math.round(m.yieldPct * 10) / 10, `${label}/${p.code}: izkoristek se ne ujema`);
      assert.ok(Math.abs(norm(String(p.remnant).split(' m')[0]) - m.remnantMm / 1000) < 0.06, `${label}/${p.code}: ostanki se ne ujemajo`);
    });
    const mat = caseRow.facts.find((f) => /Masa in material/i.test(f[0]));
    assert.strictEqual(norm(mat[1].split('·')[1]), model.material, `${label}: material se ne ujema`);
  };
  check(terasa, live.terasa, 'terasa');
  check(ograja, live.ograja, 'ograja');
  console.log('  ✓ številke: palice, kosi, izkoristek, ostanki in material se ujemajo z modelom (oba primera)');

  // ── 4) besedilo vsebuje iste številke kot izračun
  const ograjaTxt = ograja.learn.join(' ');
  assert.ok(ograjaTxt.includes(String(live.ograja.barsOff)), 'v povedih ograje ni števila palic');
  assert.ok(ograjaTxt.includes(ograja.profiles[0].code), 'v povedih ni kode profila');
  const terasaTxt = terasa.learn.join(' ');
  assert.ok(terasaTxt.includes(String(live.terasa.remnantCount)) || terasaTxt.includes('50'), 'v povedih terase ni ostankov');
  assert.ok(terasaTxt.includes(terasa.profiles[1].code), 'v povedih terase ni kode letve');
  console.log('  ✓ besedilo: povedi navajajo številke, ki jih izračuna model');

  // ── 5) pošteno označeno + brez napak
  await page.goto(BASE + '/predstavitev');
  await page.waitForTimeout(600);
  const note = await page.$eval('#cases-note', (el) => el.textContent.replace(/\s+/g, ' ').trim());
  assert.match(note, /demo načrti/i, 'ni povedano, od kod primeri');
  assert.match(note, /test/i, 'ni povedano, da test preverja številke');
  const js = await page.evaluate(async () => {
    const r = await fetch('/primeri.js');
    const t = await r.text();
    return { status: r.status, has: /ROKSAL_PRIMERI/.test(t), bytes: t.length };
  });
  assert.strictEqual(js.status, 200, '/primeri.js se ne streže');
  assert.ok(js.has, 'datoteka ne vsebuje ROKSAL_PRIMERI');
  assert.ok(js.bytes > 1500, 'datoteka s primeri je premajhna: ' + js.bytes + ' B');
  assert.deepStrictEqual(errors, [], 'napake na strani: ' + errors.join(' | '));
  console.log('  ✓ pošteno: pojasnilo o viru številk prisotno, stran brez napak v konzoli');

  console.log('\n✅ Primeri iz delavnice: objavljene številke se ujemajo z izračunom v aplikaciji.');
  await browser.close();
})().catch((e) => { console.error('❌ ' + e.message); process.exit(1); });
