/* Plataforma LDG 2021 → LDVN 2027.
   Con config.js (window.SUPABASE) trabaja contra la base compartida, con cuentas y roles.
   Sin él, usa data.js y guarda las capturas en este navegador. */
const CFG = new URLSearchParams(location.search).has('local') ? null : window.SUPABASE || null;
const LS = 'ldvn-capturas-v1';
const VACIO = { perfil: {}, entregables: {}, candados: [], academia: {}, acredita: {}, dictamen: {}, liderPropuesto: {}, responsable: {}, imparte: {}, curso: {}, ejemplos: {}, juntas: [], profesores: [], miembros: [], pef: [], premios: [], etiquetas: [], matEtq: [], profEtq: [], alcances: {}, proyectos: [], actividades: [], evNotas: [], evPuntos: [], evEncargos: [], evBitacora: [], evPost: [], sugerencias: [] };
const LDG = 'LDG 2021', LDVN = 'LDVN 2027';
const ROLES = { direccion: 'Admin', lider: 'Líder de academia', profesor: 'Profesor', escolares: 'Servicios Escolares', pendiente: 'Sin rol' };

let D = null, S = structuredClone(VACIO), M = {}, A = {};
let sb = null, YO = { rol: 'direccion', academia: null, correo: '', nombre: '' };
let USUARIOS = [], INVITACIONES = [];
let WS_OK = true;   // false mientras la base no tenga las tablas del workshop
let PROY_OK = true, AGENDA_OK = true, ALU_OK = true;   // false mientras la base no tenga esas tablas
let ALC_OK = true;   // false mientras la base no tenga la tabla de alcances por año
let ETQ_OK = true;   // false mientras la base no tenga las tablas de etiquetas
let PREMIOS_OK = true;   // false mientras la base no tenga la tabla de premios
let LISTA_OK = true;   // false mientras la base no tenga la tabla para pasar lista a mano
let ASIS_OK = true;   // false mientras la base no tenga la tabla de asistencia a juntas
let EJ_PROF = true;   // false mientras la tabla de trabajos no tenga la columna del profesor
let SUG_OK = true;    // false mientras la base no tenga la tabla de sugerencias
let PEF_OK = true;    // false mientras la base no tenga la tabla de proyectos PEF
let EVAL_OK = true;   // false mientras la base no tenga las tablas de evaluación del PEF
let POST_OK = true;   // false mientras la base no tenga la tabla de postulaciones a PEF Sobresaliente
let TABLERO = true;   // false mientras la base no tenga las tablas del tablero de profesores

const $ = id => document.getElementById(id);
/* las materias de concentración entraron sin clave oficial: llevan una interna (SC-…) y en pantalla se muestra su área */
const AREAS_SC = { ESP: 'Diseño de Espacios', INT: 'Diseño Interactivo', EST: 'Diseño Estratégico' };
const cv = c => (/^SC-/.test(c) ? AREAS_SC[c.slice(3, 6)] || 'Concentración' : c);
const mats = plan => D.materias.filter(m => m.plan === plan);
const matsVis = () => (VER_LDVN ? D.materias : D.materias.filter(m => m.plan === 'LDG 2021'));   // las materias que se muestran
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const lineas = t => t.split('\n').map(x => x.trim()).filter(Boolean);
const pct = e => e.total ? Math.round(100 * e.cubiertas / e.total) : null;
const claseTipo = t => 't-' + (t === 'Sin equivalencia' ? 'Sin' : t);
const chip = t => `<span class="tipo ${claseTipo(t)}">${esc(t)}</span>`;
function indexar() {
  M = Object.fromEntries(D.materias.map(m => [m.clave, m]));
  A = Object.fromEntries(D.academias.map(a => [a.id, a]));
}

/* ---------- permisos (la base los vuelve a comprobar) ---------- */
const esDireccion = () => YO.rol === 'direccion';
const esDueno = () => esDireccion() && !!YO.dueno;   // quien administra a los usuarios: uno solo, se marca en la base
/* una persona puede tener varias academias; YO.academia es la primera */
const misAcad = () => YO.academias || (YO.academia != null ? [YO.academia] : []);
const esMia = id => id != null && misAcad().includes(id);
const puedeMateria = m => esDireccion() || (YO.rol === 'lider' && esMia(m.academia));
const puedeEntregables = m => puedeMateria(m);   // plan de clase y entregables los captura el líder de la academia; quien imparte sube los trabajos
const puedePlan = m => puedeMateria(m);
const puedeResponsable = () => esDireccion() || YO.rol === 'lider';
const no = ok => (ok ? '' : 'disabled');

/* ---------- carga ---------- */
function cargarLocal() {
  D = window.DATA;
  S = Object.assign(structuredClone(VACIO), JSON.parse(localStorage.getItem(LS) || '{}'));
  for (const m of D.materias) if (m.plan === LDVN) {
    const p = D.academiaPropuesta[m.clave];
    if (m.clave in S.academia) { m.academia = S.academia[m.clave] === '' ? null : +S.academia[m.clave]; m.academiaOrigen = null; }
    else { m.academia = p ? p.academia : null; m.academiaOrigen = p ? p.origen : null; }
  }
  indexar();
}
/* Todas las tablas se piden a la vez, en una sola tanda: antes eran once tandas en fila y la app tardaba el doble en abrir.
   traer() lanza las consultas; armar() acomoda lo que llegó. */
function traer() {
  const t = n => sb.from(n).select('*');
  return Promise.all([t('academias').order('id'), t('materias').order('semestre').order('clave'), t('equivalencias').order('id'), t('entregables').order('id'), t('candados').order('id'), t('responsables'),
    t('imparte'), t('cursos'), t('ejemplos').order('id'), t('juntas').order('fecha'), t('acuerdos').order('id'), t('firmas').order('firmado_en'),
    t('profesores').order('nombre'), t('academia_profesores'), t('pef_proyectos').order('id'), t('premios').order('anio', { ascending: false }).order('id', { ascending: false }),
    t('etiquetas').order('nombre'), t('materia_etiquetas'), t('profesor_etiquetas'), t('alcances'), t('proyectos').order('id'), t('actividades').order('fecha'),
    t('usuarios').order('correo'), t('invitaciones').order('correo'),
    t('pef_notas'), t('pef_puntos'), t('pef_encargos'), t('pef_bitacora').order('id'), t('pef_firmas').order('firmado_en'), t('pef_postulaciones'), t('junta_asistencia').order('entro'), t('sugerencias').order('id', { ascending: false }), t('actividad_alumnos').order('id'), t('workshop'), t('workshop_mesas'), t('oferta'), t('junta_lista').order('entro')]);
}
async function cargarRemoto() { armar(await traer()); }
function armar([ac, ma, eq, en, ca, re, im, cu, ej, ju, acu, fi, pr, mi, pf, pm, et, me, pe, al, py, ag, us, inv, evN, evP, evE, evB, evF, evPo, asi, sug, alu, ws, wsm, of, li]) {
  const err = [ac, ma, eq, en, ca, re].find(x => x.error);
  if (err) throw err.error;
  S = structuredClone(VACIO);
  D = { candados: [], sinMedir: {}, academias: ac.data.map(a => ({ id: a.id, nombre: a.nombre, lider: a.lider, apoyo: a.apoyo, lectura: a.lectura })) };
  for (const a of ac.data) { if (a.dictamen) S.dictamen[a.id] = a.dictamen; if (a.lider_propuesto) S.liderPropuesto[a.id] = a.lider_propuesto; }
  D.materias = ma.data.map(m => {
    if (m.sin_medir) D.sinMedir[m.clave] = m.sin_medir;
    if (m.acredita) S.acredita[m.clave] = m.acredita;
    if (m.perfil_entrada.length || m.perfil_salida.length) S.perfil[m.clave] = { entrada: m.perfil_entrada, salida: m.perfil_salida };
    return { plan: m.plan, clave: m.clave, nombre: m.nombre, semestre: m.semestre, academia: m.academia_id, academiaOrigen: m.academia_origen, objetivo: m.objetivo, unidades: m.unidades, creditos: m.creditos, horas: m.horas, nota: m.nota, fuente: m.fuente,
      temario: m.temario || [], actDocente: m.act_docente || [], actIndep: m.act_independiente || [], evaluacion: m.evaluacion || [], claveOficial: m.clave_oficial || '', temas: m.temas || [] };
  });
  // el orden de la hoja original: primero LDG, luego LDVN
  D.materias.sort((x, y) => (x.plan === y.plan ? 0 : x.plan === LDG ? -1 : 1));
  D.equivalencias = eq.data;
  for (const e of en.data) (S.entregables[e.materia] = S.entregables[e.materia] || []).push({ id: e.id, nombre: e.nombre, competencia: e.competencia });
  S.candados = ca.data;
  for (const r of re.data) S.responsable[r.alerta] = r.responsable;
  const err2 = [im, cu, ej, ju, acu, fi].find(x => x.error);
  if (err2) throw err2.error;
  for (const r of im.data) (S.imparte[r.materia] = S.imparte[r.materia] || []).push({ nombre: r.nombre, correo: r.correo });
  for (const r of cu.data) S.curso[r.materia] = { cliente: r.cliente, plan: r.plan, parciales: r.parciales === 2 ? 2 : 3 };
  for (const r of ej.data) (S.ejemplos[r.materia] = S.ejemplos[r.materia] || []).push(r);
  for (const c in S.ejemplos) S.ejemplos[c].sort((a, b) => ejOrd(a) - ejOrd(b));
  ASIS_OK = !!asi && !asi.error; LISTA_OK = !!li && !li.error;
  const aMano = id => (LISTA_OK ? li.data.filter(x => x.junta === id).map(x => ({ ...x, manual: true })) : []);
  S.juntas = ju.data.map(j => ({ ...j, acuerdos: acu.data.filter(a => a.junta === j.id), firmas: fi.data.filter(f => f.junta === j.id), asistencia: [...(ASIS_OK ? asi.data.filter(x => x.junta === j.id) : []), ...aMano(j.id)] }));
  TABLERO = !pr.error && !mi.error;
  S.profesores = TABLERO ? pr.data.map(p => ({ id: p.id, nombre: p.nombre, correo: p.correo || '', foto: p.foto || '' })) : [];
  S.miembros = TABLERO ? mi.data.map(x => ({ academia_id: x.academia_id, profesor_id: x.profesor_id })) : [];
  PEF_OK = !pf.error; S.pef = PEF_OK ? pf.data : [];
  PREMIOS_OK = !pm.error; S.premios = PREMIOS_OK ? pm.data : [];
  EVAL_OK = PEF_OK && ![evN, evP, evE, evB, evF].some(x => x.error);
  S.evNotas = EVAL_OK ? evN.data.map(n => ({ ...n, nota: +n.nota })) : []; S.evPuntos = EVAL_OK ? evP.data.map(n => ({ ...n, puntos: +n.puntos })) : []; S.evEncargos = EVAL_OK ? evE.data : [];
  S.evBitacora = EVAL_OK ? evB.data.map(b => ({ ...b, firmas: evF.data.filter(f => f.bitacora_id === b.id) })) : [];
  POST_OK = EVAL_OK && !evPo.error; S.evPost = POST_OK ? evPo.data : [];
  ETQ_OK = !et.error && !me.error && !pe.error;
  S.etiquetas = ETQ_OK ? et.data.map(e => ({ id: e.id, nombre: e.nombre })) : []; S.matEtq = ETQ_OK ? me.data : []; S.profEtq = ETQ_OK ? pe.data : [];
  ALC_OK = !al.error; S.alcances = {}; if (ALC_OK) for (const r of al.data) S.alcances[r.anio] = r.texto;
  PROY_OK = !py.error; S.proyectos = PROY_OK ? py.data : [];
  AGENDA_OK = !ag.error; S.actividades = AGENDA_OK ? ag.data : [];
  ALU_OK = AGENDA_OK && !!alu && !alu.error; S.actAlumnos = ALU_OK ? alu.data : [];
  WS_OK = !!ws && !ws.error && !!wsm && !wsm.error; S.workshop = WS_OK && ws.data[0] ? ws.data[0] : { fecha: null, inicio: '10:00', fin: '14:00' }; S.wsMesas = WS_OK ? wsm.data : [];
  OF_OK = !!of && !of.error; S.oferta = OF_OK ? of.data : [];
  SUG_OK = !!sug && !sug.error; S.sugerencias = SUG_OK ? sug.data : [];
  indexar();
  /* la base solo entrega estas dos listas completas a un administrador */
  USUARIOS = esDireccion() ? us.data || [] : []; INVITACIONES = esDireccion() ? inv.data || [] : [];
}
/* guarda: en local todo el estado; en remoto, la operación que se le pase */
async function guardar(op) {
  if (YO_REAL && !sb) { aviso('Vista previa: nada se guarda'); return false; }
  if (!sb) { localStorage.setItem(LS, JSON.stringify(S)); return guardado(); }
  if (!op) return;
  const { error } = await op;
  if (error) { aviso('No se guardó: ' + error.message); try { await cargarRemoto(); pintar(); } catch (e) { aviso('No se guardó y no hay conexión con la base. Recarga la página antes de seguir.'); } return false; }
  guardado(); return true;
}
function aviso(texto, ok = false) {
  const a = $('aviso'); a.textContent = texto; a.hidden = false; a.classList.toggle('ok', ok);
  clearTimeout(aviso.t); aviso.t = setTimeout(() => (a.hidden = true), ok ? 1600 : 6000);
}
/* confirma cada captura; no pisa un error que siga a la vista */
function guardado() { const a = $('aviso'); if (a.hidden || a.classList.contains('ok')) aviso('Guardado', true); }

/* ---------- lecturas sobre la base ---------- */
const eqDe = clave => D.equivalencias.find(e => e.de === clave);
const eqHacia = clave => D.equivalencias.filter(e => e.a === clave);
function tipoDe(m) {
  if (m.plan === LDG) return eqDe(m.clave)?.tipo || 'Pendiente';
  const tipos = eqHacia(m.clave).map(e => e.tipo);
  if (tipos.includes('Directa')) return 'Directa';
  if (tipos.includes('Parcial')) return 'Parcial';
  return D.sinMedir[m.clave] ? 'Pendiente' : 'Nueva';
}
const academiaDe = m => m.academia;
const perfil = c => S.perfil[c] || { entrada: [], salida: [] };
const entregables = c => S.entregables[c] || [];
const candados = () => D.candados.map(c => ({ ...c, habilidad: S.candados.find(x => x.de === c.de && x.a === c.a && x.base)?.habilidad || '' }))
  .concat(S.candados.filter(c => !c.base));

function salidasPrevias(m) {
  const r = [];
  if (m.semestre == null) return r;
  for (const o of mats(m.plan)) if (o.semestre != null && o.semestre < m.semestre)
    for (const h of perfil(o.clave).salida) r.push({ h, de: o.clave });
  return r;
}
/* candados que la plataforma sugiere: B pide algo que A entrega y no hay candado A→B */
function sugeridos(m) {
  const prev = salidasPrevias(m), r = [];
  for (const h of perfil(m.clave).entrada) for (const p of prev)
    if (norm(p.h) === norm(h) && !candados().some(c => c.de === p.de && c.a === m.clave) && !r.some(x => x.de === p.de))
      r.push({ de: p.de, a: m.clave, habilidad: h });
  return r;
}
function continuidad(id) {
  const fs = D.equivalencias.filter(e => M[e.de].academia === id);
  if (!fs.length) return null;
  const d = fs.filter(e => e.tipo === 'Directa').length, p = fs.filter(e => e.tipo === 'Parcial').length;
  return { d, p, s: fs.length - d - p, n: fs.length, pct: Math.round(100 * (d + p) / fs.length) };
}
function dobles() {
  const g = {};
  for (const e of D.equivalencias) if (e.a) (g[e.a] = g[e.a] || []).push(e.de);
  return Object.entries(g).filter(([, v]) => v.length > 1);
}

/* ---------- cruces ---------- */
const GRUPO_REGLA = { 'Perfil sin capturar': 'capturar', 'Sin entregable': 'capturar', 'Candado sin justificar': 'capturar',
  'Revisar fuente': 'fuente', 'Dato faltante': 'fuente', 'Pendiente del cruce': 'fuente', 'Sin medir': 'fuente', 'Entregables contra perfil de egreso': 'fuente' };
function alertas() {
  const r = [];
  const DE_PERFIL = ['Perfil sin capturar', 'Perfil contra malla', 'Candado faltante', 'Candado sin justificar'];
  const add = (regla, texto, o = {}) => (!VER_PERFIL && DE_PERFIL.includes(regla)) || r.push({ regla, texto, grupo: o.g || GRUPO_REGLA[regla] || 'decidir', clave: o.clave || null, academia: o.academia ?? (o.clave ? academiaDe(M[o.clave]) : null), id: regla + '|' + (o.clave || o.id || texto) + (o.clave && o.id ? '|' + o.id : '') });

  for (const m of mats(LDVN)) {
    const p = perfil(m.clave), c = m.clave;
    if (academiaDe(m) == null) add('Sin academia', 'No tiene academia asignada', { clave: c });
    if (!p.entrada.length && m.semestre > 1) add('Perfil sin capturar', 'Falta el perfil de entrada', { clave: c, id: 'entrada' });
    if (!p.salida.length) add('Perfil sin capturar', 'Falta el perfil de salida', { clave: c, id: 'salida' });
    if (!entregables(c).length) add('Sin entregable', 'No tiene entregables', { clave: c });
    if (m.nota) add('Revisar fuente', m.nota, { clave: c });
  }
  for (const m of D.materias) {
    const prev = salidasPrevias(m).map(x => norm(x.h));
    for (const h of perfil(m.clave).entrada)
      if (!prev.includes(norm(h))) add('Perfil contra malla', `Pide «${h}» y ninguna materia previa lo entrega`, { clave: m.clave, id: norm(h) });
    for (const s of sugeridos(m)) add('Candado faltante', `Depende de ${s.de} por «${s.habilidad}» y no hay candado`, { clave: m.clave, id: s.de });
    if (m.plan === LDG && m.semestre == null) add('Dato faltante', 'Sin semestre en la fuente', { clave: m.clave });
  }
  for (const c of candados()) {
    const comparte = perfil(c.a).entrada.some(h => perfil(c.de).salida.some(x => norm(x) === norm(h)));
    if (!c.habilidad && !comparte) add('Candado sin justificar', `Candado ${c.de} → ${c.a} (${c.origen.toLowerCase()}) sin habilidad que lo sostenga`, { clave: c.a, id: c.de });
  }
  for (const sem of [...new Set(D.materias.map(m => m.plan + '|' + m.semestre))]) {
    const [plan, s] = sem.split('|'), vistos = {};
    for (const m of mats(plan).filter(m => String(m.semestre) === s)) for (const e of entregables(m.clave)) {
      const k = norm(e.nombre);
      if (vistos[k] && vistos[k] !== m.clave) add('Entregable repetido', `«${e.nombre}» también se pide en ${vistos[k]}, mismo semestre`, { clave: m.clave, id: k });
      vistos[k] = vistos[k] || m.clave;
    }
  }
  for (const e of D.equivalencias) {
    if (e.tipo === 'Directa' && !e.total) add('Equivalencia', 'Directa sin temario comparado', { clave: e.de, id: 'temario' });
    const p = pct(e), esperado = p == null ? null : p >= 66.6 ? 'Directa' : p >= 33.3 ? 'Parcial' : 'Sin equivalencia';
    if (esperado && esperado !== e.tipo) add('Equivalencia', `Declarada ${e.tipo} con ${e.cubiertas} de ${e.total} unidades; la regla daría ${esperado}`, { clave: e.de, id: 'regla' });
    if (e.pendiente) add('Pendiente del cruce', e.pendiente, { clave: e.de });
  }
  for (const [a, de] of dobles()) if (!S.acredita[a])
    add('Doble acreditación', `${de.join(' y ')} caen en ${a}; falta decidir cuál acredita`, { clave: a });
  for (const [c, motivo] of Object.entries(D.sinMedir)) add('Sin medir', motivo, { clave: c });

  for (const a of D.academias) {
    if (!a.lider) add('Academias', 'No tiene líder', { academia: a.id, id: 'l' + a.id });
    if (!S.dictamen[a.id]) add('Academias', 'Sin dictamen', { academia: a.id, id: 'd' + a.id, g: 'capturar' });
    if (!continuidad(a.id)) add('Sin medir', 'Continuidad sin medir: faltan planes analíticos 2021', { academia: a.id, id: 'c' + a.id });
  }
  const veces = {};
  for (const a of D.academias) for (const p of lideresDe(a)) (veces[p] = veces[p] || []).push(a.nombre);
  for (const [p, as] of Object.entries(veces)) if (as.length >= 3) add('Academias', `${p} aparece en ${as.length} academias: ${as.join(', ')}`, { id: p });
  add('Entregables contra perfil de egreso', 'Falta cargar las competencias del perfil de egreso LDVN', { id: 'egreso' });
  return r;
}

/* ---------- navegación ---------- */
const VISTAS = { inicio: 'Inicio', academias: 'Academias', workshop: 'Workshop', malla: 'Materias', agenda: 'Agenda', proyectos: 'Proyectos', juntas: 'Juntas', pef: 'Evaluación PEF', premios: 'Premios', resumen: 'Transición', usuarios: 'Usuarios', assessment: 'Assessment', sugerencias: 'Sugerencias' };
const SUB = { resumen: 'Resumen', dictamen: 'Continuidad y dictamen', equivalencias: 'Equivalencias', alumno: 'Alumno por semestre', alertas: 'Alertas', exportes: 'Exportar' };
const SOLO_GESTION = ['resumen'];
const SEC_T = { academias: 'Academia', malla: 'Programa', pef: 'Titulación', resumen: 'Plan nuevo', usuarios: 'Administración' };
let navAcad = localStorage.getItem('acad-nav') === '1';
const ICONO = { inicio: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-6h4v6"/>',
  academias: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.3"/><path d="M16.5 14.2c2.6.3 4.5 2.4 4.5 5.8"/>',
  workshop: '<rect x="3.5" y="4" width="7" height="6.5"/><rect x="13.5" y="4" width="7" height="6.5"/><rect x="3.5" y="13.5" width="7" height="6.5"/><path d="M14 17l2 2 4-4.5"/>',
  juntas: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>', proyectos: '<path d="M3 6h6l2 2.5h10V19H3z"/>',
  malla: '<rect x="3.5" y="4" width="7" height="7"/><rect x="13.5" y="4" width="7" height="7"/><rect x="3.5" y="13" width="7" height="7"/><rect x="13.5" y="13" width="7" height="7"/>',
  agenda: '<rect x="3.5" y="5" width="17" height="15"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  pef: '<path d="M2 9.5 12 5l10 4.5-10 4.5z"/><path d="M6 11.5V16c1.6 1.6 3.6 2.4 6 2.4s4.4-.8 6-2.4v-4.5"/><path d="M22 9.5V15"/>',
  premios: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9 6.8 19.7l1-5.9L3.5 9.7l5.9-.8z"/>',
  resumen: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>', usuarios: '<circle cx="8" cy="14" r="4"/><path d="M11 11.5 20 3M16 7l3 3M14 9l2 2"/>', assessment: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-5M12 16V8M16 16v-3"/>', sugerencias: '<path d="M4 5h16v11h-7l-4 4v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/>', flecha: '<path d="m9 6 6 6-6 6"/>' };
const ico = k => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONO[k] || ''}</svg>`;
/* el menú va por secciones: la primera vista de cada grupo da nombre a la sección; las demás salen en el submenú */
const SECCIONES = [['inicio'], ['academias', 'workshop', 'juntas', 'proyectos'], ['malla', 'agenda'], ['pef', 'premios'], ['resumen'], ['usuarios', 'assessment'], ['sugerencias']];
const VER_PERFIL = false;   // perfiles de entrada y salida y la habilidad que justifica cada candado: ocultos por ahora, los datos se conservan; true los regresa
const VER_LDVN = false;     // el plan LDVN 2027 no se muestra por ahora en ninguna vista; true lo regresa
const TRANSICION = false;   // «Transición» (resumen, dictamen, equivalencias, alumno, alertas, exportes) oculta por ahora; true la vuelve a mostrar
let sel = null, filtroAcad = '', filtroRegla = '', planAlumno = LDVN, planMalla = VER_LDVN ? LDVN : LDG;
const WS_SOLO_ADMIN = false;   // true lo esconde a todos menos a los administradores
const visibles = () => Object.keys(VISTAS).filter(k => (TRANSICION || k !== 'resumen') && (k !== 'workshop' || !WS_SOLO_ADMIN || esDireccion()) && (k !== 'usuarios' || (sb && esDueno())) && (k !== 'assessment' || esDueno()) && (YO.rol !== 'profesor' || !SOLO_GESTION.includes(k)));
const acadHash = () => { const m = /^academia-(\d+)$/.exec(location.hash.slice(1)); return m && A[+m[1]] ? +m[1] : null; };
const vista = () => { const h = location.hash.slice(1).split('/')[0]; if (acadHash() != null || h === 'muro' || h === 'revista') return 'academias'; return visibles().includes(h) || (TRANSICION && h in SUB && YO.rol !== 'profesor') ? h : 'inicio'; };

/* ---------- competencias disciplinares (LDG21) y assessment ----------
   Las cinco competencias y sus materias son las del sistema institucional de competencias, plan LDG21.
   Cada acuerdo de junta dice a cuál competencia abona y qué tipo de cambio es; con eso se arma el plan de mejora. */
const COMPETENCIAS = [
  { n: 1, corto: 'Proyecto de diseño', texto: 'Desarrolla proyectos de diseño gráficos, utilizando la teoría, las estrategias y metodologías de la disciplina, de forma proactiva orientado a solucionar problemas de naturaleza humana, con base en un enfoque funcional, estético y propósitivo, generando experiencias y conexiones que aporten valor, trascendencia e impacto a la sociedad.',
    claves: ['DX1041', 'DX2322', 'DX1042', 'DX1003', 'DX1001', 'DX2244'] },
  { n: 2, corto: 'Fundamentos e historia', texto: 'Comprende e ilustra los fundamentos y conceptos de la composición visual del diseño gráfico, además de la historia de la cual surgen y forman parte para generar un criterio de alfabetidad visual para fundamentar sus propuestas de diseño de manera lógica.',
    claves: ['DX2147', 'DX2146', 'DX2242', 'DX1005'] },
  { n: 3, corto: 'Tipografía, imagen y técnica', texto: 'Aplica los conocimientos teóricos y técnicos de tipografía, de fotografía, iconografía y signos e impresión para solucionar proyectos de diseño, atendiendo a las necesidades de la industria y de la sociedad de manera competente.',
    claves: ['DX2246', 'DG2341', 'DG3126', 'DX1043', 'DG3125', 'DG1231'] },
  { n: 4, corto: 'Marcas, publicaciones y sistemas', texto: 'Diseña marcas, empaques, publicaciones, infografías, señalética, tipografías, animaciones, soportes para medios digitales, objetos interactivos, ambientes y espacios de sistemas de información visuales para crear experiencias que conecten de manera eficaz y eficiente con respecto a las expectativas de los usuarios.',
    claves: ['DG3127', 'DX1044', 'DX1252', 'DX2144', 'DX2241', 'SC-ESP7', 'SC-ESP9', 'SC-ESP8', 'DX2141', 'DX2321'] },
  { n: 5, corto: 'Gestión, estrategia y emprendimiento', texto: 'Prueba la estructura, la operación y la gestión de proyectos y emprendimientos de diseño para desarrollar estrategias integrales de manera específica, sistémica, lógica y medible.',
    claves: ['DX2323', 'DX2245', 'DX1045', 'DX2142', 'SC-INT7', 'SC-INT8', 'SC-INT9', 'SC-EST7', 'SC-EST8', 'SC-EST9', 'DX2145', 'DX2243', 'DX1251', 'DX2324', 'DX2143'] }];
const ACU_TIPOS = { evaluacion: 'Evaluación', proceso: 'Proceso académico', evidencia: 'Evidencia' };
const ACU_COMP = true;   // la base ya guarda competencia y tipo en cada acuerdo
const compDe = clave => COMPETENCIAS.find(c => c.claves.includes(clave)) || null;
/* las competencias de una junta: primero las que tocan a las materias de su academia */
function acuCampos(j) {
  if (!ACU_COMP) return '';
  const suyas = j.academia_id == null ? [] : [...new Set(matsAcad(j.academia_id).map(m => compDe(m.clave)?.n).filter(Boolean))];
  const op = c => `<option value="${c.n}" title="${esc(c.texto)}">${c.n} · ${esc(c.corto)}</option>`;
  const lista = suyas.length ? `<optgroup label="De esta academia">${COMPETENCIAS.filter(c => suyas.includes(c.n)).map(op).join('')}</optgroup><optgroup label="Otras">${COMPETENCIAS.filter(c => !suyas.includes(c.n)).map(op).join('')}</optgroup>` : COMPETENCIAS.map(op).join('');
  return `<select name="competencia" required aria-label="Competencia a la que abona"><option value="">Competencia…</option>${lista}</select><select name="tipo" required aria-label="Tipo de cambio"><option value="">Tipo…</option>${Object.entries(ACU_TIPOS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><select name="materia" aria-label="Materia que impacta"><option value="">Materia que impacta…</option>${Object.values(A).sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99)).map(a => { const ms = mats(LDG).filter(m => m.academia === a.id).sort((x, y) => x.nombre.localeCompare(y.nombre, 'es'));
    return ms.length ? `<optgroup label="${esc(a.nombre)}">${ms.map(m => `<option value="${esc(m.clave)}">${esc(m.nombre)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select>`;
}
/* un acuerdo puede señalar la materia que impacta; si es de otra academia, a su líder le llega como petición de revisión */
const ACU_REV = { tomada: 'La tomaron', no_procede: 'No procede' };
const acuMat = a => (a.materia && M[a.materia]) || null;
const acuPide = (a, j) => { const m = acuMat(a); return m && j && m.academia != null && m.academia !== j.academia_id ? m : null; };
const acuEtiq = a => { const c = COMPETENCIAS.find(x => x.n === a.competencia), m = acuMat(a), pide = acuPide(a, S.juntas.find(x => x.id === a.junta));
  const ps = [c ? `<b title="${esc(c.texto)}">Competencia ${c.n} · ${esc(c.corto)}</b>` : '', a.tipo ? `<i>${ACU_TIPOS[a.tipo] || esc(a.tipo)}</i>` : '', m ? `<i>${esc(m.nombre)}</i>` : '',
    pide ? `<i class="rev ${a.revision || 'pend'}">${a.revision ? ACU_REV[a.revision] || esc(a.revision) : 'Petición de revisión enviada'} · ${esc(A[pide.academia]?.nombre || '')}${a.revision_nota ? ' · «' + esc(a.revision_nota) + '»' : ''}</i>` : ''].filter(Boolean);
  return ps.length ? `<span class="acu-et">${ps.join('')}</span>` : ''; };
async function revisaAcuerdo(ev, id) {
  ev.preventDefault();
  const r = ev.submitter?.value, a = S.juntas.flatMap(j => j.acuerdos).find(x => x.id === id);
  if (!a || !ACU_REV[r] || YO.rol !== 'lider' || !esMia(acuMat(a)?.academia)) return;
  const cambio = { revision: r, revision_nota: ev.target.nota.value.trim().slice(0, 200), revision_por: YO.correo || null };
  if (await guardar(sb && sb.from('acuerdos').update(cambio).eq('id', id)) === false) return;
  Object.assign(a, cambio); if (!sb) guardar(); pintar();
}
/* assessment: por competencia, la evidencia capturada en sus materias y los acuerdos firmados que le abonan */
function vAssessment() {
  const todos = S.juntas.flatMap(j => j.acuerdos.map(a => ({ a, j })));
  const fila = ({ a, j }) => `<tr class="${a.hecho ? 'hecho' : ''}"><td><a href="javascript:irJunta(${j.id})">${esc(j.academia_id == null ? 'General' : A[j.academia_id]?.nombre || '')}</a></td><td>${esc(a.texto)}</td><td>${a.tipo ? ACU_TIPOS[a.tipo] : '<span class="gris">Sin tipo</span>'}</td><td>${a.responsable ? esc(a.responsable) : '<span class="gris">Sin responsable</span>'}</td><td>${a.fecha_limite ? fecha(a.fecha_limite + 'T12:00', false) : ''}</td><td>${j.cerrada ? j.firmas.length + (j.firmas.length === 1 ? ' firma' : ' firmas') : '<span class="gris">Minuta abierta</span>'}</td><td>${a.hecho ? 'Cumplido' : 'Abierto'}</td></tr>`;
  const tabla = xs => (xs.length ? `<div class="as-tw"><table class="compacta as-t"><thead><tr><th>Academia</th><th>Acción a implementar</th><th>Tipo</th><th>Responsable</th><th>Fecha límite</th><th>Firmas</th><th>Estado</th></tr></thead><tbody>${xs.map(fila).join('')}</tbody></table></div>` : '<p class="gris chico">Todavía no hay acuerdos para esta competencia.</p>');
  const comp = c => { const ms = mats(LDG).filter(m => c.claves.includes(m.clave)).map(wsMateria), h = ms.reduce((s, x) => s + x.hechos, 0), t = ms.reduce((s, x) => s + x.total, 0), pct = t ? Math.round(100 * h / t) : 0;
    return `<section class="as-c"><header><b class="as-n">${c.n}</b><div><h2>${esc(c.corto)}</h2><p>${esc(c.texto)}</p></div></header>
      <div class="as-ev"><span>Evidencia capturada en sus ${ms.length} materias</span><div class="ws-barra" role="img" aria-label="${pct} por ciento"><i style="width:${pct}%"></i></div><span class="ws-pct">${pct}%</span></div>
      ${tabla(todos.filter(x => x.a.competencia === c.n))}</section>`; };
  const sin = todos.filter(x => !x.a.competencia);
  return `<header class="mu-cab"><div><p class="sa-r">Plan LDG 2021 · competencias disciplinares</p><h1>Assessment</h1></div>
      <div class="acciones-acad"><a class="boton suave" href="#revista">Memoria completa</a><button type="button" class="boton suave" onclick="copiaAssessment()">Copiar tabla</button></div></header>
    <p class="as-pe">El egresado de la licenciatura de Diseño Gráfico colabora en equipos multidisciplinarios, lidera proyectos de diseño, domina cada una de sus fases, así como también, se adapta, propone e implementa nuevas tecnologías, realiza investigación y analiza información para el desarrollo exitoso de estrategias de diseño dentro de estudios de diseño, empresas o por cuenta propia, desde un sentido estético y responsabilidad social.</p>
    ${COMPETENCIAS.map(comp).join('')}
    ${sin.length ? `<section class="as-c"><header><div><h2>Acuerdos sin competencia</h2><p>Se capturaron antes de que existiera este campo.</p></div></header>${tabla(sin)}</section>` : ''}`;
}
/* la tabla, separada por tabuladores, para pegarla en el formato del plan de mejora */
function copiaAssessment() {
  const f = S.juntas.flatMap(j => j.acuerdos.map(a => [a.competencia ? 'Competencia ' + a.competencia : '', j.academia_id == null ? 'General' : A[j.academia_id]?.nombre || '', a.tipo ? ACU_TIPOS[a.tipo] : '', a.texto, a.responsable || '', a.fecha_limite || '', a.hecho ? 'Cumplido' : 'Abierto'].map(x => String(x).replace(/\s+/g, ' ')).join('\t')));
  navigator.clipboard.writeText(['Competencia\tAcademia\tTipo de modificación\tAcción a implementar\tResponsable\tFecha límite\tEstado', ...f].join('\n')).then(() => aviso('Tabla copiada'), () => aviso('No se pudo copiar'));
}

/* cuántos trabajos lleva subidos una academia: va junto a la liga de su archivo en la junta */
const juTrab = id => { const n = matsAcad(id).reduce((s, m) => s + ejemplos(m.clave).length, 0); return n ? ` <small>${n}</small>` : ''; };

/* ---------- workshop de academias ----------
   Un día, de 10 a 2: los profesores se sientan por academia y llenan sus materias. Esta vista es el tablero del día:
   quién va en cada mesa y cuánto lleva capturado cada una. No se llena aparte: se arma con lo que ya está en las fichas.
   Una materia está completa cuando tiene plan de clase, entregables y un trabajo de cada profesor en cada parcial.
   Cada profesor va en una sola mesa: donde es líder o, si no lidera, donde da más materias; el administrador puede moverlo. */
const WS_FUERA = /^(pef|concentraci[oó]n)$/i;   // estas academias no ponen mesa: PEF se evalúa aparte
const WS_BLOQUES = [['10:00', 'Cómo funciona', 'Todos juntos: qué se captura y dónde'], ['10:30', 'Trabajo en mesas', 'Cada academia llena sus materias'], ['13:30', 'Cierre', 'Qué quedó pendiente y quién lo termina']];
const wsAcads = () => D.academias.filter(a => !WS_FUERA.test(a.nombre.trim()));
const wsDa = (p, c) => imparten(c).some(x => (p.correo && x.correo && sinPuntos(x.correo) === sinPuntos(p.correo)) || (!!x.nombre && x.nombre === p.nombre));
const wsLidera = (p, a) => lideresDe(a).some(l => l === p.nombre || mismoNombre(l, p.nombre));
function wsMesaDe(p) {
  const fija = (S.wsMesas || []).find(x => x.profesor_id === p.id);
  if (fija) return fija.academia_id;
  const as = wsAcads(), lid = as.find(a => wsLidera(p, a));
  if (lid) return lid.id;
  const cuenta = as.map(a => [a.id, matsAcad(a.id).filter(m => wsDa(p, m.clave)).length]).filter(x => x[1]).sort((x, y) => y[1] - x[1] || x[0] - y[0]);
  return cuenta.length ? cuenta[0][0] : null;
}
/* lo que una materia tiene y lo que le falta: plan, entregables y una casilla por profesor en cada parcial */
function wsMateria(m) {
  const c = m.clave, ps = imparten(c), pa = nPar(c) === 2 ? [1, 2] : [1, 2, 3], es = ejemplos(c);
  const celdas = pa.map(k => (ps.length ? ps.map(x => ({ quien: nomProf(x), ok: es.some(e => (e.parcial || 0) === k && ejDe(e, x)) })) : [{ quien: '', ok: es.some(e => (e.parcial || 0) === k) }]));
  const plan = !!(curso(c).plan || '').trim(), ent = entregables(c).length > 0, t = celdas.flat();
  return { m, plan, ent, pa, celdas, hechos: plan + ent + t.filter(x => x.ok).length, total: 2 + t.length };
}
const wsHM = t => { const [h, mi] = String(t || '0:0').split(':').map(Number); return h * 60 + (mi || 0); };
/* lo que le falta a una materia, en palabras: sale al pasar el cursor y lo leen los lectores de pantalla */
const wsFalta = y => { const f = [], pp = y.pa.filter((k, i) => y.celdas[i].some(c => !c.ok));
  if (!y.plan) f.push('plan de clase'); if (!y.ent) f.push('entregables');
  if (pp.length) f.push(`trabajos de parcial ${pp.join(', ').replace(/, (\d)$/, ' y $1')}`);
  return f.length ? 'Falta: ' + f.join(' · ') : 'Completa'; };
/* workshop cerrado: lo que quedó sin llenar pasa a ser tarea de quien lo captura.
   Plan de clase y entregables son del líder de la academia; los trabajos de cada parcial, de quien imparte; sin profesor asignado, también del líder. */
const wsCerrado = () => !!(S.workshop || {}).cerrado_en;
const wsPar = ks => `trabajos de parcial ${ks.join(', ').replace(/, (\d)$/, ' y $1')}`;
function wsPend() {
  return wsAcads().flatMap(a => matsAcad(a.id).map(wsMateria).filter(y => y.hechos < y.total).map(y => { const lid = [], por = {};
    if (!y.plan) lid.push('plan de clase'); if (!y.ent) lid.push('entregables');
    y.pa.forEach((k, i) => y.celdas[i].forEach(c => { if (!c.ok) (por[c.quien] = por[c.quien] || []).push(k); }));
    return { a, y, lid, por }; }));
}
/* las tareas de quien tiene la sesión: salen en su bandeja mientras no las llene */
function wsMias() {
  if (!wsCerrado()) return [];
  return wsPend().map(({ a, y, lid, por }) => { const lider = YO.rol === 'lider' && esMia(a.id), que = lider ? [...lid] : [];
    const ks = [...new Set([...imparten(y.m.clave).filter(p => esMiCorreo(p.correo)).flatMap(p => por[nomProf(p)] || []), ...(lider ? por[''] || [] : [])])].sort();
    if (ks.length) que.push(wsPar(ks));
    return { m: y.m, que }; }).filter(x => x.que.length);
}
/* nombre corto: los nombres de pila y solo el primer apellido. El nombre completo queda para las firmas y las listas de administración.
   Se quita el último apellido con sus partículas («de Robles», «del Río»); con tres palabras, «José Luis Carrera» ya trae un solo apellido */
const nc = n => { const w = String(n || '').trim().split(/\s+/), part = x => /^(de|del|la|las|los|y|da|di|van|von)$/i.test(x || '');
  if (w.length < 3 || (w.length === 3 && /^(jos[eé]|juan|mar[ií]a|ma\.?|luis|ana)$/i.test(w[0]) && /^(luis|jos[eé]|carlos|pablo|manuel|antonio|miguel|javier|mar[ií]a|fernanda|elena|isabel|guadalupe|sof[ií]a|luisa|paula|laura|cristina|karen|luc[ií]a)$/i.test(w[1]))) return w.join(' ');
  let k = w.length - 1; while (k > 1 && part(w[k - 1])) k--;
  return k >= 2 ? w.slice(0, k).join(' ') : w.join(' '); };
const wsCorto = nc;
/* tres estados de pantalla: una mesa abierta en grande, el tablero proyectado en el salón y un profesor que se está arrastrando */
let WS_FOCO = null, WS_ENTRA = false, WS_PROY = false, wsArr = null, wsDe = null;
function wsFoco(id) { WS_FOCO = id; WS_ENTRA = id != null; pintar(); WS_ENTRA = false; if (id != null) document.querySelector('.ws-foco .ws-x')?.focus(); }
function wsProyecta(si) { WS_PROY = si; WS_FOCO = null; WS_ENTRA = si;
  if (si) document.documentElement.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen?.();
  pintar(); WS_ENTRA = false; }
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && WS_PROY) { WS_PROY = false; pintar(); } });
window.addEventListener('hashchange', () => { WS_FOCO = null; if (WS_PROY) wsProyecta(false); });
document.addEventListener('keydown', e => { if (e.key !== 'Escape' || sel || !D || vista() !== 'workshop') return; if (WS_FOCO != null) wsFoco(null); else if (WS_PROY) wsProyecta(false); });
/* arrastrar: se toma una cara y se suelta en otra mesa; solo el administrador, y en pantallas táctiles queda «Añadir profesor» */
const wsLimpia = () => { wsArr = wsDe = null; document.body.classList.remove('ws-arrastra'); document.querySelectorAll('.ws-mesa.suelta').forEach(x => x.classList.remove('suelta')); };
document.addEventListener('dragstart', e => { const li = e.target.closest?.('[data-wsp]'); if (!li) return;
  wsArr = +li.dataset.wsp; wsDe = li.dataset.de ? +li.dataset.de : null; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', li.title || ''); document.body.classList.add('ws-arrastra'); });
document.addEventListener('dragover', e => { if (wsArr == null) return; const m = e.target.closest?.('[data-wsm]');
  document.querySelectorAll('.ws-mesa.suelta').forEach(x => x !== m && x.classList.remove('suelta'));
  if (!m || +m.dataset.wsm === wsDe) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; m.classList.add('suelta'); });
document.addEventListener('drop', e => { if (wsArr == null) return; const m = e.target.closest?.('[data-wsm]'), pid = wsArr, de = wsDe; wsLimpia();
  if (!m || +m.dataset.wsm === de) return; e.preventDefault(); setMesa(pid, +m.dataset.wsm); });
document.addEventListener('dragend', wsLimpia);
/* el horario lo escribe el administrador; mientras no lo haga, vale el de fábrica */
let WS_EDITA = false;
const wsBloques = () => { const b = (S.workshop || {}).bloques; return Array.isArray(b) && b.length ? b.map(x => [x.h, x.t]) : WS_BLOQUES.map(([h, t]) => [h, t]); };
async function setBloques(lista) {
  if (!esDireccion()) return;
  const bloques = lista.filter(([h]) => /^\d{1,2}:\d{2}$/.test(h)).sort((a, b) => wsHM(a[0]) - wsHM(b[0])).map(([h, t]) => ({ h, t: String(t || '').trim().slice(0, 80) }));
  if (await guardar(sb && sb.from('workshop').update({ bloques }).eq('id', 1)) === false) return;
  S.workshop = { ...(S.workshop || {}), bloques }; if (!sb) guardar(); pintar();
}
const wsLee = () => [...document.querySelectorAll('.ws-ed li[data-b]')].map(li => [li.querySelector('input[type=time]').value, li.querySelector('input[type=text]').value]);
function wsBloque(accion, i) { const l = wsLee(); if (accion === 'quita') l.splice(i, 1); else { const u = l.length ? wsHM(l[l.length - 1][0]) + 30 : 600; l.push([String(Math.floor(u / 60) % 24).padStart(2, '0') + ':' + String(u % 60).padStart(2, '0'), '']); } setBloques(l); }
/* quién tiene la plataforma abierta ahora: todos avisan en un mismo canal y el tablero pinta el aro en verde o en blanco */
let EN_LINEA = new Set(), presCanal = null;
const wsC = p => (p.correo || '').trim().toLowerCase();
const wsOn = p => (wsC(p) && EN_LINEA.has(wsC(p)) ? 'on' : 'off');
function presPinta() { document.querySelectorAll('[data-c]').forEach(li => { const on = !!li.dataset.c && EN_LINEA.has(li.dataset.c); li.classList.toggle('on', on); li.classList.toggle('off', !on); });
  const n = $('ws-con'); if (n) n.textContent = EN_LINEA.size ? `${EN_LINEA.size} ${EN_LINEA.size === 1 ? 'conectado' : 'conectados'}` : ''; }
function presencia() {
  if (!sb || presCanal || YO_REAL || !YO.correo) return;
  const yo = { nombre: YO.nombre || '', correo: YO.correo.toLowerCase() };
  const canal = presCanal = sb.channel('junta-workshop', { config: { private: true, presence: { key: yo.correo } } });
  canal.on('presence', { event: 'sync' }, () => { EN_LINEA = new Set(Object.values(canal.presenceState()).flat().map(x => (x.correo || '').toLowerCase()).filter(Boolean)); presPinta(); })
    .subscribe(st => { if (st === 'SUBSCRIBED') canal.track(yo); });
}
function vWorkshop() {
  const w = S.workshop || {}, cer = wsCerrado(), adm = esDireccion() && WS_OK, dir = adm && !cer, as = wsAcads(), yo = miProfesor();
  const gente = profes().map(p => ({ p, mesa: wsMesaDe(p), da: mats(LDG).some(m => wsDa(p, m.clave)) })).filter(x => x.mesa != null || x.da);
  const sinMesa = gente.filter(x => x.mesa == null);
  const mesas = as.map(a => { const ms = matsAcad(a.id).map(wsMateria), h = ms.reduce((s, x) => s + x.hechos, 0), t = ms.reduce((s, x) => s + x.total, 0);
    return { a, ms, h, t, pct: t ? Math.round(100 * h / t) : 0, gente: gente.filter(x => x.mesa === a.id).map(x => x.p).sort((x, y) => wsLidera(y, a) - wsLidera(x, a) || porNombre(x, y)) }; });
  const H = mesas.reduce((s, x) => s + x.h, 0), T = mesas.reduce((s, x) => s + x.t, 0), PCT = T ? Math.round(100 * H / T) : 0;
  const fin = wsHM(w.fin || '14:00'), ahora = new Date(), hoy = hoyISO(), esHoy = w.fecha === hoy, min = ahora.getHours() * 60 + ahora.getMinutes();
  const falta = w.fecha ? Math.round((new Date(w.fecha + 'T12:00:00') - new Date(hoy + 'T12:00:00')) / 864e5) : null;
  const cuando = cer ? ` · Cerrado el ${fecha(w.cerrado_en, false)}` : !w.fecha ? '' : esHoy ? ' · Hoy' : falta > 0 ? ` · Faltan ${falta} ${falta === 1 ? 'día' : 'días'}` : '';
  const BL = wsBloques();
  const horario = `<ol class="ws-hora" aria-label="Horario">${BL.map(([h, t], i) => { const a = wsHM(h), b = i + 1 < BL.length ? wsHM(BL[i + 1][0]) : fin;
    return `<li class="${esHoy && min >= a && min < b ? 'on' : ''}"><b>${esc(h)}</b> ${esc(t)}</li>`; }).join('')}<li><b>${esc(w.fin || '14:00')}</b> Fin</li>${dir && !WS_PROY ? `<li><button type="button" class="suave mini" onclick="WS_EDITA=!WS_EDITA;pintar()">${WS_EDITA ? 'Listo' : 'Editar horario'}</button></li>` : ''}</ol>` +
    (dir && WS_EDITA && !WS_PROY ? `<section class="ws-ed" aria-label="Editar horario"><ol>${BL.map(([h, t], i) => `<li data-b><input type="time" value="${esc(h)}" aria-label="Hora" onchange="setBloques(wsLee())"><input type="text" value="${esc(t)}" maxlength="80" placeholder="Qué pasa en este bloque" aria-label="Actividad" onchange="setBloques(wsLee())"><button type="button" class="suave mini" onclick="wsBloque('quita',${i})">Quitar</button></li>`).join('')}
      <li class="fin"><input type="time" value="${esc(w.fin || '14:00')}" aria-label="Hora de fin" onchange="setWorkshop('fin',this.value)"><span>Fin</span><button type="button" class="suave mini" onclick="wsBloque('agrega')">+ Añadir bloque</button></li></ol></section>` : '');
  const total = `<div class="ws-total"><div class="ws-barra g" role="img" aria-label="Avance general: ${PCT} por ciento"><i style="width:${PCT}%"></i></div><span class="ws-pct">${PCT}%</span></div><p class="ws-con"><i class="v"></i><span id="ws-con">${EN_LINEA.size ? `${EN_LINEA.size} ${EN_LINEA.size === 1 ? 'conectado' : 'conectados'}` : ''}</span></p>`;
  const toma = (p, a) => (dir && !WS_PROY ? `draggable="true" data-wsp="${p.id}" data-de="${a ? a.id : ''}"` : '');
  const cara = (p, a) => `<li class="${a && wsLidera(p, a) ? 'lid' : ''} ${wsOn(p)}" data-c="${esc(wsC(p))}" ${toma(p, a)} title="${esc(p.nombre)}${a && wsLidera(p, a) ? ' · líder' : ''}">${retrato(p.nombre, 'mini')}</li>`;
  const ficha = (p, a) => `<li class="${a && wsLidera(p, a) ? 'lid' : ''} ${wsOn(p)}" data-c="${esc(wsC(p))}" ${a ? '' : toma(p, null)} title="${esc(p.nombre)}">${retrato(p.nombre, 'mini')}<span>${esc(nc(p.nombre))}${a && wsLidera(p, a) ? ' <small>líder</small>' : ''}</span></li>`;
  const sienta = a => (!dir ? '' : `<select class="ws-sienta" aria-label="Añadir profesor a ${esc(a.nombre)}" onchange="if(this.value)setMesa(+this.value,${a.id})"><option value="">+ Añadir profesor</option>${gente.filter(g => g.mesa !== a.id).map(g => g.p).sort(porNombre).map(p => `<option value="${p.id}">${esc(p.nombre)}</option>`).join('')}</select>`);
  const fila = y => { const pc = Math.round(100 * y.hechos / y.total), f = wsFalta(y);
    return `<li class="${y.hechos === y.total ? 'lista' : ''}"><button type="button" class="ws-mat" onclick="abrir('${y.m.clave}')"><span class="ws-mn">${esc(y.m.nombre)}<small>${esc(f)}</small></span><span class="ws-mini" role="img" aria-label="${pc} por ciento"><i style="width:${pc}%"></i></span></button>${adm && OF_OK ? `<button type="button" class="suave mini ws-nd" onclick="wsNoSeDio('${y.m.clave}',true)">No se dio</button>` : ''}</li>`; };
  const noDio = a => { const ms = adm && OF_OK ? mats(LDG).filter(m => academiaDe(m) === a.id && !seAbre(m.clave)) : [];
    return ms.length ? `<h3 class="ws-ndh">No se dieron este semestre</h3><ul class="ws-mats">${ms.map(m => `<li><span class="ws-mat"><span class="ws-mn">${esc(m.nombre)}</span></span><button type="button" class="suave mini ws-nd" onclick="wsNoSeDio('${m.clave}',false)">Sí se dio</button></li>`).join('')}</ul>` : ''; };
  /* cerrado: lo pendiente, agrupado por quien lo tiene que llenar */
  const pendientes = () => { const de = new Map(), pon = (n, m, q) => { if (!de.has(n)) de.set(n, []); de.get(n).push({ m, q }); };
    wsPend().forEach(({ a, y, lid, por }) => { const ls = lideresDe(a).map(l => profes().find(p => p.nombre === l || mismoNombre(l, p.nombre))?.nombre || l), lids = ls.length ? ls : [`Líder de ${a.nombre}`];
      if (lid.length) lids.forEach(l => pon(l, y.m, lid.join(' · ')));
      Object.entries(por).forEach(([n, ks]) => (n ? [n] : lids).forEach(q => pon(q, y.m, wsPar(ks) + (n ? '' : ' · sin profesor asignado')))); });
    const xs = [...de].sort((x, y) => x[0].localeCompare(y[0], 'es'));
    return `<section class="ws-sin ws-pend"><h2>Pendientes <span class="gris">${xs.reduce((s, x) => s + x[1].length, 0)}</span></h2>${xs.length ? `<ul class="ws-pl">${xs.map(([n, ts]) => `<li><b>${esc(n)}</b><ul>${ts.map(t => `<li><a href="javascript:abrir('${t.m.clave}')">${esc(t.m.nombre)}</a><small>${esc(t.q)}</small></li>`).join('')}</ul></li>`).join('')}</ul>` : '<p class="gris chico">Todo quedó capturado.</p>'}</section>`; };
  const esMia = x => !!yo && x.gente.some(p => p.id === yo.id);
  /* el líder va aparte, en grande y con su nombre; el resto de la mesa, en caras chicas */
  const lider = x => { const ls = x.gente.filter(p => wsLidera(p, x.a));
    return ls.length ? `<ul class="ws-lider">${ls.map(p => `<li class="${wsOn(p)}" data-c="${esc(wsC(p))}" ${toma(p, x.a)} title="${esc(p.nombre)} · líder">${retrato(p.nombre, 'mini')}<span><small>Líder</small><b>${esc(wsCorto(p.nombre))}</b></span></li>`).join('')}</ul>` : ''; };
  const resto = x => x.gente.filter(p => !wsLidera(p, x.a));
  /* proyectado: lo mismo, en grande y sin nada que tocar, para que cada quien encuentre su mesa desde su lugar */
  if (WS_PROY) return `<div class="ws-proy ${WS_ENTRA ? 'entra' : ''}"><header><div><p class="sa-r">Workshop de academias</p><h1>${w.fecha ? dia(w.fecha) : 'Workshop'}</h1></div>${horario}
        <b class="ws-reloj">${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}</b><button type="button" class="boton suave" onclick="wsProyecta(false)">Salir</button></header>
      ${total}
      <div class="ws-mesas">${mesas.map(x => `<article class="ws-mesa ${x.pct === 100 ? 'lista' : ''}"><header><h2>${esc(x.a.nombre)}</h2><span class="ws-pct">${x.pct}%</span></header>
        <div class="ws-barra g" role="img" aria-label="Avance: ${x.pct} por ciento"><i style="width:${x.pct}%"></i></div>
        ${lider(x)}<ul class="ws-caras">${resto(x).map(p => cara(p, x.a)).join('')}</ul>
        <p class="ws-quien">${resto(x).map(p => esc(wsCorto(p.nombre))).join(' · ')}</p></article>`).join('')}</div></div>`;
  const mesa = x => `<article class="ws-mesa ${esMia(x) ? 'mia' : ''} ${x.pct === 100 ? 'lista' : ''}" data-wsm="${x.a.id}" tabindex="0" role="button" aria-label="Abrir la mesa de ${esc(x.a.nombre)}" onclick="wsFoco(${x.a.id})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();wsFoco(${x.a.id})}">
      <header><h2>${esc(x.a.nombre)}</h2><span class="ws-pct">${x.pct}%</span></header>
      <div class="ws-barra" role="img" aria-label="Avance: ${x.pct} por ciento"><i style="width:${x.pct}%"></i></div>
      ${lider(x)}<ul class="ws-caras">${x.gente.length ? resto(x).map(p => cara(p, x.a)).join('') : '<li class="vacia">Sin profesores todavía</li>'}</ul>
    </article>`;
  const f = WS_FOCO != null ? mesas.find(x => x.a.id === WS_FOCO) : null;
  const foco = !f ? '' : `<div class="ws-velo" onclick="wsFoco(null)"></div>
    <section class="ws-foco ${WS_ENTRA ? 'entra' : ''}" role="dialog" aria-modal="true" aria-label="Mesa de ${esc(f.a.nombre)}">
      <header><div><h2>${esc(f.a.nombre)}</h2><a class="chico" href="#academia-${f.a.id}">Ver la academia</a></div><span class="ws-pct">${f.pct}%</span><button type="button" class="ws-x" onclick="wsFoco(null)" aria-label="Cerrar">×</button></header>
      <div class="ws-barra g" role="img" aria-label="Avance: ${f.pct} por ciento"><i style="width:${f.pct}%"></i></div>
      <div class="ws-foco-c"><div><h3>Profesores</h3><ul class="ws-gente">${f.gente.length ? f.gente.map(p => ficha(p, f.a)).join('') : '<li class="vacia">Sin profesores todavía</li>'}</ul>${sienta(f.a)}</div>
        <div><h3>Materias</h3><ul class="ws-mats">${f.ms.length ? f.ms.map(fila).join('') : '<li class="gris chico">Esta academia no tiene materias.</li>'}</ul>${noDio(f.a)}</div></div>
    </section>`;
  return `<header class="mu-cab ws-cab"><div><p class="sa-r">Workshop de academias${cuando}</p><h1>${w.fecha ? dia(w.fecha) : 'Workshop'}</h1></div>
      <div class="acciones-acad">${dir ? `<label class="ws-fecha"><span>Fecha</span><input type="date" value="${esc(w.fecha || '')}" onchange="setWorkshop('fecha',this.value)"></label>` : ''}<a class="boton suave" href="#muro">Ver los trabajos</a><a class="boton suave" href="#revista">Memoria completa</a>${cer ? (adm ? '<button type="button" class="boton suave" onclick="wsCierra(false)">Reabrir</button>' : '') : `${dir ? '<button type="button" class="boton suave" onclick="wsCierra(true)">Cerrar workshop</button>' : ''}<button type="button" class="boton" onclick="wsProyecta(true)">Proyectar</button>`}</div></header>
    ${!WS_OK ? '<p class="nota-p">El workshop todavía no está activado en la base.</p>' : ''}
    ${cer ? '' : horario}${total}
    <div class="ws-mesas">${mesas.map(mesa).join('')}</div>
    ${cer ? pendientes() : ''}${sinMesa.length && !cer ? `<section class="ws-sin"><h2>Sin mesa</h2><ul class="ws-gente">${sinMesa.map(g => ficha(g.p, null)).join('')}</ul></section>` : ''}${foco}`;
}
/* cerrar no borra nada: el tablero deja de moverse y lo que falta le aparece a cada quien en su bandeja */
async function wsCierra(si) {
  if (!esDireccion() || !WS_OK) return;
  if (si && !confirm('¿Cerrar el workshop? Lo que falta queda como tarea de quien lo captura.')) return;
  const cerrado_en = si ? new Date().toISOString() : null;
  if (await guardar(sb && sb.from('workshop').update({ cerrado_en }).eq('id', 1)) === false) return;
  S.workshop = { ...(S.workshop || {}), cerrado_en }; if (!sb) guardar(); WS_FOCO = null; pintar();
}
function wsNoSeDio(clave, si) {
  if (si && !confirm(`¿Quitar «${M[clave].nombre}» de este semestre? Sus datos se conservan; deja de contar en el workshop, los trabajos y la memoria.`)) return;
  setOferta(clave, 'abierta', !si);
}
async function setWorkshop(campo, v) {
  if (!esDireccion() || !['fecha', 'inicio', 'fin'].includes(campo)) return;
  const valor = campo === 'fecha' ? (v || null) : v;
  if (await guardar(sb && sb.from('workshop').update({ [campo]: valor }).eq('id', 1)) === false) return;
  S.workshop = { ...(S.workshop || {}), [campo]: valor }; if (!sb) guardar(); pintar();
}
async function setMesa(pid, aid) {
  if (!esDireccion()) return aviso('Solo el administrador acomoda las mesas');
  if (await guardar(sb && sb.from('workshop_mesas').upsert({ profesor_id: pid, academia_id: aid })) === false) return;
  S.wsMesas = [...(S.wsMesas || []).filter(x => x.profesor_id !== pid), { profesor_id: pid, academia_id: aid }]; if (!sb) guardar(); pintar();
}
let wsTic = 0;
/* con el tablero abierto, los datos se vuelven a pedir cada minuto; no interrumpe si hay una ficha abierta o se está escribiendo */
setInterval(async () => {
  if (!sb || !D || vista() !== 'workshop' || sel || wsArr != null || document.hidden || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return;
  if (!WS_PROY && ++wsTic % 3) return;   // proyectado se refresca cada 20 segundos; en la vista normal, cada minuto
  try { armar(await traer()); pintar(); } catch (e) { /* sin red: se intenta en la siguiente vuelta */ }
}, 20000);

/* ---------- vista previa: el dueño mira la plataforma como otra persona ---------- */
/* Solo cambia lo que la pantalla enseña. Mientras dura, ninguna escritura sale hacia la base. */
let YO_REAL = null, SB_REAL = null;
const duenoReal = () => { const y = YO_REAL || YO; return y.rol === 'direccion' && !!y.dueno; };
const NO_PREVIA = { data: null, error: { message: 'estás en vista previa, nada se guarda' } };
const mudo = () => { const p = new Proxy(function () {}, { get: (_, k) => (k === 'then' ? (ok, mal) => Promise.resolve(NO_PREVIA).then(ok, mal) : p), apply: () => p }); return p; };
const paso = (q, m) => (typeof q[m] === 'function' ? q[m].bind(q) : q[m]);
const sbPrevia = real => new Proxy(real, { get(t, k) {
  if (k === 'from') return n => new Proxy(t.from(n), { get: (q, m) => (['insert', 'update', 'upsert', 'delete'].includes(m) ? mudo() : paso(q, m)) });
  if (k === 'rpc') return mudo();
  if (k === 'storage') return { from: b => new Proxy(t.storage.from(b), { get: (q, m) => (['upload', 'remove', 'move', 'copy', 'update'].includes(m) ? mudo() : paso(q, m)) }) };
  return paso(t, k); } });
let ADM_PREVIA = [];
function personasPrevia() {
  const lid = [];
  for (const a of D.academias) for (const l of lideresDe(a)) {
    const p = profes().find(x => mismoNombre(l, x.nombre) || norm(l) === norm(x.nombre));
    lid.push({ v: `l:${a.id}:${lid.length}`, t: `${l} · ${a.nombre}`, yo: { rol: 'lider', academia: a.id, nombre: p ? p.nombre : l, profId: p ? p.id : null, correo: (p && p.correo) || '' } });
  }
  const pro = [...profes()].sort((x, y) => x.nombre.localeCompare(y.nombre, 'es')).map(p => ({ v: `p:${p.id}`, t: p.nombre, yo: { rol: 'profesor', academia: null, nombre: p.nombre, profId: p.id, correo: p.correo || '' } }));
  /* los otros administradores: la lista solo se conoce con la sesión real, así que se guarda al entrar a una vista previa */
  if (!YO_REAL) { const yo = (YO.correo || '').toLowerCase();
    ADM_PREVIA = [...new Set([...INVITACIONES, ...USUARIOS].filter(u => u.rol === 'direccion' && u.correo).map(u => u.correo.toLowerCase()))].filter(c => c !== yo).sort(); }
  const adm = ADM_PREVIA.map(c => { const p = profes().find(x => (x.correo || '').toLowerCase() === c), nombre = p ? p.nombre : c.split('@')[0].split(/[._]/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    return { v: `d:${c}`, t: nombre, yo: { rol: 'direccion', academia: null, nombre, profId: p ? p.id : null, correo: c } }; });
  return { lid, pro, adm };
}
function selectorPrevia() {
  if (!duenoReal() || !D) return '';
  const g = personasPrevia(), ops = l => l.map(o => `<option value="${o.v}" ${YO.previa === o.v ? 'selected' : ''}>${esc(o.t)}</option>`).join('');
  return `<select class="ver-como" aria-label="Ver la plataforma como otra persona" onchange="verComo(this.value)"><option value="">${YO_REAL ? 'Volver a mi vista' : 'Ver como…'}</option>${g.adm.length ? `<optgroup label="Administradores">${ops(g.adm)}</optgroup>` : ''}<optgroup label="Líderes de academia">${ops(g.lid)}</optgroup><optgroup label="Profesores">${ops(g.pro)}</optgroup></select>`;
}
async function verComo(v) {
  if (!duenoReal()) return;
  if (!v) return salirPrevia();
  const g = personasPrevia(), o = [...g.adm, ...g.lid, ...g.pro].find(x => x.v === v);
  if (!o) return;
  if (!YO_REAL) { YO_REAL = YO; SB_REAL = sb; if (sb) sb = sbPrevia(sb); }
  YO = { ...o.yo, dueno: false, previa: o.v, etiqueta: o.t };
  sel = null; pefEval = null; pintar.ultima = null; scrollTo(0, 0);
  if (location.hash !== '#inicio') location.hash = 'inicio'; else pintar();
}
async function salirPrevia() {
  if (!YO_REAL) return;
  YO = YO_REAL; sb = SB_REAL; YO_REAL = SB_REAL = null;
  if (sb) await cargarRemoto();
  pintar();
}
const franjaPrevia = () => (YO_REAL ? `<div class="previa" role="status"><span><b>Vista previa</b> · Así ve la plataforma ${esc(YO.nombre)} (${ROLES[YO.rol]}${YO.rol === 'lider' && A[YO.academia] ? ' · ' + esc(A[YO.academia].nombre) : ''}). Nada de lo que hagas aquí se guarda.</span><button class="mini" onclick="salirPrevia()">Volver a mi vista</button></div>` : '');

/* La dirección dice qué junta, acta o evaluación está abierta (#juntas/12, #juntas/12/acta, #pef/9): así «Atrás» regresa a la lista,
   recargar conserva el lugar y la liga se puede compartir. Si la dirección cambió, manda ella; si cambió lo abierto, se anota en la dirección. */
function leerRuta() {
  if (location.hash === leerRuta.h) return;
  leerRuta.h = location.hash;
  const [v, id, sub] = location.hash.slice(1).split('/'), n = /^\d+$/.test(id || '') ? +id : null;
  if (v === 'juntas') { selActa = sub === 'acta' ? n : null; selJunta = sub === 'acta' ? null : n; }
  if (v === 'pef') { pefEval = n; if (n != null) pefTab = 'proyectos'; }
}
function fijarRuta() {
  const v = vista(), d = v === 'juntas' ? (selActa != null ? `juntas/${selActa}/acta` : selJunta != null ? `juntas/${selJunta}` : 'juntas') : v === 'pef' ? (pefEval != null ? `pef/${pefEval}` : 'pef') : null;
  if (d == null || location.hash === '#' + d || location.hash.slice(1).split('/')[0] !== v) return;
  history.pushState(null, '', '#' + d); leerRuta.h = pintar.ultima = location.hash;
}
function pintar() {
  if (!D) return;
  leerRuta();
  document.body.classList.remove('en-puerta');
  const v = vista(), n = alertas().filter(a => a.grupo === 'decidir').length;
  const vis = visibles(), grupos = SECCIONES.map(g => g.filter(k => vis.includes(k))).filter(g => g.length), mio = grupos.find(g => g.includes(v)) || [];
  const ah = acadHash(), abierto = navAcad || ah != null;
  const item = k => { const on = k === v || (k === 'resumen' && v in SUB), a = `<a href="#${k}" class="nav-i ${on ? 'activa' : ''}" title="${VISTAS[k]}" ${on && ah == null ? 'aria-current="page"' : ''}>${ico(k)}<span>${VISTAS[k]}</span>${k === 'resumen' && n ? `<span class="cuenta">${n}</span>` : ''}${k === 'sugerencias' && esDireccion() && sugNuevas() ? `<span class="cuenta">${sugNuevas()}</span>` : ''}</a>`;
    return k !== 'academias' ? a : `<div class="nav-g">${a}<button class="nav-ch" aria-expanded="${abierto}" aria-controls="nav-acad" aria-label="${abierto ? 'Ocultar' : 'Mostrar'} la lista de academias" onclick="abrirNavAcad()">${ico('flecha')}</button></div>
      <div class="nav-sub" id="nav-acad" ${abierto ? '' : 'hidden'}>${D.academias.map(x => `<a href="#academia-${x.id}" class="${ah === x.id ? 'activa' : ''} ${YO.rol === 'lider' && esMia(x.id) ? 'mia' : ''}" ${ah === x.id ? 'aria-current="page"' : ''}>${esc(x.nombre)}</a>`).join('')}</div>`; };
  $('nav').innerHTML = grupos.map(g => `<div class="nav-s">${SEC_T[g[0]] ? `<p class="nav-t">${SEC_T[g[0]]}</p>` : ''}${g.map(item).join('')}</div>`).join('');
  const sub1 = location.hash.slice(1).split('/')[0], hondo = ah != null || sub1 === 'muro' || sub1 === 'revista' || location.hash.includes('/');   // dentro de una vista: su nombre regresa a ella
  $('ruta').innerHTML = [[SEC_T[mio[0]], mio[0] !== v || hondo ? '#' + mio[0] : ''], [v in SUB ? SUB[v] : VISTAS[v], hondo ? '#' + v : ''], [ah != null ? esc(A[ah].nombre) : sub1 === 'muro' ? 'Trabajos de alumnos' : sub1 === 'revista' ? 'Memoria' : '', '']].filter(x => x[0])
    .map(([t, h], i, l) => (i === l.length - 1 ? `<b>${t}</b>` : h ? `<a href="${h}">${t}</a>` : `<span>${t}</span>`)).join('<i>/</i>');
  const real = YO_REAL || YO, rn = real.nombre || real.correo || '';
  $('sesion').innerHTML = (rn ? `<div class="yo">${retrato(real.nombre || real.correo, 'mini')}<span class="yo-t"><b>${esc(rn)}</b><span>${ROLES[real.rol]}${real.rol === 'lider' && A[real.academia] ? ' · ' + esc(A[real.academia].nombre) : ''}</span></span></div>` : '')
    + selectorPrevia() + `<div class="yo-l"><a href="/">← Sitio LDG</a>${sb ? '<button class="suave mini" onclick="salir()">Salir</button>' : ''}</div>`;
  const sub = v in SUB ? `<div class="sub">${Object.entries(SUB).map(([k, t]) => `<a href="#${k}" class="${k === v ? 'activa' : ''}">${t}${k === 'alertas' && n ? `<span class="cuenta">${n}</span>` : ''}</a>`).join('')}</div>`
    : '';   // las vistas de cada sección ya están a la vista en el menú lateral
  $('vista').innerHTML = franjaPrevia() + sub + ({ inicio: vInicio, juntas: vJuntas, resumen: vResumen, malla: vMalla, alumno: vAlumno, academias: vAcademias, workshop: vWorkshop, pef: vPef, premios: vPremios, agenda: vAgenda, proyectos: vProyectos, sugerencias: vSugerencias, dictamen: vDictamen, equivalencias: vEquivalencias, alertas: vAlertas, exportes: vExportes, usuarios: vUsuarios, assessment: vAssessment })[v]();
  if (location.hash !== pintar.ultima) { const vv = $('vista'); pintar.ultima = location.hash; vv.classList.remove('entra'); void vv.offsetWidth; vv.classList.add('entra'); clearTimeout(pintar.t); pintar.t = setTimeout(() => vv.classList.remove('entra'), 1100); contar(vv); }
  for (const tb of $('vista').querySelectorAll('table')) { const d = document.createElement('div'); d.className = 'desliza'; tb.replaceWith(d); d.appendChild(tb); }
  pintarFicha(); fijarRuta(); salaSync(); revSync();
}
/* números que suben desde cero al entrar a una vista: <b data-cuenta="12">12</b> */
function contar(raiz) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const el of raiz.querySelectorAll('[data-cuenta]')) {
    const fin = +el.dataset.cuenta; if (!(fin > 0)) continue;
    const t0 = performance.now(), dur = Math.min(1400, 500 + fin * 40);
    const paso = t => { if (!el.isConnected) return; const k = Math.min(1, (t - t0) / dur); el.textContent = Math.round(fin * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(paso); };
    el.textContent = '0'; requestAnimationFrame(paso);
  }
}
/* de dónde vengo: la miga de cada página abre con un regreso a la vista anterior, además de su ruta */
let RUTA_PREV = '';
const rutaNom = h => { const [v, id] = String(h).slice(1).split('/'), m = /^academia-(\d+)$/.exec(v), ac = /^\d+$/.test(id || '') ? A[+id] : null;
  if (m) return A[+m[1]] ? A[+m[1]].nombre : null;
  if (v === 'muro') return ac ? 'Trabajos · ' + ac.nombre : 'Trabajos de alumnos';
  if (v === 'revista') return ac ? 'Memoria · ' + ac.nombre : 'Memoria completa';
  return visibles().includes(v) ? VISTAS[v] : null; };
const migas = (...ps) => { const prev = RUTA_PREV && RUTA_PREV !== location.hash && !ps.some(x => x[1] === RUTA_PREV) && rutaNom(RUTA_PREV) ? `<a class="vo-r" href="${esc(RUTA_PREV)}">← ${esc(rutaNom(RUTA_PREV))}</a>` : '';
  return `<p class="volver">${prev}<span class="vo-t">${ps.map(([t, h]) => (h ? `<a href="${esc(h)}">${esc(t)}</a>` : `<b>${esc(t)}</b>`)).join('<i>/</i>')}</span></p>`; };
window.addEventListener('hashchange', ev => { try { const h = new URL(ev.oldURL).hash; if (h && h !== location.hash) RUTA_PREV = h; } catch (e) {} menu(false); pintar(); });
/* menú lateral: en pantallas angostas es un cajón que se abre con el botón de la barra */
function menu(abre) { const b = document.body, on = abre ?? !b.classList.contains('menu-abierto'); b.classList.toggle('menu-abierto', on); $('menu-b')?.setAttribute('aria-expanded', on); }
function abrirNavAcad() { navAcad = !(navAcad || acadHash() != null) ; if (!navAcad && acadHash() != null) location.hash = 'academias'; localStorage.setItem('acad-nav', navAcad ? '1' : ''); pintar(); }
document.addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });
function abrir(clave) { sel = clave; pintar(); }
function cerrar() { sel = null; fichaTab = null; pintar(); }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sel && !/TEXTAREA|INPUT/.test(e.target.tagName)) cerrar(); });

const opcionesAcad = (v, vacio) => `<option value="">${vacio}</option>` + D.academias.map(a => `<option value="${a.id}" ${String(v) === String(a.id) ? 'selected' : ''}>${a.id} ${esc(a.nombre)}</option>`).join('');

/* ---------- piezas compartidas ---------- */
/* Una marca por unidad temática: llena = cubierta en LDVN. Se cuenta, no se estima. */
const tira = (c, t) => (t ? `<span class="tira" role="img" aria-label="${c} de ${t} unidades">${'<i class="on"></i>'.repeat(c)}${'<i></i>'.repeat(t - c)}</span>` : '');
/* Continuidad sobre una escala común de 0 a 100, con la marca de 60 % */
const barraCont = c => (c ? `<span class="cont ${c.pct < 60 ? 'bajo' : ''}"><span class="pista"><i style="width:${c.pct}%"></i></span><b>${c.pct} %</b></span>` : '<span class="gris">Sin medir</span>');
const enlaceMat = c => `<a href="javascript:abrir('${c}')">${esc(M[c].nombre)}</a>`;

/* ---------- inicio: lo que le toca a quien entra ---------- */
/* Lo que a una materia le falta y que esta persona puede capturar. */
function faltantes(m) {
  const c = m.clave, f = [];
  if (puedePlan(m) && !curso(c).plan) f.push('Plan de clase');
  if (puedeEntregables(m) && !entregables(c).length) f.push('Entregables');
  if (puedeCurso(m) && !ejemplos(c).length) f.push('Trabajos');
  if (puedeMateria(m) && m.plan === LDVN) {
    if (!perfil(c).entrada.length && m.semestre > 1) f.push('Perfil de entrada');
    if (!perfil(c).salida.length) f.push('Perfil de salida');
  }
  return f;
}
/* bandeja del inicio: una lista a la izquierda y, a la derecha, lo que se eligió; como un correo */
let bjTipo = '', bjPend = false, bjSel = '', BJ = {};
let panoSel = null, panoF = '';
function panoBuscar(q) {
  const n = norm(q).trim(), lis = [...document.querySelectorAll('#pn .pn-ul > li')]; let hay = 0;
  lis.forEach(li => { const v = !n || li.dataset.t.includes(n); li.hidden = !v; hay += v; });
  const nada = document.getElementById('pn-nada'); if (nada) nada.hidden = hay > 0;
}
function bjVer(id, celular = true) {
  const caja = document.getElementById('bj'), d = document.getElementById('bj-d'); if (!caja || !BJ[id]) return;
  bjSel = id; caja.querySelectorAll('.bj-it').forEach(x => x.setAttribute('aria-current', x.dataset.id === id));
  d.innerHTML = BJ[id]; d.scrollTop = 0; d.classList.remove('cambia'); void d.offsetWidth; d.classList.add('cambia');
  if (celular) caja.classList.add('ver');
}
function bjVolver() { document.getElementById('bj')?.classList.remove('ver'); document.querySelector('.bj-it[aria-current="true"]')?.focus(); }
function bjBuscar(q) {
  const n = norm(q).trim(), lis = [...document.querySelectorAll('#bj .bj-ul > li')]; let hay = 0;
  lis.forEach(li => { const v = !n || li.dataset.t.includes(n); li.hidden = !v; hay += v; });
  const nada = document.getElementById('bj-nada'); if (nada) nada.hidden = hay > 0;
}
function bjTecla(e) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const xs = [...document.querySelectorAll('#bj .bj-ul > li:not([hidden]) .bj-it')], i = xs.indexOf(document.activeElement), x = xs[Math.max(0, Math.min(xs.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
  if (!x) return; e.preventDefault(); x.focus(); bjVer(x.dataset.id, false);
}
function irBloque(id) {
  const b = document.getElementById(id); if (!b) return;
  b.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  b.classList.remove('aqui'); void b.offsetWidth; b.classList.add('aqui');
}
function irJunta(id) { selJunta = id; selActa = null; scrollTo(0, 0); if (location.hash === '#juntas/' + id) pintar(); else location.hash = 'juntas/' + id; }
function vInicio() {
  const lider = YO.rol === 'lider' && A[YO.academia] ? A[YO.academia] : null;
  const ahora = new Date().toISOString();
  const cabe = j => !lider || j.academia_id == null || esMia(j.academia_id);   // un líder ve las generales y las de sus academias
  const liga = j => `<a href="javascript:irJunta(${j.id})">${esc(j.titulo)}</a>`;
  const bloque = (titulo, n, cuerpo, extra = '', id = '') => `<section class="bloque" ${id ? `id="${id}"` : ''}><h2>${titulo}${n != null ? ` <span class="gris">${n}</span>` : ''}</h2>${cuerpo}${extra}</section>`;
  const filaMat = m => { const f = faltantes(m);
    return `<li><a href="javascript:abrir('${m.clave}')"><b>${esc(m.nombre)}</b></a><span class="clave">${cv(m.clave)}${VER_LDVN ? ' · ' + m.plan : ''}${m.semestre != null ? ' · semestre ' + m.semestre : ''}</span>
      ${f.length ? `<span class="faltan">Falta: ${f.map(esc).join(', ')}</span>` : ''}</li>`; };

  /* materias: las que imparte y, si es líder, las de su academia */
  const mias = matsVis().filter(m => imparto(m.clave));
  const deAcad = lider ? matsVis().filter(m => esMia(m.academia) && !imparto(m.clave)) : [];
  const lista = ms => `<ul class="lista mats">${ms.map(filaMat).join('')}</ul>`;
  const vacio = YO.rol === 'profesor' ? '<p class="gris">Ninguna materia te tiene como profesor. Tu líder de academia te asigna desde la ficha de la materia.</p>' : '';
  const bMias = mias.length || vacio ? bloque('Tus materias', mias.length || null, mias.length ? lista(mias) : vacio, '', 'b-mat') : '';
  const bAcad = lider ? bloque(`Academia ${esc(lider.nombre)}`, deAcad.length, deAcad.length ? lista(deAcad) : '<p class="gris">Sin materias asignadas</p>', `<p class="chico" style="margin-top:12px"><a href="#academia-${lider.id}">Entrar a la academia</a></p>`, 'b-acad') : '';

  /* juntas: lo próximo, lo que falta firmar y los acuerdos sin cumplir */
  const js = S.juntas.filter(cabe);
  const proximas = js.filter(j => !j.cerrada && j.fecha >= ahora).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const firma = YO.rol !== 'escolares' ? js.filter(j => j.cerrada && !j.firmas.some(f => f.correo === YO.correo)) : [];
  const abiertos = js.filter(j => j.cerrada).flatMap(j => j.acuerdos.filter(a => !a.hecho).map(a => ({ ...a, j })));
  const bProx = bloque('Próximas juntas', proximas.length || null, proximas.length
    ? `<ul class="agenda-j">${proximas.map(j => { const f = new Date(j.fecha);
      return `<li><a href="javascript:irJunta(${j.id})"><span class="aj-f"><b>${f.getDate()}</b>${f.toLocaleString('es-MX', { month: 'short' }).replace('.', '')}</span><span class="aj-t"><b>${esc(j.titulo)}</b><span class="clave">${f.toLocaleString('es-MX', { weekday: 'long' })} · ${f.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}${j.lugar ? ' · ' + esc(j.lugar) : ''}</span></span><span class="aj-a">${j.academia_id == null ? 'Todas las academias' : esc(A[j.academia_id]?.nombre || '')}</span></a></li>`; }).join('')}</ul>`
    : '<p class="gris">Ninguna convocada</p>', puedeConvocar() ? '<p class="chico" style="margin-top:12px"><a href="#juntas" onclick="convocando=true">Convocar una junta</a></p>' : '', 'b-prox');
  const bFirma = firma.length ? bloque('Minutas por firmar', firma.length, `<ul class="lista">${firma.map(j => `<li>${liga(j)}<span class="clave">${fecha(j.fecha, false)}</span></li>`).join('')}</ul>`, '', 'b-firma') : '';
  const bAcu = abiertos.length ? bloque('Acuerdos abiertos', abiertos.length, `<ul class="lista">${abiertos.map(a => `<li>${esc(a.texto)}<span class="clave">${a.responsable ? esc(a.responsable) + ' · ' : ''}${a.fecha_limite ? 'para el ' + fecha(a.fecha_limite + 'T12:00', false) + ' · ' : ''}${liga(a.j)}</span></li>`).join('')}</ul>`, '', 'b-acu') : '';

  /* decisiones: Dirección ve todas; un líder, las de su academia */
  const dec = esDireccion() || lider ? alertas().filter(a => a.grupo === 'decidir' && (!lider || esMia(a.academia))) : [];
  const bDec = TRANSICION && (esDireccion() || lider) ? bloque('Por decidir', dec.length, dec.length
    ? `<ul class="lista">${dec.slice(0, 6).map(a => `<li><span class="regla">${esc(a.regla)}</span>${a.clave ? `${a.clave} ${enlaceMat(a.clave)} · ` : a.academia != null && !lider ? `${esc(A[a.academia].nombre)} · ` : ''}${esc(a.texto)}</li>`).join('')}</ul>`
    : '<p class="gris">Nada pendiente</p>', dec.length > 6 ? `<p class="chico" style="margin-top:12px"><a href="#alertas" onclick="filtroGrupo='decidir';filtroRegla=''">Ver las ${dec.length}</a></p>` : '') : '';
  const bEsc = TRANSICION && YO.rol === 'escolares' ? bloque('Equivalencias', null, '<ul class="lista"><li><a href="#equivalencias">Tabla de equivalencias LDG 2021 → LDVN 2027</a></li><li><a href="#exportes">Descargar para trámite</a></li></ul>') : '';

  const yo = ETQ_OK ? miProfesor() : null;
  const bEtq = '';   // las etiquetas de cada profesor las asigna el administrador
  const misProy = yo || miProfesor() ? proyectos().filter(p => p.profesores.includes((yo || miProfesor()).id) && p.estado !== 'terminado') : [];
  const bProy = misProy.length ? bloque('Tus proyectos', misProy.length, `<ul class="lista">${misProy.map(p => `<li><a href="#proyectos"><b>${esc(p.titulo)}</b></a><span class="clave">${ESTADOS[p.estado]}${p.entrega ? ' · entrega ' + dia(p.entrega) : ''}</span></li>`).join('')}</ul>`) : '';
  const vienen = actividades().filter(a => (a.fecha_fin || a.fecha) >= hoyISO()).slice(0, 4);
  const bAgenda = AGENDA_OK && (vienen.length || puedeActAlta()) ? bloque('Agenda', vienen.length || null, vienen.length
    ? `<ul class="lista">${vienen.map(a => `<li><a href="#agenda"><b>${esc(a.titulo)}</b></a><span class="clave">${TIPOS_ACT[a.tipo]} · ${rango(a)}${a.lugar ? ' · ' + esc(a.lugar) : ''}</span></li>`).join('')}</ul>`
    : '<p class="gris">Nada programado</p>', '<p class="chico" style="margin-top:12px"><a href="#agenda">Ver la agenda</a></p>') : '';
  /* Dirección abre con el programa completo: cada academia con quien la lleva, y cómo va el PEF del periodo */
  const bAcads = esDireccion() ? bloque('Academias', D.academias.length, `<ul class="lista ini-ac">${D.academias.map(a => { const ls = lideresDe(a), d = datosAcad(a);
    return `<li><a href="#academia-${a.id}">${ls.length ? retrato(ls[0], 'mini') : '<span class="retrato sin mini"></span>'}<span><b>${esc(a.nombre)}</b><span class="clave ${ls.length ? '' : 'falta'}">${ls.length ? ls.map(esc).join(' · ') : 'Sin líder'} · ${d.ms.length} ${d.ms.length === 1 ? 'materia' : 'materias'} · ${d.eq.length} en el equipo</span></span></a></li>`; }).join('')}</ul>`, '<p class="chico" style="margin-top:12px"><a href="#academias">Ver el panorama</a></p>') : '';
  const perN = periodoActual().nombre, pfs = PEF_OK ? pefs().filter(p => p.periodo === perN) : [], sinA = pfs.filter(p => !p.asesor_id).length, sinS = pfs.filter(p => !(p.sinodal1_id && p.sinodal2_id)).length;
  const bPef = esDireccion() && (sinA || sinS) ? bloque(`PEF · ${esc(perN)}`, pfs.length, `<p class="falta">${[sinA ? `${sinA} sin asesor` : '', sinS ? `${sinS} sin sus dos sinodales` : ''].filter(Boolean).join(' · ')}</p>`, '<p class="chico" style="margin-top:12px"><a href="#pef">Ver los proyectos</a></p>') : '';
  /* PEF por evaluar: los proyectos donde quien entra es asesor o sinodal, con lo que le falta; y los puntos que captura como encargada */
  const misEval = EVAL_OK ? pefs().filter(p => veEval(p) && miLugar(p)).map(p => { const l = miLugar(p);
    return { p, rot: LUGARES.find(([c]) => LUGAR_DE[c] === l)[1], f: p.alumnos.reduce((s, al) => s + PARCIALES.filter(([k]) => notaDe(p.id, al, k, l) == null).length, 0), t: p.alumnos.length * 3,
      ac: S.evBitacora.filter(b => b.pef_id === p.id && b.tipo === 'acuerdo' && !b.firmas.some(f => (f.correo || '').toLowerCase() === miCorreo())).length }; })
    .filter(x => x.p.periodo === perN || x.f || x.ac).sort((x, y) => (y.f > 0) - (x.f > 0) || x.p.id - y.p.id) : [];
  const misPts = EVAL_OK && !esDireccion() ? Object.keys(COMPS).filter(k => soyEncargo(perN, k)).map(k => [k, pefs().filter(p => p.periodo === perN && p.etapa === 'pef').reduce((s, p) => s + p.alumnos.filter(al => puntosDe(p.id, al, k) == null).length, 0)]) : [];
  const porEval = misEval.filter(x => x.f || x.ac).length + misPts.filter(x => x[1]).length;
  const bEval = misEval.length || misPts.length ? bloque('Tus PEF', misEval.length + misPts.length, `<ul class="lista">${misPts.map(([k, n]) => `<li><a href="#pef" onclick="pefEval=null;pefTab='calif';pefPeriodo='${esc(perN)}'"><b>${COMPS[k]}</b></a><span class="clave">Lo capturas tú · ${esc(perN)}</span>${n ? `<span class="faltan">Faltan ${n} ${n === 1 ? 'alumno' : 'alumnos'}</span>` : '<span class="clave">Completo</span>'}</li>`).join('')}${misEval.map(x => `<li><a href="#pef/${x.p.id}" onclick="scrollTo(0,0)"><b>${esc(x.p.titulo)}</b></a><span class="clave">${x.rot} · ${x.p.alumnos.length} ${x.p.alumnos.length === 1 ? 'alumno' : 'alumnos'}</span>
      ${x.f || x.ac ? `<span class="faltan">${[x.f ? `Te faltan ${x.f} de ${x.t} notas` : '', x.ac ? `${x.ac} ${x.ac === 1 ? 'acuerdo' : 'acuerdos'} por firmar` : ''].filter(Boolean).join(' · ')}</span>` : `<span class="clave">${x.t ? 'Tus notas están completas' : 'Sin alumnos capturados'}</span>`}</li>`).join('')}</ul>`, '', 'b-eval') : '';
  const pl = (n, uno, varios) => (n === 1 ? uno : varios);
  /* bandeja: lo que a esta persona le toca y lo que viene, en una sola lista; al elegir una fila se lee a la derecha y de ahí se va a resolverla */
  const hoyD = hoyISO(), corto = d => { const f = new Date(d); return `${f.getDate()} ${f.toLocaleString('es-MX', { month: 'short' }).replace('.', '')}`; };
  const avance = (n, t, rot) => t ? `<div class="bj-av2"><div class="bj-barra"><i style="width:${Math.round(n / t * 100)}%"></i></div><p><b>${n}</b> de ${t} ${rot}</p></div>` : '';
  const datos = xs => `<dl class="bj-dl">${xs.filter(x => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  const TIPO_B = { pef: 'PEF', juntas: 'Juntas', malla: 'Materias', agenda: 'Agenda' };
  const wsT = wsMias();   // con el workshop cerrado, lo que quedó sin llenar y le toca a esta persona
  const items = [
    ...misPts.map(([k, n]) => { const t = pefs().filter(p => p.periodo === perN && p.etapa === 'pef').reduce((s, p) => s + p.alumnos.length, 0);
      return { id: 'pt-' + k, tipo: 'pef', pend: n > 0, titulo: COMPS[k], de: `Lo capturas tú · ${esc(perN)}`, previa: n ? `Faltan ${n} ${pl(n, 'alumno', 'alumnos')}` : 'Completo', lado: esc(perN),
        cuerpo: `<p>Los puntos de ${COMPS[k]} se capturan por alumno, una sola vez en el periodo.</p>${avance(t - n, t, 'alumnos con puntos')}`, ir: `href="#pef" onclick="pefEval=null;pefTab='calif';pefPeriodo='${esc(perN)}'"`, boton: 'Capturar puntos' }; }),
    ...misEval.map(x => ({ id: 'ev-' + x.p.id, tipo: 'pef', pend: !!(x.f || x.ac), titulo: esc(x.p.titulo), de: `${x.rot} · ${esc(x.p.periodo || perN)}`, lado: esc(x.p.periodo || perN),
      previa: x.f || x.ac ? [x.f ? `Faltan ${x.f} de ${x.t} notas` : '', x.ac ? `${x.ac} ${pl(x.ac, 'acuerdo', 'acuerdos')} por firmar` : ''].filter(Boolean).join(' · ') : x.t ? 'Tus notas están completas' : 'Sin alumnos capturados',
      cuerpo: `${avance(x.t - x.f, x.t, 'notas tuyas capturadas')}${datos([['Tu lugar', x.rot], ['Alumnos', x.p.alumnos.map(al => esc(al)).join('<br>')], ['Acuerdos', x.ac ? `${x.ac} por firmar` : '']])}`,
      ir: `href="#pef/${x.p.id}" onclick="scrollTo(0,0)"`, boton: x.f ? 'Evaluar' : 'Abrir el proyecto' })),
    ...firma.map(j => ({ id: 'fi-' + j.id, tipo: 'juntas', pend: true, titulo: esc(j.titulo), de: 'Minuta por firmar', previa: `Junta del ${fecha(j.fecha, false)}${j.acuerdos.length ? ` · ${j.acuerdos.length} ${pl(j.acuerdos.length, 'acuerdo', 'acuerdos')}` : ''}`, lado: corto(j.fecha),
      cuerpo: `<p>La minuta ya está cerrada. Léela y fírmala para que quede en acta.</p>${j.acuerdos.length ? `<ul class="bj-pts">${j.acuerdos.slice(0, 5).map(a => `<li>${esc(a.texto)}</li>`).join('')}</ul>` : ''}`, ir: `href="javascript:irJunta(${j.id})"`, boton: 'Leer y firmar' })),
    ...abiertos.map(a => { const tarde = a.fecha_limite && a.fecha_limite < hoyD;
      return { id: 'ac-' + a.j.id + '-' + (a.id ?? a.texto.length), tipo: 'juntas', pend: true, tarde, titulo: esc(a.texto), de: `Acuerdo · ${esc(a.j.titulo)}`, lado: a.fecha_limite ? corto(a.fecha_limite + 'T12:00') : '',
        previa: [a.responsable ? esc(a.responsable) : '', a.fecha_limite ? (tarde ? 'Venció el ' : 'Para el ') + fecha(a.fecha_limite + 'T12:00', false) : 'Sin fecha'].filter(Boolean).join(' · '),
        cuerpo: datos([['Responsable', a.responsable ? esc(a.responsable) : ''], ['Fecha', a.fecha_limite ? (tarde ? 'Venció el ' : '') + fecha(a.fecha_limite + 'T12:00', false) : 'Sin fecha'], ['Junta', esc(a.j.titulo)]]), ir: `href="javascript:irJunta(${a.j.id})"`, boton: 'Ver la junta' }; }),
    ...(YO.rol === 'lider' ? S.juntas.flatMap(j => j.acuerdos.map(a => ({ a, j, m: acuPide(a, j) }))) : []).filter(x => x.m && esMia(x.m.academia) && x.a.revision !== 'no_procede' && !(x.a.revision && x.a.hecho))
      .map(({ a, j, m }) => { const pide = j.academia_id == null ? 'Junta general' : esc(A[j.academia_id]?.nombre || '');
        return { id: 'rv-' + a.id, tipo: 'juntas', pend: !a.revision, titulo: esc(a.texto), de: `Petición de revisión · ${esc(m.nombre)}`, lado: corto(j.fecha), previa: a.revision ? 'La tomó tu academia' : `La pide ${pide}`,
          cuerpo: datos([['Materia', esc(m.nombre)], ['La pide', pide], ['Junta', esc(j.titulo)], ['Respuesta', a.revision ? 'La tomaron' + (a.revision_nota ? ' · ' + esc(a.revision_nota) : '') : '']]) +
            (a.revision ? '' : `<form class="alta rv-f" onsubmit="revisaAcuerdo(event,${a.id})"><input type="text" name="nota" maxlength="200" placeholder="Nota" aria-label="Nota" style="flex:1"><button name="r" value="tomada">La tomamos</button><button name="r" value="no_procede" class="suave">No procede</button></form>`),
          ir: `href="javascript:irJunta(${j.id})"`, boton: 'Ver la junta' }; }),
    ...wsT.map(x => ({ id: 'ws-' + x.m.clave, tipo: 'malla', pend: true, titulo: esc(x.m.nombre), de: `Pendiente del workshop · ${cv(x.m.clave)}`, lado: x.m.clave,
      previa: `Falta: ${x.que.map(esc).join(' · ')}`, cuerpo: `<p>Quedó pendiente del workshop y te toca capturarlo:</p><ul class="bj-pts">${x.que.map(f => `<li>${esc(f)}</li>`).join('')}</ul>`, ir: `href="javascript:abrir('${x.m.clave}')"`, boton: 'Abrir la ficha' })),
    ...[...mias, ...deAcad].filter(m => faltantes(m).length && !wsT.some(x => x.m.clave === m.clave)).map(m => ({ id: 'ma-' + m.clave, tipo: 'malla', pend: true, titulo: esc(m.nombre), de: `${cv(m.clave)}${m.semestre != null ? ' · semestre ' + m.semestre : ''}${imparto(m.clave) ? ' · la impartes' : ''}`, lado: m.clave,
      previa: `Falta: ${faltantes(m).map(esc).join(', ')}`, cuerpo: `<p>A la ficha le falta esto para quedar completa:</p><ul class="bj-pts">${faltantes(m).map(f => `<li>${esc(f)}</li>`).join('')}</ul>`, ir: `href="javascript:abrir('${m.clave}')"`, boton: 'Abrir la ficha' })),
    ...proximas.map(j => { const f = new Date(j.fecha), cuando = `${f.toLocaleString('es-MX', { weekday: 'long' })} · ${f.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`;
      return { id: 'ju-' + j.id, tipo: 'juntas', pend: false, titulo: esc(j.titulo), de: `${juntaHoy(j) ? 'Junta hoy' : 'Junta'} · ${j.academia_id == null ? 'Todas las academias' : esc(A[j.academia_id]?.nombre || '')}`, lado: corto(j.fecha), previa: `${cuando}${j.lugar ? ' · ' + esc(j.lugar) : ''}`,
        cuerpo: datos([['Cuándo', `${fecha(j.fecha, false)} · ${cuando}`], ['Dónde', j.lugar ? esc(j.lugar) : ''], ['Para', j.academia_id == null ? 'Todas las academias' : esc(A[j.academia_id]?.nombre || '')]]), ir: `href="javascript:irJunta(${j.id})"`, boton: juntaHoy(j) ? 'Entrar a la sala' : 'Ver la junta' }; }),
    ...(AGENDA_OK ? vienen : []).map((a, i) => ({ id: 'ag-' + (a.id ?? i), tipo: 'agenda', pend: false, titulo: esc(a.titulo), de: TIPOS_ACT[a.tipo], lado: corto((a.fecha || '').length > 10 ? a.fecha : a.fecha + 'T12:00'), previa: `${rango(a)}${a.lugar ? ' · ' + esc(a.lugar) : ''}`,
      cuerpo: datos([['Cuándo', rango(a)], ['Dónde', a.lugar ? esc(a.lugar) : ''], ['Tipo', TIPOS_ACT[a.tipo]]]), ir: 'href="#agenda"', boton: 'Ver la agenda' }))];
  const nPend = items.filter(x => x.pend).length, hay = k => items.filter(x => x.tipo === k).length;
  if (bjTipo && !hay(bjTipo)) bjTipo = '';
  if (bjPend && !nPend) bjPend = false;
  const vis = items.filter(x => (!bjTipo || x.tipo === bjTipo) && (!bjPend || x.pend));
  BJ = {};
  items.forEach(x => { BJ[x.id] = `<div class="bj-bar"><a class="bj-volver" href="javascript:bjVolver()">${ico('flecha')}Bandeja</a><span class="bj-chip t-${x.tipo}"><i></i>${TIPO_B[x.tipo]}</span>${x.pend ? `<span class="bj-chip ${x.tarde ? 'tarde' : 'toca'}">${x.tarde ? 'Vencido' : 'Te toca'}</span>` : ''}<a class="bj-ir" ${x.ir}>${x.boton}${ico('flecha')}</a></div>
    <header class="bj-h"><span class="bj-av t-${x.tipo}">${ico(x.tipo)}</span><div><h3>${x.titulo}</h3><p>${x.de}</p></div>${x.lado ? `<time>${x.lado}</time>` : ''}</header>
    <div class="bj-c"><p class="bj-lead">${x.previa}</p>${x.cuerpo}</div>`; });
  if (!vis.some(x => x.id === bjSel)) bjSel = vis[0]?.id || '';
  const seg = (on, rot, n, js) => `<button class="cola-tab" aria-pressed="${on}" onclick="${js};pintar()">${rot}${n != null ? `<span>${n}</span>` : ''}</button>`;
  const bCola = items.length ? `<div class="bj-w"><section class="bj" id="bj"><div class="bj-l">
    <div class="bj-cab"><h2>Bandeja</h2><div class="bj-seg" role="group" aria-label="Qué mostrar">${seg(!bjPend, 'Todo', null, 'bjPend=false')}${nPend ? seg(bjPend, 'Te toca', nPend, 'bjPend=true') : ''}</div></div>
    <label class="bj-bus"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg><input type="search" placeholder="Buscar en la bandeja" aria-label="Buscar en la bandeja" oninput="bjBuscar(this.value)"></label>
    ${Object.keys(TIPO_B).filter(hay).length > 1 ? `<div class="bj-etq" role="group" aria-label="Filtrar por tema">${Object.entries(TIPO_B).filter(([k]) => hay(k)).map(([k, t]) => `<button class="bj-e t-${k}" aria-pressed="${bjTipo === k}" onclick="bjTipo=bjTipo==='${k}'?'':'${k}';pintar()"><i></i>${t}<span>${hay(k)}</span></button>`).join('')}</div>` : ''}
    <ul class="bj-ul" onkeydown="bjTecla(event)">${vis.map(x => `<li data-t="${esc(norm(`${x.titulo} ${x.de} ${x.previa}`.replace(/<[^>]+>/g, ' ')))}"><a class="bj-it ${x.pend ? 'pend' : ''}" data-id="${x.id}" aria-current="${x.id === bjSel}" href="javascript:bjVer('${x.id}')"><span class="bj-av t-${x.tipo}">${ico(x.tipo)}</span><span class="bj-tx"><span class="bj-r1"><b>${x.titulo}</b>${x.lado ? `<time>${x.lado}</time>` : ''}</span><span class="bj-r2">${x.de}</span><span class="bj-r3 ${x.tarde ? 'tarde' : ''}">${x.previa}</span></span>${x.pend ? '<i class="bj-nv" title="Te toca"></i>' : ''}</a></li>`).join('')}</ul>
    <p class="bj-nada" id="bj-nada" hidden>Nada con ese texto</p></div>
    <div class="bj-d" id="bj-d">${BJ[bjSel] || ''}</div></section></div>` : '';
  /* panorama de administración: cada academia en una tarjeta y, al lado, cómo van PEF, fichas y juntas */
  let bPano = '';
  if (esDireccion()) {
    const pct = (n, t) => (t ? Math.round(n / t * 100) : 0);
    const acs = D.academias.map(a => { const d = datosAcad(a), ls = lideresDe(a), inc = d.ms.filter(m => faltantes(m).length), jA = S.juntas.filter(j => j.academia_id === a.id);
      return { a, d, ls, inc, prox: jA.filter(j => !j.cerrada && j.fecha >= ahora).sort((x, y) => x.fecha.localeCompare(y.fecha))[0], sinCerrar: jA.filter(j => !j.cerrada && j.fecha < ahora).length, acu: abiertos.filter(x => x.j.academia_id === a.id) }; });
    const FILTROS = [['', 'Todas', () => true], ['pend', 'Con fichas por completar', x => x.inc.length], ['sinlider', 'Sin líder', x => !x.ls.length], ['acu', 'Con acuerdos abiertos', x => x.acu.length]];
    if (!FILTROS.some(f => f[0] === panoF)) panoF = '';
    const pasa = FILTROS.find(f => f[0] === panoF)[2], vistas = acs.filter(pasa), sel = acs.find(x => x.a.id === panoSel);
    const mats = acs.flatMap(x => x.d.ms), matInc = acs.reduce((s, x) => s + x.inc.length, 0), matOk = mats.length - matInc;
    const conEq = pfs.filter(p => p.asesor_id && p.sinodal1_id && p.sinodal2_id).length;
    const lugs = LUGARES.map(([c]) => LUGAR_DE[c]), notasT = EVAL_OK ? pfs.reduce((s, p) => s + p.alumnos.length * PARCIALES.length * lugs.length, 0) : 0;
    const notasH = EVAL_OK ? pfs.reduce((s, p) => s + p.alumnos.reduce((n, al) => n + PARCIALES.reduce((k, [par]) => k + lugs.filter(l => notaDe(p.id, al, par, l) != null).length, 0), 0), 0) : 0;
    const vencidos = abiertos.filter(x => x.fecha_limite && x.fecha_limite < hoyD).length, sinCerrarT = js.filter(j => !j.cerrada && j.fecha < ahora).length;
    const dato = (n, t, tono = '') => `<div class="pn-dato ${tono}"><b>${n}</b><span>${t}</span></div>`;
    const foco = sel ? `<div class="pn-foco"><div class="pn-foco-q">${sel.ls.length ? retrato(sel.ls[0], 'mini') : '<span class="retrato sin mini"></span>'}<div><h3>${esc(sel.a.nombre)}</h3><p>${sel.ls.length ? sel.ls.map(esc).join(' · ') : 'Sin líder'} · ${sel.d.ms.length} ${pl(sel.d.ms.length, 'materia', 'materias')} · ${sel.d.eq.length} en el equipo</p></div></div>
        <div class="pn-foco-a"><a class="bj-ir" href="#academia-${sel.a.id}">Entrar${ico('flecha')}</a>${duenoReal() && sel.ls.length && !YO_REAL ? `<a class="pn-b" href="javascript:verComo('l:${sel.a.id}:0')">Ver como su líder</a>` : ''}<a class="pn-x" href="javascript:void(panoSel=null,pintar())" aria-label="Cerrar">×</a></div>
        <dl class="bj-dl">${[['Fichas', sel.inc.length ? `${sel.inc.length} por completar: ${sel.inc.slice(0, 4).map(m => `<a href="javascript:abrir('${m.clave}')">${esc(m.nombre)}</a>`).join(', ')}${sel.inc.length > 4 ? ` y ${sel.inc.length - 4} más` : ''}` : sel.d.ms.length ? 'Todas completas' : 'Sin materias'],
          ['Próxima junta', sel.prox ? `<a href="javascript:irJunta(${sel.prox.id})">${esc(sel.prox.titulo)}</a> · ${fecha(sel.prox.fecha, false)}` : 'Ninguna convocada'],
          ['Acuerdos', sel.acu.length ? `${sel.acu.length} ${pl(sel.acu.length, 'abierto', 'abiertos')}: ${sel.acu.slice(0, 2).map(x => esc(x.texto)).join(' · ')}` : 'Ninguno abierto'],
          ['Minutas', sel.sinCerrar ? `${sel.sinCerrar} sin cerrar` : '']].filter(x => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></div>` : '';
    const tarjeta = x => { const t = x.d.ms.length, ok = t - x.inc.length;
      return `<li data-t="${esc(norm(`${x.a.nombre} ${x.ls.join(' ')}`))}"><a class="pn-c" aria-current="${x.a.id === panoSel}" href="javascript:void(panoSel=${x.a.id === panoSel ? 'null' : x.a.id},pintar())">
        <span class="pn-c1">${x.ls.length ? retrato(x.ls[0], 'mini') : '<span class="retrato sin mini"></span>'}<span><b>${esc(x.a.nombre)}</b><span class="${x.ls.length ? '' : 'falta'}">${x.ls.length ? x.ls.map(l => esc(nc(l))).join(' · ') : 'Sin líder'}</span></span></span>
        <span class="pn-chips"><i>${t} ${pl(t, 'materia', 'materias')}</i><i>${x.d.eq.length} en el equipo</i>${x.acu.length ? `<i class="toca">${x.acu.length} ${pl(x.acu.length, 'acuerdo', 'acuerdos')}</i>` : ''}</span>
        <span class="pn-c3"><span><small>Fichas completas</small><b>${ok} de ${t}</b></span><span class="bj-barra"><i style="width:${pct(ok, t)}%"></i></span></span></a></li>`; };
    bPano = `<section class="pano" id="pn"><div class="pn-cab"><div><h2>Resumen</h2><p>Cómo va cada academia y qué está detenido.</p></div>
      <label class="bj-bus"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg><input type="search" placeholder="Buscar academia o líder" aria-label="Buscar academia o líder" oninput="panoBuscar(this.value)"></label></div>
      <div class="pn-fil" role="group" aria-label="Filtrar academias">${FILTROS.map(([k, t, f]) => [k, t, acs.filter(f).length]).filter(x => !x[0] || x[2]).map(([k, t, n]) => `<button class="cola-tab" aria-pressed="${panoF === k}" onclick="panoF='${k}';pintar()">${t}<span>${n}</span></button>`).join('')}</div>
      <div class="pn-g"><div class="pn-izq">${foco}<ul class="pn-ul">${vistas.map(tarjeta).join('')}</ul><p class="bj-nada" id="pn-nada" hidden>Ninguna academia con ese texto</p></div>
      <aside class="pn-der">
        ${PEF_OK ? `<div class="pn-w"><div class="pn-w-c"><div><h3>PEF · ${esc(perN)}</h3><p>${pfs.length} ${pl(pfs.length, 'proyecto', 'proyectos')} en el periodo</p></div>${pfs.length ? `<span class="pn-pct">${pct(conEq, pfs.length)}% con equipo</span>` : ''}</div>
          <div class="bj-barra"><i style="width:${pct(conEq, pfs.length)}%"></i></div>
          <div class="pn-datos">${dato(conEq, 'Con asesor y dos sinodales')}${dato(pfs.length - conEq, 'Por asignar', pfs.length - conEq ? 'toca' : '')}</div>
          ${notasT ? `<p class="pn-nota"><b>${notasH} de ${notasT}</b> notas de parciales capturadas (${pct(notasH, notasT)}%).</p>` : ''}<a class="pn-liga" href="#pef">Ver los proyectos${ico('flecha')}</a></div>` : ''}
        <div class="pn-w"><div class="pn-w-c"><div><h3>Fichas de materia</h3><p>${mats.length} materias con academia</p></div><span class="pn-pct">${pct(matOk, mats.length)}% completas</span></div>
          <div class="pn-seg">${acs.filter(x => x.d.ms.length).map(x => `<i title="${esc(x.a.nombre)}: ${x.d.ms.length - x.inc.length} de ${x.d.ms.length}" style="flex:${x.d.ms.length}"><b style="width:${pct(x.d.ms.length - x.inc.length, x.d.ms.length)}%"></b></i>`).join('')}</div>
          <div class="pn-datos">${dato(matOk, 'Completas')}${dato(matInc, 'Por completar', matInc ? 'toca' : '')}</div>
          <p class="pn-nota">Cada tramo de la barra es una academia; lo relleno es lo que ya tiene completo.</p></div>
        <div class="pn-w"><div class="pn-w-c"><div><h3>Juntas y acuerdos</h3><p>${proximas.length ? `Próxima: ${esc(proximas[0].titulo)} · ${corto(proximas[0].fecha)}` : 'Ninguna junta convocada'}</p></div></div>
          <div class="pn-datos tres">${dato(proximas.length, 'Convocadas')}${dato(sinCerrarT, 'Minutas sin cerrar', sinCerrarT ? 'toca' : '')}${dato(abiertos.length, vencidos ? `Acuerdos abiertos · ${vencidos} ${pl(vencidos, 'vencido', 'vencidos')}` : 'Acuerdos abiertos', vencidos ? 'tarde' : '')}</div>
          <a class="pn-liga" href="#juntas">Ver las juntas${ico('flecha')}</a></div>
        ${PREMIOS_OK ? (() => { const an = new Date().getFullYear(), n = premios().filter(p => p.anio === an).length, antes = premios().filter(p => p.anio === an - 1).length;
          return `<div class="pn-w"><div class="pn-w-c"><div><h3>Premios · ${an}</h3><p>${premios().length} en total</p></div></div>
          <div class="pn-datos">${dato(`<span data-cuenta="${n}">${n}</span>`, 'Este año')}${dato(antes, 'En ' + (an - 1))}</div><a class="pn-liga" href="#premios">Ver los premios${ico('flecha')}</a></div>`; })() : ''}
      </aside></div></section>`;
  }
  const porLlenar = deAcad.filter(m => faltantes(m).length).length;
  const bAcadC = lider && items.length && porLlenar ? bloque(`Academia ${esc(lider.nombre)}`, deAcad.length, `<p class="gris">${deAcad.length - porLlenar} de ${deAcad.length} fichas completas. Las ${porLlenar === 1 ? 'que falta está' : 'que faltan están'} arriba, en tu Bandeja.</p>`, `<p class="chico" style="margin-top:12px"><a href="#academia-${lider.id}">Entrar a la academia</a></p>`, 'b-acad') : bAcad;
  const izq = bMias + bProy + bEtq + bAcadC + (bPano ? '' : bAcads + bPef) + bDec + bEsc, der = items.length ? '' : bProx + bAgenda;   // juntas y agenda ya van en la bandeja; solo se muestran aparte si la bandeja está vacía
  /* cabecera: quién entra, con su retrato */
  const yoP = miProfesor(), nom = yoP?.nombre || YO.nombre || '';
  const hoyL = new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
  return `<header class="saludo">${nom ? `<div class="saludo-foto">${retrato(nom)}${yoP && !YO_REAL ? `<label class="saludo-cam" title="${yoP.foto ? 'Cambiar mi foto' : 'Subir mi foto'}"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8.5h3l1.5-2.5h7L17 8.5h3v10H4z"/><circle cx="12" cy="13" r="3.2"/></svg><span class="oculto">${yoP.foto ? 'Cambiar mi foto' : 'Subir mi foto'}</span><input type="file" accept="image/jpeg,image/png,image/webp" hidden onchange="setFoto(${yoP.id},this)"></label>` : ''}</div>` : ''}<div class="saludo-t"><p class="saludo-f">${hoyL}</p><h1>${nom ? 'Hola, ' + esc(nom.split(' ')[0]) : 'Inicio'}</h1>${sb || YO_REAL ? `<p class="saludo-r">${ROLES[YO.rol]}${lider ? ' · ' + esc(lider.nombre) : ''}</p>` : ''}</div></header>
  ${bCola}
  ${bPano}
  ${izq && der ? `<div class="dos inicio"><div>${izq}</div><div>${der}</div></div>` : `<div class="inicio">${izq || der}</div>`}`;
}

/* ---------- resumen ---------- */
function vResumen() {
  const al = alertas(), g = k => al.filter(a => a.grupo === k);
  const conteo = (titulo, total, partes) => `<div class="conteo"><div class="rot"><b>${titulo}</b><span class="gris">${total} materias</span></div>
    <div class="unidades">${partes.map(([t, n]) => `<i class="u ${claseTipo(t)}" title="${t}"></i>`.repeat(n)).join('')}</div>
    <ul class="claves">${partes.filter(([, n]) => n).map(([t, n, rot]) => `<li><span class="tipo ${claseTipo(t)}">${rot || t}</span><b>${n}</b></li>`).join('')}</ul></div>`;
  const n21 = t => D.equivalencias.filter(e => e.tipo === t).length, vn = mats(LDVN), nvn = t => vn.filter(m => tipoDe(m) === t).length;
  const decidir = g('decidir');
  const frac = (a, b) => `<td class="num ${b && a === b ? '' : 'gris'}">${b ? `${a} de ${b}` : '—'}</td>`;
  const filaCap = (rot, ms, dict) => {
    const conEntrada = ms.filter(m => m.semestre > 1);
    return `<tr><td>${rot}</td><td class="num">${ms.length}</td>${frac(conEntrada.filter(m => perfil(m.clave).entrada.length).length, conEntrada.length)}
      ${frac(ms.filter(m => perfil(m.clave).salida.length).length, ms.length)}${frac(ms.filter(m => entregables(m.clave).length).length, ms.length)}<td>${dict}</td></tr>`;
  };
  const sinAcad = vn.filter(m => academiaDe(m) == null);
  return `<div class="encabezado"><h1>Transición</h1></div>
  <section class="bloque"><h2>Equivalencias</h2>
    ${conteo(LDG, D.equivalencias.length, [['Directa', n21('Directa')], ['Parcial', n21('Parcial')], ['Sin equivalencia', n21('Sin equivalencia')]])}
    ${conteo(LDVN, vn.length, [['Directa', nvn('Directa'), 'Con antecedente directo'], ['Parcial', nvn('Parcial'), 'Con antecedente parcial'], ['Nueva', nvn('Nueva'), 'Nueva'], ['Pendiente', nvn('Pendiente'), 'Sin medir']])}
  </section>
  <section class="bloque"><h2>Continuidad por academia</h2>
    <table class="compacta"><thead><tr><th>Academia</th><th>Líder</th><th class="num">Materias 2021</th><th>Con equivalente en LDVN<span class="escala"><i>0</i><i style="left:60%">60</i><i style="left:100%">100 %</i></span></th><th>Dictamen</th></tr></thead><tbody>
    ${D.academias.map(a => { const c = continuidad(a.id); return `<tr><td><a href="#dictamen">${a.id} ${esc(a.nombre)}</a></td><td>${esc(lideresDe(a).map(nc).join(' y '))}</td><td class="num">${c ? c.n : '—'}</td><td>${barraCont(c)}</td><td class="${S.dictamen[a.id] ? '' : 'gris'}">${S.dictamen[a.id] || 'Por definir'}</td></tr>`; }).join('')}
    </tbody></table></section>
  <div class="dos">
  <section class="bloque"><h2>Por decidir <span class="gris">${decidir.length}</span></h2>
    ${decidir.length ? `<ul class="lista">${decidir.map(a => `<li><span class="regla">${esc(a.regla)}</span>${a.clave ? `${a.clave} ${enlaceMat(a.clave)} · ` : a.academia != null ? `${esc(A[a.academia].nombre)} · ` : ''}${esc(a.texto)}</li>`).join('')}</ul>` : '<p class="gris">Nada pendiente</p>'}
  </section>
  <section class="bloque"><h2>Captura LDVN <span class="gris">${g('capturar').length} por capturar</span></h2>
    <table class="compacta"><thead><tr><th>Academia</th><th class="num">Materias</th><th class="num">Perfil de entrada</th><th class="num">Perfil de salida</th><th class="num">Entregables</th><th>Dictamen</th></tr></thead><tbody>
    ${D.academias.map(a => filaCap(`${a.id} ${esc(a.nombre)}`, vn.filter(m => academiaDe(m) === a.id), S.dictamen[a.id] ? esc(S.dictamen[a.id]) : '<span class="gris">Por definir</span>')).join('')}
    ${sinAcad.length ? filaCap('Sin academia', sinAcad, '') : ''}
    </tbody></table>
    <p class="chico gris" style="margin-top:14px"><a href="#alertas" onclick="filtroGrupo='fuente';filtroRegla=''">${g('fuente').length} puntos por revisar en la fuente</a></p>
  </section></div>`;
}

/* ---------- malla ---------- */
/* Resumen gráfico de cada año: cuatro pictogramas de lo que el alumno hace y una barra de cuánta autonomía tiene.
   Acompaña al texto del alcance; está fijo aquí, no se captura. */
const ICO = {
  dibuja: '<path d="M4 20c3-9 5 3 8-6s4-1 8-9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  compone: '<rect x="3" y="3" width="9" height="9"/><circle cx="17" cy="16" r="4.5"/><path d="M3 21l4.5-7 4.5 7z"/>',
  concepto: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" fill="none" stroke="currentColor" stroke-width="2.6"/>',
  herramienta: '<path d="M5 3l14 9-6 1.5 3.5 6-2.6 1.5-3.5-6L6 19z"/>',
  marca: '<rect x="3" y="3" width="18" height="18"/><circle cx="12" cy="12" r="5" fill="var(--fondo)"/>',
  editorial: '<path d="M4 3h16v18H4z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7.5 7h3.5v10H7.5zM13 7h3.5v4H13zM13 13h3.5v4H13z"/>',
  empaque: '<path d="M12 2l9 5v10l-9 5-9-5V7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M3 7l9 5 9-5M12 12v10" fill="none" stroke="currentColor" stroke-width="2"/>',
  informacion: '<circle cx="12" cy="12" r="10"/><path d="M6.5 12h9M12 7.5l4.5 4.5-4.5 4.5" fill="none" stroke="var(--fondo)" stroke-width="2.4"/>',
  estrategia: '<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2"/>',
  usuario: '<circle cx="12" cy="7.5" r="4.5"/><path d="M3 22a9 9 0 0 1 18 0z"/>',
  interfaz: '<path d="M3 4h18v16H3z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 4h18v5H3z"/><path d="M6.5 13h6M6.5 16.5h10" stroke="currentColor" stroke-width="2"/>',
  gestion: '<path d="M3 4h10v4H3zM8 10h13v4H8zM5 16h9v4H5z"/>',
  servicio: '<path d="M6 6l12 3-6 10z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="6" cy="6" r="3.5"/><circle cx="18" cy="9" r="3.5"/><circle cx="12" cy="19" r="3.5"/>',
  sustentable: '<path d="M20 12a8 8 0 1 1-3-6.2" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M13.5 2.5l5.5 3-3.6 5z"/>',
  tendencia: '<path d="M3 19l6-7 4 3 8-10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M15 4h7v7z"/>',
  investiga: '<circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M15 15l6.5 6.5" stroke="currentColor" stroke-width="3"/>',
  prototipo: '<path d="M12 3l9 4.5-9 4.5-9-4.5z"/><path d="M3 12l9 4.5 9-4.5M3 16.5L12 21l9-4.5" fill="none" stroke="currentColor" stroke-width="2"/>',
  prueba: '<path d="M3 3h18v18H3z"/><path d="M7 12.5l3.5 3.5L17 8.5" fill="none" stroke="var(--fondo)" stroke-width="2.6"/>',
  presenta: '<path d="M3 4h18v12H3z"/><path d="M12 16v3M7 21.5l5-3 5 3" fill="none" stroke="currentColor" stroke-width="2"/>'
};
const GRAF_ANIO = {
  1: [['dibuja', 'Dibuja'], ['compone', 'Compone'], ['concepto', 'Concepto'], ['herramienta', 'Herramientas']],
  2: [['marca', 'Identidad'], ['editorial', 'Editorial'], ['empaque', 'Empaque'], ['informacion', 'Información']],
  3: [['estrategia', 'Estrategia'], ['usuario', 'Usuario'], ['interfaz', 'Interfaces'], ['gestion', 'Gestión']],
  4: [['servicio', 'Servicios'], ['sustentable', 'Sustentable'], ['tendencia', 'Tendencias'], ['investiga', 'Investiga']],
  5: [['concepto', 'Concepto'], ['prototipo', 'Prototipa'], ['prueba', 'Prueba'], ['presenta', 'Presenta']]
};
const AUTONOMIA = ['', 'Ejercicios con guía cercana', 'Proyectos con brief dado', 'Define parte del problema', 'Define el problema', 'Autonomía profesional'];
function graficoAnio(a) {
  const g = GRAF_ANIO[a]; if (!g) return '';
  return `<ul class="anio-g" aria-label="En resumen">${g.map(([k, t]) => `<li><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">${ICO[k]}</svg><span>${t}</span></li>`).join('')}</ul>
    <div class="anio-au" role="img" aria-label="Autonomía ${a} de 5: ${AUTONOMIA[a]}"><span class="au-b">${[1, 2, 3, 4, 5].map(k => `<i class="${k <= a ? 'on' : ''}"></i>`).join('')}</span><span class="au-t">${AUTONOMIA[a]}</span></div>`;
}
/* los Estudios son el eje de cada semestre: van primero en su columna y se distinguen */
const NO_ESTUDIO = ['DX2147'];   // Introducción a la Composición Visual se llama «Estudio de…» pero no está catalogada como Estudio
const esEstudio = m => /^estudio\b/i.test(m.nombre) && !NO_ESTUDIO.includes(m.clave);
function vMalla() {
  const dec = alertas().filter(a => a.grupo === 'decidir'), nDec = c => dec.filter(a => a.clave === c).length;
  const pares = sel ? (M[sel].plan === LDG ? [eqDe(sel)?.a] : eqHacia(sel).map(e => e.de)).filter(Boolean) : [];
  const plan = p => {
    const ms = mats(p), mueve = esDireccion();
    const con = [...new Set(ms.map(m => m.semestre).filter(s => s != null))], tope = Math.max(9, ...con);   // la carrera tiene nueve semestres
    const sems = (mueve ? [...new Set([...Array.from({ length: tope }, (_, i) => i + 1), ...con])] : con).sort((a, b) => a - b);
    const boton = m => {
      const es = etqDeMat(m.clave), laMia = etqMalla ? es.find(x => x.etiqueta_id === +etqMalla) : null;
      const fuera = (filtroAcad !== '' && String(academiaDe(m)) !== filtroAcad) || (etqMalla && !laMia), n = nDec(m.clave), t = tipoDe(m);
      return `<button class="mat ${esEstudio(m) ? 'estudio' : ''} ${m.clave === sel ? 'sel' : ''} ${pares.includes(m.clave) ? 'par' : ''} ${fuera ? 'fuera' : ''}" ${mueve ? `data-matsem="${m.clave}" data-de="${m.semestre ?? ''}" data-mueve` : ''} onclick="abrir('${m.clave}')">
          <span class="n">${esc(m.nombre)}</span><span class="meta">${VER_LDVN ? `<span class="tipo ${claseTipo(t)}" title="${t}"></span>` : ''}${cv(m.clave)}${m.creditos ? ` · ${m.creditos} cr` : ''}${VER_LDVN && n ? `<span class="av" title="Por decidir">${n} por decidir</span>` : ''}</span>
          ${laMia ? `<span class="etq-m una">${puntos(laMia.nivel)}<span>${NIVELES[laMia.nivel]}</span></span>` : !etqMalla && es.length ? `<span class="etq-m">${es.map(x => `<span>${puntos(x.nivel)}${esc(x.e.nombre)}</span>`).join('')}</span>` : ''}</button>`;
    };
    const sin = ms.filter(m => m.semestre == null);
    /* encima de las columnas de cada año, su alcance: qué hace ya el alumno al terminarlo. Lo escribe el administrador */
    const ORD = ['1.er', '2.º', '3.er', '4.º', '5.º', '6.º'], porAnio = [...new Set(sems.map(s => Math.ceil(s / 2)))], edAlc = mueve && ALC_OK;
    const anios = p !== LDG || !ALC_OK || !(edAlc || porAnio.some(a => S.alcances[a])) ? '' : porAnio.map(a => { const t = S.alcances[a] || '';
      return `<div class="anio" style="grid-column:span ${sems.filter(s => Math.ceil(s / 2) === a).length}"><div class="anio-r">${ORD[a - 1]} año</div>${graficoAnio(a)}${edAlc
        ? `<textarea rows="4" maxlength="400" aria-label="Alcance del ${ORD[a - 1]} año" placeholder="Qué hace ya el alumno al terminar el año" onchange="setAlcance(${a},this.value)">${esc(t)}</textarea>`
        : `<p>${esc(t)}</p>`}</div>`; }).join('');
    /* las materias sin semestre van en una bandeja aparte, debajo: así los nueve semestres caben a lo ancho */
    return `<section class="plan"><h2>${VER_LDVN ? p : 'Plan 2021'} <span class="gris">${ms.length} materias</span></h2>
      ${ETQ_OK && p === LDG ? progresion(ms) : ''}
      <div class="rejilla ${anios ? 'con-anios' : ''} ${anios && sems.length % 2 ? 'impar' : ''}" style="--sems:${sems.length}">${anios}${sems.map(s => `<div class="col" ${mueve ? `data-sem="${s}"` : ''}><div class="sem">Semestre ${s}</div>${ms.filter(m => m.semestre === s).sort((x, y) => esEstudio(y) - esEstudio(x)).map(boton).join('')}</div>`).join('')}</div>
      ${sin.length || mueve ? `<div class="col sin-sem" ${mueve ? 'data-sem=""' : ''}><div class="sem">Sin semestre <span class="gris">${sin.length}</span></div><div class="bandeja">${sin.map(boton).join('') || '<span class="gris chico">Suelta aquí una materia para dejarla sin semestre.</span>'}</div></div>` : ''}
    </section>`;
  };
  const op = (v, t) => `<button class="${planMalla === v ? 'on' : ''}" onclick="planMalla='${v}';pintar()">${t}</button>`;
  return `<div class="encabezado"><h1>Materias</h1><div class="controles">
    ${VER_LDVN ? `<div class="segmento">${op(LDVN, LDVN)}${op(LDG, LDG)}${op('ambos', 'Ambos')}</div>` : ''}
    ${ETQ_OK && etqs().length ? `<select aria-label="Etiqueta" onchange="etqMalla=this.value;pintar()"><option value="">Todas las etiquetas</option>${etqs().map(e => `<option value="${e.id}" ${String(e.id) === String(etqMalla) ? 'selected' : ''}>${esc(e.nombre)}</option>`).join('')}</select>` : ''}
    <select onchange="filtroAcad=this.value;pintar()">${opcionesAcad(filtroAcad, 'Todas las academias')}</select></div></div>
    ${ETQ_OK ? adminEtq() : ''}
    ${esDireccion() ? '<p class="chico gris" style="margin:-10px 0 18px">Arrastra una materia a otra columna para cambiarla de semestre.</p>' : ''}
    ${!VER_LDVN ? '' : `<div class="leyenda">${['Directa', 'Parcial', 'Sin equivalencia', 'Nueva', 'Pendiente'].map(t => `<span class="tipo ${claseTipo(t)}">${t === 'Pendiente' ? 'Sin medir' : t}</span>`).join('')}</div>`}
    ${planMalla !== LDG ? plan(LDVN) : ''}${planMalla !== LDVN ? plan(LDG) : ''}`;
}

/* ---------- ficha ---------- */
/* Es la guía de quien llega a impartirla: para qué, qué temas, cómo se da, qué se entrega y cómo se ve un buen resultado.
   Quien la imparte solo llena tres cosas, numeradas. Lo curricular (pestaña Plan de estudios) es del administrador. */
/* ---------- plan analítico: temario con sus niveles, actividades, evaluación y el documento que se descarga ---------- */
const paTemas = m => (m.temario.length ? m.temario : (m.unidades || []).map(t => ({ t })));
const paCuenta = ns => (ns || []).reduce((n, x) => n + 1 + paCuenta(x.s), 0);
const paSub = ns => (ns && ns.length ? `<ul>${ns.map(x => `<li>${esc(x.t)}${paSub(x.s)}</li>`).join('')}</ul>` : '');
function paTemario(m) {
  const us = paTemas(m);
  if (!us.length) return '<p class="gris">Sin capturar</p>';
  return `<div class="pa-us">${us.map((u, i) => { const n = paCuenta(u.s), cab = `<i aria-hidden="true">${i + 1}</i><b>${esc(u.t)}</b>${n ? `<span>${n} ${n === 1 ? 'tema' : 'temas'}</span>` : ''}`;
    return n ? `<details class="pa-u"><summary>${cab}</summary>${paSub(u.s)}</details>` : `<div class="pa-u"><p class="pa-uc">${cab}</p></div>`; }).join('')}</div>`;
}
const paActs = m => (m.actDocente.length || m.actIndep.length ? `<h3>Actividades de aprendizaje</h3><div class="pa-acts">${[['Con el profesor', m.actDocente], ['Independientes', m.actIndep]].filter(x => x[1].length).map(([t, xs]) => `<div><h4>${t}</h4><ul>${xs.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div>` : '');
const paEval = m => (m.evaluacion.length ? `<h3>Evaluación</h3><ul class="pa-ev">${m.evaluacion.map(e => `<li><span>${esc(e.t)}</span>${e.p != null ? `<i style="--p:${e.p}%" aria-hidden="true"></i><b>${e.p}%</b>` : ''}</li>`).join('')}</ul>` : '');
const paComp = c => { const co = compDe(c); return co ? `<div class="pa-comp"><b aria-hidden="true">${co.n}</b><p><span>Competencia ${co.n} que impacta · ${esc(co.corto)}</span>${esc(co.texto)}</p></div>` : ''; };
const paReq = c => { const cs = candados(); return { req: cs.filter(x => x.a === c && x.tipo !== 'Simultánea').map(x => x.de), sim: cs.filter(x => x.a === c && x.tipo === 'Simultánea').map(x => x.de), abre: cs.filter(x => x.de === c && x.tipo !== 'Simultánea').map(x => x.a) }; };
const paCand = c => { const r = paReq(c), f = (t, xs, k) => (xs.length ? `<div class="${k}"><dt>${t}</dt><dd>${xs.map(x => `<a href="javascript:abrir('${x}')">${esc(M[x]?.nombre || x)}</a>`).join('')}</dd></div>` : '');
  return r.req.length || r.sim.length || r.abre.length ? `<h3>Candados</h3><dl class="pa-cand">${f('Antes hay que aprobar', r.req, 'req')}${f('Se lleva a la par de', r.sim, 'sim')}${f('Al aprobarla abre', r.abre, 'abre')}</dl>` : ''; };
function irSec(k) { document.getElementById('fs-' + k)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
/* el plan analítico como documento institucional: New June, #333333, firmas LDG y EAD; se guarda como PDF desde la impresión */
function descargarPlan(c) {
  const m = M[c]; if (!m) return;
  const ac = A[academiaDe(m)], co = compDe(c), us = paTemas(m), clave = m.claveOficial || (/^SC-/.test(c) ? '' : c);
  const num = (ns, pre) => (ns && ns.length ? `<ol>${ns.map((x, i) => `<li><span class="pd-n">${pre}${i + 1}</span><span>${esc(x.t)}${num(x.s, `${pre}${i + 1}.`)}</span></li>`).join('')}</ol>` : '');
  const lista = xs => `<ul>${xs.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  const dato = (t, v) => (v || v === 0 ? `<div><dt>${t}</dt><dd>${esc(String(v))}</dd></div>` : '');
  document.getElementById('plan-imp')?.remove();
  const d = document.createElement('section'); d.id = 'plan-imp'; d.className = 'pd';
  d.innerHTML = `<header class="pd-cab"><img class="pd-udem" src="/assets/udem-tag.png" alt="UDEM" width="120" height="60"><p class="pd-pleca">Plan analítico</p><p class="pd-r">Licenciatura en Diseño Gráfico · Plan ${esc(m.plan.replace(/^\D+/, ''))}</p>
      <h1>${esc(m.nombre)}</h1>
      <dl class="pd-datos">${dato('Clave', clave)}${dato('Semestre', m.semestre)}${dato('Créditos', m.creditos)}${dato('Horas', m.horas)}${dato('Academia', ac?.nombre)}${/^SC-/.test(c) ? dato('Concentración', cv(c)) : ''}</dl></header>
    <section class="pd-s"><h2>Fines de aprendizaje o formación</h2><p class="pd-obj">${m.objetivo ? esc(m.objetivo) : 'Sin capturar'}</p></section>
    ${co ? `<section class="pd-s pd-comp"><h2>Competencia que impacta</h2><p><b>${co.n} · ${esc(co.corto)}</b>${esc(co.texto)}</p></section>` : ''}
    ${(() => { const r = paReq(c), n = xs => xs.map(x => esc(M[x]?.nombre || x)).join(', '); return r.req.length || r.sim.length ? `<section class="pd-s pd-comp"><h2>Seriación</h2><p>${r.req.length ? `<b>Antes hay que aprobar</b>${n(r.req)}` : ''}</p>${r.sim.length ? `<p><b>Se lleva a la par de</b>${n(r.sim)}</p>` : ''}</section>` : ''; })()}
    <section class="pd-s"><h2>Contenido temático</h2>${us.length ? `<div class="pd-tem">${us.map((u, i) => `<div class="pd-u"><h3><span>${i + 1}</span>${esc(u.t)}</h3>${num(u.s, `${i + 1}.`)}</div>`).join('')}</div>` : '<p>Sin capturar</p>'}</section>
    ${m.actDocente.length || m.actIndep.length ? `<section class="pd-s pd-dos">${m.actDocente.length ? `<div><h2>Actividades de aprendizaje bajo conducción de un académico</h2>${lista(m.actDocente)}</div>` : ''}${m.actIndep.length ? `<div><h2>Actividades de aprendizaje independientes</h2>${lista(m.actIndep)}</div>` : ''}</section>` : ''}
    ${m.evaluacion.length ? `<section class="pd-s pd-ev"><h2>Criterios de evaluación</h2><table>${m.evaluacion.map(e => `<tr><td>${esc(e.t)}</td><td>${e.p != null ? e.p + '%' : ''}</td></tr>`).join('')}${m.evaluacion.every(e => e.p != null) ? `<tr class="t"><td>Total</td><td>${m.evaluacion.reduce((n, e) => n + e.p, 0)}%</td></tr>` : ''}</table></section>` : ''}
    <footer class="pd-pie"><span class="acta-logos"><img class="ldg" src="/assets/ldg-udem.png" alt="Licenciatura en Diseño Gráfico · UDEM" width="74" height="44"><img src="/assets/ead-negro.svg" alt="Escuela de Arte y Diseño · Universidad de Monterrey" width="90" height="44"></span><span class="pd-f">${esc([clave, m.nombre].filter(Boolean).join(' · '))}</span></footer>`;
  document.body.appendChild(d);
  const titulo = document.title, fin = () => { document.body.classList.remove('imp-plan'); document.title = titulo; d.remove(); window.removeEventListener('afterprint', fin); };
  document.title = ['Plan analítico', clave, m.nombre].filter(Boolean).join(' · ');
  d.insertAdjacentHTML('beforeend', '<style>@page{margin:18mm 0}@page:first{margin-top:0}</style>');
  document.body.classList.add('imp-plan'); window.addEventListener('afterprint', fin);
  Promise.all([...d.querySelectorAll('img')].map(i => (i.decode ? i.decode().catch(() => {}) : 0))).then(() => window.print());
}

function pintarFicha() {
  const f = $('ficha');
  document.body.classList.toggle('con-ficha', !!sel);
  f.hidden = !sel;
  if (!sel) return;
  if (!M[sel]) { sel = null; f.hidden = true; document.body.classList.remove('con-ficha'); return; }
  const m = M[sel], ac = A[academiaDe(m)], p = perfil(sel), als = VER_LDVN ? alertas().filter(a => a.clave === sel) : [];
  const conTabs = esDireccion() || m.plan !== LDG;
  const tab = !conTabs ? 'periodo' : fichaTab || (m.plan === LDG ? 'periodo' : 'plan');   // LDVN aún no se imparte: abre en lo curricular
  const pasos = captura(m).slice(0, 3), mios = pasos.filter((x, i) => [puedePlan(m), puedeEntregables(m), puedeCurso(m)][i]), faltan = mios.filter(x => !x[1]).length, llena = mios.length > 0;
  const paso = (i, t) => `<h3 class="fp"><i class="${pasos[i][1] ? 'ok' : ''}" aria-hidden="true">${pasos[i][1] ? '✓' : i + 1}</i>${t}${pasos[i][1] ? '' : '<span class="fp-f">falta</span>'}</h3>`;
  const esLiga = t => /^https?:\/\/\S+$/i.test((t || '').trim());
  const eqs = m.plan === LDG ? [eqDe(sel)].filter(Boolean) : eqHacia(sel);
  const cs = candados().filter(c => c.a === sel || c.de === sel), sug = VER_PERFIL ? sugeridos(m) : [];
  const edita = puedeMateria(m), edCurso = puedeCurso(m), edPlan = puedePlan(m), cu = curso(sel);
  const prev = edita ? [...new Set(salidasPrevias(m).map(x => x.h))].filter(h => !p.entrada.some(x => norm(x) === norm(h))) : [];
  const doble = dobles().find(([a]) => a === sel), t = tipoDe(m);
  const notas = k => als.filter(a => a.grupo === k).map(a => `<p class="nota ${k}"><b>${esc(a.regla)}.</b> ${esc(a.texto)}</p>`).join('');
  const area = (accion, ok, ph) => `<textarea ${no(ok)} placeholder="${ok ? ph : 'Sin capturar'}" onchange="${accion}">`;
  const quita = (ok, accion) => (ok ? `<button class="suave mini" onclick="${accion}">Quitar</button>` : '');
  const habs = lado => `${p[lado].length ? `<ul class="filas">${p[lado].map((h, i) => `<li><span>${esc(h)}</span>${quita(edita, `quitarHabilidad('${lado}',${i})`)}</li>`).join('')}</ul>` : '<p class="gris">Sin capturar</p>'}
    ${edita ? `<form class="alta corta" data-f="${lado}" onsubmit="addHabilidad(event,'${lado}')"><input type="text" name="h" required placeholder="Habilidad" aria-label="Habilidad"><button class="suave">Agregar</button></form>` : ''}`;
  f.innerHTML = `<button class="cerrar" onclick="cerrar()" aria-label="Cerrar">×</button>
    <p class="sobre">${cv(m.clave)} · ${m.plan}</p><h2>${esc(m.nombre)}</h2>
    <dl class="datos"><div><dt>Semestre</dt><dd>${m.semestre ?? '—'}</dd></div><div><dt>Créditos</dt><dd>${m.creditos ?? '—'}</dd></div><div><dt>Horas</dt><dd>${m.horas ?? '—'}</dd></div></dl>
    ${paComp(sel)}
    ${notas('decidir')}
    ${conTabs ? `<div class="segmento pestanas" role="tablist">${[['periodo', 'Este periodo'], ['plan', 'Plan de estudios']].map(([k, r]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" onclick="fichaTab='${k}';pintarFicha()">${r}</button>`).join('')}</div>` : ''}
    ${tab === 'periodo' ? `
    <nav class="f-idx" aria-label="Secciones de la ficha">${[['plan', 'Plan analítico'], ['periodo', 'Este periodo'], ['personas', 'Personas']].map(([k, t]) => `<button type="button" onclick="irSec('${k}')">${t}</button>`).join('')}</nav>
    <h3 class="f-sec" id="fs-plan">Plan analítico${m.plan === LDG ? `<button type="button" class="suave mini" onclick="descargarPlan('${sel}')">Descargar PDF</button>` : ''}</h3>
    <h3>Objetivo</h3>${m.objetivo ? `<p class="pa-obj">${esc(m.objetivo)}</p>` : '<p class="gris">Sin capturar</p>'}
    ${paCand(sel)}
    <h3>Temario</h3>${paTemario(m)}
    ${paActs(m)}
    ${paEval(m)}
    <h3 class="f-sec" id="fs-periodo">Este periodo</h3>
    ${m.temas.length ? `<h3>Temas y proyectos de la academia</h3><ol class="pa-tp">${m.temas.map(t => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}
    ${llena ? `<p class="fp-r ${faltan ? '' : 'ok'}">${faltan ? `Te ${faltan === 1 ? 'falta' : 'faltan'} <b>${faltan} de ${mios.length}</b>: ${mios.filter(x => !x[1]).map(x => x[0].toLowerCase()).join(', ')}.` : '<b>Ficha completa.</b> Gracias: esto es lo que verá quien llegue a dar la materia.'}</p>` : ''}
    ${paso(0, 'Plan de clase')}
    ${edPlan ? '<p class="ayuda">Pega la liga de tu plan o cuenta en unas líneas cómo trabajas cada tema.</p>' : ''}
    ${!edPlan && esLiga(cu.plan) ? `<p><a href="${esc(cu.plan.trim())}" target="_blank" rel="noopener">Abrir el plan de clase</a></p>` : `    ${area("setCurso('plan',this.value)", edPlan, 'Liga de Drive o descripción breve')}${esc(cu.plan)}</textarea>${edPlan && esLiga(cu.plan) ? `<p class="chico" style="margin-top:6px"><a href="${esc(cu.plan.trim())}" target="_blank" rel="noopener">Abrir la liga</a></p>` : ''}`}
    <div class="campo"><span>Cliente o colaboración</span><input type="text" ${no(edPlan)} placeholder="${edPlan ? 'Con quién se trabaja este periodo' : 'Ninguno'}" value="${esc(cu.cliente)}" onchange="setCurso('cliente',this.value)"></div>
    ${paso(1, 'Entregables')}
    ${puedeEntregables(m) ? '<p class="ayuda">Lo que entregan los alumnos en el semestre. Solo el nombre.</p>' : ''}
    ${entregables(sel).length ? `<ul class="filas">${entregables(sel).map(e => `<li><span>${esc(e.nombre)}${e.competencia ? `<span class="clave">${esc(e.competencia)}</span>` : ''}</span>${quita(puedeEntregables(m), `quitarEntregable(${e.id})`)}</li>`).join('')}</ul>` : '<p class="gris">Ninguno</p>'}
    ${puedeEntregables(m) ? `<form class="alta corta" data-f="entregables" onsubmit="addEntregable(event)"><input type="text" name="nombre" required placeholder="Entregable" aria-label="Entregable"><button class="suave">Agregar</button></form>` : ''}
    ${paso(2, 'Trabajos por parcial')}
    ${edCurso ? `<p class="ayuda">Fotos de lo que entregaron los alumnos en cada parcial. Cada profesor de la materia tiene su espacio: hasta ${EJ_TOPE} trabajos por parcial, con uno basta.</p>` : ''}
    ${puedeMateria(m) ? `<div class="campo par-n"><span>Parciales este periodo</span><span class="segmento" role="group" aria-label="Parciales este periodo">${[3, 2].map(n => `<button type="button" class="${nPar(sel) === n ? 'on' : ''}" aria-pressed="${nPar(sel) === n}" onclick="setParciales(${n})">${n}</button>`).join('')}</span></div>`
      : edCurso ? `<p class="chico gris" style="margin:-4px 0 10px">${nPar(sel) === 2 ? 'Esta materia tuvo 2 parciales.' : '¿Solo fueron 2 parciales? Pídele al líder de la academia que lo cambie.'}</p>` : ''}
    ${(() => { const ps = imparten(sel), todos = puedeMateria(m);
      const lista = es => (es.length ? `<ul class="ejs">${es.map((e, i) => `<li class="ej">
      <button type="button" class="ej-v" onclick="verEjemplo(${e.id})" aria-label="Ver ${esc(e.titulo || 'ejemplo')}">${ejTipo(e) === 'imagen' ? `<img src="${esc(ejUrl(e))}" alt="" loading="lazy">` : `<span class="ej-doc">${ejTipo(e) === 'pdf' ? 'PDF' : 'Liga'}</span>`}</button>
      ${edCurso && es.length > 1 ? `<span class="ej-mv"><button type="button" class="suave mini" ${i ? '' : 'disabled'} onclick="moverEjemplo(${e.id},-1)" aria-label="Mover antes">←</button><button type="button" class="suave mini" ${i < es.length - 1 ? '' : 'disabled'} onclick="moverEjemplo(${e.id},1)" aria-label="Mover después">→</button></span>` : ''}
      ${edCurso ? `<input type="text" class="ej-in" maxlength="120" value="${esc(e.titulo || '')}" placeholder="Título" aria-label="Título del trabajo" onchange="setEjemplo(${e.id},'titulo',this.value)"><textarea class="ej-in" rows="2" maxlength="400" placeholder="Qué es y qué se pidió" aria-label="Descripción del trabajo" onchange="setEjemplo(${e.id},'nota',this.value)">${esc(e.nota || '')}</textarea>`
        : `<span class="ej-t">${esc(e.titulo || 'Sin título')}</span>${e.nota ? `<span class="ej-n">${esc(e.nota)}</span>` : ''}`}${e.concurso ? `<span class="ej-c">Candidato · ${esc(e.concurso)}</span>` : ''}${edCurso ? `<button type="button" class="suave mini" onclick="candidatoEjemplo(${e.id})">${e.concurso ? 'Cambiar concurso' : 'Candidato a concurso'}</button><button type="button" class="suave mini" onclick="quitarEjemplo(${e.id})">Quitar</button>` : ''}</li>`).join('')}</ul>` : `<p class="gris chico">${edCurso ? 'Nada todavía' : 'Sin trabajos'}</p>`);
      const sube = (pa, k) => `<label class="boton-foto">Subir<input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" hidden onchange="subirEjemplos(this,${pa},${k})"></label><button type="button" class="suave mini" onclick="ligaEjemplo(${pa},${k})">Pegar liga</button>`;
      return [...pars(sel), 0].map(pa => { const es = ejemplos(sel).filter(e => (e.parcial || 0) === pa); if (!pa && !es.length) return '';
        const cab = `<p class="ej-ph"><b>${pa ? 'Parcial ' + pa : 'Sin parcial'}</b>${es.length ? `<span>${es.length}</span>` : ''}`;
        if (!ps.length || !pa) return `<div class="ej-p">${cab}${edCurso && pa ? sube(pa, -1) : ''}</p>${lista(es)}</div>`;
        const sueltos = es.filter(e => !ps.some(x => ejDe(e, x)));
        return `<div class="ej-p">${cab}</p>${ps.map((x, k) => { const mios = es.filter(e => ejDe(e, x));
          return `<div class="ej-prof"><p class="ej-ph"><span class="ej-pn">${esc(x.nombre ? nc(x.nombre) : nomProf(x))}</span>${mios.length ? `<span>${mios.length}</span>` : ''}${edCurso && (todos || esMiCorreo(x.correo)) ? (cupo(sel, pa, x) > 0 ? sube(pa, k) : `<span class="gris">${EJ_TOPE} de ${EJ_TOPE}</span>`) : ''}${todos && pa === pars(sel)[0] ? `<button type="button" class="suave mini ej-qp" onclick="quitarImparte(${k},true)">Quitar de la materia</button>` : ''}</p>${lista(mios)}</div>`; }).join('')}
          ${sueltos.length ? `<div class="ej-prof"><p class="ej-ph"><span class="ej-pn">Sin profesor</span><span>${sueltos.length}</span></p>${lista(sueltos)}</div>` : ''}</div>`; }).join(''); })()}
    ${edCurso ? '<p class="ayuda" style="margin-top:8px">Imágenes o PDF, hasta 50 MB cada uno. Puedes elegir varios. Si pesa más, súbelo a Drive y usa «Pegar liga»; revisa que cualquiera con la liga pueda verlo.</p>' : ''}
    ${ac ? `<p class="chico" style="margin-top:8px"><a href="#muro/${ac.id}/${sel}" onclick="sel=null">Ver los trabajos de esta materia</a></p>` : ''}
    <h3 class="f-sec" id="fs-personas">Personas</h3>
    <h3>A quién preguntar</h3>
    <p class="chico gris">${ac ? 'Academia ' + esc(ac.nombre) : 'Sin academia'}</p>
    ${ac ? `${lideresDe(ac).map(l => `<div class="persona">${retrato(l, 'mini')}<span><b>${esc(nc(l))}</b><span class="clave">Líder de academia</span></span></div>`).join('')}` : ''}
    <h3>Quién la imparte</h3>
    ${imparten(sel).length ? `<ul class="filas">${imparten(sel).map((x, i) => `<li><span>${esc(x.nombre ? nc(x.nombre) : x.correo)}${x.nombre ? `<span class="clave">${esc(x.correo)}</span>` : ''}</span>${quita(edita, `quitarImparte(${i})`)}</li>`).join('')}</ul>` : '<p class="gris">Sin asignar</p>'}
    ${edita ? `<form class="alta corta" data-f="imparte" onsubmit="addImparte(event)"><input type="text" name="nombre" placeholder="Nombre" aria-label="Nombre"><input type="text" name="correo" required placeholder="Correo con el que entra" aria-label="Correo" inputmode="email" autocapitalize="off"><button class="suave">Agregar</button></form>` : ''}
    ${AGENDA_OK ? fichaAgenda(sel) : ''}
    ${premiosDeMateria(sel).length || edCurso ? `<h3>Premios</h3>${premiosDeMateria(sel).length ? `<ul class="simple">${premiosDeMateria(sel).map(x => `<li><b>${esc([x.distincion, x.premio].filter(Boolean).join(' · '))}</b> <span class="gris">${x.anio}</span>${x.trabajo ? `<span class="clave">${esc(x.trabajo)}${x.alumnos.length ? ' · ' + x.alumnos.map(esc).join(', ') : ''}</span>` : ''}</li>`).join('')}</ul>` : '<p class="gris">Ninguno registrado</p>'}
    ${puedePremioAlta() ? `<p class="chico" style="margin-top:8px"><a href="#premios" onclick="premioNuevo=true;premioEdita=null;premioOrigen='mat:${sel}';sel=null">Registrar un premio de esta materia</a></p>` : ''}` : ''}
    ${ETQ_OK ? fichaEtq(m, esDireccion()) : ''}
    ` : `
    ${m.plan === LDVN && esDireccion() ? `<h3>Academia</h3><select onchange="setAcademia('${sel}',this.value)">${opcionesAcad(academiaDe(m) ?? '', 'Sin academia')}</select>
      ${m.academiaOrigen ? `<p class="chico gris">Propuesta: ${esc(m.academiaOrigen[0].toLowerCase() + m.academiaOrigen.slice(1))}</p>` : ''}` : ''}
    ${VER_PERFIL ? `<h3>Perfil de entrada</h3><p class="ayuda">Lo que el alumno ya sabe hacer al llegar.</p>
    ${habs('entrada')}
    ${prev.length ? `<p class="chico gris" style="margin-top:8px">Lo entregan materias previas:</p><div class="fichas-hab">${prev.map(h => `<button class="suave mini" onclick="capPerfil('entrada',perfil(sel).entrada.concat(this.textContent).join('\\n'))">${esc(h)}</button>`).join('')}</div>` : ''}
    <h3>Perfil de salida</h3><p class="ayuda">Lo que sabe hacer al terminar la materia.</p>
    ${habs('salida')}` : ''}
    <h3>Candados</h3><p class="ayuda">Materias que deben cursarse antes que otra.</p>
    ${cs.length || sug.length ? '' : '<p class="gris">Ninguno</p>'}
    ${cs.map(c => `<div class="eq"><p><b>${c.de} → ${c.a}</b> <span class="gris">${c.tipo} · ${c.origen}${c.fuente ? ' · ' + esc(c.fuente) : ''}</span></p>
      ${VER_PERFIL ? `<div class="campo"><span>Habilidad que lo justifica</span><input type="text" ${no(puedeMateria(M[c.a]))} value="${esc(c.habilidad)}" onchange="capHabilidad('${c.de}','${c.a}',this.value)"></div>` : ''}
      ${c.origen === 'Sugerido' && puedeMateria(M[c.a]) ? `<button class="suave mini" onclick="quitarCandado('${c.de}','${c.a}')">Quitar</button>` : ''}</div>`).join('')}
    ${sug.map(s => `<div class="eq"><p><b>${s.de} → ${s.a}</b> <span class="gris">Sugerido: pide «${esc(s.habilidad)}»</span></p>${edita ? `<button class="mini" onclick="aceptarCandado('${s.de}','${s.a}',this.dataset.h)" data-h="${esc(s.habilidad)}">Aceptar como recomendación</button>` : ''}</div>`).join('')}
    ${VER_LDVN ? `<h3>${m.plan === LDG ? 'Equivale en LDVN' : 'Antecedente en LDG 2021'}</h3>` : ''}
    ${!VER_LDVN ? '' : eqs.length ? eqs.map(e => { const o = m.plan === LDG ? e.a : e.de; return `<div class="eq"><p><span class="tipo ${claseTipo(e.tipo)}">${e.tipo}</span>${e.total ? ` ${tira(e.cubiertas, e.total)} <span class="gris">${e.cubiertas} de ${e.total} unidades</span>` : ''}</p>
      ${o ? `<p>${o} ${enlaceMat(o)}</p>` : ''}<p class="chico">${esc(e.evidencia)}</p>${e.pendiente ? `<p class="chico gris">${esc(e.pendiente)}</p>` : ''}</div>`; }).join('')
      : `<p><span class="tipo ${claseTipo(t)}">${t === 'Pendiente' ? 'Sin medir' : t}</span></p><p class="chico gris">${esc(D.sinMedir[sel] || 'Sin antecedente en el plan 2021')}</p>`}
    ${VER_LDVN && doble ? `<div class="campo"><span>Acredita</span><select ${no(esDireccion())} onchange="setAcredita('${sel}',this.value)"><option value="">Por decidir</option>${doble[1].map(c => `<option ${S.acredita[sel] === c ? 'selected' : ''}>${c}</option>`).join('')}<option ${S.acredita[sel] === 'Ambas' ? 'selected' : ''}>Ambas</option></select></div>` : ''}
    ${m.fuente || notas('fuente') ? `<h3>Fuente</h3>${/^https?:\/\//i.test(m.fuente) ? `<p><a href="${esc(m.fuente)}" target="_blank" rel="noopener">${m.plan === LDG ? 'Plan analítico 2021' : 'Programa LDVN'} en Drive</a></p>` : ''}${notas('fuente')}` : ''}
    `}`;
}

/* ---------- capturas ---------- */
function setSemestre(c, s) {
  if (!esDireccion() || !M[c]) return aviso('Solo el administrador cambia el semestre de una materia');
  if (M[c].semestre === s) return;
  M[c].semestre = s;
  guardar(sb && sb.from('materias').update({ semestre: s }).eq('clave', c)); pintar();
}
function setAcademia(c, v) {
  const id = v === '' ? null : +v;
  M[c].academia = id; M[c].academiaOrigen = null; S.academia[c] = v;
  guardar(sb && sb.from('materias').update({ academia_id: id, academia_origen: null }).eq('clave', c)); pintar();
}
function setAcredita(c, v) { S.acredita[c] = v; guardar(sb && sb.from('materias').update({ acredita: v || null }).eq('clave', c)); pintar(); }
function setDictamen(id, v) { S.dictamen[id] = v; guardar(sb && sb.from('academias').update({ dictamen: v || null }).eq('id', id)); pintar(); }
function setLiderPropuesto(id, v) { S.liderPropuesto[id] = v.trim(); guardar(sb && sb.from('academias').update({ lider_propuesto: v.trim() || null }).eq('id', id)); }
function setResponsable(id, v) {
  v = v.trim(); if (v) S.responsable[id] = v; else delete S.responsable[id];
  guardar(sb && (v ? sb.from('responsables').upsert({ alerta: id, responsable: v }) : sb.from('responsables').delete().eq('alerta', id)));
}
function capPerfil(lado, texto) {
  const p = S.perfil[sel] = { ...perfil(sel), [lado]: lineas(texto) };
  guardar(sb && sb.from('materias').update({ perfil_entrada: p.entrada, perfil_salida: p.salida }).eq('clave', sel)); pintar();
}
function capHabilidad(de, a, h) {
  let c = S.candados.find(x => x.de === de && x.a === a);
  if (!c) S.candados.push(c = { de, a, base: true });
  c.habilidad = h.trim();
  guardar(sb && sb.from('candados').update({ habilidad: c.habilidad }).eq('de', de).eq('a', a)); pintar();
}
function aceptarCandado(de, a, habilidad) {
  const c = { de, a, tipo: 'Seriación', origen: 'Sugerido', fuente: 'Recomendación interna', habilidad };
  S.candados.push(c); guardar(sb && sb.from('candados').insert(c)); pintar();
}
function quitarCandado(de, a) {
  S.candados = S.candados.filter(c => !(c.de === de && c.a === a && !c.base));
  guardar(sb && sb.from('candados').delete().eq('de', de).eq('a', a)); pintar();
}

/* ---------- equipo: quién imparte, curso y ejemplos ---------- */
const imparten = c => S.imparte[c] || [];
/* la UDEM entrega el mismo buzón con y sin punto (nombre.apellido@ y nombreapellido@): los correos se comparan sin puntos */
const sinPuntos = c => { const [u, d = ''] = String(c || '').trim().toLowerCase().split('@'); return u.replace(/\./g, '') + '@' + d; };
const esMiCorreo = c => !!c && !!YO.correo && sinPuntos(c) === sinPuntos(YO.correo);
const imparto = c => imparten(c).some(p => esMiCorreo(p.correo));
const puedeCurso = m => puedeMateria(m) || (['profesor', 'lider'].includes(YO.rol) && imparto(m.clave));
const curso = c => S.curso[c] || { cliente: '', plan: '', parciales: 3 };
/* cuántos parciales tuvo la materia este periodo: 3, o 2 si el líder de academia lo cambió.
   Si quedaron trabajos en el tercero, se sigue mostrando para no esconderlos. */
const nPar = c => (curso(c).parciales === 2 ? 2 : 3);
const pars = c => (nPar(c) === 3 || (S.ejemplos[c] || []).some(e => e.parcial === 3) ? [1, 2, 3] : [1, 2]);
/* en cada parcial, cada profesor sube hasta tres trabajos */
const EJ_TOPE = 3;
const cupo = (c, pa, x) => EJ_TOPE - (S.ejemplos[c] || []).filter(e => (e.parcial || 0) === pa && ejDe(e, x)).length;
const ejOrd = e => e.orden ?? e.id;   // sin orden propio, el de subida
const ejemplos = c => S.ejemplos[c] || [];
const fecha = (f, hora = true) => new Date(f).toLocaleString('es-MX', hora ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' });

/* crea una fila y devuelve la que quedó guardada (con su id) */
async function crear(tabla, fila) {
  if (!sb) { const r = { ...fila, id: Date.now() }; return r; }
  const { data, error } = await sb.from(tabla).insert(fila).select().single();
  if (error) { aviso('No se guardó: ' + error.message); return null; }
  guardado(); return data;
}
/* tras agregar una fila, el cursor vuelve al primer campo de ese formulario para seguir capturando */
function seguir(k) { document.querySelector(`#ficha form[data-f="${k}"] input`)?.focus(); }
async function addImparte(ev) {
  ev.preventDefault();
  const f = ev.target, correo = f.correo.value.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) return aviso('Escribe un correo válido');
  if (imparten(sel).some(p => p.correo === correo)) return aviso('Ese correo ya está en la lista');
  await setImparte([...imparten(sel), { nombre: f.nombre.value.trim(), correo }]); seguir('imparte');
}
function quitarImparte(i, pregunta) {
  const x = imparten(sel)[i]; if (!x || !M[sel] || !puedeMateria(M[sel])) return;
  const n = ejemplos(sel).filter(e => ejDe(e, x)).length;
  if (pregunta && !confirm(`¿Quitar a ${nomProf(x)} de ${M[sel].nombre}?${n ? `\n${n === 1 ? 'Su trabajo se queda' : `Sus ${n} trabajos se quedan`} en la materia como «Sin profesor».` : ''}`)) return;
  setImparte(imparten(sel).filter((_, k) => k !== i));
}
async function addEntregable(ev) {
  ev.preventDefault();
  const f = ev.target, c = sel;
  if (!M[c] || !puedeEntregables(M[c])) return aviso('Los entregables los captura el líder de la academia');
  const fila = await crear('entregables', { materia: c, nombre: f.nombre.value.trim(), competencia: f.competencia?.value.trim() || '' });
  if (fila) { (S.entregables[c] = entregables(c)).push({ id: fila.id, nombre: fila.nombre, competencia: fila.competencia }); guardar(); }
  pintar(); seguir('entregables');
}
function quitarEntregable(id) {
  if (!M[sel] || !puedeEntregables(M[sel])) return aviso('Los entregables los captura el líder de la academia');
  S.entregables[sel] = entregables(sel).filter(e => e.id !== id);
  guardar(sb && sb.from('entregables').delete().eq('id', id)); pintar();
}
function addHabilidad(ev, lado) {
  ev.preventDefault();
  const h = ev.target.h.value.trim(), ya = perfil(sel)[lado];
  if (ya.some(x => norm(x) === norm(h))) return aviso('Esa habilidad ya está en la lista');
  capPerfil(lado, [...ya, h].join('\n')); seguir(lado);
}
function quitarHabilidad(lado, i) { capPerfil(lado, perfil(sel)[lado].filter((_, k) => k !== i).join('\n')); }
async function setImparte(lista) {
  const c = sel;
  S.imparte[c] = lista;
  if (sb) {
    const ok = await guardar(sb.from('imparte').delete().eq('materia', c));
    if (ok && lista.length) await guardar(sb.from('imparte').insert(lista.map(p => ({ materia: c, ...p }))));
  } else guardar();
  pintar();
}
function setParciales(n) {
  if (!M[sel] || !puedeMateria(M[sel])) return aviso('El número de parciales lo cambia el líder de la academia');
  S.curso[sel] = { ...curso(sel), parciales: n === 2 ? 2 : 3 };
  guardar(sb && sb.from('cursos').upsert({ materia: sel, parciales: S.curso[sel].parciales })); pintar();
}
function setCurso(campo, v) {
  if (!M[sel] || !puedePlan(M[sel])) return aviso('El plan de clase lo captura el líder de la academia');
  S.curso[sel] = { ...curso(sel), [campo]: v.trim() };
  guardar(sb && sb.from('cursos').upsert({ materia: sel, [campo]: v.trim() })); pintar();
}
/* Un ejemplo es un archivo subido (imagen o PDF); los que venían como liga se siguen abriendo. */
const ejTipo = e => e.tipo && e.tipo !== 'liga' ? e.tipo : (e.archivo ? (/\.pdf$/i.test(e.archivo) ? 'pdf' : 'imagen') : 'liga');
const ejUrl = e => (!e.archivo ? e.url : /^(data|blob):/.test(e.archivo) ? e.archivo : CFG.url + '/storage/v1/object/public/ejemplos/' + e.archivo);
/* un PDF se ve con su primera página: se dibuja en el navegador cuando la teja entra en pantalla y se guarda para no repetirlo */
const pdfMini = e => `<span data-pdf="${esc(ejUrl(e))}">PDF</span>`;
const PDF_JS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/';
const pdfHechas = new Map();
let pdfLib = null, pdfCola = Promise.resolve();
const pdfCarga = () => pdfLib || (pdfLib = new Promise((ok, mal) => { const sc = document.createElement('script'); sc.src = PDF_JS + 'pdf.min.js';
  sc.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_JS + 'pdf.worker.min.js'; ok(window.pdfjsLib); }; sc.onerror = mal; document.head.appendChild(sc); }));
async function pdfDibuja(url) {
  const lib = await pdfCarga(), doc = await lib.getDocument({ url }).promise;
  try { const pag = await doc.getPage(1), v0 = pag.getViewport({ scale: 1 }), vp = pag.getViewport({ scale: Math.min(2, 640 / v0.width) });
    const cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
    const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
    await pag.render({ canvasContext: cx, viewport: vp }).promise; return cv.toDataURL('image/jpeg', .8); }
  finally { doc.destroy(); }
}
function pdfPon(el, src) { if (!el.isConnected) return; const im = new Image(); im.src = src; im.alt = ''; im.className = 'pdf-im'; const b = document.createElement('i'); b.className = 'pdf-b'; b.textContent = 'PDF';
  el.parentNode.classList.add('pdf-c'); el.replaceWith(im, b); }
const pdfVe = typeof IntersectionObserver === 'function' ? new IntersectionObserver(es => es.forEach(x => { if (!x.isIntersecting) return; const el = x.target, url = el.dataset.pdf; pdfVe.unobserve(el);
  if (!pdfHechas.has(url)) pdfHechas.set(url, (pdfCola = pdfCola.then(() => pdfDibuja(url)).catch(() => null)));   // de uno en uno; si falla se queda el rótulo
  Promise.resolve(pdfHechas.get(url)).then(src => { if (src) pdfPon(el, src); }); }), { rootMargin: '200px' }) : null;
function pdfBusca() { if (!pdfVe) return; document.querySelectorAll('[data-pdf]:not([data-pv])').forEach(el => { el.dataset.pv = 1; pdfVe.observe(el); }); }
addEventListener('DOMContentLoaded', () => { new MutationObserver(pdfBusca).observe(document.body, { childList: true, subtree: true }); pdfBusca(); });
if (document.readyState !== 'loading') { new MutationObserver(pdfBusca).observe(document.body, { childList: true, subtree: true }); pdfBusca(); }
const EJ_MAX = 50 * 1024 * 1024;
/* cada trabajo es de un profesor de la materia: en cada parcial hay un espacio por quien la imparte */
const nomProf = x => x.nombre || x.correo || '';
const ejDe = (e, x) => !!e.profesor && e.profesor === nomProf(x);
/* las imágenes se achican a 1800 px por lado como máximo, sin recortar */
async function achicarEjemplo(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bmp, 0, 0, cv.width, cv.height);
  return new Promise((ok, no) => cv.toBlob(x => (x ? ok(x) : no(new Error('sin imagen'))), 'image/jpeg', 0.86));
}
const aDataUrl = blob => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
async function subirEjemplos(input, parcial = null, k = -1) {
  const archivos = [...input.files], c = sel; input.value = '';
  if (!archivos.length || !M[c] || !puedeCurso(M[c])) return;
  const de = imparten(c)[k], profesor = de ? nomProf(de) : null;
  if (de && !puedeMateria(M[c]) && !esMiCorreo(de.correo)) return aviso('Ese espacio es de otro profesor');
  let hechos = 0; const fallas = [];
  if (de && parcial) { const libres = cupo(c, parcial, de);
    if (libres <= 0) return aviso(`Ya hay ${EJ_TOPE} trabajos en este parcial. Quita uno para subir otro.`);
    if (archivos.length > libres) fallas.push(`solo ${libres === 1 ? 'cabía 1 más' : 'cabían ' + libres + ' más'} en este parcial (tope de ${EJ_TOPE})`);
    archivos.length = Math.min(archivos.length, libres); }
  for (const [i, file] of archivos.entries()) {
    const pdf = file.type === 'application/pdf', titulo = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Ejemplo';
    if (!pdf && !/^image\/(jpeg|png|webp)$/.test(file.type)) { fallas.push(`${file.name}: usa JPG, PNG o PDF`); continue; }
    if (file.size > EJ_MAX) { fallas.push(`${file.name}: pesa más de 50 MB; súbelo a Drive y usa «Pegar liga»`); continue; }
    aviso(`Subiendo ${i + 1} de ${archivos.length}…`, true);
    let blob = file;
    if (!pdf) { try { blob = await achicarEjemplo(file); } catch (e) { fallas.push(`${file.name}: no se pudo leer`); continue; } }
    let fila;
    if (sb) {
      const ruta = `${c}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${pdf ? 'pdf' : 'jpg'}`;
      const up = await sb.storage.from('ejemplos').upload(ruta, blob, { contentType: pdf ? 'application/pdf' : 'image/jpeg', cacheControl: '31536000' });
      if (up.error) { fallas.push(`${file.name}: ${up.error.message}`); continue; }
      const ins = await sb.from('ejemplos').insert({ materia: c, titulo, url: '', archivo: ruta, tipo: pdf ? 'pdf' : 'imagen', parcial, ...(EJ_PROF ? { profesor } : {}) }).select().single();
      if (ins.error) { sb.storage.from('ejemplos').remove([ruta]); fallas.push(`${file.name}: ${ins.error.message}`); continue; }
      fila = ins.data;
    } else fila = { id: Date.now() + i, materia: c, titulo, url: '', archivo: await aDataUrl(blob), tipo: pdf ? 'pdf' : 'imagen', parcial, profesor };
    (S.ejemplos[c] = ejemplos(c)).push(fila); hechos++;
  }
  if (!sb) { try { guardar(); } catch (e) { /* en modo local el navegador puede quedarse sin espacio */ } }
  pintar();
  if (fallas.length) aviso('No se subió: ' + fallas.join(' · '));
  else if (hechos) aviso(hechos === 1 ? 'Trabajo subido' : `${hechos} trabajos subidos`, true);
}
/* lo que no cabe se queda en Drive (u otro sitio) y aquí solo se guarda la liga */
async function ligaEjemplo(parcial = null, k = -1) {
  const c = sel; if (!M[c] || !puedeCurso(M[c])) return;
  const de = imparten(c)[k], profesor = de ? nomProf(de) : null;
  if (de && !puedeMateria(M[c]) && !esMiCorreo(de.correo)) return aviso('Ese espacio es de otro profesor');
  if (de && parcial && cupo(c, parcial, de) <= 0) return aviso(`Ya hay ${EJ_TOPE} trabajos en este parcial. Quita uno para agregar otro.`);
  const url = (prompt('Pega la liga del trabajo (Drive, Behance…)') || '').trim(); if (!url) return;
  if (!/^https:\/\/[^\s]+\.[^\s]+$/i.test(url) || url.length > 600) return aviso('Esa liga no sirve: debe empezar con https://');
  const titulo = (prompt('Título del trabajo') || '').trim().slice(0, 120) || 'Trabajo';
  let fila = { id: Date.now(), materia: c, titulo, url, archivo: null, tipo: 'liga', parcial, profesor };
  if (sb) {
    const ins = await sb.from('ejemplos').insert({ materia: c, titulo, url, tipo: 'liga', parcial, ...(EJ_PROF ? { profesor } : {}) }).select().single();
    if (ins.error) return aviso('No se guardó la liga: ' + ins.error.message);
    fila = ins.data;
  }
  (S.ejemplos[c] = ejemplos(c)).push(fila);
  if (!sb) guardar();
  pintar(); aviso('Liga guardada', true);
}
/* un trabajo que ya está subido se puede señalar como candidato a un concurso; se ven juntos en Premios */
/* título y descripción de un trabajo: los escribe quien lo sube; se ven en la ficha y al abrir el trabajo */
/* reacomodar: el trabajo cambia de lugar con su vecino dentro de su parcial y su profesor; el primero abre la página de la memoria */
async function moverEjemplo(id, d) {
  const c = sel, todos = ejemplos(c), e = todos.find(x => x.id === id);
  if (!e || !M[c] || !puedeCurso(M[c])) return;
  const g = todos.filter(x => (x.parcial || 0) === (e.parcial || 0) && (x.profesor || '') === (e.profesor || '')), i = g.indexOf(e), o = g[i + d];
  if (!o) return;
  const a = ejOrd(e), b = ejOrd(o);
  if (sb) { const r = await Promise.all([sb.from('ejemplos').update({ orden: b }).eq('id', e.id), sb.from('ejemplos').update({ orden: a }).eq('id', o.id)]);
    const mal = r.find(x => x.error); if (mal) return aviso('No se guardó: ' + mal.error.message); }
  e.orden = b; o.orden = a; todos.sort((x, y) => ejOrd(x) - ejOrd(y));
  if (!sb) guardar(); else guardado();
  pintar();
}
async function setEjemplo(id, campo, v) {
  const c = sel, e = ejemplos(c).find(x => x.id === id);
  if (!e || !M[c] || !puedeCurso(M[c]) || !['titulo', 'nota'].includes(campo)) return;
  const valor = v.trim().replace(/\s+/g, ' ').slice(0, campo === 'titulo' ? 120 : 400);
  if (valor === (e[campo] || '')) return;
  if (sb) { const up = await sb.from('ejemplos').update({ [campo]: valor }).eq('id', id); if (up.error) return aviso('No se guardó: ' + up.error.message); }
  e[campo] = valor; if (!sb) guardar(); else guardado();
}
async function candidatoEjemplo(id) {
  const c = sel, e = ejemplos(c).find(x => x.id === id);
  if (!e || !M[c] || !puedeCurso(M[c])) return;
  const r = prompt('¿A qué concurso podría entrar este trabajo?\nDéjalo vacío para quitar la marca.', e.concurso || '');
  if (r == null) return;
  const concurso = r.trim().replace(/\s+/g, ' ').slice(0, 160) || null;
  if (concurso === (e.concurso || null)) return;
  if (sb) { const up = await sb.from('ejemplos').update({ concurso }).eq('id', id).select().single();
    if (up.error) return aviso('No se guardó: ' + up.error.message); }
  e.concurso = concurso; if (!sb) guardar();
  pintar(); aviso(concurso ? 'Marcado como candidato' : 'Marca quitada', true);
}
const candidatos = () => Object.keys(S.ejemplos || {}).filter(c => M[c]).flatMap(c => ejemplos(c).filter(e => e.concurso).map(e => ({ e, c })));
function quitarEjemplo(id) {
  const e = ejemplos(sel).find(x => x.id === id);
  S.ejemplos[sel] = ejemplos(sel).filter(x => x.id !== id);
  guardar(sb && sb.from('ejemplos').delete().eq('id', id)); pintar();
  if (sb && e && e.archivo) sb.storage.from('ejemplos').remove([e.archivo]);
}

/* vista previa: la imagen a pantalla completa, o el PDF en el visor del navegador */
let visorEj = null, visorBlob = null;
function cerrarVisor() {
  const v = $('visor'); if (!v) return;
  v.hidden = true; v.querySelector('.visor-c').innerHTML = ''; document.documentElement.style.overflow = '';
  if (visorBlob) { URL.revokeObjectURL(visorBlob); visorBlob = null; }
  visorEj = null;
}
async function verEjemplo(id, clave = sel) {
  const lista = ejemplos(clave), e = lista.find(x => x.id === id);
  if (!e) return;
  const tipo = ejTipo(e), url = ejUrl(e);
  if (tipo === 'liga') { if (/^https?:\/\//i.test(url)) window.open(url, '_blank', 'noopener'); return; }
  let v = $('visor');
  if (!v) {
    v = document.createElement('div'); v.id = 'visor'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true'); v.setAttribute('aria-label', 'Vista previa del ejemplo');
    v.innerHTML = '<div class="visor-b"><p class="visor-t"></p><span class="visor-n"></span><button type="button" class="suave mini" data-v="-1" aria-label="Ejemplo anterior">←</button><button type="button" class="suave mini" data-v="1" aria-label="Ejemplo siguiente">→</button><a class="visor-a" target="_blank" rel="noopener">Abrir aparte</a><button type="button" class="mini" data-v="0">Cerrar</button></div><p class="visor-d" hidden></p><div class="visor-c"></div>';
    v.addEventListener('click', ev => { const d = ev.target.closest('[data-v]'); if (d) { const k = +d.dataset.v; if (!k) cerrarVisor(); else pasoVisor(k); } else if (ev.target.classList.contains('visor-c')) cerrarVisor(); });
    document.body.appendChild(v);
  }
  if (visorBlob) { URL.revokeObjectURL(visorBlob); visorBlob = null; }
  visorEj = { id, clave };
  const vistos = lista.filter(x => ejTipo(x) !== 'liga'), i = vistos.findIndex(x => x.id === id);
  v.querySelector('.visor-t').textContent = e.titulo || 'Ejemplo';
  const vd = v.querySelector('.visor-d'); if (vd) { vd.textContent = e.nota || ''; vd.hidden = !e.nota; }
  v.querySelector('.visor-n').textContent = vistos.length > 1 ? `${i + 1} de ${vistos.length}` : '';
  for (const b of v.querySelectorAll('[data-v="-1"], [data-v="1"]')) b.hidden = vistos.length < 2;
  const abre = v.querySelector('.visor-a'); abre.href = url; abre.hidden = /^data:/.test(url);
  const caja = v.querySelector('.visor-c');
  v.hidden = false; document.documentElement.style.overflow = 'hidden';
  if (tipo === 'imagen') { caja.innerHTML = ''; const im = new Image(); im.alt = e.titulo || ''; im.src = url; caja.appendChild(im); }
  else {
    /* el PDF se baja y se muestra desde el propio navegador: así no depende de cómo lo sirva el almacén */
    caja.innerHTML = '<p class="visor-e">Cargando el PDF…</p>';
    try {
      const blob = /^data:/.test(url) ? new Blob([Uint8Array.from(atob(url.split(',')[1]), ch => ch.charCodeAt(0))], { type: 'application/pdf' }) : await (await fetch(url)).blob();
      if (!visorEj || visorEj.id !== id) return;
      visorBlob = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      caja.innerHTML = ''; const f = document.createElement('iframe'); f.title = e.titulo || 'PDF'; f.src = visorBlob; caja.appendChild(f);
    } catch (err) { caja.innerHTML = '<p class="visor-e">No se pudo mostrar aquí. Usa «Abrir aparte».</p>'; }
  }
  v.querySelector('[data-v="0"]').focus();
}
function pasoVisor(k) {
  if (!visorEj) return;
  const vistos = ejemplos(visorEj.clave).filter(x => ejTipo(x) !== 'liga'), i = vistos.findIndex(x => x.id === visorEj.id);
  if (vistos.length > 1) verEjemplo(vistos[(i + k + vistos.length) % vistos.length].id, visorEj.clave);
}
document.addEventListener('keydown', e => {
  if (!visorEj) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); cerrarVisor(); }
  else if (e.key === 'ArrowRight') pasoVisor(1);
  else if (e.key === 'ArrowLeft') pasoVisor(-1);
}, true);

/* ---------- matriz de academias ---------- */
/* Fotos: las mismas del directorio del CRGS que ya usa el sitio (assets/profes). */
const FOTOS = (/^(localhost|127\.)/.test(location.hostname) ? 'https://portfolioldg.com' : '') + '/assets/profes/';
const FOTO = [['ceballos', 'natalia-ceballos'], ['trujillo', 'sergio-trujillo'], ['garrido', 'marco-garrido'], ['angulo', 'rolando-angulo'], ['delgado de robles', 'carlos-delgado'],
  ['mateos', 'fernando-mateos'], ['moreno guzm', 'iliana-moreno'], ['guerra tamez', 'cristobal-guerra'], ['garcia hern', 'mariel-garcia'], ['guizar', 'eduardo-guizar'],
  ['ochoa zamarripa', 'jessica-ochoa'], ['guajardo', 'gabriela-guajardo'], ['diana chapa', 'diana-chapa'], ['amparo maria vazquez', 'amparo-vazquez'], ['mayra garcia', 'mayra-garcia'], ['eva pineda', 'eva-pineda']];
/* la foto cargada en el banco de profesores manda; si no hay, la del directorio del sitio; si no, las iniciales */
const fotoUrl = p => (!p.foto ? '' : p.foto.startsWith('data:') ? p.foto : CFG.url + '/storage/v1/object/public/fotos/' + p.foto);
const retrato = (nombre, cls = '') => {
  const n = norm(nombre), f = FOTO.find(([k]) => n.includes(k));
  const p = n ? (S.profesores || []).find(x => x.foto && (norm(x.nombre) === n || mismoNombre(x.nombre, nombre))) : null;
  if (p) return `<img class="retrato ${cls}" src="${esc(fotoUrl(p))}" alt="" loading="lazy">`;
  return f ? `<img class="retrato ${cls}" src="${FOTOS}${f[1]}.jpg" alt="" loading="lazy">` : `<span class="retrato sin ${cls}">${esc(nombre.split(/\s+/).slice(0, 2).map(x => x[0]).join(''))}</span>`;
};
/* insignia sobre un retrato: 'rt-vivo' = está conectado ahora; sin tipo = firmó. Solo dibujo: el contexto ya lo dice en texto */
const insignia = (html, tipo = '') => `<span class="rt-ok ${tipo}">${html}<svg class="rt-v" viewBox="0 0 24 24" aria-hidden="true"><path class="h" d="M3.046 8.277A4.402 4.402 0 0 1 8.303 3.03a4.4 4.4 0 0 1 7.411 0 4.397 4.397 0 0 1 5.19 3.068c.207.713.23 1.466.067 2.19a4.4 4.4 0 0 1 0 7.415 4.403 4.403 0 0 1-3.06 5.187 4.398 4.398 0 0 1-2.186.072 4.398 4.398 0 0 1-7.422 0 4.398 4.398 0 0 1-5.257-5.248 4.4 4.4 0 0 1 0-7.437Z"/><path class="c" d="M4.674 8.954a3.602 3.602 0 0 1 4.301-4.293 3.6 3.6 0 0 1 6.064 0 3.598 3.598 0 0 1 4.3 4.302 3.6 3.6 0 0 1 0 6.067 3.6 3.6 0 0 1-4.29 4.302 3.6 3.6 0 0 1-6.074 0 3.598 3.598 0 0 1-4.3-4.293 3.6 3.6 0 0 1 0-6.085Z"/><path class="k" d="M15.707 9.293a1 1 0 0 1 0 1.414l-4 4a1 1 0 0 1-1.414 0l-2-2a1 1 0 1 1 1.414-1.414L11 12.586l3.293-3.293a1 1 0 0 1 1.414 0Z"/></svg></span>`;
/* lista de personas con su retrato: la usan proyectos y premios para decir quién, no solo cómo se llama */
const personas = xs => `<ul class="pers-l">${xs.map(x => `<li>${retrato(x.nombre, 'mini')}<span>${esc(nc(x.nombre))}</span></li>`).join('')}</ul>`;
let planMatriz = LDG;

/* ---------- tablero de academias ----------
   Dos bancos (profesores y materias) y las academias como zonas donde se sueltan las tarjetas.
   Dirección: da de alta academias, arrastra materias, profesores y líderes en todas.
   Líder: da de alta profesores y los pone o quita solo en su academia. La base lo vuelve a comprobar. */
let selProf = null, selMat = null, buscaProf = '', buscaMat = '', banco = 'profesores', nuevaAcad = false;
const porNombre = (x, y) => x.nombre.localeCompare(y.nombre, 'es');
const profes = () => S.profesores || [];
const miembros = id => (S.miembros || []).filter(x => x.academia_id === id).map(x => profes().find(p => p.id === x.profesor_id)).filter(Boolean).sort(porNombre);
const academiasDe = pid => (S.miembros || []).filter(x => x.profesor_id === pid).map(x => x.academia_id).sort((x, y) => x - y);
const puedeAcademia = id => TABLERO && (esDireccion() || (YO.rol === 'lider' && esMia(id)));
const puedeAlta = () => TABLERO && (esDireccion() || (YO.rol === 'lider' && YO.academia != null));
const lideresDe = a => a.lider.split(' y ').map(l => l.trim()).filter(Boolean);

/* ---------- panorama y página de academia ---------- */
let modoAcad = 'panorama', planAcad = LDG;
/* qué tiene capturado una materia, sin importar quién mira */
function captura(m) {
  const c = m.clave, r = [['Plan de clase', !!curso(c).plan], ['Entregables', entregables(c).length > 0], ['Trabajos', ejemplos(c).length > 0]];
  if (m.plan === LDVN) { if (m.semestre > 1) r.push(['Perfil de entrada', perfil(c).entrada.length > 0]); r.push(['Perfil de salida', perfil(c).salida.length > 0]); }
  return r;
}
const completa = m => captura(m).every(x => x[1]);
const pctDe = (n, t) => (t ? Math.round(100 * n / t) : 0);
function datosAcad(a) {
  const ahora = new Date().toISOString();
  const ms = matsVis().filter(m => m.academia === a.id), caps = ms.flatMap(captura);
  const js = S.juntas.filter(x => x.academia_id === a.id).sort((x, y) => x.fecha.localeCompare(y.fecha));
  const acs = js.flatMap(x => x.acuerdos);
  return { ls: lideresDe(a), eq: miembros(a.id), ms, m21: ms.filter(m => m.plan === LDG), mvn: ms.filter(m => m.plan === LDVN),
    completas: ms.filter(completa).length, capHechas: caps.filter(x => x[1]).length, capTotal: caps.length,
    js, celebradas: js.filter(x => x.cerrada || x.fecha < ahora), proximas: js.filter(x => !x.cerrada && x.fecha >= ahora),
    acs, hechos: acs.filter(x => x.hecho).length };
}
const cabAcad = extra => `<div class="encabezado"><h1>Academias</h1><div class="acciones-acad">${extra}<a class="boton suave" href="#muro">Trabajos de alumnos</a><a class="boton suave" href="#revista">Memoria completa</a><div class="segmento"><button class="${modoAcad === 'panorama' ? 'on' : ''}" onclick="modoAcad='panorama';pintar()">Panorama</button><button class="${modoAcad === 'tablero' ? 'on' : ''}" onclick="modoAcad='tablero';pintar()">Tablero</button></div></div></div>`;
const cuadro = m => { const cp = captura(m), h = cp.filter(x => x[1]).length, falta = cp.filter(x => !x[1]).map(x => x[0].toLowerCase());
  const txt = !falta.length ? 'captura completa' : h ? 'falta ' + falta.join(', ') : 'sin captura';
  return `<a class="cu ${!falta.length ? 'on' : h ? 'med' : ''}" href="javascript:abrir('${m.clave}')" title="${esc(m.nombre)} · ${txt}"><span class="oculto">${esc(m.nombre)}: ${txt}</span></a>`; };
const barra = (n, t) => `<span class="barra-p" role="img" aria-label="${n} de ${t}"><i style="width:${pctDe(n, t)}%"></i></span>`;

/* El semestre en curso, para situar las juntas sobre un mismo eje en todas las academias */
function periodoActual() {
  const h = new Date(), y = h.getFullYear(), m = h.getMonth();
  const [m0, m1, nombre] = m < 5 ? [0, 5, 'Primavera'] : m < 7 ? [5, 7, 'Verano'] : [7, 12, 'Otoño'];
  const ini = new Date(y, m0, 1), fin = new Date(y, m1, 1), meses = [];
  for (let k = m0; k < m1; k++) meses.push({ r: new Date(y, k, 1).toLocaleString('es-MX', { month: 'short' }).replace('.', ''), x: 100 * (new Date(y, k, 1) - ini) / (fin - ini) });
  return { ini, fin, nombre: nombre + ' ' + y, meses, x: f => 100 * (new Date(f) - ini) / (fin - ini) };
}
/* Panorama: cada academia se lee de arriba abajo, en el orden en que se pregunta por ella:
   quién la lleva (el líder, con su retrato), quién más está (el equipo, con nombre), qué materias tiene (por semestre)
   y cuándo se reúne. Los estados van escritos con palabras junto a cada renglón: no hace falta una leyenda aparte. */
function vPanorama() {
  const ahora = new Date().toISOString(), per = periodoActual();
  const esLider = p => D.academias.some(a => lideresDe(a).some(l => mismoNombre(l, p.nombre) || norm(l) === norm(p.nombre)));
  const sinAcadM = matsVis().filter(m => m.academia == null), sinAcadP = profes().filter(p => !academiasDe(p.id).length && !esLider(p));
  const lider = l => `<div class="lid">${retrato(l)}<span class="lid-t"><span class="at-r">Líder</span><b>${esc(nc(l))}</b></span></div>`;
  const persona = p => `<li>${retrato(p.nombre, 'mini')}<span>${esc(nc(p.nombre))}</span></li>`;
  const equipo = (ps, vacio) => `<div class="at-s"><span class="at-r">Equipo <b>${ps.length}</b></span>${ps.length ? `<ul class="at-eq">${ps.map(persona).join('')}</ul>` : `<span class="at-0">${vacio}</span>`}</div>`;
  const avance = m => { const cp = captura(m), h = cp.filter(x => x[1]).length, falta = cp.filter(x => !x[1]).map(x => x[0].toLowerCase());
    return { txt: !falta.length ? 'completa' : h ? `${h} de ${cp.length}` : '', nota: !falta.length ? 'captura completa' : h ? 'falta ' + falta.join(', ') : 'sin captura' }; };
  const materias = (rot, ms) => { const hechas = ms.filter(completa).length;
    return `<div class="at-s"><span class="at-r">${rot} <b>${ms.length}</b>${hechas ? ` · ${hechas} con captura completa` : ''}</span>${ms.length
      ? `<ol class="at-ms">${[...ms].sort((x, y) => (x.semestre ?? 99) - (y.semestre ?? 99)).map(m => { const av = avance(m);
        return `<li><span class="sem">${m.semestre ? m.semestre + 'º' : '—'}</span><a href="javascript:abrir('${m.clave}')" title="${esc(m.nombre)} · ${av.nota}">${esc(m.nombre)}</a>${av.txt ? `<span class="cap">${av.txt}</span>` : ''}</li>`; }).join('')}</ol>`
      : '<span class="at-0">Sin materias</span>'}</div>`; };
  const juntas = js => { const mios = js.filter(x => new Date(x.fecha) >= per.ini && new Date(x.fecha) < per.fin);
    if (!mios.length) return '';
    return `<div class="at-s at-j"><span class="at-r">Juntas · ${esc(per.nombre)} <b>${mios.length}</b></span>${mios.length
      ? `<ul class="at-js">${mios.map(x => { const e = x.cerrada ? 'acta cerrada' : x.fecha < ahora ? 'sin cerrar' : 'por venir';
        return `<li><a href="javascript:irJunta(${x.id})">${fecha(x.fecha, false)} · ${esc(x.titulo)}</a><span class="cap ${e === 'sin cerrar' ? 'falta' : ''}">${e}</span></li>`; }).join('')}</ul>`
      : '<span class="at-0">Sin juntas este semestre</span>'}</div>`; };
  const ficha = a => { const d = datosAcad(a), eq = d.eq.filter(p => !d.ls.some(l => mismoNombre(l, p.nombre) || norm(l) === norm(p.nombre)));
    return `<article class="at">
      <h2><a class="pa" href="#academia-${a.id}">${esc(a.nombre)}</a></h2>
      <div class="at-lids">${d.ls.length ? d.ls.map(lider).join('') : '<span class="at-0 falta">Sin líder</span>'}</div>
      ${equipo(eq, 'Sin profesores asignados')}
      ${materias(VER_LDVN ? 'Plan 2021' : 'Materias', d.m21)}${VER_LDVN ? materias('LDVN 2027', d.mvn) : ''}
      ${juntas(d.js)}
    </article>`; };
  return `${cabAcad('')}
  ${(() => { const sinL = D.academias.filter(a => !lideresDe(a).length).length, t = [sinL ? `${sinL} ${sinL === 1 ? 'academia' : 'academias'} sin líder` : '', sinAcadM.length ? `${sinAcadM.length} ${sinAcadM.length === 1 ? 'materia' : 'materias'} sin academia` : ''].filter(Boolean); return t.length ? `<p class="pano-res falta">${t.join(' · ')}</p>` : ''; })()}
  <section class="ats" aria-label="Panorama por academia">
    ${D.academias.map(ficha).join('')}
    ${sinAcadM.length || sinAcadP.length ? `<article class="at sin">
      <h2>Sin academia</h2>
      ${equipo(sinAcadP, 'Nadie por asignar')}
      ${materias(VER_LDVN ? 'Plan 2021' : 'Materias', sinAcadM.filter(m => m.plan === LDG))}${VER_LDVN ? materias('LDVN 2027', sinAcadM.filter(m => m.plan === LDVN)) : ''}
    </article>` : ''}
  </section>`;
}

const PLEG = (() => { try { return JSON.parse(localStorage.getItem('acad-pleg') || '{}'); } catch (e) { return {}; } })();
function salaPliega() {
  document.querySelectorAll('.sa-g section > .sa-h > h2, .sa-g section > h2').forEach(h => { const k = h.dataset.k || h.firstChild?.textContent.trim(); if (!k) return;
    h.dataset.k = k; h.classList.add('pleg'); h.tabIndex = 0; h.setAttribute('role', 'button'); h.setAttribute('aria-expanded', String(!PLEG[k])); h.closest('section').classList.toggle('plegada', !!PLEG[k]); });
}
function plegar(h) { const k = h.dataset.k; if (PLEG[k]) delete PLEG[k]; else PLEG[k] = 1; try { localStorage.setItem('acad-pleg', JSON.stringify(PLEG)); } catch (e) { /* sin almacenamiento: vale para esta visita */ } salaPliega(); }
document.addEventListener('click', e => { const h = e.target.closest?.('h2.pleg'); if (h) plegar(h); });
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('h2.pleg')) { e.preventDefault(); plegar(e.target); } });
function vAcademia(a) {
  setTimeout(salaPliega, 0);
  const d = datosAcad(a), puede = puedeAcademia(a.id), hoyD = hoyISO();
  if (!VER_LDVN) planAcad = LDG;
  const ms = [...(planAcad === LDG ? d.m21 : d.mvn)].sort((x, y) => (x.semestre ?? 99) - (y.semestre ?? 99) || porNombre(x, y));
  const op = (v, t, n) => `<button class="${planAcad === v ? 'on' : ''}" onclick="planAcad='${v}';pintar()">${t}<b>${n}</b></button>`;
  const persona = (nombre, rol, boton = '') => `<li class="persona">${retrato(nombre, 'mini')}<span><b>${esc(nc(nombre))}</b><span class="clave">${rol}</span></span>${boton}</li>`;
  const fuera = [...profes()].sort(porNombre).filter(p => !d.eq.some(x => x.id === p.id));
  const abiertos = d.js.flatMap(x => x.acuerdos.filter(k => !k.hecho).map(k => ({ ...k, j: x })));
  const vencidos = abiertos.filter(k => k.fecha_limite && k.fecha_limite < hoyD).length;
  const completas = ms.filter(completa).length, pl = (n, u, v) => (n === 1 ? u : v);
  const hora = f => new Date(f).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
  const liga = x => `<a href="javascript:irJunta(${x.id})">${esc(x.titulo)}</a>`;
  const hoyJ = d.js.find(juntaHoy), prox = d.proximas.find(x => x !== hoyJ);
  const convoca = puedeConvocar() && (esDireccion() || esMia(a.id));
  const sig = new Date(); sig.setMinutes(0, 0, 0); sig.setHours(sig.getHours() + 1);
  const tarjeta = m => { const cp = captura(m), ok = cp.every(x => x[1]), ps = imparten(m.clave), f = cp.filter(x => !x[1]).map(x => x[0].toLowerCase());
    if (!seAbre(m.clave)) return `<li><a class="sa-m cerrada" href="javascript:abrir('${m.clave}')"><span class="sa-m1"><span>${cv(m.clave)}${m.semestre != null ? ' · sem. ' + m.semestre : ''}</span></span><b>${esc(m.nombre)}</b><span class="sa-m3"><span>No se abre este semestre</span></span></a></li>`;
    return `<li><a class="sa-m ${ok ? '' : 'pend'}" href="javascript:abrir('${m.clave}')"><span class="sa-m1"><span>${cv(m.clave)}${m.semestre != null ? ' · sem. ' + m.semestre : ''}</span><span class="sa-pts" aria-hidden="true">${cp.map(x => `<i class="${x[1] ? 'on' : ''}"></i>`).join('')}</span></span>
      <b>${esc(temaDe(m.clave) || m.nombre)}</b>${temaDe(m.clave) ? `<span class="sa-tema">${esc(m.nombre)}</span>` : ''}
      <span class="sa-m3">${ps.length ? retrato(ps[0].nombre || ps[0].correo, 'mini') : '<span class="retrato sin mini"></span>'}<span>${ok ? (ps.length ? esc(ps.map(p => p.nombre || p.correo).join(', ')) : 'Sin profesor asignado') : 'Falta: ' + esc(f.join(', '))}</span></span></a></li>`; };
  const banda = hoyJ ? `<section class="sa-j"><div class="sa-j1"><p class="sa-r"><i class="v"></i>Junta hoy</p><b>${esc(hoyJ.titulo)}</b><p>${hora(hoyJ.fecha)}${hoyJ.lugar ? ' · ' + esc(hoyJ.lugar) : ''} · ${hoyJ.minuta || hoyJ.acuerdos.length ? 'minuta en borrador' : 'minuta abierta'}</p></div>
      <div class="sa-vivo" id="sa-vivo" aria-live="polite"></div><a class="sa-entrar" href="javascript:irJunta(${hoyJ.id})">Entrar a la sala</a></section>`
    : prox ? `<section class="sa-j prox"><div class="sa-j1"><p class="sa-r">Próxima junta</p><b>${esc(prox.titulo)}</b><p>${fecha(prox.fecha)}${prox.lugar ? ' · ' + esc(prox.lugar) : ''}</p></div><a class="sa-entrar" href="javascript:irJunta(${prox.id})">Ver la junta</a></section>` : '';
  return `${migas(['Academias', '#academias'], [a.nombre, null])}
  <header class="sa-cab"><div><p class="sa-r">Sala de academia</p><h1>${esc(a.nombre)}</h1>
      <p class="sa-lid">${d.ls.length ? d.ls.map(l => `${retrato(l, 'mini')}<b>${esc(nc(l))}</b>`).join('') + `<span>· ${pl(d.ls.length, 'Líder', 'Líderes')} de academia</span>` : '<span class="falta">Sin líder asignado</span>'}<span>· ${ms.length} ${pl(ms.length, 'materia', 'materias')} · ${d.eq.length} en el equipo</span></p></div>
    <ul class="sa-ind"><li id="sa-con" hidden></li>${ms.length ? `<li>${completas} de ${ms.length} fichas completas</li>` : ''}${abiertos.length ? `<li><i class="${vencidos ? 'r' : ''}"></i>${abiertos.length} ${pl(abiertos.length, 'acuerdo abierto', 'acuerdos abiertos')}${vencidos ? ` · ${vencidos} ${pl(vencidos, 'vencido', 'vencidos')}` : ''}</li>` : ''}</ul></header>
  ${TRANSICION && a.lectura ? `<p class="lectura-a">${esc(a.lectura)}</p>` : ''}
  ${banda}
  <div class="sa-g">
    <section><div class="sa-h"><h2>Materias</h2>${ms.some(m => !completa(m)) ? '<span class="sa-r">Con borde negro = falta algo</span>' : ''}<span class="sa-muro"><a href="#muro/${a.id}">Trabajos de alumnos →</a><a href="#revista/${a.id}">Memoria del semestre →</a></span></div>
      ${VER_LDVN ? `<div class="segmento" style="margin-bottom:14px">${op(LDG, 'Plan 2021', d.m21.length)}${op(LDVN, 'LDVN 2027', d.mvn.length)}</div>` : ''}
      ${ms.length ? `<ul class="sa-ms">${ms.map(tarjeta).join('')}</ul>` : '<p class="gris">Esta academia no tiene materias en este plan.</p>'}
      ${esDireccion() && OF_OK && planAcad === LDG && ms.some(esConc) ? ofertaBloque(ms.filter(esConc)) : ''}
    </section>
    <aside>
      <section><div class="sa-h"><h2>Acuerdos abiertos <span class="gris">${abiertos.length || ''}</span></h2></div>
        ${abiertos.length ? `<ul class="sa-acu">${abiertos.map(k => { const tarde = k.fecha_limite && k.fecha_limite < hoyD;
          return `<li><a href="javascript:irJunta(${k.j.id})"><b>${esc(k.texto)}</b><span class="${tarde ? 'falta' : ''}">${k.responsable ? esc(k.responsable) : 'Sin responsable'}${k.fecha_limite ? ` · ${tarde ? 'venció el' : 'para el'} ${fecha(k.fecha_limite + 'T12:00', false)}` : ''}</span></a></li>`; }).join('')}</ul>` : '<p class="gris">Ninguno. Los acuerdos de cada junta aparecen aquí hasta que se cumplen.</p>'}
      </section>
      ${convoca && !d.js.some(x => !x.cerrada && esCierre(x)) ? `<form class="sa-cierre" onsubmit="juntaCierre(event,${a.id})"><p class="sa-r">En un paso</p><b>Convocar junta de cierre</b>
        <p>Arma la junta con las tres preguntas en la minuta y sus acuerdos.</p>
        <div><input type="datetime-local" name="fecha" required value="${new Date(sig - sig.getTimezoneOffset() * 60000).toISOString().slice(0, 16)}" aria-label="Fecha y hora"><input type="text" name="lugar" placeholder="Lugar" aria-label="Lugar"><button>Convocar</button></div></form>` : ''}
      <section class="bloque"><h2>Equipo <span class="gris">${d.eq.length}</span></h2>
        <ul class="filas-p">${d.eq.map(p => persona(p.nombre, 'Profesor', puede ? `<button type="button" class="suave mini" onclick="quitarProfesor(${p.id},${a.id})">Quitar</button>` : '')).join('')}</ul>
        ${!d.eq.length ? '<p class="gris">Aún no hay profesores en el equipo.</p>' : ''}
        ${puede && fuera.length ? `<select class="mas-lider mas-prof" aria-label="Agregar profesor a ${esc(a.nombre)}" onchange="if(this.value)ponerProfesor(+this.value,${a.id})"><option value="">+ Agregar profesor</option>${fuera.map(p => `<option value="${p.id}">${esc(p.nombre)}</option>`).join('')}</select>` : ''}
      </section>
      <section class="bloque"><h2>Juntas <span class="gris">${d.js.length}</span></h2>
        ${d.proximas.length ? `<ul class="lista">${d.proximas.map(x => `<li>${liga(x)}<span class="clave">${fecha(x.fecha)}${x.lugar ? ' · ' + esc(x.lugar) : ''}</span></li>`).join('')}</ul>` : ''}
        ${d.celebradas.length ? `<ul class="lista">${[...d.celebradas].reverse().slice(0, 4).map(x => `<li>${liga(x)}<span class="clave">${fecha(x.fecha, false)} · ${x.cerrada ? `acta cerrada · ${x.firmas.length} ${x.firmas.length === 1 ? 'firma' : 'firmas'}` : 'minuta sin cerrar'}</span></li>`).join('')}</ul>` : ''}
        ${!d.js.length ? '<p class="gris">Esta academia no ha tenido juntas.</p>' : ''}
        <p class="chico" style="margin-top:14px">${convoca ? `<a href="#juntas" onclick="convocando=true">Convocar otra junta</a> · ` : ''}<a href="#juntas" onclick="juntasTab='historial';histAcad='${a.id}'">Historial y reporte</a></p>
      </section>
    </aside>
  </div>
  <nav class="sa-dock" aria-label="Academias"><div>${D.academias.map(x => `<a href="#academia-${x.id}" ${x.id === a.id ? 'aria-current="page"' : ''}>${esc(x.nombre)}${S.juntas.some(q => q.academia_id === x.id && juntaHoy(q)) ? '<i class="v" title="Junta hoy"></i>' : ''}</a>`).join('')}</div></nav>`;
}

/* ---------- muro de entregables ----------
   Lo que cada materia sube por parcial, visto en tres niveles: la clase, su academia y todo el programa.
   #muro · #muro/3 · #muro/3/DX1001 */
/* oferta del semestre: una materia puede no abrirse, o darse con otro tema; sin fila se abre con su nombre oficial.
   Lo que no se abre no cuenta en el workshop, los trabajos ni la memoria de ese semestre. Solo dirección lo mueve. */
let OF_OK = false;
const ofertaDe = c => (S.oferta || []).find(o => o.materia === c && o.periodo === periodoActual().nombre) || null;
const seAbre = c => { const o = ofertaDe(c); return !o || o.abierta; };
const temaDe = c => { const o = ofertaDe(c); return o && o.abierta ? (o.tema || '').trim() : ''; };
const esConc = m => /^SC-/.test(m.clave);
async function setOferta(clave, campo, v) {
  if (!esDireccion() || !OF_OK || !M[clave] || !['abierta', 'tema'].includes(campo)) return;
  const per = periodoActual().nombre, o = ofertaDe(clave), fila = { materia: clave, periodo: per, abierta: o ? o.abierta : true, tema: o ? o.tema : '', [campo]: campo === 'abierta' ? !!v : String(v).trim().slice(0, 120) };
  if (await guardar(sb && sb.from('oferta').upsert(fila)) === false) return pintar();
  S.oferta = [...(S.oferta || []).filter(x => !(x.materia === clave && x.periodo === per)), fila]; if (!sb) guardar(); pintar();
}
const ofertaBloque = ms => `<div class="of"><p class="sa-r">Este semestre · ${esc(periodoActual().nombre)}</p><ul>${ms.map(m => { const o = ofertaDe(m.clave), ab = !o || o.abierta;
  return `<li class="${ab ? '' : 'no'}"><label><input type="checkbox" ${ab ? 'checked' : ''} onchange="setOferta('${m.clave}','abierta',this.checked)"><span>${esc(m.nombre)}</span></label><input type="text" maxlength="120" aria-label="Tema con el que se imparte ${esc(m.nombre)}" placeholder="Se imparte como" value="${esc(o ? o.tema : '')}" ${ab ? '' : 'disabled'} onchange="setOferta('${m.clave}','tema',this.value)"></li>`; }).join('')}</ul></div>`;
const matsAcad = id => mats(LDG).filter(m => academiaDe(m) === id && seAbre(m.clave)).sort((a, b) => (a.semestre ?? 99) - (b.semestre ?? 99) || a.nombre.localeCompare(b.nombre, 'es'));
const dePar = (c, pa) => ejemplos(c).filter(e => ejTipo(e) !== 'liga' && (e.parcial || 0) === pa);
const muTeja = (e, c) => `<button type="button" class="mu-t" title="${esc([e.titulo, e.nota].filter(Boolean).join(' — '))}" onclick="verEjemplo(${e.id},'${c}')" aria-label="Ver ${esc(e.titulo || 'trabajo')}">${ejTipo(e) === 'imagen' ? `<img src="${esc(ejUrl(e))}" alt="" loading="lazy">` : pdfMini(e)}</button>`;
const muFila = (c, pa, cls = '') => { const es = dePar(c, pa); return `<div class="mu-f ${cls}">${es.length ? es.map(e => muTeja(e, c)).join('') : '<i class="mu-v" aria-hidden="true"></i>'}</div>`; };
/* los trabajos de un parcial, repartidos por quien imparte: primero el profesor 1, luego el 2… y al final los que nadie firmó */
const muGrupos = (c, pa) => { const es = dePar(c, pa), ps = imparten(c).filter((x, i, xs) => xs.findIndex(y => nomProf(y) === nomProf(x)) === i);
  if (!ps.length) return [['', es]];
  const s = es.filter(e => !ps.some(x => ejDe(e, x)));
  return [...ps.map(x => [x.nombre ? nc(x.nombre) : nomProf(x), es.filter(e => ejDe(e, x))]), ...(s.length ? [['Sin profesor', s]] : [])]; };
function vMuro() {
  const [, ida, clave] = location.hash.slice(1).split('/'), a = /^\d+$/.test(ida || '') ? A[+ida] : null, m = a && clave && M[clave] && academiaDe(M[clave]) === a.id ? M[clave] : null;
  const total = c => ejemplos(c).filter(e => ejTipo(e) !== 'liga').length;
  const miga = migas(['Academias', '#academias'], ['Trabajos de alumnos', a ? '#muro' : null], ...(a ? [[a.nombre, m ? '#muro/' + a.id : null]] : []), ...(m ? [[m.nombre, null]] : []));
  if (m) {
    const sin = dePar(m.clave, 0);
    return `${miga}<header class="mu-cab"><div><p class="sa-r">Trabajos de alumnos · ${esc(a.nombre)}</p><h1>${esc(m.nombre)}</h1></div>
      <div class="acciones-acad"><button type="button" class="suave" onclick="abrir('${m.clave}')">${puedeCurso(m) ? 'Subir trabajos' : 'Abrir la ficha'}</button></div></header>
      ${pars(m.clave).map(pa => { const es = dePar(m.clave, pa), ps = imparten(m.clave), fila = l => (l.length ? `<div class="mu-f g">${l.map(e => muTeja(e, m.clave)).join('')}</div>` : '<p class="gris">Nada todavía.</p>'), sueltos = es.filter(e => !ps.some(x => ejDe(e, x)));
        return `<section class="mu-s"><h2>Parcial ${pa}<span class="gris">${es.length || ''}</span></h2>${!ps.length ? fila(es) : ps.map(x => `<div class="mu-prof"><p class="mu-pn">${esc(x.nombre ? nc(x.nombre) : nomProf(x))}</p>${fila(es.filter(e => ejDe(e, x)))}</div>`).join('') + (sueltos.length ? `<div class="mu-prof"><p class="mu-pn">Sin profesor</p>${fila(sueltos)}</div>` : '')}</section>`; }).join('')}
      ${sin.length ? `<section class="mu-s"><h2>Sin parcial<span class="gris">${sin.length}</span></h2>${muFila(m.clave, 0, 'g')}</section>` : ''}`;
  }
  if (a) {
    const ms = matsAcad(a.id), n = ms.reduce((t, x) => t + total(x.clave), 0), con = ms.filter(x => total(x.clave)).length;
    return `${miga}<header class="mu-cab"><div><p class="sa-r">Trabajos de alumnos</p><h1>${esc(a.nombre)}</h1>
      <p class="chico gris">${n} ${n === 1 ? 'trabajo' : 'trabajos'} · ${con} de ${ms.length} materias han subido</p></div>
      <div class="acciones-acad"><a class="boton suave" href="#revista/${a.id}">Memoria del semestre</a><a class="boton suave" href="#academia-${a.id}">Sala de la academia</a></div></header>
      ${ms.length ? `<div class="mu-cols">${ms.map(x => `<article class="mu-m ${total(x.clave) ? '' : 'vacia'}"><h2><a href="#muro/${a.id}/${x.clave}">${esc(temaDe(x.clave) || x.nombre)}</a></h2><p class="clave">${x.semestre != null ? 'Semestre ' + x.semestre : ''}</p>
        ${pars(x.clave).map(pa => `<p class="mu-p">P${pa}</p>${muGrupos(x.clave, pa).map(([q, es]) => `${q ? `<p class="mu-q">${esc(q)}</p>` : ''}<div class="mu-f">${es.length ? es.map(e => muTeja(e, x.clave)).join('') : '<i class="mu-v" aria-hidden="true"></i>'}</div>`).join('')}`).join('')}</article>`).join('')}</div>` : '<p class="gris">Esta academia no tiene materias.</p>'}`;
  }
  const n = mats(LDG).reduce((t, x) => t + total(x.clave), 0);
  return `${miga}<header class="mu-cab"><div><p class="sa-r">Trabajos de alumnos</p><h1>Todo el programa</h1>
    <p class="chico gris">${n} ${n === 1 ? 'trabajo' : 'trabajos'} de los tres parciales. Toca una academia para verla por materia.</p></div><div class="acciones-acad"><a class="boton suave" href="#revista">Memoria completa del semestre</a></div></header>
    <div class="mu-todo">${D.academias.map(x => { const ms = matsAcad(x.id), k = ms.reduce((t, y) => t + total(y.clave), 0);
      return `<a class="mu-a ${k ? '' : 'vacia'}" href="#muro/${x.id}"><span class="mu-an"><b>${esc(x.nombre)}</b><span class="clave">${k ? k + (k === 1 ? ' trabajo' : ' trabajos') : 'Sin trabajos todavía'}</span></span>
        <span class="mu-f tira">${ms.map(y => [1, 2, 3, 0].map(pa => dePar(y.clave, pa).map(e => `<span class="mu-t">${ejTipo(e) === 'imagen' ? `<img src="${esc(ejUrl(e))}" alt="" loading="lazy">` : pdfMini(e)}</span>`).join('')).join('')).join('')}</span></a>`; }).join('')}</div>`;
}

/* ---------- revista de academia ----------
   No se llena aparte: se arma con lo que ya está registrado (materias, quién las imparte, el muro por parcial,
   la junta de cierre con sus tres respuestas, sus acuerdos y sus firmas). Se hojea por pliegos. #revista/3 */
let revPag = 0, revAcad = null;
/* la junta de cierre más reciente ya celebrada; si no hay, la próxima convocada */
const revCierre = id => { const js = S.juntas.filter(j => j.academia_id === id && esCierre(j)).sort((a, b) => new Date(a.fecha) - new Date(b.fecha)), t = Date.now() + 864e5;
  return js.filter(j => new Date(j.fecha) <= t).pop() || js[0] || null; };
const REV_PREG = ['¿Qué llegan sin saber los alumnos?', '¿Qué estamos repitiendo?', '¿Qué entregable ya no tiene sentido?'];
const revRespuestas = txt => { const p = String(txt || '').split(/^\s*[123]\.\s*¿[^\n]*\?\s*$/m).slice(1).map(x => x.trim()); return p.length === 3 ? p : null; };
const revParte = t => { const w = String(t).trim().split(/\s+/); if (w.length < 2) return [w[0] || '', ''];
  let k = 1, mejor = Infinity; for (let i = 1; i < w.length; i++) { const d = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length); if (d < mejor) { mejor = d; k = i; } }
  return [w.slice(0, k).join(' '), w.slice(k).join(' ')]; };
const rvT = (a, b) => `<div class="rv-t" role="heading" aria-level="2"><span class="rv-fit">${esc(a)}</span>${b ? `<span class="rv-fit l">${esc(b)}</span>` : ''}</div>`;
/* quién avala la memoria de una academia: sus convocados (líderes y profesores) y cualquier otra firma del acta */
const revFirmantes = (a, j) => { const de = c => (j ? j.firmas : []).find(f => (c.correo && f.correo === c.correo) || mismoNombre(f.nombre, c.nombre));
  const cs = convocados({ academia_id: a.id }).map(c => ({ nombre: c.nombre, firmo: de(c) || null }));
  const mas = (j ? j.firmas : []).filter(f => !cs.some(c => c.firmo === f)).map(f => ({ nombre: f.nombre || f.correo || '', firmo: f }));
  /* de la lista de acceso llegan cuentas sin nombre: si firmaron van con el nombre de su firma, y si no, no se listan; una firma cuenta una vez */
  const con = x => !x.nombre.includes('@'), ts = [...cs, ...mas].map(x => (!con(x) && x.firmo && x.firmo.nombre ? { ...x, nombre: x.firmo.nombre } : x));
  return ts.filter((x, i) => (x.firmo ? !ts.some((y, k) => y.firmo === x.firmo && (con(y) && !con(x) || con(y) === con(x) && k < i)) : con(x))).sort((x, y) => !x.firmo - !y.firmo); };
const revFirmante = f => `<li class="${f.firmo ? '' : 'falta'}">${retrato(f.nombre, 'rv-lf')}<span><b>${esc(f.nombre)}</b><i>${f.firmo ? 'Firmó · ' + fecha(f.firmo.firmado_en, false) : 'Sin firmar'}</i></span></li>`;
const revAval = (fs, nota) => { const n = fs.filter(f => f.firmo).length;
  return `<p class="rv-r">Firmas</p><div class="rv-c">${rvT('Avalan', 'esta memoria')}</div><div class="rv-firma"><b>${n} de ${fs.length} ${fs.length === 1 ? 'firma' : 'firmas'}</b><span>${esc(nota)}</span></div><div class="rv-logos ng"><img class="ldg" src="/assets/ldg-udem.png" alt="Licenciatura en Diseño Gráfico · UDEM"><img class="ead" src="/assets/ead-negro.svg" alt="Escuela de Arte y Diseño · Universidad de Monterrey"></div>`; };
/* memoria: cada rejilla de trabajos se acomoda según el formato de sus imágenes. Se prueban todos los repartos en filas
   (pocas imágenes: pocos repartos) y gana el que más superficie llena sin recortar nada */
const rvRazon = b => { const i = b.querySelector('img'), c = b.querySelector('canvas');
  return i && i.naturalWidth ? i.naturalWidth / i.naturalHeight : c && c.width ? c.width / c.height : b.querySelector('[data-pdf]') ? 0.77 : 1.4; };
function rvAjusta() {
  document.querySelectorAll('.rv-par > div').forEach(d => d.querySelectorAll('button').forEach(b => { b.style.flex = rvRazon(b).toFixed(3) + ' 1 0'; }));
  document.querySelectorAll('.rv-full').forEach(el => {
    const fs = [...el.querySelectorAll('figure')], n = fs.length, W = el.clientWidth, H = el.clientHeight;
    if (!n || !W || !H) return;
    const rs = fs.map(rvRazon), g = Math.max(2, W * 0.016), u = (el.closest('.rv-pliego')?.clientWidth || W * 2) / 100;
    const cap = fs.some(f => f.querySelector('figcaption')) ? Math.max(3.6 * u, 34) : 0;   // dos renglones de texto bajo cada imagen
    let mejor = null;
    for (let m = 0; m < 1 << (n - 1); m++) {          // cada bit decide si después de esa imagen hay salto de fila
      const filas = [[]]; rs.forEach((r, i) => { filas[filas.length - 1].push(i); if (i < n - 1 && m >> i & 1) filas.push([]); });
      const hs = filas.map(f => (W - g * (f.length - 1)) / f.reduce((t, i) => t + rs[i], 0)), libre = H - g * (filas.length - 1) - cap * filas.length;
      if (libre <= 0) continue;
      const k = Math.min(1, libre / hs.reduce((t, h) => t + h, 0)), area = filas.reduce((t, f, j) => t + (hs[j] * k) ** 2 * f.reduce((v, i) => v + rs[i], 0), 0);
      if (!mejor || area > mejor.area) mejor = { area, filas, hs: hs.map(h => h * k) };
    }
    if (!mejor) return;
    const firma = W + 'x' + H + '/' + Math.round(cap) + '/' + rs.map(r => r.toFixed(2)).join(',') + '/' + mejor.filas.map((f, j) => f.join(',') + ':' + Math.round(mejor.hs[j])).join('|');
    if (el.dataset.aj === firma) return;
    el.dataset.aj = firma; el.classList.add('aj'); el.style.gap = (g / H * 100).toFixed(3) + '%'; el.style.setProperty('--cap', (cap / W * 100).toFixed(3) + 'cqw');
    const viejas = [...el.querySelectorAll('.rv-fila')];
    mejor.filas.forEach((f, j) => { const fila = document.createElement('div'); fila.className = 'rv-fila'; fila.style.gap = (g / W * 100).toFixed(3) + '%';
      f.forEach(i => { fs[i].style.width = (mejor.hs[j] * rs[i] / W * 100).toFixed(3) + '%'; fs[i].querySelector('button').style.aspectRatio = rs[i].toFixed(4); fila.appendChild(fs[i]); }); el.appendChild(fila); });
    viejas.forEach(v => v.remove());
  });
}
const rvPronto = () => { clearTimeout(rvPronto.t); rvPronto.t = setTimeout(rvAjusta, 60); };
document.addEventListener('load', e => { if (e.target.tagName === 'IMG' && e.target.closest?.('.rv-full, .rv-par')) rvPronto(); }, true);
window.addEventListener('resize', rvPronto);
document.addEventListener('fullscreenchange', rvPronto);
function vRevista() {
  rvPronto();
  /* #revista/3 es la memoria de una academia; #revista, la memoria completa del semestre: todas las academias, una tras otra */
  const ida = location.hash.slice(1).split('/')[1], una = /^\d+$/.test(ida || '') ? A[+ida] : null, todo = !ida;
  if (!todo && !una) return '<p class="gris" style="margin-top:40px">No existe esa academia.</p>';
  if (revAcad !== (todo ? 'todo' : una.id)) { revAcad = todo ? 'todo' : una.id; revPag = 0; }
  const per = periodoActual().nombre.split(' '), trab = c => ejemplos(c).filter(e => ejTipo(e) !== 'liga'), mes = new Date().toLocaleString('es-MX', { month: 'long', year: 'numeric' });
  const base = todo ? 4 : 0;   // la memoria completa abre con cuatro páginas propias: portada, programa, contenido y competencias
  const P = [], hoja = (cls, cuerpo, pie, num) => `<div class="rv-p ${cls}">${cuerpo}${pie == null ? '' : `<footer class="rv-pie"><span>${esc(pie)}</span><b>${num}</b></footer>`}</div>`;
  const pg = (cls, cuerpo, pie) => P.push(hoja(cls, cuerpo, pie, base + P.length + 1));
  const r = t => `<p class="rv-r">${t}</p>`;
  const portada = `${r('Memoria de cierre')}<div class="rv-c ama">${rvT(per[0], per[1])}</div><img class="rv-tag" src="/assets/udem-tag.png" alt="UDEM"><div class="rv-logos bl"><img class="ldg" src="/assets/ldg-udem.png" alt="Licenciatura en Diseño Gráfico · UDEM"><img class="ead" src="/assets/ead-negro.svg" alt="Escuela de Arte y Diseño · Universidad de Monterrey"></div>`;
  const acads = todo ? D.academias.filter(x => matsAcad(x.id).length) : [una], inicio = [], todas = [];
  acads.forEach((a, nCap) => {
  inicio.push((base + P.length) / 2);
  const ms = matsAcad(a.id), j = revCierre(a.id), ls = lideresDe(a);
  const gente = [...ls, ...ms.flatMap(m => imparten(m.clave).map(p => p.nombre || p.correo))].filter((n, i, xs) => n && xs.findIndex(y => y === n || mismoNombre(y, n)) === i);   // líderes primero, luego quien imparte, sin repetir
  /* portada; en la memoria completa cada academia abre con su número de capítulo */
  pg('neg', todo ? `${r('Capítulo')}<div class="rv-c ama">${rvT(String(nCap + 1).padStart(2, '0'), '')}</div>` : portada, null);
  pg('', `${r('Academia')}${rvT(...(a.nombre.length > 16 ? revParte(a.nombre) : [a.nombre, '']))}<div class="rv-firma">${ls.length ? `<div class="rv-lfs">${ls.map(n => retrato(n, 'rv-lf')).join('')}</div>` : ''}<b>${ls.length ? esc(ls.join(' y ')) : 'Sin líder asignado'}</b><span>${ls.length > 1 ? 'Líderes' : 'Líder'} de academia · ${mes}</span></div>`, null);
  /* quiénes somos */
  pg('', `${rvT('Quiénes', 'somos')}<ul class="rv-gente ${gente.length > 8 ? 'dos' : ''}">${gente.map(n => `<li>${retrato(n, 'rv-lf')}<span><b>${esc(nc(n))}</b>${ls.some(l => mismoNombre(l, n)) ? '<i>Lidera</i>' : ''}</span></li>`).join('') || '<li><span>Sin profesores asignados.</span></li>'}</ul>`, a.nombre);
  pg('', `${r('Materias y quién las imparte')}<ul class="rv-lista ${ms.length > 6 ? 'dos' : ''}">${ms.map(m => { const ps = imparten(m.clave); return `<li><b>${esc(temaDe(m.clave) || m.nombre)}</b><span>${temaDe(m.clave) ? esc(m.nombre) + ' · ' : ''}${ps.length ? esc(ps.map(p => p.nombre || p.correo).join(', ')) : 'Sin profesor asignado'}</span></li>`; }).join('') || '<li><span>Esta academia no abre materias este semestre.</span></li>'}</ul>`, 'Quiénes somos');
  /* un pliego por materia */
  ms.forEach((m, i) => {
    const im = trab(m.clave).find(e => ejTipo(e) === 'imagen') || trab(m.clave)[0];   // si solo hay PDF, abre con su primera página
    pg('', `${r(`${String(i + 1).padStart(2, '0')}${m.semestre != null ? ' · Semestre ' + m.semestre : ''}${temaDe(m.clave) ? ' · ' + esc(m.nombre) : ''}`)}${rvT(...revParte(temaDe(m.clave) || m.nombre))}
      ${m.objetivo ? `<p class="rv-x corta">${esc(m.objetivo)}</p>` : ''}
      <div class="rv-img">${im ? (ejTipo(im) === 'imagen' ? `<img src="${esc(ejUrl(im))}" alt="${esc(im.titulo || 'Trabajo de ' + m.nombre)}" loading="lazy">` : pdfMini(im)) : '<span>Aún sin trabajos</span>'}</div>`, a.nombre);
    pg('', `<div class="rv-pars">${pars(m.clave).map(pa => { const es = dePar(m.clave, pa).slice(0, 4);
      return `<div class="rv-par"><b>P${pa}</b><div>${es.length ? es.map(e => `<button type="button" onclick="verEjemplo(${e.id},'${m.clave}')" aria-label="Ver ${esc(e.titulo || 'trabajo')}">${ejTipo(e) === 'imagen' ? `<img src="${esc(ejUrl(e))}" alt="" loading="lazy">` : pdfMini(e)}</button>`).join('') : '<i>Nada todavía</i>'}</div></div>`; }).join('')}</div>`, 'Trabajos de alumnos');
    /* un pliego por parcial que sí tiene trabajos: a la izquierda el rótulo y el primer trabajo, a la derecha los demás; completos, sin recortar */
    const teja = e => `<figure><button type="button" onclick="verEjemplo(${e.id},'${m.clave}')" aria-label="Ver ${esc(e.titulo || 'trabajo')}">${ejTipo(e) === 'imagen' ? `<img src="${esc(ejUrl(e))}" alt="${esc(e.titulo || 'Trabajo de ' + m.nombre)}" loading="lazy">` : pdfMini(e)}</button>${e.titulo || e.nota ? `<figcaption>${e.titulo ? `<b>${esc(e.titulo)}</b>` : ''}${e.nota ? `<span>${esc(e.nota)}</span>` : ''}</figcaption>` : ''}</figure>`;
    const rejilla = es => `<div class="rv-full n${es.length}">${es.map(teja).join('')}</div>`;
    const ps = imparten(m.clave);
    pars(m.clave).forEach(pa => { const todos = dePar(m.clave, pa); if (!todos.length) return;
      const grupos = ps.length ? [...ps.map(x => [nomProf(x), todos.filter(e => ejDe(e, x))]), ['', todos.filter(e => !ps.some(x => ejDe(e, x)))]] : [['', todos]];
      grupos.filter(g => g[1].length).forEach(([quien, es]) => {
        const izq = es.length > 1 ? es.slice(0, 1) : [], der = es.length > 1 ? es.slice(1, 5) : es, mas = es.length - der.length - izq.length;   // con varios, el primero abre el pliego bajo el título
        pg('', `${r(esc(m.nombre))}${rvT('Parcial ' + pa, '')}${izq.length ? rejilla(izq) : ''}<p class="rv-x ${izq.length ? '' : 'abajo'}">${quien ? `<b>${esc(nc(quien))}</b><br>` : ''}<span class="gris">${es.length} ${es.length === 1 ? 'trabajo' : 'trabajos'} en este parcial${mas > 0 ? `. Aquí se ven ${es.length - mas}; el resto está en Trabajos de alumnos` : ''}.</span></p>`, a.nombre);
        pg('', rejilla(der), `${quien || m.nombre} · P${pa}`); }); });
  });
  /* lo que vimos */
  const resp = j ? revRespuestas(j.minuta) : null, libre = j && !resp ? (j.minuta || '').trim() : '';
  pg('', `${rvT('Lo que', 'vimos')}<p class="rv-x gris abajo">Tres preguntas que la academia responde en su junta de cierre, mirando los trabajos de los alumnos.</p>`, a.nombre);
  pg('', resp ? `<div class="rv-qa">${resp.map((t, i) => `<div><b>${REV_PREG[i]}</b><p>${t ? esc(t) : '<span class="gris">Sin respuesta todavía.</span>'}</p></div>`).join('')}</div>`
    : libre ? `<div class="rv-qa"><div><b>De la minuta</b><p class="larga">${esc(libre)}</p></div></div>`
    : `<div class="rv-qa">${REV_PREG.map(q => `<div><b>${q}</b><p class="gris">Se responde en la junta de cierre.</p></div>`).join('')}</div>`, 'De la minuta');
  /* acuerdos */
  const acs = j ? j.acuerdos : [], nom = ['Sin', 'Un', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis', 'Siete', 'Ocho', 'Nueve', 'Diez'][acs.length] || String(acs.length);
  pg('', `${rvT(nom, acs.length === 1 ? 'acuerdo' : 'acuerdos')}<p class="rv-x gris abajo">Con responsable y fecha. Es lo primero que se revisa al abrir el siguiente semestre.</p>`, a.nombre);
  /* tres acuerdos por página, para que ninguna se desborde */
  for (let n = 0; n < Math.max(acs.length, 1); n += 3) pg('', acs.length ? `<ol class="rv-acs">${acs.slice(n, n + 3).map((k, i) => `<li><b>${n + i + 1}</b><div><p>${esc(k.texto)}</p><span>${[k.responsable ? esc(k.responsable) : 'Sin responsable', k.fecha_limite ? fecha(k.fecha_limite + 'T12:00', false) : 'Sin fecha'].join(' · ')}${k.hecho ? ' · cumplido' : ''}</span></div></li>`).join('')}</ol>`
    : `<p class="rv-x gris">${j ? 'La junta de cierre todavía no tiene acuerdos.' : 'Todavía no hay junta de cierre. Se convoca desde la sala de la academia.'}</p>`, 'De la junta de cierre');
  /* cierre: la última diapositiva son las firmas de todos, avalando lo que quedó en la memoria.
     En la memoria completa van juntas al final, por academia. */
  const fs = revFirmantes(a, j); todas.push({ a, fs });
  if (!todo) { pg('ama', revAval(fs, j ? (j.cerrada ? `Junta de cierre · ${fecha(j.fecha, false)}` : 'La minuta sigue abierta') : 'Sin junta de cierre'), 'Academias LDG');
    pg('', `${r(esc(a.nombre))}<ul class="rv-gente rv-avala ${fs.length > 8 ? 'dos' : ''}">${fs.map(revFirmante).join('') || '<li><span>Sin profesores asignados.</span></li>'}</ul>`, 'Firmas'); }
  });
  if (todo) { pg('ama', revAval(todas.flatMap(x => x.fs), `${acads.length} academias`), 'Academias LDG');
    pg('', `<div class="rv-avs">${todas.map(x => `<div><b>${esc(x.a.nombre)}</b><ul>${x.fs.map(f => `<li class="${f.firmo ? '' : 'falta'}">${esc(f.nombre)}</li>`).join('') || '<li class="falta">Sin profesores asignados</li>'}</ul></div>`).join('')}</div>`, 'Firmas'); }
  /* las cuatro páginas que abren la memoria completa; el contenido lleva a cada capítulo */
  if (todo) { const acu = S.juntas.flatMap(j => j.acuerdos);
    P.unshift(hoja('neg', portada, null),
      hoja('', `${r('Programa')}${rvT('Diseño', 'Gráfico')}<div class="rv-firma"><b>Memoria completa del semestre</b><span>${acads.length} academias · ${mes}</span></div>`, null),
      hoja('', `${r('Contenido')}<ul class="rv-lista ${acads.length > 6 ? 'dos' : ''} rv-cont">${acads.map((x, i) => { const ls = lideresDe(x); return `<li role="link" tabindex="0" onclick="revSalta(${inicio[i]})" onkeydown="if(event.key==='Enter')revSalta(${inicio[i]})"><b>${String(i + 1).padStart(2, '0')} · ${esc(x.nombre)}</b><span>${ls.length ? esc(ls.map(nc).join(' y ')) : 'Sin líder asignado'}</span></li>`; }).join('')}</ul>`, 'Memoria completa', 3),
      hoja('', `${r('Competencias del plan LDG 2021')}<ul class="rv-lista">${COMPETENCIAS.map(c => { const n = acu.filter(k => k.competencia === c.n).length; return `<li><b>${c.n} · ${esc(c.corto)}</b><span>${n ? n + (n === 1 ? ' acuerdo le abona' : ' acuerdos le abonan') : 'Sin acuerdos todavía'}</span></li>`; }).join('')}</ul>`, 'A qué abonan los acuerdos', 4)); }
  const pl = []; for (let i = 0; i < P.length; i += 2) pl.push(P[i] + P[i + 1]);
  revPag = Math.max(0, Math.min(revPag, pl.length - 1));
  return `${todo ? migas(['Academias', '#academias'], ['Memoria completa del semestre', null]) : migas(['Academias', '#academias'], [una.nombre, '#academia-' + una.id], ['Memoria del semestre', null], ['Memoria completa', '#revista'])}
    <div class="rv ${revFsOn ? 'fs' : ''}" id="rv" data-n="${pl.length}"><div class="rv-hojas">${pl.map((x, i) => `<section class="rv-pliego ${i === revPag ? 'on' : ''}" aria-hidden="${i !== revPag}">${x}</section>`).join('')}</div>
    <div class="rv-nav"><button type="button" id="rv-a" onclick="revIr(-1)" aria-label="Pliego anterior">←</button><span id="rv-n" aria-live="polite"></span><button type="button" id="rv-s" onclick="revIr(1)" aria-label="Pliego siguiente">→</button>
      <span class="rv-ay"></span><button type="button" class="suave rv-fs" id="rv-fs" onclick="revPantalla()">${revFsOn ? 'Salir de pantalla completa' : 'Pantalla completa'}</button></div>
    <div class="rv-tira" id="rv-tira" aria-label="Todos los pliegos"></div></div>`;
}
const revSalta = k => revIr(k - revPag);
function revIr(d) {
  const rv = $('rv'); if (!rv) return;
  const n = +rv.dataset.n, k = Math.max(0, Math.min(n - 1, revPag + d)); if (k === revPag) return;
  rv.querySelectorAll('.rv-hojas > .rv-pliego').forEach((el, i) => { el.className = 'rv-pliego' + (i === k ? ' on ' + (d > 0 ? 'ade' : 'atr') : ''); el.setAttribute('aria-hidden', i !== k); });
  revPag = k; revPie();
}
/* pantalla completa: la del navegador; donde no existe (iPhone), la memoria cubre la ventana */
let revFsOn = false;
/* se agranda la página entera y la memoria la cubre: así el visor de trabajos y lo demás siguen funcionando al proyectar,
   y la memoria no se sale de pantalla completa si la página se vuelve a pintar */
function revPantalla() {
  const rv = $('rv'); if (!rv) return;
  revFsOn = !revFsOn; rv.classList.toggle('fs', revFsOn);
  if (revFsOn) document.documentElement.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen?.();
  revFs();
}
function revFs() { const rv = $('rv'), b = $('rv-fs'); if (!rv || !b) return; b.textContent = rv.classList.contains('fs') ? 'Salir de pantalla completa' : 'Pantalla completa'; revSync(); }
const revSale = () => { if (!revFsOn) return; revFsOn = false; $('rv')?.classList.remove('fs'); if (document.fullscreenElement) document.exitFullscreen?.(); revFs(); };
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && revFsOn && !WS_PROY) revSale(); });
window.addEventListener('hashchange', () => { if (location.hash.slice(1).split('/')[0] !== 'revista') revSale(); });
/* tira de miniaturas: cada pliego en chico para saltar a cualquiera con un clic; cada una se dibuja al asomarse */
function revTira() {
  const t = $('rv-tira'), rv = $('rv'); if (!t || !rv || t.childElementCount) return;
  const pls = rv.querySelectorAll('.rv-hojas > .rv-pliego');
  t.innerHTML = Array.from(pls, (_, i) => `<button type="button" class="rv-mini" data-k="${i}" aria-label="Ir al pliego ${i + 1}"><span class="rv-mc"></span><b>${i + 1}</b></button>`).join('');
  t.onclick = ev => { const b = ev.target.closest('.rv-mini'); if (b) revSalta(+b.dataset.k); };
  const pon = b => { const c = pls[+b.dataset.k].cloneNode(true); c.className = 'rv-pliego on'; c.setAttribute('inert', ''); c.querySelectorAll('[data-pv]').forEach(e => e.removeAttribute('data-pv')); b.firstElementChild.appendChild(c); };
  if (typeof IntersectionObserver !== 'function') return t.querySelectorAll('.rv-mini').forEach(pon);
  const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { io.unobserve(x.target); pon(x.target); } }), { root: t, rootMargin: '0px 500px' });
  t.querySelectorAll('.rv-mini').forEach(b => io.observe(b));
}
function revTiraMarca() { const t = $('rv-tira'); if (!t) return; t.querySelector('.rv-mini.on')?.classList.remove('on'); const b = t.children[revPag]; if (!b) return; b.classList.add('on');
  t.scrollTo({ left: b.offsetLeft - (t.clientWidth - b.offsetWidth) / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
function revPie() { const rv = $('rv'); if (!rv) return; revTira(); revTiraMarca(); const n = +rv.dataset.n; $('rv-n').textContent = `${revPag + 1} / ${n}`; $('rv-a').disabled = revPag === 0; $('rv-s').disabled = revPag === n - 1; }
/* cada línea de título crece hasta llenar su columna, sin partirse */
function revSync() {
  const rv = $('rv'); if (!rv) return; revPie();
  rv.querySelectorAll('.rv-hojas .rv-fit').forEach(el => { el.style.fontSize = '';
    const pl = el.closest('.rv-pliego').clientWidth, caja = el.parentElement.clientWidth, w = el.getBoundingClientRect().width; if (!pl || !w) return;
    const px = parseFloat(getComputedStyle(el).fontSize); el.style.fontSize = (Math.min(px, px * caja / w * .985) / pl * 100).toFixed(3) + 'cqw'; });
}
window.addEventListener('resize', () => { clearTimeout(revSync.t); revSync.t = setTimeout(revSync, 120); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => revSync());
document.addEventListener('keydown', e => { if (!$('rv') || (visorEj && !$('visor')?.hidden) || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey || $('ficha')?.classList.contains('abierta')) return;
  if (e.key === 'ArrowRight') revIr(1); else if (e.key === 'ArrowLeft') revIr(-1); else if (e.key === 'Escape' && $('rv').classList.contains('fs')) revPantalla(); });

function vAcademias() {
  const idA = acadHash(); if (idA != null) return vAcademia(A[idA]);
  if (location.hash.slice(1).split('/')[0] === 'muro') return vMuro();
  if (location.hash.slice(1).split('/')[0] === 'revista') return vRevista();
  if (modoAcad === 'panorama') return vPanorama();
  const op = (v, t) => `<button class="${planMatriz === v ? 'on' : ''}" onclick="planMatriz='${v}';selMat=null;pintar()">${t}</button>`;
  if (!VER_LDVN) planMatriz = LDG;
  const edita = puedeAlta(), dir = esDireccion();
  const elegido = profes().find(p => p.id === selProf) || null, matEl = selMat && M[selMat] ? M[selMat] : null;
  if (!elegido) selProf = null; if (!matEl) selMat = null;
  if (!dir) banco = 'profesores';
  const qp = norm(buscaProf), qm = norm(buscaMat);

  const listaProf = () => `${dir ? `<form class="alta-p" onsubmit="altaProfesor(event)">
      <input type="text" name="nombre" required placeholder="Nombre completo" aria-label="Nombre completo" autocomplete="off">
      <input type="email" name="correo" placeholder="Correo (opcional)" aria-label="Correo" autocomplete="off">
      <button>Dar de alta</button>
    </form>` : ''}
    ${profes().length > 6 ? `<input class="busca-p" type="search" placeholder="Buscar profesor" aria-label="Buscar profesor" value="${esc(buscaProf)}" oninput="filtraBanco('prof',this.value)">` : ''}
    ${profes().length ? `<ul class="lista-p">${[...profes()].sort(porNombre).map(p => {
      const lid = D.academias.filter(x => lideresDe(x).some(l => mismoNombre(l, p.nombre) || norm(l) === norm(p.nombre))).map(x => 'Líder de ' + x.nombre);
      const en = [...lid, ...academiasDe(p.id).map(i => A[i]?.nombre || String(i))], n = norm(p.nombre + ' ' + p.correo);
      return `<li class="tarjeta-p ${p.id === selProf ? 'elegida' : ''}" data-prof="${p.id}" data-de="" data-mueve data-n="${esc(n)}" ${qp && !n.includes(qp) ? 'hidden' : ''}>
        <span class="asa" aria-hidden="true"></span>${retrato(p.nombre, 'mini')}
        <button type="button" class="elige" aria-pressed="${p.id === selProf}" onclick="elegirProf(${p.id})"><b>${esc(nc(p.nombre))}</b><span class="clave ${en.length ? '' : 'falta'}">${en.length ? en.map(esc).join(' · ') : 'Sin academia'}</span></button>
        ${dir && p.id === selProf ? `<span class="acciones-p"><label class="boton-foto">${p.foto ? 'Cambiar foto' : 'Subir foto'}<input type="file" accept="image/jpeg,image/png,image/webp" hidden onchange="setFoto(${p.id},this)"></label>${p.foto ? `<button type="button" class="suave mini" onclick="quitarFoto(${p.id})">Quitar foto</button>` : ''}<button type="button" class="suave mini" onclick="bajaProfesor(${p.id})">Dar de baja</button></span>` : ''}
        ${puedeEtqProf(p.id) && (p.id === selProf || etqDeProf(p.id).length) ? `<div class="etq-p">${chipsProf(p.id, p.id === selProf)}</div>` : ''}</li>`; }).join('')}</ul>`
      : `<p class="gris chico">Aún no hay profesores dados de alta.</p>${dir && semilla().length ? `<button type="button" class="suave" onclick="sembrar()">Traer los ${semilla().length} nombres ya capturados</button>` : ''}`}
    <p class="chico pista-p ${elegido ? '' : 'gris'}">${elegido ? `Elegiste a <b>${esc(nc(elegido.nombre))}</b>. Pulsa «Poner aquí» en una academia.` : (profes().length ? 'Arrastra una tarjeta a una academia, o elígela y pulsa «Poner aquí».' : '')}</p>`;

  const listaMat = () => {
    const ms = mats(planMatriz), sin = ms.filter(m => academiaDe(m) == null).length;
    return `<p class="chico gris resumen-m">${ms.length} materias${!VER_LDVN ? '' : planMatriz === LDG ? ' del plan 2021' : ' del plan LDVN 2027'}${sin ? ` · <b class="falta">${sin} sin academia</b>` : ''}</p>
    <input class="busca-p" type="search" placeholder="Buscar materia" aria-label="Buscar materia" value="${esc(buscaMat)}" oninput="filtraBanco('mat',this.value)">
    <ul class="lista-p">${[...ms].sort((x, y) => (academiaDe(x) == null ? 0 : 1) - (academiaDe(y) == null ? 0 : 1) || porNombre(x, y)).map(m => {
      const ac = academiaDe(m), n = norm(m.nombre + ' ' + m.clave);
      return `<li class="tarjeta-p tarjeta-m ${m.clave === selMat ? 'elegida' : ''}" data-mat="${esc(m.clave)}" data-de="${ac ?? ''}" data-mueve data-n="${esc(n)}" ${qm && !n.includes(qm) ? 'hidden' : ''}>
        <span class="asa" aria-hidden="true"></span>
        <button type="button" class="elige" aria-pressed="${m.clave === selMat}" onclick="elegirMat('${esc(m.clave)}')"><b>${esc(m.nombre)}</b><span class="clave ${ac == null ? 'falta' : ''}">${esc(cv(m.clave))}${m.semestre ? ' · sem. ' + m.semestre : ''} · ${ac == null ? 'Sin academia' : esc(A[ac]?.nombre || ac)}</span></button></li>`; }).join('')}</ul>
    <p class="chico pista-p ${matEl ? '' : 'gris'}">${matEl ? `Elegiste <b>${esc(matEl.nombre)}</b>. Pulsa «Poner aquí» en una academia.` : 'Arrastra una materia a una academia; suéltala aquí para dejarla sin academia.'}</p>`;
  };

  const plantel = !edita ? '' : `<section class="plantel" data-zona="" aria-label="Bancos">
    ${dir ? `<div class="segmento banco-tabs"><button class="${banco === 'profesores' ? 'on' : ''}" onclick="banco='profesores';pintar()">Profesores<b>${profes().length}</b></button><button class="${banco === 'materias' ? 'on' : ''}" onclick="banco='materias';pintar()">Materias<b>${mats(planMatriz).length}</b></button></div>`
      : `<h2>Profesores <span class="cuenta-p">${profes().length}</span></h2>`}
    ${banco === 'materias' ? listaMat() : listaProf()}
  </section>`;

  const falta = !TABLERO && (dir || YO.rol === 'lider') ? '<p class="nota-p">El tablero todavía no está activado en la base. Mientras tanto, las academias se ven como antes.</p>' : '';
  const alta = !dir || !TABLERO ? '' : (nuevaAcad
    ? `<form class="alta nueva-acad" onsubmit="altaAcademia(event)"><input type="text" name="nombre" required placeholder="Nombre de la academia" aria-label="Nombre de la academia" autocomplete="off"><button>Crear</button><button type="button" class="suave" onclick="nuevaAcad=false;pintar()">Cancelar</button></form>`
    : `<button type="button" class="suave" onclick="nuevaAcad=true;pintar();document.querySelector('.nueva-acad input')?.focus()">Nueva academia</button>`);

  return `${cabAcad(alta + (VER_LDVN ? `<div class="segmento">${op(LDG, 'Plan 2021')}${op(LDVN, 'LDVN 2027')}</div>` : ''))}${falta}
  <div class="tablero ${edita ? '' : 'solo'}">${plantel}
  <div class="matriz">${D.academias.map(a => {
    const ms = mats(planMatriz).filter(m => academiaDe(m) === a.id), ls = lideresDe(a), eq = miembros(a.id), puede = puedeAcademia(a.id), admin = dir && TABLERO;
    const dentro = elegido && eq.some(p => p.id === elegido.id);
    return `<article class="celda ${puede ? 'mia' : ''}" data-zona="${a.id}" ${puede ? 'data-puede' : ''}>
      ${ls.length ? `<div class="fotos">${ls.map(l => retrato(l)).join('')}</div>` : ''}
      <h2><a class="pa" href="#academia-${a.id}">${esc(a.nombre)}</a></h2>
      <span class="at-r">${ls.length > 1 ? 'Líderes' : 'Líder'}</span>
      <div class="lideres" ${admin ? `data-lider="${a.id}"` : ''}>
        ${ls.length ? ls.map((l, i) => `<span class="lider-n">${esc(nc(l))}${admin ? `<button type="button" class="x" aria-label="Quitar a ${esc(l)} como líder de ${esc(a.nombre)}" onclick="quitarLider(${a.id},${i})">×</button>` : ''}</span>`).join('') : `<span class="gris chico">Sin líder</span>`}
        ${admin ? `<span class="hueco-l">${ls.length ? 'Suelta aquí otro líder' : 'Suelta aquí al líder'}</span>` : ''}
        ${admin && profes().length ? `<select class="mas-lider" aria-label="${ls.length ? 'Agregar otro líder a' : 'Elegir líder de'} ${esc(a.nombre)}" onchange="if(this.value)ponerLider(${a.id},+this.value)"><option value="">${ls.length ? '+ Otro líder' : '+ Elegir líder'}</option>${[...profes()].sort(porNombre).filter(p => !ls.some(l => mismoNombre(l, p.nombre) || norm(l) === norm(p.nombre))).map(p => `<option value="${p.id}">${esc(p.nombre)}</option>`).join('')}</select>` : ''}
      </div>
      ${admin && elegido ? `<button type="button" class="suave mini pon-l" onclick="ponerLider(${a.id},${elegido.id})">Hacer líder</button>` : ''}
      ${eq.length || puede ? `<span class="at-r rot-c">Equipo <b>${eq.length}</b></span>` : ''}
      ${eq.length ? `<ul class="equipo">${eq.map(p => `<li class="chip-p" data-prof="${p.id}" data-de="${a.id}" ${puede ? 'data-mueve' : ''} title="${esc(p.correo)}">${puede ? '<span class="asa" aria-hidden="true"></span>' : ''}${retrato(p.nombre, 'mini')}<span>${esc(nc(p.nombre))}</span>${puede ? `<button type="button" class="x" aria-label="Quitar a ${esc(p.nombre)} de ${esc(a.nombre)}" onclick="quitarProfesor(${p.id},${a.id})">×</button>` : ''}</li>`).join('')}</ul>`
        : ''}
      ${puede && !eq.length ? '<p class="hueco">Suelta aquí a un profesor</p>' : ''}
      ${puede && elegido && !dentro ? `<button type="button" class="pon" onclick="ponerProfesor(${elegido.id},${a.id})">Poner aquí</button>` : ''}
      ${ms.length || admin ? `<span class="at-r rot-c">Materias <b>${ms.length}</b></span>` : ''}
      ${ms.length ? `<ul class="simple chico materias-a">${ms.map(m => `<li ${admin ? `class="mat-a" data-mat="${esc(m.clave)}" data-de="${a.id}" data-mueve` : ''}>${admin ? '<span class="asa" aria-hidden="true"></span>' : ''}${enlaceMat(m.clave)}</li>`).join('')}</ul>` : (admin ? '<p class="hueco">Suelta aquí una materia</p>' : '')}
      ${admin && matEl && academiaDe(matEl) !== a.id ? `<button type="button" class="pon" onclick="ponerMateria('${esc(matEl.clave)}',${a.id})">Poner aquí</button>` : ''}
      ${admin ? `<p class="admin-a"><button type="button" class="suave mini" onclick="renombrarAcademia(${a.id})">Renombrar</button><button type="button" class="suave mini" onclick="bajaAcademia(${a.id})">Eliminar</button></p>` : ''}</article>`;
  }).join('')}</div></div>`;
}
function elegirProf(id) { if (arrastro) return; selMat = null; selProf = selProf === id ? null : id; pintar(); }
function elegirMat(c) { if (arrastro) return; selProf = null; selMat = selMat === c ? null : c; pintar(); }
function filtraBanco(cual, v) {
  if (cual === 'mat') buscaMat = v; else buscaProf = v;
  const q = norm(v);
  for (const li of document.querySelectorAll('.lista-p .tarjeta-p')) li.hidden = !!q && !li.dataset.n.includes(q);
}

/* ----- academias: alta, nombre, baja y líderes (solo Dirección) ----- */
async function altaAcademia(ev) {
  ev.preventDefault();
  const nombre = ev.target.nombre.value.trim().replace(/\s+/g, ' ');
  if (!nombre || !esDireccion()) return;
  if (D.academias.some(a => norm(a.nombre) === norm(nombre))) return aviso('Ya hay una academia con ese nombre');
  const fila = { id: Math.max(-1, ...D.academias.map(a => a.id)) + 1, nombre, lider: '', apoyo: [], lectura: '' };
  if (await guardar(sb && sb.from('academias').insert(fila)) === false) return;
  D.academias.push(fila); indexar(); nuevaAcad = false; pintar();
}
async function renombrarAcademia(id) {
  const a = A[id], nombre = (prompt('Nombre de la academia', a.nombre) || '').trim().replace(/\s+/g, ' ');
  if (!nombre || nombre === a.nombre || !esDireccion()) return;
  if (await guardar(sb && sb.from('academias').update({ nombre }).eq('id', id)) === false) return;
  a.nombre = nombre; pintar();
}
async function bajaAcademia(id) {
  const a = A[id], ms = matsVis().filter(m => m.academia === id).length, ps = miembros(id).length;
  if (!esDireccion() || !confirm(`¿Eliminar la academia «${a.nombre}»?` + (ms || ps ? ` Sus ${ms} materias quedan sin academia y sus ${ps} profesores salen de ella.` : ''))) return;
  if (await guardar(sb && sb.from('academias').delete().eq('id', id)) === false) return;
  D.academias = D.academias.filter(x => x.id !== id);
  for (const m of D.materias) if (m.academia === id) { m.academia = null; if (!sb) S.academia[m.clave] = ''; }
  S.miembros = S.miembros.filter(x => x.academia_id !== id);
  indexar(); if (!sb) guardar(); pintar();
}
async function setLideres(id, lista) {
  const a = A[id], lider = lista.join(' y ');
  a.lider = lider; pintar();
  await guardar(sb && sb.from('academias').update({ lider }).eq('id', id));
}
function ponerLider(aid, pid) {
  const p = profes().find(x => x.id === pid), a = A[aid];
  if (!p || !a || !esDireccion()) return;
  if (lideresDe(a).some(l => mismoNombre(l, p.nombre) || norm(l) === norm(p.nombre))) return aviso('Ya es líder de esa academia');
  selProf = null; setLideres(aid, [...lideresDe(a), p.nombre]);
}
function quitarLider(aid, i) { if (esDireccion()) setLideres(aid, lideresDe(A[aid]).filter((_, k) => k !== i)); }

/* ----- materias: a qué academia pertenece (solo Dirección) ----- */
function ponerMateria(c, aid) {
  if (!esDireccion() || !M[c]) return aviso('Solo el administrador mueve materias');
  selMat = null; setAcademia(c, aid == null ? '' : String(aid));
}

/* ----- profesores ----- */
async function altaProfesor(ev) {
  ev.preventDefault();
  const f = ev.target, nombre = f.nombre.value.trim().replace(/\s+/g, ' '), correo = f.correo.value.trim().toLowerCase();
  if (!nombre) return;
  if (!esDireccion()) return aviso('Solo el administrador da de alta profesores');
  if (profes().some(p => (correo && p.correo === correo) || norm(p.nombre) === norm(nombre))) return aviso('Ese profesor ya está dado de alta');
  let p;
  if (sb) {
    const { data, error } = await sb.from('profesores').insert({ nombre, correo: correo || null }).select().single();
    if (error) return aviso('No se guardó: ' + error.message);
    p = { id: data.id, nombre: data.nombre, correo: data.correo || '', foto: '' }; S.profesores.push(p); guardado();
  } else { p = { id: Date.now(), nombre, correo }; S.profesores.push(p); guardar(); }
  buscaProf = '';
  selProf = p.id; selMat = null; pintar();
  document.querySelector('.alta-p input')?.focus();
}
/* foto del profesor: se recorta en cuadro y se achica en el navegador antes de subirla (solo Dirección) */
async function achicar(file) {
  const bmp = await createImageBitmap(file), lado = Math.min(bmp.width, bmp.height), t = Math.min(640, lado);
  const cv = document.createElement('canvas'); cv.width = cv.height = t;
  cv.getContext('2d').drawImage(bmp, (bmp.width - lado) / 2, (bmp.height - lado) * 0.2, lado, lado, 0, 0, t, t);   // un poco hacia arriba: ahí suele estar la cara
  return new Promise((ok, no) => cv.toBlob(b => (b ? ok(b) : no(new Error('sin imagen'))), 'image/jpeg', 0.86));
}
/* cada quien puede cambiar su propia foto; la de los demás, solo Dirección */
const fotoMia = pid => !YO_REAL && miProfesor()?.id === pid;
async function setFoto(pid, input) {
  const file = input.files[0], p = profes().find(x => x.id === pid); input.value = '';
  if (!file || !p || !(esDireccion() || fotoMia(pid))) return;
  let blob;
  try { blob = await achicar(file); } catch (e) { return aviso('No se pudo leer esa imagen. Usa un JPG o PNG.'); }
  if (!sb) {
    p.foto = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
    guardar(); return pintar();
  }
  const ruta = pid + '-' + Date.now() + '.jpg', vieja = p.foto;
  const up = await sb.storage.from('fotos').upload(ruta, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (up.error) return aviso('No se subió la foto: ' + up.error.message);
  if (await guardar(sb.from('profesores').update({ foto: ruta }).eq('id', pid)) === false) return;
  p.foto = ruta; pintar();
  if (vieja) sb.storage.from('fotos').remove([vieja]);
}
async function quitarFoto(pid) {
  const p = profes().find(x => x.id === pid);
  if (!p || !p.foto || !(esDireccion() || fotoMia(pid))) return;
  const vieja = p.foto;
  if (await guardar(sb && sb.from('profesores').update({ foto: null }).eq('id', pid)) === false) return;
  p.foto = ''; if (!sb) guardar(); pintar();
  if (sb) sb.storage.from('fotos').remove([vieja]);
}
/* de: academia de la que viene la tarjeta (mover); null si viene del banco (se agrega) */
async function ponerProfesor(pid, aid, de = null) {
  if (!puedeAcademia(aid)) return aviso('Solo puedes poner profesores en tu academia');
  const ya = S.miembros.some(x => x.academia_id === aid && x.profesor_id === pid);
  const mueve = de != null && de !== aid && puedeAcademia(de);
  if (!ya) S.miembros.push({ academia_id: aid, profesor_id: pid });
  if (mueve) S.miembros = S.miembros.filter(x => !(x.academia_id === de && x.profesor_id === pid));
  selProf = null; pintar();
  if (!sb) return guardar();
  if (!ya && await guardar(sb.from('academia_profesores').insert({ academia_id: aid, profesor_id: pid })) === false) return;
  if (mueve) await guardar(sb.from('academia_profesores').delete().eq('academia_id', de).eq('profesor_id', pid));
}
async function quitarProfesor(pid, aid) {
  const pq = profes().find(x => x.id === pid);
  if (pq && A[aid] && !confirm(`¿Quitar a ${pq.nombre} de ${A[aid].nombre}? Sigue en el banco de profesores y en sus otras academias.`)) return;
  if (!puedeAcademia(aid)) return aviso('Solo puedes quitar profesores de tu academia');
  S.miembros = S.miembros.filter(x => !(x.academia_id === aid && x.profesor_id === pid));
  pintar();
  await guardar(sb && sb.from('academia_profesores').delete().eq('academia_id', aid).eq('profesor_id', pid));
}
async function bajaProfesor(pid) {
  const p = profes().find(x => x.id === pid);
  if (!p || !esDireccion() || !confirm(`¿Dar de baja a ${p.nombre}? Sale de todas sus academias.`)) return;
  S.profesores = S.profesores.filter(x => x.id !== pid);
  S.miembros = S.miembros.filter(x => x.profesor_id !== pid);
  for (const x of pefs()) for (const [c] of LUGARES) if (x[c] === pid) x[c] = null;
  selProf = null; pintar();
  await guardar(sb && sb.from('profesores').delete().eq('id', pid));
  if (sb && p.foto) sb.storage.from('fotos').remove([p.foto]);
}
/* Punto de partida: los líderes ya capturados */
function semilla() {
  const r = [];
  const add = (nombre, correo, aid) => {
    nombre = (nombre || correo || '').trim(); if (!nombre) return;
    let p = r.find(x => (correo && x.correo === correo) || mismoNombre(x.nombre, nombre) || norm(x.nombre) === norm(nombre));
    if (!p) r.push(p = { nombre, correo: correo || '', academias: [] });
    p.correo = p.correo || correo || '';
    if (aid != null && !p.academias.includes(aid)) p.academias.push(aid);
  };
  for (const a of D.academias) lideresDe(a).forEach(x => add(x, '', null));
  return r;
}
async function sembrar() {
  const lista = semilla();
  if (!lista.length || !esDireccion()) return;
  if (sb) {
    const { data, error } = await sb.from('profesores').insert(lista.map(p => ({ nombre: p.nombre, correo: p.correo || null }))).select();
    if (error) return aviso('No se guardó: ' + error.message);
    const filas = lista.flatMap(p => { const d = data.find(x => x.nombre === p.nombre); return d ? p.academias.map(a => ({ academia_id: a, profesor_id: d.id })) : []; });
    if (filas.length) await guardar(sb.from('academia_profesores').insert(filas));
    await cargarRemoto();
  } else {
    lista.forEach((p, i) => { const id = Date.now() + i; S.profesores.push({ id, nombre: p.nombre, correo: p.correo }); p.academias.forEach(a => S.miembros.push({ academia_id: a, profesor_id: id })); });
    guardar();
  }
  pintar();
}

/* arrastre con puntero: ratón sobre toda la tarjeta, dedo sobre el asa (para no estorbar el desplazamiento) */
let arr = null, arrastro = false;
/* dónde puede caer lo que se arrastra: un profesor, en el renglón de líderes (Dirección) o en una academia; una materia, en una academia */
function destino(el, a) {
  if (!el) return null;
  if (a.tipo === 'sem') { const s = el.closest('[data-sem]'); return s && esDireccion() && s.dataset.sem !== (a.de == null ? '' : String(a.de)) ? s : null; }
  if (a.tipo === 'prof' && esDireccion()) { const l = el.closest('[data-lider], [data-slot]'); if (l) return l; }
  const z = el.closest('[data-zona]');
  if (!z) return null;
  const id = z.dataset.zona;
  if (a.tipo === 'mat') return esDireccion() && (id === '' ? a.de != null : +id !== a.de) ? z : null;
  return (id === '' ? a.de != null && puedeAcademia(a.de) : puedeAcademia(+id) && +id !== a.de) ? z : null;
}
document.addEventListener('pointerdown', e => {
  const c = e.target.closest && e.target.closest('[data-mueve]');
  const btn = e.target.closest('button:not(.elige), input');
  if (!c || e.button !== 0 || (btn && btn !== c)) return;
  if (e.pointerType === 'touch' && c.hasAttribute('data-matsem')) return;   // en pantalla táctil el toque abre la ficha
  if (e.pointerType === 'touch' && !e.target.closest('.asa')) return;
  const r = c.getBoundingClientRect(), mat = c.hasAttribute('data-mat'), sem = c.hasAttribute('data-matsem');
  arr = { el: c, tipo: sem ? 'sem' : mat ? 'mat' : 'prof', ref: sem ? c.dataset.matsem : mat ? c.dataset.mat : +c.dataset.prof, de: c.dataset.de === '' ? null : +c.dataset.de, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, id: e.pointerId, on: false, zona: null };
});
document.addEventListener('pointermove', e => {
  if (!arr || e.pointerId !== arr.id) return;
  if (!arr.on) {
    if (Math.hypot(e.clientX - arr.x, e.clientY - arr.y) < 6) return;
    arr.on = true;
    arr.sombra = arr.el.cloneNode(true);
    arr.sombra.classList.add('fantasma'); arr.sombra.style.width = Math.min(arr.w, 320) + 'px';
    document.body.appendChild(arr.sombra);
    document.body.classList.add('arrastrando'); arr.el.classList.add('origen');
    for (const z of document.querySelectorAll('[data-zona], [data-lider], [data-slot], [data-sem]')) z.classList.toggle('vale', destino(z, arr) === z);
  }
  arr.sombra.style.transform = `translate(${e.clientX - Math.min(arr.dx, 300)}px,${e.clientY - arr.dy}px)`;
  const vale = destino(document.elementFromPoint(e.clientX, e.clientY), arr);
  if (vale !== arr.zona) { arr.zona?.classList.remove('sobre'); vale?.classList.add('sobre'); arr.zona = vale; }
  if (e.clientY < 70) scrollBy(0, -14); else if (e.clientY > innerHeight - 70) scrollBy(0, 14);
});
function soltarArrastre(e) {
  if (!arr || e.pointerId !== arr.id) return;
  const a = arr; arr = null;
  if (!a.on) return;
  a.sombra.remove(); a.el.classList.remove('origen');
  document.body.classList.remove('arrastrando');
  for (const z of document.querySelectorAll('[data-zona], [data-lider], [data-slot], [data-sem]')) z.classList.remove('vale', 'sobre');
  arrastro = true; setTimeout(() => (arrastro = false), 0);   // el clic que sigue al soltar no elige la tarjeta ni abre la ficha
  if (e.type !== 'pointerup' || !a.zona) return;
  const z = a.zona;
  if (z.hasAttribute('data-sem')) return setSemestre(a.ref, z.dataset.sem === '' ? null : +z.dataset.sem);
  if (z.hasAttribute('data-slot')) return asignarPef(+z.dataset.pef, z.dataset.slot, a.ref);
  if (z.hasAttribute('data-lider')) return ponerLider(+z.dataset.lider, a.ref);
  const id = z.dataset.zona === '' ? null : +z.dataset.zona;
  if (a.tipo === 'mat') return ponerMateria(a.ref, id);
  if (id == null) quitarProfesor(a.ref, a.de); else ponerProfesor(a.ref, id, a.de);
}
document.addEventListener('pointerup', soltarArrastre);
document.addEventListener('pointercancel', soltarArrastre);
/* tras arrastrar una materia, su liga no debe abrir la ficha */
document.addEventListener('click', e => { if (arrastro && e.target.closest('[data-mueve]')) { e.preventDefault(); e.stopPropagation(); } }, true);

/* ---------- PEF: proyectos de Pre-PEF con su asesor y dos sinodales ----------
   Dirección, líderes y profesores registran proyectos; solo Dirección asigna. Las personas salen del banco de profesores. */
const LUGARES = [['asesor_id', 'Asesor'], ['sinodal1_id', 'Sinodal 1'], ['sinodal2_id', 'Sinodal 2']];
const ETAPAS = { prepef: 'Pre-PEF', pef: 'PEF' };
/* Palabras clave: las mismas categorías del Showcase (mismos identificadores), más «research». Así un proyecto pasa al Showcase con su categoría. */
const CLAVES = { branding: 'Branding', editorial: 'Editorial', packaging: 'Packaging', motion: 'Motion', uiux: 'UI·UX', identidad: 'Identidad', research: 'Research' };
const clavesDe = p => (p.claves || []).filter(k => k in CLAVES);
let pefPeriodo = null, pefNuevo = false, pefEdita = null, buscaPef = '', pefClave = '', pefFalta = '';
const pefs = () => S.pef || [];
const puedePefAlta = () => PEF_OK && ['direccion', 'lider', 'profesor'].includes(YO.rol);
const puedePefEditar = p => PEF_OK && (esDireccion() || (!!YO.correo && p.creado_por === YO.correo && YO.rol !== 'escolares'));
const profDe = id => profes().find(x => x.id === id) || null;

function vPef() {
  const abierto = pefEval != null && pefs().find(x => x.id === pefEval);
  if (abierto && veEval(abierto)) return vEval(abierto);
  const dir = esDireccion() && PEF_OK, actual = periodoActual().nombre;
  const periodos = [...new Set([actual, ...pefs().map(p => p.periodo)])];
  if (!pefPeriodo || !periodos.includes(pefPeriodo)) pefPeriodo = periodos.includes(actual) && pefs().some(p => p.periodo === actual) ? actual : (pefs().length ? pefs()[pefs().length - 1].periodo : actual);
  const delPeriodo = pefs().filter(p => p.periodo === pefPeriodo);
  if (pefClave && !delPeriodo.some(p => clavesDe(p).includes(pefClave))) pefClave = '';
  const ps = delPeriodo, FALTA = { asesor: p => !p.asesor_id, sinodal: p => !(p.sinodal1_id && p.sinodal2_id) };
  if (pefFalta && !ps.some(FALTA[pefFalta])) pefFalta = '';
  const vistos = ps.filter(p => (!pefClave || clavesDe(p).includes(pefClave)) && (!pefFalta || FALTA[pefFalta](p)));
  const carga = id => ({ a: ps.filter(p => p.asesor_id === id).length, s: ps.filter(p => p.sinodal1_id === id || p.sinodal2_id === id).length });
  const dato = (r, n, nota = '') => `<div><dt>${r}</dt><dd>${n}${nota ? `<span>${nota}</span>` : ''}</dd></div>`;
  const conAsesor = ps.filter(p => p.asesor_id).length, conSin = ps.filter(p => p.sinodal1_id && p.sinodal2_id).length;
  const enUso = new Set(ps.flatMap(p => [p.asesor_id, p.sinodal1_id, p.sinodal2_id]).filter(Boolean));
  const campos = (p = {}) => `<label class="campo"><span>Título del proyecto</span><input type="text" name="titulo" required value="${esc(p.titulo || '')}" autocomplete="off"></label>
      <label class="campo"><span>Alumnos (uno por renglón)</span><textarea name="alumnos" rows="3">${esc((p.alumnos || []).join('\n'))}</textarea></label>
      <label class="campo"><span>De qué trata</span><textarea name="resumen" rows="3">${esc(p.resumen || '')}</textarea></label>
      <fieldset class="campo claves-f"><legend>Palabras clave</legend><div class="claves">${Object.entries(CLAVES).map(([k, t]) => `<label class="clave-op"><input type="checkbox" name="claves" value="${k}" ${clavesDe(p).includes(k) ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>
      <label class="campo"><span>Liga al documento (opcional)</span><input type="url" name="liga" placeholder="https://" value="${esc(p.liga || '')}" autocomplete="off"></label>
      <div class="pef-par"><label class="campo"><span>Etapa</span><select name="etapa">${Object.entries(ETAPAS).map(([k, t]) => `<option value="${k}" ${(p.etapa || 'prepef') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="campo"><span>Periodo</span><input type="text" name="periodo" required value="${esc(p.periodo || pefPeriodo)}" autocomplete="off"></label></div>`;
  const lugar = (p, [campo, rot]) => { const x = profDe(p[campo]), libres = [...profes()].sort(porNombre).filter(q => !LUGARES.some(([c]) => p[c] === q.id));
    return `<div class="lugar ${x ? 'lleno' : ''}" ${dir ? `data-slot="${campo}" data-pef="${p.id}"` : ''}>
      <span class="at-r">${rot}</span>
      ${x ? `<span class="lugar-p">${retrato(x.nombre, 'mini')}<b title="${esc(x.nombre)}">${esc(nc(x.nombre))}</b>${dir ? `<button type="button" class="x" aria-label="Quitar a ${esc(x.nombre)} como ${rot.toLowerCase()} de ${esc(p.titulo)}" onclick="asignarPef(${p.id},'${campo}',null)">×</button>` : ''}</span>`
        : dir && profes().length ? `<select class="mas-lider" aria-label="Asignar ${rot.toLowerCase()} a ${esc(p.titulo)}" onchange="if(this.value)asignarPef(${p.id},'${campo}',+this.value)"><option value="">Asignar ${rot.toLowerCase()}…</option>${libres.map(q => `<option value="${q.id}">${esc(q.nombre)}</option>`).join('')}</select>`
        : '<span class="at-0 falta">Sin asignar</span>'}
    </div>`; };
  const tarjeta = p => (pefEdita === p.id && puedePefEditar(p)
    ? `<article class="pef"><form class="pef-form" onsubmit="guardarPef(event,${p.id})">${campos(p)}<p class="pef-bot"><button>Guardar</button><button type="button" class="suave" onclick="pefEdita=null;pintar()">Cancelar</button><button type="button" class="suave" onclick="bajaPef(${p.id})">Eliminar proyecto</button></p></form></article>`
    : `<article class="pef">
      <div class="pef-t"><p class="at-r">${ETAPAS[p.etapa] || p.etapa}${clavesDe(p).length ? ' · ' + clavesDe(p).map(k => CLAVES[k]).join(' · ') : ''}</p><h2>${esc(p.titulo)}</h2>
        ${p.alumnos.length ? `<p class="pef-al">${p.alumnos.map(esc).join(' · ')}</p>` : '<p class="pef-al gris">Sin alumnos capturados</p>'}
        ${p.resumen ? `<p class="pef-res">${esc(p.resumen)}</p>` : ''}
        ${veEval(p) ? selloPost(p.id) : ''}${premiosDePef(p.id).map(x => `<p class="sello"><a href="#premios">${esc([x.distincion, x.premio, x.anio].filter(Boolean).join(' · '))}</a></p>`).join('')}
        <p class="chico pef-ac">${/^https?:\/\//i.test(p.liga) ? `<a class="pef-b" href="${esc(p.liga)}" target="_blank" rel="noopener">Ver documento</a>` : ''}${veEval(p) ? `<a class="pef-b pri" href="javascript:void 0" onclick="pefEval=${p.id};scrollTo(0,0);pintar()">Evaluación<span>${avanceEval(p).replace(' · ', '')}</span>${ico('flecha')}</a>` : ''}${puedePefEditar(p) ? `<a class="pef-b" href="javascript:void 0" onclick="pefEdita=${p.id};pefNuevo=false;pintar()">Editar</a>` : ''}</p></div>
      <div class="lugares">${LUGARES.map(l => lugar(p, l)).join('')}</div>
    </article>`);
  const q = norm(buscaPef);
  const banco = !dir ? '' : `<section class="plantel" aria-label="Profesores">
    <h2>Profesores <span class="cuenta-p">${profes().length}</span></h2>
    ${profes().length > 6 ? `<input class="busca-p" type="search" placeholder="Buscar profesor" aria-label="Buscar profesor" value="${esc(buscaPef)}" oninput="buscaPef=this.value;filtraBanco('prof',this.value)">` : ''}
    ${profes().length ? `<ul class="lista-p">${[...profes()].sort(porNombre).map(x => { const c = carga(x.id), n = norm(x.nombre + ' ' + x.correo);
      return `<li class="tarjeta-p" data-prof="${x.id}" data-de="" data-mueve data-n="${esc(n)}" ${q && !n.includes(q) ? 'hidden' : ''}><span class="asa" aria-hidden="true"></span>${retrato(x.nombre, 'mini')}
        <span class="elige"><b>${esc(nc(x.nombre))}</b><span class="clave ${c.a + c.s ? '' : 'gris'}">${c.a + c.s ? `${c.a} ${c.a === 1 ? 'asesoría' : 'asesorías'} · ${c.s} como sinodal` : 'Sin proyectos'}</span></span></li>`; }).join('')}</ul>
      <p class="chico gris pista-p">Arrastra a un profesor al lugar de asesor o sinodal, o elígelo en el lugar vacío del proyecto.</p>`
      : '<p class="gris chico">El banco de profesores está vacío. Dalos de alta en Academias → Tablero.</p>'}
  </section>`;
  const conCalif = veCalif(pefPeriodo), pestanas = !conCalif ? '' : `<div class="segmento" role="group" aria-label="Qué ver"><button class="${pefTab === 'proyectos' ? 'on' : ''}" onclick="pefTab='proyectos';pintar()">Proyectos</button><button class="${pefTab === 'calif' ? 'on' : ''}" onclick="pefTab='calif';pintar()">Calificaciones</button></div>`;
  const selPeriodo = periodos.length > 1 ? `<select aria-label="Periodo" onchange="pefPeriodo=this.value;pintar()">${periodos.map(x => `<option ${x === pefPeriodo ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>` : `<span class="at-0">${esc(pefPeriodo)}</span>`;
  if (conCalif && pefTab === 'calif') return `<div class="encabezado"><h1>Evaluación PEF</h1><div class="acciones-acad">${pestanas}${selPeriodo}</div></div>${vCalif(pefPeriodo)}`;
  return `<div class="encabezado"><h1>Evaluación PEF</h1><div class="acciones-acad">${pestanas}
      ${puedePefAlta() && !pefNuevo ? `<button type="button" class="suave" onclick="pefNuevo=true;pefEdita=null;pintar();document.querySelector('.pef-form input')?.focus()">Nuevo proyecto</button>` : ''}
      ${selPeriodo}
    </div></div>
  ${!PEF_OK ? '<p class="nota-p">El apartado de PEF todavía no está activado en la base.</p>' : ''}
  ${pefNuevo && puedePefAlta() ? `<form class="pef-form nuevo" onsubmit="guardarPef(event,null)"><h2>Nuevo proyecto</h2>${campos()}<p class="pef-bot"><button>Registrar proyecto</button><button type="button" class="suave" onclick="pefNuevo=false;pintar()">Cancelar</button></p></form>` : ''}
  <div class="tablero ${dir ? '' : 'solo'}">${banco}
    <div class="pefs-c">${ps.length ? `<div class="pn-fil pef-fil" role="group" aria-label="Filtrar proyectos"><button class="cola-tab" aria-pressed="${!pefClave && !pefFalta}" onclick="pefClave='';pefFalta='';pintar()">Todos<span>${ps.length}</span></button>${Object.entries(CLAVES).filter(([k]) => ps.some(p => clavesDe(p).includes(k))).map(([k, t]) => `<button class="cola-tab" aria-pressed="${pefClave === k}" onclick="pefClave=pefClave==='${k}'?'':'${k}';pintar()">${t}<span>${ps.filter(p => clavesDe(p).includes(k)).length}</span></button>`).join('')}${[['asesor', 'Sin asesor'], ['sinodal', 'Sin sus dos sinodales']].filter(([k]) => ps.some(FALTA[k])).map(([k, t]) => `<button class="cola-tab falta" aria-pressed="${pefFalta === k}" onclick="pefFalta=pefFalta==='${k}'?'':'${k}';pintar()">${t}<span>${ps.filter(FALTA[k]).length}</span></button>`).join('')}</div>` : ''}
    <div class="pefs">${vistos.length ? vistos.map(tarjeta).join('') : `<p class="jt-vacio">${ps.length ? 'Ningún proyecto con ese filtro.' : ''}${ps.length ? '' : `No hay proyectos registrados en ${esc(pefPeriodo)}.`}${puedePefAlta() ? ' Empieza con «Nuevo proyecto».' : ''}</p>`}</div></div>
  </div>`;
}
async function guardarPef(ev, id) {
  ev.preventDefault();
  const f = ev.target, liga = f.liga.value.trim();
  if (liga && !/^https?:\/\//i.test(liga)) return aviso('La liga debe empezar con https://');
  const fila = { titulo: f.titulo.value.trim().replace(/\s+/g, ' '), alumnos: lineas(f.alumnos.value), resumen: f.resumen.value.trim(), liga, etapa: f.etapa.value, periodo: f.periodo.value.trim().replace(/\s+/g, ' '), claves: [...f.querySelectorAll('input[name=claves]:checked')].map(x => x.value) };
  if (!fila.titulo || !fila.periodo) return;
  if (id == null) {
    if (!puedePefAlta()) return;
    const nueva = await crear('pef_proyectos', fila);
    if (!nueva) return;
    S.pef.push({ asesor_id: null, sinodal1_id: null, sinodal2_id: null, creado_por: YO.correo || '', ...nueva }); if (!sb) guardar();
    pefNuevo = false;
  } else {
    const p = pefs().find(x => x.id === id);
    if (!p || !puedePefEditar(p)) return;
    if (await guardar(sb && sb.from('pef_proyectos').update(fila).eq('id', id)) === false) return;
    Object.assign(p, fila); if (!sb) guardar();
    pefEdita = null;
  }
  pefPeriodo = fila.periodo; pintar();
}
/* pone (o quita, con pid null) a una persona en un lugar; si ya estaba en otro lugar del mismo proyecto, la mueve */
async function asignarPef(id, campo, pid) {
  const p = pefs().find(x => x.id === id);
  if (!p || !esDireccion() || !LUGARES.some(([c]) => c === campo)) return aviso('Solo el administrador asigna asesor y sinodales');
  if (pid != null && p[campo] === pid) return;
  const cambio = { [campo]: pid };
  if (pid != null) for (const [c] of LUGARES) if (c !== campo && p[c] === pid) cambio[c] = null;
  Object.assign(p, cambio); pintar();
  if (!sb) return guardar();
  await guardar(sb.from('pef_proyectos').update(cambio).eq('id', id));
}
async function bajaPef(id) {
  const p = pefs().find(x => x.id === id);
  if (!p || !puedePefEditar(p) || !confirm(`¿Eliminar el proyecto «${p.titulo}»?`)) return;
  if (await guardar(sb && sb.from('pef_proyectos').delete().eq('id', id)) === false) return;
  S.pef = S.pef.filter(x => x.id !== id); pefEdita = null;
  for (const k of ['evNotas', 'evPuntos', 'evBitacora', 'evPost']) S[k] = S[k].filter(x => x.pef_id !== id);   // en la base se van solos con el proyecto
  if (!sb) guardar(); pintar();
}

/* ---------- PEF: evaluación ----------
   Cada proyecto en etapa PEF tiene su hoja: el asesor (50 %) y los dos sinodales (25 % cada uno) califican a cada alumno
   en los tres parciales, y la plataforma hace las sumas. El proyecto vale 80 puntos (P1 16 · P2 24 · Final 40);
   CENEVAL + asesorías y Ticket to Fly valen 10 cada uno y los captura la persona encargada del periodo.
   A la hoja entran el asesor, los sinodales y el administrador; ahí mismo dejan comentarios, recomendaciones y acuerdos firmados.
   La hoja se lee como una cuenta: cada alumno tiene sus cinco partes, cada parte dice cuántos puntos aporta, y la columna suma 100.
   Cada parte lleva su color en la barra, en su renglón y en la tabla del periodo; el amarillo marca lo que le toca llenar a quien mira. */
const PARCIALES = [['p1', 'Parcial 1', .2, 'Alineación'], ['p2', 'Parcial 2', .3, 'Validación'], ['final', 'Final', .5, 'Disertación']];
const PARTES = [['p1', 'Parcial 1', 16], ['p2', 'Parcial 2', 24], ['final', 'Final', 40], ['ceneval', 'CENEVAL', 10], ['ticket', 'Ticket to Fly', 10]];
const PESOS = { asesor: .5, sinodal1: .25, sinodal2: .25 };
const LUGAR_DE = { asesor_id: 'asesor', sinodal1_id: 'sinodal1', sinodal2_id: 'sinodal2' };
const COMPS = { ceneval: 'CENEVAL + asesorías', ticket: 'Ticket to Fly' };
const TIPOS_BIT = { comentario: 'Comentario', recomendacion: 'Recomendación' };
const MOMENTOS = { general: 'General', p1: 'Parcial 1', p2: 'Parcial 2', final: 'Final' };
let pefEval = null, pefTab = 'proyectos';
const miCorreo = () => (YO.correo || '').toLowerCase();
const miLugar = p => { const yo = miProfesor(), l = yo && LUGARES.find(([c]) => p[c] === yo.id); return l ? LUGAR_DE[l[0]] : null; };
const veEval = p => EVAL_OK && p.etapa === 'pef' && (esDireccion() || !!miLugar(p));
const encargo = (periodo, comp) => S.evEncargos.find(e => e.periodo === periodo && e.componente === comp) || null;
const soyEncargo = (periodo, comp) => EVAL_OK && (esDireccion() || (!!YO.correo && encargo(periodo, comp)?.correo === miCorreo()));
const enCalif = p => p.etapa === 'pef' && (veEval(p) || Object.keys(COMPS).some(c => soyEncargo(p.periodo, c)));
const veCalif = periodo => EVAL_OK && pefs().some(p => p.periodo === periodo && enCalif(p));
const notaDe = (pid, al, par, lug) => S.evNotas.find(n => n.pef_id === pid && n.alumno === al && n.parcial === par && n.lugar === lug)?.nota ?? null;
const puntosDe = (pid, al, comp) => S.evPuntos.find(n => n.pef_id === pid && n.alumno === al && n.componente === comp)?.puntos ?? null;
const n1 = v => (v == null ? '—' : (Math.round(v * 10) / 10).toLocaleString('es-MX', { maximumFractionDigits: 1 }));
/* la calificación de un alumno. Un parcial solo cuenta cuando ya lo calificaron los tres evaluadores.
   pts: los puntos que aporta cada una de las cinco partes; acum: lo que lleva; total: solo cuando están las cinco. */
function califDe(p, al) {
  const r = { faltan: 0, pts: {} };
  for (const [k, , w] of PARCIALES) {
    const vs = Object.keys(PESOS).map(l => notaDe(p.id, al, k, l));
    r.faltan += vs.filter(v => v == null).length;
    r[k] = vs.some(v => v == null) ? null : Object.keys(PESOS).reduce((s, l, i) => s + vs[i] * PESOS[l], 0);
    r.pts[k] = r[k] == null ? null : r[k] * w * .8;
  }
  for (const c in COMPS) r[c] = r.pts[c] = puntosDe(p.id, al, c);
  const hay = PARTES.filter(([k]) => r.pts[k] != null);
  r.listas = hay.length; r.acum = hay.reduce((s, [k]) => s + r.pts[k], 0); r.total = r.listas === PARTES.length ? r.acum : null;
  return r;
}
const avanceEval = p => { const t = p.alumnos.length * 9, f = p.alumnos.reduce((s, al) => s + califDe(p, al).faltan, 0); return !t ? '' : f ? ` · ${t - f} de ${t} notas` : ' · completa'; };
const punto = k => `<i class="ev-dot c-${k}" aria-hidden="true"></i>`;
const pend = t => `<span class="ev-pend">${t}</span>`;
/* la barra de 100: cada parte ocupa lo que vale y se llena con lo que el alumno obtuvo */
const barra100 = (r, mini = '') => `<div class="ev-barra ${mini}" role="img" aria-label="${PARTES.map(([k, n, max]) => `${n}: ${r.pts[k] == null ? 'falta' : n1(r.pts[k]) + ' de ' + max}`).join('; ')}">${PARTES.map(([k, , max]) => `<span class="ev-seg c-${k}" style="flex:${max}"><i style="width:${r.pts[k] == null ? 0 : 100 * r.pts[k] / max}%"></i></span>`).join('')}</div>`;
/* todo lo que se calcula de un alumno, por clave: se pinta al abrir y se vuelve a pintar en su lugar tras cada captura */
function derivados(p, al) {
  const r = califDe(p, al), d = {};
  for (const [k] of PARCIALES) d['r-' + k] = r[k] == null ? pend('falta') : n1(r[k]);
  for (const [k, , max] of PARTES) { d['a-' + k] = r.pts[k] == null ? `<span class="gris">— de ${max}</span>` : `<b>${n1(r.pts[k])}</b> <span class="gris">de ${max}</span>`; d['s-' + k] = r[k] == null ? '<span class="gris">—</span>' : n1(r[k]); }
  d.barra = barra100(r) + `<div class="ev-barra-pie" aria-hidden="true">${PARTES.map(([k, n, max]) => `<span style="flex:${max}"><b>${n}</b>${r.pts[k] == null ? 'falta' : n1(r.pts[k]) + ' de ' + max}</span>`).join('')}</div>`;
  d.mini = barra100(r, 'mini');
  d.total = `<span class="at-r">${r.total == null ? 'Lleva' : 'Calificación final'}</span><b class="${r.total == null ? '' : 'listo'}">${r.listas ? n1(r.acum) : '—'}</b><span class="clave">de 100${r.total == null ? ` · ${r.listas ? 'faltan ' + (PARTES.length - r.listas) : 'sin capturar'}${r.listas ? ' de 5 partes' : ''}` : ''}</span>`;
  d.suma = r.total == null ? `<span class="gris">${r.listas ? n1(r.acum) + ' · faltan ' + (PARTES.length - r.listas) + ' partes' : '—'}</span>` : `<b>${n1(r.total)}</b> <span class="gris">de 100</span>`;
  d.fin = r.total == null ? `<span class="gris">${r.listas ? 'lleva ' + n1(r.acum) : '—'}</span>` : `<b>${n1(r.total)}</b>`;
  return d;
}
function refrescaEval(p) {
  p.alumnos.forEach((al, i) => { const d = derivados(p, al), pre = `${p.id}|${i}|`;
    for (const c of document.querySelectorAll(`[data-ev^="${pre}"]`)) c.innerHTML = d[c.dataset.ev.slice(pre.length)]; });
  for (const c of document.querySelectorAll(`[data-est="${p.id}"]`)) c.outerHTML = estadoEval(p);
}
/* lo primero que se lee al abrir la hoja: qué le falta a quien mira */
function estadoEval(p) {
  const yo = miLugar(p), rot = yo && LUGARES.find(([c]) => LUGAR_DE[c] === yo)[1].toLowerCase(), caja = (cls, t) => `<p class="ev-estado ${cls}" data-est="${p.id}" role="status">${t}</p>`;
  if (!p.alumnos.length) return caja('', '');
  if (yo) { const f = p.alumnos.reduce((s, al) => s + PARCIALES.filter(([k]) => notaDe(p.id, al, k, yo) == null).length, 0);
    return f ? caja('toca', `<b>Te toca:</b> ${f} ${f === 1 ? 'nota' : 'notas'} por capturar como ${rot}. Tus casillas están en amarillo.`) : caja('', `Tus notas como ${rot} están completas.`); }
  const f = p.alumnos.reduce((s, al) => s + califDe(p, al).faltan, 0), fp = p.alumnos.reduce((s, al) => s + Object.keys(COMPS).filter(c => puntosDe(p.id, al, c) == null).length, 0);
  return !f && !fp ? caja('', 'Evaluación completa.') : caja('toca', `<b>Falta:</b> ${[f ? `${f} de ${p.alumnos.length * 9} notas de parciales` : '', fp ? `${fp} de ${p.alumnos.length * 2} capturas de CENEVAL y Ticket to Fly` : ''].filter(Boolean).join(' · ')}.`);
}
/* los puntos de CENEVAL o Ticket to Fly: dos botones para quien los captura; un letrero para los demás */
function ctrlPuntos(p, al, i, k) {
  const v = puntosDe(p.id, al, k);
  if (soyEncargo(p.periodo, k)) return `<span class="segmento ev-sn" role="group" aria-label="${COMPS[k]} de ${esc(al)}">${[[10, 'Logró · 10', 'si'], [0, 'No logró · 0', 'no']].map(([n, t, c]) => `<button type="button" data-v="${n}" class="${c} ${v === n ? 'on' : ''}" aria-pressed="${v === n}" onclick="setPuntos(${p.id},${i},'${k}',${n},this)">${t}</button>`).join('')}</span>`;
  return v == null ? pend('sin capturar') : v === 10 ? '<span class="ev-chip si">Logró · 10</span>' : v === 0 ? '<span class="ev-chip no">No logró · 0</span>' : n1(v);
}
function vEval(p) {
  const dir = esDireccion(), yo = miLugar(p), puede = l => dir || yo === l;
  const equipo = LUGARES.map(([c]) => profDe(p[c])).filter(Boolean);
  const cabeza = `<tr><th>Parte</th>${LUGARES.map(([c, rot]) => { const x = profDe(p[c]), l = LUGAR_DE[c];
    return `<th class="num"><span class="ev-quien-n ${yo === l ? 'tu' : ''}">${x ? esc(x.nombre.split(' ')[0]) : 'Sin asignar'}${yo === l ? ' · tú' : ''}</span>${rot} · ${PESOS[l] * 100} %</th>`; }).join('')}<th class="num">Resultado</th><th class="num">Aporta</th></tr>`;
  const quien = LUGARES.map(([c, rot]) => { const x = profDe(p[c]); return `${rot}${yo === LUGAR_DE[c] ? ' · tú' : x ? ' · ' + x.nombre.split(' ')[0] : ''}`; });
  const alumno = (al, i) => { const d = derivados(p, al), ev = k => `data-ev="${p.id}|${i}|${k}"`;
    return `<article class="ev-al"><header class="ev-al-cab"><h2>${esc(al)}</h2><div class="ev-total" ${ev('total')}>${d.total}</div></header>
    <div class="ev-b" ${ev('barra')}>${d.barra}</div>
    <table class="compacta ev-t ev-cuenta"><thead>${cabeza}</thead><tbody>
    ${PARCIALES.map(([k, nombre, , que]) => `<tr><td>${punto(k)}<b>${nombre}</b><span class="clave">${que}</span></td>${Object.keys(PESOS).map((l, j) => { const v = notaDe(p.id, al, k, l);
      return `<td class="num" data-l="${esc(quien[j])}">${puede(l) ? `<input class="ev-in ${v == null ? 'toca' : ''}" type="number" min="0" max="100" step="0.1" inputmode="decimal" placeholder="0–100" value="${v ?? ''}" aria-label="${LUGARES[j][1]}: ${nombre} de ${esc(al)}" onchange="setNota(${p.id},${i},'${k}','${l}',this)">` : v == null ? pend('pendiente') : n1(v)}</td>`; }).join('')}<td class="num ev-c-r" data-l="Resultado" ${ev('r-' + k)}>${d['r-' + k]}</td><td class="num ev-c-a" data-l="Aporta" ${ev('a-' + k)}>${d['a-' + k]}</td></tr>`).join('')}
    ${Object.entries(COMPS).map(([k, t]) => { const e = encargo(p.periodo, k), x = e && profes().find(q => q.correo && q.correo.toLowerCase() === e.correo);
      return `<tr><td>${punto(k)}<b>${t}</b><span class="clave">${e ? 'Captura ' + esc(x ? x.nombre : e.correo) : 'Sin encargada'}</span></td><td class="num" colspan="4">${ctrlPuntos(p, al, i, k)}</td><td class="num ev-c-a" data-l="Aporta" ${ev('a-' + k)}>${d['a-' + k]}</td></tr>`; }).join('')}
    </tbody><tfoot><tr><td colspan="5">Suma</td><td class="num" ${ev('suma')}>${d.suma}</td></tr></tfoot></table></article>`; };
  const bit = S.evBitacora.filter(b => b.pef_id === p.id), notas = bit.filter(b => b.tipo !== 'acuerdo'), acs = bit.filter(b => b.tipo === 'acuerdo');
  const pie = b => `<span class="clave">${esc([b.nombre || b.autor, b.tipo === 'acuerdo' ? '' : TIPOS_BIT[b.tipo], MOMENTOS[b.parcial], fecha(b.creado)].filter(Boolean).join(' · '))}</span>`;
  const borra = b => (dir || (b.autor === miCorreo() && !b.firmas.length) ? `<button type="button" class="suave mini" onclick="bajaBitacora(${b.id})">Eliminar</button>` : '');
  const opciones = o => Object.entries(o).map(([k, t]) => `<option value="${k}">${t}</option>`).join('');
  const forma = acuerdo => `<form class="ev-form" onsubmit="altaBitacora(event,${p.id},${acuerdo})">
    <textarea name="texto" rows="3" required aria-label="${acuerdo ? 'Nuevo acuerdo' : 'Nuevo comentario o recomendación'}" placeholder="${acuerdo ? 'Qué se acordó con el equipo' : 'Comentario o recomendación para el equipo'}"></textarea>
    <p class="pef-bot">${acuerdo ? '' : `<select name="tipo" aria-label="Tipo">${opciones(TIPOS_BIT)}</select>`}<select name="parcial" aria-label="Momento">${opciones(MOMENTOS)}</select><button>${acuerdo ? 'Registrar acuerdo' : 'Agregar'}</button></p></form>`;
  const acuerdo = b => { const firme = b.firmas.some(f => (f.correo || '').toLowerCase() === miCorreo()), faltan = equipo.filter(x => !b.firmas.some(f => x.correo && (f.correo || '').toLowerCase() === x.correo.toLowerCase()));
    return `<li><p class="ev-txt">${esc(b.texto)}</p>${pie(b)}
      <p class="ev-firmas">${b.firmas.length ? 'Firmaron: ' + b.firmas.map(f => `${esc(f.nombre || f.correo || 'Sin nombre')} (${fecha(f.firmado_en)})`).join(' · ') : '<span class="gris">Nadie ha firmado</span>'}${faltan.length ? ` <span class="falta">Falta: ${faltan.map(x => esc(x.nombre)).join(', ')}</span>` : ''}</p>
      <p class="pef-bot">${firme ? '' : `<button type="button" class="mini" onclick="firmarAcuerdo(${b.id})">Firmar</button>`}${borra(b)}</p></li>`; };
  return `<p class="volver no-imprime"><a href="javascript:void 0" onclick="pefEval=null;pefPostula=false;pintar()">← PEF · ${esc(p.periodo)}</a></p>
  <div class="encabezado"><div><p class="at-r">Evaluación · PEF · ${esc(p.periodo)}</p><h1>${esc(p.titulo)}</h1></div>${POST_OK && !postDe(p.id) && puedePostular(p) && !pefPostula ? `<div class="acciones-acad no-imprime"><button type="button" class="suave" onclick="abrirPost()">Postular a PEF Sobresaliente</button></div>` : selloPost(p.id) ? `<a class="ev-post-liga" href="javascript:void 0" onclick="document.getElementById('ev-post')?.scrollIntoView()">${selloPost(p.id)}</a>` : ''}</div>
  ${!p.alumnos.length ? '<p class="nota-p">Este proyecto no tiene alumnos capturados. Agrégalos desde «Editar» en la lista de proyectos para poder calificar.</p>' : `
  ${estadoEval(p)}
  <p class="chico gris ev-nota">Cada alumno suma 100: tres parciales del proyecto (16, 24 y 40 puntos) más CENEVAL + asesorías y Ticket to Fly (10 cada uno). Un parcial cuenta cuando ya lo calificaron el asesor y los dos sinodales.</p>
  ${p.alumnos.map(alumno).join('')}`}
  ${seccionPost(p)}
  <section class="ev-sec"><h2>Comentarios y recomendaciones <span class="gris">${notas.length || ''}</span></h2>
    ${notas.length ? `<ul class="lista ev-lista">${notas.map(b => `<li><p class="ev-txt">${esc(b.texto)}</p>${pie(b)}${borra(b) ? `<p class="pef-bot">${borra(b)}</p>` : ''}</li>`).join('')}</ul>` : '<p class="gris chico">Todavía no hay comentarios.</p>'}
    ${forma(false)}</section>
  <section class="ev-sec"><h2>Acuerdos <span class="gris">${acs.length || ''}</span></h2>
    ${acs.length ? `<ul class="lista ev-lista">${acs.map(acuerdo).join('')}</ul>` : '<p class="gris chico">Todavía no hay acuerdos.</p>'}
    ${forma(true)}</section>`;
}
/* Calificaciones del periodo: todos los alumnos con su barra y sus sumas. El administrador ve todo y nombra a las encargadas;
   cada encargada ve solo lo que captura; asesor y sinodales ven los proyectos que evalúan. */
function vCalif(periodo) {
  const dir = esDireccion(), ps = pefs().filter(p => p.periodo === periodo && enCalif(p)), sinAl = ps.filter(p => !p.alumnos.length).length;
  const conNotas = ps.some(veEval), comps = Object.keys(COMPS).filter(k => conNotas || soyEncargo(periodo, k));
  const correos = [...new Set([...USUARIOS.filter(u => u.rol !== 'pendiente').map(u => u.correo), ...profes().map(x => x.correo)].filter(Boolean).map(c => c.toLowerCase()))].sort();
  const enc = Object.entries(COMPS).map(([k, t]) => { const e = encargo(periodo, k), x = e && profes().find(q => q.correo && q.correo.toLowerCase() === e.correo);
    return `<label class="campo"><span>${punto(k)}${t}</span>${dir ? `<input type="email" list="ev-correos" placeholder="Correo de quien lo captura" value="${esc(e?.correo || '')}" autocomplete="off" onchange="setEncargo('${k}',this)">` : `<b>${e ? esc(x ? x.nombre : e.correo) : '<span class="gris">Sin encargada</span>'}</b>`}</label>`; }).join('');
  const fila = (p, al, i) => { const ve = veEval(p), d = derivados(p, al), c = (k, cls = '') => `<td class="num ${cls}" ${ve ? `data-ev="${p.id}|${i}|${k}"` : ''}>${ve ? d[k] : ''}</td>`;
    return `<tr><td><b>${esc(al)}</b><span class="ev-proy">${ve ? `<a href="javascript:void 0" onclick="pefEval=${p.id};scrollTo(0,0);pintar()">${esc(p.titulo)}</a>` : esc(p.titulo)}</span></td>${conNotas ? c('mini', 'ev-mini') + PARCIALES.map(([k]) => c('s-' + k)).join('') : ''}${comps.map(k => `<td class="num">${soyEncargo(periodo, k) || ve ? ctrlPuntos(p, al, i, k) : ''}</td>`).join('')}${conNotas ? c('fin') : ''}</tr>`; };
  const faltanMias = comps.filter(k => soyEncargo(periodo, k) && !dir).map(k => [k, ps.reduce((s, p) => s + p.alumnos.filter(al => puntosDe(p.id, al, k) == null).length, 0)]).filter(x => x[1]);
  return `<section class="ev-enc" aria-label="Quién captura los puntos">${enc}${dir ? `<datalist id="ev-correos">${correos.map(c => `<option value="${esc(c)}">`).join('')}</datalist>` : ''}</section>
  ${faltanMias.length ? `<p class="ev-estado toca"><b>Te toca:</b> ${faltanMias.map(([k, n]) => `${n} ${n === 1 ? 'alumno' : 'alumnos'} sin capturar en ${COMPS[k]}`).join(' · ')}.</p>` : ''}
  ${ps.some(p => p.alumnos.length) ? `<table class="compacta ev-t ev-periodo"><thead><tr><th>Alumno y proyecto</th>${conNotas ? `<th>Avance sobre 100</th>${PARCIALES.map(([k, n]) => `<th class="num">${punto(k)}${n}</th>`).join('')}` : ''}${comps.map(k => `<th class="num">${punto(k)}${COMPS[k]}</th>`).join('')}${conNotas ? '<th class="num">Calificación</th>' : ''}</tr></thead><tbody>${ps.map(p => p.alumnos.map((al, i) => fila(p, al, i)).join('')).join('')}</tbody></table>
  ${conNotas ? '<p class="chico gris ev-nota">Los parciales van sobre 100; la barra y la calificación final, en puntos sobre 100 (parciales 16, 24 y 40; CENEVAL y Ticket to Fly 10 cada uno).</p>' : ''}` : `<p class="gris">No hay alumnos por calificar en ${esc(periodo)}.</p>`}
  ${sinAl ? `<p class="chico falta ev-nota">${sinAl} ${sinAl === 1 ? 'proyecto no tiene' : 'proyectos no tienen'} alumnos capturados.</p>` : ''}`;
}
/* ---------- PEF Sobresaliente: postulación ----------
   La hace el asesor del proyecto (o el administrador en su nombre), con sus motivos y los criterios en que el proyecto destaca.
   La ven el asesor, los sinodales y el administrador; la resolución es del administrador. Una por proyecto. */
const CRITERIOS_PS = { concepto: 'Calidad conceptual', rigor: 'Rigor en investigación y desarrollo', pertinencia: 'Pertinencia del tema', desarrollo: 'Desarrollo visual y comunicativo', resolucion: 'Resolución profesional', coherencia: 'Coherencia entre problema y solución', impacto: 'Impacto en usuario o comunidad', equipo: 'Desempeño del equipo' };
const ESTADOS_PS = { postulado: 'Postulado a PEF Sobresaliente', otorgado: 'PEF Sobresaliente', no_otorgado: 'Postulación no otorgada' };
let pefPostula = false;
const postDe = pid => S.evPost.find(x => x.pef_id === pid) || null;
const puedePostular = p => POST_OK && veEval(p) && (esDireccion() || miLugar(p) === 'asesor');
const puedeEditarPost = (p, x) => puedePostular(p) && (esDireccion() || x.estado === 'postulado');
const selloPost = pid => { const x = POST_OK && postDe(pid); return x && x.estado !== 'no_otorgado' ? `<p class="sello ${x.estado === 'otorgado' ? '' : 'sello-p'}">${ESTADOS_PS[x.estado]}</p>` : ''; };
function seccionPost(p) {
  if (!POST_OK) return '';
  const x = postDe(p.id), dir = esDireccion(), cr = x ? (x.criterios || []).filter(k => k in CRITERIOS_PS) : [];
  const forma = `<form class="ev-form ev-post-f" onsubmit="guardarPost(event,${p.id})">
      <fieldset class="campo claves-f"><legend>En qué destaca</legend><div class="claves">${Object.entries(CRITERIOS_PS).map(([k, t]) => `<label class="clave-op"><input type="checkbox" name="criterios" value="${k}" ${cr.includes(k) ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>
      <label class="ev-post-m"><span class="at-r">Motivos de la postulación</span><textarea name="motivos" rows="6" required placeholder="Por qué este proyecto merece la distinción: proceso del equipo, evolución de la propuesta, evidencia de validación o impacto.">${esc(x?.motivos || '')}</textarea></label>
      <p class="pef-bot"><button>${x ? 'Guardar cambios' : 'Enviar postulación'}</button><button type="button" class="suave" onclick="pefPostula=false;pintar()">Cancelar</button></p></form>`;
  const cuerpo = pefPostula && (x ? puedeEditarPost(p, x) : puedePostular(p)) ? forma
    : !x ? (puedePostular(p) ? `<p class="chico gris ev-nota">La distinción reconoce proyectos que destacan por su calidad conceptual, rigor de proceso y resolución profesional. La postulación llega a la Dirección del programa con tus motivos.</p><p class="pef-bot"><button type="button" onclick="abrirPost()">Postular a PEF Sobresaliente</button></p>` : '<p class="gris chico">Sin postulación. La hace el asesor del proyecto.</p>')
    : `<div class="ev-post"><p class="sello ${x.estado === 'postulado' ? 'sello-p' : x.estado === 'no_otorgado' ? 'sello-n' : ''}">${ESTADOS_PS[x.estado]}</p>
        <p class="clave">${esc(['Postuló ' + (x.nombre || x.postulado_por || 'el asesor'), fecha(x.creado)].join(' · '))}</p>
        ${cr.length ? `<ul class="ev-post-c">${cr.map(k => `<li>${CRITERIOS_PS[k]}</li>`).join('')}</ul>` : ''}
        <p class="ev-txt">${esc(x.motivos)}</p>
        <p class="pef-bot">${dir ? `<select aria-label="Resolución de la postulación" onchange="setEstadoPost(${p.id},this.value)">${Object.entries({ postulado: 'En revisión', otorgado: 'Otorgar la distinción', no_otorgado: 'No otorgar' }).map(([k, t]) => `<option value="${k}" ${x.estado === k ? 'selected' : ''}>${t}</option>`).join('')}</select>` : ''}${puedeEditarPost(p, x) ? `<button type="button" class="suave mini" onclick="abrirPost()">Editar</button><button type="button" class="suave mini" onclick="bajaPost(${p.id})">Retirar postulación</button>` : ''}</p></div>`;
  return `<section class="ev-sec" id="ev-post"><h2>PEF Sobresaliente</h2>${cuerpo}</section>`;
}
function abrirPost() { pefPostula = true; pintar(); const s = document.getElementById('ev-post'); s?.scrollIntoView({ block: 'start' }); s?.querySelector('textarea')?.focus({ preventScroll: true }); }
async function guardarPost(ev, pid) {
  ev.preventDefault();
  const f = ev.target, p = pefs().find(x => x.id === pid), x = postDe(pid), motivos = f.motivos.value.trim();
  if (!p || !motivos || !(x ? puedeEditarPost(p, x) : puedePostular(p))) return;
  const datos = { motivos, criterios: [...f.querySelectorAll('input[name=criterios]:checked')].map(i => i.value) };
  if (x) {
    if (await guardar(sb && sb.from('pef_postulaciones').update(datos).eq('pef_id', pid)) === false) return;
    Object.assign(x, datos);
  } else {
    const nueva = await crear('pef_postulaciones', { pef_id: pid, ...datos, nombre: YO.nombre || miProfesor()?.nombre || '' });
    if (!nueva) return;
    S.evPost.push({ estado: 'postulado', postulado_por: miCorreo(), creado: new Date().toISOString(), ...nueva });
  }
  if (!sb) guardar();
  pefPostula = false; pintar(); document.getElementById('ev-post')?.scrollIntoView({ block: 'start' });
}
async function bajaPost(pid) {
  const p = pefs().find(x => x.id === pid), x = postDe(pid);
  if (!p || !x || !puedeEditarPost(p, x) || !confirm('¿Retirar la postulación a PEF Sobresaliente?')) return;
  if (await guardar(sb && sb.from('pef_postulaciones').delete().eq('pef_id', pid)) === false) return;
  S.evPost = S.evPost.filter(y => y.pef_id !== pid); if (!sb) guardar(); pintar();
}
async function setEstadoPost(pid, estado) {
  const x = postDe(pid);
  if (!x || !esDireccion() || !(estado in ESTADOS_PS)) return;
  x.estado = estado; pintar();
  await guardar(sb && sb.from('pef_postulaciones').update({ estado }).eq('pef_id', pid));
}
async function setNota(pid, i, par, lug, el) {
  const p = pefs().find(x => x.id === pid), al = p?.alumnos[i], t = el.value.trim(), v = t === '' ? null : Math.round(+t * 100) / 100;
  if (!p || al == null || !(esDireccion() || miLugar(p) === lug)) return;
  if (v != null && !(v >= 0 && v <= 100)) { el.value = notaDe(pid, al, par, lug) ?? ''; return aviso('La calificación va de 0 a 100'); }
  const llave = { pef_id: pid, alumno: al, parcial: par, lugar: lug };
  S.evNotas = S.evNotas.filter(n => !(n.pef_id === pid && n.alumno === al && n.parcial === par && n.lugar === lug));
  if (v != null) S.evNotas.push({ ...llave, nota: v });
  el.classList.toggle('toca', v == null); refrescaEval(p);
  await guardar(sb && (v == null ? sb.from('pef_notas').delete().match(llave) : sb.from('pef_notas').upsert({ ...llave, nota: v, capturado_por: miCorreo(), actualizado: new Date().toISOString() })));
}
/* un clic marca; otro clic en el mismo botón lo deja sin capturar */
async function setPuntos(pid, i, comp, n, el) {
  const p = pefs().find(x => x.id === pid), al = p?.alumnos[i];
  if (!p || al == null || !soyEncargo(p.periodo, comp)) return;
  const v = puntosDe(pid, al, comp) === n ? null : n, llave = { pef_id: pid, alumno: al, componente: comp };
  S.evPuntos = S.evPuntos.filter(x => !(x.pef_id === pid && x.alumno === al && x.componente === comp));
  if (v != null) S.evPuntos.push({ ...llave, puntos: v });
  for (const b of el.parentElement.children) { const on = +b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
  refrescaEval(p);
  await guardar(sb && (v == null ? sb.from('pef_puntos').delete().match(llave) : sb.from('pef_puntos').upsert({ ...llave, puntos: v, capturado_por: miCorreo(), actualizado: new Date().toISOString() })));
}
async function setEncargo(comp, el) {
  if (!esDireccion()) return;
  const correo = el.value.trim().toLowerCase(), llave = { periodo: pefPeriodo, componente: comp };
  if (correo && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) { el.value = encargo(pefPeriodo, comp)?.correo || ''; return aviso('Escribe un correo válido'); }
  S.evEncargos = S.evEncargos.filter(e => !(e.periodo === pefPeriodo && e.componente === comp));
  if (correo) S.evEncargos.push({ ...llave, correo });
  await guardar(sb && (correo ? sb.from('pef_encargos').upsert({ ...llave, correo }) : sb.from('pef_encargos').delete().match(llave)));
  pintar();
}
async function altaBitacora(ev, pid, acuerdo) {
  ev.preventDefault();
  const f = ev.target, p = pefs().find(x => x.id === pid), texto = f.texto.value.trim();
  if (!p || !veEval(p) || !texto) return;
  const fila = { pef_id: pid, tipo: acuerdo ? 'acuerdo' : f.tipo.value, parcial: f.parcial.value, texto, nombre: YO.nombre || miProfesor()?.nombre || '' };
  const nueva = await crear('pef_bitacora', fila);
  if (!nueva) return;
  S.evBitacora.push({ autor: miCorreo(), creado: new Date().toISOString(), ...nueva, firmas: [] }); if (!sb) guardar();
  pintar();
}
async function bajaBitacora(id) {
  const b = S.evBitacora.find(x => x.id === id);
  if (!b || !confirm(b.tipo === 'acuerdo' ? '¿Eliminar este acuerdo?' : '¿Eliminar este comentario?')) return;
  if (await guardar(sb && sb.from('pef_bitacora').delete().eq('id', id)) === false) return;
  S.evBitacora = S.evBitacora.filter(x => x.id !== id); if (!sb) guardar(); pintar();
}
/* la firma queda con la sesión de quien firma y la hora; no se retira */
async function firmarAcuerdo(id) {
  const b = S.evBitacora.find(x => x.id === id);
  if (!b || b.tipo !== 'acuerdo' || !confirm('¿Firmar este acuerdo? La firma queda registrada con tu cuenta y no se puede retirar.')) return;
  const f = { bitacora_id: id, nombre: YO.nombre || miProfesor()?.nombre || '' };
  if (sb) {
    const { data, error } = await sb.from('pef_firmas').insert(f).select().single();
    if (error) return aviso('No se guardó: ' + error.message);
    b.firmas.push(data);
  } else { b.firmas.push({ ...f, correo: miCorreo(), firmado_en: new Date().toISOString() }); guardar(); }
  pintar();
}

/* ---------- buzón de sugerencias ----------
   Cualquiera escribe lo que mejoraría de la plataforma; el administrador ve la lista con quién la mandó y la marca al revisarla. */
const sugerencias = () => S.sugerencias || [];
const sugNuevas = () => sugerencias().filter(x => !x.revisada).length;
let sugVer = '';
function vSugerencias() {
  const dir = esDireccion(), mio = (YO.correo || '').toLowerCase(), todas = [...sugerencias()].sort((a, b) => b.id - a.id);
  const lista = dir ? todas.filter(x => !sugVer || (sugVer === 'pend') === !x.revisada) : todas.filter(x => (x.autor || '') === mio);
  const fila = x => `<li class="sg ${x.revisada ? 'vista' : ''}"><p class="sg-t">${esc(x.texto)}</p>
    <div class="sg-p">${dir ? `<span class="sg-q">${retrato(x.nombre || x.autor, 'mini')}<span><b>${esc(x.nombre || x.autor)}</b>${x.nombre && x.autor ? `<span class="clave">${esc(x.autor)}</span>` : ''}</span></span>` : ''}<span class="clave">${x.creado ? fecha(x.creado) : ''}</span>
    ${dir ? `<label class="sg-r"><input type="checkbox" ${x.revisada ? 'checked' : ''} onchange="revisarSug(${x.id},this.checked)"> Revisada</label><button type="button" class="suave mini" onclick="borrarSug(${x.id})">Borrar</button>` : x.revisada ? '<span class="sg-ok">Revisada</span>' : ''}</div></li>`;
  return `<div class="encabezado"><h1>Sugerencias</h1></div>
  ${!SUG_OK ? '<p class="nota-p">El buzón todavía no está activado en la base.</p>' : `
  <form class="pef-form nuevo sg-form" onsubmit="enviarSug(event)"><label for="sg-texto"><b>¿Qué mejorarías de la plataforma?</b></label>
    <textarea id="sg-texto" name="texto" rows="4" maxlength="2000" required></textarea>
    <p class="pef-bot"><button>Enviar</button></p></form>
  <h2 class="sg-h">${dir ? 'Recibidas' : 'Las que has enviado'}</h2>
  ${dir && todas.length ? `<div class="pn-fil" role="group" aria-label="Filtrar sugerencias">${[['', 'Todas', todas.length], ['pend', 'Por revisar', sugNuevas()], ['rev', 'Revisadas', todas.length - sugNuevas()]].map(([k, t, n]) => `<button class="cola-tab" aria-pressed="${sugVer === k}" onclick="sugVer='${k}';pintar()">${t}<span>${n}</span></button>`).join('')}</div>` : ''}
  ${lista.length ? `<ul class="sg-ul">${lista.map(fila).join('')}</ul>` : `<p class="jt-vacio">${dir ? (todas.length ? 'Ninguna con ese filtro.' : 'Aún no llega ninguna sugerencia.') : 'Aún no has enviado ninguna.'}</p>`}`}`;
}
async function enviarSug(ev) {
  ev.preventDefault();
  const texto = ev.target.texto.value.trim();
  if (!texto) return;
  if (YO_REAL) return aviso('Vista previa: nada se guarda');
  const nueva = await crear('sugerencias', { texto, nombre: YO.nombre || '', ...(sb ? {} : { autor: (YO.correo || '').toLowerCase(), creado: new Date().toISOString(), revisada: false }) });
  if (!nueva) return;
  S.sugerencias.unshift(nueva); if (!sb) guardar();
  pintar(); aviso('Sugerencia enviada. Gracias.', true);
}
async function revisarSug(id, v) {
  const x = sugerencias().find(s => s.id === id); if (!x || !esDireccion()) return;
  x.revisada = v;
  await guardar(sb && sb.from('sugerencias').update({ revisada: v }).eq('id', id));
  pintar();
}
async function borrarSug(id) {
  if (!esDireccion() || !confirm('¿Borrar esta sugerencia? No se puede deshacer.')) return;
  if (await guardar(sb && sb.from('sugerencias').delete().eq('id', id)) === false) return;
  S.sugerencias = S.sugerencias.filter(x => x.id !== id); if (!sb) guardar();
  pintar();
}

/* ---------- proyectos asignados ----------
   Encargos del programa que el administrador reparte entre profesores, para llevar el control: quién, para cuándo y cómo va.
   Solo el administrador los crea, asigna y cambia; los demás los consultan. */
const ESTADOS = { por_iniciar: 'Por iniciar', en_curso: 'En curso', terminado: 'Terminado' };
let proyNuevo = false, proyEdita = null, proyProf = '', proyEstado = '', proyCat = '';
/* La categoría es texto libre: el administrador escribe la que necesite y las ya usadas se le sugieren. */
const CATS_SUG = ['Investigación', 'Acreditación', 'Vinculación', 'Difusión', 'Eventos y exposiciones', 'Plan de estudios'];
const proyCats = () => [...new Set(proyectos().map(p => (p.categoria || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
const proyectos = () => S.proyectos || [];
const hoyISO = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const dia = f => (f ? new Date(f + 'T12:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/\./g, '') : '');
const vencido = p => !!p.entrega && p.estado !== 'terminado' && p.entrega < hoyISO();
/* proyectos: Dirección asigna y edita todos; el líder da de alta los suyos y edita solo los que él creó */
const puedeProyAlta = () => PROY_OK && ['direccion', 'lider'].includes(YO.rol);
const puedeProyEditar = p => PROY_OK && (esDireccion() || (YO.rol === 'lider' && !!YO.correo && (p.creado_por || '').toLowerCase() === YO.correo.toLowerCase()));
function vProyectos() {
  const dir = esDireccion() && PROY_OK, alta = puedeProyAlta(), todos = [...proyectos()].sort((a, b) => (a.estado === 'terminado') - (b.estado === 'terminado') || (a.entrega || '9999').localeCompare(b.entrega || '9999') || b.id - a.id);
  const conProf = profes().filter(x => todos.some(p => p.profesores.includes(x.id))).sort(porNombre);
  if (proyProf && !conProf.some(x => x.id === +proyProf)) proyProf = '';
  const cats = proyCats();
  if (proyCat && !cats.includes(proyCat)) proyCat = '';
  const deProf = todos.filter(p => (!proyProf || p.profesores.includes(+proyProf)) && (!proyCat || (p.categoria || '').trim() === proyCat));
  const FIL = [['', 'Todos', () => true], ['en_curso', 'En curso', p => p.estado === 'en_curso'], ['por_iniciar', 'Por iniciar', p => p.estado === 'por_iniciar'], ['vencido', 'Vencidos', vencido], ['terminado', 'Terminados', p => p.estado === 'terminado']];
  if (!FIL.some(f => f[0] === proyEstado)) proyEstado = '';
  const ps = deProf.filter(FIL.find(f => f[0] === proyEstado)[2]);
  const falta = p => { if (!p.entrega) return ''; const d = Math.round((new Date(p.entrega + 'T12:00') - new Date(hoyISO() + 'T12:00')) / 864e5); return p.estado === 'terminado' ? '' : d === 0 ? 'Se entrega hoy' : d === 1 ? 'Se entrega mañana' : d > 0 ? `Faltan ${d} días` : d === -1 ? 'Venció ayer' : `Venció hace ${-d} días`; };
  const dato = (r, n, nota = '') => `<div><dt>${r}</dt><dd>${n}${nota ? `<span>${nota}</span>` : ''}</dd></div>`;
  const nombres = p => p.profesores.map(id => profes().find(x => x.id === id)).filter(Boolean);
  const campos = (p = {}) => `<label class="campo"><span>Proyecto</span><input type="text" name="titulo" required maxlength="160" value="${esc(p.titulo || '')}" placeholder="Qué hay que hacer" autocomplete="off"></label>
    <label class="campo"><span>Descripción</span><textarea name="descripcion" rows="3" placeholder="Alcance, entregable, con quién se coordina">${esc(p.descripcion || '')}</textarea></label>
    <label class="campo"><span>Categoría</span><input type="text" name="categoria" maxlength="40" list="py-cats" value="${esc(p.categoria || '')}" placeholder="Investigación, acreditación… o escribe una nueva" autocomplete="off"></label>
    <datalist id="py-cats">${[...new Set([...cats, ...CATS_SUG])].map(c => `<option value="${esc(c)}">`).join('')}</datalist>
    <div class="pef-par"><label class="campo"><span>Entrega</span><input type="date" name="entrega" value="${esc(p.entrega || '')}"></label>
    <label class="campo"><span>Estado</span><select name="estado">${Object.entries(ESTADOS).map(([k, t]) => `<option value="${k}" ${k === (p.estado || 'por_iniciar') ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
    ${profes().length ? `<fieldset class="campo prem-profs"><legend>Profesores asignados</legend>${[...profes()].sort(porNombre).map(x => `<label><input type="checkbox" name="prof" value="${x.id}" ${(p.profesores || (!dir && YO.profId ? [YO.profId] : [])).includes(x.id) ? 'checked' : ''}> ${esc(x.nombre)}</label>`).join('')}</fieldset>` : '<p class="gris chico">Da de alta profesores en Academias para poder asignarles proyectos.</p>'}`;
  const fila = p => { const ed = puedeProyEditar(p); return (proyEdita === p.id && ed
    ? `<li class="edita"><form class="pef-form" onsubmit="guardarProyecto(event,${p.id})">${campos(p)}<p class="pef-bot"><button>Guardar</button><button type="button" class="suave" onclick="proyEdita=null;pintar()">Cancelar</button><button type="button" class="suave" onclick="bajaProyecto(${p.id})">Eliminar proyecto</button></p></form></li>`
    : `<li><article class="py-c ${p.estado === 'terminado' ? 'hecho' : ''} ${vencido(p) ? 'tarde' : ''}">
      <div class="py-c0">${ed ? `<select class="est est-${p.estado}" aria-label="Estado de ${esc(p.titulo)}" onchange="setEstadoProyecto(${p.id},this.value)">${Object.entries(ESTADOS).map(([k, t]) => `<option value="${k}" ${k === p.estado ? 'selected' : ''}>${t}</option>`).join('')}</select>` : `<span class="est est-${p.estado}">${ESTADOS[p.estado]}</span>`}
        ${ed ? `<a class="py-ed" href="javascript:void 0" onclick="proyEdita=${p.id};proyNuevo=false;pintar()">Editar</a>` : ''}</div>
      ${p.categoria ? `<p class="py-cat">${esc(p.categoria)}</p>` : ''}<h2>${esc(p.titulo)}</h2>${p.descripcion ? `<p class="py-d">${esc(p.descripcion)}</p>` : ''}
      <div class="py-p">${nombres(p).length ? personas(nombres(p)) : '<span class="falta">Sin asignar</span>'}</div>
      <div class="py-pie"><span><small>Entrega</small><b>${p.entrega ? dia(p.entrega) : 'Sin fecha'}</b></span>${falta(p) ? `<i class="${vencido(p) ? 'tarde' : ''}">${falta(p)}</i>` : ''}</div></article></li>`); };
  return `<div class="encabezado"><h1>Proyectos</h1><div class="acciones-acad">
      ${alta && !proyNuevo ? `<button type="button" class="suave" onclick="proyNuevo=true;proyEdita=null;pintar();document.querySelector('.pef-form input')?.focus()">Nuevo proyecto</button>` : ''}
      ${conProf.length ? `<select aria-label="Profesor" onchange="proyProf=this.value;pintar()"><option value="">Todos los profesores</option>${conProf.map(x => `<option value="${x.id}" ${String(x.id) === String(proyProf) ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select>` : ''}
      ${cats.length ? `<select aria-label="Categoría" onchange="proyCat=this.value;pintar()"><option value="">Todas las categorías</option>${cats.map(c => `<option value="${esc(c)}" ${c === proyCat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>` : ''}
    </div></div>
  ${!PROY_OK ? '<p class="nota-p">El apartado de proyectos todavía no está activado en la base.</p>' : ''}
  ${proyNuevo && alta ? `<form class="pef-form nuevo" onsubmit="guardarProyecto(event,null)"><h2>Nuevo proyecto</h2>${campos()}<p class="pef-bot"><button>${dir ? 'Asignar proyecto' : 'Registrar proyecto'}</button><button type="button" class="suave" onclick="proyNuevo=false;pintar()">Cancelar</button></p></form>` : ''}
  ${todos.length ? `<div class="pn-fil" role="group" aria-label="Filtrar por estado">${FIL.map(([k, t, f]) => [k, t, deProf.filter(f).length]).filter(x => !x[0] || x[2] || x[0] === proyEstado).map(([k, t, n]) => `<button class="cola-tab" aria-pressed="${proyEstado === k}" onclick="proyEstado='${k}';pintar()">${t}<span>${n}</span></button>`).join('')}</div>` : ''}
  ${ps.length ? `<ul class="py-ul">${ps.map(fila).join('')}</ul>`
    : `<p class="jt-vacio">${todos.length ? 'Ningún proyecto con ese filtro.' : 'Aún no hay proyectos asignados.' + (alta ? ' Empieza con «Nuevo proyecto».' : '')}</p>`}`;
}
async function guardarProyecto(ev, id) {
  ev.preventDefault();
  const previo = id == null ? null : proyectos().find(x => x.id === id);
  if (id == null ? !puedeProyAlta() : !(previo && puedeProyEditar(previo))) return aviso(id == null ? 'Solo Dirección y los líderes dan de alta proyectos' : 'Solo puedes editar los proyectos que diste de alta');
  const f = ev.target;
  const fila = { titulo: f.titulo.value.trim().replace(/\s+/g, ' '), descripcion: f.descripcion.value.trim(), categoria: f.categoria.value.trim().replace(/\s+/g, ' ') || null, entrega: f.entrega.value || null, estado: f.estado.value, profesores: [...f.querySelectorAll('input[name=prof]:checked')].map(i => +i.value) };
  if (!fila.titulo) return;
  if (id == null) {
    const n = await crear('proyectos', fila); if (!n) return;
    S.proyectos.push({ creado_por: YO.correo || '', ...fila, ...n }); proyNuevo = false;
  } else {
    const p = proyectos().find(x => x.id === id); if (!p) return;
    if (await guardar(sb && sb.from('proyectos').update(fila).eq('id', id)) === false) return;
    Object.assign(p, fila); proyEdita = null;
  }
  if (!sb) guardar();
  pintar();
}
async function setEstadoProyecto(id, v) {
  const p = proyectos().find(x => x.id === id);
  if (!p || !puedeProyEditar(p) || !(v in ESTADOS)) return;
  if (await guardar(sb && sb.from('proyectos').update({ estado: v }).eq('id', id)) === false) return;
  p.estado = v; if (!sb) guardar(); pintar();
}
async function bajaProyecto(id) {
  const p = proyectos().find(x => x.id === id);
  if (!p || !puedeProyEditar(p) || !confirm(`¿Eliminar el proyecto «${p.titulo}»?`)) return;
  if (await guardar(sb && sb.from('proyectos').delete().eq('id', id)) === false) return;
  S.proyectos = S.proyectos.filter(x => x.id !== id); proyEdita = null; if (!sb) guardar(); pintar();
}

/* ---------- agenda: open studios y viajes académicos ----------
   El mapa de los esfuerzos del programa. Un open studio dice cuándo, dónde y a qué hora, y suele ser de un Estudio,
   aunque cualquier materia puede tenerlo. Un viaje dice a dónde, de cuándo a cuándo, su brief y qué revalida.
   Los registran Admin, líderes y profesores; los edita Admin o quien los registró. Ambos pueden llevar flyer. */
const TIPOS_ACT = { open_studio: 'Open studio', viaje: 'Viaje académico' };
let actNueva = '', actEdita = null, actTipo = '', actMateria = '', actProf = '';
const actividades = () => S.actividades || [];
const puedeActAlta = () => AGENDA_OK && ['direccion', 'lider', 'profesor'].includes(YO.rol);
const puedeActEditar = a => AGENDA_OK && (esDireccion() || (!!YO.correo && a.creado_por === YO.correo && YO.rol !== 'escolares'));
const flyerUrl = a => (!a.flyer ? '' : /^data:/.test(a.flyer) ? a.flyer : CFG.url + '/storage/v1/object/public/actividades/' + a.flyer);
const rango = a => (a.fecha_fin && a.fecha_fin !== a.fecha ? `${dia(a.fecha)} – ${dia(a.fecha_fin)}` : dia(a.fecha)) + (a.hora ? ` · ${a.hora} h` : '');
const revalida = a => [a.revalida_materia && M[a.revalida_materia] ? M[a.revalida_materia].nombre : '', a.revalida_nota].filter(Boolean).join(' · ');
function camposAct(tipo, a = {}) {
  const os = tipo === 'open_studio', ms = [...matsVis()].sort((x, y) => esEstudio(y) - esEstudio(x) || porNombre(x, y)), mat = a.id ? a.materia : actMateria;
  const opciones = (v, vacio) => `<option value="">${vacio}</option><optgroup label="Estudios">${ms.filter(esEstudio).map(m => `<option value="${m.clave}" ${m.clave === v ? 'selected' : ''}>${esc(m.nombre)}</option>`).join('')}</optgroup><optgroup label="Otras materias">${ms.filter(m => !esEstudio(m)).map(m => `<option value="${m.clave}" ${m.clave === v ? 'selected' : ''}>${esc(m.nombre)}</option>`).join('')}</optgroup>`;
  return `<label class="campo"><span>${os ? 'Open studio' : 'Viaje'}</span><input type="text" name="titulo" required maxlength="160" value="${esc(a.titulo || '')}" placeholder="${os ? 'Open studio de Identidad de Marca' : 'Viaje académico a Ciudad de México'}" autocomplete="off"></label>
    <label class="campo"><span>${os ? 'Materia' : 'Materia que lo organiza'}</span><select name="materia">${opciones(mat || '', os ? 'Sin materia (de todo el programa)' : 'Ninguna en particular')}</select></label>
    ${os ? `<div class="pef-par"><label class="campo"><span>Cuándo</span><input type="date" name="fecha" required value="${esc(a.fecha || '')}"></label>
      <label class="campo"><span>A qué hora</span><input type="time" name="hora" value="${esc(a.hora || '')}"></label></div>`
      : `<div class="pef-par"><label class="campo"><span>Salida</span><input type="date" name="fecha" required value="${esc(a.fecha || '')}"></label>
      <label class="campo"><span>Regreso</span><input type="date" name="fecha_fin" value="${esc(a.fecha_fin || '')}"></label></div>`}
    <label class="campo"><span>${os ? 'Dónde' : 'Destino'}</span><input type="text" name="lugar" value="${esc(a.lugar || '')}" placeholder="${os ? 'Salón, taller o galería del CRGS' : 'Ciudad, país; qué se visita'}" autocomplete="off"></label>
    <label class="campo"><span>${os ? 'Descripción' : 'Brief'}</span><textarea name="descripcion" rows="4" placeholder="${os ? 'Qué se muestra y a quién se invita' : 'Objetivo del viaje, qué se visita, qué entregan los alumnos'}">${esc(a.descripcion || '')}</textarea></label>
    ${os ? '' : `<label class="campo"><span>Revalida materia</span><select name="revalida_materia">${opciones(a.revalida_materia || '', 'No revalida una materia')}</select></label>
      <label class="campo"><span>Qué revalida</span><input type="text" name="revalida_nota" value="${esc(a.revalida_nota || '')}" placeholder="Si no es una materia completa: créditos, un parcial, una optativa…" autocomplete="off"></label>`}
    ${profes().length ? `<fieldset class="campo prem-profs"><legend>${os ? 'Profesores a cargo' : 'Profesores responsables'}</legend>${[...profes()].sort(porNombre).map(x => `<label><input type="checkbox" name="prof" value="${x.id}" ${(a.profesores || []).includes(x.id) ? 'checked' : ''}> ${esc(x.nombre)}</label>`).join('')}</fieldset>` : ''}
    <label class="campo"><span>Flyer (opcional)</span><input type="file" name="flyer" accept="image/jpeg,image/png,image/webp"></label>`;
}
const profesDeAct = a => (a.profesores || []).map(id => profes().find(x => x.id === id)).filter(Boolean);
function tarjetaAct(a) {
  if (actEdita === a.id && puedeActEditar(a)) return `<article class="act edita"><form class="pef-form" data-t="${esc(a.tipo)}" onsubmit="guardarActividad(event,${a.id},this.dataset.t)">${camposAct(a.tipo, a)}<p class="pef-bot"><button>Guardar</button><button type="button" class="suave" onclick="actEdita=null;pintar()">Cancelar</button>${a.flyer ? `<button type="button" class="suave" onclick="quitarFlyer(${a.id})">Quitar flyer</button>` : ''}<button type="button" class="suave" onclick="bajaActividad(${a.id})">Eliminar</button></p></form></article>`;
  const d = new Date(a.fecha + 'T12:00:00'), m = a.materia && M[a.materia] ? M[a.materia] : null, rv = revalida(a);
  return `<article class="act ${a.tipo}">
    <div class="act-f" aria-hidden="true"><b>${d.getDate()}</b><span>${d.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '')}</span><span>${d.getFullYear()}</span></div>
    <div class="act-c">
      <p class="act-k"><span class="act-tipo">${TIPOS_ACT[a.tipo]}</span>${rango(a)}</p>
      <h2>${esc(a.titulo)}</h2>
      <dl class="act-d">
        ${a.lugar ? `<div><dt>${a.tipo === 'viaje' ? 'Destino' : 'Dónde'}</dt><dd>${esc(a.lugar)}</dd></div>` : ''}
        ${profesDeAct(a).length ? `<div><dt>${profesDeAct(a).length === 1 ? 'Responsable' : 'Responsables'}</dt><dd>${profesDeAct(a).map(x => esc(nc(x.nombre))).join(' · ')}</dd></div>` : ''}
        ${m ? `<div><dt>Materia</dt><dd><a href="javascript:abrir('${m.clave}')">${esc(m.nombre)}</a></dd></div>` : ''}
        ${a.tipo === 'viaje' ? `<div><dt>Revalida</dt><dd>${rv ? esc(rv) : '<span class="gris">No revalida</span>'}</dd></div>` : ''}
      </dl>
      ${a.descripcion ? `<p class="act-t">${esc(a.descripcion)}</p>` : ''}
      ${puedeActEditar(a) ? `<p class="chico pef-ac"><a href="javascript:void 0" onclick="actEdita=${a.id};actNueva='';pintar()">Editar</a></p>` : ''}
      ${a.tipo === 'viaje' ? alumnosAct(a) : ''}
    </div>
    ${a.flyer ? `<a class="act-fl" href="${esc(flyerUrl(a))}" target="_blank" rel="noopener" aria-label="Ver el flyer de ${esc(a.titulo)}"><img src="${esc(flyerUrl(a))}" alt="" loading="lazy"></a>` : ''}
  </article>`;
}
function vAgenda() {
  const hoy = hoyISO(), todas = [...actividades()].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id);
  const conProf = profes().filter(x => todas.some(a => (a.profesores || []).includes(x.id))).sort(porNombre);
  if (actProf && !conProf.some(x => x.id === +actProf)) actProf = '';
  const ver = todas.filter(a => (!actTipo || a.tipo === actTipo) && (!actProf || (a.profesores || []).includes(+actProf))), fin = a => a.fecha_fin || a.fecha;
  const vienen = ver.filter(a => fin(a) >= hoy), pasadas = ver.filter(a => fin(a) < hoy).reverse();
  const dato = (r, n, nota = '') => `<div><dt>${r}</dt><dd>${n}${nota ? `<span>${nota}</span>` : ''}</dd></div>`;
  const anio = hoy.slice(0, 4), delAnio = t => todas.filter(a => a.tipo === t && a.fecha.startsWith(anio));
  const op = (v, t) => `<button class="${actTipo === v ? 'on' : ''}" onclick="actTipo='${v}';pintar()">${t}</button>`;
  const alta = t => `<button type="button" class="suave" onclick="actNueva='${t}';actEdita=null;actMateria='';pintar();document.querySelector('.pef-form input')?.focus()">${t === 'viaje' ? 'Nuevo viaje' : 'Nuevo open studio'}</button>`;
  return `<div class="encabezado"><h1>Agenda</h1><div class="acciones-acad">
      ${puedeActAlta() && !actNueva ? alta('open_studio') + alta('viaje') : ''}
      ${conProf.length ? `<select aria-label="Profesor" onchange="actProf=this.value;pintar()"><option value="">Todos los profesores</option>${conProf.map(x => `<option value="${x.id}" ${String(x.id) === String(actProf) ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select>` : ''}
      <div class="segmento">${op('', 'Todo')}${op('open_studio', 'Open studios')}${op('viaje', 'Viajes')}</div>
    </div></div>
  ${!AGENDA_OK ? '<p class="nota-p">La agenda todavía no está activada en la base.</p>' : ''}

  ${actNueva && puedeActAlta() ? `<form class="pef-form nuevo" onsubmit="guardarActividad(event,null,'${actNueva}')"><h2>${actNueva === 'viaje' ? 'Nuevo viaje académico' : 'Nuevo open studio'}</h2>${camposAct(actNueva)}<p class="pef-bot"><button>Publicar en la agenda</button><button type="button" class="suave" onclick="actNueva='';pintar()">Cancelar</button></p></form>` : ''}
  ${vienen.length ? `<section class="acts"><h2 class="acts-r">Por venir <span class="gris">${vienen.length}</span></h2>${vienen.map(tarjetaAct).join('')}</section>` : ''}
  ${pasadas.length ? `<section class="acts pas"><h2 class="acts-r">Ya ocurrieron <span class="gris">${pasadas.length}</span></h2>${pasadas.map(tarjetaAct).join('')}</section>` : ''}
  ${!ver.length ? `<p class="gris">${todas.length ? 'Nada de ese tipo en la agenda.' : 'La agenda está vacía.' + (puedeActAlta() ? ' Empieza con «Nuevo open studio» o «Nuevo viaje».' : '')}</p>` : ''}`;
}
/* ---- alumnos de un viaje ----
   Cualquier profesor, líder o Admin postula a un alumno (nombre, correo, semestre).
   Gestionan la lista Admin, quien registró el viaje y sus profesores responsables: aceptan, descartan y marcan la revalidación. */
const ESTADOS_AL = { postulado: 'Postulado', aceptado: 'Aceptado', no_va: 'No va' };
let actPostula = null;
const alumnosDeAct = id => (S.actAlumnos || []).filter(x => x.actividad_id === id);
const puedePostularAl = () => AGENDA_OK && ALU_OK && ['direccion', 'lider', 'profesor'].includes(YO.rol);
const gestionaAct = a => AGENDA_OK && ALU_OK && (esDireccion() || (['lider', 'profesor'].includes(YO.rol) && ((!!YO.correo && a.creado_por === YO.correo) || (!!miProfesor() && (a.profesores || []).includes(miProfesor().id)))));
const quienPostuloAl = x => { const c = (x.postulado_por || '').toLowerCase(), p = c && profes().find(q => q.correo && q.correo.toLowerCase() === c); return p ? p.nombre : c; };
function alumnosAct(a) {
  if (!ALU_OK) return '';
  const as = alumnosDeAct(a.id).sort((x, y) => (x.estado === 'no_va') - (y.estado === 'no_va') || porNombre(x, y)), g = gestionaAct(a), rv = !!(a.revalida_materia || a.revalida_nota);
  if (!as.length && !puedePostularAl()) return '';
  const n = e => as.filter(x => x.estado === e).length, cuenta = [[n('aceptado'), 'aceptados'], [n('postulado'), 'por revisar'], [n('no_va'), 'no van']].filter(([c]) => c).map(([c, t]) => `${c} ${t}`).join(' · ');
  const fila = x => {
    const mio = !g && x.estado === 'postulado' && !!YO.correo && x.postulado_por === YO.correo && ['lider', 'profesor'].includes(YO.rol);
    return `<li class="al ${x.estado}">
      <div class="al-q"><b>${esc(x.nombre)}</b><span class="clave">${x.semestre ? x.semestre + '.º · ' : ''}<a href="mailto:${esc(x.correo)}">${esc(x.correo)}</a>${(x.postulado_por || '').toLowerCase() === x.correo.toLowerCase() ? ' · se apuntó desde Estudiantes' : quienPostuloAl(x) ? ' · postuló ' + esc(quienPostuloAl(x)) : ''}</span></div>
      ${g ? `<select class="al-e" aria-label="Estado de ${esc(x.nombre)}" onchange="alumnoEstado(${x.id},this.value)">${Object.entries(ESTADOS_AL).map(([k, t]) => `<option value="${k}" ${x.estado === k ? 'selected' : ''}>${t}</option>`).join('')}</select>`
          : `<span class="al-chip">${ESTADOS_AL[x.estado]}</span>`}
      ${rv && x.estado === 'aceptado' ? (g ? `<label class="al-rv"><input type="checkbox" ${x.revalidada ? 'checked' : ''} onchange="alumnoRevalida(${x.id},this.checked)"> Revalidación hecha</label>` : `<span class="al-rv ${x.revalidada ? '' : 'gris'}">${x.revalidada ? 'Revalidación hecha' : 'Revalidación pendiente'}</span>`) : ''}
      ${g || mio ? `<button type="button" class="suave al-x" onclick="alumnoQuita(${x.id})" aria-label="Quitar a ${esc(x.nombre)}">Quitar</button>` : ''}
    </li>`;
  };
  const form = actPostula === a.id && puedePostularAl() ? `<form class="pef-form al-form" onsubmit="postularAlViaje(event,${a.id})">
      <label class="campo"><span>Nombre del alumno</span><input type="text" name="nombre" required minlength="2" maxlength="160" autocomplete="off"></label>
      <label class="campo"><span>Correo</span><input type="email" name="correo" required maxlength="160" placeholder="nombre.apellido@udem.edu" autocomplete="off"></label>
      <label class="campo"><span>Semestre</span><select name="semestre" required><option value="">Elige</option>${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `<option value="${i}">${i}.º</option>`).join('')}</select></label>
      <p class="pef-bot"><button>Postular</button><button type="button" class="suave" onclick="actPostula=null;pintar()">Cancelar</button></p></form>` : '';
  return `<section class="act-al" aria-label="Alumnos de ${esc(a.titulo)}">
    <h3>Alumnos${cuenta ? ` <span class="gris">${cuenta}</span>` : ''}</h3>
    ${as.length ? `<ul class="al-lista">${as.map(fila).join('')}</ul>` : '<p class="gris chico">Nadie postulado todavía</p>'}
    ${form || (puedePostularAl() ? `<p class="pef-ac chico"><button type="button" class="suave" onclick="actPostula=${a.id};pintar();document.querySelector('.al-form input')?.focus()">Postular a un alumno</button></p>` : '')}
  </section>`;
}
async function postularAlViaje(ev, aid) {
  ev.preventDefault();
  const f = ev.target, a = actividades().find(x => x.id === aid);
  if (!a || !puedePostularAl()) return;
  const fila = { actividad_id: aid, nombre: f.nombre.value.trim().replace(/\s+/g, ' '), correo: f.correo.value.trim().toLowerCase(), semestre: +f.semestre.value || null };
  if (fila.nombre.length < 2) return;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(fila.correo)) return aviso('Escribe un correo válido');
  if (alumnosDeAct(aid).some(x => x.correo.toLowerCase() === fila.correo)) return aviso('Ese alumno ya está en la lista de este viaje');
  const n = await crear('actividad_alumnos', fila);
  if (!n) return;
  (S.actAlumnos ||= []).push({ estado: 'postulado', revalidada: false, postulado_por: YO.correo || '', ...fila, ...n });
  actPostula = null; if (!sb) guardar(); pintar();
}
async function alumnoCambia(id, cambio) {
  const x = (S.actAlumnos || []).find(y => y.id === id), a = x && actividades().find(y => y.id === x.actividad_id);
  if (!x || !a || !gestionaAct(a)) return pintar();
  if (await guardar(sb && sb.from('actividad_alumnos').update(cambio).eq('id', id)) === false) return;
  Object.assign(x, cambio); if (!sb) guardar(); pintar();
}
const alumnoEstado = (id, estado) => (ESTADOS_AL[estado] ? alumnoCambia(id, estado === 'aceptado' ? { estado } : { estado, revalidada: false }) : null);
const alumnoRevalida = (id, si) => alumnoCambia(id, { revalidada: !!si });
async function alumnoQuita(id) {
  const x = (S.actAlumnos || []).find(y => y.id === id);
  if (!x || !confirm(`¿Quitar a ${x.nombre} de este viaje?`)) return;
  if (await guardar(sb && sb.from('actividad_alumnos').delete().eq('id', id)) === false) return;
  S.actAlumnos = S.actAlumnos.filter(y => y.id !== id); if (!sb) guardar(); pintar();
}
/* en la ficha de la materia: sus open studios y los viajes que organiza o que la revalidan */
function fichaAgenda(c) {
  const as = actividades().filter(a => a.materia === c || a.revalida_materia === c).sort((a, b) => b.fecha.localeCompare(a.fecha));
  if (!as.length && !puedeActAlta()) return '';
  return `<h3>Open studio y viajes</h3>${as.length ? `<ul class="simple">${as.map(a => `<li><a href="#agenda" onclick="sel=null"><b>${esc(a.titulo)}</b></a> <span class="gris">${TIPOS_ACT[a.tipo]}</span><span class="clave">${rango(a)}${a.lugar ? ' · ' + esc(a.lugar) : ''}${a.revalida_materia === c ? ' · revalida esta materia' : ''}</span></li>`).join('')}</ul>` : '<p class="gris">Ninguno registrado</p>'}
    ${puedeActAlta() ? `<p class="chico" style="margin-top:8px"><a href="#agenda" onclick="actNueva='open_studio';actEdita=null;actMateria='${c}';sel=null">Registrar un open studio de esta materia</a></p>` : ''}`;
}
async function guardarActividad(ev, id, tipo) {
  ev.preventDefault();
  const f = ev.target, file = f.flyer.files[0], v = n => (f[n] ? f[n].value.trim() : '');
  const fila = { tipo, titulo: v('titulo').replace(/\s+/g, ' '), materia: v('materia') || null, fecha: v('fecha'), fecha_fin: v('fecha_fin') || null, hora: v('hora'), lugar: v('lugar'), descripcion: v('descripcion'), revalida_materia: v('revalida_materia') || null, revalida_nota: v('revalida_nota'), profesores: [...f.querySelectorAll('input[name=prof]:checked')].map(i => +i.value) };
  if (!fila.titulo || !fila.fecha) return;
  if (fila.fecha_fin && fila.fecha_fin < fila.fecha) return aviso('El regreso no puede ser antes de la salida');
  const vieja = id == null ? null : actividades().find(x => x.id === id);
  if (id == null ? !puedeActAlta() : !vieja || !puedeActEditar(vieja)) return;
  if (file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return aviso('El flyer debe ser JPG o PNG');
    let blob; try { blob = await achicarEjemplo(file); } catch (e) { return aviso('No se pudo leer esa imagen'); }
    if (sb) {
      const ruta = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const up = await sb.storage.from('actividades').upload(ruta, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (up.error) return aviso('No se subió el flyer: ' + up.error.message);
      fila.flyer = ruta;
    } else fila.flyer = await aDataUrl(blob);
  }
  if (id == null) {
    const n = await crear('actividades', fila);
    if (!n) { if (sb && fila.flyer) sb.storage.from('actividades').remove([fila.flyer]); return; }
    S.actividades.push({ flyer: null, creado_por: YO.correo || '', ...fila, ...n }); actNueva = ''; actMateria = '';
  } else {
    if (await guardar(sb && sb.from('actividades').update(fila).eq('id', id)) === false) return;
    if (sb && file && vieja.flyer) sb.storage.from('actividades').remove([vieja.flyer]);
    Object.assign(vieja, fila); actEdita = null;
  }
  if (!sb) guardar();
  pintar();
}
async function quitarFlyer(id) {
  const a = actividades().find(x => x.id === id);
  if (!a || !a.flyer || !puedeActEditar(a)) return;
  const viejo = a.flyer;
  if (await guardar(sb && sb.from('actividades').update({ flyer: null }).eq('id', id)) === false) return;
  a.flyer = null; if (!sb) guardar(); else sb.storage.from('actividades').remove([viejo]);
  pintar();
}
async function bajaActividad(id) {
  const a = actividades().find(x => x.id === id);
  if (!a || !puedeActEditar(a) || !confirm(`¿Eliminar «${a.titulo}» de la agenda?`)) return;
  if (await guardar(sb && sb.from('actividades').delete().eq('id', id)) === false) return;
  if (sb && a.flyer) sb.storage.from('actividades').remove([a.flyer]);
  S.actividades = S.actividades.filter(x => x.id !== id); S.actAlumnos = (S.actAlumnos || []).filter(x => x.actividad_id !== id); actEdita = null; if (!sb) guardar(); pintar();
}

/* ---------- etiquetas ----------
   Un solo catálogo para dos cosas: lo que el alumno debe ir sabiendo en cada materia (con nivel 1 a 3)
   y lo que cada profesor domina. Cruzarlas dice qué profesores aplican a una materia.
   Es una herramienta interna: solo el administrador crea etiquetas y las asigna, a materias y a profesores.
   Los demás ven las de cada materia (qué debe ir sabiendo el alumno), sin poder cambiarlas. */
const NIVELES = ['', 'Introduce', 'Desarrolla', 'Domina'];
let etqMalla = '', etqAdmin = false;
const etqs = () => [...(S.etiquetas || [])].sort(porNombre);
const etq = id => (S.etiquetas || []).find(e => e.id === id);
const conEtq = xs => xs.map(x => ({ ...x, e: etq(x.etiqueta_id) })).filter(x => x.e).sort((a, b) => a.e.nombre.localeCompare(b.e.nombre, 'es'));
const etqDeMat = c => conEtq((S.matEtq || []).filter(x => x.materia === c));
const etqDeProf = pid => conEtq((S.profEtq || []).filter(x => x.profesor_id === pid));
const miProfesor = () => (YO.profId ? profes().find(p => p.id === YO.profId) : YO.correo ? profes().find(p => esMiCorreo(p.correo)) : null) || null;
const puedeEtqAlta = () => ETQ_OK && esDireccion();
const puedeEtqProf = pid => ETQ_OK && esDireccion();
const puntos = n => `<span class="nv" role="img" aria-label="Nivel ${n} de 3, ${NIVELES[n].toLowerCase()}">${[1, 2, 3].map(k => `<i class="${k <= n ? 'on' : ''}"></i>`).join('')}</span>`;
const listaEtq = id => `<datalist id="${id}">${etqs().map(e => `<option value="${esc(e.nombre)}">`).join('')}</datalist>`;

/* busca la etiqueta por nombre; si no existe y quien captura puede, la crea */
async function etqAsegura(texto) {
  const nombre = texto.trim().replace(/\s+/g, ' ');
  if (!nombre) return null;
  const ya = (S.etiquetas || []).find(e => norm(e.nombre) === norm(nombre));
  if (ya) return ya;
  if (!puedeEtqAlta()) { aviso('Esa etiqueta no existe. Elige una de la lista; las nuevas las crea el administrador.'); return null; }
  const n = await crear('etiquetas', { nombre });
  if (!n) return null;
  const e = { id: n.id, nombre: n.nombre }; S.etiquetas.push(e); if (!sb) guardar();
  return e;
}
async function setEtqMateria(c, eid, nivel) {
  if (!M[c] || !puedeEtqAlta()) return;
  const ya = S.matEtq.find(x => x.materia === c && x.etiqueta_id === eid);
  if (!nivel) {
    if (await guardar(sb && sb.from('materia_etiquetas').delete().eq('materia', c).eq('etiqueta_id', eid)) === false) return;
    S.matEtq = S.matEtq.filter(x => x !== ya);
  } else {
    if (await guardar(sb && sb.from('materia_etiquetas').upsert({ materia: c, etiqueta_id: eid, nivel })) === false) return;
    if (ya) ya.nivel = nivel; else S.matEtq.push({ materia: c, etiqueta_id: eid, nivel });
  }
  if (!sb) guardar();
  pintar();
}
async function addEtqMateria(ev) {
  ev.preventDefault();
  const f = ev.target, c = sel, e = await etqAsegura(f.etiqueta.value);
  if (!e) return;
  await setEtqMateria(c, e.id, +f.nivel.value || 1);
  seguir('etq');
}
async function setEtqProf(pid, eid, pon) {
  if (!puedeEtqProf(pid)) return;
  const ya = S.profEtq.find(x => x.profesor_id === pid && x.etiqueta_id === eid);
  if (pon === !!ya) return;
  if (await guardar(sb && (pon ? sb.from('profesor_etiquetas').insert({ profesor_id: pid, etiqueta_id: eid }) : sb.from('profesor_etiquetas').delete().eq('profesor_id', pid).eq('etiqueta_id', eid))) === false) return;
  if (pon) S.profEtq.push({ profesor_id: pid, etiqueta_id: eid }); else S.profEtq = S.profEtq.filter(x => x !== ya);
  if (!sb) guardar();
  pintar();
}
async function addEtqProf(ev, pid) {
  ev.preventDefault();
  const e = await etqAsegura(ev.target.etiqueta.value);
  if (e) await setEtqProf(pid, e.id, true);
  document.querySelector(`form[data-etqp="${pid}"] input`)?.focus();
}
async function altaEtq(ev) {
  ev.preventDefault();
  const e = await etqAsegura(ev.target.etiqueta.value);
  if (e) { pintar(); document.querySelector('.etq-adm form input')?.focus(); }
}
async function renombrarEtq(id) {
  const e = etq(id); if (!e || !esDireccion()) return;
  const nombre = (prompt('Nombre de la etiqueta', e.nombre) || '').trim().replace(/\s+/g, ' ');
  if (!nombre || nombre === e.nombre) return;
  if (S.etiquetas.some(x => x.id !== id && norm(x.nombre) === norm(nombre))) return aviso('Ya hay una etiqueta con ese nombre');
  if (await guardar(sb && sb.from('etiquetas').update({ nombre }).eq('id', id)) === false) return;
  e.nombre = nombre; if (!sb) guardar(); pintar();
}
async function bajaEtq(id) {
  const e = etq(id); if (!e || !esDireccion()) return;
  const nm = S.matEtq.filter(x => x.etiqueta_id === id).length, np = S.profEtq.filter(x => x.etiqueta_id === id).length;
  if (!confirm(`¿Eliminar la etiqueta «${e.nombre}»?${nm || np ? ` Se quita de ${nm} ${nm === 1 ? 'materia' : 'materias'} y ${np} ${np === 1 ? 'profesor' : 'profesores'}.` : ''}`)) return;
  if (await guardar(sb && sb.from('etiquetas').delete().eq('id', id)) === false) return;
  S.etiquetas = S.etiquetas.filter(x => x.id !== id); S.matEtq = S.matEtq.filter(x => x.etiqueta_id !== id); S.profEtq = S.profEtq.filter(x => x.etiqueta_id !== id);
  if (String(etqMalla) === String(id)) etqMalla = '';
  if (!sb) guardar(); pintar();
}

/* etiquetas de un profesor: fichas; quien puede editarlas las quita con × y agrega escribiendo */
function chipsProf(pid, abierto) {
  const es = etqDeProf(pid), ed = abierto && puedeEtqProf(pid);
  return `${es.length ? `<ul class="etq-c">${es.map(x => `<li>${esc(x.e.nombre)}${ed ? `<button type="button" class="x" aria-label="Quitar ${esc(x.e.nombre)}" onclick="setEtqProf(${pid},${x.etiqueta_id},false)">×</button>` : ''}</li>`).join('')}</ul>` : (ed ? '<p class="gris chico">Sin etiquetas todavía.</p>' : '')}
    ${ed ? `<form class="alta corta" data-etqp="${pid}" onsubmit="addEtqProf(event,${pid})"><input type="text" name="etiqueta" required list="etq-l" placeholder="${etqs().length ? 'Etiqueta' : 'Aún no hay etiquetas'}" aria-label="Etiqueta" autocomplete="off"><button class="suave">Agregar</button></form>${listaEtq('etq-l')}` : ''}`;
}
/* en la ficha de la materia: qué debe ir sabiendo el alumno y, para quien la administra, qué profesores aplican */
function fichaEtq(m, edita) {
  const es = etqDeMat(m.clave), ids = es.map(x => x.etiqueta_id);
  const aplican = profes().map(p => ({ p, c: etqDeProf(p.id).filter(x => ids.includes(x.etiqueta_id)) })).filter(o => o.c.length).sort((a, b) => b.c.length - a.c.length || porNombre(a.p, b.p));
  return `<h3>Lo que debe ir sabiendo el alumno</h3>
    ${es.length ? `<ul class="filas etq-f">${es.map(x => `<li><span>${esc(x.e.nombre)}</span>${edita
      ? `<span class="segmento nvs" role="group" aria-label="Nivel de ${esc(x.e.nombre)}">${[1, 2, 3].map(k => `<button type="button" class="${k === x.nivel ? 'on' : ''}" aria-pressed="${k === x.nivel}" title="${NIVELES[k]}" onclick="setEtqMateria('${m.clave}',${x.etiqueta_id},${k})">${k}</button>`).join('')}</span><button class="suave mini" onclick="setEtqMateria('${m.clave}',${x.etiqueta_id},0)">Quitar</button>`
      : `<span class="etq-n">${puntos(x.nivel)}${NIVELES[x.nivel]}</span>`}</li>`).join('')}</ul>` : '<p class="gris">Sin etiquetas</p>'}
    ${edita ? `<form class="alta corta" data-f="etq" onsubmit="addEtqMateria(event)"><input type="text" name="etiqueta" required list="etq-lm" placeholder="Etiqueta, p. ej. Conceptualización" aria-label="Etiqueta" autocomplete="off"><select name="nivel" aria-label="Nivel">${[1, 2, 3].map(k => `<option value="${k}">${k} · ${NIVELES[k]}</option>`).join('')}</select><button class="suave">Agregar</button></form>${listaEtq('etq-lm')}` : ''}
    <p class="chico gris" style="margin-top:8px">Niveles: 1 introduce · 2 desarrolla · 3 domina.</p>
    ${edita && es.length ? `<h3>Profesores que aplican</h3>${aplican.length ? `<ul class="filas-p">${aplican.map(o => `<li class="persona">${retrato(o.p.nombre, 'mini')}<span><b>${esc(nc(o.p.nombre))}</b><span class="clave">${o.c.length} de ${es.length} · ${o.c.map(x => esc(x.e.nombre)).join(', ')}</span></span></li>`).join('')}</ul>` : '<p class="gris">Ningún profesor tiene estas etiquetas todavía.</p>'}` : ''}`;
}
/* Progresión: qué trae ya el alumno al terminar cada semestre. Sale sola de las etiquetas: por cada una,
   el nivel más alto alcanzado hasta ese semestre. Relleno = sube en ese semestre; contorno = ya lo traía.
   Encima, el alcance de cada año, que escribe el administrador. */
let verProg = true;
function progresion(ms) {
  const es = etqs(); if (!es.length) return '';
  const S9 = [1, 2, 3, 4, 5, 6, 7, 8, 9], ANIOS = [[1, 2], [3, 4], [5, 6], [7, 8], [9]], ORD = ['1.er', '2.º', '3.er', '4.º', '5.º'];
  const sem = c => ms.find(m => m.clave === c)?.semestre;
  const fila = e => { let tope = 0;
    const usos = (S.matEtq || []).filter(x => x.etiqueta_id === e.id && sem(x.materia) != null);
    const celdas = S9.map(s => { const aqui = usos.filter(x => sem(x.materia) === s), sube = Math.max(0, ...aqui.map(x => x.nivel)) > tope;
      if (sube) tope = Math.max(...aqui.map(x => x.nivel));
      const quien = aqui.map(x => `${M[x.materia].nombre} (${x.nivel})`).join(', ');
      return `<td class="${sube ? 'sube' : tope ? 'trae' : ''} ${s % 2 ? '' : 'fin'}" ${tope ? `title="${esc(e.nombre)}: ${NIVELES[tope].toLowerCase()}${quien ? ' · ' + esc(quien) : ''}"` : ''}>${tope ? puntos(tope) : ''}</td>`; }).join('');
    return `<tr class="${String(e.id) === String(etqMalla) ? 'sel' : ''}"><th scope="row"><button type="button" class="liga" aria-pressed="${String(e.id) === String(etqMalla)}" onclick="etqMalla=etqMalla==='${e.id}'?'':'${e.id}';pintar()">${esc(e.nombre)}</button></th>${celdas}</tr>`; };
  return `<details class="prog" ${verProg ? 'open' : ''} ontoggle="verProg=this.open"><summary>Lo que el alumno ya trae <span class="gris">al terminar cada semestre</span></summary>
    <div class="prog-caja"><table class="prog-t">
      <thead><tr><td></td>${ANIOS.map((ss, i) => `<th scope="colgroup" colspan="${ss.length}" class="fin">${ORD[i]} año</th>`).join('')}</tr>
        <tr><td></td>${S9.map(s => `<th scope="col" class="${s % 2 ? '' : 'fin'}">${s}</th>`).join('')}</tr></thead>
      <tbody>${es.map(fila).join('')}</tbody></table></div>
    <p class="chico gris prog-ley">${puntos(1)}introduce · ${puntos(2)}desarrolla · ${puntos(3)}domina. <span class="sube">${puntos(2)}</span>sube en ese semestre · <span class="trae">${puntos(2)}</span>ya lo traía. Toca una etiqueta para resaltar sus materias.</p></details>`;
}
async function setAlcance(anio, v) {
  if (!esDireccion()) return;
  const texto = v.trim().slice(0, 400);
  if (await guardar(sb && sb.from('alcances').upsert({ anio, texto })) === false) return;
  S.alcances[anio] = texto; if (!sb) guardar();
}

/* catálogo, en la vista de Materias: solo Admin */
function adminEtq() {
  if (!puedeEtqAlta()) return '';
  const cuenta = id => { const nm = S.matEtq.filter(x => x.etiqueta_id === id).length, np = S.profEtq.filter(x => x.etiqueta_id === id).length; return `${nm} ${nm === 1 ? 'materia' : 'materias'} · ${np} ${np === 1 ? 'profesor' : 'profesores'}`; };
  return `<details class="etq-adm" ${etqAdmin ? 'open' : ''} ontoggle="etqAdmin=this.open"><summary>Etiquetas <span class="gris">${etqs().length}</span></summary>
    <p class="ayuda" style="margin:10px 0 12px">El mismo catálogo sirve para las materias (lo que el alumno debe ir sabiendo, con nivel 1 a 3) y para los profesores (lo que dominan).</p>
    ${etqs().length ? `<ul class="filas etq-f">${etqs().map(e => `<li><span>${esc(e.nombre)}<span class="clave">${cuenta(e.id)}</span></span>${esDireccion() ? `<button class="suave mini" onclick="renombrarEtq(${e.id})">Renombrar</button><button class="suave mini" onclick="bajaEtq(${e.id})">Eliminar</button>` : ''}</li>`).join('')}</ul>` : '<p class="gris">Aún no hay etiquetas.</p>'}
    <form class="alta corta" onsubmit="altaEtq(event)"><input type="text" name="etiqueta" required maxlength="60" placeholder="Nueva etiqueta" aria-label="Nueva etiqueta" autocomplete="off"><button class="suave">Crear</button></form></details>`;
}

/* ---------- premios y reconocimientos ----------
   Un premio puede venir de un proyecto de PEF, de un trabajo de una materia, o de ningún lado en particular.
   Lo registran Dirección, líderes y profesores; lo edita Dirección o quien lo registró. */
let premioSemilla = null, premioNuevo = false, premioEdita = null, premioAnio = '', premioOrigen = '', premioProf = '', premioVista = 'tabla';
const premios = () => S.premios || [];
const puedePremioAlta = () => PREMIOS_OK && ['direccion', 'lider', 'profesor'].includes(YO.rol);
const puedePremioEditar = p => PREMIOS_OK && (esDireccion() || (!!YO.correo && p.creado_por === YO.correo && YO.rol !== 'escolares'));
const premioImg = p => (!p.imagen ? '' : /^data:/.test(p.imagen) ? p.imagen : CFG.url + '/storage/v1/object/public/premios/' + p.imagen);
const premiosDeMateria = c => premios().filter(p => p.materia === c);
const premiosDePef = id => premios().filter(p => p.pef_id === id);
const profesDePremio = p => (p.profesores || []).map(id => profes().find(x => x.id === id)).filter(Boolean);

function vPremios() {
  const todos = [...premios()].sort((a, b) => b.anio - a.anio || b.id - a.id), hoy = new Date().getFullYear();
  const anios = [...new Set(todos.map(p => p.anio))];
  if (premioAnio && !anios.includes(+premioAnio)) premioAnio = '';
  const conProf = profes().filter(x => todos.some(p => (p.profesores || []).includes(x.id))).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  if (premioProf && !conProf.some(x => x.id === +premioProf)) premioProf = '';
  const ps = todos.filter(p => (!premioAnio || p.anio === +premioAnio) && (!premioProf || (p.profesores || []).includes(+premioProf)));
  const dato = (r, n, nota = '') => `<div><dt>${r}</dt><dd>${n}${nota ? `<span>${nota}</span>` : ''}</dd></div>`;
  const origenVal = p => (p.pef_id ? 'pef:' + p.pef_id : p.materia ? 'mat:' + p.materia : '');
  const campos = (p = {}) => { const o = p.id ? origenVal(p) : premioOrigen;
    return `<label class="campo"><span>Premio o certamen</span><input type="text" name="premio" required value="${esc(p.premio || '')}" placeholder="Premio Nacional de Diseño" autocomplete="off"></label>
      <div class="pef-par"><label class="campo"><span>Distinción</span><input type="text" name="distincion" value="${esc(p.distincion || '')}" placeholder="Primer lugar, finalista, mención…" autocomplete="off"></label>
      <label class="campo"><span>Año</span><input type="number" name="anio" required min="1990" max="2100" value="${p.anio || hoy}"></label></div>
      <label class="campo"><span>De dónde salió</span><select name="origen">
        <option value="">Otro (sin proyecto ni materia)</option>
        ${pefs().length ? `<optgroup label="Proyecto de PEF">${[...pefs()].reverse().map(x => `<option value="pef:${x.id}" ${o === 'pef:' + x.id ? 'selected' : ''}>${esc(x.titulo)} · ${esc(x.periodo)}</option>`).join('')}</optgroup>` : ''}
        <optgroup label="Trabajo de una materia">${[...matsVis()].sort(porNombre).map(m => `<option value="mat:${m.clave}" ${o === 'mat:' + m.clave ? 'selected' : ''}>${esc(m.nombre)}</option>`).join('')}</optgroup>
      </select></label>
      <label class="campo"><span>Trabajo premiado</span><input type="text" name="trabajo" value="${esc(p.trabajo || '')}" placeholder="Si es un proyecto de PEF se toma su título" autocomplete="off"></label>
      <label class="campo"><span>Alumnos (uno por renglón)</span><textarea name="alumnos" rows="3">${esc((p.alumnos || []).join('\n'))}</textarea></label>
      ${profes().length ? `<fieldset class="campo prem-profs"><legend>Profesores ligados</legend>${[...profes()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map(x => `<label><input type="checkbox" name="prof" value="${x.id}" ${(p.profesores || []).includes(x.id) ? 'checked' : ''}> ${esc(x.nombre)}</label>`).join('')}</fieldset>` : ''}
      <label class="campo"><span>Liga (opcional)</span><input type="url" name="liga" placeholder="https://" value="${esc(p.liga || '')}" autocomplete="off"></label>
      <label class="campo"><span>Imagen del trabajo (opcional)</span><input type="file" name="imagen" accept="image/jpeg,image/png,image/webp"></label>`; };
  const origen = p => { const x = p.pef_id ? pefs().find(q => q.id === p.pef_id) : null, m = p.materia ? M[p.materia] : null;
    return x ? `<a href="#pef" data-p="${esc(x.periodo)}" onclick="pefPeriodo=this.dataset.p">PEF · ${esc(x.periodo)}</a>` : m ? `<a href="javascript:abrir('${m.clave}')">${esc(m.nombre)}</a>` : ''; };
  const fila = p => (premioEdita === p.id && puedePremioEditar(p)
    ? `<tr class="edita"><td colspan="6"><form class="pef-form" onsubmit="guardarPremio(event,${p.id})">${campos(p)}<p class="pef-bot"><button>Guardar</button><button type="button" class="suave" onclick="premioEdita=null;pintar()">Cancelar</button>${p.imagen ? `<button type="button" class="suave" onclick="quitarImagenPremio(${p.id})">Quitar imagen</button>` : ''}<button type="button" class="suave" onclick="bajaPremio(${p.id})">Eliminar premio</button></p></form></td></tr>`
    : `<tr>
      <th scope="row">${/^https?:\/\//i.test(p.liga) ? `<a href="${esc(p.liga)}" target="_blank" rel="noopener">${esc(p.premio)}</a>` : esc(p.premio)}</th>
      <td>${esc(p.distincion || '—')}</td>
      <td>${p.imagen ? `<img class="prem-mini" src="${esc(premioImg(p))}" alt="" loading="lazy">` : ''}${p.trabajo ? `<b>${esc(p.trabajo)}</b>` : ''}${origen(p) ? `<span class="prem-o">${origen(p)}</span>` : ''}${!p.trabajo && !origen(p) ? '—' : ''}</td>
      <td>${p.alumnos.length ? p.alumnos.map(esc).join('<br>') : '—'}</td>
      <td>${profesDePremio(p).length ? personas(profesDePremio(p)) : '<span class="gris">Sin ligar</span>'}</td>
      <td class="acc">${puedePremioEditar(p) ? `<a href="javascript:void 0" onclick="premioEdita=${p.id};premioNuevo=false;pintar()">Editar</a>` : ''}</td>
    </tr>`);
  /* panel por profesor: la misma ficha para cada uno, con sus premios; al final, los que nadie tiene ligados */
  const renglon = p => `<li><b>${esc(p.distincion || p.premio)}</b><span>${esc([p.distincion ? p.premio : '', p.trabajo, p.alumnos.join(', ')].filter(Boolean).join(' · '))}</span></li>`;
  const deAnio = premioAnio ? todos.filter(p => p.anio === +premioAnio) : todos;
  const porProf = profes().map(x => ({ x, ps: deAnio.filter(p => (p.profesores || []).includes(x.id)) })).sort((a, b) => b.ps.length - a.ps.length || a.x.nombre.localeCompare(b.x.nombre, 'es'));
  const con = porProf.filter(o => o.ps.length), sin = porProf.filter(o => !o.ps.length), sueltos = deAnio.filter(p => !profesDePremio(p).length);
  const panel = () => `<section class="ats prem-panel" aria-label="Premios por profesor">
      ${con.map(o => `<article class="at">
        <div class="prem-cab">${retrato(o.x.nombre, 'mini')}<h2>${esc(nc(o.x.nombre))}</h2><span class="prem-n">${o.ps.length}</span></div>
        <ul class="prem-l">${o.ps.map(renglon).join('')}</ul>
        <p class="chico pef-ac"><a href="javascript:void 0" onclick="premioProf='${o.x.id}';premioVista='tabla';pintar()">Ver en tabla</a></p>
      </article>`).join('')}
      ${sueltos.length ? `<article class="at sin">
        <div class="prem-cab"><span class="retrato sin mini"></span><h2>Sin profesor ligado</h2><span class="prem-n">${sueltos.length}</span></div>
        <ul class="prem-l">${sueltos.map(renglon).join('')}</ul>
        <p class="chico gris">Líguelos con «Editar» en la tabla.</p>
      </article>` : ''}
    </section>`;
  return `<div class="encabezado"><h1>Premios</h1><div class="acciones-acad">
      <span class="prem-v" role="group" aria-label="Vista"><button type="button" class="suave" aria-pressed="${premioVista === 'tabla'}" onclick="premioVista='tabla';pintar()">Tabla</button><button type="button" class="suave" aria-pressed="${premioVista === 'profes'}" onclick="premioVista='profes';premioEdita=null;pintar()">Por profesor</button></span>
      ${puedePremioAlta() && !premioNuevo ? `<button type="button" class="suave" onclick="premioNuevo=true;premioEdita=null;premioOrigen='';premioSemilla=null;pintar();document.querySelector('.pef-form input')?.focus()">Nuevo premio</button>` : ''}
      ${conProf.length && premioVista === 'tabla' ? `<select aria-label="Profesor" onchange="premioProf=this.value;pintar()"><option value="">Todos los profesores</option>${conProf.map(x => `<option value="${x.id}" ${String(x.id) === String(premioProf) ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select>` : ''}
      ${anios.length > 1 ? `<select aria-label="Año" onchange="premioAnio=this.value;pintar()"><option value="">Todos los años</option>${anios.map(a => `<option ${String(a) === String(premioAnio) ? 'selected' : ''}>${a}</option>`).join('')}</select>` : ''}
    </div></div>
  ${!PREMIOS_OK ? '<p class="nota-p">El apartado de premios todavía no está activado en la base.</p>' : ''}
  ${todos.length ? (() => { const an = +premioAnio || hoy, n = todos.filter(p => p.anio === an).length, antes = todos.filter(p => p.anio === an - 1).length, dif = n - antes;
    return `<section class="prem-cta" aria-label="Premios en ${an}"><div class="prem-cta-n"><b data-cuenta="${n}">${n}</b><span>${n === 1 ? 'premio' : 'premios'} en ${an}</span></div>
      <dl><div><dt>${an - 1}</dt><dd>${antes}${antes || n ? `<span class="${dif > 0 ? 'sube' : dif < 0 ? 'baja' : ''}">${dif > 0 ? '+' + dif : dif < 0 ? '−' + -dif : 'igual'} este año</span>` : ''}</dd></div><div><dt>En total</dt><dd>${todos.length}<span>${anios.length} ${anios.length === 1 ? 'año' : 'años'} con registro</span></dd></div></dl></section>`; })() : ''}
  ${premioNuevo && puedePremioAlta() ? `<form class="pef-form nuevo" onsubmit="guardarPremio(event,null)"><h2>Nuevo premio</h2>${campos(premioSemilla || {})}<p class="pef-bot"><button>Registrar premio</button><button type="button" class="suave" onclick="premioNuevo=false;premioSemilla=null;pintar()">Cancelar</button></p></form>` : ''}
  ${(() => { const cs = candidatos(); if (!cs.length) return '';
    const grupos = [...new Set(cs.map(x => x.e.concurso))].sort((a, b) => a.localeCompare(b, 'es'));
    return `<section class="cand" aria-label="Candidatos a concurso"><h2>Candidatos a concurso<span>${cs.length}</span></h2>
      <p class="chico gris">Trabajos que un profesor o líder señaló desde la ficha de su materia.</p>
      ${grupos.map(g => `<div class="cand-g"><h3>${esc(g)}</h3><ul>${cs.filter(x => x.e.concurso === g).map(({ e, c }) => `<li>
        <button type="button" class="cand-v" onclick="verEjemplo(${e.id},'${c}')" aria-label="Ver ${esc(e.titulo || 'trabajo')}">${ejTipo(e) === 'imagen' ? `<img src="${esc(ejUrl(e))}" alt="" loading="lazy">` : `<span>${ejTipo(e) === 'pdf' ? 'PDF' : 'Liga'}</span>`}</button>
        <span class="cand-t"><b>${esc(e.titulo || 'Sin título')}</b><span><a href="javascript:abrir('${c}')">${esc(M[c].nombre)}</a>${e.profesor ? ' · ' + esc(e.profesor) : ''}${e.parcial ? ' · P' + e.parcial : ''}</span></span>
        ${puedePremioAlta() ? `<button type="button" class="suave mini" onclick="premiarCandidato(${e.id},'${c}')">Ya ganó: registrar premio</button>` : ''}</li>`).join('')}</ul></div>`).join('')}</section>`; })()}
  ${premioVista === 'profes' ? panel() : ps.length ? `<div class="prem-caja"><table class="prem-t">
      <thead><tr><th scope="col">Premio</th><th scope="col">Distinción</th><th scope="col">Trabajo</th><th scope="col">Alumnos</th><th scope="col">Profesores</th><th scope="col"><span class="oculto">Acciones</span></th></tr></thead>
      <tbody>${ps.map((p, i) => (i === 0 || ps[i - 1].anio !== p.anio ? `<tr class="prem-anio"><th colspan="6" scope="colgroup"><b>${p.anio}</b><span>${ps.filter(x => x.anio === p.anio).length} ${ps.filter(x => x.anio === p.anio).length === 1 ? 'premio' : 'premios'}</span></th></tr>` : '') + fila(p)).join('')}</tbody></table></div>`
    : `<p class="gris">${todos.length ? 'Ningún premio con ese filtro.' : 'Aún no hay premios registrados.' + (puedePremioAlta() ? ' Empieza con «Nuevo premio».' : '')}</p>`}`;
}
/* el candidato que ganó abre el formulario de premio con lo que ya se sabe */
function premiarCandidato(id, c) {
  const e = ejemplos(c).find(x => x.id === id); if (!e || !puedePremioAlta()) return;
  const pr = e.profesor ? profes().find(x => x.nombre === e.profesor) : null;
  premioSemilla = { premio: e.concurso || '', trabajo: e.titulo || '', profesores: pr ? [pr.id] : [] };
  premioOrigen = 'mat:' + c; premioNuevo = true; premioEdita = null; pintar();
  const f = document.querySelector('.pef-form.nuevo'); if (f) { f.scrollIntoView({ block: 'start' }); f.distincion?.focus(); }
}
async function guardarPremio(ev, id) {
  ev.preventDefault();
  const f = ev.target, liga = f.liga.value.trim(), o = f.origen.value, file = f.imagen.files[0];
  if (liga && !/^https?:\/\//i.test(liga)) return aviso('La liga debe empezar con https://');
  const pefId = o.startsWith('pef:') ? +o.slice(4) : null, proy = pefId ? pefs().find(x => x.id === pefId) : null;
  const fila = { premio: f.premio.value.trim().replace(/\s+/g, ' '), distincion: f.distincion.value.trim(), anio: +f.anio.value, trabajo: f.trabajo.value.trim() || (proy ? proy.titulo : ''),
    alumnos: lineas(f.alumnos.value).length ? lineas(f.alumnos.value) : (proy ? proy.alumnos : []), materia: o.startsWith('mat:') ? o.slice(4) : null, pef_id: pefId, liga, profesores: [...f.querySelectorAll('input[name=prof]:checked')].map(i => +i.value) };
  if (!fila.premio || !fila.anio) return;
  const viejo = id == null ? null : premios().find(x => x.id === id);
  if (id == null ? !puedePremioAlta() : !viejo || !puedePremioEditar(viejo)) return;
  if (file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return aviso('La imagen debe ser JPG o PNG');
    let blob; try { blob = await achicarEjemplo(file); } catch (e) { return aviso('No se pudo leer esa imagen'); }
    if (sb) {
      const ruta = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const up = await sb.storage.from('premios').upload(ruta, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (up.error) return aviso('No se subió la imagen: ' + up.error.message);
      fila.imagen = ruta;
    } else fila.imagen = await aDataUrl(blob);
  }
  if (id == null) {
    const nuevo = await crear('premios', fila);
    if (!nuevo) { if (sb && fila.imagen) sb.storage.from('premios').remove([fila.imagen]); return; }
    S.premios.push({ imagen: null, creado_por: YO.correo || '', ...nuevo }); if (!sb) guardar();
    premioNuevo = false; premioOrigen = ''; premioSemilla = null;
  } else {
    if (await guardar(sb && sb.from('premios').update(fila).eq('id', id)) === false) return;
    if (sb && file && viejo.imagen) sb.storage.from('premios').remove([viejo.imagen]);
    Object.assign(viejo, fila); if (!sb) guardar();
    premioEdita = null;
  }
  pintar();
}
async function quitarImagenPremio(id) {
  const p = premios().find(x => x.id === id);
  if (!p || !p.imagen || !puedePremioEditar(p)) return;
  const vieja = p.imagen;
  if (await guardar(sb && sb.from('premios').update({ imagen: null }).eq('id', id)) === false) return;
  p.imagen = null; if (!sb) guardar(); else sb.storage.from('premios').remove([vieja]);
  pintar();
}
async function bajaPremio(id) {
  const p = premios().find(x => x.id === id);
  if (!p || !puedePremioEditar(p) || !confirm(`¿Eliminar el premio «${p.premio}»?`)) return;
  if (await guardar(sb && sb.from('premios').delete().eq('id', id)) === false) return;
  if (sb && p.imagen) sb.storage.from('premios').remove([p.imagen]);
  S.premios = S.premios.filter(x => x.id !== id); premioEdita = null; if (!sb) guardar(); pintar();
}

/* ---------- juntas, minutas y firmas ---------- */
let selJunta = null, fichaTab = null;   // fichaTab: pestaña elegida en la ficha; null = la que toca según el plan
const estadoJunta = j => (j.cerrada ? `Cerrada · ${j.firmas.length} ${j.firmas.length === 1 ? 'firma' : 'firmas'}` : j.minuta || j.acuerdos.length ? 'Minuta en borrador' : 'Convocada');
const puedeConvocar = () => esDireccion() || YO.rol === 'lider';
const puedeMinuta = j => !j.cerrada && ['direccion', 'lider', 'profesor'].includes(YO.rol);
const puedeReabrir = j => esDireccion() || (YO.rol === 'lider' && esMia(j.academia_id));
const juntaSel = () => S.juntas.find(j => j.id === selJunta);

async function convocar(ev) {
  ev.preventDefault();
  const f = ev.target, fila = { titulo: f.titulo.value.trim(), fecha: new Date(f.fecha.value).toISOString(), lugar: f.lugar.value.trim(), academia_id: f.academia.value === '' ? null : +f.academia.value };
  const j = await crear('juntas', fila);
  if (j) { S.juntas.push({ minuta: '', minuta_por: null, archivo_url: '', cerrada: false, convocada_por: YO.correo, ...j, acuerdos: [], firmas: [] }); guardar(); selJunta = j.id; }
  pintar();
}
function setJunta(campo, v) {
  if (campo === 'archivo_url' && v && !/^https?:\/\//i.test(v)) { aviso('La liga debe empezar con https://'); return pintar(); }
  const j = juntaSel(), cambio = { [campo]: v };
  if (campo === 'minuta') cambio.minuta_por = YO.correo || null;
  if (campo === 'cerrada' && !v) j.firmas = [];
  Object.assign(j, cambio);
  guardar(sb && sb.from('juntas').update(cambio).eq('id', j.id)).then(salaAvisa); pintar();
}
function cerrarMinuta() {
  const j = juntaSel(); if (!j) return;
  const vacia = !(j.minuta || '').trim() && !j.archivo_url;
  if (!confirm((vacia ? 'La minuta está vacía. ' : '') + '¿Cerrar la minuta para firma? Ya no se podrá editar y los convocados la verán para firmarla.')) return;
  setJunta('cerrada', true);
}
function cancelarJunta() {
  const jc = juntaSel();
  if (!jc || !confirm(jc.cerrada ? `¿Borrar la junta «${jc.titulo}»? Se borra con su acta, sus acuerdos y sus ${jc.firmas.length} ${jc.firmas.length === 1 ? 'firma' : 'firmas'}, y no se puede deshacer.` : `¿Cancelar la junta «${jc.titulo}»? Se borra con su minuta y sus acuerdos, y no se puede deshacer.`)) return;
  const id = selJunta;
  guardar(sb && sb.from('juntas').delete().eq('id', id)).then(ok => { if (ok === false) return; salaAvisa(); S.juntas = S.juntas.filter(j => j.id !== id); if (selJunta === id) selJunta = null; if (!sb) guardar(); pintar(); });
}
async function addAcuerdo(ev) {
  ev.preventDefault();
  const f = ev.target, j = juntaSel();
  const a = await crear('acuerdos', { junta: j.id, texto: f.texto.value.trim(), responsable: f.responsable.value.trim(), fecha_limite: f.limite.value || null, ...(ACU_COMP ? { competencia: +f.competencia.value || null, tipo: f.tipo.value || null } : {}), ...(f.materia?.value ? { materia: f.materia.value } : {}) });
  if (a) { j.acuerdos.push({ hecho: false, ...a }); guardar(); salaAvisa(); }
  pintar();
}
function setAcuerdo(id, hecho) {
  juntaSel().acuerdos.find(a => a.id === id).hecho = hecho;
  guardar(sb && sb.from('acuerdos').update({ hecho }).eq('id', id)).then(salaAvisa); pintar();
}
function quitarAcuerdo(id) {
  const j = juntaSel(); j.acuerdos = j.acuerdos.filter(a => a.id !== id);
  guardar(sb && sb.from('acuerdos').delete().eq('id', id)).then(salaAvisa); pintar();
}
async function firmar() {
  const j = juntaSel(), f = { junta: j.id, nombre: YO.nombre || '' };
  if (sb) {
    const { data, error } = await sb.from('firmas').insert(f).select().single();
    if (error) return aviso('No se guardó: ' + error.message);
    j.firmas.push(data); salaAvisa();
  } else { j.firmas.push({ ...f, correo: YO.correo, firmado_en: new Date().toISOString() }); guardar(); }
  pintar();
}

/* ---------- sala de la junta ----------
   Mientras la minuta está abierta, la junta es una sala: se ve quién la tiene abierta en ese momento y lo que
   alguien escribe aparece en las demás pantallas. Por el canal solo viaja el aviso «algo cambió»; cada quien
   vuelve a leer la junta de la base, con sus permisos. Quien entra el día de la junta queda como asistente. */
let sala = null, salaPend = false;   // sala: { id, canal, gente: [{ nombre, correo }], estado: 'entrando' | 'lista' | 'sin' }
const diaLocal = f => { const d = new Date(f); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const juntaHoy = j => !j.cerrada && diaLocal(j.fecha) === hoyISO();
const yoSala = () => ({ nombre: miProfesor()?.nombre || YO.nombre || YO.correo || '', correo: miCorreo() });
const enSala = (j, c) => !!sala && sala.id === j.id && sala.gente.some(g => (c.correo && g.correo === c.correo.toLowerCase()) || mismoNombre(g.nombre, c.nombre));
const asistio = (j, c) => (j.asistencia || []).some(x => (c.correo && (x.correo || '').toLowerCase() === c.correo.toLowerCase()) || mismoNombre(x.nombre, c.nombre));
/* pasar lista: quien convoca marca a mano a quien estuvo en la junta, aunque esa persona no haya entrado a la plataforma */
const puedeLista = j => LISTA_OK && !j.cerrada && !YO_REAL && (esDireccion() || YO.rol === 'lider');
function asisCelda(j, c) {
  const mano = (j.asistencia || []).find(x => x.manual && mismoNombre(x.nombre, c.nombre)), ya = asistio(j, c);
  if (!puedeLista(j) || (ya && !mano)) return ya ? '<span class="gris asis">Asistió</span>' : '';
  return `<button type="button" class="suave mini lista-b${mano ? ' on' : ''}" aria-pressed="${!!mano}" data-n="${esc(c.nombre)}" data-c="${esc(c.correo || '')}" onclick="pasaLista(this)">${mano ? 'Asistió · quitar' : 'Marcar asistencia'}</button>`;
}
async function pasaLista(b) {
  const j = juntaSel(); if (!j || !puedeLista(j)) return;
  const nombre = b.dataset.n, correo = (b.dataset.c || '').toLowerCase() || null, as = j.asistencia = j.asistencia || [];
  const i = as.findIndex(x => x.manual && mismoNombre(x.nombre, nombre));
  if (i >= 0) { const f = as.splice(i, 1)[0]; await guardar(sb && sb.from('junta_lista').delete().eq('junta', j.id).eq('nombre', f.nombre)); }
  else { as.push({ junta: j.id, nombre, correo, manual: true, por: miCorreo(), entro: new Date().toISOString() }); await guardar(sb && sb.from('junta_lista').insert({ junta: j.id, nombre, correo })); }
  salaAvisa(); pintar();
}
function salaHtml(j) {
  if (j.cerrada || YO_REAL) return '';
  const g = sala && sala.id === j.id ? sala.gente : [], est = sala && sala.id === j.id ? sala.estado : 'entrando';
  const texto = est === 'sin' ? 'La sala en vivo todavía no está activada en la base.' : est === 'entrando' ? 'Conectando…'
    : g.length > 1 ? `${g.length} conectados. Lo que se escribe aquí se ve en sus pantallas.` : 'Solo tú por ahora. Quien abra esta junta aparece aquí.';
  return `<section class="sala" id="sala" aria-live="polite"><div class="sala-c"><h2>Sala${est === 'lista' ? ' <span class="vivo">En línea</span>' : ''}</h2><p>${texto}</p></div>
    ${g.length ? `<ul class="sala-g">${g.map(x => `<li>${insignia(retrato(x.nombre || x.correo, 'mini'), 'rt-vivo')}<span>${esc((x.nombre || x.correo).split(' ').slice(0, 2).join(' '))}${x.correo === miCorreo() ? ' <i>tú</i>' : ''}</span></li>`).join('')}</ul>` : ''}</section>`;
}
function salaPinta() {
  const j = juntaSel(), el = $('sala'); if (!j || !el) return;
  el.outerHTML = salaHtml(j);
  for (const li of document.querySelectorAll('[data-conv]')) li.classList.toggle('en-sala', enSala(j, { nombre: li.dataset.conv, correo: li.dataset.correo }));
}
function salaAvisa() { if (sala?.canal && sala.estado === 'lista') sala.canal.send({ type: 'broadcast', event: 'cambio', payload: {} }); }
function salaAsiste() {
  const j = S.juntas.find(x => x.id === sala?.id), yo = yoSala();
  if (!j || !ASIS_OK || !juntaHoy(j) || YO.rol === 'escolares' || !(yo.nombre || yo.correo) || asistio(j, yo)) return;
  const fila = { junta: j.id, nombre: yo.nombre };
  (j.asistencia = j.asistencia || []).push({ ...fila, correo: yo.correo, entro: new Date().toISOString() });
  if (!sb) return void guardar();
  sb.from('junta_asistencia').insert(fila).then(({ error }) => { if (!error) salaAvisa(); });
}
/* Se llama al final de cada pintada. Dos canales posibles, nunca los dos sobre la misma junta:
   sala = la junta que tengo abierta (aparezco conectado); mira = desde la página de una academia, solo veo quién está en su junta de hoy. */
let mira = null, vivoCola = Promise.resolve();
const genteDe = canal => Object.values(canal.presenceState()).map(v => v[0]).filter(Boolean).map(x => ({ nombre: x.nombre || '', correo: x.correo || '' })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
function salaSync() { vivoCola = vivoCola.then(salaSync1).catch(() => {}); document.querySelector('.sa-dock [aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }
async function salaSync1() {
  const j = vista() === 'juntas' && selActa == null ? juntaSel() : null, id = j && !j.cerrada && !YO_REAL ? j.id : null;
  const ah = vista() === 'academias' ? acadHash() : null, jm = ah != null && sb && !YO_REAL ? S.juntas.find(x => x.academia_id === ah && juntaHoy(x)) : null, idM = jm ? jm.id : null;
  if (sala && sala.id !== id) { const c = sala.canal; sala = null; salaPend = false; if (c) await sb.removeChannel(c); }
  if (mira && mira.id !== idM) { const c = mira.canal; mira = null; if (c) await sb.removeChannel(c); }
  if (idM != null && !mira) {
    const canal = sb.channel('junta-' + idM, { config: { private: true } });
    mira = { id: idM, canal, gente: [] };
    canal.on('presence', { event: 'sync' }, () => { if (mira?.canal !== canal) return; mira.gente = genteDe(canal); miraPinta(); }).subscribe();
  }
  miraPinta();
  if (id == null || sala) return;
  const yo = yoSala();
  if (!sb) { sala = { id, canal: null, gente: [yo], estado: 'lista' }; salaAsiste(); return salaPinta(); }
  const canal = sb.channel('junta-' + id, { config: { private: true, presence: { key: yo.correo || 'sin-correo' } } });
  sala = { id, canal, gente: [], estado: 'entrando' };
  canal.on('presence', { event: 'sync' }, () => { if (sala?.canal !== canal) return; sala.gente = genteDe(canal); salaPinta(); })
    .on('broadcast', { event: 'cambio' }, salaPronto)
    .subscribe(st => { if (sala?.canal !== canal) return;
      if (st === 'SUBSCRIBED') { sala.estado = 'lista'; canal.track(yo); salaAsiste(); salaPinta(); }
      else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') { sala.estado = 'sin'; salaPinta(); } });
}
function miraPinta() {
  const el = $('sa-vivo'), n = $('sa-con'), g = mira ? mira.gente : [];
  if (el) el.innerHTML = g.length ? `<span class="sa-caras">${g.slice(0, 5).map(x => retrato(x.nombre || x.correo, 'mini')).join('')}</span><span>${g.length === 1 ? esc(g[0].nombre.split(' ')[0]) + ' está en la sala' : g.length + ' en la sala'}</span>` : '';
  if (n) { n.hidden = !g.length; n.innerHTML = `<i class="v"></i>${g.length} ${g.length === 1 ? 'conectado' : 'conectados'}`; }
}
/* junta de cierre: se arma con las tres preguntas en la minuta; los acuerdos no tienen tope */
const esCierre = j => /^cierre de semestre/i.test(j.titulo || '');
const MINUTA_CIERRE = '1. ¿Qué llegan sin saber los alumnos a nuestras materias?\n\n\n2. ¿Qué estamos repitiendo entre materias?\n\n\n3. ¿Qué entregable ya no tiene sentido?\n\n';
async function juntaCierre(ev, aid) {
  ev.preventDefault();
  const f = ev.target, a = A[aid]; if (!a || !f.fecha.value) return;
  const fila = { titulo: 'Cierre de semestre · ' + a.nombre, fecha: new Date(f.fecha.value).toISOString(), lugar: f.lugar.value.trim(), academia_id: aid, minuta: MINUTA_CIERRE };
  const j = await crear('juntas', fila); if (!j) return;
  S.juntas.push({ minuta_por: null, archivo_url: '', cerrada: false, convocada_por: YO.correo, ...fila, ...j, acuerdos: [], firmas: [], asistencia: [] }); guardar(); irJunta(j.id);
}
const escribiendo = () => { const e = document.activeElement; return !!e && $('vista').contains(e) && (e.tagName === 'TEXTAREA' || e.tagName === 'SELECT' || (e.tagName === 'INPUT' && !['checkbox', 'radio', 'file'].includes(e.type))); };
/* muchos avisos seguidos (alguien escribe la minuta) se atienden de una vez: una consulta cada 2.5 s como mucho */
function salaPronto() { if (salaPronto.t) return; salaPronto.t = setTimeout(() => { salaPronto.t = null; salaRecibe(); }, Math.max(0, 2500 - (Date.now() - (salaPronto.u || 0)))); }
async function salaRecibe() {
  salaPronto.u = Date.now();
  const id = sala?.id; if (id == null || !sb) return;
  const [ju, acu, fi, asi, li] = await Promise.all([sb.from('juntas').select('*').eq('id', id).maybeSingle(), sb.from('acuerdos').select('*').eq('junta', id).order('id'),
    sb.from('firmas').select('*').eq('junta', id).order('firmado_en'), sb.from('junta_asistencia').select('*').eq('junta', id).order('entro'), sb.from('junta_lista').select('*').eq('junta', id).order('entro')]);
  if (ju.error || acu.error || fi.error || sala?.id !== id) return;
  const i = S.juntas.findIndex(j => j.id === id);
  if (!ju.data) { if (i >= 0) S.juntas.splice(i, 1); if (selJunta === id) selJunta = null; aviso('La junta se canceló'); return pintar(); }
  const nueva = { ...ju.data, acuerdos: acu.data, firmas: fi.data, asistencia: [...(asi.error ? [] : asi.data), ...(li.error ? [] : li.data.map(x => ({ ...x, manual: true })))] };
  if (i >= 0) S.juntas[i] = nueva; else S.juntas.push(nueva);
  if (!escribiendo()) return pintar();
  /* quien está escribiendo no pierde su texto: se le actualiza la minuta si no es lo que edita, y lo demás al salir del campo */
  salaPend = true;
  const m = document.querySelector('textarea.minuta'); if (m && m !== document.activeElement) { m.value = m.defaultValue = nueva.minuta || ''; m.dataset.rev = nueva.minuta_rev || 0; delete m.dataset.guardado; }
}
addEventListener('focusout', () => setTimeout(() => { if (salaPend && !escribiendo()) { salaPend = false; pintar(); } }, 0));
/* la minuta se guarda sola mientras se escribe, para que los demás la vean avanzar */
function minutaVivo(el) {
  clearTimeout(minutaVivo.t);
  minutaVivo.t = setTimeout(() => guardarMinuta(el), 2000);
}
/* Dos personas pueden tener abierta la misma minuta. Cada guardado dice sobre qué versión escribió (minuta_rev);
   si otra persona guardó antes, la base no cambia nada y a quien llegó tarde se le avisa en vez de borrar lo ajeno. */
async function guardarMinuta(el, alSalir) {
  clearTimeout(minutaVivo.t);
  const j = juntaSel(); if (!j || j.cerrada) return;
  if (el.dataset.choque) { if (alSalir) aviso('Tu texto de la minuta no se guardó: otra persona la cambió. Vuelve a escribirlo sobre la versión actual.'); return alSalir && pintar(); }
  const texto = el.value, rev = +el.dataset.rev || 0;
  if (!sb) { if (texto !== j.minuta) { Object.assign(j, { minuta: texto, minuta_por: YO.correo || null }); guardar(); } return alSalir && pintar(); }
  if (texto !== (el.dataset.guardado ?? el.defaultValue)) {
    const { data, error } = await sb.from('juntas').update({ minuta: texto, minuta_por: YO.correo || null, minuta_rev: rev + 1 }).eq('id', j.id).eq('minuta_rev', rev).select('id');
    if (error) aviso('No se guardó: ' + error.message);
    else if (!data.length) {
      el.dataset.choque = '1'; el.classList.add('choque');
      try { await navigator.clipboard.writeText(texto); } catch (e) { /* sin permiso de portapapeles: el texto sigue en pantalla */ }
      aviso('Otra persona cambió la minuta mientras escribías. Tu texto NO se guardó: sigue aquí, cópialo antes de salir del campo.');
    } else {
      el.dataset.rev = rev + 1; el.dataset.guardado = texto;
      const k = juntaSel(); if (k && k.id === j.id) Object.assign(k, { minuta: texto, minuta_por: YO.correo || null, minuta_rev: rev + 1 });
      guardado(); salaAvisa();
    }
  }
  if (alSalir && !el.dataset.choque) pintar();
}

/* A quién le toca una junta. No hay lista capturada: sale de la academia (líder, apoyo y quienes imparten
   sus materias); una junta general convoca a todas. La asistencia queda en las firmas de la minuta. */
/* La misma persona escrita de dos maneras: «Cristobal Guerra Tamez» y «Cristobal Rodolfo Guerra Támez».
   Coinciden si todas las palabras del nombre corto están en el largo (mínimo dos). */
function mismoNombre(a, b) {
  const x = norm(a || '').split(' ').filter(Boolean), y = norm(b || '').split(' ').filter(Boolean);
  const [corto, largo] = x.length <= y.length ? [x, y] : [y, x];
  return corto.length >= 2 && corto.every(p => largo.includes(p));
}
function convocados(j) {
  const acs = j.academia_id == null ? D.academias : [A[j.academia_id]].filter(Boolean), r = [];
  const add = (nombre, correo, rol) => {
    if (!nombre && !correo) return;
    const ya = r.find(x => (correo && x.correo === correo) || (nombre && mismoNombre(x.nombre, nombre)));
    if (ya) { ya.correo = ya.correo || correo; return; }
    r.push({ nombre: nombre || correo, correo, rol });
  };
  for (const a of acs) {
    const lideres = a.lider.split(' y ').map(l => l.trim()).filter(Boolean);
    lideres.forEach(l => add(l, '', 'Líder de academia'));
    miembros(a.id).forEach(p => add(p.nombre, p.correo, 'Profesor'));
    for (const m of D.materias) if (m.academia === a.id) imparten(m.clave).forEach(x => add(x.nombre, x.correo, 'Profesor'));
    /* la lista de acceso (solo la ve Dirección) da el correo de líderes y profesores de la academia */
    const us = USUARIOS.filter(u => acadsDe(u).includes(a.id) && u.correo), ul = us.filter(u => u.rol === 'lider');
    if (lideres.length === 1 && ul.length === 1) { const l = r.find(x => x.nombre === lideres[0]); if (l && !l.correo && !r.some(x => x.correo === ul[0].correo)) l.correo = ul[0].correo; }
    else ul.forEach(u => add('', u.correo, 'Líder de academia'));
    us.filter(u => u.rol === 'profesor').forEach(u => add('', u.correo, 'Profesor'));
  }
  return r;
}
const firmo = (j, c) => j.firmas.some(f => (c.correo && f.correo === c.correo) || mismoNombre(f.nombre, c.nombre));
/* abre un correo ya redactado en el programa de correo de quien convoca; no envía nada por sí solo */
function ligaAviso(j) {
  const correos = convocados(j).map(c => c.correo).filter(Boolean);
  if (!correos.length) return '';
  const cuerpo = `${j.titulo}\n${fecha(j.fecha)}${j.lugar ? '\n' + j.lugar : ''}\n\nMinuta y acuerdos: ${location.origin}${location.pathname}#juntas`;
  return `mailto:?bcc=${encodeURIComponent(correos.join(','))}&subject=${encodeURIComponent('Junta: ' + j.titulo)}&body=${encodeURIComponent(cuerpo)}`;
}
function calendario(id) {
  const j = S.juntas.find(x => x.id === id), z = d => d.toISOString().replace(/[-:]|\.\d{3}/g, ''), ini = new Date(j.fecha);
  const e = s => String(s || '').replace(/([\;,])/g, '\\$1').replace(/\n/g, '\\n');
  descargar('junta.ics', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LDG UDEM//Academias//ES', 'BEGIN:VEVENT', `UID:junta-${j.id}@portfolioldg.com`, `DTSTAMP:${z(new Date())}`,
    `DTSTART:${z(ini)}`, `DTEND:${z(new Date(+ini + 36e5))}`, `SUMMARY:${e(j.titulo)}`, j.lugar ? `LOCATION:${e(j.lugar)}` : '', 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n'), 'text/calendar');
}

let convocando = false, juntasTab = 'agenda', selActa = null, histAcad = null, histPeriodo = '';
const cabJuntas = (extra = '') => `<div class="encabezado"><h1>Juntas</h1><div class="controles no-imprime">
  <div class="segmento">${[['agenda', 'Calendario'], ['historial', 'Historial y reporte']].map(([k, r]) => `<button class="${juntasTab === k ? 'on' : ''}" onclick="juntasTab='${k}';pintar()">${r}</button>`).join('')}</div>${extra}</div></div>`;
function vJuntas() {
  const acta = S.juntas.find(x => x.id === selActa);
  if (acta) return vActa(acta);
  const j = juntaSel();
  if (j) return vJunta(j);
  if (juntasTab === 'historial') return cabJuntas() + vHistorial();
  const acad = x => (x.academia_id == null ? 'General' : `${x.academia_id} ${esc(A[x.academia_id].nombre)}`);
  const ahora = new Date().toISOString(), soloMia = YO.rol === 'lider';
  const proximas = S.juntas.filter(x => !x.cerrada && x.fecha >= ahora).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const pasadas = S.juntas.filter(x => !proximas.includes(x)).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const firma = YO.rol !== 'escolares' ? S.juntas.filter(x => x.cerrada && !x.firmas.some(f => f.correo === YO.correo)) : [];
  const abiertos = S.juntas.filter(x => x.cerrada).flatMap(x => x.acuerdos.filter(a => !a.hecho).map(a => ({ ...a, x })));
  const liga = x => `<a href="javascript:void 0" onclick="selJunta=${x.id};pintar()">${esc(x.titulo)}</a>`;
  const hoyD = hoyISO(), abre = x => `href="javascript:void 0" onclick="selJunta=${x.id};pintar()"`;
  const rel = f => { const d = Math.round((new Date(f).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5); return d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : d > 0 ? `En ${d} días` : d === -1 ? 'Ayer' : `Hace ${-d} días`; };
  const dF = (x, cls = '') => { const f = new Date(x.fecha); return `<span class="jt-f ${cls}"><b>${f.getDate()}</b>${f.toLocaleString('es-MX', { month: 'short' }).replace('.', '')}</span>`; };
  const cuando = x => { const f = new Date(x.fecha); return `${f.toLocaleString('es-MX', { weekday: 'long' })} · ${f.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}${x.lugar ? ' · ' + esc(x.lugar) : ''}`; };
  const acadN = x => (x.academia_id == null ? 'Todas las academias' : esc(A[x.academia_id]?.nombre || ''));
  const sinCerrar = pasadas.filter(x => !x.cerrada).length, vencidos = abiertos.filter(a => a.fecha_limite && a.fecha_limite < hoyD).length;
  const dato = (n, t, tono = '') => `<div class="pn-dato ${tono}"><b data-cuenta="${n}">${n}</b><span>${t}</span></div>`;
  /* cada junta es un renglón que se abre: el día manda, luego el asunto, cuándo y dónde, y a qué academia toca */
  const renglon = (x, pasada) => `<li><a class="jt-it ${pasada ? 'pasada' : ''}" ${abre(x)}>${dF(x)}<span class="jt-t"><b>${esc(x.titulo)}</b><span>${pasada ? fecha(x.fecha) + (x.lugar ? ' · ' + esc(x.lugar) : '') : cuando(x)}</span></span>
    <span class="pn-chips"><i>${acadN(x)}</i>${pasada ? `<i class="${x.cerrada ? '' : 'toca'}">${estadoJunta(x)}</i>${x.acuerdos.length ? `<i>${x.acuerdos.length} ${x.acuerdos.length === 1 ? 'acuerdo' : 'acuerdos'}</i>` : ''}` : `<i class="toca">${rel(x.fecha)}</i>`}</span>${ico('flecha')}</a></li>`;
  const prox = proximas[0];
  const lado = (firma.length ? `<div class="pn-w"><div class="pn-w-c"><div><h3>Por firmar</h3><p>Minutas cerradas que esperan tu firma</p></div><span class="pn-pct">${firma.length}</span></div>
      <ul class="jt-mini">${firma.map(x => `<li><a ${abre(x)}><b>${esc(x.titulo)}</b><span>Junta del ${fecha(x.fecha, false)}</span></a></li>`).join('')}</ul></div>` : '')
    + (abiertos.length ? `<div class="pn-w"><div class="pn-w-c"><div><h3>Acuerdos abiertos</h3><p>${vencidos ? `${vencidos} ${vencidos === 1 ? 'vencido' : 'vencidos'}` : 'Ninguno vencido'}</p></div><span class="pn-pct">${abiertos.length}</span></div>
      <ul class="jt-mini">${abiertos.map(a => { const tarde = a.fecha_limite && a.fecha_limite < hoyD; return `<li><a ${abre(a.x)}><b>${esc(a.texto)}</b><span class="${tarde ? 'falta' : ''}">${[a.responsable ? esc(a.responsable) : '', a.fecha_limite ? (tarde ? 'Venció el ' : 'Para el ') + fecha(a.fecha_limite + 'T12:00', false) : 'Sin fecha', esc(a.x.titulo)].filter(Boolean).join(' · ')}</span></a></li>`; }).join('')}</ul></div>` : '');
  return `${cabJuntas(puedeConvocar() && !convocando ? `<button onclick="convocando=true;pintar()">Convocar junta</button>` : '')}
  ${puedeConvocar() && convocando ? `<form class="bloque convoca jt-form" onsubmit="convocando=false;convocar(event)"><h2>Convocar junta</h2>
    <label class="campo"><span>Asunto</span><input type="text" name="titulo" required></label>
    <label class="campo"><span>Fecha y hora</span><input type="datetime-local" name="fecha" required></label>
    <label class="campo"><span>Lugar o liga</span><input type="text" name="lugar"></label>
    <label class="campo"><span>Academia</span><select name="academia">${soloMia ? misAcad().map(id => `<option value="${id}">${id} ${esc(A[id]?.nombre || '')}</option>`).join('') : opcionesAcad('', 'General: todas las academias')}</select></label>
    <div class="controles" style="margin-top:18px"><button>Convocar</button><button type="button" class="suave" onclick="convocando=false;pintar()">Cancelar</button></div></form>` : ''}
  <section class="jts">
    <div class="pn-datos jt-datos">${dato(proximas.length, 'Convocadas')}${dato(firma.length, 'Por firmar', firma.length ? 'toca' : '')}${dato(abiertos.length, vencidos ? `Acuerdos abiertos · ${vencidos} ${vencidos === 1 ? 'vencido' : 'vencidos'}` : 'Acuerdos abiertos', vencidos ? 'tarde' : '')}${dato(sinCerrar, 'Minutas sin cerrar', sinCerrar ? 'toca' : '')}</div>
    ${prox ? `<a class="jt-hero" ${abre(prox)}>${dF(prox, 'grande')}<span class="jt-hero-t"><small>Próxima junta · ${rel(prox.fecha)}</small><b>${esc(prox.titulo)}</b><span>${cuando(prox)}</span></span><span class="jt-hero-a"><i>${acadN(prox)}</i><span class="jt-abrir">Abrir${ico('flecha')}</span></span></a>`
      : `<p class="jt-vacio">No hay juntas convocadas.${puedeConvocar() ? ' Usa «Convocar junta» para agendar la siguiente.' : ''}</p>`}
    <div class="jt-g ${lado ? '' : 'sola'}"><div class="jt-izq">
      ${proximas.length > 1 ? `<div><h2 class="jt-h">Después <span>${proximas.length - 1}</span></h2><ul class="jt-ul">${proximas.slice(1).map(x => renglon(x, false)).join('')}</ul></div>` : ''}
      ${pasadas.length ? `<div><h2 class="jt-h">Anteriores <span>${pasadas.length}</span></h2><ul class="jt-ul">${pasadas.map(x => renglon(x, true)).join('')}</ul></div>` : ''}
    </div>${lado ? `<aside class="pn-der">${lado}</aside>` : ''}</div>
  </section>`;
}
/* ---------- acta: el documento de la junta ---------- */
/* No es un archivo aparte: se arma cada vez con lo que quedó registrado (minuta, acuerdos, firmas).
   Una minuta cerrada ya no se edita; si se reabre, las firmas se borran y hay que volver a firmar. */
const nomAcad = j => (j.academia_id == null ? 'Junta general de academias' : 'Academia ' + (A[j.academia_id]?.nombre || ''));
const folio = j => 'J-' + String(j.id).padStart(4, '0');
function vActa(j) {
  const cs = convocados(j), faltan = cs.filter(c => !firmo(j, c));
  return `<p class="volver no-imprime"><a href="javascript:void 0" onclick="selActa=null;selJunta=${j.id};pintar()">← ${esc(j.titulo)}</a></p>
  <div class="controles no-imprime" style="margin:22px 0"><button onclick="print()">Imprimir o guardar en PDF</button></div>
  <article class="acta">
    <header class="acta-firma"><img class="pleca-a" src="/assets/udem-tag.png" alt="UDEM" width="96" height="48"></header>
    <h1>Acta de junta</h1>
    <p class="de">${esc(nomAcad(j))}${j.cerrada ? '' : ' · <b class="pend">Borrador: la minuta no está cerrada</b>'}</p>
    <dl class="datos"><div><dt>Asunto</dt><dd>${esc(j.titulo)}</dd></div><div><dt>Fecha</dt><dd>${fecha(j.fecha)}</dd></div>${j.lugar ? `<div><dt>Lugar</dt><dd>${esc(j.lugar)}</dd></div>` : ''}
      ${j.convocada_por ? `<div><dt>Convoca</dt><dd>${esc(j.convocada_por)}</dd></div>` : ''}<div><dt>Folio</dt><dd>${folio(j)}</dd></div></dl>
    <h2>Minuta</h2>
    ${j.minuta ? `<p class="texto">${esc(j.minuta)}</p>` : '<p class="gris">Sin minuta</p>'}
    ${j.academia_id != null && A[j.academia_id] ? `<p class="chico">Archivo de la academia: <a href="#muro/${j.academia_id}">trabajos subidos${juTrab(j.academia_id)}</a> · <a href="#revista/${j.academia_id}">memoria del semestre</a></p>` : ''}
    ${/^https?:\/\//i.test(j.archivo_url || '') ? `<p class="chico">Anexo: <a href="${esc(j.archivo_url)}" target="_blank" rel="noopener">${esc(j.archivo_url)}</a></p>` : ''}
    <h2>Acuerdos</h2>
    ${j.acuerdos.length ? `<table class="compacta"><thead><tr><th>Acuerdo</th><th>Responsable</th><th>Fecha límite</th><th>Estado</th></tr></thead><tbody>${j.acuerdos.map(a => `<tr><td>${esc(a.texto)}</td><td>${esc(a.responsable || '—')}</td><td>${a.fecha_limite ? fecha(a.fecha_limite + 'T12:00', false) : '—'}</td><td>${a.hecho ? 'Cumplido' : 'Abierto'}</td></tr>`).join('')}</tbody></table>` : '<p class="gris">Ninguno</p>'}
    ${(j.asistencia || []).length ? `<h2>Asistencia</h2><table class="compacta"><thead><tr><th>Nombre</th><th>Cuenta</th><th>Registro</th></tr></thead><tbody>${j.asistencia.map(x => `<tr><td>${esc(x.nombre || '—')}</td><td>${esc(x.correo || '')}</td><td>${x.manual ? 'Lista' + (x.por ? ' · ' + esc(x.por) : '') : 'Entró ' + fecha(x.entro)}</td></tr>`).join('')}</tbody></table>` : ''}
    <h2>Firmas</h2>
    ${j.firmas.length ? `<table class="compacta"><thead><tr><th>Nombre</th><th>Cuenta</th><th>Firmó</th></tr></thead><tbody>${j.firmas.map(f => `<tr><td>${esc(f.nombre || '—')}</td><td>${esc(f.correo || '')}</td><td>${fecha(f.firmado_en)}</td></tr>`).join('')}</tbody></table>` : '<p class="gris">Nadie ha firmado</p>'}
    ${j.cerrada && faltan.length ? `<p class="chico gris" style="margin-top:10px">Sin firmar: ${esc(faltan.map(c => c.nombre).join(', '))}</p>` : ''}
    <p class="pie">Acta generada en la plataforma de Academias el ${fecha(new Date().toISOString(), false)}. Cada firma queda registrada con la sesión de quien firma y la hora en que lo hizo.</p>
    <footer class="acta-firma acta-pie"><span class="acta-logos"><img class="ldg" src="/assets/ldg-udem.png" alt="Licenciatura en Diseño Gráfico · UDEM" width="74" height="44"><img src="/assets/ead-negro.svg" alt="Escuela de Arte y Diseño · Universidad de Monterrey" width="90" height="44"></span></footer>
  </article>`;
}

/* ---------- historial y reporte ---------- */
const periodoDe = f => { const d = new Date(f), m = d.getMonth(); return (m < 5 ? 'Primavera' : m < 7 ? 'Verano' : 'Otoño') + ' ' + d.getFullYear(); };
const celebradas = () => { const ahora = new Date().toISOString(); return S.juntas.filter(j => j.cerrada || j.fecha < ahora); };
function historial() {
  return celebradas().filter(j => (histAcad === '' || (histAcad === 'g' ? j.academia_id == null : String(j.academia_id) === histAcad))
    && (!histPeriodo || periodoDe(j.fecha) === histPeriodo)).sort((a, b) => b.fecha.localeCompare(a.fecha));
}
function vHistorial() {
  if (histAcad === null) histAcad = YO.rol === 'lider' && YO.academia != null ? String(YO.academia) : '';   // un líder abre en su academia
  const periodos = [...new Set(celebradas().sort((a, b) => b.fecha.localeCompare(a.fecha)).map(j => periodoDe(j.fecha)))];
  if (histPeriodo && !periodos.includes(histPeriodo)) histPeriodo = '';
  const js = historial(), acs = js.flatMap(j => j.acuerdos), hechos = acs.filter(a => a.hecho).length;
  const titulo = (histAcad === '' ? 'Todas las academias' : histAcad === 'g' ? 'Juntas generales' : 'Academia ' + (A[histAcad]?.nombre || '')) + (histPeriodo ? ' · ' + histPeriodo : '');
  const dato = (r, n) => `<div><dt>${r}</dt><dd>${n}</dd></div>`;
  return `<div class="controles no-imprime" style="margin-bottom:26px">
    <select aria-label="Academia" onchange="histAcad=this.value;pintar()"><option value="">Todas las academias</option><option value="g" ${histAcad === 'g' ? 'selected' : ''}>Juntas generales</option>${D.academias.map(a => `<option value="${a.id}" ${histAcad === String(a.id) ? 'selected' : ''}>${a.id} ${esc(a.nombre)}</option>`).join('')}</select>
    <select aria-label="Periodo" onchange="histPeriodo=this.value;pintar()"><option value="">Todos los periodos</option>${periodos.map(x => `<option ${x === histPeriodo ? 'selected' : ''}>${x}</option>`).join('')}</select>
    <button class="suave" onclick="print()">Imprimir o guardar en PDF</button><button class="suave" onclick="reporteCSV()">Descargar CSV</button></div>
  <section class="reporte">
    <p class="sobre solo-impreso">Licenciatura en Diseño Gráfico · Universidad de Monterrey · Reporte de juntas</p>
    <h2 class="rep-titulo">${esc(titulo)}</h2>
    <dl class="datos">${dato('Juntas', js.length)}${dato('Actas cerradas', js.filter(j => j.cerrada).length)}${dato('Acuerdos', acs.length)}${dato('Cumplidos', hechos)}${dato('Abiertos', acs.length - hechos)}</dl>
    ${js.length ? js.map(j => `<article class="hist">
      <p class="sobre">${fecha(j.fecha)} · ${esc(nomAcad(j))} · ${estadoJunta(j)}</p>
      <h3><a href="javascript:void 0" onclick="selJunta=${j.id};scrollTo(0,0);pintar()">${esc(j.titulo)}</a></h3>
      ${j.minuta ? `<p class="texto">${esc(j.minuta)}</p>` : '<p class="gris">Sin minuta</p>'}
      ${j.acuerdos.length ? `<ul class="acuerdos">${j.acuerdos.map(a => `<li class="${a.hecho ? 'hecho' : ''}"><b>${a.hecho ? 'Cumplido' : 'Abierto'}</b> ${esc(a.texto)}<span class="clave">${a.responsable ? esc(a.responsable) : 'Sin responsable'}${a.fecha_limite ? ' · para el ' + fecha(a.fecha_limite + 'T12:00', false) : ''}</span></li>`).join('')}</ul>` : ''}
      <p class="chico no-imprime"><a href="javascript:void 0" onclick="selActa=${j.id};scrollTo(0,0);pintar()">${j.cerrada ? 'Ver acta' : 'Ver borrador del acta'}</a></p>
    </article>`).join('') : '<p class="gris" style="margin-top:26px">Ninguna junta en este filtro</p>'}
  </section>`;
}
function reporteCSV() {
  const enc = ['Folio', 'Fecha', 'Periodo', 'Academia', 'Junta', 'Estado', 'Firmas', 'Acuerdo', 'Responsable', 'Fecha límite', 'Cumplido'];
  const filas = historial().flatMap(j => { const base = [folio(j), fecha(j.fecha), periodoDe(j.fecha), nomAcad(j), j.titulo, estadoJunta(j), j.firmas.length];
    return j.acuerdos.length ? j.acuerdos.map(a => [...base, a.texto, a.responsable, a.fecha_limite || '', a.hecho ? 'Sí' : 'No']) : [[...base, '', '', '', '']]; });
  csv('reporte-juntas.csv', [enc, ...filas]);
}

function vJunta(j) {
  const abre = puedeMinuta(j), firme = j.firmas.some(f => f.correo === YO.correo);
  const cs = convocados(j), correoAviso = ligaAviso(j), futura = !j.cerrada && j.fecha >= new Date().toISOString();
  return `<p class="volver"><a href="javascript:void 0" onclick="selJunta=null;pintar()">← Juntas</a></p>
  <div class="encabezado"><h1>${esc(j.titulo)}</h1><span class="gris">${estadoJunta(j)}</span></div>
  <dl class="datos"><div><dt>Fecha</dt><dd>${fecha(j.fecha)}</dd></div><div><dt>Academia</dt><dd>${j.academia_id == null ? 'General' : esc(A[j.academia_id].nombre)}</dd></div>
    ${j.lugar ? `<div><dt>Lugar</dt><dd>${esc(j.lugar)}</dd></div>` : ''}${j.convocada_por ? `<div><dt>Convoca</dt><dd>${esc(j.convocada_por)}</dd></div>` : ''}</dl>
  ${futura ? `<div class="controles" style="margin-top:16px"><button class="suave" onclick="calendario(${j.id})">Agregar al calendario</button>${correoAviso && puedeConvocar() ? `<a class="boton" href="${esc(correoAviso)}">Avisar por correo</a>` : ''}</div>` : ''}
  ${salaHtml(j)}
  <div class="dos" style="margin-top:28px">
  <section class="bloque"><h2>Minuta ${j.minuta_por ? `<span class="gris">${esc(j.minuta_por)}</span>` : ''}</h2>
    <textarea class="minuta" ${no(abre)} placeholder="${abre ? 'Lo que se trató' : 'Sin minuta'}" data-rev="${j.minuta_rev || 0}" oninput="minutaVivo(this)" onchange="guardarMinuta(this,true)">${esc(j.minuta)}</textarea>
    ${j.academia_id != null && A[j.academia_id] ? `<div class="campo ju-arch"><span>Archivo de la academia</span><div class="ju-ligas"><a class="boton suave" href="#muro/${j.academia_id}">Trabajos subidos${juTrab(j.academia_id)}</a><a class="boton suave" href="#revista/${j.academia_id}">Memoria del semestre</a></div></div>` : ''}
    <div class="campo"><span>${j.academia_id != null ? 'Anexo, si hace falta' : 'Archivo o acta'}</span>${abre ? `<input type="text" placeholder="Liga a Drive" value="${esc(j.archivo_url)}" onchange="setJunta('archivo_url',this.value.trim())">` : /^https?:\/\//i.test(j.archivo_url) ? `<a href="${esc(j.archivo_url)}" target="_blank" rel="noopener">Abrir</a>` : '<span class="gris">—</span>'}</div>
    <div class="controles" style="margin-top:18px">
      ${abre ? `<button onclick="cerrarMinuta()">Cerrar minuta para firma</button>` : ''}
      <button class="suave" onclick="selActa=${j.id};scrollTo(0,0);pintar()">${j.cerrada ? 'Ver acta' : 'Ver borrador del acta'}</button>
      ${j.cerrada && puedeReabrir(j) ? `<button class="suave" onclick="setJunta('cerrada',false)">Reabrir</button>` : ''}
      ${!j.cerrada && puedeReabrir(j) ? `<button class="suave" onclick="cancelarJunta()">Cancelar junta</button>` : ''}
      ${j.cerrada && esDireccion() ? `<button class="suave" onclick="cancelarJunta()">Borrar junta</button>` : ''}
    </div>
  </section>
  <section class="bloque"><h2>Acuerdos <span class="gris">${j.acuerdos.length}</span></h2>
    ${j.acuerdos.length ? `<table class="compacta"><tbody>${j.acuerdos.map(a => `<tr><td style="width:28px"><input type="checkbox" ${a.hecho ? 'checked' : ''} ${no(abre || puedeReabrir(j) || YO.rol === 'lider')} onchange="setAcuerdo(${a.id},this.checked)" aria-label="Cumplido"></td>
      <td class="${a.hecho ? 'hecho' : ''}">${esc(a.texto)}<span class="clave">${a.responsable ? esc(a.responsable) : 'Sin responsable'}${a.fecha_limite ? ' · para el ' + fecha(a.fecha_limite + 'T12:00', false) : ''}</span>${acuEtiq(a)}</td>
      <td class="num">${abre ? `<button class="suave mini" onclick="quitarAcuerdo(${a.id})">Quitar</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="gris">Ninguno</p>'}
    ${abre ? `<form class="alta" style="margin-top:14px" onsubmit="addAcuerdo(event)"><input type="text" name="texto" required placeholder="Acuerdo" style="flex:1"><input type="text" name="responsable" placeholder="Responsable"><input type="date" name="limite" aria-label="Fecha límite">${acuCampos(j)}<button>Agregar</button></form>` : ''}
    ${j.cerrada ? `<h2 style="margin-top:28px">Firmas <span class="gris">${j.firmas.length}</span></h2>
      ${j.firmas.length ? `<ul class="lista firmas-l">${j.firmas.map(f => `<li>${insignia(retrato(f.nombre || f.correo || '', 'mini'))}<span>${esc(f.nombre || f.correo || '')}<span class="clave">${f.nombre ? esc(f.correo || '') + ' · ' : ''}${fecha(f.firmado_en)}</span></span></li>`).join('')}</ul>` : '<p class="gris">Nadie ha firmado</p>'}
      ${!firme && YO.rol !== 'escolares' ? `<button style="margin-top:14px" onclick="firmar()">Firmar minuta</button>` : ''}` : ''}
    <h2 style="margin-top:28px">Convocados <span class="gris">${cs.length}</span></h2>
    ${cs.length ? `<ul class="filas">${cs.map(c => `<li data-conv="${esc(c.nombre)}" data-correo="${esc(c.correo || '')}" class="${enSala(j, c) ? 'en-sala' : ''}"><span>${esc(nc(c.nombre))}<span class="clave">${esc(c.rol)}${c.correo && c.correo !== c.nombre ? ' · ' + esc(c.correo) : ''}</span></span><span class="chico conv-e"><i class="punto">En la sala</i>${j.cerrada ? `<span class="${firmo(j, c) ? '' : 'gris'}">${firmo(j, c) ? 'Firmó' : 'Sin firmar'}</span>` : asisCelda(j, c)}</span></li>`).join('')}</ul>` : '<p class="gris">Sin líder ni profesores registrados en esta academia</p>'}
  </section></div>`;
}

/* ---------- alumno por semestre ---------- */
function vAlumno() {
  const ms = mats(planAlumno).filter(m => m.semestre != null), sems = [...new Set(ms.map(m => m.semestre))].sort((a, b) => a - b);
  const li = xs => xs.length ? `<ul>${xs.join('')}</ul>` : '<p class="gris chico">Sin perfiles capturados</p>';
  return `<div class="encabezado"><h1>Alumno por semestre</h1><div class="controles"><select onchange="planAlumno=this.value;pintar()">${[LDVN, LDG].map(p => `<option ${p === planAlumno ? 'selected' : ''}>${p}</option>`).join('')}</select></div></div>` +
    sems.map(s => {
      const cursa = ms.filter(m => m.semestre === s);
      const llega = [...new Set(ms.filter(m => m.semestre < s).flatMap(m => perfil(m.clave).salida))];
      const piden = cursa.flatMap(m => perfil(m.clave).entrada.map(h => ({ h, c: m.clave })));
      return `<section class="semestre"><div class="nsem">${s}</div>
        <div><h3>Llega sabiendo</h3>${s === sems[0] ? '<p class="gris chico">Perfil de ingreso</p>' : li(llega.map(h => `<li>${esc(h)}</li>`))}</div>
        <div><h3>Le piden</h3>${li(piden.map(x => `<li class="${llega.some(l => norm(l) === norm(x.h)) ? '' : 'falta'}">${esc(x.h)} <span class="gris">${x.c}</span></li>`))}</div>
        <div><h3>Cursa</h3><ul>${cursa.map(m => `<li><a href="javascript:abrir('${m.clave}')">${esc(m.nombre)}</a></li>`).join('')}</ul></div></section>`;
    }).join('');
}

/* ---------- academias ---------- */
const DICTAMENES = ['Se mantiene', 'Se fusiona', 'Se redefine', 'Nueva'];
const abiertas = new Set();
function vDictamen() {
  const dec = alertas().filter(a => a.grupo === 'decidir');
  return `<div class="encabezado"><h1>Continuidad y dictamen</h1></div>
  <p class="ayuda">Continuidad: qué parte de las materias 2021 de cada academia tiene equivalente en LDVN. Dictamen: qué pasa con la academia en el plan nuevo.</p>
  <div class="acads"><div class="acad-cab"><span>Academia</span><span>Líder</span><span>Materias 2021</span><span>Con equivalente en LDVN<span class="escala"><i>0</i><i style="left:60%">60</i><i style="left:100%">100 %</i></span></span><span>Dictamen</span></div>` + D.academias.map(a => {
    const c = continuidad(a.id), m21 = mats(LDG).filter(m => m.academia === a.id), mvn = mats(LDVN).filter(m => academiaDe(m) === a.id);
    const conEq = new Set(m21.map(m => eqDe(m.clave)?.a).filter(Boolean)), suma = mvn.filter(m => !conEq.has(m.clave)), n = dec.filter(x => x.academia === a.id).length;
    return `<details class="acad" ${abiertas.has(a.id) ? 'open' : ''} ontoggle="this.open?abiertas.add(${a.id}):abiertas.delete(${a.id})">
      <summary><span><b>${a.id} ${esc(a.nombre)}</b></span><span>${esc(lideresDe(a).map(nc).join(' y '))}</span>
        <span>${c ? `<span class="unidades">${['Directa', 'Parcial', 'Sin equivalencia'].map(t => `<i class="u ${claseTipo(t)}" title="${t}"></i>`.repeat(m21.filter(m => eqDe(m.clave).tipo === t).length)).join('')}</span>` : '<span class="gris">Sin plan analítico</span>'}</span>
        <span>${barraCont(c)}</span><span class="${S.dictamen[a.id] ? '' : 'gris'}">${S.dictamen[a.id] || 'Por definir'}</span></summary>
      <div class="acad-det">
        <div>${m21.length || suma.length ? `<table class="compacta"><thead><tr><th>LDG 2021</th><th>Equivalencia</th><th>LDVN 2027</th></tr></thead><tbody>
          ${m21.map(m => { const e = eqDe(m.clave); return `<tr><td>${m.clave} ${enlaceMat(m.clave)}</td><td><span class="tipo ${claseTipo(e.tipo)}">${e.tipo}</span> ${tira(e.cubiertas, e.total)}</td><td>${e.a ? `${e.a} ${enlaceMat(e.a)}` : '<span class="gris">—</span>'}</td></tr>`; }).join('')}
          ${suma.map(m => `<tr><td><span class="gris">—</span></td><td><span class="tipo ${claseTipo(tipoDe(m))}">${tipoDe(m) === 'Pendiente' ? 'Sin medir' : tipoDe(m)}</span></td><td>${m.clave} ${enlaceMat(m.clave)}</td></tr>`).join('')}
          </tbody></table>` : '<p class="gris">Sin materias cargadas</p>'}</div>
        <div>${(eq => eq.length ? `<p class="chico gris">Imparten: ${esc(eq.join(', '))}</p>` : '')([...new Set([...m21, ...mvn].flatMap(m => (S.imparte[m.clave] || []).map(x => x.nombre || x.correo)))])}<p class="chico" style="margin-top:8px">${esc(a.lectura)}</p>
          <div class="campo"><span>Dictamen</span><select ${no(esDireccion())} onchange="setDictamen(${a.id},this.value)"><option value="">Por definir</option>${DICTAMENES.map(d => `<option ${S.dictamen[a.id] === d ? 'selected' : ''}>${d}</option>`).join('')}</select></div>
          <div class="campo"><span>Líder propuesto</span><input type="text" ${no(esDireccion())} placeholder="Por definir" value="${esc(S.liderPropuesto[a.id] || '')}" onchange="setLiderPropuesto(${a.id},this.value)"></div>
          ${n ? `<p class="chico" style="margin-top:12px"><a href="#alertas" onclick="filtroGrupo='decidir';filtroRegla=''" class="pend">${n} por decidir</a></p>` : ''}</div>
      </div></details>`;
  }).join('') + '</div>';
}

/* ---------- equivalencias ---------- */
let filtroTipo = '';
function vEquivalencias() {
  const cuenta = t => D.equivalencias.filter(e => e.tipo === t).length;
  const nuevas = mats(LDVN).filter(m => !eqHacia(m.clave).length);
  const chip2 = (v, t, n) => `<button class="${filtroTipo === v ? 'on' : ''}" onclick="filtroTipo='${v}';pintar()">${t}<b>${n}</b></button>`;
  const fila = e => `<tr class="fila" onclick="abrir('${e.de}')"><td><span class="clave">${e.de}</span>${esc(M[e.de].nombre)}</td>
    <td>${e.a ? `<span class="clave">${e.a}</span>${esc(M[e.a].nombre)}${e.relacion && e.relacion !== '1:1' ? `<span class="clave">junto con ${esc(e.relacion.replace('N:1 con ', ''))}</span>` : ''}` : '<span class="gris">—</span>'}</td>
    <td><span class="tipo ${claseTipo(e.tipo)}">${e.tipo}</span></td>
    <td class="num">${e.total ? `${tira(e.cubiertas, e.total)}<span class="clave">${e.cubiertas} de ${e.total} · ${pct(e)} %</span>` : '—'}</td>
    <td class="chico">${esc(e.evidencia)}${e.pendiente ? `<span class="clave">${esc(e.pendiente)}</span>` : ''}</td></tr>`;
  return `<div class="encabezado"><h1>Equivalencias</h1><div class="segmento">${chip2('', 'Todas', D.equivalencias.length)}${['Directa', 'Parcial', 'Sin equivalencia'].map(t => chip2(t, t, cuenta(t))).join('')}</div></div>
  <table class="eqs"><thead><tr><th>LDG 2021</th><th>LDVN 2027</th><th>Equivalencia</th><th>Unidades 2021 cubiertas</th><th>Evidencia</th></tr></thead>
  ${D.academias.map(a => { const fs = D.equivalencias.filter(e => M[e.de].academia === a.id && (!filtroTipo || e.tipo === filtroTipo));
    return fs.length ? `<tbody><tr class="grupo-fila"><th colspan="5">${a.id} ${esc(a.nombre)}</th></tr>${fs.map(fila).join('')}</tbody>` : ''; }).join('')}
  ${!filtroTipo && nuevas.length ? `<tbody><tr class="grupo-fila"><th colspan="5">LDVN sin antecedente comparado</th></tr>${nuevas.map(m => `<tr class="fila" onclick="abrir('${m.clave}')"><td><span class="gris">—</span></td><td><span class="clave">${m.clave}</span>${esc(m.nombre)}</td><td><span class="tipo ${claseTipo(tipoDe(m))}">${tipoDe(m) === 'Pendiente' ? 'Sin medir' : tipoDe(m)}</span></td><td>—</td><td class="chico">${esc(D.sinMedir[m.clave] || 'Sin antecedente en el plan 2021')}</td></tr>`).join('')}</tbody>` : ''}
  </table>`;
}

/* ---------- alertas ---------- */
const GRUPOS = { decidir: 'Por decidir', capturar: 'Por capturar', fuente: 'Por revisar en la fuente' };
let filtroGrupo = 'decidir';
function vAlertas() {
  const todas = alertas(), delGrupo = todas.filter(a => a.grupo === filtroGrupo), reglas = {};
  for (const a of delGrupo) reglas[a.regla] = (reglas[a.regla] || 0) + 1;
  if (filtroRegla && !reglas[filtroRegla]) filtroRegla = '';
  const ver = delGrupo.filter(a => !filtroRegla || a.regla === filtroRegla);
  const grupos = [...D.academias.map(a => [a.id, a.id + ' ' + a.nombre]), [null, 'General']];
  return `<div class="encabezado"><h1>Alertas</h1><div class="segmento">${Object.entries(GRUPOS).map(([k, t]) => `<button class="${filtroGrupo === k ? 'on' : ''}" onclick="filtroGrupo='${k}';filtroRegla='';pintar()">${t}<b>${todas.filter(a => a.grupo === k).length}</b></button>`).join('')}</div></div>
  <p class="ayuda">${{ decidir: 'Puntos que piden una decisión de la Dirección o del líder de academia.', capturar: 'Datos que falta llenar en la ficha de cada materia.', fuente: 'Puntos que se resuelven consultando el plan analítico o el programa.' }[filtroGrupo]}</p>
  ${Object.keys(reglas).length > 1 ? `<div class="reglas"><button class="${filtroRegla ? '' : 'on'}" onclick="filtroRegla='';pintar()">Todas</button>${Object.entries(reglas).map(([r, n]) => `<button class="${filtroRegla === r ? 'on' : ''}" onclick="filtroRegla=this.dataset.r;pintar()" data-r="${esc(r)}">${esc(r)}<b>${n}</b></button>`).join('')}</div>` : ''}
  ${ver.length ? '' : '<p class="gris">Nada pendiente</p>'}` +
    grupos.map(([id, nombre]) => {
      const xs = ver.filter(a => a.academia === id);
      return xs.length ? `<section class="grupo"><h2>${esc(nombre)} <span class="gris">${xs.length}</span></h2><table class="compacta"><tbody>${xs.map(a => `<tr><td class="regla">${esc(a.regla)}</td>
        <td>${a.clave ? `${a.clave} ${enlaceMat(a.clave)} · ` : ''}${esc(a.texto)}</td>
        <td class="resp"><input type="text" ${no(puedeResponsable())} placeholder="Responsable" value="${esc(S.responsable[a.id] || '')}" data-id="${esc(a.id)}" onchange="setResponsable(this.dataset.id,this.value)"></td></tr>`).join('')}</tbody></table></section>` : '';
    }).join('');
}

/* ---------- exportes ---------- */
function csv(nombre, filas) {
  const t = filas.map(f => f.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  descargar(nombre, '\ufeff' + t, 'text/csv;charset=utf-8');
}
function descargar(nombre, texto, tipo) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texto], { type: tipo })); a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function tablaSEP() {
  const enc = ['Clave 2021', 'Asignatura LDG 2021', 'Semestre 2021', 'Créditos 2021', 'Horas 2021', 'Clave LDVN', 'Asignatura LDVN 2027', 'Semestre LDVN', 'Créditos LDVN', 'Horas LDVN', 'Tipo de equivalencia', 'Unidades 2021 cubiertas', '% de coincidencia', 'Relación', 'Acredita', 'Evidencia', 'Pendiente', 'Plan analítico 2021', 'Programa LDVN'];
  const f = D.equivalencias.map(e => { const o = M[e.de], d = e.a ? M[e.a] : {};
    return [o.clave, o.nombre, o.semestre, o.creditos, o.horas, d.clave, d.nombre, d.semestre, d.creditos, d.horas, e.tipo, e.total ? `${e.cubiertas} de ${e.total}` : '', pct(e), e.relacion, e.a && e.relacion !== '1:1' ? (S.acredita[e.a] || 'Por decidir') : '', e.evidencia, e.pendiente, o.fuente, d.fuente]; });
  for (const m of mats(LDVN)) if (!eqHacia(m.clave).length)
    f.push(['', '', '', '', '', m.clave, m.nombre, m.semestre, m.creditos, m.horas, tipoDe(m), '', '', '', '', D.sinMedir[m.clave] || 'Sin antecedente en el plan 2021', '', '', m.fuente]);
  csv('tabla-equivalencias-LDG2021-LDVN2027.csv', [enc, ...f]);
}
function matrizLideres() {
  const enc = ['Academia 2025', 'Líder', 'Apoyo', 'Materias LDG 2021', 'Materias LDVN 2027', 'Directas', 'Parciales', 'Sin equivalencia', 'Continuidad %', 'Lectura', 'Dictamen', 'Líder propuesto'];
  const lista = ms => ms.map(m => `${m.clave} ${m.nombre}`).join('; ');
  csv('matriz-academias-lideres.csv', [enc, ...D.academias.map(a => { const c = continuidad(a.id);
    return [`${a.id} ${a.nombre}`, a.lider, a.apoyo.join(', '), lista(mats(LDG).filter(m => m.academia === a.id)), lista(mats(LDVN).filter(m => academiaDe(m) === a.id)),
      c ? c.d : 'Pendiente', c ? c.p : 'Pendiente', c ? c.s : 'Pendiente', c ? c.pct : 'Pendiente', a.lectura, S.dictamen[a.id] || 'Por definir', S.liderPropuesto[a.id] || 'Por definir']; })]);
}
function alertasCSV() {
  csv('alertas.csv', [['Academia', 'Regla', 'Clave', 'Materia', 'Alerta', 'Responsable'], ...alertas().map(a => [a.academia != null ? `${a.academia} ${A[a.academia].nombre}` : 'General', a.regla, a.clave, a.clave ? M[a.clave].nombre : '', a.texto, S.responsable[a.id] || ''])]);
}
function importar(input) {
  const r = new FileReader();
  r.onload = () => { try { localStorage.setItem(LS, JSON.stringify(Object.assign(structuredClone(VACIO), JSON.parse(r.result)))); cargarLocal(); pintar(); } catch { aviso('El archivo no es un respaldo válido'); } };
  if (input.files[0]) r.readAsText(input.files[0]);
}
function vExportes() {
  const t = (titulo, detalle, boton) => `<article class="tarjeta"><h2>${titulo}</h2><p class="gris chico">${detalle}</p>${boton}</article>`;
  return `<div class="encabezado"><h1>Exportes</h1></div><div class="exportes">
    ${t('Tabla de equivalencias', `${D.equivalencias.length} materias 2021 y ${mats(LDVN).filter(m => !eqHacia(m.clave).length).length} LDVN sin antecedente · CSV`, '<button onclick="tablaSEP()">Descargar</button>')}
    ${t('Matriz de academias y líderes', `${D.academias.length} academias · CSV`, '<button onclick="matrizLideres()">Descargar</button>')}
    ${t('Alertas', `${alertas().length} abiertas · CSV`, '<button onclick="alertasCSV()">Descargar</button>')}
    ${sb ? '' : t('Capturas', 'Perfiles, entregables, candados, dictámenes y responsables · JSON', `<div class="controles"><button onclick="descargar('capturas-ldvn.json',JSON.stringify(S,null,1),'application/json')">Respaldar</button><label><input type="file" accept=".json" hidden onchange="importar(this)"><span style="cursor:pointer;text-decoration:underline">Cargar respaldo</span></label></div>`)}
  </div>`;
}

/* ---------- usuarios (solo Dirección) ---------- */
const acadsDe = u => (u.academias && u.academias.length ? u.academias : u.academia_id != null ? [u.academia_id] : []);
function vUsuarios() {
  const edita = esDueno();
  const roles = v => Object.entries(ROLES).filter(([k]) => k !== 'pendiente' || v === 'pendiente').map(([k, t]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${t}</option>`).join('');
  const chips = (sel, cambia) => `<div class="acc-ac">${D.academias.map(a => `<label class="clave-op"><input type="checkbox" name="academia" value="${a.id}" ${sel.includes(a.id) ? 'checked' : ''} ${cambia ? 'onchange="accesoCambia(this)"' : ''}><span>${esc(a.nombre)}</span></label>`).join('')}</div>`;
  const entro = new Set(USUARIOS.map(u => u.correo));
  const fila = (u, estado) => { const yo = u.correo === YO.correo, ac = acadsDe(u);
    return `<tr data-c="${esc(u.correo)}"><td>${esc(u.correo)}</td>
      <td>${edita && !yo && u.rol !== 'pendiente' ? `<select class="acc-rol" aria-label="Rol de ${esc(u.correo)}" onchange="accesoCambia(this)">${roles(u.rol)}</select>` : ROLES[u.rol]}</td>
      <td>${edita && u.rol !== 'pendiente' ? chips(ac, true) : ac.length ? ac.map(id => esc(A[id]?.nombre || id)).join(' · ') : '—'}</td>
      <td class="gris chico">${estado}${u.rol !== 'pendiente' && !yo ? ` · <a href="javascript:void 0" data-c="${esc(u.correo)}" onclick="retirar(this.dataset.c)">Retirar</a>` : ''}</td></tr>`; };
  return `<div class="encabezado"><h1>Usuarios</h1></div>
  <form class="alta acc-alta" onsubmit="invitar(event)"><input type="email" name="correo" required placeholder="correo@udem.edu">
    <select name="rol">${roles('profesor')}</select><button>Dar acceso</button>${chips([], false)}</form>
  <table class="acc"><thead><tr><th>Correo</th><th>Rol</th><th>Academias</th><th></th></tr></thead><tbody>
  ${USUARIOS.map(u => fila(u, u.rol === 'pendiente' ? 'Sin acceso' : 'Activo')).join('')}
  ${INVITACIONES.filter(i => !entro.has(i.correo)).map(i => fila(i, 'Aún no entra')).join('')}
  </tbody></table>`;
}
const marcadas = el => [...el.querySelectorAll('input[name=academia]:checked')].map(x => +x.value);
async function darAcceso(correo, rol, academias) {
  if (!esDueno()) return aviso('Solo el titular de la plataforma administra a los usuarios');
  if (rol === 'lider' && !academias.length) { aviso('Un líder necesita academia'); return pintar(); }
  await guardar(sb.from('invitaciones').upsert({ correo, rol, academia_id: academias[0] ?? null, academias }));
  await cargarRemoto(); pintar();
}
function invitar(ev) {
  ev.preventDefault();
  const f = ev.target;
  return darAcceso(f.correo.value.trim().toLowerCase(), f.rol.value, marcadas(f));
}
/* la lista se edita en su sitio: cambiar el rol o marcar una academia guarda al momento */
function accesoCambia(el) {
  const tr = el.closest('tr'), correo = tr.dataset.c, u = [...USUARIOS, ...INVITACIONES].find(x => x.correo === correo);
  return darAcceso(correo, tr.querySelector('.acc-rol')?.value || u.rol, marcadas(tr));
}
async function retirar(correo) { if (!esDueno() || !confirm(`¿Retirar el acceso de ${correo}? Pierde su rol y sus academias.`)) return; await guardar(sb.from('invitaciones').delete().eq('correo', correo)); await cargarRemoto(); pintar(); }

/* ---------- acceso ---------- */
function puerta(html) {
  document.body.classList.add('en-puerta');
  $('nav').innerHTML = ''; $('sesion').innerHTML = ''; $('ruta').innerHTML = '';
  $('vista').innerHTML = `<section class="puerta"><a href="/"><img src="/assets/ldg-udem.png" alt="LDG UDEM" width="61" height="36"></a><p class="ceja">Academias · Diseño Gráfico</p>${html}</section>`;
}
function pedirAcceso(msj) {
  puerta(`<h1>Acceso docente</h1><p>Entra con la cuenta de Google que registró la Dirección.</p>${msj ? `<p class="falta">${esc(msj)}</p>` : ''}<button onclick="entrarGoogle()">Entrar con Google</button>`);
}
function entrarGoogle() {
  sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } });
}
async function salir() { await sb.auth.signOut(); }
async function entrar(sesion) {
  if (YO_REAL) { sb = SB_REAL; YO_REAL = SB_REAL = null; }
  if (!sesion) { D = null; sel = null; $('ficha').hidden = true; document.body.classList.remove('con-ficha'); return pedirAcceso(RECHAZO); }
  const datos = traer(); datos.catch(() => {});   // las tablas viajan a la par de la consulta del rol; la base decide qué entrega
  const REINTENTAR = '<button onclick="location.reload()">Reintentar</button>';
  let { data, error: errRol } = await sb.from('usuarios').select('rol, academia_id, academias, dueno').eq('id', sesion.user.id).maybeSingle();
  if (errRol && !/^(42703|PGRST204)$/.test(errRol.code || '')) return puerta(`<h1>Sin conexión con la base</h1><p class="gris">No se pudo comprobar tu acceso. Revisa tu conexión.</p>${REINTENTAR}`);
  if (!data) ({ data } = await sb.from('usuarios').select('rol, academia_id, dueno').eq('id', sesion.user.id).maybeSingle());   // base sin la lista de academias
  if (!data) ({ data } = await sb.from('usuarios').select('rol, academia_id').eq('id', sesion.user.id).maybeSingle());   // base sin la columna de dueño
  YO = { rol: data?.rol || 'pendiente', dueno: !!data?.dueno, academia: data?.academia_id ?? null, academias: data ? acadsDe(data) : [], correo: sesion.user.email, nombre: sesion.user.user_metadata?.full_name || '' };
  if (YO.rol === 'pendiente') return puerta(`<h1>Acceso</h1><p>${esc(YO.correo)} no está en la lista de acceso. Pídelo a la Dirección de programa.</p><button class="suave" onclick="salir()">Salir</button>`);
  try { armar(await datos); pintar(); presencia(); } catch (e) { puerta(`<h1>Sin conexión con la base</h1><p class="gris">${esc(e.message)}</p>${REINTENTAR}`); }
}
/* si Google devolvió un error (correo fuera de la lista), se explica en la puerta */
const VUELTA = new URLSearchParams(location.hash.slice(1) || location.search);
const RECHAZO = VUELTA.get('error') ? 'Ese correo no está en la lista de acceso. Pídelo a la Dirección de programa.' : '';
if (RECHAZO) history.replaceState(null, '', location.pathname);
function arrancar() {
  if (!CFG) {
    if (!window.DATA) return puerta('<h1>Falta configuración</h1>');
    cargarLocal(); return pintar();
  }
  const s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2';   // versión fija, con integridad
  s.integrity = 'sha384-7i/4BYWz4Mn+lJfg2HWfEPfZQ7tmFKF3CTSKlXBpxWjNlLjcg+T6smpHG4gLmU1u';
  s.crossOrigin = 'anonymous';
  s.onload = () => {
    sb = supabase.createClient(CFG.url, CFG.key);
    let actual;
    sb.auth.onAuthStateChange((_, sesion) => {
      const id = sesion?.user.id || null;
      if (id === actual) return;           // refrescos de token: nada que recargar
      actual = id; setTimeout(() => entrar(sesion), 0);
    });
  };
  s.onerror = () => puerta('<h1>Sin conexión</h1>');
  document.head.appendChild(s);
}
arrancar();
