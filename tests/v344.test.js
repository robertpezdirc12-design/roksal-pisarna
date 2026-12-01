// v3.44 (F0): kanonični model konstrukcije — nizi + elementi s stabilnimi ID-ji.
//
// Kaj preverja in zakaj tako:
//  1. Vsaka demo risba dobi konstrukcijo, model ni zastarel in hash se ujema.
//  2. Število stebrov v modelu se UJEMA s tistim, kar v brskalniku izračuna
//     `wsFenceModel`/`wsDeckModel` — model se ne sme "približno" ujemati z risbo.
//  3. Sprememba mere na risbi označi model kot zastarel, rebuild ga osveži.
//  4. ID-ji elementov preživijo spremembo mere (P-A-3 ostane P-A-3).
//  5. Migracija je idempotentna (drugi tek ne doda in ne pobriše ničesar).
//  6. Pravice: monter modela ne vidi, prodaja ga vidi.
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
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
const login = async (email) => (await api('/auth/login', null, 'POST', { email, password: 'demo123' })).data.token;

(async () => {
  const rok = await login('rok@roksal.si');
  const nina = await login('nina@roksal.si');
  const igor = await login('igor@roksal.si');
  assert(rok && nina && igor, 'prijave demo uporabnikov ne delujejo');

  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message)));

  let restore = null;
  try {
    // model mora obstajati tudi na sveži bazi (CI, nov strežnik) — migracija je
    // idempotentna, zato jo preizkus požene sam, namesto da bi predpostavljal,
    // da jo je nekdo pognal pred njim
    execFileSync('node', ['scripts/cad-migrate.js'], { cwd: ROOT, encoding: 'utf8' });

    // ── 1. seznam konstrukcij ────────────────────────────────────────────────
    const list = (await api('/cad', rok)).data.items;
    assert(list.length >= 3, 'demo ima vsaj 3 konstrukcije: ' + list.length);
    list.forEach((c) => {
      assert(c.parts > 0, `konstrukcija ${c.id} ima elemente`);
      assert.equal(c.hash, c.current_hash, `konstrukcija ${c.id} ni zastarela`);
      assert.equal(c.stale, false, `konstrukcija ${c.id}: stale = false`);
      assert(c.runs >= 1, `konstrukcija ${c.id} ima vsaj en niz`);
    });

    // ── 2. model == generator v brskalniku ───────────────────────────────────
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
      await page.waitForTimeout(1500);
    }
    for (const item of list) {
      const detail = (await api('/cad/' + item.id, rok)).data;
      const drawing = (await api('/drawings/' + item.drawing_id, rok)).data;
      const gen = await page.evaluate((d) => {
        const dd = Object.assign({}, d);
        try { dd.segments = typeof dd.segments === 'string' ? JSON.parse(dd.segments || '[]') : (dd.segments || []); } catch (e) { dd.segments = []; }
        const sys = wsSys(dd.system || 'ograja');
        const m = sys.kind === 'fence' ? wsFenceModel(dd) : wsDeckModel(dd, sys);
        return { posts: Number(m.posts) || 0, rows: (m.boards || []).length, kind: sys.kind };
      }, drawing);
      const postsInModel = detail.parts.filter((p) => p.kind === 'post').length;
      assert.equal(postsInModel, gen.posts,
        `konstrukcija ${item.id} (${item.system}): model ${postsInModel} stebrov, generator ${gen.posts}`);
      assert(detail.parts.some((p) => p.kind === 'cut'), `konstrukcija ${item.id} ima kose razreza`);
      assert(detail.parts.some((p) => p.kind === 'fastener'), `konstrukcija ${item.id} ima pritrdila`);
      assert.equal(detail.construction.hash, item.hash, 'hash v podrobnostih se ujema s seznamom');
      assert(detail.derived.some((d) => d.kind === 'drawing' && d.status === 'fresh'), 'izpeljanka (risba) je sveža');
    }

    // ── 3 + 4. sprememba mere: zastarelost in stabilni ID-ji ─────────────────
    const target = list.find((c) => c.system === 'ograja') || list[0];
    const before = (await api('/cad/' + target.id, rok)).data;
    const postsBefore = before.parts.filter((p) => p.kind === 'post').map((p) => p.part_id).sort();
    const h0 = before.parts.find((p) => p.kind === 'post').len_mm;
    const drawing0 = (await api('/drawings/' + target.drawing_id, rok)).data;
    const newH = Math.round((Number(drawing0.height_cm) || 110) - 10);
    restore = { drawing: drawing0 };

    let put = await api('/drawings/' + target.drawing_id, rok, 'PUT', {
      height_cm: newH, rev_note: 'test v344: višina za 10 cm nižja',
      ...(drawing0.status === 'izdan' ? { rev: Number(drawing0.rev) + 1 } : {}),
    });
    if (put.status === 409) {   // izdan načrt: potrebna nova revizija + razlog
      put = await api('/drawings/' + target.drawing_id, rok, 'PUT', {
        height_cm: newH, rev: Number(drawing0.rev) + 1, rev_note: 'test v344: nova revizija',
      });
    }
    assert.equal(put.status, 200, 'sprememba višine je uspela: ' + JSON.stringify(put.data).slice(0, 160));

    const staleList = (await api('/cad', rok)).data.items.find((c) => c.id === target.id);
    assert.equal(staleList.stale, true, 'po spremembi načrta je model označen kot zastarel');
    const staleDetail = (await api('/cad/' + target.id, rok)).data;
    assert.equal(staleDetail.derived.find((d) => d.kind === 'drawing').status, 'stale',
      'izpeljanka dobi status stale, dokler je ne obnovimo');
    assert.equal(staleDetail.parts.find((p) => p.kind === 'post').len_mm, h0,
      'zastareli model še ni preračunan (stare mere ostanejo vidne, ne nove)');

    const rb = await api('/cad/' + target.id + '/rebuild', rok, 'POST', {});
    assert.equal(rb.status, 200, 'rebuild uspe: ' + JSON.stringify(rb.data).slice(0, 160));
    const after = (await api('/cad/' + target.id, rok)).data;
    const postsAfter = after.parts.filter((p) => p.kind === 'post').map((p) => p.part_id).sort();
    assert.deepEqual(postsAfter, postsBefore, 'ID-ji stebrov preživijo spremembo višine');
    assert.equal(after.parts.find((p) => p.kind === 'post').len_mm, newH * 10,
      'mere stebrov se po spremembi prepišejo (' + newH + ' cm → ' + newH * 10 + ' mm)');
    const freshList = (await api('/cad', rok)).data.items.find((c) => c.id === target.id);
    assert.equal(freshList.stale, false, 'po rebuild model ni več zastarel');

    // ── 5. migracija je idempotentna ─────────────────────────────────────────
    const out = execFileSync('node', ['scripts/cad-migrate.js'], { cwd: ROOT, encoding: 'utf8' });
    assert(/novih 0/.test(out), 'drugi tek migracije ne doda elementov: ' + out.split('\n').slice(-2).join(' | '));
    assert(/odstranjenih 0/.test(out), 'drugi tek migracije ne briše elementov');
    assert(/nespremenjenih [1-9]/.test(out), 'elementi so prepoznani kot nespremenjeni');

    // ── 6. pravice ───────────────────────────────────────────────────────────
    assert.equal((await api('/cad', nina)).status, 200, 'prodaja vidi model');
    assert.equal((await api('/cad', igor)).status, 403, 'monter modela ne vidi');
    assert.equal((await api('/cad/' + target.id + '/rebuild', igor, 'POST', {})).status, 403,
      'monter modela ne more znova zgraditi');
    assert.equal((await api('/cad/999999', rok)).status, 404, 'neobstoječa konstrukcija = 404');

    assert.deepEqual(errs, [], 'brez napak v konzoli: ' + errs.join(' | '));
    console.log('✅ v3.44 (F0): kanonični model — nizi, elementi s stabilnimi ID-ji, zaznava zastarelosti, idempotentna migracija.');
  } finally {
    // ── povrni demo bazo v prvotno stanje ────────────────────────────────────
    // Mere se povrnejo z novo revizijo (izdanega načrta ni mogoče "od-revidirati" —
    // revizijska sled se ne prepisuje). Revizija zato ostane višja, geometrija pa
    // je enaka prvotni; pred izdajo demo bazo tako ali tako osveži demo-reset.
    if (restore) {
      const d = restore.drawing;
      const cur = (await api('/drawings/' + d.id, rok)).data;
      const back = await api('/drawings/' + d.id, rok, 'PUT', {
        height_cm: d.height_cm,
        rev: Number(cur.rev) + 1,
        rev_note: 'povrnitev mere po testu v344',
      });
      if (back.status !== 200) throw new Error('povrnitev risbe ni uspela: ' + JSON.stringify(back.data).slice(0, 160));
      const after = (await api('/drawings/' + d.id, rok)).data;
      if (Number(after.height_cm) !== Number(d.height_cm)) {
        throw new Error(`višina ni povrnjena: ${after.height_cm} ≠ ${d.height_cm}`);
      }
      const list = (await api('/cad', rok)).data.items || [];
      const c = list.find((x) => x.drawing_id === d.id);
      if (c) {
        const rb = await api('/cad/' + c.id + '/rebuild', rok, 'POST', {});
        if (rb.status !== 200) throw new Error('rebuild po povrnitvi ni uspel');
      }
    }
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
