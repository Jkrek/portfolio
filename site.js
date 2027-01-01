/*
 * site.js — shared behaviour for every page. No framework, no build step.
 * Each block looks for its own markup and does nothing if the page doesn't have it.
 *
 *   theme      light/dark toggle, remembered; starts the right background
 *   menu       the phone nav closes on Escape, outside click, or picking a link
 *   sections   the marker in the top bar slides to the section on screen
 *   chat       "Ask my résumé" dock, plus any [data-q] button that asks a question
 *   figures    dot-switched figure viewers and the play/pause clip on project cards
 *   github     language, stars and last-updated under each repo link
 *   intro      the old splash video, now opened on request
 */
(function () {
  'use strict';
  var root = document.documentElement;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return [].slice.call((el || document).querySelectorAll(s)); };

  // ---------- theme ----------
  var fluid = null, nebula = false;
  function syncTheme() {
    var light = root.dataset.theme === 'light';
    $$('[data-theme-toggle]').forEach(function (b) {
      b.setAttribute('aria-label', light ? 'Switch to dark mode' : 'Switch to light mode');
      b.setAttribute('aria-pressed', String(light));
    });
    var meta = $('meta[name="theme-color"]');
    if (meta) meta.content = light ? '#f6f6f5' : '#05060d';
    if (light) {
      var fc = $('#fluid-bg');
      if (!fluid && fc && window.initFluid) fluid = window.initFluid(fc);
      if (fluid) fluid.start();
    } else {
      if (fluid) fluid.stop();
      var nc = $('#nebula-bg');
      if (!nebula && nc && window.initNebula) { window.initNebula(nc, { maxDPR: 1.5 }); nebula = true; }
    }
    window.dispatchEvent(new Event('jk-theme'));   // nebula.js sleeps in light mode and wakes on this
  }
  function setTheme(t, remember) {
    root.dataset.theme = t;
    if (remember) { try { localStorage.setItem('jk_theme', t); } catch (e) {} }
    syncTheme();
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-theme-toggle]')) setTheme(root.dataset.theme === 'light' ? 'dark' : 'light', true);
  });
  syncTheme();

  // ---------- phone menu ----------
  document.addEventListener('click', function (e) {
    var m = $('.nav-menu[open]');
    if (m && (!m.contains(e.target) || e.target.closest('.nav-panel a'))) m.removeAttribute('open');
  });

  // ---------- section marker ----------
  var links = $$('.top-links a[href^="#"]'), row = $('.top-links');
  if (links.length && row && 'IntersectionObserver' in window) {
    var mark = document.createElement('i'), current = null;
    mark.className = 'here'; mark.setAttribute('aria-hidden', 'true'); row.appendChild(mark);
    var moveMark = function () {
      links.forEach(function (a) {
        a.classList.toggle('is-here', a === current);
        if (a === current) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
      mark.classList.toggle('on', Boolean(current));
      if (current) { mark.style.width = (current.offsetWidth - 20) + 'px'; mark.style.transform = 'translateX(' + (current.offsetLeft + 10) + 'px)'; }
    };
    var watch = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var a = links.filter(function (l) { return l.hash === '#' + e.target.id; })[0];
        if (e.isIntersecting) current = a; else if (current === a) current = null;
      });
      moveMark();
    }, { rootMargin: '-45% 0px -54% 0px' });   // a thin line across the middle of the screen
    links.forEach(function (a) { var t = $(a.hash); if (t) watch.observe(t); });
    window.addEventListener('resize', moveMark);
  }

  // ---------- chat ----------
  var fab = $('#askme-fab'), dock = $('#askme-dock'), chat = null;
  function openChat(open) {
    if (!fab || !dock) return;
    if (open && !chat && window.initAskMe) chat = window.initAskMe($('#askme-mount'));
    dock.classList.toggle('open', open);
    fab.textContent = open ? '✕ Close' : '💬 Ask my résumé';
    fab.setAttribute('aria-expanded', String(open));
  }
  if (fab && dock) {
    fab.addEventListener('click', function () {
      var open = !dock.classList.contains('open');
      openChat(open);
      if (open) { var inp = $('input', dock); if (inp) inp.focus(); }
    });
    $$('[data-q]').forEach(function (b) {
      b.addEventListener('click', function () { openChat(true); if (chat) chat.ask(b.dataset.q); });
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (dock && dock.classList.contains('open')) { openChat(false); fab.focus(); }
    var m = $('.nav-menu[open]'); if (m) m.removeAttribute('open');
  });

  // ---------- figure viewers ----------
  // Panels move on their own only while they are on screen, never when the
  // visitor has asked for reduced motion, and never again once the visitor
  // has taken control of that panel.
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function whenVisible(el, fn) {
    if (!('IntersectionObserver' in window)) return;
    new IntersectionObserver(function (es) { fn(es[0].isIntersecting); }, { threshold: 0.55 }).observe(el);
  }

  $$('[data-shots]').forEach(function (box) {
    var view = $('.shots-view', box), imgs = $$('img', view), dots = $$('.shots-nav button', box), cap = $('.shots-cap', box), i = 0;
    var timer = null, visible = false, held = false, manual = false;
    function show(n) {
      i = (n + imgs.length) % imgs.length;
      imgs.forEach(function (im, k) { im.classList.toggle('on', k === i); });
      dots.forEach(function (d, k) { d.setAttribute('aria-pressed', String(k === i)); });
      if (cap) cap.textContent = imgs[i].dataset.cap || '';
    }
    function tick() {
      clearTimeout(timer);
      if (calm || manual || !visible || held || imgs.length < 2) return;
      timer = setTimeout(function () { show(i + 1); tick(); }, 4200);
    }
    function takeOver() { manual = true; clearTimeout(timer); }
    dots.forEach(function (d, k) { d.addEventListener('click', function () { takeOver(); show(k); }); });
    box.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      takeOver();
      show(i + (e.key === 'ArrowRight' ? 1 : -1));
      if (dots[i]) dots[i].focus();
      e.preventDefault();
    });
    box.addEventListener('mouseenter', function () { held = true; tick(); });
    box.addEventListener('mouseleave', function () { held = false; tick(); });
    box.addEventListener('focusin', function () { held = true; tick(); });
    box.addEventListener('focusout', function () { held = false; tick(); });
    whenVisible(box, function (on) { visible = on; tick(); });
    // charts are too small to read at card width on a phone, so a click opens the figure full size
    view.addEventListener('click', function () { window.open(imgs[i].currentSrc || imgs[i].src, '_blank', 'noopener'); });
  });
  $$('[data-clip]').forEach(function (box) {
    var v = $('video', box), btn = $('.shots-toggle', box);
    if (!v || !btn) return;
    var stopped = false;   // the visitor pressed Pause: leave it paused
    function sync() { var on = !v.paused; btn.textContent = on ? 'Pause' : 'Play'; btn.setAttribute('aria-pressed', String(on)); }
    v.addEventListener('play', sync); v.addEventListener('pause', sync);
    btn.addEventListener('click', function () {
      if (v.paused) { stopped = false; v.play().catch(function () {}); } else { stopped = true; v.pause(); }
    });
    if (calm) return;
    whenVisible(box, function (on) {
      if (on && !stopped) v.play().catch(function () {});
      else if (!on && !v.paused) v.pause();
    });
  });

  // ---------- GitHub metadata ----------
  // One unauthenticated call, cached for the tab. If it fails the slots stay empty and hidden.
  var slots = $$('[data-gh]');
  function paintRepos(repos) {
    var by = {};
    repos.forEach(function (r) { by[String(r.name).toLowerCase()] = r; });
    slots.forEach(function (el) {
      var r = by[el.dataset.gh]; if (!r) return;
      var parts = [];
      if (r.language) parts.push(r.language);
      if (r.stargazers_count > 0) parts.push('★ ' + r.stargazers_count);
      var d = new Date(r.pushed_at);
      if (!isNaN(d)) parts.push('updated ' + d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' }));
      el.textContent = parts.join(' · ');
    });
  }
  if (slots.length && window.fetch) {
    var cached = null;
    try { cached = JSON.parse(sessionStorage.getItem('jk_gh') || 'null'); } catch (e) {}
    if (Array.isArray(cached)) paintRepos(cached);
    else fetch('https://api.github.com/users/Jkrek/repos?per_page=100&sort=pushed', { headers: { Accept: 'application/vnd.github+json' } })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('GitHub ' + r.status)); })
      .then(function (repos) {
        if (!Array.isArray(repos)) return;
        var slim = repos.map(function (r) { return { name: r.name, language: r.language, stargazers_count: r.stargazers_count, pushed_at: r.pushed_at }; });
        try { sessionStorage.setItem('jk_gh', JSON.stringify(slim)); } catch (e) {}
        paintRepos(slim);
      })
      .catch(function () {});
  }

  // ---------- intro video, on request ----------
  var intro = $('dialog.intro');
  if (intro && intro.showModal) {
    var iv = $('video', intro);
    $$('[data-intro]').forEach(function (b) {
      b.hidden = false;
      b.addEventListener('click', function () { intro.showModal(); iv.currentTime = 0; iv.play().catch(function () {}); });
    });
    intro.addEventListener('close', function () { iv.pause(); });
    intro.addEventListener('click', function (e) { if (e.target === intro) intro.close(); });
  }

  var yr = $('#yr'); if (yr) yr.textContent = new Date().getFullYear();
})();
