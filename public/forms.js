/* ─── Roksal · Meritveni listi (v3.2) ────────────────────────────────────────
   Za monterja, ki na teren ne vzame telefona ali tablice: doma natisne prazen
   meritveni list (A4), na objektu meri z metrom in piše vanj — polja na listu
   so enaka poljem v aplikaciji, zato se podatki pozneje vnesejo brez prevajanja.
   List ima tudi mrežo za ročno skico, kontrolni seznam in podpis.

   Vzorec: terenski obrazci, ki jih uporabljajo monterji (meritveni list +
   skica + kontrolni seznam na enem A4) in nato vnos v aplikacijo
   (»paper → digital«), kot to delajo Hover/ArcSite pri zajemu brez naprave.   */

const FORM_SYSTEMS = {
  ograja: { label: 'Ograja', icon: 'railing', note: 'Balkon, terasa, dvorišče — vodoravne ali pokončne deske.' },
  terasa: { label: 'Terasa', icon: 'grid', note: 'Deske, nosilci, spone, obroba in odvod vode.' },
  fasada: { label: 'Fasada', icon: 'layers', note: 'Fasadne deske, profili, odprtine (okna, vrata) in distančniki.' },
};

async function renderForms() {
  const view = document.getElementById('view');
  view.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Meritveni listi</h2>
        <p>Natisni doma, izmeri na objektu z metrom in vpiši v list — polja so enaka kot v aplikaciji,
           zato jih pozneje lažje ročno prepišeš v aplikacijo. Vsak list ima tudi mrežo za ročno skico,
           kontrolni seznam in podpis.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" id="fm-print-all">Natisni vse tri (A4)</button>
      </div>
    </div>

    <div class="fm-cards">
      ${Object.keys(FORM_SYSTEMS).map((k) => {
        const f = FORM_SYSTEMS[k];
        return `<div class="card fm-card">
          <div class="card-head"><div><h3>${icon(f.icon, 16)} ${f.label}</h3><p class="sub">${f.note}</p></div></div>
          <ul class="fm-list">${formFields(k).slice(0, 6).map((s) => `<li>${esc(s.title)}</li>`).join('')}</ul>
          <div class="fm-actions">
            <button class="btn btn-sm btn-primary" data-fm="${k}">${icon('printer', 14)} Natisni</button>
            <button class="btn btn-sm btn-ghost" data-fm-preview="${k}">Predogled</button>
          </div>
        </div>`;
      }).join('')}
    </div>

    <div class="card" style="margin-top:16px">
      <div class="card-head"><h3>Kako izpolnjen list vneseš v aplikacijo</h3></div>
      <div class="fm-how">
        <div class="fm-step"><b>1</b><span>Izmeri in vpiši mere v list (dolžina, višina, razmik stebrov/nosilcev).</span></div>
        <div class="fm-step"><b>2</b><span>Nariši skico v mrežo — stebri kot kvadratki, deske kot črte, ovire z oznako.</span></div>
        <div class="fm-step"><b>3</b><span>Doma odpri <a href="#/capture">Zajem s terena</a> (fotografija ni obvezna) ali <a href="#/sketch">Skico s terena</a> in prepiši mere.</span></div>
        <div class="fm-step"><b>4</b><span>Aplikacija iz mer izračuna material, vijake in montažo; list shraniš ali priložiš k naročilu.</span></div>
      </div>
    </div>`;
  document.getElementById('fm-print-all').addEventListener('click', () => formsPrint(Object.keys(FORM_SYSTEMS)));
  view.querySelectorAll('[data-fm]').forEach((b) => b.addEventListener('click', () => formsPrint([b.dataset.fm])));
  view.querySelectorAll('[data-fm-preview]').forEach((b) => b.addEventListener('click', () => formsPreview(b.dataset.fmPreview)));
}

// ── vsebina listov ──────────────────────────────────────────────────────────
function formFields(system) {
  if (system === 'ograja') return [
    { title: 'Osnovne mere', rows: ['Dolžina linije (cm)', 'Višina ograje (cm)', 'Smer desk (vodoravno / pokončno)', 'Širina deske (mm) · reža (mm)', 'Diagonali (cm) — preveri pravokotnost',
      // v3.39: manjkalo je troje, kar je na terenu povzročalo klicanje v pisarno
      'Način pritrditve (od zgoraj / na čelo plošče / stenska konzola)', 'Vagres — referenčna linija (od kje merimo višino)', 'Padec poda (cm na m) · smer padca'] },
    { title: 'Polja in stebri', table: { head: ['#', 'Od (cm)', 'Do (cm)', 'Dolžina (cm)', 'Opomba'], rows: 10 } },
    { title: 'Stebri in sidranje', rows: ['Število stebrov', 'Razmik stebrov (cm)', 'Odmik od roba / vogala (cm)', 'Podlaga (beton / opeka / les / ploščice)', 'Sidra na steber (4 × M10)', 'Opombe (ovire, naklon)'] },
    // v3.39: bočna montaža — brez debelin slojev se distančnik in vijak določita na pamet
    { title: 'Bočna montaža — debeline slojev (mm)', rows: ['Podkonstrukcija / distančnik (mm)', 'Zračni sloj za prezračevanje (mm)', 'Zaključna letev / pokrov (mm)', 'Skupna debelina od zidu (mm)', 'Dolžina vijaka (mm) · vrsta (A2 / A4 / pocinkan)'] },
    { title: 'Odvod vode', rows: ['Okapnica ali žleb (da / ne)', 'Širina okapnice (mm) · material', 'Kam se steka voda (nica, tlak, pesek)', 'Reža pod deskami za odtok (mm)'] },
    // v3.39: fotografija mora biti vezana na mero — drugače je le slika brez dokaza
    { title: 'Fotografije detajlov', table: { head: ['#', 'Kaj prikazuje (detajl)', 'Katero mero potrjuje', 'Opomba'], rows: 4 } },
    { title: 'Kontrolni seznam', checks: ['Podlaga ravna in nosilna', 'Ovire: žleb, luč, klima, rešetka', 'Dostop za montažo', 'Dogovorjena barva in odtenek', 'Mere preverjene dvakrat',
      'Vsota odsekov = skupna dolžina (±1 cm)', 'Debeline slojev izmerjene pri bočni montaži', 'Padec poda upoštevan pri višini', 'Vsaka fotografija ima zapisano mero'] },
  ];
  if (system === 'terasa') return [
    { title: 'Osnovne mere', rows: ['Dolžina (cm)', 'Širina / globina (cm)', 'Višina od tal (cm)', 'Smer desk (vzdolž / prečno)', 'Reža med deskami (mm) · obroba (mm)', 'Diagonali (cm) — preveri pravokotnost'] },
    { title: 'Nosilci in podkonstrukcija', rows: ['Razmik nosilcev (cm)', 'Višina podkonstrukcije (cm)', 'Distančniki / zračni sloj (mm)', 'Število nosilcev', 'Sidra na točko (2 ×)', 'Odvod vode / naklon (%)'] },
    { title: 'Odseki in ovire', table: { head: ['#', 'Od (m)', 'Do (m)', 'Kaj je tam (ovira, odtok, prehod)', 'Opomba'], rows: 10 } },
    { title: 'Kontrolni seznam', checks: ['Podlaga (beton, tlakovci, zemlja)', 'Ovire: odtok, luč, vrata', 'Reža ob zidu 10–12 mm', 'Dostop za dostavo materiala', 'Mere preverjene dvakrat'] },
  ];
  return [
    { title: 'Osnovne mere', rows: ['Dolžina (cm)', 'Višina (cm)', 'Skupna površina (m²)', 'Smer desk (vodoravno / pokončno)', 'Širina deske (mm) · reža (mm)', 'Diagonali (cm) — preveri pravokotnost'] },
    { title: 'Odprtine (odštej od površine)', table: { head: ['#', 'Vrsta (okno / vrata / prezračevanje)', 'Širina (cm)', 'Višina (cm)', 'm²'], rows: 8 } },
    { title: 'Profili in pritrditev', rows: ['Razmik profilov (cm)', 'Število profilov', 'Distančnik / zračni sloj (mm)', 'Podlaga (opeka, beton, izolacija)', 'Sidra na profil (3 ×)', 'Opombe (parapet, žleb, odkap)'] },
    { title: 'Kontrolni seznam', checks: ['Podlaga pripravljena (omet, izolacija)', 'Ovire: žleb, klima, luč, odkap', 'Prezračevanje za fasadno oblogo', 'Dostop z odra / lestve', 'Mere preverjene dvakrat'] },
  ];
}

// mreža kot eksplicitne črte (SVG pattern se pri tisku v PDF ne obnese enako v vseh brskalnikih)
function svgGrid(w, h, step, bold) {
  const p = [];
  for (let x = step; x < w; x += step) p.push(`M${x} 0V${h}`);
  for (let y = step; y < h; y += step) p.push(`M0 ${y}H${w}`);
  const q = [];
  for (let x = bold; x < w; x += bold) q.push(`M${x} 0V${h}`);
  for (let y = bold; y < h; y += bold) q.push(`M0 ${y}H${w}`);
  return `<rect width="${w}" height="${h}" fill="#fff"/>
    <path d="${p.join('')}" fill="none" stroke="#cdd3d9" stroke-width="0.18"/>
    <path d="${q.join('')}" fill="none" stroke="#aab3bc" stroke-width="0.3"/>`;
}
function svgLines(w, h, step) {
  const p = [];
  for (let y = step; y <= h; y += step) p.push(`M0 ${y}H${w}`);
  return `<rect width="${w}" height="${h}" fill="#fff"/><path d="${p.join('')}" fill="none" stroke="#cfcac6" stroke-width="0.25"/>`;
}


// ── v3.21: shema »kako meriti« — mala risba, ki pokaže, katera mera je katera
// (brez nje je terenski list puščal dvom: dolžina proti globini, smer desk, nosilci)
function formSchemeSvg(system) {
  const F = 'font-family="Inter, system-ui, sans-serif"';
  const ink = '#1c1917', mut = '#6b6560', acc = '#b45309', line = '#cfcac6';
  const H = (x1, x2, y, label) => `<g stroke="${mut}" stroke-width="0.25" fill="none">
      <line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}"/>
      <line x1="${x1}" y1="${y - 1}" x2="${x1}" y2="${y + 1}"/>
      <line x1="${x2}" y1="${y - 1}" x2="${x2}" y2="${y + 1}"/></g>
    <text x="${(x1 + x2) / 2}" y="${y - 1.4}" ${F} font-size="2.4" font-weight="600" text-anchor="middle" fill="${ink}">${label}</text>`;
  const V = (x, y1, y2, label) => `<g stroke="${mut}" stroke-width="0.25" fill="none">
      <line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}"/>
      <line x1="${x - 1}" y1="${y1}" x2="${x + 1}" y2="${y1}"/>
      <line x1="${x - 1}" y1="${y2}" x2="${x + 1}" y2="${y2}"/></g>
    <text x="${x}" y="${(y1 + y2) / 2}" ${F} font-size="2.4" font-weight="600" text-anchor="middle" fill="${ink}"
      transform="rotate(-90 ${x} ${(y1 + y2) / 2})">${label}</text>`;
  let g = '';
  if (system === 'terasa') {
    g += `<text x="2" y="3" ${F} font-size="2.3" fill="${mut}">zid / obroba — reža 10–12 mm</text>`;
    g += `<rect x="2" y="4.2" width="80" height="2" fill="#f1ece5" stroke="${line}" stroke-width="0.3"/>`;
    g += H(12, 68, 9.5, 'DOLŽINA');
    g += `<rect x="12" y="12" width="56" height="26" fill="#fdfbf7" stroke="${ink}" stroke-width="0.5"/>`;
    for (let i = 1; i < 9; i++) g += `<line x1="12" y1="${12 + i * 2.9}" x2="68" y2="${12 + i * 2.9}" stroke="#d8b98a" stroke-width="0.35"/>`;
    for (let i = 1; i < 8; i++) g += `<line x1="${12 + i * 7}" y1="12" x2="${12 + i * 7}" y2="38" stroke="${acc}" stroke-width="0.3" stroke-dasharray="1.4 1"/>`;
    g += `<text x="13.2" y="15.2" ${F} font-size="2.1" fill="${mut}">deske</text>`;
    g += `<text x="40" y="40.8" ${F} font-size="2.3" text-anchor="middle" fill="${acc}">nosilci prečno · razmik 40 cm</text>`;
    g += V(9, 12, 38, 'GLOBINA');
    g += `<text x="69.5" y="17.5" ${F} font-size="2.1" fill="${mut}">višina</text>`;
    g += `<text x="69.5" y="20.2" ${F} font-size="2.1" fill="${mut}">od tal</text>`;
    g += `<text x="69.5" y="22.9" ${F} font-size="2.1" fill="${mut}">do roba</text>`;
    g += `<text x="2" y="44.2" ${F} font-size="2.15" fill="${mut}">Preveri pravokotnost: obe diagonali se morata ujemati do ±1 cm.</text>`;
    return g;
  }
  if (system === 'ograja') {
    g += H(10, 74, 8.5, 'DOLŽINA LINIJE (od roba do roba)');
    g += `<line x1="8" y1="38" x2="76" y2="38" stroke="${ink}" stroke-width="0.6"/>`;
    for (let i = 0; i < 5; i++) {
      const px = 10 + i * 15.5;
      g += `<rect x="${px}" y="12" width="3" height="26" fill="#efeae2" stroke="${ink}" stroke-width="0.4"/>`;
    }
    for (let i = 0; i < 7; i++) g += `<line x1="10" y1="${16 + i * 3}" x2="72" y2="${16 + i * 3}" stroke="#d8b98a" stroke-width="0.4"/>`;
    g += V(6.5, 12, 38, 'VIŠINA');
    g += `<text x="76.5" y="26" ${F} font-size="2.3" fill="${acc}">→ stebri</text>`;
    g += `<text x="2" y="43" ${F} font-size="2.15" fill="${mut}">Pri lomu linije je vogalni steber skupen — vpiši ga enkrat.</text>`;
    return g;
  }
  g += H(12, 72, 9.5, 'DOLŽINA STENE');
  g += `<rect x="12" y="12" width="60" height="26" fill="#fdfbf7" stroke="${ink}" stroke-width="0.5"/>`;
  for (let i = 1; i < 11; i++) g += `<line x1="${12 + i * 5}" y1="12" x2="${12 + i * 5}" y2="38" stroke="${acc}" stroke-width="0.3" stroke-dasharray="1.4 1"/>`;
  g += `<rect x="30" y="18" width="14" height="12" fill="#fff" stroke="${ink}" stroke-width="0.5"/>`;
  g += `<line x1="30" y1="18" x2="44" y2="30" stroke="${line}" stroke-width="0.3"/>`;
  g += `<line x1="44" y1="18" x2="30" y2="30" stroke="${line}" stroke-width="0.3"/>`;
  g += `<text x="45.5" y="25" ${F} font-size="2.3" fill="${mut}">odprtina → v tabelo</text>`;
  g += V(9, 12, 38, 'VIŠINA');
  g += `<text x="2" y="43" ${F} font-size="2.15" fill="${mut}">Površina obloge = cela stena − odprtine (okna, vrata, prezračevanje).</text>`;
  return g;
}

function formSheetHtml(system) {
  const f = FORM_SYSTEMS[system] || { label: system };
  const blocks = formFields(system).map((b) => {
    if (b.rows) {
      return `<h3>${esc(b.title)}</h3><table class="fm-tbl"><tbody>
        ${b.rows.map((r) => `<tr><td class="q">${esc(r)}</td><td class="a"></td><td class="a"></td></tr>`).join('')}
      </tbody></table>`;
    }
    if (b.table) {
      return `<h3>${esc(b.title)}</h3><table class="fm-tbl"><thead><tr>${b.table.head.map((h2) => `<th>${esc(h2)}</th>`).join('')}</tr></thead>
        <tbody>${Array.from({ length: b.table.rows }).map(() => `<tr>${b.table.head.map(() => '<td class="a"></td>').join('')}</tr>`).join('')}</tbody></table>`;
    }
    return `<h3>${esc(b.title)}</h3><ul class="fm-ck">${b.checks.map((c) => `<li><span class="fm-box"></span>${esc(c)}</li>`).join('')}</ul>`;
  }).join('');

  return `<section class="fm-sheet fm-doc">
    <header class="fm-hd">
      <div class="l"><h1>Meritveni list — ${esc(f.label)}</h1>
        <p class="muted">Izmeri z metrom, vpiši mere in nariši skico. Polja so enaka kot v aplikaciji Roksal.</p></div>
      <div class="r"><b>ROKSAL</b><span>WPC ograje · Kranj</span><span>Ljubljanska cesta 24, 4000 Kranj</span><span>04 201 55 20 · info@roksal.si</span></div>
    </header>
    <table class="fm-meta"><tbody>
      <tr><td>Naročilo / objekt:</td><td></td><td>Datum meritve:</td><td></td></tr>
      <tr><td>Stranka:</td><td></td><td>Izmeril:</td><td></td></tr>
      <tr><td>Naslov:</td><td></td><td>Telefon stranke:</td><td></td></tr>
    </tbody></table>
    <div class="fm-cols">
      <div class="fm-col-main">${blocks}</div>
      <div class="fm-col-sketch">
        <h3>Kako meriti</h3>
        <svg class="fm-scheme" width="84mm" height="46mm" viewBox="0 0 84 46">${formSchemeSvg(system)}</svg>
        <h3>Skica</h3>
        <svg class="fm-grid-box" width="84mm" height="76mm" viewBox="0 0 84 76" preserveAspectRatio="none">${svgGrid(84, 76, 5, 25)}</svg>
        <p class="fm-tiny">Označi: stebre (▮), deske (—), ovire (○), mere (↔) in smer odpiranja vrat.
          Mreža: pri merilu 1:50 je 1 kvadratek = 25 cm (debela črta 1 m); list pokrije 4,2 × 3,8 m.</p>
        <h3>Opombe</h3>
        <svg class="fm-lines" width="84mm" height="42mm" viewBox="0 0 84 42" preserveAspectRatio="none">${svgLines(84, 42, 6)}</svg>
      </div>
    </div>
    <table class="fm-meta fm-office"><tbody><tr><td>Za pisarno — vneseno v aplikacijo:</td><td></td><td>Datum / podpis:</td><td></td></tr></tbody></table>
    <footer class="fm-foot">
      <div class="fm-sig"><span>Podpis izmeril:</span></div>
      <div class="fm-sig"><span>Podpis stranke (dogovor o merah):</span></div>
      <div class="fm-tiny">Roksal d.o.o. · SI11223344 · list je terenski pripomoček; končne mere se pred izdelavo preverijo z metrom na objektu.</div>
    </footer>
  </section>`;
}

const FORMS_CSS = `
  .fm-doc { font-family: Arial, Helvetica, sans-serif; color: #1c1917; font-size: 10.5px; box-sizing: border-box; background: #fff; }
  .fm-doc * { box-sizing: border-box; }
  .fm-sheet { padding: 4mm 3mm 6mm; page-break-after: always; }
  .fm-sheet:last-child { page-break-after: auto; }
  .fm-doc .fm-hd { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #b45309; padding-bottom: 5px; margin-bottom: 7px; }
  .fm-doc .fm-hd h1 { font-size: 16px; margin: 0; line-height: 1.2; }
  .fm-doc .fm-hd .fm-tiny { color: #78716c; font-size: 9.5px; margin: 2px 0 0; }
  .fm-doc .fm-hd .r { text-align: right; font-size: 9px; color: #57534e; line-height: 1.45; }
  .fm-doc .fm-hd .r b { color: #b45309; font-size: 13px; display: block; letter-spacing: .5px; }
  .fm-doc .fm-hd .r span { display: block; }
  .fm-doc table.fm-meta { width: 100%; border-collapse: collapse; margin-bottom: 7px; }
  .fm-doc table.fm-meta td { border: 1px solid #d6d3d1; padding: 4px 5px; font-size: 9.5px; }
  .fm-doc table.fm-meta td:nth-child(odd) { background: #faf9f8; width: 17%; }
  .fm-doc table.fm-meta td:nth-child(even) { width: 33%; height: 22px; }
  .fm-doc .fm-cols { display: flex; gap: 8px; align-items: flex-start; }
  .fm-doc .fm-col-main { flex: 1.15; min-width: 0; }
  .fm-doc .fm-col-sketch { flex: 1; min-width: 0; }
  .fm-doc h3 { font-size: 10px; text-transform: uppercase; letter-spacing: .4px; color: #57534e; margin: 7px 0 3px; }
  .fm-doc table.fm-tbl { width: 100%; border-collapse: collapse; }
  .fm-doc table.fm-tbl th { background: #faf9f8; font-size: 8.5px; text-transform: uppercase; color: #57534e; border: 1px solid #d6d3d1; padding: 3px; text-align: left; }
    .fm-doc table.fm-tbl td { border: 1px solid #d6d3d1; padding: 6px 5px; font-size: 9.5px; height: 20px; }
  .fm-doc table.fm-tbl td.q { background: #fcfbfa; width: 48%; }
  .fm-doc table.fm-tbl td.a { width: 26%; }
  .fm-doc ul.fm-ck { list-style: none; padding: 0; margin: 0; }
  .fm-doc ul.fm-ck li { display: flex; align-items: center; gap: 6px; padding: 2.5px 0; font-size: 9.5px; }
  .fm-doc .fm-box { width: 10px; height: 10px; border: 1px solid #78716c; border-radius: 2px; display: inline-block; flex: 0 0 auto; }
  .fm-doc svg.fm-grid-box { display: block; border: 1px solid #b8b2ac; background: #fff; }
  .fm-doc svg.fm-scheme { display: block; border: 1px solid #ddd8d2; background: #fff; margin-bottom: 2mm; }
  .fm-doc svg.fm-lines { display: block; border: 1px solid #d6d3d1; background: #fff; }
  .fm-doc .fm-tiny { font-size: 8.5px; color: #78716c; line-height: 1.4; margin: 4px 0 0; }
  .fm-doc .fm-foot { margin-top: 8px; border-top: 1px solid #e7e5e4; padding-top: 6px; display: flex; flex-wrap: wrap; gap: 10px; }
  .fm-doc .fm-sig { flex: 1 1 45%; display: flex; align-items: flex-end; gap: 6px; font-size: 9.5px; color: #57534e; }
  .fm-doc .fm-sig span { white-space: nowrap; }
  .fm-doc .fm-sig::after { content: ""; flex: 1; border-bottom: 1px solid #78716c; height: 14px; }
  @page { size: A4; margin: 10mm; }
  @media print { body { margin: 0; } .fm-sheet { padding: 0; } }
`;


function formsDoc(systems) {
  return `<!doctype html><html lang="sl"><head><meta charset="utf-8"><title>Roksal · meritveni listi</title>
    <style>${FORMS_CSS}</style></head><body>${systems.map(formSheetHtml).join('')}</body></html>`;
}

function formsPrint(systems) {
  const w = window.open('', '_blank');
  if (!w) return toast('Brskalnik je blokiral okno — dovoli pojavna okna.', 'err');
  w.document.write(formsDoc(systems));
  w.document.close();
  setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 400);
  toast(systems.length > 1 ? 'Trije meritveni listi so pripravljeni za tisk (A4).' : `Meritveni list je pripravljen za tisk.`);
}

function formsPreview(system) {
  const f = FORM_SYSTEMS[system] || { label: system };
  openModal({
    title: `Predogled — meritveni list (${f.label})`,
    subtitle: 'Tako bo videti na papirju A4; v oknu za tisk lahko shraniš tudi v PDF.',
    size: 'wide',
    body: `<style>${FORMS_CSS}</style><div class="fm-preview-wrap">${formSheetHtml(system)}</div>`,
    footer: `<button class="btn btn-ghost" data-close>Zapri</button>
             <button class="btn btn-primary" onclick="formsPrint(['${system}'])">${'Natisni / PDF'}</button>`,
  });
}
