// ============================================================
//  fën asistencia — Apps Script API v5.6.0  (2026-12-02)
//
//  Implementar como App web: ejecutar como Yo, acceso "Cualquier persona".
//  El acceso público es necesario para que GitHub Pages pueda llamar al
//  script; la seguridad la pone ESTE código: ninguna acción funciona sin
//  una sesión válida (ver "Quién puede hacer qué", más abajo).
//
//  Cambios respecto a v4:
//   - Las llamadas van por POST con el cuerpo en JSON. Si Google desvía un POST
//     y llega como GET (pasa a veces en navegadores con varias cuentas de
//     Google abiertas), la app lo detecta y reintenta por GET (v5.0.1).
//   - Cada escritura lleva una clave única: si llega dos veces, se ejecuta una.
//   - Panel admin: la contraseña se revisa aquí, nunca en el navegador.
//     Se guarda cifrada en las propiedades del script, no en la planilla.
//   - Tablet: cada dispositivo se autoriza una vez con la contraseña admin.
//   - PIN: se guardan cifrados (con una clave secreta que no está en la
//     planilla) y como texto, así un PIN como 0123 ya no se convierte en 123.
//     5 intentos fallidos bloquean a esa persona por 10 minutos.
//   - Marcar entrada/salida exige haber ingresado el PIN correcto hace
//     menos de 2 minutos.
//   - Editar un registro guarda el antes y el después en "historial_cambios".
//     Nada se borra.
//   - Bloqueo (LockService) en todas las escrituras.
//
//  v5.6.0: Aviso de turno abierto. Cada 15 minutos (tarea programada que crea
//          instalarAvisos, una sola vez desde el editor) revisa los turnos sin
//          salida: si pasaron más de 2 horas de la salida pactada, manda UN correo
//          al administrador y a la persona. Las horas extra no cambian: se cuentan
//          por semana, con minutos exactos, y todas quedan autorizadas.
//  v5.5.0: Jornada desde Sistema Fën. La ficha del trabajador en Sistema Fën
//          envía horas semanales, horario pactado, ingreso y saldo inicial de
//          vacaciones (setJornada, columna K "jornada"). Con eso se calcula el
//          saldo de vacaciones (1,25 días hábiles por mes completo), que se ve en
//          la tablet y en Sistema Fën. fichasJornada entrega a Sistema Fën las
//          personas y los comprobantes firmados (enlace de Drive).
//  v5.4.0: Vacaciones y cierre del 25.
//   - Cada persona pide vacaciones desde "mis horas" (desde, hasta, comentario).
//     Se cuentan días hábiles: lunes a viernes sin feriados (el sábado es
//     inhábil para el feriado legal, art. 69 del Código del Trabajo).
//     El panel autoriza o rechaza, genera el comprobante en PDF y sube el
//     comprobante firmado y escaneado: queda en una carpeta de Drive.
//   - Cierre del mes al día 25 (solo contrato): el panel guarda lo que se
//     informó a la contadora (real del 1 al 25 + proyección del 26 al fin de
//     mes) en la hoja "cierres"; el mes siguiente calcula la diferencia.
//   Hojas nuevas (se crean solas): "vacaciones" y "cierres".
//  v5.3.0: "Mis horas" en la tablet. Cada persona, con su PIN, ve su horario
//   pactado, sus marcas de la semana, las horas de cada día contra lo pactado
//   y las horas extra de la semana. Puede pedir corregir un registro o agregar
//   un día que le falta (con motivo obligatorio); el panel aprueba o rechaza.
//   Hojas nuevas o columnas nuevas (se crean solas): "solicitudes" y la
//   columna J "horario" en "trabajadores" (horario pactado por día, en JSON).
//  v5.2.0: claves de servicio también para Gastos y B2B.
//  v5.1.0: Asistencia es también el "llavero" de Fën. Otras apps de Fën
//   (por ahora Producción) le preguntan, de servidor a servidor y con una
//   clave de servicio, si la contraseña del dueño o el PIN de una persona
//   son correctos. Así hay UNA sola contraseña de dueño y UN solo PIN por
//   persona para todas las apps. Ver crearClaveServicioProduccion().
//
//  Instalación (una vez): ver README.md → función instalarSeguridad().
// ============================================================

const VERSION = '5.7.0';   // v5.7.0: la corrección también puede pedir el tipo de día (ordinaria / feriado)

const SESION_ADMIN_DIAS   = 30;    // cuánto dura la sesión del panel en un dispositivo
const SESION_TABLET_DIAS  = 400;   // la tablet queda autorizada ~1 año
const PIN_TOKEN_SEG       = 120;   // tiempo para marcar después de ingresar el PIN
const VER_TOKEN_SEG       = 600;   // v5.3.0: "Mis horas" queda abierto hasta 10 min (solo para ver y pedir correcciones, no para marcar)
const SEMANAS_ATRAS       = 8;     // v5.3.0: cuántas semanas hacia atrás puede mirar cada persona
const MAX_INTENTOS        = 5;     // intentos fallidos antes de bloquear
const BLOQUEO_PIN_SEG     = 600;   // 10 min de bloqueo por persona
const BLOQUEO_ADMIN_SEG   = 900;   // 15 min de bloqueo del panel
const CORREO_ADMIN        = 'emmanuel.vepal@gmail.com';

// Columnas de "trabajadores" (base 0)
const T = { correo: 0, nombre: 1, tipo: 2, horasSemana: 3, valorHora: 4, activo: 5, admin: 6, pin: 7, dias: 8, horario: 9, jornada: 10 };
// v5.5.0 · Columna K "jornada": JSON { ingreso, saldoInicial, saldoDesde, origen, en } que envía Sistema Fën
// v5.3.0 · Columnas de "solicitudes" (base 0)
const S = { id: 0, creada: 1, correo: 2, nombre: 3, registroId: 4, fecha: 5, entradaAntes: 6, salidaAntes: 7,
            entrada: 8, salida: 9, motivo: 10, estado: 11, respuesta: 12, resueltaPor: 13, resueltaEn: 14,
            jornadaAntes: 15, jornada: 16 };   // v5.7.0: tipo de jornada (ordinaria / feriado) antes y pedido
// v5.4.0 · Columnas de "vacaciones" y "cierres" (base 0)
const V = { id: 0, creada: 1, correo: 2, nombre: 3, desde: 4, hasta: 5, dias: 6, comentario: 7, estado: 8,
            respuesta: 9, resueltaPor: 10, resueltaEn: 11, archivoId: 12, archivoNombre: 13, subidoEn: 14 };
const V_TITULOS = ['id', 'creada', 'correo', 'nombre', 'desde', 'hasta', 'dias_habiles', 'comentario', 'estado',
                   'respuesta', 'resuelta_por', 'resuelta_en', 'archivo_id', 'archivo_nombre', 'subido_en'];
const C_TITULOS = ['mes', 'cerrado_en', 'por', 'datos'];
const ARCHIVO_MAX_BYTES = 8 * 1024 * 1024;
const S_TITULOS = ['id', 'creada', 'correo', 'nombre', 'registroId', 'fecha', 'entrada_antes', 'salida_antes',
                   'entrada_pedida', 'salida_pedida', 'motivo', 'estado', 'respuesta', 'resuelta_por', 'resuelta_en',
                   'jornada_antes', 'jornada_pedida'];
// Columnas de "registros" (base 0)
const R = { id: 0, correo: 1, nombre: 2, fecha: 3, entrada: 4, salida: 5, jornada: 6, horas: 7, obs: 8, ingresadoPor: 9 };

// ── Quién puede hacer qué ─────────────────────────────────
//   publico : no requiere sesión
//   equipo  : tablet autorizada o panel admin
//   pin     : además requiere el permiso que entrega verifyPin
//   ver     : v5.3.0 · el permiso del PIN o el de "Mis horas" (10 min); sirve para mirar y pedir correcciones, no para marcar
//   admin   : solo el panel admin
//   servicio: otra app de Fën (servidor a servidor), con su clave de servicio
const ACCIONES = {
  ping:                 { nivel: 'publico', fn: () => ({ ok: true, version: VERSION }) },
  loginAdmin:           { nivel: 'publico', fn: loginAdmin },
  autorizarDispositivo: { nivel: 'publico', fn: autorizarDispositivo },

  getWorkers:           { nivel: 'equipo',  fn: getWorkers },
  verifyPin:            { nivel: 'equipo',  fn: verifyPin },

  getOpenShift:         { nivel: 'pin',     fn: (p, ses) => getOpenShift(p._email) },
  checkIn:              { nivel: 'pin',     fn: checkIn,         escribe: true },
  checkOut:             { nivel: 'pin',     fn: checkOut,        escribe: true },
  solicitarEstado:      { nivel: 'pin',     fn: solicitarEstado },
  misHoras:             { nivel: 'ver',     fn: misHoras },
  pedirCorreccion:      { nivel: 'ver',     fn: pedirCorreccion, escribe: true },
  pedirVacaciones:      { nivel: 'ver',     fn: pedirVacaciones, escribe: true },
  anularMisVacaciones:  { nivel: 'ver',     fn: anularMisVacaciones, escribe: true },

  adminDatos:           { nivel: 'admin',   fn: adminDatos },
  getRegistros:         { nivel: 'admin',   fn: getRegistros },
  editarRegistro:       { nivel: 'admin',   fn: editarRegistro,  escribe: true },
  agregarRegistro:      { nivel: 'admin',   fn: agregarRegistro, escribe: true },
  agregarBono:          { nivel: 'admin',   fn: agregarBono,     escribe: true },
  setPin:               { nivel: 'admin',   fn: setPin,          escribe: true },
  setDiasLaborales:     { nivel: 'admin',   fn: setDiasLaborales, escribe: true },
  setHorario:           { nivel: 'admin',   fn: setHorario,      escribe: true },
  setJornada:           { nivel: 'admin',   fn: setJornada,      escribe: true },   // v5.5.0 · desde Sistema Fën
  fichasJornada:        { nivel: 'admin',   fn: fichasJornada },                     // v5.5.0 · para Sistema Fën
  listarSolicitudes:    { nivel: 'admin',   fn: listarSolicitudes },
  resolverSolicitud:    { nivel: 'admin',   fn: resolverSolicitud, escribe: true },
  listarVacaciones:     { nivel: 'admin',   fn: () => ({ vacaciones: leerVacaciones() }) },
  resolverVacaciones:   { nivel: 'admin',   fn: resolverVacaciones, escribe: true },
  subirComprobante:     { nivel: 'admin',   fn: subirComprobante, escribe: true },
  guardarCierre:        { nivel: 'admin',   fn: guardarCierre,   escribe: true },
  cambiarClaveAdmin:    { nivel: 'admin',   fn: cambiarClaveAdmin, escribe: true },
  listarDispositivos:   { nivel: 'admin',   fn: listarDispositivos },
  revocarDispositivo:   { nivel: 'admin',   fn: revocarDispositivo, escribe: true },
  logout:               { nivel: 'admin',   fn: logout },

  srvPing:              { nivel: 'servicio', fn: () => ({ success: true, version: VERSION }) },
  srvPersonas:          { nivel: 'servicio', fn: srvPersonas },
  srvVerificarAdmin:    { nivel: 'servicio', fn: srvVerificarAdmin },
  srvVerificarPin:      { nivel: 'servicio', fn: srvVerificarPin },
};

function doGet(e) {
  const prm = (e && e.parameter) || {};
  if (prm.action === 'ping') return jsonResponse({ ok: true, version: VERSION });
  // Respaldo: la app usa POST, pero si Google convirtió el POST en GET, la app
  // reintenta mandando el mismo JSON en el parámetro "p". Las acciones sueltas
  // en la URL (como en v4) siguen sin aceptarse.
  if (prm.p) {
    let datos;
    try { datos = JSON.parse(prm.p); } catch (err) { return jsonResponse({ error: 'Solicitud inválida', code: 'formato' }); }
    return jsonResponse(despachar(datos));
  }
  return jsonResponse({ error: 'Solicitud sin datos: la app reintentará.', code: 'version' });
}

function doPost(e) {
  let p = {};
  try {
    p = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return jsonResponse({ error: 'Solicitud inválida', code: 'formato' });
  }
  return jsonResponse(despachar(p));
}

function despachar(p) {
  const def = Object.prototype.hasOwnProperty.call(ACCIONES, String(p.action)) ? ACCIONES[p.action] : null;
  if (!def) return { error: 'Acción no reconocida: ' + p.action, code: 'accion' };

  try {
    let ses = null;
    if (def.nivel === 'servicio') {
      if (!servicioValido(p.servicio, p.claveServicio)) return { error: 'Servicio no autorizado.', code: 'servicio' };
    } else if (def.nivel !== 'publico') {
      ses = leerSesion(p.token);
      if (!ses) return { error: 'Sesión vencida o dispositivo no autorizado.', code: 'sesion' };
      if (def.nivel === 'admin' && ses.rol !== 'admin') {
        return { error: 'Solo el administrador puede hacer esto.', code: 'permiso' };
      }
      if (def.nivel === 'pin') {
        const email = leerPinToken(p.pinToken);
        if (!email) return { error: 'Vuelve a ingresar tu PIN.', code: 'pin' };
        p._email = email;
      }
      if (def.nivel === 'ver') {   // v5.3.0
        const email = leerPinToken(p.pinToken) || leerVerToken(p.verToken);
        if (!email) return { error: 'Vuelve a ingresar tu PIN.', code: 'pin' };
        p._email = email;
      }
    }

    if (!def.escribe) return def.fn(p, ses);

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(20000)) return { error: 'El sistema está ocupado, intenta de nuevo en unos segundos.', code: 'ocupado' };
    try {
      // Una misma escritura (misma clave "idem") nunca se ejecuta dos veces:
      // si ya se hizo, se devuelve el mismo resultado.
      const idem = typeof p.idem === 'string' && /^[a-z0-9-]{8,64}$/i.test(p.idem) ? 'idem_' + p.idem : null;
      if (idem) {
        const previo = cache().get(idem);
        if (previo) return JSON.parse(previo);
      }
      const r = def.fn(p, ses);
      if (idem) cache().put(idem, JSON.stringify(r), 600);
      return r;
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return { error: String(err && err.message || err) };
  }
}

// ═══════════════════════════════════════════════════════════
//  Sesiones, claves y PIN
// ═══════════════════════════════════════════════════════════

function props() { return PropertiesService.getScriptProperties(); }
function cache() { return CacheService.getScriptCache(); }

function sha256Hex(texto) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texto, Utilities.Charset.UTF_8);
  return bytes.map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
}

function tokenAleatorio() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

function pepper() {
  const v = props().getProperty('PEPPER');
  if (!v) throw new Error('Falta instalar la seguridad: ejecuta instalarSeguridad() una vez desde el editor.');
  return v;
}

// Contraseña admin: sal + 500 rondas de SHA-256 con la clave secreta (pepper).
function hashClave(clave, sal) {
  let h = sal + '|' + clave;
  const pep = pepper();
  for (let i = 0; i < 500; i++) h = sha256Hex(pep + h);
  return h;
}

function claveCorrecta(clave) {
  const guardado = props().getProperty('ADMIN_HASH');
  if (!guardado || typeof clave !== 'string' || !clave) return false;
  const [sal, hash] = guardado.split('$');
  return hashClave(clave, sal) === hash;
}

function guardarClave(clave) {
  const sal = tokenAleatorio().slice(0, 16);
  props().setProperty('ADMIN_HASH', sal + '$' + hashClave(clave, sal));
}

// Bloqueo por intentos fallidos (se guarda en caché: se limpia solo).
function estaBloqueado(clave) {
  return Number(cache().get('bloq_' + clave) || 0) >= MAX_INTENTOS;
}
function registrarFallo(clave, segundos) {
  const n = Number(cache().get('bloq_' + clave) || 0) + 1;
  cache().put('bloq_' + clave, String(n), segundos);
  return MAX_INTENTOS - n;
}
function limpiarFallos(clave) { cache().remove('bloq_' + clave); }

function crearSesion(rol, nombre, dias) {
  const token = tokenAleatorio();
  const id = sha256Hex(token).slice(0, 24);
  const ses = { id, rol, nombre: nombre || '', creada: new Date().toISOString(),
                vence: Date.now() + dias * 86400000 };
  props().setProperty('SES_' + id, JSON.stringify(ses));
  limpiarSesionesVencidas();
  return token;
}

// Borra sesiones vencidas para que no se acumulen en las propiedades del script.
function limpiarSesionesVencidas() {
  const todas = props().getProperties();
  Object.keys(todas).forEach(k => {
    if (k.indexOf('SES_') !== 0) return;
    try { if (JSON.parse(todas[k]).vence < Date.now()) props().deleteProperty(k); }
    catch (e) { props().deleteProperty(k); }
  });
}

function leerSesion(token) {
  if (!token || typeof token !== 'string') return null;
  const id = sha256Hex(token).slice(0, 24);
  const raw = props().getProperty('SES_' + id);
  if (!raw) return null;
  const ses = JSON.parse(raw);
  if (Date.now() > ses.vence) { props().deleteProperty('SES_' + id); return null; }
  return ses;
}

function loginAdmin(p) {
  if (estaBloqueado('admin')) return { error: 'Demasiados intentos. Espera 15 minutos.', code: 'bloqueado' };
  if (!claveCorrecta(p.password)) {
    const quedan = registrarFallo('admin', BLOQUEO_ADMIN_SEG);
    return { error: quedan > 0 ? 'Clave incorrecta.' : 'Demasiados intentos. Espera 15 minutos.', code: 'clave' };
  }
  limpiarFallos('admin');
  return { success: true, token: crearSesion('admin', p.dispositivo || 'panel', SESION_ADMIN_DIAS) };
}

function autorizarDispositivo(p) {
  if (estaBloqueado('admin')) return { error: 'Demasiados intentos. Espera 15 minutos.', code: 'bloqueado' };
  if (!claveCorrecta(p.password)) {
    registrarFallo('admin', BLOQUEO_ADMIN_SEG);
    return { error: 'Clave incorrecta.', code: 'clave' };
  }
  limpiarFallos('admin');
  const nombre = String(p.nombre || 'tablet').slice(0, 40);
  return { success: true, token: crearSesion('tablet', nombre, SESION_TABLET_DIAS) };
}

function logout(p) {
  const id = sha256Hex(p.token).slice(0, 24);
  props().deleteProperty('SES_' + id);
  return { success: true };
}

function cambiarClaveAdmin(p) {
  if (!claveCorrecta(p.actual)) return { error: 'La clave actual no es correcta.', code: 'clave' };
  const nueva = String(p.nueva || '');
  if (nueva.length < 10) return { error: 'La clave nueva debe tener al menos 10 caracteres.' };
  guardarClave(nueva);
  return { success: true };
}

function listarDispositivos(p, ses) {
  const todas = props().getProperties();
  const lista = Object.keys(todas).filter(k => k.indexOf('SES_') === 0).map(k => {
    const s = JSON.parse(todas[k]);
    return { id: s.id, rol: s.rol, nombre: s.nombre, creada: s.creada,
             vence: new Date(s.vence).toISOString(), estaSesion: s.id === ses.id };
  }).filter(s => new Date(s.vence).getTime() > Date.now());
  lista.sort((a, b) => a.creada < b.creada ? 1 : -1);
  return { dispositivos: lista };
}

function revocarDispositivo(p) {
  if (!/^[0-9a-f]{24}$/.test(String(p.id || ''))) return { error: 'Dispositivo inválido' };
  props().deleteProperty('SES_' + p.id);
  return { success: true };
}

// PIN: "h1$<sal>$<hash>" guardado como texto en la columna H.
function hashPin(pin, sal) { return sha256Hex(pepper() + '|' + sal + '|' + pin); }
function pinCifrado(pin) {
  const sal = tokenAleatorio().slice(0, 12);
  return 'h1$' + sal + '$' + hashPin(pin, sal);
}
function pinCoincide(guardado, pin) {
  const g = String(guardado);
  if (g.indexOf('h1$') !== 0) return false; // sin cifrar: debe pasar por instalarSeguridad()
  const partes = g.split('$');
  return hashPin(pin, partes[1]) === partes[2];
}

function leerPinToken(t) {
  if (!t || typeof t !== 'string') return null;
  return cache().get('pt_' + t);
}

function leerVerToken(t) {   // v5.3.0
  if (!t || typeof t !== 'string') return null;
  return cache().get('vt_' + t);
}

function verifyPin(p) {
  const email = String(p.email || '');
  const pin = String(p.pin || '');
  if (!/^\d{4}$/.test(pin)) return { error: 'El PIN tiene 4 dígitos.' };
  if (estaBloqueado('pin_' + email)) return { error: 'Demasiados intentos. Espera 10 minutos o avisa al administrador.', code: 'bloqueado' };

  const fila = buscarTrabajador(email);
  if (!fila) return { error: 'Trabajador no encontrado' };
  const guardado = fila.valores[T.pin];
  if (guardado === '' || guardado === null) return { error: 'Este trabajador no tiene PIN asignado. Contacta al administrador.' };

  if (!pinCoincide(guardado, pin)) {
    const quedan = registrarFallo('pin_' + email, BLOQUEO_PIN_SEG);
    return { error: quedan > 0 ? 'PIN incorrecto' : 'Demasiados intentos. Espera 10 minutos o avisa al administrador.',
             code: quedan > 0 ? 'pin_incorrecto' : 'bloqueado' };
  }
  limpiarFallos('pin_' + email);
  const pinToken = tokenAleatorio();
  cache().put('pt_' + pinToken, email, PIN_TOKEN_SEG);
  return { success: true, pinToken };
}

function setPin(p) {
  const pin = String(p.pin || '');
  if (!/^\d{4}$/.test(pin)) return { error: 'El PIN debe tener 4 dígitos.' };
  const fila = buscarTrabajador(p.email);
  if (!fila) return { error: 'Trabajador no encontrado' };
  const celda = hoja('trabajadores').getRange(fila.numero, T.pin + 1);
  celda.setNumberFormat('@');
  celda.setValue(pinCifrado(pin));
  limpiarFallos('pin_' + p.email);
  return { success: true };
}

// ═══════════════════════════════════════════════════════════
//  Fichar
// ═══════════════════════════════════════════════════════════

function hoja(nombre) {
  const h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nombre);
  if (!h) throw new Error('No existe la hoja "' + nombre + '"');
  return h;
}

function buscarTrabajador(email) {
  const data = hoja('trabajadores').getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][T.correo]) === String(email)) return { numero: i + 1, valores: data[i] };
  }
  return null;
}

function checkIn(p) {
  const email = p._email;
  const trab = buscarTrabajador(email);
  if (!trab) return { error: 'Trabajador no encontrado' };
  const open = getOpenShift(email);
  if (open && open.id) return { error: 'Ya tienes un turno abierto', openShift: open };
  const now = new Date();
  const id = now.getTime().toString();
  const fecha = formatDate(now);
  const entrada = formatTime(now);
  const jornada = p.jornada === 'feriado' ? 'feriado' : 'ordinaria';
  hoja('registros').appendRow([id, email, String(trab.valores[T.nombre]), fecha, entrada, '', jornada, '', '', 'trabajador']);
  cache().remove('pt_' + p.pinToken);
  return { success: true, id, fecha, entrada };
}

function checkOut(p) {
  const email = p._email;
  const sheet = hoja('registros');
  const data = sheet.getDataRange().getValues();
  let rowIndex = -1;
  let entrada = '';
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][R.correo]) === email && !String(data[i][R.salida])) {
      rowIndex = i + 1;
      const v = data[i][R.entrada];
      entrada = typeof v === 'string' ? v : formatTime(v);
      break;
    }
  }
  if (rowIndex === -1) return { error: 'No se encontró turno abierto' };
  const salida = formatTime(new Date());
  const horas = calcHoras(entrada, salida);
  sheet.getRange(rowIndex, R.salida + 1).setValue(salida);
  sheet.getRange(rowIndex, R.horas + 1).setValue(horas.toFixed(2));
  cache().remove('pt_' + p.pinToken);
  return { success: true, salida, horas: horas.toFixed(2) };
}

function getOpenShift(email) {
  const data = hoja('registros').getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][R.correo]) === email && String(data[i][R.entrada]) && !String(data[i][R.salida])) {
      return {
        id:          String(data[i][R.id]),
        email:       String(data[i][R.correo]),
        nombre:      String(data[i][R.nombre]),
        fecha:       formatDate(data[i][R.fecha]),
        entrada:     formatTime(data[i][R.entrada]),
        tipoJornada: String(data[i][R.jornada]) || 'ordinaria',
      };
    }
  }
  return { id: null };
}

// Lista para la tablet: sin valor hora ni PIN.
function getWorkers() {
  const dataTrab = hoja('trabajadores').getDataRange().getValues();
  const dataReg = hoja('registros').getDataRange().getValues();
  const abiertos = {};
  for (let i = 1; i < dataReg.length; i++) {
    const email = String(dataReg[i][R.correo]);
    if (email && dataReg[i][R.entrada] !== '' && !String(dataReg[i][R.salida])) abiertos[email] = formatTime(dataReg[i][R.entrada]);
  }
  const workers = [];
  for (let i = 1; i < dataTrab.length; i++) {
    if (dataTrab[i][T.correo] && String(dataTrab[i][T.activo]) !== 'false') {
      const email = String(dataTrab[i][T.correo]);
      workers.push({
        email,
        nombre:   String(dataTrab[i][T.nombre]),
        tipo:     String(dataTrab[i][T.tipo]),
        tienePin: String(dataTrab[i][T.pin]) !== '',
        entrada:  abiertos[email] || null,
      });
    }
  }
  return { workers };
}

// ═══════════════════════════════════════════════════════════
//  Panel admin
// ═══════════════════════════════════════════════════════════

// Reemplaza la lectura directa con clave de API que hacía el panel en v4.
function adminDatos() {
  const trab = hoja('trabajadores').getDataRange().getValues();
  const workers = [];
  for (let i = 1; i < trab.length; i++) {
    if (!trab[i][T.correo]) continue;
    workers.push({
      email:         String(trab[i][T.correo]),
      nombre:        String(trab[i][T.nombre]),
      tipo:          String(trab[i][T.tipo]),
      horasSemana:   parseFloat(trab[i][T.horasSemana]) || 0,
      valorHora:     parseFloat(trab[i][T.valorHora]) || 0,
      activo:        String(trab[i][T.activo]) !== 'false',
      admin:         String(trab[i][T.admin]) === 'true',
      tienePin:      String(trab[i][T.pin]) !== '',
      diasLaborales: trab[i][T.dias] ? String(trab[i][T.dias]) : 'L-V',
      horario:       leerHorario(trab[i][T.horario]),   // v5.3.0
      jornada:       leerJornada(trab[i][T.jornada]),   // v5.5.0
    });
  }
  const registros = getRegistros({}).registros.map(r => Object.assign({}, r, {
    horasTrabajadas: parseFloat(r.horasTrabajadas) || 0,
  }));
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const feriados = [];
  const hf = ss.getSheetByName('feriados');
  if (hf) hf.getDataRange().getValues().slice(1).forEach(f => {
    if (f[0] !== '') feriados.push({ fecha: formatDate(f[0]), descripcion: String(f[1] || '') });
  });
  const bonos = [];
  const hb = ss.getSheetByName('bonos');
  if (hb) hb.getDataRange().getValues().slice(1).forEach(b => {
    if (b[0] === '' && b[1] === '') return;
    bonos.push({ fecha: formatDate(b[0]), email: String(b[1]), nombre: String(b[2]),
                 monto: parseFloat(b[3]) || 0, concepto: String(b[4] || ''), agregadoPor: String(b[5] || '') });
  });
  const pendientes = leerSolicitudes().filter(x => x.estado === 'pendiente').length;   // v5.3.0
  const vacaciones = leerVacaciones();   // v5.4.0
  const hoyD = formatDate(new Date());
  workers.forEach(w => { w.saldo = saldoVacaciones(w.jornada, w.email, vacaciones, hoyD); });   // v5.5.0
  return { workers, registros, feriados, bonos, version: VERSION, solicitudesPendientes: pendientes,
           vacaciones, vacacionesPendientes: vacaciones.filter(v => v.estado === 'pedida').length, cierres: leerCierres() };
}

function getRegistros(params) {
  const data = hoja('registros').getDataRange().getValues();
  let registros = [];
  for (let i = 1; i < data.length; i++) {
    if (data[i][R.id] === '' || data[i][R.id] === null) continue;
    if (params.email && String(data[i][R.correo]) !== params.email) continue;
    const salidaVal = data[i][R.salida];
    registros.push({
      id:              String(data[i][R.id]),
      email:           String(data[i][R.correo]),
      nombre:          String(data[i][R.nombre]),
      fecha:           formatDate(data[i][R.fecha]),
      entrada:         formatTime(data[i][R.entrada]),
      salida:          salidaVal !== '' ? formatTime(salidaVal) : '',
      tipoJornada:     String(data[i][R.jornada]) || 'ordinaria',
      horasTrabajadas: String(data[i][R.horas]),
      ingresadoPor:    data[i][R.ingresadoPor] ? String(data[i][R.ingresadoPor]) : 'trabajador',
    });
  }
  if (params.mes && params.anio) {
    const prefix = parseInt(params.anio, 10) + '-' + pad(parseInt(params.mes, 10));
    registros = registros.filter(r => r.fecha && r.fecha.indexOf(prefix) === 0);
  }
  registros.sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0));
  return { registros };
}

const HORA_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;

function editarRegistro(params, ses) {
  const sheet = hoja('registros');
  const data = sheet.getDataRange().getValues();
  let rowIndex = -1;
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][R.id]) === String(params.id)) { rowIndex = i + 1; break; }
  }
  if (rowIndex === -1) return { error: 'Registro no encontrado' };
  if (!HORA_RE.test(params.entrada || '')) return { error: 'Hora de entrada inválida' };
  if (params.salida && !HORA_RE.test(params.salida)) return { error: 'Hora de salida inválida' };

  const fila = data[rowIndex - 1];
  const antes = {
    entrada: formatTime(fila[R.entrada]),
    salida: fila[R.salida] !== '' ? formatTime(fila[R.salida]) : '',
    jornada: String(fila[R.jornada]),
    horas: String(fila[R.horas]),
  };
  const horas = params.salida ? calcHoras(params.entrada, params.salida).toFixed(2) : '';
  const despues = { entrada: params.entrada, salida: params.salida || '',
                    jornada: params.jornada === 'feriado' ? 'feriado' : 'ordinaria', horas };
  const now = new Date();
  const nota = 'editado por admin - ' + formatDate(now) + ' ' + formatTime(now);

  registrarHistorial('editarRegistro', params.id, antes, despues, ses);
  sheet.getRange(rowIndex, R.entrada + 1).setValue(despues.entrada);
  sheet.getRange(rowIndex, R.salida + 1).setValue(despues.salida);
  sheet.getRange(rowIndex, R.jornada + 1).setValue(despues.jornada);
  sheet.getRange(rowIndex, R.horas + 1).setValue(horas);
  sheet.getRange(rowIndex, R.ingresadoPor + 1).setValue(nota);
  return { success: true, horas };
}

function agregarRegistro(params, ses) {
  const trab = buscarTrabajador(params.email);
  if (!trab) return { error: 'Trabajador no encontrado' };
  if (!FECHA_RE.test(params.fecha || '')) return { error: 'Fecha inválida' };
  if (!HORA_RE.test(params.entrada || '')) return { error: 'Hora de entrada inválida' };
  if (params.salida && !HORA_RE.test(params.salida)) return { error: 'Hora de salida inválida' };
  const id = Date.now().toString();
  const horas = params.salida ? calcHoras(params.entrada, params.salida).toFixed(2) : '';
  const now = new Date();
  const por = 'admin - ' + formatDate(now) + ' ' + formatTime(now);
  const jornada = params.jornada === 'feriado' ? 'feriado' : 'ordinaria';
  hoja('registros').appendRow([id, params.email, String(trab.valores[T.nombre]), params.fecha,
                               params.entrada, params.salida || '', jornada, horas, '', por]);
  registrarHistorial('agregarRegistro', id, {}, { fecha: params.fecha, entrada: params.entrada,
                     salida: params.salida || '', jornada }, ses);
  return { success: true, id, horas };
}

function agregarBono(params, ses) {
  const sheet = hoja('bonos');
  const trab = buscarTrabajador(params.email);
  if (!trab) return { error: 'Trabajador no encontrado' };
  const monto = parseFloat(params.monto);
  if (!(monto > 0)) return { error: 'Monto inválido' };
  if (!FECHA_RE.test(params.fecha || '')) return { error: 'Fecha inválida' };
  sheet.appendRow([params.fecha, params.email, String(trab.valores[T.nombre]), monto,
                   String(params.concepto || '').slice(0, 200), 'admin']);
  return { success: true };
}

function setDiasLaborales(params) {
  const fila = buscarTrabajador(params.email);
  if (!fila) return { error: 'Trabajador no encontrado' };
  const valor = params.dias === 'L-S' ? 'L-S' : 'L-V';
  hoja('trabajadores').getRange(fila.numero, T.dias + 1).setValue(valor);
  return { success: true, dias: valor };
}

function registrarHistorial(accion, registroId, antes, despues, ses) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName('historial_cambios');
  if (!h) {
    h = ss.insertSheet('historial_cambios');
    h.appendRow(['fecha', 'accion', 'registroId', 'antes', 'despues', 'por']);
  }
  h.appendRow([new Date(), accion, String(registroId), JSON.stringify(antes), JSON.stringify(despues),
               ses ? ses.rol + ':' + ses.nombre : '']);
}

// ═══════════════════════════════════════════════════════════
//  v5.3.0 · Horario pactado, "Mis horas" y solicitudes de corrección
// ═══════════════════════════════════════════════════════════
//  Horario pactado: columna J de "trabajadores", en JSON por día de la semana
//  (1 = lunes … 7 = domingo): {"1":"07:00-15:00", …, "6":"08:00-12:00"}.
//  Un día sin horario = no se trabaja ese día.

const TRAMO_RE = /^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/;

function leerHorario(v) {
  if (!v) return {};
  try {
    const o = JSON.parse(String(v));
    const out = {};
    for (let d = 1; d <= 7; d++) if (o && TRAMO_RE.test(String(o[d] || ''))) out[d] = String(o[d]);
    return out;
  } catch (e) { return {}; }
}

// v5.5.0 · Revisa un horario { 1..7: 'HH:MM-HH:MM' } y lo deja limpio (lo usan setHorario y setJornada)
function normHorario(h) {
  h = h || {};
  const out = {};
  for (let d = 1; d <= 7; d++) {
    const t = String(h[d] || '').replace(/\s/g, '');
    if (!t) continue;
    if (!TRAMO_RE.test(t)) return { error: 'Horario inválido en el día ' + d + ': usa HH:MM-HH:MM (por ejemplo 07:00-15:00).' };
    if (calcHoras(t.slice(0, 5), t.slice(6)) <= 0) return { error: 'En el día ' + d + ' la salida debe ser después de la entrada.' };
    out[d] = t;
  }
  return { horario: out };
}

function escribirHorario(numero, out) {
  hoja('trabajadores').getRange(1, T.horario + 1).setValue('horario');   // título de la columna J
  const celda = hoja('trabajadores').getRange(numero, T.horario + 1);
  celda.setNumberFormat('@');
  celda.setValue(Object.keys(out).length ? JSON.stringify(out) : '');
}

function setHorario(params) {
  const fila = buscarTrabajador(params.email);
  if (!fila) return { error: 'Trabajador no encontrado' };
  if (leerJornada(fila.valores[T.jornada])) return { error: 'El horario de esta persona se edita en Sistema Fën (ficha del trabajador).' };   // v5.5.0
  const n = normHorario(params.horario);
  if (n.error) return n;
  escribirHorario(fila.numero, n.horario);
  return { success: true, horario: n.horario };
}

// ═══════════════════════════════════════════════════════════
//  v5.5.0 · Jornada y saldo de vacaciones (los datos vienen de Sistema Fën)
// ═══════════════════════════════════════════════════════════
//  Feriado legal: 15 días hábiles por año = 1,25 por mes completo trabajado.
//  Saldo = saldo inicial (a la fecha "saldoDesde") + 1,25 por cada mes completo
//  desde esa fecha − vacaciones autorizadas o firmadas que empiezan desde esa fecha.
//  El feriado progresivo no se calcula: si alguien lo tiene, va sumado en el saldo inicial.
const DIAS_POR_MES_VAC = 1.25;

function leerJornada(v) {
  if (!v) return null;
  try {
    const o = JSON.parse(String(v));
    if (!o || !FECHA_RE.test(String(o.saldoDesde || ''))) return null;
    return { ingreso: FECHA_RE.test(String(o.ingreso || '')) ? String(o.ingreso) : '', saldoInicial: Number(o.saldoInicial) || 0,
             saldoDesde: String(o.saldoDesde), origen: String(o.origen || ''), en: String(o.en || '') };
  } catch (e) { return null; }
}

// Meses completos entre dos fechas 'YYYY-MM-DD' (del 15-ene al 14-feb = 0; al 15-feb = 1; un 31 cuenta hasta el último día del mes)
function mesesCompletos(desde, hasta) {
  if (!FECHA_RE.test(desde) || !FECHA_RE.test(hasta) || hasta < desde) return 0;
  const [a1, m1, d1] = desde.split('-').map(Number), [a2, m2, d2] = hasta.split('-').map(Number);
  let m = (a2 - a1) * 12 + (m2 - m1);
  const finMes2 = new Date(Date.UTC(a2, m2, 0)).getUTCDate();
  if (d2 < Math.min(d1, finMes2)) m--;
  return Math.max(0, m);
}

const red2 = x => Math.round(x * 100) / 100;

function saldoVacaciones(jor, email, vacaciones, hoy) {
  if (!jor) return null;
  const meses = mesesCompletos(jor.saldoDesde, hoy);
  const ganados = red2(meses * DIAS_POR_MES_VAC);
  let tomados = 0, pedidos = 0;
  vacaciones.forEach(v => {
    if (v.email !== email || v.desde < jor.saldoDesde) return;
    if (v.estado === 'autorizada' || v.estado === 'firmada') tomados += v.dias;
    else if (v.estado === 'pedida') pedidos += v.dias;
  });
  return { inicial: jor.saldoInicial, desde: jor.saldoDesde, meses, ganados, tomados, pedidos,
           saldo: red2(jor.saldoInicial + ganados - tomados) };
}

// Sistema Fën envía lo que dice el contrato: horas semanales, horario, ingreso y saldo inicial.
function setJornada(params, ses) {
  const fila = buscarTrabajador(params.email);
  if (!fila) return { error: 'Esa persona no está en Asistencia.' };
  const hs = Number(params.horasSemana);
  if (!(hs > 0 && hs <= 45)) return { error: 'Las horas semanales deben estar entre 1 y 45.' };
  const n = normHorario(params.horario);
  if (n.error) return n;
  const ingreso = String(params.ingreso || ''), saldoDesde = String(params.saldoDesde || '');
  if (!FECHA_RE.test(ingreso)) return { error: 'Falta la fecha de ingreso.' };
  if (!FECHA_RE.test(saldoDesde)) return { error: 'Falta la fecha del saldo inicial.' };
  if (saldoDesde < ingreso) return { error: 'La fecha del saldo no puede ser antes del ingreso.' };
  const si = Number(params.saldoInicial);
  if (!(si >= 0 && si <= 200) || Math.round(si * 100) !== si * 100) return { error: 'Revise el saldo inicial (días hábiles, por ejemplo 7,5).' };
  const antes = { horasSemana: fila.valores[T.horasSemana], horario: String(fila.valores[T.horario] || ''), jornada: String(fila.valores[T.jornada] || '') };
  const jor = { ingreso, saldoInicial: si, saldoDesde, origen: 'Sistema Fën', en: formatDate(new Date()) + ' ' + formatTime(new Date()) };
  const h = hoja('trabajadores');
  h.getRange(fila.numero, T.horasSemana + 1).setValue(hs);
  escribirHorario(fila.numero, n.horario);
  h.getRange(1, T.jornada + 1).setValue('jornada');   // título de la columna K
  const celda = h.getRange(fila.numero, T.jornada + 1);
  celda.setNumberFormat('@');
  celda.setValue(JSON.stringify(jor));
  registrarHistorial('jornada', String(params.email), antes, { horasSemana: hs, horario: JSON.stringify(n.horario), jornada: JSON.stringify(jor) }, ses);
  return { success: true, horario: n.horario, horasSemana: hs, jornada: leerJornada(JSON.stringify(jor)),
           saldo: saldoVacaciones(leerJornada(JSON.stringify(jor)), String(params.email), leerVacaciones(), formatDate(new Date())) };
}

// Lo que Sistema Fën necesita para las fichas: personas (sin PIN ni valor hora), saldo y comprobantes firmados.
function fichasJornada() {
  const trab = hoja('trabajadores').getDataRange().getValues();
  const vac = leerVacaciones(), hoy = formatDate(new Date());
  const personas = [];
  for (let i = 1; i < trab.length; i++) {
    if (!trab[i][T.correo]) continue;
    const email = String(trab[i][T.correo]), jor = leerJornada(trab[i][T.jornada]);
    personas.push({ email, nombre: String(trab[i][T.nombre]), tipo: String(trab[i][T.tipo]), activo: String(trab[i][T.activo]) !== 'false',
                    horasSemana: parseFloat(trab[i][T.horasSemana]) || 0, horario: leerHorario(trab[i][T.horario]),
                    jornada: jor, saldo: saldoVacaciones(jor, email, vac, hoy) });
  }
  const comprobantes = vac.filter(v => v.estado === 'firmada' && v.archivoId).map(v => ({
    id: v.id, email: v.email, desde: v.desde, hasta: v.hasta, dias: v.dias, subidoEn: v.subidoEn, archivoNombre: v.archivoNombre,
    url: 'https://drive.google.com/file/d/' + v.archivoId + '/view' }));
  return { success: true, version: VERSION, hoy, personas, comprobantes };
}

function hojaSolicitudes() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName('solicitudes');
  if (!h) { h = ss.insertSheet('solicitudes'); h.appendRow(S_TITULOS); h.getRange('A:Z').setNumberFormat('@'); }
  // v5.7.0: una hoja de antes no tiene los títulos de las columnas de jornada
  else if (h.getLastColumn() < S_TITULOS.length) h.getRange(1, S.jornadaAntes + 1, 1, 2).setValues([[S_TITULOS[S.jornadaAntes], S_TITULOS[S.jornada]]]);
  return h;
}

function leerSolicitudes() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const h = ss.getSheetByName('solicitudes');
  if (!h) return [];
  return h.getDataRange().getValues().slice(1).filter(r => r[S.id] !== '').map((r, i) => ({
    fila: i + 2, id: String(r[S.id]), creada: String(r[S.creada]), email: String(r[S.correo]), nombre: String(r[S.nombre]),
    registroId: String(r[S.registroId] || ''), fecha: formatDate(r[S.fecha]),
    entradaAntes: formatTime(r[S.entradaAntes]), salidaAntes: formatTime(r[S.salidaAntes]),
    entrada: formatTime(r[S.entrada]), salida: formatTime(r[S.salida]), motivo: String(r[S.motivo] || ''),
    estado: String(r[S.estado] || 'pendiente'), respuesta: String(r[S.respuesta] || ''),
    resueltaPor: String(r[S.resueltaPor] || ''), resueltaEn: String(r[S.resueltaEn] || ''),
    jornadaAntes: String(r[S.jornadaAntes] || ''), jornada: String(r[S.jornada] || ''),   // v5.7.0
  }));
}

function lunesDe(fechaStr) {
  const d = new Date(fechaStr + 'T12:00:00');
  const dow = d.getDay() || 7;
  d.setDate(d.getDate() - dow + 1);
  return formatDate(d);
}
function sumarDias(fechaStr, n) {
  const d = new Date(fechaStr + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return formatDate(d);
}

// Lo de una persona en una semana (lunes a domingo). Nunca devuelve PIN ni valor hora.
function misHoras(p) {
  const email = p._email;
  const trab = buscarTrabajador(email);
  if (!trab) return { error: 'Trabajador no encontrado' };
  const t = trab.valores;
  const hoy = formatDate(new Date());
  const lunesHoy = lunesDe(hoy);
  const minimo = sumarDias(lunesHoy, -7 * SEMANAS_ATRAS);
  let lunes = FECHA_RE.test(String(p.lunes || '')) ? lunesDe(String(p.lunes)) : lunesHoy;
  if (lunes > lunesHoy) lunes = lunesHoy;
  if (lunes < minimo) lunes = minimo;
  const domingo = sumarDias(lunes, 6);

  const regData = hoja('registros').getDataRange().getValues();
  const registros = [];
  for (let i = 1; i < regData.length; i++) {
    if (String(regData[i][R.correo]) !== email || regData[i][R.id] === '') continue;
    const fecha = formatDate(regData[i][R.fecha]);
    if (!fecha || fecha < lunes || fecha > domingo) continue;
    const sal = regData[i][R.salida];
    registros.push({ id: String(regData[i][R.id]), fecha, entrada: formatTime(regData[i][R.entrada]),
                     salida: sal !== '' ? formatTime(sal) : '', jornada: String(regData[i][R.jornada]) || 'ordinaria',
                     horas: sal !== '' ? (parseFloat(regData[i][R.horas]) || 0) : null });
  }
  registros.sort((a, b) => (a.fecha + a.entrada < b.fecha + b.entrada ? -1 : 1));
  const desde60 = sumarDias(hoy, -62);
  const solicitudes = leerSolicitudes().filter(x => x.email === email && (x.fecha >= lunes && x.fecha <= domingo || x.estado === 'pendiente' || x.creada.slice(0, 10) >= desde60))
    .map(x => ({ id: x.id, registroId: x.registroId, fecha: x.fecha, entradaAntes: x.entradaAntes, salidaAntes: x.salidaAntes,
                 entrada: x.entrada, salida: x.salida, motivo: x.motivo, estado: x.estado, respuesta: x.respuesta }));
  const todosFeriados = obtenerFeriados(SpreadsheetApp.getActiveSpreadsheet());
  const feriados = todosFeriados.filter(f => f >= lunes && f <= domingo);
  const desde400 = sumarDias(hoy, -400);
  const vacaciones = leerVacaciones().filter(v => v.email === email && (v.hasta >= desde400 || v.estado === 'pedida'))
    .map(v => ({ id: v.id, desde: v.desde, hasta: v.hasta, dias: v.dias, comentario: v.comentario, estado: v.estado, respuesta: v.respuesta }));

  // Permiso para seguir mirando (10 min). El permiso para marcar (2 min) no se alarga.
  const verToken = p.verToken && leerVerToken(p.verToken) === email ? p.verToken : tokenAleatorio();
  cache().put('vt_' + verToken, email, VER_TOKEN_SEG);

  return {
    success: true, verToken,
    persona: { nombre: String(t[T.nombre]), tipo: String(t[T.tipo]), horasSemana: parseFloat(t[T.horasSemana]) || 0,
               diasLaborales: t[T.dias] ? String(t[T.dias]) : 'L-V', horario: leerHorario(t[T.horario]),
               saldo: saldoVacaciones(leerJornada(t[T.jornada]), email, leerVacaciones(), hoy) },   // v5.5.0
    lunes, domingo, hoy, lunesMinimo: minimo, lunesHoy, registros, solicitudes, feriados,
    vacaciones, feriadosProximos: todosFeriados.filter(f => f >= sumarDias(hoy, -30)),
  };
}

// La persona pide corregir un registro suyo (registroId) o agregar un día que le falta (sin registroId).
function pedirCorreccion(p) {
  const email = p._email;
  const trab = buscarTrabajador(email);
  if (!trab) return { error: 'Trabajador no encontrado' };
  const motivo = String(p.motivo || '').trim().slice(0, 300);
  if (motivo.length < 5) return { error: 'Escribe el motivo (al menos unas palabras).' };
  if (!HORA_RE.test(p.entrada || '')) return { error: 'Escribe la hora de entrada correcta.' };
  if (!HORA_RE.test(p.salida || '')) return { error: 'Escribe la hora de salida correcta.' };
  if (calcHoras(p.entrada, p.salida) <= 0) return { error: 'La salida debe ser después de la entrada.' };

  // v5.7.0 · También se puede pedir que el día quede como ordinaria o feriado
  const jornadaPedida = p.jornada === 'feriado' ? 'feriado' : p.jornada === 'ordinaria' ? 'ordinaria' : '';
  let fecha, entradaAntes = '', salidaAntes = '', registroId = '', jornadaAntes = '';
  if (p.registroId) {
    const data = hoja('registros').getDataRange().getValues();
    let fila = null;
    for (let i = 1; i < data.length; i++) if (String(data[i][R.id]) === String(p.registroId)) { fila = data[i]; break; }
    if (!fila || String(fila[R.correo]) !== email) return { error: 'Ese registro no es tuyo.' };
    registroId = String(p.registroId);
    fecha = formatDate(fila[R.fecha]);
    entradaAntes = formatTime(fila[R.entrada]);
    salidaAntes = fila[R.salida] !== '' ? formatTime(fila[R.salida]) : '';
    jornadaAntes = String(fila[R.jornada] || 'ordinaria') === 'feriado' ? 'feriado' : 'ordinaria';
    if (entradaAntes === p.entrada && salidaAntes === p.salida && (!jornadaPedida || jornadaPedida === jornadaAntes)) return { error: 'Es igual a lo registrado: cambia la hora o el tipo de día que está mal.' };
  } else {
    fecha = String(p.fecha || '');
    if (!FECHA_RE.test(fecha)) return { error: 'Fecha inválida' };
    const hoy = formatDate(new Date());
    if (fecha > hoy) return { error: 'No se puede pedir un día que todavía no pasa.' };
    if (fecha < sumarDias(lunesDe(hoy), -7 * SEMANAS_ATRAS)) return { error: 'Ese día es muy antiguo: habla con el administrador.' };
  }
  const repetida = leerSolicitudes().some(x => x.email === email && x.estado === 'pendiente' &&
    (registroId ? x.registroId === registroId : (!x.registroId && x.fecha === fecha)));
  if (repetida) return { error: 'Ya hay una solicitud pendiente para ese día. Espera la respuesta del administrador.' };

  const id = 'sol-' + Date.now() + '-' + tokenAleatorio().slice(0, 6);   // único aunque lleguen dos en el mismo instante
  const nombre = String(trab.valores[T.nombre]);
  hojaSolicitudes().appendRow([id, new Date().toISOString(), email, nombre, registroId, fecha, entradaAntes, salidaAntes,
                               p.entrada, p.salida, motivo, 'pendiente', '', '', '', jornadaAntes, jornadaPedida]);
  try {
    MailApp.sendEmail(CORREO_ADMIN, '[fen] Solicitud de corrección - ' + nombre + ' - ' + fecha,
      nombre + ' pide ' + (registroId ? 'corregir su registro del ' + fecha + ' (' + entradaAntes + ' – ' + (salidaAntes || 'sin salida') + ')' : 'agregar el día ' + fecha) +
      ' a ' + p.entrada + ' – ' + p.salida + (jornadaPedida && jornadaPedida !== jornadaAntes ? ' (día ' + jornadaPedida + (jornadaAntes ? ', antes ' + jornadaAntes : '') + ')' : '') + '.\n\nMotivo: ' + motivo + '\n\nRevísala en el panel de Asistencia → solicitudes.\n\n- fen asistencia');
  } catch (e) { /* si el correo falla, la solicitud igual queda guardada */ }
  return { success: true, id };
}

function listarSolicitudes() {
  const xs = leerSolicitudes();
  xs.sort((a, b) => (a.estado === 'pendiente') !== (b.estado === 'pendiente') ? (a.estado === 'pendiente' ? -1 : 1) : (a.creada < b.creada ? 1 : -1));
  return { solicitudes: xs.slice(0, 200) };
}

// Aprobar: corrige el registro (o lo agrega) con el historial de siempre. Rechazar: con comentario.
function resolverSolicitud(params, ses) {
  const sol = leerSolicitudes().find(x => x.id === String(params.id));
  if (!sol) return { error: 'Solicitud no encontrada' };
  if (sol.estado !== 'pendiente') return { error: 'Esa solicitud ya fue ' + sol.estado + '.' };
  const respuesta = String(params.comentario || '').trim().slice(0, 300);
  const ahora = formatDate(new Date()) + ' ' + formatTime(new Date());
  let estado;
  if (params.aprobar) {
    const entrada = params.entrada || sol.entrada, salida = params.salida || sol.salida;
    let r;
    if (sol.registroId) {
      const data = hoja('registros').getDataRange().getValues();
      let jornada = 'ordinaria';
      for (let i = 1; i < data.length; i++) if (String(data[i][R.id]) === sol.registroId) { jornada = String(data[i][R.jornada]) || 'ordinaria'; break; }
      // v5.7.0: lo que el administrador deja al aprobar; si no, lo que pidió la persona; si no, como estaba
      jornada = ['ordinaria', 'feriado'].includes(params.jornada) ? params.jornada : (sol.jornada || jornada);
      r = editarRegistro({ id: sol.registroId, entrada, salida, jornada }, ses);
    } else {
      const jornada = ['ordinaria', 'feriado'].includes(params.jornada) ? params.jornada : (sol.jornada === 'feriado' ? 'feriado' : 'ordinaria');
      r = agregarRegistro({ email: sol.email, fecha: sol.fecha, entrada, salida, jornada }, ses);
    }
    if (!r || !r.success) return { error: (r && r.error) || 'No se pudo corregir el registro' };
    estado = 'aprobada';
    const h = hojaSolicitudes();
    h.getRange(sol.fila, S.entrada + 1, 1, 2).setValues([[entrada, salida]]);
    if (['ordinaria', 'feriado'].includes(params.jornada)) h.getRange(sol.fila, S.jornada + 1).setValue(params.jornada);   // v5.7.0
  } else {
    if (!respuesta) return { error: 'Escribe por qué la rechazas: la persona lo verá.' };
    estado = 'rechazada';
  }
  const h = hojaSolicitudes();
  h.getRange(sol.fila, S.estado + 1, 1, 4).setValues([[estado, respuesta, ses ? ses.nombre || ses.rol : 'admin', ahora]]);
  return { success: true, estado };
}

// ═══════════════════════════════════════════════════════════
//  v5.4.0 · Vacaciones
// ═══════════════════════════════════════════════════════════
//  Estados: pedida → autorizada → firmada (con el comprobante escaneado),
//  o rechazada / anulada. Una vacación autorizada o firmada justifica esos días
//  (no son inasistencia) en "mis horas" y en el cierre.

function hojaVacaciones() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName('vacaciones');
  if (!h) { h = ss.insertSheet('vacaciones'); h.appendRow(V_TITULOS); h.getRange('A:Z').setNumberFormat('@'); }
  return h;
}

function leerVacaciones() {
  const h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('vacaciones');
  if (!h) return [];
  return h.getDataRange().getValues().slice(1).filter(r => r[V.id] !== '').map((r, i) => ({
    fila: i + 2, id: String(r[V.id]), creada: String(r[V.creada]), email: String(r[V.correo]), nombre: String(r[V.nombre]),
    desde: formatDate(r[V.desde]), hasta: formatDate(r[V.hasta]), dias: Number(r[V.dias]) || 0,
    comentario: String(r[V.comentario] || ''), estado: String(r[V.estado] || 'pedida'), respuesta: String(r[V.respuesta] || ''),
    resueltaPor: String(r[V.resueltaPor] || ''), resueltaEn: String(r[V.resueltaEn] || ''),
    archivoId: String(r[V.archivoId] || ''), archivoNombre: String(r[V.archivoNombre] || ''), subidoEn: String(r[V.subidoEn] || ''),
  }));
}

// Días hábiles para el feriado legal: lunes a viernes, sin feriados.
function diasHabiles(desde, hasta, feriados) {
  let n = 0, f = desde;
  while (f <= hasta) {
    const dow = new Date(f + 'T12:00:00').getDay();
    if (dow >= 1 && dow <= 5 && feriados.indexOf(f) === -1) n++;
    f = sumarDias(f, 1);
  }
  return n;
}

const VAC_VIGENTE = e => e === 'pedida' || e === 'autorizada' || e === 'firmada';

function pedirVacaciones(p) {
  const email = p._email;
  const trab = buscarTrabajador(email);
  if (!trab) return { error: 'Trabajador no encontrado' };
  const desde = String(p.desde || ''), hasta = String(p.hasta || '');
  if (!FECHA_RE.test(desde) || !FECHA_RE.test(hasta)) return { error: 'Elige la fecha de inicio y de término.' };
  if (hasta < desde) return { error: 'La fecha de término debe ser igual o después de la de inicio.' };
  const hoy = formatDate(new Date());
  if (desde < sumarDias(hoy, -7)) return { error: 'Esas fechas ya pasaron: habla con el administrador.' };
  if (hasta > sumarDias(desde, 60)) return { error: 'Pide máximo 60 días corridos por solicitud.' };
  const dias = diasHabiles(desde, hasta, obtenerFeriados(SpreadsheetApp.getActiveSpreadsheet()));
  if (!dias) return { error: 'Entre esas fechas no hay días hábiles (lunes a viernes sin feriados).' };
  const choca = leerVacaciones().find(v => v.email === email && VAC_VIGENTE(v.estado) && v.desde <= hasta && v.hasta >= desde);
  if (choca) return { error: 'Ya tienes vacaciones ' + choca.estado + 's que se cruzan con esas fechas (' + choca.desde + ' a ' + choca.hasta + ').' };
  const comentario = String(p.comentario || '').trim().slice(0, 300);
  const id = 'vac-' + Date.now() + '-' + tokenAleatorio().slice(0, 6);
  const nombre = String(trab.valores[T.nombre]);
  hojaVacaciones().appendRow([id, new Date().toISOString(), email, nombre, desde, hasta, String(dias), comentario, 'pedida', '', '', '', '', '', '']);
  try {
    MailApp.sendEmail(CORREO_ADMIN, '[fen] Solicitud de vacaciones - ' + nombre,
      nombre + ' pide vacaciones del ' + desde + ' al ' + hasta + ' (' + dias + ' días hábiles).' +
      (comentario ? '\n\nComentario: ' + comentario : '') + '\n\nRevísala en el panel de Asistencia → vacaciones.\n\n- fen asistencia');
  } catch (e) { /* la solicitud igual queda guardada */ }
  return { success: true, id, dias };
}

// La persona puede retirar su propia solicitud mientras no esté autorizada.
function anularMisVacaciones(p) {
  const v = leerVacaciones().find(x => x.id === String(p.id));
  if (!v || v.email !== p._email) return { error: 'Solicitud no encontrada' };
  if (v.estado !== 'pedida') return { error: 'Ya fue ' + v.estado + ': para cambiarla habla con el administrador.' };
  hojaVacaciones().getRange(v.fila, V.estado + 1, 1, 4).setValues([['anulada', 'retirada por la persona', v.nombre, formatDate(new Date()) + ' ' + formatTime(new Date())]]);
  return { success: true };
}

// accion: 'autorizar' | 'rechazar' | 'anular' (anular sirve también para una ya autorizada o firmada)
function resolverVacaciones(params, ses) {
  const v = leerVacaciones().find(x => x.id === String(params.id));
  if (!v) return { error: 'Solicitud no encontrada' };
  const comentario = String(params.comentario || '').trim().slice(0, 300);
  let estado;
  if (params.accion === 'autorizar') {
    if (v.estado !== 'pedida') return { error: 'Esa solicitud ya está ' + v.estado + '.' };
    estado = 'autorizada';
  } else if (params.accion === 'rechazar') {
    if (v.estado !== 'pedida') return { error: 'Esa solicitud ya está ' + v.estado + '.' };
    if (!comentario) return { error: 'Escribe por qué la rechazas: la persona lo verá.' };
    estado = 'rechazada';
  } else if (params.accion === 'anular') {
    if (!VAC_VIGENTE(v.estado)) return { error: 'Esa solicitud ya está ' + v.estado + '.' };
    if (!comentario) return { error: 'Escribe por qué se anula: la persona lo verá.' };
    estado = 'anulada';
  } else return { error: 'Acción inválida' };
  hojaVacaciones().getRange(v.fila, V.estado + 1, 1, 4).setValues([[estado, comentario, ses ? ses.nombre || ses.rol : 'admin', formatDate(new Date()) + ' ' + formatTime(new Date())]]);
  registrarHistorial('vacaciones:' + estado, v.id, { estado: v.estado }, { estado, desde: v.desde, hasta: v.hasta, comentario }, ses);
  return { success: true, estado };
}

function carpetaComprobantes() {
  const id = props().getProperty('CARPETA_VAC');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* se borró: se crea otra */ } }
  const c = DriveApp.createFolder('fen asistencia · comprobantes de vacaciones');
  props().setProperty('CARPETA_VAC', c.getId());
  return c;
}

// El comprobante firmado y escaneado (PDF, JPG o PNG) queda en Drive, privado, en la carpeta de arriba.
function subirComprobante(params, ses) {
  const v = leerVacaciones().find(x => x.id === String(params.id));
  if (!v) return { error: 'Solicitud no encontrada' };
  if (v.estado !== 'autorizada' && v.estado !== 'firmada') return { error: 'Primero autoriza la solicitud.' };
  const mime = String(params.mime || '');
  if (['application/pdf', 'image/jpeg', 'image/png'].indexOf(mime) === -1) return { error: 'Sube un PDF, JPG o PNG.' };
  let bytes;
  try { bytes = Utilities.base64Decode(String(params.base64 || '')); } catch (e) { return { error: 'El archivo llegó dañado. Intenta de nuevo.' }; }
  if (!bytes.length) return { error: 'El archivo está vacío.' };
  if (bytes.length > ARCHIVO_MAX_BYTES) return { error: 'El archivo pesa más de 8 MB: escanéalo en menor calidad.' };
  const ext = mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : 'jpg';
  const nombreArchivo = 'vacaciones_' + v.nombre.replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ]+/g, '_') + '_' + v.desde + '_a_' + v.hasta + '.' + ext;
  const archivo = carpetaComprobantes().createFile(Utilities.newBlob(bytes, mime, nombreArchivo));
  if (v.archivoId) { try { DriveApp.getFileById(v.archivoId).setTrashed(true); } catch (e) { /* ya no estaba */ } }
  hojaVacaciones().getRange(v.fila, V.estado + 1).setValue('firmada');
  hojaVacaciones().getRange(v.fila, V.archivoId + 1, 1, 3).setValues([[archivo.getId(), nombreArchivo, formatDate(new Date()) + ' ' + formatTime(new Date())]]);
  registrarHistorial('vacaciones:firmada', v.id, { archivo: v.archivoId }, { archivo: archivo.getId() }, ses);
  return { success: true, archivoId: archivo.getId(), url: archivo.getUrl() };
}

// ═══════════════════════════════════════════════════════════
//  v5.4.0 · Cierre del mes (contrato) al día 25
// ═══════════════════════════════════════════════════════════
//  El panel calcula y envía lo que se informó a la contadora. Se guarda tal
//  cual (una fila por cierre; si se cierra de nuevo el mismo mes, manda la
//  última fila y las anteriores quedan como historial).

function leerCierres() {
  const h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('cierres');
  if (!h) return [];
  const porMes = {};
  h.getDataRange().getValues().slice(1).forEach(r => {
    const mes = String(r[0] || '');
    if (!/^\d{4}-\d{2}$/.test(mes)) return;
    let datos = null;
    try { datos = JSON.parse(String(r[3] || 'null')); } catch (e) { datos = null; }
    porMes[mes] = { mes, cerradoEn: String(r[1] || ''), por: String(r[2] || ''), datos };   // la última fila del mes manda
  });
  return Object.keys(porMes).sort().slice(-6).map(k => porMes[k]);
}

function guardarCierre(params, ses) {
  const mes = String(params.mes || '');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return { error: 'Mes inválido' };
  const datos = params.datos;
  if (!datos || typeof datos !== 'object' || !Array.isArray(datos.personas)) return { error: 'Faltan los datos del cierre' };
  const texto = JSON.stringify(datos);
  if (texto.length > 45000) return { error: 'El cierre es demasiado grande para guardarlo en una celda.' };
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName('cierres');
  if (!h) { h = ss.insertSheet('cierres'); h.appendRow(C_TITULOS); h.getRange('A:A').setNumberFormat('@'); }
  const cuando = formatDate(new Date()) + ' ' + formatTime(new Date());
  h.appendRow([mes, cuando, ses ? ses.nombre || ses.rol : 'admin', texto]);
  return { success: true, mes, cerradoEn: cuando };
}

// ═══════════════════════════════════════════════════════════
//  Solicitud de estado de horas (sin cambios de cálculo respecto a v4)
// ═══════════════════════════════════════════════════════════

function solicitarEstado(params) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const email = params._email;
  const trab = buscarTrabajador(email);
  if (!trab) return { error: 'Trabajador no encontrado' };
  const t = trab.valores;
  const worker = {
    email, nombre: String(t[T.nombre]), tipo: String(t[T.tipo]),
    horasSemana: parseFloat(t[T.horasSemana]) || 0,
    valorHora: parseFloat(t[T.valorHora]) || 0,
    diasLaborales: t[T.dias] ? String(t[T.dias]) : 'L-V',
  };

  const now = new Date();
  const mes = now.getMonth() + 1;
  const anio = now.getFullYear();
  const desde = anio + '-' + pad(mes) + '-01';
  const hasta = anio + '-' + pad(mes) + '-' + pad(new Date(anio, mes, 0).getDate());
  const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const nombreMes = MESES[mes - 1];

  const regData = hoja('registros').getDataRange().getValues();
  const registros = [];
  let totalHoras = 0;
  for (let i = 1; i < regData.length; i++) {
    if (String(regData[i][R.correo]) !== email) continue;
    const fecha = formatDate(regData[i][R.fecha]);
    if (!fecha || fecha < desde || fecha > hasta) continue;
    if (regData[i][R.salida] === '') continue;
    const horas = parseFloat(regData[i][R.horas]) || 0;
    totalHoras += horas;
    registros.push({ fecha, entrada: formatTime(regData[i][R.entrada]), salida: formatTime(regData[i][R.salida]),
                     jornada: String(regData[i][R.jornada]) || 'ordinaria', horas });
  }

  const semanas = {};
  registros.forEach(r => { const wk = getWeekKey(r.fecha); semanas[wk] = (semanas[wk] || 0) + r.horas; });
  let totalExtras = 0;
  Object.keys(semanas).forEach(wk => { if (semanas[wk] > worker.horasSemana) totalExtras += semanas[wk] - worker.horasSemana; });
  const horasOrdinarias = totalHoras - totalExtras;
  const feriadosDetalle = registros.filter(r => r.jornada === 'feriado').map(r => ({ fecha: r.fecha, horas: r.horas }));
  const horasFeriado = feriadosDetalle.reduce((s, f) => s + f.horas, 0);

  let inasistencias = [];
  if (worker.tipo !== 'BHE') {
    const feriadosFechas = obtenerFeriados(ss);
    const conRegistro = {};
    registros.forEach(r => { conRegistro[r.fecha] = true; });
    inasistencias = diasEsperados(worker.diasLaborales, desde, hasta)
      .filter(f => !conRegistro[f] && feriadosFechas.indexOf(f) === -1);
  }
  const bonosDetalle = obtenerBonosDelMes(ss, email, desde, hasta);
  const bonosTotal = bonosDetalle.reduce((s, b) => s + b.monto, 0);

  const doc = DocumentApp.create('fen Estado de horas ' + worker.nombre + ' ' + nombreMes + ' ' + anio);
  const body = doc.getBody();
  body.setMarginTop(40).setMarginBottom(40).setMarginLeft(50).setMarginRight(50);
  try {
    const img = body.appendImage(DriveApp.getFileById('1cI24gpM5l1NPde74IiC5h6btZBnts2fV').getBlob());
    img.setWidth(100).setHeight(100);
  } catch (e) {
    body.appendParagraph('fen').setHeading(DocumentApp.ParagraphHeading.HEADING1);
  }
  const titulo = body.appendParagraph('Estado de horas - ' + worker.nombre);
  titulo.setHeading(DocumentApp.ParagraphHeading.HEADING2);
  titulo.editAsText().setFontSize(16).setBold(true);
  body.appendParagraph(nombreMes + ' ' + anio + '  -  ' + (worker.tipo === 'BHE' ? 'Boleta de Honorarios' : 'Contrato') +
                       '  -  Emitido: ' + formatDate(now) + ' ' + formatTime(now))
    .editAsText().setFontSize(10).setForegroundColor('#7a6f65');
  body.appendHorizontalRule();
  body.appendParagraph('RESUMEN').editAsText().setBold(true).setFontSize(11);
  const fmt = n => '$' + Math.round(n).toLocaleString('es-CL');

  if (worker.tipo === 'BHE') {
    const bruto = Math.round(totalHoras * worker.valorHora);
    const descuento = Math.round(bruto * 0.1525);
    const tabla = body.appendTable([
      ['Total horas', totalHoras.toFixed(2) + ' h'], ['Valor hora', fmt(worker.valorHora)],
      ['Bruto', fmt(bruto)], ['Descuento 15,25%', fmt(descuento)], ['Liquido', fmt(bruto - descuento)],
    ]);
    tabla.setBorderWidth(0);
    tabla.getRow(4).editAsText().setBold(true).setFontSize(13);
  } else {
    const filas = [
      ['Horas contrato / semana', worker.horasSemana + ' h'], ['Total horas trabajadas', totalHoras.toFixed(2) + ' h'],
      ['Horas ordinarias', horasOrdinarias.toFixed(2) + ' h'], ['Horas extras', totalExtras.toFixed(2) + ' h'],
      ['Horas trabajadas en feriado', horasFeriado.toFixed(2) + ' h'], ['Inasistencias', String(inasistencias.length)],
    ];
    if (bonosDetalle.length) filas.push(['Bonos del mes', fmt(bonosTotal)]);
    const tabla = body.appendTable(filas);
    tabla.setBorderWidth(0);
    tabla.getRow(3).editAsText().setBold(true);
  }
  if (feriadosDetalle.length) {
    body.appendParagraph('');
    body.appendParagraph('Feriados trabajados (valor distinto): ' +
      feriadosDetalle.map(f => f.fecha + ' (' + f.horas.toFixed(2) + ' h)').join(', '))
      .editAsText().setFontSize(9).setForegroundColor('#b43c1d');
  }
  if (inasistencias.length) {
    body.appendParagraph('Inasistencias: ' + inasistencias.join(', ')).editAsText().setFontSize(9).setForegroundColor('#b43c1d');
  }
  if (bonosDetalle.length) {
    body.appendParagraph('Bonos: ' + bonosDetalle.map(b => b.fecha + ' · ' + fmt(b.monto) + ' · ' + b.concepto).join(', '))
      .editAsText().setFontSize(9).setForegroundColor('#ba7517');
  }
  body.appendParagraph('');
  body.appendHorizontalRule();
  body.appendParagraph('DETALLE DIA A DIA').editAsText().setBold(true).setFontSize(11);
  if (!registros.length) {
    body.appendParagraph('Sin registros para este periodo.').editAsText().setForegroundColor('#999999');
  } else {
    const headers = worker.tipo === 'BHE'
      ? [['Fecha','Entrada','Salida','Jornada','Horas','Valor hora','Monto']]
      : [['Fecha','Entrada','Salida','Jornada','Horas']];
    const filas = registros.map(r => {
      if (worker.tipo === 'BHE') {
        const esFeriado = r.jornada === 'feriado';
        const vh = esFeriado ? worker.valorHora * 1.5 : worker.valorHora;
        return [r.fecha, r.entrada, r.salida, esFeriado ? 'Feriado x1.5' : 'Ordinaria', r.horas.toFixed(2), fmt(vh), fmt(Math.round(r.horas * vh))];
      }
      return [r.fecha, r.entrada, r.salida, r.jornada, r.horas.toFixed(2)];
    });
    const tabla = body.appendTable(headers.concat(filas));
    const hr = tabla.getRow(0);
    for (let c = 0; c < hr.getNumCells(); c++) {
      hr.getCell(c).editAsText().setBold(true).setForegroundColor('#ffffff');
      hr.getCell(c).setBackgroundColor('#28231e');
    }
  }
  body.appendParagraph('');
  body.appendParagraph('Generado automaticamente por fen asistencia.').editAsText().setFontSize(8).setForegroundColor('#aaaaaa').setItalic(true);
  doc.saveAndClose();
  const docFile = DriveApp.getFileById(doc.getId());
  const pdf = docFile.getAs('application/pdf').setName('fen_estado_' + worker.nombre.replace(/ /g, '_') + '_' + nombreMes + '_' + anio + '.pdf');
  MailApp.sendEmail(CORREO_ADMIN, '[fen] Estado de horas - ' + worker.nombre + ' - ' + nombreMes + ' ' + anio,
    'Hola,\n\n' + worker.nombre + ' ha solicitado su estado de horas correspondiente a ' + nombreMes + ' ' + anio +
    '.\n\nEncontrarás el detalle completo en el PDF adjunto.\n\n- fen asistencia', { attachments: [pdf] });
  docFile.setTrashed(true); // el documento temporal; el PDF queda en el correo
  return { success: true, nombre: worker.nombre, mes: nombreMes, anio };
}

function obtenerFeriados(ss) {
  const sheet = ss.getSheetByName('feriados');
  if (!sheet) return [];
  return sheet.getDataRange().getValues().slice(1).filter(f => f[0] !== '').map(f => formatDate(f[0]));
}

function obtenerBonosDelMes(ss, email, desde, hasta) {
  const sheet = ss.getSheetByName('bonos');
  if (!sheet) return [];
  return sheet.getDataRange().getValues().slice(1)
    .filter(b => b[0] !== '' && String(b[1]) === email)
    .map(b => ({ fecha: formatDate(b[0]), monto: parseFloat(b[3]) || 0, concepto: String(b[4] || '') }))
    .filter(b => b.fecha >= desde && b.fecha <= hasta);
}

function diasEsperados(diasLaborales, desde, hasta) {
  const hoy = formatDate(new Date());
  const fin = hasta < hoy ? hasta : hoy;
  const dias = [];
  const d = new Date(desde + 'T12:00:00');
  const dFin = new Date(fin + 'T12:00:00');
  while (d <= dFin) {
    const dow = d.getDay();
    const laboral = diasLaborales === 'L-S' ? (dow >= 1 && dow <= 6) : (dow >= 1 && dow <= 5);
    if (laboral) dias.push(formatDate(d));
    d.setDate(d.getDate() + 1);
  }
  return dias;
}

function getWeekKey(fechaStr) {
  const d = new Date(fechaStr + 'T12:00:00');
  const dow = d.getDay() || 7;
  d.setDate(d.getDate() + 4 - dow);
  const yearStart = new Date(d.getFullYear(), 0, 1);
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return d.getFullYear() + '-W' + pad(week);
}

// ── Utils ──────────────────────────────────────────────────

// ═══════════════════════════════════════════════════════════
//  v5.6.0 · Aviso de turno abierto (más de 2 horas después de la salida pactada)
// ═══════════════════════════════════════════════════════════
//  Aprobado por Emmanuel el 1 dic: todas las horas extra quedan autorizadas; solo se avisa
//  cuando un turno sigue abierto más de 2 horas después de la salida pactada de ese día.
//  Sin horario ese día (día libre o sin horario pactado): salida = entrada + jornada diaria
//  promedio (horas semanales ÷ días laborales; 8 h si no hay horas semanales).
//  Un solo correo por turno (propiedad "avisoTurno_<id>", se borra cuando el turno se cierra).
const AVISO_EXTRA_MIN = 120;
const AVISO_DIAS_ATRAS = 3;

function instalarAvisos() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'revisarTurnosAbiertos').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('revisarTurnosAbiertos').timeBased().everyMinutes(15).create();
  Logger.log('Listo: se revisarán los turnos abiertos cada 15 minutos.');
}

const aMin = h => { const p = String(h).split(':').map(Number); return p[0] * 60 + p[1]; };
const deMin = m => pad(Math.floor(m / 60) % 24) + ':' + pad(Math.round(m % 60));

// La salida pactada (en minutos desde las 00:00 del día del turno) para una persona, un día y una entrada
function salidaPactadaMin(trab, fecha, entrada) {
  const h = leerHorario(trab[T.horario]), dow = new Date(fecha + 'T12:00:00').getDay() || 7, tramo = h[dow];
  if (tramo) return { min: aMin(tramo.slice(6)), texto: tramo.slice(6), deHorario: true };
  const hs = parseFloat(trab[T.horasSemana]) || 0, dias = String(trab[T.dias]) === 'L-S' ? 6 : 5;
  const m = aMin(entrada) + Math.round((hs > 0 ? hs / dias : 8) * 60);
  return { min: m, texto: deMin(m), deHorario: false };
}

function revisarTurnosAbiertos() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;
  try {
    const ahora = new Date(), hoy = formatDate(ahora), minAhora = ahora.getHours() * 60 + ahora.getMinutes();
    const desde = sumarDias(hoy, -AVISO_DIAS_ATRAS);
    const regs = hoja('registros').getDataRange().getValues();
    const pr = props(), abiertos = {};
    for (let i = 1; i < regs.length; i++) {
      const r = regs[i];
      if (r[R.id] === '' || r[R.salida] !== '' || r[R.entrada] === '') continue;
      const id = String(r[R.id]), fecha = formatDate(r[R.fecha]), entrada = formatTime(r[R.entrada]);
      if (!FECHA_RE.test(fecha) || fecha < desde || fecha > hoy) continue;
      abiertos['avisoTurno_' + id] = true;
      if (pr.getProperty('avisoTurno_' + id)) continue;
      const fila = buscarTrabajador(String(r[R.correo]));
      if (!fila) continue;
      const sp = salidaPactadaMin(fila.valores, fecha, entrada);
      const dias = Math.round((new Date(hoy + 'T12:00:00') - new Date(fecha + 'T12:00:00')) / 86400000);
      const pasados = dias * 1440 + minAhora - sp.min;
      if (pasados <= AVISO_EXTRA_MIN) continue;
      avisarTurnoAbierto(fila.valores, { fecha, entrada, salida: sp.texto, deHorario: sp.deHorario, pasados });
      pr.setProperty('avisoTurno_' + id, hoy + ' ' + formatTime(ahora));
    }
    // Los avisos de turnos que ya se cerraron se olvidan
    Object.keys(pr.getProperties()).forEach(k => { if (k.indexOf('avisoTurno_') === 0 && !abiertos[k]) pr.deleteProperty(k); });
  } finally { lock.releaseLock(); }
}

function avisarTurnoAbierto(t, x) {
  const nombre = String(t[T.nombre]), correo = String(t[T.correo]);
  const hh = Math.floor(x.pasados / 60), mm = x.pasados % 60, lleva = hh + ':' + pad(mm);
  const hoy = formatDate(new Date()), cuando = x.fecha === hoy ? 'de hoy' : 'del ' + x.fecha;
  const pact = x.deHorario ? 'Su salida pactada era a las ' + x.salida : 'Ese día no tiene horario pactado; con su jornada diaria, la salida sería a las ' + x.salida;
  try {
    MailApp.sendEmail(CORREO_ADMIN, '[fen] Turno abierto - ' + nombre + ' - ' + x.fecha,
      nombre + ' marcó entrada a las ' + x.entrada + ' (turno ' + cuando + ') y todavía no marca salida.\n' +
      pact + ' y ya pasaron ' + lleva + ' h.\n\n' +
      'Si está trabajando, no hay que hacer nada. Si olvidó marcar, ciérralo en el panel → registros con la hora real.\n\n- fen asistencia');
  } catch (e) { /* sigue con la persona */ }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
    try {
      MailApp.sendEmail(correo, '[fen] Tu turno sigue abierto',
        'Hola ' + nombre.split(' ')[0] + ':\n\n' +
        'Tu turno ' + cuando + ' sigue abierto desde las ' + x.entrada + ' y ya pasaron ' + lleva + ' h de tu salida ' + (x.deHorario ? 'pactada' : 'estimada') + ' (' + x.salida + ').\n\n' +
        'Si sigues trabajando, no tienes que hacer nada. Si ya saliste, pide la corrección en la tablet: "mis horas" → "corregir", con la hora real de salida.\n\n- fen asistencia');
    } catch (e) { /* el del administrador ya salió */ }
  }
}

function formatDate(d) {
  if (!(d instanceof Date)) return d === null || d === undefined ? '' : String(d);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
function formatTime(d) {
  if (!(d instanceof Date)) return d === null || d === undefined ? '' : String(d);
  return pad(d.getHours()) + ':' + pad(d.getMinutes());
}
function pad(n) { return String(n).padStart(2, '0'); }
function calcHoras(entrada, salida) {
  const a = String(entrada).split(':').map(Number);
  const b = String(salida).split(':').map(Number);
  return ((b[0] * 60 + b[1]) - (a[0] * 60 + a[1])) / 60;
}
function jsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

// ═══════════════════════════════════════════════════════════
//  Servicio para otras apps de Fën (v5.1.0)
// ═══════════════════════════════════════════════════════════
//  Cada app tiene su propia clave de servicio. Aquí se guarda solo su huella
//  (SHA-256), en las propiedades del script: ni en la planilla ni en el código.

function servicioValido(nombre, clave) {
  if (!/^[a-z0-9]{3,20}$/.test(String(nombre || '')) || typeof clave !== 'string' || clave.length < 20) return false;
  const guardado = props().getProperty('SRV_' + nombre);
  return !!guardado && guardado === sha256Hex(clave);
}

// Personas activas con PIN: Producción las usa para elegir quién es jefa de cada área.
function srvPersonas() {
  const data = hoja('trabajadores').getDataRange().getValues();
  const personas = [];
  for (let i = 1; i < data.length; i++) {
    if (!data[i][T.correo] || String(data[i][T.activo]) === 'false') continue;
    personas.push({ email: String(data[i][T.correo]), nombre: String(data[i][T.nombre]),
                    tienePin: String(data[i][T.pin]) !== '' });
  }
  return { success: true, personas };
}

// Misma contraseña del panel de Asistencia, mismo bloqueo tras 5 intentos.
function srvVerificarAdmin(p) {
  if (estaBloqueado('admin')) return { error: 'Demasiados intentos. Espera 15 minutos.', code: 'bloqueado' };
  if (!claveCorrecta(p.password)) {
    const quedan = registrarFallo('admin', BLOQUEO_ADMIN_SEG);
    return { error: quedan > 0 ? 'Clave incorrecta.' : 'Demasiados intentos. Espera 15 minutos.', code: 'clave' };
  }
  limpiarFallos('admin');
  return { success: true };
}

// Mismo PIN de la tablet, mismo bloqueo por persona.
function srvVerificarPin(p) {
  const fila = buscarTrabajador(p.email);
  if (!fila || String(fila.valores[T.activo]) === 'false') return { error: 'Persona no encontrada o inactiva.' };
  const r = verifyPin(p);
  if (!r.success) return r;
  cache().remove('pt_' + r.pinToken); // aquí no se marca asistencia: el permiso de 2 min no se usa
  return { success: true, email: String(fila.valores[T.correo]), nombre: String(fila.valores[T.nombre]) };
}

function crearClaveServicio_(nombre) {
  const clave = 'fsv-' + tokenAleatorio();
  props().setProperty('SRV_' + nombre, sha256Hex(clave));
  Logger.log('CLAVE DE SERVICIO para "' + nombre + '": ' + clave);
  Logger.log('Cópiala en el Apps Script de ' + nombre + ' → Configuración del proyecto → Propiedades del script → ASISTENCIA_CLAVE. No la guardes en ningún otro lado.');
  return clave;
}

// Ejecutar desde el editor (Ejecutar ▸ crearClaveServicioProduccion).
// Si la ejecutas de nuevo, la clave anterior deja de servir (útil si se filtró).
function crearClaveServicioProduccion() { return crearClaveServicio_('produccion'); }
// v5.2.0: claves para Gastos y B2B (misma idea: una por app, se pueden renovar).
function crearClaveServicioGastos() { return crearClaveServicio_('gastos'); }
function crearClaveServicioB2B() { return crearClaveServicio_('b2b'); }

// ═══════════════════════════════════════════════════════════
//  INSTALACIÓN — ejecutar UNA vez desde el editor (Ejecutar ▸ instalarSeguridad)
// ═══════════════════════════════════════════════════════════
//  1. Crea la clave secreta (pepper) en las propiedades del script.
//  2. Crea una contraseña inicial para el panel y la muestra en el
//     "Registro de ejecución". Cámbiala después desde el panel.
//  3. Cifra los PIN que hoy están a la vista en la columna H. Un PIN que
//     Sheets guardó como número (0123 → 123) se completa a 4 dígitos.
//  4. Deja la columna H como texto y crea la hoja "historial_cambios".
//  Se puede ejecutar de nuevo sin riesgo: lo ya hecho no se repite.
function instalarSeguridad() {
  const p = props();
  if (!p.getProperty('PEPPER')) p.setProperty('PEPPER', tokenAleatorio() + tokenAleatorio());

  let claveInicial = null;
  if (!p.getProperty('ADMIN_HASH')) {
    const letras = 'abcdefghjkmnpqrstuvwxyz23456789';
    claveInicial = 'fen-';
    const azar = tokenAleatorio();
    for (let i = 0; i < 12; i++) {
      claveInicial += letras[parseInt(azar.substr(i * 2, 2), 16) % letras.length];
      if (i === 3 || i === 7) claveInicial += '-';
    }
    guardarClave(claveInicial);
  }

  const sh = hoja('trabajadores');
  const data = sh.getDataRange().getValues();
  let cifrados = 0, completados = 0;
  for (let i = 1; i < data.length; i++) {
    const v = data[i][T.pin];
    if (v === '' || v === null) continue;
    let pin = String(v).trim();
    if (pin.indexOf('h1$') === 0) continue;
    if (/^\d{1,3}$/.test(pin)) { pin = pin.padStart(4, '0'); completados++; }
    if (!/^\d{4}$/.test(pin)) { Logger.log('Fila ' + (i + 1) + ': PIN con formato raro, se dejó sin cambiar. Asígnalo de nuevo desde el panel.'); continue; }
    const celda = sh.getRange(i + 1, T.pin + 1);
    celda.setNumberFormat('@');
    celda.setValue(pinCifrado(pin));
    cifrados++;
  }
  sh.getRange(1, T.pin + 1, Math.max(sh.getLastRow(), 2), 1).setNumberFormat('@');

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss.getSheetByName('historial_cambios')) {
    ss.insertSheet('historial_cambios').appendRow(['fecha', 'accion', 'registroId', 'antes', 'despues', 'por']);
  }

  Logger.log('Seguridad v' + VERSION + ' instalada.');
  Logger.log('PIN cifrados: ' + cifrados + ' (de ellos, ' + completados + ' tenían un 0 inicial perdido y se completaron).');
  if (claveInicial) Logger.log('CONTRASEÑA INICIAL DEL PANEL: ' + claveInicial + '  ← anótala y cámbiala desde el panel.');
  else Logger.log('La contraseña del panel ya existía; no se cambió.');
  return { cifrados, completados, claveInicial };
}

// Si olvidas la contraseña: ejecuta esto desde el editor. Crea una nueva,
// la muestra en el registro y cierra todas las sesiones (tablets incluidas).
function restablecerClaveAdmin() {
  props().deleteProperty('ADMIN_HASH');
  const todas = props().getProperties();
  Object.keys(todas).filter(k => k.indexOf('SES_') === 0).forEach(k => props().deleteProperty(k));
  return instalarSeguridad();
}
