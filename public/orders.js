/* orders.js — naročilnice dobaviteljem iz razrezne liste (v2.7)
   Potek po zgledu ERP praks: potreba (razrezna lista) → neto izračun
   (potreba − zaloga − odprta naročila) → naročilnica po dobavitelju →
   pošiljanje → prevzem (delni ali celoten, poveča zalogo) → zaključeno.
   Brez zunanjih knjižnic; uporablja pomožne funkcije iz app.js.              */
(function () {
  'use strict';

  var PO_STATUS = {
    osnutek: { label: 'Osnutek', cls: 'b-gray' },
    poslano: { label: 'Označeno kot poslano', cls: 'b-blue' },
    delno_prejeto: { label: 'Delno prejeto', cls: 'b-amber' },
    prejeto: { label: 'Prejeto', cls: 'b-green' },
    zakljuceno: { label: 'Zaključeno', cls: 'b-gray' },
    preklicano: { label: 'Preklicano', cls: 'b-red' },
  };
  var OPEN = ['osnutek', 'poslano', 'delno_prejeto'];
  // koda iz razrezne liste → SKU v skladišču (pack = kosov v enem paketu)
  var SKU_MAP = {
    // pack = kosov v paketu; uporablja se le, kadar je material v registru voden
    // po paketih (enota »paket«). Sicer število kosov zaokroži pakiranje iz
    // WS_PACK v Delavnici — oba dokumenta tako pokažeta iste številke.
    V50: { sku: 'V50-100', pack: 100 },
    SP: { sku: 'SP-KOS' }, PK: { sku: 'PK-KOS' }, DS: { sku: 'DS-KOS' },
    // v3.71: kniping vijak 3,9×32 in vijak 4,2×25 — doslej brez materiala
    // (padla sta na V39-BAR / V42-BAR: brez dobavitelja, zaloge in cene)
    V39: { sku: 'V39-KOS' }, V42: { sku: 'V42-KOS' },
    // v3.71: svedri so potrošni material (1 sveder ≈ 70 vrtin) in jih Delavnica
    // že piše v naročilo — naročilnica jih mora znati naročiti
    SV32: { sku: 'SV32-KOS' }, SV42: { sku: 'SV42-KOS' },
    T67: { sku: 'T67-KOS' }, LK: { sku: 'LK-KOS' }, KL: { sku: 'KL-KOS' },
    // v3.70: obešala za napušč — kupljen kos, ne palica; pakiranje 50 kosov je
    // PREDPOSTAVKA (†), enako kot pri drugih pakiranjih, in jo potrdi dobavitelj
    // enota materiala je paket (50 kosov), zato sta zaloga in naročanje v istih enotah
    OB: { sku: 'OB-PAK', pack: 50 },
  };

  function num(v) { return Number(v) || 0; }
  function fmtQty(v) { var n = num(v); return (Math.round(n * 100) / 100).toString().replace('.', ','); }

  function unitLabel(unit, n) {
    if (unit === 'palica') return num(n) === 1 ? 'palica' : num(n) === 2 ? 'palici' : num(n) < 5 ? 'palice' : 'palic';
    if (unit === 'paket') return num(n) === 1 ? 'paket' : num(n) === 2 ? 'paketa' : num(n) < 5 ? 'paketa' : 'paketov';
    if (unit === 'kos') return num(n) === 1 ? 'kos' : num(n) === 2 ? 'kosa' : num(n) < 5 ? 'kosi' : 'kosov';
    return unit;
  }
  function itemsLabel(n) { return n === 1 ? '1 postavka' : n === 2 ? '2 postavki' : n < 5 ? n + ' postavke' : n + ' postavk'; }

  function poBadge(status) {
    var s = PO_STATUS[status] || { label: status, cls: 'b-gray' };
    return '<span class="badge ' + s.cls + '">' + esc(s.label) + '</span>';
  }

  function openQtyOf(po) {
    return (po.items || []).reduce(function (s, i) { return s + Math.max(0, num(i.qty) - num(i.received_qty)); }, 0);
  }

  // ── količine, ki so že naročene in še niso prejete ────────────────────────
  function onOrderQty(materialId) {
    return (S.data.purchase_orders || []).filter(function (po) { return OPEN.indexOf(po.status) >= 0; })
      .reduce(function (sum, po) {
        return sum + (po.items || []).filter(function (i) { return Number(i.material_id) === Number(materialId); })
          .reduce(function (s, i) { return s + Math.max(0, num(i.qty) - num(i.received_qty)); }, 0);
      }, 0);
  }

  function supplierOf(mat) {
    return (S.data.suppliers || []).find(function (s) { return Number(s.id) === Number(mat && mat.supplier_id); }) || null;
  }

  // ── potreba iz razrezne liste ─────────────────────────────────────────────
  // En vir pakiranj: WS_PACK iz Delavnice. Material v enoti »paket« se naroča v
  // paketih, material po kosih pa v kosih, zaokroženih na pakiranje — zato se
  // količine v naročilnici ujemajo s tistimi na papirju za monterja.
  function needFromDrawing(d) {
    if (typeof wsCompute !== 'function') return [];
    var m;
    try { m = wsCompute(d); } catch (e) { return []; }
    return Object.keys(m.bars).map(function (key) {
      var b = m.bars[key];
      var prof = b.profile || {};
      var map = SKU_MAP[prof.code];
      var sku = map ? map.sku : (prof.code ? prof.code + '-BAR' : '');
      var mat = (S.data.materials || []).find(function (x) { return String(x.sku) === sku; }) ||
        (S.data.materials || []).find(function (x) { return String(x.name).toLowerCase().indexOf(String(prof.name || '').toLowerCase().slice(0, 14)) === 0; }) || null;
      var pieces = b.minor ? num(b.totalPieces) : num(b.barsCount);
      var byPackage = !!(mat && String(mat.unit) === 'paket');
      var pack = byPackage ? (map && map.pack ? map.pack : 1) : 1;
      var stock = mat ? num(mat.stock) : 0;
      var onOrder = mat ? onOrderQty(mat.id) : 0;
      var need, order, packText = '';
      if (byPackage) {
        // paketi: potreba in naročilo sta v paketih, kos je le pojasnilo
        need = Math.ceil(pieces / pack);
        order = Math.max(0, need - stock - onOrder);
        if (order) packText = order + ' × ' + pack + ' (' + order * pack + ' kos)';
      } else {
        // kosi: potreba je v kosih, naročilo zaokroži pakiranje iz Delavnice
        need = pieces;
        var missing = Math.max(0, need - stock - onOrder);
        var rounded = (typeof wsPacks === 'function') ? wsPacks(missing, key) : { order: missing, text: '' };
        order = rounded.order;
        packText = order ? rounded.text : '';
      }
      return {
        key: key, code: prof.code || key, name: prof.name || key,
        need: need, unit: byPackage ? 'paket' : (b.minor ? 'kos' : 'palica'),
        material: mat, pack: byPackage ? pack : 0, packText: packText,
        stock: stock, onOrder: onOrder,
        toOrder: order,
        price: mat ? num(mat.cost || mat.price) : 0,
        supplier: mat ? supplierOf(mat) : null,
        bars: b.barsCount || 0, pieces: pieces, waste: Math.round(b.wastePct || 0),
      };
    }).concat(drillLines(m)).filter(function (x) { return x.need > 0; });
  }

  // Svedri (v3.17): Delavnica jih šteje po vrtinah in jih že piše v naročilo
  // materiala — tu dobijo svoj material, dobavitelja in ceno, da se dokumenta ujemata.
  function drillLines(m) {
    return (m.drills || []).map(function (d) {
      var def = (typeof WS_P !== 'undefined' && WS_P[d.key]) ? WS_P[d.key] : {};
      var code = def.code || String(d.key || '').toUpperCase();
      var map = SKU_MAP[code];
      var sku = map ? map.sku : code + '-KOS';
      var mat = (S.data.materials || []).find(function (x) { return String(x.sku) === sku; }) || null;
      var pieces = num(d.qty);
      var stock = mat ? num(mat.stock) : 0;
      var onOrder = mat ? onOrderQty(mat.id) : 0;
      var missing = Math.max(0, pieces - stock - onOrder);
      return {
        key: d.key, code: code, name: def.name || d.name || code,
        need: pieces, unit: 'kos', material: mat, pack: 0, packText: missing ? missing + ' kos' : '',
        stock: stock, onOrder: onOrder, toOrder: missing,
        price: mat ? num(mat.cost || mat.price) : 0,
        supplier: mat ? supplierOf(mat) : null,
        bars: 0, pieces: pieces, waste: 0, drill: true,
      };
    });
  }

  // Skupina je lahko delno uspešna. Ključe in posamezne rezultate shranimo
  // pred/po vsakem klicu; po nejasnem odzivu ponovimo točno isti zahtevek.
  function purchaseBatchKey() { return 'roksal.pendingPurchaseBatch.' + (S.localMode ? 'demo.' : 'live.') + String((S.user || {}).id || ''); }
  function readPurchaseBatch() {
    var raw = store.get(purchaseBatchKey());
    if (!raw) return null;
    try { var value = JSON.parse(raw); return value && Array.isArray(value.requests) && Array.isArray(value.completed) ? value : { corrupted: true }; }
    catch (_) { return { corrupted: true }; }
  }
  function savePurchaseBatch(batch) {
    var key = purchaseBatchKey(), text = JSON.stringify(batch);
    localStorage.setItem(key, text);
    if (localStorage.getItem(key) !== text) throw new Error('Shranjevanje v brskalnik ni uspelo.');
  }
  function batchRandomKey() {
    if (!window.crypto || !window.crypto.getRandomValues) throw new Error('Za varen ključ je potrebna povezava HTTPS.');
    var bytes = new Uint8Array(16); window.crypto.getRandomValues(bytes);
    return Array.from(bytes, function (x) { return x.toString(16).padStart(2, '0'); }).join('');
  }
  function showPurchaseBatch(batch, reason, canDiscard) {
    if (!batch || batch.corrupted) return toast('Shranjeni podatki o pripravi so poškodovani. Pred nadaljevanjem preverite naročilnice s skrbnikom.', 'err');
    var names = batch.completed.map(function (p) { return esc(p.number || p.id); }).join(', ');
    var m = openModal({
      title: 'Priprava naročilnic',
      subtitle: 'Ponovni poskus uporablja enake podatke in ključe; že ustvarjenih naročilnic ne podvaja.',
      body: '<p>Potrjeno: <b>' + batch.completed.length + ' od ' + batch.requests.length + '</b>' + (names ? ' · ' + names : '') + '.</p>' +
        '<p class="hint">' + (reason ? esc(reason) : 'Ob prekinitvi se lahko vrnete in nadaljujete v istem brskalniku.') + '</p>',
      footer: '<button class="btn btn-ghost" data-close>Zapri</button>' +
        (canDiscard ? '<button class="btn btn-ghost danger" id="po-batch-discard">Opusti preostale</button>' : '') +
        '<button class="btn btn-primary" id="po-batch-run">Nadaljuj pripravo</button>',
    });
    var discard = m.querySelector('#po-batch-discard');
    if (discard) discard.addEventListener('click', function () {
      if (!confirm('Opustim preostale zahteve? Že ustvarjene naročilnice ostanejo v seznamu.')) return;
      localStorage.removeItem(purchaseBatchKey()); closeModal(); location.hash = '#/orders'; renderOrders();
    });
    var btn = m.querySelector('#po-batch-run');
    btn.addEventListener('click', async function () {
      if (btn.disabled) return;
      btn.disabled = true; btn.textContent = 'Preverjam in ustvarjam …';
      try {
        while (batch.completed.length < batch.requests.length) {
          savePurchaseBatch(batch);
          var po = await api('/purchase_orders', { method: 'POST', body: batch.requests[batch.completed.length] });
          batch.completed.push({ id: po.id, number: po.number });
          savePurchaseBatch(batch);
        }
        localStorage.removeItem(purchaseBatchKey());
        closeModal();
        toast(batch.completed.length === 1 ? 'Naročilnica ' + batch.completed[0].number + ' je pripravljena.' : batch.completed.length + ' naročilnic je pripravljenih.');
        location.hash = '#/orders'; renderOrders();
        if (batch.completed.length === 1) setTimeout(function () { openOrder(batch.completed[0].id); }, 300);
      } catch (e) {
        var definite = [400, 403, 404, 409].indexOf(e.status) >= 0;
        closeModal();
        var busy = e.status === 503 && e.code === 'PURCHASE_CREATE_BUSY';
        var message = busy ? 'Trenutni poskus ni prišel na vrsto, ker je sistem zaseden. Počakajte nekaj sekund in nadaljujte z istimi podatki; če je prejšnji poskus uspel, ga bomo preverili.' : definite ? 'Zahteva je bila zavrnjena: ' + e.message + ' Že potrjene naročilnice ostanejo shranjene.' : 'Izid ni potrjen. Ne ustvarjajte novih naročilnic; nadaljujte z istimi podatki.';
        showPurchaseBatch(batch, message, definite);
      }
    });
  }
  function startPurchaseBatch(bodies) {
    var pending = readPurchaseBatch();
    if (pending) { showPurchaseBatch(pending, 'Prejšnjo pripravo je treba najprej preveriti.', false); return; }
    if (!Array.isArray(bodies) || !bodies.length) return toast('Ni postavk za naročanje.', 'err');
    try {
      var batch = { requests: bodies.map(function (body) { return Object.assign({}, body, { request_key: batchRandomKey() }); }), completed: [] };
      savePurchaseBatch(batch); showPurchaseBatch(batch, '', false);
    } catch (e) { toast('Naročilnice niso poslane: ' + e.message, 'err'); }
  }

  // ── stran ────────────────────────────────────────────────────────────────
  async function renderOrders() {
    var view = document.getElementById('view');
    view.innerHTML = '<div class="card" style="padding:22px"><p class="sub">Nalagam naročilnice …</p></div>';
    await loadResource('purchase_orders', true);
    try { await loadResource('suppliers', true); } catch (e) { S.data.suppliers = []; }
    await loadResource('materials', true);
    await loadResource('projects');
    if (!S.ui.orders) S.ui.orders = { filter: 'odprte' };

    var all = S.data.purchase_orders || [];
    var f = S.ui.orders.filter;
    var today = new Date().toISOString().slice(0, 10);
    var rows = all.filter(function (po) {
      if (f === 'odprte') return OPEN.indexOf(po.status) >= 0;
      if (f === 'zaprte') return ['prejeto', 'zakljuceno', 'preklicano'].indexOf(po.status) >= 0;
      return true;
    });

    var openList = all.filter(function (po) { return OPEN.indexOf(po.status) >= 0; });
    var openValue = openList.reduce(function (s, po) {
      return s + (po.items || []).reduce(function (s2, i) { return s2 + Math.max(0, num(i.qty) - num(i.received_qty)) * num(i.price); }, 0);
    }, 0);
    var late = openList.filter(function (po) { return po.late; }).length;
    var month = today.slice(0, 7);
    var receivedMonth = all.filter(function (po) { return String(po.received_at || '').slice(0, 7) === month; })
      .reduce(function (s, po) { return s + (po.items || []).reduce(function (s2, i) { return s2 + num(i.received_qty) * num(i.price); }, 0); }, 0);

    var kpi = function (label, value, sub, tone) {
      return '<div class="stat ' + (tone || '') + '"><div class="label">' + esc(label) + '</div>' +
        '<div class="value">' + value + '</div><div class="meta">' + (sub || '') + '</div></div>';
    };

    var body = rows.map(function (po) {
      var open = openQtyOf(po);
      return '<tr data-po="' + po.id + '" style="cursor:pointer">' +
        '<td><div class="strong">' + esc(po.number || '(brez številke)') + '</div>' +
          '<div class="sub">' + (po.late ? '<span style="color:#b91c1c;font-weight:650">zamuja</span> · ' : '') +
          itemsLabel((po.items || []).length) + '</div></td>' +
        '<td><div class="strong">' + esc(po.supplier_name || '—') + '</div>' +
          '<div class="sub">' + esc(po.project_title || 'brez naročila') +
          (po.drawing_title && po.drawing_title !== po.project_title ? ' · ' + esc(po.drawing_title) : '') + '</div></td>' +
        '<td class="num">' + money2(po.total) + '</td>' +
        '<td class="num">' + (open ? fmtQty(open) + ' odprto' : '<span class="muted">—</span>') + '</td>' +
        '<td class="num">' + (po.expected_date ? fmtDate(po.expected_date) : '<span class="muted">—</span>') + '</td>' +
        '<td>' + poBadge(po.status) + '</td></tr>';
    }).join('');

    view.innerHTML =
      '<div class="page-head"><div><h2>Naročilnice</h2>' +
        '<p>Potreba iz razrezne liste, zmanjšana za zalogo in odprta naročila — naročilnica po dobavitelju, prevzem pa poveča zalogo.</p></div>' +
        '<div class="actions"><button class="btn btn-ghost" id="po-suppliers">' + icon('users', 16) + ' Dobavitelji</button>' +
        '<button class="btn btn-primary" id="po-new">' + icon('plus', 16) + ' Nova naročilnica</button></div></div>' +

      (readPurchaseBatch() ? '<div class="notice"><strong>Priprava naročilnic čaka na potrditev.</strong> <button class="btn btn-ghost btn-sm" id="po-batch-resume">Nadaljuj pripravo</button></div>' : '') +
      '<div class="stat-grid">' +
        kpi('Odprte naročilnice', String(openList.length), openList.length === 1 ? '1 naročilnica v teku' : openList.length + ' naročilnic v teku') +
        kpi('Vrednost odprtega', money2(openValue), 'še ni prevzeto') +
        kpi('Zamujene dobave', String(late), late ? 'preverite pri dobavitelju' : 'vse po načrtu', late ? 'po-late' : '') +
        kpi('Prejeto ta mesec', money2(receivedMonth), 'po nabavnih cenah') +
      '</div>' +

      '<div class="card"><div class="card-head" style="padding:16px 18px 0">' +
        '<div><h3>Vse naročilnice</h3><p class="sub">Kliknite vrstico za postavke, pošiljanje in prevzem.</p></div>' +
        '<div class="mg-filters">' + [['odprte', 'Odprte'], ['zaprte', 'Zaprte'], ['vse', 'Vse']].map(function (o) {
          return '<button class="chip-btn' + (f === o[0] ? ' on' : '') + '" data-pof="' + o[0] + '">' + o[1] + '</button>';
        }).join('') + '</div></div>' +
        '<div class="table-wrap"><table class="tbl">' +
          '<thead><tr><th>Številka</th><th>Dobavitelj / naročilo</th><th class="num">Vrednost</th>' +
          '<th class="num">Odprto</th><th class="num">Pričakovano</th><th>Status</th></tr></thead>' +
          '<tbody>' + (body || '<tr><td colspan="6"><div class="empty" style="padding:28px"><h4>Ni naročilnic</h4>' +
            '<p>Ustvarite naročilnico iz razrezne liste delavniške risbe.</p>' +
            '<button class="btn btn-primary" data-new-empty>' + icon('plus', 16) + ' Nova naročilnica</button></div></td></tr>') + '</tbody>' +
        '</table></div></div>' +

      '<div class="card mg-note"><div class="mg-note-in">' + icon('alert', 16) +
        '<div><b>Neto potreba</b> = potreba iz razrezne liste − zaloga v skladišču − količina na odprtih naročilnicah. ' +
        'Naročilnice nastanejo <b>po dobavitelju</b>, ker ena risba praviloma potrebuje deske, alu podkonstrukcijo in pribor. ' +
        'Ob prevzemu se količina zapiše na postavko in <b>poveča zalogo</b> v skladišču.</div></div></div>';

    view.querySelectorAll('[data-pof]').forEach(function (b) {
      b.addEventListener('click', function () { S.ui.orders.filter = b.dataset.pof; renderOrders(); });
    });
    view.querySelectorAll('[data-po]').forEach(function (tr) {
      tr.addEventListener('click', function () { openOrder(Number(tr.dataset.po)); });
    });
    var resume = view.querySelector('#po-batch-resume');
    if (resume) resume.addEventListener('click', function () { showPurchaseBatch(readPurchaseBatch(), '', false); });
    var nb = view.querySelector('#po-new');
    if (nb) nb.addEventListener('click', openNewOrder);
    var ne = view.querySelector('[data-new-empty]');
    if (ne) ne.addEventListener('click', openNewOrder);
    var sb = view.querySelector('#po-suppliers');
    if (sb) sb.addEventListener('click', openSuppliers);
  }

  // ── nova naročilnica iz razrezne liste ───────────────────────────────────
  async function openNewOrder() {
    var pending = readPurchaseBatch();
    if (pending) return showPurchaseBatch(pending, 'Prejšnjo pripravo je treba najprej preveriti.', false);
    await loadResource('drawings', true).catch(function () {});
    await loadResource('materials', true);
    var drawings = S.data.drawings || [];
    if (!drawings.length) return toast('Najprej ustvarite delavniški načrt v Delavnici.', 'err');

    var m = openModal({
      title: 'Nova naročilnica iz razrezne liste',
      subtitle: 'Izberite risbo — potreba se izračuna iz razrezne liste in zmanjša za zalogo ter odprta naročila.',
      size: 'xwide',
      body: '<div class="field"><label>Delavniška risba</label><select class="input" id="po-dr">' +
        drawings.map(function (d) {
          return '<option value="' + d.id + '">' + esc(d.title) + ' · R' + (d.rev || 1) + ' · ' + esc(sysLabel(d.system)) + '</option>';
        }).join('') + '</select></div>' +
        '<div id="po-lines" class="po-lines"></div>',
      footer: '<button class="btn btn-ghost" data-close>Prekliči</button>' +
        '<button class="btn btn-primary" id="po-create">Ustvari naročilnice</button>',
    });

    function sysLabel(s) {
      return ({ ograja: 'ograja', terasa: 'terasa', napusc: 'napušč', fasada: 'fasada', pregradna: 'pregradna stena' })[s] || s;
    }

    // v3.39: opozorilo, če načrt še ni potrjen kot »pripravljeno za izdelavo«.
    // Naročila ne blokira (dobavni roki so lahko daljši od priprave), a količine iz
    // nepotrjenega načrta so lahko napačne — zato to pove naravnost.
    function readyNotice(d) {
      if (!d) return '';
      var saved = null;
      try { saved = JSON.parse(d.ready || 'null'); } catch (e) { saved = null; }
      if (saved && saved.at) {
        var izj = Object.keys(saved.skips || {}).length;
        return '<div class="notice" style="margin:0 0 12px"><div><b>Načrt je potrjen za izdelavo</b> (' +
          String(saved.at).slice(0, 16).replace('T', ' ') + (saved.by ? ' · ' + esc(saved.by) : '') +
          (izj ? ' · izjeme: ' + izj : '') + '). Količine iz razrezne liste veljajo za to izdajo.</div></div>';
      }
      return '<div class="notice" style="margin:0 0 12px"><div><b>Načrt še ni označen kot pripravljen za izdelavo.</b> ' +
        'Naročilnico lahko ustvarite, a preverite mere — kontrolni seznam (mere, pravila, kosi, izmera, izdaja) ' +
        'je v Delavnici pod <b>Pripravljeno za izdelavo</b>.</div></div>';
    }

    // v3.72: koliko materiala je v ponudbi za to risbo (kosovnica iz Delavnice).
    // Nabava kupuje cele palice in cele pakete, zato je lahko dražja od plana —
    // kupec mora to videti pred naročilom, ne šele na računu.
    function planMaterial(d) {
      if (!d || typeof wsCompute !== 'function') return null;
      try {
        var plan = num(wsCompute(d).material);
        return plan > 0 ? plan : null;
      } catch (e) { return null; }
    }

    function paint() {
      var d = drawings.find(function (x) { return Number(x.id) === Number(m.querySelector('#po-dr').value); });
      var lines = needFromDrawing(d);
      var plan = planMaterial(d);
      var wrap = m.querySelector('#po-lines');
      if (!lines.length) { wrap.innerHTML = readyNotice(d) + '<p class="sub">Iz te risbe ni mogoče izračunati potrebe.</p>'; return; }
      // združi po dobavitelju
      var groups = {};
      lines.forEach(function (l, idx) {
        var sup = l.supplier || { id: 0, name: 'Brez dobavitelja', lead_days: 5 };
        (groups[sup.id] = groups[sup.id] || { sup: sup, rows: [] }).rows.push(Object.assign({ idx: idx }, l));
      });
      var liveGroups = 0;
      wrap.innerHTML = readyNotice(d) + Object.keys(groups).map(function (gid) {
        var g = groups[gid];
        var sum = g.rows.reduce(function (s, r) { return s + (r.toOrder || 0) * r.price; }, 0);
        if (sum > 0) liveGroups++;
        return '<div class="po-group">' +
          '<div class="po-group-head"><b>' + esc(g.sup.name) + '</b>' +
            '<span class="sub">' + itemsLabel(g.rows.length) + ' · dobava v ' + num(g.sup.lead_days || 5) + ' dneh</span>' +
            '<span class="po-group-sum">' + (sum > 0 ? money2(sum) : '<span class="muted">vse na zalogi</span>') + '</span></div>' +
          '<div class="table-wrap"><table class="tbl po-table"><thead><tr>' +
            '<th>Koda / profil</th><th class="num">Potreba</th><th class="num">Zaloga</th><th class="num">Naroč.</th>' +
            '<th class="num">Naročiti</th><th class="num">Cena</th><th class="num">Skupaj</th></tr></thead><tbody>' +
          g.rows.map(function (r) {
            return '<tr><td><div class="strong">' + esc(r.code) + '</div><div class="sub">' + esc(r.name) + '</div></td>' +
              // potreba je vedno v kosih iz razrezne liste; pri paketih je zraven
              // še število paketov — iste številke kot v Delavnici (45 kos = 1 paket)
              '<td class="num">' + (r.pack > 1
                ? fmtQty(r.pieces) + ' <span class="sub">kos · ' + fmtQty(r.need) + ' ' + esc(unitLabel(r.unit, r.need)) + '</span>'
                : fmtQty(r.need) + ' <span class="sub">' + esc(unitLabel(r.unit, r.need)) + '</span>') + '</td>' +
              '<td class="num">' + (r.material ? fmtQty(r.stock) : '<span class="muted">—</span>') + '</td>' +
              '<td class="num">' + (r.onOrder ? fmtQty(r.onOrder) : '<span class="muted">—</span>') + '</td>' +
              '<td class="num"><input class="input po-qty" data-idx="' + r.idx + '" type="number" min="0" step="1" value="' + r.toOrder + '" />' +
                (r.packText ? '<div class="sub po-pack">' + esc(r.packText) + '</div>' : '') + '</td>' +
              '<td class="num"><input class="input po-price" data-idx="' + r.idx + '" type="number" min="0" step="0.01" value="' + r.price + '" /></td>' +
              '<td class="num po-line-sum" data-idx="' + r.idx + '">' + money2((r.toOrder || 0) * r.price) + '</td></tr>';
          }).join('') + '</tbody></table></div></div>';
      }).join('') +
        (liveGroups === 0 ? '<div class="po-empty">' + icon('check', 15) +
          '<span>Za to risbo ni potrebe po naročilu — vse pokrito z <b>zalogo</b> in <b>odprtimi naročilnicami</b>.</span></div>' : '') +
        '<p class="hint">Količine so v palicah (kos) oziroma kosih iz razrezne liste. ' +
        'Postavke z 0 ne bodo naročene. Naročilnice se ustvarijo ločeno za vsakega dobavitelja.</p>' +
        '<div class="po-total">Skupaj po izbiri: <b id="po-grand">' + money2(0) + '</b>' +
        '<div class="sub" id="po-count">' + liveGroups + ' naročilnic bo ustvarjenih</div>' +
        '<div class="sub po-plan" id="po-plan" style="margin-top:8px;max-width:760px;margin-left:auto"></div></div>';

      wrap.__lines = lines;
      // preračun
      var recalc = function () {
        var grand = 0; var used = {};
        wrap.querySelectorAll('.po-line-sum').forEach(function (td) {
          var idx = td.dataset.idx;
          var q = num(wrap.querySelector('.po-qty[data-idx="' + idx + '"]').value);
          var pr = num(wrap.querySelector('.po-price[data-idx="' + idx + '"]').value);
          var s = q * pr;
          td.textContent = money2(s);
          grand += s;
          if (q > 0) used[lines[idx] && lines[idx].supplier ? lines[idx].supplier.id : 0] = 1;
        });
        wrap.querySelector('#po-grand').textContent = money2(grand);
        var planEl = wrap.querySelector('#po-plan');
        if (planEl) {
          if (plan === null) {
            planEl.textContent = '';
          } else {
            var diff = Math.round((grand - plan) * 100) / 100;
            var pct = plan ? Math.round((diff / plan) * 1000) / 10 : 0;
            var diffTxt = (diff > 0 ? '+' : diff < 0 ? '−' : '') + money2(Math.abs(diff)) +
              (diff ? ' (' + (diff > 0 ? '+' : '−') + fmtQty(Math.abs(pct)) + ' %)' : '');
            if (grand === 0) {
              planEl.innerHTML = 'Material v ponudbi: <b id="po-plan-sum">' + money2(plan) +
                '</b> · <span class="muted">nič ni izbrano za naročilo</span>';
              return finish(0);
            }
            planEl.innerHTML = 'Material v ponudbi: <b id="po-plan-sum">' + money2(plan) + '</b> · nabava ' +
              (diff > 0 ? '<b style="color:#b4441a">' + diffTxt + '</b> nad planom' :
                diff < 0 ? '<b style="color:#2e6b3e">' + diffTxt + '</b> pod planom' :
                  '<b>točno na planu</b>') +
              (diff > 0 ? ' — cele palice in pakiranja' : '');
          }
        }
        finish(Object.keys(used).length);
      };
      var finish = function (n) {
        wrap.querySelector('#po-count').textContent = n === 0 ? 'vnesite vsaj eno količino'
          : n === 1 ? '1 naročilnica bo ustvarjena' : n + ' naročilnice bodo ustvarjene';
      };
      wrap.querySelectorAll('.po-qty, .po-price').forEach(function (inp) { inp.addEventListener('input', recalc); });
      recalc();
    }

    m.querySelector('#po-dr').addEventListener('change', paint);
    paint();

    m.querySelector('#po-create').addEventListener('click', async function () {
      var d = drawings.find(function (x) { return Number(x.id) === Number(m.querySelector('#po-dr').value); });
      var lines = m.querySelector('#po-lines').__lines || [];
      var groups = {};
      m.querySelectorAll('.po-qty').forEach(function (inp) {
        var idx = Number(inp.dataset.idx);
        var l = lines[idx];
        var qty = num(inp.value);
        if (!qty) return;
        var price = num(m.querySelector('.po-price[data-idx="' + idx + '"]').value);
        var sup = l.supplier || { id: null, lead_days: 5 };
        (groups[sup.id] = groups[sup.id] || { sup: sup, items: [] }).items.push({
          material_id: l.material ? l.material.id : null, name: l.name, sku: l.code,
          unit: l.unit, qty: qty, price: price, note: 'R' + (d.rev || 1) + ' razrezna lista',
        });
      });
      var keys = Object.keys(groups);
      if (!keys.length) return toast('Vnesite vsaj eno količino.', 'err');
      var today = new Date();
      var bodies = keys.map(function (key) {
        var g = groups[key];
        var due = new Date(today.getTime() + num(g.sup.lead_days || 5) * 86400000).toISOString().slice(0, 10);
        return { supplier_id: g.sup.id || null, project_id: d.project_id || null, drawing_id: d.id,
          expected_date: due, items: g.items, note: 'Iz razrezne liste: ' + d.title + ' (R' + (d.rev || 1) + ')' };
      });
      startPurchaseBatch(bodies);
    });
  }

  // ── podrobnosti naročilnice ──────────────────────────────────────────────
  async function openOrder(id) {
    var po;
    try { po = await api('/purchase_orders/' + id); } catch (e) { return toast(e.message, 'err'); }
    var items = po.items || [];
    var receivedValue = items.reduce(function (s, i) { return s + num(i.received_qty) * num(i.price); }, 0);
    var openValue = items.reduce(function (s, i) { return s + Math.max(0, num(i.qty) - num(i.received_qty)) * num(i.price); }, 0);

    var rows = items.map(function (i) {
      var open = Math.max(0, num(i.qty) - num(i.received_qty));
      return '<tr><td><div class="strong">' + esc(i.name) + '</div><div class="sub">' + esc(i.sku || '') + '</div></td>' +
        '<td class="num">' + fmtQty(i.qty) + ' ' + esc(i.unit) + '</td>' +
        '<td class="num">' + (num(i.received_qty) ? fmtQty(i.received_qty) : '<span class="muted">—</span>') + '</td>' +
        '<td class="num">' + (open ? '<b>' + fmtQty(open) + '</b>' : '<span style="color:var(--green)">' + icon('check', 13) + '</span>') + '</td>' +
        '<td class="num">' + money2(i.price) + '</td>' +
        '<td class="num">' + money2(num(i.qty) * num(i.price)) + '</td></tr>';
    }).join('');

    var hasPendingReceipt = !!store.get('roksal.pendingReceipt.' + String((S.user || {}).id || '') + '.' + po.id);
    var canIssue = !hasPendingReceipt && po.status === 'osnutek';
    var canReceive = hasPendingReceipt || ['poslano', 'delno_prejeto', 'osnutek'].indexOf(po.status) >= 0;
    var canCancel = !hasPendingReceipt && ['osnutek', 'poslano', 'delno_prejeto'].indexOf(po.status) >= 0 && openValue > 0;
    var canClose = !hasPendingReceipt && po.status === 'prejeto';

    var m = openModal({
      title: 'Naročilnica ' + (po.number || ''),
      subtitle: (po.supplier_name || 'brez dobavitelja') + ' · ' + (po.project_title || 'brez naročila') +
        (po.drawing_title && po.drawing_title !== po.project_title ? ' · ' + po.drawing_title : ''),
      size: 'wide',
      body: '<div class="po-head">' +
          '<div><span>Status</span>' + poBadge(po.status) + '</div>' +
          '<div><span>Pričakovano</span><b>' + (po.expected_date ? fmtDate(po.expected_date) : '—') + '</b></div>' +
          '<div><span>Označeno kot poslano</span><b>' + (po.ordered_at ? String(po.ordered_at).slice(0, 16) : '—') + '</b></div>' +
          '<div><span>Prevzem</span><b>' + (po.received_at ? String(po.received_at).slice(0, 16) : '—') + '</b></div>' +
        '</div>' +
        '<div class="notice"><div><b>Naročilnica se ne pošlje samodejno.</b> Natisnite ali shranite PDF in ga dobavitelju pošljite ločeno. Status je le evidenca, ne dokaz prejema.</div></div>' +
        (canIssue ? '<div id="po-issue-confirm" class="notice hidden" role="status"><div><b>Ste naročilnico že poslali dobavitelju?</b><p>Aplikacija bo spremenila samo status. Dokumenta ne bo poslala.</p><button type="button" class="btn btn-primary btn-sm" id="po-issue-confirm-btn">Da, označi kot poslano</button> <button type="button" class="btn btn-ghost btn-sm" id="po-issue-back">Nazaj</button></div></div>' : '') +
        (po.note ? '<p class="po-note">' + esc(po.note) + '</p>' : '') +
        '<div class="table-wrap"><table class="tbl po-mini"><thead><tr><th>Postavka</th><th class="num">Naročeno</th>' +
          '<th class="num">Prejeto</th><th class="num">Odprto</th><th class="num">Cena</th><th class="num">Skupaj</th></tr></thead>' +
          '<tbody>' + rows + '</tbody></table></div>' +
        '<div class="po-totals">' +
          '<div><span>Skupaj</span><b>' + money2(po.total) + '</b></div>' +
          '<div><span>Prejeto</span><b>' + money2(receivedValue) + '</b></div>' +
          '<div><span>Odprto</span><b>' + money2(openValue) + '</b></div>' +
        '</div>',
      footer: '<button class="btn btn-ghost" data-close>Zapri</button>' +
        '<button class="btn btn-ghost" id="po-print">' + icon('file', 15) + ' Natisni</button>' +
        (canIssue ? '<button class="btn btn-primary" id="po-issue">' + icon('truck', 15) + ' Označi kot poslano</button>' : '') +
        (canReceive ? '<button class="btn btn-primary" id="po-receive">' + icon('box', 15) + (hasPendingReceipt ? ' Preveri prejšnji prevzem' : ' Prevzem blaga') + '</button>' : '') +
        (canClose ? '<button class="btn btn-ghost" id="po-close">' + icon('check', 15) + ' Zaključi</button>' : '') +
        (canCancel ? '<button class="btn btn-ghost danger" id="po-cancel">Prekliči ostanek</button>' : ''),
    });

    m.querySelector('#po-print').addEventListener('click', function () { printOrder(po); });
    var issue = m.querySelector('#po-issue');
    if (issue) {
      var confirmBox = m.querySelector('#po-issue-confirm');
      var confirmBtn = m.querySelector('#po-issue-confirm-btn');
      issue.addEventListener('click', function () { confirmBox.classList.remove('hidden'); confirmBtn.focus(); });
      m.querySelector('#po-issue-back').addEventListener('click', function () { confirmBox.classList.add('hidden'); issue.focus(); });
      confirmBtn.addEventListener('click', async function () {
        confirmBtn.disabled = true;
        try {
          await api('/purchase_orders/' + po.id + '/issue', { method: 'POST' });
          closeModal(); toast('Naročilnica je označena kot poslana; dostava ni preverjena.'); renderOrders();
        } catch (e) { toast(e.message, 'err'); confirmBtn.disabled = false; }
      });
    }
    var rec = m.querySelector('#po-receive');
    if (rec) rec.addEventListener('click', function () { openReceive(po); });
    var cl = m.querySelector('#po-close');
    if (cl) cl.addEventListener('click', async function () {
      try {
        await api('/purchase_orders/' + po.id + '/close', { method: 'POST' });
        closeModal(); toast('Naročilnica je zaključena.'); renderOrders();
      } catch (e) { toast(e.message, 'err'); }
    });
    var cn = m.querySelector('#po-cancel');
    if (cn) cn.addEventListener('click', function () {
      confirmDialog({
        title: 'Preklicati ostanek?', text: 'Odprte količine ne bodo več čakale na dobavo. Že prevzeto blago ostane v zalogi.',
        confirmLabel: 'Prekliči ostanek', busyLabel: 'Preklicujem …',
        onConfirm: async function () {
          try {
            await api('/purchase_orders/' + po.id + '/cancel', { method: 'POST' });
            closeModal(); toast('Ostanek naročilnice je preklican.'); renderOrders();
          } catch (e) { toast(e.message, 'err'); }
        },
      });
    });
  }

  // ── prevzem blaga ────────────────────────────────────────────────────────
  function openReceive(po) {
    // Nejasen izid hranimo tudi po osvežitvi: ponovno pošljemo identično
    // zahtevo z istim ključem in nikoli tiho ne ustvarimo novega prevzema.
    var pendingKey = 'roksal.pendingReceipt.' + String((S.user || {}).id || '') + '.' + po.id;
    var pending = null;
    try { pending = JSON.parse(store.get(pendingKey) || 'null'); } catch (_) { /* preveri spodaj */ }
    var items = (po.items || []).filter(function (i) { return num(i.qty) > num(i.received_qty); });
    if (!items.length && !pending) return toast('Vse je že prevzeto.');
    var m = openModal({
      title: 'Prevzem blaga · ' + (po.number || ''),
      subtitle: 'Prevzete količine se knjižijo v zalogo skupaj. Delni prevzem pusti ostanek odprt.',
      size: 'wide',
      body: (pending ? '<div class="notice"><strong>Prejšnji prevzem še ni potrjen.</strong> Ponovite preverjanje z istimi podatki; zaloga se ne bo knjižila dvakrat.<ul>' + pending.lines.map(function (line) { var item = (po.items || []).find(function (x) { return Number(x.id) === Number(line.id); }); return '<li>' + esc(item ? item.name : 'Postavka ' + line.id) + ': ' + esc(line.qty) + ' ' + esc(item ? item.unit : '') + '</li>'; }).join('') + '</ul></div>' : '') +
        '<div class="table-wrap"><table class="tbl po-mini"><thead><tr><th>Postavka</th><th class="num">Naročeno</th>' +
        '<th class="num">Že prejeto</th><th class="num">Preostanek</th><th class="num">Prevzem zdaj</th></tr></thead><tbody>' +
        items.map(function (i) {
          var open = num(i.qty) - num(i.received_qty);
          return '<tr><td><div class="strong">' + esc(i.name) + '</div><div class="sub">' + esc(i.sku || '') + '</div></td>' +
            '<td class="num">' + fmtQty(i.qty) + ' ' + esc(i.unit) + '</td>' +
            '<td class="num">' + fmtQty(i.received_qty) + '</td><td class="num">' + fmtQty(open) + '</td>' +
            '<td class="num" style="width:150px"><input class="input po-rcv" aria-label="Prevzem: ' + esc(i.name) + '" data-id="' + i.id + '" type="number" min="0" max="' + open + '" step="any" value="' + open + '" ' + (pending ? 'disabled' : '') + '/></td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<p class="hint">' + (pending ? 'Ponovni poskus uporabi izvirne količine, ne trenutnih vrednosti v tabeli.' : 'Prednastavljen je celotni preostanek. Za delno dostavo količino zmanjšajte.') + '</p>',
      footer: '<button class="btn btn-ghost" data-close>Zapri</button><button class="btn btn-primary" id="po-rcv-save">' + icon('check', 15) + (pending ? ' Preveri in ponovi' : ' Potrdi prevzem') + '</button>',
    });
    var button = m.querySelector('#po-rcv-save');
    button.addEventListener('click', async function () {
      if (button.disabled) return;
      if (!pending) {
        var lines = [], invalid = false;
        m.querySelectorAll('.po-rcv').forEach(function (inp) {
          var q = Number(inp.value);
          if (!inp.validity.valid || !Number.isFinite(q) || q < 0) invalid = true;
          if (q > 0) lines.push({ id: Number(inp.dataset.id), qty: q });
        });
        if (invalid) return toast('Preverite količine in preostanek naročila.', 'err');
        if (!lines.length) return toast('Vnesite količino.', 'err');
        if (!window.crypto || !window.crypto.getRandomValues) return toast('Varen ključ prevzema ni na voljo. Uporabite varno povezavo HTTPS.', 'err');
        var bytes = new Uint8Array(16); window.crypto.getRandomValues(bytes);
        var key = Array.from(bytes, function (x) { return x.toString(16).padStart(2, '0'); }).join('');
        pending = { request_key: key, lines: lines };
        // Brez trajnega zapisa ključa ob zaprtju/ponovnem odprtju ne moremo
        // varno ugotoviti, ali je bil izgubljeni odgovor že knjižen.
        try {
          localStorage.setItem(pendingKey, JSON.stringify(pending));
          if (localStorage.getItem(pendingKey) !== JSON.stringify(pending)) throw new Error('Shranjevanje ni uspelo');
        } catch (_) {
          pending = null;
          return toast('Prevzem ni poslan: brskalnik ne omogoča shranjevanja. Omogočite shranjevanje in poskusite znova.', 'err');
        }
      }
      button.disabled = true;
      try {
        var res = await api('/purchase_orders/' + po.id + '/receive', { method: 'POST', body: pending });
        store.del(pendingKey);
        closeModal();
        toast(res.status === 'prejeto' ? 'Prevzem zaključen — zaloga je osvežena.' : 'Delni prevzem zabeležen — ostanek ostaja odprt.');
        renderOrders();
        setTimeout(function () { openOrder(po.id); }, 300);
      } catch (e) {
        // Samo jasna zavrnitev dovoli nov poskus z novimi podatki. Pri
        // izgubljenem odgovoru ohranimo ključ; izid je lahko že knjižen.
        if ([400, 404, 409].indexOf(e.status) >= 0) {
          store.del(pendingKey); pending = null;
          toast(e.message + ' Osvežite naročilnico pred ponovnim prevzemom.', 'err');
          closeModal(); renderOrders();
        } else {
          toast('Izid prevzema ni potrjen. Ne vnašajte ga znova; odprite naročilnico in ponovite isti prevzem.', 'err');
          closeModal(); renderOrders();
        }
      }
    });
  }

  // ── dobavitelji ──────────────────────────────────────────────────────────
  function openSuppliers() {
    var sups = (S.data.suppliers || []).slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
    var openBySup = {};
    (S.data.purchase_orders || []).forEach(function (po) {
      if (OPEN.indexOf(po.status) < 0) return;
      openBySup[po.supplier_id] = (openBySup[po.supplier_id] || 0) + (po.items || [])
        .reduce(function (s, i) { return s + Math.max(0, num(i.qty) - num(i.received_qty)) * num(i.price); }, 0);
    });
    var m = openModal({
      title: 'Dobavitelji',
      subtitle: 'Kdo dobavlja kateri material in koliko je pri njem odprtega.',
      size: 'wide',
      body: '<div class="table-wrap"><table class="tbl po-mini"><thead><tr><th>Dobavitelj</th><th>Kontakt</th>' +
        '<th class="num">Dobava</th><th class="num">Materialov</th><th class="num">Odprto</th></tr></thead><tbody>' +
        sups.map(function (s) {
          var mats = (S.data.materials || []).filter(function (x) { return Number(x.supplier_id) === Number(s.id); });
          return '<tr><td><div class="strong">' + esc(s.name) + '</div><div class="sub">' + esc([s.address, s.city].filter(Boolean).join(', ')) + '</div></td>' +
            '<td><div>' + esc(s.contact || '—') + '</div><div class="sub">' + esc([s.phone, s.email].filter(Boolean).join(' · ')) + '</div></td>' +
            '<td class="num">' + num(s.lead_days || 5) + ' dni</td>' +
            '<td class="num">' + mats.length + '</td>' +
            '<td class="num">' + (openBySup[s.id] ? money2(openBySup[s.id]) : '<span class="muted">—</span>') + '</td></tr>';
        }).join('') + '</tbody></table></div>',
      footer: '<button class="btn btn-ghost" data-close>Zapri</button>',
    });
    return m;
  }

  // ── A4 natis / PDF ───────────────────────────────────────────────────────
  function printOrder(po) {
    var items = po.items || [];
    var rows = items.map(function (i) {
      return '<tr><td>' + esc(i.name) + '<div class="c">' + esc(i.sku || '') + '</div></td>' +
        '<td class="r">' + fmtQty(i.qty) + ' ' + esc(i.unit) + '</td>' +
        '<td class="r">' + money2(i.price) + '</td><td class="r">' + money2(num(i.qty) * num(i.price)) + '</td></tr>';
    }).join('');
    var html = '<!DOCTYPE html><html lang="sl"><head><meta charset="utf-8"><title>' + esc(po.number) + '</title>' +
      '<style>body{font:12px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;color:#1c1917;margin:32px}' +
      'h1{font-size:20px;margin:0 0 2px}.sub{color:#6b6560;font-size:11px}' +
      '.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #b45309;padding-bottom:12px;margin-bottom:18px}' +
      '.box{border:1px solid #ddd;border-radius:8px;padding:10px 12px;min-width:210px}' +
      'table{width:100%;border-collapse:collapse;margin-top:14px}th,td{padding:7px 8px;border-bottom:1px solid #eee;text-align:left;vertical-align:top}' +
      'th{font-size:9.5px;text-transform:uppercase;letter-spacing:.06em;color:#6b6560}' +
      '.r{text-align:right}.c{color:#8a827b;font-size:10px}' +
      '.tot{margin-top:14px;display:flex;justify-content:flex-end;gap:26px;font-size:13px}' +
      '.foot{margin-top:26px;display:flex;justify-content:space-between;color:#6b6560;font-size:10.5px}' +
      '@media print{body{margin:14mm}}</style></head><body>' +
      '<div class="top"><div><h1>NAROČILNICA ' + esc(po.number || '') + '</h1>' +
        '<div class="sub">Roksal d.o.o. · Ljubljanska cesta 24, 4000 Kranj · SI11223344 · 04 201 55 20</div>' +
        '<div class="sub">' + (po.project_title ? 'Naročilo: ' + esc(po.project_title) : '') +
        (po.drawing_title ? ' · risba: ' + esc(po.drawing_title) + ' (R' + esc(String(po.drawing_rev || 1)) + ')' : '') + '</div></div>' +
        '<div class="box"><b>Dobavitelj</b><div>' + esc(po.supplier_name || '—') + '</div>' +
        '<div class="sub">' + esc(po.supplier_email || '') + '</div>' +
        '<div class="sub">Pričakovana dobava: ' + (po.expected_date ? fmtDate(po.expected_date) : 'po dogovoru') + '</div></div></div>' +
      '<table><thead><tr><th>Material</th><th class="r">Količina</th><th class="r">Cena</th><th class="r">Skupaj</th></tr></thead><tbody>' +
      rows + '</tbody></table>' +
      '<div class="tot"><div>Skupaj brez DDV: <b>' + money2(po.total) + '</b></div></div>' +
      '<div class="foot"><div>' + (po.note ? esc(po.note) : '') + '</div><div>Kranj, ' + fmtDate(new Date().toISOString().slice(0, 10)) +
      '<br>Podpis naročnika: ______________</div></div></body></html>';
    try {
      var w = window.open('', '_blank');
      if (!w) throw new Error('blokirano');
      w.document.write(html);
      w.document.close();
      w.focus();
      setTimeout(function () { try { w.print(); } catch (e) {} }, 350);
    } catch (e) {
      toast('Predogled ne dovoli tiskanja — odprite aplikacijo v brskalniku.', 'err');
    }
  }

  window.startPurchaseBatch = startPurchaseBatch;
  window.renderOrders = renderOrders;
  window.openOrder = openOrder;
  window.openNewOrder = openNewOrder;
  window.openSuppliers = openSuppliers;
})();
