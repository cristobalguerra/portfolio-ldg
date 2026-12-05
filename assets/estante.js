/* ============================================================
   ESTANTE DE TESIS (prototipo) · sin dependencias
   Mejora una lista <ul class="estante" data-estante> de enlaces:
     <li><a href="showcase.html#p-ot26-05" data-cod="OT26 · 05" data-autor="Pérez · Jiménez"
            data-img="proyectos/thumbnails/sana-sana.jpg" data-grosor="38" data-tono="papel">Sana Sana</a></li>
   Atributos del <ul>: data-alto (px, 300), data-abierto (índice inicial, opcional).
   Clic o Enter abre/cierra · flechas recorren · Inicio/Fin · Esc cierra.
   Si el estante abierto no cabe, se centra en el libro y se puede arrastrar.
   ============================================================ */
(function () {
  'use strict';

  var GROSOR = 40, RATIO = 0.68, HUECO = 3, HUECO_ABIERTO = 16, UMBRAL = 6, GOMA = 0.3;

  function limitar(v, min, max) { return Math.min(max, Math.max(min, v)); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function montar(lista) {
    var enlaces = Array.prototype.slice.call(lista.querySelectorAll('a'));
    if (!enlaces.length) return;

    var alto = parseInt(lista.dataset.alto, 10) || 300;
    var portada = Math.round(alto * RATIO);
    var libros = enlaces.map(function (a) {
      return {
        titulo: a.textContent.trim(), href: a.getAttribute('href'),
        cod: a.dataset.cod || '', autor: a.dataset.autor || '', img: a.dataset.img || '',
        tono: a.dataset.tono || '', grosor: parseInt(a.dataset.grosor, 10) || GROSOR
      };
    });
    var etiqueta = lista.getAttribute('aria-label') || 'Estante de tesis';
    var abierto = lista.dataset.abierto != null ? parseInt(lista.dataset.abierto, 10) : -1;
    if (!(abierto >= 0 && abierto < libros.length)) abierto = -1;

    /* ---- DOM ---- */
    var marco = el('div', 'estante est-on');
    marco.style.setProperty('--est-h', alto + 'px');
    var escena = el('div', 'est-stage');
    var fila = el('ul', 'est-row');
    fila.setAttribute('aria-label', etiqueta);
    var ficha = el('p', 'est-ficha');
    ficha.setAttribute('aria-live', 'polite');

    var nodos = libros.map(function (b, i) {
      var li = el('li', 'est-book');
      if (b.tono) li.dataset.tono = b.tono;
      li.style.setProperty('--t', b.grosor + 'px');
      li.style.setProperty('--c', portada + 'px');

      var hit = el('button', 'est-hit');
      hit.type = 'button';
      hit.setAttribute('aria-label', b.autor ? b.titulo + ' · ' + b.autor : b.titulo);
      hit.setAttribute('aria-pressed', 'false');
      hit.addEventListener('click', function () { abrir(i === abierto ? -1 : i); });

      var vol = el('span', 'est-vol');
      vol.setAttribute('aria-hidden', 'true');
      var giro = el('span', 'est-turn');
      var lomo = el('span', 'est-spine');
      if (b.cod) lomo.appendChild(el('span', 'est-code', b.cod));
      lomo.appendChild(el('span', 'est-title', b.titulo));
      var tapa = el('span', 'est-cover');
      tapa.appendChild(el('b', '', b.titulo));
      if (b.autor) tapa.appendChild(el('i', '', b.autor));
      if (b.img) {
        var img = new Image();
        img.alt = ''; img.draggable = false; img.loading = 'lazy'; img.decoding = 'async';
        img.onerror = function () { img.remove(); };   // queda la portada tipográfica
        img.src = b.img;
        tapa.appendChild(img);
      }
      giro.appendChild(lomo); giro.appendChild(tapa);
      vol.appendChild(giro);
      li.appendChild(hit); li.appendChild(vol);
      fila.appendChild(li);
      return { li: li, hit: hit };
    });

    escena.appendChild(fila);
    marco.appendChild(escena);
    lista.replaceWith(marco);
    marco.after(ficha);

    /* ---- distribución ---- */
    function distribuir(indice) {
      var x = 0, huecos = [];
      libros.forEach(function (b, i) {
        var esAbierto = i === indice;
        if (i > 0) x += (esAbierto || i - 1 === indice) ? HUECO_ABIERTO : HUECO;
        huecos.push(x);
        x += esAbierto ? portada : b.grosor;
      });
      return { huecos: huecos, ancho: x };
    }
    var cerrado = distribuir(-1);
    var anchoMarco = 0, escala = 1, pan = 0, panMin = 0, panMax = 0;

    function pintarPan() { marco.style.setProperty('--pan', pan + 'px'); }

    function trazar() {
      var d = distribuir(abierto);
      escala = anchoMarco ? Math.min(1, anchoMarco / cerrado.ancho) : 1;
      var visible = anchoMarco ? anchoMarco / escala : d.ancho;
      var desborda = abierto >= 0 && d.ancho > visible;
      var filaX = -d.ancho / 2;
      if (desborda) {
        var centro = d.huecos[abierto] + portada / 2;
        filaX = limitar(-centro, visible / 2 - d.ancho, -visible / 2);
      }
      panMin = desborda ? visible / 2 - d.ancho - filaX : 0;
      panMax = desborda ? -visible / 2 - filaX : 0;
      marco.style.height = (alto + 64) * escala + 'px';
      escena.style.transform = 'scale(' + escala + ')';
      marco.classList.toggle('est-fade', anchoMarco > 0 && cerrado.ancho + portada + 2 * HUECO_ABIERTO > visible);
      nodos.forEach(function (n, i) {
        n.li.style.setProperty('--x', (filaX + d.huecos[i]) + 'px');
        n.li.classList.toggle('is-open', i === abierto);
        n.hit.setAttribute('aria-pressed', i === abierto ? 'true' : 'false');
      });
    }

    function pintarFicha() {
      ficha.textContent = '';
      if (abierto < 0) {
        ficha.appendChild(el('span', 'est-ficha-vacia', 'Elige un lomo para sacar la tesis · flechas para recorrer'));
        return;
      }
      var b = libros[abierto];
      var cab = el('span');
      if (b.cod) { cab.appendChild(el('span', 'est-ficha-cod', b.cod)); cab.appendChild(document.createTextNode('  ')); }
      cab.appendChild(el('strong', '', b.titulo));
      ficha.appendChild(cab);
      ficha.appendChild(el('span', '', b.autor));
      if (b.href) {
        var a = el('a', '', 'Ver ficha →');
        a.href = b.href;
        ficha.appendChild(a);
      }
    }

    function abrir(i) {
      if (i === abierto) return;
      var previo = abierto;
      abierto = i;
      if (previo >= 0) {          // el que se cierra sigue pintándose encima hasta volver a su sitio
        var li = nodos[previo].li;
        li.classList.add('is-closing');
        setTimeout(function () { li.classList.remove('is-closing'); }, 620);
      }
      pan = 0; pintarPan();
      trazar();
      pintarFicha();
    }

    /* ---- teclado ---- */
    fila.addEventListener('keydown', function (e) {
      var i = nodos.findIndex(function (n) { return n.hit === e.target; });
      if (i < 0) return;
      var sig = i;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') sig = i + 1;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') sig = i - 1;
      else if (e.key === 'Home') sig = 0;
      else if (e.key === 'End') sig = libros.length - 1;
      else if (e.key === 'Escape' && abierto >= 0) { e.preventDefault(); abrir(-1); return; }
      else return;
      e.preventDefault();
      sig = limitar(sig, 0, libros.length - 1);
      nodos[sig].hit.focus();
      if (abierto >= 0) abrir(sig);   // con un libro fuera, recorrer saca el siguiente
    });

    /* ---- arrastre lateral (solo cuando el estante abierto no cabe) ---- */
    var gesto = null, tragarClic = false;
    marco.addEventListener('pointerdown', function (e) {
      tragarClic = false;
      if (panMin === panMax) return;
      gesto = { id: e.pointerId, x: e.clientX, y: e.clientY, pan: pan, activo: false };
    });
    marco.addEventListener('pointermove', function (e) {
      if (!gesto || gesto.id !== e.pointerId) return;
      var dx = e.clientX - gesto.x;
      if (!gesto.activo) {
        if (Math.abs(dx) < UMBRAL || Math.abs(dx) < Math.abs(e.clientY - gesto.y)) return;
        gesto.activo = true;
        marco.classList.add('is-dragging');
        try { marco.setPointerCapture(e.pointerId); } catch (err) { /* el puntero ya no existe */ }
      }
      var bruto = gesto.pan + dx / escala;
      var exceso = bruto > panMax ? bruto - panMax : bruto < panMin ? bruto - panMin : 0;
      pan = bruto - exceso + exceso * GOMA;
      pintarPan();
    });
    function soltar(e) {
      if (!gesto || gesto.id !== e.pointerId) return;
      var fueArrastre = gesto.activo;
      gesto = null;
      if (!fueArrastre) return;
      tragarClic = true;
      marco.classList.remove('is-dragging');
      pan = limitar(pan, panMin, panMax);
      pintarPan();
    }
    marco.addEventListener('pointerup', soltar);
    marco.addEventListener('pointercancel', soltar);
    marco.addEventListener('click', function (e) {     // un arrastre que termina sobre un libro no lo abre
      if (!tragarClic) return;
      tragarClic = false;
      e.preventDefault(); e.stopPropagation();
    }, true);

    /* ---- ajuste al contenedor ---- */
    if ('ResizeObserver' in window) {
      new ResizeObserver(function (entradas) {
        anchoMarco = entradas[0].contentRect.width;
        pan = limitar(pan, panMin, panMax); pintarPan();
        trazar();
      }).observe(marco);
    }
    anchoMarco = marco.clientWidth;
    trazar();
    pintarFicha();
  }

  function iniciar() {
    Array.prototype.forEach.call(document.querySelectorAll('ul[data-estante]'), montar);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
