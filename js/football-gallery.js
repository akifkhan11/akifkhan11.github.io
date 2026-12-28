/* ==========================================================================
   FOOTBALL GALLERY — four photo cards and large view
   --------------------------------------------------------------------------
   The code portrait lives in js/portrait-photo.js. This file handles the
   cards, arrows, keyboard, swipe and the video player in the large view.
   Only runs on hobbies.html (it checks for the gallery cards).
   ========================================================================== */
(function () {
  'use strict';

  var portrait = window.AkifPortrait || null;
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  var ITEMS = [
    { type: 'image', src: 'assets/soccer/jv-squad-2026.jpg', alt: 'The JV squad of 2026', cap: 'The JV squad of 2026' },
    { type: 'video', src: 'assets/soccer/first-yellow-card.mp4', poster: 'assets/soccer/first-yellow-card-poster.jpg', cap: 'My first yellow card' },
    { type: 'image', src: 'assets/soccer/jv-tournament-coach.jpg', alt: 'Winning the JV tournament with my coach', cap: 'Winning the JV tournament with my coach' },
    { type: 'image', src: 'assets/soccer/whole-squad-tournament.jpg', alt: 'The whole squad winning it together', cap: 'The whole squad winning it together' }
  ];

  /* ======================================================================
     2. GALLERY CARDS AND LARGE VIEW
     ====================================================================== */
  var cards = Array.prototype.slice.call(document.querySelectorAll('.galcard'));
  var view = document.getElementById('galView');
  var panel = view ? view.querySelector('.lightbox__panel') : null;
  var stage = document.getElementById('galStage');
  var img = document.getElementById('galImg');
  var video = document.getElementById('galVideo');
  var playBtn = document.getElementById('galPlay');
  var capEl = document.getElementById('galCap');
  var countEl = document.getElementById('galCount');
  var closeBtn = document.getElementById('galClose');
  var prevBtn = document.getElementById('galPrev');
  var nextBtn = document.getElementById('galNext');
  var openIdx = -1;
  var isOpen = false;
  var lastFocus = null;
  var closeTimer = 0;
  var prevOverflow = '';

  function setPlayVisible(on) {
    if (playBtn) playBtn.hidden = !on;
  }
  function pauseVideo() {
    if (!video) return;
    try { video.pause(); } catch (e) {}
  }

  function showItem(i) {
    var n = ITEMS.length;
    openIdx = ((i % n) + n) % n;
    var item = ITEMS[openIdx];
    if (capEl) capEl.textContent = item.cap;
    if (countEl) countEl.textContent = (openIdx + 1) + ' of ' + n;
    cards.forEach(function (c, k) {
      var on = k === openIdx;
      c.classList.toggle('is-current', on);
      c.setAttribute('aria-current', on ? 'true' : 'false');
    });
    pauseVideo();
    if (item.type === 'video') {
      if (img) img.hidden = true;
      if (video) {
        if (video.getAttribute('data-src') !== item.src) {
          video.setAttribute('data-src', item.src);
          video.src = item.src;
          if (item.poster) video.poster = item.poster;
        }
        video.hidden = false;
        try { video.load(); } catch (e) {}
      }
      setPlayVisible(true);
    } else {
      if (video) video.hidden = true;
      if (img) {
        img.src = item.src;
        img.alt = item.alt || item.cap;
        img.hidden = false;
      }
      setPlayVisible(false);
    }
    var itemName = item.type === 'video' ? 'video' : 'photo';
    if (prevBtn) prevBtn.setAttribute('aria-label', 'Previous item');
    if (nextBtn) nextBtn.setAttribute('aria-label', 'Next item');
    if (capEl) capEl.setAttribute('data-type', itemName);
  }

  function focusables() {
    if (!view) return [];
    var els = Array.prototype.slice.call(view.querySelectorAll('button, video, [href], [tabindex]'));
    return els.filter(function (el) {
      if (el.hidden) return false;
      if (el.closest('[hidden]')) return false;
      if (el.disabled) return false;
      return el.offsetWidth > 0 || el.offsetHeight > 0;
    });
  }

  function openView(i, fromEl) {
    if (!view || !stage) return;
    clearTimeout(closeTimer);
    lastFocus = fromEl || cards[i] || null;
    isOpen = true;
    prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    view.hidden = false;
    // Start the expand from the thumbnail you clicked.
    if (panel) {
      var pr = view.getBoundingClientRect();
      var srcR = fromEl && fromEl.getBoundingClientRect ? fromEl.getBoundingClientRect() : null;
      if (srcR && pr.width && pr.height) {
        var ox = clamp((srcR.left + srcR.width / 2 - pr.left) / pr.width * 100, 0, 100);
        var oy = clamp((srcR.top + srcR.height / 2 - pr.top) / pr.height * 100, 0, 100);
        panel.style.setProperty('--gx', ox.toFixed(1) + '%');
        panel.style.setProperty('--gy', oy.toFixed(1) + '%');
      } else {
        panel.style.setProperty('--gx', '50%');
        panel.style.setProperty('--gy', '50%');
      }
    }
    showItem(i);
    // Force a reflow so the expand transition always runs.
    void view.offsetWidth;
    view.classList.add('is-open');
    sleepFocus(closeBtn || view);
  }
  function sleepFocus(el) {
    window.requestAnimationFrame(function () {
      if (!el) return;
      try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
    });
  }

  function closeView(silent) {
    if (!view || !isOpen) return;
    isOpen = false;
    pauseVideo();
    document.body.style.overflow = prevOverflow;
    view.classList.remove('is-open');
    if (silent) {
      view.hidden = true;
      isOpen = false;
      return;
    }
    closeTimer = window.setTimeout(function () {
      if (!isOpen) view.hidden = true;
    }, 320);
    if (lastFocus && lastFocus.focus) {
      try { lastFocus.focus({ preventScroll: true }); } catch (e) { try { lastFocus.focus(); } catch (e2) {} }
    }
  }

  cards.forEach(function (card, i) {
    card.addEventListener('click', function () {
      openView(i, card);
    });
  });
  if (closeBtn) closeBtn.addEventListener('click', function () { closeView(false); });
  if (prevBtn) prevBtn.addEventListener('click', function () { if (isOpen) showItem(openIdx - 1); });
  if (nextBtn) nextBtn.addEventListener('click', function () { if (isOpen) showItem(openIdx + 1); });
  if (playBtn && video) {
    playBtn.addEventListener('click', function () {
      var p = video.play();
      if (p && p.catch) p.catch(function () {});
    });
    video.addEventListener('play', function () { setPlayVisible(false); });
    video.addEventListener('pause', function () { if (isOpen && openIdx >= 0 && ITEMS[openIdx].type === 'video') setPlayVisible(true); });
    video.addEventListener('ended', function () { setPlayVisible(true); });
  }
  if (view) {
    view.addEventListener('click', function (e) {
      if (e.target === view) closeView(false);
    });
  }

  // Keyboard: Escape closes, arrows move between items, Tab stays in the view.
  document.addEventListener('keydown', function (e) {
    if (!isOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeView(false);
      return;
    }
    if (e.key === 'Tab') {
      var f = focusables();
      if (!f.length) { e.preventDefault(); return; }
      var first = f[0], last = f[f.length - 1];
      var active = document.activeElement;
      if (e.shiftKey && (active === first || !view.contains(active))) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && (active === last || !view.contains(active))) {
        e.preventDefault(); first.focus();
      }
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      // Let the video controls keep the arrow keys for seeking.
      if (e.target && e.target.closest && e.target.closest('video')) return;
      e.preventDefault();
      showItem(openIdx + (e.key === 'ArrowRight' ? 1 : -1));
    }
  });

  // Swipe in the large view moves to the next or previous item.
  if (stage) {
    var sid = null, sx = 0, sy = 0;
    stage.addEventListener('pointerdown', function (e) {
      if (e.target && e.target.closest && e.target.closest('button, video')) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      sid = e.pointerId; sx = e.clientX; sy = e.clientY;
      try { stage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    stage.addEventListener('pointerup', function (e) {
      if (sid === null || e.pointerId !== sid) return;
      sid = null;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        showItem(openIdx + (dx < 0 ? 1 : -1));
      }
    });
    stage.addEventListener('pointercancel', function () { sid = null; });
    // Keep the browser from starting a native image drag on the photos.
    stage.addEventListener('dragstart', function (e) { e.preventDefault(); });
  }

  // Public hooks used by the showcase.
  window.AkifGallery = {
    enter: function () { if (portrait && portrait.enter) portrait.enter(); },
    cancel: function () { closeView(true); if (portrait && portrait.cancel) portrait.cancel(); },
    update: function (dt) { if (portrait && portrait.update) portrait.update(dt); },
    draw: function (t) { if (portrait && portrait.draw) portrait.draw(t); },
    redraw: function () { if (portrait && portrait.redraw) portrait.redraw(); },
    items: ITEMS
  };
})();
