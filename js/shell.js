/* ==========================================================================
   SHELL — shared behaviour for every page
   --------------------------------------------------------------------------
   1. Theme (PAPER is the default, TEST CELL is saved in localStorage)
   2. One shared requestAnimationFrame loop with delta time
   3. Nav (menu button, shrink on scroll, letters react, links pull, airspeed)
   4. Custom cursor (ring, dot, ticks, label, click wave)
   5. Page transition wipe
   6. Text splitting and scroll reveal
   7. Readout gauges that count up from STATS
   8. Footer back to top
   9. Background parallax layers
   ========================================================================== */
(function () {
  'use strict';

  var docEl = document.documentElement;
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

  /* ======================================================================
     1. THEME — palette values for CSS and for the canvas scripts
     ====================================================================== */
  var THEME_KEY = 'akif-theme';
  var themeListeners = [];

  // Colours for canvas drawing. Paper is light, Test Cell is dark.
  var PAPER = {
    mode: 'paper',
    bg: '#F2EFE6', bg2: '#EBE7DA', ink: '#363635', ebony: '#595A4A',
    green: '#81E979', acid: '#B0FE76', stall: '#B44A12',
    line: 'rgba(54,54,53,0.62)', lineSoft: 'rgba(54,54,53,0.30)',
    grid: 'rgba(89,90,74,0.07)', gridMajor: 'rgba(89,90,74,0.13)',
    flowFar: 'rgba(78,170,74,0.72)', flowMain: 'rgba(78,190,74,0.95)',
    smokeAlpha: 0.30,
    wingFill: 'rgba(129,233,121,0.22)', wingStroke: '#363635',
    chord: 'rgba(54,54,53,0.48)', arc: '#B44A12',
    label: '#595A4A', labelStrong: '#363635',
    liveFg: '#363635', liveBg: '#B0FE76',
    probe: '#363635', gust: 'rgba(54,54,53,0.55)',
    fillSoft: 'rgba(129,233,121,0.20)', fillStrong: 'rgba(129,233,121,0.55)'
  };
  var DARK = {
    mode: 'test-cell',
    bg: '#20241F', bg2: '#252A24', ink: '#F2EFE6', ebony: '#595A4A',
    green: '#81E979', acid: '#B0FE76', stall: '#FF8A3D',
    line: 'rgba(242,239,230,0.45)', lineSoft: 'rgba(242,239,230,0.22)',
    grid: 'rgba(89,90,74,0.20)', gridMajor: 'rgba(89,90,74,0.34)',
    flowFar: 'rgba(129,233,121,0.45)', flowMain: 'rgba(129,233,121,0.95)',
    smokeAlpha: 0.30,
    wingFill: 'rgba(129,233,121,0.10)', wingStroke: 'rgba(129,233,121,0.95)',
    chord: 'rgba(242,239,230,0.40)', arc: '#81E979',
    label: '#81E979', labelStrong: '#F2EFE6',
    liveFg: '#B0FE76', liveBg: 'rgba(176,254,118,0)',
    probe: '#81E979', gust: 'rgba(176,254,118,0.70)',
    fillSoft: 'rgba(129,233,121,0.12)', fillStrong: 'rgba(129,233,121,0.45)'
  };

  function themeName() {
    return docEl.getAttribute('data-theme') === 'test-cell' ? 'test-cell' : 'paper';
  }
  function syncThemeUI() {
    var dark = themeName() === 'test-cell';
    var btn = document.getElementById('themeToggle');
    if (btn) btn.setAttribute('aria-checked', dark ? 'true' : 'false');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#20241F' : '#F2EFE6');
  }

  var fadeTimer = 0;
  var AkifTheme = {
    name: themeName,
    isDark: function () { return themeName() === 'test-cell'; },
    palette: function () { return themeName() === 'test-cell' ? DARK : PAPER; },
    onChange: function (fn) { themeListeners.push(fn); },
    set: function (name) {
      var next = name === 'test-cell' ? 'test-cell' : 'paper';
      docEl.setAttribute('data-theme', next);
      try { localStorage.setItem(THEME_KEY, next === 'test-cell' ? 'dark' : 'paper'); } catch (e) { /* private mode */ }
      if (!isReduced()) {
        docEl.classList.add('theme-fade');
        clearTimeout(fadeTimer);
        fadeTimer = window.setTimeout(function () { docEl.classList.remove('theme-fade'); }, 420);
      }
      syncThemeUI();
      for (var i = 0; i < themeListeners.length; i++) {
        try { themeListeners[i](next); } catch (err) { /* keep going */ }
      }
      AkifLoop.wake();
    },
    toggle: function () { AkifTheme.set(themeName() === 'test-cell' ? 'paper' : 'test-cell'); }
  };
  window.AkifTheme = AkifTheme;

  function initTheme() {
    var btn = document.getElementById('themeToggle');
    if (btn) {
      btn.addEventListener('click', function () { AkifTheme.toggle(); });
    }
    syncThemeUI();
  }

  /* ======================================================================
     2. ONE SHARED FRAME LOOP
     Each registered function gets (now, dt) and returns true if it needs
     more frames. When nothing needs a frame the loop stops.
     ====================================================================== */
  var subs = [];
  var running = false;
  var rafId = 0;
  var lastT = 0;

  function wake() {
    if (isReduced() || running || document.hidden) return;
    running = true;
    lastT = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function frame(now) {
    rafId = 0;
    if (document.hidden) { running = false; return; }
    var dt = (now - lastT) / 1000;
    lastT = now;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;
    var any = false;
    for (var i = 0; i < subs.length; i++) {
      var need = false;
      try { need = subs[i](now, dt); } catch (err) {
        need = false;
        if (window.console) console.error(err);
      }
      if (need) any = true;
    }
    if (any) {
      rafId = requestAnimationFrame(frame);
    } else {
      running = false;
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      running = false;
    } else {
      wake();
    }
  });

  window.AkifLoop = {
    add: function (fn) { subs.push(fn); wake(); },
    wake: wake,
    isReduced: isReduced
  };

  /* ======================================================================
     3. SHARED AIRSPEED
     Scroll and pointer speed add energy. The value eases back to 42 kt.
     ====================================================================== */
  var air = { shown: 42, energy: 0, lastScroll: 0, lastX: null, lastY: 0 };
  window.AkifAir = {
    value: function () { return air.shown; },
    speedMul: function () { return air.shown / 42; }
  };

  function initAir() {
    var tele = document.getElementById('tele');
    var valEl = document.getElementById('teleVal');
    var barEl = document.getElementById('teleBar');
    var lastTxt = '';
    air.lastScroll = window.scrollY;

    window.addEventListener('scroll', function () {
      var y = window.scrollY;
      if (!isReduced()) air.energy = Math.min(30, air.energy + Math.abs(y - air.lastScroll) * 0.12);
      air.lastScroll = y;
      wake();
    }, { passive: true });

    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      if (air.lastX !== null && !isReduced()) {
        var d = Math.abs(e.clientX - air.lastX) + Math.abs(e.clientY - air.lastY);
        air.energy = Math.min(30, air.energy + d * 0.015);
      }
      air.lastX = e.clientX;
      air.lastY = e.clientY;
    }, { passive: true });

    function paint() {
      if (valEl) {
        var txt = String(Math.round(air.shown)).padStart(3, '0');
        if (txt !== lastTxt) { valEl.textContent = txt; lastTxt = txt; }
      }
      if (barEl) {
        barEl.style.transform = 'scaleX(' + (0.10 + clamp((air.shown - 42) / 118, 0, 1) * 0.90).toFixed(3) + ')';
      }
      if (tele) tele.classList.remove('is-fast');
    }

    paint();

    AkifLoop.add(function (now, dt) {
      var target = isReduced() ? 42 : Math.min(72, 42 + air.energy);
      air.energy *= Math.pow(0.05, dt);
      air.shown += (target - air.shown) * Math.min(1, dt * 6);
      if (Math.abs(target - air.shown) < 0.15) {
        air.shown = target;
        paint();
        return false;
      }
      paint();
      return true;
    });
  }

  /* ======================================================================
     4. NAV — menu button, shrink on scroll, letters react, links pull
     ====================================================================== */
  function initNav() {
    var nav = document.getElementById('nav');
    var toggle = document.getElementById('navToggle');
    var menu = document.getElementById('navMenu');

    if (toggle && menu) {
      function setMenu(open) {
        toggle.setAttribute('aria-expanded', String(open));
        menu.classList.toggle('is-open', open);
        menu.setAttribute('aria-hidden', String(!open));
      }
      toggle.addEventListener('click', function () {
        setMenu(toggle.getAttribute('aria-expanded') !== 'true');
      });
      menu.addEventListener('click', function (e) {
        if (e.target.closest('a')) setMenu(false);
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
          setMenu(false);
          toggle.focus();
        }
      });
      document.addEventListener('click', function (e) {
        if (toggle.getAttribute('aria-expanded') === 'true' &&
            !e.target.closest('.nav') && !e.target.closest('.navmenu')) {
          setMenu(false);
        }
      });
      window.addEventListener('resize', debounce(function () {
        if (window.innerWidth > 900) setMenu(false);
      }, 150));
    }

    // Nav becomes smaller on scroll with a thin line. Only reads scrollY.
    if (nav) {
      var scrolled = false;
      window.addEventListener('scroll', function () {
        var on = window.scrollY > 40;
        if (on !== scrolled) {
          scrolled = on;
          nav.classList.toggle('is-scrolled', on);
        }
      }, { passive: true });
    }

    // Links pull a little toward the cursor.
    var links = Array.prototype.slice.call(document.querySelectorAll('.nav__link'));
    links.forEach(function (link) {
      link.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse') return;
        var r = link.getBoundingClientRect();
        var nx = clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1);
        var ny = clamp(((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1);
        link.style.transform = 'translate3d(' + (nx * 3).toFixed(1) + 'px,' + (ny * 2 - 1).toFixed(1) + 'px,0)';
      });
      link.addEventListener('pointerleave', function () { link.style.transform = ''; });
    });

    // Wordmark letters react one by one near the cursor.
    var wm = document.querySelector('.wm');
    var letters = Array.prototype.slice.call(document.querySelectorAll('.wm__l'));
    if (wm && letters.length) {
      wm.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse') return;
        letters.forEach(function (l) {
          var r = l.getBoundingClientRect();
          var d = e.clientX - (r.left + r.width / 2);
          var k = clamp(1 - Math.abs(d) / 64, 0, 1);
          l.style.transform = 'translateY(' + (-k * 5).toFixed(1) + 'px) rotate(' + (clamp(d / 64, -1, 1) * k * 6).toFixed(1) + 'deg)';
        });
      });
      wm.addEventListener('pointerleave', function () {
        letters.forEach(function (l) { l.style.transform = ''; });
      });
    }
  }

  /* ======================================================================
     5. CURSOR — 28px ring, centre dot, 4 ticks, label, click wave
     ====================================================================== */
  function initCursor() {
    var cursor = document.getElementById('cursor');
    if (!cursor) return;
    if (!fineMQ.matches || isReduced()) return;

    var ring = cursor.querySelector('.cursor__ring');
    var dot = cursor.querySelector('.cursor__dot');
    var label = cursor.querySelector('.cursor__label');
    var waveEl = cursor.querySelector('.cursor__wave');
    if (!ring || !dot || !label || !waveEl) return;

    var st = {
      x: -100, y: -100, rx: -100, ry: -100,
      scale: 1, rot: 0, on: false, down: false, mode: '',
      native: false, wave: -1, lastLabel: '', lastT: 0, slow: 0, natUntil: 0,
      labelX: 18, labelY: 18
    };

    function setNative(native) {
      if (native === st.native) return;
      st.native = native;
      cursor.classList.toggle('is-native', native);
      if (native) docEl.classList.remove('cursor-on');
      else if (st.on) docEl.classList.add('cursor-on');
    }

    function modeFor(t) {
      if (!t || !t.closest) return '';
      var tag = t.closest('[data-cursor]');
      if (tag) {
        var v = tag.getAttribute('data-cursor');
        if (v === 'drag' || v === 'open' || v === 'try' || v === 'replay' || v === 'shoot' || v === 'move' || v === 'pick' || v === 'watch') return v;
      }
      if (t.closest('a, button, [role="switch"], .row, .gauge, .linkrow, .pills li, .loglist li, .biglink, .topic')) return 'open';
      if (t.closest('#heroStage')) return 'drag';
      return '';
    }

    document.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var now = performance.now();
      if (!st.on) {
        st.on = true;
        st.x = e.clientX; st.y = e.clientY;
        st.rx = e.clientX; st.ry = e.clientY;
        st.lastT = now;
        cursor.classList.add('is-on');
        docEl.classList.add('cursor-on');
      }
      st.x = e.clientX; st.y = e.clientY;

      var t = e.target;
      var isText = !!(t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]'));
      // One cursor only. Native cursor returns for text fields or if frames drop.
      setNative(isText || now < st.natUntil);

      // Big titles: put the label below the title box so it never sits on a letter.
      st.labelX = 18; st.labelY = 18;
      var titleEl = t && t.closest ? t.closest('.big-title, .scene__title, .hero__name, .footer__big') : null;
      if (titleEl) {
        var tr = titleEl.getBoundingClientRect();
        var clearBottom = tr.bottom;
        // On narrow screens the line and button sit right under the title, so drop the label below them.
        if (window.innerWidth <= 760) {
          var box = titleEl.closest('.scene__inner, .footer, .hero');
          if (box) {
            var below = box.querySelectorAll('.scene__line, .scene__action, .footer__row, .hero__copy');
            for (var bi = 0; bi < below.length; bi++) {
              var br = below[bi].getBoundingClientRect();
              if (br.height > 0 && br.bottom > clearBottom) clearBottom = br.bottom;
            }
            clearBottom += 8;
          }
        }
        st.labelY = Math.max(18, Math.round(clearBottom - e.clientY + 10));
      }

      var mode = modeFor(t);
      if (mode !== st.mode) {
        st.mode = mode;
        cursor.classList.toggle('is-open', mode === 'open');
        cursor.classList.toggle('is-drag', mode === 'drag');
      }
      wake();
    }, { passive: true });

    // A label from before a scroll can point at the wrong thing. Reset it until the pointer moves.
    window.addEventListener('scroll', function () {
      if (!st.mode) return;
      st.mode = '';
      cursor.classList.remove('is-open', 'is-drag');
    }, { passive: true });

    function leave() {
      st.on = false;
      cursor.classList.remove('is-on');
      docEl.classList.remove('cursor-on');
    }
    document.addEventListener('mouseleave', leave);
    window.addEventListener('blur', leave);

    document.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || !st.on) return;
      st.down = true; st.wave = 0; wake();
    }, { passive: true });
    document.addEventListener('pointerup', function () {
      if (!st.down) return;
      st.down = false; wake();
    }, { passive: true });

    AkifLoop.add(function (now, dt) {
      if (!st.on) return false;

      // Light ring: a fast lerp, not a long spring. Dot stays exact under the pointer.
      var k = Math.min(1, dt * 26);
      st.rx += (st.x - st.rx) * k;
      st.ry += (st.y - st.ry) * k;
      cursor.style.transform = 'translate3d(' + st.x.toFixed(1) + 'px,' + st.y.toFixed(1) + 'px,0)';
      var offX = st.rx - st.x, offY = st.ry - st.y;

      var target = (st.mode === 'open' || st.mode === 'watch' || st.mode === 'pick') ? 1.45
        : (st.mode === 'drag' || st.mode === 'move' || st.mode === 'try') ? 1.55
        : (st.mode === 'replay' || st.mode === 'shoot') ? 1.4 : 1;
      if (st.down) target *= 0.78;
      st.scale += (target - st.scale) * Math.min(1, dt * 30);
      ring.style.transform = 'translate3d(' + offX.toFixed(1) + 'px,' + offY.toFixed(1) + 'px,0) translate(-50%,-50%) scale(' + st.scale.toFixed(3) + ')';
      if (st.mode === 'drag') st.rot = (st.rot + dt * 25) % 360;
      else st.rot = 0;
      var ticks = cursor.querySelector('.cursor__ticks');
      if (ticks) ticks.style.transform = 'translate3d(' + offX.toFixed(1) + 'px,' + offY.toFixed(1) + 'px,0) translate(-50%,-50%) rotate(' + st.rot.toFixed(1) + 'deg)';

      if (st.wave >= 0) {
        st.wave += dt / 0.36;
        if (st.wave >= 1) { st.wave = -1; waveEl.style.opacity = '0'; }
        else {
          var e = 1 - Math.pow(1 - st.wave, 2);
          waveEl.style.transform = 'translate3d(' + offX.toFixed(1) + 'px,' + offY.toFixed(1) + 'px,0) translate(-50%,-50%) scale(' + (0.8 + e * 2.2).toFixed(3) + ')';
          waveEl.style.opacity = (1 - st.wave).toFixed(3);
        }
      }

      var text = '';
      if (st.mode === 'open') text = 'OPEN';
      else if (st.mode === 'drag') text = 'DRAG';
      else if (st.mode === 'try') text = 'TRY';
      else if (st.mode === 'replay') text = 'REPLAY';
      else if (st.mode === 'shoot') text = 'SHOOT';
      else if (st.mode === 'move') text = 'MOVE';
      else if (st.mode === 'pick') text = 'PICK';
      else if (st.mode === 'watch') text = 'WATCH';
      if (text !== st.lastLabel) {
        st.lastLabel = text;
        label.textContent = text;
        label.classList.toggle('is-on', text !== '');
      }
      // Label sits clear of the pointer: below and to the right, small.
      label.style.transform = 'translate3d(' + (offX + st.labelX).toFixed(1) + 'px,' + (offY + st.labelY).toFixed(1) + 'px,0)';

      // Native cursor fallback when frames drop below about 22 fps.
      if (dt > 0.045) st.slow += 1;
      else st.slow = Math.max(0, st.slow - 1);
      if (st.slow > 6) { st.natUntil = now + 1400; st.slow = 0; }
      if (now < st.natUntil) setNative(true);
      else if (st.native && !(document.activeElement && document.activeElement.matches && document.activeElement.matches('input, textarea, select'))) setNative(false);

      if (Math.abs(offX) > 0.2 || Math.abs(offY) > 0.2) return true;
      if (Math.abs(st.scale - target) > 0.01) return true;
      if (st.wave >= 0 || st.mode === 'drag' || now < st.natUntil) return true;
      return false;
    });

    if (reducedMQ.addEventListener) {
      reducedMQ.addEventListener('change', function () {
        if (isReduced()) { leave(); setNative(true); }
      });
    }
  }

  /* ======================================================================
     6. PAGE TRANSITION WIPE
     Green cover, paper plane, big page name. Slide in 0.24s, page loads
     under the cover, slide out 0.24s. No blank wait. Reduced motion skips it.
     ====================================================================== */
  var WIPE_PAGES = {
    index: ['HOME', 'Sheet 01'],
    projects: ['PROJECTS', 'Sheet 02'],
    about: ['ABOUT ME', 'Sheet 03'],
    youtube: ['YOUTUBE', 'Sheet 04'],
    hobbies: ['HOBBIES', 'Sheet 05'],
    links: ['LINKS', 'Sheet 06']
  };
  function initWipe() {
    var wipe = document.getElementById('wipe');
    if (!wipe) return;
    var label = wipe.querySelector('.wipe__label');
    var sub = wipe.querySelector('.wipe__sub');

    function setWipeText(name, sheet) {
      if (label) label.textContent = name;
      if (sub) sub.textContent = 'Akif Khan / ' + sheet;
    }
    function cleanWipe() {
      // Jump back off screen with no transition, so the cover never sweeps
      // back through the page after it has left.
      wipe.style.transition = 'none';
      wipe.classList.remove('is-active', 'is-leaving');
      docEl.classList.remove('wipe-enter');
      requestAnimationFrame(function () { wipe.style.transition = ''; });
    }

    var entering = false;
    try {
      entering = sessionStorage.getItem('akifWipe') === '1';
      sessionStorage.removeItem('akifWipe');
    } catch (err) { /* private mode */ }

    if (entering && !isReduced()) {
      // The head script put the cover on screen before first paint.
      wipe.classList.add('is-active');
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          docEl.classList.remove('wipe-enter');
          wipe.classList.add('is-leaving');
        });
      });
      window.setTimeout(cleanWipe, 340);
    } else {
      docEl.classList.remove('wipe-enter');
    }

    window.addEventListener('pageshow', function (e) {
      if (e.persisted) cleanWipe();
    });

    if (isReduced()) return;

    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || a.hasAttribute('download')) return;

      // External links that ask for a wipe: play the wipe, then open a new tab.
      if (a.target === '_blank' && a.hasAttribute('data-wipe-out')) {
        var outHref = a.getAttribute('href');
        if (!outHref || !/^https?:/i.test(outHref)) return;
        e.preventDefault();
        var outName = (a.getAttribute('data-wipe') || 'LINK').toUpperCase();
        setWipeText(outName, 'External link');
        wipe.classList.remove('is-leaving');
        wipe.classList.add('is-active');
        // Open the tab now so the browser allows it, then send it to the link.
        var tab = null;
        try { tab = window.open('', '_blank'); } catch (err) { tab = null; }
        window.setTimeout(function () {
          if (tab) {
            try { tab.opener = null; tab.location.href = outHref; } catch (err) { tab.location = outHref; }
          } else {
            window.open(outHref, '_blank', 'noopener');
          }
          wipe.classList.add('is-leaving');
          wipe.classList.remove('is-active');
          window.setTimeout(cleanWipe, 320);
        }, 240);
        return;
      }

      if (a.target === '_blank') return;
      var href = a.getAttribute('href');
      if (!href || href.charAt(0) === '#' || /^(https?:|mailto:|tel:)/i.test(href)) return;

      e.preventDefault();
      var raw = (a.getAttribute('data-wipe') || href).replace(/\.html.*$/i, '').replace(/^.*\//, '').toLowerCase();
      if (raw === '' || raw === 'home') raw = 'index';
      if (raw === 'about me' || raw === 'aboutme') raw = 'about';
      var info = WIPE_PAGES[raw] || [raw.toUpperCase(), 'Akif Khan'];
      setWipeText(info[0], info[1]);
      try { sessionStorage.setItem('akifWipe', '1'); } catch (err) { /* ignore */ }
      wipe.classList.remove('is-leaving');
      wipe.classList.add('is-active');
      window.setTimeout(function () { window.location.href = href; }, 240);
    });
  }

  /* ======================================================================
     7. TEXT SPLITTING AND REVEAL
     ====================================================================== */
  function initSplit() {
    var nodes = Array.prototype.slice.call(document.querySelectorAll('[data-split]'));
    nodes.forEach(function (el) {
      if (el.querySelector('.in')) return; // already split
      var mode = el.getAttribute('data-split');
      var raw = (el.textContent || '').trim();
      // Keep a clean accessible name after the letters are split.
      if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', raw);
      var chunks = mode === 'chars' ? Array.from(raw) : raw.split(/(\s+)/);
      el.textContent = '';
      var index = 0;
      chunks.forEach(function (chunk) {
        if (!chunk) return;
        if (/^\s+$/.test(chunk)) {
          el.appendChild(document.createTextNode(' '));
          return;
        }
        var outer = document.createElement('span');
        outer.className = 'px';
        outer.setAttribute('aria-hidden', 'true');
        var inner = document.createElement('span');
        inner.className = 'in';
        inner.textContent = chunk;
        inner.style.setProperty('--i', index);
        index += 1;
        outer.appendChild(inner);
        el.appendChild(outer);
      });
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { el.classList.add('is-loaded'); });
      });
      // Safety: the title must show fully even if the frame callbacks stall.
      window.setTimeout(function () { el.classList.add('is-loaded'); }, 450);
    });
  }

  function initReveal() {
    // Card groups whose children rise one by one when the group enters.
    var groups = Array.prototype.slice.call(document.querySelectorAll('.topics, .ytstats, .biglinks'));
    groups.forEach(function (g) {
      if (g.classList.contains('stagger')) return;
      g.classList.add('stagger');
      Array.prototype.slice.call(g.children).forEach(function (child, idx) {
        child.style.setProperty('--i', idx);
      });
    });
    var els = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
    if (!els.length) return;
    if (isReduced() || !('IntersectionObserver' in window)) {
      els.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      });
    }, { threshold: 0.05 });
    els.forEach(function (el) { io.observe(el); });
  }

  // Hero name letters lift near the cursor. Positions are read on pointermove only.
  function initHeroLetters() {
    var title = document.querySelector('.hero__name');
    if (!title) return;
    var letters = Array.prototype.slice.call(title.querySelectorAll('.px'));
    if (!letters.length) return;
    var vals = letters.map(function () { return 0; });
    var targets = letters.map(function () { return 0; });
    var shift = letters.map(function () { return 0; });
    var active = false;
    var waveStart = -1;
    var lastWave = 0;

    // Rest colour and hover colour: ink to green in light, bone to green in dark.
    function colours() {
      return themeName() === 'test-cell'
        ? { r0: 242, g0: 239, b0: 230, r1: 129, g1: 233, b1: 121 }
        : { r0: 54, g0: 54, b0: 53, r1: 129, g1: 233, b1: 121 };
    }
    function mix(k, c) {
      var r = Math.round(c.r0 + (c.r1 - c.r0) * k);
      var g = Math.round(c.g0 + (c.g1 - c.g0) * k);
      var b = Math.round(c.b0 + (c.b1 - c.b0) * k);
      return 'rgb(' + r + ',' + g + ',' + b + ')';
    }

    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' || isReduced()) return;
      if (window.scrollY > window.innerHeight) return;
      for (var i = 0; i < letters.length; i++) {
        var r = letters[i].getBoundingClientRect();
        var dx = e.clientX - (r.left + r.width / 2);
        var dy = e.clientY - (r.top + r.height / 2);
        var d = Math.sqrt(dx * dx + dy * dy);
        targets[i] = clamp(1 - d / 190, 0, 1);
        shift[i] = clamp(dx / 90, -1, 1);
      }
      active = true;
      wake();
    }, { passive: true });

    // When the pointer leaves the window, let every letter settle back.
    document.addEventListener('mouseleave', function () {
      for (var i = 0; i < letters.length; i++) targets[i] = 0;
      active = true;
      wake();
    });

    // Tap or click on the name starts a wave that runs letter by letter.
    document.addEventListener('pointerdown', function (e) {
      if (isReduced()) return;
      var r = title.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
      waveStart = performance.now();
      lastWave = waveStart;
      active = true;
      wake();
    }, { passive: true });

    AkifLoop.add(function (now, dt) {
      if (!active) return false;
      var moving = false;
      var c = colours();
      var waveOn = waveStart >= 0 && now - waveStart < 1500;
      if (waveStart >= 0 && !waveOn) waveStart = -1;
      var anyHot = false;
      for (var i = 0; i < letters.length; i++) {
        vals[i] += (targets[i] - vals[i]) * Math.min(1, dt * 11);
        if (Math.abs(targets[i] - vals[i]) > 0.003) moving = true;
        var k = vals[i];
        if (waveOn) {
          var u = (now - lastWave - i * 65 - 40) / 210;
          var wv = Math.exp(-u * u);
          if (u > -2.4 && u < 2.4) moving = true;
          if (wv > k) k = wv;
        }
        if (k > 0.08) anyHot = true;
        var kk = clamp(k, 0, 1);
        var tx = (shift[i] * 0.03 * kk).toFixed(4) + 'em';
        var ty = (-0.085 * kk).toFixed(4) + 'em';
        var rot = shift[i] * 3.5 * kk;
        var sc = 1 + 0.035 * kk;
        // Pointer motion lives in CSS variables so the scroll flight can add
        // its own lift on the same letter without a fight.
        letters[i].style.setProperty('--pt-x', tx);
        letters[i].style.setProperty('--pt-y', ty);
        letters[i].style.setProperty('--pt-r', rot.toFixed(2) + 'deg');
        letters[i].style.setProperty('--pt-s', sc.toFixed(3));
        letters[i].style.color = kk > 0.01 ? mix(kk, c) : '';
        letters[i].style.textShadow = kk > 0.04
          ? (2 + 3 * kk).toFixed(1) + 'px ' + (2 + 3 * kk).toFixed(1) + 'px 0 ' + (themeName() === 'test-cell' ? 'rgba(0,0,0,' + (0.45 * kk).toFixed(2) + ')' : 'rgba(54,54,53,' + (0.28 * kk).toFixed(2) + ')')
          : '';
      }
      title.classList.toggle('is-hot', anyHot);
      if (!moving && !waveOn) {
        active = false;
        // If letters are still held lit by the cursor, keep those styles.
        var anyLit = false;
        for (var j = 0; j < letters.length; j++) {
          if (vals[j] > 0.004 || targets[j] > 0.004) anyLit = true;
        }
        if (!anyLit) {
          title.classList.remove('is-hot');
          for (var k2 = 0; k2 < letters.length; k2++) {
            letters[k2].style.setProperty('--pt-x', '0px');
            letters[k2].style.setProperty('--pt-y', '0px');
            letters[k2].style.setProperty('--pt-r', '0deg');
            letters[k2].style.setProperty('--pt-s', '1');
            letters[k2].style.color = '';
            letters[k2].style.textShadow = '';
          }
        }
        return false;
      }
      return true;
    });
  }

  /* ======================================================================
     8. STAT GAUGES — count up from the STATS object
     ====================================================================== */
  function initStats() {
    var cards = Array.prototype.slice.call(document.querySelectorAll('.gauge[data-stat]'));
    if (!cards.length) return;
    var S = window.STATS || {};
    var yt = S.youtube || {};
    var asOf = yt.asOf || '';
    var defs = {
      subscribers: { value: yt.subscribers, frac: (yt.subscribers || 0) / 500, note: 'Corelith subscribers on YouTube. ' + asOf + '.' },
      videos: { value: yt.videos, frac: (yt.videos || 0) / 200, note: 'Videos posted on Corelith. ' + asOf + '.' },
      topics: { value: yt.topics, frac: (yt.topics || 0) / 5, note: 'Topics on Corelith: games, coding, chess, visuals, and logos.' }
    };

    cards.forEach(function (card) {
      var def = defs[card.getAttribute('data-stat')];
      if (!def || def.value == null) return;
      var num = card.querySelector('.gauge__num');
      var note = card.querySelector('.gauge__note');
      var fill = card.querySelector('.gauge__fill');
      var mark = card.querySelector('.gauge__mark');
      if (!num || !fill) return;
      if (note) note.textContent = def.note;
      card.setAttribute('data-value', String(def.value));

      var prog = isReduced() ? 1 : 0;
      var counting = false;
      var trackW = 0;

      function measure() {
        trackW = fill.parentElement ? fill.parentElement.clientWidth : 0;
      }
      function paint() {
        var eased = 1 - Math.pow(1 - prog, 3);
        var shown = Math.round(def.value * eased);
        var txt = String(shown);
        if (num.textContent !== txt) num.textContent = txt;
        fill.style.transform = 'scaleX(' + (Math.max(0.001, def.frac * eased)).toFixed(4) + ')';
        if (mark) {
          if (!trackW) measure();
          mark.style.transform = 'translate3d(' + (def.frac * eased * trackW).toFixed(1) + 'px,0,0)';
        }
      }

      function start() {
        measure();
        if (isReduced()) { prog = 1; paint(); return; }
        prog = 0;
        counting = true;
        paint();
        wake();
      }

      // Start counting when the gauge scrolls into view.
      if ('IntersectionObserver' in window && !isReduced()) {
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            io.disconnect();
            start();
          });
        }, { threshold: 0.35 });
        io.observe(card);
      } else {
        start();
      }

      card.addEventListener('click', start);
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); start(); }
      });

      window.addEventListener('resize', debounce(function () { measure(); paint(); }, 150));

      AkifLoop.add(function (now, dt) {
        if (!counting) return false;
        prog += (1 - prog) * Math.min(1, dt * 5.5);
        if (1 - prog < 0.0015) { prog = 1; counting = false; paint(); return false; }
        paint();
        return true;
      });
    });
  }

  /* ======================================================================
     9. FOOTER BACK TO TOP — smooth scroll, instant for reduced motion
     ====================================================================== */
  function initBackTop() {
    var links = Array.prototype.slice.call(document.querySelectorAll('.backtop'));
    if (!links.length) return;
    links.forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        window.scrollTo({ top: 0, left: 0, behavior: isReduced() ? 'auto' : 'smooth' });
      });
    });
  }

  /* ======================================================================
     10. BACKGROUND PARALLAX — grid, marks, frame move at different speeds
     ====================================================================== */
  function initParallax() {
    var layers = Array.prototype.slice.call(document.querySelectorAll('[data-depth]'));
    if (!layers.length) return;
    var tx = 0, ty = 0, curX = 0, curY = 0;
    var sc = 0, curS = 0;
    var maxScroll = 1;
    var moving = false;
    var active = false;

    function updateMax() {
      maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      sc = window.scrollY / maxScroll;
    }

    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' || isReduced()) return;
      tx = (e.clientX / window.innerWidth - 0.5) * 2;
      ty = (e.clientY / window.innerHeight - 0.5) * 2;
      active = true;
      wake();
    }, { passive: true });

    window.addEventListener('scroll', function () {
      if (isReduced()) return;
      sc = window.scrollY / maxScroll;
      active = true;
      wake();
    }, { passive: true });

    window.addEventListener('resize', debounce(updateMax, 150));
    updateMax();

    AkifLoop.add(function (now, dt) {
      if (!active) return false;
      var k = Math.min(1, dt * 5);
      curX += (tx - curX) * k;
      curY += (ty - curY) * k;
      curS += (sc - curS) * k;

      if (!moving) {
        moving = true;
        layers.forEach(function (el) { el.style.willChange = 'transform'; });
      }
      for (var i = 0; i < layers.length; i++) {
        var el = layers[i];
        var d = parseFloat(el.getAttribute('data-depth')) || 0.3;
        var x = -curX * 20 * d;
        var y = -curY * 14 * d - curS * 70 * d;
        var fly = el.getAttribute('data-fly');
        var tr;
        if (fly === 'grid') {
          // The grid zooms in slightly as the story moves down the page.
          tr = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0) scale(' + (1 + curS * 0.11).toFixed(4) + ')';
        } else if (fly === 'frame') {
          // Frame lines slide sideways with scroll while the marks keep their own speed.
          tr = 'translate3d(' + (x + curS * 44).toFixed(2) + 'px,' + (y + curS * 12).toFixed(2) + 'px,0)';
        } else {
          tr = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)';
        }
        el.style.transform = tr;
      }

      if (Math.abs(tx - curX) < 0.002 && Math.abs(ty - curY) < 0.002 && Math.abs(sc - curS) < 0.002) {
        active = false;
        moving = false;
        layers.forEach(function (el) { el.style.willChange = 'auto'; });
        return false;
      }
      return true;
    });
  }

  /* ======================================================================
     START
     ====================================================================== */
  initTheme();
  initNav();
  initAir();
  initCursor();
  initWipe();
  initSplit();
  initReveal();
  initHeroLetters();
  initStats();
  initBackTop();
  initParallax();
})();
