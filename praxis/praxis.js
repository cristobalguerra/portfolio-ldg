/* Praxis · visor de pliegos. Adaptación sin dependencias del «journal spread carousel»:
   mismo cálculo de poses (pliego abierto al centro, pilas a los lados), una imagen por pliego. */
(function () {
  'use strict';
  var DATOS = window.PRAXIS || [];
  var n = DATOS.length;
  var root = document.getElementById('jsc');
  var stage = document.getElementById('jscStage');
  var scene = document.getElementById('jscScene');
  if (!n || !root || !stage || !scene) return;

  var ASPECTO = 1224 / 792; // dos páginas carta
  var OPEN = 5, SIDE = 80, FOLD = 174;
  var CERCA = 5; // pliegos a cada lado cuya imagen se carga

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function spreadWidth(sw, sh) {
    if (sw <= 0 || sh <= 0) return 0;
    var full = root.classList.contains('px-completa');
    return Math.round(Math.min(sw * (sw < 640 ? 0.9 : full ? 0.74 : 0.56), sh * 0.92 * ASPECTO, full ? 1800 : 980));
  }
  function poseFor(p, w) {
    var d = Math.abs(p), a = d < 1 ? d : 1, s = p < 0 ? -1 : 1, out = d > 1 ? d - 1 : 0;
    var x = s * (a * (w * 0.5 + w * 0.03) + out * w * 0.055);
    var z = -(a * w * 0.42 + out * w * 0.06);
    var fold = a * a;
    var left = p > 0 ? OPEN + (FOLD - OPEN) * fold : OPEN + (SIDE - OPEN) * a;
    var right = p < 0 ? -(OPEN + (FOLD - OPEN) * fold) : -(OPEN + (SIDE - OPEN) * a);
    var shade = function (deg) { return clamp((Math.abs(deg) - OPEN) / 95, 0, 0.62); };
    return { x: x, z: z, left: left, right: right, shadeLeft: shade(left), shadeRight: shade(right), opacity: clamp(7.2 - d, 0, 1), hidden: d > 7.2 };
  }
  function settle(pos, v) { return clamp(Math.round(pos + clamp(v * 0.18, -1.5, 1.5)), 0, n - 1); }
  function durationFor(steps) { return steps <= 0 ? 0 : Math.round(560 * Math.sqrt(Math.min(steps, 12))); }
  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

  var ALUMNOS = {
    '01': ['María Belén Valles González', 'Regina Carlin Mata', 'María Renée Rodríguez Iribe'],
    '02': ['Andrea Paola Hernández Tamez', 'Itzel Aydee Rivera Elizondo'],
    '04': ['Isela Itzel Wu Velazquez', 'Anna Georgina Ferrer Escobedo'],
    '05': ['Cristina Delgado Garcia', 'Ana Valeria Pérez Lagunas', 'Sofía Jiménez Velasco'],
    '07': ['Eugenia Touché Vanzzini', 'Mariana Rubio Márquez'],
    '08': ['Alejandro Escobedo De León', 'Daniela Martínez Fernández'],
    '10': ['Mario Gabriel Gutiérrez Camacho', 'Santiago García Lozano'],
    '11': ['Ana Lucía Herrera Garza', 'Ana Lucía Recio Martínez', 'Mariana Rodríguez Reyes'],
    '12': ['Ana Sofia López Molina', 'Valeria González Vallina'],
    '13': ['Victoria Berumen Ochoa', 'Pamela Martínez Garza', 'Daniela Elizondo Leal'],
    '14': ['Zulma Vizcaíno Vázquez', 'Patricia Ibarra Luebbert', 'Margarita Garza-Barrera Reyes'],
    '15': ['Eugenia Malagon Yañez', 'Katia Fernanda Farías Alvarez'],
    '16': ['Rebeca Carcur Stroh', 'Natalia Lozano Garza', 'Danna Paola Garza Guerra'],
    '17': ['Alexa Treviño Fuentes', 'Mariana Jáuregui Herrera'],
    '18': ['María Isabel Ferraris Salazar', 'Lucía María Benavides Martínez', 'Barbara Llano Escalante'],
    '19': ['María Durán Méndez', 'María José Gaona Reyes'],
    '20': ['Camila Sofia Torres Franco', 'Blanca Deneb Galaviz Gomez', 'Samantha Alejandra Gaona Treviño'],
    '21': ['Melisa Vargas Sepúlveda'],
    '24': ['Priscila Lobo Guerra']
  };
  function titulo(p) {
    return (p.proy ? 'OT26·' + p.num + ' ' + p.proy + ' — ' : '') + p.etq;
  }

  /* ---------- construcción ---------- */
  var items = [], pages = [], imgs = [];
  DATOS.forEach(function (p, i) {
    var it = document.createElement('div');
    it.className = 'jsc-item';
    it.setAttribute('data-i', i);
    it.setAttribute('role', 'group');
    it.setAttribute('aria-roledescription', 'pliego');
    it.setAttribute('aria-label', titulo(p) + ', ' + (i + 1) + ' de ' + n);
    imgs[i] = [];
    ['l', 'r'].forEach(function (lado, k) {
      var pg = document.createElement('div');
      pg.className = 'jsc-page';
      pg.setAttribute('data-side', lado);
      if ((p.sola === 'd' && lado === 'l') || (p.sola === 'i' && lado === 'r')) pg.setAttribute('data-vacia', '');
      var sh = document.createElement('div'); sh.className = 'jsc-sheet';
      var im = document.createElement('img');
      im.className = 'jsc-bg'; im.alt = ''; im.draggable = false; im.decoding = 'async';
      sh.appendChild(im);
      var g = document.createElement('div'); g.className = 'jsc-gutter';
      var s = document.createElement('div'); s.className = 'jsc-shade';
      pg.appendChild(sh); pg.appendChild(g); pg.appendChild(s);
      it.appendChild(pg);
      pages[i * 2 + k] = pg;
      imgs[i].push(im);
    });
    scene.appendChild(it);
    items[i] = it;
  });

  /* ---------- estado ---------- */
  var inicio = 0;
  var m = /^#pliego-(\d+)$/.exec(location.hash);
  if (m) inicio = clamp(parseInt(m[1], 10) - 1, 0, n - 1);
  var width = 0, pos = inicio, target = inicio, tween = null, raf = 0, drag = null;
  var reducido = false;
  var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  var onMq = function () { reducido = mq.matches; };
  onMq();
  if (mq.addEventListener) mq.addEventListener('change', onMq);

  var etq = document.getElementById('pxEtq'), al = document.getElementById('pxAl');
  var prev = document.getElementById('pxPrev'), next = document.getElementById('pxNext');

  function cargar(c) {
    for (var i = Math.max(0, c - CERCA); i <= Math.min(n - 1, c + CERCA); i++) {
      if (!imgs[i][0].getAttribute('src')) {
        var src = '/praxis/img/' + DATOS[i].img;
        imgs[i][0].src = src; imgs[i][1].src = src;
      }
    }
  }
  function rotulo() {
    var p = DATOS[target];
    etq.textContent = p.proy || p.etq;
    al.textContent = p.proy ? (ALUMNOS[p.num] || []).join(' · ') : '';
    prev.disabled = target <= 0;
    next.disabled = target >= n - 1;
    items.forEach(function (el, i) { el.setAttribute('aria-hidden', i === target ? 'false' : 'true'); });
    cargar(target);
  }

  function paint() {
    if (!width) return;
    for (var i = 0; i < n; i++) {
      var el = items[i], q = poseFor(i - pos, width);
      if (q.hidden) { el.style.visibility = 'hidden'; continue; }
      el.style.visibility = 'visible';
      el.style.opacity = String(q.opacity);
      el.style.transform = 'translate3d(' + q.x.toFixed(2) + 'px,0,' + q.z.toFixed(2) + 'px)';
      var l = pages[i * 2], r = pages[i * 2 + 1];
      l.style.transform = 'rotateY(' + q.left.toFixed(2) + 'deg)';
      l.style.setProperty('--jsc-s', q.shadeLeft.toFixed(3));
      r.style.transform = 'rotateY(' + q.right.toFixed(2) + 'deg)';
      r.style.setProperty('--jsc-s', q.shadeRight.toFixed(3));
    }
  }
  function frame(t) {
    raf = 0;
    if (tween) {
      var k = tween.dur > 0 ? clamp((t - tween.t0) / tween.dur, 0, 1) : 1;
      pos = tween.from + (tween.to - tween.from) * tween.ease(k);
      if (k >= 1) tween = null;
    }
    paint();
    if (tween) raf = requestAnimationFrame(frame);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  function go(to, ease) {
    var sig = clamp(Math.round(to), 0, n - 1);
    if (sig !== target) {
      target = sig;
      rotulo();
      try { history.replaceState(null, '', '#pliego-' + (target + 1)); } catch (e) {}
    }
    cargar(Math.round(pos));
    var dur = reducido ? 0 : durationFor(Math.abs(sig - pos));
    tween = { from: pos, to: sig, t0: performance.now(), dur: dur, ease: ease || easeInOut };
    kick();
  }

  /* ---------- medida ---------- */
  function medir() {
    var r = stage.getBoundingClientRect();
    width = spreadWidth(r.width, r.height);
    root.style.setProperty('--jsc-w', width + 'px');
    root.style.setProperty('--jsc-h', Math.round(width / ASPECTO) + 'px');
    paint();
  }
  if (window.ResizeObserver) new ResizeObserver(medir).observe(stage);
  else addEventListener('resize', medir);
  medir();
  rotulo();

  /* ---------- gestos ---------- */
  stage.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    tween = null;
    drag = { id: e.pointerId, x: e.clientX, from: pos, lastX: e.clientX, lastT: e.timeStamp, v: 0, moved: false };
  });
  stage.addEventListener('pointermove', function (e) {
    var d = drag;
    if (!d || d.id !== e.pointerId || !width) return;
    var dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 6) {
      d.moved = true;
      stage.setAttribute('data-drag', '');
      try { stage.setPointerCapture(e.pointerId); } catch (err) {}
    }
    if (!d.moved) return;
    var dt = Math.max(1, e.timeStamp - d.lastT);
    d.v = d.v * 0.6 + (-(e.clientX - d.lastX) / (width * 0.42) / (dt / 1000)) * 0.4;
    d.lastX = e.clientX; d.lastT = e.timeStamp;
    pos = clamp(d.from - dx / (width * 0.42), -0.3, n - 0.7);
    cargar(Math.round(pos));
    kick();
  });
  function soltar(e) {
    var d = drag;
    if (!d || d.id !== e.pointerId) return;
    drag = null;
    stage.removeAttribute('data-drag');
    if (d.moved) { go(settle(pos, d.v), easeOut); return; }
    if (e.type === 'pointercancel') { go(target); return; }
    var hit = e.target.closest ? e.target.closest('[data-i]') : null;
    if (!hit) { go(target); return; }
    var i = Number(hit.getAttribute('data-i'));
    if (i === target) ampliar(); else go(i);
  }
  stage.addEventListener('pointerup', soltar);
  stage.addEventListener('pointercancel', soltar);

  root.addEventListener('keydown', function (e) {
    if (e.target !== root) return;
    var mapa = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 };
    if (e.key in mapa) go(target + mapa[e.key]);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(n - 1);
    else if (e.key === 'Enter') ampliar();
    else return;
    e.preventDefault();
  });

  var rueda = { acc: 0, at: 0 };
  stage.addEventListener('wheel', function (e) {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; // la rueda vertical desplaza la página
    rueda.acc += e.deltaX;
    if (Math.abs(rueda.acc) < 40 || e.timeStamp - rueda.at < 320) return;
    rueda.at = e.timeStamp;
    go(target + (rueda.acc > 0 ? 1 : -1));
    rueda.acc = 0;
  }, { passive: true });

  prev.addEventListener('click', function () { go(target - 1); });
  next.addEventListener('click', function () { go(target + 1); });

  /* ---------- pantalla completa ---------- */
  var zoom = document.getElementById('pxZoom');
  var pide = root.requestFullscreen || root.webkitRequestFullscreen;
  var sale = document.exitFullscreen || document.webkitExitFullscreen;
  function enNativa() { return (document.fullscreenElement || document.webkitFullscreenElement) === root; }
  function completa() { return root.classList.contains('px-completa'); }
  function poner(si) {
    root.classList.toggle('px-completa', si);
    document.documentElement.style.overflow = si ? 'hidden' : '';
    zoom.textContent = si ? 'Salir' : 'Ampliar';
    zoom.setAttribute('aria-pressed', si ? 'true' : 'false');
    medir();
  }
  function ampliar() {
    if (completa()) return;
    poner(true);
    root.focus({ preventScroll: true });
    // Donde el navegador lo permite se usa la pantalla completa real; si no (iPhone), el visor cubre la ventana.
    if (pide) { try { var p = pide.call(root); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
  }
  function salir() {
    if (!completa()) return;
    if (enNativa() && sale) { try { sale.call(document); } catch (e) {} }
    poner(false);
  }
  function cambio() { if (!enNativa() && completa()) poner(false); }
  document.addEventListener('fullscreenchange', cambio);
  document.addEventListener('webkitfullscreenchange', cambio);
  zoom.addEventListener('click', function () { if (completa()) salir(); else ampliar(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && completa()) salir(); });

  /* ---------- índice de proyectos ---------- */
  var lista = document.getElementById('pxIndice'), visto = {};
  DATOS.forEach(function (p, i) {
    if (!p.proy || visto[p.num]) return;
    visto[p.num] = 1;
    var li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button';
    var a = document.createElement('span'); a.className = 'n'; a.textContent = 'OT26·' + p.num;
    var t = document.createElement('span'); t.className = 't'; t.textContent = p.proy;
    b.appendChild(a); b.appendChild(t);
    b.addEventListener('click', function () {
      go(i);
      document.getElementById('visor').scrollIntoView({ behavior: reducido ? 'auto' : 'smooth', block: 'start' });
      root.focus({ preventScroll: true });
    });
    li.appendChild(b); lista.appendChild(li);
  });
})();
