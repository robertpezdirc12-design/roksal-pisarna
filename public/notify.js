/* notify.js — obveščanje stranke iz termina (SMS / e-pošta), v2.5
   Predloge v slovenščini, predogled sporočila, evidence pošiljanj.
   Brez zunanjih knjižnic; uporablja pomožne funkcije iz app.js.             */
(function () {
  'use strict';

  var COMPANY = { name: 'Roksal d.o.o.', phone: '04 201 55 20', web: 'roksal.si' };
  var DAYS = ['nedelja', 'ponedeljek', 'torek', 'sreda', 'četrtek', 'petek', 'sobota'];

  var SMS_LIMIT = 160;

  var TEMPLATES = {
    opomnik: {
      label: 'Opomnik pred montažo',
      sms: 'Roksal: {ime}, {datumKratk} ob {ura} prihajamo na {naslov}. Ekipa: {ekipa}. Za spremembo pokličite {telefon}.',
      subject: 'Opomnik: {naziv} – {datumKratk}',
      email: 'Spoštovani,\n\nspomnimo vas, da vam {datum} ob {ura} prihajamo na naslov {naslov}.\n\nTermin: {naziv}\nEkipa: {ekipa}\n\nČe vam termin ne ustreza, pokličite {telefon} ali odgovorite na to sporočilo.\n\nLep dan,\nRoksal d.o.o.',
      hint: 'Pošljite dan prej — stranki prihranite klic in nepričakovan obisk.',
    },
    potrditev: {
      label: 'Potrditev termina',
      sms: 'Roksal: potrjujemo {naziv} — {datumKratk} ob {ura}, {naslov}. Ekipa: {ekipa}. Vprašanja: {telefon}.',
      subject: 'Potrditev termina – {naziv}',
      email: 'Spoštovani,\n\npotrjujemo dogovorjeni termin.\n\nTermin: {naziv}\nDatum: {datum} ob {ura}\nNaslov: {naslov}\nEkipa: {ekipa}\n\nZa spremembo pokličite {telefon} ali odgovorite na to sporočilo.\n\nLep dan,\nRoksal d.o.o.',
      hint: 'Uporabite takoj po dogovoru po telefonu, da ima stranka pisno sled.',
    },
    prestavitev: {
      label: 'Prestavitev termina',
      sms: 'Roksal: {naziv} prestavljamo na {datumKratk} ob {ura}. Ekipa: {ekipa}. Opravičujemo se za nevšečnosti — {telefon}.',
      subject: 'Nova ura termina – {naziv}',
      email: 'Spoštovani,\n\nzaradi nepredvidenih okoliščin termin prestavljamo.\n\nNov termin: {datum} ob {ura}\nDela: {naziv}\nEkipa: {ekipa}\n\nOpravičujemo se za nevšečnosti. Za vprašanja pokličite {telefon}.\n\nLep dan,\nRoksal d.o.o.',
      hint: 'Vedno navedite nov datum in uro — stara ura v sporočilu ne sme ostati.',
    },
    zakljucek: {
      label: 'Zaključek del',
      sms: 'Roksal: dela na {naziv} so zaključena. Hvala za zaupanje! Če opazite kaj, kar potrebuje popravek, pokličite {telefon}.',
      subject: 'Dela zaključena – {naziv}',
      email: 'Spoštovani,\n\ndela na objektu {naziv} ({naslov}) so zaključena.\n\nHvala za zaupanje. Če v prihodnjih dneh opazite kaj, kar potrebuje popravek ali nastavitev, pokličite {telefon} ali odgovorite na to sporočilo.\n\nLep dan,\nRoksal d.o.o.',
      hint: 'Dober trenutek za prošnjo za oceno ali priporočilo.',
    },
    prosto: {
      label: 'Prosto sporočilo',
      sms: '',
      subject: '',
      email: '',
      hint: 'Ročno sporočilo — uporabite {ime}, {datum}, {ura}, {ekipa} …',
    },
  };

  function esc2(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function dayName(iso) {
    var d = new Date(iso + 'T00:00:00');
    return DAYS[d.getDay()] || '';
  }
  function shortDate(iso) {
    if (!iso) return '';
    var p = iso.split('-');
    return Number(p[2]) + '. ' + Number(p[1]) + '. ' + p[0];
  }

  function contextFor(ev) {
    var client = (window.S && S.data && S.data.clients || []).find(function (c) { return c.id === Number(ev.client_id); }) || {};
    var person = String(client.name || ev.client_name || '').trim();
    var first = client.type === 'podjetje' ? person : (person.split(' ')[0] || person);
    return {
      ime: first || 'stranka',
      naziv: ev.title || ev.project_title || 'naročilo',
      naslov: ev.project_address || client.address || 'dogovorjeni naslov',
      datum: (ev.date ? dayName(ev.date) + ', ' : '') + shortDate(ev.date),
      datumKratk: shortDate(ev.date),
      ura: ev.time || '08:00',
      ekipa: ev.crew || 'Roksal',
      podjetje: COMPANY.name,
      telefon: COMPANY.phone,
    };
  }

  function render(text, ctx) {
    return String(text || '').replace(/\{(\w+)\}/g, function (m, k) {
      return ctx[k] !== undefined ? ctx[k] : m;
    });
  }

  function smsSegments(text) {
    var n = String(text || '').length;
    return n <= SMS_LIMIT ? 1 : Math.ceil(n / 153);
  }

  // ── modal ────────────────────────────────────────────────────────────────
  function openNotify(ev, opts) {
    opts = opts || {};
    var ctx = contextFor(ev);
    var state = {
      channel: opts.channel || (ctx.phone || ev.client_phone ? 'sms' : 'email'),
      template: opts.template || 'opomnik',
      sent: false,
    };
    var phone = ev.client_phone || '';
    var email = ev.client_email || '';

    var m = openModal({
      title: 'Obvesti stranko · ' + (ev.title || 'termin'),
      subtitle: [ctx.datum, ctx.ura, ctx.ekipa].filter(Boolean).join(' · '),
      size: 'wide',
      body: '<div class="nt" id="nt-body"></div>',
      footer: '<button class="btn btn-ghost" data-close>Zapri</button>' +
        '<button class="btn btn-ghost" id="nt-copy">Kopiraj besedilo</button>' +
        '<button class="btn btn-primary" id="nt-send">Pošlji</button>',
    });

    function recipient() {
      return state.channel === 'sms' ? phone : email;
    }

    function paint() {
      var tpl = TEMPLATES[state.template] || TEMPLATES.opomnik;
      var isSms = state.channel === 'sms';
      var base = isSms ? tpl.sms : tpl.email;
      var bodyVal = m.querySelector('#nt-text');
      var subjectVal = m.querySelector('#nt-subject');
      var text = bodyVal ? bodyVal.value : render(base, ctx);
      var subject = subjectVal ? subjectVal.value : render(tpl.subject, ctx);

      m.querySelector('#nt-body').innerHTML =
        '<div class="nt-grid">' +
          '<div class="nt-form">' +
            '<div class="nt-row">' +
              '<div class="nt-channels">' +
                '<button class="nt-ch ' + (isSms ? 'on' : '') + '" data-ch="sms">SMS</button>' +
                '<button class="nt-ch ' + (!isSms ? 'on' : '') + '" data-ch="email">E-pošta</button>' +
              '</div>' +
              '<div class="nt-who">' + esc2(ctx.ime) + (ev.client_name ? ' · ' + esc2(ev.client_name) : '') + '</div>' +
            '</div>' +
            '<div class="nt-tpl">' + Object.keys(TEMPLATES).map(function (k) {
              return '<button class="nt-chip ' + (state.template === k ? 'on' : '') + '" data-tpl="' + k + '">' + esc2(TEMPLATES[k].label) + '</button>';
            }).join('') + '</div>' +
            '<div class="field"><label>' + (isSms ? 'Telefon' : 'E-pošta') + '</label>' +
              '<input class="input" id="nt-to" value="' + esc2(recipient()) + '" placeholder="' + (isSms ? '041 555 210' : 'ime@primer.si') + '" />' +
              (recipient() ? '' : '<div class="hint" style="color:var(--amber)">Stranka v kartoteki še nima ' + (isSms ? 'telefona' : 'e-pošte') + '.</div>') + '</div>' +
            (isSms ? '' : '<div class="field"><label>Zadeva</label><input class="input" id="nt-subject" value="' + esc2(subject) + '" /></div>') +
            '<div class="field"><label>Sporočilo</label>' +
              '<textarea class="input" id="nt-text" rows="' + (isSms ? 6 : 8) + '">' + esc2(text) + '</textarea>' +
              (isSms ? '<div class="nt-count" id="nt-count"></div>' : '') + '</div>' +
            '<div class="hint">' + esc2(tpl.hint || '') + '</div>' +
          '</div>' +
          '<div class="nt-preview">' +
            '<div class="nt-pvhead">Predogled</div>' +
            (isSms
              ? '<div class="nt-phone"><div class="nt-phone-top">' + esc2(COMPANY.name) + '</div>' +
                '<div class="nt-bubble">' + esc2(text).replace(/\n/g, '<br>') + '</div>' +
                '<div class="nt-bubble-meta">' + esc2(recipient() || 'prejemnik') + ' · ' + new Date().toLocaleTimeString('sl-SI', { hour: '2-digit', minute: '2-digit' }) + '</div></div>'
              : '<div class="nt-mail"><div class="nt-mail-subj">' + esc2(subject || '(brez zadeve)') + '</div>' +
                '<div class="nt-mail-to">Za: ' + esc2(recipient() || 'prejemnik') + '</div>' +
                '<div class="nt-mail-body">' + esc2(text).replace(/\n/g, '<br>') + '</div></div>') +
            (isSms ? '' : '<div class="nt-mail-meta">Pošiljatelj: ' + esc2(COMPANY.name) + ' · ' + esc2(COMPANY.phone) + '</div>') +
            '<div class="nt-note" id="nt-note"></div>' +
          '</div>' +
        '</div>';

      // poveži
      m.querySelectorAll('[data-ch]').forEach(function (b) {
        b.addEventListener('click', function () {
          state.channel = b.dataset.ch;
          var keepText = m.querySelector('#nt-text').value;
          var tplNext = TEMPLATES[state.template];
          // če uporabnik ni spreminjal besedila, zamenjaj predlogo
          var tplPrev = TEMPLATES[state.template];
          var wasDefault = keepText.trim() === render(state.channel === 'sms' ? tplPrev.email : tplPrev.sms, ctx).trim();
          paint();
          if (!wasDefault) m.querySelector('#nt-text').value = keepText;
          if (tplNext) m.querySelector('#nt-subject') && (m.querySelector('#nt-subject').value = render(tplNext.subject, ctx));
          updateCount();
        });
      });
      m.querySelectorAll('[data-tpl]').forEach(function (b) {
        b.addEventListener('click', function () {
          state.template = b.dataset.tpl;
          var tpl2 = TEMPLATES[state.template];
          paint();
          m.querySelector('#nt-text').value = render(state.channel === 'sms' ? tpl2.sms : tpl2.email, ctx);
          var sj = m.querySelector('#nt-subject');
          if (sj) sj.value = render(tpl2.subject, ctx);
          updateCount();
          m.querySelector('#nt-to').value = recipient();
        });
      });
      m.querySelector('#nt-text').addEventListener('input', updateCount);
      updateCount();
    }

    function updateCount() {
      var ta = m.querySelector('#nt-text');
      var c = m.querySelector('#nt-count');
      if (!ta || !c) return;
      var n = ta.value.length;
      var seg = smsSegments(ta.value);
      c.textContent = n + ' / ' + SMS_LIMIT + ' znakov · ' + seg + (seg === 1 ? ' sporočilo' : seg === 2 ? ' sporočili' : ' sporočila');
      c.classList.toggle('over', segmentOver(ta.value));
    }
    function segmentOver(text) {
      return String(text || '').length > SMS_LIMIT * 6;
    }

    // demo opomba
    function noteFor() {
      var note = m.querySelector('#nt-note');
      if (!note) return;
      note.innerHTML = '<b>Način pošiljanja:</b> v tej namestitvi ni povezanega ponudnika SMS/e-pošte, zato se sporočilo <b>zabeleži v evidenco</b> in pripne na termin. Ob nastavitvi <code>SMS_WEBHOOK_URL</code> / <code>MAIL_WEBHOOK_URL</code> se pošlje resnično.';
    }

    paint();
    noteFor();

    m.querySelector('#nt-copy').addEventListener('click', function () {
      var text = m.querySelector('#nt-text').value;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(function () { toast('Besedilo je kopirano.'); },
          function () { toast('Kopirajte ročno (Ctrl+C).', 'err'); });
      } else toast('Kopirajte ročno (Ctrl+C).', 'err');
    });

    m.querySelector('#nt-send').addEventListener('click', async function () {
      var btn = m.querySelector('#nt-send');
      var to = m.querySelector('#nt-to').value.trim();
      var text = m.querySelector('#nt-text').value;
      var subject = m.querySelector('#nt-subject') ? m.querySelector('#nt-subject').value : '';
      btn.disabled = true;
      btn.textContent = 'Pošiljam …';
      try {
        var res = await api('/schedule/' + ev.id + '/notify', {
          method: 'POST',
          body: { channel: state.channel, recipient: to, subject: subject, body: text, template: state.template },
        });
        closeModal();
        var row = (S.data.schedule || []).find(function (x) { return x.id === Number(ev.id); });
        if (row) { row.notified_at = (res.schedule && res.schedule.notified_at) || new Date().toISOString().slice(0, 16).replace('T', ' '); row.notify_channel = state.channel; }
        if (res.delivered === 'poslano') toast(state.channel === 'sms' ? 'SMS je poslan.' : 'E-pošta je poslana.');
        else if (res.delivered === 'napaka') toast('Ponudnik je vrnil napako: ' + (res.error || 'neznana napaka'), 'err');
        else toast((state.channel === 'sms' ? 'SMS' : 'E-pošta') + ' zabeležena v evidenco (demo način).');
        if (typeof redrawList === 'function' && currentRoute() === 'schedule') redrawList('schedule');
        if (typeof onNotifySaved === 'function') onNotifySaved(res);
      } catch (e) {
        btn.disabled = false;
        btn.textContent = 'Pošlji';
        toast(e.message, 'err');
      }
    });
  }

  // ── množično: opomnik za vse neobveščene termine v tednu ────────────────
  function notifyBulk(events) {
    var pending = (events || []).filter(function (e) { return !e.notified_at; });
    if (!pending.length) return toast('Vsi termini v tem tednu so že obveščeni.');
    confirmDialog({
      title: 'Opomnik za ' + pending.length + (pending.length === 1 ? ' termin' : pending.length === 2 ? ' termina' : ' termine'),
      text: 'Za vsak termin bo pripravljeno sporočilo »Opomnik pred montažo« — SMS, če ima stranka telefon, sicer e-pošta. V demo načinu se sporočila zabeležijo v evidenco.',
      confirmLabel: 'Pošlji ' + pending.length,
      danger: false,
      onConfirm: async function () {
        var ok = 0, fail = 0;
        for (var i = 0; i < pending.length; i++) {
          var ev = pending[i];
          var ctx = contextFor(ev);
          var channel = ev.client_phone ? 'sms' : 'email';
          var to = channel === 'sms' ? ev.client_phone : ev.client_email;
          if (!to) { fail++; continue; }
          var tpl = TEMPLATES.opomnik;
          try {
            var res = await api('/schedule/' + ev.id + '/notify', {
              method: 'POST',
              body: {
                channel: channel, recipient: to, template: 'opomnik',
                subject: channel === 'email' ? render(tpl.subject, ctx) : '',
                body: render(channel === 'sms' ? tpl.sms : tpl.email, ctx),
              },
            });
            var row = (S.data.schedule || []).find(function (x) { return x.id === Number(ev.id); });
            if (row) { row.notified_at = res.schedule ? res.schedule.notified_at : '1'; row.notify_channel = channel; }
            ok++;
          } catch (e) { fail++; }
        }
        toast(ok + ' ' + (ok === 1 ? 'obvestilo' : ok === 2 ? 'obvestili' : 'obvestil') + ' pripravljenih' + (fail ? ', ' + fail + ' neuspešnih' : '') + ' (demo).');
        if (typeof onNotifySaved === 'function') onNotifySaved(null);
      },
    });
  }

  // ── zgodovina obvestil (za planer) ─────────────────────────────────────
  function notifyHistoryHtml(rows, limit) {
    var list = (rows || []).slice(0, limit || 6);
    if (!list.length) return '<div class="empty" style="padding:18px"><p class="sub">Še ni poslanih obvestil.</p></div>';
    return '<div class="nt-hist">' + list.map(function (r) {
      var ch = r.channel === 'sms' ? 'SMS' : 'E-pošta';
      var st = r.status === 'poslano' ? '<span class="badge b-green">Poslano</span>'
        : r.status === 'napaka' ? '<span class="badge b-red">Napaka</span>'
          : '<span class="badge b-amber">Zabeleženo</span>';
      return '<div class="nt-hist-row">' +
        '<span class="nt-hist-ch">' + ch + '</span>' +
        '<div class="nt-hist-main"><b>' + esc2(r.recipient || '—') + '</b>' +
          '<div class="sub">' + esc2((TEMPLATES[r.template] || {}).label || 'Sporočilo') + ' · ' + esc2(String(r.sent_at || '').slice(0, 16).replace('T', ' ')) + '</div></div>' +
        st + '</div>';
    }).join('') + '</div>';
  }

  window.openNotify = openNotify;
  window.notifyBulk = notifyBulk;
  window.notifyHistoryHtml = notifyHistoryHtml;
  window.NOTIFY_TEMPLATES = TEMPLATES;
})();
