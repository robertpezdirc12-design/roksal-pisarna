// v3.54 (F2b): 3D iz modela tudi tam, kjer ga stranka in pisarna dejansko vidita.
//
// Kaj preverja in zakaj tako:
//  1. Slika za A4 ponudbo nastane iz ISTE scene kot 3D v Delavnici — ista
//     funkcija (`cadScenePayload`), ista revizija. Zato število stebrov/desk v
//     sliki ne more biti drugačno od risbe in razreza. Preverimo `data-*`
//     atribute proti `/api/cad/:id/scene`.
//  2. Slika je deterministična: enak vhod = enak SVG. Če bi bila odvisna od
//     ure ali naključja, ponudbe ne bi mogli primerjati med sabo.
//  3. Pravice: brez prijave 401, monter 403 — 3D ni javna stvar, razen prek
//     žetona ponudbe.
//  4. Javna scena za stranko vrne geometrijo iz modela in NIČ denarja (brez
//     cen, popustov, skupaj). Napačen žeton = 404.
//  5. V brskalniku: stranka na potrditveni strani vidi »model R…« in število
//     stebrov, ki se ujema z risbo — ne več približka iz mer.
//  6. A4 ponudba (natis/PDF) vsebuje sliko in v podpisu revizijo modela.
const { chromium } = require('playwright');
const assert = require('assert');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';

async function api(p, token, method = 'GET', body) {
  const r = await fetch(BASE + '/api' + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await r.text();
  let data = null;
  try { data = JSON.parse(text); } catch (e) { data = null; }
  return { status: r.status, data, text, type: r.headers.get('content-type') || '' };
}
const login = async (email) => (await api('/auth/login', null, 'POST', { email, password: 'demo123' })).data.token;

const attr = (svg, name) => {
  const m = svg.match(new RegExp('data-' + name + '="([^"]*)"'));
  return m ? m[1] : '';
};

(async () => {
  const rok = await login('rok@roksal.si');
  const nina = await login('nina@roksal.si');
  const igor = await login('igor@roksal.si');
  assert(rok && nina && igor, 'prijave demo uporabnikov ne delujejo');

  // ── 1. slika = scena = risba ─────────────────────────────────────────────
  const list = (await api('/cad', rok)).data.items || (await api('/cad', rok)).data;
  assert(Array.isArray(list) && list.length >= 3, 'demo ima vsaj 3 konstrukcije: ' + (list || []).length);
  for (const c of list) {
    const scene = (await api('/cad/' + c.id + '/scene', rok)).data;
    const img = await api('/cad/' + c.id + '/scene.svg', rok);
    assert.equal(img.status, 200, 'slika je na voljo za konstrukcijo ' + c.id);
    assert(/^image\/svg\+xml/.test(img.type), 'slika ima pravi tip: ' + img.type);
    assert(img.text.startsWith('<svg'), 'odgovor je SVG');
    assert.equal(attr(img.text, 'rev'), String(scene.rev), 'revizija v sliki = revizija modela (c' + c.id + ')');
    assert.equal(Number(attr(img.text, 'posts')), scene.counts.posts, 'stebri v sliki = model (c' + c.id + ')');
    assert.equal(Number(attr(img.text, 'boards')), scene.counts.boards, 'deske v sliki = model (c' + c.id + ')');
    assert((img.text.match(/<polygon/g) || []).length > 0, 'slika ima ploskve (c' + c.id + ')');
    assert(!/NaN|undefined|Infinity/.test(img.text), 'v sliki ni pokvarjenih števil (c' + c.id + ')');
  }
  console.log(`  3D slika = scena = risba za ${list.length} konstrukcij`);

  // ── 2. determinizem ─────────────────────────────────────────────────────
  const one = await api('/cad/' + list[0].id + '/scene.svg', rok);
  const two = await api('/cad/' + list[0].id + '/scene.svg', rok);
  assert.equal(one.text, two.text, 'enak model = enaka slika (brez ure in naključja)');
  console.log('  determinizem: dva klica vrneta enak SVG (' + one.text.length + ' znakov)');

  // ── 3. pravice in pot po risbi ──────────────────────────────────────────
  assert.equal((await api('/cad/' + list[0].id + '/scene.svg')).status, 401, 'brez prijave 401');
  assert.equal((await api('/cad/' + list[0].id + '/scene.svg', igor)).status, 403, 'monter 3D slike ne dobi');
  assert.equal((await api('/cad/' + list[0].id + '/scene.svg', nina)).status, 200, 'prodaja sliko vidi');

  const withDrawing = list.find((c) => c.drawing_id);
  const byDrawing = await api('/cad/scene.svg?drawing=' + withDrawing.drawing_id, rok);
  assert.equal(byDrawing.status, 200, 'slika po risbi je na voljo');
  const sceneByDrawing = (await api('/cad/' + withDrawing.id + '/scene', rok)).data;
  assert.equal(Number(attr(byDrawing.text, 'posts')), sceneByDrawing.counts.posts, 'slika po risbi ima iste stebre');
  assert.equal((await api('/cad/scene.svg', rok)).status, 400, 'brez ?drawing= je 400');
  assert.equal((await api('/cad/scene.svg?drawing=999999', rok)).status, 404, 'risba brez modela = 404 s sporočilom');
  console.log('  pravice: 401 brez prijave · 403 monter · 200 prodaja; pot po risbi deluje');

  // ── 4. javna scena za stranko ───────────────────────────────────────────
  const quotes = (await api('/quotes', rok)).data;
  const qList = quotes.items || quotes;
  // v3.57.1: ponudb z žetonom in risbo je v bazi več (dodajo jih drugi testi), zato
  // izberemo prvo, ki ima res model — prej je test vzel prvo po vrstnem redu in padel,
  // ko je v bazi ostala ponudba z risbo brez modela.
  let q = null, pub = null;
  for (const x of qList.filter((c) => c.accept_token && c.drawing_id)) {
    const r = await api('/public/quote/' + x.accept_token + '/scene');
    if (r.status === 200) { q = x; pub = r; break; }
  }
  assert(q, 'demo ima ponudbo z žetonom in risbo, ki ima model');
  assert.equal(pub.status, 200, 'javna scena je na voljo: ' + JSON.stringify(pub.data).slice(0, 120));
  assert.equal(pub.data.source, 'model', 'javna scena pride iz modela, ne iz približka');
  assert(Array.isArray(pub.data.boxes) && pub.data.boxes.length > 0, 'javna scena ima geometrijo');
  // primerjava mora biti z modelom ISTE risbe, ki jo ima ponudba (ne s prvo v seznamu)
  const qConst = list.find((c) => Number(c.drawing_id) === Number(q.drawing_id));
  assert(qConst, 'za risbo ponudbe obstaja model (konstrukcija ' + q.drawing_id + ')');
  const internal = (await api('/cad/' + qConst.id + '/scene', rok)).data;
  assert.equal(pub.data.counts.posts, internal.counts.posts, 'javna scena ima iste stebre kot model');
  assert.equal(pub.data.counts.boards, internal.counts.boards, 'javna scena ima iste deske kot model');
  assert.equal(pub.data.rev, internal.rev, 'javna scena je iste revizije kot model');
  assert.deepEqual(pub.data.boxes, internal.boxes, 'javna scena je do škatle enaka modelu');
  const pubText = JSON.stringify(pub.data);
  ['€', 'cena', 'price', 'total', 'popust', 'marž'].forEach((w) => {
    assert(!pubText.includes(w), 'javna scena ne vsebuje »' + w + '«');
  });
  assert.equal((await api('/public/quote/XXXXXXXXXXXXXXXXXXXXXXXX/scene')).status, 404, 'napačen žeton = 404');
  console.log(`  javna scena: rev ${pub.data.rev} · ${pub.data.counts.posts} stebrov · ${pub.data.boxes.length} škatel · brez cen`);

  // ── 5. stranka v brskalniku ─────────────────────────────────────────────
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  try {
    await page.goto(BASE + '/potrditev.html?t=' + q.accept_token, { waitUntil: 'networkidle' });
    await page.locator('#v3meta').waitFor({ timeout: 15000 });
    await page.waitForTimeout(1200);
    const meta = await page.locator('#v3meta').innerText();
    assert(new RegExp('model R' + pub.data.rev + '\\b').test(meta), 'stranka vidi revizijo modela: ' + meta);
    assert(/isti model kot risba in razrez/.test(meta), 'stranka ve, da je prikaz iz modela: ' + meta);
    assert(!/približek/.test(meta), 'prikaz ni označen kot približek (model obstaja): ' + meta);
    // terasa nima stebrov, ograja jih ima — preverjamo tisto, kar scena res ima
    if (pub.data.counts.posts > 0) {
      assert(meta.includes(String(pub.data.counts.posts) + ' stebrov'), 'število stebrov se ujema z modelom: ' + meta);
    }
    assert(meta.includes(String(pub.data.counts.boards) + ' desk'), 'število desk se ujema z modelom: ' + meta);
    const canvases = await page.locator('#v3card canvas').count();
    assert(canvases >= 1, 'platno za 3D je narisano');
    await page.locator('#v3card').screenshot({ path: 'slike/v354-3d-stranka-model.png' });
    console.log('  stranka: ' + meta.replace(/\s+/g, ' ').slice(0, 130));

    // ── 6. A4 ponudba ─────────────────────────────────────────────────────
    const p2 = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    await p2.goto(BASE, { waitUntil: 'domcontentloaded' });
    if (await p2.locator('#email').count()) {
      await p2.fill('#email', 'rok@roksal.si');
      await p2.fill('#password', 'demo123');
      await p2.click('#login-btn');
      await p2.waitForTimeout(1800);
    }
    await p2.goto(BASE + '/#/quotes');
    await p2.reload({ waitUntil: 'networkidle' });
    await p2.waitForTimeout(1500);
    await p2.evaluate(() => {
      window.__printed = '';
      window.open = () => ({ document: { write: (h) => { window.__printed = h; }, close: () => {} }, focus: () => {}, print: () => {} });
    });
    // v3.57.1: uporabimo ponudbo, za katero smo zgoraj potrdili, da ima model
    // (prej je test vzel prvo ponudbo z risbo, ki pa je bila lahko brez modela)
    const withDrawingQ = q || qList.find((x) => x.drawing_id);
    assert(withDrawingQ, 'demo ima ponudbo, povezano z risbo');
    await p2.locator(`[data-sendq="${withDrawingQ.id}"]`).first().click();
    await p2.waitForTimeout(800);
    await p2.locator('#qs-pdf').click();
    await p2.waitForTimeout(2500);
    const html = await p2.evaluate(() => window.__printed || '');
    assert(html.length > 2000, 'A4 dokument je sestavljen: ' + html.length);
    assert(html.includes('<svg'), 'A4 ponudba vsebuje 3D sliko');
    assert(/model R\d+/.test(html), 'pod sliko piše revizija modela');
    assert(/3D predogled konstrukcije/.test(html), 'slika ima naslov');
    assert(/ista revizija kot risba in razrez/.test(html), 'v ponudbi piše, da je slika iz iste revizije');
    console.log('  A4 ponudba: ' + html.length + ' znakov, s 3D sliko in revizijo modela');
  } finally {
    await browser.close();
  }

  console.log('✅ v3.54 (F2b): 3D na potrditveni strani in v A4 ponudbi nastane iz modela — ista revizija kot risba in razrez, brez cen v javnem odgovoru.');
})().catch((e) => {
  console.error('❌ v3.54 (F2b):', e.message);
  process.exit(1);
});
