/* quote3d.js — živi 3D predogled konstrukcije za stranko.
   Iz istih parametrov kot Delavnica (sistem, dolžina, višina, razmik, deska, reža)
   sestavi telo iz škatel v metrih, ga projicira in izriše na canvas.
   Brez zunanjih knjižnic — deluje tudi v predogledu brez omrežja.              */
(function () {
  'use strict';

  var FINISH = {
    teak: { label: 'Teak', wood: '#b98a5e' },
    antracit: { label: 'Antracit', wood: '#57534e' },
    rjava: { label: 'Rjava', wood: '#7d5238' },
  };
  var MAT = {
    wood: '#b98a5e',
    alu: '#a3a09b',
    steel: '#8d8d92',
    dark: '#3f3f42',
  };

  // ── geometrija ───────────────────────────────────────────────────────────
  function build(m) {
    var system = m.system || 'ograja';
    var L = Math.max(0.5, (Number(m.length_cm) || 100) / 100);   // m
    var H = Math.max(0.4, (Number(m.height_cm) || 110) / 100);   // m (višina ali globina)
    var S = Math.max(0.4, (Number(m.post_spacing) || 120) / 100); // m
    var post = Math.max(0.03, (Number(m.post_size) || 68) / 1000); // m
    var bw = Math.max(0.04, (Number(m.board_w) || 140) / 1000);   // m
    var gap = Math.max(0, (Number(m.board_gap) || 8) / 1000);     // m
    var vertical = m.board_dir === 'pokoncno';
    var B = [];
    var counts = { posts: 0, boards: 0, joists: 0 };
    var box = function (x, y, z, w, d, h, mat, layer) {
      B.push({ x: x, y: y, z: z, w: w, d: d, h: h, mat: mat, l: layer === undefined ? 0 : layer });
    };

    if (system === 'ograja') {
      var n = Math.max(1, Math.ceil(L / S));
      var step = L / n;
      var postW = Math.max(post, 0.05);
      var t = 0.02;                        // debelina deske
      var topRail = 0.06, botRail = 0.04;
      var clearH = Math.max(0.2, H - topRail - botRail);
      // stebri
      for (var i = 0; i <= n; i++) {
        var px = -L / 2 + i * step;
        box(px - postW / 2, -postW / 2, 0, postW, postW, H, 'alu', 0);
        box(px - postW / 2 - 0.01, -postW / 2 - 0.01, H, postW + 0.02, postW + 0.02, 0.02, 'dark', 1); // kapica
        counts.posts++;
      }
      // letve (zgoraj/spodaj) po celotni dolžini
      box(-L / 2, -0.03, H - topRail, L, 0.06, topRail, 'alu', 1);
      box(-L / 2, -0.02, botRail, L, 0.04, botRail, 'alu', 1);
      if (!vertical) {
        var rows = Math.max(1, Math.floor((clearH + gap) / (bw + gap)));
        for (var r = 0; r < rows; r++) {
          var z = botRail + 0.01 + r * (bw + gap);
          for (var f = 0; f < n; f++) {
            var cx = -L / 2 + f * step + step / 2;
            box(cx - (step - postW) / 2 + 0.005, -t / 2, z, Math.max(0.05, step - postW - 0.01), t, bw, 'wood', 2);
            counts.boards++;
          }
        }
      } else {
        var cols = Math.max(1, Math.floor((L + gap) / (bw + gap)));
        for (var c = 0; c < cols; c++) {
          box(-L / 2 + c * (bw + gap) + 0.004, -t / 2, botRail + 0.01, bw, t, clearH, 'wood', 2);
          counts.boards++;
        }
      }
    } else if (system === 'terasa' || system === 'napusc') {
      var depth = Math.max(0.6, H);
      var jS = Math.max(0.2, S);
      var jCount = Math.max(2, Math.floor(depth / jS) + 1);
      var deckZ = system === 'napusc' ? 2.45 : 0.32;
      var bt = 0.03;
      // nosilci
      for (var j = 0; j < jCount; j++) {
        var jy = -depth / 2 + (j * depth) / (jCount - 1);
        box(-L / 2, jy - 0.03, deckZ - 0.11, L, 0.06, 0.11, 'alu', 0);
        counts.joists++;
      }
      // obodni nosilec + noge
      box(-L / 2, -depth / 2 - 0.03, deckZ - 0.11, 0.06, depth + 0.06, 0.11, 'alu', 0);
      box(L / 2 - 0.06, -depth / 2 - 0.03, deckZ - 0.11, 0.06, depth + 0.06, 0.11, 'alu', 0);
      if (system !== 'napusc') {
        [[-L / 2 + 0.06, -depth / 2 + 0.06], [L / 2 - 0.06, -depth / 2 + 0.06],
         [-L / 2 + 0.06, depth / 2 - 0.06], [L / 2 - 0.06, depth / 2 - 0.06]].forEach(function (p) {
          box(p[0] - 0.05, p[1] - 0.05, 0, 0.1, 0.1, deckZ - 0.11, 'dark', 0);
          counts.posts++;
        });
      } else {
        // stebri napušča na eni strani
        var nC = Math.max(2, Math.round(L / 3));
        for (var k = 0; k < nC; k++) {
          var nx = -L / 2 + (k * L) / (nC - 1);
          box(nx - 0.06, depth / 2 - 0.12, 0, 0.12, 0.12, deckZ - 0.11, 'dark', 0);
          counts.posts++;
        }
      }
      // deske
      var rowsD = Math.max(1, Math.floor((depth + gap) / (bw + gap)));
      for (var rr = 0; rr < rowsD; rr++) {
        box(-L / 2, -depth / 2 + rr * (bw + gap), deckZ, L, bw, bt, 'wood', 1);
        counts.boards++;
      }
    } else {
      // fasada / pregradna stena (navpična ravnina)
      var wallH = Math.max(0.5, H);
      var profW = 0.04;
      var profCount = Math.max(2, Math.ceil(L / Math.max(0.4, S)) + 1);
      for (var q = 0; q < profCount; q++) {
        var ax = -L / 2 + (q * L) / (profCount - 1);
        box(ax - profW / 2, 0, 0, profW, 0.05, wallH, 'alu', 0);
      }
      // osnovni in zaključni profil (vizualno »sedi« na tleh)
      box(-L / 2, -0.03, 0, L, 0.07, 0.04, 'dark', 0);
      box(-L / 2, -0.03, wallH - 0.04, L, 0.07, 0.04, 'dark', 0);
      if (vertical !== false) {
        var colsW = Math.max(1, Math.floor((L + gap) / (bw + gap)));
        for (var cw = 0; cw < colsW; cw++) {
          box(-L / 2 + cw * (bw + gap), -0.03, 0.02, bw, 0.022, wallH - 0.04, 'wood', 1);
          counts.boards++;
        }
      } else {
        var rowsW = Math.max(1, Math.floor((wallH + gap) / (bw + gap)));
        for (var rw = 0; rw < rowsW; rw++) {
          box(-L / 2, -0.03, 0.02 + rw * (bw + gap), L, 0.022, bw, 'wood', 1);
          counts.boards++;
        }
      }
      counts.posts = profCount;
    }
    return { boxes: B, counts: counts, system: system, L: L, H: H };
  }

  // ── projekcija ───────────────────────────────────────────────────────────
  function makeCam(w, h, radius) {
    return {
      yaw: -0.52, pitch: 0.30,
      zoom: 1,
      scale: Math.min(w, h) * 0.42 / radius,
      cx: w / 2, cy: h / 2 + h * 0.04,
      focal: radius * 3.2,
    };
  }

  function project(x, y, z, cam) {
    var ca = Math.cos(cam.yaw), sa = Math.sin(cam.yaw);
    var xr = x * ca - y * sa;
    var yr = x * sa + y * ca;
    var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    var ys = z * cp - yr * sp;
    var depth = yr * cp + z * sp;
    var f = cam.focal / (cam.focal + depth);
    var s = cam.scale * cam.zoom * f;
    return { x: cam.cx + xr * s, y: cam.cy - ys * s, d: depth };
  }

  function shade(hex, k) {
    var n = parseInt(hex.slice(1), 16);
    var r = Math.min(255, Math.round(((n >> 16) & 255) * k));
    var g = Math.min(255, Math.round(((n >> 8) & 255) * k));
    var b = Math.min(255, Math.round((n & 255) * k));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  // ── risanje ──────────────────────────────────────────────────────────────
  // `mountGeo` izriše ŽE SESTAVLJENE škatle. Tako se 3D lahko napolni iz modela
  // (F2: `GET /api/cad/:id/scene`), kjer geometrijo sestavi isti generator kot
  // 2D risbo — brskalnik je samo risalnik, ne druga formula.
  function mountGeo(canvas, geo, opts) {
    opts = opts || {};
    var ctx = canvas.getContext('2d');
    var woodColor = (opts.finish && FINISH[opts.finish] ? FINISH[opts.finish] : FINISH.teak).wood;
    var size = { w: 0, h: 0 };
    var radius = 1;

    // središče in radij
    (function () {
      var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
      geo.boxes.forEach(function (b) {
        minX = Math.min(minX, b.x); maxX = Math.max(maxX, b.x + b.w);
        minY = Math.min(minY, b.y); maxY = Math.max(maxY, b.y + b.d);
        minZ = Math.min(minZ, b.z); maxZ = Math.max(maxZ, b.z + b.h);
      });
      var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, cz = (minZ + maxZ) / 2;
      geo.boxes.forEach(function (b) { b.x -= cx; b.y -= cy; b.z -= cz; });
      radius = 0.5 * Math.sqrt(Math.pow(maxX - minX, 2) + Math.pow(maxY - minY, 2) + Math.pow(maxZ - minZ, 2)) || 1;
      var hw = (maxX - minX) / 2, hd = (maxY - minY) / 2, hh = (maxZ - minZ) / 2;
      geo.corners = [];
      [-hw, hw].forEach(function (x) {
        [-hd, hd].forEach(function (y) {
          [-hh, hh].forEach(function (z) { geo.corners.push([x, y, z]); });
        });
      });
      geo.ground = [[-hw, -hd, -hh], [hw, -hd, -hh], [hw, hd, -hh], [-hw, hd, -hh]];
      geo.extent = { w: maxX - minX, d: maxY - minY, h: maxZ - minZ };
    })();

    var cam = makeCam(canvas.clientWidth || 640, canvas.clientHeight || 300, radius);
    var auto = opts.auto !== false;
    var drag = false, lastX = 0, lastY = 0, idleAt = 0, raf = 0, running = true;

    // prilagodi povečavo in sredino tako, da model zapolni platno
    function fitView(w, h) {
      var sc = cam.scale, zm = cam.zoom, cx = cam.cx, cy = cam.cy;
      cam.scale = 1; cam.zoom = 1; cam.cx = 0; cam.cy = 0;
      var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      geo.corners.forEach(function (c) {
        var q = project(c[0], c[1], c[2], cam);
        if (q.x < minX) minX = q.x;
        if (q.x > maxX) maxX = q.x;
        if (q.y < minY) minY = q.y;
        if (q.y > maxY) maxY = q.y;
      });
      var sw = Math.max(1e-6, maxX - minX), sh = Math.max(1e-6, maxY - minY);
      cam.scale = Math.min((w * 0.88) / sw, (h * 0.84) / sh);
      cam.cx = w / 2 - ((minX + maxX) / 2) * cam.scale;
      cam.cy = h / 2 - ((minY + maxY) / 2) * cam.scale;
      if (!isFinite(cam.cx) || !isFinite(cam.cy)) { cam.cx = w / 2; cam.cy = h / 2; }
      cam.zoom = 1;
      return { sc: sc, zm: zm, cx: cx, cy: cy };
    }

    function resize() {
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      var w = canvas.clientWidth || 640;
      var h = canvas.clientHeight || 300;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      size = { w: w, h: h };
      fitView(w, h);
      draw();
    }

    function draw() {
      var w = size.w, h = size.h;
      ctx.clearRect(0, 0, w, h);

      // senca pod konstrukcijo (iz tlorisa)
      var gp = geo.ground.map(function (c) { return project(c[0], c[1], c[2], cam); });
      var gx = gp.reduce(function (a, q) { return a + q.x; }, 0) / gp.length;
      var gy = gp.reduce(function (a, q) { return a + q.y; }, 0) / gp.length;
      var gx1 = Math.min.apply(null, gp.map(function (q) { return q.x; }));
      var gx2 = Math.max.apply(null, gp.map(function (q) { return q.x; }));
      var gy2 = Math.max.apply(null, gp.map(function (q) { return q.y; }));
      var rx = Math.max(30, (gx2 - gx1) / 2), ry = Math.max(10, Math.min(34, rx * 0.22));
      var g = ctx.createRadialGradient(gx, gy2 + 8, 4, gx, gy2 + 8, rx);
      g.addColorStop(0, 'rgba(28,25,23,.18)');
      g.addColorStop(0.6, 'rgba(28,25,23,.10)');
      g.addColorStop(1, 'rgba(28,25,23,0)');
      ctx.save();
      ctx.translate(gx, gy2 + 8);
      ctx.scale(1, ry / rx);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.restore();
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(gx, gy2 + 8, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      var faces = [];
      var L = { x: -0.45, y: -0.55, z: 0.7 }; // svetloba

      for (var i = 0; i < geo.boxes.length; i++) {
        var b = geo.boxes[i];
        var mat = b.mat === 'wood' ? woodColor : MAT[b.mat] || MAT.alu;
        var c = [
          [b.x, b.y, b.z], [b.x + b.w, b.y, b.z], [b.x + b.w, b.y + b.d, b.z], [b.x, b.y + b.d, b.z],
          [b.x, b.y, b.z + b.h], [b.x + b.w, b.y, b.z + b.h], [b.x + b.w, b.y + b.d, b.z + b.h], [b.x, b.y + b.d, b.z + b.h],
        ];
        var p = c.map(function (v) { return project(v[0], v[1], v[2], cam); });
        var quads = [
          { idx: [4, 5, 6, 7], n: [0, 0, 1] },   // zgoraj
          { idx: [0, 3, 2, 1], n: [0, 0, -1] },  // spodaj
          { idx: [0, 1, 5, 4], n: [0, -1, 0] },  // spredaj
          { idx: [2, 3, 7, 6], n: [0, 1, 0] },   // zadaj
          { idx: [1, 2, 6, 5], n: [1, 0, 0] },   // desno
          { idx: [3, 0, 4, 7], n: [-1, 0, 0] },  // levo
        ];
        for (var qi = 0; qi < quads.length; qi++) {
          var qd = quads[qi];
          var pts = qd.idx.map(function (k) { return p[k]; });
          // backface culling po predznačeni ploščini
          var area = 0;
          for (var k2 = 0; k2 < 4; k2++) {
            var a = pts[k2], bb = pts[(k2 + 1) % 4];
            area += a.x * bb.y - bb.x * a.y;
          }
          if (area <= 0) continue;
          var depth = (pts[0].d + pts[1].d + pts[2].d + pts[3].d) / 4;
          var lam = Math.max(0, qd.n[0] * L.x + qd.n[1] * L.y + qd.n[2] * L.z);
          var k3 = 0.62 + 0.42 * lam;
          faces.push({ pts: pts, depth: depth, layer: b.l || 0, color: shade(mat, k3), edge: shade(mat, k3 * 0.72) });
        }
      }
      faces.sort(function (a, b) { return a.layer !== b.layer ? a.layer - b.layer : b.depth - a.depth; });
      for (var fi = 0; fi < faces.length; fi++) {
        var f = faces[fi];
        ctx.beginPath();
        ctx.moveTo(f.pts[0].x, f.pts[0].y);
        for (var pi = 1; pi < 4; pi++) ctx.lineTo(f.pts[pi].x, f.pts[pi].y);
        ctx.closePath();
        ctx.fillStyle = f.color;
        ctx.fill();
        ctx.strokeStyle = f.edge;
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }
    }

    function loop(t) {
      if (!running) return;
      if (canvas.isConnected === false) { running = false; cancelAnimationFrame(raf); return; }
      if (auto && !drag && t - idleAt > 1600) {
        cam.yaw += 0.0035;
        draw();
      }
      raf = requestAnimationFrame(loop);
    }

    // ── interakcija ──
    canvas.addEventListener('pointerdown', function (e) {
      drag = true;
      lastX = e.clientX; lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = 'grabbing';
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag) return;
      cam.yaw += (e.clientX - lastX) * 0.008;
      cam.pitch = Math.max(0.06, Math.min(0.95, cam.pitch + (e.clientY - lastY) * 0.005));
      lastX = e.clientX; lastY = e.clientY;
      idleAt = performance.now();
      draw();
    });
    var stop = function () {
      drag = false;
      canvas.style.cursor = 'grab';
      idleAt = performance.now();
    };
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      cam.zoom = Math.max(0.55, Math.min(2.4, cam.zoom * (e.deltaY > 0 ? 0.92 : 1.08)));
      idleAt = performance.now();
      draw();
    }, { passive: false });

    window.addEventListener('resize', resize);
    canvas.style.cursor = 'grab';

    var api = {
      info: geo.counts,
      reset: function () {
        cam.yaw = -0.52; cam.pitch = 0.30;
        fitView(size.w, size.h);
        draw();
      },
      toggle: function (on) { auto = on === undefined ? !auto : on; idleAt = 0; return auto; },
      setFinish: function (f) {
        woodColor = (FINISH[f] || FINISH.teak).wood;
        draw();
      },
      destroy: function () { running = false; cancelAnimationFrame(raf); },
    };

    resize();
    raf = requestAnimationFrame(loop);
    return api;
  }

  // 3D iz parametrov risbe (kot doslej, za samostojno različico in rezervo)
  function mount(canvas, model, opts) {
    return mountGeo(canvas, build(model), opts);
  }

  // 3D iz škatel modela: scena pride s strežnika, kjer je sestavljena iz iste
  // revizije kot 2D risba. Škatle prekopiramo, ker `mountGeo` jih premakne v
  // središče (in bi drugi prikaz iste scene kazal premaknjeno).
  function mountBoxes(canvas, boxes, opts) {
    opts = opts || {};
    var list = (boxes || []).map(function (b) {
      return { x: b.x, y: b.y, z: b.z, w: b.w, d: b.d, h: b.h, mat: b.mat, l: b.l || 0 };
    });
    return mountGeo(canvas, { boxes: list, counts: opts.counts || {} }, opts);
  }

  window.Quote3D = { mount: mount, mountBoxes: mountBoxes, finishes: FINISH, build: build };
})();
