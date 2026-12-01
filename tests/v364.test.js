// v3.64: oris (L/U) tudi v kanoničnem modelu in v 3D sceni.
//
// Prej sta 3D scenа in model (`cad/canon`) poznala le pravokotnik: za L-teraso
// 8,25 m² sta narisala 12 m² desk in 33 m nosilcev (polna plošča), razrez pa je
// bil že po tlorisu. Zdaj so v modelu `area_m2` + `outline`, scena pa riše
// nosilce in deske samo tam, kjer v orisu res ležijo.
const assert = require('assert');
const canon = require('../cad/canon');
const { sceneOf } = require('../cad/scene');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const near = (a, b, eps = 0.02) => Math.abs(a - b) < eps;
const L = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 150 }, { x: 150, y: 150 }, { x: 150, y: 300 }, { x: 0, y: 300 }];
const RECT = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }];
const BASE_D = { id: 1, title: 'terasa', system: 'terasa', length_cm: 400, height_cm: 300,
  post_spacing: 40, post_size: 40, board_w: 150, board_gap: 5, board_dir: 'vzdolz', status: 'osnutek', rev: 1 };

const blockArea = (boxes, mat) => boxes.filter((b) => b.mat === mat).reduce((a, b) => a + b.w * b.d, 0);
const boxLen = (boxes, mat) => boxes.filter((b) => b.mat === mat).reduce((a, b) => a + Math.max(b.d, b.h), 0);

(async () => {
  // ── 1. L-terasa: model + 3D ─────────────────────────────────────────────
  const builtL = canon.build({ ...BASE_D, outline: L });
  assert.equal(builtL.summary.outline_points, 6, 'model pozna 6 točk orisa: ' + builtL.summary.outline_points);
  assert(near(builtL.summary.area_m2, 8.25), 'model: površina 8,25 m² (prej 12): ' + builtL.summary.area_m2);
  assert(near(builtL.summary.area_rect_m2, 12), 'model: očrtano 12 m² zapisano');
  assert(near(builtL.summary.board_m, 53.5), 'model: 53,50 m desk (prej 76): ' + builtL.summary.board_m);
  assert(near(builtL.summary.joist_m, 22.5), 'model: 22,50 m nosilcev (prej 33): ' + builtL.summary.joist_m);
  const paramsL = JSON.parse(builtL.construction.params_json);
  assert.equal(paramsL.outline.length, 6, 'oris je del params_json (3D bere iz njega): ' + paramsL.outline.length);
  assert(near(Number(paramsL.area_m2), 8.25), 'površina je del params_json: ' + paramsL.area_m2);

  const scL = sceneOf(paramsL);
  assert(near(blockArea(scL.boxes, 'wood'), 8.02, 0.05), '3D: deske pokrijejo 8,02 m² (prej 11,40): ' + blockArea(scL.boxes, 'wood').toFixed(2));
  assert(near(boxLen(scL.boxes, 'alu'), 22.5, 0.05), '3D: nosilci 22,50 m (prej 33): ' + boxLen(scL.boxes, 'alu').toFixed(2));
  assert.equal(scL.counts.joists, 11, '3D: 11 vrst nosilcev (vsaka po svojem odseku): ' + scL.counts.joists);
  assert.equal(scL.counts.boards, 19, '3D: 19 vrst desk: ' + scL.counts.boards);
  assert(near(scL.extent.w, 4.04) && near(scL.extent.d, 3), '3D: tloris 4,04 × 3,00 m: ' + JSON.stringify(scL.extent));
  assert(scL.boxes.length < 40, '3D: ni polne plošče (30 škatel): ' + scL.boxes.length);

  // ── 2. pravokotnik ostane enak ──────────────────────────────────────────
  const builtR = canon.build({ ...BASE_D, outline: RECT });
  assert(near(builtR.summary.area_m2, 12) && near(builtR.summary.board_m, 76) && near(builtR.summary.joist_m, 33),
    'pravokotnik: 12 m² / 76 m desk / 33 m nosilcev: ' + JSON.stringify(builtR.summary));
  const scR = sceneOf(JSON.parse(builtR.construction.params_json));
  assert(near(blockArea(scR.boxes, 'wood'), 11.4, 0.05), '3D pravokotnik: 11,40 m² desk');
  assert(near(boxLen(scR.boxes, 'alu'), 33, 0.05), '3D pravokotnik: 33 m nosilcev');

  // ── 3. brez orisa: nosilci popravljeni (16,5 → 33 m) ────────────────────
  const builtN = canon.build({ ...BASE_D, outline: [] });
  assert(near(builtN.summary.joist_m, 33), 'načrt brez orisa: 33 m nosilcev (prej 16,5 m — kosi so se delili namesto sešteli): ' + builtN.summary.joist_m);
  assert.equal(builtN.summary.outline_points, 0, 'brez orisa ni točk');

  // ── 4. hash: enak vhod enak hash, drug oris drug hash ───────────────────
  const h1 = canon.build({ ...BASE_D, outline: L }).construction.hash;
  const h2 = canon.build({ ...BASE_D, outline: L }).construction.hash;
  const h3 = canon.build({ ...BASE_D, outline: L.slice(0, 5) }).construction.hash;
  assert.equal(h1, h2, 'isti vhod → isti hash');
  assert.notEqual(h1, h3, 'spremenjen oris → nov hash (model se posodobi)');

  // ── 5. shranjen načrt (HTTP) vrne isti model ────────────────────────────
  const token = (await (await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'rok@roksal.si', password: 'demo123' }),
  })).json()).token;
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
  let id = null;
  try {
    const saved = await (await fetch(BASE + '/api/drawings', {
      method: 'POST', headers: H, body: JSON.stringify({
        title: 'v364 L terasa', system: 'terasa', project_id: 5, length_cm: 400, height_cm: 300,
        post_spacing: 40, post_size: 40, board_w: 150, board_gap: 5, board_dir: 'vzdolz', status: 'osnutek',
        segments: JSON.stringify([]), outline: JSON.stringify(L), area_m2: 8.25,
      }),
    })).json();
    id = saved.id;
    assert(id, 'načrt je shranjen prek API');
    assert.equal((saved.outline || []).length, 6, 'API vrne oris kot seznam (ne besedilo): ' + (saved.outline || []).length);
    const row = (await (await fetch(BASE + '/api/drawings/' + id, { headers: H })).json());
    const built = canon.build(row);
    assert(near(built.summary.area_m2, 8.25) && near(built.summary.joist_m, 22.5) && near(built.summary.board_m, 53.5),
      'shranjen načrt da isti model: ' + JSON.stringify(built.summary));
    const sc = sceneOf(JSON.parse(built.construction.params_json));
    assert(near(blockArea(sc.boxes, 'wood'), 8.02, 0.05) && near(boxLen(sc.boxes, 'alu'), 22.5, 0.05), 'shranjen načrt da isto 3D');
  } finally {
    if (id) await fetch(BASE + '/api/drawings/' + id, { method: 'DELETE', headers: H }).catch(() => {});
  }

  console.log('  L-terasa: model 12 → 8,25 m² · 76 → 53,50 m desk · 33 → 22,50 m nosilcev');
  console.log('  3D: deske 11,40 → 8,02 m² · nosilci 33 → 22,50 m · 30 škatel (ne polna plošča)');
  console.log('  pravokotnik ostane 12 m² / 76 m / 33 m; načrt brez orisa popravljen 16,5 → 33 m');
  console.log('✅ v3.64: 3D in kanonični model rišeta L/U teraso po izmerjenem tlorisu.');
})().catch((e) => { console.error('❌', e); process.exit(1); });
