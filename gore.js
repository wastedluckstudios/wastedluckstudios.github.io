/* Gorequiem: the trailer, the hall of heroes (seventeen classes, one stage) and the descent (twelve dungeons and the Limitless, one screen).
   Everything they show stands in index.html. Without this file all of it is simply listed. */
(function () {
  'use strict';

  var root = document.documentElement;
  var calm = matchMedia('(prefers-reduced-motion: reduce)');
  var all = function (el, q) { return Array.prototype.slice.call(el.querySelectorAll(q)); };
  root.classList.add('gore-js');

  // A film plays only while it is on screen, and never with reduced motion.
  function onScreen(film, ratio) {
    var state = { seen: false, held: false };
    state.play = function () { if (state.seen && !calm.matches && !state.held) film.play().catch(function () {}); };
    if (!('IntersectionObserver' in window)) { state.seen = true; return state; }
    new IntersectionObserver(function (es) {
      state.seen = es[es.length - 1].isIntersecting;
      if (state.seen) state.play(); else film.pause();
    }, { threshold: ratio }).observe(film);
    return state;
  }

  /* ---- the trailer ---- */

  var trailer = document.querySelector('.gore-trailer');
  if (trailer) (function () {
    var film = trailer.querySelector('video'), play = trailer.querySelector('.gore-play');
    play.hidden = false;
    film.controls = false;
    play.addEventListener('click', function () {
      play.hidden = true;
      film.controls = true;
      film.play().catch(function () {});
      film.focus();
    });
  })();

  /* ---- the hall of heroes ---- */

  var hall = document.querySelector('.gore-hall');
  if (hall) (function () {
    var tabs = all(hall, '.gore-roster button');
    var sheets = all(hall, '.gore-class');
    var turn = hall.querySelector('.gore-turn');
    var film = turn.querySelector('video');
    var hint = turn.querySelector('.gore-hint');
    var view = onScreen(film, 0.3);
    var chosen = {};      // class -> the spec somebody looked at last
    var touched = false;  // after the first touch the tour stops for good
    var now = 0;

    function showSpec(sheet, spec) {
      all(sheet, '.gore-spec').forEach(function (s) {
        var on = s === spec;
        s.classList.toggle('on', on);
        s.querySelector('button').setAttribute('aria-expanded', String(on));
      });
      chosen[sheet.id] = spec;
      var id = spec.getAttribute('data-spec');
      if (film.getAttribute('data-spec') === id) return;
      film.setAttribute('data-spec', id);
      film.setAttribute('aria-label', spec.getAttribute('data-alt'));
      // The number is raised when the films are made anew, so nobody is shown an old one under the same name.
      film.poster = 'img/gore/hero/' + id + '.webp?v=2';
      film.src = 'img/gore/hero/' + id + '.mp4?v=2';
      view.play();
    }

    function showClass(n, focus) {
      now = (n + tabs.length) % tabs.length;
      tabs.forEach(function (t, i) {
        t.setAttribute('aria-selected', String(i === now));
        t.tabIndex = i === now ? 0 : -1;
      });
      sheets.forEach(function (s, i) { s.classList.toggle('on', i === now); });
      showSpec(sheets[now], chosen[sheets[now].id] || sheets[now].querySelector('.gore-spec'));
      if (focus) tabs[now].focus();
    }

    tabs.forEach(function (tab, i) {
      tab.title = tab.textContent.trim();
      tab.addEventListener('click', function () { showClass(i); });
      tab.addEventListener('keydown', function (e) {
        var to = e.key === 'ArrowRight' ? now + 1 : e.key === 'ArrowLeft' ? now - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
        if (to === null) return;
        e.preventDefault();
        showClass(to, true);
      });
    });
    sheets.forEach(function (sheet) {
      all(sheet, '.gore-spec').forEach(function (spec) {
        spec.querySelector('button').addEventListener('click', function () { showSpec(sheet, spec); });
      });
    });

    // Drag across the hero to turn him: the film is one full turn, so a place in it is an angle.
    var grip = null;
    hint.hidden = false;
    film.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      if (film.readyState < 1) { film.preload = 'auto'; film.load(); }
      grip = { x: e.clientX, at: film.currentTime || 0 };
      view.held = true;
      film.pause();
      film.setPointerCapture(e.pointerId);
      turn.classList.add('held');
      hint.hidden = true;
    });
    film.addEventListener('pointermove', function (e) {
      if (!grip || !film.duration) return;
      var long = film.duration - 0.05;
      var to = (grip.at - ((e.clientX - grip.x) / film.clientWidth) * long) % long;
      film.currentTime = to < 0 ? to + long : to;
    });
    ['pointerup', 'pointercancel'].forEach(function (end) {
      film.addEventListener(end, function () {
        if (!grip) return;
        grip = null;
        view.held = false;
        turn.classList.remove('held');
        view.play();
      });
    });

    // Until somebody touches the hall, it walks through the classes by itself, one turn each.
    ['pointerdown', 'pointermove', 'keydown', 'focusin'].forEach(function (name) {
      hall.addEventListener(name, function () { touched = true; });
    });
    setInterval(function () {
      if (touched || calm.matches || document.hidden || !view.seen || film.paused) return;
      showClass(now + 1);
    }, 6000);

    showClass(0);
  })();

  /* ---- the descent ---- */

  var descent = document.querySelector('.gore-descent');
  if (descent) (function () {
    var tabs = all(descent, '.gore-tiers button');
    var tiers = all(descent, '.gore-tier');
    var frame = descent.querySelector('.gore-frame');
    var film = frame.querySelector('video');
    var still = frame.querySelector('img');
    var strip = descent.querySelector('.gore-shots');
    var screen = descent.querySelector('.gore-view');
    var label = document.createElement('p');
    var view = onScreen(film, 0.25);
    // With reduced motion nothing starts by itself, so the film gets its own buttons.
    if (calm.matches) film.controls = true;
    var last = {};  // tier -> the place somebody looked at last
    var now = 0;
    label.className = 'gore-label';
    strip.after(label);

    function showShot(button, shot) {
      all(strip, 'button').forEach(function (b) { b.setAttribute('aria-pressed', String(b === button)); });
      var isFilm = shot.getAttribute('data-kind') === 'film';
      film.hidden = !isFilm;
      still.hidden = isFilm;
      if (isFilm) {
        film.setAttribute('aria-label', shot.getAttribute('data-alt'));
        film.poster = shot.getAttribute('data-poster');
        film.src = shot.getAttribute('data-src');
        view.play();
      } else {
        film.pause();
        still.alt = shot.getAttribute('data-alt');
        still.src = shot.getAttribute('data-src');
      }
      label.textContent = shot.getAttribute('data-label') + (isFilm ? '' : ', a single picture');
    }

    function showPlace(place) {
      var tier = place.parentNode;
      all(tier, '.gore-place').forEach(function (p) {
        var b = p.querySelector('button');
        p.classList.toggle('on', p === place);
        if (b) b.setAttribute('aria-expanded', String(p === place));
      });
      last[tier.getAttribute('data-tier')] = place;
      strip.textContent = '';
      var first = null;
      all(place, '.gore-media li').forEach(function (shot) {
        var b = document.createElement('button'), img = document.createElement('img');
        b.type = 'button';
        b.setAttribute('data-kind', shot.getAttribute('data-kind'));
        b.setAttribute('aria-pressed', 'false');
        b.setAttribute('aria-label', (shot.getAttribute('data-kind') === 'film' ? 'Film: ' : 'Picture: ') + shot.getAttribute('data-label'));
        img.src = shot.getAttribute('data-thumb');
        img.alt = '';
        img.width = 320;
        img.height = 180;
        b.appendChild(img);
        b.addEventListener('click', function () { showShot(b, shot); });
        strip.appendChild(b);
        if (!first) first = [b, shot];
      });
      if (first) showShot(first[0], first[1]);
      else { film.pause(); film.hidden = still.hidden = true; label.textContent = ''; }
    }

    function showTier(n, focus) {
      now = (n + tabs.length) % tabs.length;
      tabs.forEach(function (t, i) {
        t.setAttribute('aria-selected', String(i === now));
        t.tabIndex = i === now ? 0 : -1;
      });
      tiers.forEach(function (t, i) { t.classList.toggle('on', i === now); });
      // The Limitless has a layout of its own: the picture goes wide, and its name stands on it.
      screen.classList.toggle('wild', !!tiers[now].querySelector('.gore-wild'));
      showPlace(last[now] || tiers[now].querySelector('.gore-place'));
      if (focus) tabs[now].focus();
    }

    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { showTier(i); });
      tab.addEventListener('keydown', function (e) {
        var to = e.key === 'ArrowRight' ? now + 1 : e.key === 'ArrowLeft' ? now - 1 : null;
        if (to === null) return;
        e.preventDefault();
        showTier(to, true);
      });
    });
    all(descent, '.gore-place').forEach(function (place) {
      var b = place.querySelector('button');
      if (b) b.addEventListener('click', function () { showPlace(place); });
    });

    showTier(0);
  })();
})();
