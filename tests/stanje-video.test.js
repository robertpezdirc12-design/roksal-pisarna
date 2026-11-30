// v3.31: javne oznake stanja funkcij (P1-4) + 2-minutni video v aplikaciji.
// Preverja: (1) /predstavitev je javna in ima vse štiri oznake, (2) seznam v
// stanje.js se ujema s prikazom, (3) video se streže in je uporabne velikosti,
// (4) gumb v aplikaciji odpre stanje z videom, (5) brez napak v konzoli.
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

(async () => {
  const browser = await chromium.launch();

  // ── 1) javna stran brez prijave
  const pub = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  const perr = [];
  pub.on('pageerror', (e) => perr.push(e.message));
  pub.on('console', (m) => { if (m.type() === 'error') perr.push(m.text()); });
  const res = await pub.goto(BASE + '/predstavitev');
  assert.strictEqual(res.status(), 200, 'javna stran ni dostopna brez prijave');
  await pub.waitForTimeout(800);
  const page = await pub.evaluate(() => {
    const labels = [...document.querySelectorAll('.st-badge')].map((b) => b.textContent.trim());
    return {
      labels,
      features: [...document.querySelectorAll('.feature')].map((f) => ({
        name: f.querySelector('b').textContent.trim(),
        st: f.querySelector('.st-badge').textContent.trim(),
      })),
      title: document.title,
      video: (() => { const v = document.querySelector('video'); return v ? { poster: v.getAttribute('poster'), src: v.querySelector('source').getAttribute('src') } : null; })(),
      honest: document.body.textContent.includes('Kaj aplikacija ne dela'),
      data: window.ROKSAL_STANJE,
    };
  });
  assert.ok(page.data && page.data.FEATURES.length >= 10, 'seznam stanja ni naložen');
  assert.strictEqual(page.features.length, page.data.FEATURES.length, 'prikazanih funkcij ni toliko kot v seznamu');
  ['Na voljo zdaj', 'V razvoju', 'Ni v načrtu'].forEach((l) => {
    assert.ok(page.labels.includes(l), 'na strani manjka oznaka »' + l + '«');
  });
  assert.ok(page.honest, 'na strani manjka pošten odstavek »kaj ne dela«');
  const ne = page.features.filter((f) => f.st === 'Ni v načrtu').map((f) => f.name);
  assert.ok(ne.some((n) => /statič/i.test(n)), 'statika mora biti izrecno »ni v načrtu«');
  assert.ok(ne.some((n) => /kamer/i.test(n)), 'merjenje s kamero mora biti izrecno »ni v načrtu«');
  console.log(`  ✓ /predstavitev: ${page.features.length} funkcij · ${new Set(page.labels).size} vrst oznak · ${ne.length} × »ni v načrtu«`);

  // ── 2) video: prenos in velikost
  const vres = await pub.request.get(BASE + '/video/predstavitev.webm');
  assert.strictEqual(vres.status(), 200, 'video se ne streže');
  const buf = await vres.body();
  const mb = buf.length / 1024 / 1024;
  assert.ok(mb > 0.3 && mb < 6, 'video naj bo med 0,3 in 6 MB, je ' + mb.toFixed(1));
  assert.strictEqual(buf.slice(0, 4).toString('hex'), '1a45dfa3', 'datoteka ni WebM (EBML)');
  const pres = await pub.request.get(BASE + page.video.poster);
  assert.strictEqual(pres.status(), 200, 'poster videa se ne streže');
  const vdur = await pub.evaluate(async (src) => new Promise((res2) => {
    const v = document.createElement('video');
    v.src = src;
    v.addEventListener('loadedmetadata', () => res2(Math.round(v.duration)));
    v.addEventListener('error', () => res2(-1));
    setTimeout(() => res2(-2), 8000);
  }), BASE + '/video/predstavitev.webm');
  assert.ok(vdur > 60 && vdur < 200, 'video naj bo dolg 1–3 minute, je ' + vdur + ' s');
  console.log(`  ✓ video: ${mb.toFixed(1)} MB, ${Math.floor(vdur / 60)}:${String(vdur % 60).padStart(2, '0')}, poster OK`);
  assert.deepStrictEqual(perr, [], 'napake na javni strani: ' + perr.join(' | '));

  // ── 3) v aplikaciji: gumb »Stanje funkcij · video«
  const app = await browser.newPage({ viewport: { width: 1400, height: 950 } });
  const aerr = [];
  app.on('pageerror', (e) => aerr.push(e.message));
  app.on('console', (m) => { if (m.type() === 'error') aerr.push(m.text()); });
  await app.goto(BASE);
  const loginLink = await app.$('a[href="/predstavitev.html"]');
  assert.ok(loginLink, 'na prijavni strani ni povezave na stanje funkcij');
  await app.fill('#email', 'rok@roksal.si');
  await app.fill('#password', 'demo123');
  await app.click('#login-btn');
  await app.waitForTimeout(2600);
  await app.waitForSelector('#side-stanje', { timeout: 8000 });
  await app.click('#side-stanje');
  await app.waitForTimeout(900);
  const modal = await app.evaluate(() => {
    const v = document.querySelector('.modal video');
    return {
      badges: [...document.querySelectorAll('.modal .badge')].map((b) => b.textContent.trim()),
      video: v ? v.querySelector('source').getAttribute('src') : null,
      ok: document.body.textContent.includes('Stanje funkcij'),
      honest: document.body.textContent.includes('Kaj aplikacija ne dela'),
    };
  });
  assert.ok(modal.ok, 'modal stanja se ni odprl');
  assert.ok(modal.video && modal.video.includes('predstavitev.webm'), 'v modalu ni videa');
  assert.ok(modal.badges.includes('Na voljo zdaj') && modal.badges.includes('V razvoju'), 'v modalu manjkajo oznake');
  assert.ok(modal.honest, 'v modalu manjka »kaj aplikacija ne dela«');
  assert.deepStrictEqual(aerr, [], 'napake v aplikaciji: ' + aerr.join(' | '));
  console.log(`  ✓ v aplikaciji: gumb → stanje (${modal.badges.length} oznak) + video`);

  await browser.close();
  console.log('\n✅ javne oznake stanja in 2-minutni video sta na mestu');
})().catch((e) => { console.error('\n❌ ' + e.message); process.exit(1); });
