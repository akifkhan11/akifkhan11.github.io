/* ==========================================================================
   STORY — the front page scroll flight
   --------------------------------------------------------------------------
   One passive scroll listener and the shared AkifLoop (delta time) drive:
     1. Hero flight: paper plane banks, dives, and leaves a dashed trail
     2. Hero name: AKIF KHAN letters split, lift, and fade in a stagger
     3. Readouts, index rows, previews, and footer reveals
     4. Progress rail (current section name and number, click to jump)
     5. Scroll prompt that tells you what comes next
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

  /* ---------- Sections in story order ---------- */
  function el(id) { return document.getElementById(id); }
  var sections = [
    { key: 'hero', el: hero, num: '01', name: 'Home', prompt: 'Scroll down to see more' },
    { key: 'readouts', el: el('readouts'), num: '02', name: 'Readouts', prompt: 'Scroll for Projects' },
    { key: 'projects', el: el('sec-projects'), num: '03', name: 'Projects', prompt: 'Scroll for About Me', chapter: 'projects' },
    { key: 'about', el: el('sec-about'), num: '04', name: 'About Me', prompt: 'Scroll for YouTube', chapter: 'about' },
    { key: 'youtube', el: el('sec-youtube'), num: '05', name: 'YouTube', prompt: 'Scroll for Hobbies', chapter: 'youtube' },
    { key: 'hobbies', el: el('sec-hobbies'), num: '06', name: 'Hobbies', prompt: 'Scroll for Links', chapter: 'hobbies' },
    { key: 'links', el: el('sec-links'), num: '07', name: 'Links', prompt: 'Scroll for the footer', chapter: 'links' },
    { key: 'footer', el: document.getElementById('footer'), num: '08', name: 'Footer', prompt: 'Back to top' }
  ];

  /* ---------- Cached layout (kept out of the scroll handler) ---------- */
  var layout = { w: 1, h: 1, heroH: 1, tops: [], dpr: 1, offset: 8 };
  var trailCtx = trailCanvas ? trailCanvas.getContext('2d') : null;

  function measure() {
    // The flight layer is fixed to the screen, so the path uses the viewport box.
    layout.w = Math.max(1, window.innerWidth);
    layout.h = Math.max(1, window.innerHeight);
    layout.heroH = Math.max(1, hero ? hero.offsetHeight : 1);
    layout.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    layout.tops = sections.map(function (s) {
      if (!s.el) return 0;
      var r = s.el.getBoundingClientRect();
      return r.top + window.scrollY;
    });
    // Jumps land below the fixed nav. On small screens the rail sits in a
    // strip under the nav, so jumps also clear that strip.
    var nav = document.getElementById('nav');
    layout.offset = Math.round((nav ? nav.getBoundingClientRect().height : 64) + 8);
    if (rail) {
      var rr = rail.getBoundingClientRect();
      if (rr.width > window.innerWidth * 0.6) layout.offset = Math.round(rr.bottom + 8);
    }
    // Size the trail canvas to the hero box. Pixel ratio is capped at 1.5.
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
    resizeTimer = window.setTimeout(function () { measure(); paintActive(window.scrollY); wake(); }, 140);
  });
  window.addEventListener('load', function () { measure(); paintActive(window.scrollY); });

  /* ---------- Progress rail + scroll prompt ---------- */
  var activeKey = '';
  function findActive(y) {
    var max = Math.max(0, docEl.scrollHeight - window.innerHeight);
    if (y >= max - 4) return 'footer';
    var focal = y + window.innerHeight * 0.45;
    var key = sections[0].key;
    for (var i = 0; i < sections.length; i++) {
      if (layout.tops[i] <= focal + 1) key = sections[i].key;
    }
    return key;
  }

  function paintActive(y) {
    var key = findActive(y);
    if (key === activeKey) return;
    activeKey = key;
    var sec = sections[0];
    for (var i = 0; i < sections.length; i++) if (sections[i].key === key) sec = sections[i];

    if (railNum) railNum.textContent = sec.num;
    if (railName) railName.textContent = sec.name;
    railButtons.forEach(function (b) {
      var on = b.getAttribute('data-rail') === key;
      b.classList.toggle('is-active', on);
      if (on) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
    if (cueText) cueText.textContent = sec.prompt;
    if (cueArrow) cueArrow.textContent = key === 'footer' ? '\u2191' : '\u2193';
    if (cue) {
      cue.classList.toggle('is-compact', key !== 'hero');
      cue.classList.toggle('is-top', key === 'footer');
      cue.classList.toggle('is-hidden', key === 'footer');
      cue.setAttribute('aria-hidden', key === 'footer' ? 'true' : 'false');
      cue.tabIndex = key === 'footer' ? -1 : 0;
      cue.setAttribute('aria-label', sec.prompt + (key === 'footer' ? '' : '. Click to go to the next part.'));
    }
    // Tell the index previews which chapter sits at the scroll centre.
    if (window.AkifDoors) {
      if (sec.chapter) window.AkifDoors.setCenter(sec.chapter);
      else if (key === 'hero' || key === 'readouts') window.AkifDoors.setCenter('projects');
      else if (key === 'footer') window.AkifDoors.setCenter('links');
    }
  }

  function scrollToKey(key) {
    var target = null;
    for (var i = 0; i < sections.length; i++) if (sections[i].key === key) target = sections[i];
    if (!target || !target.el) return;
    var top = target.key === 'hero' ? 0 : (layout.tops[sections.indexOf(target)] || 0);
    // Leave room for the fixed nav, and for the rail strip on small screens.
    if (target.key !== 'hero' && target.key !== 'footer') top -= layout.offset;
    window.scrollTo({ top: Math.max(0, top), left: 0, behavior: isReduced() ? 'auto' : 'smooth' });
  }

  if (cue) {
    cue.addEventListener('click', function () {
      var i = 0;
      for (var n = 0; n < sections.length; n++) if (sections[n].key === activeKey) i = n;
      if (activeKey === 'footer') { window.scrollTo({ top: 0, left: 0, behavior: isReduced() ? 'auto' : 'smooth' }); return; }
      scrollToKey(sections[Math.min(sections.length - 1, i + 1)].key);
    });
  }
  railButtons.forEach(function (b) {
    b.addEventListener('click', function () { scrollToKey(b.getAttribute('data-rail')); });
  });

  /* ---------- Hero flight: plane path + dashed trail ---------- */
  function bez(p0, p1, p2, p3, t) {
    var v = 1 - t;
    return v * v * v * p0 + 3 * v * v * t * p1 + 3 * v * t * t * p2 + t * t * t * p3;
  }
  function bezD(p0, p1, p2, p3, t) {
    var v = 1 - t;
    return 3 * v * v * (p1 - p0) + 6 * v * t * (p2 - p1) + 3 * t * t * (p3 - p2);
  }
  // Control points as fractions of the screen. Right to left, then a dive out.
  var PATH = {
    x: [0.84, 0.66, 0.34, -0.16],
    y: [0.36, 0.04, 0.34, 1.02]
  };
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
    var p = clamp(y / (layout.heroH * 0.94), 0, 1);
    if (p <= 0.015 || p >= 0.99) {
      if (flightShown) clearFlight();
      return false;
    }
    flightShown = true;
    var w = layout.w, h = layout.h;

    // Progress along the curve: the plane starts as the hero leaves and exits
    // cleanly just before the readouts settle.
    var raw = clamp((p - 0.06) / 0.88, 0, 1);
    var t = raw;
    var x = bez(PATH.x[0], PATH.x[1], PATH.x[2], PATH.x[3], t) * w;
    var yy = bez(PATH.y[0], PATH.y[1], PATH.y[2], PATH.y[3], t) * h;
    var dx = bezD(PATH.x[0], PATH.x[1], PATH.x[2], PATH.x[3], t);
    var dy = bezD(PATH.y[0], PATH.y[1], PATH.y[2], PATH.y[3], t) * (h / w);
    var ang = Math.atan2(dy, dx) * 180 / Math.PI;
    // The plane banks as it turns, then levels out for the dive.
    var bank = 0.78 + 0.22 * Math.sin(t * Math.PI);
    var scale = clamp(Math.min(w, h) / 820, 0.62, 1.1);
    var fade = clamp(raw / 0.06, 0, 1) * clamp((1 - raw) / 0.10, 0, 1);
    var size = 88 * scale;
    flyer.style.opacity = fade.toFixed(3);
    flyer.style.transform = 'translate3d(' + (x - size / 2).toFixed(1) + 'px,' + (yy - size / 2).toFixed(1) + 'px,0) rotate(' + ang.toFixed(2) + 'deg) scale(1,' + bank.toFixed(3) + ')';

    // Dashed trail behind the plane, drawn on a small canvas.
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
      var upto = Math.max(2, Math.ceil(steps * t));
      for (var i = 0; i <= upto; i++) {
        var u = (i / steps) * (t <= 0 ? 1 : t);
        var px = bez(PATH.x[0], PATH.x[1], PATH.x[2], PATH.x[3], u) * w;
        var py = bez(PATH.y[0], PATH.y[1], PATH.y[2], PATH.y[3], u) * h;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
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
    var p = clamp(y / (layout.heroH * 0.80), 0, 1);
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
      var fx = ((col - 1.5) * 26) * e;
      var fy = -(26 + (col % 2) * 14) * e;
      var fr = (col < 2 ? -1 : 1) * 7 * e;
      el.style.setProperty('--fly-x', fx.toFixed(1) + 'px');
      el.style.setProperty('--fly-y', fy.toFixed(1) + 'px');
      el.style.setProperty('--fly-r', fr.toFixed(2) + 'deg');
      el.style.setProperty('--fly-o', (1 - e).toFixed(3));
    }
  }

  /* ---------- One shared loop draw ---------- */
  function syncCue(y) {
    // The prompt shrinks as soon as the hero starts to leave, so it never
    // covers the readout cards as they come up.
    if (cue && activeKey === 'hero') cue.classList.toggle('is-compact', y > layout.heroH * 0.28);
  }

  function frame(now) {
    if (isReduced()) return false;
    var y = window.scrollY;
    paintActive(y);
    syncCue(y);
    paintLetters(y);
    return paintFlight(y, now);
  }

  // One passive scroll listener for the whole story.
  window.addEventListener('scroll', function () {
    if (isReduced()) { paintActive(window.scrollY); syncCue(window.scrollY); return; }
    if (window.AkifLoop) window.AkifLoop.wake();
    else { paintActive(window.scrollY); paintLetters(window.scrollY); paintFlight(window.scrollY, performance.now()); }
  }, { passive: true });

  /* ---------- Reveals: calm entry for readouts, chapters, footer ---------- */
  function initStoryReveal() {
    var els = Array.prototype.slice.call(document.querySelectorAll('[data-story]'));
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

  // Broken YouTube thumbnails in the home preview simply hide, so a tile
  // still shows its play mark and label.
  Array.prototype.slice.call(document.querySelectorAll('.ytmini img')).forEach(function (img) {
    img.addEventListener('error', function () { img.classList.add('is-broken'); });
  });

  /* ---------- Start ---------- */
  if (trailCtx) trailCtx.clearRect(0, 0, 10, 10);
  measure();
  paintActive(window.scrollY);
  if (!isReduced()) {
    paintLetters(window.scrollY);
    paintFlight(window.scrollY, performance.now());
  }
  initStoryReveal();
  if (window.AkifLoop) window.AkifLoop.add(frame);

  function onMotionChange() {
    if (isReduced()) {
      if (flightShown) clearFlight();
      heroLetters.forEach(function (el) {
        el.style.setProperty('--fly-x', '0px');
        el.style.setProperty('--fly-y', '0px');
        el.style.setProperty('--fly-r', '0deg');
        el.style.setProperty('--fly-o', '1');
      });
      paintActive(window.scrollY);
    } else {
      wake();
    }
  }
  if (reducedMQ.addEventListener) reducedMQ.addEventListener('change', onMotionChange);
  else if (reducedMQ.addListener) reducedMQ.addListener(onMotionChange);
})();
