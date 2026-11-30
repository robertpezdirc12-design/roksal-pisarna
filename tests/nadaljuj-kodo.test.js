// v3.28: »shrani in nadaljuj« s kodo — monter shrani, pisarna nadaljuje.
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

async function login(page, email) {
  await page.goto(BASE);
  await page.fill('#email', email);
  await page.fill('#password', 'demo123');
  await page.click('#login-btn');
  await page.waitForTimeout(2200);
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });

  // ── 1) monter na terenu: vnese mere in shrani s kodo
  const monter = await ctx.newPage();
  monter.on('pageerror', (e) => errors.push('monter: ' + e.message));
  await login(monter, 'igor@roksal.si');
  await monter.goto(BASE + '/#/monter');
  await monter.waitForTimeout(1800);
  await monter.click('[data-sys="terasa"]');
  await monter.waitForTimeout(700);
  await monter.fill('input[data-mo="length_cm"]', '840');
  await monter.fill('input[data-mo="height_cm"]', '520');
  await monter.fill('input[data-mo="title"]', 'Terasa Novak — koda');
  await monter.waitForTimeout(400);
  await monter.click('[data-goto="3"]');
  await monter.waitForSelector('#mo-save', { timeout: 15000 });

  assert.ok(await monter.$('.mo-resume-card'), 'kartica »Shrani in nadaljuj« je v 3. koraku');
  await monter.click('#mo-save');
  await monter.waitForSelector('.mo-code-big', { timeout: 15000 });
  const code = (await monter.$eval('.mo-code-big', (e) => e.innerText)).trim();
  assert.ok(/^[A-Z0-9]{3}-[A-Z0-9]{3}$/.test(code), 'koda ima obliko XXX-XXX (' + code + ')');
  assert.ok(!/[IO01]/.test(code.replace('-', '')), 'koda ne vsebuje I/O/0/1');
  console.log('  ✔ monter shrani → koda ' + code);

  // ── 2) ista seja: »Posodobi shranjeno« ohrani isto kodo
  await monter.click('#mo-save-again');
  await monter.waitForTimeout(1200);
  const code2 = (await monter.$eval('.mo-code-big', (e) => e.innerText)).trim();
  assert.strictEqual(code2, code, 'posodobitev ohrani isto kodo');
  console.log('  ✔ posodobitev ohrani kodo ' + code);

  // ── 3) pisarna (druga seja, druga vloga) vpiše kodo in nadaljuje
  const ctx2 = await browser.newContext({ viewport: { width: 1400, height: 1000 } });   // pisarna: ločena seja
  const pisarna = await ctx2.newPage();
  pisarna.on('pageerror', (e) => errors.push('pisarna: ' + e.message));
  await login(pisarna, 'nina@roksal.si');
  await pisarna.goto(BASE + '/#/monter');
  await pisarna.waitForTimeout(1800);

  assert.ok(await pisarna.$('#mo-code-in'), 'polje »Nadaljuj s kodo« je v 1. koraku');
  const recent = await pisarna.$$eval('.mo-recent-row b', (e) => e.map((x) => x.innerText.trim()));
  assert.ok(recent.includes(code), 'zadnje shranjeno je na seznamu (' + recent.join(', ') + ')');

  await pisarna.fill('#mo-code-in', code.toLowerCase());   // male črke so dovoljene
  await pisarna.click('#mo-code-go');
  await pisarna.waitForTimeout(1500);
  const state = await pisarna.evaluate(() => ({
    sys: MO.system, l: Number(MO.d.length_cm), h: Number(MO.d.height_cm), title: MO.title, step: MO.step,
  }));
  assert.strictEqual(state.sys, 'terasa', 'sistem je prevzet (terasa)');
  assert.strictEqual(state.l, 840, 'dolžina 840 cm je prevzeta');
  assert.strictEqual(state.h, 520, 'globina 520 cm je prevzeta');
  assert.strictEqual(state.title, 'Terasa Novak — koda', 'naziv je prevzet');
  assert.strictEqual(state.step, 3, 'odpre se korak, kjer je monter shranil (3)');
  const sum = await pisarna.$eval('#mo-sum', (e) => e.innerText);
  assert.ok(/Kosov/.test(sum), 'povzetek se izračuna takoj');
  // iz 3. koraka se da vrniti na mere in popraviti
  await pisarna.click('[data-goto="2"]');
  await pisarna.waitForTimeout(700);
  const shown = await pisarna.$eval('input[data-mo="length_cm"]', (e) => Number(e.value));
  assert.strictEqual(shown, 840, 'polje pokaže preneseno dolžino 840');
  console.log('  ✔ pisarna vpiše kodo → mere 840 × 520, 3. korak (nazaj na mere deluje)');

  // ── 4) napačna koda ne odpre ničesar
  await pisarna.reload();
  await pisarna.waitForSelector('#mo-code-in', { timeout: 20000 });
  await pisarna.waitForTimeout(800);
  await pisarna.fill('#mo-code-in', 'ZZZ-999');
  await pisarna.click('#mo-code-go');
  await pisarna.waitForTimeout(1200);
  const toasts = await pisarna.$$eval('.toast', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ')));
  assert.ok(toasts.some((t) => /kode ni/i.test(t)), 'napačna koda javi napako (' + toasts.join(' | ') + ')');
  assert.strictEqual(await pisarna.$$eval('[data-sys]', (e) => e.length), 5, 'ostane na 1. koraku (5 kartic sistema)');
  console.log('  ✔ napačna koda: jasno opozorilo, brez sprememb');

  // ── 5) telefon: polje in gumbi uporabni
  await monter.setViewportSize({ width: 390, height: 844 });
  await monter.waitForTimeout(900);
  const over = await monter.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(over <= 2, 'na telefonu ni prelivanja (' + over + ' px)');
  const btnH = await monter.$eval('#mo-save-again', (e) => Math.round(e.getBoundingClientRect().height));
  assert.ok(btnH >= 40, 'gumb na telefonu je dovolj velik (' + btnH + ' px)');
  const codeW = await monter.$eval('.mo-code-big', (e) => e.getBoundingClientRect().width);
  assert.ok(codeW < 390, 'koda se prilega zaslonu (' + Math.round(codeW) + ' px)');
  console.log('  ✔ telefon (390 px): koda ' + Math.round(codeW) + ' px, gumb ' + btnH + ' px, brez prelivanja');

  // ── 6) koda je v bazi (strežnik) in povezana z monterjem
  const row = await pisarna.evaluate(async (c) => (await api('/monter/resume/' + encodeURIComponent(c))), code);
  assert.strictEqual(row.code, code, 'strežnik pozna kodo');
  assert.ok(row.user_name && /Igor/.test(row.user_name), 'zapis ve, kdo ga je shranil (' + row.user_name + ')');
  const payload = JSON.parse(row.payload);
  assert.strictEqual(Number(payload.d.length_cm), 840, 'payload nosi mere');
  console.log('  ✔ strežnik: koda ' + code + ' · ' + row.user_name + ' · ' + row.title);

  assert.strictEqual(errors.length, 0, 'brez napak v konzoli: ' + errors.slice(0, 2).join(' | '));
  console.log('✅ v3.28 — shrani in nadaljuj s kodo: v redu');
  await browser.close();
})().catch((e) => { console.error('✘ ' + e.message); process.exit(1); });
