/* margins.js — čas montaže in marža po poslu (v2.6)
   • merjenje časa na terminu (začetek / konec) iz planerja in seznama,
   • stran »Čas in marža«: prihodek − material − delo − drugi stroški,
   • razčlenitev po poslu, urejanje urnih postavk, vnos drugih stroškov.
   Uporablja pomožne funkcije iz app.js; brez zunanjih knjižnic.              */
(function () {
  'use strict';

  var WORK_KINDS = { prevoz: 'Prevoz', najem: 'Najem / oder', drugo: 'Drugo' };

  function num(v) { return Number(v) || 0; }
  function hr(min) { return (num(min) / 60).toFixed(1).replace('.', ','); }
  function pct(v) { return (Math.round(num(v) * 10) / 10).toFixed(1).replace('.', ',') + ' %'; }

  function ratesMap() {
    var map = {};
    (S.data.crew_rates || []).forEach(function (r) { map[String(r.name).trim()] = num(r.rate); });
    return map;
  }

  // urna postavka ekipe = vsota postavk vseh članov (dva monterja = dve uri na uro)
  function crewRate(crew, map) {
    var names = String(crew || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    if (!names.length) return num(map[''] || 22);
    var sum = 0; var known = 0;
    names.forEach(function (n) {
      if (map[n] !== undefined) { sum += map[n]; known++; } else sum += 22;
    });
    return known || names.length ? sum : 22;
  }

  // ── izbira ponudbe, iz katere beremo prihodek ─────────────────────────────
  function quoteFor(projectId) {
    var qs = (S.data.quotes || []).filter(function (q) { return Number(q.project_id) === Number(projectId); });
    if (!qs.length) return null;
    var accepted = qs.filter(function (q) { return q.status === 'sprejeto'; });
    if (accepted.length) return accepted[accepted.length - 1];
    var sent = qs.filter(function (q) { return q.status === 'poslano'; });
    if (sent.length) return sent[sent.length - 1];
    return qs[qs.length - 1];
  }

  function timeOf(projectId) {
    return (S.data.time_entries || []).filter(function (t) { return Number(t.project_id) === Number(projectId); });
  }

  // ── v3.42: Soll–Ist ure (ocenjeno iz ponudbe proti zabeleženemu) ─────────
  // Ocene ne izmišljujemo: vzamemo vrednost montažnih postavk ponudbe in jo delimo
  // z urno postavko, ki jo aplikacija že pozna. Rezultat je »koliko ur cena dela
  // še pokrije« — če jih porabimo več, je posel pod načrtom, tudi kadar je še v plusu.
  var LABOR_RE = /monta|izvedb|vgradnj|postavitv|delo|delavni[šs]k|sestav/i;
  function isLaborItem(i) {
    return !i.section && LABOR_RE.test(String(i.desc || ''));
  }
  // vrednost montažnih postavk, ki ostane za delo (cena − nabavna cena, če je vpisana)
  function laborBudget(q) {
    var value = 0; var lines = 0;
    if (q && Array.isArray(q.items)) {
      q.items.forEach(function (i) {
        if (!isLaborItem(i)) return;
        var line = num(i.qty) * Math.max(0, num(i.price) - num(i.cost));
        if (line > 0) { value += line; lines++; }
      });
    }
    return { value: value, lines: lines };
  }
  // urna postavka za proračun ur. Enote morajo biti iste kot pri »Delu«: tam je ura
  // ura ekipe (znesek = ure × vsota postavk članov), zato tudi tu štejemo ekipne ure.
  // Vrstni red: nastavitev (Nastavitve → Prag donosnosti) → efektivna postavka ekipe iz
  // vseh zabeleženih ur → 2 monterja po povprečni postavki (in to tudi piše).
  function planRate() {
    var set = num(typeof setNum === 'function' ? setNum('money.labor_rate_eur') : 0);
    if (set > 0) return { rate: set, source: 'nastavitve' };
    var map = ratesMap();
    var entries = S.data.time_entries || [];
    var minutes = 0; var cost = 0;
    entries.forEach(function (t) {
      var m = num(t.minutes);
      if (!m || !t.ended_at) return;
      minutes += m; cost += (m / 60) * crewRate(t.crew, map);
    });
    if (minutes > 0 && cost > 0) {
      return { rate: Math.round((cost / (minutes / 60)) * 100) / 100, source: 'povprečje ekip iz zabeleženih ur' };
    }
    var active = (S.data.crew_rates || []).filter(function (r) { return Number(r.active === undefined ? 1 : r.active) !== 0; });
    var list = active.length ? active : (S.data.crew_rates || []);
    var rates = list.map(function (r) { return num(r.rate); }).filter(function (v) { return v > 0; });
    if (!rates.length) return { rate: 44, source: 'privzeto: dva monterja' };
    var sum = rates.reduce(function (a, b) { return a + b; }, 0);
    return { rate: Math.round((sum / rates.length) * 2 * 100) / 100, source: 'privzeto: dva monterja' };
  }

  // kratko človeško pojasnilo razlike — iz opomb, ki so jih ljudje vpisali ob urah
  function hoursReason(entries) {
    var notes = entries
      .filter(function (t) { return String(t.note || '').trim().length > 3; })
      .sort(function (a, b) { return num(b.minutes) - num(a.minutes); })
      .map(function (t) { return String(t.note).trim(); });
    var uniq = [];
    notes.forEach(function (n) { if (uniq.indexOf(n) < 0) uniq.push(n); });
    return uniq.slice(0, 2).join(' · ');
  }

  // ── izračun marže za eno naročilo ────────────────────────────────────────
  function marginFor(p) {
    var q = quoteFor(p.id);
    var revenue = q && q.items && q.items.length ? (q.total || q.items.reduce(function (s, i) { return s + num(i.qty) * num(i.price); }, 0)) : num(p.budget);
    var source = q && q.items && q.items.length ? (q.group_no || q.number) : 'predračun naročila';
    var material = 0; var workValue = 0;
    if (q && Array.isArray(q.items)) {
      q.items.forEach(function (i) {
        var line = num(i.qty) * num(i.price);
        if (num(i.cost) > 0) material += num(i.qty) * num(i.cost);
        else workValue += line;
      });
    }
    var map = ratesMap();
    var entries = timeOf(p.id);
    var minutes = entries.reduce(function (s, t) { return s + num(t.minutes); }, 0);
    var running = entries.some(function (t) { return !t.ended_at; });
    var labor = entries.reduce(function (s, t) { return s + (num(t.minutes) / 60) * crewRate(t.crew, map); }, 0);
    var other = (S.data.project_costs || []).filter(function (c) { return Number(c.project_id) === Number(p.id); })
      .reduce(function (s, c) { return s + num(c.amount); }, 0);
    var margin = revenue - material - labor - other;
    var budget = laborBudget(q);
    var pr = planRate();
    var estHours = budget.value > 0 && pr.rate > 0 ? budget.value / pr.rate : null;
    var actualHours = num(minutes) / 60;
    return {
      project: p, quote: q, source: source, revenue: revenue, material: material, materialOnQuote: !!q,
      labor: labor, minutes: minutes, hours: actualHours, running: running, other: other,
      margin: margin, marginPct: revenue > 0 ? (margin / revenue) * 100 : 0,
      // Soll–Ist: ocenjeno (iz montažnih postavk) proti zabeleženemu času
      estHours: estHours,
      estLaborValue: budget.value,
      estRate: pr.rate,
      estRateSource: pr.source,
      estIsPlan: pr.source === 'nastavitve',     // lastna postavka = načrtovane ure; sicer proračun (zgornja meja)
      hoursUsedPct: estHours && actualHours > 0 ? (actualHours / estHours) * 100 : null,
      hoursVariancePct: estHours && actualHours > 0 ? ((actualHours - estHours) / estHours) * 100 : null,
      hoursReason: hoursReason(entries),
      entries: entries,
      costs: (S.data.project_costs || []).filter(function (c) { return Number(c.project_id) === Number(p.id); }),
    };
  }

  function allRows() {
    return (S.data.projects || [])
      .filter(function (p) {
        return ['narocilo', 'dobava', 'zakljuceno', 'ponudba'].indexOf(p.status) >= 0;
      })
      .map(marginFor)
      .filter(function (r) { return r.revenue > 0 || r.minutes > 0 || r.other > 0; })
      .sort(function (a, b) { return b.margin - a.margin; });
  }

  function marginCls(p) { return p >= 30 ? 'mg-good' : p >= 15 ? 'mg-mid' : 'mg-low'; }

  // v3.42: ure — »ocenjeno 6,5 h · dejansko 9,2 h (+41 %)«
  function hTxt(v) { return v == null ? '—' : (Math.round(v * 10) / 10).toFixed(1).replace('.', ',') + ' h'; }
  function varTxt(p) {
    if (p == null || !isFinite(p)) return '';
    var v = Math.round(p);
    return (v > 0 ? '+' : v < 0 ? '−' : '') + String(Math.abs(v)).replace('.', ',') + ' %';
  }
  function varCls(p) {
    if (p == null) return 'muted';
    return p > 25 ? 'mg-low' : p > 10 ? 'mg-mid' : 'mg-good';
  }
  function hoursCell(r) {
    if (r.estHours == null) {
      return '<span class="muted">—</span><div class="sub">ocena ni na voljo</div>';
    }
    if (!r.estIsPlan) {
      // proračun ur: koliko ur cena montaže še pokrije pri lastni ceni dela
      var used = r.hoursUsedPct;
      return '<div><b>' + hTxt(r.hours) + '</b> <span class="sub">od ' + hTxt(r.estHours) + ' proračuna</span></div>' +
        '<div class="sub ' + (used == null ? 'muted' : used > 100 ? 'mg-low' : used > 85 ? 'mg-mid' : 'mg-good') + '">' +
        (used == null ? 'še brez ur' : Math.round(used) + ' % porabljenega') + '</div>';
    }
    return '<div><b>' + hTxt(r.hours) + '</b> <span class="sub">od ' + hTxt(r.estHours) + '</span></div>' +
      '<div class="sub ' + varCls(r.hoursVariancePct) + '">' + (r.hoursVariancePct == null ? 'še brez ur' : varTxt(r.hoursVariancePct)) + '</div>';
  }

  // ── stran ────────────────────────────────────────────────────────────────
  async function renderMargins() {
    var view = document.getElementById('view');
    view.innerHTML = '<div class="card" style="padding:22px"><p class="sub">Računam marže …</p></div>';
    if (typeof loadSettingsClient === 'function') await loadSettingsClient().catch(function () {});
    await loadResource('projects', true);
    await loadResource('clients');
    await loadResource('quotes', true);
    await loadResource('time_entries', true);
    await loadResource('project_costs', true);
    try { await loadResource('crew_rates', true); } catch (e) { S.data.crew_rates = []; }
    if (!S.ui.margins) S.ui.margins = { filter: 'vse' };

    var rows = allRows();
    var f = S.ui.margins.filter;
    var shown = rows.filter(function (r) {
      if (f === 'teku') return r.running || ['narocilo', 'dobava'].indexOf(r.project.status) >= 0;
      if (f === 'koncano') return r.project.status === 'zakljuceno';
      return true;
    });

    var sum = function (arr, key) { return arr.reduce(function (s, r) { return s + num(r[key]); }, 0); };
    var rev = sum(shown, 'revenue'), mat = sum(shown, 'material'), lab = sum(shown, 'labor'), oth = sum(shown, 'other'), mar = sum(shown, 'margin');
    var marPct = rev > 0 ? (mar / rev) * 100 : 0;
    var hours = sum(shown, 'hours');

    var kpi = function (label, value, sub, tone) {
      return '<div class="stat mg-kpi ' + (tone || '') + '"><div class="label">' + esc(label) + '</div>' +
        '<div class="value">' + value + '</div><div class="meta">' + (sub || '') + '</div></div>';
    };

    var body = shown.map(function (r) {
      var p = r.project;
      var cname = (typeof clientName === 'function' ? clientName(p.client_id) : '—');
      return '<tr data-mg="' + p.id + '" style="cursor:pointer">' +
        '<td><div class="strong">' + esc(p.title) + '</div><div class="sub">' + esc(cname) +
          ' · ' + esc(r.source) + (r.running ? ' · <span class="mg-run">● v teku</span>' : '') +
          (!r.materialOnQuote ? ' · <span class="muted" title="Naročilo še nima ponudbe z nabavnimi cenami — material ni zajet v izračunu">brez nabavnih cen</span>' : '') +
          // v3.41: ista meja kot pri ponudbi — po opravljenem delu se vidi, ali je bila pod pragom
          (typeof minOrderBelow === 'function' && minOrderBelow(r.revenue)
            ? ' · <span class="mg-low" title="Vrednost naročila je pod pragom donosnosti iz Nastavitev">pod pragom ' + money2(minOrderEur()) + '</span>'
            : '') +
          '</div></td>' +
        '<td class="num">' + money2(r.revenue) + '</td>' +
        '<td class="num">' + (r.materialOnQuote ? money2(r.material) : '<span class="muted">—</span>') + '</td>' +
        '<td class="num">' + ((r.minutes || r.running) ? money2(r.labor) + '<div class="sub">' + hr(r.minutes) + ' h' + (r.running ? ' · teče' : '') + '</div>' : '<span class="muted">—</span>') + '</td>' +
        '<td class="num">' + hoursCell(r) + '</td>' +
        '<td class="num">' + (r.other ? money2(r.other) : '<span class="muted">—</span>') + '</td>' +
        '<td class="num"><b class="' + marginCls(r.marginPct) + '">' + money2(r.margin) + '</b></td>' +
        '<td class="num"><span class="mg-pill ' + marginCls(r.marginPct) + '">' + (r.revenue ? (r.materialOnQuote ? '' : '≈ ') + pct(r.marginPct) : '—') + '</span></td>' +
        '</tr>';
    }).join('');

    view.innerHTML =
      '<div class="page-head"><div><h2>Čas in marža</h2>' +
        '<p>Koliko ur ekipa res porabi in kaj od posla ostane — iz ponudbe, nabavnih cen, ur in drugih stroškov.</p></div>' +
        '<div class="actions"><button class="btn btn-ghost" id="mg-rates-btn">' + icon('users', 16) + ' Urne postavke</button>' +
        '<button class="btn btn-primary" id="mg-cost-btn">' + icon('plus', 16) + ' Drugi strošek</button></div></div>' +

      '<div class="stat-grid">' +
        kpi('Prihodek', money2(rev), shown.length + ' naročil v izboru') +
        kpi('Material (nabavno)', money2(mat), 'iz nabavnih cen postavk') +
        kpi('Delo (' + hr(hours * 60) + ' h)', money2(lab), 'po urnih postavkah ekip') +
        kpi('Marža', '<span class="' + marginCls(marPct) + '">' + money2(mar) + '</span>', pct(marPct) + ' od prihodka', 'mg-kpi-margin') +
        (function () {
          var withPlan = shown.filter(function (r) { return r.estHours != null; });
          if (!withPlan.length) {
            return kpi('Ure (ocena)', '—', 'ocena ni na voljo: nobena ponudba nima montažne postavke');
          }
          var estSum = withPlan.reduce(function (a, r) { return a + num(r.estHours); }, 0);
          var actSum = withPlan.reduce(function (a, r) { return a + num(r.hours); }, 0);
          var planned = withPlan.some(function (r) { return r.estIsPlan; });
          var usedPct = estSum > 0 && actSum > 0 ? (actSum / estSum) * 100 : null;
          var varPct = estSum > 0 && actSum > 0 ? ((actSum - estSum) / estSum) * 100 : null;
          var sub = planned
            ? (varPct == null ? 'še brez zabeleženih ur' : '<span class="' + varCls(varPct) + '">' + varTxt(varPct) + '</span> proti oceni')
            : (usedPct == null ? 'še brez zabeleženih ur'
              : '<span class="' + (usedPct > 100 ? 'mg-low' : usedPct > 85 ? 'mg-mid' : 'mg-good') + '">' + Math.round(usedPct) + ' %</span> porabljenega proračuna');
          return '<div class="stat mg-kpi mg-kpi-plan"><div class="label">' + (planned ? 'Ure (ocena / res)' : 'Ure (proračun / res)') + '</div>' +
            '<div class="value">' + hTxt(estSum) + ' / ' + hTxt(actSum) + '</div>' +
            '<div class="meta">' + sub + ' · ' + withPlan.length + ' ' +
            (withPlan.length === 1 ? 'naročilo' : 'naročil') + ' z montažno postavko · ' +
            (planned ? 'ocena iz montažnih postavk in prodajne cene ure' : 'proračun = ekipne ure, ki jih cena montaže še pokrije pri lastni ceni dela') +
            '</div></div>';
        })() +
      '</div>' +

      '<div class="card"><div class="card-head" style="padding:16px 18px 0">' +
        '<div><h3>Marža po naročilu</h3><p class="sub">Kliknite vrstico za razčlenitev — postavke, ure in stroške.</p></div>' +
        '<div class="mg-filters">' +
          [['vse', 'Vsa'], ['teku', 'V teku'], ['koncano', 'Zaključena']].map(function (o) {
            return '<button class="chip-btn' + (f === o[0] ? ' on' : '') + '" data-mgf="' + o[0] + '">' + o[1] + '</button>';
          }).join('') +
        '</div></div>' +
        '<div class="table-wrap"><table class="tbl mg-table">' +
          '<thead><tr><th>Naročilo</th><th class="num">Prihodek</th><th class="num">Material</th>' +
          '<th class="num">Delo</th><th class="num">Ure</th><th class="num">Drugi</th><th class="num">Marža</th><th class="num">Marža %</th></tr></thead>' +
          '<tbody>' + (body || '<tr><td colspan="8"><div class="empty" style="padding:26px"><p class="sub">Ni naročil s podatki za izračun.</p></div></td></tr>') + '</tbody>' +
        '</table></div>' +
      '</div>' +

      '<div class="card mg-note"><div class="mg-note-in">' + icon('alert', 16) +
        '<div><b>Kako se računa:</b> prihodek = zadnja sprejeta (ali poslana) ponudba naročila, sicer predračun naročila. ' +
        'Material = količina × <b>nabavna cena</b> postavke. Delo = zabeležene ure × vsota urnih postavk članov ekipe. ' +
        'Drugi stroški = prevoz, najem, drobni material. Marža = prihodek − material − delo − drugi. ' +
        '<b>Ure:</b> vrednost montažnih postavk ponudbe (cena − nabavno, če je vpisano) ÷ urna postavka ekipe. ' +
        'Če je v Nastavitvah vpisana prodajna cena ure, so to načrtovane ure; sicer je to <b>proračun ur</b> — koliko ' +
        'ekipnih ur cena montaže pokrije pri lastni ceni dela (dva monterja = dve postavki na uro, enako kot pri Delu). ' +
        'Kjer ponudba montažne postavke nima, piše »ocena ni na voljo« — številke si ne izmišljamo.</div></div></div>';

    view.querySelectorAll('[data-mgf]').forEach(function (b) {
      b.addEventListener('click', function () { S.ui.margins.filter = b.dataset.mgf; renderMargins(); });
    });
    view.querySelectorAll('[data-mg]').forEach(function (tr) {
      tr.addEventListener('click', function () { openMarginDetail(Number(tr.dataset.mg)); });
    });
    var rb = view.querySelector('#mg-rates-btn');
    if (rb) rb.addEventListener('click', openRates);
    var cb = view.querySelector('#mg-cost-btn');
    if (cb) cb.addEventListener('click', function () { openCostForm(null); });
  }

  // ── razčlenitev posla ────────────────────────────────────────────────────
  function openMarginDetail(projectId) {
    var p = (S.data.projects || []).find(function (x) { return Number(x.id) === Number(projectId); });
    if (!p) return;
    var r = marginFor(p);
    var map = ratesMap();

    var items = (r.quote && Array.isArray(r.quote.items) ? r.quote.items : []);
    var itemsHtml = items.length ? items.map(function (i) {
      var line = num(i.qty) * num(i.price);
      var cost = num(i.qty) * num(i.cost);
      return '<tr><td>' + esc(i.desc) + '</td><td class="num">' + num(i.qty) + ' ' + esc(i.unit || '') + '</td>' +
        '<td class="num">' + money2(i.price) + '</td><td class="num">' + money2(line) + '</td>' +
        '<td class="num">' + (num(i.cost) > 0 ? money2(cost) : '<span class="muted">delo</span>') + '</td></tr>';
    }).join('') : '<tr><td colspan="5"><span class="muted">Ponudba še ni vnesena — prihodek je predračun naročila.</span></td></tr>';

    var entries = r.entries.slice().sort(function (a, b) { return String(a.started_at).localeCompare(String(b.started_at)); });
    var timeHtml = entries.length ? entries.map(function (t) {
      var rate = crewRate(t.crew, map);
      return '<tr><td>' + esc(String(t.started_at).slice(0, 16)) + (t.ended_at ? ' – ' + esc(String(t.ended_at).slice(11, 16)) : ' <span class="mg-run">● v teku</span>') + '</td>' +
        '<td>' + esc(t.crew || '—') + '</td><td class="num">' + (t.ended_at ? hr(t.minutes) + ' h' : '—') + '</td>' +
        '<td class="num">' + money2(rate) + '/h</td>' +
        '<td class="num">' + (t.ended_at ? money2((num(t.minutes) / 60) * rate) : '—') + '</td>' +
        '<td class="num"><button class="ico-btn" data-mg-del-time="' + t.id + '" title="Izbriši vnos">' + icon('trash', 14) + '</button></td></tr>';
    }).join('') : '<tr><td colspan="6"><span class="muted">Čas še ni zabeležen — v Planerju ali v seznamu terminov kliknite ⏱.</span></td></tr>';

    var costs = r.costs;
    var costsHtml = costs.length ? costs.map(function (c) {
      var doc = c.photo
        ? '<button class="ico-btn" data-mg-photo="' + c.id + '" title="Fotografija računa">' + icon('file', 14) + '</button>'
        : (c.source === 'racun' ? '<span class="sub">račun</span>' : '');
      return '<tr><td>' + esc(WORK_KINDS[c.kind] || 'Drugo') + (c.supplier ? '<div class="sub">' + esc(c.supplier) + '</div>' : '') + '</td>' +
        '<td>' + esc(c.label || '') + '</td>' +
        '<td class="num">' + fmtDate(c.date) + '</td><td class="num">' + money2(c.amount) + '</td>' +
        '<td class="num">' + doc + ' <button class="ico-btn" data-mg-del-cost="' + c.id + '" title="Izbriši strošek">' + icon('trash', 14) + '</button></td></tr>';
    }).join('') : '<tr><td colspan="5"><span class="muted">Drugih stroškov ni.</span></td></tr>';

    var m = openModal({
      title: 'Marža · ' + p.title,
      subtitle: (typeof clientName === 'function' ? clientName(p.client_id) : '') + ' · ' + r.source,
      size: 'wide',
      body:
        '<div class="mg-sum">' +
          '<div><span>Prihodek</span><b>' + money2(r.revenue) + '</b></div>' +
          '<div><span>− Material</span><b>' + money2(r.material) + '</b></div>' +
          '<div><span>− Delo (' + hr(r.minutes) + ' h)</span><b>' + money2(r.labor) + '</b></div>' +
          '<div><span>− Drugi stroški</span><b>' + money2(r.other) + '</b></div>' +
          '<div class="mg-sum-total"><span>Marža</span><b class="' + marginCls(r.marginPct) + '">' + money2(r.margin) +
            ' <small>' + (r.revenue ? pct(r.marginPct) : '') + '</small></b></div>' +
        '</div>' +
        (function () {
          if (r.estHours == null) {
            return '<div class="mg-plan mg-plan-no"><b>Ure (ocena):</b> ocena ni na voljo — ponudba tega posla nima montažne postavke. ' +
              'Ko bo montaža vpisana v ponudbo, se tu pokaže, koliko ur cena dela še pokrije.</div>';
          }
          var head = r.estIsPlan ? 'Ocenjeno' : 'Proračun ur';
          var third = r.estIsPlan
            ? ['Razlika', r.hoursVariancePct == null ? '—' : varTxt(r.hoursVariancePct), varCls(r.hoursVariancePct)]
            : ['Porabljeno', r.hoursUsedPct == null ? '—' : Math.round(r.hoursUsedPct) + ' %',
              r.hoursUsedPct == null ? 'muted' : r.hoursUsedPct > 100 ? 'mg-low' : r.hoursUsedPct > 85 ? 'mg-mid' : 'mg-good'];
          return '<div class="mg-plan">' +
            '<div><span class="sub">' + head + '</span><b>' + hTxt(r.estHours) + '</b></div>' +
            '<div><span class="sub">Dejansko</span><b>' + hTxt(r.hours) + '</b></div>' +
            '<div><span class="sub">' + third[0] + '</span><b class="' + third[2] + '">' + third[1] + '</b></div>' +
            '<div class="mg-plan-why"><span class="sub" style="display:block">Od koder ' + (r.estIsPlan ? 'ocena' : 'proračun') + '</span>' +
              money2(r.estLaborValue) + ' montaže ÷ ' + money2(r.estRate) + '/h (' + esc(r.estRateSource) + ')' +
              (r.hoursReason ? '<div class="sub">Razlog pri urah: ' + esc(r.hoursReason) + '</div>' : '') +
              (r.estIsPlan ? '' : '<div class="sub">Proračun ur = koliko ur cena montaže pokrije pri lastni ceni dela; če ga prekoračite, marža dela pade pod nič.</div>') +
            '</div></div>';
        })() +
        '<h4 class="mg-h">Postavke ponudbe in nabavna cena</h4>' +
        '<div class="table-wrap"><table class="tbl mg-mini"><thead><tr><th>Postavka</th><th class="num">Kol.</th>' +
          '<th class="num">Cena</th><th class="num">Skupaj</th><th class="num">Nabavno</th></tr></thead><tbody>' + itemsHtml + '</tbody></table></div>' +
        '<h4 class="mg-h">Zabeležen čas</h4>' +
        '<div class="table-wrap"><table class="tbl mg-mini"><thead><tr><th>Kdaj</th><th>Ekipa</th><th class="num">Trajanje</th>' +
          '<th class="num">Postavka</th><th class="num">Strošek dela</th><th></th></tr></thead><tbody>' + timeHtml + '</tbody></table></div>' +
        '<h4 class="mg-h">Drugi stroški</h4>' +
        '<div class="table-wrap"><table class="tbl mg-mini"><thead><tr><th>Vrsta</th><th>Opis</th><th class="num">Datum</th>' +
          '<th class="num">Znesek</th><th></th></tr></thead><tbody>' + costsHtml + '</tbody></table></div>',
      footer: '<button class="btn btn-ghost" data-close>Zapri</button>' +
        '<button class="btn btn-ghost" id="mg-scan-cost">' + icon('camera', 15) + ' Skeniraj račun</button>' +
        '<button class="btn btn-ghost" id="mg-add-cost">' + icon('plus', 15) + ' Dodaj strošek</button>' +
        '<button class="btn btn-primary" id="mg-add-time">' + icon('clock', 15) + ' Vnesi ure ročno</button>',
    });

    m.querySelector('#mg-add-cost').addEventListener('click', function () { openCostForm(p.id); });
    m.querySelector('#mg-scan-cost').addEventListener('click', function () { openReceiptScan(p.id); });
    m.querySelectorAll('[data-mg-photo]').forEach(function (b) {
      b.addEventListener('click', function () {
        var c = costs.filter(function (x) { return Number(x.id) === Number(b.dataset.mgPhoto); })[0];
        if (!c || !c.photo) return;
        openModal({
          title: 'Račun · ' + (c.supplier || c.label || ''),
          subtitle: fmtDate(c.date) + ' · ' + money2(c.amount),
          size: 'wide',
          body: '<img src="' + c.photo + '" alt="Fotografija računa" style="width:100%;border-radius:10px;border:1px solid var(--line)" />' +
            '<p class="hint">Fotografija je dokazilo ob vnosu stroška. Podatke v marži je vnesel človek — fotografije aplikacija ne bere samodejno.</p>',
          footer: '<button class="btn btn-ghost" data-close>Zapri</button>',
        });
      });
    });
    m.querySelector('#mg-add-time').addEventListener('click', function () { openManualTime(p.id); });
    m.querySelectorAll('[data-mg-del-time]').forEach(function (b) {
      b.addEventListener('click', function () {
        confirmDialog({
          title: 'Izbriši vnos časa?', text: 'Ure ne bodo več štele v maržo tega posla.', confirmLabel: 'Izbriši',
          onConfirm: async function () {
            await api('/time_entries/' + b.dataset.mgDelTime, { method: 'DELETE' });
            S.data.time_entries = (S.data.time_entries || []).filter(function (t) { return Number(t.id) !== Number(b.dataset.mgDelTime); });
            toast('Vnos časa je izbrisan.');
            closeModal(); renderMargins();
          },
        });
      });
    });
    m.querySelectorAll('[data-mg-del-cost]').forEach(function (b) {
      b.addEventListener('click', function () {
        confirmDialog({
          title: 'Izbriši strošek?', text: 'Strošek bo odstranjen iz marže.', confirmLabel: 'Izbriši',
          onConfirm: async function () {
            await api('/project_costs/' + b.dataset.mgDelCost, { method: 'DELETE' });
            S.data.project_costs = (S.data.project_costs || []).filter(function (c) { return Number(c.id) !== Number(b.dataset.mgDelCost); });
            toast('Strošek je izbrisan.');
            closeModal(); renderMargins();
          },
        });
      });
    });
  }

  // ── drugi strošek ────────────────────────────────────────────────────────
  function openCostForm(projectId) {
    var eligible = allRows().map(function (r) { return r.project; });
    var projects = (eligible.length ? eligible : (S.data.projects || [])).slice().sort(function (a, b) { return a.title.localeCompare(b.title); });
    var opts = projects.map(function (p) {
      return '<option value="' + p.id + '"' + (Number(projectId) === Number(p.id) ? ' selected' : '') + '>' + esc(p.title) + '</option>';
    }).join('');
    var m = openModal({
      title: 'Drugi strošek naročila',
      subtitle: 'Prevoz, najem odra, drobni material — vse, kar ni v ponudbi in ni ure ekipe.',
      body: '<div class="form-grid">' +
        '<div class="field span-full"><label>Naročilo</label><select class="input" id="mc-proj">' + opts + '</select></div>' +
        '<div class="field"><label>Vrsta</label><select class="input" id="mc-kind">' +
          Object.keys(WORK_KINDS).map(function (k) { return '<option value="' + k + '">' + WORK_KINDS[k] + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="field"><label>Znesek (€)</label><input class="input" id="mc-amount" type="number" step="0.01" value="0" /></div>' +
        '<div class="field span-full"><label>Opis</label><input class="input" id="mc-label" placeholder="npr. Prevoz materiala Kamnik – 2 vožnji" /></div>' +
        '<div class="field span-full"><label>Datum</label><input class="input" id="mc-date" type="date" value="' + new Date().toISOString().slice(0, 10) + '" /></div>' +
        '</div>',
      footer: '<button class="btn btn-ghost" data-close>Prekliči</button><button class="btn btn-primary" id="mc-save">Shrani strošek</button>',
    });
    m.querySelector('#mc-save').addEventListener('click', async function () {
      var body = {
        project_id: Number(m.querySelector('#mc-proj').value),
        kind: m.querySelector('#mc-kind').value,
        label: m.querySelector('#mc-label').value.trim() || WORK_KINDS[m.querySelector('#mc-kind').value],
        amount: num(m.querySelector('#mc-amount').value),
        date: m.querySelector('#mc-date').value,
      };
      if (!body.amount) return toast('Vnesite znesek.', 'err');
      try {
        var row = await api('/project_costs', { method: 'POST', body: body });
        S.data.project_costs = [row].concat(S.data.project_costs || []);
        closeModal(); toast('Strošek je dodan v maržo.'); renderMargins();
      } catch (e) { toast(e.message, 'err'); }
    });
  }

  // ── v3.38: fotografija računa kot strošek naročila ───────────────────────
  // Sliko pomanjšamo v brskalniku (do 1000 px, JPEG), da ostane v bazi majhna.
  function shrinkImage(file, maxPx, quality) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('Slike ni mogoče prebrati.')); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('Datoteka ni veljavna slika.')); };
        img.onload = function () {
          var ratio = Math.min(1, maxPx / Math.max(img.width, img.height));
          var w = Math.round(img.width * ratio);
          var h = Math.round(img.height * ratio);
          var cv = document.createElement('canvas');
          cv.width = w; cv.height = h;
          cv.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(cv.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function openReceiptScan(projectId) {
    var projects = (S.data.projects || []).slice().sort(function (a, b) { return a.title.localeCompare(b.title); });
    var opts = projects.map(function (p) {
      return '<option value="' + p.id + '"' + (Number(projectId) === Number(p.id) ? ' selected' : '') + '>' + esc(p.title) + '</option>';
    }).join('');
    var photo = '';
    var m = openModal({
      title: 'Skeniraj račun dobavitelja',
      subtitle: 'Fotografirajte račun in prepišite znesek — fotografija ostane priložena strošku.',
      size: 'wide',
      body: '<div class="form-grid">' +
        '<div class="field full"><label>Fotografija računa</label>' +
          '<input class="input" id="rc-file" type="file" accept="image/*" capture="environment" />' +
          '<div id="rc-prev" class="hint">Slika še ni izbrana. Uporabite kamero telefona ali izberite datoteko.</div>' +
          '<img id="rc-img" alt="" style="display:none;width:100%;max-height:280px;object-fit:contain;border:1px solid var(--line);border-radius:10px;margin-top:8px" />' +
        '</div>' +
        '<div class="field"><label>Naročilo</label><select class="input" id="rc-proj">' + opts + '</select></div>' +
        '<div class="field"><label>Vrsta stroška</label><select class="input" id="rc-kind">' +
          Object.keys(WORK_KINDS).map(function (k) { return '<option value="' + k + '">' + WORK_KINDS[k] + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="field"><label>Znesek z DDV (€)</label><input class="input" id="rc-amount" type="number" step="0.01" placeholder="0,00" /></div>' +
        '<div class="field"><label>Datum računa</label><input class="input" id="rc-date" type="date" value="' + new Date().toISOString().slice(0, 10) + '" /></div>' +
        '<div class="field"><label>Dobavitelj</label><input class="input" id="rc-supplier" placeholder="npr. AluTrade SI d.o.o." /></div>' +
        '<div class="field full"><label>Opis</label><input class="input" id="rc-label" placeholder="npr. Vijaki in distančniki, račun 2026-118" /></div>' +
        '</div><p class="hint">Aplikacija fotografije ne bere samodejno (brez OCR) — znesek in opis prepišite iz računa. Slika se shrani kot dokazilo.</p>',
      footer: '<button class="btn btn-ghost" data-close>Prekliči</button>' +
        '<button class="btn btn-primary" id="rc-save">Shrani strošek z računom</button>',
    });
    m.querySelector('#rc-file').addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      try {
        photo = await shrinkImage(f, 1000, 0.72);
        var img = m.querySelector('#rc-img');
        img.src = photo;
        img.style.display = 'block';
        m.querySelector('#rc-prev').textContent = 'Slika pripravljena (' + Math.round(photo.length / 1024) + ' kB).';
      } catch (err) {
        photo = '';
        m.querySelector('#rc-prev').textContent = err.message;
      }
    });
    m.querySelector('#rc-save').addEventListener('click', async function () {
      var btn = m.querySelector('#rc-save');
      var amount = num(m.querySelector('#rc-amount').value);
      if (!amount) return toast('Vnesite znesek z računa.', 'err');
      btn.disabled = true;
      try {
        var row = await api('/project_costs', {
          method: 'POST',
          body: {
            project_id: Number(m.querySelector('#rc-proj').value),
            kind: m.querySelector('#rc-kind').value,
            label: m.querySelector('#rc-label').value.trim() || (WORK_KINDS[m.querySelector('#rc-kind').value] + ' po računu'),
            supplier: m.querySelector('#rc-supplier').value.trim(),
            amount: amount,
            date: m.querySelector('#rc-date').value,
            photo: photo,
            source: 'racun',
          },
        });
        S.data.project_costs = [row].concat(S.data.project_costs || []);
        closeModal();
        toast('Strošek z računom je dodan v maržo.', 'ok');
        renderMargins();
      } catch (e) {
        btn.disabled = false;
        toast(e.message || 'Stroška ni bilo mogoče shraniti.', 'err');
      }
    });
  }

  // ── ročni vnos ur ────────────────────────────────────────────────────────
  function openManualTime(projectId) {
    var p = (S.data.projects || []).find(function (x) { return Number(x.id) === Number(projectId); }) || {};
    var m = openModal({
      title: 'Vnesi ure ročno',
      subtitle: p.title || '',
      body: '<div class="form-grid">' +
        '<div class="field"><label>Datum</label><input class="input" id="mt-date" type="date" value="' + new Date().toISOString().slice(0, 10) + '" /></div>' +
        '<div class="field"><label>Ekipa</label><input class="input" id="mt-crew" value="' + esc(p.crew || 'Igor Lozar') + '" placeholder="Ime, Ime" /></div>' +
        '<div class="field"><label>Od</label><input class="input" id="mt-from" type="time" value="07:00" /></div>' +
        '<div class="field"><label>Do</label><input class="input" id="mt-to" type="time" value="15:00" /></div>' +
        '<div class="field span-full"><label>Opomba</label><input class="input" id="mt-note" placeholder="npr. montaža desk, drugi dan" /></div>' +
        '</div><p class="hint">Ure veljajo za ekipo kot celoto — dva monterja pomenita dve urni postavki na uro.</p>',
      footer: '<button class="btn btn-ghost" data-close>Prekliči</button><button class="btn btn-primary" id="mt-save">Shrani ure</button>',
    });
    m.querySelector('#mt-save').addEventListener('click', async function () {
      var date = m.querySelector('#mt-date').value;
      var from = m.querySelector('#mt-from').value || '07:00';
      var to = m.querySelector('#mt-to').value || '15:00';
      var minutes = Math.round((new Date('2000-01-01T' + to) - new Date('2000-01-01T' + from)) / 60000);
      if (!(minutes > 0)) return toast('Konec mora biti za začetkom.', 'err');
      try {
        var row = await api('/time_entries', {
          method: 'POST',
          body: {
            project_id: Number(projectId), schedule_id: null, crew: m.querySelector('#mt-crew').value.trim(),
            started_at: date + ' ' + from, ended_at: date + ' ' + to, minutes: minutes,
            note: m.querySelector('#mt-note').value.trim(),
          },
        });
        S.data.time_entries = [row].concat(S.data.time_entries || []);
        closeModal(); toast('Ure so dodane (' + hr(minutes) + ' h).'); renderMargins();
      } catch (e) { toast(e.message, 'err'); }
    });
  }

  // ── urne postavke ────────────────────────────────────────────────────────
  function openRates() {
    var rows = (S.data.crew_rates || []).slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
    var m = openModal({
      title: 'Urne postavke ekip',
      subtitle: 'Lastna cena dela po osebi — iz nje se računa strošek zabeleženih ur.',
      body: rows.length ? '<div class="table-wrap"><table class="tbl mg-mini"><thead><tr><th>Član ekipe</th>' +
        '<th class="num">Urna postavka (€/h)</th></tr></thead><tbody>' + rows.map(function (r) {
          return '<tr><td>' + esc(r.name) + '</td><td class="num" style="width:170px">' +
            '<input class="input mg-rate" data-rate-id="' + r.id + '" type="number" step="0.5" value="' + num(r.rate) + '" style="text-align:right" /></td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="sub">Ekipe še niso vnesene — dodajte jih v terminu.</p>',
      footer: '<button class="btn btn-ghost" data-close>Prekliči</button><button class="btn btn-primary" id="mr-save">Shrani postavke</button>',
    });
    m.querySelector('#mr-save').addEventListener('click', async function () {
      var inputs = Array.from(m.querySelectorAll('[data-rate-id]'));
      try {
        for (var i = 0; i < inputs.length; i++) {
          var id = inputs[i].dataset.rateId;
          var val = num(inputs[i].value);
          var cur = (S.data.crew_rates || []).find(function (x) { return Number(x.id) === Number(id); });
          if (cur && num(cur.rate) !== val) {
            var row = await api('/crew_rates/' + id, { method: 'PUT', body: { rate: val } });
            Object.assign(cur, row);
          }
        }
        closeModal(); toast('Urne postavke so shranjene.'); renderMargins();
      } catch (e) { toast(e.message, 'err'); }
    });
  }

  // ── merjenje časa (uporablja planer in seznam terminov) ──────────────────
  function openEntry(scheduleId) {
    return (S.data.time_entries || []).find(function (t) {
      return Number(t.schedule_id) === Number(scheduleId) && !t.ended_at;
    });
  }

  function timeInfo(ev) {
    var entries = (S.data.time_entries || []).filter(function (t) { return Number(t.schedule_id) === Number(ev.id); });
    var minutes = entries.reduce(function (s, t) { return s + num(t.minutes); }, 0);
    var running = entries.some(function (t) { return !t.ended_at; });
    return { minutes: minutes, running: running, open: entries.find(function (t) { return !t.ended_at; }) };
  }

  async function toggleTime(ev, onDone) {
    var st = timeInfo(ev);
    try {
      if (st.running) {
        var res = await api('/schedule/' + ev.id + '/stop', { method: 'POST' });
        var row = (S.data.time_entries || []).find(function (t) { return Number(t.id) === Number(res.id); });
        if (row) Object.assign(row, res);
        else S.data.time_entries = [res].concat(S.data.time_entries || []);
        ev.status = 'planirano';
        toast('Čas ustavljen · ' + hr(res.minutes) + ' h v tem kosu.');
      } else {
        var res2 = await api('/schedule/' + ev.id + '/start', { method: 'POST' });
        var found = (S.data.time_entries || []).find(function (t) { return Number(t.id) === Number(res2.id); });
        if (found) Object.assign(found, res2);
        else S.data.time_entries = [res2].concat(S.data.time_entries || []);
        if (ev.status === 'planirano') ev.status = 'v_teku';
        toast('Štoparica teče — ekipa ' + (ev.crew || 'Roksal') + '.');
      }
      if (typeof onDone === 'function') onDone();
    } catch (e) { toast(e.message, 'err'); }
  }

  // ══ javni vmesnik ════════════════════════════════════════════════════════
  window.renderMargins = renderMargins;
  window.openMarginDetail = openMarginDetail;
  window.marginTimeInfo = timeInfo;
  window.marginToggleTime = toggleTime;
  window.marginFor = marginFor;
})();
