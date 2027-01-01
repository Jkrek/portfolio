/*
 * previews.js — two project cards on the home page that visitors can use.
 *
 *   field     DraftVision's board: real players at the yard line that matches
 *             their chance of NFL success (img/work/draft-field.json, a copy of
 *             the board on the date it carries)
 *   scratch   a small anomaly detector that runs right here. It learns what a
 *             clean brushed panel looks like, then flags anything that doesn't.
 *
 * Each starts when it is on screen. With reduced motion, things appear in place.
 */
(function () {
  'use strict';
  var page = typeof document !== 'undefined';   // tools/scratch-model.js loads this file without one
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var calm = page && window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FONT = "'Space Grotesk',system-ui,sans-serif";

  function onceSeen(el, fn) {
    if (!('IntersectionObserver' in window)) { fn(); return; }
    var o = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { o.disconnect(); fn(); } }, { threshold: 0.35 });
    o.observe(el);
  }
  function fit(canvas) {
    var b = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = b.width * dpr; canvas.height = b.height * dpr;
    var x = canvas.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { x: x, w: b.width, h: b.height };
  }
  function random(seed) { return function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }

  // ---------- DraftVision ----------
  function field(box) {
    var canvas = $('canvas', box), say = $('[data-say]', box), link = $('[data-open]', box), next = $('[data-next]', box);
    var g = null, marks = [], crowd = [], picked = 0, t0 = 0, raf = 0, RUN = 1300;

    function zone() { return Math.max(16, g.w * 0.045); }
    function yard(n) { return zone() + (g.w - 2 * zone()) * n / 100; }
    function place() {
      g = fit(canvas);
      var r = random(11), small = g.w < 480;
      crowd.forEach(function (c) { c.x = yard(c.v) + (r() - 0.5) * 5; c.y = 8 + r() * (g.h - 16); });
      var done = [];
      marks.forEach(function (m) {
        m.r = small ? 8 : 11; m.x = yard(m.v);
        var best = -1;
        for (var k = 0; k < 30; k++) {
          var y = m.r + 8 + r() * (g.h - 2 * m.r - 16), room = 999;
          done.forEach(function (o) { room = Math.min(room, Math.hypot(o.x - m.x, o.y - y)); });
          if (room > best) { best = room; m.y = y; }
        }
        done.push(m);
      });
    }
    function draw(now) {
      var x = g.x, w = g.w, h = g.h, z = zone(), k = calm ? 1 : Math.min(1, (now - t0) / RUN);
      x.fillStyle = '#191b20'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#1f2228'; for (var i = 0; i < 100; i += 20) x.fillRect(yard(i), 0, yard(10) - yard(0), h);
      x.fillStyle = '#ae1015'; x.fillRect(0, 0, z, h); x.fillRect(w - z, 0, z, h);
      x.fillStyle = '#f4f4f2';
      for (i = 0; i <= 100; i += 10) { x.globalAlpha = i === 50 ? 0.65 : 0.26; x.fillRect(yard(i) - 1, 0, 2, h); }
      x.globalAlpha = 0.5; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = '700 ' + (w < 480 ? 14 : 20) + 'px ' + FONT;
      for (i = 20; i < 100; i += 20) x.fillText(i > 50 ? 100 - i : i, yard(i), h - 9);
      x.globalAlpha = 0.95; x.save(); x.translate(w - z / 2, h / 2); x.rotate(Math.PI / 2); x.textBaseline = 'middle'; x.font = '700 ' + Math.round(z * 0.55) + 'px ' + FONT; x.fillText('NFL', 0, 0); x.restore();
      function at(m) { var q = Math.max(0, Math.min(1, k * 1.5 - (1 - m.v / 100) * 0.5)); return z + (m.x - z) * (1 - Math.pow(1 - q, 3)); }
      x.globalAlpha = 0.5; x.fillStyle = '#b3b8c0';
      crowd.forEach(function (c) { var s = c.v >= 10 ? 2 : 1; x.fillRect(at(c) - s, c.y - s, s * 2, s * 2); });
      x.globalAlpha = 1; x.textAlign = 'center'; x.textBaseline = 'middle';
      for (i = marks.length - 1; i >= 0; i--) disc(marks[i], at(marks[i]), false);
      disc(marks[picked], at(marks[picked]), k > 0.95);
      if (k < 1) raf = requestAnimationFrame(draw);
    }
    function disc(m, px, on) {
      var x = g.x, r = on ? m.r + 4 : m.r;
      x.fillStyle = '#' + m.color; x.beginPath(); x.arc(px, m.y, r, 0, 7); x.fill();
      x.strokeStyle = on ? '#fff' : 'rgba(255,255,255,.4)'; x.lineWidth = on ? 3 : 1.2; x.stroke();
      if (m.no && r > 9) { x.fillStyle = m.white ? '#fff' : '#111'; x.font = '700 ' + (on ? 14 : 11) + 'px ' + FONT; x.fillText(m.no, px, m.y + 0.5); }
    }
    function pick(i) {
      picked = i;
      var m = marks[i];
      say.textContent = m.name + ', ' + m.school + ' ' + m.pos + ': ' + m.v + '% chance of NFL success';
      link.href = 'https://draft.jkrek.com/player/' + m.slug;
      link.hidden = false;
      if (calm || performance.now() - t0 > RUN) draw(Infinity);
    }
    function near(e) {
      var b = canvas.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top, best = e.pointerType === 'touch' ? 34 : 24, hit = -1;
      marks.forEach(function (m, i) { var d = Math.hypot(m.x - px, m.y - py); if (d < best) { best = d; hit = i; } });
      return hit;
    }
    canvas.addEventListener('pointermove', function (e) { if (e.pointerType === 'touch' || !g) return; var i = near(e); if (i >= 0 && i !== picked) pick(i); });
    canvas.addEventListener('pointerdown', function (e) { if (!g) return; var i = near(e); if (i >= 0) pick(i); });
    next.addEventListener('click', function () { if (g) pick((picked + 1) % marks.length); });

    onceSeen(box, function () {
      fetch('./img/work/draft-field.json').then(function (r) { return r.ok ? r.json() : Promise.reject(new Error(r.status)); }).then(function (d) {
        marks = d.top.map(function (p) { return { name: p[0], school: p[1], pos: p[2], v: p[3], no: p[4], color: p[5], white: p[6], slug: p[7] }; });
        crowd = d.rest.map(function (v) { return { v: v }; });
        place(); t0 = performance.now(); pick(0);
        next.hidden = false;
        if (calm) draw(Infinity); else raf = requestAnimationFrame(draw);
        window.addEventListener('resize', function () { cancelAnimationFrame(raf); t0 = -1e9; place(); draw(Infinity); });
      }).catch(function () { say.textContent = 'The players could not load. The full board is at draft.jkrek.com.'; });
    });
  }

  // ---------- defect inspection ----------
  // The method, small: describe every patch of clean metal with a few numbers,
  // remember them, and score a new patch by its distance to the closest memory.
  // The project does the same with features from a pretrained network. What it
  // remembers is in img/work/scratch-model.json, made by tools/scratch-model.js.
  var W = 330, H = 150, P = 10, S = 5;
  function metal(seed) {
    var r = random(seed), a = new Float32Array(W * H), tilt = (r() - 0.5) * 16;
    for (var y = 0; y < H; y++) {
      var row = (r() - 0.5) * 15, run = 0;
      for (var i = 0; i < W; i++) {
        run = run * 0.94 + (r() - 0.5) * 5;               // long streaks along the brushing
        a[y * W + i] = 150 + row + run + tilt * (i / W - 0.5) + (r() - 0.5) * 6;
      }
    }
    return a;
  }
  function describe(a) {
    var out = [], y, i;
    for (y = 0; y + P <= H; y += S) for (i = 0; i + P <= W; i += S) {
      var sum = 0, sq = 0, lo = 999, hi = -999, gx = 0, gy = 0, d1 = 0, d2 = 0, n = 0;
      for (var v = 0; v < P; v++) for (var u = 0; u < P; u++) {
        var k = (y + v) * W + i + u, p = a[k];
        sum += p; sq += p * p; if (p < lo) lo = p; if (p > hi) hi = p;
        if (u < P - 1 && v < P - 1) { gx += Math.abs(a[k + 1] - p); gy += Math.abs(a[k + W] - p); d1 += Math.abs(a[k + W + 1] - p); d2 += Math.abs(a[k + W] - a[k + 1]); n++; }
      }
      var mean = sum / (P * P);
      out.push([Math.sqrt(Math.max(0, sq / (P * P) - mean * mean)), mean - lo, hi - mean, gx / n, gy / n, d1 / n, d2 / n]);
    }
    return out;
  }
  function score(model, a) {
    var top = 0, map = describe(a).map(function (f) {
      var best = 1e9;
      for (var b = 0; b < model.bank.length; b++) {
        var m = model.bank[b], d = 0;
        for (var q = 0; q < m.length && d < best; q++) { var e = (f[q] - model.mu[q]) / model.sd[q] - m[q]; d += e * e; }
        if (d < best) best = d;
      }
      best = Math.sqrt(best); if (best > top) top = best;
      return best;
    });
    return { top: top, map: map };
  }
  function scratch(a, x0, y0, x1, y1, depth) {
    var len = Math.max(1, Math.hypot(x1 - x0, y1 - y0)), seen = {};
    for (var t = 0; t <= len; t += 0.5) {
      var x = Math.round(x0 + (x1 - x0) * t / len), y = Math.round(y0 + (y1 - y0) * t / len), k = y * W + x;
      if (x < 0 || y < 0 || x >= W || y >= H - 1 || seen[k]) continue;
      seen[k] = 1; a[k] -= depth; a[k + W] += depth * 0.45;    // a dark groove with a lit lower edge
    }
  }

  function inspect(box) {
    var canvas = $('canvas', box), say = $('[data-say]', box), depth = $('input', box), add = $('[data-add]', box), clean = $('[data-clean]', box);
    var model = null, panel = null, result = null, seed = 31337, last = null, queued = false, x = canvas.getContext('2d'), touched = false;
    canvas.width = W; canvas.height = H;

    function fresh() { seed += 97; panel = metal(seed); }
    function judge() {
      queued = false;
      var t = performance.now(); result = score(model, panel); var ms = performance.now() - t;
      var img = x.createImageData(W, H), heat = new Float32Array(W * H), cols = Math.floor((W - P) / S) + 1, k;
      result.map.forEach(function (d, i) {
        if (d < model.limit) return;
        var px = (i % cols) * S, py = Math.floor(i / cols) * S;
        for (var v = 0; v < P; v++) for (var u = 0; u < P; u++) heat[(py + v) * W + px + u] = 1;
      });
      for (k = 0; k < W * H; k++) {
        var p = Math.max(0, Math.min(255, panel[k])), f = heat[k] * 0.55;
        img.data[k * 4] = p * (1 - f) + 240 * f; img.data[k * 4 + 1] = p * (1 - f) + 80 * f; img.data[k * 4 + 2] = p * (1 - f) + 20 * f; img.data[k * 4 + 3] = 255;
      }
      x.putImageData(img, 0, 0);
      var ratio = result.top / model.limit, caught = ratio >= 1;
      box.dataset.result = caught ? 'caught' : 'clear';
      var got = ratio.toFixed(2);
      say.textContent = caught ? 'Flagged for review. The oddest spot scores ' + got + ', and the limit is 1.'
        : touched ? 'Missed it. The oddest spot scores ' + got + ', under the limit of 1.'
        : 'Passed. The oddest spot on this clean panel scores ' + got + ', and the limit is 1.';
      say.title = 'Checked in ' + Math.max(1, Math.round(ms)) + ' ms';
    }
    function later() { if (!queued) { queued = true; requestAnimationFrame(judge); } }
    function spot(e) { var b = canvas.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * W, (e.clientY - b.top) / b.height * H]; }
    canvas.addEventListener('pointerdown', function (e) { if (!model) return; last = spot(e); touched = true; try { canvas.setPointerCapture(e.pointerId); } catch (err) {} });
    canvas.addEventListener('pointermove', function (e) {
      if (!last) return;
      var p = spot(e); scratch(panel, last[0], last[1], p[0], p[1], +depth.value); last = p; later();
    });
    ['pointerup', 'pointercancel'].forEach(function (n) { canvas.addEventListener(n, function () { last = null; }); });
    clean.addEventListener('click', function () { if (!model) return; touched = false; fresh(); judge(); });
    add.addEventListener('click', function () {
      if (!model) return;
      touched = true;
      var a = Math.random() * W * 0.6 + W * 0.1, b = Math.random() * H * 0.6 + H * 0.15, turn = (Math.random() - 0.5) * 2.2;
      scratch(panel, a, b, a + 46 * Math.cos(turn), b + 46 * Math.sin(turn), +depth.value); judge();
    });

    onceSeen(box, function () {
      fetch('./img/work/scratch-model.json').then(function (r) { return r.ok ? r.json() : Promise.reject(new Error(r.status)); }).then(function (m) {
        model = m; fresh(); judge();
        [add, clean, depth].forEach(function (b) { b.disabled = false; });
        // one scratch draws itself, so the card explains itself
        var k = 0, steps = calm ? 1 : 22;
        (function go() {
          if (touched && k === 0) return;
          var p = k / steps, q = (k + 1) / steps;
          scratch(panel, 110 + 95 * p, 95 - 52 * p, 110 + 95 * q, 95 - 52 * q, 26); k++;
          touched = true; judge();
          if (k < steps) requestAnimationFrame(go);
        })();
      }).catch(function () { say.textContent = 'The detector could not load. The results are in the résumé.'; });
    });
  }

  if (page) {
    var f = $('[data-preview="field"]'); if (f) field(f);
    var s = $('[data-preview="scratch"]'); if (s) inspect(s);
  }
  if (typeof module !== 'undefined') module.exports = { random: random, metal: metal, describe: describe, score: score, scratch: scratch };
})();
