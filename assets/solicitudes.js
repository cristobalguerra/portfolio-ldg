/* ===== Estudiantes · solicitudes =====
   El alumno envía una solicitud (prerrequisito, baja de materia, sobrecupo u otro asunto) y ve en qué va.
   La coordinación las atiende en /estudiantes/solicitudes/admin/.
   Los datos viven en Firebase (/solicitudes); las notas de coordinación van aparte (/solicitudesNotas) y el alumno no las lee; la conversación de cada caso vive en /solicitudesMensajes; quién lee y escribe lo deciden las reglas de la base.
   En localhost, «?demo» guarda en este navegador para poder ver el flujo sin tocar la base. */
(function(){
  'use strict';
  var ADMINS = ['cristobal.guerra@udem.edu','rosa.quiroz@udem.edu','elena.degasperin@udem.edu','abril.garza@udem.edu'];
  /* quién de la coordinación lleva cada solicitud: se guarda el correo, se muestra el nombre */
  var NOMBRES = { 'cristobal.guerra@udem.edu':'Cristóbal', 'rosa.quiroz@udem.edu':'Rosy', 'elena.degasperin@udem.edu':'Elena', 'abril.garza@udem.edu':'Abril' };
  var DEMO = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]demo\b/.test(location.search);
  var ESTADOS = { recibida:'Recibida', revision:'En revisión', falta:'Con respuesta', resuelta:'Resuelta', rechazada:'No procede', duplicada:'Duplicada' };
  var ABIERTAS = ['recibida','revision','falta'];
  /* la conversación de un caso vive mientras está abierto; al resolverlo o declararlo improcedente se cierra */
  var cerrada = function(x){ return ABIERTAS.indexOf(x.estado) < 0; };
  var enOrden = function(o){ return Object.keys(o || {}).map(function(k){ return o[k]; }).sort(function(a, b){ return a.creado < b.creado ? -1 : 1; }); };
  /* materias de los dos planes, por semestre: [clave, nombre, semestre]. Las de salida terminal no llevan clave. */
  var MATERIAS = [["DG1231","Herramientas Digitales para el Diseño",1],["DM1001","Herramientas digitales para diseño",1],["DM1003","Contexto cultural del diseño",1],["DM1006","Estudio de diseño visual",1],["DM1020","Visualización y pensamiento de diseño",1],["DX1001","Estudio Experimental",1],["DX1003","Dibujo y Representación",1],["DX1005","Fundamentos de la Cultura Visual",1],["DX2147","Estudio de Introducción a la Composición Visual",1],["DG3126","Medios Impresos y Digitales",2],["DM1007","Estudio de forma color y estructura",2],["DM1010","Ilustración aplicada",2],["DM1016","Lenguaje y significado en el diseño",2],["DM1021","Principios de la tipografía",2],["DX1041","Desarrollo de Concepto y Narrativa",2],["DX2146","Estudio de Fundamentos del Diseño Gráfico",2],["DX2242","Filosofía e Historia del Diseño Gráfico",2],["DX2244","Ilustración",2],["DX2246","Introducción a la Tipografía",2],["DG2341","Fotografía Profesional de Objeto",3],["DG3125","Iconografía y Signos",3],["DG3127","Texto Tipográfico",3],["DM2007","Dirección de arte para medios audiovisuales e interactivos",3],["DM2009","Diseño de identidad forma y significado",3],["DM2018","Fotografía para diseño",3],["DM2019","Fundamentos de diseño de información",3],["DM2029","Tipografía aplicada",3],["DX2141","Estudio de Diseño de Identidad de Marca",3],["DX2245","Imagen en Movimiento",3],["DM2008","Diseño empaque",4],["DM2013","Estudio de información y visualización",4],["DM2032","Producción de diseño y prototipos",4],["DX1043","Diseño de Letra",4],["DX1044","Diseño de Publicaciones",4],["DX1252","Empaque y Marca",4],["DX2144","Estudio de Diseño Informativo",4],["DX2322","Métodos de Investigación para el Diseño Gráfico",4],["DM2024","Materiales experimentales",5],["DM3014","Estudio de marca y sistemas visuales",5],["DM3021","Portafolio profesional",5],["DX2145","Estudio de Estrategia Publicitaria",5],["DX2243","Gestión y Operación de Proyectos de Diseño",5],["DX2321","Mercadotecnia y Comunicación de Marca",5],["DX2323","Programación para Diseñadores",5],["DM2012","Estrategia de negocios para arte y diseño",6],["DM3009","Diseño de experiencia",6],["DM3011","Diseño de interfaz",6],["DM3013","Estudio de diseño de interacción",6],["DX1042","Diseño de Experiencia",6],["DX1045","Diseño para Medios Digitales",6],["DX2142","Estudio de Diseño de Interacción",6],["DM4013","Diseño estratégico y de servicios",7],["DM4046","Prácticas profesionales (Diseño Visual y Negocios Creativos)",7],["DX1251","Diseño Sustentable",7],["DX2143","Estudio de Diseño de Servicios",7],["DX2324","Seminario de Tendencias de Diseño",7],["DX4012","Metodologías de investigación y creación para el arte y diseño",7],["","Intervención Espacial: Iluminación, Sonido y Materiales",7],["","Contexto del Diseño para los Negocios",7],["","Diseño Especulativo",7],["DM4020","Estudio integral de diseño y negocios",8],["DX2241","Estudio Integral de Diseño",8],["DX3031","Diseño participativo",8],["DX3441","Prácticas Profesionales Intensivas",8],["DX3442","Programa de Evaluación Final I",8],["","Espacios Efímeros",8],["","Creación de Nuevos Productos y Servicios",8],["","Programación de Objetos Interactivos",8],["DX3443","Programa de Evaluación Final II",9],["","Escaparatismo",9],["","Diseño de Estrategias para Emprendimiento",9],["","Diseño y Prototipos de Estudios Interactivos",9]];
  var FUERA = ['Estudios generales (tronco común)','Cocurricular'];
  var etiqueta = function(m){ return (m[0] ? m[0] + ' ' : '') + m[1]; };
  var CLAVE = /^(D[XGM]\d{4})\b/;
  /* a qué grupo cae una solicitud: por clave si la trae; si no, por el texto antes del primer « · » */
  function materiaDe(x){
    var t = String((x.datos || {}).materia || '').trim(); if(!t) return { k: '', t: 'Sin materia' };
    var c = (t.match(CLAVE) || [])[1], m = c && MATERIAS.filter(function(y){ return y[0] === c; })[0];
    if(m) return { k: c, t: etiqueta(m) };
    var base = t.split(' · ')[0].replace(/\s+/g, ' ').trim();
    if(/^estudios generales/i.test(base)) base = FUERA[0];
    return { k: base.toLowerCase(), t: base };
  }
  var TIPOS = {
    prerrequisito: { nombre:'Prerrequisito', campos:[
      ['motivo','Motivo','select',['Regreso de intercambio','Viaje académico en el semestre','Error en Trayecto UDEM','Otro'],true],
      ['materia','Materia que quieres inscribir','materia',null,true],
      ['requisito','Prerrequisito que te marca','text',null,true],
      ['detalle','Detalle','area',null,false]
    ]},
    baja: { nombre:'Baja de materia', campos:[
      ['materia','Materia','materia',null,true],
      ['profesor','Profesor','text',null,false],
      ['clase','Tipo de baja','select',['Ordinaria','Extraordinaria','Por salud'],true],
      ['beca','¿Tienes beca?','select',['No','Sí'],true],
      ['detalle','Motivo','area',null,true],
      ['bloqueos','No tengo bloqueos','check',null,true]
    ]},
    sobrecupo: { nombre:'Sobrecupo', campos:[
      ['materia','Materia','materia',null,true],
      ['crn','CRN del grupo','text',null,true],
      ['detalle','Motivo','area',null,true]
    ]},
    otro: { nombre:'Otro', campos:[
      ['asunto','¿De qué se trata?','text',null,true],
      ['materia','Materia, si aplica','materia',null,false],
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
      mias: function(u, cb){ var f = function(){ cb(lista(leer()).filter(function(x){ return x.uid === u.uid || x.correo === u.email; })); }; oyentes.push(f); f(); },
      todas: function(cb){ var f = function(){ cb(lista(leer())); }; oyentes.push(f); f(); },
      crear: function(o, img){ var t = leer(), id = 'd' + Date.now(); if(img){ o.adjunto = true; try { localStorage.setItem(K + '-img-' + id, img); } catch(e){ return Promise.reject(e); } } t[id] = o; guardar(t); return Promise.resolve(); },
      adjunto: function(id){ return Promise.resolve(localStorage.getItem(K + '-img-' + id)); },
      mensajes: function(id, cb){ var f = function(){ var m; try { m = JSON.parse(localStorage.getItem(K + '-msgs')) || {}; } catch(e){ m = {}; } cb(enOrden(m[id])); }; oyentes.push(f); f(); },
      mensajesTodos: function(cb){ var f = function(){ var m, r = {}; try { m = JSON.parse(localStorage.getItem(K + '-msgs')) || {}; } catch(e){ m = {}; } Object.keys(m).forEach(function(k){ r[k] = enOrden(m[k]); }); cb(r); }; oyentes.push(f); f(); },
      decir: function(id, msg){ var m; try { m = JSON.parse(localStorage.getItem(K + '-msgs')) || {}; } catch(e){ m = {}; } (m[id] = m[id] || {})['m' + Date.now()] = msg; localStorage.setItem(K + '-msgs', JSON.stringify(m)); oyentes.forEach(function(f){ f(); }); return Promise.resolve(); },
      avisos: function(cb){ var f = function(){ var a; try { a = JSON.parse(localStorage.getItem(K + '-avisos')) || {}; } catch(e){ a = {}; } cb(lista(a)); }; oyentes.push(f); f(); },
      avisoCrear: function(o){ var a; try { a = JSON.parse(localStorage.getItem(K + '-avisos')) || {}; } catch(e){ a = {}; } a['a' + Date.now()] = o; localStorage.setItem(K + '-avisos', JSON.stringify(a)); oyentes.forEach(function(f){ f(); }); return Promise.resolve(); },
      avisoQuitar: function(id){ var a; try { a = JSON.parse(localStorage.getItem(K + '-avisos')) || {}; } catch(e){ a = {}; } delete a[id]; localStorage.setItem(K + '-avisos', JSON.stringify(a)); oyentes.forEach(function(f){ f(); }); return Promise.resolve(); },
      lote: function(ids, c){ var t = leer(); ids.forEach(function(id){ if(t[id]) Object.assign(t[id], c); }); guardar(t); return Promise.resolve(); },
      cierre: function(cb){ var f = function(){ cb(localStorage.getItem(K + '-cierre') === '1'); }; oyentes.push(f); f(); },
      cierreFijar: function(v){ localStorage.setItem(K + '-cierre', v ? '1' : '0'); oyentes.forEach(function(f){ f(); }); return Promise.resolve(); },
      turnos: function(cb){ var f = function(){ try { cb(JSON.parse(localStorage.getItem(K + '-turnos'))); } catch(e){ cb(null); } }; oyentes.push(f); f(); },
      notas: function(cb){ var f = function(){ try { cb(JSON.parse(localStorage.getItem(K + '-notas')) || {}); } catch(e){ cb({}); } }; oyentes.push(f); f(); },
      actualizar: function(id, c, nota){ var t = leer(), ns; try { ns = JSON.parse(localStorage.getItem(K + '-notas')) || {}; } catch(e){ ns = {}; } if(nota) ns[id] = nota; else delete ns[id]; localStorage.setItem(K + '-notas', JSON.stringify(ns)); Object.assign(t[id], c); guardar(t); return Promise.resolve(); }
    };
  })() : {
    /* las del alumno: las que envió con su sesión y las que coordinación dio de alta con su correo */
    mias: function(u, cb, mal){
      var ref = firebase.database().ref('solicitudes'), a = null, b = null;
      var junta = function(){ if(a && b) cb(lista(Object.assign({}, b, a))); };
      ref.orderByChild('uid').equalTo(u.uid).on('value', function(s){ a = s.val() || {}; junta(); }, mal);
      ref.orderByChild('correo').equalTo((u.email || '').toLowerCase()).on('value', function(s){ b = s.val() || {}; junta(); }, function(){ b = {}; junta(); });
    },
    todas: function(cb, mal){ firebase.database().ref('solicitudes').on('value', function(s){ cb(lista(s.val())); }, mal); },
    /* la imagen va en su propio nodo, con la misma llave, para que la lista no cargue con ella */
    crear: function(o, img){
      var ref = firebase.database().ref('solicitudes').push();
      if(!img) return ref.set(o);
      o.adjunto = true;
      return firebase.database().ref('solicitudesAdjuntos/' + ref.key).set({ uid: o.uid, img: img }).then(function(){ return ref.set(o); });
    },
    adjunto: function(id){ return firebase.database().ref('solicitudesAdjuntos/' + id).child('img').once('value').then(function(s){ return s.val(); }); },
    mensajes: function(id, cb){ firebase.database().ref('solicitudesMensajes/' + id).on('value', function(s){ cb(enOrden(s.val())); }, function(){ cb([]); }); },
    mensajesTodos: function(cb){ firebase.database().ref('solicitudesMensajes').on('value', function(s){ var o = s.val() || {}, r = {}; Object.keys(o).forEach(function(k){ r[k] = enOrden(o[k]); }); cb(r); }, function(){ cb({}); }); },
    decir: function(id, msg){ return firebase.database().ref('solicitudesMensajes/' + id).push(msg); },
    /* comunicados de coordinación: los lee cualquier sesión UDEM, los escribe coordinación */
    avisos: function(cb){ firebase.database().ref('solicitudesAvisos').on('value', function(s){ cb(lista(s.val())); }, function(){ cb([]); }); },
    cierre: function(cb){ firebase.database().ref('solicitudesCierre').on('value', function(s){ cb(s.val() === true); }, function(){ cb(false); }); },
    cierreFijar: function(v){ return firebase.database().ref('solicitudesCierre').set(!!v); },
    turnos: function(cb){ firebase.database().ref('solicitudesTurnos').on('value', function(s){ cb(s.val()); }, function(){ cb(null); }); },
    avisoCrear: function(o){ return firebase.database().ref('solicitudesAvisos').push(o); },
    avisoQuitar: function(id){ return firebase.database().ref('solicitudesAvisos/' + id).remove(); },
    /* varias a la vez, en una sola escritura; las notas no se tocan */
    lote: function(ids, c){
      var u = {}; ids.forEach(function(id){ Object.keys(c).forEach(function(k){ u['solicitudes/' + id + '/' + k] = c[k]; }); });
      return firebase.database().ref().update(u);
    },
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

  /* ---------- comunicados ---------- */
  var conLigas = function(t){ return esc(t).replace(/(https?:\/\/[^\s<]*[^\s<.,;:!?)])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>'); };
  var avisoHTML = function(a, quitar){ return '<li><h3>' + esc(a.titulo) + '</h3><p>' + conLigas(a.texto) + '</p><p class="aviso-pie"><time>' + momento(a.creado) + '</time>' + (quitar ? '<button type="button" class="suave" data-quitar="' + esc(a.id) + '">Quitar</button>' : '') + '</p></li>'; };

  /* ---------- conversación del caso ---------- */
  function chat(x, ms, soyCoord, yo){
    return '<div class="chat"><ul class="chat-hilo" data-hilo="' + esc(x.id) + '">' + hilo(x, ms, soyCoord, yo) + '</ul>'
      + (cerrada(x) ? '<p class="chat-fin">Caso cerrado</p>'
        : '<form class="chat-form" data-id="' + esc(x.id) + '"><label class="campo"><span>' + (soyCoord ? 'Mensaje al alumno' : 'Mensaje a coordinación') + '</span><textarea name="mensaje" rows="2" maxlength="1500" required></textarea></label><button>Enviar</button></form>') + '</div>';
  }
  function hilo(x, ms, soyCoord, yo){
    return (ms || []).map(function(m){
      var coord = m.de === 'coord', mio = soyCoord ? (coord && m.autor === yo) : !coord;
      var quien = mio ? 'Tú' : coord ? (soyCoord ? (NOMBRES[m.autor] || 'Coordinación') : 'Coordinación') : (x.nombre || 'Alumno');
      return '<li class="msg' + (mio ? ' mio' : '') + (coord ? ' coord' : '') + '"><span>' + esc(quien) + ' · ' + momento(m.creado) + '</span><p>' + esc(m.texto) + '</p></li>';
    }).join('');
  }
  var escribiendo = function(){ var a = document.activeElement; return !!a && a.name === 'mensaje' && a.value !== ''; };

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
        if(c[2] === 'materia'){
          var sems = {}; MATERIAS.forEach(function(m){ (sems[m[2]] = sems[m[2]] || []).push(m); });
          return '<label class="campo" for="' + id + '"><span>' + esc(c[1]) + '</span><select id="' + id + '" name="materia_sel"' + req + '><option value="">Elige</option>'
            + Object.keys(sems).map(function(n){ return '<optgroup label="Semestre ' + n + '">' + sems[n].map(function(m){ return '<option>' + esc(etiqueta(m)) + '</option>'; }).join('') + '</optgroup>'; }).join('')
            + '<optgroup label="Otras">' + FUERA.map(function(o){ return '<option>' + esc(o) + '</option>'; }).join('') + '<option value="otra">Otra</option></optgroup></select></label>'
            + '<label class="campo" for="c-materia-otra" id="l-materia-otra" hidden><span>¿Cuál materia?</span><input id="c-materia-otra" name="materia" maxlength="160"></label>';
        }
        if(c[2] === 'check') return '<label class="marca"><input type="checkbox" name="' + c[0] + '"' + req + '> ' + esc(c[1]) + '</label>';
        var ctl = c[2] === 'select' ? '<select id="' + id + '" name="' + c[0] + '"' + req + '><option value="">Elige</option>' + c[3].map(function(o){ return '<option>' + esc(o) + '</option>'; }).join('') + '</select>'
          : c[2] === 'area' ? '<textarea id="' + id + '" name="' + c[0] + '" rows="4" maxlength="1500"' + req + '></textarea>'
          : '<input id="' + id + '" name="' + c[0] + '" maxlength="160"' + req + '>';
        return '<label class="campo" for="' + id + '"><span>' + esc(c[1]) + '</span>' + ctl + '</label>';
      }).join('') + (tipo.value === 'sobrecupo' ? '<p class="nota">El sobrecupo es una petición: coordinación revisa si es factible abrir un lugar más en ese grupo.</p>' : '') + (tipo.value === 'baja' ? '<p class="nota">Baja por salud: envía antes el comprobante médico a <a href="mailto:ldg.crgs@udem.edu">ldg.crgs@udem.edu</a>. No lo adjuntes aquí.</p>' : '');
    }
    tipo.addEventListener('change', pintaCampos); pintaCampos();
    campos.addEventListener('change', function(ev){
      if(ev.target.name !== 'materia_sel') return;
      var otra = ev.target.value === 'otra', l = $('l-materia-otra');
      l.hidden = !otra; form.elements.materia.required = otra; if(otra) form.elements.materia.focus();
    });
    form.addEventListener('submit', function(ev){
      ev.preventDefault();
      var d = {};
      TIPOS[tipo.value].campos.forEach(function(c){
        if(c[2] === 'check') return;
        var v = c[2] === 'materia' ? (form.elements.materia_sel.value === 'otra' ? form.elements.materia.value : form.elements.materia_sel.value) : form.elements[c[0]].value;
        if(v.trim()) d[c[0]] = v.trim();
      });
      var boton = form.querySelector('button'); boton.disabled = true; aviso.textContent = '';
      var archivo = form.imagen && form.imagen.files[0], malaImagen = false;
      (archivo ? achicar(archivo).catch(function(e){ malaImagen = true; throw e; }) : Promise.resolve(null)).then(function(img){
        return store.crear({ uid: u.uid, correo: u.email, nombre: form.nombre.value.trim(), matricula: form.matricula.value.trim(), semestre: form.semestre.value, tipo: tipo.value, datos: d, estado: 'recibida', creado: new Date().toISOString() }, img); })
        .then(function(){ var n = form.nombre.value, m = form.matricula.value, s = form.semestre.value, t = tipo.value; form.reset(); form.nombre.value = n; form.matricula.value = m; form.semestre.value = s; tipo.value = t; pintaCampos(); aviso.textContent = 'Solicitud enviada.'; $('sol-mias').scrollIntoView({ behavior: 'smooth' }); })
        .catch(function(){ aviso.textContent = malaImagen ? 'No se pudo leer esa imagen. Usa un JPG o PNG.' : 'No se pudo enviar. Inténtalo de nuevo.'; })
        .then(function(){ boton.disabled = false; });
    });
    store.cierre(function(c){ var a = $('sec-nueva'), b = $('sec-cerrado'); if(a) a.hidden = c; if(b) b.hidden = !c; });
    store.avisos(function(as){ var sec = $('avisos'); if(!sec) return; sec.hidden = !as.length; $('avisos-lista').innerHTML = as.map(function(a){ return avisoHTML(a, false); }).join(''); });
    var abiertas = {}, mias = [], hilos = {}, oyendo = {}, caja = $('sol-lista');
    caja.addEventListener('toggle', function(ev){ var d = ev.target; if(d.dataset && d.dataset.id) abiertas[d.dataset.id] = d.open; }, true);
    function pintaLista(){
      /* si está escribiendo, solo se refrescan los hilos para no borrarle el mensaje */
      if(escribiendo() && caja.contains(document.activeElement)){
        caja.querySelectorAll('[data-hilo]').forEach(function(ul){ var x = mias.filter(function(y){ return y.id === ul.dataset.hilo; })[0]; if(x) ul.innerHTML = hilo(x, hilos[x.id], false); });
        return;
      }
      caja.innerHTML = mias.length ? mias.map(function(x){
        var ms = hilos[x.id] || [], ult = ms[ms.length - 1];
        return '<li><details data-id="' + esc(x.id) + '"' + (abiertas[x.id] ? ' open' : '') + '><summary class="sol-c">' + chip(x.estado) + '<b>' + esc((TIPOS[x.tipo] || {}).nombre || x.tipo) + '</b><span>' + esc((x.datos || {}).materia || (x.datos || {}).asunto || '') + '</span><time>' + momento(x.creado) + '</time></summary>'
          + '<div class="sol-det">' + datos(x) + chat(x, ms, false) + '</div></details>'
          + (ult && ult.de === 'coord' ? '<div class="sol-resp"><span>Coordinación · ' + momento(ult.creado) + '</span><p>' + esc(ult.texto) + '</p></div>' : '') + '</li>'; }).join('') : '<li class="vacio">Aún no has enviado ninguna.</li>';
    }
    caja.addEventListener('submit', function(ev){
      var f = ev.target; if(!f.classList.contains('chat-form')) return;
      ev.preventDefault();
      var t = f.mensaje.value.trim(), b = f.querySelector('button'); if(!t) return;
      b.disabled = true;
      store.decir(f.dataset.id, { de: 'alumno', uid: u.uid, texto: t, creado: new Date().toISOString() })
        .then(function(){ f.mensaje.value = ''; pintaLista(); })
        .catch(function(){ alert('No se pudo enviar el mensaje.'); })
        .then(function(){ b.disabled = false; });
    });
    store.mias(u, function(xs){
      mias = xs;
      xs.forEach(function(x){ if(!oyendo[x.id]){ oyendo[x.id] = 1; store.mensajes(x.id, function(ms){ hilos[x.id] = ms; pintaLista(); }); } });
      pintaLista();
    }, function(){ $('sol-lista').innerHTML = '<li class="vacio">No se pudieron cargar tus solicitudes.</li>'; });
  }

  /* ---------- coordinación ---------- */
  function admin(u){
    $('quien').textContent = u.email;
    var caja = $('adm');
    if(!esAdmin(u)){ caja.innerHTML = '<p class="vacio">Esta vista es de la coordinación del programa.</p>'; return; }
    var todas = [], fEstado = 'abiertas', fTipo = '', fResp = '', abierta = null, agrupa = 'materia', gs = [], msgs = {}, fMat = '', fMatT = '', fAl = '', fAlT = '', fViejo = false, turnos = null, fTurno = '', fTurnoT = '', verPanel = true, imgs = {}, notas = {}, yo = (u.email || '').toLowerCase();
    var pasaResp = function(x){ return !fResp || (fResp === '-' ? !x.responsable : x.responsable === fResp); };
    /* el alumno escribió y nadie de coordinación le ha contestado */
    var espera = function(x){ var ms = msgs[x.id] || [], ult = ms[ms.length - 1]; return !!ult && ult.de === 'alumno' && !cerrada(x); };
    var quienEs = function(x){ return String(x.matricula || x.correo || x.nombre || '').trim().toLowerCase(); };
    /* por atender: le toca a coordinación; «Con respuesta» espera al alumno y no cuenta aquí, aunque su conversación siga abierta */
    var abiertaX = function(x){ return x.estado === 'recibida' || x.estado === 'revision'; };
    var esVieja = function(x){ return abiertaX(x) && Date.now() - new Date(x.creado).getTime() > 3 * 864e5; };
    var turnoDe = function(x){ return turnos && turnos.alumnos ? turnos.alumnos[String(x.correo || '').trim().toLowerCase().replace(/\./g, ',')] || '' : ''; };
    var pasaFoco = function(x){ return (!fTurno || turnoDe(x) === fTurno) && (!fMat || materiaDe(x).k === fMat) && (!fAl || quienEs(x) === fAl) && (!fViejo || esVieja(x)); };
    var pasa = function(x){ return pasaFoco(x) && (!fTipo || x.tipo === fTipo) && pasaResp(x) && (fEstado === 'todas' || (fEstado === 'espera' ? espera(x) : fEstado === 'abiertas' ? abiertaX(x) : x.estado === fEstado)); };
    /* grupos de la lista: por materia o por tipo, los más cargados primero */
    function grupos(xs){
      if(!agrupa) return [{ t: '', xs: xs }];
      var por = {}, orden = [];
      xs.forEach(function(x){
        var g = agrupa === 'tipo' ? { k: x.tipo, t: (TIPOS[x.tipo] || {}).nombre || x.tipo } : materiaDe(x);
        if(!por[g.k]){ por[g.k] = { t: g.t, xs: [] }; orden.push(g.k); }
        por[g.k].xs.push(x);
      });
      return orden.map(function(k){ return por[k]; }).sort(function(a, b){ return b.xs.length - a.xs.length; });
    }
    /* resumen: qué falta, qué ya quedó y qué se repite; cada cifra filtra la lista de abajo */
    function panel(){
      var ab = todas.filter(abiertaX), nAb = ab.length, total = todas.length, nCer = total - nAb;
      var viejo = ab.reduce(function(m, x){ return !m || x.creado < m ? x.creado : m; }, '');
      var dias = viejo ? Math.max(0, Math.floor((Date.now() - new Date(viejo).getTime()) / 864e5)) : 0;
      var est = {}, mat = {}, al = {}, tip = {}, res = {};
      Object.keys(ESTADOS).forEach(function(k){ est[k] = 0; });
      Object.keys(TIPOS).forEach(function(k){ tip[k] = { k: k, t: TIPOS[k].nombre, ab: 0, ce: 0 }; });
      ADMINS.concat('-').forEach(function(c){ res[c] = { k: c, t: NOMBRES[c] || 'Sin responsable', ab: 0, ce: 0 }; });
      todas.forEach(function(x){
        var g = materiaDe(x), m = mat[g.k] || (mat[g.k] = { k: g.k, t: g.t, ab: 0, ce: 0 }), si = abiertaX(x), c = si ? 'ab' : 'ce';
        est[x.estado] = (est[x.estado] || 0) + 1; m[c]++;
        if(tip[x.tipo]) tip[x.tipo][c]++;
        (res[x.responsable] || res['-'])[c]++;
        if(!si) return;
        var q = quienEs(x), a = al[q] || (al[q] = { k: q, t: x.nombre, n: 0, ll: {}, dup: 0 });
        a.n++; var ll = x.tipo + '|' + g.k; if(a.ll[ll]) a.dup++; a.ll[ll] = 1;
      });
      var vals = function(o){ return Object.keys(o).map(function(k){ return o[k]; }); };
      var porAb = function(a, b){ return b.ab - a.ab || b.ce - a.ce; };
      var ms = vals(mat).filter(function(m){ return m.k && m.ab + m.ce > 1; }).sort(porAb).slice(0, 6);
      var ts = vals(tip).filter(function(m){ return m.ab + m.ce; }).sort(porAb);
      var rs = vals(res).filter(function(m){ return m.ab + m.ce; }).sort(porAb);
      var as = vals(al).filter(function(a){ return a.n > 1; }).sort(function(a, b){ return b.dup - a.dup || b.n - a.n; });
      var nDup = as.reduce(function(m, a){ return m + a.dup; }, 0);
      /* recibidas por día, últimas dos semanas */
      var porDia = {}, tira = [], hoy = new Date(); hoy.setHours(0, 0, 0, 0);
      todas.forEach(function(x){ var k = new Date(x.creado).toDateString(); porDia[k] = (porDia[k] || 0) + 1; });
      for(var d = 13; d >= 0; d--){ var f = new Date(hoy); f.setDate(f.getDate() - d); tira.push({ n: porDia[f.toDateString()] || 0, t: f.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace('.', '') }); }
      var topeDia = tira.reduce(function(m, x){ return Math.max(m, x.n); }, 1);
      /* filas con barra: por atender y atendidas, a la misma escala dentro de cada mosaico */
      var filas = function(xs, attr){
        var tope = xs.reduce(function(m, x){ return Math.max(m, x.ab + x.ce); }, 1), pct = function(v){ return (v / tope * 100).toFixed(1) + '%'; };
        return '<ul class="bt-filas">' + xs.map(function(m){
          return '<li><button type="button" class="bt-fila" ' + attr + '="' + esc(m.k) + '" data-rot="' + esc(m.t) + '" title="' + esc(m.t) + ': ' + m.ab + ' por atender, ' + m.ce + ' atendidas"><span class="b-t">' + esc(m.t) + '</span><span class="b-v"><b>' + m.ab + '</b> / ' + (m.ab + m.ce) + '</span>'
            + '<span class="b-p">' + (m.ab ? '<i class="m-ab" style="width:' + pct(m.ab) + '"></i>' : '') + (m.ce ? '<i class="m-ce" style="width:' + pct(m.ce) + '"></i>' : '') + '</span></button></li>'; }).join('') + '</ul>';
      };
      var ley = '<p class="bt-ley"><span><i class="m-ab"></i>Por atender</span><span><i class="m-ce"></i>Atendidas</span></p>';
      var ks = Object.keys(ESTADOS).filter(function(k){ return est[k]; });
      var nEsp = todas.filter(espera).length, nSin = ab.filter(function(x){ return !x.responsable; }).length, nVie = ab.filter(esVieja).length;
      var inic = function(t){ return String(t || '').trim().split(/\s+/).slice(0, 2).map(function(w){ return w.charAt(0); }).join('').toUpperCase(); };
      var tHTML = '';
      if(turnos && turnos.turnos){
        var zona = { timeZone: 'America/Monterrey' }, ahora = Date.now(), porK = {};
        var hora = function(ms){ return new Date(ms).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: zona.timeZone }); };
        var fecha = function(ms){ return new Date(ms).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', timeZone: zona.timeZone }).replace(/[.,]/g, '').replace(/ de /g, ' '); };
        var tk = Object.keys(turnos.turnos).map(function(k){ var t = turnos.turnos[k]; return porK[k] = { k: k, ini: new Date(t.ini).getTime(), fin: new Date(t.fin).getTime(), n: t.n || 0, casos: 0, als: {} }; }).sort(function(a, b){ return a.ini - b.ini || a.fin - b.fin; });
        todas.forEach(function(x){ var t = porK[turnoDe(x)]; if(t && x.estado !== 'duplicada'){ t.casos++; t.als[quienEs(x)] = 1; } });
        tk.forEach(function(t){ t.na = Object.keys(t.als).length; t.rango = hora(t.ini) + '–' + hora(t.fin); t.rot = fecha(t.ini) + ' · ' + t.rango; });
        var suma = function(xs, f){ return xs.reduce(function(m, x){ return m + f(x); }, 0); }, pl = function(n, a, b){ return n + ' ' + (n === 1 ? a : b); };
        var ya = tk.filter(function(t){ return t.ini <= ahora; }), totAl = suma(tk, function(t){ return t.n; }), yaAl = suma(ya, function(t){ return t.n; }), yaCasos = suma(ya, function(t){ return t.casos; }), yaNa = suma(ya, function(t){ return t.na; });
        var curso = tk.filter(function(t){ return t.ini <= ahora && ahora < t.fin; }), sigue = tk.filter(function(t){ return t.ini > ahora; })[0], tope = tk.reduce(function(m, t){ return Math.max(m, t.n); }, 1);
        var dds = [], dAct = null;
        tk.forEach(function(t){ var f = fecha(t.ini); if(!dAct || dAct.f !== f){ dAct = { f: f, ts: [] }; dds.push(dAct); } dAct.ts.push(t); });
        var linea = function(et, t){ return '<li><span>' + et + '</span><b>' + esc(t.rot) + '</b><em>' + pl(t.n, 'alumno', 'alumnos') + ' · ' + pl(t.casos, 'caso', 'casos') + '</em></li>'; };
        tHTML = '<div class="bt bt-4 bt-turnos"><h3>Turnos de inscripción</h3><div class="tu">'
          + '<div class="tu-izq"><p class="tu-pct">' + (totAl ? Math.round(yaAl / totAl * 100) : 0) + '<span>%</span></p><p class="tu-sub">ya tuvo turno para hacer horario · ' + yaAl + ' de ' + totAl + '</p>'
          + '<p class="tu-sub">De esos ' + yaAl + ', llegaron <b>' + pl(yaCasos, 'caso', 'casos') + '</b> de <b>' + pl(yaNa, 'alumno', 'alumnos') + '</b>' + (yaAl ? ' (' + Math.round(yaNa / yaAl * 100) + '%)' : '') + '</p>'
          + '<ul class="tu-avisos">' + (curso.length ? curso.map(function(t){ return linea('Ahora', t); }).join('') : '<li><span>Ahora</span><b>Sin turnos abriendo</b></li>') + (sigue ? linea('Sigue', sigue) : '') + '</ul></div>'
          + '<div class="tu-der"><div class="tu-dias">' + dds.map(function(d){ return '<div class="tu-dia" style="flex:' + d.ts.length + ' 1 0"><div class="tu-barras">' + d.ts.map(function(t){
              var txt = t.rot + ' · ' + pl(t.n, 'alumno', 'alumnos') + ' · ' + pl(t.casos, 'caso', 'casos');
              return '<button type="button" class="tu-b' + (t.ini > ahora ? ' tu-fut' : '') + (t.ini <= ahora && ahora < t.fin ? ' tu-hoy' : '') + '" data-tu="' + esc(t.k) + '" data-rot="' + esc(t.rot) + '" data-dia="' + esc(txt) + '" title="' + esc(txt) + '" aria-label="' + esc(txt) + '" style="height:' + (12 + t.n / tope * 88).toFixed(0) + '%">' + (t.na ? '<i style="height:' + Math.min(100, t.na / (t.n || 1) * 100).toFixed(0) + '%"></i>' : '') + '</button>'; }).join('') + '</div><p>' + esc(d.f) + '</p></div>'; }).join('') + '</div>'
          + '<p class="tira-pie"><span class="bt-ley"><span><i class="m-ce"></i>Alumnos del turno</span><span><i class="m-ab"></i>Con solicitud</span></span><span class="tira-rot" data-base=""></span></p></div></div></div>';
      }
      return '<details class="panel"' + (verPanel ? ' open' : '') + '><summary><b>Resumen</b></summary><div class="bento">' + tHTML
        + '<div class="bt bt-hero"><div class="bt-top"><p class="bt-hola">Hola, <span>Coordinación LDG</span></p>'
          + '<div class="bt-der"><p class="bt-rot">Por atender</p><button type="button" class="bt-num" data-e="abiertas">' + nAb + '</button><p class="bt-mini">de ' + total + ' · <b>' + (total ? Math.round(nCer / total * 100) : 0) + '%</b> atendidas</p></div></div>'
          + '<div class="tira">' + tira.map(function(x){ return '<i data-dia="' + esc(x.t + ' · ' + x.n + (x.n === 1 ? ' recibida' : ' recibidas')) + '" title="' + esc(x.t + ': ' + x.n) + '" style="height:' + (x.n ? 14 + x.n / topeDia * 86 : 4).toFixed(0) + '%;opacity:' + (x.n ? (.4 + x.n / topeDia * .6).toFixed(2) : .25) + '"></i>'; }).join('') + '</div>'
          + '<p class="tira-pie"><span>' + esc(tira[0].t) + '</span><span class="tira-rot" data-base="Recibidas por día">Recibidas por día</span><span>Hoy</span></p></div>'
        + '<div class="bt bt-est"><h3>Estados</h3><p class="bt-cifra">' + total + '</p>'
          + '<div class="seg">' + ks.map(function(k){ return '<button type="button" class="s-' + k + '" data-e="' + k + '" style="flex:' + est[k] + ' 1 0" title="' + esc(ESTADOS[k]) + ': ' + est[k] + '" aria-label="' + esc(ESTADOS[k]) + ': ' + est[k] + '"></button>'; }).join('') + '</div>'
          + '<ul class="seg-ley">' + ks.map(function(k){ return '<li><button type="button" class="seg-b" data-e="' + k + '"><i class="s-' + k + '"></i><span>' + esc(ESTADOS[k]) + '</span><b>' + est[k] + '</b></button></li>'; }).join('') + '</ul></div>'
        + '<div class="bt bt-acento"><h3>Requieren acción</h3>'
          + '<button type="button" class="ac-num" data-e="espera">' + nEsp + '</button><p class="ac-rot">' + (nEsp === 1 ? 'mensaje sin responder' : 'mensajes sin responder') + '</p>'
          + '<ul class="ac-lista"><li><button type="button" class="ac-fila" data-r="-"><span>Sin responsable</span><b>' + nSin + '</b></button></li>'
          + '<li><button type="button" class="ac-fila" data-v="1"><span>Más de 3 días esperando</span><b>' + nVie + '</b></button></li>'
          + '<li><span class="ac-fila"><span>Posibles duplicadas</span><b>' + nDup + '</b></span></li>'
          + '<li><span class="ac-fila"><span>La más antigua</span><b>' + (nAb ? dias + (dias === 1 ? ' día' : ' días') : '—') + '</b></span></li></ul></div>'
        + '<div class="bt"><h3>Por tipo</h3>' + (ts.length ? ley + filas(ts, 'data-t') : '<p class="vacio">Sin solicitudes.</p>') + '</div>'
        + '<div class="bt bt-2"><h3>Materias que más se repiten</h3>' + (ms.length ? filas(ms, 'data-m') : '<p class="vacio">Ninguna materia se repite.</p>') + '</div>'
        + '<div class="bt bt-4"><h3>Alumnos con varias por atender</h3>'
          + (as.length ? '<ul class="bt-gente">' + as.slice(0, 5).map(function(a){ return '<li><button type="button" class="bt-persona" data-a="' + esc(a.k) + '" data-rot="' + esc(a.t) + '"><i>' + esc(inic(a.t)) + '</i><span class="g-t"><b>' + esc(a.t) + '</b><small' + (a.dup ? ' class="dup"' : '') + '>' + (a.dup ? 'Misma materia y tipo' : 'Asuntos distintos') + '</small></span><span class="g-n">' + a.n + '</span></button></li>'; }).join('') + '</ul>' : '<p class="vacio">Nadie tiene más de una por atender.</p>')
        + '</div></div></details>';
    }
    function pinta(){
      var n = function(f){ return todas.filter(function(x){ return pasaFoco(x) && (!fTipo || x.tipo === fTipo) && pasaResp(x) && f(x); }).length; };
      var tabs = [['abiertas','Por atender', n(abiertaX)], ['espera','Sin responder', n(espera)]].concat(Object.keys(ESTADOS).map(function(k){ return [k, ESTADOS[k], n(function(x){ return x.estado === k; })]; })).concat([['todas','Todas', n(function(){ return true; })]]);
      var xs = todas.filter(pasa);
      caja.innerHTML = panel() + (fMat || fAl || fViejo || fTurno ? '<p class="foco">' + (fTurno ? '<button type="button" class="suave" data-quita="t" aria-label="Quitar filtro de turno">Turno ' + esc(fTurnoT) + ' ×</button>' : '') + (fViejo ? '<button type="button" class="suave" data-quita="v" aria-label="Quitar filtro de antigüedad">Más de 3 días ×</button>' : '') + (fMat ? '<button type="button" class="suave" data-quita="m" aria-label="Quitar filtro de materia">' + esc(fMatT) + ' ×</button>' : '') + (fAl ? '<button type="button" class="suave" data-quita="a" aria-label="Quitar filtro de alumno">' + esc(fAlT) + ' ×</button>' : '') + '</p>' : '') + '<div class="adm-barra"><div class="adm-tabs" role="group" aria-label="Filtrar por estado">' + tabs.map(function(t){ return '<button type="button" data-e="' + t[0] + '" aria-pressed="' + (fEstado === t[0]) + '">' + esc(t[1]) + '<span>' + t[2] + '</span></button>'; }).join('') + '</div>'
        + '<label class="campo en-linea"><span>Tipo</span><select id="adm-tipo"><option value="">Todos</option>' + Object.keys(TIPOS).map(function(k){ return '<option value="' + k + '"' + (fTipo === k ? ' selected' : '') + '>' + esc(TIPOS[k].nombre) + '</option>'; }).join('') + '</select></label>'
        + '<label class="campo en-linea"><span>Responsable</span><select id="adm-resp"><option value="">Todos</option><option value="' + esc(yo) + '"' + (fResp === yo ? ' selected' : '') + '>Yo</option><option value="-"' + (fResp === '-' ? ' selected' : '') + '>Sin responsable</option>' + ADMINS.filter(function(c){ return c !== yo; }).map(function(c){ return '<option value="' + c + '"' + (fResp === c ? ' selected' : '') + '>' + esc(NOMBRES[c]) + '</option>'; }).join('') + '</select></label>'
        + '<label class="campo en-linea"><span>Agrupar</span><select id="adm-grupo"><option value="materia"' + (agrupa === 'materia' ? ' selected' : '') + '>Por materia</option><option value="tipo"' + (agrupa === 'tipo' ? ' selected' : '') + '>Por tipo</option><option value=""' + (!agrupa ? ' selected' : '') + '>Sin agrupar</option></select></label>'
        + '<button type="button" class="suave" id="adm-csv">Descargar CSV</button></div>'
        + (xs.length ? (gs = grupos(xs)).map(function(g, i){ return (g.t ? '<div class="adm-cab"><h3 class="adm-grupo">' + esc(g.t) + '<span>' + g.xs.length + '</span></h3>'
              + '<form class="adm-lote" data-g="' + i + '"><select name="estado" aria-label="Estado para todo el grupo"><option value="">Estado</option>' + Object.keys(ESTADOS).map(function(k){ return '<option value="' + k + '">' + esc(ESTADOS[k]) + '</option>'; }).join('') + '</select>'
              + '<select name="responsable" aria-label="Responsable para todo el grupo"><option value="">Responsable</option>' + ADMINS.map(function(c){ return '<option value="' + c + '">' + esc(NOMBRES[c]) + '</option>'; }).join('') + '<option value="-">Sin responsable</option></select>'
              + '<button class="suave">Aplicar a ' + (g.xs.length === 1 ? 'esta' : 'las ' + g.xs.length) + '</button></form></div>' : '') + '<ul class="adm-lista">' + g.xs.map(function(x){
            var ab = abierta === x.id;
            return '<li class="' + (ab ? 'abierta' : '') + '"><button type="button" class="adm-fila" data-id="' + esc(x.id) + '" aria-expanded="' + ab + '">' + chip(x.estado) + '<b>' + esc(x.nombre) + (espera(x) ? '<i class="punto" role="img" aria-label="Mensaje sin responder"></i>' : '') + '</b><span>' + esc(x.matricula) + '</span><span>' + esc((TIPOS[x.tipo] || {}).nombre || x.tipo) + ' · ' + esc((x.datos || {}).materia || (x.datos || {}).asunto || '') + '</span><span class="resp' + (x.responsable ? '' : ' sin') + '">' + esc(x.responsable ? (NOMBRES[x.responsable] || x.responsable) : 'Sin responsable') + '</span><time>' + momento(x.creado) + '</time></button>'
              + (ab ? '<div class="adm-det"><dl class="pares"><div><dt>Correo</dt><dd><a href="mailto:' + esc(x.correo) + '">' + esc(x.correo) + '</a></dd></div><div><dt>Semestre</dt><dd>' + esc(x.semestre || '') + '</dd></div></dl>' + datos(x)
                + (x.adjunto ? '<p class="adm-adj" data-adj="' + esc(x.id) + '">' + (imgs[x.id] ? '<img src="' + esc(imgs[x.id]) + '" alt="Imagen adjunta">' : '') + '</p>' : '')
                + chat(x, msgs[x.id], true, yo)
                + '<form class="adm-form" data-id="' + esc(x.id) + '"><label class="campo"><span>Estado</span><select name="estado">' + Object.keys(ESTADOS).filter(function(k){ return k !== 'duplicada'; }).map(function(k){ return '<option value="' + k + '"' + (x.estado === k ? ' selected' : '') + '>' + esc(ESTADOS[k]) + '</option>'; }).join('') + '</select></label>'
                + '<label class="campo"><span>Responsable</span><select name="responsable"><option value="">Sin responsable</option>' + ADMINS.map(function(c){ return '<option value="' + c + '"' + ((x.responsable || yo) === c ? ' selected' : '') + '>' + esc(NOMBRES[c]) + '</option>'; }).join('') + '</select></label>'
                + '<label class="casilla"><input type="checkbox" name="duplicada"' + (x.estado === 'duplicada' ? ' checked' : '') + '><span>Duplicada: se cancela por duplicada</span></label>'
                + '<label class="campo"><span>Nota interna</span><textarea name="nota" rows="3" maxlength="1500">' + esc(notas[x.id] || '') + '</textarea></label>'
                + '<p class="adm-pie"><button>Guardar</button>' + (x.atendio ? '<span>Última atención: ' + esc(x.atendio) + ' · ' + momento(x.actualizado) + '</span>' : '') + '</p></form></div>' : '') + '</li>'; }).join('') + '</ul>'; }).join('')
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
      if(t.closest('.panel')){ fMat = fAl = fResp = fTipo = fTurno = ''; fViejo = false; abierta = null; }
      if(t.dataset.e){ fEstado = t.dataset.e; abierta = null; pinta(); }
      else if(t.dataset.r){ fResp = t.dataset.r; fEstado = 'abiertas'; pinta(); }
      else if(t.dataset.t){ fTipo = t.dataset.t; fEstado = 'todas'; pinta(); }
      else if(t.dataset.tu){ fTurno = t.dataset.tu; fTurnoT = t.dataset.rot; fEstado = 'todas'; pinta(); }
      else if(t.dataset.v){ fViejo = true; fEstado = 'abiertas'; pinta(); }
      else if(t.dataset.m){ fMat = t.dataset.m; fMatT = t.dataset.rot; fEstado = 'todas'; pinta(); }
      else if(t.dataset.a){ fAl = t.dataset.a; fAlT = t.dataset.rot; fEstado = 'abiertas'; agrupa = ''; pinta(); }
      else if(t.dataset.quita){ if(t.dataset.quita === 'm') fMat = ''; else if(t.dataset.quita === 't') fTurno = ''; else if(t.dataset.quita === 'v') fViejo = false; else fAl = ''; pinta(); }
      else if(t.classList.contains('adm-fila')){ abierta = abierta === t.dataset.id ? null : t.dataset.id; pinta(); }
      else if(t.id === 'adm-csv') csv(todas.filter(pasa), notas);
    });
    caja.addEventListener('mouseover', function(ev){ var b = ev.target.closest && ev.target.closest('[data-dia]'); [].forEach.call(caja.querySelectorAll('.tira-rot'), function(r){ r.textContent = b && r.closest('.bt').contains(b) ? b.dataset.dia : r.dataset.base; }); });
    caja.addEventListener('toggle', function(ev){ if(ev.target.classList && ev.target.classList.contains('panel')) verPanel = ev.target.open; }, true);
    caja.addEventListener('change', function(ev){ if(ev.target.id === 'adm-tipo'){ fTipo = ev.target.value; pinta(); } else if(ev.target.id === 'adm-grupo'){ agrupa = ev.target.value; pinta(); } else if(ev.target.id === 'adm-resp'){ fResp = ev.target.value; abierta = null; pinta(); } });
    caja.addEventListener('submit', function(ev){
      ev.preventDefault(); var f = ev.target;
      if(f.classList.contains('chat-form')){
        var t = f.mensaje.value.trim(), b = f.querySelector('button'); if(!t) return;
        b.disabled = true;
        store.decir(f.dataset.id, { de: 'coord', uid: u.uid, autor: yo, texto: t, creado: new Date().toISOString() })
          .then(function(){ f.mensaje.value = ''; pinta(); })
          .catch(function(){ alert('No se pudo enviar el mensaje.'); b.disabled = false; });
        return;
      }
      if(f.classList.contains('adm-lote')){
        var g = gs[+f.dataset.g], c = {};
        if(f.estado.value) c.estado = f.estado.value;
        if(f.responsable.value) c.responsable = f.responsable.value === '-' ? null : f.responsable.value;
        if(!g || !Object.keys(c).length) return;
        var que = [c.estado ? 'estado «' + ESTADOS[c.estado] + '»' : '', 'responsable' in c ? 'responsable «' + (c.responsable ? NOMBRES[c.responsable] : 'Sin responsable') + '»' : ''].filter(Boolean).join(' y ');
        if(!confirm('¿Poner ' + que + ' a ' + (g.xs.length === 1 ? 'la solicitud' : 'las ' + g.xs.length + ' solicitudes') + ' de «' + g.t + '»?')) return;
        c.atendio = u.email; c.actualizado = new Date().toISOString();
        store.lote(g.xs.map(function(x){ return x.id; }), c).catch(function(){ alert('No se pudo guardar.'); });
        return;
      }
      store.actualizar(f.dataset.id, { estado: f.duplicada.checked ? 'duplicada' : f.estado.value, responsable: f.responsable.value || null, atendio: u.email, actualizado: new Date().toISOString() }, f.nota.value.trim())
        .catch(function(){ alert('No se pudo guardar.'); });
    });
    var ocupado = function(){ var a = document.activeElement; return !!a && caja.contains(a) && /^(nota|mensaje)$/.test(a.name || ''); };
    var cajaAv = $('adm-avisos');
    if(cajaAv){
      cajaAv.innerHTML = '<details class="adm-av"><summary><b>Comunicados</b><span id="av-n"></span></summary>'
        + '<form id="av-form"><label class="campo" for="av-titulo"><span>Título</span><input id="av-titulo" name="titulo" maxlength="120" required></label>'
        + '<label class="campo" for="av-texto"><span>Texto</span><textarea id="av-texto" name="texto" rows="4" maxlength="1500" required></textarea></label><p class="adm-pie"><button>Publicar</button></p></form>'
        + '<ul id="av-lista" class="avisos"></ul></details>'
        + '<p class="adm-cierre"><span id="ci-estado"></span><button type="button" class="suave" id="ci-boton"></button></p>';
      var cerrado = false;
      store.cierre(function(c){ cerrado = c; $('ci-estado').textContent = c ? 'Formulario cerrado: no entran solicitudes nuevas' : 'Formulario abierto'; $('ci-boton').textContent = c ? 'Abrir formulario' : 'Cerrar formulario'; });
      $('ci-boton').addEventListener('click', function(){ if(confirm(cerrado ? '¿Abrir el formulario? Los alumnos podrán enviar solicitudes nuevas.' : '¿Cerrar el formulario? Los alumnos ya no podrán enviar solicitudes nuevas; las enviadas siguen su curso.')) store.cierreFijar(!cerrado).catch(function(){ alert('No se pudo cambiar. Revisa tu sesión.'); }); });
      store.avisos(function(as){ $('av-n').textContent = as.length || ''; $('av-lista').innerHTML = as.map(function(a){ return avisoHTML(a, true); }).join(''); });
      cajaAv.addEventListener('submit', function(ev){
        ev.preventDefault(); var f = ev.target, b = f.querySelector('button'); b.disabled = true;
        store.avisoCrear({ titulo: f.titulo.value.trim(), texto: f.texto.value.trim(), autor: yo, creado: new Date().toISOString() })
          .then(function(){ f.reset(); }).catch(function(){ alert('No se pudo publicar.'); }).then(function(){ b.disabled = false; });
      });
      cajaAv.addEventListener('click', function(ev){
        var t = ev.target.closest('[data-quitar]'); if(!t || !confirm('¿Quitar este comunicado? Los alumnos dejarán de verlo.')) return;
        store.avisoQuitar(t.dataset.quitar).catch(function(){ alert('No se pudo quitar.'); });
      });
    }
    store.turnos(function(t){ turnos = t; if(!ocupado()) pinta(); });
    store.notas(function(ns){ notas = ns; if(!ocupado()) pinta(); }, function(){});
    store.mensajesTodos(function(r){
      msgs = r;
      if(!ocupado()) return pinta();
      var ul = caja.querySelector('[data-hilo]'), x = ul && todas.filter(function(y){ return y.id === ul.dataset.hilo; })[0];
      if(x) ul.innerHTML = hilo(x, msgs[x.id], true, yo);
    });
    store.todas(function(xs){ todas = xs; if(!ocupado()) pinta(); }, function(){ caja.innerHTML = '<p class="vacio">No se pudieron cargar las solicitudes. Revisa que las reglas de la base estén publicadas.</p>'; });
  }
  function csv(xs, notas){
    var cols = ['creado','estado','tipo','nombre','matricula','correo','semestre','motivo','asunto','materia','crn','requisito','profesor','clase','beca','detalle','nota','responsable','atendio'];
    var q = function(v){ return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
    var filas = [cols.join(',')].concat(xs.map(function(x){ return cols.map(function(c){ return q(c === 'nota' ? notas[x.id] : c in x ? x[c] : (x.datos || {})[c]); }).join(','); }));
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + filas.join('\n')], { type: 'text/csv' })); a.download = 'solicitudes-ldg.csv'; a.click();
  }

  conSesion($('adm') ? admin : alumno);
})();
