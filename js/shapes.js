/* ==========================================================================
   SHAPES — light background drawings for the five home scenes
   --------------------------------------------------------------------------
   One canvas per scene, drawn only while that scene is on screen.
   Each scene has its own shape language:
     Projects : airflow lines bend near the pointer, airfoil outlines float,
                click sends a gust ripple
     About Me : timeline line, dots and rings draw in; pointer pulls the dots
     YouTube  : play triangles and rounded cards drift; near = green fill,
                click pops them
     Hobbies  : pitch lines, chess squares and colour circles rotate in;
                the pointer parts them
     Links    : nodes and links draw in; pointer lights the nearest node
   Canvas pixels are capped at 1.25. No layout reads in scroll handlers.
   Reduced motion: one calm still drawing. Mobile draws fewer shapes.
   ========================================================================== */
(function () {
  'use strict';
  if (document.body.getAttribute('data-page') !== 'home') return;

  var scenes = Array.prototype.slice.call(document.querySelectorAll('.scene'));
  if (!scenes.length) return;
  var reducedMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  function isReduced() { return reducedMQ.matches; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function rgba(hex, a) {
    var h = String(hex || '#363635').replace('#', '');
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    return 'rgba(' + parseInt(h.slice(0, 2), 16) + ',' + parseInt(h.slice(2, 4), 16) + ',' + parseInt(h.slice(4, 6), 16) + ',' + a.toFixed(3) + ')';
  }
  function palette() {
    var p = window.AkifTheme ? window.AkifTheme.palette() : { ink: '#363635', green: '#81E979' };
    return p;
  }
  function rnd(seed) {
    var x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  var W = Math.max(320, window.innerWidth);
  var H = Math.max(420, window.innerHeight);
  var dpr = Math.min(window.devicePixelRatio || 1, 1.25);
  var mobile = W <= 760;
  var state = { scrollY: window.scrollY || 0, px: -9999, py: -9999, t: 0, last: 0 };
  var items = [];

  function setupScene(el, i) {
    var cv = document.createElement('canvas');
    cv.className = 'scene__bg';
    cv.setAttribute('aria-hidden', 'true');
    el.insertBefore(cv, el.firstChild);
    var item = {
      el: el, key: el.getAttribute('data-scene'), cv: cv,
      ctx: cv.getContext('2d'), w: 1, h: 1, top: 0, visible: false,
      gust: null, pops: [], nearNode: -1, nodes: [], edges: [], shapes: [],
      appear: 0
    };
    if (item.key === 'links') {
      var count = mobile ? 9 : 15;
      for (var n = 0; n < count; n++) {
        item.nodes.push({ x: 0.12 + rnd(n + 3) * 0.76, y: 0.16 + rnd(n + 17) * 0.68, r: 3 + rnd(n + 9) * 4, ph: rnd(n + 31) * 6.28 });
      }
      for (var a = 0; a < count; a++) {
        for (var b = a + 1; b < count; b++) {
          var dx = item.nodes[a].x - item.nodes[b].x, dy = item.nodes[a].y - item.nodes[b].y;
          if (Math.sqrt(dx * dx + dy * dy) < 0.32) item.edges.push({ a: a, b: b, d: rnd(a * 7 + b) * 0.4 });
        }
      }
    }
    return item;
  }
  scenes.forEach(function (el, i) { items.push(setupScene(el, i)); });

  function measure() {
    W = Math.max(320, window.innerWidth);
    H = Math.max(420, window.innerHeight);
    mobile = W <= 760;
    dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    items.forEach(function (it) {
      var r = it.el.getBoundingClientRect();
      it.w = Math.max(1, Math.round(r.width));
      it.h = Math.max(1, Math.round(r.height));
      it.top = r.top + state.scrollY;
      var pw = Math.round(it.w * dpr), ph = Math.round(it.h * dpr);
      if (it.cv.width !== pw || it.cv.height !== ph) { it.cv.width = pw; it.cv.height = ph; }
      it.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    });
    if (isReduced()) drawStill();
  }

  function ease(t) { return 1 - Math.pow(1 - clamp(t, 0, 1), 3); }

  /* ---------- Projects: flow lines, airfoils, gust ripple ---------- */
  function drawProjects(it, ctx, w, h, t, appear, px, py, pal) {
    var ink = pal.ink, green = pal.green;
    var lineCount = mobile ? 9 : 15;
    ctx.lineWidth = 1.1;
    for (var i = 0; i < lineCount; i++) {
      var baseY = h * (0.1 + (i / (lineCount - 1)) * 0.8);
      ctx.beginPath();
      for (var x = -20; x <= w + 20; x += mobile ? 26 : 18) {
        var y = baseY + Math.sin(x * 0.006 + t * 0.35 + i * 0.7) * (mobile ? 8 : 13);
        var dx = x - px, dy = baseY - py;
        var d2 = dx * dx + dy * dy;
        var k = Math.exp(-d2 / 26000);
        var side = py < baseY ? 1 : -1;
        y += side * k * (mobile ? 26 : 44);
        if (it.gust) {
          var age = (t - it.gust.t) * 0.95;
          var gd = Math.sqrt((x - it.gust.x) * (x - it.gust.x) + (baseY + side * 20 - it.gust.y) * (baseY + side * 20 - it.gust.y));
          if (age > 0 && age < 0.75) {
            var ring = Math.exp(-Math.pow((gd - age * 380) / 46, 2));
            y += side * ring * 22 * (1 - age / 0.75);
          }
        }
        var py2 = baseY + (y - baseY) * 0.55 + (baseY - h * 0.5) * (1 - appear) * 0.35;
        if (x === -20) ctx.moveTo(x, py2); else ctx.lineTo(x, py2);
      }
      ctx.strokeStyle = rgba(i % 4 === 0 ? green : ink, (i % 4 === 0 ? 0.30 : 0.16) * (0.4 + appear * 0.6));
      ctx.stroke();
    }
    // Floating airfoil outlines.
    var foils = mobile ? 4 : 7;
    for (var f = 0; f < foils; f++) {
      var fx = w * (0.12 + rnd(f + 2) * 0.78) + Math.sin(t * 0.22 + f) * 18;
      var fy = h * (0.16 + rnd(f + 11) * 0.7) + Math.cos(t * 0.3 + f * 1.7) * 12;
      var size = (mobile ? 32 : 44) + rnd(f + 5) * (mobile ? 24 : 42);
      var near = clamp(1 - Math.sqrt((fx - px) * (fx - px) + (fy - py) * (fy - py)) / 220, 0, 1);
      var rot = (rnd(f + 4) - 0.5) * 0.5 + Math.sin(t * 0.2 + f) * 0.12;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(-size, 0);
      ctx.bezierCurveTo(-size * 0.35, -size * 0.48, size * 0.55, -size * 0.34, size, 0);
      ctx.bezierCurveTo(size * 0.45, size * 0.22, -size * 0.25, size * 0.22, -size, 0);
      ctx.strokeStyle = near > 0.05 ? rgba(green, 0.45 + near * 0.4) : rgba(ink, 0.22 * (0.5 + appear * 0.5));
      ctx.lineWidth = 1.2 + near * 1.2;
      ctx.stroke();
      ctx.restore();
    }
    if (it.gust) {
      var age2 = (t - it.gust.t) * 0.95;
      if (age2 > 0.8) it.gust = null;
      else if (age2 > 0) {
        ctx.beginPath();
        ctx.arc(it.gust.x, it.gust.y, 8 + age2 * 210, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(green, 0.55 * (1 - age2 / 0.8));
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  /* ---------- About: timeline dots and rings; pointer magnet ---------- */
  function drawAbout(it, ctx, w, h, t, appear, px, py, pal) {
    var ink = pal.ink, green = pal.green;
    var y0 = h * 0.78;
    var pad = w * (mobile ? 0.1 : 0.09);
    var x0 = pad, x1 = w - pad;
    var count = mobile ? 6 : 9;
    var drawProg = ease(appear * 1.05);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + (x1 - x0) * drawProg, y0);
    ctx.strokeStyle = rgba(ink, 0.24);
    ctx.stroke();
    for (var i = 0; i < count; i++) {
      var u = i / (count - 1);
      var local = clamp((appear - i * 0.055) / 0.45, 0, 1);
      if (local <= 0.001) continue;
      var bx = x0 + (x1 - x0) * u;
      var by = y0 + Math.sin(t * 0.55 + i * 1.1) * 7;
      var dx = px - bx, dy = py - by;
      var dist = Math.sqrt(dx * dx + dy * dy);
      var mag = clamp(1 - dist / 210, 0, 1);
      var ox = (dx / (dist || 1)) * mag * 26;
      var oy = (dy / (dist || 1)) * mag * 26;
      var cx = bx + ox, cy = by + oy;
      var e = ease(local);
      var rad = (mobile ? 4 : 5) + (i % 3 === 0 ? 2 : 0);
      if (i % 2 === 0) {
        var rr = (12 + ((t * 14 + i * 9) % 34)) * e;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(mag > 0.1 ? green : ink, (0.22 + mag * 0.35) * (1 - rr / 52));
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, rad * e, 0, Math.PI * 2);
      ctx.fillStyle = mag > 0.12 ? rgba(green, 0.55 + mag * 0.4) : rgba(ink, 0.42);
      ctx.fill();
      ctx.strokeStyle = rgba(ink, 0.4);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  /* ---------- YouTube: drifting triangles and rounded cards ---------- */
  function seedShapes(it) {
    if (it.shapes.length) return;
    var tri = mobile ? 5 : 9, box = mobile ? 4 : 7;
    for (var i = 0; i < tri + box; i++) {
      it.shapes.push({
        type: i < tri ? 'tri' : 'box',
        x: rnd(i + 1), y: rnd(i + 21),
        vx: (rnd(i + 5) - 0.5) * 0.018, vy: (rnd(i + 8) - 0.5) * 0.014,
        size: (i < tri ? 18 : 26) + rnd(i + 12) * (mobile ? 18 : 30),
        rot: (rnd(i + 14) - 0.5) * 0.8, ph: rnd(i + 30) * 6.28, popAt: -1
      });
    }
  }
  function drawYoutube(it, ctx, w, h, t, appear, px, py, pal) {
    seedShapes(it);
    var ink = pal.ink, green = pal.green;
    for (var i = 0; i < it.shapes.length; i++) {
      var s = it.shapes[i];
      var sx = (s.x + s.vx * t) % 1; if (sx < 0) sx += 1;
      var sy = (s.y + s.vy * t) % 1; if (sy < 0) sy += 1;
      var x = sx * w, y = sy * h;
      var d = Math.sqrt((x - px) * (x - px) + (y - py) * (y - py));
      var near = clamp(1 - d / (s.size * 4.2), 0, 1);
      var pop = 0;
      if (s.popAt >= 0) {
        var age = t - s.popAt;
        if (age > 0.55) s.popAt = -1;
        else pop = Math.sin(age * 14) * Math.exp(-age * 5) * 0.55;
      }
      var scale = (0.65 + appear * 0.35) * (1 + pop);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(s.rot + Math.sin(t * 0.35 + s.ph) * 0.14);
      ctx.scale(scale, scale);
      ctx.lineWidth = 1.3 + near * 1.2;
      ctx.fillStyle = near > 0.05 ? rgba(green, 0.18 + near * 0.5) : rgba(ink, 0.04);
      ctx.strokeStyle = near > 0.05 ? rgba(green, 0.55 + near * 0.4) : rgba(ink, 0.28 * (0.4 + appear * 0.6));
      if (s.type === 'tri') {
        var z = s.size;
        ctx.beginPath();
        ctx.moveTo(-z * 0.55, -z * 0.7);
        ctx.lineTo(z * 0.72, 0);
        ctx.lineTo(-z * 0.55, z * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        var bw = s.size * 1.5, bh = s.size * 0.78, r = 7;
        ctx.beginPath();
        ctx.moveTo(-bw / 2 + r, -bh / 2);
        ctx.lineTo(bw / 2 - r, -bh / 2);
        ctx.quadraticCurveTo(bw / 2, -bh / 2, bw / 2, -bh / 2 + r);
        ctx.lineTo(bw / 2, bh / 2 - r);
        ctx.quadraticCurveTo(bw / 2, bh / 2, bw / 2 - r, bh / 2);
        ctx.lineTo(-bw / 2 + r, bh / 2);
        ctx.quadraticCurveTo(-bw / 2, bh / 2, -bw / 2, bh / 2 - r);
        ctx.lineTo(-bw / 2, -bh / 2 + r);
        ctx.quadraticCurveTo(-bw / 2, -bh / 2, -bw / 2 + r, -bh / 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /* ---------- Hobbies: pitch lines, chess squares, colour circles ---------- */
  function drawHobbies(it, ctx, w, h, t, appear, px, py, pal) {
    var ink = pal.ink, green = pal.green, acid = pal.acid || '#B0FE76';
    var e = ease(appear);
    var pad = w * 0.07, top = h * 0.15, bottom = h * 0.85;
    var rot = (1 - e) * 0.08;
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(rot);
    ctx.translate(-w / 2, -h / 2);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = rgba(ink, 0.16 * e + 0.05);
    // Pitch frame, halfway line, centre circle, boxes. Cursor parts lines.
    function gapLine(x1, y1, x2, y2) {
      var mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      var horizontal = Math.abs(y2 - y1) < 2;
      ctx.beginPath();
      if (horizontal && Math.abs(y1 - py) < 64) {
        var half = Math.abs(px - mx) < 90 ? 46 : 0;
        if (px > 0 && px < w) {
          ctx.moveTo(x1, y1); ctx.lineTo(Math.max(x1, px - half), y1);
          ctx.moveTo(Math.min(x2, px + half), y2); ctx.lineTo(x2, y2);
        } else { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
      } else { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
      ctx.stroke();
    }
    gapLine(pad, top, pad, bottom); gapLine(w - pad, top, w - pad, bottom);
    gapLine(pad, top, w - pad, top); gapLine(pad, bottom, w - pad, bottom);
    gapLine(pad, (top + bottom) / 2, w - pad, (top + bottom) / 2);
    var cxm = w / 2, cym = (top + bottom) / 2, cr = (bottom - top) * 0.16;
    var push = clamp(1 - Math.sqrt((cxm - px) * (cxm - px) + (cym - py) * (cym - py)) / 200, 0, 1);
    ctx.beginPath();
    ctx.arc(cxm + (cxm - px) / (Math.hypot(cxm - px, cym - py) || 1) * push * 14, cym, cr * e, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(pad, cym - cr * 0.9, w * 0.13, cr * 1.8);
    ctx.strokeRect(w - pad - w * 0.13, cym - cr * 0.9, w * 0.13, cr * 1.8);
    // Chess squares: small grid clipped to a corner area, pushed away from pointer.
    var sqSize = mobile ? 16 : 22, cols = mobile ? 4 : 6;
    var gridX = w - pad - cols * sqSize, gridY = bottom - cols * sqSize;
    for (var r = 0; r < cols; r++) {
      for (var c = 0; c < cols; c++) {
        if ((r + c) % 2) continue;
        var qx = gridX + c * sqSize, qy = gridY + r * sqSize;
        var qcx = qx + sqSize / 2, qcy = qy + sqSize / 2;
        var qd = Math.hypot(qcx - px, qcy - py);
        var qpush = clamp(1 - qd / 110, 0, 1) * 16;
        var qox = qd ? (qcx - px) / qd * qpush : 0, qoy = qd ? (qcy - py) / qd * qpush : 0;
        ctx.fillStyle = rgba(qd < 90 ? green : ink, (qd < 90 ? 0.16 : 0.08) * e);
        ctx.fillRect(qx + qox, qy + qoy, sqSize - 2, sqSize - 2);
      }
    }
    // Colour circles rotate in and part around the pointer.
    var circles = [
      { x: 0.25, y: 0.68, r: mobile ? 28 : 44, col: green, a: 0.22 },
      { x: 0.36, y: 0.58, r: mobile ? 20 : 30, col: acid, a: 0.30 },
      { x: 0.19, y: 0.56, r: mobile ? 13 : 20, col: ink, a: 0.14 }
    ];
    for (var k = 0; k < circles.length; k++) {
      var o = circles[k];
      var cx2 = w * o.x + Math.sin(t * 0.5 + k * 1.8) * 10;
      var cy2 = h * o.y + Math.cos(t * 0.42 + k) * 10;
      var dd = Math.hypot(cx2 - px, cy2 - py);
      var part = clamp(1 - dd / 130, 0, 1) * 26;
      if (dd) { cx2 += (cx2 - px) / dd * part; cy2 += (cy2 - py) / dd * part; }
      ctx.beginPath();
      ctx.arc(cx2, cy2, o.r * (0.4 + e * 0.6), 0, Math.PI * 2);
      ctx.fillStyle = rgba(o.col, o.a * e);
      ctx.fill();
      ctx.strokeStyle = rgba(ink, 0.25 * e);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- Links: nodes and connecting lines; nearest node lights ---------- */
  function drawLinks(it, ctx, w, h, t, appear, px, py, pal) {
    var ink = pal.ink, green = pal.green;
    var e = ease(appear);
    var pts = it.nodes.map(function (n, i) {
      return {
        x: n.x * w + Math.sin(t * 0.35 + n.ph) * 8,
        y: n.y * h + Math.cos(t * 0.3 + n.ph) * 8,
        r: n.r
      };
    });
    var nearest = -1, best = 1e9;
    for (var i = 0; i < pts.length; i++) {
      var d = Math.hypot(pts[i].x - px, pts[i].y - py);
      if (d < best) { best = d; nearest = i; }
    }
    var lit = best < 150 ? nearest : -1;
    it.lit = lit;
    ctx.lineWidth = 1.1;
    for (var k = 0; k < it.edges.length; k++) {
      var ed = it.edges[k];
      var a = pts[ed.a], b = pts[ed.b];
      var lp = clamp((e - ed.d) / 0.6, 0, 1);
      if (lp <= 0.001) continue;
      var isLit = lit === ed.a || lit === ed.b;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(a.x + (b.x - a.x) * lp, a.y + (b.y - a.y) * lp);
      ctx.strokeStyle = isLit ? rgba(green, 0.55) : rgba(ink, 0.16 * e);
      ctx.lineWidth = isLit ? 1.7 : 1.1;
      ctx.stroke();
    }
    for (var j = 0; j < pts.length; j++) {
      var p = pts[j];
      var on = lit === j;
      if (on) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r + 10 + Math.sin(t * 3) * 2, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(green, 0.4);
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.4 + e * 0.6) * (on ? 1.25 : 1), 0, Math.PI * 2);
      ctx.fillStyle = on ? rgba(green, 0.9) : rgba(ink, 0.32 * e);
      ctx.fill();
      ctx.strokeStyle = rgba(ink, 0.36 * e);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  var drawer = { projects: drawProjects, about: drawAbout, youtube: drawYoutube, hobbies: drawHobbies, links: drawLinks };

  function drawScene(it, t) {
    var ctx = it.ctx;
    if (!ctx || it.w < 2) return;
    var pal = palette();
    ctx.clearRect(0, 0, it.w, it.h);
    var top = it.top - state.scrollY;
    var appear = isReduced() ? 1 : clamp((H - top) / (H * 0.78), 0, 1);
    var lx = state.px, ly = state.py - top;
    if (lx < -80 || lx > it.w + 80 || ly < -80 || ly > it.h + 80) { lx = -9999; ly = -9999; }
    var fn = drawer[it.key];
    if (fn) fn(it, ctx, it.w, it.h, isReduced() ? 0 : t, appear, lx, ly, pal);
  }

  function drawStill() {
    items.forEach(function (it) { drawScene(it, 0); });
  }

  function frame(now) {
    if (isReduced()) return false;
    var dt = state.last ? Math.min(0.05, (now - state.last) / 1000) : 0.016;
    state.last = now;
    state.t += dt;
    var any = false;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it.visible) continue;
      // Resolve expired gust timers lazily.
      drawScene(it, state.t);
      any = true;
    }
    return any;
  }

  // One passive scroll listener. No layout reads here.
  window.addEventListener('scroll', function () {
    state.scrollY = window.scrollY || 0;
    if (!isReduced() && window.AkifLoop) window.AkifLoop.wake();
  }, { passive: true });

  window.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    state.px = e.clientX;
    state.py = e.clientY;
    if (!isReduced() && window.AkifLoop) window.AkifLoop.wake();
  }, { passive: true });
  document.addEventListener('mouseleave', function () { state.px = -9999; state.py = -9999; });

  // Click inside a scene: gust ripple in Projects, pop in YouTube.
  document.addEventListener('pointerdown', function (e) {
    if (isReduced()) return;
    var sceneEl = e.target.closest && e.target.closest('.scene');
    if (!sceneEl) return;
    var it = items.filter(function (x) { return x.el === sceneEl; })[0];
    if (!it || !it.visible) return;
    var top = it.top - state.scrollY;
    var lx = e.clientX, ly = e.clientY - top;
    if (it.key === 'projects') {
      it.gust = { x: lx, y: ly, t: state.t };
    } else if (it.key === 'youtube') {
      seedShapes(it);
      it.shapes.forEach(function (s) {
        var sx = ((s.x + s.vx * state.t) % 1 + 1) % 1 * it.w;
        var sy = ((s.y + s.vy * state.t) % 1 + 1) % 1 * it.h;
        if (Math.hypot(sx - lx, sy - ly) < 170) s.popAt = state.t;
      });
    }
    if (window.AkifLoop) window.AkifLoop.wake();
  }, { passive: true });

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var it = items.filter(function (x) { return x.el === en.target; })[0];
        if (it) it.visible = en.isIntersecting && en.intersectionRatio > 0.02;
      });
      if (!isReduced() && window.AkifLoop) window.AkifLoop.wake();
    }, { threshold: [0, 0.05, 0.2] });
    items.forEach(function (it) { io.observe(it.el); });
  } else {
    items.forEach(function (it) { it.visible = true; });
  }

  var rTimer = 0;
  window.addEventListener('resize', function () {
    clearTimeout(rTimer);
    rTimer = window.setTimeout(function () { measure(); if (window.AkifLoop) window.AkifLoop.wake(); }, 150);
  });
  window.addEventListener('load', measure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  if (window.AkifTheme) window.AkifTheme.onChange(function () { if (isReduced()) drawStill(); else if (window.AkifLoop) window.AkifLoop.wake(); });

  measure();
  if (isReduced()) drawStill();
  else if (window.AkifLoop) window.AkifLoop.add(frame);
})();
