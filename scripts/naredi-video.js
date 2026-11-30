// Posname 2-minutni sprehod skozi aplikacijo (brez zvoka, z napisi).
// Rezultat: public/video/predstavitev.webm + poster.jpg
// Zaženi z: node scripts/naredi-video.js  (strežnik mora teči na :3000)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const OUT = path.join(__dirname, '..', 'public', 'video');
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// napis v spodnji vrstici posnetka
async function caption(page, text, sub) {
  await page.evaluate(([t, s]) => {
    let el = document.getElementById('__cap');
    if (!el) {
      el = document.createElement('div');
      el.id = '__cap';
      el.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;padding:14px 26px 16px;'
        + 'background:linear-gradient(180deg,rgba(12,10,9,0),rgba(12,10,9,.88) 40%);color:#fff;'
        + 'font:500 19px/1.35 Inter,system-ui,sans-serif;pointer-events:none;transition:opacity .25s';
      document.body.appendChild(el);
    }
    el.innerHTML = `<div style="font-weight:700;font-size:21px;letter-spacing:-.01em">${t}</div>`
      + (s ? `<div style="opacity:.82;font-size:15.5px;margin-top:3px">${s}</div>` : '');
    el.style.opacity = '1';
  }, [text, sub || '']);
  await sleep(700);
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: path.join(OUT, '_tmp'), size: { width: 1280, height: 720 } },
  });
  const page = await ctx.newPage();
  const step = async (ms) => sleep(ms);

  // 1) prijava
  await page.goto(BASE);
  await caption(page, 'Roksal · prodajna pisarna', 'Iz izmere do risbe, razreza in ponudbe — brez prepisovanja');
  await step(3200);
  await page.fill('#email', 'rok@roksal.si');
  await step(600);
  await page.fill('#password', 'demo123');
  await step(500);
  await caption(page, 'Prijava', 'Pisarna in monter uporabljata isti sistem, vsak s svojimi pravicami');
  await page.click('#login-btn');
  await page.waitForTimeout(3000);
  await step(3200);

  // 1b) izmere
  await caption(page, 'Izmera na terenu', 'Segmenti, kontrola mere in opozorila — preden karkoli naročimo');
  await page.goto(BASE + '/#/measure');
  await page.waitForTimeout(2400);
  await step(3600);

  // 2) delavnica: risba + izračun
  await caption(page, 'Delavnica', 'Načrt iz mer: risba, razrez, izkoristek, cene');
  await page.goto(BASE + '/#/workshop');
  await page.waitForTimeout(2400);
  await step(2200);
  const id = await page.evaluate(() => {
    const r = (S.data.drawings || []).find((d) => d.system === 'terasa') || (S.data.drawings || [])[0];
    return r && r.id;
  });
  await page.click(`[data-edit="${id}"]`);
  await page.waitForTimeout(1600);
  await step(2000);
  await caption(page, 'Vsaka sprememba mere = nova revizija', 'Delavnica ne izdela stare različice; izračun se osveži v živo');
  await step(3000);

  // izkoristek v izračunu
  const yieldTx = await page.evaluate(() => {
    const r = (S.data.drawings || []).find((d) => d.id === Number(location.hash.replace('#', '')) ) || null;
    const model = wsCompute((S.data.drawings || []).find((d) => d.system === 'terasa') || (S.data.drawings || [])[0]);
    return `${Math.round(model.yieldPct)} % izkoristek · ${model.barsCount} palic · ostanki ${(model.remnantMm / 1000).toFixed(1).replace('.', ',')} m`;
  }).catch(() => '');
  await caption(page, 'Izkoristek kot številka', yieldTx || 'Kosi ÷ (kupljene palice + material s police)');
  await step(3400);

  // 3) cene v treh enotah
  await caption(page, 'Cene v treh enotah', '€/m² · €/kos · €/paket — ista cena, drug zapis; »ocenjeno X od Y postavk«');
  await page.click('#ws-prices');
  await page.waitForSelector('.ws-price-tbl', { timeout: 8000 });
  await step(2600);
  const pk = await page.$eval('.ws-pu', (s) => s.dataset.pk);
  await page.selectOption(`tr[data-pk="${pk}"] .ws-pu`, 'm2').catch(() => {});
  await step(2600);
  await page.click('#ws-pr-save').catch(() => {});
  await step(1600);

  // 4) razrezna lista + etikete — izris v iframe, da posnetek teče naprej
  const sheet = async (kind, ms) => {
    await page.evaluate((k) => {
      const row = (S.data.drawings || []).find((d) => d.system === 'terasa') || (S.data.drawings || [])[0];
      const m = wsCompute(row);
      const html = k === 'labels' ? wsLabelsHtml(row, m, { code: wsSpecCode(row, m) }) : wsCutSheetHtml(row, m);
      const f = document.createElement('iframe');
      f.id = '__sheet';
      f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:99998;background:#fff';
      document.body.appendChild(f);
      f.contentDocument.open(); f.contentDocument.write(html); f.contentDocument.close();
    }, kind);
    await step(ms);
    await page.evaluate(() => { const f = document.getElementById('__sheet'); if (f) f.remove(); });
  };
  await caption(page, 'Razrezna lista po palicah', 'Vsak kos ima kodo K-01, K-02 … — nič se ne prepisuje ročno');
  await sheet('cut', 6500);
  await caption(page, 'Etikete kosov za delavnico', 'A4, 3 × 7: koda profila, dolžina, ×količina in QR s seznamom kosov');
  await sheet('labels', 6500);

  // 4a) ponudbe
  await caption(page, 'Ponudba iz istega načrta', 'Količine pridejo iz razreza — brez prepisovanja; stranka potrdi prek povezave');
  await page.goto(BASE + '/#/quotes');
  await page.waitForTimeout(2600);
  await step(4200);

  // 4b) terenski paket brez signala
  await caption(page, 'Terenski paket za montažo', 'Vse za eno montažo v eni datoteki — odpre se tudi brez povezave');
  await page.goto(BASE + '/#/workshop');
  await page.waitForTimeout(2200);
  await page.click('#ws-pack-all').catch(() => {});
  await page.waitForTimeout(2600);
  await step(3200);
  await page.keyboard.press('Escape').catch(() => {});
  await page.evaluate(() => { document.querySelectorAll('.modal-close,.modal [data-close]').forEach((b) => b.click()); });
  await step(900);

  // 5) monter na telefonu
  await caption(page, 'Monter na terenu', 'Trije koraki: kaj delaš → mere → preveri in shrani');
  await page.goto(BASE + '/#/monter');
  await page.waitForTimeout(1800);
  await page.reload();
  await page.waitForSelector('#mo-code-in', { timeout: 15000 });
  await step(2200);
  await page.click('[data-sys="terasa"]');
  await page.waitForTimeout(1400);
  await step(2200);
  await page.click('[data-goto="3"]');
  await page.waitForTimeout(1400);
  await caption(page, 'Izkoristek in odrezki s police', 'Stikalo »uporabi odrezke s police« — manj naročenega materiala');
  await step(4000);
  await page.click('#mo-save').catch(() => {});
  await page.waitForTimeout(1800);
  await caption(page, 'Shrani in nadaljuj s kodo', 'Šest znakov prenese mere, kljukice in naročilo v pisarno — brez prepisovanja');
  await step(4200);

  // 6) konec
  await caption(page, 'Roksal · prodajna pisarna', 'WoodCore program · manj napak pri izmeri, izbiri profila in naročanju materiala');
  await step(4200);

  const video = page.video();
  await ctx.close();
  await browser.close();

  const src = await video.path();
  const dst = path.join(OUT, 'predstavitev.webm');
  fs.copyFileSync(src, dst);
  const mb = (fs.statSync(dst).size / 1024 / 1024).toFixed(1);
  console.log(`✓ ${dst} (${mb} MB)`);
})().catch((e) => { console.error('✗ ' + e.message); process.exit(1); });
