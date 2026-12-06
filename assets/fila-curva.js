/* ===== Fila curva de imágenes =====
   Una fila de portadas que corre de derecha a izquierda por el interior de un cilindro:
   plana al centro, doblada hacia quien mira en los extremos, que se desvanecen.
   Adaptación sin React del componente «Tilted Grid Hero»: cada imagen se corta en tiras
   verticales (una caja CSS no se dobla) y la imagen entera gira con una sola animación.
   Uso: <div data-fila-curva data-imgs='["a.jpg","b.jpg"]'></div>
   Opcionales: data-vel (s por imagen), data-alto (% del alto), data-prop (ancho/alto),
   data-hueco, data-eje, data-curva (grados), data-fundido (%). Decorativa: aria-hidden. */
(function(){
  'use strict';
  var TIRAS = 16, CAMARA = 1.6, ANCHO_MAX = 55, serie = 0;
  function arco(b){ return (CAMARA - 1 + Math.cos(b)) / (2 * CAMARA * Math.sin(b)); }
  function mide(w, h, alto, prop, hueco, b){
    var t = Math.min(alto / 100 * h, (ANCHO_MAX / 100 * w) / prop), radio = w * arco(b);
    if(!(t > 0) || !(radio > 0)) return { n: 2, barrido: 0, unidad: 0, limite: 0 };
    var g = function(r){ return r * 180 / Math.PI; }, r4 = function(n){ return +n.toFixed(4); };
    var unidad = g(t / radio), paso = (prop + hueco / 100) * unidad, limite = g(b) + prop * unidad / 2;
    var n = Math.min(60, Math.max(2, Math.ceil(2 * limite / paso))), barrido = r4(n * paso / 2);
    return { n: n, barrido: barrido, unidad: r4(unidad), limite: r4(Math.min(barrido, limite)) };
  }
  function monta(el){
    var imgs; try { imgs = JSON.parse(el.getAttribute('data-imgs') || '[]'); } catch(e){ imgs = []; }
    if(!imgs.length) return;
    var num = function(k, d){ var v = parseFloat(el.getAttribute('data-' + k)); return isFinite(v) ? v : d; };
    var vel = num('vel', 4), alto = num('alto', 26), prop = num('prop', 16 / 9), hueco = num('hueco', 6),
        eje = num('eje', 56), fundido = num('fundido', 12),
        b = Math.min(85, Math.max(5, num('curva', 80))) * Math.PI / 180;
    var id = 'fc' + (++serie), r = 100 * arco(b), radio = +r.toFixed(3) + 'cqw';
    var u = function(n){ return 'calc(' + +n.toFixed(4) + ' * min(' + alto + 'cqh, ' + +(ANCHO_MAX / prop).toFixed(4) + 'cqw))'; };
    var gira = function(d){ return 'translateZ(' + radio + ') rotateY(' + +d.toFixed(4) + 'deg) translateZ(-' + radio + ')'; };
    imgs.forEach(function(s){ new Image().src = s; });   // todas desde el inicio: una imagen entra justo al volver a la vista

    el.style.position = el.style.position || 'relative';
    el.style.overflow = 'hidden';
    el.style.containerType = 'size';
    el.setAttribute('aria-hidden', 'true');
    var estilo = document.createElement('style'), banda = document.createElement('div');
    var mascara = 'linear-gradient(90deg,transparent,#000 ' + fundido + '%,#000 ' + (100 - fundido) + '%,transparent)';
    banda.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .5s;'
      + 'perspective:' + +(r * CAMARA).toFixed(3) + 'cqw;perspective-origin:50% ' + eje + '%;'
      + '-webkit-mask-image:' + mascara + ';mask-image:' + mascara;
    el.appendChild(estilo); el.appendChild(banda);

    var actual = null;
    function arma(m){
      var oculto = +(((m.barrido - m.limite) / (2 * m.barrido || 1)) * 100).toFixed(4), dur = m.n * vel, parte = prop / TIRAS;
      estilo.textContent = '@keyframes ' + id + '{from{transform:' + gira(-m.barrido) + '}to{transform:' + gira(m.barrido) + '}'
        + '0%,' + oculto + '%,' + (100 - oculto) + '%,100%{visibility:hidden}'
        + (oculto + 0.001) + '%,' + (100 - oculto - 0.001) + '%{visibility:visible}}'
        + '@media(prefers-reduced-motion:reduce){.' + id + '{animation-play-state:paused}}';
      banda.textContent = '';
      for(var t = 0; t < m.n; t++) (function(t){
        var primera = m.n - 1 - t, caja = document.createElement('div'), fotos = [];
        caja.className = id;
        caja.style.cssText = 'position:absolute;left:calc(50% - ' + u(prop / 2) + ');top:calc(' + eje + '% - ' + u(0.5) + ');'
          + 'width:' + u(prop) + ';height:' + u(1) + ';transform-style:preserve-3d;'
          + 'animation:' + id + ' ' + dur + 's linear ' + (-t * vel) + 's infinite';
        for(var k = 0; k < TIRAS; k++){
          var tira = document.createElement('div'), im = document.createElement('img');
          tira.style.cssText = 'position:absolute;top:0;overflow:hidden;background:#1C1C1E;'
            + (k === 0 ? 'border-radius:10px 0 0 10px;' : k === TIRAS - 1 ? 'border-radius:0 10px 10px 0;' : '')
            + 'left:' + u((prop - parte) / 2) + ';width:' + (k === TIRAS - 1 ? u(parte) : 'calc(' + u(parte) + ' + 1px)') + ';height:' + u(1) + ';'
            + 'transform:' + gira((prop / 2 - (k + 0.5) * parte) * m.unidad);
          im.alt = ''; im.draggable = false; im.decoding = 'async';
          im.style.cssText = 'position:absolute;top:0;max-width:none;object-fit:cover;left:' + u(-k * parte) + ';width:' + u(prop) + ';height:' + u(1);
          tira.appendChild(im); caja.appendChild(tira); fotos.push(im);
        }
        var pon = function(i){ var s = imgs[i % imgs.length]; fotos.forEach(function(f){ if(f.getAttribute('src') !== s) f.src = s; }); };
        pon(primera);
        // al dar la vuelta, fuera de la vista, la caja toma su siguiente imagen
        caja.addEventListener('animationiteration', function(e){ pon(Math.round(e.elapsedTime / dur) * m.n + primera); });
        banda.appendChild(caja);
      })(t);
      banda.style.opacity = '1';
    }
    new ResizeObserver(function(es){
      var c = es[0].contentRect, m = mide(c.width, c.height, alto, prop, hueco, b);
      if(actual && actual.n === m.n && actual.barrido === m.barrido && actual.unidad === m.unidad) return;
      actual = m; arma(m);
    }).observe(el);
  }
  function inicia(){ [].forEach.call(document.querySelectorAll('[data-fila-curva]'), monta); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inicia); else inicia();
})();
