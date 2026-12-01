/* ─── Roksal · AI: navodilo za model in branje odgovora (v3.51, F3b) ──────────
   Model dobi natanko toliko podatkov, kolikor jih potrebuje za predlog: sistem,
   mere in odske načrta ter zahtevo človeka. Ne dobi cen, strank, naslovov ali
   česar koli drugega iz baze — kar ni v tem besedilu, tega ne more ponoviti
   nazaj v svet.

   Odgovor mora biti strog JSON; če ni, ga ne popravljamo na ugibanje, ampak
   vrnemo napako. Predlog nato preveri cad/ai/schema.js, sledi obvezni predogled
   in človeška potrditev. */

const FIELD_HINTS = {
  height_cm: 'višina (cm) — pri terasi in napušču se imenuje globina',
  length_cm: 'dolžina (cm)',
  post_spacing: 'razmik stebrov/nosilcev (cm)',
  post_size: 'debelina stebra oz. širina nosilca (mm)',
  board_w: 'širina deske (mm)',
  board_gap: 'reža med deskami (mm)',
  board_dir: 'smer desk: vzdolz ali pokoncno',
};

// Naslov načrta vsebuje ime stranke (»Ograja 18 m – Hočevar«). Model za predlog
// mere ne potrebuje priimka, zato ga NE pošiljamo: odrežemo del za ločilom.
function stripClient(title) {
  const t = String(title || '').trim();
  const cut = t.split(/\s+[–—-]\s+/)[0];
  return String(cut || '').trim().slice(0, 80);
}

function drawingBrief(drawing) {
  const segs = Array.isArray(drawing.segments) ? drawing.segments : (() => {
    try { return JSON.parse(drawing.segments || '[]'); } catch (e) { return []; }
  })();
  return {
    title: stripClient(drawing.title),
    system: String(drawing.system || ''),
    rev: Number(drawing.rev) || 1,
    height_cm: Number(drawing.height_cm) || 0,
    length_cm: Number(drawing.length_cm) || 0,
    post_spacing: Number(drawing.post_spacing) || 0,
    post_size: Number(drawing.post_size) || 0,
    board_w: Number(drawing.board_w) || 0,
    board_gap: Number(drawing.board_gap) || 0,
    board_dir: String(drawing.board_dir || ''),
    segments: segs.map((s) => ({ label: String(s.label || ''), cm: Number(s.cm) || 0 })),
  };
}

function buildMessages(drawing, request) {
  const brief = drawingBrief(drawing);
  const system = [
    'Si pomočnik v mizarski pisarni. Iz slovenske zahteve pripravi PREDLOG klica orodja nad načrtom.',
    'Odgovori SAMO z JSON objektom, brez razlage in brez ovoja ```.',
    'Dovoljene oblike:',
    '{"tool":"set_parameter","args":{"field":"<polje>","value":<število ali enum>}}',
    '{"tool":"add_segment","args":{"length_cm":<število>,"label":"<A-9, največ 2 znaka>"}}',
    '{"tool":"remove_segment","args":{"label":"<oznaka>"}}',
    '{"unclear":true,"reason":"<kaj manjka>"}',
    `Dovoljena polja: ${Object.keys(FIELD_HINTS).join(', ')}.`,
    `Pomeni: ${Object.entries(FIELD_HINTS).map(([k, v]) => `${k} = ${v}`).join('; ')}.`,
    'Ne izmišljuj si polj, orodij ali enot. Če iz zahteve ni razvidno, katero mero in na koliko, vrni unclear.',
    'Mere, ki jih uporabnik ne omeni, pusti pri miru — predlog spremeni eno stvar.',
  ].join('\n');
  const user = [
    `Načrt: ${brief.title} (${brief.system}), revizija R${brief.rev}.`,
    `Mere: ${brief.height_cm} cm višina, ${brief.length_cm} cm dolžina, razmik ${brief.post_spacing} cm, steber ${brief.post_size} mm, deska ${brief.board_w} mm, reža ${brief.board_gap} mm, smer ${brief.board_dir}.`,
    brief.segments.length ? `Odseki: ${brief.segments.map((s) => `${s.label} ${s.cm} cm`).join(', ')}.` : 'Načrt nima odsekov.',
    `Zahteva: ${request}`,
  ].join('\n');
  return { messages: [{ role: 'system', content: system }, { role: 'user', content: user }], brief };
}

// iz besedila izlušči JSON; če ga ni, vrne napako, ki jo človek razume
function parseAnswer(text) {
  const raw = String(text || '').trim();
  if (!raw) return { ok: false, error: 'Model je vrnil prazen odgovor.' };
  const fenced = raw.replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
  const start = fenced.indexOf('{');
  const end = fenced.lastIndexOf('}');
  if (start < 0 || end <= start) return { ok: false, error: 'V odgovoru ni bilo JSON predloga.' };
  try {
    return { ok: true, value: JSON.parse(fenced.slice(start, end + 1)) };
  } catch (e) {
    return { ok: false, error: 'Odgovora ni bilo mogoče prebrati kot JSON: ' + e.message };
  }
}

module.exports = { buildMessages, parseAnswer, drawingBrief, stripClient, FIELD_HINTS };
