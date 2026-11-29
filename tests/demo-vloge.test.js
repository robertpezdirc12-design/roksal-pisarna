// regresija v3.4: demo način (samostojna datoteka + »vstopi brez strežnika«) + vloge
const { chromium } = require('playwright');
const assert = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('  ✔ ' + m); };
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const path = require('path');
const STANDALONE = 'file://' + path.resolve(__dirname, '..', 'standalone', 'Roksal-demo.html');

const NAV = {
  'rok@roksal.si': ['dashboard','clients','projects','quotes','measure','workshop','potek','schedule','planer','margins','materials','orders','invoices','capture','sketch','forms','montaza','garancija','garancije','dan'],
  'nina@roksal.si': ['dashboard','clients','projects','quotes','measure','workshop','potek','schedule','planer','margins','materials','orders','invoices','capture','sketch','forms','montaza','garancija','garancije','dan'],
  'petra@roksal.si': ['dashboard','clients','projects','invoices','margins','materials','orders','schedule','planer','dan'],
  'igor@roksal.si': ['dan','capture','sketch','forms','montaza','garancija','garancije','schedule','planer','materials'],
};

(async () => {
  const br = await chromium.launch();

  // ── 1) samostojna datoteka (file://) ─────────────────────────────────────
  {
    const ctx = await br.newContext({ viewport: { width: 1280, height: 900 } });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(STANDALONE);
    await p.click('#demo-login');
    await p.waitForTimeout(1800);
    assert(await p.isVisible('#sidebar'), 'samostojna različica: prijava brez strežnika deluje');
    await p.evaluate(() => { location.hash = '#/dan'; });
    await p.waitForTimeout(1200);
    const txt = await p.textContent('#view');
    assert(/Moj dan|Danes|Jutri/i.test(txt), 'samostojna različica: Moj dan se izriše');
    assert(!(await p.isVisible('#offline-bar')), 'samostojna različica: brez opozorila o povezavi');
    await p.evaluate(() => { location.hash = '#/garancije'; });
    await p.waitForTimeout(1500);
    const ocene = await p.$$eval('.cl-stars-row', (n) => n.map((x) => x.innerText.replace(/\n/g, ' ')));
    assert(ocene.length === 2 && ocene.some((t) => t.indexOf('5/5') > 0), 'samostojna različica: ocene strank na seznamu (' + ocene.length + ')');
    await p.evaluate(() => { location.hash = '#/dashboard'; });
    await p.waitForTimeout(1200);
    assert(await p.isVisible('.digest-card'), 'samostojna različica: dnevni povzetek na nadzorni plošči');
    assert(errs.length === 0, 'samostojna različica: brez napak (' + errs.length + ')');
    await ctx.close();
  }

  // ── 2) demo seja »brez strežnika« preživi osvežitev (ne pade v »ni povezave«) ─
  {
    const ctx = await br.newContext({ viewport: { width: 1280, height: 900 } });
    const p = await ctx.newPage();
    // strežnik »ni dosegljiv« (kot na statičnem gostovanju)
    await p.route('**/api/**', (r) => r.abort());
    await p.goto(BASE);
    await p.click('#demo-login');
    await p.waitForTimeout(1600);
    await p.reload();
    await p.waitForTimeout(2000);
    assert(await p.isVisible('#sidebar'), 'demo seja preživi osvežitev strani');
    assert(!(await p.isVisible('#offline-retry')), 'demo seja ne pade v zaslon »brez povezave«');
    await ctx.close();
  }

  // ── 3) vloge × strani ────────────────────────────────────────────────────
  for (const [email, routes] of Object.entries(NAV)) {
    const ctx = await br.newContext({ viewport: { width: 1440, height: 1000 } });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await p.goto(BASE);
    await p.fill('#email', email);
    await p.fill('#password', 'demo123');
    await p.click('#login-btn');
    await p.waitForTimeout(1800);
    let ok = 0;
    for (const r of routes) {
      await p.evaluate((h) => { location.hash = h; }, '#/' + r);
      await p.waitForTimeout(1400);
      const html = await p.textContent('#view');
      if (html && html.trim().length > 20 && !/ne moreš|nimaš dostopa/i.test(html)) ok++;
    }
    assert(ok === routes.length && errs.length === 0,
      email.split('@')[0] + ': ' + ok + '/' + routes.length + ' strani brez napak');
    await ctx.close();
  }

  await br.close();
  console.log('\n✅ v3.4 regresija: demo način + vloge — v redu');
})().catch((e) => { console.error('❌', e.message); process.exit(1); });
