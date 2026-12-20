/*
 * fluid.js — the light theme's background: marbled white, grey and orange paint
 * that you can push around with the pointer.
 *
 * The paint itself is domain-warped noise drawn by one fragment shader. The
 * pointer does not distort it directly. Instead a small real fluid simulation
 * (the "stable fluids" method: advect, then remove divergence with a pressure
 * solve) runs on a coarse grid. Moving the pointer pushes that fluid in the
 * direction of travel; the fluid carries the paint with it, keeps gliding for
 * a moment, curls at the edges of the stroke, and the paint slowly heals back.
 *
 *   velocity  — how the fluid is moving (pushed by the pointer, fades in under 1s)
 *   offset    — how far the paint has been carried from rest (heals in ~2s)
 *
 * Cost control: the picture is drawn at half resolution, the simulation grid is
 * about 160 cells wide, the simulation sleeps a few seconds after the pointer
 * stops, everything stops while the tab is hidden or the dark theme is on, and
 * reduced motion gets a single still frame. If the device cannot render to
 * half-float textures the paint still drifts; it just does not react.
 *
 *   const fluid = initFluid(canvas);   // returns { start(), stop() } or null
 */
(function (global) {
  'use strict';

  var VERT = 'attribute vec2 a;varying vec2 vUv;void main(){vUv=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
  var HEAD = 'precision highp float;varying vec2 vUv;';

  var DISPLAY = HEAD + [
    'uniform float u_asp,u_time,u_has;',
    'uniform sampler2D u_off;',
    'float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);',
    '  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}',
    'float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);',
    '  for(int i=0;i<5;i++){v+=a*noise(p);p=m*p;a*=.5;}return v;}',
    'void main(){',
    '  vec2 p=vec2(vUv.x*u_asp,vUv.y)+texture2D(u_off,vUv).xy*u_has;   // paint carried by the fluid',
    '  vec2 s=p*1.55;',
    '  float t=u_time*.03;',
    '  vec2 q=vec2(fbm(s+vec2(0.,t)),fbm(s+vec2(5.2,1.3)-t));',
    '  vec2 r=vec2(fbm(s+3.6*q+vec2(1.7,9.2)+t*1.4),fbm(s+3.6*q+vec2(8.3,2.8)-t));',
    '  float v=fbm(s+3.*r);',
    '  float o=fbm(s*.85+2.6*r+vec2(3.1,7.4)+t*.5);',
    '  vec3 white=vec3(1.),porcelain=vec3(.958,.958,.955),mist=vec3(.84,.85,.87);',
    '  vec3 slate=vec3(.58,.60,.65),apricot=vec3(1.,.73,.52),ember=vec3(1.,.47,.10),deep=vec3(.86,.31,.04);',
    '  vec3 col=mix(white,porcelain,smoothstep(.32,.58,v));',
    '  col=mix(col,mist,smoothstep(.52,.74,v)*.85);',
    '  col=mix(col,slate,smoothstep(.70,.88,v)*.45);',
    '  vec3 oc=mix(apricot,ember,smoothstep(.58,.72,o));',
    '  oc=mix(oc,deep,smoothstep(.73,.87,o));',
    '  col=mix(col,oc,smoothstep(.505,.635,o));',
    '  float band=abs(fract(v*8.+o*5.)-.5);',
    '  col*=1.-(1.-smoothstep(0.,.05,band))*.06;',
    '  col+=(hash(gl_FragCoord.xy+fract(u_time*.37)*97.)-.5)*.022;',
    '  gl_FragColor=vec4(col,1.);',
    '}'
  ].join('\n');

  // push: add velocity in the direction the pointer moved, in a soft round area
  var SPLAT = HEAD + 'uniform sampler2D u_src;uniform vec2 u_point,u_force;uniform float u_asp,u_radius;' +
    'void main(){vec2 d=vec2(vUv.x*u_asp,vUv.y)-u_point;' +
    'gl_FragColor=vec4(texture2D(u_src,vUv).xy+u_force*exp(-dot(d,d)/u_radius),0.,1.);}';

  // carry a field along the flow; u_carry=1 also accumulates how far the paint has moved
  var ADVECT = HEAD + 'uniform sampler2D u_vel,u_src;uniform vec2 u_inv;uniform float u_dt,u_keep,u_carry;' +
    'void main(){vec2 v=texture2D(u_vel,vUv).xy;vec2 r=texture2D(u_src,vUv-u_dt*v*u_inv).xy-u_carry*u_dt*v;' +
    'gl_FragColor=vec4(r*u_keep,0.,1.);}';

  var NB = 'vec2 L=vUv-vec2(u_px.x,0.),R=vUv+vec2(u_px.x,0.),B=vUv-vec2(0.,u_px.y),T=vUv+vec2(0.,u_px.y);';
  var DIVERGENCE = HEAD + 'uniform sampler2D u_vel;uniform vec2 u_px;void main(){' + NB +
    'float d=.5*(texture2D(u_vel,R).x-texture2D(u_vel,L).x+texture2D(u_vel,T).y-texture2D(u_vel,B).y);' +
    'gl_FragColor=vec4(d,0.,0.,1.);}';
  var PRESSURE = HEAD + 'uniform sampler2D u_p,u_div;uniform vec2 u_px;void main(){' + NB +
    'float p=(texture2D(u_p,L).x+texture2D(u_p,R).x+texture2D(u_p,B).x+texture2D(u_p,T).x-texture2D(u_div,vUv).x)*.25;' +
    'gl_FragColor=vec4(p,0.,0.,1.);}';
  var GRADIENT = HEAD + 'uniform sampler2D u_p,u_vel;uniform vec2 u_px;void main(){' + NB +
    'vec2 v=texture2D(u_vel,vUv).xy-vec2(texture2D(u_p,R).x-texture2D(u_p,L).x,texture2D(u_p,T).x-texture2D(u_p,B).x);' +
    'gl_FragColor=vec4(v,0.,1.);}';

  function initFluid(canvas, opts) {
    opts = opts || {};
    var scale = opts.scale || 0.5, maxW = opts.maxWidth || 1100, SIM = opts.sim || 160;
    var gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false });
    if (!gl) return null;

    function program(frag) {
      function sh(type, src) {
        var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('fluid.js:', gl.getShaderInfoLog(s)); return null; }
        return s;
      }
      var vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, frag);
      if (!vs || !fs) return null;
      var p = gl.createProgram();
      gl.attachShader(p, vs); gl.attachShader(p, fs); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
      var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (var i = 0; i < n; i++) { var name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
      return { p: p, u: u };
    }
    var display = program(DISPLAY);
    if (!display) return null;

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // ---- simulation targets (half-float textures); disabled if the device can't do it
    var hf = gl.getExtension('OES_texture_half_float');
    var hfLinear = gl.getExtension('OES_texture_half_float_linear');
    gl.getExtension('EXT_color_buffer_half_float');
    var simOK = !!(hf && hfLinear), simW = 0, simH = 0, vel, off, prs, div;
    var splat, advect, divergence, pressure, gradient;

    function target(w, h) {
      var tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, hf.HALF_FLOAT_OES, null);
      var fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      if (ok) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
      return ok ? { tex: tex, fbo: fbo } : null;
    }
    function pair(w, h) {
      var a = target(w, h), b = target(w, h);
      return a && b ? { read: a, write: b, swap: function () { var t = this.read; this.read = this.write; this.write = t; } } : null;
    }
    function buildSim() {
      if (!simOK) return;
      var asp = innerWidth / innerHeight;
      simW = asp >= 1 ? SIM : Math.max(48, Math.round(SIM * asp));
      simH = asp >= 1 ? Math.max(48, Math.round(SIM / asp)) : SIM;
      vel = pair(simW, simH); off = pair(simW, simH); prs = pair(simW, simH); div = target(simW, simH);
      if (!vel || !off || !prs || !div) simOK = false;
      if (simOK && !splat) {
        splat = program(SPLAT); advect = program(ADVECT); divergence = program(DIVERGENCE);
        pressure = program(PRESSURE); gradient = program(GRADIENT);
        if (!splat || !advect || !divergence || !pressure || !gradient) simOK = false;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    function resize() {
      var w = Math.min(maxW, Math.max(2, Math.round(innerWidth * scale)));
      var h = Math.max(2, Math.round(w * innerHeight / innerWidth));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    }
    resize(); buildSim();
    var resizeT = 0;
    addEventListener('resize', function () {
      resize();
      clearTimeout(resizeT); resizeT = setTimeout(function () { buildSim(); if (!running) drawOnce(); }, 200);
      if (!running) drawOnce();
    });

    // ---- pointer: remember where it is; each frame turns the movement into a push
    var ptr = null, prev = null, lastInput = -1e9;
    function onPointer(e) {
      if (!running) return;
      var asp = innerWidth / innerHeight;
      ptr = { x: (e.clientX / innerWidth) * asp, y: 1 - e.clientY / innerHeight };
      lastInput = performance.now();
    }
    addEventListener('pointermove', onPointer, { passive: true });

    function bind(unit, tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); return unit; }
    function draw(fbo) { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.drawArrays(gl.TRIANGLES, 0, 6); }

    var GAIN = 0.2, MAX_PUSH = 0.8, RADIUS = 0.008;   // push strength, its cap, and the size of the stroke
    var VEL_FADE = 2.8, HEAL = 0.9, ITER = 16, IDLE_MS = 9000;

    function step(dt) {
      var asp = innerWidth / innerHeight;
      gl.viewport(0, 0, simW, simH);

      // 1. push
      if (ptr && prev && (ptr.x !== prev.x || ptr.y !== prev.y)) {
        var dx = ptr.x - prev.x, dy = ptr.y - prev.y, len = Math.hypot(dx, dy);
        var fx = dx / dt * GAIN, fy = dy / dt * GAIN, fl = Math.hypot(fx, fy);
        if (fl > MAX_PUSH) { fx *= MAX_PUSH / fl; fy *= MAX_PUSH / fl; }
        var n = Math.min(5, Math.max(1, Math.ceil(len / 0.06)));   // fast strokes get several dabs, so no gaps
        gl.useProgram(splat.p);
        gl.uniform1f(splat.u.u_asp, asp); gl.uniform1f(splat.u.u_radius, RADIUS);
        gl.uniform2f(splat.u.u_force, fx / n * 1.4, fy / n * 1.4);
        for (var i = 1; i <= n; i++) {
          gl.uniform1i(splat.u.u_src, bind(0, vel.read.tex));
          gl.uniform2f(splat.u.u_point, prev.x + dx * i / n, prev.y + dy * i / n);
          draw(vel.write.fbo); vel.swap();
        }
      }
      prev = ptr ? { x: ptr.x, y: ptr.y } : null;

      // 2. the fluid carries its own motion along, and slows down
      gl.useProgram(advect.p);
      gl.uniform2f(advect.u.u_inv, 1 / asp, 1); gl.uniform1f(advect.u.u_dt, dt);
      gl.uniform1i(advect.u.u_vel, bind(0, vel.read.tex)); gl.uniform1i(advect.u.u_src, bind(1, vel.read.tex));
      gl.uniform1f(advect.u.u_keep, Math.exp(-dt * VEL_FADE)); gl.uniform1f(advect.u.u_carry, 0);
      draw(vel.write.fbo); vel.swap();

      // 3. make it behave like a liquid: it can't pile up, so strokes curl round instead
      gl.useProgram(divergence.p);
      gl.uniform2f(divergence.u.u_px, 1 / simW, 1 / simH);
      gl.uniform1i(divergence.u.u_vel, bind(0, vel.read.tex));
      draw(div.fbo);
      gl.useProgram(pressure.p);
      gl.uniform2f(pressure.u.u_px, 1 / simW, 1 / simH);
      gl.uniform1i(pressure.u.u_div, bind(1, div.tex));
      for (var k = 0; k < ITER; k++) { gl.uniform1i(pressure.u.u_p, bind(0, prs.read.tex)); draw(prs.write.fbo); prs.swap(); }
      gl.useProgram(gradient.p);
      gl.uniform2f(gradient.u.u_px, 1 / simW, 1 / simH);
      gl.uniform1i(gradient.u.u_p, bind(0, prs.read.tex)); gl.uniform1i(gradient.u.u_vel, bind(1, vel.read.tex));
      draw(vel.write.fbo); vel.swap();

      // 4. the fluid carries the paint, and the paint slowly heals back
      gl.useProgram(advect.p);
      gl.uniform1i(advect.u.u_vel, bind(0, vel.read.tex)); gl.uniform1i(advect.u.u_src, bind(1, off.read.tex));
      gl.uniform1f(advect.u.u_keep, Math.exp(-dt * HEAL)); gl.uniform1f(advect.u.u_carry, 1);
      draw(off.write.fbo); off.swap();
    }

    function show(t) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(display.p);
      gl.uniform1f(display.u.u_asp, canvas.width / canvas.height);
      gl.uniform1f(display.u.u_time, t);
      gl.uniform1f(display.u.u_has, simOK ? 1 : 0);
      gl.uniform1i(display.u.u_off, bind(0, simOK ? off.read.tex : null));
      draw(null);
    }

    var reduced = global.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var t0 = performance.now(), lastT = 0, raf = 0, running = false, wasRunning = false;

    function frame(now) {
      if (!running) return;
      var dt = Math.min(1 / 30, Math.max(1 / 240, (now - lastT) / 1000)); lastT = now;
      if (simOK && now - lastInput < IDLE_MS) step(dt); else prev = ptr ? { x: ptr.x, y: ptr.y } : null;
      show((now - t0) / 1000);
      raf = requestAnimationFrame(frame);
    }
    function drawOnce() { show(18); }

    function start() {
      if (running) return;
      if (reduced) { drawOnce(); return; }
      running = true; ptr = prev = null; lastT = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function stop() { running = false; cancelAnimationFrame(raf); raf = 0; }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { if (running) { stop(); wasRunning = true; } }
      else if (wasRunning) { wasRunning = false; start(); }
    });

    drawOnce();
    return { start: start, stop: stop, reacts: function () { return simOK; } };
  }

  global.initFluid = initFluid;
})(window);
