/**
 * Mark Point Trelew — Backend de la app del equipo
 * ------------------------------------------------
 * Se sube con clasp (clasp push / clasp update-deployment). En el Sheet aparece el menú
 * "Mark Point":
 *   1) Preparar la app (setup)   → crea las hojas y pide los permisos.
 *   2) Configurar PIN de Santino → guarda PIN_ADMIN en las propiedades del script.
 *
 * Hojas: si una hoja ya existe y le faltan columnas nuevas, se agregan a la derecha
 * sin tocar los datos. Las hojas nuevas (TareasFijas, Organizacion, Categorias) se crean
 * solas la primera vez que se usan, con sus datos iniciales.
 *
 * PINs: se validan SOLO acá. Cada uno puede cambiar su PIN desde la app (PINH_<nombre>).
 * Mientras no lo cambie, un empleado entra con PIN_EQUIPO (4276).
 *
 * Responsable: cada registro guarda quién lo hizo ("Responsable", elegible en la app
 * porque el PIN a veces es compartido) y quién estaba logueado ("Cargó").
 */

const TZ = 'America/Argentina/Buenos_Aires';
const TURNOS = ['Mañana', 'Tarde'];
const CIERRE = { 'Mañana': '13:00', 'Tarde': '20:30' };
const ESTADOS_PRODUCTO = ['OK', '+10', 'Escaso'];
const ESTADOS_CATEGORIA = ['OK', 'Algo escaso'];
const CHEQUEOS = { stock1: 'Chequeo 1', stock2: 'Chequeo 2' };
const ESTADOS_GARANTIA = ['Recibido', 'En revisión', 'Enviado al proveedor', 'Listo para retirar', 'Entregado', 'Rechazado'];
const GARANTIA_CERRADA = ['Entregado', 'Rechazado'];
const PIN_EQUIPO_INICIAL = '4276';
const TIPOS_FIJA = ['diaria', 'semanal', 'stock1', 'stock2', 'grabacion'];
// Cada tarea diaria se hace al entrar, al salir, o en los dos momentos del turno
const MOMENTOS = ['Entrada', 'Salida'];
const MOMENTO_INICIAL = { posnets: 'Salida', papel: 'Entrada', bolsas: 'Entrada', hidrogel: 'Salida', mostrador: 'Salida', local: 'Salida', luces: 'Ambos' };
const CIERRE_LOCAL = '20:30'; // a esta hora se generan los reportes
// Nombres viejos del checklist → nombre actual de la tarea fija
const TAREA_LEGADA = { 'Posnets': 'Posnets con batería y en su base', 'Local': 'Local (pisos, vidrieras, cestos)' };

const HOJAS = {
  Usuarios:     { cols: ['Nombre', 'Rol'], texto: [] },
  Checklist:    { cols: ['Marca de tiempo', 'Fecha', 'Hora', 'Turno', 'Responsable', 'Tarea', 'Cargó', 'Momento'], texto: ['B', 'C'] },
  Modulos:      { cols: ['Marca de tiempo', 'Fecha', 'Hora', 'Responsable', 'Modelo', 'Falla', 'Duda', 'Foto', 'ID', 'Cargó', 'Cliente', 'Contacto', 'DNI', 'Total', 'Seña', 'Pago'], texto: ['B', 'C', 'L', 'M'] },
  Stock:        { cols: ['Marca de tiempo', 'Fecha', 'Hora', 'Responsable', 'Producto', 'Estado', 'Cantidad', 'Chequeo', 'Nota', 'Cargó'], texto: ['B', 'C', 'G'] },
  Productos:    { cols: ['Producto', 'Grupo'], texto: [] },
  Categorias:   { cols: ['Categoría'], texto: [] },
  Garantias:    { cols: ['Marca de tiempo', 'ID', 'Fecha', 'Hora', 'Responsable', 'Producto', 'Problema', 'Cliente', 'Contacto', 'Estado', 'Historial', 'Foto', 'Actualizado', 'Cargó'], texto: ['C', 'D', 'I', 'M'] },
  Novedades:    { cols: ['Marca de tiempo', 'ID', 'Fecha', 'Hora', 'Título', 'Texto', 'Links', 'Autor'], texto: ['C', 'D'] },
  Grabaciones:  { cols: ['Marca de tiempo', 'ID', 'Fecha', 'Título', 'Qué hay que hacer', 'Para cuándo', 'Links', 'Fotos', 'Estado'], texto: ['C', 'F'] },
  GrabTareas:   { cols: ['ID', 'Pedido', 'Tarea', 'Responsable', 'Hecha', 'Hecha por'], texto: ['E'] },
  TareasFijas:  { cols: ['ID', 'Tarea', 'Detalle', 'Tipo', 'Activa', 'Orden', 'Momento'], texto: [] },
  Organizacion: { cols: ['Marca de tiempo', 'Semana', 'TareaID', 'Día', 'Responsable', 'Cargó'], texto: ['B', 'D'] },
  Reportes:     { cols: ['Generado', 'Tipo', 'Desde', 'Hasta', 'Datos'], texto: ['C', 'D'] },
  Guiones:      { cols: ['id', 'título', 'contenido', 'estado', 'fecha_publicacion', 'subir_el', 'grabar_antes_de', 'grabado_por', 'grabado_en'], texto: ['A', 'B', 'C', 'E', 'F', 'G', 'I'] },
  GuionesVistos: { cols: ['Guion', 'Nombre', 'Visto en'], texto: ['A', 'C'] },
};

const PRODUCTOS_INICIALES = [
  ['Cables', 'Grupo A'], ['Cargadores', 'Grupo A'], ['Cabezales', 'Grupo A'], ['Parlantes BT grandes', 'Grupo A'],
  ['Parlantes BT chicos', 'Grupo A'], ['Fundas', 'Grupo A'], ['Glass', 'Grupo A'], ['Hidrogel', 'Grupo A'],
  ['Auriculares con cable', 'Grupo A'], ['Bolsas chicas', 'Bolsas'], ['Bolsas medianas', 'Bolsas'], ['Bolsas de regalo', 'Bolsas'],
];
const CATEGORIAS_INICIALES = ['Hogar', 'Belleza', 'Computación', 'Accesorios', 'Audio', 'Gaming'];
const FIJAS_INICIALES = [
  ['posnets', 'Posnets con batería y en su base', 'Cargados y en su base antes de cerrar', 'diaria'],
  ['papel', 'Posnets e impresora con papel', 'Que no se corte un ticket', 'diaria'],
  ['bolsas', 'Bolsas', 'Chicas, medianas y de regalo a mano en el mostrador', 'diaria'],
  ['hidrogel', 'Sector hidrogel', 'Sin recortes ni papeles, ordenado', 'diaria'],
  ['mostrador', 'Mostrador principal', 'Despejado, cables guardados, sin papeles', 'diaria'],
  ['local', 'Local (pisos, vidrieras, cestos)', 'Pisos en condiciones, vidrieras limpias, cestos vacíos', 'diaria'],
  ['luces', 'Luces y carteles', 'Prendidos o apagados según el turno', 'diaria'],
  ['stock1', 'Chequeo de stock 1', 'Grupo A + bolsas', 'stock1'],
  ['stock2', 'Chequeo de stock 2', 'Grupo A + bolsas + categorías', 'stock2'],
  ['grabacion', 'Día de grabación para redes', 'Videos y fotos del pedido de la semana', 'grabacion'],
];

/* ============================ SETUP ============================ */

function setup() {
  Object.keys(HOJAS).forEach(hoja);
  const u = hoja('Usuarios');
  if (u.getLastRow() === 1) {
    u.getRange(2, 1, 6, 2).setValues([
      ['Santino', 'admin'], ['Thiago', ''], ['Jeremias', ''], ['Lautaro', ''], ['Agustin', ''], ['Uriel', ''],
    ]);
  }
  productos(); categorias(); tareasFijas(true);
  const ss = SpreadsheetApp.getActive();
  ['Hoja 1', 'Hoja1', 'Sheet1'].forEach(n => {
    const sh = ss.getSheetByName(n);
    if (sh && sh.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(sh);
  });
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('PIN_EQUIPO')) props.setProperty('PIN_EQUIPO', PIN_EQUIPO_INICIAL);
  carpeta('CARPETA_FOTOS', 'Mark Point — Fotos de módulos');
  Logger.log('Listo.');
}

/* ============================ MENÚ DEL SHEET ============================ */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Mark Point')
    .addItem('1) Preparar la app (setup)', 'setup')
    .addItem('2) Configurar PIN de Santino', 'configurarPinAdmin')
    .addToUi();
}

function configurarPinAdmin() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('PIN de Santino', 'Escribí el PIN de 4 números para entrar como admin:', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const pin = r.getResponseText().trim();
  if (!/^\d{4}$/.test(pin)) { ui.alert('El PIN tiene que ser de 4 números. No se guardó nada.'); return; }
  if (pin === pinEquipo()) { ui.alert('Tiene que ser distinto del PIN de los empleados. No se guardó nada.'); return; }
  const props = PropertiesService.getScriptProperties();
  props.setProperty('PIN_ADMIN', pin);
  usuarios().filter(x => x.rol === 'admin').forEach(x => props.deleteProperty('PINH_' + x.nombre));
  ui.alert('Listo, PIN de Santino guardado. Ya podés entrar a la app.');
}

/* ============================ HTTP ============================ */

function doGet() {
  return salida({ ok: true, msg: 'API de Mark Point funcionando' });
}

function doPost(e) {
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    out = rutear(req);
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  return salida(out);
}

function salida(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

const PUBLICAS = ['usuarios', 'login'];
const SOLO_ADMIN = ['panel', 'equipo', 'resetPin', 'novedadNueva', 'novedadBorrar', 'grabNuevo', 'grabCerrar', 'grabBorrar', 'fijaNueva', 'fijaQuitar', 'reportes', 'reporte',
  'guionesGuardar', 'guionesPublicar', 'guionFechas', 'guionBorrar'];

const ACCIONES = {
  usuarios: () => ({ ok: true, nombres: usuarios().map(u => u.nombre), equipo: usuarios().filter(u => u.rol !== 'admin').map(u => u.nombre) }),
  login: login,
  cambiarPin: cambiarPin,
  equipo: equipo,
  resetPin: resetPin,
  inicio: inicio,
  checklistEstado: checklistEstado,
  checklistMarcar: checklistMarcar,
  modulosHoy: () => ({ ok: true, fecha: ahora().fecha, items: modulosDelDia(ahora().fecha), pendientes: modulosConSaldo() }),
  moduloNuevo: moduloNuevo,
  moduloResolver: moduloResolver,
  moduloBorrar: moduloBorrar,
  moduloPago: moduloPago,
  stockEstado: stockEstado,
  stockMarcar: stockMarcar,
  garantias: () => ({ ok: true, items: listaGarantias() }),
  garantiaNueva: garantiaNueva,
  garantiaEstado: garantiaEstado,
  novedades: () => ({ ok: true, items: listaNovedades() }),
  novedadNueva: novedadNueva,
  novedadBorrar: novedadBorrar,
  grabaciones: () => ({ ok: true, hoy: ahora().fecha, pedidos: listaGrabaciones() }),
  grabNuevo: grabNuevo,
  grabCerrar: grabCerrar,
  grabBorrar: grabBorrar,
  grabTomar: grabTomar,
  grabHecha: grabHecha,
  org: org,
  orgSet: orgSet,
  fijaNueva: fijaNueva,
  fijaQuitar: fijaQuitar,
  panel: panel,
  reportes: reportes,
  reporte: reporte,
  guiones: guiones,
  guionesGuardar: guionesGuardar,
  guionesPublicar: guionesPublicar,
  guionFechas: guionFechas,
  guionBorrar: guionBorrar,
  guionVisto: guionVisto,
  guionGrabado: guionGrabado,
};

function rutear(req) {
  const fn = ACCIONES[req.action];
  if (!fn) throw new Error('Acción desconocida');
  const user = PUBLICAS.indexOf(req.action) >= 0 ? null : sesion(req.token);
  if (SOLO_ADMIN.indexOf(req.action) >= 0 && user.rol !== 'admin') throw new Error('Solo para admin');
  return fn(req, user);
}

/* ============================ SESIÓN Y PINs ============================ */

function usuarios() {
  return filas('Usuarios')
    .filter(r => String(r[0]).trim())
    .map(r => ({ nombre: String(r[0]).trim(), rol: String(r[1]).trim().toLowerCase() }));
}

/** Quién hizo la cosa: el "Responsable" elegido en la app (si es un usuario válido) o el logueado. */
function quien(req, u) {
  const r = txt(req.responsable, 60);
  return r && usuarios().some(x => x.nombre === r) ? r : u.nombre;
}

function pinEquipo() {
  return String(PropertiesService.getScriptProperties().getProperty('PIN_EQUIPO') || PIN_EQUIPO_INICIAL).trim();
}

function hashPin(nombre, pin) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'markpoint:' + nombre + ':' + pin);
  return Utilities.base64Encode(bytes);
}

function credHash(u) {
  const props = PropertiesService.getScriptProperties();
  const propio = props.getProperty('PINH_' + u.nombre);
  if (propio) return propio;
  const def = u.rol === 'admin' ? props.getProperty('PIN_ADMIN') : pinEquipo();
  return def ? hashPin(u.nombre, String(def).trim()) : '';
}

function nuevoToken(u) {
  const token = Utilities.getUuid();
  PropertiesService.getScriptProperties().setProperty('t_' + token, JSON.stringify({ n: u.nombre, h: credHash(u), ts: Date.now() }));
  return token;
}

function login(req) {
  const nombre = String(req.nombre || '').trim();
  const pin = String(req.pin || '').trim();
  const cache = CacheService.getScriptCache();
  const kf = 'fallos_' + nombre;
  const fallos = Number(cache.get(kf) || 0);
  if (fallos >= 5) throw new Error('Muchos intentos. Esperá 15 minutos.');
  const u = usuarios().find(x => x.nombre === nombre);
  if (!u) throw new Error('Usuario no encontrado');
  const ch = credHash(u);
  if (!ch) throw new Error('Falta configurar el PIN de este usuario');
  if (hashPin(u.nombre, pin) !== ch) {
    cache.put(kf, String(fallos + 1), 900);
    throw new Error('PIN incorrecto');
  }
  cache.remove(kf);
  return { ok: true, token: nuevoToken(u), nombre: u.nombre, rol: u.rol };
}

function sesion(token) {
  if (!token) throw new Error('AUTH');
  const raw = PropertiesService.getScriptProperties().getProperty('t_' + token);
  if (!raw) throw new Error('AUTH');
  const s = JSON.parse(raw);
  const u = usuarios().find(x => x.nombre === s.n);
  if (!u) throw new Error('AUTH');
  const ch = credHash(u);
  if (!ch || ch !== s.h) throw new Error('AUTH');
  return u;
}

function cambiarPin(req, u) {
  const actual = String(req.actual || '').trim();
  const nuevo = String(req.nuevo || '').trim();
  if (hashPin(u.nombre, actual) !== credHash(u)) throw new Error('El PIN actual no es correcto');
  if (!/^\d{4}$/.test(nuevo)) throw new Error('El PIN nuevo tiene que ser de 4 números');
  if (nuevo === pinEquipo()) throw new Error('Elegí un PIN distinto del general (' + pinEquipo() + ')');
  if (nuevo === actual) throw new Error('El PIN nuevo es igual al actual');
  PropertiesService.getScriptProperties().setProperty('PINH_' + u.nombre, hashPin(u.nombre, nuevo));
  return { ok: true, token: nuevoToken(u) };
}

function equipo() {
  const props = PropertiesService.getScriptProperties();
  return {
    ok: true,
    pinGeneral: pinEquipo(),
    personas: usuarios().map(u => ({ nombre: u.nombre, rol: u.rol, pinPropio: !!props.getProperty('PINH_' + u.nombre) })),
  };
}

function resetPin(req) {
  const u = usuarios().find(x => x.nombre === String(req.nombre || ''));
  if (!u) throw new Error('Usuario no encontrado');
  if (u.rol === 'admin') throw new Error('El PIN de admin se cambia desde "Cambiar mi PIN"');
  PropertiesService.getScriptProperties().deleteProperty('PINH_' + u.nombre);
  CacheService.getScriptCache().remove('fallos_' + u.nombre);
  return equipo();
}

/* ============================ TAREAS FIJAS Y ORGANIZACIÓN ============================ */

/** Tareas fijas activas (con sus datos iniciales si la hoja está vacía). */
function tareasFijas(incluirInactivas) {
  const sh = hoja('TareasFijas');
  if (sh.getLastRow() === 1) {
    sh.getRange(2, 1, FIJAS_INICIALES.length, 6).setValues(FIJAS_INICIALES.map((f, i) => [f[0], f[1], f[2], f[3], 'SÍ', i + 1]));
  }
  return filas('TareasFijas')
    .map(r => ({ id: r[0], tarea: r[1], detalle: r[2], tipo: r[3] || 'diaria', activa: r[4] !== 'NO', orden: Number(r[5]) || 99, momento: ['Entrada', 'Salida', 'Ambos'].indexOf(r[6]) >= 0 ? r[6] : (MOMENTO_INICIAL[r[0]] || 'Ambos') }))
    .filter(f => f.id && f.tarea && (incluirInactivas || f.activa))
    .sort((a, b) => a.orden - b.orden);
}
const tareasDiarias = () => tareasFijas().filter(f => f.tipo === 'diaria');
const tareasDelMomento = (momento) => tareasDiarias().filter(f => f.momento === momento || f.momento === 'Ambos');
/** Todo lo que hay que tildar en un turno: "Tarea (Entrada)", "Tarea (Salida)". */
const clavesTurno = () => {
  const out = [];
  tareasDiarias().forEach(f => MOMENTOS.forEach(m => { if (f.momento === m || f.momento === 'Ambos') out.push(f.tarea + ' (' + m + ')'); }));
  return out;
};
const validarMomento = (m) => { if (MOMENTOS.indexOf(m) < 0) throw new Error('Momento inválido'); return m; };
const normTarea = (t) => TAREA_LEGADA[t] || t;

function lunesDe(fecha) {
  const p = fecha.split('-').map(Number);
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
const diasDe = (semana) => [0, 1, 2, 3, 4, 5].map(i => sumarDias(semana, i)); // lunes a sábado

function asignaciones() {
  return filas('Organizacion').map(r => ({ semana: r[1], tareaId: r[2], dia: r[3], responsable: r[4] })).filter(a => a.responsable);
}

/** A quién le toca una tarea un día: la asignación de ese día, o la de toda la semana. */
function responsableDe(asigs, tareaId, fecha) {
  const sem = lunesDe(fecha);
  let semana = '';
  for (const a of asigs) {
    if (a.semana !== sem || a.tareaId !== tareaId) continue;
    if (a.dia === fecha) return a.responsable;
    if (!a.dia) semana = a.responsable;
  }
  return semana;
}

function org(req, u) {
  const now = ahora();
  const semana = /^\d{4}-\d{2}-\d{2}$/.test(req.semana || '') ? lunesDe(req.semana) : lunesDe(now.fecha);
  const fijas = tareasFijas();
  const asigs = asignaciones();
  const out = {
    ok: true, hoy: now.fecha, semana, dias: diasDe(semana), tareas: fijas,
    equipo: usuarios().filter(x => x.rol !== 'admin').map(x => x.nombre),
    asignaciones: asigs.filter(a => a.semana === semana).map(a => ({ tareaId: a.tareaId, dia: a.dia, responsable: a.responsable })),
  };
  if (u.rol === 'admin') {
    const hasta = sumarDias(semana, 5) < now.fecha ? sumarDias(semana, 5) : now.fecha;
    out.cumplimiento = semana <= now.fecha ? evaluarOrg(semana, hasta, now, fijas, asigs, datosRegistro()) : { celdas: [], personas: {} };
  }
  return out;
}

/** Guarda lo asignado a una tarea en una semana. valores = { '': nombre } (toda la semana) o { fecha: nombre, ... }. */
function orgSet(req, u) {
  const semana = String(req.semana || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(semana) || lunesDe(semana) !== semana) throw new Error('Semana inválida');
  const fija = tareasFijas(true).find(f => f.id === String(req.tareaId || ''));
  if (!fija) throw new Error('Tarea inválida');
  const dias = diasDe(semana);
  const nombres = usuarios().map(x => x.nombre);
  const valores = req.valores && typeof req.valores === 'object' ? req.valores : {};
  const filasNuevas = [];
  Object.keys(valores).forEach(dia => {
    const resp = txt(valores[dia], 60);
    if (!resp) return;
    if (dia && dias.indexOf(dia) < 0) throw new Error('Día inválido');
    if (!dia && fija.tipo !== 'diaria') throw new Error('Elegí el día');
    if (nombres.indexOf(resp) < 0) throw new Error('Responsable inválido');
    filasNuevas.push([new Date(), semana, fija.id, dia, resp, u.nombre]);
  });
  if (fija.tipo !== 'diaria' && filasNuevas.length > 1) throw new Error('Esta tarea va un solo día');
  return conLock(() => {
    const sh = hoja('Organizacion');
    const data = filas('Organizacion');
    for (let i = data.length - 1; i >= 0; i--) if (data[i][1] === semana && data[i][2] === fija.id) sh.deleteRow(i + 2);
    filasNuevas.forEach(f => sh.appendRow(f));
    return org({ semana }, u);
  });
}

function fijaNueva(req, u) {
  const tarea = txt(req.tarea, 80), detalle = txt(req.detalle, 150);
  const tipo = req.tipo === 'semanal' ? 'semanal' : 'diaria';
  const momento = ['Entrada', 'Salida', 'Ambos'].indexOf(req.momento) >= 0 ? req.momento : 'Ambos';
  if (!tarea) throw new Error('Falta el nombre de la tarea');
  const todas = tareasFijas(true);
  if (todas.some(f => f.activa && f.tarea.toLowerCase() === tarea.toLowerCase())) throw new Error('Ya existe esa tarea');
  return conLock(() => {
    hoja('TareasFijas').appendRow([nuevoId(), tarea, detalle, tipo, 'SÍ', todas.reduce((m, f) => Math.max(m, f.orden), 0) + 1, tipo === 'diaria' ? momento : '']);
    return org({ semana: req.semana }, u);
  });
}

function fijaQuitar(req, u) {
  return conLock(() => {
    const fila = buscarFila('TareasFijas', 0, req.id);
    hoja('TareasFijas').getRange(fila, 5).setValue('NO');
    return org({ semana: req.semana }, u);
  });
}

/** Lo que se registró: checklist, stock y tareas de grabación (para comparar con lo asignado). */
function datosRegistro() {
  return {
    checklist: filas('Checklist').map(r => ({ fecha: r[1], hora: r[2], turno: r[3], nombre: r[4], tarea: normTarea(r[5]), momento: r[7] || 'Salida' })),
    stock: filas('Stock').map(filaStock),
    tareas: filas('GrabTareas').map(filaTarea),
  };
}

/**
 * Asignado vs. hecho entre dos fechas (lunes a sábado, hasta hoy).
 * Diarias: hecha si alguien la tildó ese día (cualquier turno). El día de hoy, si todavía no se hizo,
 * queda "pendiente" y no cuenta en contra.
 * Chequeos de stock: hecho si esa semana se cargó ese chequeo. Grabación: quién tildó tareas ese día.
 */
function evaluarOrg(desde, hasta, now, fijas, asigs, d) {
  const celdas = [];
  const personas = {};
  const P = (n) => (personas[n] = personas[n] || { asignadas: 0, cumplidas: 0, porOtro: 0, sinHacer: 0 });
  const uniq = (arr) => arr.filter((x, i) => x && arr.indexOf(x) === i);
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) {
    const p = f.split('-').map(Number);
    if (new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay() === 0) continue;
    const sem = lunesDe(f);
    fijas.forEach(fija => {
      const asignado = responsableDe(asigs, fija.id, f);
      let hechoPor = [], fechaHecho = '';
      if (fija.tipo === 'diaria') {
        hechoPor = uniq(d.checklist.filter(r => r.fecha === f && r.tarea === fija.tarea).map(r => r.nombre));
      } else {
        // Solo el día asignado
        const fila = asigs.find(a => a.semana === sem && a.tareaId === fija.id && a.dia === f);
        if (!fila) return;
        if (CHEQUEOS[fija.tipo]) {
          const hechas = d.stock.filter(s => s.chequeo === CHEQUEOS[fija.tipo] && lunesDe(s.fecha) === sem);
          hechoPor = uniq(hechas.map(s => s.nombre));
          fechaHecho = hechas.length ? hechas[0].fecha : '';
        } else if (fija.tipo === 'grabacion') {
          hechoPor = uniq(d.tareas.filter(t => String(t.hecha).slice(0, 10) === f).map(t => t.hechaPor));
        } else {
          return; // semanal libre: solo informativa
        }
      }
      const hecho = hechoPor.length > 0;
      const estado = hecho ? (asignado && hechoPor.indexOf(asignado) < 0 ? 'otro' : 'ok') : (f === now.fecha ? 'pendiente' : 'no');
      celdas.push({ fecha: f, tareaId: fija.id, asignado, hechoPor, fechaHecho, estado });
      if (!asignado || estado === 'pendiente') return;
      const x = P(asignado);
      x.asignadas++;
      if (estado === 'ok') x.cumplidas++; else if (estado === 'otro') x.porOtro++; else x.sinHacer++;
    });
  }
  return { celdas, personas };
}

/* ============================ INICIO (resumen) ============================ */

function inicio(req, u) {
  const now = ahora();
  const turno = TURNOS.indexOf(req.turno) >= 0 ? req.turno : (now.hora < '15:00' ? 'Mañana' : 'Tarde');
  const mods = modulosDelDia(now.fecha);
  const gar = listaGarantias().filter(g => GARANTIA_CERRADA.indexOf(g.estado) < 0);
  const peds = listaGrabaciones().filter(p => p.estado !== 'Cerrado');
  const tareas = [];
  peds.forEach(p => p.tareas.forEach(t => tareas.push({ t, p })));
  const pend = tareas.filter(x => !x.t.hecha);
  const stock = estadoStock();
  const fechasStock = filas('Stock').map(r => r[1]).filter(Boolean).sort();
  const hoyCk = {};
  TURNOS.forEach(t => {
    const r = resumenTurno(now.fecha, t);
    hoyCk[t] = { hechas: r.Entrada.hechas + r.Salida.hechas, total: r.Entrada.total + r.Salida.total, cerrado: now.hora >= CIERRE[t], momentos: r };
  });
  // Organización de hoy
  const asigs = asignaciones();
  // (las tareas de un solo día —chequeos, grabación— solo aparecen el día que les toca)
  const hoyOrg = tareasFijas().map(f => ({ tarea: f.tarea, tipo: f.tipo, responsable: responsableDe(asigs, f.id, now.fecha) }))
    .filter(x => x.responsable);
  const semanaCargada = asigs.some(a => a.semana === lunesDe(now.fecha));
  return {
    ok: true,
    fecha: now.fecha, hora: now.hora, turno,
    checklist: hoyCk,
    modulos: { hoy: mods.length, conDuda: mods.filter(m => m.duda === 'SÍ').length },
    stock: { escasos: stock.productos.filter(p => p.estado === 'Escaso').length + stock.categorias.filter(c => c.estado === 'Algo escaso').length, ultimaRevision: fechasStock.length ? fechasStock[fechasStock.length - 1] : '' },
    garantias: { abiertas: gar.length, listas: gar.filter(g => g.estado === 'Listo para retirar').length },
    grabacion: {
      pedidos: peds.length,
      pendientes: pend.length,
      mias: pend.filter(x => x.t.responsable === u.nombre).length,
      libres: pend.filter(x => !x.t.responsable).length,
      vencidas: pend.filter(x => x.p.para && x.p.para < now.fecha).length,
      proxima: peds.map(p => p.para).filter(Boolean).sort()[0] || '',
    },
    novedades: listaNovedades().map(n => n.fecha + ' ' + n.hora),
    organizacion: { cargada: semanaCargada, hoy: hoyOrg, mias: hoyOrg.filter(x => x.responsable === u.nombre).map(x => x.tarea) },
    reportes: u.rol === 'admin' ? periodosCerrados(now).slice(0, 2).map(p => p.tipo + '|' + p.desde) : [],
    guiones: resumenGuiones(u),
  };
}

/* ============================ CHECKLIST ============================ */

function validarTurno(t) {
  if (TURNOS.indexOf(t) < 0) throw new Error('Turno inválido');
  return t;
}

function estadoChecklist(fecha, turno, momento) {
  const items = {};
  filas('Checklist').forEach(r => {
    const t = normTarea(r[5]);
    if (r[1] === fecha && r[3] === turno && (r[7] || 'Salida') === momento && !items[t]) items[t] = { nombre: r[4], hora: r[2] };
  });
  return items;
}

/** Cuánto se tildó de cada momento de un turno: { Entrada: {hechas,total}, Salida: {...} }. */
function resumenTurno(fecha, turno) {
  const out = {};
  MOMENTOS.forEach(m => {
    const it = estadoChecklist(fecha, turno, m);
    const ts = tareasDelMomento(m);
    out[m] = { hechas: ts.filter(x => it[x.tarea]).length, total: ts.length };
  });
  return out;
}

function checklistEstado(req) {
  const turno = validarTurno(req.turno);
  const momento = validarMomento(req.momento || 'Entrada');
  const now = ahora();
  const asigs = asignaciones();
  return {
    ok: true, fecha: now.fecha, turno, momento,
    tareas: tareasDelMomento(momento).map(f => ({ tarea: f.tarea, detalle: f.detalle, leToca: responsableDe(asigs, f.id, now.fecha) })),
    items: estadoChecklist(now.fecha, turno, momento),
    resumen: resumenTurno(now.fecha, turno),
  };
}

function checklistMarcar(req, user) {
  const turno = validarTurno(req.turno);
  const momento = validarMomento(req.momento || 'Entrada');
  const tarea = String(req.tarea || '');
  if (!tareasDelMomento(momento).some(f => f.tarea === tarea)) throw new Error('Tarea inválida');
  const { fecha, hora } = ahora();
  const resp = quien(req, user);
  const mismo = (r) => r[1] === fecha && r[3] === turno && (r[7] || 'Salida') === momento && normTarea(r[5]) === tarea;
  conLock(() => {
    const sh = hoja('Checklist');
    const data = filas('Checklist');
    if (req.hecho) {
      if (!data.some(mismo)) sh.appendRow([new Date(), fecha, hora, turno, resp, tarea, user.nombre, momento]);
    } else {
      for (let i = data.length - 1; i >= 0; i--) {
        const r = data[i];
        if (mismo(r) && (r[4] === resp || r[4] === user.nombre || r[6] === user.nombre || user.rol === 'admin')) sh.deleteRow(i + 2);
      }
    }
  });
  return checklistEstado({ turno, momento });
}

/* ============================ MÓDULOS ============================ */

const PAGOS = ['Sin pagar', 'Seña', 'Pagado'];

function filaModulo(r) {
  const total = Number(r[13]) || 0, sena = Number(r[14]) || 0, pago = r[15] || '';
  return {
    fecha: r[1], hora: r[2], nombre: r[3], modelo: r[4], falla: r[5], duda: r[6], foto: r[7], id: r[8], cargo: r[9],
    cliente: r[10], contacto: r[11], dni: r[12], total, sena, pago,
    saldo: pago === 'Pagado' ? 0 : Math.max(0, total - sena),
  };
}

/** Monto en pesos: acepta "12.500", "12500", "$ 12.500,50". */
function monto(v) {
  const s = String(v == null ? '' : v).replace(/[^\d,.]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  const n = Math.round(Number(s) || 0);
  if (n < 0 || n > 100000000) throw new Error('Monto inválido');
  return n;
}

/** Datos de pago validados: pago = Sin pagar | Seña | Pagado. */
function datosPago(req) {
  const pago = PAGOS.indexOf(req.pago) >= 0 ? req.pago : 'Sin pagar';
  const total = monto(req.total);
  const sena = pago === 'Seña' ? monto(req.sena) : 0;
  if (pago === 'Seña' && !sena) throw new Error('Falta cuánto dejó de seña');
  if (total && sena > total) throw new Error('La seña es mayor que el total');
  return { pago, total, sena };
}

function modulosDelDia(fecha) {
  return filas('Modulos').map(filaModulo).filter(m => m.fecha === fecha);
}

function moduloNuevo(req, user) {
  const modelo = txt(req.modelo, 80), falla = txt(req.falla, 120);
  const duda = req.duda === 'SÍ' ? 'SÍ' : 'NO';
  if (!modelo) throw new Error('Falta el modelo');
  if (!falla) throw new Error('Falta la falla');
  const cliente = txt(req.cliente, 80), contacto = txt(req.contacto, 40), dni = txt(req.dni, 15).replace(/[^\d]/g, '');
  if (!cliente) throw new Error('Falta el nombre del cliente');
  if (!contacto) throw new Error('Falta el contacto del cliente');
  const p = datosPago(req);
  const resp = quien(req, user);
  const { fecha, hora } = ahora();
  const foto = req.foto ? guardarFoto(req.foto, `${fecha} ${hora.replace(':', '')} ${modelo} - ${resp}.jpg`, 'CARPETA_FOTOS', 'Mark Point — Fotos de módulos') : '';
  return conLock(() => {
    hoja('Modulos').appendRow([new Date(), fecha, hora, resp, modelo, falla, duda, foto, nuevoId(), user.nombre, cliente, contacto, dni, p.total, p.sena, p.pago]);
    return { ok: true, fecha, items: modulosDelDia(fecha) };
  });
}

function moduloResolver(req) {
  return conLock(() => {
    const fila = buscarFila('Modulos', 8, req.id);
    const sh = hoja('Modulos');
    const modelo = txt(req.modelo, 80);
    if (modelo) sh.getRange(fila, 5).setValue(modelo);
    sh.getRange(fila, 7).setValue('NO');
    const hoy = ahora().fecha;
    return { ok: true, fecha: hoy, items: modulosDelDia(hoy) };
  });
}

/** Registrar o corregir el pago de un módulo (seña, pagado, total). */
function moduloPago(req) {
  const p = datosPago(req);
  return conLock(() => {
    const fila = buscarFila('Modulos', 8, req.id);
    hoja('Modulos').getRange(fila, 14, 1, 3).setValues([[p.total, p.sena, p.pago]]);
    const hoy = ahora().fecha;
    return { ok: true, fecha: hoy, items: modulosDelDia(hoy), pendientes: modulosConSaldo() };
  });
}

/** Módulos de días anteriores que todavía deben plata (para no perderlos de vista). */
function modulosConSaldo() {
  const hoy = ahora().fecha;
  return filas('Modulos').map(filaModulo).filter(m => m.fecha < hoy && m.cliente && m.pago !== 'Pagado').reverse();
}

function moduloBorrar(req, user) {
  return conLock(() => {
    const fila = buscarFila('Modulos', 8, req.id);
    const m = filaModulo(filas('Modulos')[fila - 2]);
    const hoy = ahora().fecha;
    const propio = m.nombre === user.nombre || m.cargo === user.nombre;
    if (user.rol !== 'admin' && (!propio || m.fecha !== hoy)) throw new Error('Solo se borra lo que cargaste vos hoy');
    hoja('Modulos').deleteRow(fila);
    return { ok: true, fecha: hoy, items: modulosDelDia(hoy) };
  });
}

/* ============================ STOCK ============================ */

/** Productos con su grupo (si la columna Grupo está vacía: "Bolsas..." → Bolsas, el resto Grupo A). */
function productos() {
  const sh = hoja('Productos');
  if (sh.getLastRow() === 1) sh.getRange(2, 1, PRODUCTOS_INICIALES.length, 2).setValues(PRODUCTOS_INICIALES);
  return filas('Productos')
    .map(r => ({ nombre: String(r[0]).trim(), grupo: String(r[1]).trim() || (/^bolsa/i.test(String(r[0]).trim()) ? 'Bolsas' : 'Grupo A') }))
    .filter(p => p.nombre);
}

function categorias() {
  const sh = hoja('Categorias');
  if (sh.getLastRow() === 1) sh.getRange(2, 1, CATEGORIAS_INICIALES.length, 1).setValues(CATEGORIAS_INICIALES.map(c => [c]));
  return filas('Categorias').map(r => String(r[0]).trim()).filter(Boolean);
}

function filaStock(r) {
  return { fecha: r[1], hora: r[2], nombre: r[3], producto: r[4], estado: r[5], cantidad: r[6], chequeo: r[7], nota: r[8], cargo: r[9] };
}

function estadoStock() {
  const ult = {};
  filas('Stock').forEach(r => { ult[r[4]] = filaStock(r); });
  const datos = (x) => (x ? { estado: x.estado, cantidad: x.cantidad, nota: x.nota, nombre: x.nombre, fecha: x.fecha, hora: x.hora, chequeo: x.chequeo } : {});
  return {
    productos: productos().map(p => Object.assign({ producto: p.nombre, grupo: p.grupo }, datos(ult[p.nombre]))),
    categorias: categorias().map(c => Object.assign({ producto: c, grupo: 'Categorías' }, datos(ult[c]))),
  };
}

function stockEstado() {
  const now = ahora();
  const semana = lunesDe(now.fecha);
  const asigs = asignaciones().filter(a => a.semana === semana);
  const plan = {};
  Object.keys(CHEQUEOS).forEach(id => {
    const a = asigs.find(x => x.tareaId === id && x.dia);
    plan[id] = { dia: a ? a.dia : '', responsable: a ? a.responsable : '' };
  });
  const e = estadoStock();
  return {
    ok: true, fecha: now.fecha, semana, dias: diasDe(semana), plan,
    equipo: usuarios().filter(x => x.rol !== 'admin').map(x => x.nombre),
    productos: e.productos, categorias: e.categorias,
  };
}

function stockMarcar(req, user) {
  const producto = String(req.producto || '');
  const estado = String(req.estado || '');
  const esCategoria = categorias().indexOf(producto) >= 0;
  if (!esCategoria && !productos().some(p => p.nombre === producto)) throw new Error('Producto inválido');
  if ((esCategoria ? ESTADOS_CATEGORIA : ESTADOS_PRODUCTO).indexOf(estado) < 0) throw new Error('Estado inválido');
  const cantidad = estado === 'Escaso' && req.cantidad !== undefined && req.cantidad !== '' ? String(req.cantidad).slice(0, 10) : '';
  const nota = estado === 'Algo escaso' ? txt(req.nota, 120) : '';
  const chequeo = ['Chequeo 1', 'Chequeo 2'].indexOf(req.chequeo) >= 0 ? req.chequeo : '';
  const resp = quien(req, user);
  const { fecha, hora } = ahora();
  conLock(() => {
    hoja('Stock').appendRow([new Date(), fecha, hora, resp, producto, estado, cantidad, chequeo, nota, user.nombre]);
  });
  return stockEstado();
}

/* ============================ GARANTÍAS ============================ */

function filaGarantia(r) {
  return {
    id: r[1], fecha: r[2], hora: r[3], cargo: r[4], producto: r[5], problema: r[6], cliente: r[7],
    contacto: r[8], estado: r[9], historial: r[10], foto: r[11], actualizado: r[12], usuario: r[13],
  };
}

function listaGarantias() {
  const limite = sumarDias(ahora().fecha, -30);
  return filas('Garantias').map(filaGarantia)
    .filter(g => GARANTIA_CERRADA.indexOf(g.estado) < 0 || String(g.actualizado).slice(0, 10) >= limite)
    .reverse();
}

function garantiaNueva(req, user) {
  const producto = txt(req.producto, 100), problema = txt(req.problema, 300);
  const cliente = txt(req.cliente, 80), contacto = txt(req.contacto, 40), notas = txt(req.notas, 300);
  if (!producto) throw new Error('Falta el producto');
  if (!problema) throw new Error('Falta qué tiene');
  if (!cliente) throw new Error('Falta el nombre del cliente');
  const resp = quien(req, user);
  const { fecha, hora } = ahora();
  const foto = req.foto ? guardarFoto(req.foto, `${fecha} ${hora.replace(':', '')} ${producto} - ${cliente}.jpg`, 'CARPETA_GARANTIAS', 'Mark Point — Fotos de garantías') : '';
  const hist = `${fecha} ${hora} ${resp}: Recibido` + (notas ? ` — ${notas}` : '');
  return conLock(() => {
    hoja('Garantias').appendRow([new Date(), nuevoId(), fecha, hora, resp, producto, problema, cliente, contacto, 'Recibido', hist, foto, `${fecha} ${hora}`, user.nombre]);
    return { ok: true, items: listaGarantias() };
  });
}

function garantiaEstado(req, user) {
  const estado = String(req.estado || '');
  if (ESTADOS_GARANTIA.indexOf(estado) < 0) throw new Error('Estado inválido');
  const nota = txt(req.nota, 300);
  const resp = quien(req, user);
  const { fecha, hora } = ahora();
  return conLock(() => {
    const fila = buscarFila('Garantias', 1, req.id);
    const sh = hoja('Garantias');
    const g = filaGarantia(filas('Garantias')[fila - 2]);
    const linea = `${fecha} ${hora} ${resp}: ${estado}` + (nota ? ` — ${nota}` : '');
    sh.getRange(fila, 10).setValue(estado);
    sh.getRange(fila, 11).setValue(g.historial ? g.historial + '\n' + linea : linea);
    sh.getRange(fila, 13).setValue(`${fecha} ${hora}`);
    return { ok: true, items: listaGarantias() };
  });
}

/* ============================ NOVEDADES ============================ */

function parseLinks(texto) {
  return String(texto || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const i = l.lastIndexOf('|');
    const t = i >= 0 ? l.slice(0, i).trim() : '';
    const u = (i >= 0 ? l.slice(i + 1) : l).trim();
    return { t: t || u, u };
  }).filter(x => /^https?:\/\/\S+$/i.test(x.u));
}
const linksTexto = (links) => links.map(x => (x.t && x.t !== x.u ? x.t + ' | ' : '') + x.u).join('\n');

function listaNovedades() {
  return filas('Novedades').map(r => ({
    id: r[1], fecha: r[2], hora: r[3], titulo: r[4], texto: r[5], links: parseLinks(r[6]), autor: r[7],
  })).reverse();
}

function novedadNueva(req, user) {
  const titulo = txt(req.titulo, 120), texto = txt(req.texto, 2000);
  const links = parseLinks(req.links).slice(0, 30);
  if (!titulo) throw new Error('Falta el título');
  if (!texto && !links.length) throw new Error('Poné un texto o al menos un link');
  const { fecha, hora } = ahora();
  return conLock(() => {
    hoja('Novedades').appendRow([new Date(), nuevoId(), fecha, hora, titulo, texto, linksTexto(links), user.nombre]);
    return { ok: true, items: listaNovedades() };
  });
}

function novedadBorrar(req) {
  return conLock(() => {
    hoja('Novedades').deleteRow(buscarFila('Novedades', 1, req.id));
    return { ok: true, items: listaNovedades() };
  });
}

/* ============================ GUIONES ============================ */
/*
 * Santino carga un documento, la app lo separa en guiones y quedan en "borrador".
 * Los chicos ven solo los "publicado" y "grabado" (nunca los borradores).
 * GuionesVistos guarda qué guion abrió cada uno (para el aviso de "nuevo" en el inicio).
 */

const ESTADOS_GUION = ['borrador', 'publicado', 'grabado'];
const guionVisible = (g) => g.estado === 'publicado' || g.estado === 'grabado';
const fechaOVacio = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');
/** Evita que Sheets tome un texto que empieza con = + - @ como fórmula. */
const celdaTexto = (s) => (/^[=+\-@]/.test(s) ? "'" + s : s);

function filaGuion(r) {
  return {
    id: r[0], titulo: r[1], contenido: r[2], estado: ESTADOS_GUION.indexOf(r[3]) >= 0 ? r[3] : 'borrador',
    publicado: r[4], subir: r[5], grabar: r[6], grabadoPor: r[7], grabadoEn: r[8],
  };
}

function todosGuiones() {
  return filas('Guiones').map(filaGuion).filter(g => g.id);
}

/** Vistos: { idGuion: { nombre: 'fecha hora' } } */
function vistosGuiones() {
  const out = {};
  filas('GuionesVistos').forEach(r => { if (r[0] && r[1]) (out[r[0]] = out[r[0]] || {})[r[1]] = r[2]; });
  return out;
}

/** Lista para la app: admin ve todo (con quién lo vio); el resto solo lo publicado. Más nuevos arriba. */
function listaGuiones(u) {
  const vistos = vistosGuiones();
  const esAdm = u.rol === 'admin';
  return todosGuiones()
    .map((g, i) => Object.assign(g, { n: i }))
    .filter(g => esAdm || guionVisible(g))
    .sort((a, b) => (b.publicado || '').localeCompare(a.publicado || '') || a.n - b.n) // dentro de una misma tanda, en el orden del documento
    .map(g => {
      const v = vistos[g.id] || {};
      const out = { id: g.id, titulo: g.titulo, contenido: g.contenido, estado: g.estado, publicado: g.publicado, subir: g.subir, grabar: g.grabar, grabadoPor: g.grabadoPor, grabadoEn: g.grabadoEn, visto: !!v[u.nombre] };
      if (esAdm) out.vistoPor = Object.keys(v).map(n => ({ nombre: n, cuando: v[n] }));
      return out;
    });
}

function guiones(req, u) {
  return { ok: true, hoy: ahora().fecha, items: listaGuiones(u) };
}

/** Para el inicio: guiones publicados que la persona todavía no abrió (y conteos para Santino). */
function resumenGuiones(u) {
  const vistos = vistosGuiones();
  const todos = todosGuiones();
  const visibles = todos.filter(guionVisible);
  const out = { nuevos: visibles.filter(g => !(vistos[g.id] || {})[u.nombre]).length, publicados: visibles.length };
  if (u.rol === 'admin') {
    out.borradores = todos.filter(g => g.estado === 'borrador').length;
    out.grabados = todos.filter(g => g.estado === 'grabado').length;
  }
  return out;
}

/** Guarda los guiones confirmados como borradores. items = [{ titulo, contenido }] */
function guionesGuardar(req, u) {
  const items = (Array.isArray(req.items) ? req.items : []).slice(0, 100)
    .map(x => ({ titulo: txt(x && x.titulo, 200), contenido: txt(x && x.contenido, 40000) }))
    .filter(x => x.titulo);
  if (!items.length) throw new Error('No hay guiones para guardar');
  return conLock(() => {
    const sh = hoja('Guiones');
    const filasNuevas = items.map(x => [nuevoId(), celdaTexto(x.titulo), celdaTexto(x.contenido), 'borrador', '', '', '', '', '']);
    sh.getRange(sh.getLastRow() + 1, 1, filasNuevas.length, filasNuevas[0].length).setValues(filasNuevas);
    return Object.assign(guiones(req, u), { guardados: items.length });
  });
}

/** Publicar o despublicar varios. Publicar pone fecha y hora; despublicar los vuelve a borrador. */
function guionesPublicar(req, u) {
  const ids = (Array.isArray(req.ids) ? req.ids : []).map(String);
  if (!ids.length) throw new Error('Tildá al menos un guion');
  const publicar = req.publicar !== false;
  const { fecha, hora } = ahora();
  return conLock(() => {
    const sh = hoja('Guiones');
    const data = filas('Guiones');
    let n = 0;
    data.forEach((r, i) => {
      if (ids.indexOf(String(r[0])) < 0) return;
      const g = filaGuion(r);
      if (publicar && g.estado === 'borrador') {
        sh.getRange(i + 2, 4, 1, 2).setValues([['publicado', `${fecha} ${hora}`]]);
        n++;
      } else if (!publicar && g.estado !== 'borrador') {
        sh.getRange(i + 2, 4, 1, 2).setValues([['borrador', '']]);
        n++;
      }
    });
    return Object.assign(guiones(req, u), { cambiados: n });
  });
}

function guionFechas(req, u) {
  const subir = fechaOVacio(req.subir), grabar = fechaOVacio(req.grabar);
  return conLock(() => {
    const fila = buscarFila('Guiones', 0, req.id);
    hoja('Guiones').getRange(fila, 6, 1, 2).setValues([[subir, grabar]]);
    return guiones(req, u);
  });
}

function guionBorrar(req, u) {
  return conLock(() => {
    hoja('Guiones').deleteRow(buscarFila('Guiones', 0, req.id));
    const sh = hoja('GuionesVistos');
    const data = filas('GuionesVistos');
    for (let i = data.length - 1; i >= 0; i--) if (data[i][0] === String(req.id)) sh.deleteRow(i + 2);
    return guiones(req, u);
  });
}

/** Busca un guion que el usuario puede ver (los borradores no existen para los chicos). */
function guionVisiblePara(id, u) {
  const fila = buscarFila('Guiones', 0, id);
  const g = filaGuion(filas('Guiones')[fila - 2]);
  if (u.rol !== 'admin' && !guionVisible(g)) throw new Error('Ese guion ya no está publicado');
  return { fila, g };
}

function guionVisto(req, u) {
  return conLock(() => {
    guionVisiblePara(req.id, u);
    const ya = filas('GuionesVistos').some(r => r[0] === String(req.id) && r[1] === u.nombre);
    if (!ya) {
      const { fecha, hora } = ahora();
      hoja('GuionesVistos').appendRow([String(req.id), u.nombre, `${fecha} ${hora}`]);
    }
    return { ok: true, nuevos: resumenGuiones(u).nuevos };
  });
}

/** "Ya lo grabé" (o deshacerlo: quien lo marcó o Santino). */
function guionGrabado(req, u) {
  const resp = quien(req, u);
  return conLock(() => {
    const { fila, g } = guionVisiblePara(req.id, u);
    if (g.estado === 'borrador') throw new Error('Primero hay que publicarlo');
    const sh = hoja('Guiones');
    if (req.grabado) {
      if (g.estado === 'grabado') throw new Error(`Ya lo marcó ${g.grabadoPor}`);
      const { fecha, hora } = ahora();
      sh.getRange(fila, 4).setValue('grabado');
      sh.getRange(fila, 8, 1, 2).setValues([[resp, `${fecha} ${hora}`]]);
    } else {
      if (g.grabadoPor !== u.nombre && g.grabadoPor !== resp && u.rol !== 'admin') throw new Error(`Solo lo puede desmarcar ${g.grabadoPor}`);
      sh.getRange(fila, 4).setValue('publicado');
      sh.getRange(fila, 8, 1, 2).setValues([['', '']]);
    }
    return guiones(req, u);
  });
}

/* ============================ GRABACIÓN ============================ */

function filaTarea(r) {
  return { id: r[0], pedido: r[1], texto: r[2], responsable: r[3], hecha: r[4], hechaPor: r[5] };
}

function listaGrabaciones() {
  const limite = sumarDias(ahora().fecha, -30);
  const tareas = filas('GrabTareas').map(filaTarea);
  return filas('Grabaciones').map(r => ({
    id: r[1], fecha: r[2], titulo: r[3], descripcion: r[4], para: r[5],
    links: parseLinks(r[6]), fotos: String(r[7] || '').split('\n').filter(Boolean), estado: r[8],
  }))
    .filter(p => p.estado !== 'Cerrado' || (p.para || p.fecha) >= limite)
    .map(p => Object.assign(p, { tareas: tareas.filter(t => t.pedido === p.id) }))
    .sort((a, b) => (a.para || '9999').localeCompare(b.para || '9999'));
}

function grabNuevo(req) {
  const titulo = txt(req.titulo, 120), descripcion = txt(req.descripcion, 2000);
  const para = /^\d{4}-\d{2}-\d{2}$/.test(req.para || '') ? req.para : '';
  const links = parseLinks(req.links).slice(0, 20);
  const lista = (Array.isArray(req.tareas) ? req.tareas : String(req.tareas || '').split('\n'))
    .map(x => txt(x, 150)).filter(Boolean).slice(0, 20);
  const fotos = (Array.isArray(req.fotos) ? req.fotos : []).slice(0, 6);
  if (!titulo) throw new Error('Falta el título');
  if (!para) throw new Error('Falta para cuándo');
  if (!lista.length) throw new Error('Agregá al menos una tarea');
  const { fecha } = ahora();
  const urls = fotos.map((f, i) => guardarFoto(f, `${fecha} ${titulo} ${i + 1}.jpg`, 'CARPETA_GRABACION', 'Mark Point — Referencias de grabación'));
  const id = nuevoId();
  return conLock(() => {
    hoja('Grabaciones').appendRow([new Date(), id, fecha, titulo, descripcion, para, linksTexto(links), urls.join('\n'), 'Abierto']);
    const sh = hoja('GrabTareas');
    lista.forEach(t => sh.appendRow([nuevoId(), id, t, '', '', '']));
    return { ok: true, hoy: fecha, pedidos: listaGrabaciones() };
  });
}

function grabCerrar(req) {
  return conLock(() => {
    hoja('Grabaciones').getRange(buscarFila('Grabaciones', 1, req.id), 9).setValue(req.cerrar === false ? 'Abierto' : 'Cerrado');
    return { ok: true, hoy: ahora().fecha, pedidos: listaGrabaciones() };
  });
}

function grabBorrar(req) {
  return conLock(() => {
    hoja('Grabaciones').deleteRow(buscarFila('Grabaciones', 1, req.id));
    const sh = hoja('GrabTareas');
    const data = filas('GrabTareas');
    for (let i = data.length - 1; i >= 0; i--) if (data[i][1] === String(req.id)) sh.deleteRow(i + 2);
    return { ok: true, hoy: ahora().fecha, pedidos: listaGrabaciones() };
  });
}

function grabTomar(req, user) {
  return conLock(() => {
    const fila = buscarFila('GrabTareas', 0, req.id);
    const t = filaTarea(filas('GrabTareas')[fila - 2]);
    if (t.hecha) throw new Error('Esa tarea ya está hecha');
    if (req.tomar) {
      if (t.responsable && t.responsable !== user.nombre) throw new Error(`Ya la tomó ${t.responsable}`);
      hoja('GrabTareas').getRange(fila, 4).setValue(user.nombre);
    } else {
      if (t.responsable !== user.nombre && user.rol !== 'admin') throw new Error('Solo la puede soltar quien la tomó');
      hoja('GrabTareas').getRange(fila, 4).setValue('');
    }
    return { ok: true, hoy: ahora().fecha, pedidos: listaGrabaciones() };
  });
}

function grabHecha(req, user) {
  const { fecha, hora } = ahora();
  return conLock(() => {
    const fila = buscarFila('GrabTareas', 0, req.id);
    const sh = hoja('GrabTareas');
    const t = filaTarea(filas('GrabTareas')[fila - 2]);
    if (req.hecha) {
      if (t.responsable && t.responsable !== user.nombre && user.rol !== 'admin') throw new Error(`Esa tarea es de ${t.responsable}`);
      if (!t.responsable) sh.getRange(fila, 4).setValue(user.nombre);
      sh.getRange(fila, 5).setValue(`${fecha} ${hora}`);
      sh.getRange(fila, 6).setValue(user.nombre);
    } else {
      if (t.hechaPor !== user.nombre && user.rol !== 'admin') throw new Error('Solo la puede destildar quien la hizo');
      sh.getRange(fila, 5).setValue('');
      sh.getRange(fila, 6).setValue('');
    }
    return { ok: true, hoy: fecha, pedidos: listaGrabaciones() };
  });
}

/* ============================ PANEL (solo admin) ============================ */

function panel(req) {
  const now = ahora();
  const periodo = ['hoy', 'semana', 'mes'].indexOf(req.periodo) >= 0 ? req.periodo : 'hoy';
  const desde = inicioPeriodo(periodo, now.fecha);
  const reg = datosRegistro();
  const fijas = tareasFijas();
  const e = estadoStock();
  const datos = {
    diarias: clavesTurno(),
    checklist: reg.checklist,
    modulos: filas('Modulos').map(filaModulo),
    stock: reg.stock,
    garantias: filas('Garantias').map(filaGarantia),
    tareas: reg.tareas,
    pedidos: filas('Grabaciones').map(r => ({ id: r[1], para: r[5] })),
    org: evaluarOrg(desde, now.fecha, now, fijas, asignaciones(), reg).personas,
  };
  return Object.assign(
    {
      ok: true, periodo, desde, hasta: now.fecha,
      productos: e.productos.map(p => p.producto), categorias: e.categorias.map(c => c.producto),
      escasos: e.productos.filter(p => p.estado === 'Escaso').concat(e.categorias.filter(c => c.estado === 'Algo escaso')),
    },
    calcularPanel(desde, now, usuarios(), datos)
  );
}

function inicioPeriodo(periodo, hoy) {
  if (periodo === 'hoy') return hoy;
  if (periodo === 'mes') return hoy.slice(0, 8) + '01';
  return lunesDe(hoy);
}

function sumarDias(iso, n) {
  const p = iso.split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10);
}

function calcularPanel(desde, now, users, d) {
  const TAREAS = d.diarias;
  const enRango = (f) => f >= desde && f <= now.fecha;

  const turnos = {};
  d.checklist.forEach(r => {
    if (!enRango(r.fecha)) return;
    const k = r.fecha + '|' + r.turno;
    if (!turnos[k]) turnos[k] = { tareas: {}, nombres: {} };
    turnos[k].tareas[r.tarea + ' (' + (r.momento || 'Salida') + ')'] = true;
    turnos[k].nombres[r.nombre] = true;
  });
  const completo = (k) => !!turnos[k] && TAREAS.every(x => turnos[k].tareas[x]);
  const evaluables = [], incompletos = [];
  for (let f = desde; f <= now.fecha; f = sumarDias(f, 1)) {
    const p = f.split('-').map(Number);
    if (new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay() === 0) continue;
    TURNOS.forEach(turno => {
      const k = f + '|' + turno;
      const cerrado = f < now.fecha || now.hora >= CIERRE[turno];
      if (!cerrado && !completo(k)) return;
      evaluables.push(k);
      if (!completo(k)) {
        const t = turnos[k];
        incompletos.push({ fecha: f, turno, nombres: t ? Object.keys(t.nombres) : [], faltan: TAREAS.filter(x => !(t && t.tareas[x])) });
      }
    });
  }
  incompletos.reverse();
  const hoy = {};
  TURNOS.forEach(turno => {
    const t = turnos[now.fecha + '|' + turno];
    const hechas = t ? TAREAS.filter(x => t.tareas[x]).length : 0;
    hoy[turno] = {
      hechas, total: TAREAS.length,
      estado: hechas === TAREAS.length ? 'completo' : (now.hora >= CIERRE[turno] ? 'incompleto' : 'pendiente'),
      nombres: t ? Object.keys(t.nombres) : [],
    };
  });

  const mods = d.modulos.filter(m => enRango(m.fecha));
  const stock = d.stock.filter(s => enRango(s.fecha));
  const paraDe = {};
  d.pedidos.forEach(p => { paraDe[p.id] = p.para; });
  const tareasHechas = d.tareas.filter(t => t.hecha && enRango(String(t.hecha).slice(0, 10)));

  // Revisiones de stock: una por día y chequeo, con lo último que se marcó de cada cosa
  const porClave = {};
  stock.forEach(s => { const k = s.fecha + '|' + (s.chequeo || ''); (porClave[k] = porClave[k] || []).push(s); });
  const revisiones = Object.keys(porClave).sort().reverse().map(k => {
    const ult = {};
    porClave[k].forEach(s => { ult[s.producto] = s; });
    const items = Object.keys(ult).map(x => ult[x]);
    const nombres = {};
    items.forEach(s => { nombres[s.nombre] = true; });
    return {
      fecha: k.split('|')[0], chequeo: k.split('|')[1], nombres: Object.keys(nombres), items,
      ok: items.filter(s => s.estado === 'OK').length,
      mas: items.filter(s => s.estado === '+10').length,
      escasos: items.filter(s => s.estado === 'Escaso' || s.estado === 'Algo escaso').length,
    };
  });

  const color = (pct) => (pct == null ? 'gris' : pct >= 90 ? 'verde' : pct >= 70 ? 'amarillo' : 'rojo');
  const personas = users.filter(u => u.rol !== 'admin').map(u => {
    const n = u.nombre;
    let t = 0, c = 0;
    evaluables.forEach(k => {
      if (!turnos[k] || !turnos[k].nombres[n]) return;
      t++;
      if (completo(k)) c++;
    });
    const pct = t ? Math.round(c * 100 / t) : null;
    const misHechas = tareasHechas.filter(x => x.hechaPor === n);
    const aTiempo = misHechas.filter(x => !paraDe[x.pedido] || String(x.hecha).slice(0, 10) <= paraDe[x.pedido]).length;
    let garMovs = 0;
    d.garantias.forEach(g => String(g.historial || '').split('\n').forEach(l => {
      if (enRango(l.slice(0, 10)) && l.indexOf(' ' + n + ': ') === 16 && !/: Recibido/.test(l)) garMovs++;
    }));
    return {
      nombre: n, pct, color: color(pct),
      checklist: { turnos: t, completos: c, pct, tareas: d.checklist.filter(r => r.nombre === n && enRango(r.fecha)).length },
      organizacion: d.org[n] || { asignadas: 0, cumplidas: 0, porOtro: 0, sinHacer: 0 },
      modulos: { cargados: mods.filter(m => m.nombre === n).length, conDuda: mods.filter(m => m.nombre === n && m.duda === 'SÍ').length },
      stock: { marcas: stock.filter(s => s.nombre === n).length, revisiones: revisiones.filter(r => r.nombres.indexOf(n) >= 0).length },
      garantias: { cargadas: d.garantias.filter(g => g.cargo === n && enRango(g.fecha)).length, actualizaciones: garMovs },
      grabacion: {
        hechas: misHechas.length, aTiempo, tarde: misHechas.length - aTiempo,
        pendientes: d.tareas.filter(x => x.responsable === n && !x.hecha).length,
        vencidas: d.tareas.filter(x => x.responsable === n && !x.hecha && paraDe[x.pedido] && paraDe[x.pedido] < now.fecha).length,
      },
      ultimas: d.checklist.filter(r => r.nombre === n)
        .sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora)).slice(0, 3)
        .map(r => ({ tarea: r.tarea, fecha: r.fecha, hora: r.hora })),
    };
  });

  const completos = evaluables.filter(completo).length;
  return {
    resumen: {
      turnosCompletos: completos, turnosEvaluados: evaluables.length,
      pct: evaluables.length ? Math.round(completos * 100 / evaluables.length) : null,
      modulos: mods.length, conDuda: mods.filter(m => m.duda === 'SÍ').length,
    },
    hoy, personas, incompletos, revisiones,
    modulos: mods.slice().reverse(),
  };
}

/* ============================ REPORTES (solo admin) ============================ */

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const ddmm = (f) => f.slice(8, 10) + '/' + f.slice(5, 7);
const ultimoDiaMes = (f) => { const p = f.split('-').map(Number); return new Date(Date.UTC(p[0], p[1], 0)).toISOString().slice(0, 10); };
const cerro = (fecha, now) => fecha < now.fecha || (fecha === now.fecha && now.hora >= CIERRE_LOCAL);

/**
 * Períodos ya cerrados, del más nuevo al más viejo:
 * semana = lunes a sábado (se cierra el sábado 20:30); mes = hasta el último día (20:30).
 */
function periodosCerrados(now) {
  const fechas = filas('Checklist').map(r => r[1]).concat(filas('Modulos').map(r => r[1]), filas('Stock').map(r => r[1]))
    .filter(f => /^\d{4}-\d{2}-\d{2}$/.test(f)).sort();
  const inicio = fechas[0] || now.fecha;
  const out = [];
  for (let lun = lunesDe(inicio); lun <= now.fecha; lun = sumarDias(lun, 7)) {
    const sab = sumarDias(lun, 5);
    if (cerro(sab, now)) out.push({ tipo: 'semanal', desde: lun, hasta: sab, titulo: 'Semana del ' + ddmm(lun) + ' al ' + ddmm(sab) });
  }
  for (let ini = inicio.slice(0, 8) + '01'; ini <= now.fecha; ini = sumarDias(ultimoDiaMes(ini), 1)) {
    const fin = ultimoDiaMes(ini);
    const m = Number(ini.slice(5, 7)) - 1;
    if (cerro(fin, now)) out.push({ tipo: 'mensual', desde: ini, hasta: fin, titulo: MESES[m].charAt(0).toUpperCase() + MESES[m].slice(1) + ' ' + ini.slice(0, 4) });
  }
  return out.sort((a, b) => (b.hasta + b.tipo).localeCompare(a.hasta + a.tipo));
}

function reportes() {
  const guardados = filas('Reportes').map(r => r[1] + '|' + r[2]);
  return { ok: true, items: periodosCerrados(ahora()).map(p => Object.assign(p, { generado: guardados.indexOf(p.tipo + '|' + p.desde) >= 0 })) };
}

/** Devuelve el reporte de un período cerrado. Se guarda la primera vez; con regenerar se recalcula. */
function reporte(req) {
  const p = periodosCerrados(ahora()).find(x => x.tipo === req.tipo && x.desde === req.desde);
  if (!p) throw new Error('Ese reporte todavía no está disponible');
  return conLock(() => {
    const sh = hoja('Reportes');
    const data = filas('Reportes');
    const i = data.findIndex(r => r[1] === p.tipo && r[2] === p.desde);
    if (i >= 0 && !req.regenerar) return { ok: true, reporte: JSON.parse(data[i][4]) };
    const rep = calcularReporte(p);
    if (i >= 0) sh.getRange(i + 2, 1, 1, 5).setValues([[new Date(), p.tipo, p.desde, p.hasta, JSON.stringify(rep)]]);
    else sh.appendRow([new Date(), p.tipo, p.desde, p.hasta, JSON.stringify(rep)]);
    return { ok: true, reporte: rep };
  });
}

function calcularReporte(p) {
  const desde = p.desde, hasta = p.hasta;
  const now = { fecha: hasta, hora: '23:59' };
  const enR = (f) => f >= desde && f <= hasta;
  const reg = datosRegistro();
  const fijas = tareasFijas();
  const modulos = filas('Modulos').map(filaModulo);
  const garantias = filas('Garantias').map(filaGarantia);
  const org = evaluarOrg(desde, hasta, now, fijas, asignaciones(), reg).personas;
  const panelP = calcularPanel(desde, now, usuarios(), {
    diarias: clavesTurno(), checklist: reg.checklist, modulos, stock: reg.stock, garantias, tareas: reg.tareas,
    pedidos: filas('Grabaciones').map(r => ({ id: r[1], para: r[5] })), org,
  });

  // Módulos y plata
  const mods = modulos.filter(m => enR(m.fecha));
  const conCli = mods.filter(m => m.cliente);
  const plata = {
    total: conCli.reduce((s, m) => s + m.total, 0),
    cobrado: conCli.reduce((s, m) => s + (m.pago === 'Pagado' ? m.total : m.sena), 0),
    aCobrar: conCli.reduce((s, m) => s + m.saldo, 0),
  };

  // Stock: chequeos hechos vs. esperados (2 por semana) y lo que se marcó escaso
  const st = reg.stock.filter(s => enR(s.fecha));
  const semanas = [];
  for (let f = lunesDe(desde); f <= hasta; f = sumarDias(f, 7)) semanas.push(f);
  const hechos = {};
  st.forEach(s => { if (s.chequeo) hechos[lunesDe(s.fecha) + '|' + s.chequeo] = true; });
  const escasos = {};
  st.forEach(s => {
    if (s.estado !== 'Escaso' && s.estado !== 'Algo escaso') return;
    const e = escasos[s.producto] = escasos[s.producto] || { producto: s.producto, veces: 0, nota: '' };
    e.veces++;
    if (s.nota) e.nota = s.nota;
  });

  // Garantías
  const cierreDe = (g) => {
    const l = String(g.historial || '').split('\n').filter(x => / (Entregado|Rechazado)( —|$)/.test(x)).pop();
    return l ? l.slice(0, 10) : '';
  };
  const gar = {
    ingresadas: garantias.filter(g => enR(g.fecha)).length,
    cerradas: garantias.filter(g => enR(cierreDe(g))).length,
    abiertas: garantias.filter(g => g.fecha <= hasta && !(cierreDe(g) && cierreDe(g) <= hasta)).length,
  };

  // Por persona
  const personas = panelP.personas.map(x => ({
    nombre: x.nombre, color: x.color, pct: x.pct,
    checklist: x.checklist, organizacion: x.organizacion, modulos: x.modulos.cargados, conDuda: x.modulos.conDuda,
    stock: x.stock.revisiones, garantias: x.garantias.cargadas, grabacion: x.grabacion,
  }));
  const sumO = personas.reduce((a, x) => ({ asig: a.asig + x.organizacion.asignadas, cump: a.cump + x.organizacion.cumplidas }), { asig: 0, cump: 0 });
  const grab = personas.reduce((a, x) => ({ hechas: a.hechas + x.grabacion.hechas, tarde: a.tarde + x.grabacion.tarde, vencidas: a.vencidas + x.grabacion.vencidas }), { hechas: 0, tarde: 0, vencidas: 0 });
  const r = panelP.resumen;
  const pct = (a, b) => (b ? Math.round(a * 100 / b) : null);

  // Lo importante, en criollo
  const destacados = [];
  const conDatos = personas.filter(x => x.pct != null).sort((a, b) => b.pct - a.pct);
  if (r.pct != null) destacados.push(`Checklist: ${r.pct}% de los turnos completos (${r.turnosCompletos} de ${r.turnosEvaluados}).`);
  if (conDatos.length && conDatos[0].pct >= 70) destacados.push(`Mejor cumplimiento: ${conDatos[0].nombre} (${conDatos[0].pct}%).`);
  const flojos = conDatos.filter(x => x.pct < 70);
  if (flojos.length) destacados.push(`Atención (checklist debajo de 70%): ${flojos.map(x => x.nombre + ' ' + x.pct + '%').join(', ')}.`);
  if (sumO.asig) destacados.push(`Organización: ${sumO.cump} de ${sumO.asig} tareas asignadas las hizo quien le tocaba (${pct(sumO.cump, sumO.asig)}%).`);
  destacados.push(`Módulos: ${mods.length} cargados, ${r.conDuda} con duda.`);
  if (plata.aCobrar) destacados.push(`Quedan $ ${plata.aCobrar.toLocaleString('es-AR')} a cobrar de módulos.`);
  destacados.push(`Stock: ${Object.keys(hechos).length} de ${semanas.length * 2} chequeos hechos.`);
  if (Object.keys(escasos).length) destacados.push(`Se marcó escaso: ${Object.keys(escasos).slice(0, 5).join(', ')}${Object.keys(escasos).length > 5 ? '…' : ''}.`);
  if (gar.abiertas) destacados.push(`Garantías: ${gar.abiertas} abiertas al cierre.`);
  if (grab.tarde || grab.vencidas) destacados.push(`Grabación: ${grab.tarde} tareas entregadas tarde, ${grab.vencidas} vencidas sin hacer.`);

  return {
    tipo: p.tipo, titulo: p.titulo, desde, hasta, generado: ahora().fecha + ' ' + ahora().hora,
    destacados,
    checklist: { pct: r.pct, completos: r.turnosCompletos, evaluados: r.turnosEvaluados, incompletos: panelP.incompletos.length },
    organizacion: { asignadas: sumO.asig, cumplidas: sumO.cump, pct: pct(sumO.cump, sumO.asig) },
    modulos: { cargados: mods.length, conDuda: r.conDuda, conCliente: conCli.length, plata },
    stock: { chequeos: Object.keys(hechos).length, esperados: semanas.length * 2, escasos: Object.keys(escasos).map(k => escasos[k]) },
    garantias: gar,
    grabacion: grab,
    personas,
  };
}

/* ============================ UTILIDADES ============================ */

function ahora() {
  const d = new Date();
  return { fecha: Utilities.formatDate(d, TZ, 'yyyy-MM-dd'), hora: Utilities.formatDate(d, TZ, 'HH:mm') };
}

const txt = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const nuevoId = () => Utilities.getUuid().slice(0, 8);

/** Devuelve la hoja. Si no existe la crea; si le faltan columnas nuevas, las agrega a la derecha sin tocar datos. */
function hoja(nombre) {
  const ss = SpreadsheetApp.getActive();
  const def = HOJAS[nombre];
  let sh = ss.getSheetByName(nombre);
  if (!sh) sh = ss.insertSheet(nombre);
  if (sh.getLastRow() === 0) {
    def.texto.forEach(col => sh.getRange(col + ':' + col).setNumberFormat('@'));
    sh.appendRow(def.cols);
    sh.getRange(1, 1, 1, def.cols.length).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < def.cols.length) {
    const desde = sh.getLastColumn() + 1;
    def.texto.forEach(col => { if (col.charCodeAt(0) - 64 >= desde) sh.getRange(col + ':' + col).setNumberFormat('@'); });
    sh.getRange(1, desde, 1, def.cols.length - desde + 1).setValues([def.cols.slice(desde - 1)]);
    sh.getRange(1, desde, 1, def.cols.length - desde + 1).setFontWeight('bold');
  }
  return sh;
}

function filas(nombre) {
  const sh = hoja(nombre);
  const n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, HOJAS[nombre].cols.length).getDisplayValues();
}

function buscarFila(nombre, col, id) {
  const data = filas(nombre);
  for (let i = 0; i < data.length; i++) if (data[i][col] && data[i][col] === String(id)) return i + 2;
  throw new Error('No encontré ese registro (puede que lo hayan borrado). Actualizá la pantalla.');
}

function carpeta(clave, nombre) {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty(clave);
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* se borró: se crea otra */ }
  }
  const f = DriveApp.createFolder(nombre);
  props.setProperty(clave, f.getId());
  return f;
}

function guardarFoto(dataUrl, nombreArchivo, clave, nombreCarpeta) {
  const m = /^data:(image\/[\w+.-]+);base64,(.+)$/.exec(String(dataUrl));
  if (!m) throw new Error('Foto inválida');
  if (m[2].length > 6 * 1024 * 1024) throw new Error('La foto es muy pesada');
  const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], nombreArchivo);
  const file = carpeta(clave, nombreCarpeta).createFile(blob);
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { /* política de la cuenta */ }
  return file.getUrl();
}

function conLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { return fn(); } finally { lock.releaseLock(); }
}
