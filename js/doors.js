/* ==========================================================================
   INDEX PREVIEWS — the five drawings beside the index rows
   --------------------------------------------------------------------------
   Each row swaps in its own preview:
     01 Projects -> wing and flow lines
     02 About Me -> clean data readout
     03 YouTube  -> chess king and ELO bar (numbers from STATS)
     04 Hobbies  -> football pitch and a shot path
     05 Links    -> node map with Madadh, YouTube, GitHub
   The active preview runs on the shared AkifLoop. It pauses when the
   section is off screen or the tab is hidden. Reduced motion shows a still.
   ========================================================================== */
(function () {
  'use strict';

  var section = document.getElementById('doors') || document.getElementById('index');
  if (!section) return;

  var reducedMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  function isReduced() { return reducedMQ.matches; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function pal() {
    return window.AkifTheme ? window.AkifTheme.palette() : {
      mode: 'paper', bg: '#F2EFE6', ink: '#363635', ebony: '#595A4A', green: '#81E979',
      acid: '#B0FE76', stall: '#B44A12', line: 'rgba(54,54,53,0.62)', lineSoft: 'rgba(54,54,53,0.30)',
      grid: 'rgba(89,90,74,0.07)', flowFar: 'rgba(78,170,74,0.72)', flowMain: 'rgba(78,190,74,0.95)',
      wingFill: 'rgba(129,233,121,0.22)', wingStroke: '#363635', chord: 'rgba(54,53,53,0.72)',
      arc: '#B44A12', label: '#595A4A', labelStrong: '#363635', probe: '#363635',
      fillSoft: 'rgba(129,233,121,0.20)', fillStrong: 'rgba(129,233,121,0.55)'
    };
  }

  var doors = Array.prototype.slice.call(section.querySelectorAll('[data-door]'));
  var canvases = {};
  Array.prototype.slice.call(section.querySelectorAll('canvas[data-preview]')).forEach(function (c) {
    canvases[c.getAttribute('data-preview')] = { canvas: c, ctx: c.getContext('2d'), w: 0, h: 0 };
  });

  var capA = document.getElementById('doorCapA');
  var capB = document.getElementById('doorCapB');
  var active = doors.length ? doors[0].getAttribute('data-door') : null;
  var visible = false;
  var time = 0;

  /* ---------- Shared wing outline ---------- */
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

  /* ---------- Small drawing helpers ---------- */
  function grid(c, w, h, p) {
    c.strokeStyle = p.grid;
    c.lineWidth = 1;
    c.beginPath();
    for (var x = 0; x <= w; x += 32) { c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, h); }
    for (var y = 0; y <= h; y += 32) { c.moveTo(0, y + 0.5); c.lineTo(w, y + 0.5); }
    c.stroke();
  }

  function cornerMarks(c, w, h, p) {
    var m = 12, len = 10;
    c.strokeStyle = p.line;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(m, m + len); c.lineTo(m, m); c.lineTo(m + len, m);
    c.moveTo(w - m - len, m); c.lineTo(w - m, m); c.lineTo(w - m, m + len);
    c.moveTo(m, h - m - len); c.lineTo(m, h - m); c.lineTo(m + len, h - m);
    c.moveTo(w - m - len, h - m); c.lineTo(w - m, h - m); c.lineTo(w - m, h - m - len);
    c.stroke();
    // Ruler ticks along the bottom.
    c.beginPath();
    var span = w - 2 * m - 48;
    for (var i = 0; i <= 20; i++) {
      var x = m + 24 + i * (span / 20);
      var t = i % 5 === 0 ? 6 : 3;
      c.moveTo(x + 0.5, h - m); c.lineTo(x + 0.5, h - m - t);
    }
    c.stroke();
  }

  function label(c, str, x, y, size, color, align, weight, font) {
    c.font = (weight || 600) + ' ' + size + 'px ' + (font || '"JetBrains Mono", Consolas, monospace');
    c.fillStyle = color;
    c.textAlign = align || 'left';
    c.textBaseline = 'alphabetic';
    c.fillText(str, x, y);
  }

  function drawWing(c, cx, cy, chord, aoaDeg, p) {
    var a = aoaDeg * Math.PI / 180, cosA = Math.cos(a), sinA = Math.sin(a);
    function place(px, py) {
      var xx = px - 0.25;
      var X = xx * cosA + py * sinA;
      var Y = -xx * sinA + py * cosA;
      return [cx + X * chord, cy - Y * chord];
    }
    var i, pt;
    // chord line
    c.save();
    c.setLineDash([5, 5]);
    c.lineWidth = 1;
    c.strokeStyle = p.chord;
    var le = place(0, 0), te = place(1, 0);
    c.beginPath();
    c.moveTo(le[0], le[1]); c.lineTo(te[0], te[1]);
    c.stroke();
    c.restore();
    // angle arc
    c.strokeStyle = p.arc;
    c.lineWidth = 1.3;
    c.beginPath();
    c.arc(cx, cy, chord * 0.28, Math.PI, Math.PI + a, a < 0);
    c.stroke();
    // body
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
    c.lineWidth = 1.8;
    c.strokeStyle = p.wingStroke;
    c.stroke();
    // nose mark and pivot
    pt = place(0, 0.001);
    c.beginPath();
    c.arc(pt[0], pt[1], 2.4, 0, Math.PI * 2);
    c.fillStyle = p.labelStrong;
    c.fill();
    c.beginPath();
    c.arc(cx, cy, 2.2, 0, Math.PI * 2);
    c.fillStyle = p.bg;
    c.fill();
    c.lineWidth = 1;
    c.strokeStyle = p.labelStrong;
    c.stroke();
  }

  /* ---------- 01 Projects: wing flow ---------- */
  function drawProjects(c, w, h, t, p) {
    grid(c, w, h, p);
    cornerMarks(c, w, h, p);
    var cx = w * 0.47, cy = h * 0.55;
    var chord = Math.min(w * 0.54, h * 0.68);
    var alpha = 4 + Math.sin(t * 0.8) * 5;
    var sinA = Math.sin(alpha * Math.PI / 180);

    c.save();
    c.lineWidth = 1.2;
    c.strokeStyle = p.flowFar;
    c.setLineDash([10, 7]);
    c.lineDashOffset = -t * 26;
    var lines = 8;
    for (var k = 0; k < lines; k++) {
      var y0 = h * (0.16 + (k / (lines - 1)) * 0.68);
      var above = y0 < cy ? 1 : -1;
      c.beginPath();
      for (var x = 20; x <= w - 14; x += 6) {
        var dx = (x - cx) / (chord * 0.62);
        var bump = Math.exp(-dx * dx * 1.3);
        var y = y0 + above * bump * h * 0.085 * (0.7 + 0.3 * Math.abs(sinA)) - sinA * bump * h * 0.06;
        if (x === 20) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.stroke();
    }
    c.restore();

    drawWing(c, cx, cy, chord, alpha, p);

    label(c, 'AoA ' + (alpha >= 0 ? '+' : '-') + Math.abs(alpha).toFixed(0) + '\u00b0', 26, 41, 14, p.labelStrong, 'left', 700);
    label(c, 'WING FLOW', 26, h - 24, 12, p.label, 'left', 600);
    label(c, 'SIMPLE MODEL', w - 26, h - 24, 11, p.label, 'right', 600);
  }

  /* ---------- 02 About Me: data readout ---------- */
  function drawAbout(c, w, h, t, p) {
    grid(c, w, h, p);
    cornerMarks(c, w, h, p);
    var x = w * 0.09, right = w * 0.91;
    label(c, 'ABOUT ME', x, 41, 13.5, p.labelStrong, 'left', 700);

    var nameSize = Math.round(clamp(w * 0.13, 34, 56));
    label(c, 'AKIF KHAN', x, h * 0.37, nameSize, p.labelStrong, 'left', 800, '"Barlow Condensed", "Arial Narrow", sans-serif');
    c.strokeStyle = p.line;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x, h * 0.43);
    c.lineTo(right, h * 0.43);
    c.stroke();

    var rows = [
      ['NAME', 'Akif Khan'],
      ['YEAR', 'Senior'],
      ['CLASS', 'Class of 2027'],
      ['GOAL', 'Aerospace engineer']
    ];
    var top = h * 0.51;
    var rowH = (h * 0.82 - top) / rows.length;
    var activeRow = Math.floor(t * 0.9) % rows.length;
    for (var i = 0; i < rows.length; i++) {
      var y = top + i * rowH + rowH * 0.22;
      if (i === activeRow) {
        c.fillStyle = p.fillSoft;
        c.fillRect(x - 6, y - rowH * 0.62, right - x + 12, rowH * 0.86);
        c.fillStyle = p.labelStrong;
        c.fillRect(x - 6, y - rowH * 0.62, 3, rowH * 0.86);
      }
      label(c, rows[i][0], x + 4, y, 12, p.labelStrong, 'left', 700);
      label(c, rows[i][1], x + w * 0.3, y, clamp(w * 0.034, 13, 15), p.labelStrong, 'left', 700);
    }
  }

  /* ---------- 03 YouTube: chess king and ELO bar ---------- */
  function drawKing(c, cx, cy, s, p, t) {
    c.save();
    c.translate(cx, cy);
    c.rotate(Math.sin(t * 1.3) * 0.04);
    c.lineJoin = 'round';
    c.lineWidth = Math.max(1.4, s * 0.05);
    c.strokeStyle = p.labelStrong;
    c.fillStyle = p.fillSoft;

    c.beginPath();
    c.moveTo(-0.42 * s, 0.55 * s); c.lineTo(0.42 * s, 0.55 * s);
    c.lineTo(0.36 * s, 0.4 * s); c.lineTo(-0.36 * s, 0.4 * s); c.closePath();
    c.fill(); c.stroke();

    c.beginPath();
    c.moveTo(-0.3 * s, 0.4 * s); c.lineTo(-0.2 * s, 0.02 * s);
    c.lineTo(0.2 * s, 0.02 * s); c.lineTo(0.3 * s, 0.4 * s); c.closePath();
    c.fill(); c.stroke();

    c.beginPath();
    c.moveTo(-0.3 * s, 0.02 * s); c.lineTo(0.3 * s, 0.02 * s);
    c.lineTo(0.34 * s, -0.12 * s); c.lineTo(-0.34 * s, -0.12 * s); c.closePath();
    c.fill(); c.stroke();

    c.beginPath();
    c.moveTo(-0.34 * s, -0.12 * s); c.lineTo(-0.42 * s, -0.48 * s); c.lineTo(-0.14 * s, -0.32 * s);
    c.lineTo(0, -0.56 * s); c.lineTo(0.14 * s, -0.32 * s); c.lineTo(0.42 * s, -0.48 * s);
    c.lineTo(0.34 * s, -0.12 * s); c.closePath();
    c.fill(); c.stroke();

    c.fillStyle = p.acid;
    c.strokeStyle = p.labelStrong;
    c.lineWidth = Math.max(1, s * 0.02);
    c.fillRect(-0.055 * s, -0.9 * s, 0.11 * s, 0.38 * s);
    c.strokeRect(-0.055 * s, -0.9 * s, 0.11 * s, 0.38 * s);
    c.fillRect(-0.17 * s, -0.78 * s, 0.34 * s, 0.11 * s);
    c.strokeRect(-0.17 * s, -0.78 * s, 0.34 * s, 0.11 * s);
    c.restore();
  }

  function drawYoutube(c, w, h, t, p) {
    grid(c, w, h, p);
    cornerMarks(c, w, h, p);
    var S = (window.STATS && window.STATS.youtube) || { subscribers: 253, videos: 100, topics: 5 };

    // Left: a play tile with the channel name.
    var tx = w * 0.09, ty = h * 0.18, ts = Math.min(w * 0.23, h * 0.42);
    c.save();
    c.translate(tx + ts / 2, ty + ts / 2);
    c.strokeStyle = p.labelStrong;
    c.lineWidth = 2;
    c.fillStyle = p.fillSoft;
    c.beginPath();
    c.rect(-ts / 2, -ts / 2, ts, ts);
    c.fill();
    c.stroke();
    c.fillStyle = p.labelStrong;
    c.beginPath();
    c.moveTo(-ts * 0.12, -ts * 0.18);
    c.lineTo(ts * 0.22, 0);
    c.lineTo(-ts * 0.12, ts * 0.18);
    c.closePath();
    c.fill();
    c.restore();
    label(c, 'CORELITH', tx, ty + ts + 22, 15, p.labelStrong, 'left', 800);
    label(c, 'YOUTUBE', tx, ty + ts + 42, 12, p.labelStrong, 'left', 600);

    // Right: subscribers, videos, and a small bar.
    var rx = w * 0.46, rEnd = w * 0.92;
    label(c, 'SUBSCRIBERS', rx, 41, 12.5, p.labelStrong, 'left', 700);
    var numSize = Math.round(clamp(w * 0.17, 42, 72));
    label(c, String(S.subscribers), rx, h * 0.44, numSize, p.labelStrong, 'left', 900, '"Barlow Condensed", "Arial Narrow", sans-serif');

    var barY = h * 0.55;
    var frac = clamp((S.subscribers || 0) / 500, 0, 1);
    var gp = 1 + Math.sin(t * 1.7) * 0.015;
    c.fillStyle = p.lineSoft;
    c.fillRect(rx, barY, rEnd - rx, 4);
    c.fillStyle = p.flowMain;
    c.fillRect(rx, barY, (rEnd - rx) * frac * gp, 4);
    c.fillStyle = p.acid;
    c.fillRect(rx + (rEnd - rx) * frac - 1, barY - 6, 2, 16);

    label(c, S.videos + ' VIDEOS', rx, h * 0.7, 14, p.labelStrong, 'left', 800);
    label(c, S.topics + ' TOPICS', rEnd, h * 0.7, 12.5, p.labelStrong, 'right', 700);

    var topics = ['GAMES', 'CODING', 'CHESS', 'VISUALS', 'LOGOS'];
    var lit = Math.floor(t * 1.4) % topics.length;
    // Two short rows of labels so long words never touch each other.
    var step = (rEnd - rx) / 3;
    for (var i = 0; i < topics.length; i++) {
      var on = i === lit;
      var tx = rx + (i % 3) * step;
      var ty = h * 0.77 + (i >= 3 ? 22 : 0);
      if (on) {
        c.fillStyle = p.fillSoft;
        c.fillRect(tx, ty, step - 6, 20);
      }
      label(c, topics[i], tx + 3, ty + 14, 10, p.labelStrong, 'left', on ? 800 : 600);
    }
    label(c, 'CHANNEL READOUT', 26, h - 20, 12.5, p.labelStrong, 'left', 700);
    label(c, 'CORELITH / YOUTUBE', w - 26, h - 20, 12, p.labelStrong, 'right', 600);
  }

  /* ---------- 04 Hobbies: rotating preview (football, chess, design) ---------- */
  function drawHobbiesFootball(c, w, h, t, p) {
    grid(c, w, h, p);
    cornerMarks(c, w, h, p);
    var x0 = w * 0.07, x1 = w * 0.93, y0 = h * 0.17, y1 = h * 0.82;
    var pw = x1 - x0, ph = y1 - y0;
    var midX = (x0 + x1) / 2, midY = (y0 + y1) / 2;

    c.strokeStyle = p.line;
    c.lineWidth = 1.4;
    c.strokeRect(x0, y0, pw, ph);
    c.beginPath();
    c.moveTo(midX, y0); c.lineTo(midX, y1);
    c.stroke();
    c.beginPath();
    c.arc(midX, midY, ph * 0.14, 0, Math.PI * 2);
    c.stroke();
    c.strokeRect(x0, midY - ph * 0.2, pw * 0.12, ph * 0.4);
    c.strokeRect(x1 - pw * 0.12, midY - ph * 0.2, pw * 0.12, ph * 0.4);

    var gTop = h * 0.36, gBot = h * 0.64, gw = w * 0.045;
    c.strokeStyle = p.labelStrong;
    c.lineWidth = 2;
    c.strokeRect(x1, gTop, gw, gBot - gTop);
    c.lineWidth = 1;
    c.beginPath();
    for (var gy = gTop + 7; gy < gBot; gy += 7) { c.moveTo(x1, gy); c.lineTo(x1 + gw, gy); }
    for (var gx = x1 + 7; gx < x1 + gw; gx += 7) { c.moveTo(gx, gTop); c.lineTo(gx, gBot); }
    c.stroke();

    var p0 = { x: x0 + pw * 0.14, y: y1 - ph * 0.2 };
    var p2 = { x: x1, y: midY + Math.sin(t * 0.9) * ph * 0.06 };
    var p1 = { x: midX, y: y0 + ph * (0.3 - Math.sin(t * 1.1) * 0.14) };
    function quad(u) {
      var v = 1 - u;
      return {
        x: v * v * p0.x + 2 * v * u * p1.x + u * u * p2.x,
        y: v * v * p0.y + 2 * v * u * p1.y + u * u * p2.y
      };
    }

    var k = (t * 0.42) % 1;
    c.save();
    c.strokeStyle = p.flowFar;
    c.lineWidth = 1.3;
    c.setLineDash([6, 6]);
    c.lineDashOffset = -t * 18;
    c.beginPath();
    for (var u = 0; u <= 1.001; u += 0.025) {
      var q = quad(u);
      if (u === 0) c.moveTo(q.x, q.y); else c.lineTo(q.x, q.y);
    }
    c.stroke();
    c.restore();

    c.strokeStyle = p.flowMain;
    c.lineWidth = 2;
    c.beginPath();
    for (var u2 = 0; u2 <= k; u2 += 0.02) {
      var q2 = quad(u2);
      if (u2 === 0) c.moveTo(q2.x, q2.y); else c.lineTo(q2.x, q2.y);
    }
    c.stroke();

    if (k > 0.84) {
      c.save();
      c.globalAlpha = ((k - 0.84) / 0.16) * 0.4;
      c.fillStyle = p.flowMain;
      c.fillRect(x1, gTop, gw, gBot - gTop);
      c.restore();
    }

    var b = quad(k);
    c.beginPath();
    c.arc(b.x, b.y, 5, 0, Math.PI * 2);
    c.fillStyle = p.labelStrong;
    c.fill();
    c.beginPath();
    c.arc(b.x, b.y, 2, 0, Math.PI * 2);
    c.fillStyle = p.acid;
    c.fill();

    label(c, 'FOOTBALL', 26, 41, 13, p.labelStrong, 'left', 700);
    label(c, 'JV SOCCER / 7-1-2', 26, h - 22, 12, p.label, 'left', 600);
    label(c, '1 / 3', w - 26, h - 22, 11, p.label, 'right', 600);
  }

  function drawHobbiesChess(c, w, h, t, p) {
    grid(c, w, h, p);
    cornerMarks(c, w, h, p);
    var size = Math.min(w * 0.5, h * 0.62);
    var bx = w * 0.5 - size / 2, by = h * 0.52 - size / 2;
    var sq = size / 8;
    var i, j;
    for (i = 0; i < 8; i++) {
      for (j = 0; j < 8; j++) {
        var dark = (i + j) % 2 === 0;
        c.fillStyle = dark ? p.lineSoft : p.bg;
        c.fillRect(bx + i * sq, by + j * sq, sq, sq);
      }
    }
    c.strokeStyle = p.line;
    c.lineWidth = 1.2;
    c.strokeRect(bx, by, size, size);

    // Two squares light up in turn.
    var step = Math.floor(t / 1.6) % 4;
    var lit = [[4, 4], [4, 3], [5, 2], [3, 3]][step];
    c.fillStyle = p.fillStrong;
    c.globalAlpha = 0.5 + 0.3 * Math.sin(t * 4);
    c.fillRect(bx + lit[0] * sq, by + lit[1] * sq, sq, sq);
    c.globalAlpha = 1;

    c.font = '600 ' + Math.round(sq * 0.68) + 'px "Segoe UI Symbol", "Arial Unicode MS", serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = p.labelStrong;
    var glyphs = [
      ['\u265C', 0, 7], ['\u265E', 1, 7], ['\u265D', 2, 7], ['\u265B', 3, 7], ['\u265A', 4, 7],
      ['\u265F', 0, 6], ['\u265F', 1, 6], ['\u265F', 2, 6], ['\u265F', 3, 6], ['\u265F', 4, 6], ['\u265F', 5, 6], ['\u265F', 6, 6], ['\u265F', 7, 6],
      ['\u265F', 4, 4], ['\u265F', 4, 3],
      ['\u265E', 5, 5], ['\u265D', 2, 4],
      ['\u265F', 4, 1], ['\u265F', 3, 1], ['\u265F', 2, 1], ['\u265F', 1, 1], ['\u265F', 0, 1], ['\u265F', 5, 1], ['\u265F', 6, 1], ['\u265F', 7, 1],
      ['\u265C', 0, 0], ['\u265E', 6, 0], ['\u265D', 5, 0], ['\u265B', 3, 0], ['\u265A', 4, 0]
    ];
    for (i = 0; i < glyphs.length; i++) {
      var g = glyphs[i];
      c.fillStyle = g[2] >= 4 && g[0] !== '\u265E' && g[0] !== '\u265D' ? p.bg : p.labelStrong;
      if (g[0] === '\u265C' || g[0] === '\u265E' || g[0] === '\u265D' || g[0] === '\u265B' || g[0] === '\u265A') {
        c.fillStyle = (g[2] >= 4) ? p.label : p.bg;
      }
      c.fillText(g[0], bx + (g[1] + 0.5) * sq, by + (g[2] + 0.52) * sq);
    }

    label(c, 'CHESS', 26, 41, 13, p.labelStrong, 'left', 700);
    label(c, 'SHORT OPENING', 26, h - 22, 12, p.label, 'left', 600);
    label(c, '2 / 3', w - 26, h - 22, 11, p.label, 'right', 600);
  }

  function drawHobbiesDesign(c, w, h, t, p) {
    grid(c, w, h, p);
    cornerMarks(c, w, h, p);
    var cols = ['#81E979', '#B0FE76', '#595A4A', '#363635', '#F2EFE6'];
    var sw = Math.min(w * 0.11, h * 0.17), gap = sw * 0.16;
    var total = cols.length * sw + (cols.length - 1) * gap;
    var sx = w * 0.5 - total / 2, sy = h * 0.2;
    for (var i = 0; i < cols.length; i++) {
      c.fillStyle = cols[i];
      c.fillRect(sx + i * (sw + gap), sy, sw, sw);
      c.strokeStyle = p.labelStrong;
      c.lineWidth = 1;
      c.strokeRect(sx + i * (sw + gap) + 0.5, sy + 0.5, sw, sw);
    }
    // Logo marks: circle, triangle, and a square turned on its corner.
    var cy = h * 0.56, r = Math.min(w * 0.07, h * 0.1) * (1 + Math.sin(t * 1.5) * 0.03);
    c.strokeStyle = p.labelStrong;
    c.lineWidth = 2;
    c.beginPath(); c.arc(w * 0.3, cy, r, 0, Math.PI * 2); c.stroke();
    c.beginPath();
    c.moveTo(w * 0.47, cy - r); c.lineTo(w * 0.47 + r, cy + r * 0.85); c.lineTo(w * 0.47 - r, cy + r * 0.85);
    c.closePath(); c.stroke();
    c.save();
    c.translate(w * 0.66, cy);
    c.rotate(Math.PI / 4 + Math.sin(t * 1.1) * 0.1);
    c.strokeRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44);
    c.restore();

    label(c, 'Aa', w * 0.82, cy + r * 0.6, Math.round(clamp(w * 0.08, 24, 44)), p.labelStrong, 'center', 900, '"Barlow Condensed", "Arial Narrow", sans-serif');
    label(c, 'DESIGN', 26, 41, 13, p.labelStrong, 'left', 700);
    label(c, 'SWATCHES / LOGO / TYPE', 26, h - 22, 12, p.label, 'left', 600);
    label(c, '3 / 3', w - 26, h - 22, 11, p.label, 'right', 600);
  }

  function drawHobbies(c, w, h, t, p) {
    var scene = Math.floor(t / 5.5) % 3;
    if (scene === 0) drawHobbiesFootball(c, w, h, t, p);
    else if (scene === 1) drawHobbiesChess(c, w, h, t, p);
    else drawHobbiesDesign(c, w, h, t, p);
  }

  /* ---------- 05 Links: node map ---------- */
  function drawLinks(c, w, h, t, p) {
    grid(c, w, h, p);
    cornerMarks(c, w, h, p);

    var hub = { x: w * 0.2, y: h * 0.52 };
    var nodes = [
      { x: w * 0.62, y: h * 0.26, label: 'MADADH' },
      { x: w * 0.68, y: h * 0.52, label: 'YOUTUBE' },
      { x: w * 0.62, y: h * 0.78, label: 'GITHUB' }
    ];

    c.strokeStyle = p.line;
    c.lineWidth = 1.4;
    c.beginPath();
    for (var i = 0; i < nodes.length; i++) {
      c.moveTo(hub.x, hub.y);
      c.lineTo(nodes[i].x, nodes[i].y);
    }
    c.stroke();

    // Pulses travel along each line.
    for (var j = 0; j < nodes.length; j++) {
      var u = (t * 0.42 + j * 0.31) % 1;
      var px = hub.x + (nodes[j].x - hub.x) * u;
      var py = hub.y + (nodes[j].y - hub.y) * u;
      c.beginPath();
      c.arc(px, py, 3.2, 0, Math.PI * 2);
      c.fillStyle = p.flowMain;
      c.fill();
    }

    // Hub.
    c.beginPath();
    c.arc(hub.x, hub.y, 8, 0, Math.PI * 2);
    c.fillStyle = p.bg;
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = p.labelStrong;
    c.stroke();
    c.beginPath();
    c.arc(hub.x, hub.y, 2.5, 0, Math.PI * 2);
    c.fillStyle = p.acid;
    c.fill();
    label(c, 'AKIF', hub.x, hub.y + 26, 12, p.labelStrong, 'center', 700);

    // Nodes and labels.
    for (var n = 0; n < nodes.length; n++) {
      var nd = nodes[n];
      var pulse = 0.5 + 0.5 * Math.sin(t * 2 + n * 1.4);
      c.beginPath();
      c.arc(nd.x, nd.y, 6 + pulse * 1.5, 0, Math.PI * 2);
      c.fillStyle = p.bg;
      c.fill();
      c.lineWidth = 1.6;
      c.strokeStyle = p.labelStrong;
      c.stroke();
      label(c, nd.label, nd.x + 18, nd.y + 5, 15, p.labelStrong, 'left', 800);
    }

    label(c, 'LINKS', 26, 41, 13.5, p.labelStrong, 'left', 700);
    label(c, 'THREE PUBLIC LINKS', w - 26, h - 24, 12.5, p.labelStrong, 'right', 700);
  }

  function drawPreview(key, c, w, h, t, p) {
    // Solid fill first, so the grid never competes with the drawing.
    c.save();
    c.fillStyle = p.bg;
    c.fillRect(0, 0, w, h);
    c.restore();
    if (key === 'projects') drawProjects(c, w, h, t, p);
    else if (key === 'about') drawAbout(c, w, h, t, p);
    else if (key === 'youtube') drawYoutube(c, w, h, t, p);
    else if (key === 'hobbies') drawHobbies(c, w, h, t, p);
    else if (key === 'links') drawLinks(c, w, h, t, p);
  }

  /* ---------- Active row and caption ---------- */
  function updateMarkup() {
    doors.forEach(function (d) {
      var on = d.getAttribute('data-door') === active;
      d.classList.toggle('is-active', on);
      if (on) {
        var cap = d.getAttribute('data-cap');
        var tag = d.getAttribute('data-tag');
        if (capA && cap) capA.textContent = cap;
        if (capB && tag) capB.textContent = tag;
      }
    });
    Object.keys(canvases).forEach(function (k) {
      canvases[k].canvas.classList.toggle('is-active', k === active);
    });
  }

  var centerKey = active; // chapter at the scroll centre (set by story.js)
  var hoverKey = null;    // row under the pointer or focus, if any

  function setActive(key) {
    if (!key || key === active) return;
    active = key;
    updateMarkup();
    drawOnce(); // Draw the new preview at once; the loop animates it after.
    if (!isReduced()) AkifLoop.wake();
  }

  // The scroll story tells the previews which chapter is at the centre.
  window.AkifDoors = {
    setCenter: function (key) {
      centerKey = key;
      if (!hoverKey) setActive(key);
    },
    active: function () { return active; }
  };

  // When the pointer or focus leaves the list, go back to the scroll-centre row.
  function clearActiveRow() {
    hoverKey = null;
    if (centerKey) setActive(centerKey);
    else doors.forEach(function (d) { d.classList.remove('is-active'); });
  }

  /* ---------- Sizing ---------- */
  function sizeCanvases() {
    var DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    Object.keys(canvases).forEach(function (k) {
      var c = canvases[k];
      var r = c.canvas.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      c.w = r.width;
      c.h = r.height;
      c.canvas.width = Math.round(r.width * DPR);
      c.canvas.height = Math.round(r.height * DPR);
      c.ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    });
  }

  function drawOnce() {
    var c = canvases[active];
    if (!c) return;
    if (c.w < 2) sizeCanvases();
    if (c.w < 2) return;
    c.ctx.clearRect(0, 0, c.w, c.h);
    drawPreview(active, c.ctx, c.w, c.h, time, pal());
  }

  /* ---------- Shared loop ---------- */
  AkifLoop.add(function (now, dt) {
    if (!visible || document.hidden || isReduced()) return false;
    var c = canvases[active];
    if (!c || c.w < 2) return false;
    time += dt;
    c.ctx.clearRect(0, 0, c.w, c.h);
    drawPreview(active, c.ctx, c.w, c.h, time, pal());
    return true;
  });

  /* ---------- Wiring ---------- */
  doors.forEach(function (door) {
    var key = door.getAttribute('data-door');
    function pick() {
      hoverKey = key;
      if (key !== active) setActive(key);
      else updateMarkup();
    }
    door.addEventListener('mouseenter', pick);
    door.addEventListener('focus', pick);
    door.addEventListener('touchstart', function () { setActive(key); }, { passive: true });
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible && !isReduced()) AkifLoop.wake();
    }, { threshold: 0.02 }).observe(section);
  } else {
    visible = true;
  }

  var list = section.querySelector('.index__list');
  if (list) {
    list.addEventListener('mouseleave', clearActiveRow);
    list.addEventListener('focusout', function (e) {
      if (!e.relatedTarget || !list.contains(e.relatedTarget)) clearActiveRow();
    });
  }

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && visible && !isReduced()) AkifLoop.wake();
  });

  var resizeTimer = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(function () {
      sizeCanvases();
      if (isReduced()) drawOnce();
    }, 150);
  });

  if (window.AkifTheme) {
    window.AkifTheme.onChange(function () {
      if (isReduced()) drawOnce();
      else AkifLoop.wake();
    });
  }

  if (reducedMQ.addEventListener) {
    reducedMQ.addEventListener('change', function () {
      if (isReduced()) drawOnce();
      else AkifLoop.wake();
    });
  }

  /* ---------- Start ---------- */
  updateMarkup();
  sizeCanvases();
  drawOnce(); // Show the first preview at once.
  AkifLoop.wake();
})();
