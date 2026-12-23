// Guardia Nocturna "Berta Cheul de Chain" · arranque, navegación y pantallas.
import * as N from './nube.js';
import * as D from './datos.js';
import * as R from './reglas.js';

const $ = (s, r = document) => r.querySelector(s);
const $app = $('#app'), $hoja = $('#hoja');
const S = { user: undefined, cuenta: undefined, ficha: undefined, cfg: R.CONFIG_INICIAL, firma: null,
  bomberos: null, cuentas: [], invitaciones: [], modo: 'bombero', tab: 'bomberos', buscar: '', ver: 'habilitados', nota: '' };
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
function limpiar() { cortar(); Object.assign(S, { cuenta: undefined, ficha: undefined, bomberos: null, cuentas: [], invitaciones: [], firma: null, cfg: R.CONFIG_INICIAL, inicial: undefined, invitacion: undefined }); }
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
  if (S.tab !== 'config') pintar(); }, falla); }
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
      anotarIngreso('bombero'); if (!subs.cfg) tomarConfig();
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
const portada = (t, s) => `<div class="portada"><img src="assets/escudo.png" alt="Escudo"><h1>${t}</h1><p class="suave">${s}</p></div>`;
const barra = (nombre, sub) => `<header><div class="barra"><img src="assets/escudo.png" alt=""><div><b>${esc(nombre)}</b><span class="suave">${esc(sub)}</span></div><button class="mini" data-a="salir">Salir</button></div>`;

function pintar() {
  $app.innerHTML = cinta() + pantalla();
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
    ${N.DEMO ? '<p class="suave" style="text-align:center">Prueba con <b class="mono">demo01</b> (habilitada) o <b class="mono">demo06</b> (dado de baja)</p>' : ''}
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
function inicioBombero() {
  return `${barra(S.ficha.nombre, S.ficha.tipo)}</header><main><section class="bloque"><h2>Tu ficha</h2>${datosFicha(S.ficha)}<p class="suave">Si algún dato está mal, avisa al Administrador.</p></section>
    <section class="bloque"><h2>Calendario de guardias</h2><p class="suave">Llega en la próxima fase: reservar cama, ver la dotación y pedir reemplazo.</p></section></main>`;
}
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
    <span class="mono">${b.registro}</span><span><b>${esc(b.nombre)}</b><small>${[b.cargo, b.tipo, b.calidad === 'Inicial' ? 'Inicial' : '', b.conductor ? 'Conduce ' + b.unidades.join(' y ') : ''].filter(Boolean).map(esc).join(' · ')}</small>
    ${b.habilitado && !tieneClave(b) ? '<span class="et r">Sin clave</span>' : ''}</span><span class="ins">${ins(b.especialidades)}</span></button></li>`).join('') + '</ul>';
}
function abrirHoja(html) { $hoja.innerHTML = `<div>${html}</div>`; if (!$hoja.open) $hoja.showModal(); $hoja.scrollTop = 0; }
function cerrarHoja() { if ($hoja.open) $hoja.close(); $hoja.innerHTML = ''; }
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
  const oblig = [...new Set([c.grupoAlto, c.grupoBajo, 0])].map((x) => [x, x ? x + ' guardias' : 'Sin obligación']);
  abrirHoja(`${cab(b ? 'Editar ficha' : 'Agregar bombero')}<form data-f="bombero" data-v="${b?.id || ''}">
    <label>Nombre completo<input name="nombre" value="${esc(v.nombre)}" maxlength="100" required></label>
    <div class="dos"><label>N° de registro<input name="registro" type="number" inputmode="numeric" min="1" value="${v.registro}" required></label>
    <label>Sexo${sel('sexo', [['', 'Elegir'], ['M', 'Hombre'], ['F', 'Mujer']])}</label><label>Tipo${sel('tipo', [['Activo', 'Activo'], ['Honorario', 'Honorario']])}</label>
    <label>Calidad${sel('calidad', [['Operativo', 'Operativo'], ['Inicial', 'Inicial']])}</label><label>Obligación mensual${sel('obligacion', oblig)}</label>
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
  [['Sexo', 'M o F'], ['Tipo', 'Activo u Honorario'], ['Calidad', 'Operativo o Inicial'], ['Obligación', `${S.cfg.grupoAlto}, ${S.cfg.grupoBajo} o 0`], ['Cargo', R.CARGOS.join(', ') + ', otro o vacío'],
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
let imagenes = {}, exts = [];
function pantallaConfig() {
  const c = S.cfg, f = S.firma || {}; imagenes = { firma: f.firma || '', timbre: f.timbre || '' }; exts = [...c.extensiones];
  const num = (n, t, a = '') => `<label>${t}<input name="${n}" type="number" inputmode="numeric" min="0" value="${c[n]}" required>${a && `<span class="ayuda">${a}</span>`}</label>`;
  const hora = (n, t, a = '') => `<label>${t}<input name="${n}" type="time" value="${c[n]}" required>${a && `<span class="ayuda">${a}</span>`}</label>`;
  return `<h1>Configuración</h1><form data-f="config"><section class="bloque"><h2>Camas y obligación</h2><div class="dos">${num('camasHombres', 'Camas hombres')}${num('camasMujeres', 'Camas mujeres')}${num('maxIniciales', 'Máx. Iniciales por noche')}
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
const filasExt = () => exts.map((e, i) => `<div class="fila entre"><span>Noche ${fechaCorta(e.fecha)}, hasta ${fechaCorta(e.hasta.slice(0, 10))} ${e.hasta.slice(11)}</span><button type="button" class="mini" data-a="ext-menos" data-v="${i}">Quitar</button></div>`).join('');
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

// ---------- Acciones ----------
const partir = (t) => [...new Set(t.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean))];
const FORM = {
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
    const fuera = S.bomberos.filter((b) => ![0, c.grupoAlto, c.grupoBajo].includes(b.obligacion) || b.unidades.some((u) => !c.unidades.includes(u)));
    if (fuera.length) throw new D.Aviso(`${fuera.length} fichas usan una obligación o unidad que estás quitando (por ejemplo, ${fuera[0].nombre}). Corrígelas primero.`);
    await D.guardarConfig(c); avisar('Configuración guardada.');
  },
  async firma(d) { await D.guardarFirma({ nombre: d.get('nombre').trim(), cargo: d.get('cargo').trim(), ...imagenes }); avisar('Firma guardada.'); },
  async invitar(d, _, f) {
    const c = d.get('correo').trim().toLowerCase(); if (S.cuentas.some((x) => x.correo === c)) throw new D.Aviso('Ese correo ya es Administrador.');
    await D.invitarAdmin(c, d.get('nombre').trim()); f.reset(); avisar('Invitación creada. Avísale a esa persona.');
  }
};
const ACC = {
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
  'ext-mas'() { const e = { fecha: $('#ext-f').value, hasta: $('#ext-h').value }; if (!e.fecha || !e.hasta || e.hasta.slice(0, 10) <= e.fecha) throw new D.Aviso('Elige la noche y un término posterior a esa noche.'); exts = [...exts.filter((x) => x.fecha !== e.fecha), e].sort((a, b) => a.fecha.localeCompare(b.fecha)); $('#exts').innerHTML = filasExt(); avisar('Agregada. Falta guardar la configuración.'); },
  'ext-menos'(v) { exts = exts.filter((_, i) => i !== Number(v)); $('#exts').innerHTML = filasExt(); },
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
addEventListener('input', (ev) => { if (ev.target.id === 'buscar') { S.buscar = ev.target.value; pintarLista(); } });
addEventListener('change', async (ev) => {
  const t = ev.target;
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
