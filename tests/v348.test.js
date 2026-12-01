// v3.48 (F5): DXF izvoz razreznega lista.
//
// Kaj preverja in zakaj tako:
//  1. Datoteka je DXF R12 (AC1009) v milimetrih in vsebuje le ASCII — tako jo
//     odprejo tudi starejše žage in pregledovalniki.
//  2. Vsak kos iz modela je pravokotnik s pravo dolžino: vodoravne stranice se
//     ujemajo z dolžinami kosov v modelu na ± 1 mm. To je merilo uporabnosti —
//     če bi se dolžina na žagi razlikovala, je datoteka slabša od ničle.
//  3. ZASTAREL MODEL SE NE IZVOZI (409). Žaga ne sme dobiti starega razreza;
//     po obnovitvi modela izvoz spet deluje.
//  4. Pravice: monterja izvoz ne zanima (403), neznana konstrukcija 404.
//  5. V brskalniku: gumb »DXF za žago« v 3D predogledu res prenese datoteko.
const { chromium } = require('playwright');
const assert = require('assert');
const { execFileSync } = require('child_process');
const path = require('path');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const ROOT = path.join(__dirname, '..');

async function api(p, token, method = 'GET', body) {
  const r = await fetch(BASE + '/api' + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await r.text();
  let data = null;
  try { data = JSON.parse(text); } catch (e) { data = null; }
  return { status: r.status, data, text, headers: r.headers };
}
const login = async (email) => (await api('/auth/login', null, 'POST', { email, password: 'demo123' })).data.token;

// ── majhen bralnik DXF: pare (koda, vrednost) ────────────────────────────
function entities(dxf) {
  const lines = dxf.split('\n').map((x) => x.replace(/\r$/, ''));
  const out = [];
  let cur = null;
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = lines[i].trim();
    const value = lines[i + 1];
    if (code === '0') {
      if (cur) out.push(cur);
      cur = { type: value, g: {} };
      continue;
    }
    if (!cur) continue;
    if (!cur.g[code]) cur.g[code] = [];
    cur.g[code].push(value);
  }
  if (cur) out.push(cur);
  return out;
}
const num = (e, code) => Number((e.g[code] || ['0'])[0]);

(async () => {
  const rok = await login('rok@roksal.si');
  const nina = await login('nina@roksal.si');
  const igor = await login('igor@roksal.si');
  assert(rok && nina && igor, 'prijave demo uporabnikov ne delujejo');

  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message)));

  let restore = null;
  try {
    execFileSync('node', ['scripts/cad-migrate.js'], { cwd: ROOT, encoding: 'utf8' });
    const list = (await api('/cad', rok)).data.items;
    const con = list.find((c) => c.system === 'ograja' && c.drawing_id) || list.find((c) => c.drawing_id);
    assert(con, 'demo ima konstrukcijo z risbo');

    // ── 1. datoteka ─────────────────────────────────────────────────────────
    const dxfRes = await api('/cad/' + con.id + '/dxf', rok);
    assert.equal(dxfRes.status, 200, 'DXF je na voljo: ' + String(dxfRes.text).slice(0, 120));
    assert(/application\/dxf/.test(String(dxfRes.headers.get('content-type'))), 'vsebina je DXF: ' + dxfRes.headers.get('content-type'));
    const cd = String(dxfRes.headers.get('content-disposition') || '');
    assert(new RegExp(`R${con.rev}\\.dxf`).test(cd), 'ime datoteke pove revizijo: ' + cd);
    const dxf = dxfRes.text;
    assert(/AC1009/.test(dxf), 'zapis je DXF R12 (AC1009)');
    assert(/\n70\n4\n/.test(dxf), 'enote so milimetri ($INSUNITS 4)');
    assert(!/[^\x00-\x7f]/.test(dxf), 'datoteka je v celoti ASCII (šumniki prečrkovani)');
    assert(/ROKSAL - RAZREZNI LIST/.test(dxf), 'glava pove, kaj je to');
    assert(new RegExp(`model R${con.rev}`).test(dxf), 'glava pove revizijo modela');
    console.log(`  datoteka: ${Math.round(dxf.length / 1024)} kB, ${(dxf.match(/^LINE$/gm) || []).length} črt`);

    // ── 2. dolžine kosov = model (± 1 mm) ───────────────────────────────────
    const cad = (await api('/cad/' + con.id, rok)).data;
    const expected = [];
    cad.parts.filter((p) => p.kind === 'cut' || p.kind === 'post').forEach((p) => {
      for (let i = 0; i < Math.max(1, Number(p.qty) || 1); i++) expected.push(Number(p.len_mm) || 0);
    });
    const ents = entities(dxf);
    const linesE = ents.filter((e) => e.type === 'LINE');
    const horiz = linesE
      .map((e) => ({ x1: num(e, '10'), y1: num(e, '20'), x2: num(e, '11'), y2: num(e, '21') }))
      .filter((l) => Math.abs(l.y1 - l.y2) < 0.001)
      .map((l) => Math.abs(l.x2 - l.x1));
    assert.equal(horiz.length, expected.length * 2, 'vsak kos ima dve vodoravni stranici (' + horiz.length + ' črt za ' + expected.length + ' kosov)');
    // vsak pravokotnik ima dve vodoravni stranici enake dolžine — zato pare
    const got = horiz.filter((v) => v > 0.5).sort((a, b) => a - b);
    const want = expected.slice().sort((a, b) => a - b);
    assert.equal(got.length, want.length * 2, 'vsak kos je pravokotnik (dve vodoravni stranici)');
    let worst = 0;
    for (let i = 0; i < want.length; i++) {
      const a = got[i * 2];
      const b = got[i * 2 + 1];
      assert(Math.abs(a - b) <= 1, `pravokotnik ${i + 1} ni pravokotnik (${a} ≠ ${b})`);
      const d = Math.abs(a - want[i]);
      worst = Math.max(worst, d);
      assert(d <= 1, `kos ${i + 1}: DXF ${a} mm ≠ model ${want[i]} mm (razlika ${d} mm)`);
    }
    console.log(`  dolžine: ${want.length} kosov, največja razlika ${worst.toFixed(3)} mm (meja 1 mm)`);

    // ── 3. oznake kosov ────────────────────────────────────────────────────
    const texts = ents.filter((e) => e.type === 'TEXT').map((e) => String((e.g['1'] || [''])[0]));
    const cutIds = cad.parts.filter((p) => p.kind === 'cut').map((p) => p.part_id);
    const sample = cutIds.slice(0, 5);
    sample.forEach((id) => {
      assert(texts.some((t) => t.trim() === id), 'oznaka kosa ' + id + ' je v datoteki');
    });
    assert(texts.filter((t) => / mm$| mm | mm /.test(t)).length >= 10, 'oznake povedo profil in dolžino');
    assert(texts.some((t) => t === 'KOSI' || /KOSI/.test(t)) || dxf.includes('KOSI'), 'plast KOSI obstaja');

    // ── 1b. pravice ────────────────────────────────────────────────────────
    assert.equal((await api('/cad/' + con.id + '/dxf', nina)).status, 200, 'prodaja DXF vidi');
    assert.equal((await api('/cad/' + con.id + '/dxf', igor)).status, 403, 'monter DXF ne vidi');
    assert.equal((await api('/cad/999999/dxf', rok)).status, 404, 'neobstoječa konstrukcija = 404');

    // ── 3. zastarel model se ne izvozi ─────────────────────────────────────
    const d0 = (await api('/drawings/' + con.drawing_id, rok)).data;
    restore = { drawing: d0 };
    const newH = Number(d0.height_cm) === 130 ? 110 : 130;
    const put = await api('/drawings/' + con.drawing_id, rok, 'PUT', {
      height_cm: newH, rev: Number(d0.rev) + 1, rev_note: 'test v348: nova revizija',
    });
    assert.equal(put.status, 200, 'risba je spremenjena');
    const stale = await api('/cad/' + con.id + '/dxf', rok);
    assert.equal(stale.status, 409, 'zastarel model se NE izvozi (409)');
    assert(/zastarel/i.test(JSON.stringify(stale.data)), 'sporočilo pove, da je model zastarel: ' + JSON.stringify(stale.data).slice(0, 120));
    const rb = await api('/cad/' + con.id + '/rebuild', rok, 'POST', {});
    assert.equal(rb.status, 200, 'model je obnovljen');
    const after = await api('/cad/' + con.id + '/dxf', rok);
    assert.equal(after.status, 200, 'po obnovitvi izvoz deluje');

    // ── 5. v brskalniku ────────────────────────────────────────────────────
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
      await page.waitForTimeout(1800);
    }
    await page.goto(BASE + '/#/quotes');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    const asList = (r) => (Array.isArray(r.data) ? r.data : (r.data && r.data.items) || []);
    const drawings = asList(await api('/drawings', rok));
    const drawingIds = new Set(drawings.map((d) => d.id));
    const quotes = asList(await api('/quotes', rok));
    const q = quotes.find((x) => (x.drawing_id && drawingIds.has(Number(x.drawing_id)))
      || (x.project_id && drawings.some((d) => d.project_id === x.project_id)));
    assert(q, 'demo ima ponudbo, povezano z risbo');
    await page.locator(`[data-revs="${q.id}"]`).first().click();
    await page.waitForTimeout(900);
    await page.locator('#rev-3d').first().click();
    await page.locator('#v3-office-meta').waitFor({ timeout: 12000 });
    await page.waitForTimeout(1200);
    const btn = page.locator('#v3-dxf');
    assert(await btn.count(), 'v 3D predogledu je gumb »DXF za žago«');
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), btn.click()]);
    assert(/\.dxf$/.test(dl.suggestedFilename()), 'prenesena datoteka je .dxf: ' + dl.suggestedFilename());
    const fs = require('fs');
    const downloaded = fs.readFileSync(await dl.path(), 'utf8');
    assert(/AC1009/.test(downloaded) && downloaded.length > 1000, 'prenesena datoteka je DXF (' + downloaded.length + ' bajtov)');
    console.log('  v brskalniku: ' + dl.suggestedFilename() + ' (' + Math.round(downloaded.length / 1024) + ' kB)');

    assert.deepEqual(errs, [], 'brez napak v konzoli: ' + errs.join(' | '));
    console.log('✅ v3.48 (F5): DXF razrezni list — R12 v mm, dolžine kosov = model na ± 1 mm, zastarel model se ne izvozi.');
  } finally {
    if (restore) {
      const d = restore.drawing;
      const cur = (await api('/drawings/' + d.id, rok)).data;
      await api('/drawings/' + d.id, rok, 'PUT', {
        height_cm: d.height_cm, rev: Number(cur.rev) + 1, rev_note: 'povrnitev mere po testu v348',
      });
      const list = (await api('/cad', rok)).data.items || [];
      const c = list.find((x) => x.drawing_id === d.id);
      if (c) await api('/cad/' + c.id + '/rebuild', rok, 'POST', {});
    }
    await browser.close();
  }
})().catch((e) => { console.error('v348 FAIL:', e.message); process.exit(1); });
