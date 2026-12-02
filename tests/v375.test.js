// v3.75: zunanji model se na Vercelu prijavi z OIDC žetonom objave — brez
// dolgotrajnega ključa v okolju.
//
// Zakaj tako: ključ, ki ga hraniš v okolju, je treba prenašati, rotirati in
// skrivati; Vercel pa vsaki objavi izda `VERCEL_OIDC_TOKEN`, ki velja samo
// znotraj nje. Adapter zato uporabi:
//   1. AI_API_KEY (lasten ključ / BYOK), če je nastavljen,
//   2. sicer VERCEL_OIDC_TOKEN in privzeti naslov AI Gateway,
//   3. sicer ostane deterministični `mock` in NIČ ne gre v svet.
//
// Preizkus ne kliče nobenega plačanega ponudnika: vsi klici gredo na lokalni
// posnemovalnik v tem procesu.
const assert = require('assert');
const http = require('http');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const execFileAsync = promisify(execFile);

const ROOT = path.join(__dirname, '..');
const MOD = path.join(ROOT, 'cad/ai/provider-external.js');

function adapter(env, messages) {
  const msgs = JSON.stringify(messages || [{ role: 'user', content: 'test' }]);
  const script = [
    'const p = require(' + JSON.stringify(MOD) + ');',
    'const st = p.status();',
    'p.run({ messages: ' + msgs + ' })',
    '  .then((r) => process.stdout.write(JSON.stringify({ ok: true, st: st, r: r })))',
    '  .catch((e) => process.stdout.write(JSON.stringify({ ok: false, st: st, error: String(e.message) })));',
  ].join('\n');
  const base = { ...process.env };
  ['AI_PROVIDER', 'AI_ENABLED', 'AI_API_KEY', 'AI_BASE_URL', 'AI_MODEL', 'AI_MAX_TOKENS', 'VERCEL_OIDC_TOKEN']
    .forEach((k) => delete base[k]);
  return execFileAsync('node', ['-e', script], { env: { ...base, ...env }, encoding: 'utf8' })
    .then(({ stdout }) => JSON.parse(stdout));
}

(async () => {
  const ext = require(MOD);

  // ── 1. brez prijave ostane mock in nič ne gre v svet ────────────────────
  const seen = [];
  const stub = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      seen.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(body || '{}') });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        choices: [{ message: { content: '{"tool":"set_parameter","args":{"field":"height_cm","value":110}}' } }],
        usage: { prompt_tokens: 90, completion_tokens: 12 },
      }));
    });
  });
  await new Promise((r) => stub.listen(0, '127.0.0.1', r));
  const port = stub.address().port;
  const url = `http://127.0.0.1:${port}/v1`;
  try {
    const off = await adapter({});
    assert.equal(off.ok, false, 'brez prijave klica ni');
    assert.equal(off.st.name, 'mock', 'ostane deterministični mock');
    assert.equal(off.st.auth, 'none', 'prijava: none');
    assert(off.st.missing.includes('AI_API_KEY'), 'sporočilo pove, kaj manjka: ' + JSON.stringify(off.st.missing));
    assert(/VERCEL_OIDC_TOKEN/.test(off.st.reason), 'sporočilo pove, da na Vercelu ključ ni potreben: ' + off.st.reason);
    assert.equal(seen.length, 0, 'posnemovalnik ni prejel ničesar');
    console.log('  brez prijave: mock, 0 klicev v svet');

    // ── 2. samo OIDC žeton objave ─────────────────────────────────────────
    const oidc = await adapter({ VERCEL_OIDC_TOKEN: 'oidc-objava-123', AI_BASE_URL: url, AI_MODEL: 'testni/model' });
    assert(oidc.ok, 'klic z OIDC žetonom uspe: ' + JSON.stringify(oidc).slice(0, 200));
    assert.equal(oidc.st.name, 'openai-compatible', 'z OIDC je ponudnik zunanji');
    assert.equal(oidc.st.external, true, 'status: external');
    assert.equal(oidc.st.auth, 'vercel_oidc', 'status pove, da gre za OIDC objave');
    assert.equal(seen.length, 1, 'posnemovalnik je prejel en klic');
    assert.equal(seen[0].auth, 'Bearer oidc-objava-123', 'OIDC žeton gre v glavi Authorization');
    assert.equal(seen[0].url, '/v1/chat/completions', 'klic gre na Chat Completions');
    assert.equal(seen[0].body.model, 'testni/model', 'ime modela gre v telo');
    assert.equal(oidc.r.usage.in_tokens, 90, 'žetoni se preberejo (vhod)');
    console.log('  OIDC: zunanji model, Bearer <Vercel OIDC>, žetoni prebrani');

    // ── 3. privzeti naslov in model sta Gateway, ko gre za OIDC ───────────
    const defs = adapter({ VERCEL_OIDC_TOKEN: 'oidc-objava-123' });
    const d = (await defs).st;
    assert.equal(d.base, ext.GATEWAY_BASE, 'privzeti naslov je AI Gateway: ' + d.base);
    assert.equal(d.model, ext.GATEWAY_MODEL, 'privzeti model je gateway oblika: ' + d.model);
    assert(/^openai\//.test(d.model), 'ime modela ima obliko ponudnik/model: ' + d.model);
    console.log(`  privzeto z OIDC: ${ext.GATEWAY_BASE} · ${ext.GATEWAY_MODEL}`);

    // ── 4. lasten ključ ima prednost pred OIDC (BYOK) ─────────────────────
    const both = await adapter({ AI_API_KEY: 'sk-moj', VERCEL_OIDC_TOKEN: 'oidc-objava-123', AI_BASE_URL: url, AI_MODEL: 'testni/model' });
    assert(both.ok, 'klic z lastnim ključem uspe');
    assert.equal(both.st.auth, 'api_key', 'status: lasten ključ');
    assert.equal(seen[seen.length - 1].auth, 'Bearer sk-moj', 'lasten ključ ima prednost');
    console.log('  BYOK: AI_API_KEY ima prednost pred OIDC');

    // ── 5. stikalo AI_ENABLED=0 ugasne tudi ob OIDC ───────────────────────
    const killed = await adapter({ VERCEL_OIDC_TOKEN: 'oidc-objava-123', AI_ENABLED: '0', AI_BASE_URL: url });
    assert.equal(killed.ok, false, 'stikalo ugasne klic');
    assert.equal(killed.st.external, false, 'status: ni zunanji');
    console.log('  AI_ENABLED=0: tudi z OIDC nič ne gre v svet');

    console.log('✅ v3.75: zunanji model se na Vercelu prijavi z OIDC žetonom objave — brez ključa v okolju.');
  } finally {
    await new Promise((r) => stub.close(r));
  }
})().catch((e) => { console.error('❌', e); process.exit(1); });
