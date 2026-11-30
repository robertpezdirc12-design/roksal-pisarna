/* accounting.js — izvoz za računovodstvo (v2.8)
   Računi v CSV (podpičje, decimalna vejica, UTF-8 z BOM), z razdelitvijo na
   osnovo in DDV. Datumsko obdobje in status izbere uporabnik; datoteka se
   prenese, če predogled prenosa ne dovoli, pa se prikaže besedilo za kopiranje. */
(function () {
  'use strict';

  var VAT = 0.22;
  var STATUS_LABEL = { izdan: 'Izdan', placan: 'Plačan', zapadel: 'Zapadel' };

  function num(v) { return Number(v) || 0; }
  function eur(v) { return (Math.round(num(v) * 100) / 100).toFixed(2).replace('.', ','); }
  // datumi v izvozu: d. m. yyyy (slovenski zapis, kot v aplikaciji)
  function slDate(v) {
    if (!v) return '';
    var d = new Date(String(v).slice(0, 10) + 'T00:00:00');
    if (isNaN(d.getTime())) return String(v);
    return d.getDate() + '. ' + (d.getMonth() + 1) + '. ' + d.getFullYear();
  }

  function iso(d) { return d.toISOString().slice(0, 10); }

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function rowsFor(opts) {
    var invoices = (S.data.invoices || []).filter(function (i) {
      if (opts.from && String(i.issued_date || '') < opts.from) return false;
      if (opts.to && String(i.issued_date || '') > opts.to) return false;
      if (opts.status !== 'vsi' && i.status !== opts.status) return false;
      return true;
    }).slice().sort(function (a, b) { return String(a.issued_date).localeCompare(String(b.issued_date)); });

    // v3.36: osnova in DDV se bereta iz postavk (DDV po stopnjah), ne iz zneska
    var header = ['Številka računa', 'Vrsta', 'Datum izdaje', 'Rok plačila', 'Kupec', 'Davčna številka',
      'Projekt', 'Osnova (EUR)', 'DDV 22 % (EUR)', 'DDV druge stopnje (EUR)', 'DDV skupaj (EUR)',
      'Znesek za plačilo (EUR)', 'Odštet avans (EUR)', 'Stopnje DDV', 'Status'];
    var lines = [header.map(csvCell).join(';')];
    invoices.forEach(function (i) {
      var total = num(i.amount);
      var base, vat, vat22 = 0, vatOther = 0, ratesTxt = '22';
      var items = typeof window.invParseItems === 'function' ? window.invParseItems(i.items) : [];
      var raw = items.length && typeof window.invTotals === 'function' ? window.invTotals(items, num(i.discount_pct)) : null;
      if (raw && raw.total > 0) {
        base = Math.round(raw.base * 100) / 100;
        vat = Math.round(raw.vat * 100) / 100;
        // delež po stopnjah uskladimo s skupnim DDV-jem (popust in odšteti avans)
        var k = vat > 0 ? (num(i.vat_amount) > 0 ? num(i.vat_amount) / vat : 1) : 1;
        raw.rates.forEach(function (r) {
          var v = Math.round(r.vat_amount * k * 100) / 100;
          if (Number(r.vat) === 22) vat22 += v; else vatOther += v;
        });
        if (num(i.vat_amount) > 0) vat = Math.round(num(i.vat_amount) * 100) / 100;
        if (num(i.base) > 0) base = Math.round(num(i.base) * 100) / 100;
        ratesTxt = raw.rates.map(function (r) { return String(r.vat).replace('.', ','); }).join(' + ') || 'brez DDV';
      } else {
        base = Math.round((total / (1 + VAT)) * 100) / 100;
        vat = Math.round((total - base) * 100) / 100;
        vat22 = vat;
      }
      vat22 = Math.round(vat22 * 100) / 100;
      vatOther = Math.round(vatOther * 100) / 100;
      var client = (S.data.clients || []).find(function (c) { return Number(c.id) === Number(i.client_id); }) || {};
      var project = (S.data.projects || []).find(function (p) { return Number(p.id) === Number(i.project_id); }) || {};
      lines.push([
        i.number || '', i.kind === 'avans' ? 'Avansni račun' : 'Račun', slDate(i.issued_date), slDate(i.due_date),
        client.name || '', client.tax_no || '', project.title || '',
        eur(base), eur(vat22), eur(vatOther), eur(vat), eur(total), eur(num(i.advance_amount)), ratesTxt,
        STATUS_LABEL[i.status] || i.status || '',
      ].map(csvCell).join(';'));
    });

    var sum = invoices.reduce(function (s, i) { return s + num(i.amount); }, 0);
    var paid = invoices.filter(function (i) { return i.status === 'placan'; }).reduce(function (s, i) { return s + num(i.amount); }, 0);
    lines.push('');
    lines.push(['Skupaj računov', invoices.length, 'Skupaj (EUR)', eur(sum), 'Plačano (EUR)', eur(paid), 'Odprto (EUR)', eur(sum - paid)].map(csvCell).join(';'));
    return { csv: lines.join('\r\n'), count: invoices.length, sum: sum, paid: paid };
  }

  function download(name, csv) {
    try {
      var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return true;
    } catch (e) { return false; }
  }

  async function openAccountingExport() {
    await loadResource('invoices', true).catch(function () {});
    await loadResource('clients').catch(function () {});
    await loadResource('projects').catch(function () {});
    var first = new Date();
    first.setDate(1);
    var m = openModal({
      title: 'Izvoz za računovodstvo',
      subtitle: 'Računi v CSV — z osnovo, DDV in skupaj; odpre se v Excelu ali v računovodskem programu.',
      size: 'wide',
      body: '<div class="form-grid">' +
          '<div class="field"><label>Od datuma izdaje</label><input class="input" id="ax-from" type="date" value="' + iso(first) + '" /><small class="ax-hint-date" id="ax-from-h">' + slDate(iso(first)) + '</small></div>' +
          '<div class="field"><label>Do datuma izdaje</label><input class="input" id="ax-to" type="date" value="' + iso(new Date()) + '" /><small class="ax-hint-date" id="ax-to-h">' + slDate(iso(new Date())) + '</small></div>' +
          '<div class="field span-full"><label>Status računa</label><select class="input" id="ax-status">' +
            '<option value="vsi">Vsi računi</option><option value="izdan">Samo izdani</option>' +
            '<option value="placan">Samo plačani</option><option value="zapadel">Samo zapadli</option></select></div>' +
        '</div>' +
        '<div class="ax-preview" id="ax-preview"></div>' +
        '<p class="hint">Osnova in DDV se bereta iz postavk računa — vsaka postavka ima svojo stopnjo DDV, zato je v datoteki tudi stolpec s stopnjami (22 + 9,5 …). Pri starih računih brez postavk se DDV izračuna po 22 %. ' +
        'Datoteka ima podpičje kot ločilo in decimalno vejico — tako jo Excel v slovenski nastavitvi odpre brez preoblikovanja.</p>',
      footer: '<button class="btn btn-ghost" data-close>Prekliči</button>' +
        '<button class="btn btn-ghost" id="ax-copy">Kopiraj CSV</button>' +
        '<button class="btn btn-primary" id="ax-save">' + icon('file', 15) + ' Prenesi CSV</button>',
    });

    function opts() {
      return {
        from: m.querySelector('#ax-from').value,
        to: m.querySelector('#ax-to').value,
        status: m.querySelector('#ax-status').value,
      };
    }
    function paint() {
      var r = rowsFor(opts());
      var box = m.querySelector('#ax-preview');
      box.innerHTML = '<div class="ax-line"><b>' + r.count + '</b> računov · skupaj <b>' + money2(r.sum) + '</b>' +
        ' · plačano <b style="color:var(--green)">' + money2(r.paid) + '</b> · odprto <b>' + money2(r.sum - r.paid) + '</b></div>' +
        '<pre class="ax-csv">' + esc(r.csv.split('\r\n').slice(0, 6).join('\n')) + (r.csv.split('\r\n').length > 7 ? '\n…' : '') + '</pre>';
    }
    m.querySelector('#ax-from').addEventListener('change', paint);
    m.querySelector('#ax-to').addEventListener('change', paint);
    m.querySelector('#ax-status').addEventListener('change', paint);
    // pod vsakim datumskim poljem pokaži slovenski zapis (brskalnik prikaže svojega)
    ['ax-from', 'ax-to'].forEach(function (id) {
      var el = m.querySelector('#' + id);
      var hint = m.querySelector('#' + id + '-h');
      el.addEventListener('change', function () { if (hint) hint.textContent = slDate(el.value); paint(); });
      el.addEventListener('input', function () { if (hint) hint.textContent = slDate(el.value); });
    });
    paint();

    m.querySelector('#ax-save').addEventListener('click', function () {
      var r = rowsFor(opts());
      if (!r.count) return toast('V izbranem obdobju ni računov.', 'err');
      var name = 'racuni-' + (opts().from || 'vse') + '_' + (opts().to || 'vse') + '.csv';
      if (download(name, r.csv)) { closeModal(); toast(r.count + ' računov izvoženih v CSV.'); }
      else {
        m.querySelector('#ax-preview').innerHTML = '<p class="hint" style="color:var(--amber)">Predogled ne dovoli prenosa datotek — besedilo spodaj kopirajte v Excel.</p>' +
          '<textarea class="input" rows="10" style="font-family:ui-monospace,Menlo,monospace;font-size:11px">' + esc(r.csv) + '</textarea>';
      }
    });

    m.querySelector('#ax-copy').addEventListener('click', function () {
      var csv = rowsFor(opts()).csv;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(csv).then(function () { toast('CSV je v odložišču.'); },
          function () { toast('Kopirajte ročno (Ctrl+C).', 'err'); });
      } else toast('Kopirajte ročno (Ctrl+C).', 'err');
    });
  }

  // gumb dodamo v glavo strani Računi (samo vlogam, ki račune vidijo)
  function addExportButton() {
    var head = document.querySelector('.page-head .actions');
    if (!head || head.querySelector('#ax-open')) return;
    var btn = document.createElement('button');
    btn.className = 'btn btn-ghost';
    btn.id = 'ax-open';
    btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 21h16"/></svg> Izvoz za računovodstvo';
    btn.addEventListener('click', openAccountingExport);
    head.insertBefore(btn, head.firstChild);
  }

  window.openAccountingExport = openAccountingExport;
  window.addAccountingButton = addExportButton;
})();
