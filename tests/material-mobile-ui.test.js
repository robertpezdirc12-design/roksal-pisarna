// Prestreže vse popravke; pri preizkusu ni strežniških zapisov.
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

// v3.57.1: prehod na pogled prek `location.hash` se v CI kdaj izgubi (usmerjevalnik
// se veže po prvem izrisu). Človek tapne meni, test nastavi hash — zato ob neuspehu
// enkrat ponovimo z osvežitvijo strani in šele nato sporočimo napako z diagnostiko.
async function openView(p, hash, selector, label) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await p.evaluate((h) => { location.hash = h; }, hash);
    try {
      await p.waitForSelector(selector, { state: 'visible', timeout: 15000 });
      return;
    } catch (e) {
      if (attempt === 2) {
        const dbg = await p.evaluate(() => ({
          hash: location.hash,
          main: ((document.querySelector('#main, #view, #app') || {}).innerText || '').replace(/\s+/g, ' ').slice(0, 200),
          cards: document.querySelectorAll('.material-mobile-card').length,
        }));
        throw Error(label + ' se ni prikazal: ' + JSON.stringify(dbg));
      }
      await p.reload({ waitUntil: 'domcontentloaded' });
      await p.waitForSelector('#sidebar', { timeout: 30000 });
    }
  }
}

(async () => {
  const browser = await chromium.launch();
  for (const role of ['monter', 'admin', 'racunovodja']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage(), errors = [];
    p.setDefaultTimeout(60000);
    p.on('pageerror', (e) => errors.push(e.message));
    let attempts = 0, keys = [];
    await p.route('**/api/materials/*/adjust', async (r) => {
      attempts++;
      keys.push(r.request().postDataJSON().request_key);
      return r.fulfill({ status: attempts === 1 ? 503 : 200, contentType: 'application/json', body: attempts === 1 ? '{"error":"nedosegljivo"}' : '{}' });
    });

    await p.goto(BASE);
    await p.fill('#email', ({ monter: 'igor', admin: 'rok', racunovodja: 'petra' })[role] + '@roksal.si');
    await p.fill('#password', 'demo123');
    await p.click('#login-btn');
    await p.waitForSelector('#sidebar');
    await openView(p, '#/materials', '.material-mobile-card', 'Skladišče (' + role + ')');

    // po popravku zaloge se seznam izriše znova; v CI se je zgodilo, da je
    // `.first()` pobral še skrito kartico prejšnjega izrisa — zato samo vidne
    let card = p.locator('.material-mobile-card:visible').first();
    assert(await card.isVisible());
    assert(!(await p.locator('.material-desktop-table').isVisible()));
    assert.match(await card.innerText(), /Zaloga/);
    assert.match(await card.innerText(), /Minimum:/);
    assert.equal(await card.getByText('Cena:', { exact: false }).count(), role === 'monter' ? 0 : 1);
    assert.equal(await card.locator('[data-stock="1"]').count(), role === 'racunovodja' ? 0 : 1);
    assert((await card.boundingBox()).width <= 390);

    const name = await card.locator('h3').innerText();
    await p.locator('#list-q').fill(name);
    assert.equal(await p.locator('.material-mobile-card').count(), 1);
    if (role !== 'racunovodja') {
      const id = await card.getAttribute('data-material-card');
      await card.locator('[data-stock="1"]').click();
      await p.locator(`.material-mobile [data-stock-retry="${id}"]`).waitFor();
      assert.equal(await p.locator('#list-q').inputValue(), name);
      await p.locator(`.material-mobile [data-stock-retry="${id}"]`).click();
      await p.locator(`.material-mobile [data-stock="1"][data-id="${id}"]`).waitFor();
      assert.equal(attempts, 2);
      assert.equal(keys[0], keys[1]);
    }

    await p.setViewportSize({ width: 1024, height: 768 });
    // preklop na namizno tabelo je asinhron (poslušalec na resize) → počakamo
    await p.locator('.material-desktop-table').waitFor({ state: 'visible', timeout: 15000 });
    await p.locator('.material-mobile').waitFor({ state: 'hidden', timeout: 15000 });
    assert(await p.locator('.material-desktop-table').isVisible());
    assert(!(await p.locator('.material-mobile').isVisible()));
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  await browser.close();
  console.log('✅ Skladišče: mobilne kartice, pravice, iskanje, varno preverjanje popravka in namizna tabela.');
})().catch((e) => { console.error(e); process.exit(1); });
