// v3.76: vsaka kritična mera pove svoj vir — in privzeta/ocenjena mera ne
// sprosti izdelave (issue #2, §8: »nikoli ne izmišljuj gotovosti«).
//
// Prej je kontrolni seznam preveril le, ali za naročilo obstaja KAKA izmera.
// Zdaj preveri, ali imata dolžina in višina zabeležen vir, ki ni privzetek in
// ni ocena; privzetek se v dokumentih izpiše kot »ni izmerjeno«.
const { chromium } = require('playwright');
const assert = require('assert');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const tag = 'V376-' + Date.now().toString().slice(-6);

async function call(p, token, method = 'GET', body) {
  const r = await fetch(BASE + '/api' + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await r.text();
  let data = null;
  try { data = JSON.parse(text); } catch (e) { data = null; }
  return { status: r.status, data, text };
}

(async () => {
  const rok = (await call('/auth/login', null, 'POST', { email: 'rok@roksal.si', password: 'demo123' })).data.token;
  const igor = (await call('/auth/login', null, 'POST', { email: 'igor@roksal.si', password: 'demo123' })).data.token;
  assert(rok && igor, 'prijavi delujeta');
  const created = { clients: [], projects: [], drawings: [], measurements: [] };
  const browser = await chromium.launch();
  try {
    const client = (await call('/clients', rok, 'POST', { name: 'TEST VIR MER ' + tag, email: 'vir-' + tag.toLowerCase() + '@primer.si' })).data;
    created.clients.push(client.id);
    const project = (await call('/projects', rok, 'POST', { client_id: client.id, title: 'TEST vir mer ' + tag, status: 'izvajanje' })).data;
    created.projects.push(project.id);

    // izmera z zabeleženim virom: dolžina ročno (meter), višina s fotografije
    const meas = (await call('/measurements', rok, 'POST', {
      project_id: project.id, title: 'Izmera ' + tag, length_cm: 640, height_cm: 118,
      system: 'ograja', accuracy_pct: 0.9, checked_at: '2026-12-01',
      payload: JSON.stringify({ dims: { system: 'ograja', length_cm: 640, height_cm: 118 }, sources: { length_cm: 'rocno', height_cm: 'foto' } }),
    })).data;
    created.measurements.push(meas.id);

    const drawing = (await call('/drawings', rok, 'POST', {
      project_id: project.id, measurement_id: meas.id, title: 'Ograja vir ' + tag, system: 'ograja',
      length_cm: 640, height_cm: 118, post_spacing: 120, post_size: 68, board_w: 140, board_gap: 8,
      board_dir: 'vzdolz', status: 'izdan', issued_at: '2026-12-01 09:00:00',
    })).data;
    created.drawings.push(drawing.id);

    const page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message)));
    await page.goto(BASE);
    await page.fill('#email', 'rok@roksal.si');
    await page.fill('#password', 'demo123');
    await page.click('#login-btn');
    await page.waitForSelector('#sidebar');

    // ── 1. zabeležen vir je viden in šteje ────────────────────────────────
    const withSrc = await page.evaluate(async (id) => {
      await loadResource('drawings', true); await loadResource('measurements', true);
      const d = (S.data.drawings || []).find((x) => Number(x.id) === Number(id));
      const m = wsCompute(d);
      const txt = document.querySelector('#view');
      const spec = wsSpecHtml(Object.assign({}, d, { rev: 1 }), m, {});
      const cut = wsCutSheetHtml(Object.assign({}, d), m, {});
      const norm = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/[\s\u00a0]+/g, ' ');
      return {
        mere: wsMereText(d), check: (wsReadyChecks(d, m) || []).find((c) => c.key === 'izmera'),
        spec: norm(spec).slice(0, 8000), cut: norm(cut).slice(0, 8000), _txt: !!txt,
      };
    }, drawing.id);
    assert(withSrc.check.ok, 'zabeležen vir šteje kot izmerjeno: ' + JSON.stringify(withSrc.check));
    assert(/ročni vnos/.test(withSrc.mere.text), 'dolžina pove vir: ' + withSrc.mere.text);
    assert(/s fotografije/.test(withSrc.mere.text), 'višina pove vir: ' + withSrc.mere.text);
    assert(/kontrolna mera ±0,9 %/.test(withSrc.mere.text), 'kontrolna mera je navedena: ' + withSrc.mere.text);
    assert(/Vir mer/.test(withSrc.spec), 'pregled izračuna ima vrstico Vir mer');
    assert(/Mere:/.test(withSrc.cut), 'lista razreza ima vrstico Mere');
    console.log('  vir zabeležen: ' + withSrc.mere.text);

    // ── 2. privzeta mera ne sprosti izdelave in se ne skriva ─────────────
    await call('/measurements/' + meas.id, rok, 'PUT', {
      payload: JSON.stringify({ dims: { system: 'ograja', length_cm: 640, height_cm: 118 }, sources: { length_cm: 'rocno', height_cm: 'privzeto' } }),
    });
    const def = await page.evaluate(async (id) => {
      await loadResource('measurements', true); await loadResource('drawings', true);
      const d = (S.data.drawings || []).find((x) => Number(x.id) === Number(id));
      const m = wsCompute(d);
      const norm = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/[\s\u00a0]+/g, ' ');
      return { mere: wsMereText(d), check: (wsReadyChecks(d, m) || []).find((c) => c.key === 'izmera'),
        cut: norm(wsCutSheetHtml(Object.assign({}, d), m, {})).slice(0, 8000) };
    }, drawing.id);
    assert.equal(def.check.ok, false, 'privzeta višina pomeni »ni pripravljeno«');
    assert(/višina/.test(def.check.detail), 'preverjanje pove, katera mera ni izmerjena: ' + def.check.detail);
    assert(/privzeto \(ni izmerjeno\)/.test(def.mere.text), 'vir pove, da je privzeto: ' + def.mere.text);
    assert(/ni izmerjeno: višina/.test(def.cut), 'lista razreza opozori: ' + (def.cut.match(/Mere:[^|]{0,160}/) || [''])[0]);
    console.log('  privzeta mera: ' + def.check.detail);

    // ── 3. izjema z razlogom je mogoča in se zabeleži ────────────────────
    const noReason = await call('/drawings/' + drawing.id + '/ready', rok, 'POST', { skips: { izmera: '' } });
    assert.equal(noReason.status, 400, 'izjema brez razloga je zavrnjena');
    const skipped = await call('/drawings/' + drawing.id + '/ready', rok, 'POST', { skips: { izmera: 'višina izmerjena na papirju, preveril monter' } });
    assert.equal(skipped.status, 201, JSON.stringify(skipped).slice(0, 200));
    const skippedCheck = await page.evaluate(async (id) => {
      await loadResource('drawings', true); await loadResource('measurements', true);
      const d = (S.data.drawings || []).find((x) => Number(x.id) === Number(id));
      const c = (wsReadyChecks(d, wsCompute(d)) || []).find((x) => x.key === 'izmera');
      return { ok: c.ok, skipped: c.skipped, reason: c.reason };
    }, drawing.id);
    assert.equal(skippedCheck.skipped, true, 'izjema je zabeležena');
    assert(/papirju/.test(skippedCheck.reason), 'razlog je shranjen: ' + skippedCheck.reason);
    console.log('  izjema z razlogom: ' + skippedCheck.reason);

    // ── 4. teren: zajem zabeleži vir tudi za razmik in širino ────────────
    const field = await (await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } })).newPage();
    await field.goto(BASE);
    await field.fill('#email', 'igor@roksal.si');
    await field.fill('#password', 'demo123');
    await field.click('#login-btn');
    await field.waitForSelector('#sidebar');
    await field.evaluate(() => { location.hash = '#/capture'; });
    await field.waitForSelector('#cap-save');
    await field.locator('[data-step="1"]').first().click();
    await field.locator('#cap-length').fill('512');
    await field.locator('#cap-height').fill('124');
    await field.locator('#cap-post').fill('140');
    await field.locator('#cap-gap').fill('6');
    await field.locator('[data-step="2"]').first().click();
    const sources = await field.evaluate(() => ({ ...CAP.sources }));
    assert.equal(sources.length_cm, 'rocno', 'dolžina ima vir');
    assert.equal(sources.height_cm, 'rocno', 'višina ima vir');
    assert.equal(sources.post_spacing, 'rocno', 'razmik stebrov ima vir: ' + JSON.stringify(sources));
    assert.equal(sources.board_gap, 'rocno', 'reža ima vir: ' + JSON.stringify(sources));
    assert(!sources.board_w, 'nespremenjena širina deske ostane privzeta (vira ne potrjujemo)');
    console.log('  teren: viri ' + JSON.stringify(sources));
    assert.deepEqual(errs, [], 'brez napak v konzoli: ' + errs.join('; '));
    console.log('✅ v3.76: vsaka kritična mera pove svoj vir; privzeta mera ne sprosti izdelave, izjema z razlogom pa je mogoča.');
  } finally {
    for (const id of created.drawings) await call('/drawings/' + id, rok, 'DELETE').catch(() => {});
    for (const id of created.measurements) await call('/measurements/' + id, rok, 'DELETE').catch(() => {});
    for (const id of created.projects) await call('/projects/' + id, rok, 'DELETE').catch(() => {});
    for (const id of created.clients) await call('/clients/' + id, rok, 'DELETE').catch(() => {});
    await browser.close();
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
