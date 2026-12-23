// Guardia Nocturna "Berta Cheul de Chain" · arranque, navegación y pantallas.
import * as N from './nube.js';
import * as D from './datos.js';
import * as R from './reglas.js';

const $ = (s, r = document) => r.querySelector(s);
const $app = $('#app'), $hoja = $('#hoja');
const S = { user: undefined, cuenta: undefined, ficha: undefined, cfg: R.CONFIG_INICIAL, firma: null,
  bomberos: null, cuentas: [], invitaciones: [], modo: 'bombero', tab: 'bomberos', buscar: '', ver: 'habilitados', nota: '',
  noches: {}, mes: '', hoja: null, recibidas: [], enviadas: [], borradores: {}, enviados: {} };
let subs = {}, recienEntro = false, ultima = Date.now(), usoAnterior = 0;

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ERRORES = {
  'auth/invalid-credential': 'Correo o contraseña incorrectos.', 'auth/invalid-email': 'El correo no es válido.',
  'auth/email-already-in-use': 'Ese correo ya tiene cuenta. Usa Ingresar.', 'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
  'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos.', 'auth/network-request-failed': 'Sin conexión. Revisa tu señal.',
  'permission-denied': 'La base de datos rechazó la acción: no tienes permiso.', unavailable: 'Sin conexión. Inténtalo de nuevo.'
};
const errTexto = (e) => (e instanceof D.Aviso ? e.message : ERRORES[e?.code]) || 'No se pudo completar. Inténtalo de nuevo.';
let tAviso;
function avisar(t) { $('#aviso').textContent = t; clearTimeout(tAviso); tAviso = setTimeout(() => { $('#aviso').textContent = ''; }, 4000); }
const ins = (e) => R.insignias(e).map((i) => `<span class="in" style="background:${i.color}" title="${i.nombre}">${i.sigla}</span>`).join('');
const esAdmin = () => S.cuenta?.rol === 'admin';

// ---------- Sesión ----------
function cortar() { Object.values(subs).forEach((f) => f()); subs = {}; }
function limpiar() { cortar(); Object.assign(S, { cuenta: undefined, ficha: undefined, bomberos: null, cuentas: [], invitaciones: [], firma: null, cfg: R.CONFIG_INICIAL, inicial: undefined, invitacion: undefined, noches: {}, mes: '', recibidas: [], enviadas: [], borradores: {}, enviados: {} }); }
async function salir(nota = '') { S.nota = nota; cerrarHoja(); await N.salir(); }

function alUsuario(u) {
  limpiar(); S.user = u; S.nota = u ? '' : S.nota; ultima = Date.now(); marcar(true);
  if (!u) { cerrarHoja(); return pintar(); }
  subs.cuenta = N.escuchar('cuentas/' + u.uid, (c) => {
    const tenia = !!S.cuenta; S.cuenta = c;
    if (!c) {
      if (tenia) return salir('Tu acceso cambió. Pide tu clave al Administrador.');
      if (!u.email.includes('@') || u.email.endsWith('@bombero.example.com')) return salir('Esa clave ya no está vigente. Pide la nueva al Administrador.');
      return sinCuenta(u);
    }
    if (c.rol === 'admin') { if (!subs.bomberos) entrarAdmin(); } else if (!subs.ficha) entrarBombero(c.bomberoId);
    pintar();
  }, falla);
  pintar();
}
const falla = (e) => { avisar(errTexto(e)); };
function tomarConfig() { subs.cfg = N.escuchar('config/general', (c) => { S.cfg = D.conValores(c);
  const m = S.cfg.inactividadMin, u = usoAnterior; usoAnterior = 0;
  if (u && m && Date.now() - u > m * 60000) return salir('La sesión se cerró por inactividad.');
  if (!esAdmin() || S.tab !== 'config') pintar(); }, falla); }
function anotarIngreso(rol) { if (recienEntro) { recienEntro = false; D.registrarAcceso(rol).catch(() => {}); } }

function entrarAdmin() {
  D.fijarAutor({ uid: S.user.uid, nombre: S.cuenta.nombre, bomberoId: null });
  anotarIngreso('admin'); tomarConfig();
  subs.bomberos = N.escuchar('bomberos', (l) => { S.bomberos = l; pintarLista(); }, falla);
  subs.cuentas = N.escuchar('cuentas', (l) => { S.cuentas = l; pintarLista(); pintarAdmins(); }, falla);
  subs.invitaciones = N.escuchar('invitaciones', (l) => { S.invitaciones = l; pintarAdmins(); }, falla);
  subs.firma = N.escuchar('config/firma', (f) => { S.firma = f; }, falla);
}
function entrarBombero(id) {
  subs.ficha = N.escuchar('bomberos/' + id, (f) => {
    const antes = S.ficha; S.ficha = f;
    if (f?.habilitado && !antes?.habilitado) {
      D.fijarAutor({ uid: S.user.uid, nombre: f.nombre, bomberoId: id });
      anotarIngreso('bombero'); if (!subs.cfg) { tomarConfig(); seguirGuardia(id); }
    }
    pintar();
  }, falla);
}
async function sinCuenta(u) {
  try {
    if (u.verificado) { S.inicial = await D.hayAdministrador(); S.invitacion = S.inicial ? await D.miInvitacion(u) : null; }
  } catch (e) { falla(e); }
  pintar();
}

// Cierre por inactividad (minutos en Configuración; 0 = nunca).
function marcar(forzar) {
  const a = Date.now(); if (!forzar && a - ultima < 5000) return; ultima = a;
  try { localStorage.setItem('g2n-uso', a); } catch { /* sin almacenamiento */ }
}
['pointerdown', 'keydown', 'scroll'].forEach((t) => addEventListener(t, () => marcar(), { passive: true, capture: true }));
function revisarInactividad() {
  const m = S.cfg.inactividadMin; if (!S.cuenta || !m) return;
  if (Date.now() - ultima > m * 60000) salir('La sesión se cerró por inactividad.');
}
setInterval(revisarInactividad, 5000); document.addEventListener('visibilitychange', revisarInactividad);

// ---------- Pantallas ----------
const cinta = () => (N.DEMO ? '<div class="demo">DEMOSTRACIÓN · nombres inventados, nada se guarda</div>' : '');
const portada = (t, s) => `<div class="portada"><img src="assets/escudo.png" alt="Escudo de la Segunda Compañía de Bomberos de San Bernardo"><h1>${t}</h1><p class="suave">${s}</p></div>`;
const barra = (nombre, sub) => `<header><div class="barra"><img src="assets/escudo.png" alt=""><div><b>${esc(nombre)}</b><span class="suave">${esc(sub)}</span></div><button class="mini" data-a="salir">Salir</button></div>`;

function pintar() {
  $app.innerHTML = cinta() + pantalla();
  if (S.hoja && $hoja.open) hojaDia(S.hoja.fecha, true);
  if (esAdmin()) { pintarLista(); pintarAdmins(); }
}
function pantalla() {
  if (!N.configurado) return `<main class="centro">${portada('Falta conectar Firebase', 'Pega los datos del proyecto en config.js')}</main>`;
  if (S.user === undefined) return '<main class="centro"><p class="suave">Cargando…</p></main>';
  if (!S.user) return ingreso();
  if (S.cuenta === undefined) return '<main class="centro"><p class="suave">Cargando…</p></main>';
  if (!S.cuenta) return cuentaNueva();
  if (S.cuenta.rol === 'admin') return panel();
  if (S.ficha === undefined) return '<main class="centro"><p class="suave">Cargando…</p></main>';
  if (!S.ficha?.habilitado) return `<main class="centro">${portada('Sin acceso', 'Tu cuenta está dada de baja. Contacta al administrador.')}<button data-a="salir">Salir</button></main>`;
  return inicioBombero();
}
function ingreso() {
  const nota = S.nota ? `<p class="error" role="alert">${esc(S.nota)}</p>` : '';
  if (S.modo === 'bombero') return `<main class="centro">${portada('Guardia Nocturna', 'Portal de Acceso · Berta Cheul de Chain')}
    <form data-f="clave">${nota}<label>Tu clave personal<input class="clave" name="clave" type="password" autocomplete="current-password" autocapitalize="none" spellcheck="false" required></label>
    <p class="error" role="alert"></p><button class="p">Ingresar</button></form>
    ${N.DEMO ? '<p class="suave" style="text-align:center">Prueba con <b class="mono">demo01</b>, <b class="mono">demo02</b> o <b class="mono">demo03</b></p>' : ''}
    <button class="enlace" data-a="modo" data-v="admin">Soy Administrador</button></main>`;
  const nuevo = S.modo === 'registro';
  return `<main class="centro">${portada(nuevo ? 'Crear cuenta' : 'Administración', nuevo ? 'Solo para Administradores' : 'Guardia Nocturna · Berta Cheul de Chain')}
    <form data-f="${nuevo ? 'registro' : 'admin'}">${nota}<label>Correo<input name="correo" type="email" autocomplete="username" value="${N.DEMO && !nuevo ? 'admin@demo.cl' : ''}" required></label>
    <label>Contraseña<input name="pass" type="password" minlength="${nuevo ? 10 : 6}" autocomplete="${nuevo ? 'new-password' : 'current-password'}" value="${N.DEMO && !nuevo ? 'demo123' : ''}" required>${nuevo ? '<span class="ayuda">Mínimo 10 caracteres.</span>' : ''}</label>
    <p class="error" role="alert"></p><button class="p">${nuevo ? 'Crear cuenta' : 'Ingresar'}</button></form>
    ${nuevo ? '<button class="enlace" data-a="modo" data-v="admin">Ya tengo cuenta</button>' : `<div class="fila" style="justify-content:center"><button class="enlace" data-a="recuperar">Olvidé mi contraseña</button><button class="enlace" data-a="modo" data-v="registro">Crear cuenta</button></div>`}
    <button class="enlace" data-a="modo" data-v="bombero">Volver al ingreso de bomberos</button></main>`;
}
function cuentaNueva() {
  const fin = '<button data-a="salir">Salir</button></main>';
  if (!S.user.verificado) return `<main class="centro">${portada('Confirma tu correo', `Te enviamos un enlace a ${esc(S.user.email)}. Ábrelo y vuelve aquí.`)}
    <button class="p" data-a="verificado">Ya lo confirmé</button><button data-a="reenviar">Enviar de nuevo</button>${fin}`;
  if (S.inicial === undefined) return '<main class="centro"><p class="suave">Cargando…</p></main>';
  if (!S.inicial) return `<main class="centro">${portada('Primer Administrador', 'Esta cuenta administrará la app. Se hace una sola vez.')}
    <form data-f="primero"><label>Tu nombre<input name="nombre" minlength="3" maxlength="100" autocomplete="name" required></label><p class="error" role="alert"></p><button class="p">Quedar como Administrador</button></form>${fin}`;
  if (S.invitacion) return `<main class="centro">${portada('Invitación', `Te invitaron a administrar la app como ${esc(S.invitacion.nombre)}.`)}<button class="p" data-a="aceptar">Aceptar</button>${fin}`;
  return `<main class="centro">${portada('Sin acceso', 'Este correo no está autorizado. Pide a un Administrador que te invite.')}${fin}`;
}
const datosFicha = (b) => `<dl class="datos"><dt>Registro</dt><dd class="mono">${b.registro}</dd><dt>Tipo</dt><dd>${b.tipo}</dd><dt>Calidad</dt><dd>${b.calidad}</dd>
  <dt>Cargo</dt><dd>${esc(b.cargo) || 'Sin cargo'}</dd><dt>Obligación mensual</dt><dd>${b.obligacion ? b.obligacion + ' guardias' : 'Sin obligación mensual'}</dd>
  <dt>Conductor</dt><dd>${b.conductor ? esc(b.unidades.join(' y ')) : 'No'}</dd><dt>Especialidades</dt><dd><span class="ins" style="max-width:none">${ins(b.especialidades) || 'Ninguna'}</span></dd></dl>`;
function panel() {
  const t = (id, n) => `<button data-a="tab" data-v="${id}" ${S.tab === id ? 'aria-current="page"' : ''}>${n}</button>`;
  return `${barra(S.cuenta.nombre, 'Administrador')}<nav>${t('bomberos', 'Bomberos')}${t('config', 'Configuración')}</nav></header><main>${S.tab === 'config' ? pantallaConfig() : pantallaBomberos()}</main>`;
}

// ---------- Bomberos ----------
function pantallaBomberos() {
  const o = (v, n) => `<option value="${v}" ${S.ver === v ? 'selected' : ''}>${n}</option>`;
  return `<div class="fila entre"><h1>Bomberos</h1><div class="fila"><button class="mini" data-a="importar">Importar Excel</button><button class="mini p" data-a="nuevo">Agregar</button></div></div>
    <div class="fila"><input class="crece" id="buscar" type="search" placeholder="Buscar por nombre o registro" aria-label="Buscar" value="${esc(S.buscar)}">
    <select id="ver" aria-label="Mostrar" style="width:auto">${o('habilitados', 'Habilitados')}${o('sinclave', 'Sin clave')}${o('baja', 'Dados de baja')}${o('todos', 'Todos')}</select></div><div id="lista"></div>`;
}
const tieneClave = (b) => S.cuentas.some((c) => c.bomberoId === b.id);
function pintarLista() {
  const el = $('#lista'); if (!el) return;
  if (!S.bomberos) { el.innerHTML = '<p class="suave">Cargando…</p>'; return; }
  const q = R.normal(S.buscar);
  const l = R.ordenCascada(S.bomberos.filter((b) => (S.ver === 'todos' || (S.ver === 'baja' ? !b.habilitado : b.habilitado && (S.ver !== 'sinclave' || !tieneClave(b))))
    && (!q || R.normal(b.nombre).includes(q) || String(b.registro).startsWith(q))));
  if (!l.length) { el.innerHTML = `<div class="bloque"><p>${S.bomberos.length ? 'Nadie coincide con esa búsqueda.' : 'La nómina está vacía. Agrega un bombero o importa la lista desde Excel.'}</p></div>`; return; }
  el.innerHTML = `<p class="suave" style="margin-bottom:8px">${l.length} ${l.length === 1 ? 'bombero' : 'bomberos'}</p><ul class="lista">` + l.map((b) => `<li><button class="item ${b.habilitado ? '' : 'baja'}" data-a="ficha" data-v="${b.id}">
    <span class="mono">${b.registro}</span><span><b>${esc(b.nombre)}</b><small>${[b.cargo, b.tipo, b.calidad === 'Operativo' ? '' : b.calidad, b.conductor ? 'Conduce ' + b.unidades.join(' y ') : ''].filter(Boolean).map(esc).join(' · ')}</small>
    ${b.habilitado && !tieneClave(b) ? '<span class="et r">Sin clave</span>' : ''}</span><span class="ins">${ins(b.especialidades)}</span></button></li>`).join('') + '</ul>';
}
function abrirHoja(html, viva = null) { S.hoja = viva; $hoja.innerHTML = `<div>${html}</div>`; if (!$hoja.open) $hoja.showModal(); $hoja.scrollTop = 0; }
function cerrarHoja() { S.hoja = null; if ($hoja.open) $hoja.close(); $hoja.innerHTML = ''; }
const buscarB = (id) => S.bomberos.find((b) => b.id === id);
const cab = (t) => `<div class="fila entre"><h2>${t}</h2><button class="mini" data-a="cerrar">Cerrar</button></div>`;

function hojaFicha(b) {
  abrirHoja(`${cab(esc(b.nombre))}<div class="fila"><span class="et ${b.habilitado ? 'v' : 'r'}">${b.habilitado ? 'Habilitado' : 'Dado de baja'}</span><span class="et ${tieneClave(b) ? 'v' : 'r'}">${tieneClave(b) ? 'Con clave' : 'Sin clave'}</span></div>${datosFicha(b)}
    <div class="fila"><button class="p" data-a="editar" data-v="${b.id}">Editar ficha</button>${b.habilitado ? `<button data-a="clave" data-v="${b.id}">${tieneClave(b) ? 'Cambiar clave' : 'Crear clave'}</button>` : ''}</div>
    <div class="fila"><button data-a="estado" data-v="${b.id}">${b.habilitado ? 'Dar de baja' : 'Reactivar'}</button><button class="peligro" data-a="eliminar" data-v="${b.id}">Eliminar</button></div>`);
}
function hojaEditar(b) {
  const v = b || { registro: R.registroSugerido(S.bomberos), nombre: '', sexo: '', tipo: 'Activo', calidad: 'Operativo', obligacion: S.cfg.grupoAlto, cargo: '', unidades: [], especialidades: [] };
  const sel = (n, ops) => `<select name="${n}" required>${ops.map(([x, t]) => `<option value="${x}" ${String(v[n]) === String(x) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const chk = (n, x, t) => `<label class="op"><input type="checkbox" name="${n}" value="${esc(x)}" ${v[n].includes(x) ? 'checked' : ''}>${esc(t)}</label>`;
  const c = S.cfg;
  abrirHoja(`${cab(b ? 'Editar ficha' : 'Agregar bombero')}<form data-f="bombero" data-v="${b?.id || ''}">
    <label>Nombre completo<input name="nombre" value="${esc(v.nombre)}" maxlength="100" required></label>
    <div class="dos"><label>N° de registro<input name="registro" type="number" inputmode="numeric" min="1" value="${v.registro}" required></label>
    <label>Sexo${sel('sexo', [['', 'Elegir'], ['M', 'Hombre'], ['F', 'Mujer']])}</label><label>Tipo${sel('tipo', [['Activo', 'Activo'], ['Honorario', 'Honorario']])}</label>
    <label>Calidad${sel('calidad', R.CALIDADES.map((x) => [x, x]))}</label><label>Obligación mensual<input name="obligacion" type="number" inputmode="numeric" min="0" max="31" value="${v.obligacion}" required></label>
    <label>Cargo<input name="cargo" list="cargos" value="${esc(v.cargo)}" maxlength="60" placeholder="Sin cargo"><datalist id="cargos">${R.CARGOS.map((x) => `<option>${x}</option>`).join('')}</datalist></label></div>
    <div class="campo" role="group" aria-label="Unidades que conduce">Conductor de<div class="ops">${c.unidades.map((u) => chk('unidades', u, u)).join('')}</div><span class="ayuda">Sin marcar = no es conductor.</span></div>
    <div class="campo" role="group" aria-label="Especialidades">Especialidades<div class="ops">${Object.entries(R.ESPECIALIDADES).map(([k, e]) => chk('especialidades', k, e.nombre)).join('')}</div></div>
    <p class="error" role="alert"></p><button class="p">Guardar</button></form>`);
}
function hojaClave(b) {
  abrirHoja(`${cab(tieneClave(b) ? 'Cambiar clave' : 'Crear clave')}<p>${esc(b.nombre)}</p><form data-f="nuevaclave" data-v="${b.id}">
    <label>Clave nueva<input class="clave" name="clave" value="${R.generarClave()}" minlength="6" maxlength="40" autocapitalize="none" autocomplete="off" spellcheck="false" required><span class="ayuda">Mínimo 6 caracteres. La sugerida es al azar y más segura que un nombre o una fecha.</span></label>
    ${tieneClave(b) ? '<p class="suave">La clave anterior dejará de funcionar de inmediato.</p>' : ''}<p class="error" role="alert"></p>
    <div class="fila"><button class="p">Guardar clave</button><button type="button" data-a="otra">Sugerir otra</button></div></form>`);
}
const hojaConfirmar = (t, texto, accion, v, boton) => abrirHoja(`${cab(t)}<p>${texto}</p><p class="error" role="alert"></p><div class="fila"><button class="peligro" data-a="${accion}" data-v="${v}">${boton}</button><button data-a="cerrar">Volver</button></div>`);

// ---------- Importar nómina ----------
let analisis = null;
function cargarExcel() {
  if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
  return new Promise((ok, mal) => {
    const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
    s.onload = () => ok(window.ExcelJS); s.onerror = () => { s.remove(); mal(new D.Aviso('No se pudo cargar el lector de Excel. Revisa tu conexión.')); };
    document.head.append(s);
  });
}
function hojaImportar() {
  analisis = null;
  abrirHoja(`${cab('Importar nómina')}<p>Usa la planilla con estas columnas: ${R.COLUMNAS.join(', ')}.</p><p class="suave">Se reconoce a cada bombero por su número de registro. Nadie se elimina y verás los cambios antes de aplicarlos.</p>
    <button data-a="plantilla">Descargar planilla</button><label>Archivo .xlsx<input id="excel" type="file" accept=".xlsx"></label><p class="error" role="alert"></p><div id="previa"></div>`);
}
async function plantilla() {
  const X = await cargarExcel(); const w = new X.Workbook(); const h = w.addWorksheet('NOMINA', { views: [{ state: 'frozen', ySplit: 1 }] });
  h.addRow(R.COLUMNAS); h.columns.forEach((c, i) => { c.width = [10, 34, 8, 12, 12, 12, 16, 22, 24][i]; });
  h.getRow(1).eachCell((c) => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF002060' } }; });
  R.ordenCascada(S.bomberos).sort((a, b) => a.registro - b.registro).forEach((b) => h.addRow([b.registro, b.nombre, b.sexo, b.tipo, b.calidad, b.obligacion, b.cargo, b.unidades.join(', '), b.especialidades.join(', ')]));
  const y = w.addWorksheet('AYUDA'); y.columns = [{ width: 24 }, { width: 70 }];
  [['Sexo', 'M o F'], ['Tipo', 'Activo u Honorario'], ['Calidad', 'Operativo, Inicial o Postulante'], ['Obligación', 'Guardias al mes, de 0 a 31. Honorario siempre 0'], ['Cargo', R.CARGOS.join(', ') + ', otro o vacío'],
    ['Unidades que conduce', S.cfg.unidades.join(', ') + ' (vacío si no conduce)'], ['Especialidades', Object.entries(R.ESPECIALIDADES).map(([k, e]) => (k === e.nombre ? k : `${k} = ${e.nombre}`)).join(', ')]].forEach((f) => y.addRow(f));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([await w.xlsx.writeBuffer()])); a.download = 'Nomina Guardia Nocturna.xlsx'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function leerExcel(archivo) {
  const X = await cargarExcel(); const w = new X.Workbook();
  try { await w.xlsx.load(await archivo.arrayBuffer()); } catch { throw new D.Aviso('No se pudo leer el archivo. Guárdalo como .xlsx e inténtalo de nuevo.'); }
  const h = w.getWorksheet('NOMINA') || w.worksheets[0]; const filas = []; let cab0 = null;
  h.eachRow((r, n) => { const c = R.COLUMNAS.map((_, i) => r.getCell(i + 1).text); if (!cab0) cab0 = c; else filas.push({ n, c }); });
  if (!cab0 || R.COLUMNAS.some((t, i) => R.normal(cab0[i]) !== R.normal(t))) throw new D.Aviso('Las columnas no coinciden con la planilla. Descárgala y copia tus datos ahí.');
  if (filas.length > 400) throw new D.Aviso('El archivo tiene más de 400 filas. Divídelo en partes.');
  analisis = R.analizarNomina(filas, S.bomberos, S.cfg);
  const a = analisis, li = (t, l) => (l.length ? `<h3>${t} (${l.length})</h3><ul class="lista" style="max-height:200px;overflow:auto">${l.map((x) => `<li style="padding:10px 14px">${x}</li>`).join('')}</ul>` : '');
  $('#previa').innerHTML = `<div style="display:grid;gap:12px">${li('Con errores, no se importan', a.errores.map((e) => `<b>Fila ${e.n} · ${esc(e.nombre)}</b><br><span class="suave">${esc(e.error)}</span>`))}
    ${li('Nuevos', a.nuevos.map((f) => `<span class="mono">${f.registro}</span> ${esc(f.nombre)}`))}${li('Con cambios', a.cambios.map((c) => `<b>${esc(c.antes)}</b><br><span class="suave">Cambia: ${c.dif.join(', ')}</span>`))}
    <p class="suave">${a.iguales} sin cambios.</p>${a.nuevos.length + a.cambios.length ? '<button class="p" data-a="aplicar">Aplicar cambios</button>' : ''}</div>`;
}

// ---------- Configuración ----------
let imagenes = {}, exts = {};
function pantallaConfig() {
  const c = S.cfg, f = S.firma || {}; imagenes = { firma: f.firma || '', timbre: f.timbre || '' }; exts = { ...c.extensiones };
  const num = (n, t, a = '') => `<label>${t}<input name="${n}" type="number" inputmode="numeric" min="0" value="${c[n]}" required>${a && `<span class="ayuda">${a}</span>`}</label>`;
  const hora = (n, t, a = '') => `<label>${t}<input name="${n}" type="time" value="${c[n]}" required>${a && `<span class="ayuda">${a}</span>`}</label>`;
  return `<h1>Configuración</h1><form data-f="config"><section class="bloque"><h2>Camas y obligación</h2><div class="dos">${num('camasHombres', 'Camas hombres')}${num('camasMujeres', 'Camas mujeres')}${num('maxIniciales', 'Máx. Iniciales y Postulantes por noche')}
    ${num('grupoAlto', 'Obligación Grupo 1')}${num('grupoBajo', 'Obligación Grupo 2')}${num('umbralGuardian', 'Guardián Permanente desde')}</div></section>
    <section class="bloque"><h2>Unidades y despachos</h2><label>Unidades<input name="unidades" value="${esc(c.unidades.join(', '))}" required><span class="ayuda">Separadas por coma.</span></label>
    <label>Claves de despacho<textarea name="clavesDespacho" required>${esc(c.clavesDespacho.join(', '))}</textarea></label>
    <div class="dos">${hora('ventanaInicio', 'Despachos desde', 'Noche de la guardia.')}${hora('ventanaFin', 'Despachos hasta', 'Día siguiente.')}${num('plazoBorradorH', 'Borrador vence en (horas)')}${hora('limiteReemplazo', 'Reemplazo de alguien ya anotado, hasta')}</div>
    <div class="campo">Extensiones de la ventana de despachos<span class="ayuda">Para una noche puntual que necesita más plazo.</span><div id="exts">${filasExt()}</div>
    <div class="dos"><label>Noche de guardia<input id="ext-f" type="date"></label><label>Nuevo término<input id="ext-h" type="datetime-local"></label></div><div><button type="button" class="mini" data-a="ext-mas">Agregar extensión</button></div></div></section>
    <section class="bloque"><h2>Sesión e informe</h2>${num('inactividadMin', 'Cerrar sesión tras (minutos sin uso)', '0 = no cerrar nunca.')}
    <label>Texto de introducción del informe<textarea name="introInforme" maxlength="5000" placeholder="Cita de la Orden del Día">${esc(c.introInforme)}</textarea></label><p class="error" role="alert"></p><button class="p">Guardar configuración</button></section></form>
    <form data-f="firma" class="bloque"><h2>Firma del informe mensual</h2><div class="dos"><label>Nombre de quien firma<input name="nombre" maxlength="100" value="${esc(f.nombre)}"></label><label>Cargo<input name="cargo" maxlength="100" value="${esc(f.cargo)}"></label></div>
    <div class="dos">${['firma', 'timbre'].map((k) => `<div class="campo"><label>${k === 'firma' ? 'Imagen de la firma' : 'Imagen del timbre'}<input type="file" accept="image/*" data-img="${k}"></label><div id="v-${k}">${vista(k)}</div></div>`).join('')}</div>
    <p class="suave">Solo los Administradores pueden ver estas imágenes.</p><p class="error" role="alert"></p><button class="p">Guardar firma</button></form>
    <section class="bloque"><h2>Administradores</h2><div id="admins"></div><form data-f="invitar"><div class="dos"><label>Nombre<input name="nombre" minlength="3" maxlength="100" required></label><label>Correo<input name="correo" type="email" required></label></div>
    <p class="suave">Esa persona crea su cuenta en "Soy Administrador" con el mismo correo y acepta la invitación.</p><p class="error" role="alert"></p><button>Invitar Administrador</button></form></section>`;
}
const fechaCorta = (f) => f.split('-').reverse().join('-');
const filasExt = () => Object.entries(exts).sort().map(([f, h]) => `<div class="fila entre"><span>Noche ${fechaCorta(f)}, hasta ${fechaCorta(h.slice(0, 10))} ${h.slice(11)}</span><button type="button" class="mini" data-a="ext-menos" data-v="${f}">Quitar</button></div>`).join('');
const vista = (k) => (imagenes[k] ? `<div class="fila"><img class="img" src="${esc(imagenes[k])}" alt="${k}"><button type="button" class="mini" data-a="sin-img" data-v="${k}">Quitar</button></div>` : '<span class="ayuda">Sin imagen</span>');
function pintarAdmins() {
  const el = $('#admins'); if (!el) return;
  el.innerHTML = '<ul class="lista">' + S.cuentas.filter((c) => c.rol === 'admin').map((c) => `<li class="fila entre" style="padding:10px 14px"><span><b>${esc(c.nombre)}</b><br><span class="suave">${esc(c.correo)}</span></span>${c.id === S.user.uid ? '<span class="et">Tú</span>' : `<button class="mini peligro" data-a="quitar-admin" data-v="${c.id}">Quitar</button>`}</li>`).join('')
    + S.invitaciones.map((i) => `<li class="fila entre" style="padding:10px 14px"><span><b>${esc(i.nombre)}</b><br><span class="suave">${esc(i.id)} · invitación pendiente</span></span><button class="mini" data-a="anular" data-v="${esc(i.id)}">Anular</button></li>`).join('') + '</ul>';
}
async function reducir(archivo) {
  let bm; try { bm = await createImageBitmap(archivo); } catch { throw new D.Aviso('No se pudo leer la imagen. Usa JPG o PNG.'); }
  for (let lado = 700; lado >= 200; lado -= 100) {
    const e = Math.min(1, lado / Math.max(bm.width, bm.height)), c = document.createElement('canvas');
    c.width = Math.round(bm.width * e); c.height = Math.round(bm.height * e); c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
    const d = c.toDataURL('image/png'); if (d.length < 440000) return d;
  }
  throw new D.Aviso('La imagen es demasiado pesada.');
}


// ==================== Guardia: vista Bombero ====================
const yoB = () => ({ ...S.ficha, id: S.cuenta.bomberoId });
const nocheDe = (f) => S.noches[f] || R.nocheVacia(f);
const sello = (n, u) => (R.enServicio(n, u) ? '0-9' : '0-8');

function seguirGuardia(id) {
  const hoy = R.ahora().fecha; S.mes = hoy.slice(0, 7); S.noches = {};
  subs.bomberos = N.escuchar('bomberos', (l) => { S.bomberos = l; pintar(); }, falla);
  // Desde la noche anterior al mes en curso: el día 1 la guardia en marcha es del mes pasado.
  seguirNoches('actual', R.masDias(S.mes + '-01', -1), S.mes + '-31');
  subs.recibidas = N.escucharDonde('solicitudes', [['destinoId', '==', id], ['estado', '==', 'Pendiente']], (l) => { S.recibidas = l; pintar(); }, falla);
  subs.enviadas = N.escucharDonde('solicitudes', [['origenId', '==', id], ['visto', '==', false]], (l) => { S.enviadas = l; pintar(); }, falla);
}
function seguirNoches(nombre, desde, hasta) {
  subs['n-' + nombre]?.();
  subs['n-' + nombre] = N.escucharDonde('noches', [['fecha', '>=', desde], ['fecha', '<=', hasta]], (l) => {
    for (const n of l) { const { id, ...x } = n; S.noches[n.fecha] = x; }
    S.listo = true; pintar(); felicitar();
  }, falla);
}
function verMes(d) {
  S.mes = R.masMeses(S.mes, d);
  if (S.mes !== R.ahora().fecha.slice(0, 7)) seguirNoches('otro', S.mes + '-01', S.mes + '-31');
  pintar();
}
function verDespachos(fecha) {
  if (subs['d-' + fecha]) return;
  subs['d-' + fecha] = N.escucharDonde('despachos', [['fecha', '==', fecha], ['estado', '==', 'Enviado']], (l) => { S.enviados[fecha] = l.sort(porHora); pintar(); }, falla);
}
function verBorradores(fecha) {
  if (subs['b-' + fecha]) return;
  subs['b-' + fecha] = N.escucharDonde('despachos', [['fecha', '==', fecha], ['creadoPor', '==', S.cuenta.bomberoId]], (l) => { S.borradores[fecha] = l.filter((d) => d.estado === 'Borrador').sort(porHora); pintar(); if (S.hoja === null && $('#despachos')) hojaDespachos(fecha); }, falla);
}
// La guardia cruza la medianoche: las horas de la madrugada van después de las de la noche.
const porHora = (a, b) => { const k = (h) => (h < S.cfg.ventanaInicio ? '1' : '0') + h; return k(a.hora).localeCompare(k(b.hora)); };

const plural = (n, u) => `${n} ${n === 1 ? u : u + 's'}`;
function resumenMes() {
  const a = R.ahora(), mes = a.fecha.slice(0, 7), o = S.ficha.obligacion, t = R.cuentaMes(Object.values(S.noches), S.cuenta.bomberoId, mes, a.fecha);
  const faltan = Math.max(0, o - t.anotadas);
  return { ...t, o, faltan, guardian: t.hechas >= S.cfg.umbralGuardian, cumplio: o > 0 && t.hechas >= o, mes };
}
const AVISO = { guardian: 'Cumpliste con las guardias de Guardián Permanente durante este mes.', cumplio: 'Cumpliste tu obligación de guardias de este mes.' };
function felicitar() {
  if (!S.ficha || !S.listo || S.hoja || $hoja.open) return;
  const t = resumenMes(), k = t.guardian ? 'guardian' : t.cumplio ? 'cumplio' : ''; if (!k) return;
  const clave = `g2n-${k}-${S.cuenta.bomberoId}-${t.mes}`;
  try { if (localStorage.getItem(clave)) return; localStorage.setItem(clave, '1'); } catch { return; }
  abrirHoja(`${cab(k === 'guardian' ? 'Guardián Permanente' : 'Obligación cumplida')}<p>${AVISO[k]}</p>`);
}

function inicioBombero() {
  const nombre = barra(R.nombreCorto(S.ficha.nombre), [S.ficha.cargo, S.ficha.tipo].filter(Boolean).join(' · ')) + '</header>';
  if (!S.bomberos || !S.listo) return `${nombre}<main><p class="suave">Cargando…</p></main>`;
  const a = R.ahora(), t = resumenMes(), hoy = R.dotacion(nocheDe(a.fecha), S.bomberos);
  const av = t.guardian ? ['oro', AVISO.guardian] : t.cumplio ? ['verde', AVISO.cumplio] : null;
  const turno = [R.masDias(a.fecha, -1), a.fecha].filter((f) => R.ventanaDespachos(f, S.cfg, a) && R.dotacion(nocheDe(f), S.bomberos).jefe?.id === S.cuenta.bomberoId);
  return `${nombre}<main class="guardia">
    ${av ? `<p class="franja ${av[0]}" role="status">${av[1]}</p>` : ''}
    ${progreso(t)}
    ${bandeja()}
    <button class="cargo" data-a="dia" data-v="${a.fecha}"><span class="icono">${ICONO.persona}</span><span><small>Bombero a cargo hoy</small><b>${hoy.jefe ? esc(R.nombreCorto(hoy.jefe.nombre)) : 'Sin asignar'}</b></span>${ICONO.flecha}</button>
    ${turno.map((f) => `<button class="p" data-a="despachos" data-v="${f}">Despachos de tu guardia del ${fechaCorta(f).slice(0, 5)}</button>`).join('')}
    ${calendario(a.fecha)}</main>`;
}
const svg = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONO = { persona: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'), flecha: svg('<path d="M9 5l7 7-7 7"/>'), listo: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  calendario: svg('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>'), falta: svg('<circle cx="12" cy="12" r="8.5" stroke-dasharray="3.4 3.3"/><path d="M12 8.5v7M8.5 12h7"/>') };
// Avance del mes: un tramo por guardia de la obligación (hechas, reservadas y las que faltan).
function progreso(t) {
  const res = t.anotadas - t.hechas, mes = new Date(t.mes + '-15T12:00:00Z').toLocaleDateString('es-CL', { month: 'long', timeZone: 'UTC' });
  const tramos = t.o ? Array.from({ length: t.o }, (_, i) => `<i class="${i < t.hechas ? 'h' : i < t.anotadas ? 'r' : ''}"></i>`).join('') : '';
  const frase = !t.o ? 'No tienes obligación mensual.' : t.hechas >= t.o ? 'Meta cumplida.' : t.faltan ? `Reserva ${t.faltan} más para llegar a tu meta.` : 'Con tus reservas llegas a la meta.';
  const caja = (c, ic, n, x) => `<div class="${c}">${ic}<b>${n}</b><span>${x}</span></div>`;
  return `<section class="avance"><div class="meta"><h2>Tus guardias de ${mes}</h2>${t.o ? `<p><b>${t.hechas}</b> de ${t.o}</p>` : ''}</div>
    ${t.o ? `<div class="tramos" role="img" aria-label="${t.hechas} hechas, ${res} reservadas y ${t.faltan} por reservar, de ${t.o}">${tramos}</div>` : ''}
    <div class="cajas">${caja('h', ICONO.listo, t.hechas, t.hechas === 1 ? 'Hecha' : 'Hechas')}${caja('r', ICONO.calendario, res, res === 1 ? 'Reservada' : 'Reservadas')}${t.o ? caja('f', ICONO.falta, t.faltan, t.faltan === 1 ? 'Falta' : 'Faltan') : ''}</div><p class="frase">${frase}</p></section>`;
}
function bandeja() {
  const res = { Aceptada: ['v', 'aceptó tu reemplazo'], Rechazada: ['r', 'no puede cubrirte'], Cancelada: ['', 'solicitud cancelada'], Pendiente: ['', 'aún no responde'] };
  const hoy = R.ahora().fecha;
  const rec = S.recibidas.filter((s) => s.fecha >= hoy), env = S.enviadas.filter((s) => s.estado !== 'Pendiente' || s.fecha >= hoy);
  if (!rec.length && !env.length) return '';
  return `<section class="bloque"><h2>Reemplazos</h2>${rec.map((s) => `<div class="pide"><p><b>${esc(s.origenNombre)}</b> te pide que cubras su guardia del <b>${R.fechaLarga(s.fecha)}</b>.</p><div class="fila"><button class="mini p" data-a="aceptar-r" data-v="${esc(s.id)}">Aceptar</button><button class="mini" data-a="rechazar-r" data-v="${esc(s.id)}">No puedo</button></div></div>`).join('')}
    ${env.map((s) => `<div class="pide"><p><b>${esc(s.destinoNombre)}</b> ${s.estado === 'Cancelada' ? '' : res[s.estado][1]} <span class="et ${res[s.estado][0]}">${s.estado}</span><br><span class="suave">Guardia del ${R.fechaLarga(s.fecha)}</span></p>${s.estado === 'Pendiente' ? `<button class="mini" data-a="cancelar-r" data-v="${esc(s.id)}">Cancelar solicitud</button>` : `<button class="mini" data-a="visto-r" data-v="${esc(s.id)}">Entendido</button>`}</div>`).join('')}</section>`;
}
function calendario(hoy) {
  const [y, m] = S.mes.split('-').map(Number), vacios = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, total = R.camas(S.cfg);
  const titulo = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('es-CL', { month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(' de ', ' ');
  let c = '<i></i>'.repeat(vacios);
  for (let d = 1; d <= R.diasDelMes(S.mes); d++) {
    const f = `${S.mes}-${String(d).padStart(2, '0')}`, n = nocheDe(f), o = R.ocupadas(n), mia = !!n.gente[S.cuenta.bomberoId];
    const nueve = S.cfg.unidades.filter((u) => R.enServicio(n, u)), ocho = S.cfg.unidades.filter((u) => !R.enServicio(n, u));
    const pill = (l, c9) => (l.length ? `<em class="${c9 ? 's9' : 's8'}">${c9 ? '0-9' : '0-8'} ${l.map((u, i) => (i ? '<br>y ' : '') + esc(u)).join('')}</em>` : '');
    c += `<button class="d ${f < hoy ? 'pas' : ''} ${f === hoy ? 'hoy' : ''} ${mia ? 'mia' : ''}" data-a="dia" data-v="${f}" aria-label="${R.fechaLarga(f)}, ${o} de ${total} camas ocupadas${mia ? ', estás anotado' : ''}, ${S.cfg.unidades.map((u) => `${u} ${sello(n, u)}`).join(', ')}">
      <b>${d}</b>${pill(nueve, true)}${pill(ocho, false)}<span class="${o >= total ? 'lleno' : ''}">${o}/${total}</span></button>`;
  }
  return `<section class="cal"><div class="nav-mes"><button data-a="mes" data-v="-1" aria-label="Mes anterior">${svg('<path d="M15 5l-7 7 7 7"/>')}</button><h2 class="mes">${titulo}</h2><button data-a="mes" data-v="1" aria-label="Mes siguiente">${ICONO.flecha}</button></div>
    <div class="sem" aria-hidden="true">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((x) => `<span>${x}</span>`).join('')}</div><div class="dias">${c}</div>
    <p class="ley"><span><span class="punto"></span>Anotado</span><span><em class="s9">0-9</em>En servicio</span><span><em class="s8">0-8</em>Sin conductor</span><span>5/${total} Camas ocupadas</span></p></section>`;
}

const pendienteMia = (f) => S.enviadas.find((s) => s.fecha === f && s.estado === 'Pendiente');
function hojaDia(f, repintar = false) {
  const n = nocheDe(f), yo = yoB(), hoy = R.ahora(), { jefe, lista } = R.dotacion(n, S.bomberos), c = S.cfg; verDespachos(f);
  const libres = (k, t) => `${Math.max(0, t - n[k].length)} de ${t} ${k}`;
  const mal = R.noPuedeReservar(n, yo, c, hoy.fecha), sol = pendienteMia(f);
  let accion;
  if (f < hoy.fecha) accion = `<p class="suave">${n.gente[yo.id] ? 'Estuviste anotado esa noche.' : 'Esta noche ya pasó.'}</p>`;
  else if (sol) accion = `<p>Le pediste reemplazo a <b>${esc(sol.destinoNombre)}</b> y aún no responde.</p><button data-a="cancelar-r" data-v="${esc(sol.id)}">Cancelar solicitud</button>`;
  else if (n.gente[yo.id]) accion = `<p><b>Ya estás anotado.</b>${n.gente[yo.id].por ? ` Esta noche le cuenta a ${esc(S.bomberos.find((b) => b.id === n.gente[yo.id].por)?.nombre || 'quien te pidió el reemplazo')}.` : ''}</p><button data-a="buscar-r" data-v="${f}">No podré asistir, buscar reemplazo</button>`;
  else accion = mal ? `<p>${mal}</p>` : `<button class="p" data-a="reservar" data-v="${f}">Reservar cama</button>`;
  const uni = (b) => {
    const suya = c.unidades.filter((u) => n.unidades[u] === b.id);
    if (suya.length) return `<span class="et v">En servicio: ${esc(suya.join(' y '))}</span>`;
    if (!b.conductor) return '';
    if (n.cuartelero) return '<span class="et">Unidades en servicio por 38-2</span>';
    const puede = b.id === yo.id && f >= hoy.fecha ? b.unidades.filter((u) => !n.unidades[u]) : [];
    return puede.length ? puede.map((u) => `<button class="mini" data-a="unidad" data-v="${f}|${esc(u)}">Poner ${esc(u)} en servicio</button>`).join('') : '<span class="et">Conductor, no confirma unidad</span>';
  };
  const fila = (b) => `<li><div><b>${esc(b.nombre)}</b>${b.cargo ? ` <span class="suave">${esc(b.cargo)}</span>` : ''}<div class="fila chicos">${b === jefe ? '<span class="et a">A Cargo</span>' : ''}${b.calidad && b.calidad !== 'Operativo' ? `<span class="et">${b.calidad}</span>` : ''}${b.r.tipo === 'Parcial' ? `<span class="et">Parcial · retiro ${b.r.hora}</span>` : ''}${b.r.de ? `<span class="et">Reemplaza a ${esc(S.bomberos.find((x) => x.id === b.r.de)?.nombre || 'otro bombero')}</span>` : ''}${uni(b)}</div></div><span class="ins">${ins(b.especialidades)}</span></li>`;
  const des = S.enviados[f] || [], alto = $hoja.scrollTop;
  abrirHoja(`${cab(`<span class="mes">${R.fechaLarga(f)}</span>`)}
    <div class="fila">${c.unidades.map((u) => `<span class="et ${R.enServicio(n, u) ? 'v' : 'r'}">${sello(n, u)} ${esc(u)}</span>`).join('')}<span class="suave">Camas libres: ${libres('hombres', c.camasHombres)}, ${libres('mujeres', c.camasMujeres)}</span></div>
    <div class="accion">${accion}${jefe?.id === yo.id && R.ventanaDespachos(f, c, hoy) ? `<button data-a="despachos" data-v="${f}">Registrar despachos</button>` : ''}</div>
    <h3>Dotación (${lista.length})</h3>${lista.length ? `<ul class="dota">${lista.map(fila).join('')}</ul>` : '<p class="suave">Nadie se ha anotado.</p>'}
    ${des.length ? `<h3>Llamados (${des.length})</h3><ul class="dota">${des.map((d) => `<li><div><b class="mono">${d.hora}</b> ${esc(d.clave)} · ${esc(d.unidad)}<br><span class="suave">${esc(d.direccion)}</span></div></li>`).join('')}</ul>` : ''}`, { fecha: f });
  if (repintar) $hoja.scrollTop = alto;
}
function hojaReservar(f) {
  abrirHoja(`${cab('Reservar cama')}<p>${R.fechaLarga(f)}</p><form data-f="reservar" data-v="${f}"><div class="ops"><label class="op"><input type="radio" name="tipo" value="Completa" checked>Completa</label><label class="op"><input type="radio" name="tipo" value="Parcial">Parcial</label></div>
    <label id="retiro" hidden>Hora de retiro<input name="hora" type="time"></label><p class="suave">Después de reservar no podrás borrarte: si no puedes asistir, tendrás que conseguir reemplazo.</p><p class="error" role="alert"></p><button class="p">Confirmar reserva</button></form>`);
}
function hojaBuscar(f) {
  const l = R.candidatos(nocheDe(f), S.cuenta.bomberoId, S.bomberos, S.cfg, R.ahora());
  abrirHoja(`${cab('Buscar reemplazo')}<p>${R.fechaLarga(f)}. Tu reserva sigue activa hasta que alguien acepte.</p><input id="filtro-r" type="search" placeholder="Buscar por nombre" aria-label="Buscar">
    <p class="error" role="alert"></p>${l.length ? `<ul class="lista" id="cand">${l.map((b) => `<li data-n="${esc(R.normal(b.nombre))}"><button class="item" data-a="pedir" data-v="${f}|${b.id}"><span class="mono">${b.registro}</span><span><b>${esc(b.nombre)}</b><small>${[b.cargo, nocheDe(f).gente[b.id] ? 'Ya anotado esa noche' : ''].filter(Boolean).map(esc).join(' · ')}</small></span><span class="ins">${ins(b.especialidades)}</span></button></li>`).join('')}</ul>` : '<p>No hay nadie que quepa esa noche. Avisa al Administrador.</p>'}`);
}
function hojaDespachos(f) {
  verBorradores(f); verDespachos(f);
  const fila = (d, env) => `<li><div><b class="mono">${d.hora}</b> ${esc(d.clave)} · ${esc(d.unidad)} <span class="et ${env ? 'v' : ''}">${d.estado}</span><br><span class="suave">${esc(d.direccion)} · OBAC ${esc(d.obacNombre)} · ${plural(d.cantidad, 'bombero')}</span>${env ? '' : `<div class="fila chicos"><button class="mini p" data-a="d-enviar" data-v="${f}|${d.id}">Enviar</button><button class="mini" data-a="d-editar" data-v="${f}|${d.id}">Editar</button><button class="mini peligro" data-a="d-borrar" data-v="${f}|${d.id}">Eliminar</button></div>`}</div></li>`;
  const b = S.borradores[f] || [], e = S.enviados[f] || [];
  abrirHoja(`<div id="despachos" hidden></div>${cab('Despachos')}<p>Guardia del ${R.fechaLarga(f)}</p><button class="p" data-a="d-nuevo" data-v="${f}">Agregar llamado</button>
    ${b.length + e.length ? `<ul class="dota">${[...b.map((d) => fila(d, false)), ...e.map((d) => fila(d, true))].join('')}</ul>` : '<p class="suave">Aún no hay llamados registrados.</p>'}<p class="suave">El borrador solo lo ves tú. Al enviarlo queda visible para todos y ya no se puede cambiar.</p>`);
}
function hojaDespacho(f, d) {
  const c = S.cfg, l = R.dotacion(nocheDe(f), S.bomberos).lista, v = d || { hora: R.ahora().hora, unidad: c.unidades[0], clave: '', direccion: '', obacId: S.cuenta.bomberoId, cantidad: '' };
  const op = (x, t, s) => `<option value="${esc(x)}" ${x === s ? 'selected' : ''}>${esc(t)}</option>`;
  abrirHoja(`${cab(d ? 'Editar llamado' : 'Agregar llamado')}<form data-f="despacho" data-v="${f}|${d?.id || ''}"><div class="dos"><label>Hora<input name="hora" type="time" value="${v.hora}" required></label><label>Unidad<select name="unidad">${c.unidades.map((u) => op(u, u, v.unidad)).join('')}</select></label>
    <label>Clave<select name="clave" required><option value="">Elegir</option>${c.clavesDespacho.map((k) => op(k, k, v.clave)).join('')}</select></label><label>Bomberos que salieron<input name="cantidad" type="number" inputmode="numeric" min="1" max="50" value="${v.cantidad}" required></label></div>
    <label>Dirección<input name="direccion" maxlength="200" value="${esc(v.direccion)}" required></label><label>OBAC<select name="obacId">${l.map((b) => op(b.id, b.nombre, v.obacId)).join('')}</select></label>
    <p class="error" role="alert"></p><button class="p">Guardar borrador</button></form>`);
}
const solDe = (l, id) => { const s = l.find((x) => x.id === id); if (!s) throw new D.Aviso('Esa solicitud ya cambió. Vuelve a revisar.'); return s; };
const desp = (v) => { const [f, id] = v.split('|'); return [f, S.borradores[f]?.find((d) => d.id === id)]; };
const FORM_G = {
  async reservar(d, f) { await D.reservar(yoB(), f, d.get('tipo'), d.get('hora') || '', S.cfg); hojaDia(f); avisar('Cama reservada.'); },
  async despacho(d, v) {
    const [f, previo] = desp(v), b = S.bomberos.find((x) => x.id === d.get('obacId'));
    const n = { fecha: f, hora: d.get('hora'), unidad: d.get('unidad'), clave: d.get('clave'), direccion: d.get('direccion').trim(), obacId: d.get('obacId'), obacNombre: b?.nombre || '', cantidad: Number(d.get('cantidad')) };
    const mal = R.validarDespacho(n, S.cfg) || (R.ventanaDespachos(f, S.cfg, R.ahora()) ? '' : 'El plazo para registrar despachos de esa guardia terminó.'); if (mal) throw new D.Aviso(mal);
    await D.guardarDespacho(n, previo, yoB()); hojaDespachos(f); avisar('Borrador guardado. Falta enviarlo.');
  }
};
const ACC_G = {
  mes: (v) => verMes(Number(v)), dia: (f) => hojaDia(f), reservar: (f) => hojaReservar(f), 'buscar-r': (f) => hojaBuscar(f),
  unidad(v) { const [f, u] = v.split('|'); hojaConfirmar(`Poner ${esc(u)} en servicio`, `Quedarás como conductor de ${esc(u)} la noche del ${R.fechaLarga(f)}. No podrás deshacerlo y no quedarás como Bombero a Cargo.`, 'unidad-si', esc(v), 'Confirmar'); },
  async 'unidad-si'(v) { const [f, u] = v.split('|'); await D.confirmarUnidad(yoB(), f, u); hojaDia(f); avisar(`${u} en servicio.`); },
  pedir(v) { const [f, id] = v.split('|'); hojaConfirmar('Pedir reemplazo', `Le pedirás a ${esc(buscarB(id).nombre)} que cubra tu guardia del ${R.fechaLarga(f)}. La solicitud le aparecerá al entrar a la app: avísale también por tu cuenta.`, 'pedir-si', esc(v), 'Enviar solicitud'); },
  async 'pedir-si'(v) { const [f, id] = v.split('|'); if (pendienteMia(f)) throw new D.Aviso('Ya tienes una solicitud pendiente para esa noche.'); await D.pedirReemplazo(yoB(), buscarB(id), f); cerrarHoja(); avisar('Solicitud enviada.'); },
  async 'cancelar-r'(v) { await D.cancelarSolicitud(solDe(S.enviadas, v)); avisar('Solicitud cancelada.'); },
  async 'rechazar-r'(v) { await D.rechazarSolicitud(solDe(S.recibidas, v)); avisar('Respuesta enviada.'); },
  async 'visto-r'(v) { await D.marcarVista(solDe(S.enviadas, v)); },
  async 'aceptar-r'(v) { const s = solDe(S.recibidas, v), si = await D.aceptarSolicitud(s, yoB(), S.cfg); avisar(si ? 'Aceptaste el reemplazo. Quedaste anotado.' : `${s.origenNombre} ya no está anotado esa noche.`); },
  despachos: (f) => hojaDespachos(f), 'd-nuevo': (f) => hojaDespacho(f), 'd-editar': (v) => hojaDespacho(...desp(v)),
  'd-enviar': (v) => hojaConfirmar('Enviar llamado', 'Después de enviarlo no podrás cambiarlo ni eliminarlo.', 'd-enviar-si', v, 'Enviar'),
  async 'd-enviar-si'(v) { const [f, d] = desp(v); await D.enviarDespacho(d); hojaDespachos(f); avisar('Llamado enviado.'); },
  'd-borrar': (v) => hojaConfirmar('Eliminar borrador', 'Se borrará este llamado.', 'd-borrar-si', v, 'Eliminar'),
  async 'd-borrar-si'(v) { const [f, d] = desp(v); await D.eliminarDespacho(d); hojaDespachos(f); avisar('Borrador eliminado.'); }
};

// ---------- Acciones ----------
const partir = (t) => [...new Set(t.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean))];
const FORM = {
  ...FORM_G,
  async clave(d) { const c = R.normalClave(d.get('clave')); S.nota = ''; recienEntro = true; try { await N.entrarConClave(c); } catch (e) { recienEntro = false; if (/credential|password|user-not-found/.test(e.code)) throw new D.Aviso('Clave incorrecta.'); throw e; } },
  async admin(d) { S.nota = ''; recienEntro = true; try { await N.entrar(d.get('correo').trim(), d.get('pass')); } catch (e) { recienEntro = false; throw e; } },
  registro: (d) => N.registrar(d.get('correo').trim().toLowerCase(), d.get('pass')),
  primero: (d) => D.crearPrimerAdmin(S.user, d.get('nombre').trim()),
  async bombero(d, id) {
    const unidades = d.getAll('unidades');
    const f = { nombre: d.get('nombre').trim().replace(/\s+/g, ' '), registro: Number(d.get('registro')), sexo: d.get('sexo'), tipo: d.get('tipo'), calidad: d.get('calidad'),
      obligacion: Number(d.get('obligacion')), cargo: d.get('cargo').trim(), conductor: unidades.length > 0, unidades, especialidades: d.getAll('especialidades') };
    const mal = R.validarFicha(f, S.bomberos, S.cfg, id || null); if (mal) throw new D.Aviso(mal);
    await D.guardarBombero(f, id ? buscarB(id) : null); cerrarHoja(); avisar(id ? 'Ficha guardada.' : 'Bombero agregado. Falta crear su clave.');
  },
  async nuevaclave(d, id) {
    const b = buscarB(id), c = await D.asignarClave(b, d.get('clave'), S.cuentas);
    abrirHoja(`${cab('Clave lista')}<p>Entrégasela a ${esc(b.nombre)}. <b>No se volverá a mostrar.</b></p><div class="entrega">${esc(c)}</div><button class="p" data-a="copiar" data-v="${esc(c)}">Copiar clave</button>`);
  },
  async config(d) {
    const n = (k) => (d.get(k) === '' ? NaN : Number(d.get(k)));
    const c = { ...Object.fromEntries(['camasHombres', 'camasMujeres', 'maxIniciales', 'umbralGuardian', 'grupoAlto', 'grupoBajo', 'plazoBorradorH', 'inactividadMin'].map((k) => [k, n(k)])),
      ...Object.fromEntries(['ventanaInicio', 'ventanaFin', 'limiteReemplazo'].map((k) => [k, d.get(k)])), introInforme: d.get('introInforme').trim(), unidades: partir(d.get('unidades').toUpperCase()), clavesDespacho: partir(d.get('clavesDespacho')), extensiones: exts };
    const mal = R.validarConfig(c); if (mal) throw new D.Aviso(mal);
    const fuera = S.bomberos.filter((b) => b.unidades.some((u) => !c.unidades.includes(u)));
    if (fuera.length) throw new D.Aviso(`${fuera.length} fichas usan una unidad que estás quitando (por ejemplo, ${fuera[0].nombre}). Corrígelas primero.`);
    await D.guardarConfig(c); avisar('Configuración guardada.');
  },
  async firma(d) { await D.guardarFirma({ nombre: d.get('nombre').trim(), cargo: d.get('cargo').trim(), ...imagenes }); avisar('Firma guardada.'); },
  async invitar(d, _, f) {
    const c = d.get('correo').trim().toLowerCase(); if (S.cuentas.some((x) => x.correo === c)) throw new D.Aviso('Ese correo ya es Administrador.');
    await D.invitarAdmin(c, d.get('nombre').trim()); f.reset(); avisar('Invitación creada. Avísale a esa persona.');
  }
};
const ACC = {
  ...ACC_G,
  salir: () => salir(), cerrar: cerrarHoja, modo: (v) => { S.modo = v; S.nota = ''; pintar(); }, tab: (v) => { S.tab = v; pintar(); scrollTo(0, 0); },
  async recuperar() { const c = $('[name=correo]').value.trim(); if (!c) throw new D.Aviso('Escribe tu correo primero.'); await N.recuperar(c); avisar('Si el correo tiene cuenta, recibirás un enlace.'); },
  async verificado() { const u = await N.revisarVerificacion(); if (!u.verificado) throw new D.Aviso('Aún no aparece confirmado. Abre el enlace del correo.'); alUsuario(u); },
  async reenviar() { await N.reenviarVerificacion(); avisar('Correo enviado. Revisa también Spam.'); },
  aceptar: () => D.aceptarInvitacion(S.user, S.invitacion),
  nuevo: () => S.bomberos && hojaEditar(), importar: () => S.bomberos && hojaImportar(), plantilla, ficha: (v) => hojaFicha(buscarB(v)), editar: (v) => hojaEditar(buscarB(v)), clave: (v) => hojaClave(buscarB(v)),
  otra: () => { $('[name=clave]', $hoja).value = R.generarClave(); },
  async copiar(v) { try { await navigator.clipboard.writeText(v); avisar('Clave copiada.'); } catch { throw new D.Aviso('No se pudo copiar. Mantén presionada la clave para seleccionarla.'); } },
  async estado(v) { const b = buscarB(v); if (b.habilitado) return hojaConfirmar('Dar de baja', `${esc(b.nombre)} no podrá ingresar ni ser elegido como reemplazo. Su historial se conserva y puedes reactivarlo.`, 'baja', v, 'Dar de baja'); await D.cambiarEstado(b, true); cerrarHoja(); avisar('Bombero reactivado.'); },
  async baja(v) { await D.cambiarEstado(buscarB(v), false); cerrarHoja(); avisar('Bombero dado de baja.'); },
  eliminar: (v) => hojaConfirmar('Eliminar bombero', `Se borrará la ficha y la clave de ${esc(buscarB(v).nombre)}. No se puede deshacer. Si solo dejó de asistir, conviene darlo de baja.`, 'borrar', v, 'Eliminar definitivamente'),
  async borrar(v) { await D.eliminarBombero(buscarB(v), S.cuentas); cerrarHoja(); avisar('Bombero eliminado.'); },
  async aplicar() { const a = analisis; await D.importarNomina(a, S.bomberos); cerrarHoja(); avisar(`${a.nuevos.length} nuevos y ${a.cambios.length} actualizados.`); },
  'ext-mas'() { const e = { fecha: $('#ext-f').value, hasta: $('#ext-h').value }; if (!e.fecha || !e.hasta || e.hasta.slice(0, 10) <= e.fecha) throw new D.Aviso('Elige la noche y un término posterior a esa noche.'); exts[e.fecha] = e.hasta; $('#exts').innerHTML = filasExt(); avisar('Agregada. Falta guardar la configuración.'); },
  'ext-menos'(v) { delete exts[v]; $('#exts').innerHTML = filasExt(); },
  'sin-img'(v) { imagenes[v] = ''; $('#v-' + v).innerHTML = vista(v); },
  'quitar-admin': (v) => hojaConfirmar('Quitar Administrador', `${esc(S.cuentas.find((c) => c.id === v).nombre)} perderá el acceso de inmediato.`, 'quitar-si', v, 'Quitar'),
  async 'quitar-si'(v) { await D.quitarAdmin(S.cuentas.find((c) => c.id === v)); cerrarHoja(); avisar('Administrador quitado.'); },
  async anular(v) { await D.anularInvitacion(S.invitaciones.find((i) => i.id === v)); avisar('Invitación anulada.'); }
};
function mostrarError(e, zona) { if (!(e instanceof D.Aviso) && !ERRORES[e?.code]) console.error(e); const p = zona && $('.error[role=alert]:last-of-type', zona); if (p) p.textContent = errTexto(e); else avisar(errTexto(e)); }
addEventListener('click', async (ev) => {
  if (ev.target === $hoja) return cerrarHoja();
  const b = ev.target.closest('[data-a]'); if (!b || b.disabled) return;
  b.disabled = true;
  try { await ACC[b.dataset.a](b.dataset.v); } catch (e) { mostrarError(e, $hoja.contains(b) ? $hoja : null); } finally { b.disabled = false; }
});
addEventListener('submit', async (ev) => {
  ev.preventDefault(); const f = ev.target, bt = $('button:not([type=button])', f); if (bt.disabled) return;
  const p = $('.error:last-of-type', f); if (p) p.textContent = ''; bt.disabled = true;
  try { await FORM[f.dataset.f](new FormData(f), f.dataset.v, f); } catch (e) { mostrarError(e, f); } finally { bt.disabled = false; }
});
addEventListener('input', (ev) => { if (ev.target.id === 'buscar') { S.buscar = ev.target.value; pintarLista(); }
  if (ev.target.id === 'filtro-r') { const q = R.normal(ev.target.value); document.querySelectorAll('#cand li').forEach((l) => { l.hidden = !l.dataset.n.includes(q); }); } });
addEventListener('change', async (ev) => {
  const t = ev.target;
  if (t.name === 'tipo' && t.type === 'radio') { const p = t.value === 'Parcial'; $('#retiro').hidden = !p; $('#retiro input').required = p; }
  if (t.id === 'ver') { S.ver = t.value; pintarLista(); }
  if (t.id === 'excel' && t.files[0]) { $('#previa').innerHTML = ''; $('.error', $hoja).textContent = ''; try { await leerExcel(t.files[0]); } catch (e) { mostrarError(e, $hoja); } }
  if (t.dataset.img && t.files[0]) { try { imagenes[t.dataset.img] = await reducir(t.files[0]); $('#v-' + t.dataset.img).innerHTML = vista(t.dataset.img); } catch (e) { mostrarError(e, t.form); } }
});

// ---------- Arranque ----------
if (N.configurado) {
  // Si al abrir la app ya pasó el plazo sin uso, la sesión anterior no se retoma (se revisa al llegar la Configuración).
  let previa = 0; try { previa = Number(localStorage.getItem('g2n-uso')) || 0; } catch { /* sin almacenamiento */ }
  let primera = true;
  N.alCambiarUsuario(async (u) => {
    usoAnterior = primera && u ? previa : 0; primera = false; alUsuario(u);
  });
}
pintar();
