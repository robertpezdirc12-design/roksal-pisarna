// Kakovostna regresija predlogov (R11): 20 stavkov, kot jih napiše človek.
//
// Namen ni dokazati, da je model pameten — ampak da se VEDENJE NE SPREMENI
// neopaženo. Vsak stavek gre skozi celotno pot: gateway (merjenje) → shema
// (dovoljena orodja in polja) → shema → predogled na pravem demo načrtu.
//
// Trije izidi so pričakovani in vsi trije so pravilni:
//   ok        — predlog + veljaven predogled z razliko;
//   unclear   — pošteno povedano, da iz zahteve ni varnega klica;
//   rejected  — predlog je nastal, a ga predogled zavrne (npr. 60 m je zunaj mej).
//
// Če kdaj zamenjamo lokalna pravila z jezikovnim modelom (F3b), ta datoteka
// ostane ista: isti stavki, isti pričakovani izidi. Razlika bo vidna takoj.
const assert = require('assert');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';

async function api(p, token, method = 'GET', body) {
  const r = await fetch(BASE + '/api' + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await r.text();
  let data = null;
  try { data = JSON.parse(text); } catch (e) { data = null; }
  return { status: r.status, data, text };
}

const CASES = [
  // ── jasne zahteve: predlog + veljaven predogled ──────────────────────────
  { n: 1, re: 'naredi ograjo višjo na 130 cm', field: 'height_cm', value: 130 },
  { n: 2, re: 'višina naj bo 90 cm', field: 'height_cm', value: 90 },
  { n: 3, re: 'spusti ograjo na 100', field: 'height_cm', value: 100 },
  { n: 4, re: 'podaljšaj na 20 m', field: 'length_cm', value: 2000 },
  { n: 5, re: 'dolžina 1500 cm', field: 'length_cm', value: 1500 },
  { n: 6, re: 'skrajšaj ograjo na 8 m', field: 'length_cm', value: 800 },
  { n: 7, re: 'razmik stebrov 100 cm', field: 'post_spacing', value: 100 },
  { n: 8, re: 'stebri na vsakih 110 cm', field: 'post_spacing', value: 110 },
  { n: 9, re: 'debelina stebra 80 mm', field: 'post_size', value: 80 },
  { n: 10, re: 'deske širine 15 cm', field: 'board_w', value: 150 },
  { n: 11, re: 'širina deske 120 mm', field: 'board_w', value: 120 },
  { n: 12, re: 'reža med deskami 6 mm', field: 'board_gap', value: 6 },
  { n: 13, re: 'razmak med deskami 10 mm', field: 'board_gap', value: 10 },
  { n: 14, re: 'višina 1,4 m', field: 'height_cm', value: 140 },
  // ── nejasne zahteve: nič se ne predlaga, povedano zakaj ──────────────────
  { n: 15, re: 'kaj pa če bi bilo lepše', unclear: true },
  { n: 16, re: 'naredi nekaj', unclear: true },
  { n: 17, re: 'povečaj ceno za 10 %', unclear: true },
  { n: 18, re: 'višina', unclear: true },
  // ── predlog nastane, a predogled ga zavrne (zunaj mej 50–5000 cm) ────────
  { n: 19, re: 'dolžina 60 m', field: 'length_cm', value: 6000, rejected: true },
  { n: 20, re: 'globina terase 300 cm', field: 'height_cm', value: 300 },
];

(async () => {
  const rok = (await api('/auth/login', null, 'POST', { email: 'rok@roksal.si', password: 'demo123' })).data.token;
  assert(rok, 'prijava ne deluje');
  const list = (await api('/cad', rok)).data.items.filter((c) => c.drawing_id);
  const con = list.find((c) => c.system === 'ograja') || list[0];
  assert(con, 'demo ima konstrukcijo z risbo');

  // meje dvignemo le, da 20 opravil ne zadene mesečne meje; po testu vrnemo
  const bud0 = (await api('/ai/budget', rok)).data;
  await api('/ai/budget', rok, 'PUT', { values: { limit_tasks: Math.max(Number(bud0.budget.limit_tasks), bud0.usage.tasks + 40) } });

  const cadBefore = (await api('/cad/' + con.id, rok)).data;
  let ok = 0, unclear = 0, rejected = 0;
  try {
    for (const c of CASES) {
      const r = await api('/ai/run', rok, 'POST', { task: 'cad.edit', input: { construction_id: con.id, request: c.re } });
      assert.equal(r.status, 200, `${c.n}. „${c.re}“: strežnik je vrnil ${r.status} ${String(r.text).slice(0, 120)}`);
      const s = r.data.suggestion || {};
      const pv = r.data.preview;
      if (c.unclear) {
        assert(s.unclear === true && !s.tool, `${c.n}. „${c.re}“: pričakovan »ne razumem«, dobil sem ${JSON.stringify(s)}`);
        assert(s.reason && s.reason.length > 10, `${c.n}: zavrnitev pove razlog`);
        assert(!pv, `${c.n}: brez predloga ni predogleda`);
        unclear++;
        continue;
      }
      assert.equal(s.tool, 'set_parameter', `${c.n}. „${c.re}“: pričakovan set_parameter, dobil sem ${JSON.stringify(s)}`);
      assert.equal(s.args.field, c.field, `${c.n}. „${c.re}“: polje ${s.args.field} ≠ ${c.field}`);
      assert.equal(Number(s.args.value), c.value, `${c.n}. „${c.re}“: vrednost ${s.args.value} ≠ ${c.value}`);
      assert(pv && pv.base_rev, `${c.n}: predlogu je priložen predogled z base_rev`);
      if (c.rejected) {
        assert.equal(pv.valid, false, `${c.n}. „${c.re}“: predogled bi moral zavrniti vrednost zunaj mej`);
        assert((pv.errors || []).length > 0, `${c.n}: zavrnitev pove razlog`);
        rejected++;
      } else {
        assert.equal(pv.valid, true, `${c.n}. „${c.re}“: predogled ni veljaven — ${JSON.stringify(pv.errors || [])}`);
        // Če je načrt že na tej meri (prejšnji test ali človek), razlike ni in to
        // NI napaka — a takrat mora predogled to povedati (`same`), ne pa tiho
        // pokazati prazno razliko. Sicer razlika mora biti.
        if (pv.same) {
          const cur = (await api('/drawings/' + con.drawing_id, rok)).data;
          assert.equal(Number(cur[c.field]), Number(c.value), `${c.n}: »brez spremembe« drži le, če je načrt res že na ${c.value}`);
        } else {
          assert((pv.diff || []).length > 0, `${c.n}. „${c.re}“: predogled bi moral pokazati razliko`);
        }
        ok++;
      }
    }

    // ključno: 20 predlogov ne spremeni risbe niti za milimeter
    const cadAfter = (await api('/cad/' + con.id, rok)).data;
    assert.equal(Number(cadAfter.construction.rev), Number(cadBefore.construction.rev), 'predlogi ne dvignejo revizije');
    assert.equal(cadAfter.parts.length, cadBefore.parts.length, 'predlogi ne spremenijo kosovnice');
    assert.equal(JSON.stringify(cadAfter.parts), JSON.stringify(cadBefore.parts), 'kosi so nespremenjeni (vključno z ID-ji)');

    const use = (await api('/ai/usage', rok)).data;
    assert(use.tasks >= CASES.length, 'vsa opravila so zabeležena (' + use.tasks + ')');
    console.log(`  jasnih ${ok} · nejasnih ${unclear} · zavrnjenih ${rejected} · vseh ${CASES.length}`);
    console.log(`  poraba za ${CASES.length} predlogov: ${use.by_task.filter((b) => b.task === 'cad.edit').map((b) => b.tasks + ' opravil, ' + b.in_tokens + '+' + b.out_tokens + ' žetonov, ' + b.cost_eur + ' €').join('')}`);
    console.log(`  risba nespremenjena: R${cadAfter.construction.rev}, ${cadAfter.parts.length} kosov, isti ID-ji`);
    console.log('✅ Kakovost predlogov (R11): 20 stavkov, pričakovani izidi se ujemajo; predlogi ne spremenijo risbe.');
  } finally {
    await api('/ai/budget', rok, 'PUT', { values: { limit_tasks: Number(bud0.budget.limit_tasks) } }).catch(() => {});
  }
})().catch((e) => { console.error('ai-kakovost FAIL:', e.message); process.exit(1); });
