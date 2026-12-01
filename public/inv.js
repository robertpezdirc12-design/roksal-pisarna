/* inv.js — v3.36: račun kot dokument (postavke, DDV po postavki, popust, avans)
   • »V račun« in »Avans 30 %« na ponudbi: postavke se prepišejo, nič se ne tipka znova.
   • Urejanje postavk z živim seštevkom: osnova, DDV po stopnjah, skupaj.
   • Tisk/PDF računa z glavo podjetja, postavkami, DDV po stopnjah in odštetim avansom.
   Izračun v brskalniku je enak strežnikovemu (strežnik vedno preračuna sam). */
(function () {
  'use strict';

  var VAT_RATES = [22, 9.5, 5, 0];
  var VAT_DEFAULT = 22;

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function round2(v) { return Math.round((Number(v) || 0) * 100) / 100; }
  function eur(v) {
    var n = round2(v);
    return n.toLocaleString('sl-SI', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  }
  function slDate(v) {
    if (!v) return '—';
    var d = new Date(String(v).slice(0, 10) + 'T00:00:00');
    if (isNaN(d.getTime())) return String(v);
    return d.getDate() + '. ' + (d.getMonth() + 1) + '. ' + d.getFullYear();
  }
  function today() { return new Date().toISOString().slice(0, 10); }

  // ── postavke in seštevki ───────────────────────────────────────────────────
  function parseItems(raw) {
    var list = raw;
    if (typeof list === 'string') { try { list = JSON.parse(list || '[]'); } catch (e) { list = []; } }
    if (!Array.isArray(list)) list = [];
    // v3.38: razdelki ponudbe niso postavke računa
    return list.filter(function (it) { return !(it && it.section); }).map(function (it) {
      return {
        desc: String((it && it.desc) || ''),
        qty: Number(it && it.qty) || 0,
        unit: String((it && it.unit) || 'kos'),
        price: Number(it && it.price) || 0,
        vat: it && it.vat != null ? Number(it.vat) : VAT_DEFAULT,
      };
    }).filter(function (it) { return it.desc || it.price; });
  }

  function totals(items, discountPct) {
    var list = parseItems(items);
    var byRate = {};
    var net = 0;
    list.forEach(function (it) {
      var line = round2(it.qty * it.price);
      net += line;
      byRate[it.vat] = (byRate[it.vat] || 0) + line * (it.vat / 100);
    });
    var disc = Math.max(0, Math.min(100, Number(discountPct) || 0));
    var f = 1 - disc / 100;
    var base = round2(net * f);
    var vat = round2(Object.keys(byRate).reduce(function (a, k) { return a + byRate[k]; }, 0) * f);
    var rates = Object.keys(byRate).map(function (k) {
      var r = Number(k);
      return { vat: r, base: round2(byRate[k] / (r / 100) * f), vat_amount: round2(byRate[k] * f) };
    }).filter(function (r) { return r.vat > 0; }).sort(function (a, b) { return b.vat - a.vat; });
    return { base: base, vat: vat, total: round2(base + vat), rates: rates, count: list.length, discFactor: f };
  }

  // ── podatki za dokument ────────────────────────────────────────────────────
  function ctx(inv) {
    var d = (typeof S !== 'undefined' && S.data) || {};
    var client = (d.clients || []).find(function (c) { return Number(c.id) === Number(inv.client_id); }) || {};
    var project = (d.projects || []).find(function (p) { return Number(p.id) === Number(inv.project_id); }) || {};
    var quote = (d.quotes || []).find(function (q) { return Number(q.id) === Number(inv.quote_id); }) || {};
    var adv = (d.invoices || []).find(function (i) { return Number(i.id) === Number(inv.advance_id); }) || {};
    var t = totals(parseItems(inv.items), inv.discount_pct);
    return { client: client, project: project, quote: quote, adv: adv, t: t, items: parseItems(inv.items) };
  }

  // ── v3.39: podatki podjetja in UPN QR na računu ───────────────────────────
  // Podjetje pride iz /api/finance/config (isti vir kot opomini), da IBAN ni
  // zapisan dvakrat in da se v nastavitvah okolja zamenja na enem mestu.
  function finance() {
    return window.FIN || null;
  }
  function ensureFinance() {
    if (window.FIN) return Promise.resolve(window.FIN);
    return api('/finance/config')
      .then(function (f) { window.FIN = f; return f; })
      .catch(function () { return null; });
  }
  function company() {
    var c = (finance() && finance().company) || {};
    return {
      name: c.name || 'Roksal d.o.o.', street: c.street || 'Ljubljanska cesta 24',
      city: c.city || '4000 Kranj', iban: c.iban || 'SI52 2633 0001 2345 678',
      bank: c.bank || 'A Banka d.d.', phone: c.phone || '04 201 55 20', email: c.email || 'info@roksal.si',
      purposeCode: c.purposeCode || 'GDSV', ibanIsTest: c.ibanIsTest !== false,
    };
  }
  // UPN QR: vrne { html, warn } — koda se izriše le, ko so podatki smiselni
  function upnBlock(inv, c) {
    if (typeof UPN === 'undefined') return { html: '', warn: '' };
    if (String(inv.status) === 'placan') return { html: '', warn: '' };
    var p = UPN.forInvoice(inv, company(), c.client || {});
    if (p.problems.length) {
      return { html: '', warn: '<div class="upn-warn">UPN QR ni izdelan: ' + esc(p.problems.join(' ')) + '</div>' };
    }
    var svg = UPN.qrSvg(p.text, 104);
    if (!svg) return { html: '', warn: '' };
    var ref = String(p.fields[15] || '');
    var refShow = (ref.match(/^(SI\d\d|RF\d\d)/) || [])[0];
    refShow = refShow ? refShow + ' ' + ref.slice(refShow.length) : ref;
    var testNote = company().ibanIsTest
      ? '<span class="upn-test">Preizkusni IBAN — koda ni za pravo plačilo.</span>' : '';
    return {
      html: '<div class="upn">' + svg +
        '<div class="upn-t"><b>UPN QR</b>' +
        '<span>Skenirajte s telefonom in plačajte brez prepisovanja podatkov.</span>' +
        '<span class="upn-ref">Sklic ' + esc(refShow) + '</span>' + testNote + '</div></div>',
      warn: '',
    };
  }

  // ── natisljiv dokument ─────────────────────────────────────────────────────
  function sheetHtml(inv) {
    var c = ctx(inv);
    var t = c.t;
    var isAdvance = String(inv.kind) === 'avans';
    // v3.39: QR mora kodirati ISTI znesek, kot ga stranka vidi na papirju.
    // Zato: s postavkami → seštevek postavk; avans → »za plačilo«; uvoz brez postavk → shranjeni znesek.
    var noItems = t.count === 0 && Number(inv.amount) > 0;
    var payAmount = (Number(inv.advance_amount) > 0)
      ? (Number(inv.amount) || 0)
      : (t.count > 0 ? t.total : (Number(inv.amount) || 0));
    var upn = upnBlock(Object.assign({}, inv, { amount: payAmount }), c);
    var rows = c.items.map(function (it, i) {
      var line = round2(it.qty * it.price);
      return '<tr><td class="n">' + (i + 1) + '.</td><td>' + esc(it.desc) + '</td>' +
        '<td class="r">' + String(it.qty).replace('.', ',') + '</td><td class="c">' + esc(it.unit) + '</td>' +
        '<td class="r">' + (it.price < 0 ? '−' : '') + eur(Math.abs(it.price)) + '</td>' +
        '<td class="c">' + String(it.vat).replace('.', ',') + ' %</td>' +
        '<td class="r b">' + (line < 0 ? '−' : '') + eur(Math.abs(line)) + '</td></tr>';
    }).join('');
    var rateRows = t.rates.map(function (r) {
      return '<tr><td>DDV ' + String(r.vat).replace('.', ',') + ' % <span class="mut">(osnova ' + eur(r.base) + ')</span></td><td class="r">' + eur(r.vat_amount) + '</td></tr>';
    }).join('');
    var grossNet = round2(t.base / (t.discFactor || 1));
    var discAmount = round2(grossNet - t.base);
    var advanceRow = Number(inv.advance_amount) > 0
      ? '<tr><td>Že plačan avans' + (c.adv.number ? ' (' + esc(c.adv.number) + ')' : '') + '</td><td class="r">−' + eur(inv.advance_amount) + '</td></tr>'
      : '';
    var discRow = Number(inv.discount_pct) > 0
      ? '<tr><td>Vmesni seštevek</td><td class="r">' + eur(grossNet) + '</td></tr>' +
        '<tr><td>Popust ' + String(inv.discount_pct).replace('.', ',') + ' %</td><td class="r">−' + eur(discAmount) + '</td></tr>' : '';

    return '<!doctype html><html lang="sl"><head><meta charset="utf-8" /><title>' +
      esc((isAdvance ? 'Avansni račun ' : 'Račun ') + inv.number) + '</title><style>' +
      '*{box-sizing:border-box}body{margin:0;padding:24px;font:11pt/1.45 Inter,"Segoe UI",system-ui,sans-serif;color:#1c1917;background:#fff}' +
      '.sheet{max-width:760px;margin:0 auto}' +
      '.head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #1f3d2b;padding-bottom:10px}' +
      '.brand b{font-size:15pt;letter-spacing:.02em;color:#1f3d2b}.brand div{font-size:8.5pt;color:#57534e}' +
      '.doc b{display:block;font-size:17pt;text-align:right}.doc span{font-size:9pt;color:#57534e}' +
      '.meta{display:flex;gap:24px;margin:14px 0 6px;font-size:9pt}.meta div{flex:1}.meta i{display:block;color:#57534e;font-style:normal;font-size:7.5pt;text-transform:uppercase;letter-spacing:.06em}' +
      'h2{font-size:10pt;margin:16px 0 6px;color:#57534e;text-transform:uppercase;letter-spacing:.06em}' +
      'table{width:100%;border-collapse:collapse;font-size:9.5pt}th,td{padding:5px 6px;border-bottom:1px solid #e3ded7}' +
      'th{font-size:7.5pt;text-transform:uppercase;letter-spacing:.05em;color:#57534e;text-align:left}' +
      '.r{text-align:right;font-variant-numeric:tabular-nums}.c{text-align:center}.n{color:#57534e;width:22px}.b{font-weight:700}' +
      '.sum{margin-left:auto;width:56%;margin-top:8px}.sum td{border:none;padding:3px 6px}.sum .tot td{border-top:2px solid #1c1917;font-weight:800;font-size:11.5pt;padding-top:6px}' +
      '.adv td{color:#b45309}.mut{color:#78716c;font-size:8.5pt}.note{margin-top:14px;font-size:9pt;color:#57534e;border-top:1px solid #e3ded7;padding-top:8px;white-space:pre-wrap}' +
      '.foot{margin-top:18px;font-size:8pt;color:#78716c;border-top:1px solid #e3ded7;padding-top:8px}' +
      '.upn{display:flex;align-items:center;gap:10px;margin:10px 0 0;border:1px solid #e3ded7;border-radius:6px;padding:8px}' +
      '.upn svg{width:34mm;height:34mm;flex:none}.upn-t{font-size:8pt;line-height:1.4;color:#57534e}' +
      '.upn-t b{display:block;font-size:8.5pt;color:#1c1917}.upn-t span{display:block}.upn-t .upn-ref{margin-top:2px;color:#78716c}' +
      '.upn-warn{margin-top:8px;font-size:8pt;color:#b45309}' +
      '.upn-test{color:#b45309}' +
      '@media print{.upn{border-color:#cfc9c0}}' +
      '.noprint{max-width:760px;margin:0 auto 12px;display:flex;gap:8px}' +
      '.noprint button{font:inherit;padding:8px 14px;border-radius:8px;border:1px solid #d6d2cc;background:#fff;cursor:pointer}' +
      '.noprint button.main{background:#1f3d2b;color:#fff;border-color:#1f3d2b}' +
      '@media print{.noprint{display:none}body{padding:0}}' +
      '</style></head><body>' +
      '<div class="noprint"><button class="main" onclick="window.print()">Natisni / shrani kot PDF</button>' +
      '<button onclick="window.close()">Zapri</button></div>' +
      '<div class="sheet">' +
      '<div class="head"><div class="brand"><b>ROKSAL d.o.o.</b><div>Ljubljanska cesta 24, Kranj · 04 201 55 20 · info@roksal.si</div>' +
      '<div>WoodCore terase, ograje, fasade</div></div>' +
      '<div class="doc"><b>' + (isAdvance ? 'AVANSNI RAČUN' : 'RAČUN') + ' ' + esc(inv.number) + '</b>' +
      '<span>Datum izdaje: ' + slDate(inv.issued_date) + '</span><br /><span>Rok plačila: ' + slDate(inv.due_date) + '</span>' +
      (inv.quote_id ? '<br /><span>Po ponudbi ' + esc(c.quote.number || '#' + inv.quote_id) + '</span>' : '') + '</div></div>' +
      '<div class="meta"><div><i>Kupec</i><b>' + esc(c.client.name || '—') + '</b><br />' + esc(c.client.address || '') +
      (c.client.city ? '<br />' + esc(c.client.city) : '') +
      (c.client.tax_no ? '<br />ID za DDV: ' + esc(c.client.tax_no) : '') + '</div>' +
      '<div><i>Projekt / objekt</i>' + esc(c.project.title || '—') + '<br />' + esc(c.project.address || '') + '</div>' +
      '<div><i>Plačilo</i>Banka: ' + esc(company().bank) + '<br />IBAN: ' + esc(company().iban) +
        '<br />Sklic: SI00 ' + esc(String(inv.number).replace(/[^0-9]/g, '').slice(-8)) + '</div></div>' +
      // v3.39: UPN QR ima lastno vrstico — pri 26 mm v stolpcu je bil modul 0,3 mm,
      // kar je na meji berljivosti; tu je 34 mm (modul ≈ 0,4 mm) in ostane dovolj prostora za tekst.
      upn.html + upn.warn +
      '<h2>Postavke</h2><table><tr><th class="n">#</th><th>Opis</th><th class="r">Kol.</th><th class="c">Enota</th><th class="r">Cena</th><th class="c">DDV</th><th class="r">Znesek</th></tr>' +
      (rows || '<tr><td colspan="7" style="color:#57534e">Račun nima postavk.</td></tr>') + '</table>' +
      '<table class="sum">' + discRow +
      (noItems
        ? '<tr><td>Znesek iz uvoza <span class="mut">(razčlenitev DDV ni znana)</span></td><td class="r">' + eur(payAmount) + '</td></tr>' +
          '<tr class="tot"><td>Skupaj z DDV</td><td class="r">' + eur(payAmount) + '</td></tr>'
        : '<tr><td>Osnova</td><td class="r">' + eur(t.base) + '</td></tr>' + rateRows +
          '<tr><td>DDV skupaj</td><td class="r">' + eur(t.vat) + '</td></tr>' +
          '<tr class="tot"><td>Skupaj z DDV</td><td class="r">' + eur(t.total) + '</td></tr>') +
      advanceRow +
      (advanceRow ? '<tr class="adv"><td>Za plačilo</td><td class="r b">' + eur(inv.amount) + '</td></tr>' : '') +
      '</table>' +
      (inv.note ? '<div class="note">' + esc(inv.note) + '</div>' : '') +
      '<div class="foot">Garancija na material 15 let po pogojih programa WoodCore. Reklamacije in prijave: info@roksal.si · 04 201 55 20. ' +
      'Stran izdana iz Roksal pisarne.</div>' +
      '</div></body></html>';
  }

  // reference (kupec, projekt, ponudba) morajo biti naložene, sicer je glava prazna
  async function ensureRefs(inv) {
    if (typeof loadResource !== 'function') return;
    await Promise.all([
      (S.data.clients || []).length ? null : loadResource('clients'),
      (S.data.projects || []).length ? null : loadResource('projects'),
      (typeof S !== 'undefined' && (S.data.invoices || []).length) ? null : loadResource('invoices'),
      inv && inv.quote_id && !(S.data.quotes || []).length ? loadResource('quotes') : null,
    ].filter(Boolean));
  }

  function print(inv) {
    // okno odpremo takoj, da ga blokirnik oken ne zavrne; vsebino vpišemo po nalaganju
    var w = window.open('', '_blank');
    if (!w) { window.toast && toast('Brskalnik je preprečil odpiranje okna.', 'err'); return; }
    Promise.all([ensureRefs(inv), ensureFinance()]).then(function () {
      w.document.open();
      w.document.write(sheetHtml(inv));
      w.document.close();
      try { w.focus(); } catch (e) { /* brez */ }
    });
  }

  // ── urejanje postavk ───────────────────────────────────────────────────────
  async function edit(id) {
    await loadResource('invoices', true).catch(function () {});
    await loadResource('clients').catch(function () {});
    await loadResource('projects').catch(function () {});
    await loadResource('quotes').catch(function () {});
    var inv = (S.data.invoices || []).find(function (x) { return Number(x.id) === Number(id); });
    if (!inv) { toast('Račun ni najden.', 'err'); return; }
    var items = parseItems(inv.items);

    var m = openModal({
      title: 'Račun ' + inv.number + ' — postavke',
      subtitle: 'Osnova, DDV po stopnjah in skupni znesek se izračunajo iz postavk in popusta.',
      size: 'wide',
      body: '<div class="inv-rows" id="inv-rows"></div>' +
        '<div style="display:flex;gap:10px;margin-top:10px;flex-wrap:wrap">' +
        '<button class="btn btn-ghost btn-sm" id="inv-add">' + icon('plus', 14) + ' Dodaj postavko</button>' +
        '<span class="hint" style="margin-left:auto">Popust velja za cel dokument.</span>' +
        '<div class="field" style="width:120px"><label style="font-size:11px">Popust (%)</label>' +
        '<input class="input" id="inv-disc" type="number" step="0.1" min="0" max="100" value="' + (Number(inv.discount_pct) || 0) + '" /></div></div>' +
        '<div class="field" style="margin-top:10px"><label style="font-size:11px">Opomba na računu</label>' +
        '<textarea class="input" id="inv-note" rows="2">' + esc(inv.note || '') + '</textarea></div>' +
        '<div class="inv-sum" id="inv-sum"></div>',
      footer: '<button class="btn btn-ghost" data-close>Prekliči</button>' +
        '<button class="btn btn-ghost" id="inv-print">' + icon('file', 15) + ' Predogled</button>' +
        '<button class="btn btn-primary" id="inv-save">Shrani račun</button>',
    });

    function rowHtml(it, i) {
      return '<div class="inv-row" data-i="' + i + '">' +
        '<input class="input inv-desc" value="' + esc(it.desc) + '" placeholder="Opis postavke" />' +
        '<input class="input inv-qty" type="number" step="0.01" value="' + (it.qty || '') + '" placeholder="Kol." />' +
        '<input class="input inv-unit" value="' + esc(it.unit) + '" placeholder="Enota" />' +
        '<input class="input inv-price" type="number" step="0.01" value="' + (it.price || '') + '" placeholder="Cena" />' +
        '<select class="input inv-vat">' + VAT_RATES.map(function (r) {
          return '<option value="' + r + '"' + (Number(it.vat) === r ? ' selected' : '') + '>' + String(r).replace('.', ',') + ' %</option>';
        }).join('') + '</select>' +
        '<button class="btn btn-ghost btn-sm inv-del" title="Odstrani postavko">' + icon('trash', 14) + '</button></div>';
    }

    function paint() {
      m.querySelector('#inv-rows').innerHTML = items.map(rowHtml).join('') ||
        '<p class="hint">Ni postavk. Dodajte jih z gumbom spodaj.</p>';
      paintSum();
    }
    function collect() {
      var out = [];
      m.querySelectorAll('.inv-row').forEach(function (row) {
        out.push({
          desc: row.querySelector('.inv-desc').value,
          qty: Number(row.querySelector('.inv-qty').value) || 0,
          unit: row.querySelector('.inv-unit').value || 'kos',
          price: Number(row.querySelector('.inv-price').value) || 0,
          vat: Number(row.querySelector('.inv-vat').value),
        });
      });
      return out;
    }
    function paintSum() {
      items = collect().filter(function (it) { return it.desc || it.price; });
      var t = totals(items, m.querySelector('#inv-disc').value);
      var adv = Number(inv.advance_amount) || 0;
      var pay = round2(t.total - Math.min(adv, t.total));
      m.querySelector('#inv-sum').innerHTML =
        '<div class="inv-line"><span>' + t.count + ' postavk</span>' +
        '<span>osnova <b>' + eur(t.base) + '</b></span>' +
        '<span>DDV <b>' + eur(t.vat) + '</b></span>' +
        '<span>skupaj <b>' + eur(t.total) + '</b></span>' +
        (adv > 0 ? '<span class="adv">− avans ' + eur(Math.min(adv, t.total)) + '</span><span>za plačilo <b>' + eur(pay) + '</b></span>' : '') +
        '</div>' +
        (t.rates.length > 1 ? '<div class="inv-rates">' + t.rates.map(function (r) {
          return '<span><b>DDV ' + String(r.vat).replace('.', ',') + ' %</b> — osnova ' + eur(r.base) +
            ', DDV ' + eur(r.vat_amount) + '</span>';
        }).join('') + '</div>' : '');
    }

    m.querySelector('#inv-add').addEventListener('click', function () {
      items = collect();
      items.push({ desc: '', qty: 1, unit: 'kos', price: 0, vat: VAT_DEFAULT });
      paint();
      var rows = m.querySelectorAll('.inv-row');
      if (rows.length) rows[rows.length - 1].querySelector('.inv-desc').focus();
    });
    m.addEventListener('input', function (e) {
      if (e.target.closest('.inv-row') || e.target.id === 'inv-disc') paintSum();
    });
    m.addEventListener('click', function (e) {
      var del = e.target.closest('.inv-del');
      if (!del) return;
      var rowsArr = Array.prototype.slice.call(m.querySelectorAll('.inv-row'));
      var idx = rowsArr.indexOf(del.closest('.inv-row'));
      items = collect();
      items.splice(idx, 1);
      paint();
    });
    m.querySelector('#inv-print').addEventListener('click', function () {
      print(Object.assign({}, inv, {
        items: JSON.stringify(collect()), discount_pct: Number(m.querySelector('#inv-disc').value) || 0,
        note: m.querySelector('#inv-note').value,
      }));
    });
    m.querySelector('#inv-save').addEventListener('click', async function () {
      var btn = m.querySelector('#inv-save');
      btn.disabled = true;
      try {
        var payload = {
          items: JSON.stringify(collect()),
          discount_pct: Number(m.querySelector('#inv-disc').value) || 0,
          note: m.querySelector('#inv-note').value,
        };
        var saved = await api('/invoices/' + inv.id, { method: 'PUT', body: payload });
        var i = (S.data.invoices || []).findIndex(function (x) { return Number(x.id) === Number(inv.id); });
        if (i >= 0) S.data.invoices[i] = saved;
        closeModal();
        toast('Račun ' + inv.number + ' je shranjen — ' + eur(saved.amount) + ' za plačilo.', 'ok');
        if (currentRoute() === 'invoices') await renderListPage(ALL_CFG.invoices);
      } catch (err) {
        btn.disabled = false;
        toast('Shranjevanje ni uspelo: ' + (err.message || 'napaka'), 'err');
      }
    });
    paint();
  }

  // ── račun / avans iz ponudbe ───────────────────────────────────────────────
  async function openFromQuote(quoteId) {
    var quote = (S.data.quotes || []).find(function (q) { return Number(q.id) === Number(quoteId); });
    if (!quote) { toast('Ponudba ni najdena.', 'err'); return; }
    if (String(quote.status) !== 'sprejeto') {
      toast('Račun lahko izdate le iz ponudbe s statusom »Sprejeto« (zdaj: ' + (quote.status || '—') + ').', 'warn');
      return;
    }
    var existing = (S.data.invoices || []).filter(function (i) { return Number(i.quote_id) === Number(quote.id); });
    var advPaid = existing.filter(function (i) { return String(i.kind) === 'avans' && String(i.status) === 'placan'; })[0];
    var t = totals(parseItems(quote.items), 0);
    var m = openModal({
      title: 'Račun iz ponudbe ' + quote.number,
      subtitle: 'Postavke se prepišejo iz ponudbe; zneski se izračunajo sami.',
      body: '<div class="form-grid">' +
        '<div class="field"><label>Vrsta dokumenta</label><select class="input" id="iv-kind">' +
        '<option value="racun">Račun (celoten znesek)</option><option value="avans">Avansni račun (odstotek)</option></select></div>' +
        '<div class="field"><label>Odstotek avansa (%)</label><input class="input" id="iv-pct" type="number" min="1" max="100" step="1" value="30" /></div>' +
        '<div class="field"><label>Rok plačila (dni)</label><input class="input" id="iv-days" type="number" min="0" max="180" step="1" value="14" /></div>' +
        '<div class="field"><label>Opomba</label><input class="input" id="iv-note" placeholder="neobvezno" /></div>' +
        '</div>' +
        '<div class="inv-sum" id="iv-sum"></div>' +
        (existing.length ? '<p class="hint">Iz te ponudbe že obstaja: ' + existing.map(function (i) {
          return esc(i.number) + ' (' + (i.kind === 'avans' ? 'avans' : 'račun') + ', ' + eur(i.amount) + ')';
        }).join(' · ') + '</p>' : '') +
        (advPaid ? '<p class="hint" style="color:#15703a">Plačan avans ' + esc(advPaid.number) + ' (' + eur(advPaid.amount) + ') se bo odštel od končnega računa.</p>' : ''),
      footer: '<button class="btn btn-ghost" data-close>Prekliči</button>' +
        '<button class="btn btn-primary" id="iv-go">Ustvari in odpri postavke</button>',
    });
    function paint() {
      var kind = m.querySelector('#iv-kind').value;
      var pct = Math.max(1, Math.min(100, Number(m.querySelector('#iv-pct').value) || 30));
      var gross = kind === 'avans' ? round2(t.total * pct / 100) : t.total;
      var pay = gross;
      if (kind !== 'avans' && advPaid) pay = round2(gross - Number(advPaid.amount));
      m.querySelector('#iv-sum').innerHTML = '<div class="inv-line"><span>ponudba brez DDV <b>' + eur(t.base) + '</b></span>' +
        '<span>DDV <b>' + eur(t.vat) + '</b></span><span>ponudba skupaj <b>' + eur(t.total) + '</b></span>' +
        '<span>' + (kind === 'avans' ? 'avans ' + pct + ' %' : 'za plačilo') + ' <b>' + eur(pay) + '</b></span></div>';
      m.querySelector('#iv-pct').disabled = kind !== 'avans';
    }
    ['iv-kind', 'iv-pct'].forEach(function (id) { m.querySelector('#' + id).addEventListener('input', paint); });
    paint();
    m.querySelector('#iv-go').addEventListener('click', async function () {
      var btn = m.querySelector('#iv-go');
      btn.disabled = true; btn.textContent = 'Ustvarjam …';
      try {
        var res = await api('/quotes/' + quote.id + '/invoice', {
          method: 'POST',
          body: {
            kind: m.querySelector('#iv-kind').value,
            advance_pct: Number(m.querySelector('#iv-pct').value) || 30,
            due_days: Number(m.querySelector('#iv-days').value) || 14,
            note: m.querySelector('#iv-note').value,
          },
        });
        S.data.invoices = [res].concat(S.data.invoices || []);
        closeModal();
        toast('Račun ' + res.number + ' je ustvarjen — ' + eur(res.amount) + '.', 'ok');
        if (currentRoute() === 'invoices') await renderListPage(ALL_CFG.invoices);
        await edit(res.id);
      } catch (err) {
        btn.disabled = false; btn.textContent = 'Ustvari in odpri postavke';
        toast(err.message || 'Računa ni bilo mogoče ustvariti.', 'err');
      }
    });
  }

  window.invEdit = edit;
  window.invPrint = print;
  window.invUpn = function (id) {
    var inv = (S.data.invoices || []).find(function (x) { return Number(x.id) === Number(id); });
    if (!inv) return null;
    return UPN.forInvoice(inv, company(), ctx(inv).client || {});
  };
  window.invFromQuote = openFromQuote;
  window.invTotals = totals;
  window.invSheetHtml = sheetHtml;
  window.invParseItems = parseItems;
})();
