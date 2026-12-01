// v3.53: vse pripravljeno do ključa — in preverjeno brez enega samega plačanega klica.
//
// Kaj preverja in zakaj tako:
//  1. Manjka SAMO še ključ. Osnovni naslov in ime modela imata privzete
//     vrednosti, zato `AI_API_KEY` ponudnika vklopi; `AI_ENABLED=0` ga ugasne
//     tudi ob ključu (stikalo za izklop, ne za vklop).
//  2. Preverjanje ključa gre skozi proračun in je adminovo. Ko ponudnik ni
//     pripravljen, se NIČ ne pošlje in v porabi ni nove vrstice — gumb torej ne
//     more tiho porabiti denarja.
//  3. Adapter je preizkušen proti LOKALNEMU posnemovalniku ponudnika (lasten
//     strežnik v tem procesu): preverimo naslov, glavo Authorization, obliko
//     telesa in branje žetonov iz odgovora. Nobenega zunanjega klica ni.
const { chromium } = require('playwright');
const assert = require('assert');
const http = require('http');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const execFileAsync = promisify(execFile);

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

// adapter v ločenem procesu, usmerjen na lokalni posnemovalnik
async function runAdapter(env, messages) {
  const script = `
    const p = require('${path.join(ROOT, 'cad/ai/provider-external.js').replace(/\\/g, '/')}');
    p.run({ messages: ${JSON.stringify(messages)} })
      .then((r) => process.stdout.write(JSON.stringify({ ok: true, r })))
      .catch((e) => process.stdout.write(JSON.stringify({ ok: false, error: String(e.message) })));
  `;
  const base = { ...process.env };
  ['AI_PROVIDER', 'AI_ENABLED', 'AI_API_KEY', 'AI_BASE_URL', 'AI_MODEL', 'AI_MAX_TOKENS'].forEach((k) => delete base[k]);
  // async (ne sync): posnemovalnik teče v TEM procesu, zato mora dogodkovna
  // zanka med čakanjem na otroka ostati prosta — sicer bi klic obstal.
  const { stdout } = await execFileAsync('node', ['-e', script], { env: { ...base, ...env }, encoding: 'utf8' });
  return JSON.parse(stdout);
}

(async () => {
  const rok = await login('rok@roksal.si');
  const nina = await login('nina@roksal.si');
  const igor = await login('igor@roksal.si');
  assert(rok && nina && igor, 'prijave ne delujejo');

  // ── 1. privzete vrednosti in stikalo ───────────────────────────────────
  const ext = require(path.join(ROOT, 'cad/ai/provider-external.js'));
  assert(ext.DEFAULT_BASE && ext.DEFAULT_MODEL, 'osnovni naslov in model imata privzeto vrednost');
  const s = ext.settings();
  assert.equal(s.provider, 'openai-compatible', 'nameravani ponudnik je privzeto izbran');
  assert(!process.env.AI_API_KEY, 'v tem okolju ključa ni (preizkus ne sme klicati v svet)');
  assert(ext.status().missing.includes('AI_API_KEY'), 'manjka samo ključ: ' + JSON.stringify(ext.status().missing));
  console.log(`  privzeto: ${ext.DEFAULT_BASE} · ${ext.DEFAULT_MODEL} · manjka AI_API_KEY`);

  // ── 2. preverjanje ključa ──────────────────────────────────────────────
  const before = (await api('/ai/usage', rok)).data.tasks;
  const probe = await api('/ai/probe', rok, 'POST', {});
  assert.equal(probe.status, 400, 'brez ključa preverjanje ne uspe (400)');
  assert.equal(probe.data.code, 'ai_not_configured', 'odgovor pove kodo: ' + JSON.stringify(probe.data.code));
  assert(/AI_API_KEY/.test(probe.data.error || ''), 'sporočilo pove, kaj manjka: ' + probe.data.error);
  assert(/nič ni bilo poslano/i.test(probe.data.error || ''), 'sporočilo pove, da ni bilo nič poslano');
  assert.equal((await api('/ai/usage', rok)).data.tasks, before, 'neuspešno preverjanje ne porabi opravila');
  assert.equal((await api('/ai/probe', nina, 'POST', {})).status, 403, 'prodaja ključa ne preverja');
  assert.equal((await api('/ai/probe', igor, 'POST', {})).status, 403, 'monter ključa ne preverja');
  console.log('  preverjanje ključa: brez ključa nič ne gre v svet, poraba nespremenjena');

  // ── 3. adapter proti lokalnemu posnemovalniku ─────────────────────────
  const seen = [];
  const stub = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      seen.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(body || '{}') });
      if (String(req.headers.authorization || '').includes('slab')) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'invalid api key' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        choices: [{ message: { content: '{"tool":"set_parameter","args":{"field":"height_cm","value":125}}' } }],
        usage: { prompt_tokens: 120, completion_tokens: 18 },
      }));
    });
  });
  await new Promise((r) => stub.listen(0, '127.0.0.1', r));
  const port = stub.address().port;
  const stubEnv = { AI_API_KEY: 'sk-test', AI_BASE_URL: `http://127.0.0.1:${port}/v1`, AI_MODEL: 'testni-model' };
  try {
    const ok = await runAdapter(stubEnv, [{ role: 'system', content: 'navodilo' }, { role: 'user', content: 'višina 125' }]);
    assert(ok.ok, 'klic proti posnemovalniku uspe: ' + JSON.stringify(ok).slice(0, 200));
    assert(/set_parameter/.test(ok.r.output_text), 'odgovor je prebran: ' + ok.r.output_text);
    assert.equal(ok.r.usage.in_tokens, 120, 'žetoni iz odgovora ponudnika se upoštevajo (vhod)');
    assert.equal(ok.r.usage.out_tokens, 18, 'žetoni iz odgovora ponudnika se upoštevajo (izhod)');
    assert.equal(seen.length, 1, 'posnemovalnik je prejel natanko en klic');
    assert.equal(seen[0].url, '/v1/chat/completions', 'klic gre na pravi naslov: ' + seen[0].url);
    assert.equal(seen[0].auth, 'Bearer sk-test', 'ključ gre v glavi Authorization');
    assert.equal(seen[0].body.model, 'testni-model', 'ime modela gre v telo');
    assert.equal(seen[0].body.temperature, 0, 'temperatura 0 — predlogi naj bodo ponovljivi');
    assert(seen[0].body.response_format && seen[0].body.response_format.type === 'json_object', 'zahtevamo JSON objekt');
    assert.equal(seen[0].body.messages.length, 2, 'obe sporočili gresta naprej');

    const bad = await runAdapter({ ...stubEnv, AI_API_KEY: 'slab-kljuc' }, [{ role: 'user', content: 'x' }]);
    assert.equal(bad.ok, false, 'napačen ključ vrne napako');
    assert(/401/.test(bad.error), 'napaka pove kodo ponudnika: ' + bad.error);
    console.log(`  adapter: klic na /v1/chat/completions, Bearer, model, JSON — naloga na ${port} uspe; 401 je povedan`);
  } finally {
    await new Promise((r) => stub.close(r));
  }

  // ── 4. CELA POT z zunanjim ponudnikom — proti posnemovalniku ───────────
  // Drug strežnik na svoji bazi, z okoljem, ki kaže na lokalni posnemovalnik.
  // Tako preverimo točno tisto, kar se bo zgodilo, ko bo vpisan ključ: predlog
  // pride iz »modela«, gre skozi shemo in predogled, poraba pa se zaračuna po
  // ceniku. Nobenega zunanjega klica ni.
  const { spawn } = require('child_process');
  const fs = require('fs');
  const dataDir = '/tmp/roksal-ai-e2e';
  const port2 = 3111;
  const stub2 = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      // model odgovori s predlogom, kot bi ga vrnil pravi ponudnik
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        choices: [{ message: { content: '{"tool":"set_parameter","args":{"field":"height_cm","value":125}}' } }],
        usage: { prompt_tokens: 900, completion_tokens: 25 },
      }));
    });
  });
  await new Promise((r) => stub2.listen(0, '127.0.0.1', r));
  let srv = null;
  try {
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch (e) { /* brez */ }
    const env2 = {
      ...process.env, DATA_DIR: dataDir, PORT: String(port2),
      AI_PROVIDER: 'openai-compatible', AI_ENABLED: '1', AI_API_KEY: 'sk-poskus',
      AI_BASE_URL: `http://127.0.0.1:${stub2.address().port}/v1`, AI_MODEL: 'posnemovalnik-1',
    };
    const run1 = (args) => execFileAsync('node', args, { cwd: ROOT, env: env2, encoding: 'utf8' }).catch(() => null);
    await run1(['scripts/profiles-seed.js']);
    await run1(['scripts/cad-migrate.js']);
    srv = spawn('node', ['server.js'], { cwd: ROOT, env: env2, stdio: 'ignore' });
    let up = false;
    for (let i = 0; i < 60 && !up; i++) {
      try { const h = await fetch(`http://127.0.0.1:${port2}/api/health`); up = h.ok; } catch (e) { /* še ne */ }
      if (!up) await new Promise((r) => setTimeout(r, 250));
    }
    assert(up, 'drugi strežnik se je zagnal');
    const B2 = `http://127.0.0.1:${port2}`;
    const t2 = (await (await fetch(B2 + '/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'rok@roksal.si', password: 'demo123' }),
    })).json()).token;
    assert(t2, 'prijava na drugem strežniku');
    const c2 = (await (await fetch(B2 + '/api/cad', { headers: { Authorization: 'Bearer ' + t2 } })).json()).items.find((x) => x.drawing_id);
    // cenik, da je poraba vidna v denarju (kot bi bilo s pravim ponudnikom)
    await fetch(B2 + '/api/ai/budget', {
      method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t2 },
      body: JSON.stringify({ values: { price_in: 1, price_out: 1, limit_eur: 50, limit_tasks: 200 } }),
    });
    const st2 = (await (await fetch(B2 + '/api/ai/budget', { headers: { Authorization: 'Bearer ' + t2 } })).json()).provider;
    assert.equal(st2.external, true, 'drugi strežnik ima zunanjega ponudnika pripravljenega');
    assert.equal(st2.model, 'posnemovalnik-1', 'ime modela je iz okolja');

    const r2 = await (await fetch(B2 + '/api/ai/run', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t2 },
      body: JSON.stringify({ task: 'cad.edit', input: { construction_id: c2.id, request: 'višina 125' } }),
    })).json();
    assert(r2.ok, 'opravilo uspe: ' + JSON.stringify(r2).slice(0, 200));
    assert.equal(r2.usage.provider, 'openai-compatible', 'poraba je pripisana zunanjemu ponudniku');
    assert.equal(r2.usage.external, true, 'odgovor pove, da je šel klic v svet (do posnemovalnika)');
    assert.equal(r2.usage.in_tokens, 900, 'vhodni žetoni so iz odgovora ponudnika');
    assert.equal(r2.usage.out_tokens, 25, 'izhodni žetoni so iz odgovora ponudnika');
    const wantCost = Math.round(((900 + 25) / 1000) * 1 * 10000) / 10000;
    assert(Math.abs(Number(r2.usage.cost_eur) - wantCost) < 0.0002, `cena po ceniku: ${r2.usage.cost_eur} ≈ ${wantCost}`);
    assert.equal(r2.suggestion.tool, 'set_parameter', 'predlog iz modela gre skozi shemo');
    assert.equal(Number(r2.suggestion.args.value), 125, 'vrednost iz modela je ohranjena');
    assert(r2.preview && r2.preview.valid, 'predlogu je priložen veljaven predogled');
    assert(/ni sprememba/.test(r2.note || ''), 'odgovor pove, da predlog ni sprememba');

    const probe2 = await (await fetch(B2 + '/api/ai/probe', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t2 }, body: '{}',
    })).json();
    assert(probe2.ok && /Ključ deluje/.test(probe2.message || ''), 'preverjanje ključa uspe: ' + JSON.stringify(probe2).slice(0, 160));
    console.log(`  cela pot: model → shema → predogled; ${r2.usage.in_tokens}+${r2.usage.out_tokens} žetonov = ${r2.usage.cost_eur} € · preverjanje ključa ✔`);
  } finally {
    if (srv) { try { srv.kill('SIGTERM'); } catch (e) { /* brez */ } }
    await new Promise((r) => stub2.close(r));
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch (e) { /* brez */ }
  }

  // ── vmesnik: kaj manjka, je vidno ─────────────────────────────────────
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 1200 } })).newPage();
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
    await page.goto(BASE + '/#/nastavitve');
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('#ai-prov').waitFor({ timeout: 15000 });
    const txt = await page.locator('#ai-prov').innerText();
    assert(/AI_API_KEY/.test(txt), 'kartica pove, da manjka ključ: ' + txt.replace(/\n/g, ' ').slice(0, 160));
    assert(/AI_ENABLED=0/.test(txt), 'kartica pove, kako se ponudnik izklopi');
    assert(await page.locator('#ai-probe').isDisabled(), 'gumb »Preveri ključ« je brez ključa onemogočen');
    assert(/lokalna pravila|brez klica na model/i.test(txt), 'kartica pove, kaj dela do takrat');
    await page.locator('#ai-prov').screenshot({ path: path.join(ROOT, 'slike', 'v353-ponudnik.png') });
    assert.deepEqual(errs, [], 'brez napak v konzoli: ' + errs.join(' | '));
    console.log('  vmesnik: manjka samo ključ, gumb preverjanja je zaklenjen, poraba vidna');
    console.log('✅ v3.53: do priklopa manjka samo AI_API_KEY; preverjanje ključa nič ne pošlje brez ključa; adapter preizkušen proti lokalnemu posnemovalniku.');
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error('v353 FAIL:', e.message); process.exit(1); });
