/* ─── Roksal · AI: zunanji ponudnik (v3.51, F3b) ──────────────────────────────
   Ta datoteka je EDINI kraj, od koder bi lahko šel klic na plačan model. Zato
   je privzeto UGASNJENA in se ne vključi sama od sebe:

     AI_PROVIDER=openai-compatible   (izbere tega ponudnika)
     AI_ENABLED=1                    (drugo, ločeno stikalo — ne zgodi se po nesreči)
     AI_API_KEY=…                    (ključ) — NA VERCELU NI POTREBEN:
                                     objava dobi `VERCEL_OIDC_TOKEN`, ki ga
                                     Vercel izda sam in velja le znotraj nje
     AI_BASE_URL=https://…           (naslov ponudnika)
     AI_MODEL=…                      (ime modela)

   Če manjka karkoli od tega, se modul javi kot `available: false` z razlogom,
   gateway pa ostane na lokalnem preizkuševalniku. Tako noben razvojni zagon in
   noben preizkus ne more nevede porabiti denarja.

   Kar ta ponudnik NE dela in kar ostane zunaj njega:
   - ne preverja proračuna (to naredi gateway PRED klicem),
   - ne piše v risbo (predlog gre skozi shemo, predogled in človeško potrditev),
   - ne pošilja ničesar iz baze razen besedila, ki ga sestavi cad/ai/prompt.js. */

const TIMEOUT_MS = 20000;

// Privzete vrednosti: ko jih enkrat nastavimo, je do priklopa potreben SAMO še
// ključ. Vse je mogoče prepisati z okoljem (npr. evropski ponudnik z drugim
// AI_BASE_URL in AI_MODEL).
const DEFAULT_BASE = 'https://api.openai.com/v1';
const DEFAULT_MODEL = 'gpt-4o-mini';
// Vercel AI Gateway: isti vmesnik (OpenAI Chat Completions), imena modelov pa
// so oblike `ponudnik/model`. Na objavi se prijavimo z OIDC žetonom, ki ga
// Vercel vbrizga sam — zato na Vercelu ni treba hraniti dolgotrajnega ključa.
const GATEWAY_BASE = 'https://ai-gateway.vercel.sh/v1';
const GATEWAY_MODEL = 'openai/gpt-4o-mini';

function settings() {
  const apiKey = String(process.env.AI_API_KEY || '');
  const oidc = String(process.env.VERCEL_OIDC_TOKEN || '');
  // vrstni red: lasten ključ (BYOK) > OIDC žeton objave > nič
  const auth = apiKey ? 'api_key' : (oidc ? 'vercel_oidc' : 'none');
  const onGateway = auth === 'vercel_oidc';
  return {
    // privzeto je nameravani ponudnik; AI_PROVIDER=mock ga izrecno izklopi
    provider: String(process.env.AI_PROVIDER || 'openai-compatible'),
    // stikalo za izklop: AI_ENABLED=0 ugasne tudi ob prisotnem ključu
    enabled: String(process.env.AI_ENABLED == null ? '1' : process.env.AI_ENABLED) !== '0',
    auth,
    key: apiKey || oidc,
    base: String(process.env.AI_BASE_URL || (onGateway ? GATEWAY_BASE : DEFAULT_BASE)).replace(/\/$/, ''),
    model: String(process.env.AI_MODEL || (onGateway ? GATEWAY_MODEL : DEFAULT_MODEL)),
  };
}

function status() {
  const c = settings();
  const missing = [];
  if (!c.enabled) missing.push('AI_ENABLED=0 (izklopljeno s stikalom)');
  if (!c.key) missing.push('AI_API_KEY');
  if (c.provider !== 'openai-compatible') missing.push(`AI_PROVIDER=${c.provider} (ni zunanji)`);
  const available = c.enabled && !!c.key && c.provider === 'openai-compatible';
  return {
    available,
    name: available ? 'openai-compatible' : 'mock',
    label: available
      ? `zunanji model (${c.model})`
      : 'deterministična pravila (brez klica na model)',
    external: available,
    model: c.model,
    auth: c.auth,
    base: available ? c.base : '',
    missing,
    reason: available ? '' : (!c.enabled
      ? 'Zunanji model je izklopljen s stikalom AI_ENABLED=0.'
      : (missing.length
        ? `Za zunanji model manjka: ${missing.join(', ')}. Na Vercelu ključa ne potrebujete — objava dobi VERCEL_OIDC_TOKEN, s katerim se prijavi na AI Gateway.`
        : 'Zunanji ponudnik ni pripravljen.')),
  };
}

async function run({ messages }) {
  const s = status();
  const c = settings();
  if (!s.available) throw new Error('Zunanji ponudnik ni pripravljen: ' + s.reason);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${c.base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${c.key}`,
      },
      body: JSON.stringify({
        model: c.model,
        messages,
        temperature: 0,
        max_tokens: Number(process.env.AI_MAX_TOKENS) || 300,
        response_format: { type: 'json_object' },
      }),
      signal: ctrl.signal,
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Ponudnik je vrnil ${res.status}: ${text.slice(0, 300)}`);
    let data = null;
    try { data = JSON.parse(text); } catch (e) { throw new Error('Odgovor ponudnika ni JSON.'); }
    const content = data && data.choices && data.choices[0] && data.choices[0].message
      ? String(data.choices[0].message.content || '')
      : '';
    const usage = (data && data.usage) || {};
    return {
      output_text: content,
      prompt_text: messages.map((m) => m.content).join('\n'),
      usage: {
        in_tokens: Number(usage.prompt_tokens) || undefined,
        out_tokens: Number(usage.completion_tokens) || undefined,
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { status, settings, run, DEFAULT_BASE, DEFAULT_MODEL, GATEWAY_BASE, GATEWAY_MODEL };
