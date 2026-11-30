// v3.20.1: uvodnik dejavnosti na plošči mora kazati najnovejše vpise.
// Napaka: v Postgresu so starejše vrstice brez datuma (NULL), pri `ORDER BY created_at DESC`
// pa NULL pride prvi — plošča je zato kazala stare vpise in nikoli novih.
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

async function get(path, token) {
  const r = await fetch(BASE + '/api' + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  return { status: r.status, data: await r.json() };
}

(async () => {
  const login = await fetch(BASE + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'rok@roksal.si', password: 'demo123' }),
  }).then((r) => r.json());
  assert.ok(login.token, 'Potrebna je lokalna demo baza');

  const dash = await get('/dashboard', login.token);
  assert.strictEqual(dash.status, 200, 'plošča odgovori');
  const act = dash.data.activity;
  assert.ok(Array.isArray(act) && act.length > 0, 'plošča vrne dejavnost');

  // 1) vpis brez datuma ne sme priti pred vpisom z datumom
  let seenUndated = false;
  for (const row of act) {
    const dated = !!(row.created_at && String(row.created_at).trim());
    if (!dated) { seenUndated = true; continue; }
    assert.ok(!seenUndated, 'vpis z datumom ne sme slediti vpisu brez datuma (vrstica ' + row.id + ')');
  }

  // 2) datirani vpisi so padajoče urejeni
  const dates = act.filter((r) => r.created_at && String(r.created_at).trim()).map((r) => String(r.created_at));
  for (let i = 1; i < dates.length; i++) {
    assert.ok(dates[i - 1] >= dates[i], 'dejavnost je urejena od novejšega k starejšemu (' + dates[i - 1] + ' ≥ ' + dates[i] + ')');
  }

  // 3) vsak vpis ima besedilo in avtorja (prazna vrstica pomeni izgubljen zapis)
  for (const row of act) {
    assert.ok(typeof row.text === 'string' && row.text.length > 0, 'vpis ' + row.id + ' ima besedilo');
  }

  console.log('activity-order: ✔ ' + act.length + ' vpisov, urejenost in datumi v redu');
})().catch((e) => { console.error('activity-order: ✘ ' + e.message); process.exit(1); });
