/* ==========================================================================
   STORY — the front page scroll flight
   --------------------------------------------------------------------------
   One passive scroll listener and the shared AkifLoop (delta time) drive:
     1. Hero: paper plane banks, dives, and leaves a dashed trail
     2. Hero name: AKIF KHAN letters lift and fade in a stagger
     3. Five full screen scenes: big title letters rise fast, the section
        scales down as it leaves, the button arrives last
     4. Progress rail (labelled sections, click to jump)
     5. Scroll prompt that tells you what comes next and hides in the footer
   Native scroll only. Only transform and opacity change.
   Reduced motion: no flight, no zoom, calm fades only.
   ========================================================================== */
(function () {
  'use strict';

  if (document.body.getAttribute('data-page') !== 'home') return;

  var docEl = document.documentElement;
  var reducedMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  function isReduced() { return reducedMQ.matches; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function wake() { if (window.AkifLoop) window.AkifLoop.wake(); }

  var hero = document.getElementById('hero');
  var heroStage = document.getElementById('heroStage');
  var flight = document.getElementById('heroFlight');
  var trailCanvas = document.getElementById('trailCanvas');
  var flyer = document.getElementById('heroFlyer');
  var rail = document.getElementById('rail');
  var railNum = document.getElementById('railNum');
  var railName = document.getElementById('railName');
  var railButtons = Array.prototype.slice.call(document.querySelectorAll('.rail__dot'));
  var cue = document.getElementById('scrollCue');
  var cueText = document.getElementById('scrollCueText');
  var cueArrow = document.getElementById('scrollCueArrow');
  var heroLetters = Array.prototype.slice.call(document.querySelectorAll('.hero__name .px'));

  /* ---------- Fill the small readout strip from STATS ---------- */
  function fillStats() {
    var S = window.STATS || {};
    var yt = S.youtube || {};
    var map = { subscribers: yt.subscribers, videos: yt.videos, topics: yt.topics };
    Array.prototype.slice.call(document.querySelectorAll('[data-stat-text]')).forEach(function (el) {
      var key = el.getAttribute('data-stat-text');
      if (map[key] != null) el.textContent = String(map[key]);
    });
  }

  /* ---------- Sections in story order ---------- */
  function el(id) { return document.getElementById(id); }
  var sections = [
    { key: 'hero', el: hero, num: '01', name: 'Home', prompt: 'Scroll down to see more' },
    { key: 'projects', el: el('sec-projects'), num: '02', name: 'Projects', prompt: 'Scroll for About Me' },
    { key: 'about', el: el('sec-about'), num: '03', name: 'About Me', prompt: 'Scroll for YouTube' },
    { key: 'youtube', el: el('sec-youtube'), num: '04', name: 'YouTube', prompt: 'Scroll for Hobbies' },
    { key: 'hobbies', el: el('sec-hobbies'), num: '05', name: 'Hobbies', prompt: 'Scroll for Links' },
    { key: 'links', el: el('sec-links'), num: '06', name: 'Links', prompt: 'Scroll for the footer' },
    { key: 'footer', el: el('footer'), num: '07', name: 'Footer', prompt: 'Back to top' }
  ];

  // Each full screen scene: its wrapper, title letters, and progress values.
  var scenes = Array.prototype.slice.call(document.querySelectorAll('.scene')).map(function (scene) {
    return {
      el: scene,
      inner: scene.querySelector('.scene__inner'),
      title: scene.querySelector('.scene__title'),
      letters: Array.prototype.slice.call(scene.querySelectorAll('.scene__title .px')),
      top: 0
    };
  });

  /* ---------- Cached layout (kept out of the scroll handler) ---------- */
  var layout = { w: 1, h: 1, heroH: 1, tops: [], sceneTops: [], max: 0, dpr: 1 };
  var trailCtx = trailCanvas ? trailCanvas.getContext('2d') : null;

  function measure() {
    layout.w = Math.max(1, window.innerWidth);
    layout.h = Math.max(1, window.innerHeight);
    layout.heroH = Math.max(1, hero ? hero.offsetHeight : 1);
    layout.dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    layout.max = Math.max(0, docEl.scrollHeight - window.innerHeight);
    layout.tops = sections.map(function (s) {
      if (!s.el) return 0;
      return s.el.getBoundingClientRect().top + window.scrollY;
    });
    scenes.forEach(function (sc, i) {
      sc.top = layout.tops[i + 1] || 0;
    });
    // Flight runs across hero and scene starts, up to the Links scene.
    layout.sceneTops = [0].concat(scenes.map(function (sc) { return sc.top; }));
    // Size the trail canvas to the viewport. Pixel ratio is capped at 1.5.
    if (trailCanvas && trailCtx) {
      var tw = Math.round(layout.w * layout.dpr);
      var th = Math.round(layout.h * layout.dpr);
      if (trailCanvas.width !== tw || trailCanvas.height !== th) {
        trailCanvas.width = tw;
        trailCanvas.height = th;
      }
      trailCtx.setTransform(layout.dpr, 0, 0, layout.dpr, 0, 0);
    }
  }

  var resizeTimer = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(function () { measure(); paintAll(window.scrollY, performance.now()); wake(); }, 140);
  });
  window.addEventListener('load', function () { measure(); paintAll(window.scrollY, performance.now()); });
  // Fonts and the 3D hero can change the hero height after first paint.
  function remeasure() { measure(); paintAll(window.scrollY, performance.now()); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);
  if ('ResizeObserver' in window && hero) {
    new ResizeObserver(remeasure).observe(hero);
  }

  /* ---------- Progress rail + scroll prompt ---------- */
  var activeKey = '';
  var shownPrompt = '';
  var shownCompact = null;
  var shownHidden = null;

  function findActive(y) {
    if (y >= layout.max - 4) return 'footer';
    var focal = y + layout.h * 0.45;
    var key = sections[0].key;
    for (var i = 0; i < sections.length; i++) {
      if (layout.tops[i] <= focal + 1) key = sections[i].key;
    }
    return key;
  }

  function paintActive(y) {
    var key = findActive(y);
    var sec = sections[0];
    for (var i = 0; i < sections.length; i++) if (sections[i].key === key) sec = sections[i];

    if (key !== activeKey) {
      activeKey = key;
      document.body.setAttribute('data-hue', key);
      scenes.forEach(function (sc) { sc.el.classList.toggle('is-current', sc.el.getAttribute('data-scene') === key); });
      if (railNum) railNum.textContent = sec.num;
      if (railName) railName.textContent = sec.name;
      railButtons.forEach(function (b) {
        var on = b.getAttribute('data-rail') === key;
        b.classList.toggle('is-active', on);
        if (on) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
      });
    }

    // In the hero the prompt stays big, then turns compact with the next step.
    var pastHero = key !== 'hero' || y > layout.heroH * 0.28;
    var prompt = sec.prompt;
    if (key === 'hero' && y > layout.heroH * 0.25) prompt = 'Scroll for Projects';
    var footerTop = layout.tops[6] || layout.max;
    var hidden = key === 'footer' || y > footerTop - layout.h * 0.18;
    var compact = pastHero && !hidden;

    if (cue) {
      if (prompt !== shownPrompt) {
        shownPrompt = prompt;
        if (cueText) cueText.textContent = prompt;
        cue.setAttribute('aria-label', prompt + (hidden ? '' : '. Click to go to the next part.'));
        if (cueArrow) cueArrow.textContent = hidden ? '\u2191' : '\u2193';
      }
      if (compact !== shownCompact) {
        shownCompact = compact;
        cue.classList.toggle('is-compact', compact);
      }
      if (hidden !== shownHidden) {
        shownHidden = hidden;
        cue.classList.toggle('is-hidden', hidden);
        cue.classList.toggle('is-top', hidden);
        cue.setAttribute('aria-hidden', hidden ? 'true' : 'false');
        cue.tabIndex = hidden ? -1 : 0;
      }
    }
  }

  function scrollToKey(key) {
    var idx = -1;
    for (var i = 0; i < sections.length; i++) if (sections[i].key === key) idx = i;
    if (idx < 0 || !sections[idx].el) return;
    var top;
    if (key === 'hero') top = 0;
    else if (key === 'footer') top = layout.max;
    else top = layout.tops[idx] || 0;
    window.scrollTo({ top: Math.max(0, top), left: 0, behavior: isReduced() ? 'auto' : 'smooth' });
  }

  if (cue) {
    cue.addEventListener('click', function () {
      var i = 0;
      for (var n = 0; n < sections.length; n++) if (sections[n].key === activeKey) i = n;
      if (activeKey === 'footer') { scrollToKey('hero'); return; }
      scrollToKey(sections[Math.min(sections.length - 1, i + 1)].key);
    });
  }
  railButtons.forEach(function (b) {
    b.addEventListener('click', function () { scrollToKey(b.getAttribute('data-rail')); });
  });

  /* ---------- Scroll flight: plane path + dashed trail ---------- */
  function bez(p0, p1, p2, p3, t) {
    var v = 1 - t;
    return v * v * v * p0 + 3 * v * v * t * p1 + 3 * v * t * t * p2 + t * t * t * p3;
  }
  function bezD(p0, p1, p2, p3, t) {
    var v = 1 - t;
    return 3 * v * v * (p1 - p0) + 6 * v * t * (p2 - p1) + 3 * t * t * (p3 - p2);
  }
  // Two paths as screen fractions: one flies right to left, the next left to right.
  var PATHS = [
    { x: [0.88, 0.66, 0.36, -0.14], y: [0.26, 0.06, 0.34, 0.94] },
    { x: [0.12, 0.34, 0.64, 1.14], y: [0.30, 0.08, 0.38, 0.94] }
  ];
  var flightShown = false;

  function trailPalette() {
    if (window.AkifTheme) {
      var p = window.AkifTheme.palette();
      return { ink: p.ink, green: p.green };
    }
    return { ink: '#363635', green: '#81E979' };
  }

  function clearFlight() {
    if (trailCtx) trailCtx.clearRect(0, 0, layout.w, layout.h);
    if (flyer) flyer.style.opacity = '0';
    flightShown = false;
  }

  function paintFlight(y, now) {
    if (!hero || !flight || !flyer) return false;
    var bounds = layout.sceneTops;
    var last = bounds.length - 1;
    if (y <= 0 || y >= bounds[last]) {
      if (flightShown) clearFlight();
      return false;
    }
    // Find which scene step the scroll is in.
    var seg = 0;
    for (var i = 0; i < last; i++) {
      if (y >= bounds[i] && y <= bounds[i + 1]) { seg = i; break; }
    }
    var span = Math.max(1, bounds[seg + 1] - bounds[seg]);
    var t = clamp((y - bounds[seg]) / span, 0, 1);
    var raw = clamp((t - 0.04) / 0.90, 0, 1);
    if (raw <= 0.001 || raw >= 0.999) {
      if (flightShown) clearFlight();
      return false;
    }
    flightShown = true;
    var w = layout.w, h = layout.h;
    var P = PATHS[seg % 2];
    var x = bez(P.x[0], P.x[1], P.x[2], P.x[3], raw) * w;
    var yy = bez(P.y[0], P.y[1], P.y[2], P.y[3], raw) * h;
    var dx = bezD(P.x[0], P.x[1], P.x[2], P.x[3], raw);
    var dy = bezD(P.y[0], P.y[1], P.y[2], P.y[3], raw) * (h / w);
    var ang = Math.atan2(dy, dx) * 180 / Math.PI;
    // The plane banks as it turns, then levels out for the dive.
    var bank = 0.78 + 0.22 * Math.sin(raw * Math.PI);
    var scale = clamp(Math.min(w, h) / 920, 0.55, 0.95);
    var fade = clamp(raw / 0.06, 0, 1) * clamp((1 - raw) / 0.10, 0, 1);
    var size = 78 * scale;
    flyer.style.opacity = fade.toFixed(3);
    flyer.style.transform = 'translate3d(' + (x - size / 2).toFixed(1) + 'px,' + (yy - size / 2).toFixed(1) + 'px,0) rotate(' + ang.toFixed(2) + 'deg) scale(1,' + bank.toFixed(3) + ')';

    // Dashed trail behind the plane, drawn on the viewport canvas.
    if (trailCtx) {
      var c = trailCtx;
      var pal = trailPalette();
      c.clearRect(0, 0, w, h);
      c.save();
      c.lineWidth = Math.max(1.4, 2.2 * scale);
      c.lineCap = 'round';
      c.setLineDash([9 * scale, 7 * scale]);
      c.lineDashOffset = -now * 0.035;
      c.strokeStyle = pal.ink;
      c.globalAlpha = 0.75 * fade;
      c.beginPath();
      var steps = 34;
      var upto = Math.max(2, Math.ceil(steps * raw));
      for (var k = 0; k <= upto; k++) {
        var u = (k / steps) * raw;
        var px = bez(P.x[0], P.x[1], P.x[2], P.x[3], u) * w;
        var py = bez(P.y[0], P.y[1], P.y[2], P.y[3], u) * h;
        if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.stroke();
      // A soft green echo line under the dashed ink line.
      c.setLineDash([3 * scale, 13 * scale]);
      c.lineDashOffset = now * 0.02;
      c.strokeStyle = pal.green;
      c.globalAlpha = 0.55 * fade;
      c.lineWidth = Math.max(2, 3 * scale);
      c.stroke();
      c.restore();
    }
    return true;
  }

  /* ---------- Hero name: split, lift, and fade in a stagger ---------- */
  function paintLetters(y) {
    if (!heroLetters.length) return;
    var p = clamp(y / (layout.heroH * 0.76), 0, 1);
    for (var i = 0; i < heroLetters.length; i++) {
      var el = heroLetters[i];
      if (p <= 0.001) {
        if (el.style.getPropertyValue('--fly-o')) {
          el.style.setProperty('--fly-x', '0px');
          el.style.setProperty('--fly-y', '0px');
          el.style.setProperty('--fly-r', '0deg');
          el.style.setProperty('--fly-o', '1');
        }
        continue;
      }
      var col = i % 4; // AKIF and KHAN each have four letters
      var local = clamp((p - i * 0.015) / 0.70, 0, 1);
      var e = easeOut(local);
      var fx = ((col - 1.5) * 8) * e;
      var fy = -(18 + (col % 2) * 6) * e;
      var fr = (col < 2 ? -1 : 1) * 2.2 * e;
      el.style.setProperty('--fly-x', fx.toFixed(1) + 'px');
      el.style.setProperty('--fly-y', fy.toFixed(1) + 'px');
      el.style.setProperty('--fly-r', fr.toFixed(2) + 'deg');
      el.style.setProperty('--fly-o', '1');
    }
  }

  /* ---------- Scene titles: clickable, cursor-near letters, plane loop ---------- */
  var hoverState = { lastNow: 0 };
  function hexToRgb(hex) {
    var h = String(hex || '#81E979').replace('#', '');
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
  }
  function titlePalette() {
    var p = window.AkifTheme ? window.AkifTheme.palette() : { ink: '#363635', green: '#81E979' };
    return { ink: hexToRgb(p.ink), green: hexToRgb(p.green), inkHex: p.ink, greenHex: p.green };
  }
  scenes.forEach(function (sc) {
    var title = sc.title;
    if (!title) return;
    sc.hover = false; sc.hov = 0; sc.leave = false;
    sc.nearT = sc.letters.map(function () { return 0; });
    sc.near = sc.letters.map(function () { return 0; });
    sc.rects = [];
    sc.titleRect = null;
    title.setAttribute('role', 'link');
    title.setAttribute('tabindex', '0');
    title.setAttribute('data-cursor', 'open');
    title.title = 'Open the ' + (title.getAttribute('aria-label') || '') + ' page';
    title.addEventListener('click', function (e) {
      e.preventDefault();
      var cta = sc.el.querySelector('.scene__cta');
      if (cta) cta.click();
    });
    title.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        var cta = sc.el.querySelector('.scene__cta');
        if (cta) cta.click();
      }
    });
    function cacheRects() {
      sc.titleRect = title.getBoundingClientRect();
      sc.rects = sc.letters.map(function (px) { return px.getBoundingClientRect(); });
    }
    title.addEventListener('pointerenter', function (e) {
      if (e.pointerType !== 'mouse' || isReduced()) return;
      cacheRects();
      sc.hover = true; sc.hov = 0;
      title.classList.add('is-hover');
      startTitleLoop(sc);
      wake();
    });
    title.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' || isReduced()) return;
      if (!sc.titleRect) cacheRects();
      for (var i = 0; i < sc.rects.length; i++) {
        var r = sc.rects[i];
        var dx = e.clientX - (r.left + r.width / 2);
        var dy = e.clientY - (r.top + r.height / 2);
        var d = Math.sqrt(dx * dx + dy * dy);
        sc.nearT[i] = clamp(1 - d / 170, 0, 1);
      }
      wake();
    });
    title.addEventListener('pointerleave', function () {
      sc.hover = false;
      for (var i = 0; i < sc.nearT.length; i++) sc.nearT[i] = 0;
      title.classList.remove('is-hover');
      if (titleLoop.key === sc.el.getAttribute('data-scene')) cancelTitleLoop();
      wake();
    });
  });

  /* ---------- Small plane loop when a title is hovered ---------- */
  var titleLoop = { start: -1, sc: null, key: '' };
  function cancelTitleLoop() {
    if (titleLoop.start < 0) return;
    titleLoop.start = -1; titleLoop.sc = null; titleLoop.key = '';
    if (trailCtx) trailCtx.clearRect(0, 0, layout.w, layout.h);
    if (flyer) flyer.style.opacity = '0';
    wake();
  }
  function startTitleLoop(sc) {
    if (!trailCtx || !flyer || !sc.titleRect || sc.titleRect.top < 0 || sc.titleRect.bottom > layout.h) return;
    titleLoop.start = performance.now();
    titleLoop.key = sc.el.getAttribute('data-scene');
    titleLoop.sc = {
      x: clamp(sc.titleRect.left + sc.titleRect.width * 0.72, 120, layout.w - 150),
      y: clamp(sc.titleRect.top + sc.titleRect.height * 0.35, 100, layout.h - 150)
    };
  }
  function paintTitleLoop(now) {
    if (titleLoop.start < 0 || isReduced()) return false;
    var t = (now - titleLoop.start) / 1050;
    if (titleLoop.key && titleLoop.key !== activeKey) {
      titleLoop.start = -1; titleLoop.sc = null; titleLoop.key = '';
      if (trailCtx) trailCtx.clearRect(0, 0, layout.w, layout.h);
      flyer.style.opacity = '0';
      return false;
    }
    if (t >= 1 || !titleLoop.sc) {
      titleLoop.start = -1; titleLoop.sc = null; titleLoop.key = '';
      paintAll(window.scrollY, now);
      return false;
    }
    var c = trailCtx, pt = titleLoop.sc;
    var rx = clamp(layout.w * 0.075, 52, 104), ry = rx * 0.52;
    var cx = pt.x + rx * 1.15, cy = pt.y - ry * 0.25;
    c.clearRect(0, 0, layout.w, layout.h);
    c.save();
    c.lineWidth = 1.8;
    c.setLineDash([8, 7]);
    c.strokeStyle = titlePalette().inkHex;
    c.globalAlpha = 0.8;
    c.beginPath();
    var steps = 40, upto = Math.max(2, Math.ceil(steps * t));
    for (var k = 0; k <= upto; k++) {
      var u = (k / steps) * Math.min(1, t + 0.08);
      var px = cx + Math.cos(u * Math.PI * 2) * rx;
      var py = cy + Math.sin(u * Math.PI * 2) * ry - Math.sin(u * Math.PI) * 14;
      if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.stroke();
    c.setLineDash([2, 12]);
    c.strokeStyle = titlePalette().greenHex;
    c.lineWidth = 2.4;
    c.globalAlpha = 0.75;
    c.stroke();
    c.restore();
    var a = Math.min(1, t) * Math.PI * 2;
    var fx = cx + Math.cos(a) * rx;
    var fy = cy + Math.sin(a) * ry - Math.sin(a * 0.5) * 14;
    var sz = 46;
    flyer.style.opacity = clamp((1 - t) / 0.16, 0, 1).toFixed(3);
    flyer.style.transform = 'translate3d(' + (fx - sz / 2).toFixed(1) + 'px,' + (fy - sz / 2).toFixed(1) + 'px,0) rotate(' + (a * 180 / Math.PI + 110).toFixed(1) + 'deg) scale(0.86)';
    return true;
  }

  function paintSceneHover(now) {
    var dt = hoverState.lastNow ? Math.min(0.05, (now - hoverState.lastNow) / 1000) : 0.016;
    hoverState.lastNow = now;
    var need = false;
    var pal = titlePalette();
    for (var si = 0; si < scenes.length; si++) {
      var sc = scenes[si];
      if (!sc.title || !sc.letters.length) continue;
      var active = sc.hover || sc.hov > 0.002 || sc.leave;
      if (!active) continue;
      sc.hov += ((sc.hover ? 1 : 0) - sc.hov) * Math.min(1, dt * (sc.hover ? 4.2 : 7));
      var anyNear = false;
      for (var i = 0; i < sc.letters.length; i++) {
        sc.near[i] += (sc.nearT[i] - sc.near[i]) * Math.min(1, dt * 16);
        if (sc.near[i] > 0.002 || sc.nearT[i] > 0.002) anyNear = true;
        var px = sc.letters[i];
        var local = clamp((sc.hov - i * 0.055) / 0.62, 0, 1);
        var lift = clamp((sc.hov - i * 0.045) / 0.46, 0, 1);
        var near = clamp(sc.near[i], 0, 1);
        var mix = local * local * (3 - 2 * local);
        // Outline first, then green fill sweeps left to right.
        px.style.color = 'rgba(' + pal.green.r + ',' + pal.green.g + ',' + pal.green.b + ',' + (0.08 + 0.92 * mix).toFixed(3) + ')';
        px.style.webkitTextStroke = ((1.8 * sc.hov)).toFixed(2) + 'px ' + pal.inkHex;
        px.style.setProperty('--hlift', (lift * 0.10).toFixed(3) + 'em');
        px.style.setProperty('--near', near.toFixed(3));
      }
      if (sc.hov > 0.002 || anyNear || sc.hover) {
        need = true;
        sc.leave = true;
      } else {
        // Fully settled: clean inline styles.
        sc.leave = false;
        for (var j = 0; j < sc.letters.length; j++) {
          var el = sc.letters[j];
          el.style.color = '';
          el.style.webkitTextStroke = '';
          el.style.removeProperty('--hlift');
          el.style.removeProperty('--near');
        }
      }
    }
    return need;
  }

  /* ---------- Scenes: letter stagger, scale down as they leave ---------- */
  function clearSceneVars(sc) {
    if (sc.inner) {
      sc.inner.style.removeProperty('--in');
      sc.inner.style.removeProperty('--cta');
      sc.inner.style.removeProperty('--out');
    }
    sc.letters.forEach(function (px) {
      px.style.removeProperty('--sx');
      px.style.removeProperty('--sy');
      px.style.removeProperty('--sr');
      px.style.removeProperty('--so');
    });
  }

  function paintScenes(y) {
    var vh = layout.h;
    for (var s = 0; s < scenes.length; s++) {
      var sc = scenes[s];
      if (!sc.inner) continue;
      var top = sc.top - y;
      // Enter: letters rise as the section comes up the screen.
      var inP = clamp((vh - top) / (vh * 0.72), 0, 1);
      // Exit: section scales down and fades as it leaves the top.
      var outP = clamp((-top - vh * 0.45) / (vh * 0.55), 0, 1);
      sc.inner.style.setProperty('--in', easeOut(inP).toFixed(3));
      sc.inner.style.setProperty('--cta', easeOut(clamp((inP - 0.42) / 0.58, 0, 1)).toFixed(3));
      sc.inner.style.setProperty('--out', easeOut(outP).toFixed(3));
      for (var i = 0; i < sc.letters.length; i++) {
        var px = sc.letters[i];
        var lp = clamp((inP - i * 0.028) / 0.64, 0, 1);
        var e = easeOut(lp);
        var side = i % 2 ? 1 : -1;
        px.style.setProperty('--sx', (side * (1 - e) * 0.05).toFixed(3) + 'em');
        px.style.setProperty('--sy', ((1 - e) * 1.06).toFixed(3) + 'em');
        px.style.setProperty('--sr', (side * (1 - e) * 4).toFixed(2) + 'deg');
        px.style.setProperty('--so', clamp(e * 1.6, 0, 1).toFixed(3));
      }
    }
  }

  /* ---------- One shared loop draw ---------- */
  // The 3D stage fades and shrinks early as the hero leaves, so it never shows up as a cropped giant plane.
  function paintHeroStage(y) {
    if (!heroStage) return;
    var p = clamp(y / (layout.heroH * 0.44), 0, 1);
    if (p <= 0.001) {
      heroStage.style.opacity = ''; heroStage.style.transform = '';
      heroStage.style.visibility = ''; heroStage.style.pointerEvents = '';
      return;
    }
    var e = p * p * (3 - 2 * p);
    heroStage.style.opacity = (1 - e).toFixed(3);
    heroStage.style.transform = isReduced() ? '' : 'translate3d(0,' + (e * 42).toFixed(1) + 'px,0) scale(' + (1 - e * 0.22).toFixed(3) + ')';
    heroStage.style.visibility = p >= 0.999 ? 'hidden' : 'visible';
    heroStage.style.pointerEvents = p > 0.08 ? 'none' : '';
  }

  function paintAll(y, now) {
    paintActive(y);
    paintHeroStage(y);
    if (isReduced()) return false;
    paintLetters(y);
    paintScenes(y);
    return paintFlight(y, now);
  }

  function frame(now) {
    if (isReduced()) return false;
    var need = paintAll(window.scrollY, now);
    if (paintSceneHover(now)) need = true;
    if (paintTitleLoop(now)) need = true;
    return need;
  }

  // One passive scroll listener for the whole story.
  window.addEventListener('scroll', function () {
    if (isReduced()) { paintActive(window.scrollY); return; }
    if (window.AkifLoop) window.AkifLoop.wake();
    else paintAll(window.scrollY, performance.now());
  }, { passive: true });

  /* ---------- Reveal for the footer ---------- */
  function initStoryReveal() {
    var els = Array.prototype.slice.call(document.querySelectorAll('#footer[data-story]'));
    if (!els.length) return;
    if (isReduced() || !('IntersectionObserver' in window)) {
      els.forEach(function (e) { e.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    els.forEach(function (e) { io.observe(e); });
  }

  /* ---------- Start ---------- */
  fillStats();
  if (trailCtx) trailCtx.clearRect(0, 0, 10, 10);
  measure();
  paintAll(window.scrollY, performance.now());
  initStoryReveal();
  if (window.AkifLoop) { window.AkifLoop.add(frame); wake(); }

  function onMotionChange() {
    if (isReduced()) {
      if (flightShown) clearFlight();
      heroLetters.forEach(function (el) {
        el.style.setProperty('--fly-x', '0px');
        el.style.setProperty('--fly-y', '0px');
        el.style.setProperty('--fly-r', '0deg');
        el.style.setProperty('--fly-o', '1');
      });
      scenes.forEach(clearSceneVars);
      paintActive(window.scrollY);
    } else {
      measure();
      paintAll(window.scrollY, performance.now());
      wake();
    }
  }
  if (reducedMQ.addEventListener) reducedMQ.addEventListener('change', onMotionChange);
  else if (reducedMQ.addListener) reducedMQ.addListener(onMotionChange);
})();
