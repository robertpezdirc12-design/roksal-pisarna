/* ─── Roksal · javna stran risbe (v3.14) ─────────────────────────────────────
   Odpre se s QR kode na papirju ali s povezavo. Brez prijave pokaže TRENUTNO
   revizijo načrta, mere, odseke, razrez in opombe ter jasno sodbo, ali list,
   ki ga ima monter v roki, še velja.                                       */

(function () {
  const app = document.getElementById('app');
  const token = new URLSearchParams(location.search).get('t') || '';

  const esc2 = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const m2 = (cm) => (Number(cm) / 100).toFixed(2).replace('.', ',') + ' m';
  const fmtDate = (s) => {
    if (!s) return '—';
    const d = new Date(String(s).length <= 10 ? String(s) + 'T00:00:00' : String(s).replace(' ', 'T'));
    return isNaN(d.getTime()) ? String(s) : d.toLocaleDateString('sl-SI');
  };

  function fail(msg) {
    app.innerHTML = `<div class="card err"><h1>Risba ni na voljo</h1>
      <p class="muted">${esc2(msg)}</p></div>`;
  }

  async function load() {
    if (!token) return fail('Manjka žeton povezave. Skenirajte QR kodo s papirja.');
    let d;
    try {
      const r = await fetch('/api/public/drawing/' + encodeURIComponent(token), { headers: { Accept: 'application/json' } });
      if (r.status === 404) return fail('Ta povezava ne obstaja več. Prosite pisarno za novo risbo.');
      if (!r.ok) return fail('Risbe trenutno ni mogoče naložiti. Poskusite znova.');
      d = await r.json();
    } catch (e) {
      return fail('Ni povezave s strežnikom. Preverite signal in osvežite stran.');
    }

    const rev = Number(d.rev) || 1;
    const statusLabel = { osnutek: 'osnutek', izdan: 'izdan delavnici', izdelava: 'v izdelavi', zakljucen: 'zaključen' }[d.status] || d.status;
    const verdict = d.valid
      ? `<div class="verdict ok"><span class="big">R${rev}</span>
          <div>Ta risba je <b>veljavna</b> — ${esc2(statusLabel)}${d.issued_at ? ` ${esc2(fmtDate(d.issued_at))}` : ''}.</div></div>`
      : (d.status === 'osnutek'
        ? `<div class="verdict draft"><span class="big">R${rev}</span>
            <div>Risba je še <b>osnutek</b> — ne uporabljajte je za izdelavo, dokler je pisarna ne izda.</div></div>`
        : `<div class="verdict draft"><span class="big">R${rev}</span>
            <div>Risba je v statusu <b>${esc2(statusLabel)}</b>, vendar brez datuma izdaje — preverite v pisarni.</div></div>`);

    // razrez iz istega modela kot v delavnici
    let model = null;
    try { model = wsCompute(d); } catch (e) { model = null; }
    const segs = (model && model.segs && model.segs.length) ? model.segs : [];
    const dims = model
      ? (model.kind === 'fence'
        ? `${m2(model.Wmm / 10)} × ${m2(model.Hmm / 10)}`
        : `${m2(model.Wmm / 10)} × ${m2((model.Dmm || model.Hmm) / 10)}`)
      : '—';

    const bars = model ? Object.keys(model.bars).map((k) => model.bars[k]).filter((b) => !b.minor) : [];
    const minor = model ? Object.keys(model.bars).map((k) => model.bars[k]).filter((b) => b.minor) : [];

    const log = Array.isArray(d.rev_log) ? d.rev_log.slice().reverse() : [];
    const revRows = log.length ? log.map((r) => {
      const cur = Number(r.rev) === rev;
      const txt = Array.isArray(r.changes) && r.changes.length ? r.changes.join(' · ') : (r.note || '—');
      return `<div class="rev"><span class="r">R${Number(r.rev) || 1}</span>
        <span class="n">${esc2(fmtDate(r.at))} · ${esc2(txt)}</span>
        <span class="tag ${cur ? 'ok' : 'old'}">${cur ? 'veljavno' : 'ne velja'}</span></div>`;
    }).join('') : `<div class="rev"><span class="r">R${rev}</span><span class="n">prva izdaja</span><span class="tag ok">veljavno</span></div>`;

    app.innerHTML = `
      <div class="card">
        <h1>${esc2(d.title || 'Delavniška risba')}</h1>
        <div class="sub">${esc2(d.project_title || 'brez naročila')}${d.client_name ? ' · ' + esc2(d.client_name) : ''}</div>
      </div>
      ${verdict}
      <div class="card">
        <div class="grid">
          <div class="kv"><small>Revizija</small><b>R${rev}</b></div>
          <div class="kv"><small>Status</small><b>${esc2(statusLabel)}</b></div>
          <div class="kv"><small>Mere</small><b>${esc2(dims)}</b></div>
          <div class="kv"><small>Dolžina / obseg</small><b>${model && model.kind === 'fence' ? m2(model.lineM * 100) : (d.length_cm ? m2(d.length_cm) : '—')}</b></div>
          <div class="kv"><small>Stebri / polja</small><b>${model ? `${model.posts} / ${model.n}` : '—'}</b></div>
          <div class="kv"><small>Izmera</small><b>${d.measurement
            ? (d.measurement.checked_at ? `preverjena ±${String(d.measurement.accuracy_pct).replace('.', ',')} %` : 'ni preverjena')
            : '—'}</b></div>
        </div>
        ${segs.length > 1 ? `<div style="margin-top:12px"><p class="h">Odseki</p>
          <table><thead><tr><th>Odsek</th><th>Dolžina</th><th>Polja</th><th>Stebri</th><th>Svetla mera</th></tr></thead>
          <tbody>${segs.map((s) => `<tr><td><b>${esc2(s.label)}</b></td><td>${m2(s.L)}</td><td>${s.n}</td><td>${s.posts}</td><td>${s.clearPanel} mm</td></tr>`).join('')}
          </tbody></table></div>` : ''}
      </div>
      ${bars.length ? `<div class="card">
        <p class="h">Razrez — kaj vzeti s seboj</p>
        <table>
          <thead><tr><th>Profil</th><th>Palice</th><th>Kosov</th><th>Odpad</th><th>Masa</th></tr></thead>
          <tbody>
            ${bars.map((b) => `<tr><td>${esc2(b.profile.code)} · ${esc2(b.profile.name)}</td>
              <td>${b.barsCount} × ${b.stock / 10} cm</td><td>${b.totalPieces}</td>
              <td>${Math.round(b.wastePct)} %</td><td>${Math.round(b.kg)} kg</td></tr>`).join('')}
            ${minor.map((b) => `<tr><td>${esc2(b.profile.code)} · ${esc2(b.profile.name)}</td>
              <td>—</td><td>${b.totalPieces}</td><td>—</td><td>—</td></tr>`).join('')}
          </tbody>
        </table>
        <p class="muted" style="margin-top:8px">Skupaj ${model.barsCount} palic · ${model.piecesCount} kosov · ${Math.round(model.kg)} kg</p>
      </div>` : ''}
      ${d.notes ? `<div class="card"><p class="h">Opombe za delavnico</p><div class="sub">${esc2(d.notes)}</div></div>` : ''}
      <div class="card">
        <p class="h">Revizije načrta</p>
        ${revRows}
        <p class="muted" style="margin-top:10px">Na papirju velja le list z revizijo, ki je tu označena kot <b>veljavno</b>.</p>
      </div>
      <div class="card" style="text-align:center">
        <button id="print" style="border:0;border-radius:10px;background:var(--acc);color:#fff;font:inherit;font-weight:600;padding:10px 16px;cursor:pointer">
          Natisni to stran
        </button>
      </div>`;
    const pb = document.getElementById('print');
    if (pb) pb.addEventListener('click', () => window.print());
    document.title = `R${rev} · ${d.title || 'risba'} — Roksal`;
  }

  load();
})();
