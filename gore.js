/* Gorequiem: small, rare moments, and the switch that holds them still. */
(function () {
  'use strict';

  var root = document.documentElement;
  var STORE = 'gore-still';
  var NOW = /[?&]moments=now(&|$)/.test(location.search);
  var QUIET = NOW ? 500 : 6000;
  var calm = matchMedia('(prefers-reduced-motion: reduce)');
  var button = null;

  /* ---- the switch ---- */

  function isStill() { return root.dataset.goreStill === '1'; }

  function label() {
    if (!button) return;
    button.setAttribute('aria-pressed', String(isStill()));
    button.textContent = isStill() ? 'Let it move' : 'Hold the world still';
  }

  function setStill(on) {
    if (on === isStill()) return;
    if (on) root.dataset.goreStill = '1';
    else delete root.dataset.goreStill;
    try {
      if (on) localStorage.setItem(STORE, '1');
      else localStorage.removeItem(STORE);
    } catch (e) { /* private mode: the choice lasts for this page only */ }
    label();
    document.dispatchEvent(new CustomEvent('gore:still', { detail: on }));
  }

  var stored = false;
  try { stored = localStorage.getItem(STORE) === '1'; } catch (e) { /* no storage */ }
  if (stored) {
    root.dataset.goreStill = '1';
    document.dispatchEvent(new CustomEvent('gore:still', { detail: true }));
  }

  /* ---- the gate: one moment at a time, then quiet ---- */

  var running = null;     // { undo: [], timer }
  var quietUntil = 0;
  var cool = {};          // key -> time it may run again
  var waiting = [];       // moments that start when something is on screen
  var wake = 0;

  function stopped() { return calm.matches || isStill(); }

  function ask(key, cooldownMs) {
    var t = Date.now();
    if (stopped() || document.hidden || running || t < quietUntil || t < (cool[key] || 0)) return false;
    cool[key] = t + (NOW ? 500 : cooldownMs);
    return true;
  }

  // build(undo) starts the moment, registers its clean-up and returns its length in ms
  function play(build) {
    var moment = running = { undo: [], timer: 0 };
    var length = build(function (fn) { moment.undo.push(fn); });
    moment.timer = setTimeout(finish, length + 80);
  }

  function finish() {
    if (!running) return;
    var moment = running;
    running = null;
    clearTimeout(moment.timer);
    moment.undo.forEach(function (fn) { fn(); });
    quietUntil = Date.now() + QUIET;
    pump();
  }

  // start the first waiting moment that can be seen; otherwise sleep until one may run
  function pump() {
    clearTimeout(wake);
    if (running || stopped() || document.hidden) return;
    var next = Infinity;
    for (var i = 0; i < waiting.length; i++) {
      var item = waiting[i];
      if (!item.pending || !item.seen || !item.ready()) continue;
      if (ask(item.key, item.cooldown)) {
        item.pending = item.left = false;
        item.played = true;
        item.playedAt = Date.now();
        play(item.build);
        return;
      }
      next = Math.min(next, Math.max(quietUntil, cool[item.key] || 0));
    }
    if (next !== Infinity) wake = setTimeout(pump, Math.max(50, next - Date.now() + 20));
  }

  // run build when at least `ratio` of el is on screen; again only after `again` ms and a leave
  function whenSeen(key, el, ratio, again, cooldown, img, build) {
    if (!('IntersectionObserver' in window)) return;
    var item = { key: key, cooldown: cooldown, build: build, pending: false, seen: false, left: false, played: false, playedAt: 0 };
    var listening = false;
    item.ready = function () {
      if (!img || (img.complete && img.naturalWidth)) return true;
      if (!listening) {
        listening = true;
        img.addEventListener('load', pump, { once: true });
      }
      return false;
    };
    waiting.push(item);
    new IntersectionObserver(function (entries) {
      var e = entries[entries.length - 1];
      item.seen = e.isIntersecting && e.intersectionRatio >= ratio - 0.01;
      if (!e.isIntersecting) item.left = true;
      var wait = NOW ? 500 : again;
      if (item.seen && (!item.played || (item.left && Date.now() - item.playedAt >= wait))) item.pending = true;
      pump();
    }, { threshold: [0, ratio] }).observe(el);
  }

  /* ---- echoes ---- */

  var seed = (Date.now() % 100000) | 0;

  // seeded random between a and b
  function rnd(a, b) {
    seed = (seed + 0x6D2B79F5) | 0;
    var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return a + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (b - a);
  }

  function vars(node, set) {
    for (var name in set) node.style.setProperty('--gm-' + name, set[name]);
  }

  function place(host, node, undo) {
    node.classList.add('gm-echo');
    node.setAttribute('aria-hidden', 'true');
    host.appendChild(node);
    undo(function () { node.remove(); });
  }

  function imageCopy(img) {
    var copy = img.cloneNode(false);
    ['id', 'loading', 'style', 'class'].forEach(function (a) { copy.removeAttribute(a); });
    copy.alt = '';
    return copy;
  }

  /* ---- 1 and 2: the name sheds echoes, he gets up again ---- */

  var roseOnce = false;

  function nameMoment(h2, logo) {
    return function (undo) {
      var longest = 0;
      var width = logo.getBoundingClientRect().width;
      // left and down, right and down, and one mostly down
      [[-1, .5], [1, .75], [.15, 1]].forEach(function (way, i) {
        var copy = imageCopy(logo);
        var delay = i * 180 + (i ? rnd(-30, 40) : 0);
        var time = rnd(2450, 2700);
        var far = rnd(9, 14);
        copy.style.width = width + 'px';
        copy.style.height = 'auto';
        vars(copy, {
          x: (way[0] * far * rnd(.7, 1)).toFixed(1) + 'px',
          y: (way[1] * far * rnd(.7, 1)).toFixed(1) + 'px',
          scale: rnd(1.01, 1.05).toFixed(3),
          hue: rnd(8, 18).toFixed(0) + 'deg',
          alpha: rnd(.38, .46).toFixed(2),
          delay: delay.toFixed(0) + 'ms',
          time: time.toFixed(0) + 'ms'
        });
        place(h2, copy, undo);
        longest = Math.max(longest, delay + time);
      });
      if (!roseOnce || NOW) rise(undo);
      return longest;
    };
  }

  function rise(undo) {
    var span = document.querySelector('.gore-line span:nth-child(2)');
    if (!span) return;
    roseOnce = true;
    var line = span.parentNode;
    var outer = line.getBoundingClientRect();
    var box = span.getBoundingClientRect();
    var lying = span.cloneNode(true);
    lying.style.left = (box.left - outer.left) + 'px';
    lying.style.top = (box.top - outer.top) + 'px';
    lying.style.width = (box.width + .5) + 'px';
    place(line, lying, undo);
    span.classList.add('gm-rise');
    undo(function () { span.classList.remove('gm-rise'); });
  }

  /* ---- 3: a hero stirs ---- */

  var SVG = 'http://www.w3.org/2000/svg';
  var warp = null;

  function makeWarp() {
    function node(name, set, parent) {
      var n = document.createElementNS(SVG, name);
      for (var a in set) n.setAttribute(a, set[a]);
      parent.appendChild(n);
      return n;
    }
    var svg = node('svg', { width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false', style: 'position:absolute;overflow:hidden' }, document.body);
    var filter = node('filter', { id: 'gm-warp', 'color-interpolation-filters': 'sRGB' }, svg);
    var noise = node('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.011 0.017', numOctaves: 2, seed: 1, result: 'noise' }, filter);
    var push = node('feDisplacementMap', { in: 'SourceGraphic', in2: 'noise', scale: 0, xChannelSelector: 'R', yChannelSelector: 'G' }, filter);
    return { noise: noise, push: push };
  }

  function stir(li, img) {
    return function (undo) {
      var LENGTH = 2400;
      var before = img.style.filter;
      var frame = 0;
      var start = 0;
      warp = warp || makeWarp();
      warp.noise.setAttribute('seed', Math.floor(rnd(1, 9999)));
      warp.noise.setAttribute('baseFrequency', rnd(.0095, .0125).toFixed(4) + ' ' + rnd(.015, .019).toFixed(4));
      warp.push.setAttribute('scale', 0);

      [-1, 1].forEach(function (side, i) {
        var copy = imageCopy(img);
        vars(copy, {
          x: (side * rnd(5, 8)).toFixed(1) + 'px',
          y: rnd(1, 6).toFixed(1) + 'px',
          scale: rnd(1.008, 1.025).toFixed(3),
          hue: rnd(8, 18).toFixed(0) + 'deg',
          alpha: rnd(.22, .3).toFixed(2),
          delay: (i * rnd(150, 230)).toFixed(0) + 'ms',
          time: rnd(1900, 2150).toFixed(0) + 'ms'
        });
        place(li, copy, undo);
      });

      function step(t) {
        start = start || t;
        var p = Math.min(1, (t - start) / LENGTH);
        var k = Math.pow(Math.sin(Math.PI * p), 2);
        warp.push.setAttribute('scale', (16 * k).toFixed(2));
        img.style.filter = 'url(#gm-warp) saturate(' + (1 + .35 * k).toFixed(3) + ')';
        if (p < 1) frame = requestAnimationFrame(step);
        else img.style.filter = before;
      }
      frame = requestAnimationFrame(step);
      undo(function () {
        cancelAnimationFrame(frame);
        img.style.filter = before;
        warp.push.setAttribute('scale', 0);
      });
      return LENGTH;
    };
  }

  /* ---- 4: the oath bleeds ---- */

  function bleed(h3) {
    var words = h3.textContent;
    return function (undo) {
      var longest = 0;
      [[6, 10], [11, 16], [17, 22]].forEach(function (depth, i) {
        var copy = document.createElement('span');
        var delay = i * rnd(110, 260);
        var time = rnd(2700, 3200);
        copy.textContent = words;
        vars(copy, {
          x: rnd(-2.5, 2.5).toFixed(1) + 'px',
          y: rnd(depth[0], depth[1]).toFixed(1) + 'px',
          skew: ((i === 1 ? -1 : 1) * rnd(1, 4)).toFixed(1) + 'deg',
          scale: rnd(1.02, 1.12).toFixed(3),
          alpha: rnd(.42, .5).toFixed(2),
          delay: delay.toFixed(0) + 'ms',
          time: time.toFixed(0) + 'ms'
        });
        place(h3, copy, undo);
        longest = Math.max(longest, delay + time);
      });
      return longest;
    };
  }

  /* ---- wiring ---- */

  function start() {
    button = document.querySelector('.gore-still button');
    if (button) {
      label();
      button.parentNode.hidden = calm.matches;
      button.addEventListener('click', function () { setStill(!isStill()); });
    }

    var h2 = document.getElementById('gore-title');
    var logo = h2 && h2.querySelector('img');
    if (logo) whenSeen('name', logo, .8, 90000, 0, logo, nameMoment(h2, logo));

    var fine = matchMedia('(pointer: fine)').matches;
    Array.prototype.forEach.call(document.querySelectorAll('.gore-cast li'), function (li, i) {
      var img = li.querySelector('img');
      if (!img) return;
      var key = 'hero' + i;
      var go = stir(li, img);
      function touched() {
        if (img.complete && img.naturalWidth && ask(key, 12000)) play(go);
      }
      li.addEventListener('focusin', touched);
      if (fine) li.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch') touched(); });
      else whenSeen(key, img, .75, Infinity, 12000, img, go);
    });

    var oath = document.querySelector('.gore-oath h3');
    if (oath) whenSeen('oath', oath, .9, Infinity, 0, null, bleed(oath));
  }

  function changed() {
    label();
    if (stopped()) finish();
    else pump();
  }

  document.addEventListener('gore:still', changed);
  document.addEventListener('visibilitychange', pump);
  if (calm.addEventListener) {
    calm.addEventListener('change', function () {
      if (button) button.parentNode.hidden = calm.matches;
      changed();
    });
  }
  // a new width moves things under the copies, so end the moment at once
  var width = window.innerWidth;
  window.addEventListener('resize', function () {
    if (window.innerWidth !== width) {
      width = window.innerWidth;
      finish();
    }
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
/* Gorequiem key art: rarely, the hall lets go, then settles back to the plain picture. */
(function () {
  'use strict';

  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var RISE = 4, HOLD = 5, FALL = 4;          // seconds
  var WAIT_MS = 1200, QUIET_MS = 60000;
  var HOVER_MAX = 0.22;

  var VERT = [
    'attribute vec2 aPos;',
    'void main() { gl_Position = vec4(aPos, 0.0, 1.0); }'
  ].join('\n');

  var FRAG = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',

    'uniform sampler2D uTex;',
    'uniform vec2 uRes;',      // canvas pixels
    'uniform vec2 uTexSize;',  // picture pixels
    'uniform vec2 uScale;',    // object-fit: cover, box -> picture
    'uniform vec2 uOff;',
    'uniform vec2 uPoint;',    // where the hall winds to, box space, y down
    'uniform float uAsp;',     // box width / height
    'uniform float uTime;',
    'uniform float uAmt;',

    'float hash(vec2 p) {',
    '  p = fract(p * vec2(0.1031, 0.1137));',
    '  p += dot(p, p.yx + 19.19);',
    '  return fract((p.x + p.y) * p.x);',
    '}',
    'float vnoise(vec2 p) {',
    '  vec2 i = floor(p);',
    '  vec2 f = fract(p);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),',
    '             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);',
    '}',
    'float fbm(vec2 p) {',
    '  float v = 0.57 * vnoise(p);',
    '  p = p * 2.03 + vec2(17.1, 9.2);',
    '  v += 0.29 * vnoise(p);',
    '  p = p * 2.01 + vec2(3.7, 29.5);',
    '  v += 0.14 * vnoise(p);',
    '  return v;',
    '}',

    'float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }',

    // mirrored at the borders, so a pulled edge never smears or shows a seam
    'vec2 fold(vec2 uv) { return 1.0 - abs(1.0 - mod(uv, 2.0)); }',

    'vec3 pic(vec2 uv) { return texture2D(uTex, fold(uv)).rgb; }',

    'vec2 toUv(vec2 q) { return vec2(q.x / uAsp, q.y) * uScale + uOff; }',

    'float bayer2(vec2 a) { a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }',
    'float bayer4(vec2 a) { return bayer2(a * 0.5) * 0.25 + bayer2(a); }',

    'void main() {',
    '  float a = clamp(uAmt, 0.0, 1.0);',
    '  float t = uTime;',
    '  vec2 p = vec2(gl_FragCoord.x / uRes.x, 1.0 - gl_FragCoord.y / uRes.y);',

    // the plain picture, texel for texel
    '  vec2 uv0 = p * uScale + uOff;',
    '  vec3 plain = texture2D(uTex, (floor(uv0 * uTexSize) + 0.5) / uTexSize).rgb;',

    // the ladder
    '  float vivid = smoothstep(0.0, 0.45, a);',
    '  float tremble = smoothstep(0.12, 0.55, a);',
    '  float breathe = smoothstep(0.08, 0.75, a);',
    '  float lattice = smoothstep(0.45, 1.0, a);',

    // flow, in box heights so circles stay round
    '  vec2 q = vec2(p.x * uAsp, p.y);',
    '  vec2 c = vec2(uPoint.x * uAsp, uPoint.y);',
    '  float n = fbm(q * 2.3 + vec2(t * 0.045, -t * 0.03));',
    '  float organic = 0.2 + 1.35 * smoothstep(0.28, 0.72, n);',
    '  vec2 d = q - c;',
    '  float r = length(d);',
    '  float fall = 0.8 * exp(-r * r * 2.2) + 0.2 * exp(-r * 0.9);',

    // the stone bends by a smoother field than its colour, so it never folds over itself
    '  float bend = 0.45 + 0.9 * smoothstep(0.2, 0.8, vnoise(q * 2.0 + vec2(t * 0.045, -t * 0.03)));',
    '  float ang = breathe * fall * bend * (0.43 + 0.11 * sin(t * 0.5 + bend * 3.0));',
    '  float cs = cos(ang);',
    '  float sn = sin(ang);',
    '  vec2 dw = vec2(cs * d.x - sn * d.y, sn * d.x + cs * d.y);',
    // sampling further out draws the stone in towards the point
    '  dw *= 1.0 + breathe * fall * bend * 0.11;',
    // uneven breath, about four seconds; its phase comes from noise, never from distance
    '  float ph = vnoise(q * 1.9 + vec2(4.3, 1.7)) * 5.0;',
    '  dw *= 1.0 + breathe * 0.022 * bend * sin(t * 1.5708 + ph) * smoothstep(0.0, 0.3, r);',
    '  vec2 w = vec2(fbm(q * 3.1 + vec2(t * 0.09, 1.3)), fbm(q * 3.1 + vec2(5.2, -t * 0.08))) - 0.5;',
    '  vec2 qw = c + dw + w * 0.06 * breathe;',
    '  vec2 uv = toUv(qw);',

    // joints: the edges of the warped picture itself
    '  vec2 px = 1.7 / uTexSize;',
    '  vec3 c00 = pic(uv + vec2(-px.x, -px.y));',
    '  vec3 c10 = pic(uv + vec2(0.0, -px.y));',
    '  vec3 c20 = pic(uv + vec2(px.x, -px.y));',
    '  vec3 c01 = pic(uv + vec2(-px.x, 0.0));',
    '  vec3 c21 = pic(uv + vec2(px.x, 0.0));',
    '  vec3 c02 = pic(uv + vec2(-px.x, px.y));',
    '  vec3 c12 = pic(uv + vec2(0.0, px.y));',
    '  vec3 c22 = pic(uv + vec2(px.x, px.y));',
    '  float l00 = luma(c00), l10 = luma(c10), l20 = luma(c20);',
    '  float l01 = luma(c01), l21 = luma(c21);',
    '  float l02 = luma(c02), l12 = luma(c12), l22 = luma(c22);',
    '  float gx = (l20 + 2.0 * l21 + l22) - (l00 + 2.0 * l01 + l02);',
    '  float gy = (l02 + 2.0 * l12 + l22) - (l00 + 2.0 * l10 + l20);',
    '  vec3 mean = (c00 + c10 + c20 + c01 + c21 + c02 + c12 + c22) * 0.125;',
    '  float ml = luma(mean);',
    '  float edge = length(vec2(gx, gy));',
    '  float joint = smoothstep(0.22, 1.1, edge / (ml * 1.6 + 0.22)) * smoothstep(0.025, 0.1, ml);',

    // the joints tremble, slowly
    '  vec2 jit = vec2(vnoise(q * 24.0 + vec2(t * 1.3, 0.0)), vnoise(q * 24.0 + vec2(7.0, -t * 1.1))) - 0.5;',
    '  vec2 uvj = uv + vec2(jit.x / uAsp, jit.y) * uScale * 0.011 * tremble * (0.25 + joint) * organic;',

    // crisp at rest, soft only while it moves
    '  vec2 snap = (floor(uvj * uTexSize) + 0.5) / uTexSize;',
    '  vec3 col = pic(mix(snap, uvj, smoothstep(0.0, 0.2, a)));',

    // too vivid: local contrast, saturation
    '  col += (col - mean) * 0.75 * vivid * (0.5 + 0.5 * organic);',
    '  col = max(col, 0.0);',
    '  float lum = luma(col);',
    '  col = max(mix(vec3(lum), col, 1.0 + 0.5 * vivid), 0.0);',
    '  col *= 1.0 + 0.12 * vivid;',

    // highlights drift between amber and green, shadows take a little blue
    '  float hn = fbm(q * 1.8 + vec2(-t * 0.05, t * 0.035) + 11.0);',
    '  float green = smoothstep(0.42, 0.6, hn);',
    '  vec3 drift = mix(vec3(1.42, 1.06, 0.3), vec3(0.55, 1.45, 0.45), green);',
    '  col = mix(col, drift * lum, vivid * smoothstep(0.1, 0.55, lum) * (0.25 + 0.4 * green));',
    '  float shade = (1.0 - smoothstep(0.05, 0.3, lum)) * smoothstep(0.015, 0.09, lum);',
    '  col += vec3(0.0, 0.025, 0.12) * vivid * shade * smoothstep(0.35, 0.65, 1.0 - n);',

    // trails: three fainter copies of the picture, strung along the flow
    '  vec2 dir = (vec2(-d.y, d.x) * 0.85 - d) / (r + 0.06);',
    '  vec2 stp = vec2(dir.x / uAsp, dir.y) * uScale * 0.021 * breathe * organic * smoothstep(0.0, 0.2, r);',
    '  vec3 e1 = pic(uvj - stp);',
    '  vec3 e2 = pic(uvj - stp * 2.1);',
    '  vec3 e3 = pic(uvj - stp * 3.4);',
    '  col += max(e1 * vec3(1.05, 1.0, 0.8) - col, 0.0) * 0.6 * breathe * smoothstep(0.1, 0.55, luma(e1));',
    '  col += max(e2 * vec3(0.8, 1.1, 0.75) - col, 0.0) * 0.42 * breathe * smoothstep(0.12, 0.6, luma(e2));',
    '  col += max(e3 * vec3(0.7, 0.85, 1.15) - col, 0.0) * 0.28 * breathe * smoothstep(0.14, 0.65, luma(e3));',

    // the edges light up as a lattice that winds in to the point
    '  float th = atan(d.y, d.x + 0.0001);',
    '  float arm = sin(3.0 * th + 7.0 * log(r + 0.08) + t * 1.1 + n * 5.0);',
    '  arm = mix(0.75, smoothstep(-0.55, 0.95, arm), smoothstep(0.03, 0.18, r));',
    '  float conv = 0.3 + 0.7 * exp(-r * 1.25);',
    '  float gn = smoothstep(0.4, 0.6, vnoise(q * 3.4 + vec2(t * 0.12, -t * 0.09) + 31.0));',
    '  vec3 glow = mix(vec3(1.0, 0.7, 0.14), vec3(0.34, 1.0, 0.36), gn);',
    '  float lit = lattice * joint * conv * (0.3 + 0.9 * arm) * (0.55 + 0.45 * organic);',
    '  col = col * (1.0 - 0.25 * min(lit, 1.0)) + glow * lit * 0.95;',

    '  col = clamp(col, 0.0, 1.0);',

    // 5 bits a channel, ordered
    '  vec3 q5 = min(floor(col * 31.0 + bayer4(gl_FragCoord.xy) + 0.03125) / 31.0, 1.0);',
    '  col = mix(col, q5, smoothstep(0.0, 0.3, a));',

    '  gl_FragColor = vec4(mix(plain, col, smoothstep(0.0, 0.14, a)), 1.0);',
    '}'
  ].join('\n');

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(x) { x = clamp01(x); return x * x * x * (x * (x * 6 - 15) + 10); }

  function start() {
    var host = document.querySelector('.gore-key');
    var img = host && host.querySelector('img');
    if (!img || !window.IntersectionObserver || !window.requestAnimationFrame) return;

    // testing: ?dream=hold or ?dream=0.5
    var fixed = null;
    var m = /[?&]dream=([^&#]*)/.exec(window.location.search);
    if (m) {
      if (m[1] === 'hold') fixed = 1;
      else if (m[1] !== '' && isFinite(Number(m[1]))) fixed = clamp01(Number(m[1]));
    }

    var still = document.documentElement.dataset.goreStill === '1';
    var dead = false;
    var canvas = null, gl = null, tex = null, uni = {};
    var loadedSrc = '', texW = 0, texH = 0;
    var near = false, onScreen = false, enough = false;
    var raf = 0, last = 0, clock = 0;
    var timer = 0, wanted = false;
    var epT = -1;                 // seconds into the episode, -1 when none
    var quietUntil = 0, hadEpisode = false;
    var hover = 0, pointer = null, point = null;
    var boxW = 0, boxH = 0;

    function compile(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    }

    function create() {
      if (canvas || dead) return;
      var c = document.createElement('canvas');
      c.className = 'gore-dream';
      c.setAttribute('aria-hidden', 'true');
      var opts = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' };
      try { gl = c.getContext('webgl', opts) || c.getContext('experimental-webgl', opts); } catch (e) { gl = null; }
      if (!gl) { dead = true; return; }

      var vs = compile(gl.VERTEX_SHADER, VERT);
      var fs = compile(gl.FRAGMENT_SHADER, FRAG);
      if (!vs || !fs) { dead = true; return; }
      var prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { dead = true; return; }
      gl.useProgram(prog);

      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      ['uTex', 'uRes', 'uTexSize', 'uScale', 'uOff', 'uPoint', 'uAsp', 'uTime', 'uAmt'].forEach(function (n) {
        uni[n] = gl.getUniformLocation(prog, n);
      });

      // not a power of two: clamp, no mipmaps
      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.uniform1i(uni.uTex, 0);

      c.addEventListener('webglcontextlost', function () {
        dead = true;
        halt();
        c.style.display = 'none';
      });

      canvas = c;
      var pic = img.parentNode === host ? img : img.parentNode;
      host.insertBefore(c, pic.nextSibling);
      if (window.ResizeObserver) new ResizeObserver(resize).observe(img);
      window.addEventListener('resize', resize);
      upload();
    }

    function upload() {
      if (dead || !canvas || !img.complete || !img.naturalWidth) return;
      var src = img.currentSrc || img.src;
      if (src === loadedSrc) return;
      try {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      } catch (e) {
        dead = true;
        halt();
        return;
      }
      loadedSrc = src;
      texW = img.naturalWidth;
      texH = img.naturalHeight;
      point = null;
      resize();
      wake();
    }

    function ready() {
      return !dead && canvas && loadedSrc && loadedSrc === (img.currentSrc || img.src) && boxW > 0 && boxH > 0;
    }

    function resize() {
      if (dead || !canvas) return;
      upload();
      // the picture swapped (820px) and the new one is not in yet: never show the old crop
      if (loadedSrc !== (img.currentSrc || img.src)) canvas.style.opacity = '0';
      boxW = img.offsetWidth;
      boxH = img.offsetHeight;
      if (!boxW || !boxH) return;
      canvas.style.left = img.offsetLeft + 'px';
      canvas.style.top = img.offsetTop + 'px';
      canvas.style.width = boxW + 'px';
      canvas.style.height = boxH + 'px';
      var h = Math.max(1, Math.round(Math.min(620, boxH * (window.devicePixelRatio || 1))));
      var w = Math.max(1, Math.round(h * boxW / boxH));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
        // resizing clears the canvas: repaint if it is showing
        if (canvas.style.opacity === '1' && !raf && ready()) draw(amount());
      }
    }

    // object-fit: cover with the img's object-position, as box -> picture uv
    function cover() {
      var parts = (window.getComputedStyle(img).objectPosition || '54% 30%').split(/\s+/);
      var s = Math.max(boxW / texW, boxH / texH);
      var shown = [texW * s, texH * s];
      var box = [boxW, boxH];
      var fallback = [0.54, 0.30];
      var scale = [], off = [];
      for (var i = 0; i < 2; i++) {
        var v = parts[i] || '';
        var num = parseFloat(v);
        scale[i] = box[i] / shown[i];
        if (/^-?[\d.]+px$/.test(v)) off[i] = -num / shown[i];
        else off[i] = (1 - scale[i]) * (/%$/.test(v) ? num / 100 : fallback[i]);
      }
      return { scale: scale, off: off };
    }

    // the king's skull, in picture coordinates, slowly wandering
    function home(cv) {
      var tall = texW / texH < 2;
      var u = (tall ? 0.79 : 0.566) + 0.022 * Math.sin(clock * 0.31) + 0.012 * Math.sin(clock * 0.73 + 2);
      var v = (tall ? 0.45 : 0.44) + 0.035 * Math.sin(clock * 0.23 + 1) + 0.015 * Math.sin(clock * 0.61);
      return [(u - cv.off[0]) / cv.scale[0], (v - cv.off[1]) / cv.scale[1]];
    }

    function draw(amt, dt) {
      var cv = cover();
      var goal = pointer || home(cv);
      if (!point) point = home(cv);
      var k = 1 - Math.exp(-(dt || 0) * 2.2);
      point[0] += (goal[0] - point[0]) * k;
      point[1] += (goal[1] - point[1]) * k;
      gl.uniform2f(uni.uRes, canvas.width, canvas.height);
      gl.uniform2f(uni.uTexSize, texW, texH);
      gl.uniform2f(uni.uScale, cv.scale[0], cv.scale[1]);
      gl.uniform2f(uni.uOff, cv.off[0], cv.off[1]);
      gl.uniform2f(uni.uPoint, point[0], point[1]);
      gl.uniform1f(uni.uAsp, boxW / boxH);
      gl.uniform1f(uni.uTime, clock);
      gl.uniform1f(uni.uAmt, amt);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function episodeAmount() {
      if (epT < 0) return 0;
      if (epT < RISE) return ease(epT / RISE);
      if (epT < RISE + HOLD) return 1;
      return 1 - ease((epT - RISE - HOLD) / FALL);
    }

    function hoverAmount() { return HOVER_MAX * hover * hover * (3 - 2 * hover); }

    function amount() {
      return fixed !== null ? fixed : Math.max(episodeAmount(), hoverAmount());
    }

    function hoverWanted() { return hadEpisode && epT < 0 && pointer !== null; }

    function busy() {
      if (fixed !== null) return fixed > 0;
      return epT >= 0 || hover > 0 || hoverWanted();
    }

    function show() {
      canvas.style.transition = '';
      canvas.style.opacity = '1';
    }

    function wake() {
      if (raf || still || !onScreen || document.hidden || !ready()) return;
      if (wanted) begin();
      if (!busy()) return;
      last = 0;
      raf = window.requestAnimationFrame(tick);
    }

    function pause() {
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
    }

    function tick(now) {
      raf = 0;
      if (still || !onScreen || document.hidden || !ready()) return;
      var dt = last ? Math.min(0.05, Math.max(0, (now - last) / 1000)) : 0;
      last = now;
      clock = (clock + dt) % 3600;
      if (wanted) begin();

      if (epT >= 0) {
        epT += dt;
        if (epT >= RISE + HOLD + FALL) {
          epT = -1;
          hadEpisode = true;
          quietUntil = window.performance.now() + QUIET_MS;
        }
      }
      // while an episode is falling, a resting pointer lets it land on the gentle level
      var want = pointer !== null && (hadEpisode || epT > RISE + HOLD);
      hover = clamp01(hover + (want ? dt / 1.5 : -dt / 2));

      var amt = amount();
      draw(amt, dt);
      if (busy()) {
        show();
        raf = window.requestAnimationFrame(tick);
      } else {
        // last frame was the plain picture
        canvas.style.opacity = '0';
      }
    }

    function begin() {
      wanted = false;
      if (fixed !== null || epT >= 0 || still) return;
      epT = 0;
      if (hover === 0) {
        clock = 0;
        point = null;
      }
    }

    function cancelWait() {
      if (timer) window.clearTimeout(timer);
      timer = 0;
      wanted = false;
    }

    function arm() {
      if (fixed !== null || still || dead || timer || wanted || epT >= 0) return;
      if (window.performance.now() < quietUntil) return;
      timer = window.setTimeout(function () {
        timer = 0;
        wanted = true;
        wake();
      }, WAIT_MS);
    }

    // stop whatever is going on and hide the canvas
    function halt() {
      pause();
      cancelWait();
      if (epT >= 0) {
        hadEpisode = true;
        quietUntil = window.performance.now() + QUIET_MS;
      }
      epT = -1;
      hover = 0;
      if (canvas) canvas.style.opacity = '0';
    }

    document.addEventListener('gore:still', function (e) {
      var on = !!e.detail;
      if (on === still) return;
      still = on;
      if (still) {
        if (canvas) canvas.style.transition = 'opacity 0.3s linear';
        halt();
      } else {
        if (near) create();
        upload();
        if (enough) arm();
        wake();
      }
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) pause(); else wake();
    });

    img.addEventListener('load', function () { upload(); });

    // set up only when the picture comes near
    new IntersectionObserver(function (entries) {
      near = entries[entries.length - 1].isIntersecting;
      if (near && !still) {
        create();
        upload();
      }
    }, { rootMargin: '600px 0px' }).observe(img);

    var steps = [];
    for (var i = 0; i <= 50; i++) steps.push(i / 50);
    new IntersectionObserver(function (entries) {
      var en = entries[entries.length - 1];
      var was = enough;
      onScreen = en.isIntersecting && en.intersectionRect.height > 0;
      // 55% of the picture, or of the screen where the screen is the smaller one
      var viewH = en.rootBounds ? en.rootBounds.height : window.innerHeight;
      var full = Math.min(en.boundingClientRect.height, viewH);
      enough = onScreen && full > 0 && en.intersectionRect.height >= 0.55 * full;
      if (enough && !was) arm();
      if (!enough && was) cancelWait();
      if (onScreen) wake(); else pause();
    }, { threshold: steps }).observe(img);

    if (window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      var move = function (e) {
        if (e.pointerType && e.pointerType === 'touch') return;
        var b = img.getBoundingClientRect();
        if (!b.width || !b.height) return;
        var x = (e.clientX - b.left) / b.width;
        var y = (e.clientY - b.top) / b.height;
        pointer = x >= 0 && x <= 1 && y >= 0 && y <= 1 ? [x, y] : null;
        wake();
      };
      host.addEventListener('pointermove', move);
      host.addEventListener('pointerenter', move);
      host.addEventListener('pointerleave', function () { pointer = null; });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
(function () {
  'use strict';

  var images = Array.prototype.slice.call(document.querySelectorAll('img.dream'));
  if (!images.length || !('IntersectionObserver' in window)) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var paused = document.documentElement.dataset.goreStill === '1';
  var onScreen = new Set();
  var loaded = new Map();

  function preload(img) {
    if (loaded.has(img)) return;
    var live = new Image();
    loaded.set(img, live);
    live.onload = function () { update(img); };
    live.onerror = function () { loaded.delete(img); };
    live.src = img.dataset.live;
  }

  function update(img) {
    var live = loaded.get(img);
    var play = !paused && onScreen.has(img) && live && live.complete && live.naturalWidth > 0;
    var next = play ? img.dataset.live : img.dataset.still;
    if (img.getAttribute('src') !== next) img.setAttribute('src', next);
  }

  var near = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting && !paused) preload(entry.target);
    });
  }, { rootMargin: '800px 0px' });

  var seen = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      var img = entry.target;
      if (entry.isIntersecting && entry.intersectionRatio >= 0.25) {
        onScreen.add(img);
        if (!paused) preload(img);
      } else {
        onScreen.delete(img);
      }
      update(img);
    });
  }, { threshold: [0, 0.25] });

  images.forEach(function (img) {
    img.dataset.still = img.getAttribute('src');
    near.observe(img);
    seen.observe(img);
  });

  document.addEventListener('gore:still', function (event) {
    paused = event.detail === true;
    images.forEach(function (img) {
      if (!paused && onScreen.has(img)) preload(img);
      update(img);
    });
  });
}());
