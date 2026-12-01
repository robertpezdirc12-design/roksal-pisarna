// v3.49 (R9): vmesnik za orodja nad modelom.
//
// Kaj preverja in zakaj tako:
//  1. PREDOGLED NIČ NE ZAPIŠE — revizija, število kosov in cena ostanejo enaki,
//     v zgodovini orodij pa se ne pojavi noben vnos. To je obljuba vmesnika:
//     človek vidi razliko, preden karkoli nastane.
//  2. Razlika je v vmesniku res PRIKAZANA (vrstica z staro in novo vrednostjo
//     ter kosi/material), gumb »Potrdi« pa je do predogleda zaklenjen.
//  3. Potrditev dvigne revizijo z razlogom, v zgodovini pa je viden vnos z
//     opombami, ki jih je poslal vmesnik.
//  4. Razveljavitev je NOVA revizija (nikoli prepis) in druga razveljavitev iste
//     spremembe ne uspe (409).
//  5. ZASTARELA PODLAGA: če risbo medtem spremeni nekdo drug, potrditev ne
//     prepiše tuje spremembe (409) in vmesnik to pove z razumljivim besedilom,
//     ne s tiho napako.
//  6. Monter gumba »Model« ne vidi in orodij ne more klicati (403).
//  7. Brez napak v konzoli brskalnika.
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
  return { status: r.status, data, text };
}
const login = async (email) => (await api('/auth/login', null, 'POST', { email, password: 'demo123' })).data.token;
const asList = (r) => (Array.isArray(r.data) ? r.data : (r.data && r.data.items) || []);

(async () => {
  const rok = await login('rok@roksal.si');
  const igor = await login('igor@roksal.si');
  assert(rok && igor, 'prijave demo uporabnikov ne delujejo');

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 950 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message)));

  let con = null;
  let baseRev = null;
  let orig = null;
  try {
    execFileSync('node', ['scripts/cad-migrate.js'], { cwd: ROOT, encoding: 'utf8' });
    con = (await api('/cad', rok)).data.items.find((c) => c.system === 'ograja' && c.drawing_id)
      || (await api('/cad', rok)).data.items.find((c) => c.drawing_id);
    assert(con, 'demo ima konstrukcijo z risbo');
    const d0 = (await api('/drawings/' + con.drawing_id, rok)).data;
    baseRev = Number(d0.rev);
    orig = { height_cm: Number(d0.height_cm), length_cm: Number(d0.length_cm) };

    // ── 1. predogled nič ne zapiše ─────────────────────────────────────────
    const beforeNow = (await api('/cad/' + con.id, rok)).data;
    const runsBefore = ((await api('/cad/' + con.id + '/tools', rok)).data.items || []).length;
    const newH = Number(d0.height_cm) === 130 ? 110 : 130;
    const pv = await api('/cad/' + con.id + '/preview', rok, 'POST', { tool: 'set_parameter', args: { field: 'height_cm', value: newH } });
    assert.equal(pv.status, 200, 'predogled uspe: ' + String(pv.text).slice(0, 140));
    assert(pv.data.valid, 'predlog je veljaven');
    assert.equal(Number(pv.data.base_rev), baseRev, 'predogled vrne revizijo podlage (R' + baseRev + ')');
    assert((pv.data.diff || []).some((x) => x.field === 'height_cm'), 'razlika vsebuje spremenjeno polje');
    const afterNow = (await api('/cad/' + con.id, rok)).data;
    assert.equal(Number(afterNow.construction.rev), Number(beforeNow.construction.rev),
      'predogled NE dvigne revizije (' + beforeNow.construction.rev + ' → ' + afterNow.construction.rev + ')');
    assert.equal(afterNow.parts.length, beforeNow.parts.length, 'predogled ne spremeni kosovnice (' + beforeNow.parts.length + ' kosov)');
    assert.equal(((await api('/cad/' + con.id + '/tools', rok)).data.items || []).length, runsBefore, 'predogled se ne zapiše v zgodovino');
    console.log(`  predogled: ${beforeNow.parts.length} kosov ostane, revizija R${afterNow.construction.rev} nespremenjena, diff ${(pv.data.diff || []).length} vrstic`);

    // ── 2./3. v brskalniku: modal, diff, potrditev ─────────────────────────
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    if (await page.locator('#email').count()) {
      await page.fill('#email', 'rok@roksal.si');
      await page.fill('#password', 'demo123');
      await page.click('#login-btn');
      await page.waitForTimeout(1800);
    }
    await page.goto(BASE + '/#/workshop');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);

    const modelBtn = page.locator(`[data-model="${con.drawing_id}"]`);
    assert(await modelBtn.count(), 'na kartici načrta je gumb »Model«');
    await modelBtn.first().click();
    await page.locator('#ct-preview').waitFor({ timeout: 10000 });
    assert(await page.locator('#ct-apply').isDisabled(), '»Potrdi« je pred predogledom zaklenjen');
    await page.selectOption('#ct-field', 'height_cm');
    await page.fill('#ct-value', String(newH));
    await page.click('#ct-preview');
    await page.waitForFunction(() => {
      const el = document.querySelector('#ct-diff');
      return el && /→/.test(el.innerText);
    }, { timeout: 10000 });
    const diffText = await page.locator('#ct-diff').innerText();
    assert(new RegExp(`\\b${newH}\\b`).test(diffText), 'razlika pokaže novo vrednost: ' + diffText.replace(/\n/g, ' ').slice(0, 140));
    assert(/elementi|kosi/i.test(diffText), 'razlika pokaže, kaj se zgodi s kosi: ' + diffText.replace(/\n/g, ' ').slice(0, 160));
    assert(/€/.test(diffText), 'razlika pokaže material/ceno');
    assert(!(await page.locator('#ct-apply').isDisabled()), 'po predogledu je »Potrdi« odklenjen');

    await page.click('#ct-apply');
    await page.waitForFunction((r) => {
      const el = document.querySelector('#ct-hist');
      return el && !/Nalagam/.test(el.innerText) && el.querySelector('[data-undo]');
    }, baseRev, { timeout: 15000 });
    await page.waitForTimeout(800);
    const revAfter = Number((await api('/cad/' + con.id, rok)).data.construction.rev);
    assert(revAfter > baseRev, 'potrditev dvigne revizijo (' + baseRev + ' → ' + revAfter + ')');
    const dNow = (await api('/drawings/' + con.drawing_id, rok)).data;
    assert.equal(Number(dNow.height_cm), newH, 'risba ima novo vrednost');
    assert(/vmesnik Delavnice/i.test(String(dNow.rev_note || '')), 'revizija ima razlog iz vmesnika: ' + dNow.rev_note);
    const runs = (await api('/cad/' + con.id + '/tools', rok)).data.items || [];
    assert(runs.length === runsBefore + 1, 'zgodovina ima en nov vnos (' + runsBefore + ' → ' + runs.length + ')');
    const run = runs[0];
    assert(run.id, 'vnos ima id');
    assert.equal(run.tool, 'set_parameter', 'zgodovina pove, katero orodje je bilo: ' + run.tool);
    assert(run.created_by, 'zgodovina pove, kdo je potrdil: ' + run.created_by);
    assert((run.diff || []).some((x) => x.field === 'height_cm'), 'vnos nosi razliko, ki je bila potrjena');
    console.log(`  potrditev: R${baseRev} → R${revAfter}, razlog »${dNow.rev_note}«`);

    // ── 4. razveljavitev = nova revizija (skozi vmesnik) ───────────────────
    const runId = run.id;
    // gumb »Razveljavi« v zgodovini na vrhu je pravkaršnji korak
    await page.locator('#ct-hist [data-undo]').first().click();
    await page.waitForFunction((before) => {
      const el = document.querySelector('#ct-hist');
      return el && /razveljavljeno/.test(el.innerText) && before;
    }, true, { timeout: 15000 });
    await page.waitForTimeout(1200);
    const revUndo = Number((await api('/cad/' + con.id, rok)).data.construction.rev);
    assert(revUndo > revAfter, 'razveljavitev je NOVA revizija (' + revAfter + ' → ' + revUndo + ')');
    const dBack = (await api('/drawings/' + con.drawing_id, rok)).data;
    assert.equal(Number(dBack.height_cm), Number(d0.height_cm), 'po razveljavitvi je vrednost spet prvotna');
    const again = await api('/cad/' + con.id + '/tool/' + runId + '/undo', rok, 'POST', {});
    assert.equal(again.status, 409, 'druga razveljavitev iste spremembe ne uspe (409)');
    console.log(`  razveljavitev: nova revizija R${revUndo}, druga = ${again.status}`);

    // ── 5. zastarela podlaga: tuja sprememba se ne prepiše ─────────────────
    const curRev = Number((await api('/drawings/' + con.drawing_id, rok)).data.rev);
    const pvUi = await api('/cad/' + con.id + '/preview', rok, 'POST', { tool: 'set_parameter', args: { field: 'length_cm', value: Number(d0.length_cm) + 100 } });
    assert(pvUi.status === 200 && pvUi.data.valid, 'predogled za test zastarelosti uspe');
    const staleBase = Number(pvUi.data.base_rev);
    // »nekdo drug« vmes spremeni risbo
    const other = await api('/drawings/' + con.drawing_id, rok, 'PUT', {
      height_cm: Number(dNow.height_cm), rev: curRev + 1, rev_note: 'test v349: tuja sprememba',
    });
    assert.equal(other.status, 200, 'tuja sprememba je shranjena');
    const stale = await api('/cad/' + con.id + '/apply', rok, 'POST', {
      tool: 'set_parameter', args: { field: 'length_cm', value: Number(d0.length_cm) + 100 },
      base_rev: staleBase, note: 'test v349: zastarela podlaga',
    });
    assert.equal(stale.status, 409, 'potrditev na stari podlagi ne uspe (409)');
    assert(/zastarel|revizij|R\d/i.test(JSON.stringify(stale.data)), 'sporočilo pove, da je podlaga stara: ' + JSON.stringify(stale.data).slice(0, 140));
    const still = Number((await api('/drawings/' + con.drawing_id, rok)).data.rev);
    assert.equal(still, curRev + 1, 'tuja sprememba ostane nedotaknjena (R' + still + ')');

    // vmesnik mora to povedati z besedilom, ne s tiho napako
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(1800);
    await page.locator(`[data-model="${con.drawing_id}"]`).first().click();
    await page.locator('#ct-preview').waitFor({ timeout: 10000 });
    await page.selectOption('#ct-field', 'length_cm');
    await page.fill('#ct-value', String(Number(d0.length_cm) + 200));
    await page.click('#ct-preview');
    await page.waitForFunction(() => {
      const el = document.querySelector('#ct-diff');
      return el && /→/.test(el.innerText);
    }, { timeout: 10000 });
    // medtem spet tuja sprememba — tokrat za hrbtom vmesnika
    const r2 = Number((await api('/drawings/' + con.drawing_id, rok)).data.rev);
    await api('/drawings/' + con.drawing_id, rok, 'PUT', { rev: r2 + 1, rev_note: 'test v349: tuja sprememba med predogledom' });
    await page.click('#ct-apply');
    await page.waitForFunction(() => {
      const m = document.querySelector('#ct-msg');
      const d = document.querySelector('#ct-diff');
      return (m && m.innerText.trim().length > 0) || (d && /zastarel/i.test(d.innerText));
    }, { timeout: 15000 });
    const shown = ((await page.locator('#ct-msg').innerText()) + ' ' + (await page.locator('#ct-diff').innerText())).replace(/\s+/g, ' ');
    assert(/zastarel|medtem spremenj/i.test(shown), 'vmesnik pove, da je predogled zastarel: ' + shown.slice(0, 160));
    assert(await page.locator('#ct-apply').isDisabled(), 'po 409 je »Potrdi« znova zaklenjen (brez slepe ponovitve)');
    console.log('  409 v vmesniku: »' + shown.slice(0, 90) + '…«');

    // ── 6. monter ──────────────────────────────────────────────────────────
    assert.equal((await api('/cad/' + con.id + '/preview', igor, 'POST', { tool: 'set_parameter', args: { field: 'height_cm', value: 120 } })).status, 403, 'monter ne more predogledati (403)');
    assert.equal((await api('/cad/' + con.id + '/apply', igor, 'POST', { tool: 'set_parameter', args: { field: 'height_cm', value: 120 }, base_rev: 1 })).status, 403, 'monter ne more potrditi (403)');
    const mPage = await (await browser.newContext({ viewport: { width: 420, height: 900 } })).newPage();
    const mErrs = [];
    mPage.on('pageerror', (e) => mErrs.push(String(e.message)));
    await mPage.goto(BASE, { waitUntil: 'domcontentloaded' });
    if (await mPage.locator('#email').count()) {
      await mPage.fill('#email', 'igor@roksal.si');
      await mPage.fill('#password', 'demo123');
      await mPage.click('#login-btn');
      await mPage.waitForTimeout(1800);
    }
    await mPage.goto(BASE + '/#/workshop');
    await mPage.reload({ waitUntil: 'networkidle' });
    await mPage.waitForTimeout(2000);
    assert.equal(await mPage.locator('[data-model]').count(), 0, 'monter ne vidi gumba »Model«');
    assert.deepEqual(mErrs, [], 'monterjev zaslon brez napak: ' + mErrs.join(' | '));
    console.log('  monter: brez gumba »Model«, klic orodij = 403');

    assert.deepEqual(errs, [], 'brez napak v konzoli: ' + errs.join(' | '));
    console.log('✅ v3.49 (R9): predogled nič ne zapiše, razlika je vidna pred potrditvijo, potrditev dvigne revizijo z razlogom, razveljavitev je nova revizija, zastarela podlaga = 409 z razumljivim sporočilom.');
  } finally {
    // demo risbo vrnemo na prvotno stanje, da naslednji testi ne dedujejo naše revizije
    if (con && orig) {
      try {
        const cur = (await api('/drawings/' + con.drawing_id, rok)).data;
        const same = Number(cur.height_cm) === orig.height_cm && Number(cur.length_cm) === orig.length_cm;
        if (!same) {
          await api('/drawings/' + con.drawing_id, rok, 'PUT', {
            height_cm: orig.height_cm, length_cm: orig.length_cm,
            rev: Number(cur.rev) + 1, rev_note: 'povrnitev mer po testu v349',
          });
        }
        await api('/cad/' + con.id + '/rebuild', rok, 'POST', {});
      } catch (e) { /* brez */ }
    }
    await browser.close();
  }
})().catch((e) => { console.error('v349 FAIL:', e.message); process.exit(1); });
