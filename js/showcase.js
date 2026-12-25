/* ==========================================================================
   HOBBIES SHOWCASE — three small games you can play
   --------------------------------------------------------------------------
   1. Football: drag from the ball toward the goal and let go to shoot.
   2. Chess: find mate in one on a real board. Every puzzle is checked in code.
   3. Graphic design: pick colours on a wheel and watch a sample site change.
   The arrows, tabs, keyboard arrows, and a swipe on the title move between them.
   It turns by itself until you play. Reduced motion keeps a calm still state,
   and every button and game still works.
   Only runs on hobbies.html (it checks that #showcase exists).
   ========================================================================== */
(function () {
  'use strict';

  var root = document.getElementById('showcase');
  if (!root) return;

  /* ---------- Small helpers ---------- */
  var reducedMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  function isReduced() { return reducedMQ.matches; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function wake() { if (window.AkifLoop) window.AkifLoop.wake(); }
  function debounce(fn, ms) {
    var t = 0;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = window.setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }

  var MONO = '"JetBrains Mono", Consolas, monospace';
  var DISP = '"Barlow Condensed", "Arial Narrow", sans-serif';

  function pal() {
    return window.AkifTheme ? window.AkifTheme.palette() : {
      mode: 'paper', bg: '#F2EFE6', ink: '#363635', ebony: '#595A4A', green: '#81E979',
      acid: '#B0FE76', stall: '#B44A12', line: 'rgba(89,90,74,0.45)', lineSoft: 'rgba(89,90,74,0.20)',
      grid: 'rgba(89,90,74,0.13)', label: '#595A4A', labelStrong: '#363635'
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
  // Size a canvas to its CSS box and return the CSS width and height.
  function fitCanvas(cv, ctx) {
    var r = cv.getBoundingClientRect();
    var w = Math.max(0, r.width || 0);
    var h = Math.max(0, r.height || 0);
    if (w < 40 || h < 40) return { w: 0, h: 0 };
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w: w, h: h };
  }
  // Copy text with the clipboard API, then the old copy command as a fallback.
  function copyText(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(oldCopy(text)); });
    } else {
      done(oldCopy(text));
    }
  }
  function oldCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
  function roundRect(c, x, y, w, h, rad) {
    rad = Math.min(rad, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.lineTo(x + w - rad, y); c.quadraticCurveTo(x + w, y, x + w, y + rad);
    c.lineTo(x + w, y + h - rad); c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    c.lineTo(x + rad, y + h); c.quadraticCurveTo(x, y + h, x, y + h - rad);
    c.lineTo(x, y + rad); c.quadraticCurveTo(x, y, x + rad, y);
    c.closePath();
  }
  function polygon(c, cx, cy, rad, sides, rot) {
    c.beginPath();
    for (var k = 0; k < sides; k++) {
      var a = rot + k * Math.PI * 2 / sides;
      var x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
      if (k === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.closePath();
  }

  /* ======================================================================
     GAME 1 — FOOTBALL: SWIPE TO SCORE
     ====================================================================== */
  var foot = (function () {
    var cv = document.getElementById('hCanvas');
    var goalsEl = document.getElementById('ftGoals');
    var shotsEl = document.getElementById('ftShots');
    var msgEl = document.getElementById('ftMsg');
    var resetBtn = document.getElementById('ftReset');
    var ctx = cv ? cv.getContext('2d') : null;
    var w = 0, h = 0, lay = null, lastT = 0;
    var G = {
      goals: 0, shots: 0,
      aiming: false, pointerId: null, aim: null,
      shot: null, keeperY: 0, netShake: 0,
      rest: null, result: '', resultAge: 99,
      kb: { on: false, aim: 0, power: 0.75 }
    };

    function layout() {
      var pad = Math.round(clamp(Math.min(w, h) * 0.05, 10, 20));
      var gw = Math.round(clamp(w * 0.055, 20, 44));
      var x0 = pad, y0 = pad, x1 = w - pad - gw, y1 = h - pad;
      var pw = x1 - x0, ph = y1 - y0;
      var gTop = y0 + ph * 0.30, gBot = y0 + ph * 0.70;
      var r = Math.round(clamp(Math.min(w, h) * 0.06, 10, 24));
      var bx = x0 + pw * 0.12, by = y1 - ph * 0.17;
      return {
        pad: pad, gw: gw, x0: x0, y0: y0, x1: x1, y1: y1, pw: pw, ph: ph,
        gTop: gTop, gBot: gBot, mouthH: gBot - gTop, midY: (gTop + gBot) / 2,
        r: r, bx: bx, by: by
      };
    }
    function keeperIdleY(t) {
      if (isReduced()) return lay.midY;
      return lay.midY + Math.sin(t * 1.15) * lay.mouthH * 0.24;
    }
    function keeperNow() {
      if (G.shot) return G.keeperY;
      return lay ? keeperIdleY(lastT) : 0;
    }
    function shotPos(s, k) {
      return {
        x: lerp(s.x0, lay.x1, k),
        y: lerp(s.y0, s.ty, k) + s.curve * Math.sin(Math.PI * k)
      };
    }
    // Where the drag points on the goal line. Null when the drag is not forward.
    function aimTargetY(dx, dy) {
      if (dx < 6) return null;
      return lay.by + dy * ((lay.x1 - lay.bx) / dx);
    }

    function shoot(tY, power) {
      if (G.shot || !lay) return;
      tY = clamp(tY, lay.r + 2, h - lay.r - 2);
      var p2 = clamp(power, 0.35, 1);
      var kNow = keeperNow();
      var bend = tY < kNow ? -1 : tY > kNow ? 1 : 0;
      var s = {
        x0: lay.bx, y0: lay.by, ty: tY,
        curve: bend * lay.mouthH * 0.2 * p2,
        predY: tY,
        dur: lerp(0.95, 0.62, p2),
        t: 0, power: p2, trail: []
      };
      G.shots++;
      if (shotsEl) shotsEl.textContent = String(G.shots);
      G.result = '';
      G.resultAge = 0;
      G.aiming = false; G.aim = null;
      G.kb.on = false;
      if (cv) { cv.classList.remove('is-aiming'); try { cv.releasePointerCapture(G.pointerId); } catch (e) {} }
      G.pointerId = null;
      G.keeperY = kNow;
      if (isReduced()) {
        // Calm still state: show the result at once, with no flight.
        G.shot = s;
        s.t = 1;
        s.trail.push({ x: s.x0, y: s.y0 });
        finish(s);
        draw(lastT);
      } else {
        G.shot = s;
        wake();
      }
    }

    function finish(s) {
      var r = lay.r;
      var inGoal = s.ty > lay.gTop + r * 0.15 && s.ty < lay.gBot - r * 0.15;
      var keeperHalf = r * 1.05;
      var saved = inGoal && Math.abs(s.ty - G.keeperY) < keeperHalf + r * 0.5;
      if (inGoal && !saved) {
        G.goals++;
        if (goalsEl) goalsEl.textContent = String(G.goals);
        G.result = 'GOAL';
        G.netShake = isReduced() ? 0 : 1;
        G.rest = { x: lay.x1 + lay.gw * 0.5, y: s.ty };
        if (msgEl) msgEl.textContent = 'Goal. The ball is in the net.';
      } else if (saved) {
        G.result = 'SAVED';
        G.rest = { x: lay.x1 - r * 1.4, y: clamp(s.ty, r + 4, h - r - 4) };
        if (msgEl) msgEl.textContent = 'Saved. The keeper got a hand to it.';
      } else {
        G.result = 'MISSED';
        G.rest = { x: lay.x1 + lay.gw * 0.7, y: clamp(s.ty, r + 4, h - r - 4) };
        if (msgEl) msgEl.textContent = 'Missed. The ball went wide.';
      }
      G.shot = null;
      G.resultAge = 0;
    }

    function update(dt) {
      if (!lay) return;
      if (G.netShake > 0) G.netShake = Math.max(0, G.netShake - dt * 2.2);
      if (G.resultAge < 99) G.resultAge += dt;
      var s = G.shot;
      if (!s) return;
      s.t = Math.min(1, s.t + dt / s.dur);
      // Keeper moves toward the target at a set speed, so corners can beat him.
      var target = clamp(s.predY, lay.gTop - lay.r, lay.gBot + lay.r);
      var step = lay.mouthH * 0.34 * dt;
      G.keeperY += clamp(target - G.keeperY, -step, step);
      var pos = shotPos(s, s.t);
      s.trail.push(pos);
      if (s.trail.length > 18) s.trail.shift();
      if (s.t >= 1) finish(s);
    }

    function draw(t) {
      lastT = t;
      if (!cv || !ctx) return;
      var box = fitCanvas(cv, ctx);
      if (!box.w) return;
      w = box.w; h = box.h;
      var L = layout();
      lay = L;
      var p = pal();
      var r = L.r;
      ctx.clearRect(0, 0, w, h);

      // Pitch turf with mowing stripes and bold lines.
      var stripes = 8, sw = L.pw / stripes;
      for (var i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(129,233,121,0.10)' : 'rgba(129,233,121,0.20)';
        ctx.fillRect(L.x0 + i * sw, L.y0, sw, L.ph);
      }
      ctx.strokeStyle = p.labelStrong;
      ctx.lineWidth = 2.4;
      ctx.strokeRect(L.x0, L.y0, L.pw, L.ph);
      var boxW = L.pw * 0.28, boxH = L.ph * 0.56;
      ctx.strokeRect(L.x1 - boxW, L.midY - boxH / 2, boxW, boxH);
      ctx.strokeRect(L.x1 - L.pw * 0.12, L.midY - L.ph * 0.15, L.pw * 0.12, L.ph * 0.3);
      ctx.beginPath();
      ctx.arc(L.x1 - boxW * 0.72, L.midY, 3, 0, Math.PI * 2);
      ctx.fillStyle = p.labelStrong;
      ctx.fill();
      // Left wing start mark.
      ctx.save();
      ctx.beginPath();
      ctx.arc(L.bx, L.by, r * 1.8, 0, Math.PI * 2);
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = p.label;
      ctx.stroke();
      ctx.restore();
      write(ctx, 'START', L.bx, L.by - r * 1.8 - 7, 9.5, p.label, 'center', 700, MONO);

      // Goal and net. The net shakes after a goal.
      var shakeX = G.netShake > 0 ? Math.sin(t * 62) * 5 * G.netShake : 0;
      var shakeY = G.netShake > 0 ? Math.cos(t * 55) * 3 * G.netShake : 0;
      ctx.save();
      ctx.fillStyle = 'rgba(129,233,121,0.18)';
      ctx.fillRect(L.x1, L.gTop, L.gw, L.gBot - L.gTop);
      ctx.strokeStyle = p.label; ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (var ny = L.gTop + 8; ny < L.gBot; ny += 8) {
        var f = (ny - L.gTop) / (L.gBot - L.gTop);
        ctx.moveTo(L.x1, ny);
        ctx.lineTo(L.x1 + L.gw + shakeX, ny + shakeY * f);
      }
      for (var nx = 8; nx < L.gw; nx += 8) {
        ctx.moveTo(L.x1 + nx, L.gTop);
        ctx.lineTo(L.x1 + nx + shakeX, L.gBot + shakeY);
      }
      ctx.stroke();
      ctx.strokeStyle = p.labelStrong; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(L.x1 + shakeX, L.gTop); ctx.lineTo(L.x1 + L.gw + shakeX, L.gTop + shakeY);
      ctx.lineTo(L.x1 + L.gw + shakeX, L.gBot + shakeY); ctx.lineTo(L.x1 + shakeX, L.gBot);
      ctx.stroke();
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(L.x1, L.gTop); ctx.lineTo(L.x1, L.gBot);
      ctx.stroke();
      ctx.restore();

      // Keeper.
      var ky = G.shot ? G.keeperY : keeperIdleY(t);
      var kx = L.x1 - r * 1.5;
      var kh = r * 2.1;
      ctx.save();
      ctx.translate(kx, ky);
      ctx.rotate(clamp((ky - L.midY) / (L.mouthH * 0.5), -1, 1) * 0.2);
      ctx.fillStyle = accent(p);
      roundRect(ctx, -r * 0.75, -kh / 2, r * 1.5, kh, r * 0.5);
      ctx.fill();
      ctx.strokeStyle = p.labelStrong;
      ctx.lineWidth = 2;
      roundRect(ctx, -r * 0.75, -kh / 2, r * 1.5, kh, r * 0.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -kh / 2 - r * 0.42, r * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = p.labelStrong;
      ctx.fill();
      ctx.strokeStyle = p.labelStrong;
      ctx.lineWidth = Math.max(3, r * 0.3);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.4, -kh * 0.16); ctx.lineTo(r * 0.8, -kh * 0.34);
      ctx.moveTo(-r * 0.4, kh * 0.16); ctx.lineTo(r * 0.8, kh * 0.34);
      ctx.stroke();
      ctx.restore();

      // Ball, flight trail, and resting place.
      var ball = { x: L.bx, y: L.by, rot: 0 };
      if (G.rest) { ball.x = G.rest.x; ball.y = G.rest.y; ball.rot = G.rest.x / r; }
      if (G.shot) {
        var sp = shotPos(G.shot, G.shot.t);
        ball.x = sp.x; ball.y = sp.y; ball.rot = sp.x / r;
        var tr = G.shot.trail;
        ctx.save();
        ctx.fillStyle = accent(p);
        for (var ti = 0; ti < tr.length; ti++) {
          var a = (ti + 1) / tr.length;
          ctx.globalAlpha = 0.06 + 0.32 * a;
          ctx.beginPath();
          ctx.arc(tr[ti].x, tr[ti].y, r * (0.25 + 0.5 * a), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.save();
      ctx.translate(ball.x, ball.y);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = '#F2EFE6';
      ctx.fill();
      ctx.strokeStyle = '#363635';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.rotate(ball.rot);
      ctx.fillStyle = '#363635';
      polygon(ctx, 0, 0, r * 0.34, 5, -Math.PI / 2);
      ctx.fill();
      for (var pi = 0; pi < 5; pi++) {
        var ang = -Math.PI / 2 + pi * Math.PI * 2 / 5;
        polygon(ctx, Math.cos(ang) * r * 0.72, Math.sin(ang) * r * 0.72, r * 0.24, 5, ang + Math.PI);
        ctx.fill();
      }
      ctx.restore();

      // Aim guide while dragging or using the keyboard.
      var aT = null;
      if (!G.shot) {
        if (G.aiming && G.aim) {
          var dx = G.aim.x - L.bx, dy = G.aim.y - L.by;
          aT = aimTargetY(dx, dy);
          ctx.save();
          ctx.strokeStyle = accent(p);
          ctx.lineWidth = 2.4;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(L.bx, L.by);
          ctx.lineTo(clamp(G.aim.x, 0, w), clamp(G.aim.y, 0, h));
          ctx.stroke();
          ctx.restore();
        } else if (G.kb.on) {
          aT = L.midY + G.kb.aim * L.mouthH * 0.55;
          ctx.save();
          ctx.strokeStyle = accent(p);
          ctx.lineWidth = 2.4;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(L.bx, L.by);
          ctx.lineTo(L.x1, clamp(aT, 6, h - 6));
          ctx.stroke();
          ctx.restore();
        }
      }
      if (aT != null) {
        var ty2 = clamp(aT, r + 2, h - r - 2);
        ctx.save();
        ctx.strokeStyle = accent(p);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(L.x1, ty2, r * 0.85, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(L.x1 - r * 1.2, ty2); ctx.lineTo(L.x1 + r * 1.2, ty2);
        ctx.stroke();
        if (G.kb.on) {
          var barW = Math.min(w * 0.3, 160), barX = 16, barY = h - 34;
          ctx.fillStyle = p.line;
          ctx.fillRect(barX, barY, barW, 8);
          ctx.fillStyle = accent(p);
          ctx.fillRect(barX, barY, barW * G.kb.power, 8);
          ctx.setLineDash([]);
          write(ctx, 'POWER', barX, barY - 6, 9, p.labelStrong, 'left', 700, MONO);
        }
        ctx.restore();
      }

      // Result word.
      if (G.result) {
        var age = G.resultAge;
        var pop = isReduced() ? 1 : easeOut(clamp(age / 0.28, 0, 1));
        var fs = Math.round(clamp(h * 0.19, 30, 76));
        ctx.save();
        ctx.globalAlpha = clamp(1 - (age - 2.4) / 0.6, 0.3, 1);
        ctx.translate(w / 2, h * 0.26);
        ctx.scale(0.7 + 0.3 * pop, 0.7 + 0.3 * pop);
        ctx.font = '900 ' + fs + 'px ' + DISP;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        var tw = ctx.measureText(G.result).width;
        ctx.fillStyle = p.mode === 'paper' ? 'rgba(242,239,230,0.92)' : 'rgba(32,36,31,0.88)';
        ctx.fillRect(-tw / 2 - 18, -fs * 0.82, tw + 36, fs * 1.0);
        ctx.fillStyle = G.result === 'GOAL' ? (p.mode === 'paper' ? p.stall : p.acid) : p.labelStrong;
        ctx.fillText(G.result, 0, 0);
        ctx.restore();
      }
      if (h >= 340) write(ctx, 'JV SOCCER / SHOT PRACTICE', 16, h - 10, 9.5, p.label, 'left', 700, MONO);
    }

    // Pointer input: drag from the ball, release to shoot.
    function pt(e) {
      var rect = cv.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }
    function refresh() {
      if (isReduced()) draw(lastT); else wake();
    }
    if (cv && ctx) {
      cv.addEventListener('pointerdown', function (e) {
        if (G.shot || !lay) return;
        var q = pt(e);
        var dist = Math.sqrt((q.x - lay.bx) * (q.x - lay.bx) + (q.y - lay.by) * (q.y - lay.by));
        if (dist > Math.max(lay.r * 2.8, 42)) {
          if (msgEl) msgEl.textContent = 'Start the drag on the ball.';
          return;
        }
        G.aiming = true;
        G.pointerId = e.pointerId;
        G.aim = q;
        G.kb.on = false;
        cv.classList.add('is-aiming');
        try { cv.setPointerCapture(e.pointerId); } catch (err) {}
        e.preventDefault();
        refresh();
      });
      cv.addEventListener('pointermove', function (e) {
        if (!G.aiming || e.pointerId !== G.pointerId) return;
        G.aim = pt(e);
        e.preventDefault();
        refresh();
      });
      function release(e, fire) {
        if (!G.aiming || e.pointerId !== G.pointerId) return;
        G.aiming = false;
        cv.classList.remove('is-aiming');
        G.pointerId = null;
        if (fire) {
          var q = pt(e);
          var dx = q.x - lay.bx, dy = q.y - lay.by;
          var tY = aimTargetY(dx, dy);
          G.aim = null;
          if (tY == null) {
            if (msgEl) msgEl.textContent = 'Drag toward the goal, then let go.';
            refresh();
            return;
          }
          var dist = Math.sqrt(dx * dx + dy * dy);
          shoot(tY, clamp(dist / (w * 0.32), 0.35, 1));
        } else {
          G.aim = null;
          refresh();
        }
      }
      cv.addEventListener('pointerup', function (e) { release(e, true); });
      cv.addEventListener('pointercancel', function (e) { release(e, false); });

      // Keyboard: arrows aim and set power, Space shoots.
      cv.addEventListener('focus', function () {
        if (G.shot) return;
        G.kb.on = true;
        refresh();
      });
      cv.addEventListener('blur', function () {
        G.kb.on = false;
        refresh();
      });
      cv.addEventListener('keydown', function (e) {
        if (!lay) return;
        var k = e.key;
        if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') {
          e.preventDefault();
          if (G.shot) return;
          G.kb.on = true;
          if (k === 'ArrowUp') G.kb.aim = clamp(G.kb.aim - 0.12, -1.25, 1.25);
          else if (k === 'ArrowDown') G.kb.aim = clamp(G.kb.aim + 0.12, -1.25, 1.25);
          else if (k === 'ArrowLeft') G.kb.power = clamp(G.kb.power - 0.08, 0.35, 1);
          else G.kb.power = clamp(G.kb.power + 0.08, 0.35, 1);
          if (isReduced()) draw(lastT); else wake();
        } else if (k === ' ' || k === 'Spacebar' || k === 'Enter') {
          e.preventDefault();
          if (G.shot) return;
          G.kb.on = true;
          shoot(lay.midY + G.kb.aim * lay.mouthH * 0.55, G.kb.power);
        }
      });
    }
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        G.goals = 0; G.shots = 0; G.shot = null; G.rest = null;
        G.result = ''; G.aiming = false; G.aim = null; G.netShake = 0;
        G.kb.on = false; G.pointerId = null;
        if (goalsEl) goalsEl.textContent = '0';
        if (shotsEl) shotsEl.textContent = '0';
        if (msgEl) msgEl.textContent = 'Drag from the ball toward the goal.';
        refresh();
      });
    }

    function enter() {
      if (isReduced()) draw(lastT); else { draw(lastT); wake(); }
    }
    function cancel() {
      G.aiming = false; G.aim = null; G.kb.on = false; G.pointerId = null;
      if (cv) cv.classList.remove('is-aiming');
    }
    return {
      enter: enter, cancel: cancel,
      update: function (dt) { update(dt); },
      draw: function (t) { draw(t); }
    };
  })();

  /* ======================================================================
     GAME 2 — CHESS: FIND MATE IN ONE
     A small chess checker: legal moves, checks, and checkmate.
     Every puzzle is verified with it before play.
     ====================================================================== */
  var chessEngine = (function () {
    var N = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
    var KD = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    var BD = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    var RD = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    function inb(f, r) { return f >= 0 && f < 8 && r >= 0 && r < 8; }
    function i(f, r) { return r * 8 + f; }
    function isWhite(p) { return !!p && p === p.toUpperCase(); }
    function sameColor(p, white) { return !!p && isWhite(p) === white; }
    // Board rows run from rank 8 (row 0) to rank 1 (row 7).
    function parseFEN(fen) {
      var rows = fen.split(' ')[0].split('/');
      var b = new Array(64).fill('');
      for (var r = 0; r < 8; r++) {
        var f = 0;
        for (var k = 0; k < rows[r].length; k++) {
          var ch = rows[r].charAt(k);
          if (ch >= '1' && ch <= '8') f += Number(ch);
          else if (f < 8) b[i(f++, r)] = ch;
        }
      }
      return b;
    }
    function pseudo(b, from) {
      var p = b[from];
      if (!p) return [];
      var f = from % 8, r = (from - f) / 8, white = isWhite(p), t = p.toUpperCase(), out = [];
      function add(nf, nr) {
        if (!inb(nf, nr)) return false;
        var q = b[i(nf, nr)];
        if (sameColor(q, white)) return false;
        out.push(i(nf, nr));
        return !q;
      }
      if (t === 'P') {
        var dir = white ? -1 : 1, start = white ? 6 : 1;
        if (inb(f, r + dir) && !b[i(f, r + dir)]) {
          out.push(i(f, r + dir));
          if (r === start && !b[i(f, r + 2 * dir)]) out.push(i(f, r + 2 * dir));
        }
        for (var df = -1; df <= 1; df += 2) {
          var nf = f + df, nr = r + dir;
          if (inb(nf, nr) && b[i(nf, nr)] && !sameColor(b[i(nf, nr)], white)) out.push(i(nf, nr));
        }
      } else if (t === 'N') {
        for (var a = 0; a < N.length; a++) add(f + N[a][0], r + N[a][1]);
      } else if (t === 'K') {
        for (var b2 = 0; b2 < KD.length; b2++) add(f + KD[b2][0], r + KD[b2][1]);
      } else {
        var dirs = t === 'B' ? BD : t === 'R' ? RD : BD.concat(RD);
        for (var d = 0; d < dirs.length; d++) {
          var xf = f + dirs[d][0], xr = r + dirs[d][1];
          while (add(xf, xr)) { xf += dirs[d][0]; xr += dirs[d][1]; }
        }
      }
      return out;
    }
    // Is the square attacked by the given side?
    function attacked(b, sq, byWhite) {
      var f = sq % 8, r = (sq - f) / 8, k;
      var pr = r + (byWhite ? 1 : -1);
      for (k = -1; k <= 1; k += 2) {
        if (inb(f + k, pr) && b[i(f + k, pr)] === (byWhite ? 'P' : 'p')) return true;
      }
      for (k = 0; k < N.length; k++) {
        var nf = f + N[k][0], nr = r + N[k][1];
        if (inb(nf, nr) && b[i(nf, nr)] === (byWhite ? 'N' : 'n')) return true;
      }
      for (k = 0; k < KD.length; k++) {
        var kf = f + KD[k][0], kr = r + KD[k][1];
        if (inb(kf, kr) && b[i(kf, kr)] === (byWhite ? 'K' : 'k')) return true;
      }
      for (k = 0; k < RD.length; k++) {
        var rf = f + RD[k][0], rr = r + RD[k][1];
        while (inb(rf, rr)) {
          var rp = b[i(rf, rr)];
          if (rp) {
            if (rp === (byWhite ? 'R' : 'r') || rp === (byWhite ? 'Q' : 'q')) return true;
            break;
          }
          rf += RD[k][0]; rr += RD[k][1];
        }
      }
      for (k = 0; k < BD.length; k++) {
        var bf = f + BD[k][0], br = r + BD[k][1];
        while (inb(bf, br)) {
          var bp = b[i(bf, br)];
          if (bp) {
            if (bp === (byWhite ? 'B' : 'b') || bp === (byWhite ? 'Q' : 'q')) return true;
            break;
          }
          bf += BD[k][0]; br += BD[k][1];
        }
      }
      return false;
    }
    function kingSq(b, white) {
      var target = white ? 'K' : 'k';
      for (var s = 0; s < 64; s++) if (b[s] === target) return s;
      return -1;
    }
    function inCheck(b, white) {
      var ks = kingSq(b, white);
      return ks >= 0 && attacked(b, ks, !white);
    }
    function apply(b, from, to) {
      var n = b.slice();
      n[to] = n[from]; n[from] = '';
      return n;
    }
    function legal(b, white) {
      var out = [];
      for (var from = 0; from < 64; from++) {
        if (!sameColor(b[from], white)) continue;
        var tos = pseudo(b, from);
        for (var k = 0; k < tos.length; k++) {
          if (!inCheck(apply(b, from, tos[k]), white)) out.push({ from: from, to: tos[k] });
        }
      }
      return out;
    }
    function isMate(b, white) {
      return inCheck(b, white) && legal(b, white).length === 0;
    }
    function sqIndex(name) {
      var f = 'abcdefgh'.indexOf(name.charAt(0));
      var r = 8 - Number(name.charAt(1));
      return i(f, r);
    }
    function sqName(s) { return 'abcdefgh'.charAt(s % 8) + String(8 - Math.floor(s / 8)); }
    function verify(puz) {
      var b = parseFEN(puz.fen);
      var mv = { from: sqIndex(puz.sol.slice(0, 2)), to: sqIndex(puz.sol.slice(2, 4)) };
      var moves = legal(b, true);
      var legalOk = moves.some(function (m) { return m.from === mv.from && m.to === mv.to; });
      var mateOk = false, mating = [];
      if (legalOk) {
        mateOk = isMate(apply(b, mv.from, mv.to), false);
        moves.forEach(function (m) {
          if (isMate(apply(b, m.from, m.to), false)) mating.push(sqName(m.from) + sqName(m.to));
        });
      }
      return { legal: legalOk, mate: mateOk, mates: mating };
    }
    return {
      parseFEN: parseFEN, legal: legal, apply: apply, isMate: isMate, inCheck: inCheck,
      verify: verify, sqIndex: sqIndex, sqName: sqName, isWhite: isWhite, i: i
    };
  })();

  // Three mate in one puzzles. All are checked in code on load.
  var PUZZLES = [
    { name: 'Back rank', fen: '6k1/5ppp/8/8/8/8/8/4R1K1 w - - 0 1', sol: 'e1e8' },
    { name: 'Queen on the back rank', fen: '7k/6pp/8/8/8/8/8/4Q1K1 w - - 0 1', sol: 'e1e8' },
    { name: 'Smothered mate', fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1', sol: 'g5f7' }
  ];
  window.AkifChess = {
    verify: function () {
      return PUZZLES.map(function (puz) {
        var r = chessEngine.verify(puz);
        return { name: puz.name, legal: r.legal, mate: r.mate, mates: r.mates };
      });
    }
  };

  var chess = (function () {
    var cv = document.getElementById('hChess');
    var grid = document.getElementById('chessGrid');
    var stage = document.getElementById('chessStage');
    var msgEl = document.getElementById('chessMsg');
    var turnEl = document.getElementById('chessTurn');
    var hintBtn = document.getElementById('chessHint');
    var resetBtn = document.getElementById('chessReset');
    var nextBtn = document.getElementById('chessNext');
    var ctx = cv ? cv.getContext('2d') : null;
    var w = 0, h = 0, lastT = 0;
    var G = {
      pi: 0, board: null, allLegal: [], selected: -1, targets: [],
      solved: false, anim: null, hint: false, tip: 0
    };
    // Both sides use the solid glyph shapes. Colour and outline show the side.
    var GLYPH = {
      K: '\u265A', Q: '\u265B', R: '\u265C', B: '\u265D', N: '\u265E', P: '\u265F',
      k: '\u265A', q: '\u265B', r: '\u265C', b: '\u265D', n: '\u265E', p: '\u265F'
    };
    var NAMES = {
      K: 'white king', Q: 'white queen', R: 'white rook', B: 'white bishop', N: 'white knight', P: 'white pawn',
      k: 'black king', q: 'black queen', r: 'black rook', b: 'black bishop', n: 'black knight', p: 'black pawn'
    };
    var cells = [];
    if (grid) {
      for (var rr = 0; rr < 8; rr++) {
        for (var ff = 0; ff < 8; ff++) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'csq';
          b.tabIndex = -1;
          b.setAttribute('data-sq', chessEngine.sqName(chessEngine.i(ff, rr)));
          grid.appendChild(b);
          cells.push(b);
        }
      }
      grid.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('.csq') : null;
        if (!btn) return;
        onSquare(chessEngine.sqIndex(btn.getAttribute('data-sq')));
      });
      // Arrow keys move the focus square. Enter picks or places the piece.
      grid.addEventListener('keydown', function (e) {
        var el = document.activeElement;
        if (!el || !el.classList || !el.classList.contains('csq')) return;
        var s = chessEngine.sqIndex(el.getAttribute('data-sq'));
        var f = s % 8, r = (s - f) / 8, nf = f, nr = r;
        if (e.key === 'ArrowLeft') nf = clamp(f - 1, 0, 7);
        else if (e.key === 'ArrowRight') nf = clamp(f + 1, 0, 7);
        else if (e.key === 'ArrowUp') nr = clamp(r - 1, 0, 7);
        else if (e.key === 'ArrowDown') nr = clamp(r + 1, 0, 7);
        else return;
        e.preventDefault();
        var next = cells[chessEngine.i(nf, nr)];
        if (next) next.focus();
      });
      if (stage) {
        stage.addEventListener('animationend', function (e) {
          if (e.animationName === 'chessShake') stage.classList.remove('is-shake');
        });
      }
    }

    function setMsg(text) { if (msgEl) msgEl.textContent = text; }

    function labelCells() {
      for (var s = 0; s < 64; s++) {
        var p = G.board ? G.board[s] : '';
        var txt = chessEngine.sqName(s) + ', ' + (p ? NAMES[p] : 'empty');
        if (s === G.selected) txt += ', selected';
        else if (G.targets.indexOf(s) >= 0) txt += ', can move here';
        if (cells[s]) cells[s].setAttribute('aria-label', txt);
      }
    }
    function tabCells() {
      for (var s = 0; s < 64; s++) {
        var p = G.board ? G.board[s] : '';
        var tab = false;
        if (!G.solved && !G.anim && G.board) {
          if (G.selected < 0) {
            tab = !!(p && chessEngine.isWhite(p) && G.allLegal.some(function (m) { return m.from === s; }));
          } else {
            tab = (s === G.selected) || G.targets.indexOf(s) >= 0;
          }
        }
        if (cells[s]) cells[s].tabIndex = tab ? 0 : -1;
      }
    }
    function refresh() {
      labelCells(); tabCells();
      if (isReduced()) draw(lastT); else wake();
    }

    function startPuzzle(pi) {
      G.pi = ((pi % PUZZLES.length) + PUZZLES.length) % PUZZLES.length;
      var puz = PUZZLES[G.pi];
      var info = chessEngine.verify(puz);
      if (!info.mate && window.console) console.warn('Chess puzzle check failed:', puz.name, info);
      G.board = chessEngine.parseFEN(puz.fen);
      G.allLegal = chessEngine.legal(G.board, true);
      G.selected = -1; G.targets = []; G.solved = false; G.anim = null; G.hint = false; G.tip = 0;
      if (turnEl) turnEl.textContent = 'Puzzle ' + (G.pi + 1) + ' of ' + PUZZLES.length + '. White to move.';
      setMsg('Pick a white piece.');
      refresh();
    }

    function select(s) {
      G.selected = s;
      G.targets = G.allLegal.filter(function (m) { return m.from === s; }).map(function (m) { return m.to; });
      G.hint = false;
      setMsg(G.targets.length ? 'Now pick a square.' : 'That piece has no move. Pick another piece.');
      refresh();
    }
    function wrong() {
      setMsg('Try again.');
      if (stage && !isReduced()) {
        stage.classList.remove('is-shake');
        void stage.offsetWidth;
        stage.classList.add('is-shake');
      }
      if (isReduced()) draw(lastT); else wake();
    }
    function onSquare(s) {
      if (!G.board || G.anim || G.solved) return;
      var p = G.board[s];
      if (G.selected < 0) {
        if (p && chessEngine.isWhite(p)) select(s);
        else setMsg('Pick a white piece.');
        return;
      }
      if (s === G.selected) {
        G.selected = -1; G.targets = [];
        setMsg('Pick a white piece.');
        refresh();
        return;
      }
      if (p && chessEngine.isWhite(p)) { select(s); return; }
      if (G.targets.indexOf(s) >= 0) { tryMove(G.selected, s); return; }
      wrong();
    }
    function finishAnim() {
      var a = G.anim;
      if (!a) return;
      G.board = chessEngine.apply(G.board, a.from, a.to);
      G.anim = null;
      G.solved = true;
      G.tip = isReduced() ? 1 : 0;
      G.allLegal = [];
      setMsg('Checkmate. Well done.');
      refresh();
    }
    function tryMove(from, to) {
      var puz = PUZZLES[G.pi];
      var solFrom = chessEngine.sqIndex(puz.sol.slice(0, 2));
      var solTo = chessEngine.sqIndex(puz.sol.slice(2, 4));
      if (from !== solFrom || to !== solTo) { wrong(); return; }
      G.selected = -1; G.targets = []; G.hint = false;
      G.anim = { from: from, to: to, piece: G.board[from], t: 0, dur: isReduced() ? 0.0001 : 0.36 };
      if (isReduced()) finishAnim(); else wake();
    }

    function update(dt) {
      if (G.anim) {
        G.anim.t += dt / G.anim.dur;
        if (G.anim.t >= 1) finishAnim();
      }
      if (G.solved && G.tip < 1) G.tip = Math.min(1, G.tip + dt / 0.42);
    }

    function draw(t) {
      lastT = t;
      if (!cv || !ctx || !G.board) return;
      var box = fitCanvas(cv, ctx);
      if (!box.w) return;
      w = box.w; h = box.h;
      var p = pal();
      ctx.clearRect(0, 0, w, h);

      // Board fills the stage, with room for coordinates on the left and bottom.
      var padL = 22, padB = 22, padT = 6, padR = 6;
      var size = Math.min(w - padL - padR, h - padT - padB);
      var bx = padL + (w - padL - padR - size) / 2;
      var by = padT + (h - padT - padB - size) / 2;
      var sq = size / 8;
      if (grid) {
        grid.style.left = bx + 'px'; grid.style.top = by + 'px';
        grid.style.width = size + 'px'; grid.style.height = size + 'px';
      }
      function cellRect(s) {
        var f = s % 8, r = Math.floor(s / 8);
        return { x: bx + f * sq, y: by + r * sq };
      }
      function center(s) {
        var c = cellRect(s);
        return { x: c.x + sq / 2, y: c.y + sq / 2, r: c };
      }

      // Squares: locked bone and ebony.
      for (var r = 0; r < 8; r++) {
        for (var f = 0; f < 8; f++) {
          // Locked ebony and bone, with the ebony kept mid-tone so both sides read well.
          ctx.fillStyle = (f + r) % 2 === 1 ? '#7C7E6C' : '#F2EFE6';
          ctx.fillRect(bx + f * sq, by + r * sq, sq, sq);
        }
      }

      var puz = PUZZLES[G.pi];
      var solFrom = chessEngine.sqIndex(puz.sol.slice(0, 2));
      var solTo = chessEngine.sqIndex(puz.sol.slice(2, 4));

      // Hint: glow on the piece and an arrow to its square.
      if (G.hint && !G.solved) {
        var hr = cellRect(solFrom);
        var pulse = isReduced() ? 0.65 : 0.4 + 0.28 * Math.sin(t * 4.2);
        ctx.save();
        ctx.fillStyle = 'rgba(176,254,118,' + pulse.toFixed(2) + ')';
        ctx.fillRect(hr.x, hr.y, sq, sq);
        ctx.strokeStyle = '#363635'; ctx.lineWidth = 2.5;
        ctx.strokeRect(hr.x + 1.5, hr.y + 1.5, sq - 3, sq - 3);
        var c1 = center(solFrom), c2 = center(solTo);
        ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#B0FE76';
        ctx.beginPath(); ctx.arc(c2.x, c2.y, sq * 0.2, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#363635'; ctx.lineWidth = 2; ctx.stroke();
        ctx.restore();
      }

      // Selected square and legal target squares.
      if (G.selected >= 0) {
        var sr = cellRect(G.selected);
        ctx.fillStyle = 'rgba(176,254,118,0.6)';
        ctx.fillRect(sr.x, sr.y, sq, sq);
        ctx.strokeStyle = '#363635'; ctx.lineWidth = 2.5;
        ctx.strokeRect(sr.x + 1.5, sr.y + 1.5, sq - 3, sq - 3);
        G.targets.forEach(function (ts) {
          var c = center(ts);
          ctx.beginPath();
          ctx.arc(c.x, c.y, sq * 0.17, 0, Math.PI * 2);
          ctx.fillStyle = G.board[ts] ? 'rgba(176,254,118,0.35)' : '#B0FE76';
          ctx.fill();
          ctx.strokeStyle = '#363635';
          ctx.lineWidth = G.board[ts] ? 4 : 2;
          ctx.stroke();
        });
      }

      // Solved: light the mating squares.
      if (G.solved) {
        [solFrom, solTo].forEach(function (s) {
          var r3 = cellRect(s);
          ctx.fillStyle = 'rgba(129,233,121,0.55)';
          ctx.fillRect(r3.x, r3.y, sq, sq);
        });
      }

      function glyph(piece, x, y, rot) {
        var g = GLYPH[piece];
        if (!g) return;
        var white = chessEngine.isWhite(piece);
        ctx.save();
        ctx.translate(x, y);
        if (rot) ctx.rotate(rot);
        ctx.font = Math.round(sq * 0.8) + 'px "Segoe UI Symbol", "Arial Unicode MS", "DejaVu Sans", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        if (white) {
          // White pieces: white fill with a thin graphite halo drawn behind.
          ctx.lineWidth = Math.max(2, sq * 0.05);
          ctx.strokeStyle = '#363635';
          ctx.strokeText(g, 0, sq * 0.03);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(g, 0, sq * 0.03);
        } else {
          // Black pieces: dark fill with a bone halo drawn behind, so they stand out.
          ctx.lineWidth = Math.max(3, sq * 0.07);
          ctx.strokeStyle = '#F2EFE6';
          ctx.strokeText(g, 0, sq * 0.03);
          ctx.fillStyle = '#1B1B1A';
          ctx.fillText(g, 0, sq * 0.03);
        }
        ctx.restore();
      }

      var anim = G.anim;
      // The black king gets the glow and tips over when the puzzle is solved.
      var blackKing = -1;
      for (var kk = 0; kk < 64; kk++) if (G.board[kk] === 'k') { blackKing = kk; break; }
      for (var s = 0; s < 64; s++) {
        var pc = G.board[s];
        if (!pc) continue;
        if (anim && (s === anim.from || s === anim.to)) continue;
        var cp = center(s);
        if (G.solved && s === blackKing && pc === 'k') {
          // The checked king glows, then tips over.
          var grow = isReduced() ? 0 : Math.sin(t * 4) * sq * 0.02;
          ctx.save();
          ctx.strokeStyle = '#B0FE76';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(cp.x, cp.y, sq * 0.44 + grow, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          glyph(pc, cp.x, cp.y, easeOut(G.tip) * (Math.PI / 2) * 0.9);
        } else {
          glyph(pc, cp.x, cp.y, 0);
        }
      }
      if (anim) {
        var e = anim.t < 0.5 ? 2 * anim.t * anim.t : 1 - Math.pow(-2 * anim.t + 2, 2) / 2;
        var from = center(anim.from), to = center(anim.to);
        var lift = -Math.sin(Math.PI * e) * sq * 0.12;
        glyph(anim.piece, lerp(from.x, to.x, e), lerp(from.y, to.y, e) + lift, 0);
      }

      // Board frame and coordinates.
      ctx.strokeStyle = p.labelStrong;
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, size, size);
      ctx.font = '600 ' + Math.round(clamp(sq * 0.26, 9, 12)) + 'px ' + MONO;
      ctx.fillStyle = p.labelStrong;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      for (var f2 = 0; f2 < 8; f2++) ctx.fillText('abcdefgh'.charAt(f2), bx + (f2 + 0.5) * sq, by + size + 15);
      ctx.textAlign = 'right';
      for (var r2 = 0; r2 < 8; r2++) ctx.fillText(String(8 - r2), bx - 7, by + (r2 + 0.5) * sq + 4);
    }

    if (hintBtn) {
      hintBtn.addEventListener('click', function () {
        if (!G.board || G.solved || G.anim) return;
        G.hint = true;
        G.selected = -1; G.targets = [];
        setMsg('Hint: the glowing piece can finish the game.');
        refresh();
      });
    }
    if (resetBtn) resetBtn.addEventListener('click', function () { startPuzzle(G.pi); });
    if (nextBtn) nextBtn.addEventListener('click', function () { startPuzzle(G.pi + 1); });

    // Start with puzzle 1 ready. It draws when the panel opens.
    G.board = chessEngine.parseFEN(PUZZLES[0].fen);
    G.allLegal = chessEngine.legal(G.board, true);
    labelCells();
    tabCells();

    return {
      enter: function () { if (isReduced()) draw(lastT); else { draw(lastT); wake(); } },
      update: function (dt) { update(dt); },
      draw: function (t) { draw(t); }
    };
  })();

  /* ======================================================================
     GAME 3 — GRAPHIC DESIGN: COLOUR WHEEL AND SAMPLE WEBSITE
     ====================================================================== */
  var design = (function () {
    var cv = document.getElementById('hWheel');
    var wctx = cv ? cv.getContext('2d') : null;
    var lightEl = document.getElementById('dLight');
    var warnEl = document.getElementById('dWarn');
    var msgEl = document.getElementById('dMsg');
    var sample = document.getElementById('sample');
    var sampBtn = document.getElementById('sampBtn');
    var slotBtns = Array.prototype.slice.call(root.querySelectorAll('.dslot__pick'));
    var copyBtns = Array.prototype.slice.call(root.querySelectorAll('[data-copy]'));
    var presetBtns = Array.prototype.slice.call(root.querySelectorAll('[data-preset]'));
    var D = { bg: '#F2EFE6', text: '#363635', accent: '#81E979', slot: 'bg', light: 1, dragging: false, ptrId: null };
    var PRESETS = {
      green: { bg: '#81E979', text: '#363635', accent: '#363635' },
      paper: { bg: '#F2EFE6', text: '#363635', accent: '#81E979' },
      cell: { bg: '#20241F', text: '#F2EFE6', accent: '#B0FE76' }
    };
    var SLOT_NAME = { bg: 'background', text: 'text', accent: 'accent' };

    /* Colour helpers. */
    function hexToRgb(hex) {
      var s = String(hex).replace('#', '');
      if (s.length === 3) s = s.charAt(0) + s.charAt(0) + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2);
      return { r: parseInt(s.slice(0, 2), 16), g: parseInt(s.slice(2, 4), 16), b: parseInt(s.slice(4, 6), 16) };
    }
    function rgbToHex(r, g, b) {
      function h2(v) { var s = Math.round(clamp(v, 0, 255)).toString(16); return s.length < 2 ? '0' + s : s; }
      return ('#' + h2(r) + h2(g) + h2(b)).toUpperCase();
    }
    function rgbToHsv(r, g, b) {
      r /= 255; g /= 255; b /= 255;
      var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0;
      if (d) {
        if (mx === r) h = ((g - b) / d) % 6;
        else if (mx === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        h *= 60;
        if (h < 0) h += 360;
      }
      return { h: h, s: mx ? d / mx : 0, v: mx };
    }
    function hsvToRgb(h, s, v) {
      h = ((h % 360) + 360) % 360;
      var c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c, r = 0, g = 0, b = 0;
      if (h < 60) { r = c; g = x; }
      else if (h < 120) { r = x; g = c; }
      else if (h < 180) { g = c; b = x; }
      else if (h < 240) { g = x; b = c; }
      else if (h < 300) { r = x; b = c; }
      else { r = c; b = x; }
      return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
    }
    function hsvHex(h, s, v) { var c = hsvToRgb(h, s, v); return rgbToHex(c.r, c.g, c.b); }
    function mix(a, b, k) {
      var A = hexToRgb(a), B = hexToRgb(b);
      return rgbToHex(lerp(A.r, B.r, k), lerp(A.g, B.g, k), lerp(A.b, B.b, k));
    }
    function luminance(hex) {
      var c = hexToRgb(hex);
      function f(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
      return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
    }
    function contrast(a, b) {
      var la = luminance(a), lb = luminance(b);
      return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    }
    function hsvOf(hex) {
      var c = hexToRgb(hex);
      return rgbToHsv(c.r, c.g, c.b);
    }
    function lockedPalette() {
      var dark = window.AkifTheme ? window.AkifTheme.isDark() : false;
      return dark ? PRESETS.cell : PRESETS.paper;
    }
    function setMsg(text) { if (msgEl) msgEl.textContent = text; }

    /* Wheel drawing. */
    function fitWheel() {
      if (!cv || !wctx) return null;
      var r = cv.getBoundingClientRect();
      if (r.width < 40 || r.height < 40) return null;
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      var w = r.width, h = r.height;
      var pw = Math.round(w * dpr), ph = Math.round(h * dpr);
      if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
      wctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w: w, h: h };
    }
    function drawWheel() {
      var box = fitWheel();
      if (!box) return;
      var w = box.w, h = box.h;
      var cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 3;
      var v = clamp(D.light, 0.15, 1);
      var p = pal();
      wctx.clearRect(0, 0, w, h);
      // Hue runs around the wheel. Saturation runs from the centre to the rim.
      var grey = hsvHex(0, 0, v);
      var steps = 180, da = Math.PI * 2 / steps;
      for (var k = 0; k < steps; k++) {
        var a0 = k * da;
        var hue = k * (360 / steps);
        var edge = hsvHex(hue, 1, v);
        var g = wctx.createLinearGradient(cx, cy, cx + Math.cos(a0 + da / 2) * R, cy + Math.sin(a0 + da / 2) * R);
        g.addColorStop(0, grey);
        g.addColorStop(1, edge);
        wctx.beginPath();
        wctx.moveTo(cx, cy);
        wctx.arc(cx, cy, R, a0, a0 + da + 0.008);
        wctx.closePath();
        wctx.fillStyle = g;
        wctx.fill();
      }
      wctx.beginPath();
      wctx.arc(cx, cy, R, 0, Math.PI * 2);
      wctx.strokeStyle = p.labelStrong;
      wctx.lineWidth = 2;
      wctx.stroke();
      // Marker for the colour in the active slot.
      var col = D[D.slot];
      var hsv = hsvOf(col);
      var ma = hsv.h * Math.PI / 180;
      var mr = hsv.s * R;
      var mx = cx + Math.cos(ma) * mr, my = cy + Math.sin(ma) * mr;
      wctx.beginPath();
      wctx.arc(mx, my, 10, 0, Math.PI * 2);
      wctx.fillStyle = col;
      wctx.fill();
      wctx.lineWidth = 5;
      wctx.strokeStyle = '#F2EFE6';
      wctx.stroke();
      wctx.lineWidth = 2.5;
      wctx.strokeStyle = '#363635';
      wctx.stroke();
    }

    /* Paint the slots, the sample site, and the contrast check. */
    function paint() {
      ['bg', 'text', 'accent'].forEach(function (key) {
        var cap = key.charAt(0).toUpperCase() + key.slice(1);
        var chip = document.getElementById('chip' + cap);
        var hexEl = document.getElementById('hex' + cap);
        if (chip) chip.style.background = D[key];
        if (hexEl) hexEl.textContent = D[key];
      });
      copyBtns.forEach(function (b) {
        var key = b.getAttribute('data-copy');
        b.setAttribute('aria-label', 'Copy the ' + SLOT_NAME[key] + ' colour, ' + D[key]);
      });
      if (sample) {
        // Button text picks whichever locked colour reads better on the accent.
        var btnText = contrast(D.accent, '#363635') >= contrast(D.accent, '#F2EFE6') ? '#363635' : '#F2EFE6';
        // The card is a soft tint of the accent. Its text picks the best reading colour.
        var cardBg = mix(D.accent, D.bg, 0.17);
        var cardFg = contrast(D.text, cardBg) >= 4.5 ? D.text
          : contrast(D.bg, cardBg) >= 4.5 ? D.bg
          : contrast('#363635', cardBg) >= contrast('#F2EFE6', cardBg) ? '#363635' : '#F2EFE6';
        sample.style.setProperty('--s-bg', D.bg);
        sample.style.setProperty('--s-text', D.text);
        sample.style.setProperty('--s-accent', D.accent);
        sample.style.setProperty('--s-btn-fg', btnText);
        sample.style.setProperty('--s-card-bg', cardBg);
        sample.style.setProperty('--s-card-fg', cardFg);
        sample.style.setProperty('--s-line', mix(D.text, D.bg, 0.26));
      }
      var bad = contrast(D.text, D.bg) < 4.5;
      if (warnEl) warnEl.hidden = !bad;
      drawWheel();
    }

    function syncSliderToSlot() {
      var hsv = hsvOf(D[D.slot]);
      D.light = clamp(hsv.v, 0.4, 1);
      if (lightEl) lightEl.value = String(Math.round(D.light * 100));
    }
    function setActive(hex, announce) {
      D[D.slot] = hex;
      paint();
      if (announce) setMsg('Picked ' + hex + ' for the ' + SLOT_NAME[D.slot] + ' colour.');
    }
    function setPreset(set, text) {
      D.bg = set.bg; D.text = set.text; D.accent = set.accent;
      // Keep the wheel bright after a preset. The Light slider is there to go darker.
      D.light = 1;
      if (lightEl) lightEl.value = '100';
      paint();
      if (text) setMsg(text);
    }

    /* Pointer input on the wheel: click or drag to pick. */
    function pickAt(e, announce) {
      if (!cv) return;
      var r = cv.getBoundingClientRect();
      var cx = r.width / 2, cy = r.height / 2, R = Math.min(r.width, r.height) / 2 - 3;
      var dx = e.clientX - r.left - cx, dy = e.clientY - r.top - cy;
      var dist = Math.sqrt(dx * dx + dy * dy);
      var sat = clamp(dist / R, 0, 1);
      var hue = Math.atan2(dy, dx) * 180 / Math.PI;
      setActive(hsvHex(hue, sat, clamp(D.light, 0.15, 1)), announce);
    }
    if (cv) {
      cv.addEventListener('pointerdown', function (e) {
        var r = cv.getBoundingClientRect();
        var dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2;
        var R = Math.min(r.width, r.height) / 2 - 3;
        if (Math.sqrt(dx * dx + dy * dy) > R * 1.14) return;
        D.dragging = true;
        D.ptrId = e.pointerId;
        try { cv.setPointerCapture(e.pointerId); } catch (err) {}
        e.preventDefault();
        pickAt(e, false);
      });
      cv.addEventListener('pointermove', function (e) {
        if (!D.dragging || e.pointerId !== D.ptrId) return;
        e.preventDefault();
        pickAt(e, false);
      });
      function endDrag(e) {
        if (e.pointerId !== D.ptrId) return;
        var was = D.dragging;
        D.dragging = false; D.ptrId = null;
        if (was && e.type === 'pointerup') pickAt(e, true);
      }
      cv.addEventListener('pointerup', endDrag);
      cv.addEventListener('pointercancel', endDrag);
      // Keyboard: left and right change hue, up and down change colour strength.
      cv.addEventListener('keydown', function (e) {
        var k = e.key;
        if (k !== 'ArrowLeft' && k !== 'ArrowRight' && k !== 'ArrowUp' && k !== 'ArrowDown') return;
        e.preventDefault();
        var hsv = hsvOf(D[D.slot]);
        if (k === 'ArrowLeft') hsv.h -= 6;
        else if (k === 'ArrowRight') hsv.h += 6;
        else if (k === 'ArrowUp') hsv.s = clamp(hsv.s + 0.06, 0, 1);
        else hsv.s = clamp(hsv.s - 0.06, 0, 1);
        setActive(hsvHex(hsv.h, hsv.s, clamp(D.light, 0.15, 1)), true);
      });
    }
    if (lightEl) {
      lightEl.addEventListener('input', function () {
        D.light = clamp(Number(lightEl.value) / 100, 0.15, 1);
        var hsv = hsvOf(D[D.slot]);
        setActive(hsvHex(hsv.h, hsv.s, D.light), false);
        setMsg('Lightness set to ' + lightEl.value + ' percent on the ' + SLOT_NAME[D.slot] + ' colour.');
      });
    }
    slotBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        D.slot = btn.getAttribute('data-slot');
        slotBtns.forEach(function (b) {
          var on = b === btn;
          var row = b.closest ? b.closest('.dslot') : null;
          if (row) row.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', String(on));
        });
        syncSliderToSlot();
        paint();
        setMsg('Now click or drag on the wheel to pick the ' + SLOT_NAME[D.slot] + ' colour.');
      });
    });
    copyBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-copy');
        var hex = D[key];
        if (!hex) return;
        copyText(hex, function (ok) {
          setMsg(ok ? 'Copied ' + hex + ' to the clipboard.' : 'Hex code: ' + hex + '. Copy it by hand if the clipboard is blocked.');
        });
        btn.classList.add('is-copied');
        window.setTimeout(function () { btn.classList.remove('is-copied'); }, 1300);
      });
    });
    presetBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var name = btn.getAttribute('data-preset');
        if (name === 'reset') {
          setPreset(lockedPalette(), 'Back to the locked palette.');
        } else if (PRESETS[name]) {
          setPreset(PRESETS[name], 'Preset: ' + btn.textContent + '.');
        }
      });
    });
    if (sampBtn) {
      sampBtn.addEventListener('click', function () {
        sampBtn.classList.remove('is-pressed');
        void sampBtn.offsetWidth;
        sampBtn.classList.add('is-pressed');
        setMsg('This is a sample button. It does not go anywhere.');
      });
    }

    // Start with the locked palette of the current theme.
    var startSet = lockedPalette();
    D.bg = startSet.bg; D.text = startSet.text; D.accent = startSet.accent;
    D.light = 1;
    paint();

    return {
      enter: function () { drawWheel(); },
      redraw: function () { drawWheel(); }
    };
  })();

  /* ======================================================================
     SHOWCASE: slide switching, arrows, tabs, keys, swipe, auto turn
     ====================================================================== */
  var panels = Array.prototype.slice.call(root.querySelectorAll('.hpanel'));
  var tabs = Array.prototype.slice.call(root.querySelectorAll('.hobbies__tab'));
  var prevBtn = document.getElementById('hPrev');
  var nextBtn = document.getElementById('hNext');
  var nowEl = document.getElementById('hNow');
  var n = panels.length;
  if (!n) return;

  var idx = 0;
  var time = 0;
  var autoAnchor = 0;
  var AUTO_EVERY = 9;      // seconds between auto turns
  var paused = false;      // hover or focus inside
  var interacted = false;  // the user is playing the active game
  var visible = true;
  var games = [foot, chess, design];

  function switchTo(next, manual) {
    var i = ((next % n) + n) % n;
    if (i === idx && !manual) return;
    idx = i;
    autoAnchor = 0;
    interacted = false;
    panels.forEach(function (p, k) {
      var on = k === idx;
      p.classList.toggle('is-active', on);
      p.setAttribute('aria-hidden', String(!on));
    });
    tabs.forEach(function (b) {
      var on = Number(b.getAttribute('data-goto')) === idx;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    if (nowEl) nowEl.textContent = (idx + 1) + ' of ' + n;
    foot.cancel();
    if (games[idx] && games[idx].enter) games[idx].enter();
  }

  if (prevBtn) prevBtn.addEventListener('click', function () { switchTo(idx - 1, true); });
  if (nextBtn) nextBtn.addEventListener('click', function () { switchTo(idx + 1, true); });
  tabs.forEach(function (b) {
    b.addEventListener('click', function () { switchTo(Number(b.getAttribute('data-goto')), true); });
  });

  // Keyboard arrows switch hobbies, unless a game is using the arrow keys.
  root.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    var t = e.target;
    if (t && t.closest && t.closest('.hgame, input, select, textarea')) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    switchTo(idx + (e.key === 'ArrowRight' ? 1 : -1), true);
  });

  // Swipe on the title band switches hobbies.
  Array.prototype.slice.call(root.querySelectorAll('[data-swipe]')).forEach(function (el) {
    var id = null, sx = 0, sy = 0;
    el.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      id = e.pointerId; sx = e.clientX; sy = e.clientY;
    });
    el.addEventListener('pointerup', function (e) {
      if (id === null || e.pointerId !== id) return;
      id = null;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.2) switchTo(idx + (dx < 0 ? 1 : -1), true);
    });
    el.addEventListener('pointercancel', function () { id = null; });
  });

  // Auto turn pauses while the pointer or focus is inside, and while a game is being played.
  function markPlaying(e) {
    var t = e.target;
    if (t && t.closest && t.closest('.hpanel.is-active .hgame')) interacted = true;
  }
  root.addEventListener('pointerdown', markPlaying);
  root.addEventListener('keydown', markPlaying);
  root.addEventListener('pointerenter', function () { paused = true; autoAnchor = 0; });
  root.addEventListener('pointerleave', function () { paused = false; interacted = false; autoAnchor = 0; });
  root.addEventListener('focusin', function () { paused = true; autoAnchor = 0; });
  root.addEventListener('focusout', function (e) {
    if (e.relatedTarget && root.contains(e.relatedTarget)) return;
    paused = false; interacted = false; autoAnchor = 0;
  });

  /* ---------- Shared frame loop ---------- */
  window.AkifLoop.add(function (now, dt) {
    if (!visible || document.hidden || isReduced()) return false;
    time += dt;
    if (!paused && !interacted) {
      if (!autoAnchor) autoAnchor = now;
      if (now - autoAnchor >= AUTO_EVERY * 1000) {
        autoAnchor = 0;
        switchTo(idx + 1, false);
      }
    } else {
      autoAnchor = 0;
    }
    var g = games[idx];
    if (g) {
      if (g.update) g.update(dt);
      if (g.draw) g.draw(time);
    }
    return true;
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible && !isReduced()) wake();
    }, { threshold: 0.05 }).observe(root);
  }
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && visible && !isReduced()) wake();
  });

  window.addEventListener('resize', debounce(function () {
    if (isReduced() && games[idx] && games[idx].draw) games[idx].draw(time);
  }, 150));
  if (window.AkifTheme) {
    window.AkifTheme.onChange(function () {
      design.redraw();
      if (isReduced() && games[idx] && games[idx].draw) games[idx].draw(time);
      else wake();
    });
  }
  if (reducedMQ.addEventListener) {
    reducedMQ.addEventListener('change', function () {
      if (isReduced()) {
        if (games[idx] && games[idx].draw) games[idx].draw(time);
        design.redraw();
      } else {
        wake();
      }
    });
  }

  /* ---------- Start ---------- */
  if (isReduced()) time = 1.2;
  switchTo(0, true);
  if (!isReduced()) wake();
})();
