// v3.52: kaj model vidi — brez imena stranke, s pregledom pred pošiljanjem.
//
// Tri stvari, ki jih ta preizkus zaklene:
//  1. Naslov načrta se stranki odreže (»Ograja 18 m – Hočevar« → »Ograja 18 m«):
//     model za predlog mere ne potrebuje priimka. To je odločitev uporabnika, ne
//     podrobnost — zato je preizkus, ne le komentar v kodi.
//  2. `GET /api/ai/prompt` vrne TOČNO tisto besedilo, ki bi šlo k ponudniku, in v
//     njem ni imena stranke, cen, IBAN-a ali česar koli drugega iz baze. Pregled
//     je v vmesniku viden pred pošiljanjem — ne po njem.
//  3. Mesečna meja je privzeto 50 € (odločitev uporabnika) in se preveri pred
//     klicem; preizkus preveri privzete vrednosti brez baze.
const { chromium } = require('playwright');
const assert = require('assert');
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

(async () => {
  const rok = await login('rok@roksal.si');
  const nina = await login('nina@roksal.si');
  const igor = await login('igor@roksal.si');
  assert(rok && nina && igor, 'prijave ne delujejo');

  // ── 1. odrez imena stranke ─────────────────────────────────────────────
  const prompt = require(path.join(ROOT, 'cad/ai/prompt.js'));
  const pairs = [
    ['Ograja 18 m – Hočevar', 'Ograja 18 m'],
    ['Terasa 34 m² – Zupan', 'Terasa 34 m²'],
    ['Nadstrešek - Novak', 'Nadstrešek'],
    ['Ograja 12 m', 'Ograja 12 m'],
  ];
  pairs.forEach(([title, want]) => {
    assert.equal(prompt.stripClient(title), want, `„${title}“ → „${want}“`);
  });
  const brief = prompt.drawingBrief({ title: 'Ograja 18 m – Hočevar', system: 'ograja', rev: 2 });
  assert.equal(brief.title, 'Ograja 18 m', 'povzetek načrta nima priimka');
  assert(!JSON.stringify(brief).includes('Hočevar'), 'v povzetku ni imena stranke');
  console.log('  naslov: ' + pairs.map(([a, b]) => `„${a}“ → „${b}“`).join(' · '));

  // ── 3. privzete meje brez baze ─────────────────────────────────────────
  const gw = require(path.join(ROOT, 'cad/ai/gateway.js'));
  assert.equal(gw.DEFAULTS.limit_eur, 50, 'privzeta mesečna meja je 50 €');
  assert.equal(gw.DEFAULTS.price_in, 0, 'cena je privzeto 0 (zunanjega ponudnika ni)');
  const fakeDbq = { get: async () => undefined, all: async () => [], run: async () => ({}) };
  const fresh = await gw.getBudget(fakeDbq, '2099-01');
  assert.equal(fresh.source, 'privzeto', 'obdobje brez vrstice uporabi privzete meje');
  assert.equal(fresh.limit_eur, 50, 'privzeto 50 € na mesec za novo obdobje');

  // ── 2. pregled navodila ────────────────────────────────────────────────
  const list = (await api('/cad', rok)).data.items.filter((c) => c.drawing_id);
  const con = list.find((c) => /Hočevar|Zupan|Novak/i.test(c.title)) || list[0];
  const dr = (await api('/drawings/' + con.drawing_id, rok)).data;
  const surname = String(dr.title || '').split(/\s+[–—-]\s+/)[1] || '';
  const pv = await api('/ai/prompt?construction_id=' + con.id + '&request=' + encodeURIComponent('višina 130'), rok);
  assert.equal(pv.status, 200, 'pregled je na voljo: ' + String(pv.text).slice(0, 120));
  const all = JSON.stringify(pv.data.messages);
  assert(/višina 130/.test(all), 'v navodilu je zahteva človeka');
  assert(/Mere:/.test(all), 'v navodilu so mere načrta');
  if (surname) assert(!all.includes(surname.trim()), 'v navodilu ni priimka stranke („' + surname.trim() + '“)');
  ['€', 'cena', 'IBAN', 'davčna', 'e-pošt', '@'].forEach((bad) => {
    assert(!all.toLowerCase().includes(bad.toLowerCase()), 'v navodilu ne sme biti „' + bad + '“');
  });
  assert.equal((await api('/ai/prompt?construction_id=999999', rok)).status, 404, 'neznana konstrukcija = 404');
  assert.equal((await api('/ai/prompt?construction_id=' + con.id, nina)).status, 200, 'prodaja pregled vidi');
  assert.equal((await api('/ai/prompt?construction_id=' + con.id, igor)).status, 403, 'monter pregleda ne vidi');
  console.log('  pregled: ' + pv.data.messages.length + ' sporočil, brez imena stranke in brez denarja');

  // ── vmesnik: pregled je viden pred pošiljanjem ─────────────────────────
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 1200 } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message)));
  try {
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
    await page.locator(`[data-model="${con.drawing_id}"]`).first().click();
    await page.locator('#ct-ask').waitFor({ timeout: 12000 });
    await page.fill('#ct-ask', 'višina 125');
    await page.locator('#ct-ask-see-wrap summary').click();
    await page.waitForFunction(() => {
      const el = document.querySelector('#ct-ask-see');
      return el && /\[system\]/.test(el.textContent);
    }, null, { timeout: 12000 });
    const seen = await page.locator('#ct-ask-see').innerText();
    assert(/višina 125/.test(seen), 'pregled pokaže zahtevo');
    assert(/zunanji model ni priključen|lokalna pravila/.test(seen), 'pregled pove, kam bi šlo: ' + seen.slice(0, 80));
    if (surname) assert(!seen.includes(surname.trim()), 'pregled v vmesniku ne vsebuje priimka');
    await page.locator('.modal, [role=dialog]').first().screenshot({ path: path.join(ROOT, 'slike', 'v352-pregled.png') });
    assert.deepEqual(errs, [], 'brez napak v konzoli: ' + errs.join(' | '));
    console.log('  vmesnik: pregled navodila v oknu, brez imena stranke (' + seen.length + ' znakov)');
    console.log('✅ v3.52: model vidi mere brez imena stranke, pregled je viden pred pošiljanjem, meja je privzeto 50 €.');
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error('v352 FAIL:', e.message); process.exit(1); });
