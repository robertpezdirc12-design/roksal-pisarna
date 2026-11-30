# v3.27: specifikacija materiala — samostojen A4 dokument
import io, sys

P = 'public/workshop.js'
s = io.open(P, encoding='utf-8').read()

anchor = """// Razrez: best-fit decreasing + kerf + kode kosov + odrezki."""
assert s.count(anchor) == 1

block = r"""// ── v3.27: specifikacija materiala (samostojen dokument, A4) ───────────────
// Dokument je namenjen tiskanju in pošiljanju: izmera, izračun, pravila,
// naročilo po pakiranjih in masa. Narejen je kot samostojna HTML stran z
// vgrajenim CSS — deluje brez interneta in brez knjižnic.
const WS_SPEC_PREFIX = { ograja: 'ORG', terasa: 'TER', fasada: 'FAS', pregradna: 'PRE', stopnice: 'STO', klop: 'KLO', napusc: 'NAP' };

function wsSpecCode(d, m) {
  const t = String(d.title || '') + '|' + (m.system || '') + '|' + [d.length_cm, d.height_cm, d.post_spacing].join('-');
  let h = 0;
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) % 100000;
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `SP-${WS_SPEC_PREFIX[m.system] || 'SPE'}-${dd}${mm}-${String(h).padStart(5, '0').slice(-3)}`;
}

function wsSpecIzmere(d, m) {
  const sys = wsSys(m.system);
  const rows = [
    [sys.dims.l, `${num(d.length_cm)} cm`],
    [sys.dims.h, `${num(d.height_cm)} cm`],
    [sys.dims.s, `${num(d.post_spacing)} cm`],
  ];
  if (m.system === 'stopnice') rows.push(['Gaz stopnice', `${num(d.tread_cm)} cm`]);
  if (m.system === 'klop') rows.push(['Naslon', Number(d.back_cm) > 0 ? `${num(d.back_cm)} cm` : 'brez naslona']);
  if (['terasa', 'fasada', 'napusc', 'pregradna', 'stopnice', 'klop'].includes(m.system)) {
    rows.push(['Reža med deskami', `${num(d.board_gap)} mm`]);
  }
  rows.push(['Deska', `${num(d.board_w)} mm`]);
  rows.push(['Smer desk', d.board_dir === 'pokoncno' ? 'pokončno' : 'vzdolž']);
  if (m.system === 'ograja') {
    rows.push(['Podlaga za pritrditev', d.support === 'okrogle' ? 'okrogle cevi (!)' : 'ravne površine']);
    if (d.trough === 'da') rows.push(['Korito', 'da — kovinska konstrukcija na 70 cm']);
  }
  return rows;
}

function wsSpecHtml(d, m, opt) {
  const o = opt || {};
  const sys = wsSys(m.system);
  const code = o.code || wsSpecCode(d, m);
  const date = (o.date || new Date()).toLocaleDateString('sl-SI');
  const esc2 = (v) => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const mone = (typeof money === 'function') ? money : (v) => num(v) + ' €';
  const izmere = wsSpecIzmere(d, m);
  const rules = m.rules || [];
  const bad = rules.filter((r) => r.ok === false);
  const order = m.order || [];
  const ship = {
    bars: m.shipBars != null ? m.shipBars : m.barsCount,
    kg: m.shipKg != null ? m.shipKg : m.kg,
    minor: order.filter((l) => l.minor).length,
  };
  const proj = o.project || '';
  const client = o.client || '';
  const monter = o.monter || '';

  const kv = (rows) => `
    <table class="kv">
      ${rows.map(([k, v]) => `<tr><th>${esc2(k)}</th><td>${esc2(v)}</td></tr>`).join('')}
    </table>`;

  const calcRows = [
    ['Kosov skupaj', `${num(m.piecesCount)} kos`],
    ...(m.kind === 'fence' ? [['Dolžina (obseg)', `${num(m.lineM, 2)} m`]] : []),
    ['Površina', `${num(m.areaM2, 2)} m²`],
    ['Palic', `${num(m.barsCount)} kos`],
    ['Odpad', `${num(m.wastePct, 1)} %`],
    ['Masa palic', `${num(Math.round(m.kg))} kg`],
    ['Material (ocena)', mone(m.material)],
    [`Montaža (${m.montaza.unit})`, `${num(m.montaza.qty)} ${m.montaza.unit} · ${mone(m.montaza.sum)}`],
    ['Skupaj (ocena)', mone(m.total)],
  ];

  const ruleRows = rules.map((r) => `
    <tr class="${r.ok === false ? 'bad' : 'ok'}">
      <td class="mk">${r.ok === false ? '⚠' : '✓'}</td>
      <td><b>${esc2(r.label)}</b><div class="mut">${esc2(r.text)}</div>${r.rule ? `<div class="mut2">${esc2(r.rule)}</div>` : ''}</td>
    </tr>`).join('');

  const orderRows = order.map((l) => `
    <tr>
      <td class="c">${esc2(l.code)}</td>
      <td>${esc2(l.name)}${l.assumed ? ' <sup>†</sup>' : ''}${l.minor && l.packs && l.packs.length ? `<div class="mut2">${esc2(l.packText)}</div>` : ''}</td>
      <td class="r">${num(l.qty)}</td>
      <td class="r b">${num(l.order)}</td>
    </tr>`).join('');

  return `<!doctype html>
<html lang="sl"><head><meta charset="utf-8" />
<title>${esc2(code)} — specifikacija materiala</title>
<style>
  @page { size: A4 portrait; margin: 14mm 13mm 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 10.5pt/1.45 Inter, "Segoe UI", system-ui, -apple-system, sans-serif; color: #1c1917; background: #fff; }
  .sheet { max-width: 190mm; margin: 0 auto; padding: 0; }
  header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1f3d2b; padding-bottom: 6mm; }
  .brand b { display: block; font-size: 15pt; letter-spacing: .12em; color: #1f3d2b; }
  .brand span { font-size: 8.5pt; text-transform: uppercase; letter-spacing: .1em; color: #57534e; }
  .meta { text-align: right; font-size: 8.5pt; color: #57534e; line-height: 1.6; }
  .meta b { color: #1c1917; font-size: 10pt; letter-spacing: .04em; }
  h1 { font-size: 15pt; margin: 5mm 0 1mm; }
  .sub { margin: 0 0 4mm; font-size: 9pt; color: #57534e; }
  h2 { font-size: 10pt; text-transform: uppercase; letter-spacing: .08em; color: #1f3d2b;
       margin: 6mm 0 2mm; border-bottom: 1px solid #e7e3de; padding-bottom: 1.2mm; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; }
  table { width: 100%; border-collapse: collapse; }
  .kv th, .kv td { text-align: left; padding: 1.1mm 0; font-size: 9.5pt; vertical-align: top; border-bottom: 1px solid #f2efeb; }
  .kv th { color: #57534e; font-weight: 500; width: 52%; }
  .kv td { font-weight: 600; text-align: right; }
  .rules td { padding: 1.4mm 0; border-bottom: 1px solid #f2efeb; vertical-align: top; font-size: 9.5pt; }
  .rules .mk { width: 7mm; font-size: 11pt; color: #16a34a; }
  .rules tr.bad .mk { color: #b45309; }
  .mut { color: #44403c; }
  .mut2 { color: #78716c; font-size: 8.5pt; }
  .ord th { font-size: 8pt; text-transform: uppercase; letter-spacing: .06em; color: #57534e;
            text-align: left; padding: 1.4mm 1.5mm; border-bottom: 1.4px solid #d6d2cc; }
  .ord td { padding: 1.5mm 1.5mm; border-bottom: 1px solid #f2efeb; font-size: 9.5pt; vertical-align: top; }
  .ord .c { font-family: ui-monospace, Menlo, monospace; font-size: 8.5pt; color: #57534e; width: 16mm; }
  .ord .r { text-align: right; white-space: nowrap; width: 18mm; }
  .ord .b { font-weight: 700; }
  .ord tfoot td { border-top: 1.4px solid #d6d2cc; border-bottom: 0; font-weight: 700; }
  .ship { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; margin-top: 3mm; }
  .ship div { border: 1px solid #e7e3de; border-radius: 2mm; padding: 2.5mm 3mm; }
  .ship span { display: block; font-size: 8pt; color: #57534e; }
  .ship b { font-size: 12pt; }
  .note { margin-top: 5mm; font-size: 8.5pt; color: #57534e; line-height: 1.5; }
  .note b { color: #b45309; }
  .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 12mm; margin-top: 10mm; }
  .sign div { border-top: 1px solid #1c1917; padding-top: 1.5mm; font-size: 8.5pt; color: #57534e; }
  .foot { margin-top: 6mm; border-top: 1px solid #e7e3de; padding-top: 2mm; font-size: 7.5pt; color: #78716c;
          display: flex; justify-content: space-between; }
  .tot { background: #f7f6f4; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } .noprint { display: none !important; } }
  .noprint { text-align: center; margin: 6mm 0; }
  .noprint button { font: inherit; padding: 3mm 6mm; border-radius: 2mm; border: 0; background: #1f3d2b; color: #fff; cursor: pointer; }
</style></head>
<body>
<div class="sheet">
  <div class="noprint"><button onclick="window.print()">Natisni / shrani kot PDF</button></div>

  <header>
    <div class="brand"><b>ROKSAL</b><span>WoodCore · specifikacija materiala</span></div>
    <div class="meta">
      Št. <b>${esc2(code)}</b><br />
      Datum: ${esc2(date)}<br />
      Sistem: ${esc2(sys.label)}
    </div>
  </header>

  <h1>${esc2(sys.label)}${d.title ? ' — ' + esc2(d.title) : ''}</h1>
  <p class="sub">${[
    proj ? 'Naročilo: ' + esc2(proj) : '',
    client ? 'Kupec: ' + esc2(client) : '',
    monter ? 'Izmeril: ' + esc2(monter) : '',
  ].filter(Boolean).join(' · ') || 'Izmera s terena'}</p>

  <h2>Izmera in izračun</h2>
  <div class="cols">
    ${kv(izmere)}
    ${kv(calcRows)}
  </div>

  <h2>Pravila montaže ${bad.length ? `— ${bad.length} opozoril` : '— vse v redu'}</h2>
  <table class="rules">${ruleRows}</table>

  <h2>Naročilo materiala</h2>
  <table class="ord">
    <thead><tr><th>Koda</th><th>Artikel</th><th class="r">Min.</th><th class="r">Naroči</th></tr></thead>
    <tbody>${orderRows}</tbody>
    <tfoot><tr><td colspan="2">Skupaj kosov za naročilo</td><td class="r"></td><td class="r">${num(m.orderPcs)}</td></tr></tfoot>
  </table>
  <div class="ship">
    <div><span>Palic</span><b>${num(ship.bars)}</b></div>
    <div><span>Masa palic</span><b>${num(Math.round(ship.kg))} kg</b></div>
    <div><span>Drobnih postavk</span><b>${num(ship.minor)}</b></div>
  </div>

  <p class="note">
    <b>†</b> Pakiranje je predpostavka — <b>potrdi pri dobavitelju</b>. Količine so minimalne; zaokrožene so na
    pakiranje (spone, vijaki, pritrdilni kompleti).<br />
    Masa velja za palice; drobni material (vijaki, spone) ni vračunan.<br />
    Pravila preverjajo objavljena navodila WoodCore — niso statični izračun in ne nadomeščajo odgovornega
    projektanta ali preverbe nosilnosti obstoječe konstrukcije.
  </p>

  <div class="sign">
    <div>Izmeril / monter</div>
    <div>Naročnik / potrditev</div>
  </div>

  <div class="foot">
    <span>Roksal · WoodCore — specifikacija ${esc2(code)}</span>
    <span>Narejeno v prodajni pisarni Roksal</span>
  </div>
</div>
</body></html>`;
}

// odpre dokument v novem oknu in ponudi tisk/PDF
function wsPrintSpec(d, m, opt) {
  const w = window.open('', '_blank');
  if (!w) return toast('Brskalnik je preprečil odpiranje okna — uporabi »Prenesi HTML«.', 'err');
  w.document.open();
  w.document.write(wsSpecHtml(d, m, opt));
  w.document.close();
  w.focus();
  setTimeout(() => { try { w.print(); } catch (e) {} }, 500);
  return w;
}

// prenos dokumenta (deluje tudi brez interneta in brez tiska)
function wsDownloadSpec(d, m, opt) {
  try {
    const html = wsSpecHtml(d, m, opt);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(d.title || 'specifikacija').replace(/[^\wčšžćđ\- ]+/gi, '').trim().replace(/\s+/g, '-')}-specifikacija.html`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Specifikacija je prenesena — odpreš jo tudi brez signala.', 'ok');
  } catch (e) {
    toast('Prenos ni mogoč v tem predogledu.', 'err');
  }
}

"""

s = s.replace(anchor, block + anchor, 1)
io.open(P, 'w', encoding='utf-8').write(s)
print('workshop.js +%d' % len(block))
