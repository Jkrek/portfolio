/*
 * fluid.js — the light theme's background: marbled white, grey and orange paint
 * that swirls around the pointer.
 *
 * One WebGL fragment shader, no libraries. The paint is domain-warped noise
 * (noise fed back into its own coordinates), which gives the marbled, folded
 * look. The pointer leaves a short trail; each trail point twists and drags the
 * paint near it, then fades over about two seconds, so moving the mouse stirs
 * the surface and it settles back.
 *
 * Cost control: it draws at about half the screen's resolution (the paint is
 * soft, so this is invisible), stops while the tab is hidden or while the
 * dark theme is on, and draws a single still frame under reduced motion.
 *
 *   const fluid = initFluid(canvas);   // returns { start(), stop() } or null
 */
(function (global) {
  'use strict';

  var TRAIL = 12;

  var VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';

  var FRAG = [
    'precision highp float;',
    'uniform vec2 u_res;',
    'uniform float u_time;',
    'uniform vec4 u_pts[' + TRAIL + '];   // xy: position, zw: velocity (paint space)',
    'uniform float u_str[' + TRAIL + '];  // 0..1, fades with age',
    '',
    'float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);',
    '  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}',
    'float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);',
    '  for(int i=0;i<5;i++){v+=a*noise(p);p=m*p;a*=.5;}return v;}',
    '',
    'void main(){',
    '  vec2 uv=gl_FragCoord.xy/u_res;',
    '  float asp=u_res.x/u_res.y;',
    '  vec2 p=vec2(uv.x*asp,uv.y);',
    '',
    '  // stir: each trail point twists the paint around it and drags it along',
    '  for(int i=0;i<' + TRAIL + ';i++){',
    '    vec2 d=p-u_pts[i].xy;',
    '    float f=u_str[i]*exp(-dot(d,d)/.03);',
    '    p+=vec2(-d.y,d.x)*f*1.7-u_pts[i].zw*f*.35;',
    '  }',
    '',
    '  vec2 s=p*1.55;',
    '  float t=u_time*.03;',
    '  vec2 q=vec2(fbm(s+vec2(0.,t)),fbm(s+vec2(5.2,1.3)-t));',
    '  vec2 r=vec2(fbm(s+3.6*q+vec2(1.7,9.2)+t*1.4),fbm(s+3.6*q+vec2(8.3,2.8)-t));',
    '  float v=fbm(s+3.*r);',
    '  float o=fbm(s*.85+2.6*r+vec2(3.1,7.4)+t*.5);',
    '',
    '  vec3 white=vec3(1.),porcelain=vec3(.958,.958,.955),mist=vec3(.84,.85,.87);',
    '  vec3 slate=vec3(.58,.60,.65),apricot=vec3(1.,.73,.52),ember=vec3(1.,.47,.10),deep=vec3(.86,.31,.04);',
    '',
    '  vec3 col=mix(white,porcelain,smoothstep(.32,.58,v));',
    '  col=mix(col,mist,smoothstep(.52,.74,v)*.85);',
    '  col=mix(col,slate,smoothstep(.70,.88,v)*.45);',
    '',
    '  vec3 oc=mix(apricot,ember,smoothstep(.60,.74,o));',
    '  oc=mix(oc,deep,smoothstep(.74,.88,o));',
    '  col=mix(col,oc,smoothstep(.53,.66,o));',
    '',
    '  // fine marbling lines that follow the folds',
    '  float band=abs(fract(v*8.+o*5.)-.5);',
    '  col*=1.-(1.-smoothstep(0.,.05,band))*.06;',
    '',
    '  // paper grain',
    '  col+=(hash(gl_FragCoord.xy+fract(u_time*.37)*97.)-.5)*.022;',
    '  gl_FragColor=vec4(col,1.);',
    '}'
  ].join('\n');

  function initFluid(canvas, opts) {
    opts = opts || {};
    var scale = opts.scale || 0.5;           // render at half resolution
    var maxW = opts.maxWidth || 1100;        // and never wider than this
    var gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false });
    if (!gl) return null;

    function sh(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('fluid.js:', gl.getShaderInfoLog(s)); return null; }
      return s;
    }
    var vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return null;
    var prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    var uRes = gl.getUniformLocation(prog, 'u_res');
    var uTime = gl.getUniformLocation(prog, 'u_time');
    var uPts = gl.getUniformLocation(prog, 'u_pts');
    var uStr = gl.getUniformLocation(prog, 'u_str');

    function resize() {
      var w = Math.min(maxW, Math.max(2, Math.round(innerWidth * scale)));
      var h = Math.max(2, Math.round(w * innerHeight / innerWidth));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    resize();
    addEventListener('resize', function () { resize(); if (!running) drawOnce(); });

    // ---- pointer trail, in the shader's coordinates (x scaled by aspect, y up)
    var pts = [];        // { x, y, vx, vy, born }
    var last = null;
    function toPaint(cx, cy) {
      var asp = innerWidth / innerHeight;
      return { x: (cx / innerWidth) * asp, y: 1 - cy / innerHeight };
    }
    function onPointer(e) {
      if (!running) return;
      var now = performance.now();
      var p = toPaint(e.clientX, e.clientY);
      if (last) {
        var dt = Math.max(16, now - last.t) / 1000;
        var vx = (p.x - last.x) / dt, vy = (p.y - last.y) / dt;
        var sp = Math.hypot(p.x - last.x, p.y - last.y);
        if (sp < 0.012 && now - last.t < 120) return;   // ignore tiny moves; keeps the trail spread out
        pts.push({ x: p.x, y: p.y, vx: clamp(vx, -3, 3), vy: clamp(vy, -3, 3), born: now, k: Math.min(1, sp * 18) });
        if (pts.length > TRAIL) pts.shift();
      }
      last = { x: p.x, y: p.y, t: now };
    }
    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
    addEventListener('pointermove', onPointer, { passive: true });

    var ptsArr = new Float32Array(TRAIL * 4), strArr = new Float32Array(TRAIL);
    var LIFE = 2200;
    function packTrail(now) {
      ptsArr.fill(0); strArr.fill(0);
      var j = 0;
      for (var i = 0; i < pts.length; i++) {
        var a = (now - pts[i].born) / LIFE;
        if (a >= 1) continue;
        var e = 1 - a;
        ptsArr[j * 4] = pts[i].x; ptsArr[j * 4 + 1] = pts[i].y;
        ptsArr[j * 4 + 2] = pts[i].vx; ptsArr[j * 4 + 3] = pts[i].vy;
        strArr[j] = e * e * pts[i].k;
        j++;
      }
      while (pts.length && now - pts[0].born > LIFE) pts.shift();
    }

    var reduced = global.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var t0 = performance.now(), raf = 0, running = false;

    function render(now, t) {
      packTrail(now);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, t);
      gl.uniform4fv(uPts, ptsArr);
      gl.uniform1fv(uStr, strArr);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    function frame(now) {
      if (!running) return;
      render(now, (now - t0) / 1000);
      raf = requestAnimationFrame(frame);
    }
    function drawOnce() { render(performance.now(), 18); }

    function start() {
      if (running) return;
      if (reduced) { drawOnce(); return; }
      running = true; last = null;
      raf = requestAnimationFrame(frame);
    }
    function stop() { running = false; cancelAnimationFrame(raf); raf = 0; pts.length = 0; }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { if (running) { stop(); wasRunning = true; } }
      else if (wasRunning) { wasRunning = false; start(); }
    });
    var wasRunning = false;

    drawOnce();
    return { start: start, stop: stop };
  }

  global.initFluid = initFluid;
})(window);
