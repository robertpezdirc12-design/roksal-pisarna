/* opomini.js — v3.37: opomniki za račune po lestvici, izkaz stranke, prošnja za oceno
   • Tri stopnje: 3 dni pred rokom, 3 dni po roku, 14 dni po roku — vsaka enkrat.
   • Izkaz stranke: koliko je izdanih/plačanih/odprtih/zapadlih, povprečni dnevi do
     plačila, pravočasnost v %, opomini; natisni A4 ali izvozi CSV.
   • Prošnja za oceno gre šele po plačilu in samo, če je povezava do ocen znana.
   Izračun v brskalniku je enak strežnikovemu; strežnik vedno odloči, kaj se pošlje. */
(function () {
  'use strict';

  var LEVELS = [
    { level: 1, offset: -3, label: 'Pred rokom', hint: 'prijazen opomnik 3 dni pred zapadlostjo' },
    { level: 2, offset: 3, label: 'Prvi opomnik', hint: '3 dni po zapadlosti' },
    { level: 3, offset: 14, label: 'Drugo opozorilo', hint: '14 dni po zapadlosti, z opozorilom o obrestih' },
  ];

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function round2(v) { return Math.round((Number(v) || 0) * 100) / 100; }
  function eur(v) {
    return round2(v).toLocaleString('sl-SI', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  }
  function dayDelta(dateStr) {
    var t = Date.parse(String(dateStr || '').slice(0, 10) + 'T00:00:00Z');
    if (!isFinite(t)) return null;
    var today = Date.parse(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
    return Math.round((today - t) / 86400000);
  }
  function slDate(v) {
    if (!v) return '—';
    var d = new Date(String(v).slice(0, 10) + 'T00:00:00');
    if (isNaN(d.getTime())) return String(v);
    return d.getDate() + '. ' + (d.getMonth() + 1) + '. ' + d.getFullYear();
  }
  function dni(n) { return n === 1 ? '1 dan' : n === 2 ? '2 dneva' : n + ' dni'; }
  function rac(n) {
    if (typeof plural === 'function') return plural(n, 'račun', 'računa', 'računi', 'računov');
    return n + (n === 1 ? ' račun' : n === 2 ? ' računa' : ' računov');
  }

  // enako kot invoiceDunning na strežniku
  function dunInfo(inv) {
    var paid = String((inv && inv.status) || '') === 'placan';
    var overdueRaw = inv ? dayDelta(inv.due_date) : null;
    var sent = Number((inv && inv.reminder_level) || 0);
    var next = 0;
    if (inv && !paid && overdueRaw !== null) {
      LEVELS.forEach(function (l) { if (overdueRaw >= l.offset && sent < l.level) next = l.level; });
    }
    var level = next || sent;
    var meta = LEVELS.filter(function (l) { return l.level === level; })[0] || {};
    return {
      paid: paid,
      overdue: overdueRaw === null ? 0 : overdueRaw,
      daysToDue: overdueRaw === null ? null : -overdueRaw,
      sent: sent,
      next: next,
      level: level,
      label: meta.label || '',
      counts: inv ? Number(inv.reminder_count || 0) : 0,
    };
  }

  function company() { return (window.FIN && FIN.company) || { name: 'Roksal d.o.o.', iban: 'SI52 2633 0001 2345 678', bank: 'A Banka d.d.', phone: '04 201 55 20', email: 'info@roksal.si' }; }
  function sklic(inv) { return 'SI00 ' + String(inv.number || '').replace(/[^0-9]/g, '').slice(-8); }

  function draftBody(level, inv) {
    var c = company();
    var pay = [
      'Znesek: ' + eur(inv.amount),
      'Sklic: ' + sklic(inv),
      'IBAN: ' + c.iban + ' (' + c.bank + ')',
      inv.due_date ? 'Rok plačila: ' + slDate(inv.due_date) : '',
      inv.number ? 'Račun: ' + inv.number : '',
    ].filter(Boolean).join('\n');
    var late = Math.max(0, dayDelta(inv.due_date) || 0);
    var head = ['Pozdravljeni,', ''];
    var tail = ['', c.name, c.phone + ' · ' + c.email];
    if (level === 1) {
      return head.concat([
        'vljudno vas opozarjamo, da računu ' + inv.number + ' poteče plačilni rok' +
          (inv.due_date ? ' ' + slDate(inv.due_date).replace(/\. /g, '. ').trim() : '') +
          (late < 0 ? ' (čez ' + dni(Math.abs(late)) + ')' : '') + '.',
        'Če ste račun že plačali, sporočilo prezrite — plačilo se bo prikazalo v naših evidencah.',
        '', pay, '', 'Hvala za sodelovanje.',
      ]).concat(tail).join('\n');
    }
    if (level === 2) {
      return head.concat([
        'račun ' + inv.number + ' je zapadel' + (inv.due_date ? ' ' + slDate(inv.due_date) : '') +
          (late ? ' (' + dni(late) + ' zamude)' : '') + ', plačila pa še nismo prejeli.',
        'Prosim, da ga poravnate v naslednjih 5 delovnih dneh. Če je pri plačilu težava (napačen sklic, odobritev, reklamacija), nam odgovorite na to sporočilo — dogovorimo se za rešitev.',
        '', pay, '', 'Hvala za razumevanje.',
      ]).concat(tail).join('\n');
    }
    return head.concat([
      'kljub opomniku račun ' + inv.number + ' še ni poravnan — zamuda je ' + dni(late) + '.',
      'Prosimo, da znesek poravnate takoj. Po preteku roka smo dolžni obračunati zakonite zamudne obresti, nadaljnja dela na objektu pa lahko prekinemo do plačila.',
      'Če menite, da je prišlo do nesporazuma, nas pokličite — raje uredimo dogovor kot opomin.',
      '', pay, '', 'S spoštovanjem,',
    ]).concat(tail).join('\n');
  }
  // ── v3.39: UPN QR na opominu ────────────────────────────────────────────────
  // Stranka, ki račun plača po opominu, ima podatke v kodi — brez prepisovanja.
  function qrBlock(inv, c, label) {
    if (typeof UPN === 'undefined') return { html: '', warn: '' };
    var p = UPN.payload({
      amount: Number(inv.amount) || 0,
      iban: c.iban,
      reference: 'SI00' + String(inv.number || '').replace(/[^0-9]/g, '').slice(-8),
      purposeCode: c.purposeCode || 'GDSV',
      purpose: (label || 'Opomin') + ' ' + String(inv.number || ''),
      dueDate: inv.due_date,
      payerName: '',
      payeeName: c.name,
      payeeStreet: c.street || '',
      payeeCity: c.city || '',
    });
    if (p.problems.length) {
      return { html: '', warn: '<div class="warn">UPN QR ni izdelan: ' + esc(p.problems.join(' ')) + '</div>' };
    }
    var svg = UPN.qrSvg(p.text, 128);
    if (!svg) return { html: '', warn: '' };
    var ref = String(p.fields[15] || '');
    var head = (ref.match(/^(SI\d\d|RF\d\d)/) || [])[0] || '';
    var refShow = head ? head + ' ' + ref.slice(head.length) : ref;
    return {
      html: '<div class="upn">' + svg + '<div class="upn-t"><b>UPN QR</b>' +
        '<span>Skenirajte s telefonom v mobilni banki — znesek, sklic in IBAN se vpišejo sami.</span>' +
        '<span class="ref">Sklic ' + esc(refShow) + ' · ' + eur(Number(inv.amount) || 0) + '</span>' +
        (c.ibanIsTest === false ? '' : '<span class="test">Preizkusni IBAN — koda ni za pravo plačilo.</span>') +
        '</div></div>',
      warn: '',
    };
  }

  // natisljiv opomin (A4) — besedilo je isto kot v e-pošti, plačilo pa ima QR
  function reminderHtml(level, inv, client) {
    var c = company();
    var meta = LEVELS.filter(function (l) { return l.level === level; })[0] || { label: 'Opomin' };
    var qr = qrBlock(inv, c, level === 1 ? 'Opomin' : 'Opomin');
    var lines = draftBody(level, inv).split('\n')
      .filter(function (l) { return !/^(Znesek|Sklic|IBAN|Rok plačila|Račun):/.test(l); })
      .join('\n');
    return '<!doctype html><html lang="sl"><head><meta charset="utf-8" /><title>' +
      esc(meta.label + ' — račun ' + inv.number) + '</title><style>' +
      '*{box-sizing:border-box}body{margin:0;padding:24px;font:11pt/1.5 Inter,"Segoe UI",system-ui,sans-serif;color:#1c1917;background:#fff}' +
      '.sheet{max-width:760px;margin:0 auto}.head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #1f3d2b;padding-bottom:10px}' +
      '.brand b{font-size:15pt;color:#1f3d2b}.brand div{font-size:8.5pt;color:#57534e}' +
      '.doc b{display:block;font-size:15pt;text-align:right}.doc span{font-size:9pt;color:#57534e}' +
      '.body{margin:18px 0 0;white-space:pre-wrap;font-size:10.5pt}' +
      '.pay{width:100%;border-collapse:collapse;margin-top:16px;font-size:10pt}.pay td{padding:4px 6px;border-bottom:1px solid #e3ded7}' +
      '.pay td:first-child{color:#57534e;width:34%}.pay .tot td{border-top:2px solid #1c1917;font-weight:800;font-size:11.5pt}' +
      '.upn{display:flex;align-items:center;gap:10px;margin-top:14px;border:1px solid #e3ded7;border-radius:6px;padding:8px}' +
      '.upn svg{width:34mm;height:34mm;flex:none}.upn-t{font-size:8pt;line-height:1.4;color:#57534e}' +
      '.upn-t b{display:block;font-size:8.5pt;color:#1c1917}.upn-t span{display:block}.upn-t .ref{margin-top:2px;color:#78716c}' +
      '.upn-t .test{color:#b45309}.warn{margin-top:8px;font-size:8pt;color:#b45309}' +
      '.foot{margin-top:18px;font-size:8pt;color:#78716c;border-top:1px solid #e3ded7;padding-top:8px}' +
      '.noprint{max-width:760px;margin:0 auto 12px;display:flex;gap:8px}' +
      '.noprint button{font:inherit;padding:8px 14px;border-radius:8px;border:1px solid #d6d2cc;background:#fff;cursor:pointer}' +
      '.noprint button.main{background:#1f3d2b;color:#fff;border-color:#1f3d2b}@media print{.noprint{display:none}body{padding:0}}' +
      '</style></head><body><div class="noprint"><button class="main" onclick="window.print()">Natisni / shrani kot PDF</button>' +
      '<button onclick="window.close()">Zapri</button></div><div class="sheet">' +
      '<div class="head"><div class="brand"><b>' + esc(c.name) + '</b><div>' + esc(c.street || c.address || '') +
      ' · ' + esc(c.city || '') + '</div><div>' + esc(c.phone) + ' · ' + esc(c.email) + '</div></div>' +
      '<div class="doc"><b>' + esc(String(meta.label).toUpperCase()) + '</b><span>Račun ' + esc(inv.number) + '</span>' +
      '<br /><span>Datum: ' + slDate(new Date().toISOString().slice(0, 10)) + '</span></div></div>' +
      '<p style="margin:14px 0 0"><b>' + esc(client.name || '') + '</b>' +
      (client.address ? '<br />' + esc(client.address) : '') + (client.city ? '<br />' + esc(client.city) : '') + '</p>' +
      '<div class="body">' + esc(lines) + '</div>' +
      '<table class="pay">' +
      '<tr><td>Račun</td><td>' + esc(inv.number) + '</td></tr>' +
      '<tr><td>Rok plačila</td><td>' + slDate(inv.due_date) + '</td></tr>' +
      '<tr><td>Sklic</td><td>' + esc(sklic(inv)) + '</td></tr>' +
      '<tr><td>IBAN</td><td>' + esc(c.iban) + ' (' + esc(c.bank) + ')</td></tr>' +
      '<tr class="tot"><td>Znesek</td><td>' + eur(inv.amount) + '</td></tr></table>' +
      qr.html + qr.warn +
      '<div class="foot">Zamudne obresti se obračunajo skladno z zakonom; ta opomin jih ne izračuna. ' +
      'Vprašanja: ' + esc(c.email) + ' · ' + esc(c.phone) + '.</div>' +
      '</div></body></html>';
  }

  function printReminder(level, inv, client) {
    var w = window.open('', '_blank');
    if (!w) { toast('Brskalnik je preprečil odpiranje okna.', 'err'); return; }
    w.document.open();
    w.document.write(reminderHtml(level, inv, client));
    w.document.close();
    try { w.focus(); } catch (e) { /* brez */ }
  }

  function draftSubject(level, inv) {
    if (level === 1) return 'Plačilni rok računa ' + inv.number;
    if (level === 2) return 'Opomnik: račun ' + inv.number + ' je zapadel';
    return 'Drugo opozorilo: račun ' + inv.number + ' ni plačan';
  }

  async function financeConfig() {
    if (window.FIN) return window.FIN;
    try {
      window.FIN = await api('/finance/config');
    } catch (e) {
      window.FIN = { review_url: '', company: company(), dunning: LEVELS };
    }
    return window.FIN;
  }

  // ── opomnik za en račun ────────────────────────────────────────────────────
  async function openReminder(id) {
    await financeConfig();
    var inv = (S.data.invoices || []).filter(function (x) { return Number(x.id) === Number(id); })[0];
    if (!inv) { toast('Račun ni najden.', 'err'); return; }
    if (String(inv.status) === 'placan') { toast('Račun je plačan — opomnika ni smiselno pošiljati.', 'warn'); return; }
    var client = (S.data.clients || []).filter(function (c) { return Number(c.id) === Number(inv.client_id); })[0] || {};
    var info = dunInfo(inv);
    var level = info.next;

    var chips = LEVELS.map(function (l) {
      var done = info.sent >= l.level;
      var ready = info.overdue !== null && info.overdue >= l.offset;
      return '<button class="btn btn-ghost btn-sm dun-chip' + (l.level === level ? ' on' : '') + '" data-lvl="' + l.level + '"' +
        (done ? ' disabled title="že poslano ' + esc(String(inv.reminded_at || '').slice(0, 10)) + '"' : (!ready ? ' disabled title="še ni na vrsti"' : '')) +
        '>' + l.level + '. ' + esc(l.label) + '</button>';
    }).join(' ');

    var m = openModal({
      title: 'Opomnik za račun ' + inv.number,
      subtitle: eur(inv.amount) + ' · ' + (info.overdue > 0 ? dni(info.overdue) + ' zamude' : info.daysToDue === 0 ? 'rok je danes' : 'do roka ' + dni(info.daysToDue)) +
        (info.counts ? ' · ' + info.counts + '× opomnik' : ''),
      size: 'wide',
      body: '<div class="dun-levels">' + chips + '</div>' +
        '<p class="hint" id="dun-hint">' + (level ? esc((LEVELS.filter(function (l) { return l.level === level; })[0] || {}).hint || '') :
          'Za ta račun opomnik še ni na vrsti — rok plačila je še daleč.') + '</p>' +
        '<div class="form-grid" style="margin-top:8px">' +
        '<div class="field"><label for="dun-to">Prejemnik</label><input class="input" id="dun-to" value="' + esc(client.email || '') + '" placeholder="ime@primer.si" /></div>' +
        '<div class="field"><label for="dun-subj">Zadeva</label><input class="input" id="dun-subj" value="' + esc(level ? draftSubject(level, inv) : '') + '" /></div>' +
        '<div class="field full"><label for="dun-body">Sporočilo</label>' +
        '<textarea class="input" id="dun-body" rows="12">' + esc(level ? draftBody(level, inv) : '') + '</textarea></div></div>' +
        '<p class="hint">Besedilo lahko uredite. Aplikacija ne obračuna obresti sama — če jih želite, jih vpišite v besedilo.</p>',
      footer: '<button class="btn btn-ghost" data-close>Prekliči</button>' +
        '<button class="btn btn-ghost" id="dun-print">' + icon('file', 15) + ' Natisni opomin s QR</button>' +
        '<button class="btn btn-primary" id="dun-send"' + (level ? '' : ' disabled') + '>' + icon('mail', 15) + ' Pošlji opomnik</button>',
    });

    m.addEventListener('click', function (e) {
      var chip = e.target.closest('.dun-chip');
      if (!chip || chip.disabled) return;
      level = Number(chip.dataset.lvl);
      m.querySelectorAll('.dun-chip').forEach(function (b) { b.classList.toggle('on', Number(b.dataset.lvl) === level); });
      var meta = LEVELS.filter(function (l) { return l.level === level; })[0] || {};
      m.querySelector('#dun-hint').textContent = meta.hint || '';
      m.querySelector('#dun-subj').value = draftSubject(level, inv);
      m.querySelector('#dun-body').value = draftBody(level, inv);
      m.querySelector('#dun-send').disabled = false;
    });

    // v3.39: natisnjen opomin ima UPN QR (isti znesek in sklic kot v sporočilu)
    m.querySelector('#dun-print').addEventListener('click', function () {
      if (!level) { toast('Izberite stopnjo opomina.', 'warn'); return; }
      printReminder(level, inv, client);
    });

    m.querySelector('#dun-send').addEventListener('click', async function () {
      var btn = m.querySelector('#dun-send');
      btn.disabled = true;
      try {
        var res = await api('/invoices/' + inv.id + '/remind', {
          method: 'POST',
          body: {
            level: level,
            recipient: m.querySelector('#dun-to').value.trim(),
            subject: m.querySelector('#dun-subj').value.trim(),
            body: m.querySelector('#dun-body').value,
          },
        });
        var i = (S.data.invoices || []).findIndex(function (x) { return Number(x.id) === Number(inv.id); });
        if (i >= 0) S.data.invoices[i] = res.invoice;
        closeModal();
        var msg = res.delivered === 'poslano'
          ? 'Opomnik je oddan ponudniku pošte (' + res.recipient + '). Dostava ni potrjena.'
          : res.delivered === 'demo'
            ? 'Opomnik je pripravljen (demo — pošta ni nastavljena). Besedilo kopirajte ali pošljite ročno.'
            : 'Pošiljanje ni uspelo: ' + (res.error || 'neznana napaka');
        toast(msg, res.delivered === 'napaka' ? 'err' : 'ok');
        openModal({
          title: 'Opomnik ' + res.level + '. stopnje — ' + res.invoice.number,
          subtitle: res.recipient + ' · ' + (res.delivered === 'poslano' ? 'oddano' : res.delivered),
          body: '<div class="field"><label for="dun-sms">Kratko besedilo za SMS / klic</label>' +
            '<textarea class="input" id="dun-sms" rows="3" readonly>' + esc(res.sms || '') + '</textarea></div>' +
            '<div class="field" style="margin-top:10px"><label for="dun-txt">Sporočilo, kot je bilo poslano</label>' +
            '<textarea class="input" id="dun-txt" rows="10" readonly>' + esc(res.body || '') + '</textarea></div>' +
            '<p class="hint">Stopnja se zabeleži le ob uspešni oddaji ponudniku. Plačilo računa ustavi vse nadaljnje opomnike.</p>',
          footer: '<button class="btn btn-ghost" id="dun-copy">' + icon('file', 15) + ' Kopiraj besedilo</button>' +
            '<button class="btn btn-primary" data-close>Zapri</button>',
        });
        document.getElementById('dun-copy')?.addEventListener('click', async function () {
          try { await navigator.clipboard.writeText(res.body || res.sms || ''); toast('Besedilo je kopirano.'); }
          catch (err) { document.getElementById('dun-txt')?.select(); toast('Označi in kopiraj ročno.', 'err'); }
        });
        if (currentRoute() === 'invoices') await renderListPage(ALL_CFG.invoices);
      } catch (err) {
        btn.disabled = false;
        toast(err.message || 'Opomnika ni bilo mogoče poslati.', 'err');
      }
    });
  }

  // ── izkaz stranke ──────────────────────────────────────────────────────────
  async function openStatement(clientId) {
    await financeConfig();
    await Promise.all([
      (S.data.clients || []).length ? null : loadResource('clients'),
      (S.data.invoices || []).length ? null : loadResource('invoices'),
    ].filter(Boolean));
    var st;
    try { st = await api('/clients/' + clientId + '/statement'); }
    catch (e) { toast(e.message || 'Izkaza ni mogoče sestaviti.', 'err'); return; }
    var s = st.summary;
    var open = st.rows.filter(function (r) { return !r.paid; });
    var paid = st.rows.filter(function (r) { return r.paid; });
    var rowHtml = function (r) {
      var state = r.paid
        ? '<span class="badge b-green">plačano ' + esc(slDate(r.paid_at)) + '</span>' + (r.on_time === false ? ' <span class="badge b-amber">po roku</span>' : '')
        : r.overdue > 0 ? '<span class="badge b-red">' + dni(r.overdue) + ' zamude</span>'
          : '<span class="badge b-blue">odprto</span>';
      return '<tr><td>' + esc(r.number) + (r.kind === 'avans' ? ' <span class="sub">avans</span>' : '') + '</td>' +
        '<td class="num">' + slDate(r.issued_date) + '</td><td class="num">' + slDate(r.due_date) + '</td>' +
        '<td class="num strong">' + eur(r.amount) + '</td><td>' + state +
        (r.reminders ? ' <span class="sub">' + r.reminders + '× opomnik</span>' : '') + '</td></tr>';
    };
    var m = openModal({
      title: 'Izkaz stranke — ' + st.client.name,
      subtitle: 'Plačilna disciplina do ' + slDate(st.today),
      size: 'wide',
      body: '<div class="stmt-kpi">' +
        '<div><i>Izdano</i><b>' + eur(s.skupaj) + '</b><span>' + rac(s.izdanih) + '</span></div>' +
        '<div><i>Plačano</i><b class="ok">' + eur(s.placano) + '</b><span>' + rac(paid.length) + '</span></div>' +
        '<div><i>Odprto</i><b>' + eur(s.odprto) + '</b><span>' + rac(open.length) + '</span></div>' +
        '<div><i>Zapadlo</i><b class="' + (s.zapadlo > 0 ? 'bad' : '') + '">' + eur(s.zapadlo) + '</b><span>' + rac(s.zapadloRacunov) + '</span></div>' +
        '<div><i>Povprečno do plačila</i><b>' + (s.povprecnoDni === null ? '—' : String(s.povprecnoDni).replace('.', ',') + ' dni') + '</b><span>iz ' + paid.length + ' plačanih</span></div>' +
        '<div><i>Pravočasno plačano</i><b>' + (s.natancnost === null ? '—' : s.natancnost + ' %') + '</b><span>glede na rok</span></div>' +
        '</div>' +
        (open.length ? '<h4 style="margin:16px 0 6px">Odprti računi</h4><table class="tbl"><tr><th>Račun</th><th class="num">Izdan</th><th class="num">Rok</th><th class="num">Znesek</th><th>Stanje</th></tr>' +
          open.map(rowHtml).join('') + '</table>' : '<p class="hint">Ni odprtih računov — vse je plačano.</p>') +
        (paid.length ? '<h4 style="margin:16px 0 6px">Plačani računi</h4><table class="tbl"><tr><th>Račun</th><th class="num">Izdan</th><th class="num">Rok</th><th class="num">Znesek</th><th>Stanje</th></tr>' +
          paid.slice().reverse().map(rowHtml).join('') + '</table>' : '') +
        (s.opomnikiZdaj ? '<p class="hint" style="margin-top:10px">' + s.opomnikiZdaj + ' račun(ov) čaka na opomnik po lestvici. Najdaljša zamuda: ' + dni(s.najdaljsaZamuda) + '.</p>' : '') +
        '<p class="hint">Podatki so iz evidence aplikacije; pravo stanje plačil preverite na bančnem izpisku.</p>',
      footer: '<button class="btn btn-ghost" data-close>Zapri</button>' +
        '<button class="btn btn-ghost" id="stmt-csv">' + icon('file', 15) + ' Izvozi CSV</button>' +
        '<button class="btn btn-primary" id="stmt-print">' + icon('file', 15) + ' Natisni izkaz</button>',
    });
    m.querySelector('#stmt-print').addEventListener('click', function () { printStatement(st); });
    m.querySelector('#stmt-csv').addEventListener('click', function () { downloadCsv(st); });
  }

  function statementHtml(st) {
    var c = company();
    var s = st.summary;
    var rows = st.rows.map(function (r) {
      return '<tr><td>' + esc(r.number) + '</td><td class="r">' + slDate(r.issued_date) + '</td><td class="r">' + slDate(r.due_date) + '</td>' +
        '<td class="r">' + eur(r.amount) + '</td><td>' + (r.paid ? 'plačano ' + slDate(r.paid_at) + (r.on_time === false ? ' (po roku)' : '') :
          r.overdue > 0 ? 'zapadlo ' + dni(r.overdue) : 'odprto') + '</td></tr>';
    }).join('');
    return '<!doctype html><html lang="sl"><head><meta charset="utf-8" /><title>Izkaz — ' + esc(st.client.name) + '</title><style>' +
      '*{box-sizing:border-box}body{margin:0;padding:24px;font:11pt/1.45 Inter,"Segoe UI",system-ui,sans-serif;color:#1c1917;background:#fff}' +
      '.sheet{max-width:760px;margin:0 auto}.head{display:flex;justify-content:space-between;border-bottom:2px solid #1f3d2b;padding-bottom:10px}' +
      '.brand b{font-size:15pt;color:#1f3d2b}.brand div,.doc span{font-size:8.5pt;color:#57534e}.doc b{display:block;font-size:16pt;text-align:right}' +
      'table{width:100%;border-collapse:collapse;font-size:9.5pt;margin-top:12px}th,td{padding:5px 6px;border-bottom:1px solid #e3ded7}th{font-size:7.5pt;text-transform:uppercase;color:#57534e;text-align:left}' +
      '.r{text-align:right;font-variant-numeric:tabular-nums}td.r{text-align:right}.sum td{border:none;padding:3px 6px}.sum .tot td{border-top:2px solid #1c1917;font-weight:800}' +
      '.foot{margin-top:16px;font-size:8pt;color:#78716c;border-top:1px solid #e3ded7;padding-top:8px}' +
      '.noprint{max-width:760px;margin:0 auto 12px;display:flex;gap:8px}.noprint button{font:inherit;padding:8px 14px;border-radius:8px;border:1px solid #d6d2cc;background:#fff;cursor:pointer}' +
      '.noprint button.main{background:#1f3d2b;color:#fff;border-color:#1f3d2b}@media print{.noprint{display:none}body{padding:0}}' +
      '</style></head><body><div class="noprint"><button class="main" onclick="window.print()">Natisni / shrani kot PDF</button>' +
      '<button onclick="window.close()">Zapri</button></div><div class="sheet">' +
      '<div class="head"><div class="brand"><b>' + esc(c.name) + '</b><div>' + esc(c.address) + ' · ' + esc(c.phone) + ' · ' + esc(c.email) + '</div></div>' +
      '<div class="doc"><b>IZKAZ ODPRTIH POSTAVK</b><span>Stanje na ' + slDate(st.today) + '</span></div></div>' +
      '<p style="margin:12px 0 0"><b>' + esc(st.client.name) + '</b><br />' + esc(st.client.address) + (st.client.city ? ', ' + esc(st.client.city) : '') +
      (st.client.tax_no ? '<br />ID za DDV: ' + esc(st.client.tax_no) : '') + '</p>' +
      '<table><tr><th>Račun</th><th class="r">Izdan</th><th class="r">Rok</th><th class="r">Znesek</th><th>Stanje</th></tr>' + rows + '</table>' +
      '<table class="sum" style="margin-left:auto;width:56%">' +
      '<tr><td>Izdano skupaj</td><td class="r">' + eur(s.skupaj) + '</td></tr>' +
      '<tr><td>Plačano</td><td class="r">' + eur(s.placano) + '</td></tr>' +
      '<tr class="tot"><td>Odprto</td><td class="r">' + eur(s.odprto) + '</td></tr>' +
      (s.zapadlo > 0 ? '<tr><td>Od tega zapadlo</td><td class="r">' + eur(s.zapadlo) + '</td></tr>' : '') +
      '</table>' +
      (s.povprecnoDni !== null ? '<p class="foot">Povprečno do plačila: ' + String(s.povprecnoDni).replace('.', ',') + ' dni · pravočasno plačano: ' + (s.natancnost === null ? '—' : s.natancnost + ' %') + ' · opomnikov skupaj: ' + s.opomini + '</p>' : '<p class="foot">Opomnikov skupaj: ' + s.opomini + '</p>') +
      '<div class="foot">Izkaz je informativen in ne nadomešča knjigovodskih evidenc. Plačila nakazujte na ' + esc(c.iban) + ' s sklicem po posameznem računu.</div>' +
      '</div></body></html>';
  }

  function printStatement(st) {
    var w = window.open('', '_blank');
    if (!w) { toast('Brskalnik je preprečil odpiranje okna.', 'err'); return; }
    w.document.open();
    w.document.write(statementHtml(st));
    w.document.close();
    try { w.focus(); } catch (e) { /* brez */ }
  }

  function downloadCsv(st) {
    var cell = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
    var head = ['Račun', 'Vrsta', 'Izdan', 'Rok', 'Plačano', 'Znesek (EUR)', 'Status', 'Zamuda (dni)', 'Opominov', 'Pravočasno'];
    var lines = [head.map(cell).join(';')];
    st.rows.forEach(function (r) {
      lines.push([
        r.number, r.kind === 'avans' ? 'Avansni račun' : 'Račun', r.issued_date, r.due_date, r.paid_at,
        String(round2(r.amount)).replace('.', ','), r.status, r.overdue, r.reminders,
        r.on_time === null ? '' : r.on_time ? 'da' : 'ne',
      ].map(cell).join(';'));
    });
    var blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'izkaz-' + String(st.client.name || 'stranka').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + st.today + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    toast('Izkaz je izvožen v CSV.');
  }

  // ── prošnja za oceno po plačilu ────────────────────────────────────────────
  async function openReview(id) {
    var cfg = await financeConfig();
    var inv = (S.data.invoices || []).filter(function (x) { return Number(x.id) === Number(id); })[0];
    if (!inv) { toast('Račun ni najden.', 'err'); return; }
    if (String(inv.status) !== 'placan') { toast('Prošnjo za oceno pošljite po plačilu računa.', 'warn'); return; }
    var client = (S.data.clients || []).filter(function (c) { return Number(c.id) === Number(inv.client_id); })[0] || {};
    var link = cfg.review_url || '';
    var m = openModal({
      title: 'Prošnja za oceno — ' + inv.number,
      subtitle: 'Kratko sporočilo po plačilu, s povezavo do ocen',
      size: 'wide',
      body: '<div class="form-grid">' +
        '<div class="field"><label for="rev-to">Prejemnik</label><input class="input" id="rev-to" value="' + esc(client.email || '') + '" placeholder="ime@primer.si" /></div>' +
        '<div class="field"><label for="rev-link">Povezava do ocen</label><input class="input" id="rev-link" value="' + esc(link) + '" placeholder="https://g.page/r/…/review" /></div>' +
        '<div class="field full"><label for="rev-subj">Zadeva</label><input class="input" id="rev-subj" value="Kako vam je bila všeč izvedba?" /></div>' +
        '<div class="field full"><label for="rev-body">Sporočilo</label><textarea class="input" id="rev-body" rows="9">' + esc(
          ['Pozdravljeni' + (client.name ? ' ' + client.name : '') + ',', '', 'hvala za zaupanje in za plačilo računa. Upamo, da ste z izvedbo zadovoljni.',
            'Če si vzamete minuto, nam z oceno pomagate, da nas najdejo tudi drugi:', link || 'POVEZAVA-DO-OCEN', '',
            'Če s čim niste zadovoljni, nam raje pišite na ' + company().email + ' — radi pridemo pogledat in uredimo.', '', 'Lep dan,', company().name].join('\n')) +
          '</textarea></div></div>' +
        '<p class="hint">Prošnjo pošljite šele po plačilu — tako ne pride pred računom. Brez povezave do ocen sporočila ni mogoče poslati; nastavite <code>GOOGLE_REVIEW_URL</code>.</p>',
      footer: '<button class="btn btn-ghost" data-close>Prekliči</button>' +
        '<button class="btn btn-primary" id="rev-send">' + icon('mail', 15) + ' Pošlji prošnjo</button>',
    });
    m.querySelector('#rev-send').addEventListener('click', async function () {
      var btn = m.querySelector('#rev-send');
      btn.disabled = true;
      try {
        var res = await api('/invoices/' + inv.id + '/review', {
          method: 'POST',
          body: {
            recipient: m.querySelector('#rev-to').value.trim(),
            link: m.querySelector('#rev-link').value.trim(),
            subject: m.querySelector('#rev-subj').value.trim(),
            body: m.querySelector('#rev-body').value,
          },
        });
        if (res.review_sent_at) {
          var i = (S.data.invoices || []).findIndex(function (x) { return Number(x.id) === Number(inv.id); });
          if (i >= 0) S.data.invoices[i].review_sent_at = res.review_sent_at;
        }
        closeModal();
        toast(res.delivered === 'poslano' ? 'Prošnja za oceno je oddana (' + res.recipient + '). Dostava ni potrjena.'
          : res.delivered === 'demo' ? 'Prošnja je pripravljena (demo — pošta ni nastavljena).' : 'Pošiljanje ni uspelo: ' + (res.error || ''), res.delivered === 'napaka' ? 'err' : 'ok');
        if (currentRoute() === 'invoices') await renderListPage(ALL_CFG.invoices);
      } catch (e) {
        btn.disabled = false;
        toast(e.message || 'Prošnje ni bilo mogoče poslati.', 'err');
      }
    });
  }

  window.dunInfo = dunInfo;
  window.dunReminderHtml = reminderHtml;
  window.openInvoiceReminder = openReminder;
  window.openClientStatement = openStatement;
  window.openReviewRequest = openReview;
  window.statementHtml = statementHtml;
})();
