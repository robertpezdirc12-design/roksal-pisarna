/* ─── Roksal · AI gateway: proračun in merjenje porabe (v3.50, F4) ────────────
   Vsak klic »pametnega« opravila gre skozi to funkcijo, tudi ko ponudnik še ni
   priključen. Trije razlogi:

   1. MEJA PRED KLICEM, NE PO NJEM. Če bi šteli šele za nazaj, bi ena zanka v
      kodi (ali ena ponovitev v vmesniku) porabila mesečni proračun, preden bi
      kdor koli opazil. Zato se vsak poskus najprej preveri; zavrnjen poskus se
      zapiše kot `blocked` in NE porabi opravila.
   2. PORABA JE NA OPRAVILO. Vsaka vrstica v `ai_runs` pove opravilo, ponudnika,
      žetone in ceno po ceniku, ki je veljal v tistem trenutku — kasnejša
      sprememba cenika ne prepiše zgodovine.
   3. BREZ ZUNANJEGA KLICA, DOKLER NI ODLOČITVE. Privzeti ponudnik je `mock`:
      deterministični razčlenjevalnik (cad/ai/rules.js) brez mreže. Cene so
      privzeto 0 €/1k žetonov; ko bo v F3b priključen pravi model, se vpišejo
      cene in takrat se začne meriti v denarju. Do takrat je poraba v € 0,00 —
      in to v vmesniku tudi piše, da ne bi kdo mislil, da je kaj skrito.

   Preizkus (tests/v350.test.js) preveri oboje: da je poraba zabeležena in da
   meja res vrne 402 z razumljivim sporočilom. */

const rules = require('./rules');
const prompt = require('./prompt');
const schema = require('./schema');
const external = require('./provider-external');

const period = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

// privzete meje: mesečno, za celotno pisarno. 0 pomeni »izklopljeno« (vse blokirano).
const DEFAULTS = { limit_eur: 10, limit_tasks: 200, price_in: 0, price_out: 0 };

const TASKS = {
  ping: { label: 'preizkus merjenja', out_hint: 40 },
  'cad.edit': { label: 'predlog spremembe modela', out_hint: 60 },
};

// ── ponudniki ────────────────────────────────────────────────────────────────
// Vsak ponudnik vrne { prompt_text, output_text } (+ po želji usage iz odgovora
// ponudnika). Žetone, kadar jih ponudnik ne pove, izračuna gateway sam
// (≈ 4 znaki = 1 žeton) — da so vse poti merjene enako.
//
// Zunanji ponudnik je privzeto ugasnjen (glej provider-external.js): brez njega
// gateway uporabi lokalna pravila, ki ne potrebujejo mreže. V obeh primerih gre
// odgovor skozi isto shemo (cad/ai/schema.js) — predlog, ki ni veljaven, se
// zavrže enako, ne glede na to, kdo ga je sestavil.
const PROVIDERS = {
  mock: {
    name: 'mock',
    label: 'deterministična pravila (brez klica na model)',
    external: false,
    run({ task, input, drawing }) {
      if (task === 'ping') {
        const out = { ok: true, echo: String(input.text || '').slice(0, 200) };
        return { prompt_text: String(input.text || ''), output_text: JSON.stringify(out) };
      }
      if (task === 'cad.edit') {
        const built = prompt.buildMessages(drawing || {}, String(input.request || ''));
        return { prompt_text: built.messages.map((m) => m.content).join('\n'), output_text: JSON.stringify(rules.suggest(input.request)) };
      }
      throw new Error('Neznano opravilo: ' + task);
    },
  },
  'openai-compatible': {
    name: 'openai-compatible',
    get label() { return external.status().label; },
    get external() { return true; },
    async run({ task, input, drawing }) {
      const built = prompt.buildMessages(drawing || {}, String(input.request || ''));
      return external.run({ task, messages: built.messages });
    },
  },
};

// izbira ponudnika: zunanji le, če je izrecno vklopljen in ima vse nastavitve
function provider() {
  const st = external.status();
  return st.available ? PROVIDERS['openai-compatible'] : PROVIDERS.mock;
}

function providerStatus() {
  const st = external.status();
  const p = provider();
  return { name: p.name, label: p.label, external: !!p.external, model: st.model || '', missing: st.missing || [], reason: st.reason || '' };
}

const tokensOf = (text) => Math.max(0, Math.ceil(String(text || '').length / 4));
const eurOf = (tokens, per1k) => Math.round((tokens / 1000) * Number(per1k || 0) * 10000) / 10000;

// ── meje ─────────────────────────────────────────────────────────────────────
async function getBudget(dbq, p = period()) {
  const row = await dbq.get('SELECT * FROM ai_budget WHERE period=?', p);
  if (!row) return { period: p, ...DEFAULTS, source: 'privzeto', updated_at: '' };
  return {
    period: p,
    limit_eur: Number(row.limit_eur),
    limit_tasks: Number(row.limit_tasks),
    price_in: Number(row.price_in_per_1k || 0),
    price_out: Number(row.price_out_per_1k || 0),
    source: 'nastavitve',
    updated_at: row.updated_at || '',
  };
}

function validateBudget(patch) {
  const errors = [];
  const out = {};
  if (patch.limit_eur !== undefined) {
    const v = Number(patch.limit_eur);
    if (!isFinite(v) || v < 0 || v > 10000) errors.push('Mesečna meja v € mora biti med 0 in 10.000.');
    else out.limit_eur = Math.round(v * 100) / 100;
  }
  if (patch.limit_tasks !== undefined) {
    const v = Number(patch.limit_tasks);
    if (!Number.isInteger(v) || v < 0 || v > 100000) errors.push('Mesečna meja opravil mora biti celo število med 0 in 100.000.');
    else out.limit_tasks = v;
  }
  if (patch.price_in !== undefined) {
    const v = Number(patch.price_in);
    if (!isFinite(v) || v < 0 || v > 1000) errors.push('Cena vhodnih žetonov mora biti med 0 in 1.000 €/1k.');
    else out.price_in = Math.round(v * 10000) / 10000;
  }
  if (patch.price_out !== undefined) {
    const v = Number(patch.price_out);
    if (!isFinite(v) || v < 0 || v > 1000) errors.push('Cena izhodnih žetonov mora biti med 0 in 1.000 €/1k.');
    else out.price_out = Math.round(v * 10000) / 10000;
  }
  if (!Object.keys(out).length && !errors.length) errors.push('Nič za spremeniti.');
  return { errors, values: out };
}

async function setBudget(dbq, p, patch, user) {
  const { errors, values } = validateBudget(patch || {});
  if (errors.length) return { ok: false, errors };
  const cur = await getBudget(dbq, p);
  const next = {
    limit_eur: values.limit_eur === undefined ? cur.limit_eur : values.limit_eur,
    limit_tasks: values.limit_tasks === undefined ? cur.limit_tasks : values.limit_tasks,
    price_in: values.price_in === undefined ? cur.price_in : values.price_in,
    price_out: values.price_out === undefined ? cur.price_out : values.price_out,
  };
  const at = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const by = (user && (user.name || user.email)) || '';
  await dbq.run(
    `INSERT INTO ai_budget (period, limit_eur, limit_tasks, price_in_per_1k, price_out_per_1k, updated_at, updated_by)
     VALUES (?,?,?,?,?,?,?)
     ON CONFLICT(period) DO UPDATE SET limit_eur=excluded.limit_eur, limit_tasks=excluded.limit_tasks,
       price_in_per_1k=excluded.price_in_per_1k, price_out_per_1k=excluded.price_out_per_1k,
       updated_at=excluded.updated_at, updated_by=excluded.updated_by`,
    p, next.limit_eur, next.limit_tasks, next.price_in, next.price_out, at, by);
  return { ok: true, budget: await getBudget(dbq, p) };
}

// ── poraba ───────────────────────────────────────────────────────────────────
async function usage(dbq, p = period()) {
  const rows = await dbq.all('SELECT * FROM ai_runs WHERE period=? ORDER BY id', p);
  const ok = rows.filter((r) => r.status === 'ok');
  const sum = (list, k) => list.reduce((a, r) => a + Number(r[k] || 0), 0);
  const byTask = {};
  ok.forEach((r) => {
    byTask[r.task] = byTask[r.task] || { task: r.task, tasks: 0, in_tokens: 0, out_tokens: 0, cost_eur: 0 };
    const b = byTask[r.task];
    b.tasks += 1;
    b.in_tokens += Number(r.in_tokens || 0);
    b.out_tokens += Number(r.out_tokens || 0);
    b.cost_eur += Number(r.cost_eur || 0);
  });
  return {
    period: p,
    tasks: ok.length,
    blocked: rows.filter((r) => r.status === 'blocked').length,
    errors: rows.filter((r) => r.status === 'error').length,
    in_tokens: sum(ok, 'in_tokens'),
    out_tokens: sum(ok, 'out_tokens'),
    cost_eur: Math.round(sum(ok, 'cost_eur') * 10000) / 10000,
    by_task: Object.values(byTask).map((b) => ({ ...b, cost_eur: Math.round(b.cost_eur * 10000) / 10000 })),
    recent: rows.slice(-20).reverse(),
  };
}

// odgovor ponudnika (besedilo) → preverjen predlog. Za `ping` je to samo JSON.
function shapeOutput(task, text) {
  const parsed = prompt.parseAnswer(text);
  if (task === 'ping') return parsed.ok ? parsed.value : { ok: false, error: parsed.error };
  if (!parsed.ok) return { tool: null, unclear: true, reason: parsed.error, invalid: true };
  const v = schema.validateSuggestion(parsed.value);
  if (!v.ok) {
    return { tool: null, unclear: true, invalid: true, reason: v.errors.join(' · '), errors: v.errors };
  }
  if (v.unclear) return { tool: null, unclear: true, reason: v.reason };
  return { tool: v.tool, args: v.args };
}

// ── en klic skozi gateway ────────────────────────────────────────────────────
/**
 * @param dbq  {all,get,run} (sqlite ali pg)
 * @param {object} o {task, input, user}
 * @returns {Promise<{ok:boolean, code?:string, http?:number, message?:string, run_id?:number,
 *                    output?:object, usage?:object, budget:object}>}
 */
async function run(dbq, { task, input = {}, user }) {
  if (!TASKS[task]) {
    return { ok: false, code: 'ai_unknown_task', http: 400, message: 'Neznano opravilo: ' + task, budget: await getBudget(dbq) };
  }
  const p = period();
  const b = await getBudget(dbq, p);
  const u = await usage(dbq, p);
  const prov = provider();

  // ocena stroška tega opravila: vhod iz dolžine zahteve, izhod po zgornji oceni
  const est_in = tokensOf(JSON.stringify(input));
  const est_cost = eurOf(est_in, b.price_in) + eurOf(TASKS[task].out_hint, b.price_out);
  const wouldSpend = Math.round((u.cost_eur + est_cost) * 10000) / 10000;

  // sporočilo mora povedati, KATERA meja je bila dosežena in koliko je porabljeno
  const eur = (v) => Number(v || 0).toLocaleString('sl-SI', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const reasons = [];
  if (u.tasks + 1 > b.limit_tasks) {
    reasons.push(b.limit_tasks === 0
      ? 'meja opravil je izklopljena (0)'
      : `porabljenih ${u.tasks} od ${b.limit_tasks} opravil v mesecu ${p}`);
  }
  if (wouldSpend >= b.limit_eur) reasons.push(`${eur(u.cost_eur)} od ${eur(b.limit_eur)} v mesecu ${p}`);
  if (reasons.length) {
    const message = `Mesečni proračun za AI je izčrpan (${reasons.join(', ')}). `
      + 'Zvišajte mejo v Nastavitvah → AI proračun ali počakajte na nov mesec.';
    const ins = await dbq.run(
      `INSERT INTO ai_runs (period, task, provider, model, status, in_tokens, out_tokens, cost_eur, ms, error, created_by, note)
       VALUES (?,?,?,?,?,0,0,0,0,?,?,?)`,
      p, task, prov.name, prov.name, 'blocked', message, (user && (user.name || user.email)) || '', 'zavrnjeno pred klicem');
    return {
      ok: false, code: 'ai_budget', http: 402, message,
      run_id: ins.lastInsertRowid == null ? null : Number(ins.lastInsertRowid),
      budget: { ...b, spent_eur: u.cost_eur, tasks: u.tasks, remaining_eur: Math.max(0, Math.round((b.limit_eur - u.cost_eur) * 100) / 100), remaining_tasks: Math.max(0, b.limit_tasks - u.tasks) },
    };
  }

  const t0 = Date.now();
  let result;
  let status = 'ok';
  let error = '';
  try {
    result = await prov.run({ task, input, drawing: input.drawing });
  } catch (e) {
    status = 'error';
    error = String(e.message || e);
  }
  const ms = Date.now() - t0;
  // če ponudnik sam pove, koliko žetonov je porabil, mu verjamemo bolj kot
  // oceni iz dolžine besedila — drugače ostane ocena ≈ 4 znaki = 1 žeton
  const inT = result && result.usage && result.usage.in_tokens ? Number(result.usage.in_tokens)
    : result ? tokensOf(result.prompt_text) : est_in;
  const outT = result && result.usage && result.usage.out_tokens ? Number(result.usage.out_tokens)
    : result ? tokensOf(result.output_text) : 0;
  const cost = Math.round((eurOf(inT, b.price_in) + eurOf(outT, b.price_out)) * 10000) / 10000;
  const ins = await dbq.run(
    `INSERT INTO ai_runs (period, task, provider, model, status, in_tokens, out_tokens, cost_eur, ms, error, created_by, note)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    p, task, prov.name, prov.name, status, inT, outT, cost, ms, error, (user && (user.name || user.email)) || '', prov.external ? '' : 'brez zunanjega klica');
  const after = await usage(dbq, p);
  return {
    ok: status === 'ok',
    code: status === 'ok' ? undefined : 'ai_error',
    http: status === 'ok' ? 200 : 502,
    message: status === 'ok' ? undefined : error,
    run_id: ins.lastInsertRowid == null ? null : Number(ins.lastInsertRowid),
    output: result ? shapeOutput(task, result.output_text) : null,
    usage: { in_tokens: inT, out_tokens: outT, cost_eur: cost, ms, provider: prov.name, external: !!prov.external },
    budget: {
      ...b, spent_eur: after.cost_eur, tasks: after.tasks,
      remaining_eur: Math.max(0, Math.round((b.limit_eur - after.cost_eur) * 100) / 100),
      remaining_tasks: Math.max(0, b.limit_tasks - after.tasks),
    },
  };
}

module.exports = { period, DEFAULTS, TASKS, PROVIDERS, provider, providerStatus, getBudget, setBudget, validateBudget, usage, run, shapeOutput };
