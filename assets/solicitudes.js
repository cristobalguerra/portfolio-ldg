/* ===== Estudiantes · solicitudes =====
   El alumno envía una solicitud (prerrequisito, baja de materia u otro asunto) y ve en qué va.
   La coordinación las atiende en /estudiantes/solicitudes/admin/.
   Los datos viven en Firebase (/solicitudes); las notas de coordinación van aparte (/solicitudesNotas) y el alumno no las lee; quién lee y escribe lo deciden las reglas de la base.
   En localhost, «?demo» guarda en este navegador para poder ver el flujo sin tocar la base. */
(function(){
  'use strict';
  var ADMINS = ['cristobal.guerra@udem.edu','rosa.quiroz@udem.edu','elena.degasperin@udem.edu','abril.garza@udem.edu'];
  /* quién de la coordinación lleva cada solicitud: se guarda el correo, se muestra el nombre */
  var NOMBRES = { 'cristobal.guerra@udem.edu':'Cristóbal', 'rosa.quiroz@udem.edu':'Rosy', 'elena.degasperin@udem.edu':'Elena', 'abril.garza@udem.edu':'Abril' };
  var DEMO = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]demo\b/.test(location.search);
  var ESTADOS = { recibida:'Recibida', revision:'En revisión', falta:'Falta algo', resuelta:'Resuelta', rechazada:'No procede' };
  var ABIERTAS = ['recibida','revision','falta'];
  var TIPOS = {
    prerrequisito: { nombre:'Prerrequisito', campos:[
      ['motivo','Motivo','select',['Regreso de intercambio','Viaje académico en el semestre','Error en Trayecto UDEM','Otro'],true],
      ['materia','Materia que quieres inscribir (clave y nombre)','text',null,true],
      ['requisito','Prerrequisito que te marca','text',null,true],
      ['detalle','Detalle','area',null,false]
    ]},
    baja: { nombre:'Baja de materia', campos:[
      ['materia','Materia (clave y nombre)','text',null,true],
      ['profesor','Profesor','text',null,false],
      ['clase','Tipo de baja','select',['Ordinaria','Extraordinaria','Por salud'],true],
      ['beca','¿Tienes beca?','select',['No','Sí'],true],
      ['detalle','Motivo','area',null,true],
      ['bloqueos','No tengo bloqueos','check',null,true]
    ]},
    otro: { nombre:'Otro', campos:[
      ['asunto','¿De qué se trata?','text',null,true],
      ['materia','Materia (clave y nombre), si aplica','text',null,false],
      ['detalle','Detalle','area',null,true]
    ]}
  };
  var $ = function(id){ return document.getElementById(id); };
  var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]; }); };
  var dia = function(iso){ var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('es-MX', { day:'numeric', month:'short' }); };
  var momento = function(iso){ var d = new Date(iso); return isNaN(d) ? '' : dia(iso) + ' · ' + d.toLocaleTimeString('es-MX', { hour:'2-digit', minute:'2-digit', hour12:false }); };
  var esAdmin = function(u){ return !!u && ADMINS.indexOf((u.email || '').toLowerCase()) >= 0; };
  var lista = function(obj){ return Object.keys(obj || {}).map(function(k){ var x = obj[k]; x.id = k; return x; }).sort(function(a, b){ return a.creado < b.creado ? 1 : -1; }); };

  /* ---------- dónde se guarda ---------- */
  var store = DEMO ? (function(){
    var K = 'sol-demo', oyentes = [];
    var leer = function(){ try { return JSON.parse(localStorage.getItem(K)) || {}; } catch(e){ return {}; } };
    var guardar = function(o){ localStorage.setItem(K, JSON.stringify(o)); oyentes.forEach(function(f){ f(); }); };
    return {
      mias: function(uid, cb){ var f = function(){ cb(lista(leer()).filter(function(x){ return x.uid === uid; })); }; oyentes.push(f); f(); },
      todas: function(cb){ var f = function(){ cb(lista(leer())); }; oyentes.push(f); f(); },
      crear: function(o, img){ var t = leer(), id = 'd' + Date.now(); if(img){ o.adjunto = true; try { localStorage.setItem(K + '-img-' + id, img); } catch(e){ return Promise.reject(e); } } t[id] = o; guardar(t); return Promise.resolve(); },
      adjunto: function(id){ return Promise.resolve(localStorage.getItem(K + '-img-' + id)); },
      notas: function(cb){ var f = function(){ try { cb(JSON.parse(localStorage.getItem(K + '-notas')) || {}); } catch(e){ cb({}); } }; oyentes.push(f); f(); },
      actualizar: function(id, c, nota){ var t = leer(), ns; try { ns = JSON.parse(localStorage.getItem(K + '-notas')) || {}; } catch(e){ ns = {}; } if(nota) ns[id] = nota; else delete ns[id]; localStorage.setItem(K + '-notas', JSON.stringify(ns)); Object.assign(t[id], c); guardar(t); return Promise.resolve(); }
    };
  })() : {
    mias: function(uid, cb, mal){ firebase.database().ref('solicitudes').orderByChild('uid').equalTo(uid).on('value', function(s){ cb(lista(s.val())); }, mal); },
    todas: function(cb, mal){ firebase.database().ref('solicitudes').on('value', function(s){ cb(lista(s.val())); }, mal); },
    /* la imagen va en su propio nodo, con la misma llave, para que la lista no cargue con ella */
    crear: function(o, img){
      var ref = firebase.database().ref('solicitudes').push();
      if(!img) return ref.set(o);
      o.adjunto = true;
      return firebase.database().ref('solicitudesAdjuntos/' + ref.key).set({ uid: o.uid, img: img }).then(function(){ return ref.set(o); });
    },
    adjunto: function(id){ return firebase.database().ref('solicitudesAdjuntos/' + id).child('img').once('value').then(function(s){ return s.val(); }); },
    notas: function(cb, mal){ firebase.database().ref('solicitudesNotas').on('value', function(s){ cb(s.val() || {}); }, mal); },
    /* estado y nota se guardan juntos; la nota vive fuera de la solicitud */
    actualizar: function(id, c, nota){
      var u = {}; Object.keys(c).forEach(function(k){ u['solicitudes/' + id + '/' + k] = c[k]; });
      u['solicitudesNotas/' + id] = nota || null;
      return firebase.database().ref().update(u);
    }
  };

  /* ---------- imagen adjunta: se reduce en el navegador y viaja como JPEG ---------- */
  var TOPE_IMG = 700000;
  function achicar(file){
    return new Promise(function(ok, mal){
      var url = URL.createObjectURL(file), im = new Image();
      im.onerror = function(){ URL.revokeObjectURL(url); mal(new Error('imagen')); };
      im.onload = function(){
        URL.revokeObjectURL(url);
        var lado = 1600, q = .82, out;
        for(var i = 0; i < 6; i++){
          var k = Math.min(1, lado / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
          var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
          out = c.toDataURL('image/jpeg', q);
          if(out.length <= TOPE_IMG) return ok(out);
          lado = Math.round(lado * .8); q = Math.max(.6, q - .06);
        }
        mal(new Error('peso'));
      };
      im.src = url;
    });
  }

  /* ---------- sesión ---------- */
  function conSesion(fn){
    if(DEMO){
      document.documentElement.classList.remove('egel-locked');
      var admin = /\/admin\/?$/.test(location.pathname);
      fn({ uid: 'demo-alumno', email: admin ? ADMINS[0] : 'alumno.demo@udem.edu', displayName: admin ? 'Coordinación (demo)' : 'Alumno de muestra' });
      var b = document.createElement('p'); b.className = 'demo'; b.textContent = 'Demostración local · se guarda solo en este navegador';
      document.querySelector('main').prepend(b);
      document.querySelectorAll('main a[href^="/estudiantes/solicitudes/"]').forEach(function(a){ a.href += '?demo'; });
      return;
    }
    var s = document.createElement('script'); s.src = '/assets/egel-gate.js?v=20261129a';
    s.onload = function(){ EGEL_ACCESS.listo.then(fn); $('salir').addEventListener('click', function(){ EGEL_ACCESS.salir(); }); };
    document.body.appendChild(s);
  }
  var chip = function(e){ return '<span class="estado e-' + esc(e) + '">' + esc(ESTADOS[e] || e) + '</span>'; };
  var datos = function(x){
    var t = TIPOS[x.tipo] || { campos: [] };
    return '<dl class="pares">' + t.campos.filter(function(c){ return c[2] !== 'check' && x.datos && x.datos[c[0]]; }).map(function(c){
      return '<div><dt>' + esc(c[1]) + '</dt><dd>' + esc(x.datos[c[0]]) + '</dd></div>'; }).join('') + '</dl>';
  };

  /* ---------- alumno ---------- */
  function alumno(u){
    $('quien').textContent = u.email;
    if(esAdmin(u) || DEMO) $('a-admin').hidden = false;
    var form = $('sol-form'), tipo = $('sol-tipo'), campos = $('sol-campos'), aviso = $('sol-aviso');
    var pide = (location.search.match(/[?&]tipo=(\w+)/) || [])[1];
    if(TIPOS[pide]) tipo.value = pide;
    form.nombre.value = u.displayName || '';
    function pintaCampos(){
      campos.innerHTML = TIPOS[tipo.value].campos.map(function(c){
        var id = 'c-' + c[0], req = c[4] ? ' required' : '';
        if(c[2] === 'check') return '<label class="marca"><input type="checkbox" name="' + c[0] + '"' + req + '> ' + esc(c[1]) + '</label>';
        var ctl = c[2] === 'select' ? '<select id="' + id + '" name="' + c[0] + '"' + req + '><option value="">Elige</option>' + c[3].map(function(o){ return '<option>' + esc(o) + '</option>'; }).join('') + '</select>'
          : c[2] === 'area' ? '<textarea id="' + id + '" name="' + c[0] + '" rows="4" maxlength="1500"' + req + '></textarea>'
          : '<input id="' + id + '" name="' + c[0] + '" maxlength="160"' + req + '>';
        return '<label class="campo" for="' + id + '"><span>' + esc(c[1]) + '</span>' + ctl + '</label>';
      }).join('') + (tipo.value === 'baja' ? '<p class="nota">Baja por salud: envía antes el comprobante médico a <a href="mailto:ldg.crgs@udem.edu">ldg.crgs@udem.edu</a>. No lo adjuntes aquí.</p>' : '');
    }
    tipo.addEventListener('change', pintaCampos); pintaCampos();
    form.addEventListener('submit', function(ev){
      ev.preventDefault();
      var d = {};
      TIPOS[tipo.value].campos.forEach(function(c){ var el = form.elements[c[0]]; if(c[2] !== 'check' && el.value.trim()) d[c[0]] = el.value.trim(); });
      var boton = form.querySelector('button'); boton.disabled = true; aviso.textContent = '';
      var archivo = form.imagen && form.imagen.files[0], malaImagen = false;
      (archivo ? achicar(archivo).catch(function(e){ malaImagen = true; throw e; }) : Promise.resolve(null)).then(function(img){
        return store.crear({ uid: u.uid, correo: u.email, nombre: form.nombre.value.trim(), matricula: form.matricula.value.trim(), semestre: form.semestre.value, tipo: tipo.value, datos: d, estado: 'recibida', creado: new Date().toISOString() }, img); })
        .then(function(){ var n = form.nombre.value, m = form.matricula.value, s = form.semestre.value, t = tipo.value; form.reset(); form.nombre.value = n; form.matricula.value = m; form.semestre.value = s; tipo.value = t; pintaCampos(); aviso.textContent = 'Solicitud enviada.'; $('sol-mias').scrollIntoView({ behavior: 'smooth' }); })
        .catch(function(){ aviso.textContent = malaImagen ? 'No se pudo leer esa imagen. Usa un JPG o PNG.' : 'No se pudo enviar. Inténtalo de nuevo.'; })
        .then(function(){ boton.disabled = false; });
    });
    store.mias(u.uid, function(xs){
      $('sol-lista').innerHTML = xs.length ? xs.map(function(x){
        return '<li><div class="sol-c">' + chip(x.estado) + '<b>' + esc((TIPOS[x.tipo] || {}).nombre || x.tipo) + '</b><span>' + esc((x.datos || {}).materia || (x.datos || {}).asunto || '') + '</span><time>' + momento(x.creado) + '</time></div></li>'; }).join('') : '<li class="vacio">Aún no has enviado ninguna.</li>';
    }, function(){ $('sol-lista').innerHTML = '<li class="vacio">No se pudieron cargar tus solicitudes.</li>'; });
  }

  /* ---------- coordinación ---------- */
  function admin(u){
    $('quien').textContent = u.email;
    var caja = $('adm');
    if(!esAdmin(u)){ caja.innerHTML = '<p class="vacio">Esta vista es de la coordinación del programa.</p>'; return; }
    var todas = [], fEstado = 'abiertas', fTipo = '', fResp = '', abierta = null, imgs = {}, notas = {}, yo = (u.email || '').toLowerCase();
    var pasaResp = function(x){ return !fResp || (fResp === '-' ? !x.responsable : x.responsable === fResp); };
    var pasa = function(x){ return (!fTipo || x.tipo === fTipo) && pasaResp(x) && (fEstado === 'todas' || (fEstado === 'abiertas' ? ABIERTAS.indexOf(x.estado) >= 0 : x.estado === fEstado)); };
    function pinta(){
      var n = function(f){ return todas.filter(function(x){ return (!fTipo || x.tipo === fTipo) && pasaResp(x) && f(x); }).length; };
      var tabs = [['abiertas','Por atender', n(function(x){ return ABIERTAS.indexOf(x.estado) >= 0; })]].concat(Object.keys(ESTADOS).map(function(k){ return [k, ESTADOS[k], n(function(x){ return x.estado === k; })]; })).concat([['todas','Todas', n(function(){ return true; })]]);
      var xs = todas.filter(pasa);
      caja.innerHTML = '<div class="adm-barra"><div class="adm-tabs" role="group" aria-label="Filtrar por estado">' + tabs.map(function(t){ return '<button type="button" data-e="' + t[0] + '" aria-pressed="' + (fEstado === t[0]) + '">' + esc(t[1]) + '<span>' + t[2] + '</span></button>'; }).join('') + '</div>'
        + '<label class="campo en-linea"><span>Tipo</span><select id="adm-tipo"><option value="">Todos</option>' + Object.keys(TIPOS).map(function(k){ return '<option value="' + k + '"' + (fTipo === k ? ' selected' : '') + '>' + esc(TIPOS[k].nombre) + '</option>'; }).join('') + '</select></label>'
        + '<label class="campo en-linea"><span>Responsable</span><select id="adm-resp"><option value="">Todos</option><option value="' + esc(yo) + '"' + (fResp === yo ? ' selected' : '') + '>Yo</option><option value="-"' + (fResp === '-' ? ' selected' : '') + '>Sin responsable</option>' + ADMINS.filter(function(c){ return c !== yo; }).map(function(c){ return '<option value="' + c + '"' + (fResp === c ? ' selected' : '') + '>' + esc(NOMBRES[c]) + '</option>'; }).join('') + '</select></label>'
        + '<button type="button" class="suave" id="adm-csv">Descargar CSV</button></div>'
        + (xs.length ? '<ul class="adm-lista">' + xs.map(function(x){
            var ab = abierta === x.id;
            return '<li class="' + (ab ? 'abierta' : '') + '"><button type="button" class="adm-fila" data-id="' + esc(x.id) + '" aria-expanded="' + ab + '">' + chip(x.estado) + '<b>' + esc(x.nombre) + '</b><span>' + esc(x.matricula) + '</span><span>' + esc((TIPOS[x.tipo] || {}).nombre || x.tipo) + ' · ' + esc((x.datos || {}).materia || (x.datos || {}).asunto || '') + '</span><span class="resp' + (x.responsable ? '' : ' sin') + '">' + esc(x.responsable ? (NOMBRES[x.responsable] || x.responsable) : 'Sin responsable') + '</span><time>' + momento(x.creado) + '</time></button>'
              + (ab ? '<div class="adm-det"><dl class="pares"><div><dt>Correo</dt><dd><a href="mailto:' + esc(x.correo) + '">' + esc(x.correo) + '</a></dd></div><div><dt>Semestre</dt><dd>' + esc(x.semestre || '') + '</dd></div></dl>' + datos(x)
                + (x.adjunto ? '<p class="adm-adj" data-adj="' + esc(x.id) + '">' + (imgs[x.id] ? '<img src="' + esc(imgs[x.id]) + '" alt="Imagen adjunta">' : '') + '</p>' : '')
                + '<form class="adm-form" data-id="' + esc(x.id) + '"><label class="campo"><span>Estado</span><select name="estado">' + Object.keys(ESTADOS).map(function(k){ return '<option value="' + k + '"' + (x.estado === k ? ' selected' : '') + '>' + esc(ESTADOS[k]) + '</option>'; }).join('') + '</select></label>'
                + '<label class="campo"><span>Responsable</span><select name="responsable"><option value="">Sin responsable</option>' + ADMINS.map(function(c){ return '<option value="' + c + '"' + ((x.responsable || yo) === c ? ' selected' : '') + '>' + esc(NOMBRES[c]) + '</option>'; }).join('') + '</select></label>'
                + '<label class="campo"><span>Nota interna</span><textarea name="nota" rows="3" maxlength="1500">' + esc(notas[x.id] || '') + '</textarea></label>'
                + '<p class="adm-pie"><button>Guardar</button>' + (x.atendio ? '<span>Última atención: ' + esc(x.atendio) + ' · ' + momento(x.actualizado) + '</span>' : '') + '</p></form></div>' : '') + '</li>'; }).join('') + '</ul>'
          : '<p class="vacio">Ninguna con ese filtro.</p>');
      var hueco = caja.querySelector('[data-adj]');
      if(hueco && !imgs[hueco.dataset.adj]){
        var id = hueco.dataset.adj;
        store.adjunto(id).then(function(src){
          if(!src || !/^data:image\/jpeg;base64,/.test(src)) throw 0;
          imgs[id] = src; var h = caja.querySelector('[data-adj="' + id + '"]');
          if(h && !h.firstChild){ var im = new Image(); im.alt = 'Imagen adjunta'; im.src = src; h.appendChild(im); }
        }).catch(function(){ var h = caja.querySelector('[data-adj="' + id + '"]'); if(h) h.textContent = 'No se pudo cargar la imagen.'; });
      }
    }
    caja.addEventListener('click', function(ev){
      var t = ev.target.closest('button'); if(!t) return;
      if(t.dataset.e){ fEstado = t.dataset.e; abierta = null; pinta(); }
      else if(t.classList.contains('adm-fila')){ abierta = abierta === t.dataset.id ? null : t.dataset.id; pinta(); }
      else if(t.id === 'adm-csv') csv(todas.filter(pasa), notas);
    });
    caja.addEventListener('change', function(ev){ if(ev.target.id === 'adm-tipo'){ fTipo = ev.target.value; pinta(); } else if(ev.target.id === 'adm-resp'){ fResp = ev.target.value; abierta = null; pinta(); } });
    caja.addEventListener('submit', function(ev){
      ev.preventDefault(); var f = ev.target;
      store.actualizar(f.dataset.id, { estado: f.estado.value, responsable: f.responsable.value || null, atendio: u.email, actualizado: new Date().toISOString() }, f.nota.value.trim())
        .catch(function(){ alert('No se pudo guardar.'); });
    });
    store.notas(function(ns){ var escribe = document.activeElement && document.activeElement.name === 'nota'; notas = ns; if(!escribe) pinta(); }, function(){});
    store.todas(function(xs){ todas = xs; pinta(); }, function(){ caja.innerHTML = '<p class="vacio">No se pudieron cargar las solicitudes. Revisa que las reglas de la base estén publicadas.</p>'; });
  }
  function csv(xs, notas){
    var cols = ['creado','estado','tipo','nombre','matricula','correo','semestre','motivo','asunto','materia','requisito','profesor','clase','beca','detalle','nota','responsable','atendio'];
    var q = function(v){ return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
    var filas = [cols.join(',')].concat(xs.map(function(x){ return cols.map(function(c){ return q(c === 'nota' ? notas[x.id] : c in x ? x[c] : (x.datos || {})[c]); }).join(','); }));
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + filas.join('\n')], { type: 'text/csv' })); a.download = 'solicitudes-ldg.csv'; a.click();
  }

  conSesion($('adm') ? admin : alumno);
})();
