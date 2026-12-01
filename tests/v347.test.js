// v3.47 (F3a): orodja nad modelom — predogled, uporaba, razveljavitev.
//
// Kaj preverja in zakaj tako:
//  1. PREDOGLED NIČ NE ZAPIŠE. Orodje, ki ga človek samo pogleda, ne sme
//     spremeniti risbe — sicer predogled ni predogled.
//  2. MEJE IN NAPACEN VNOS so zavrnjeni (dolžina 99.999 cm, neznan parameter,
//     neznano orodje) in risba ostane nedotaknjena.
//  3. UPORABA zapiše novo revizijo z razlogom, model se zgradi znova in
//     kosovnica se spremeni skupaj z njim.
//  4. RAZVELJAVITEV vrne prejšnje mere — z novo revizijo, ker se revizijska
//     sled ne prepisuje — in korak označi kot razveljavljen; druga razveljavitev
//     istega koraka ne gre (409).
//  5. ZASTARELA PODLAGA (base_rev) je zavrnjena: orodje ne sme prepisati tuje
//     spremembe, ki je nastala med predogledom in potrditvijo.
//  6. Pravice: monter orodij ne uporablja; branje (predogled, kosovnica,
//     zgodovina) mu je dovoljeno toliko kot model sam (403).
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
    execFileSync('node', ['scripts/cad-migrate.js'], { cwd: ROOT, encoding: 'utf8' });

    const list = (await api('/cad', rok)).data.items;
    const con = list.find((c) => c.system === 'ograja' && c.drawing_id);
    assert(con, 'demo ima ograjo z risbo');
    const d0 = (await api('/drawings/' + con.drawing_id, rok)).data;
    restore = { drawing: d0, construction: con };
    const startRev = Number(d0.rev) || 1;
    const h0 = Number(d0.height_cm);
    const newH = h0 === 130 ? 110 : 130;

    // ── 1. predogled nič ne zapiše ───────────────────────────────────────────
    const prev = await api('/cad/' + con.id + '/preview', rok, 'POST', { tool: 'set_parameter', args: { field: 'height_cm', value: newH } });
    assert.equal(prev.status, 200, 'predogled je na voljo: ' + JSON.stringify(prev.data).slice(0, 140));
    assert.equal(prev.data.valid, true, 'predlog je veljaven');
    assert.deepEqual(prev.data.diff.map((x) => x.field), ['height_cm'], 'predogled pove, kaj bi se spremenilo');
    assert.equal(prev.data.before.rev, startRev, 'predogled navede podlago (revizijo)');
    assert.equal(prev.data.base_rev, startRev, 'predogled pove revizijo podlage');
    assert.equal(prev.data.after.rev, startRev + 1, 'predogled pove, da bi šla sprememba v novo revizijo');
    const dAfterPreview = (await api('/drawings/' + con.drawing_id, rok)).data;
    assert.equal(Number(dAfterPreview.rev), startRev, 'predogled revizije ni spremenil');
    assert.equal(Number(dAfterPreview.height_cm), h0, 'predogled višine ni spremenil');
    console.log(`  predogled: ${prev.data.before.cuts} kosov → ${prev.data.after.cuts} kosov, ${prev.data.before.eur} € → ${prev.data.after.eur} €`);

    // ── 2. meje in napake ───────────────────────────────────────────────────
    const tooBig = await api('/cad/' + con.id + '/preview', rok, 'POST', { tool: 'set_parameter', args: { field: 'length_cm', value: 99999 } });
    assert.equal(tooBig.data.valid, false, 'prevelika dolžina je neveljavna');
    assert(/meja/.test(JSON.stringify(tooBig.data.errors)), 'sporočilo pove meje: ' + JSON.stringify(tooBig.data.errors));
    const noField = await api('/cad/' + con.id + '/preview', rok, 'POST', { tool: 'set_parameter', args: { field: 'barva', value: 1 } });
    assert.equal(noField.data.valid, false, 'neznan parameter je zavrnjen');
    const noTool = await api('/cad/' + con.id + '/preview', rok, 'POST', { tool: 'teleport', args: {} });
    assert.equal(noTool.data.valid, false, 'neznano orodje je zavrnjeno');
    const badApply = await api('/cad/' + con.id + '/apply', rok, 'POST', { tool: 'set_parameter', args: { field: 'length_cm', value: 99999 }, base_rev: startRev });
    assert.equal(badApply.status, 400, 'neveljavnega predloga ni mogoče uporabiti');
    assert.equal(Number((await api('/drawings/' + con.drawing_id, rok)).data.rev), startRev, 'zavrnjena uporaba revizije ne spremeni');

    // ── 3. uporaba ──────────────────────────────────────────────────────────
    const apply = await api('/cad/' + con.id + '/apply', rok, 'POST', {
      tool: 'set_parameter', args: { field: 'height_cm', value: newH }, base_rev: startRev, note: 'test v347',
    });
    assert.equal(apply.status, 200, 'uporaba uspe: ' + JSON.stringify(apply.data).slice(0, 160));
    assert.equal(apply.data.rev, startRev + 1, 'sprememba gre v novo revizijo');
    const dApplied = (await api('/drawings/' + con.drawing_id, rok)).data;
    assert.equal(Number(dApplied.height_cm), newH, 'višina je na risbi');
    assert(/orodje Nastavi parameter/.test(String(dApplied.rev_note)), 'revizija ima razlog: ' + dApplied.rev_note);
    const cadAfter = (await api('/cad/' + con.id, rok)).data;
    assert.equal(cadAfter.construction.stale, false, 'model je po uporabi svež (zgrajen znova)');
    assert.equal(cadAfter.construction.rev, startRev + 1, 'model je na novi reviziji');
    const post = cadAfter.parts.find((p) => p.kind === 'post');
    assert.equal(post.len_mm, newH * 10, 'mere stebrov v modelu so nove (' + post.len_mm + ' mm)');

    const bom = await api('/cad/' + con.id + '/bom', rok);
    assert.equal(bom.status, 200, 'kosovnica je na voljo');
    assert(bom.data.rows.length > 0, 'kosovnica ima vrstice (' + bom.data.rows.length + ')');
    assert(bom.data.total_eur > 0, 'kosovnica ima ceno (' + bom.data.total_eur + ' €)');
    assert(bom.data.rows.every((r) => r.code && r.unit), 'vsaka vrstica ima oznako in enoto');

    const hist = (await api('/cad/' + con.id + '/tools', rok)).data.items;
    assert(hist.length >= 1 && hist[0].tool === 'set_parameter' && hist[0].status === 'applied', 'zgodovina orodij zabeleži korak');
    const runId = hist[0].id;

    // ── 5. zastarela podlaga ────────────────────────────────────────────────
    const staleBase = await api('/cad/' + con.id + '/apply', rok, 'POST', {
      tool: 'set_parameter', args: { field: 'height_cm', value: newH }, base_rev: startRev,
    });
    assert.equal(staleBase.status, 409, 'uporaba s staro podlago je zavrnjena');
    assert.equal(Number((await api('/drawings/' + con.drawing_id, rok)).data.rev), startRev + 1, 'zavrnjena uporaba revizije ne spremeni');

    // ── 4. razveljavitev ────────────────────────────────────────────────────
    const undo = await api('/cad/' + con.id + '/tool/' + runId + '/undo', rok, 'POST', {});
    assert.equal(undo.status, 200, 'razveljavitev uspe: ' + JSON.stringify(undo.data).slice(0, 140));
    const dBack = (await api('/drawings/' + con.drawing_id, rok)).data;
    assert.equal(Number(dBack.height_cm), h0, 'mere so povrnjene (' + dBack.height_cm + ' cm)');
    assert.equal(Number(dBack.rev), startRev + 2, 'razveljavitev je nova revizija, ne prepis');
    assert(/razveljavitev orodja/.test(String(dBack.rev_note)), 'razlog pove, da gre za razveljavitev');
    const cadBack = (await api('/cad/' + con.id, rok)).data;
    assert.equal(cadBack.parts.find((p) => p.kind === 'post').len_mm, h0 * 10, 'model je znova na starih merah');
    const hist2 = (await api('/cad/' + con.id + '/tools', rok)).data.items;
    assert.equal(hist2.find((x) => x.id === runId).status, 'undone', 'korak je označen kot razveljavljen');
    assert(hist2.some((x) => x.tool === 'undo' && x.undo_of === runId), 'razveljavitev je zabeležena kot svoj korak');
    const undoAgain = await api('/cad/' + con.id + '/tool/' + runId + '/undo', rok, 'POST', {});
    assert.equal(undoAgain.status, 409, 'istega koraka ni mogoče razveljaviti dvakrat');

    // ── 6. odseki ───────────────────────────────────────────────────────────
    const oneSeg = await api('/cad/' + con.id + '/preview', rok, 'POST', { tool: 'add_segment', args: { length_cm: 400, label: 'B' } });
    assert.equal(oneSeg.data.valid, true, 'odsek je mogoče dodati: ' + JSON.stringify(oneSeg.data.errors));
    assert(/odsek/.test(JSON.stringify(oneSeg.data.diff)), 'predogled pove, koliko odsekov bo: ' + JSON.stringify(oneSeg.data.diff));
    assert(oneSeg.data.after.cuts > oneSeg.data.before.cuts, 'dodan odsek doda kose (' + oneSeg.data.before.cuts + ' → ' + oneSeg.data.after.cuts + ')');
    const seedsNow = (await api('/drawings/' + con.drawing_id, rok)).data;
    const segsNow = (() => { try { return JSON.parse(seedsNow.segments || '[]'); } catch (e) { return []; } })();
    assert.equal(segsNow.length, 0, 'predogled odsekov ni zapisal v risbo (' + JSON.stringify(segsNow) + ')');

    // ── 7. pravice ──────────────────────────────────────────────────────────
    assert.equal((await api('/cad/' + con.id + '/preview', nina, 'POST', { tool: 'set_parameter', args: { field: 'height_cm', value: newH } })).status, 200, 'prodaja lahko gleda predogled');
    assert.equal((await api('/cad/' + con.id + '/apply', igor, 'POST', { tool: 'set_parameter', args: { field: 'height_cm', value: newH } })).status, 403, 'monter orodja ne uporablja');
    assert.equal((await api('/cad/' + con.id + '/tool/1/undo', igor, 'POST', {})).status, 403, 'monter ne razveljavlja');
    assert.equal((await api('/cad/' + con.id + '/tools', igor)).status, 403, 'monter zgodovine orodij ne vidi');
    assert.equal((await api('/cad/999999/preview', rok, 'POST', { tool: 'set_parameter', args: {} })).status, 404, 'neobstoječa konstrukcija = 404');

    // ── 8. stran se naloži brez napak (orodja so za zdaj API) ───────────────
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
      await page.waitForTimeout(1500);
    }
    assert.deepEqual(errs, [], 'brez napak v konzoli: ' + errs.join(' | '));

    console.log('✅ v3.47 (F3a): orodja nad modelom — predogled brez pisanja, uporaba z novo revizijo, razveljavitev kot nova revizija.');
  } finally {
    // demo baza nazaj: mere povrnemo z orodjem, če je ostalo kaj spremenjenega
    if (restore) {
      const d = restore.drawing;
      const cur = (await api('/drawings/' + d.id, rok)).data;
      if (Number(cur.height_cm) !== Number(d.height_cm) || String(cur.segments || '') !== String(d.segments || '')) {
        await api('/drawings/' + d.id, rok, 'PUT', {
          height_cm: d.height_cm, segments: d.segments,
          rev: Number(cur.rev) + 1, rev_note: 'povrnitev mere po testu v347',
        });
      }
      const list = (await api('/cad', rok)).data.items || [];
      const c = list.find((x) => x.drawing_id === d.id);
      if (c) await api('/cad/' + c.id + '/rebuild', rok, 'POST', {});
    }
    await browser.close();
  }
})().catch((e) => { console.error('v347 FAIL:', e.message); process.exit(1); });
