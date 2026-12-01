// ── Roksal · 3D scena kot SVG (v3.54) ─────────────────────────────────────
// Isti pogled, iste škatle, isti vrstni red risanja kot `public/quote3d.js`
// (platno v brskalniku). Zakaj SVG in ne slike: A4 ponudba se natisne iz
// brskalnika in vektor ostane oster tudi pri 300 dpi; ni zunanjih knjižnic,
// ni klica v svet. Geometrija pride iz `cad/scene.js` — torej iste revizije,
// iz katere sta narisana 2D risba in razrez. Ta modul samo RIŠE; nič ne
// izračuna po svoje in v model ne piše.
const CAM = { yaw: -0.52, pitch: 0.30 };
const FOCAL_K = 3.2;
const LIGHT = { x: -0.45, y: -0.55, z: 0.7 };

const MAT = { wood: '#b98a5e', alu: '#a3a09b', steel: '#8d8d92', dark: '#3f3f42' };
const FINISH = {
  teak: '#b98a5e',
  antracit: '#57534e',
  rjava: '#7d5238',
};

const r1 = (v) => Math.round(Number(v || 0) * 10) / 10;
const r3 = (v) => Math.round(Number(v || 0) * 1000) / 1000;

function shade(hex, k) {
  const n = parseInt(String(hex).slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * k));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * k));
  const b = Math.min(255, Math.round((n & 255) * k));
  return `rgb(${r},${g},${b})`;
}

// projekcija 1:1 s `quote3d.js`, da je slika v PDF-ju enaka tisti na zaslonu
function makeProject(cam) {
  return (x, y, z) => {
    const ca = Math.cos(cam.yaw); const sa = Math.sin(cam.yaw);
    const xr = x * ca - y * sa;
    const yr = x * sa + y * ca;
    const cp = Math.cos(cam.pitch); const sp = Math.sin(cam.pitch);
    const ys = z * cp - yr * sp;
    const depth = yr * cp + z * sp;
    const f = cam.focal / (cam.focal + depth);
    const s = cam.scale * f;
    return { x: cam.cx + xr * s, y: cam.cy - ys * s, d: depth };
  };
}

/**
 * svgOf(scene, opts)
 *   scene  — { boxes, counts, extent, … } iz cad/scene.js
 *   opts   — { w, h, finish, rev, title }
 * Vrne niz `<svg …>…</svg>` (determinističen: enak vhod = enak izhod).
 */
function svgOf(scene, opts) {
  opts = opts || {};
  const boxes = (scene && Array.isArray(scene.boxes) ? scene.boxes : []).map((b) => ({
    x: Number(b.x) || 0, y: Number(b.y) || 0, z: Number(b.z) || 0,
    w: Number(b.w) || 0, d: Number(b.d) || 0, h: Number(b.h) || 0,
    mat: b.mat || 'wood', l: Number(b.l) || 0,
  }));
  const W = Math.max(120, Math.round(opts.w || 760));
  const H = Math.max(80, Math.round(opts.h || 320));
  const woodColor = FINISH[opts.finish] || FINISH.teak;
  const counts = (scene && scene.counts) || {};

  if (!boxes.length) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`
      + `<rect width="${W}" height="${H}" fill="#faf9f8"/>`
      + `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" `
      + `font-size="13" fill="#78716c">3D predogled ni na voljo — model še ni izdelan.</text></svg>`;
  }

  // središče in radij (kot na platnu)
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  let minZ = Infinity; let maxZ = -Infinity;
  boxes.forEach((b) => {
    minX = Math.min(minX, b.x); maxX = Math.max(maxX, b.x + b.w);
    minY = Math.min(minY, b.y); maxY = Math.max(maxY, b.y + b.d);
    minZ = Math.min(minZ, b.z); maxZ = Math.max(maxZ, b.z + b.h);
  });
  const cx0 = (minX + maxX) / 2; const cy0 = (minY + maxY) / 2; const cz0 = (minZ + maxZ) / 2;
  boxes.forEach((b) => { b.x -= cx0; b.y -= cy0; b.z -= cz0; });
  const radius = 0.5 * Math.sqrt((maxX - minX) ** 2 + (maxY - minY) ** 2 + (maxZ - minZ) ** 2) || 1;
  const hw = (maxX - minX) / 2; const hd = (maxY - minY) / 2; const hh = (maxZ - minZ) / 2;
  const corners = [];
  [-hw, hw].forEach((x) => [-hd, hd].forEach((y) => [-hh, hh].forEach((z) => corners.push([x, y, z]))));

  const cam = { yaw: CAM.yaw, pitch: CAM.pitch, scale: 1, cx: 0, cy: 0, focal: radius * FOCAL_K };
  let project = makeProject(cam);

  // prilagoditev pogleda: model zapolni okvir (enako kot fitView na platnu)
  let pMinX = Infinity; let pMaxX = -Infinity; let pMinY = Infinity; let pMaxY = -Infinity;
  corners.forEach((c) => {
    const q = project(c[0], c[1], c[2]);
    pMinX = Math.min(pMinX, q.x); pMaxX = Math.max(pMaxX, q.x);
    pMinY = Math.min(pMinY, q.y); pMaxY = Math.max(pMaxY, q.y);
  });
  const sw = Math.max(1e-6, pMaxX - pMinX); const sh = Math.max(1e-6, pMaxY - pMinY);
  cam.scale = Math.min((W * 0.88) / sw, (H * 0.78) / sh);
  cam.cx = W / 2 - ((pMinX + pMaxX) / 2) * cam.scale;
  cam.cy = H / 2 - ((pMinY + pMaxY) / 2) * cam.scale;
  if (!Number.isFinite(cam.cx) || !Number.isFinite(cam.cy)) { cam.cx = W / 2; cam.cy = H / 2; }
  project = makeProject(cam);

  const out = [];
  out.push(`<rect width="${W}" height="${H}" fill="#faf9f8"/>`);

  // senca pod konstrukcijo
  const ground = [[-hw, -hd, -hh], [hw, -hd, -hh], [hw, hd, -hh], [-hw, hd, -hh]].map((c) => project(c[0], c[1], c[2]));
  const gx = ground.reduce((a, q) => a + q.x, 0) / ground.length;
  const gy2 = Math.max(...ground.map((q) => q.y));
  const gx1 = Math.min(...ground.map((q) => q.x));
  const gx2 = Math.max(...ground.map((q) => q.x));
  const rx = Math.max(30, (gx2 - gx1) / 2);
  const ry = Math.max(10, Math.min(34, rx * 0.22));
  out.push(`<defs><radialGradient id="rg" cx="50%" cy="50%" r="50%">`
    + '<stop offset="0" stop-color="#1c1917" stop-opacity="0.18"/>'
    + '<stop offset="0.6" stop-color="#1c1917" stop-opacity="0.10"/>'
    + '<stop offset="1" stop-color="#1c1917" stop-opacity="0"/>'
    + '</radialGradient></defs>');
  out.push(`<ellipse cx="${r1(gx)}" cy="${r1(gy2 + 8)}" rx="${r1(rx)}" ry="${r1(ry)}" fill="url(#rg)"/>`);

  // ploskve: hrbtne odrežemo, nato razvrstimo po plasti in globini (kot na platnu)
  const faces = [];
  boxes.forEach((b) => {
    const mat = b.mat === 'wood' ? woodColor : (MAT[b.mat] || MAT.alu);
    const c = [
      [b.x, b.y, b.z], [b.x + b.w, b.y, b.z], [b.x + b.w, b.y + b.d, b.z], [b.x, b.y + b.d, b.z],
      [b.x, b.y, b.z + b.h], [b.x + b.w, b.y, b.z + b.h], [b.x + b.w, b.y + b.d, b.z + b.h], [b.x, b.y + b.d, b.z + b.h],
    ];
    const p = c.map((v) => project(v[0], v[1], v[2]));
    const quads = [
      { idx: [4, 5, 6, 7], n: [0, 0, 1] },
      { idx: [0, 3, 2, 1], n: [0, 0, -1] },
      { idx: [0, 1, 5, 4], n: [0, -1, 0] },
      { idx: [2, 3, 7, 6], n: [0, 1, 0] },
      { idx: [1, 2, 6, 5], n: [1, 0, 0] },
      { idx: [3, 0, 4, 7], n: [-1, 0, 0] },
    ];
    quads.forEach((qd) => {
      const pts = qd.idx.map((k) => p[k]);
      let area = 0;
      for (let k = 0; k < 4; k += 1) {
        const a = pts[k]; const bb = pts[(k + 1) % 4];
        area += a.x * bb.y - bb.x * a.y;
      }
      if (area <= 0) return;
      const depth = (pts[0].d + pts[1].d + pts[2].d + pts[3].d) / 4;
      const lam = Math.max(0, qd.n[0] * LIGHT.x + qd.n[1] * LIGHT.y + qd.n[2] * LIGHT.z);
      const k3 = 0.62 + 0.42 * lam;
      faces.push({ pts, depth, layer: b.l, color: shade(mat, k3), edge: shade(mat, k3 * 0.72) });
    });
  });
  faces.sort((a, b) => (a.layer !== b.layer ? a.layer - b.layer : b.depth - a.depth));
  faces.forEach((f) => {
    const poly = f.pts.map((q) => `${r1(q.x)},${r1(q.y)}`).join(' ');
    out.push(`<polygon points="${poly}" fill="${f.color}" stroke="${f.edge}" stroke-width="0.6"/>`);
  });

  const ext = (scene && scene.extent) || {};
  const label = `3D predogled${opts.title ? ' — ' + String(opts.title) : ''}${opts.rev ? ' (model R' + opts.rev + ')' : ''}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" `
    + `role="img" aria-label="${escapeXml(label)}" `
    + `data-rev="${opts.rev ? Number(opts.rev) : ''}" data-posts="${Number(counts.posts) || 0}" `
    + `data-boards="${Number(counts.boards) || 0}" data-rails="${Number(counts.rails) || 0}" `
    + `data-w="${r3(ext.w)}" data-d="${r3(ext.d)}" data-h="${r3(ext.h)}">`
    + out.join('') + '</svg>';
}

function escapeXml(s) {
  return String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
}

module.exports = { svgOf, FINISH, CAM };
