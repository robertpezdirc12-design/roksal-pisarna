// v3.51 (F3b): predlog v oknu modela — od zahteve do predogleda, potrditev ostane človekova.
//
// Kaj preverja in zakaj tako:
//  1. ZUNANJI PONUDNIK JE PRIVZETO UGASNJEN. Status pove, kaj manjka; brez
//     vseh štirih nastavitev (AI_ENABLED, AI_API_KEY, AI_BASE_URL, AI_MODEL) se
//     ne vključi. To preizkusimo v ločenem procesu z delnimi okolji — brez
//     kakršnega koli klica v svet.
//  2. SHEMA JE EDINA VRATA. Izmišljeno orodje, izmišljeno polje, besedilo
//     namesto številke in odvečen argument se zavržejo v celoti — ne delno.
//  3. PREDLOG NI SPREMEMBA. Zahteva vrne predlog + predogled; risba ostane
//     enaka, dokler človek ne pritisne Potrdi (in takrat gre z base_rev).
//  4. PRIVATNOST: model dobi le povzetek načrta (mere, odseki, naslov), ne pa
//     strank, cen ali česar koli drugega iz baze.
//  5. V OKNU: stavek → izpolnjena polja + razlika + potrditev; nejasna zahteva
//     ne pusti odklenjenega gumba; izčrpan proračun (402) pove, kaj storiti.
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

// ── 1. varnost ponudnika: preveri v ločenem procesu, brez mreže ────────────
function statusWith(env) {
  const script = `const s = require('${path.join(ROOT, 'cad/ai/provider-external.js').replace(/\\/g, '/')}').status();`
    + `process.stdout.write(JSON.stringify({available: s.available, external: s.external, missing: s.missing}));`;
  const base = { ...process.env };
  ['AI_PROVIDER', 'AI_ENABLED', 'AI_API_KEY', 'AI_BASE_URL', 'AI_MODEL'].forEach((k) => delete base[k]);
  return JSON.parse(execFileSync('node', ['-e', script], { env: { ...base, ...env }, encoding: 'utf8' }));
}

(async () => {
  const rok = await login('rok@roksal.si');
  const igor = await login('igor@roksal.si');
  assert(rok && igor, 'prijave ne delujejo');

  // ── 1. privzeto ugasnjeno ──────────────────────────────────────────────
  const off = statusWith({});
  assert.equal(off.available, false, 'brez nastavitev zunanji ponudnik ni na voljo');
  assert(off.missing.includes('AI_API_KEY'), 'status pove, da manjka ključ: ' + JSON.stringify(off.missing));
  // v3.53: vse razen ključa ima privzete vrednosti, zato sam ključ ponudnika vklopi
  const keyOnly = statusWith({ AI_API_KEY: 'x' });
  assert.equal(keyOnly.available, true, 's ključem je ponudnik pripravljen (brez drugih nastavitev)');
  const killed = statusWith({ AI_API_KEY: 'x', AI_ENABLED: '0' });
  assert.equal(killed.available, false, 'stikalo AI_ENABLED=0 ugasne tudi ob ključu');
  assert(/izklopljen/i.test(killed.missing.join(' ') + ''), 'status pove, da je izklopljeno s stikalom');
  const enabled = statusWith({ AI_PROVIDER: 'openai-compatible', AI_ENABLED: '1', AI_API_KEY: 'x', AI_BASE_URL: 'https://example.invalid', AI_MODEL: 'test' });
  assert.equal(enabled.available, true, 'ko so vse štiri nastavitve, je ponudnik pripravljen (klica tu ne delamo)');
  const wrongProvider = statusWith({ AI_PROVIDER: 'mock', AI_ENABLED: '1', AI_API_KEY: 'x', AI_BASE_URL: 'https://example.invalid', AI_MODEL: 'test' });
  assert.equal(wrongProvider.available, false, 'drugo ime ponudnika ostane lokalno');
  console.log('  ponudnik: brez ključa ugasnjen; sam ključ ga vklopi, AI_ENABLED=0 ga ugasne');

  // ── 2. shema kot edina vrata ──────────────────────────────────────────
  const schema = require(path.join(ROOT, 'cad/ai/schema.js'));
  const junks = [
    [{ tool: 'resize_all', args: {} }, 'izmišljeno orodje'],
    [{ tool: 'set_parameter', args: { field: 'visina', value: 130 } }, 'izmišljeno polje'],
    [{ tool: 'set_parameter', args: { field: 'height_cm', value: 'približno 130' } }, 'besedilo namesto številke'],
    [{ tool: 'set_parameter', args: { field: 'board_dir', value: 'diagonalno' } }, 'neveljaven enum'],
    [{ tool: 'set_parameter', args: { field: 'height_cm', value: 130, extra: 1 } }, 'odvečen argument'],
    [{ tool: 'add_segment', args: { label: 'A' } }, 'odsek brez dolžine'],
  ];
  junks.forEach(([junk, name]) => {
    const v = schema.validateSuggestion(junk);
    assert.equal(v.ok, false, name + ' bi moral biti zavrnjen: ' + JSON.stringify(v));
    assert(v.errors.length > 0, name + ': razlog je povedan');
  });
  assert.equal(schema.validateSuggestion({ tool: 'set_parameter', args: { field: 'height_cm', value: 130 } }).ok, true, 'veljaven predlog gre skozi');
  assert.equal(schema.validateSuggestion({ unclear: true, reason: 'ni mere' }).unclear, true, 'unclear gre skozi kot pošten odgovor');
  console.log('  shema: ' + junks.length + ' napačnih predlogov zavrnjenih, veljaven gre skozi');

  // ── 4. privatnost: kaj model vidi ─────────────────────────────────────
  const prompt = require(path.join(ROOT, 'cad/ai/prompt.js'));
  const brief = prompt.drawingBrief({ title: 'Ograja 18 m – Hočevar', system: 'ograja', rev: 3, height_cm: 110, length_cm: 1800, segments: '[]' });
  const allowed = ['title', 'system', 'rev', 'height_cm', 'length_cm', 'post_spacing', 'post_size', 'board_w', 'board_gap', 'board_dir', 'segments'];
  Object.keys(brief).forEach((k) => assert(allowed.includes(k), 'povzetek načrta ne sme vsebovati polja ' + k));
  const msgs = prompt.buildMessages({ title: 'x', system: 'ograja' }, 'višina 130').messages;
  const text = msgs.map((m) => m.content).join('\n');
  ['€', 'cena', 'kupec', 'stranka', 'IBAN', 'davčna'].forEach((bad) => {
    assert(!text.toLowerCase().includes(bad.toLowerCase()), 'navodilo modelu ne sme vsebovati „' + bad + '“');
  });
  console.log('  privatnost: model dobi le mere, sistem in naslov (' + Object.keys(brief).length + ' polj)');

  // ── 3. predlog prek strežnika: nič se ne zapiše ────────────────────────
  const list = (await api('/cad', rok)).data.items.filter((c) => c.drawing_id);
  const con = list.find((c) => c.system === 'ograja') || list[0];
  const before = (await api('/cad/' + con.id, rok)).data;
  const d0 = (await api('/drawings/' + con.drawing_id, rok)).data;
  // ciljna višina, ki se od obstoječe RES razlikuje — test mora delovati tudi po
  // prejšnjem zagonu (demo baza se med zagoni ne ponastavi vedno)
  const target = Number(d0.height_cm) >= 125 ? 105 : 130;
  // izvirno višino si zapomnimo: test na koncu demo načrt vrne, sicer bi
  // naslednji preizkusi (npr. primerí) računali na spremenjenem načrtu
  const height0 = Number(d0.height_cm);
  assert.equal((await api('/ai/run', igor, 'POST', { task: 'cad.edit', input: { construction_id: con.id, request: 'višina 130' } })).status, 403, 'monter ne more predlagati (403)');

  const sug = await api('/ai/run', rok, 'POST', { task: 'cad.edit', input: { construction_id: con.id, request: `naredi ograjo višjo na ${target} cm` } });
  assert.equal(sug.status, 200, 'predlog uspe: ' + String(sug.text).slice(0, 140));
  assert.equal(sug.data.suggestion.tool, 'set_parameter');
  assert.equal(Number(sug.data.suggestion.args.value), target, 'predlog ima ciljno vrednost ' + target);
  assert(sug.data.preview && sug.data.preview.valid, 'predlogu je priložen veljaven predogled');
  assert.equal(sug.data.usage.external, false, 'odgovor pove, da zunanjega modela ni bilo');
  const after = (await api('/cad/' + con.id, rok)).data;
  assert.equal(Number(after.construction.rev), Number(before.construction.rev), 'predlog ne dvigne revizije');
  assert.equal(JSON.stringify(after.parts), JSON.stringify(before.parts), 'predlog ne spremeni kosov');

  // šele človeška potrditev z base_rev iz predogleda zapiše
  const ap = await api('/cad/' + con.id + '/apply', rok, 'POST', {
    tool: sug.data.suggestion.tool, args: sug.data.suggestion.args,
    base_rev: sug.data.preview.base_rev, note: 'vmesnik Delavnice (AI predlog)',
  });
  assert.equal(ap.status, 200, 'potrditev predloga uspe: ' + String(ap.text).slice(0, 140));
  const dNow = (await api('/drawings/' + con.drawing_id, rok)).data;
  assert.equal(Number(dNow.height_cm), target, 'potrjena sprememba je zapisana');
  console.log(`  predlog → predogled → potrditev: R${sug.data.preview.base_rev} → R${ap.data.rev}, višina ${d0.height_cm} → ${dNow.height_cm}`);

  // ── 5. v oknu ──────────────────────────────────────────────────────────
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 1200 } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message)));
  let restored = false;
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
    await page.waitForTimeout(600);
    const provText = await page.locator('#ct-ask-prov').innerText();
    assert(/zunanji model ni priključen/.test(provText), 'okno pove, da zunanji model ni priključen: ' + provText);

    const uiTarget = target === 130 ? 100 : 120;
    await page.fill('#ct-ask', `spusti ograjo na ${uiTarget}`);
    await page.press('#ct-ask', 'Enter');
    await page.waitForFunction((t) => {
      const v = document.querySelector('#ct-value');
      return v && v.value === String(t);
    }, uiTarget, { timeout: 12000 });
    await page.waitForTimeout(600);
    assert.equal(await page.locator('#ct-field').inputValue(), 'height_cm', 'predlog izpolni polje');
    const diffText = await page.locator('#ct-diff').innerText();
    assert(new RegExp(String(target)).test(diffText) && new RegExp(String(uiTarget)).test(diffText),
      'razlika pokaže staro in novo vrednost: ' + diffText.replace(/\n/g, ' ').slice(0, 120));
    assert(!(await page.locator('#ct-apply').isDisabled()), 'po predlogu je »Potrdi« odklenjen');
    const msg1 = await page.locator('#ct-ask-msg').innerText();
    assert(/žetonov/.test(msg1), 'okno pove porabo predloga: ' + msg1);
    await page.locator('.modal, [role=dialog]').first().screenshot({ path: path.join(ROOT, 'slike', 'v351-predlog.png') });

    // nejasna zahteva: gumb se zaklene, razlog je viden
    await page.fill('#ct-ask', 'naredi nekaj lepega');
    await page.press('#ct-ask', 'Enter');
    await page.waitForFunction(() => {
      const m = document.querySelector('#ct-ask-msg');
      return m && /ne znam|ne razum/i.test(m.textContent);
    }, null, { timeout: 12000 });
    assert(await page.locator('#ct-apply').isDisabled(), 'po nejasni zahtevi »Potrdi« ni na voljo');

    // proračun: 402 mora biti povedan, ne tih
    await api('/ai/budget', rok, 'PUT', { values: { limit_tasks: 0 } });
    await page.fill('#ct-ask', 'višina 120');
    await page.press('#ct-ask', 'Enter');
    await page.waitForFunction(() => {
      const m = document.querySelector('#ct-ask-msg');
      return m && /proračun/i.test(m.textContent);
    }, null, { timeout: 12000 });
    const msg402 = await page.locator('#ct-ask-msg').innerText();
    assert(/Nastavitvah/i.test(msg402), 'sporočilo pove, kje se meja dvigne: ' + msg402.slice(0, 120));
    restored = true;
    await api('/ai/budget', rok, 'PUT', { values: { limit_tasks: 200, limit_eur: 50, price_in: 0, price_out: 0 } });
    console.log('  v oknu: predlog izpolni polja in pokaže razliko · nejasno zaklene gumb · 402 pove »' + msg402.slice(0, 50) + '…«');

    assert.deepEqual(errs, [], 'brez napak v konzoli: ' + errs.join(' | '));
    console.log('✅ v3.51 (F3b): predlog iz zahteve (brez zunanjega klica), shema zavrže napačne predloge, risba se ne spremeni brez potrditve, 402 je povedan.');
  } finally {
    if (!restored) await api('/ai/budget', rok, 'PUT', { values: { limit_tasks: 200, limit_eur: 50, price_in: 0, price_out: 0 } }).catch(() => {});
    await browser.close();
    // vrnitev demo načrta na izvirno višino (nova revizija z razlogom, ne prepis)
    try {
      const cur = (await api('/drawings/' + con.drawing_id, rok)).data;
      if (Number(cur.height_cm) !== height0) {
        await api('/drawings/' + con.drawing_id, rok, 'PUT', {
          height_cm: height0, rev: Number(cur.rev) + 1, rev_note: 'povrnitev višine po testu v351',
        });
        await api('/cad/' + con.id + '/rebuild', rok, 'POST', {});
      }
    } catch (e) { /* brez */ }
  }
})().catch((e) => { console.error('v351 FAIL:', e.message); process.exit(1); });
