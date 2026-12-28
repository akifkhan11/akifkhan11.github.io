/* ==========================================================================
   PAGES — interactive parts for the inner pages
   --------------------------------------------------------------------------
   projects.html : project deck (drag, swipe, arrows, scroll) + detail view
                   + downforce test rig (two sliders -> wing drawing)
   about.html    : photo slot, tilt cards, draggable timeline, service dial
   youtube.html  : count-up channel readout + tilt topic cards
   links.html    : large link rows with a changing live preview
   hobbies.html  : its own file, js/showcase.js
   Numbers and links come from the STATS object in js/stats.js.
   Every function checks that its elements exist, so this file is safe to
   load on every page.
   ========================================================================== */
(function () {
  'use strict';

  var reducedMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  var fineMQ = window.matchMedia('(hover: hover) and (pointer: fine)');
  function isReduced() { return reducedMQ.matches; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function debounce(fn, ms) {
    var t = 0;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = window.setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }
  function wake() { if (window.AkifLoop) window.AkifLoop.wake(); }

  var MONO = '"JetBrains Mono", Consolas, monospace';
  var DISP = '"Barlow Condensed", "Arial Narrow", sans-serif';

  function pal() {
    return window.AkifTheme ? window.AkifTheme.palette() : {
      mode: 'paper', bg: '#F2EFE6', ink: '#363635', ebony: '#595A4A', green: '#81E979',
      acid: '#B0FE76', stall: '#B44A12', line: 'rgba(54,54,53,0.62)', lineSoft: 'rgba(54,54,53,0.30)',
      grid: 'rgba(89,90,74,0.07)', flowFar: 'rgba(78,170,74,0.72)', flowMain: 'rgba(78,190,74,0.95)',
      wingFill: 'rgba(129,233,121,0.22)', wingStroke: '#363635', chord: 'rgba(54,53,53,0.72)',
      arc: '#B44A12', label: '#595A4A', labelStrong: '#363635',
      fillSoft: 'rgba(129,233,121,0.20)', fillStrong: 'rgba(129,233,121,0.55)'
    };
  }
  function accent(p) { return p.mode === 'paper' ? p.stall : p.labelStrong; }
  function write(c, str, x, y, size, color, align, weight, font) {
    c.font = (weight || 600) + ' ' + size + 'px ' + (font || MONO);
    c.fillStyle = color;
    c.textAlign = align || 'left';
    c.textBaseline = 'alphabetic';
    c.fillText(str, x, y);
  }
  function onTheme(fn) {
    if (window.AkifTheme) window.AkifTheme.onChange(fn);
  }

  // Size a canvas to its CSS box (pixel ratio capped at 1.5). Returns CSS size.
  function fitCanvas(canvas, ctx) {
    var r = canvas.getBoundingClientRect();
    var w = Math.max(160, r.width || canvas.width || 640);
    var h = Math.max(90, r.height || Math.round(w * 9 / 16));
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w: w, h: h };
  }

  function grid(c, w, h, p) {
    c.strokeStyle = p.grid;
    c.lineWidth = 1;
    c.beginPath();
    for (var x = 0; x <= w; x += 32) { c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, h); }
    for (var y = 0; y <= h; y += 32) { c.moveTo(0, y + 0.5); c.lineTo(w, y + 0.5); }
    c.stroke();
  }
  function cornerMarks(c, w, h, p) {
    var m = 10, len = 10;
    c.strokeStyle = p.labelStrong;
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(m, m + len); c.lineTo(m, m); c.lineTo(m + len, m);
    c.moveTo(w - m - len, m); c.lineTo(w - m, m); c.lineTo(w - m, m + len);
    c.moveTo(m, h - m - len); c.lineTo(m, h - m); c.lineTo(m + len, h - m);
    c.moveTo(w - m - len, h - m); c.lineTo(w - m, h - m); c.lineTo(w - m, h - m - len);
    c.stroke();
  }

  /* ---------- Shared wing outline (a hand-drawn NACA-style shape) ---------- */
  var OUTLINE = (function () {
    var m = 0.045, p = 0.4, t = 0.12, n = 26;
    var up = [], lo = [];
    for (var i = 0; i <= n; i++) {
      var x = 0.5 * (1 - Math.cos(Math.PI * i / n));
      var yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.1260 * x - 0.3516 * x * x
                        + 0.2843 * x * x * x - 0.1015 * x * x * x * x);
      var yc, dyc;
      if (x < p) {
        yc = m / (p * p) * (2 * p * x - x * x);
        dyc = 2 * m / (p * p) * (p - x);
      } else {
        yc = m / ((1 - p) * (1 - p)) * ((1 - 2 * p) + 2 * p * x - x * x);
        dyc = 2 * m / ((1 - p) * (1 - p)) * (p - x);
      }
      var th = Math.atan(dyc);
      up.push([x - yt * Math.sin(th), yc + yt * Math.cos(th)]);
      lo.push([x + yt * Math.sin(th), yc - yt * Math.cos(th)]);
    }
    return { up: up, lo: lo };
  })();

  // invert = true turns the wing upside down (camber points down) for downforce.
  function drawWing(c, p, cx, cy, chord, aoaDeg, invert) {
    var a = aoaDeg * Math.PI / 180, cosA = Math.cos(a), sinA = Math.sin(a);
    function place(px, py) {
      if (invert) py = -py;
      var xx = px - 0.25;
      var X = xx * cosA + py * sinA;
      var Y = -xx * sinA + py * cosA;
      return [cx + X * chord, cy - Y * chord];
    }
    var i, pt;
    c.save();
    c.setLineDash([8, 8]);
    c.lineWidth = 2;
    c.strokeStyle = p.chord;
    var le = place(0, 0), te = place(1, 0);
    c.beginPath();
    c.moveTo(le[0], le[1]);
    c.lineTo(te[0], te[1]);
    c.stroke();
    c.restore();

    c.beginPath();
    for (i = 0; i < OUTLINE.up.length; i++) {
      pt = place(OUTLINE.up[i][0], OUTLINE.up[i][1]);
      if (i === 0) c.moveTo(pt[0], pt[1]); else c.lineTo(pt[0], pt[1]);
    }
    for (i = OUTLINE.lo.length - 1; i >= 0; i--) {
      pt = place(OUTLINE.lo[i][0], OUTLINE.lo[i][1]);
      c.lineTo(pt[0], pt[1]);
    }
    c.closePath();
    c.fillStyle = p.bg;
    c.fill();
    c.fillStyle = p.wingFill;
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = p.wingStroke;
    c.stroke();

    c.beginPath();
    c.arc(le[0], le[1], 4, 0, Math.PI * 2);
    c.fillStyle = p.labelStrong;
    c.fill();
  }

  /* ---------- Fill number spans that have data-stat-text ---------- */
  function initStatText() {
    var S = window.STATS || {};
    var yt = S.youtube || {};
    var map = {
      subscribers: yt.subscribers,
      videos: yt.videos,
      topics: yt.topics,
      serviceHours: S.serviceHours != null ? S.serviceHours + '+' : null
    };
    Array.prototype.slice.call(document.querySelectorAll('[data-stat-text]')).forEach(function (el) {
      var key = el.getAttribute('data-stat-text');
      if (map[key] != null && !el.hasAttribute('data-count-live')) el.textContent = String(map[key]);
    });
  }

  /* ---------- Photo slots: show the photo when the file exists ---------- */
  function initPhotoSlots() {
    Array.prototype.slice.call(document.querySelectorAll('img[data-src]')).forEach(function (img) {
      var frame = img.closest('.photo-frame');
      var note = frame ? frame.querySelector('.photo-frame__slot') : null;
      var src = img.getAttribute('data-src') || '';
      var photos = (window.STATS && window.STATS.photos) || {};
      if (img.id === 'aboutPhoto' && photos.about) src = photos.about;
      if (img.id === 'squadPhoto' && photos.squad) src = photos.squad;
      if (!src) {
        img.hidden = true;
        if (note) note.hidden = false;
        return;
      }
      var test = new Image();
      test.onload = function () {
        img.src = src;
        img.hidden = false;
        if (note) note.hidden = true;
        if (frame) frame.classList.add('has-photo');
      };
      test.onerror = function () {
        img.hidden = true;
        if (note) note.hidden = false;
        if (frame) frame.classList.remove('has-photo');
      };
      test.src = src;
    });
  }

  /* ---------- Tilt cards: lean toward the pointer, calm on touch ---------- */
  function initTilt() {
    var els = Array.prototype.slice.call(document.querySelectorAll('[data-tilt]'));
    if (!els.length || !fineMQ.matches) return;
    els.forEach(function (el) {
      el.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse' || isReduced()) return;
        var r = el.getBoundingClientRect();
        var nx = clamp((e.clientX - r.left) / r.width - 0.5, -0.5, 0.5) * 2;
        var ny = clamp((e.clientY - r.top) / r.height - 0.5, -0.5, 0.5) * 2;
        el.style.transform = 'perspective(760px) rotateX(' + (-ny * 5).toFixed(2) + 'deg) rotateY(' + (nx * 6).toFixed(2) + 'deg) translate3d(0,' + (-2).toFixed(1) + 'px,0)';
      });
      el.addEventListener('pointerleave', function () {
        el.style.transform = '';
      });
    });
    if (reducedMQ.addEventListener) {
      reducedMQ.addEventListener('change', function () {
        if (isReduced()) els.forEach(function (el) { el.style.transform = ''; });
      });
    }
  }

  /* ======================================================================
     1. PROJECTS — drawing helpers for the three projects
     ====================================================================== */
  function drawAirfoil(c, w, h, t, p, demo) {
    grid(c, w, h, p);
    cornerMarks(c, w, h, p);
    var cx = w * 0.48, cy = h * 0.5, chord = Math.min(w * 0.46, h * 0.62);
    var aoa = 4 + Math.sin(t * 0.6) * 3 + demo * Math.sin(t * 7.5) * 8;
    var sinA = Math.sin(aoa * Math.PI / 180);

    c.save();
    c.strokeStyle = p.flowFar;
    c.lineWidth = 1.6;
    c.setLineDash([10, 7]);
    c.lineDashOffset = -t * 26;
    var rows = 9;
    for (var k = 0; k < rows; k++) {
      var y0 = h * (0.14 + (k / (rows - 1)) * 0.72);
      var above = y0 < cy ? 1 : -1;
      c.beginPath();
      for (var x = 12; x <= w - 10; x += 6) {
        var dx = (x - cx) / (chord * 0.62);
        var bump = Math.exp(-dx * dx * 1.3);
        var bend = above > 0 ? (0.11 + 0.10 * Math.abs(sinA)) : (0.05 + 0.04 * Math.abs(sinA));
        var y = y0 + above * bump * h * bend - sinA * bump * h * 0.07;
        if (x === 12) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.stroke();
    }
    c.restore();

    drawWing(c, p, cx, cy, chord, aoa);

    write(c, 'AIRFOIL FLOW', 24, 34, Math.min(13, w * 0.035 + 8), p.labelStrong, 'left', 700);
    write(c, 'AoA ' + (aoa >= 0 ? '+' : '-') + Math.abs(aoa).toFixed(1) + '\u00b0', w - 24, 34, Math.min(12, w * 0.03 + 8), p.label, 'right', 600);
    write(c, 'IN PROGRESS / SIMPLE MODEL', 24, h - 18, Math.min(11, w * 0.026 + 7), p.label, 'left', 600);
  }

  function drawDownforceProj(c, w, h, t, p, demo) {
    grid(c, w, h, p);
    cornerMarks(c, w, h, p);
    var cx = w * 0.5, cy = h * 0.42, chord = Math.min(w * 0.42, h * 0.56);
    var aoa = 6 + Math.sin(t * 0.7) * 2 + demo * Math.sin(t * 6.5) * 5;
    var sinA = Math.sin(aoa * Math.PI / 180);

    c.save();
    c.strokeStyle = p.flowFar;
    c.lineWidth = 1.6;
    c.setLineDash([10, 7]);
    c.lineDashOffset = -t * 30;
    var rows = 9;
    for (var k = 0; k < rows; k++) {
      var y0 = h * (0.12 + (k / (rows - 1)) * 0.7);
      var above = y0 < cy ? 1 : -1;
      c.beginPath();
      for (var x = 12; x <= w - 10; x += 6) {
        var dx = (x - cx) / (chord * 0.7);
        var bump = Math.exp(-dx * dx * 1.25);
        var y = y0 + above * bump * (h * 0.03 + h * 0.08 * sinA) * (0.8 + 0.2 * Math.sin(t * 1.3)) - sinA * bump * h * 0.05;
        if (x === 12) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.stroke();
    }
    c.restore();

    drawWing(c, p, cx, cy, chord, -aoa, true);

    var force = clamp(0.35 + (aoa / 14) * 0.5 + Math.sin(t * 1.1) * 0.04 + demo * 0.15, 0.2, 0.95);
    var ax = cx, ay = cy + chord * 0.38;
    var len = clamp(h * 0.06 + force * h * 0.22, h * 0.06, h - ay - 26);
    c.strokeStyle = accent(p);
    c.fillStyle = accent(p);
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(ax, ay);
    c.lineTo(ax, ay + len);
    c.stroke();
    c.beginPath();
    c.moveTo(ax - 8, ay + len);
    c.lineTo(ax + 8, ay + len);
    c.lineTo(ax, ay + len + 12);
    c.closePath();
    c.fill();

    write(c, 'CAR DOWNFORCE', 24, 34, Math.min(13, w * 0.035 + 8), p.labelStrong, 'left', 700);
    write(c, 'DOWNFORCE', ax + 14, ay + Math.max(10, len * 0.5), Math.min(12, w * 0.03 + 8), accent(p), 'left', 600);
    write(c, 'IN PROGRESS / SIMPLE MODEL', 24, h - 18, Math.min(11, w * 0.026 + 7), p.label, 'left', 600);
  }

  function drawCad(c, w, h, t, p, demo) {
    grid(c, w, h, p);
    cornerMarks(c, w, h, p);
    var cx = w * 0.5, cy = h * 0.52;
    var size = Math.min(w * 0.2, h * 0.3);
    var ang = t * 0.35 + demo * 2.4;
    var ca = Math.cos(ang), sa = Math.sin(ang);
    var iso = Math.PI / 6;

    // Box corners in 3D, rotated around the vertical axis.
    function project(x, y, z) {
      var xr = x * ca - z * sa;
      var zr = x * sa + z * ca;
      var px = (xr - zr) * Math.cos(iso);
      var py = y - (xr + zr) * Math.sin(iso) * 0.5;
      return [cx + px * size, cy + py * size];
    }
    var V = [];
    for (var ix = -1; ix <= 1; ix += 2) {
      for (var iy = -0.75; iy <= 0.75; iy += 1.5) {
        for (var iz = -0.7; iz <= 0.7; iz += 1.4) V.push([ix, iy, iz]);
      }
    }
    var P = V.map(function (v) { return project(v[0], v[1], v[2]); });
    var EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    c.strokeStyle = p.labelStrong;
    c.lineWidth = 2;
    c.beginPath();
    for (var e = 0; e < EDGES.length; e++) {
      var a = P[EDGES[e][0]], b = P[EDGES[e][1]];
      c.moveTo(a[0], a[1]);
      c.lineTo(b[0], b[1]);
    }
    c.stroke();

    // Hidden-ish centre line and a dimension line under the part.
    c.save();
    c.setLineDash([5, 5]);
    c.lineWidth = 1;
    c.strokeStyle = p.chord;
    c.beginPath();
    c.moveTo(cx, 26);
    c.lineTo(cx, h - 34);
    c.stroke();
    c.restore();

    var dimY = cy + size * 1.65;
    c.strokeStyle = p.label;
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(cx - size * 1.35, dimY);
    c.lineTo(cx + size * 1.35, dimY);
    c.moveTo(cx - size * 1.35, dimY - 5);
    c.lineTo(cx - size * 1.35, dimY + 5);
    c.moveTo(cx + size * 1.35, dimY - 5);
    c.lineTo(cx + size * 1.35, dimY + 5);
    c.stroke();
    write(c, 'DIM 40 x 24 x 12', cx, dimY + 16, Math.min(11, w * 0.026 + 7), p.label, 'center', 600);

    write(c, 'CAD PRACTICE', 24, 34, Math.min(13, w * 0.035 + 8), p.labelStrong, 'left', 700);
    write(c, 'IN PROGRESS', w - 24, 34, Math.min(12, w * 0.03 + 8), p.label, 'right', 600);
    write(c, 'ROTATE VIEW', 24, h - 18, Math.min(11, w * 0.026 + 7), p.label, 'left', 600);
  }

  function drawProject(idx, c, w, h, t, p, demo) {
    if (idx === 0) drawAirfoil(c, w, h, t, p, demo);
    else if (idx === 1) drawDownforceProj(c, w, h, t, p, demo);
    else drawCad(c, w, h, t, p, demo);
  }

  /* ======================================================================
     2. PROJECTS — the deck, detail view, and downforce rig
     ====================================================================== */
  var PROJ_TITLES = ['Airfoil flow', 'Car downforce', 'CAD models'];
  var PROJ_TEXTS = [
    'A simple drawing of air moving over a wing. It changes when you try it. The drawing is a simple model, not real wind tunnel data.',
    'A simple drawing of air pushing a car wing down. The test rig below lets you change speed and wing angle. It is a simple model, not real CFD.',
    'I am pursuing Autodesk and SolidWorks CAD certifications. I am not certified yet. The drawing shows a practice part.'
  ];

  function initProjects() {
    initProjectDeck();
    initDownforceRig();
  }

  function initProjectDeck() {
    var deck = document.getElementById('deck');
    if (!deck) return;
    var strip = document.getElementById('deckStrip');
    var win = deck.querySelector('.deck__window');
    var cards = Array.prototype.slice.call(deck.querySelectorAll('.pcard'));
    var n = cards.length;
    if (!strip || !n) return;
    var cardCanvases = Array.prototype.slice.call(deck.querySelectorAll('canvas[data-pcard]'));
    var cardCtx = cardCanvases.map(function (cv) { return cv.getContext('2d'); });
    var detail = document.getElementById('pDetail');
    var detailCanvas = document.getElementById('pDetailCanvas');
    var detailCtx = detailCanvas ? detailCanvas.getContext('2d') : null;
    var detailTitle = document.getElementById('pDetailTitle');
    var detailText = document.getElementById('pDetailText');
    var detailNow = document.getElementById('deckNow');
    var deckHint = document.getElementById('deckHint');
    var deckHintBase = deckHint ? deckHint.textContent : '';
    var detailTriesEl = document.getElementById('pDetailTries');
    var detailCount = 0;
    var hintTimer = 0;
    var prevBtn = document.getElementById('deckPrev');
    var nextBtn = document.getElementById('deckNext');

    var idx = 0, detailIdx = 0, detailOpen = false, visible = true, t = 0;
    var demos = cards.map(function () { return 0; });
    var detailDemo = 0;
    var dragging = false, moved = 0, startX = 0, curDx = 0, lastWheel = 0;

    // Move the strip by one full card width per step. Using pixels avoids a
    // wrong offset when the strip itself is only as wide as the window.
    function cardW() { return win ? win.clientWidth : deck.clientWidth; }
    function setStrip(dx) {
      strip.style.transform = 'translate3d(' + (-idx * cardW() + (dx || 0)).toFixed(1) + 'px,0,0)';
    }

    function go(next) {
      idx = ((next % n) + n) % n;
      cards.forEach(function (card, i) { card.classList.toggle('is-active', i === idx); });
      if (detailNow) detailNow.textContent = String(idx + 1).padStart(2, '0');
      setStrip(0);
      wake();
    }

    function paintTries(el, count) {
      if (el) el.textContent = count + (count === 1 ? ' try' : ' tries');
    }

    function openDetail(i) {
      detailIdx = ((i % n) + n) % n;
      detailOpen = true;
      detailDemo = 0;
      detailCount = 0;
      paintTries(detailTriesEl, 0);
      if (!detail) return;
      if (detailTitle) detailTitle.textContent = PROJ_TITLES[detailIdx];
      if (detailText) detailText.textContent = PROJ_TEXTS[detailIdx];
      detail.classList.add('is-open');
      detail.setAttribute('aria-hidden', 'false');
      if (isReduced()) drawDetail();
      wake();
    }

    function closeDetail() {
      if (!detail) return;
      detailOpen = false;
      detail.classList.remove('is-open');
      detail.setAttribute('aria-hidden', 'true');
      wake();
    }

    function tryDemo(i) {
      if (i === -1) {
        detailDemo = isReduced() ? 1.4 : 2.4;
        detailCount += 1;
        paintTries(detailTriesEl, detailCount);
      } else {
        demos[i] = isReduced() ? 1.4 : 2.4;
        var card = cards[i];
        var btn = card ? card.querySelector('.pcard__try') : null;
        var triesEl = card ? card.querySelector('.pcard__tries') : null;
        var count = (parseInt(btn && btn.getAttribute('data-count'), 10) || 0) + 1;
        if (btn) {
          btn.setAttribute('data-count', String(count));
          btn.textContent = 'Try again';
        }
        paintTries(triesEl, count);
      }
      if (isReduced()) drawAll(); // calm mode: show the fixed view
      // Tell the user the preview is running, then bring the hint back.
      if (deckHint) {
        deckHint.textContent = 'Preview running';
        clearTimeout(hintTimer);
        hintTimer = window.setTimeout(function () { deckHint.textContent = deckHintBase; }, 2200);
      }
      wake();
    }

    // ---- Draw helpers ----
    function drawAll() {
      var p = pal();
      for (var i = 0; i < cardCanvases.length; i++) {
        var ctx = cardCtx[i];
        if (!ctx) continue;
        var box = fitCanvas(cardCanvases[i], ctx);
        ctx.clearRect(0, 0, box.w, box.h);
        drawProject(i, ctx, box.w, box.h, t + i * 1.3, p, demos[i]);
      }
      if (detailOpen) drawDetail();
    }
    function drawDetail() {
      if (!detailCanvas || !detailCtx) return;
      var box = fitCanvas(detailCanvas, detailCtx);
      detailCtx.clearRect(0, 0, box.w, box.h);
      drawProject(detailIdx, detailCtx, box.w, box.h, t + 0.7, pal(), detailDemo);
    }

    // ---- Shared frame loop ----
    window.AkifLoop.add(function (now, dt) {
      if (!visible || document.hidden || isReduced()) return false;
      t += dt;
      for (var i = 0; i < demos.length; i++) if (demos[i] > 0) demos[i] = Math.max(0, demos[i] - dt);
      if (detailDemo > 0) detailDemo = Math.max(0, detailDemo - dt);
      drawAll();
      return true;
    });

    // ---- Drag / swipe ----
    function endDrag() {
      if (!dragging) return;
      dragging = false;
      deck.classList.remove('is-dragging');
      var threshold = Math.min(110, (deck.clientWidth || 640) * 0.13);
      var dir = curDx < -threshold ? 1 : (curDx > threshold ? -1 : 0);
      if (dir) go(idx + dir); else setStrip(0);
      curDx = 0;
    }
    deck.addEventListener('pointerdown', function (e) {
      if (e.target.closest && e.target.closest('button, a')) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      dragging = true;
      moved = 0;
      startX = e.clientX;
      curDx = 0;
      deck.classList.add('is-dragging');
      try { deck.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    deck.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - startX;
      moved = Math.max(moved, Math.abs(dx));
      curDx = dx;
      strip.style.transform = 'translate3d(' + (-idx * cardW() + dx * 0.85).toFixed(1) + 'px,0,0)';
    });
    deck.addEventListener('pointerup', endDrag);
    deck.addEventListener('pointercancel', endDrag);
    deck.addEventListener('lostpointercapture', endDrag);

    // ---- Keyboard ----
    deck.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(idx - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); go(idx + 1); }
      else if (e.key === 'Enter' && !(e.target.closest && e.target.closest('button'))) { e.preventDefault(); openDetail(idx); }
    });

    // ---- Wheel / trackpad scroll ----
    deck.addEventListener('wheel', function (e) {
      if (Math.abs(e.deltaX) < 4 && Math.abs(e.deltaY) < 4) return;
      e.preventDefault();
      var now = performance.now();
      if (now - lastWheel < 420) return;
      lastWheel = now;
      var d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      go(idx + (d > 0 ? 1 : -1));
    }, { passive: false });

    if (prevBtn) prevBtn.addEventListener('click', function () { go(idx - 1); });
    if (nextBtn) nextBtn.addEventListener('click', function () { go(idx + 1); });

    // ---- Card buttons and card click ----
    cards.forEach(function (card, i) {
      card.addEventListener('click', function (e) {
        if (moved > 6) { moved = 0; return; }
        if (e.target.closest && e.target.closest('button')) return;
        openDetail(i);
      });
      var tryBtn = card.querySelector('.pcard__try');
      var openBtn = card.querySelector('.pcard__open');
      if (tryBtn) tryBtn.addEventListener('click', function (e) { e.stopPropagation(); tryDemo(i); });
      if (openBtn) openBtn.addEventListener('click', function (e) { e.stopPropagation(); openDetail(i); });
    });

    var detailTry = document.getElementById('pDetailTry');
    var detailClose = document.getElementById('pDetailClose');
    if (detailTry) detailTry.addEventListener('click', function () { tryDemo(-1); });
    if (detailClose) detailClose.addEventListener('click', closeDetail);
    if (detail) {
      detail.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { closeDetail(); deck.focus(); }
      });
    }

    // ---- Pause off screen ----
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible && !isReduced()) wake();
      }, { threshold: 0.02 }).observe(deck);
    }
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && visible && !isReduced()) wake();
    });

    window.addEventListener('resize', debounce(function () { setStrip(0); if (isReduced()) drawAll(); }, 150));
    onTheme(function () { if (isReduced()) drawAll(); else wake(); });
    if (reducedMQ.addEventListener) {
      reducedMQ.addEventListener('change', function () {
        if (isReduced()) { t = 0.6; drawAll(); } else wake();
      });
    }

    // ---- Start ----
    setStrip(0);
    drawAll();
  }

  /* ---------- Downforce test rig (simple model with two sliders) ---------- */
  function initDownforceRig() {
    var canvas = document.getElementById('pCanvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var speed = document.getElementById('pSpeed');
    var aoa = document.getElementById('pAoa');
    var speedOut = document.getElementById('pSpeedOut');
    var aoaOut = document.getElementById('pAoaOut');
    var downOut = document.getElementById('pDownOut');
    var clOut = document.getElementById('pClOut');
    var W = 960, H = 540;

    function fit() {
      var r = canvas.getBoundingClientRect();
      W = Math.max(200, r.width || 960);
      H = Math.max(120, r.height || W * 9 / 16);
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw() {
      var p = pal();
      var v = Number(speed.value);
      var a = Number(aoa.value);
      var sinA = Math.sin(a * Math.PI / 180);
      var cx = W * 0.5, cy = H * 0.44, chord = W * 0.38;

      ctx.clearRect(0, 0, W, H);

      ctx.strokeStyle = p.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var gx = 0; gx <= W; gx += 40) { ctx.moveTo(gx + 0.5, 0); ctx.lineTo(gx + 0.5, H); }
      for (var gy = 0; gy <= H; gy += 40) { ctx.moveTo(0, gy + 0.5); ctx.lineTo(W, gy + 0.5); }
      ctx.stroke();

      var rows = 9;
      ctx.lineWidth = 2;
      ctx.strokeStyle = p.flowFar;
      ctx.setLineDash([12, 10]);
      for (var k = 0; k < rows; k++) {
        var y0 = H * (0.1 + (k / (rows - 1)) * 0.8);
        var above = y0 < cy ? 1 : -1;
        ctx.beginPath();
        for (var px = 0; px <= W; px += 8) {
          var dx = (px - cx) / (chord * 0.72);
          var bump = Math.exp(-dx * dx * 1.25);
          var py = y0 + above * bump * (H * 0.03 + H * 0.075 * sinA) * (0.7 + 0.3 * (v / 300)) - sinA * bump * H * 0.05;
          if (px === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);

      drawWing(ctx, p, cx, cy, chord, -a, true);

      var cl = 2 * Math.PI * sinA;
      var force = (v / 100) * (v / 100) * cl;
      var ax = cx, ay = cy + chord * 0.34;
      var maxLen = H - ay - 30;
      var len = clamp(H * 0.05 + force * H * 0.085, H * 0.05, maxLen);

      ctx.strokeStyle = accent(p);
      ctx.fillStyle = accent(p);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax, ay + len);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ax - 8, ay + len);
      ctx.lineTo(ax + 8, ay + len);
      ctx.lineTo(ax, ay + len + 12);
      ctx.closePath();
      ctx.fill();

      write(ctx, 'FLOW \u2192', 22, 30, 12, p.label, 'left', 600);
      write(ctx, 'DOWNFORCE', ax + 16, ay + Math.max(10, len * 0.5), 12, accent(p), 'left', 600);
      write(ctx, W < 520 ? 'SIMPLE MODEL' : 'INVERTED WING / SIMPLE MODEL', 22, H - 16, 11, p.label, 'left', 600);

      if (speedOut) speedOut.textContent = v + ' km/h';
      if (aoaOut) aoaOut.textContent = a + '\u00b0';
      if (downOut) downOut.textContent = force.toFixed(2);
      if (clOut) clOut.textContent = cl.toFixed(2);
    }

    function refit() { fit(); draw(); }
    speed.addEventListener('input', draw);
    aoa.addEventListener('input', draw);
    window.addEventListener('resize', debounce(refit, 150));
    onTheme(draw);
    fit();
    draw();
  }

  /* ======================================================================
     3. ABOUT — service hours dial and draggable timeline
     ====================================================================== */
  function initAbout() {
    var slider = document.getElementById('aHours');
    var fill = document.getElementById('aFill');
    if (slider && fill) {
      var num = document.getElementById('aDialNum');
      var out = document.getElementById('aHoursOut');
      var CIRC = 2 * Math.PI * 70;
      var max = Number(slider.max) || 120;
      var start = (window.STATS && window.STATS.serviceHours) || Number(slider.value) || 80;
      slider.value = String(Math.min(start, max));
      fill.style.strokeDasharray = CIRC.toFixed(1);

      var update = function () {
        var h = Number(slider.value);
        fill.style.strokeDashoffset = (CIRC * (1 - h / max)).toFixed(1);
        if (num) num.textContent = h + '+';
        if (out) out.textContent = h + '+ hours';
      };
      slider.addEventListener('input', update);
      update();
    }

    // Draggable timeline: drag or swipe the row, or use the arrow keys.
    var tl = document.getElementById('timeline');
    if (!tl) return;
    var down = false, startX = 0, startLeft = 0;

    tl.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      down = true;
      startX = e.clientX;
      startLeft = tl.scrollLeft;
      tl.classList.add('is-dragging');
      try { tl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    tl.addEventListener('pointermove', function (e) {
      if (!down) return;
      tl.scrollLeft = startLeft - (e.clientX - startX);
    });
    function stopDrag() {
      if (!down) return;
      down = false;
      tl.classList.remove('is-dragging');
    }
    tl.addEventListener('pointerup', stopDrag);
    tl.addEventListener('pointercancel', stopDrag);
    tl.addEventListener('lostpointercapture', stopDrag);

    tl.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); tl.scrollLeft -= 280; }
      else if (e.key === 'ArrowRight') { e.preventDefault(); tl.scrollLeft += 280; }
      else if (e.key === 'Home') { e.preventDefault(); tl.scrollLeft = 0; }
      else if (e.key === 'End') { e.preventDefault(); tl.scrollLeft = tl.scrollWidth; }
    });

    // Arrow buttons give a clear way to move the timeline without dragging.
    var tlPrev = document.getElementById('tlPrev');
    var tlNext = document.getElementById('tlNext');
    function tlStep(dir) {
      var card = tl.querySelector('.tcard');
      var step = card ? card.getBoundingClientRect().width + 14 : 280;
      if (tl.scrollTo) tl.scrollTo({ left: tl.scrollLeft + dir * step, behavior: isReduced() ? 'auto' : 'smooth' });
      else tl.scrollLeft += dir * step;
    }
    function tlSync() {
      var max = Math.max(0, tl.scrollWidth - tl.clientWidth);
      if (tlPrev) tlPrev.disabled = tl.scrollLeft <= 2;
      if (tlNext) tlNext.disabled = tl.scrollLeft >= max - 2;
    }
    if (tlPrev) tlPrev.addEventListener('click', function () { tlStep(-1); });
    if (tlNext) tlNext.addEventListener('click', function () { tlStep(1); });
    tl.addEventListener('scroll', tlSync, { passive: true });
    window.addEventListener('resize', debounce(tlSync, 150));
    tlSync();
  }

  /* ======================================================================
     4. YOUTUBE — count-up readouts and topic cards
     ====================================================================== */
  function initYoutube() {
    var cards = Array.prototype.slice.call(document.querySelectorAll('.ytstat[data-count]'));
    if (!cards.length) return;
    var yt = (window.STATS && window.STATS.youtube) || {};

    cards.forEach(function (card) {
      var key = card.getAttribute('data-count');
      var value = Number(yt[key]);
      var num = card.querySelector('.ytstat__num');
      if (!num || isNaN(value)) return;
      num.setAttribute('data-count-live', '1');

      var shown = isReduced() ? value : 0;
      var counting = false;
      function paint(prog) {
        var eased = 1 - Math.pow(1 - prog, 3);
        num.textContent = String(Math.round(value * eased));
      }
      function start() {
        if (isReduced()) { paint(1); return; }
        shown = 0;
        counting = true;
        paint(0);
        wake();
      }
      num.textContent = String(isReduced() ? value : 0);

      if ('IntersectionObserver' in window && !isReduced()) {
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (!en.isIntersecting) return;
            io.disconnect();
            start();
          });
        }, { threshold: 0.4 });
        io.observe(card);
      } else {
        paint(1);
      }

      card.addEventListener('click', start);
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); start(); }
      });

      window.AkifLoop.add(function (now, dt) {
        if (!counting) return false;
        shown += (1 - shown) * Math.min(1, dt * 5.5);
        if (1 - shown < 0.0015) { shown = 1; counting = false; paint(1); return false; }
        paint(shown);
        return true;
      });
    });
  }

  /* ======================================================================
     5. LINKS — big rows with a changing live preview
     ====================================================================== */
  function drawLinkPreview(key, c, w, h, t, p) {
    // Solid fill first, so the grid stays light and the text reads clearly.
    c.save();
    c.fillStyle = p.bg;
    c.fillRect(0, 0, w, h);
    c.restore();
    grid(c, w, h, p);
    cornerMarks(c, w, h, p);
    var S = (window.STATS && window.STATS.youtube) || { subscribers: 254, videos: 101, topics: 5 };

    if (key === 'madadh') {
      // Phone outline with a chat bubble and sound wave.
      var pw = Math.min(w * 0.26, h * 0.42), ph = Math.min(h * 0.56, pw * 1.8);
      var px = w * 0.16, py = (h - ph) / 2;
      c.strokeStyle = p.labelStrong;
      c.lineWidth = 2.4;
      c.strokeRect(px, py, pw, ph);
      c.fillStyle = p.bg;
      c.fillRect(px + 5, py + 5, pw - 10, ph - 10);
      c.fillStyle = p.fillSoft;
      c.beginPath();
      c.rect(px + pw * 0.14, py + ph * 0.24, pw * 0.6, ph * 0.14);
      c.fill();
      c.strokeStyle = p.line;
      c.lineWidth = 1.4;
      c.strokeRect(px + pw * 0.14, py + ph * 0.24, pw * 0.6, ph * 0.14);
      c.beginPath();
      c.rect(px + pw * 0.26, py + ph * 0.46, pw * 0.6, ph * 0.14);
      c.stroke();
      // Sound wave that pulses.
      var bx = px + pw * 0.5, by = py + ph * 0.74;
      c.strokeStyle = p.labelStrong;
      c.lineWidth = 2;
      for (var i = -2; i <= 2; i++) {
        var hgt = (6 + Math.abs(Math.sin(t * 3 + i * 0.9)) * 12) * (1 - Math.abs(i) * 0.12);
        c.beginPath();
        c.moveTo(bx + i * 9, by - hgt);
        c.lineTo(bx + i * 9, by + hgt);
        c.stroke();
      }
      var tx = w * 0.5;
      write(c, 'MADADH', tx, h * 0.36, Math.round(clamp(w * 0.085, 26, 46)), p.labelStrong, 'left', 900, DISP);
      write(c, 'AI PHONE ASSISTANT', tx, h * 0.36 + 24, Math.min(14, w * 0.032 + 8), p.labelStrong, 'left', 700);
      write(c, 'FOR SMALL BUSINESSES', tx, h * 0.36 + 44, Math.min(14, w * 0.032 + 8), p.labelStrong, 'left', 700);

      c.fillStyle = p.lineSoft;
      c.fillRect(tx, h * 0.64, w * 0.36, 3);
      c.fillStyle = p.flowMain;
      c.fillRect(tx, h * 0.64, w * 0.36 * (0.55 + 0.25 * Math.sin(t * 1.4)), 3);
      write(c, 'FRONT END + DESIGN', tx, h * 0.64 + 24, 12.5, p.labelStrong, 'left', 700);
      write(c, 'MADADH-SITE', 24, h - 20, 12.5, p.labelStrong, 'left', 700);
    } else if (key === 'youtube') {
      // Play tile + channel numbers.
      var ts = Math.min(w * 0.24, h * 0.42);
      var txx = w * 0.14, tyy = h * 0.28;
      c.strokeStyle = p.labelStrong;
      c.lineWidth = 2;
      c.fillStyle = p.fillSoft;
      c.beginPath();
      c.rect(txx, tyy, ts, ts);
      c.fill();
      c.stroke();
      c.fillStyle = p.labelStrong;
      c.beginPath();
      c.moveTo(txx + ts * 0.38, tyy + ts * 0.3);
      c.lineTo(txx + ts * 0.72, tyy + ts * 0.5);
      c.lineTo(txx + ts * 0.38, tyy + ts * 0.7);
      c.closePath();
      c.fill();

      var rx = w * 0.48, rEnd = w * 0.9;
      write(c, 'CORELITH', rx, h * 0.28, 15, p.labelStrong, 'left', 800);
      write(c, String(S.subscribers), rx, h * 0.56, Math.round(clamp(w * 0.15, 40, 64)), p.labelStrong, 'left', 900, DISP);
      write(c, 'SUBSCRIBERS', rEnd, h * 0.5, 12.5, p.labelStrong, 'right', 700);
      write(c, S.videos + ' VIDEOS', rEnd, h * 0.56, 15, p.labelStrong, 'right', 800);

      // Topic labels in two short rows so they never overlap.
      var topics = ['GAMES', 'CODING', 'CHESS', 'VISUALS', 'LOGOS'];
      var lit = Math.floor(t * 1.4) % topics.length;
      var step = (rEnd - rx) / 3;
      for (var k = 0; k < topics.length; k++) {
        var tx = rx + (k % 3) * step;
        var ty = h * 0.72 + (k >= 3 ? 22 : 0);
        if (k === lit) {
          c.fillStyle = p.fillSoft;
          c.fillRect(tx, ty, step - 6, 20);
        }
        write(c, topics[k], tx + 3, ty + 14, 10, p.labelStrong, 'left', k === lit ? 800 : 600);
      }
      write(c, 'YOUTUBE / @CORELITH-CD', 24, h - 20, 12.5, p.labelStrong, 'left', 700);
    } else {
      // GitHub: code brackets and lines.
      write(c, '{ }', w * 0.14, h * 0.5, Math.round(clamp(w * 0.2, 46, 88)), p.labelStrong, 'left', 900, DISP);
      var sx = w * 0.46, sy = h * 0.24;
      for (var n = 0; n < 5; n++) {
        var lineW = w * (0.16 + ((n * 37) % 20) / 100);
        c.fillStyle = n === (Math.floor(t * 1.3) % 5) ? p.flowMain : p.line;
        c.fillRect(sx + (n % 2) * 14, sy + n * 18, lineW, 4);
      }
      write(c, 'AKIFKHAN11', sx, h * 0.74, Math.round(clamp(w * 0.06, 20, 32)), p.labelStrong, 'left', 800, DISP);
      write(c, 'CODE + PROJECTS', sx, h * 0.74 + 22, 12.5, p.labelStrong, 'left', 700);
      write(c, 'GITHUB', 24, h - 20, 12.5, p.labelStrong, 'left', 700);
    }
  }

  function initLinks() {
    var rows = Array.prototype.slice.call(document.querySelectorAll('.biglink'));
    if (!rows.length) return;
    var canvases = {};
    Array.prototype.slice.call(document.querySelectorAll('canvas[data-lpreview]')).forEach(function (cv) {
      canvases[cv.getAttribute('data-lpreview')] = { canvas: cv, ctx: cv.getContext('2d'), w: 0, h: 0 };
    });
    var capA = document.getElementById('linkCapA');
    var capB = document.getElementById('linkCapB');
    var CAPS = {
      madadh: ['Madadh', 'madadh-site'],
      youtube: ['YouTube', '@corelith-cd'],
      github: ['GitHub', 'akifkhan11']
    };
    var active = 'madadh';
    var visible = false;
    var t = 0;

    function markActive(key) {
      if (!key || key === active || !canvases[key]) return;
      active = key;
      Object.keys(canvases).forEach(function (k) {
        canvases[k].canvas.classList.toggle('is-active', k === active);
      });
      rows.forEach(function (row) {
        row.classList.toggle('is-active', row.getAttribute('data-link') === active);
      });
      if (capA && capB && CAPS[active]) {
        capA.textContent = CAPS[active][0];
        capB.textContent = CAPS[active][1];
      }
      if (isReduced()) drawOnce();
      else wake();
    }

    function sizeCanvases() {
      Object.keys(canvases).forEach(function (k) {
        var c = canvases[k];
        var r = c.canvas.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return;
        var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        c.w = r.width;
        c.h = r.height;
        c.canvas.width = Math.round(r.width * dpr);
        c.canvas.height = Math.round(r.height * dpr);
        c.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      });
    }

    function drawOnce() {
      var c = canvases[active];
      if (!c) return;
      if (c.w < 2) sizeCanvases();
      if (c.w < 2) return;
      c.ctx.clearRect(0, 0, c.w, c.h);
      drawLinkPreview(active, c.ctx, c.w, c.h, t, pal());
    }

    rows.forEach(function (row) {
      var key = row.getAttribute('data-link');
      row.addEventListener('mouseenter', function () { markActive(key); });
      row.addEventListener('focus', function () { markActive(key); });
      row.addEventListener('pointerdown', function () { markActive(key); });
    });

    window.AkifLoop.add(function (now, dt) {
      if (!visible || document.hidden || isReduced()) return false;
      var c = canvases[active];
      if (!c || c.w < 2) return false;
      t += dt;
      c.ctx.clearRect(0, 0, c.w, c.h);
      drawLinkPreview(active, c.ctx, c.w, c.h, t, pal());
      return true;
    });

    var deck = document.querySelector('.linkdeck');
    if ('IntersectionObserver' in window && deck) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible && !isReduced()) wake();
      }, { threshold: 0.02 }).observe(deck);
    } else {
      visible = true;
    }
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && visible && !isReduced()) wake();
    });
    window.addEventListener('resize', debounce(function () {
      sizeCanvases();
      if (isReduced()) drawOnce();
    }, 150));
    onTheme(function () { if (isReduced()) drawOnce(); else wake(); });
    if (reducedMQ.addEventListener) {
      reducedMQ.addEventListener('change', function () {
        if (isReduced()) drawOnce(); else wake();
      });
    }

    markActive('madadh');
    rows[0].classList.add('is-active');
    Object.keys(canvases).forEach(function (k) { canvases[k].canvas.classList.toggle('is-active', k === active); });
    visible = true;
    sizeCanvases();
    drawOnce(); // Draw at once so the panel is never empty on first paint.
    wake();
  }

  /* ---------- Start whatever exists on this page ---------- */
  initStatText();
  initPhotoSlots();
  initTilt();
  initProjects();
  initAbout();
  initYoutube();
  initLinks();
})();
