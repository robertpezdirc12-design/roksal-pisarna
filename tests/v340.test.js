// v3.40: žig stanja na papirju (osnutek / z izjemami / potrjeno) in nespremenljiv
// posnetek izračuna ob izdaji — izvoz za delavnico bere posnetek, ne živih podatkov.
// Preverja: (1) strežnik shrani posnetek ob potrditvi, zavrne pomanjkljivega/prevelikega,
// (2) sprememba geometrije ali nova revizija počisti potrditev IN posnetek,
// (3) risba (SVG) nosi stanje »POTRJENO ZA IZDELAVO« / »NI POTRJENO …«,
// (4) lista razreza ima trak stanja, nalepke pa revizijo + stanje,
// (5) ko se cena medtem spremeni, izvoz ostane pri izdanem stanju in to napiše.
const { chromium } = require('playwright');
const assert = require('assert');
const crypto = require('crypto');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

async function call(path, token, method = 'GET', body) {
  const r = await fetch(BASE + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
const tag = crypto.randomBytes(4).toString('hex').toUpperCase();
const created = { clients: [], projects: [], drawings: [], measurements: [] };
let browser = null;

(async () => {
  const token = (await call('/auth/login', null, 'POST', { email: 'rok@roksal.si', password: 'demo123' })).data.token;
  assert(token, 'prijava ni uspela');
  try {
    const client = (await call('/clients', token, 'POST', {
      name: 'TEST ZIG ' + tag, email: 'zig-' + tag.toLowerCase() + '@primer.si',
    })).data;
    created.clients.push(client.id);
    const project = (await call('/projects', token, 'POST', {
      client_id: client.id, title: 'TEST žig ' + tag, status: 'izvajanje',
    })).data;
    created.projects.push(project.id);
    const drawing = (await call('/drawings', token, 'POST', {
      project_id: project.id, title: 'Žig ograja ' + tag, system: 'ograja',
      length_cm: 600, height_cm: 120, post_spacing: 130, post_size: 68,
      board_w: 140, board_gap: 8, board_dir: 'vzdolz', status: 'izdan',
      issued_at: '2026-12-01 09:00:00',
    })).data;
    created.drawings.push(drawing.id);

    // ── 1. posnetek ob potrditvi ────────────────────────────────────────────
    const bare = await call('/drawings/' + drawing.id + '/ready', token, 'POST', { skips: {} });
    assert.equal(bare.status, 201, JSON.stringify(bare));
    assert.equal(bare.data.snapshot, null, 'brez posnetka strežnik ne izmisli podatkov');
    let row = (await call('/drawings', token)).data.find((d) => d.id === drawing.id);
    assert.equal(row.snapshot || '', '', 'posnetka ni, če ga odjemalec ne pošlje');

    const badSnap = await call('/drawings/' + drawing.id + '/ready', token, 'POST', {
      skips: {}, snapshot: { rev: 1, model: { kosov: 3 } },
    });
    assert.equal(badSnap.status, 400, 'posnetek brez modela rezov je zavrnjen');
    assert(/pomanjkljiv/.test(badSnap.data.error), 'razlog je povedan');

    const bigSnap = await call('/drawings/' + drawing.id + '/ready', token, 'POST', {
      skips: {}, snapshot: { rev: 1, model: { bars: { x: 'y'.repeat(400001) } } },
    });
    assert.equal(bigSnap.status, 413, 'prevelik posnetek je zavrnjen');

    const withSnap = await call('/drawings/' + drawing.id + '/ready', token, 'POST', {
      skips: { izmera: 'merjeno na papirju' },
      snapshot: { rev: 1, model: { bars: { deska140: { barsCount: 5 } }, piecesCount: 12 } },
    });
    assert.equal(withSnap.status, 201, JSON.stringify(withSnap));
    assert(withSnap.data.snapshot && withSnap.data.snapshot.at, 'strežnik zabeleži kdaj');
    row = (await call('/drawings', token)).data.find((d) => d.id === drawing.id);
    assert(/piecesCount/.test(row.snapshot || ''), 'posnetek je shranjen na načrtu');

    // nova revizija razveljavi potrditev in posnetek
    const rev = await call('/drawings/' + drawing.id, token, 'PUT', {
      length_cm: 650, rev: 2, rev_note: 'korekcija po ogledu',
    });
    assert.equal(rev.status, 200, JSON.stringify(rev));
    row = (await call('/drawings', token)).data.find((d) => d.id === drawing.id);
    assert.equal(row.ready || '', '', 'nova revizija počisti potrditev');
    assert.equal(row.snapshot || '', '', 'nova revizija počisti tudi posnetek');

    // izmera + izdaja, da so vse točke izpolnjene
    // v3.76: izmera mora povedati VIR vsake kritične mere — brez vira je mera
    // »ni zabeležen« in kontrolni seznam je ne šteje kot izmerjeno.
    const meas = (await call('/measurements', token, 'POST', {
      project_id: project.id, title: 'Izmera za žig ' + tag, length_cm: 650, height_cm: 120,
      system: 'ograja', accuracy_pct: 0.8, checked_at: '2026-12-01',
      payload: JSON.stringify({ dims: { system: 'ograja', length_cm: 650, height_cm: 120 }, sources: { length_cm: 'rocno', height_cm: 'rocno' } }),
    })).data;
    created.measurements.push(meas.id);
    await call('/drawings/' + drawing.id, token, 'PUT', { issued_at: '2026-12-01 10:00:00' });

    // ── 2. UI ───────────────────────────────────────────────────────────────
    browser = await chromium.launch();
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 980 } })).newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message)));
    await page.goto(BASE, { waitUntil: 'networkidle' });
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
      await page.waitForTimeout(1800);
    }
    await page.goto(BASE + '/#/workshop', { waitUntil: 'networkidle' });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(1800);

    // risba še ni potrjena → na papirju piše, da ni
    const beforeState = await page.evaluate((id) => {
      const d = (S.data.drawings || []).find((x) => Number(x.id) === Number(id));
      const svg = buildWorkshopSvg(d, wsCompute(d), {});
      return { svg: /NI POTRJENO ZA IZDELAVO/.test(svg) && !/POTRJENO ZA IZDELAVO\b/.test(svg.replace(/NI POTRJENO ZA IZDELAVO/g, '')),
        paper: wsPaperState(d, wsCompute(d)).kind };
    }, drawing.id);
    assert.equal(beforeState.paper, 'draft', 'še ni potrjeno');
    assert.equal(beforeState.svg, true, 'risba izdanega, a nepotrjenega načrta nosi opozorilo');

    // potrditev skozi UI (brez izjem, ker so vse točke izpolnjene)
    const card = page.locator('.measure-card', { hasText: 'Žig ograja ' + tag }).first();
    assert.equal(await card.count(), 1, 'testni načrt je v delavnici');
    await card.locator('[data-sheet]').first().click();
    await page.waitForTimeout(1200);
    await page.locator('#ws-ready').click();        // odpri kontrolni seznam
    await page.waitForTimeout(900);
    assert(await page.locator('#ws-ready-save').count(), 'kontrolni seznam se odpre');
    const missingInputs = await page.locator('[data-rk-input]').count();
    assert.equal(missingInputs, 0, 'vse točke so izpolnjene — ni vnosov za izjeme');
    await page.locator('#ws-ready-save').click();
    await page.waitForTimeout(1800);

    row = (await call('/drawings', token)).data.find((d) => d.id === drawing.id);
    assert(/izmera|skips/.test(row.ready || ''), 'potrditev se shrani');
    assert(/bars/.test(row.snapshot || ''), 'ob potrditvi se shrani posnetek izračuna');
    const snapRev = JSON.parse(row.snapshot).rev;
    assert.equal(snapRev, 2, 'posnetek velja za revizijo, ki je bila potrjena');

    // risba po potrditvi
    const afterState = await page.evaluate((id) => {
      const d = (S.data.drawings || []).find((x) => Number(x.id) === Number(id));
      const svg = buildWorkshopSvg(d, wsCompute(d), {});
      const st = wsPaperState(d, wsCompute(d));
      return { ok: /POTRJENO ZA IZDELAVO/.test(svg), kind: st.kind, title: st.title,
        snap: !!wsSnapshot(d), short: wsPaperShort(d, wsCompute(d)) };
    }, drawing.id);
    assert.equal(afterState.kind, 'ok', 'stanje je »potrjeno«');
    assert.equal(afterState.ok, true, 'risba nosi žig POTRJENO ZA IZDELAVO');
    assert.equal(afterState.snap, true, 'posnetek je viden odjemalcu');
    assert(/POTRJENO/.test(afterState.short), 'kratka oznaka za nalepke: ' + afterState.short);

    // lista razreza: trak stanja + nalepke z revizijo in stanjem
    await page.goto(BASE + '/#/workshop', { waitUntil: 'networkidle' });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(1800);
    await page.locator('.measure-card', { hasText: 'Žig ograja ' + tag }).first().locator('[data-sheet]').first().click();
    await page.waitForTimeout(1200);
    const pop = page.context().waitForEvent('page');
    await page.locator('#ws-cut').click();
    const w = await pop;
    await w.waitForLoadState('domcontentloaded');
    await w.waitForTimeout(700);
    const sheetHtml = await w.content();
    const sheetTxt = await w.locator('body').innerText();
    assert(/stamp-ok/.test(sheetHtml), 'trak stanja je zelen');
    assert(/POTRJENO ZA IZDELAVO/.test(sheetTxt), 'na listu piše, da je potrjeno');
    assert(/podatki iz posnetka ob potrditvi/.test(sheetTxt), 'list pove, da je iz posnetka');
    const lbl = await w.locator('.lbl-meta').first().innerText();
    assert(/R2 · POTRJENO ZA IZDELAVO/.test(lbl), 'nalepka nosi revizijo in stanje: ' + lbl);
    await w.close();

    // stanje z izjemami (rumeno): ista potrditev, a z obrazloženimi izjemami
    const skipState = await page.evaluate((id) => {
      const d = (S.data.drawings || []).find((x) => Number(x.id) === Number(id));
      const d2 = Object.assign({}, d, {
        ready: JSON.stringify({ at: '2026-12-01T10:00:00Z', by: 'Rok', skips: { izmera: 'merjeno na papirju' } }),
      });
      const m2 = wsCompute(d2);
      const st = wsPaperState(d2, m2);
      return { kind: st.kind, title: st.title, lines: st.lines.join(' | '),
        svg: buildWorkshopSvg(d2, m2, {}).includes('POTRJENO Z IZJEMAMI'),
        short: wsPaperShort(d2, m2) };
    }, drawing.id);
    assert.equal(skipState.kind, 'skip', 'z izjemami je svoje stanje');
    assert(/POTRJENO Z IZJEMAMI · R2/.test(skipState.title), skipState.title);
    assert(/izmera \(merjeno na papirju\)/.test(skipState.lines), 'izjema in razlog sta na papirju');
    assert.equal(skipState.svg, true, 'risba z izjemo je rumena, ne zelena');
    assert(/POTRJENO Z IZJEMAMI/.test(skipState.short), 'nalepka z izjemo: ' + skipState.short);

    // ── 3. cena se medtem spremeni → izvoz ostane pri izdanem stanju ───────
    const drift = await page.evaluate(async (id) => {
      // posnemamo spremembo cenika (v v3.41 bodo cene v nastavitvah, ne v kodi)
      WS_P.deska140.eurM = WS_P.deska140.eurM + 10;
      const d = (S.data.drawings || []).find((x) => Number(x.id) === Number(id));
      const live = wsCompute(d);
      const ex = wsExportModel(d, live);
      return { drift: wsModelDrift(ex.snap.model, live), source: ex.source,
        snapParts: ex.snap.model.parts, liveParts: live.parts };
    }, drawing.id);
    assert.equal(drift.source, 'snapshot', 'izvoz uporabi posnetek');
    assert(drift.drift.length > 0, 'razlika je zaznana: ' + JSON.stringify(drift.drift));
    assert.equal(drift.snapParts < drift.liveParts, true, 'izdano stanje ima staro (nižjo) ceno');

    // znova odpri predogled: opozorilo v modalu in trak na listu
    await page.locator('.modal button[data-close]').first().click();
    await page.waitForTimeout(500);
    await page.locator('.measure-card', { hasText: 'Žig ograja ' + tag }).first().locator('[data-sheet]').first().click();
    await page.waitForTimeout(1200);
    const modalTxt = await page.locator('.modal').first().innerText();
    assert(/Podatki so se od izdaje spremenili/.test(modalTxt), 'predogled opozori na razliko');
    const pop2 = page.context().waitForEvent('page');
    await page.locator('#ws-cut').click();
    const w2 = await pop2;
    await w2.waitForLoadState('domcontentloaded');
    await w2.waitForTimeout(700);
    const driftTxt = await w2.locator('.drift').innerText().catch(() => '');
    assert(/Material/.test(driftTxt) && /izdano \d+ → zdaj \d+/.test(driftTxt),
      'list pove, kaj se je spremenilo: ' + driftTxt.slice(0, 90));
    assert(/iz izdanega stanja/.test(driftTxt), 'in da lista velja za izdano stanje');
    await w2.close();
    await page.locator('.modal button[data-close]').first().click();
    await page.waitForTimeout(400);

    // ── 4. CSV in Excel nosita stanje ──────────────────────────────────────
    const csvOk = await page.evaluate((id) => {
      const d = (S.data.drawings || []).find((x) => Number(x.id) === Number(id));
      const live = wsCompute(d);
      const ex = wsExportModel(d, live);
      let out = '';
      const orig = Blob;
      // ujamemo vsebino namesto prenosa
      window.Blob = function (parts) { out = String(parts[0] || ''); return new orig(parts); };
      wsDownloadCsv(d, ex.model, { snap: ex.snap, drift: wsModelDrift(ex.snap.model, live) });
      window.Blob = orig;
      return out;
    }, drawing.id);
    assert(/Stanje/.test(csvOk) && /POTRJENO/.test(csvOk), 'CSV vsebuje stanje');
    assert(/posnetek ob potrditvi/.test(csvOk), 'CSV pove, od kod so številke');
    assert(/Sprememba od izdaje/.test(csvOk), 'CSV navede razliko od izdaje');

    assert.equal(errs.length, 0, 'brez napak v konzoli: ' + errs.join('; '));
    console.log('✅ v3.40: žig stanja na papirju, posnetek ob izdaji in opozorilo na spremembo.');
  } finally {
    if (browser) await browser.close();
    for (const id of created.drawings) await call('/drawings/' + id, token, 'DELETE');
    for (const id of created.measurements) await call('/measurements/' + id, token, 'DELETE');
    for (const id of created.projects) await call('/projects/' + id, token, 'DELETE');
    for (const id of created.clients) await call('/clients/' + id, token, 'DELETE');
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
