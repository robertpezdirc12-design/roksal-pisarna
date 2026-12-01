// v3.33: Excel z živimi formulami (P2-7). Datoteka nastane v brskalniku (brez
// knjižnic in brez strežnika), zato jo preverjamo kot datoteko: zip, deli,
// formule in shranjene vrednosti. Excel ob odprtju preračuna (fullCalcOnLoad).
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

// ── mini bralnik zipa (datoteke so shranjene, brez stiskanja)
function readZip(buf) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.ok(eocd >= 0, 'ni konca zipa (EOCD)');
  const count = buf.readUInt16LE(eocd + 10);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  const out = {};
  let p = cdOffset;
  for (let i = 0; i < count; i++) {
    assert.strictEqual(buf.readUInt32LE(p), 0x02014b50, 'napačen podpis osrednjega imenika');
    const crc = buf.readUInt32LE(p + 16);
    const size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commLen = buf.readUInt16LE(p + 32);
    const localOff = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nameLen).toString('utf8');
    const lNameLen = buf.readUInt16LE(localOff + 26);
    const lExtra = buf.readUInt16LE(localOff + 28);
    const start = localOff + 30 + lNameLen + lExtra;
    const data = buf.slice(start, start + size);
    out[name] = { crc, size, data, text: data.toString('utf8') };
    p += 46 + nameLen + extraLen + commLen;
  }
  return out;
}
function crc32(b) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < b.length; i++) {
    c ^= b[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 950 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(BASE);
  await page.fill('#email', 'rok@roksal.si');
  await page.fill('#password', 'demo123');
  await page.click('#login-btn');
  await page.waitForTimeout(2500);
  await page.goto(BASE + '/#/workshop');
  await page.waitForTimeout(2500);

  // model, s katerim bomo primerjali številke v datoteki
  const model = await page.evaluate(() => {
    const row = (S.data.drawings || []).find((d) => d.system === 'terasa') || (S.data.drawings || [])[0];
    const m = wsCompute(row);
    return {
      id: row.id, title: row.title, rev: Number(row.rev) || 1,
      pieces: m.piecesCount, bars: m.barsCount, usedM: Math.round(m.usedMm) / 1000,
      kg: Math.round(m.kg * 100) / 100, parts: Math.round(m.parts * 100) / 100,
      total: Math.round(m.total * 100) / 100, yieldPct: Math.round(m.yieldPct * 10) / 10,
      profCode: Object.values(m.bars).filter((b) => !b.minor)[0].profile.code,
    };
  });

  // ── 1) gumb in prenos
  await page.click(`[data-sheet="${model.id}"]`);
  await page.waitForTimeout(1200);
  const btn = await page.$('#ws-xlsx');
  assert.ok(btn, 'v listu načrta ni gumba za Excel');
  const btnTx = (await btn.textContent()).trim();
  assert.ok(/Excel/i.test(btnTx), 'gumb ne omenja Excela: ' + btnTx);
  // v3.39: izvoz je zaklenjen, dokler kontrolni seznam »Pripravljeno za izdelavo«
  // ni potrjen. Demo načrti so namenoma delni, zato tu potrdimo z obrazloženimi
  // izjemami — enako kot pisarna v resnici.
  let didConfirm = false;
  let dl = await Promise.all([page.waitForEvent('download', { timeout: 2500 }).catch(() => null), btn.click()]).then((r) => r[0]);
  if (!dl) {
    didConfirm = true;
    await page.waitForSelector('#ws-ready-save', { timeout: 8000 });
    const inputs = await page.locator('[data-rk-input]').all();
    assert.ok(inputs.length > 0, 'zaklep brez razloga za izjemo');
    for (const i of inputs) await i.fill('preverjeno ob izdaji (test)');
    await page.click('#ws-ready-save');
    await page.waitForSelector('#ws-xlsx', { timeout: 15000 });
    await page.waitForTimeout(800);
    const dl2 = page.waitForEvent('download', { timeout: 20000 });
    await page.click('#ws-xlsx');
    dl = await dl2;
  }
  const file = path.join(os.tmpdir(), 'roksal-test-' + Date.now() + '.xlsx');
  await dl.saveAs(file);
  const buf = fs.readFileSync(file);
  assert.ok(/\.xlsx$/.test(dl.suggestedFilename()), 'datoteka ni .xlsx: ' + dl.suggestedFilename());
  assert.ok(buf.length > 4000, 'datoteka je premajhna: ' + buf.length);
  console.log(`  ✓ prenos: ${dl.suggestedFilename()} (${(buf.length / 1024).toFixed(1)} kB)`);

  // ── 2) zip in deli
  const z = readZip(buf);
  const need = ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml'];
  need.forEach((n) => assert.ok(z[n], 'v datoteki manjka ' + n));
  Object.entries(z).forEach(([n, e]) => {
    assert.strictEqual(crc32(e.data), e.crc, 'CRC se ne ujema za ' + n);
    assert.ok(e.size > 0, 'prazen del ' + n);
  });
  assert.ok(/<sheet name="Razrez"/.test(z['xl/workbook.xml'].text) && /<sheet name="Povzetek"/.test(z['xl/workbook.xml'].text), 'manjka lista Razrez/Povzetek');
  assert.ok(/fullCalcOnLoad="1"/.test(z['xl/workbook.xml'].text), 'Excel ne bi preračunal formul ob odprtju');
  console.log(`  ✓ zip: ${Object.keys(z).length} delov, CRC veljaven, 2 lista, fullCalcOnLoad`);

  // ── 3) formule namesto prepisanih številk
  const s1 = z['xl/worksheets/sheet1.xml'].text;
  const s2 = z['xl/worksheets/sheet2.xml'].text;
  const nF = (s1.match(/<f>/g) || []).length + (s2.match(/<f>/g) || []).length;
  assert.ok(nF >= 5, 'premalo formul: ' + nF);
  assert.ok(/<f>C\d+\/1000\*D\d+<\/f>/.test(s1), 'ni formule za skupno dolžino (mm → m × kosi)');
  assert.ok(/<f>E\d+\*F\d+<\/f>/.test(s1), 'ni formule za maso (m × kg/m)');
  assert.ok(/<f>E\d+\*H\d+<\/f>/.test(s1), 'ni formule za vrednost (m × €/m)');
  assert.ok(/<f>SUM\(D\d+:D\d+\)<\/f>/.test(s1) && /<f>SUM\(I\d+:I\d+\)<\/f>/.test(s1), 'ni vsot SUM');
  assert.ok(/'Razrez'!D\d+/.test(s2), 'povzetek se ne sklicuje na list Razrez');
  assert.ok(/<f>B\d+\+B\d+<\/f>/.test(s2), 'skupaj ni formula (material + montaža)');
  console.log(`  ✓ formule: ${nF} (dolžina, masa, vrednost, SUM, sklic na Razrez, skupaj)`);

  // ── 4) vrednosti v datoteki se ujemajo z izračunom
  // vrstica »Skupaj« je zadnja v listu
  const rowNums = [...s1.matchAll(/<row r="(\d+)">/g)].map((m) => Number(m[1]));
  const totalRow = Math.max(...rowNums);
  assert.ok(new RegExp(`<row r="${totalRow}">`).test(s1) && /Skupaj/.test(s1.split(`<row r="${totalRow}">`)[1] || ''), 'ni vrstice Skupaj');
  const cell = (xml, ref) => {
    const m = new RegExp(`<c r="${ref}"[^>]*>(.*?)</c>`).exec(xml);
    if (!m) return null;
    const v = /<v>([^<]*)<\/v>/.exec(m[1]);
    return v ? Number(v[1]) : null;
  };
  const sumM = cell(s1, `E${totalRow}`);
  const sumKg = cell(s1, `G${totalRow}`);
  const sumEur = cell(s1, `I${totalRow}`);
  assert.ok(Math.abs(sumM - model.usedM) < 0.02, `skupna dolžina v datoteki ${sumM} ≠ izračun ${model.usedM}`);
  assert.ok(Math.abs(sumKg - model.kg) < 0.5, `masa v datoteki ${sumKg} ≠ izračun ${model.kg}`);
  assert.ok(Math.abs(sumEur - model.parts) < 0.5, `vrednost v datoteki ${sumEur} ≠ izračun ${model.parts}`);
  assert.ok(new RegExp(model.profCode).test(s1), 'v datoteki ni kode profila ' + model.profCode);
  assert.ok(/ROKSAL d\.o\.o\./.test(s1), 'ni glave podjetja');
  console.log(`  ✓ vrednosti: ${sumM} m · ${sumKg} kg · ${sumEur} € (izračun ${model.usedM} m / ${model.kg} kg / ${model.parts} €)`);

  // ── 5) datoteka je berljiva za Excel (XML se zapre, brez neveljavnih znakov)
  ['xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml', 'xl/styles.xml', 'xl/workbook.xml'].forEach((n) => {
    const t = z[n].text;
    assert.ok(t.startsWith('<?xml'), n + ' se ne začne z <?xml');
    const opens = (t.match(/<(?!\?)(?!\/)[a-zA-Z]+/g) || []).length;
    const closes = (t.match(/<\/[a-zA-Z]+>/g) || []).length;
    const selfs = (t.match(/<[a-zA-Z][^>]*\/>/g) || []).length;
    assert.strictEqual(opens, closes + selfs, `${n}: neusklajene zagrade (${opens} odprtih, ${closes} zaprtih, ${selfs} samostojnih)`);
  });
  console.log('  ✓ XML: vse zagrade usklajene, glava podjetja prisotna');

  assert.deepStrictEqual(errors, [], 'napake v konzoli: ' + errors.join(' | '));
  // demo baza ostane čista: potrditev, ki jo je ta test vpisal, prekličemo
  if (didConfirm) {
    const lr = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'rok@roksal.si', password: 'demo123' }) });
    const lj = await lr.json().catch(() => ({}));
    if (lj.token) await fetch(BASE + '/api/drawings/' + model.id + '/ready', { method: 'DELETE', headers: { Authorization: 'Bearer ' + lj.token } });
  }
  fs.unlinkSync(file);
  await browser.close();
  console.log('\n✅ Excel z živimi formulami je veljavna datoteka in se ujema z izračunom');
})().catch((e) => { console.error('\n❌ ' + e.message); process.exit(1); });
