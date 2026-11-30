/* Carpeta de plástico esmerilado — port a vainilla de «Frosted Folder Lookbook» (componente React).
   Vive sobre la portada: cerrada ocupa el hueco que marca el ancla (data-ancla) junto al titular;
   al abrirla crece al centro, se suelta el clip, la tapa gira sobre el lomo y las láminas salen a la mesa.
   Uso: Carpeta(escenario, { ancla, titulo, subtitulo, linea, pie, marca, laminas:[{img,titulo,detalle,codigo,href}] }) */
(function () {
  'use strict';
  var ASPECT = 0.75, SPINE = 0.07, HINT_H = 26, PRINT_RATIO = 1.36;
  var clamp01 = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  var PAPER = [
    { dx: 0.05, dy: -0.04, w: 0.9, h: 0.955, r: -1.6 },
    { dx: 0.062, dy: 0.004, w: 0.94, h: 0.93, r: 1.1 },
    { dx: 0.055, dy: 0.036, w: 0.86, h: 0.96, r: -0.5 }
  ];
  var STACK = [{ dx: -0.02, r: -2.2 }, { dx: 0.025, r: 1.4 }, { dx: -0.01, r: -0.8 }, { dx: 0.015, r: 0.6 }];
  var SPREAD_R = [-3, 1.6, -1.4, 2.8];

  function layoutFor(W, H, n, top) {
    var compact = W < 700;
    var g = compact ? 16 : W < 1100 ? 40 : 56;
    var vp = compact ? 18 : 28;
    /* la mesa empieza debajo de la barra de navegación (top) y termina sobre el botón */
    var cy = top + (H - top - vp - HINT_H) / 2;
    var areaH = (H - top - vp - HINT_H) - vp * 2;
    var fh = Math.max(120, Math.round(compact ? Math.min(areaH / 1.14, (W - g * 2) / 1.1 / ASPECT) : Math.min(areaH / 1.3, H * 0.66, (W / 2 - g) / 1.23 / ASPECT)));
    var fw = Math.round(fh * ASPECT);
    var closed = { x: W / 2 - fw / 2, y: cy - fh / 2 };
    var cols = compact ? 2 : Math.max(1, n);
    var rows = Math.ceil(Math.max(1, n) / cols);
    var gap = Math.max(12, Math.round(fw * 0.06));
    var turn = Math.sin(((compact ? 1.5 : 3) * Math.PI) / 180) * (PRINT_RATIO / 2);
    var pw = Math.floor(Math.min((W - g * 2 - gap * (cols - 1)) / (cols + turn * 2), fw * 0.66, compact ? (fh * 1.1 - gap * (rows - 1)) / rows / PRINT_RATIO : fw));
    var ph = Math.round(pw * PRINT_RATIO);
    var cards = [];
    for (var i = 0; i < n; i++) {
      var c = i % cols, r = Math.floor(i / cols), inRow = Math.min(cols, n - r * cols);
      cards.push({ x: W / 2 + (c - (inRow - 1) / 2) * (pw + gap), y: cy + (r - (rows - 1) / 2) * (ph + gap), r: compact ? SPREAD_R[i % 4] * 0.5 : SPREAD_R[i % 4] });
    }
    var bcW = fw * (compact ? 0.24 : 0.27);
    var jaw = { x: closed.x + fw - (bcW * 8) / 120, y: closed.y + fh * 0.415 };
    var hintTop = H - vp - HINT_H;
    var rest = compact
      ? { x: W / 2 + fw * 0.3, y: closed.y + fh + (hintTop - closed.y - fh) * 0.52, r: -16 }
      : { x: jaw.x + fw * 0.43 + bcW * 0.92, y: closed.y + fh * 0.97, r: 18 };
    var via = compact ? { x: jaw.x + bcW * 0.55, y: jaw.y + (rest.y - jaw.y) * 0.35 } : { x: jaw.x + (rest.x - jaw.x) * 0.85, y: jaw.y };
    return { W: W, H: H, compact: compact, g: g, vp: vp, cy: cy, fw: fw, fh: fh, closed: closed, pw: pw, ph: ph, gap: gap, cards: cards, n: n, bcW: bcW, jaw: jaw, rest: rest, via: via };
  }

  function restState(n, open) {
    var v = open ? 1 : 0, p = [], q = [];
    for (var i = 0; i < n; i++) { p.push(v); q.push(0); }
    return { cover: v, vc: 0, clip: v, vk: 0, prints: p, vp: q, zoom: v, vz: 0 };
  }

  /* Avanza los resortes. El orden sale de condiciones, no de un reloj:
     abrir: crece, sale el clip, gira la tapa y aterriza, salen las láminas desde arriba de la pila;
     cerrar: vuelven las láminas, la tapa cierra, regresa el clip y la carpeta vuelve a su hueco. */
  function step(S, open, ms) {
    var n = S.prints.length, left = Math.min(ms, 100) / 1000, i;
    while (left > 1e-6) {
      var dt = Math.min(left, 0.008);
      left -= dt;
      var zTo = open || S.cover > 0.02 || S.clip > 0.3 ? 1 : 0;
      S.vz += ((zTo - S.zoom) * 60 - S.vz * 14) * dt;
      S.zoom += S.vz * dt;
      var clipTo = (open && S.zoom > 0.55) || S.cover > 0.02 ? 1 : 0;
      S.vk += ((clipTo - S.clip) * 110 - S.vk * 19) * dt;
      S.clip += S.vk * dt;
      var home = true;
      for (i = 0; i < n; i++) if (S.prints[i] > 0.06) home = false;
      var coverTo = open ? (S.clip > 0.4 || S.cover > 0.001 ? 1.07 : -0.07) : home ? -0.07 : 1.07;
      S.vc += ((coverTo - S.cover) * 22 - S.vc * 5.4) * dt;
      S.cover += S.vc * dt;
      if (S.cover > 1) { S.cover = 1; S.vc = S.vc > 0.3 ? -S.vc * 0.3 : 0; }
      else if (S.cover < 0) { S.cover = 0; S.vc = S.vc < -0.3 ? -S.vc * 0.24 : 0; }
      for (i = 0; i < n; i++) {
        var p = S.prints[i];
        var to = open
          ? ((S.cover > 0.56 && (i === n - 1 || S.prints[i + 1] > 0.2)) || p > 0.02 ? 1 : 0)
          : (i === 0 || S.prints[i - 1] < 0.8 || p < 0.98 ? 0 : 1);
        S.vp[i] += ((to - p) * 90 - S.vp[i] * 15.5) * dt;
        S.prints[i] = p + S.vp[i] * dt;
      }
    }
    var goal = open ? 1 : 0;
    var still = Math.abs(S.clip - goal) < 0.002 && Math.abs(S.vk) < 0.02 && S.cover === goal && S.vc === 0 && Math.abs(S.zoom - goal) < 0.002 && Math.abs(S.vz) < 0.02;
    for (i = 0; i < n; i++) if (Math.abs(S.prints[i] - goal) > 0.002 || Math.abs(S.vp[i]) > 0.02) still = false;
    if (still) { S.clip = goal; S.vk = 0; S.zoom = goal; S.vz = 0; for (i = 0; i < n; i++) { S.prints[i] = goal; S.vp[i] = 0; } }
    return still;
  }

  function pose(L, S, lift) {
    var angle = clamp01(S.cover) * 180, cos = Math.cos((angle * Math.PI) / 180);
    var leftEdge = L.compact ? 0 : Math.min(0, SPINE * L.fw + (1 - SPINE) * L.fw * cos);
    var bx = L.W / 2 - (leftEdge + L.fw) / 2, by = L.closed.y, prints = [];
    for (var i = 0; i < L.n; i++) {
      var k = STACK[i % 4], p = S.prints[i], pc = clamp01(p);
      var hx = bx + L.fw * (0.535 + k.dx);
      var hy = by + L.fh * (0.04 + i * 0.012) + L.ph / 2 - lift * (1 - clamp01(S.cover * 6)) * (0.06 + 0.012 * i) * L.fh;
      var c = L.cards[i];
      var swing = Math.max(-5, Math.min(5, S.vp[i] * 1.5)) * (c.x < hx ? 1 : -1);
      prints.push({ x: hx + (c.x - hx) * p, y: hy + (c.y - hy) * p, r: k.r + (c.r - k.r) * p + swing * Math.sin(pc * Math.PI), p: p });
    }
    var u = Math.max(0, Math.min(1.02, S.clip));
    var jx = (1 - u) * (1 - u) * L.jaw.x + 2 * (1 - u) * u * L.via.x + u * u * L.rest.x;
    var jy = (1 - u) * (1 - u) * L.jaw.y + 2 * (1 - u) * u * L.via.y + u * u * L.rest.y;
    return { bx: bx, by: by, angle: angle, front: angle < 90, flash: Math.sin((angle * Math.PI) / 180) * 0.2, clip: { x: jx, y: jy, r: L.rest.r * u }, prints: prints };
  }

  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var cuenta = 0;

  window.Carpeta = function (root, o) {
    var list = (o.laminas || []).slice(0, 4), n = list.length, uid = 'cp' + (++cuenta);
    var abrir = o.abrir || 'Abrir carpeta', cerrar = o.cerrar || 'Cerrar carpeta';
    var m = { L: null, S: restState(n, false), open: false, raf: 0, last: 0, reduced: false, mx: 0, my: 0, tx: 0, ty: 0, vx: 0, vy: 0, hover: 0, lift: 0, vl: 0, a: null };

    root.classList.add('ffl-root');
    root.innerHTML =
      '<div class="ffl-velo" aria-hidden="true"></div>' +
      '<div class="ffl-rig"><div class="ffl-shell" role="button" tabindex="0" aria-expanded="false" aria-label="' + esc(abrir) + '">' +
        '<div class="ffl-back" aria-hidden="true"></div><div class="ffl-tab" aria-hidden="true"></div>' +
        PAPER.map(function (k, i) {
          return '<div class="ffl-paper' + (i === PAPER.length - 1 ? ' ffl-ruled' : '') + '" aria-hidden="true" style="left:' + ((0.5 + k.dx - k.w / 2) * 100).toFixed(2) + '%;top:' + ((0.5 + k.dy - k.h / 2) * 100).toFixed(2) + '%;width:' + (k.w * 100).toFixed(2) + '%;height:' + (k.h * 100).toFixed(2) + '%;transform:rotate(' + k.r + 'deg)"></div>';
        }).join('') +
        list.map(function (s) {
          return '<a class="ffl-sheet" href="' + esc(s.href || '#') + '" tabindex="-1" aria-hidden="true" aria-label="' + esc(s.titulo + (s.detalle ? ', ' + s.detalle : '')) + '"><span class="ffl-in">' +
            '<span class="ffl-photo"><img src="' + esc(s.img) + '" alt="" decoding="async" draggable="false"></span>' +
            '<span class="ffl-cap"><span class="ffl-name">' + esc(s.titulo) + '</span><span class="ffl-code">' + esc(s.codigo || '') + '</span>' + (s.detalle ? '<span class="ffl-det">' + esc(s.detalle) + '</span>' : '') + '</span></span></a>';
        }).join('') +
        '<div class="ffl-cover" style="left:' + SPINE * 100 + '%;transform-origin:0 50%"><div class="ffl-sheen" aria-hidden="true"></div><div class="ffl-face">' +
          '<div class="ffl-head"><p class="ffl-title">' + esc(o.titulo || '') + '</p>' + (o.subtitulo ? '<p>' + esc(o.subtitulo) + '</p>' : '') + (o.linea ? '<p>' + esc(o.linea) + '</p>' : '') + '</div>' +
          '<div class="ffl-foot">' + (o.pie ? '<p>' + esc(o.pie) + '</p>' : '<span></span>') +
            (o.marca ? '<svg class="ffl-mark" viewBox="0 0 300 84" aria-hidden="true"><defs>' +
              '<linearGradient id="' + uid + 'c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".42" stop-color="#b9b9b2"/><stop offset=".56" stop-color="#fffef0"/><stop offset="1" stop-color="#8f8f86"/></linearGradient>' +
              '<filter id="' + uid + 'f" x="-8%" y="-30%" width="116%" height="160%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.016 0.03" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="24" xChannelSelector="R" yChannelSelector="G" result="d"/><feGaussianBlur in="d" stdDeviation="1.5" result="b"/><feColorMatrix in="b" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 16 -6" result="goo"/><feGaussianBlur in="goo" stdDeviation="1.6" result="h"/><feSpecularLighting in="h" surfaceScale="4" specularConstant="1.25" specularExponent="18" lighting-color="#ffffff" result="s"><feDistantLight class="ffl-luz" azimuth="235" elevation="44"/></feSpecularLighting><feComposite in="s" in2="goo" operator="in" result="sp"/><feComposite in="goo" in2="sp" operator="arithmetic" k1="0" k2="0.78" k3="0.7" k4="0"/></filter></defs>' +
              '<text x="150" y="60" text-anchor="middle" textLength="270" lengthAdjust="spacingAndGlyphs" font-family="\'Arial Black\',\'Helvetica Neue\',Impact,system-ui,sans-serif" font-weight="900" font-style="italic" font-size="60" fill="none" stroke="url(#' + uid + 'c)" stroke-width="4.6" stroke-linejoin="round" filter="url(#' + uid + 'f)">' + esc(o.marca) + '</text></svg>' : '') +
          '</div>' +
          '<svg class="ffl-pclip" viewBox="0 0 24 94" aria-hidden="true"><defs><linearGradient class="ffl-grad" id="' + uid + 'p" x1="0" y1="0" x2="1" y2="0" gradientTransform="rotate(18 .5 .5)"><stop offset="0" stop-color="#9a9a94"/><stop offset=".3" stop-color="#fbfbf6"/><stop offset=".5" stop-color="#85857f"/><stop offset=".72" stop-color="#f3f3ee"/><stop offset="1" stop-color="#75756f"/></linearGradient></defs><path d="M9 26V72a4.5 4.5 0 0 0 9 0V12a8 8 0 0 0-16 0V80a10 10 0 0 0 20 0V30" fill="none" stroke="url(#' + uid + 'p)" stroke-width="2.1" stroke-linecap="round"/></svg>' +
        '</div></div>' +
        '<div class="ffl-spine" style="width:' + SPINE * 100 + '%" aria-hidden="true"></div>' +
        '<svg class="ffl-bclip" viewBox="0 0 120 64" aria-hidden="true"><defs>' +
          '<linearGradient id="' + uid + 'w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6f6f2"/><stop offset=".5" stop-color="#93938d"/><stop offset="1" stop-color="#e6e6e0"/></linearGradient>' +
          '<linearGradient id="' + uid + 'b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2f2f2f"/><stop offset=".35" stop-color="#0c0c0c"/><stop offset="1" stop-color="#1e1e1e"/></linearGradient>' +
          '<linearGradient id="' + uid + 'g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff" stop-opacity="0"/><stop offset=".5" stop-color="#ffffff" stop-opacity=".5"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient>' +
          '<clipPath id="' + uid + 'k"><path d="M76 5h30a5 5 0 0 1 5 5v44a5 5 0 0 1-5 5H76z"/></clipPath></defs>' +
          '<path d="M80 15C60 19 46 27 31 23.5a9 9 0 1 0 0 17C46 37 60 45 80 49" fill="none" stroke="url(#' + uid + 'w)" stroke-width="2.6" stroke-linecap="round"/>' +
          '<path d="M76 5h30a5 5 0 0 1 5 5v44a5 5 0 0 1-5 5H76z" fill="url(#' + uid + 'b)"/>' +
          '<g clip-path="url(#' + uid + 'k)"><rect class="ffl-gloss" x="86" y="5" width="9" height="54" fill="url(#' + uid + 'g)"/></g><path d="M76 5v54" stroke="#3d3d3d" stroke-width="1.4"/></svg>' +
      '</div></div>' +
      '<button type="button" class="ffl-hint" aria-expanded="false"><i aria-hidden="true"></i><span>' + esc(abrir) + '</span></button>';

    var q = function (s) { return root.querySelector(s); };
    var rig = q('.ffl-rig'), shell = q('.ffl-shell'), cover = q('.ffl-cover'), face = q('.ffl-face'), bclip = q('.ffl-bclip'), pclip = q('.ffl-pclip'),
      velo = q('.ffl-velo'), hint = q('.ffl-hint'), sheets = [].slice.call(root.querySelectorAll('.ffl-sheet')),
      grad = q('.ffl-grad'), luz = q('.ffl-luz'), gloss = q('.ffl-gloss');

    function medir() {
      var r = root.getBoundingClientRect();
      if (r.width < 10 || r.height < 10) return;
      var L = layoutFor(r.width, r.height, n, o.arriba || 0);
      m.L = L;
      var a = o.ancla && o.ancla.getBoundingClientRect();
      /* cerrada, la carpeta entera se encoge y se muda al hueco del ancla */
      m.a = a && a.height > 4 ? { s: a.height / L.fh, x: a.left - r.left + (a.width - L.fw * (a.height / L.fh)) / 2, y: a.top - r.top } : { s: 1, x: L.closed.x, y: L.closed.y };
      shell.style.width = L.fw + 'px'; shell.style.height = L.fh + 'px';
      sheets.forEach(function (el) { el.style.width = L.pw + 'px'; el.style.height = L.ph + 'px'; });
      var pcH = L.fh * 0.17;
      pclip.setAttribute('width', pcH * (24 / 94)); pclip.setAttribute('height', pcH); pclip.style.top = (-pcH * 0.13) + 'px';
      bclip.setAttribute('width', L.bcW); bclip.setAttribute('height', L.bcW * (64 / 120));
      bclip.style.marginLeft = (L.fw - L.bcW * (104 / 120)) + 'px'; bclip.style.marginTop = (L.fh * 0.415 - L.bcW * (32 / 120)) + 'px'; bclip.style.transformOrigin = '80% 50%';
      root.style.setProperty('--ffl-t', Math.max(11, Math.min(19, L.fw * 0.031)).toFixed(2) + 'px');
      root.style.setProperty('--ffl-s', Math.max(7, Math.min(10.5, L.fw * 0.0165)).toFixed(2) + 'px');
      root.style.setProperty('--ffl-c', Math.max(9.5, Math.min(13, L.pw * 0.056)).toFixed(2) + 'px');
      root.style.setProperty('--ffl-m', Math.max(6, Math.round(L.pw * 0.05)) + 'px');
      hint.style.bottom = L.vp + 'px'; hint.style.height = HINT_H + 'px';
      rig.style.visibility = 'visible';
      paint();
    }

    function paint() {
      var L = m.L; if (!L) return;
      var P = pose(L, m.S, m.lift), z = Math.max(0, Math.min(1.04, m.S.zoom)), a = m.a;
      var sc = a.s + (1 - a.s) * z;
      /* del hueco del ancla (z = 0) a su sitio en el escenario (z = 1) */
      rig.style.transform = 'translate3d(' + ((a.x - L.closed.x * a.s) * (1 - z)).toFixed(2) + 'px,' + ((a.y - L.closed.y * a.s) * (1 - z)).toFixed(2) + 'px,0) scale(' + sc.toFixed(4) + ')';
      velo.style.opacity = (clamp01(z) * 0.86).toFixed(3);
      var amp = 10 - 7.5 * (P.angle / 180);
      shell.style.transformOrigin = (L.W / 2 - P.bx).toFixed(1) + 'px ' + (L.cy - P.by).toFixed(1) + 'px';
      shell.style.transform = 'translate3d(' + P.bx.toFixed(2) + 'px,' + P.by.toFixed(2) + 'px,0) rotateX(' + (-m.ty * amp).toFixed(3) + 'deg) rotateY(' + (m.tx * amp).toFixed(3) + 'deg)';
      shell.style.setProperty('--ffl-lx', (50 + m.tx * 40).toFixed(1) + '%');
      shell.style.setProperty('--ffl-ly', (38 + m.ty * 34).toFixed(1) + '%');
      shell.style.setProperty('--ffl-fl', P.flash.toFixed(3));
      cover.style.transform = 'rotateY(' + (-P.angle).toFixed(2) + 'deg)';
      face.style.opacity = P.front ? '1' : '0';
      for (var i = 0; i < P.prints.length; i++) {
        var el = sheets[i], p = P.prints[i];
        var deep = (1 - clamp01(p.p)) * L.fw * 0.007 * (1 + i * 0.2);
        el.style.transform = 'translate3d(' + (p.x - L.pw / 2 - P.bx - m.tx * deep).toFixed(2) + 'px,' + (p.y - L.ph / 2 - P.by - m.ty * deep).toFixed(2) + 'px,0) rotate(' + p.r.toFixed(3) + 'deg)';
        el.style.zIndex = P.front ? '2' : '6';
      }
      bclip.style.transform = 'translate3d(' + (P.clip.x - L.jaw.x - (P.bx - L.closed.x)).toFixed(2) + 'px,' + (P.clip.y - L.jaw.y).toFixed(2) + 'px,0) rotate(' + P.clip.r.toFixed(2) + 'deg)';
      if (grad) grad.setAttribute('gradientTransform', 'rotate(' + (18 + m.tx * 50 + m.ty * 24).toFixed(1) + ' .5 .5)');
      if (luz) luz.setAttribute('azimuth', (235 + m.tx * 70).toFixed(1));
      if (gloss) gloss.setAttribute('x', (86 + m.tx * 9).toFixed(1));
    }

    function kick() {
      if (m.raf) return;
      m.last = 0;
      var tick = function () {
        var now = performance.now(), dt = m.last ? Math.min(100, now - m.last) : 16, still = true;
        m.last = now;
        if (m.reduced) {
          m.S = restState(n, m.open);
          m.tx = m.ty = m.vx = m.vy = m.lift = m.vl = 0;
        } else {
          still = step(m.S, m.open, dt);
          var left = dt / 1000;
          while (left > 1e-6) {
            var h = Math.min(left, 0.008);
            left -= h;
            m.vx += ((m.mx - m.tx) * 70 - m.vx * 11.5) * h; m.tx += m.vx * h;
            m.vy += ((m.my - m.ty) * 70 - m.vy * 11.5) * h; m.ty += m.vy * h;
            m.vl += ((m.hover - m.lift) * 150 - m.vl * 14) * h; m.lift += m.vl * h;
          }
          if (Math.abs(m.mx - m.tx) > 0.002 || Math.abs(m.my - m.ty) > 0.002 || Math.abs(m.vx) > 0.01 || Math.abs(m.vy) > 0.01) still = false;
          if (Math.abs(m.hover - m.lift) > 0.003 || Math.abs(m.vl) > 0.01) still = false;
        }
        paint();
        m.raf = still ? 0 : requestAnimationFrame(tick);
      };
      m.raf = requestAnimationFrame(tick);
    }

    function toggle(to) {
      if (to === undefined) to = !m.open;
      if (to === m.open) return;
      m.open = to;
      if (to) { m.hover = 0; medir(); }
      root.classList.toggle('ffl-open', to);
      shell.setAttribute('aria-expanded', to); shell.setAttribute('aria-label', to ? cerrar : abrir);
      hint.setAttribute('aria-expanded', to); hint.lastChild.textContent = to ? cerrar : abrir;
      sheets.forEach(function (el) { el.setAttribute('aria-hidden', !to); el.tabIndex = to ? 0 : -1; });
      kick();
    }

    var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    m.reduced = mq.matches;
    if (mq.addEventListener) mq.addEventListener('change', function () { m.reduced = mq.matches; kick(); });
    if (window.ResizeObserver) { var ro = new ResizeObserver(medir); ro.observe(root); if (o.ancla) ro.observe(o.ancla); }
    window.addEventListener('resize', medir);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(medir);
    medir();

    shell.addEventListener('click', function () { toggle(); });
    shell.addEventListener('keydown', function (e) { if (e.target === shell && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(); } });
    hint.addEventListener('click', function () { toggle(); });
    velo.addEventListener('click', function () { toggle(false); });
    sheets.forEach(function (el) { el.addEventListener('click', function (e) { if (m.open) e.stopPropagation(); else e.preventDefault(); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && m.open) toggle(false); });
    /* la inclinación sigue al puntero en toda la portada; el levantón, solo sobre la carpeta */
    var zona = o.zona || root;
    zona.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' || m.reduced) return;
      var r = (m.open ? root : shell).getBoundingClientRect();
      m.mx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      m.my = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      kick();
    });
    zona.addEventListener('pointerleave', function () { m.mx = m.my = 0; m.hover = 0; kick(); });
    shell.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'mouse' || m.reduced) return; m.hover = m.open ? 0 : 1; kick(); });
    shell.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'mouse' || m.reduced) return; m.hover = 0; kick(); });
    return { abrir: function () { toggle(true); }, cerrar: function () { toggle(false); } };
  };
})();
