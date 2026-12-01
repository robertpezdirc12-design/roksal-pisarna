/* ─── Roksal · AI: zunanji ponudnik (v3.51, F3b) ──────────────────────────────
   Ta datoteka je EDINI kraj, od koder bi lahko šel klic na plačan model. Zato
   je privzeto UGASNJENA in se ne vključi sama od sebe:

     AI_PROVIDER=openai-compatible   (izbere tega ponudnika)
     AI_ENABLED=1                    (drugo, ločeno stikalo — ne zgodi se po nesreči)
     AI_API_KEY=…                    (ključ)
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

function status() {
  const enabled = String(process.env.AI_ENABLED || '') === '1';
  const provider = String(process.env.AI_PROVIDER || 'mock');
  const key = String(process.env.AI_API_KEY || '');
  const base = String(process.env.AI_BASE_URL || '').replace(/\/$/, '');
  const model = String(process.env.AI_MODEL || '');
  const missing = [];
  if (!enabled) missing.push('AI_ENABLED=1');
  if (!key) missing.push('AI_API_KEY');
  if (!base) missing.push('AI_BASE_URL');
  if (!model) missing.push('AI_MODEL');
  const available = provider === 'openai-compatible' && missing.length === 0;
  return {
    available,
    name: available ? 'openai-compatible' : 'mock',
    label: available
      ? `zunanji model (${model})`
      : 'deterministična pravila (brez klica na model)',
    external: available,
    model: available ? model : '',
    missing,
    reason: available ? '' : (provider !== 'openai-compatible'
      ? 'Zunanji ponudnik ni izbran (AI_PROVIDER).'
      : `Za zunanji model manjka: ${missing.join(', ')}.`),
  };
}

async function run({ messages }) {
  const s = status();
  if (!s.available) throw new Error('Zunanji ponudnik ni pripravljen: ' + s.reason);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(s.base ? `${process.env.AI_BASE_URL.replace(/\/$/, '')}/chat/completions` : '', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.AI_API_KEY}`,
      },
      body: JSON.stringify({
        model: s.model,
        messages,
        temperature: 0,
        max_tokens: 300,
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

module.exports = { status, run };
