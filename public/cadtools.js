/* ─── Roksal · orodja nad modelom — vmesnik (v3.49, R9) ────────────────────────
   Do zdaj so bila orodja (predogled / uporaba / razveljavitev) dostopna le prek
   API-ja. Tu dobijo obraz: človek izbere, kaj bi spremenil, vidi RAZLIKO pred
   potrditvijo (mere, kose, ceno) in šele nato pritisne Potrdi.

   Pravilo, ki ga vmesnik ne sme kršiti: potrditev gre vedno z revizijo podlage
   (`base_rev`), ki jo vrne predogled. Če je risbo medtem kdo drug spremenil,
   strežnik vrne 409 in vmesnik pokaže, da je treba predogled osvežiti — nikoli
   ne prepiše tuje spremembe. */
(function () {
  'use strict';

  // imena polj se ravnajo po sistemu: pri terasi je »višina« globina, pri
  // fasadi razmik podkonstrukcije — napačno ime bi človeka zavedlo pri vnosu
  const LABELS = {
    ograja: { height_cm: 'Višina', post_spacing: 'Razmik stebrov', post_size: 'Debelina stebra' },
    fasada: { height_cm: 'Višina', post_spacing: 'Razmik podkonstrukcije', post_size: 'Debelina morale' },
    terasa: { height_cm: 'Globina', post_spacing: 'Razmik nosilcev', post_size: 'Širina nosilca' },
    napusc: { height_cm: 'Globina', post_spacing: 'Razmik nosilcev', post_size: 'Širina nosilca' },
  };
  const fieldsFor = (system) => {
    const L = LABELS[system] || LABELS.ograja;
    return [
      { key: 'height_cm', label: L.height_cm || 'Višina', unit: 'cm', step: '1' },
      { key: 'length_cm', label: 'Dolžina', unit: 'cm', step: '1' },
      { key: 'post_spacing', label: L.post_spacing || 'Razmik', unit: 'cm', step: '1' },
      { key: 'post_size', label: L.post_size || 'Debelina', unit: 'mm', step: '1' },
      { key: 'board_w', label: 'Širina deske', unit: 'mm', step: '1' },
      { key: 'board_gap', label: 'Reža med deskami', unit: 'mm', step: '1' },
    ];
  };

  const esc2 = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const eur = (v) => (Number(v) || 0).toLocaleString('sl-SI', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

  let state = null;

  function segsOf(d) {
    try { return JSON.parse(d.segments || '[]'); } catch (e) { return []; }
  }

  async function constructionOf(drawingId) {
    if (!S.cadItems) {
      try { S.cadItems = (await api('/cad')).items || []; } catch (e) { S.cadItems = []; }
    }
    return (S.cadItems || []).find((c) => Number(c.drawing_id) === Number(drawingId)) || null;
  }

  function diffHtml(p) {
    if (!p) return '';
    if (!p.valid) {
      return `<div class="notice" style="border-color:#f3c9c9;background:#fdf2f2;color:#8a1c1c;margin:0">
        ${esc2((p.errors || []).join(' · '))}</div>`;
    }
    if (p.same) return `<div class="sub">Predlog ne spremeni ničesar.</div>`;
    const rows = (p.diff || []).map((x) => {
      const f = (state && state.fields ? state.fields : fieldsFor('ograja')).find((y) => y.key === x.field);
      const label = f ? f.label : (x.field === 'segments' ? 'Odseki' : x.field);
      // enota pri številki: brez nje bi bila razlika 400 → 130 nejasna (cm? mm?)
      const u = f ? ' ' + f.unit : '';
      return `<tr><td>${esc2(label)}</td><td class="num">${esc2(x.before)}${u}</td>
        <td class="num">→</td><td class="num"><b>${esc2(x.after)}${u}</b></td></tr>`;
    }).join('');
    const chip = (label, a, b) => (a === b
      ? `<span class="badge">${esc2(label)}: ${esc2(a)}</span>`
      : `<span class="badge">${esc2(label)}: ${esc2(a)} → <b>${esc2(b)}</b></span>`);
    return `
      <table class="tbl" style="width:100%;margin-bottom:10px">
        <thead><tr><th>Kaj</th><th class="num">zdaj</th><th></th><th class="num">po spremembi</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="4" class="sub">Ni sprememb v merah.</td></tr>'}</tbody>
      </table>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        ${chip('elementi', p.before.parts, p.after.parts)}
        ${chip('stebri', p.before.posts, p.after.posts)}
        ${chip('kosi', p.before.cuts, p.after.cuts)}
        ${chip('material', eur(p.before.eur), eur(p.after.eur))}
      </div>
      <div class="sub" style="margin-top:8px">Sprememba gre v revizijo R${esc2(p.after ? p.after.rev : '?')} z razlogom — izdana risba se ne spremeni sama.</div>`;
  }

  const TOOL_NAMES = {
    set_parameter: 'sprememba mere', add_segment: 'dodan odsek',
    remove_segment: 'odstranjen odsek', undo: 'razveljavitev',
  };

  function historyHtml(items) {
    if (!items || !items.length) {
      return '<div class="sub">Na tem načrtu še ni bilo sprememb prek orodij.</div>';
    }
    const labelOf = (field) => {
      const f = (state && state.fields ? state.fields : []).find((y) => y.key === field);
      return f ? f.label : (field === 'segments' ? 'Odseki' : field);
    };
    const what = (h) => {
      const d = (h.diff || []).slice(0, 2).map((x) => `${labelOf(x.field)}: ${x.before} → ${x.after}`);
      return d.length ? d.join(', ') : (h.tool === 'undo' ? 'vrnitev prejšnjih mer' : '');
    };
    return `<table class="tbl" style="width:100%">
      <thead><tr><th>Kdaj</th><th>Kaj</th><th>Kdo</th><th>Stanje</th><th></th></tr></thead>
      <tbody>${items.map((h) => `<tr>
        <td class="sub">${esc2(String(h.created_at || '').replace('T', ' ').slice(0, 16))}</td>
        <td>${esc2(TOOL_NAMES[h.tool] || h.tool)}<div class="sub">${esc2(what(h))}</div></td>
        <td class="sub">${esc2(h.created_by || '—')}</td>
        <td>${h.status === 'applied' ? '<span class="badge">velja</span>' : '<span class="badge">razveljavljeno</span>'}</td>
        <td class="num">${h.status === 'applied' && h.tool !== 'undo' ? `<button class="btn btn-ghost btn-sm" data-undo="${esc2(h.id)}">Razveljavi</button>` : ''}</td>
      </tr>`).join('')}</tbody></table>`;
  }

  async function openCadTools(drawing) {
    // samostojna različica teče brez strežnika; tam orodij ni — bolje pošteno
    // povedati kot kazati gumb, ki bi tiho odpovedal
    if (S.localMode) {
      toast('Urejanje modela potrebuje povezavo s pisarno — v samostojni različici ni na voljo.', 'err');
      return;
    }
    const con = await constructionOf(drawing.id);
    if (!con) {
      toast('Ta načrt še nima modela — odprite ga v Delavnici in shranite, nato poskusite znova.', 'err');
      return;
    }
    const fields = fieldsFor(con.system || drawing.system || 'ograja');
    state = { con, drawing, preview: null, busy: false, fields };

    const fieldOpts = fields.map((f) => `<option value="${f.key}">${esc2(f.label)} (${f.unit})</option>`).join('');
    const m = openModal({
      title: 'Uredi model · ' + (drawing.title || ''),
      subtitle: `R${Number(drawing.rev) || 1} · sprememba se vidi pred potrditvijo`,
      size: 'wide',
      body: `
        <div class="card" style="margin-bottom:12px">
          <div class="card-body">
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
              <label style="flex:1 1 300px"><span class="sub">Povej, kaj bi spremenil (predlog)</span>
                <input class="input" id="ct-ask" placeholder="npr. naredi ograjo višjo na 130 cm" /></label>
              <button class="btn btn-ghost" id="ct-ask-run">Predlagaj</button>
              <span class="sub" id="ct-ask-msg"></span>
            </div>
            <div class="sub" style="margin-top:6px">Predlog pripravi <b id="ct-ask-prov">…</b>.
              Predlog ni sprememba — najprej se pokaže razlika, potrditev ostane vaša.</div>
            <details id="ct-ask-see-wrap" style="margin-top:8px">
              <summary class="sub" style="cursor:pointer">Kaj bi šlo k ponudniku (pregled)</summary>
              <pre id="ct-ask-see" class="sub" style="white-space:pre-wrap;margin:8px 0 0;font-size:12px;max-height:220px;overflow:auto"></pre>
            </details>
          </div>
        </div>
        <div class="card" style="margin-bottom:12px">
          <div class="card-body">
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
              <label style="flex:1 1 180px"><span class="sub">Kaj spreminjamo</span>
                <select class="input" id="ct-field">${fieldOpts}</select></label>
              <label style="flex:0 0 130px"><span class="sub">Nova vrednost</span>
                <input class="input" id="ct-value" type="number" step="1" /></label>
              <button class="btn btn-ghost" id="ct-preview">Predoglej</button>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin-top:10px">
              <label style="flex:0 0 150px"><span class="sub">Dodaj odsek (cm)</span>
                <input class="input" id="ct-seg-len" type="number" step="1" placeholder="npr. 400" /></label>
              <label style="flex:0 0 110px"><span class="sub">Oznaka</span>
                <input class="input" id="ct-seg-label" maxlength="2" placeholder="B" /></label>
              <button class="btn btn-ghost" id="ct-add-seg">Dodaj odsek</button>
              ${segsOf(drawing).length > 1 ? `<button class="btn btn-ghost" id="ct-del-seg">Odstrani zadnji odsek</button>` : ''}
            </div>
            <div class="sub" style="margin-top:8px">Predogled nič ne zapiše. Šele »Potrdi« naredi novo revizijo z razlogom.</div>
          </div>
        </div>
        <div id="ct-diff" class="card"><div class="card-body"><div class="sub">Izberite spremembo in pritisnite <b>Predoglej</b>.</div></div></div>
        <div style="display:flex;gap:8px;margin-top:10px;align-items:center">
          <button class="btn btn-primary" id="ct-apply" disabled>Potrdi spremembo</button>
          <span class="sub" id="ct-msg"></span>
        </div>
        <h3 style="margin:18px 0 8px">Zgodovina na tem načrtu</h3>
        <div id="ct-hist"><div class="sub">Nalagam …</div></div>`,
      footer: `<button class="btn btn-ghost" data-close>Zapri</button>`,
    });

    const diffBox = m.querySelector('#ct-diff');
    const applyBtn = m.querySelector('#ct-apply');
    const msg = m.querySelector('#ct-msg');
    const histBox = m.querySelector('#ct-hist');

    const refreshHistory = async () => {
      try {
        const r = await api('/cad/' + state.con.id + '/tools');
        histBox.innerHTML = historyHtml(r.items || []);
        histBox.querySelectorAll('[data-undo]').forEach((b) => b.addEventListener('click', async () => {
          if (state.busy) return;
          state.busy = true;
          b.disabled = true;
          try {
            await api('/cad/' + state.con.id + '/tool/' + b.dataset.undo + '/undo', { method: 'POST', body: {} });
            toast('Sprememba je razveljavljena — nova revizija je zabeležena.');
            await afterWrite();
          } catch (e) {
            msg.textContent = e.message || 'Razveljavitev ni uspela.';
            toast(e.message || 'Razveljavitev ni uspela.', 'err');
          } finally {
            state.busy = false;
            await refreshHistory();
          }
        }));
      } catch (e) {
        histBox.innerHTML = `<div class="sub">Zgodovine ni bilo mogoče prebrati: ${esc2(e.message || '')}</div>`;
      }
    };

    const runPreview = async (tool, args) => {
      msg.textContent = '';
      diffBox.innerHTML = '<div class="card-body"><div class="sub">Računam …</div></div>';
      applyBtn.disabled = true;
      try {
        const p = await api('/cad/' + state.con.id + '/preview', { method: 'POST', body: { tool, args } });
        state.preview = { tool, args, data: p };
        diffBox.innerHTML = '<div class="card-body">' + diffHtml(p) + '</div>';
        applyBtn.disabled = !(p.valid && !p.same);
        msg.textContent = p.valid ? '' : 'Predlog ni veljaven.';
      } catch (e) {
        state.preview = null;
        diffBox.innerHTML = '<div class="card-body"><div class="sub">Predogleda ni bilo mogoče sestaviti.</div></div>';
        msg.textContent = e.message || '';
      }
    };

    // ── predlog (AI oz. lokalna pravila) ───────────────────────────────────
    const askMsg = m.querySelector('#ct-ask-msg');
    const askInput = m.querySelector('#ct-ask');
    const askBtn = m.querySelector('#ct-ask-run');
    // ponudnik: pove ga strežnik; zunanji model privzeto ni priključen in to
    // mora pisati v oknu, ne le v dokumentaciji
    api('/ai/budget').then((r) => {
      const p = (r && r.provider) || {};
      const label = m.querySelector('#ct-ask-prov');
      if (!label) return;
      label.textContent = p.external
        ? (p.label || 'zunanji model')
        : `${p.label || 'lokalna pravila'} — zunanji model ni priključen`;
    }).catch(() => {});

    const ask = async () => {
      const request = String(askInput.value || '').trim();
      if (!request) { askMsg.textContent = 'Vpišite, kaj bi spremenili.'; return; }
      askBtn.disabled = true;
      askMsg.textContent = 'Pripravljam predlog …';
      try {
        const r = await api('/ai/run', {
          method: 'POST',
          body: { task: 'cad.edit', input: { construction_id: state.con.id, request } },
        });
        const s = r.suggestion || {};
        const use = r.usage || {};
        const spent = `predlog: ${use.in_tokens || 0}+${use.out_tokens || 0} žetonov, ${eur(use.cost_eur)}`
          + (r.budget ? ` · ostane ${r.budget.remaining_tasks} opravil` : '');
        if (s.tool === 'set_parameter' && s.args) {
          m.querySelector('#ct-field').value = s.args.field;
          m.querySelector('#ct-value').value = s.args.value;
          state.preview = { tool: s.tool, args: s.args, data: r.preview };
          diffBox.innerHTML = '<div class="card-body">' + diffHtml(r.preview) + '</div>';
          applyBtn.disabled = !(r.preview && r.preview.valid && !r.preview.same);
          askMsg.textContent = spent + ' · preverite razliko in potrdite';
          if (!r.preview || !r.preview.valid) toast('Predlog ni veljaven — ' + ((r.preview && r.preview.errors || []).join(' · ') || 'preverite mere'), 'err');
        } else {
          // brez predloga počistimo tudi staro razliko — sicer bi človek
          // potrjeval razliko, ki ne spada k tej zahtevi
          state.preview = null;
          applyBtn.disabled = true;
          diffBox.innerHTML = '<div class="card-body"><div class="sub">Ni predloga — ni česa potrditi.</div></div>';
          askMsg.textContent = s.reason || 'Iz te zahteve ni varnega predloga.';
          toast(s.reason || 'Predlog ni bil sestavljen.', 'err');
        }
      } catch (e) {
        // 402 ni napaka okna, ampak meja proračuna: povej jo, počisti razliko in
        // zakleni potrditev — nikoli ne pusti, da bi človek potrdil star predlog
        state.preview = null;
        applyBtn.disabled = true;
        diffBox.innerHTML = '<div class="card-body"><div class="notice" style="border-color:#f3d9a8;background:#fdf8ec;color:#7a5410;margin:0">'
          + esc2(e.message || 'Predloga ni bilo mogoče pripraviti.') + '</div></div>';
        askMsg.textContent = e.message || 'Predloga ni bilo mogoče pripraviti.';
        toast(e.message || 'Predloga ni bilo mogoče pripraviti.', 'err');
      } finally {
        askBtn.disabled = false;
        await refreshHistory();
      }
    };
    askBtn.addEventListener('click', ask);
    askInput.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); ask(); }
    });

    // pregled: kaj točno bi šlo k ponudniku (imena stranke v besedilu ni)
    const seeWrap = m.querySelector('#ct-ask-see-wrap');
    if (seeWrap) {
      seeWrap.addEventListener('toggle', async () => {
        if (!seeWrap.open) return;
        const box = m.querySelector('#ct-ask-see');
        box.textContent = 'Berem …';
        try {
          const r = await api('/ai/prompt?construction_id=' + state.con.id
            + '&request=' + encodeURIComponent(String(askInput.value || 'naredi ograjo višjo na 130 cm')));
          const prov = (r.provider && r.provider.external)
            ? `Ponudnik: ${r.provider.label}.`
            : `Ponudnik: ${(r.provider && r.provider.label) || 'lokalna pravila'} — zunanji model ni priključen, zato to besedilo ostane v pisarni.`;
          box.textContent = `${prov}\n\n` + r.messages.map((x) => `[${x.role}]\n${x.content}`).join('\n\n');
        } catch (e) {
          box.textContent = 'Pregleda ni bilo mogoče prebrati: ' + (e.message || '');
        }
      });
    }

    m.querySelector('#ct-preview').addEventListener('click', () => {
      const field = m.querySelector('#ct-field').value;
      const value = m.querySelector('#ct-value').value;
      if (value === '') { msg.textContent = 'Vpišite vrednost.'; return; }
      runPreview('set_parameter', { field, value: Number(value) });
    });

    m.querySelector('#ct-add-seg').addEventListener('click', () => {
      const len = m.querySelector('#ct-seg-len').value;
      const label = (m.querySelector('#ct-seg-label').value || '').trim();
      if (len === '') { msg.textContent = 'Vpišite dolžino odseka.'; return; }
      runPreview('add_segment', { length_cm: Number(len), ...(label ? { label } : {}) });
    });

    const delSeg = m.querySelector('#ct-del-seg');
    if (delSeg) delSeg.addEventListener('click', () => {
      const segs = segsOf(state.drawing);
      runPreview('remove_segment', { label: segs[segs.length - 1].label });
    });

    applyBtn.addEventListener('click', async () => {
      if (!state.preview || state.busy) return;
      state.busy = true;
      applyBtn.disabled = true;
      applyBtn.textContent = 'Shranjujem …';
      try {
        const r = await api('/cad/' + state.con.id + '/apply', {
          method: 'POST',
          body: {
            tool: state.preview.tool,
            args: state.preview.args,
            base_rev: state.preview.data.base_rev,
            note: 'vmesnik Delavnice',
          },
        });
        toast(`Sprememba je shranjena — revizija R${r.rev}.`);
        await afterWrite();
      } catch (e) {
        if (e.status === 409) {
          // nekdo drug je risbo medtem spremenil: predogled je zastarel in se
          // NE ponovi samodejno — človek mora videti novo razliko, preden potrdi.
          // Najprej osvežimo stanje (afterWrite), šele nato zapišemo opozorilo,
          // sicer bi ga afterWrite prepisal s »sprememba je zapisana«.
          await afterWrite();
          diffBox.innerHTML = `<div class="card-body"><div class="notice" style="border-color:#f3d9a8;background:#fdf8ec;color:#7a5410;margin:0">
            Risba je bila medtem spremenjena — zdaj je R${Number(state.con.rev) || ''}. Predogled je zastarel:
            pritisnite <b>Predoglej</b>, da vidite razliko na novi reviziji.</div></div>`;
          msg.textContent = e.message || 'Predogled je zastarel.';
          toast('Risba je bila medtem spremenjena — predoglejte znova.', 'err');
        } else {
          msg.textContent = e.message || 'Shranjevanje ni uspelo.';
          toast(e.message || 'Shranjevanje ni uspelo.', 'err');
        }
      } finally {
        state.busy = false;
        applyBtn.textContent = 'Potrdi spremembo';
        await refreshHistory();
      }
    });

    // po vsaki spremembi: osveži risbe, model in predogled (revizija se je dvignila)
    async function afterWrite() {
      S.cadItems = null;
      try { await loadResource('drawings', true); } catch (e) { /* brez */ }
      if (typeof redrawWorkshopList === 'function') redrawWorkshopList();
      state.con = await constructionOf(state.drawing.id) || state.con;
      const fresh = (S.data.drawings || []).find((x) => Number(x.id) === Number(state.drawing.id));
      if (fresh) state.drawing = fresh;
      state.preview = null;
      applyBtn.disabled = true;
      diffBox.innerHTML = '<div class="card-body"><div class="sub">Sprememba je zapisana. Nov predogled lahko naredite takoj.</div></div>';
    }

    await refreshHistory();
  }

  window.openCadTools = openCadTools;
})();
