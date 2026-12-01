// v3.46 (F2): 3D pogled iz modela.
//
// Kaj preverja in zakaj tako:
//  1. 3D ni svoja geometrija. Scena se sestavi iz generatorja, po katerem se
//     riše 2D, zato mora veljati: stebri v 3D = stebri na risbi, kosi deske v 3D
//     = kosi v razrezu, letve = kosi letve, nosilci = nosilci na risbi. Če bi se
//     3D računal po svoje (kot prva različica, ki je fasadi izmislila 25
//     stebrov), bi stranka videla drugačno konstrukcijo kot izvajalec.
//  2. Zastarel model: scena ostane pri starih merah in to pove — ne pokaže
//     tiho novih. Po `rebuild` se spremeni skupaj z risbo.
//  3. Pravice: monterja scena ne zanima (in je ne vidi), prodaja jo vidi.
//  4. V brskalniku: gumb »3D predogled« v pogledu revizij nariše model, meta pa
//     pove, da gre za model (in katera revizija).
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
const countCuts = (cad, key) => (cad.parts || []).filter((p) => p.kind === 'cut' && p.profile_key === key).length;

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
    execFileSync('node', ['scripts/cad-migrate.js'], { cwd: ROOT, encoding: 'utf8' });

    // ── 1. 3D = 2D = razrez, za vsako konstrukcijo ───────────────────────────
    const list = (await api('/cad', rok)).data.items;
    assert(list.length >= 3, 'demo ima vsaj 3 konstrukcije: ' + list.length);
    for (const c of list) {
      const cad = (await api('/cad/' + c.id, rok)).data;
      const scene = await api('/cad/' + c.id + '/scene', rok);
      assert.equal(scene.status, 200, `scena ${c.id} je na voljo: ` + JSON.stringify(scene.data).slice(0, 140));
      const s = scene.data;
      assert(Array.isArray(s.boxes) && s.boxes.length > 0, `scena ${c.id} ima škatle: ` + s.boxes.length);
      assert.equal(s.rev, cad.construction.rev, `scena ${c.id} je iz revizije modela`);
      assert.equal(s.stale, false, `scena ${c.id}: model ni zastarel`);
      assert(s.extent.w > 0 && s.extent.h > 0, `scena ${c.id} ima razpon (${JSON.stringify(s.extent)})`);

      const posts = cad.parts.filter((p) => p.kind === 'post').length;
      assert.equal(s.counts.posts, posts, `stebri: 3D ${s.counts.posts} = risba ${posts} (konstrukcija ${c.id})`);
      assert.equal(s.counts.boards, countCuts(cad, 'deska140'),
        `deske: 3D ${s.counts.boards} = razrez ${countCuts(cad, 'deska140')} (konstrukcija ${c.id})`);
      assert.equal(s.counts.rails, countCuts(cad, 'letva60'),
        `letve: 3D ${s.counts.rails} = razrez ${countCuts(cad, 'letva60')} (konstrukcija ${c.id})`);
      assert(s.boxes.every((b) => Math.abs(b.w) < 60 && Math.abs(b.h) < 60 && Math.abs(b.d) < 60),
        `nobena škatla ni nesmiselno velika (konstrukcija ${c.id})`);
      assert(/pritrdila so v kosovnici/.test(s.note), 'scena pove, kaj ne prikaže');
    }
    console.log(`  3D = 2D = razrez za ${list.length} konstrukcij`);

    // ── 2. zastarel model ne pokaže novih mer ────────────────────────────────
    const target = list.find((c) => c.system === 'ograja' && c.drawing_id);
    const drawing0 = (await api('/drawings/' + target.drawing_id, rok)).data;
    restore = { drawing: drawing0, construction: target };
    const before = (await api('/cad/' + target.id + '/scene', rok)).data;
    const newH = Number(drawing0.height_cm) === 130 ? 110 : 130;

    // izdan načrt zahteva novo revizijo z razlogom — pošljemo jo vedno, da je
    // preizkus enak za osnutek in za izdan načrt
    const put = await api('/drawings/' + target.drawing_id, rok, 'PUT', {
      height_cm: newH, rev: Number(drawing0.rev) + 1, rev_note: 'test v346: nova revizija',
    });
    assert.equal(put.status, 200, 'višina na risbi je spremenjena: ' + JSON.stringify(put.data).slice(0, 140));

    const staleScene = (await api('/cad/' + target.id + '/scene', rok)).data;
    assert.equal(staleScene.stale, true, 'zastarel model je v sceni označen');
    assert.deepEqual(staleScene.boxes, before.boxes, 'zastarela scena ostane pri starih merah (ne pokaže novih tiho)');
    assert.equal(staleScene.extent.h, before.extent.h, 'višina v 3D se ne spremeni, dokler model ni obnovljen');

    const rb = await api('/cad/' + target.id + '/rebuild', rok, 'POST', {});
    assert.equal(rb.status, 200, 'rebuild uspe');
    const fresh = (await api('/cad/' + target.id + '/scene', rok)).data;
    assert.equal(fresh.stale, false, 'po rebuild scena ni več zastarela');
    assert.equal(fresh.rev, before.rev + 1, 'scena gre na novo revizijo skupaj z risbo');
    assert.notEqual(fresh.extent.h, before.extent.h, `višina v 3D se po obnovi spremeni (${before.extent.h} → ${fresh.extent.h})`);
    const cadFresh = (await api('/cad/' + target.id, rok)).data;
    assert.equal(fresh.counts.posts, cadFresh.parts.filter((p) => p.kind === 'post').length,
      'tudi po obnovi se stebri v 3D ujemajo z modelom');
    console.log(`  zastarelost: ${before.extent.h} m → ${fresh.extent.h} m, rev ${before.rev} → ${fresh.rev}`);

    // ── 3. pravice ──────────────────────────────────────────────────────────
    assert.equal((await api('/cad/' + target.id + '/scene', nina)).status, 200, 'prodaja sceno vidi');
    assert.equal((await api('/cad/' + target.id + '/scene', igor)).status, 403, 'monter scene ne vidi');
    assert.equal((await api('/cad/999999/scene', rok)).status, 404, 'neobstoječa konstrukcija = 404');

    // ── 4. v brskalniku ─────────────────────────────────────────────────────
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
    // poiščemo ponudbo, ki je res povezana z risbo — drugače 3D nima česa
    // prikazati in bi preizkus meril napačno stvar (v CI je vrstni red drugačen)
    const drawings = (await api('/drawings', rok)).data.items
      || (await api('/drawings', rok)).data || [];
    const drawingIds = new Set(drawings.map((d) => d.id));
    const quotes = (await api('/quotes', rok)).data.items
      || (await api('/quotes', rok)).data || [];
    const q = quotes.find((x) => (x.drawing_id && drawingIds.has(Number(x.drawing_id)))
      || (x.project_id && drawings.some((d) => d.project_id === x.project_id)));
    assert(q, 'demo ima ponudbo, povezano z risbo');
    const revBtn = page.locator(`[data-revs="${q.id}"]`);
    assert(await revBtn.count(), 'na seznamu ponudb je gumb za revizije (ponudba ' + q.number + ')');
    await revBtn.first().click();
    await page.waitForTimeout(900);
    const btn3d = page.locator('#rev-3d');
    assert(await btn3d.count(), 'v pogledu revizij je gumb 3D predogled');
    await btn3d.first().click();
    const metaEl = page.locator('#v3-office-meta');
    await metaEl.waitFor({ timeout: 12000 });
    await page.waitForTimeout(1500);
    const meta = await metaEl.innerText();
    assert(/model R\d+/.test(meta), 'meta pove, da je 3D iz modela: ' + meta.slice(0, 120));
    // platno mora biti res narisano, ne prazno
    const painted = await page.evaluate(() => {
      const c = document.querySelector('#v3-office');
      if (!c) return 0;
      const g = c.getContext('2d');
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4 * 97) if (d[i] > 0) n++;
      return n;
    });
    assert(painted > 100, '3D je narisan (pobarvane pike: ' + painted + ')');
    console.log('  v brskalniku: ' + meta.slice(0, 80) + '…');

    assert.deepEqual(errs, [], 'brez napak v konzoli: ' + errs.join(' | '));
    console.log('✅ v3.46 (F2): 3D iz modela — ista revizija kot 2D, ista števila kot razrez, zastarelost poštena.');
  } finally {
    if (restore) {
      const d = restore.drawing;
      const cur = (await api('/drawings/' + d.id, rok)).data;
      const back = await api('/drawings/' + d.id, rok, 'PUT', {
        height_cm: d.height_cm, rev: Number(cur.rev) + 1, rev_note: 'povrnitev mere po testu v346',
      });
      if (back.status !== 200) throw new Error('povrnitev risbe ni uspela: ' + JSON.stringify(back.data).slice(0, 160));
      const list = (await api('/cad', rok)).data.items || [];
      const c = list.find((x) => x.drawing_id === d.id);
      if (c) await api('/cad/' + c.id + '/rebuild', rok, 'POST', {});
    }
    await browser.close();
  }
})().catch((e) => { console.error('v346 FAIL:', e.message); process.exit(1); });
