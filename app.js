// Guardia Nocturna "Berta Cheul de Chain" · arranque, navegación y pantallas.
import * as N from './nube.js';
import * as D from './datos.js';
import * as R from './reglas.js';
import * as I from './informes.js';

const $ = (s, r = document) => r.querySelector(s);
const $app = $('#app'), $hoja = $('#hoja');
const S = { user: undefined, cuenta: undefined, ficha: undefined, cfg: R.CONFIG_INICIAL, firma: null,
  bomberos: null, cuentas: [], invitaciones: [], modo: 'bombero', tab: 'resumen', buscar: '', ver: 'habilitados', nota: '',
  noches: {}, mes: '', hoja: null, dia: '', despMes: null, vencer: [], bita: null, acce: null, vista: 'acciones', filtroB: '', recibidas: [], enviadas: [], borradores: {}, enviados: {} };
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
function avisar(t) { $('#aviso').textContent = t.replace(/\.$/, ''); clearTimeout(tAviso); tAviso = setTimeout(() => { $('#aviso').textContent = ''; }, 4000); }
const ins = (e) => R.insignias(e).map((i) => `<span class="in" style="background:${i.color}" title="${i.nombre}">${i.sigla}</span>`).join('');
// Foto del bombero, o sus iniciales. Se descarga solo cuando aparece en pantalla y queda en la memoria.
const fotos = {};
const iniciales = (n) => String(n || '').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
function avatar(b, clase = '') {
  const k = b?.foto ? `${b.id}|${b.foto}` : '', img = fotos[k];
  return `<span class="av ${clase}" data-foto="${esc(k)}" ${img ? 'data-lista' : ''} aria-hidden="true">${img ? `<img src="${esc(img)}" alt="">` : esc(iniciales(b?.nombre)) || '?'}</span>`;
}
function pedirFoto(k) {
  const poner = (img) => { if (img) document.querySelectorAll(`[data-foto="${CSS.escape(k)}"]`).forEach((e) => { e.innerHTML = `<img src="${esc(img)}" alt="">`; }); };
  if (k in fotos) return poner(fotos[k]);
  fotos[k] = null; D.leerFoto(k.split('|')[0]).then((img) => { fotos[k] = img; poner(img); }).catch(() => { delete fotos[k]; });
}
const verFotos = new IntersectionObserver((l) => l.forEach((x) => { if (x.isIntersecting) { verFotos.unobserve(x.target); pedirFoto(x.target.dataset.foto); } }), { rootMargin: '150px' });
new MutationObserver(() => document.querySelectorAll('[data-foto]:not([data-foto=""]):not([data-lista])').forEach((e) => { e.dataset.lista = ''; verFotos.observe(e); })).observe(document.body, { childList: true, subtree: true });
// Tres perfiles: bombero, admin (maestro) y teniente (Teniente Tercero). Los dos últimos comparten el panel.
const esAdmin = () => ['admin', 'teniente'].includes(S.cuenta?.rol), maestro = () => S.cuenta?.rol === 'admin';
const PERFIL = { admin: 'Administrador', teniente: 'Teniente Tercero', bombero: 'Bombero' };
const porPartir = () => S.cuenta?.rol === 'teniente' && R.ahora().fecha <= S.cuenta.noche; // su acceso aún no comienza

// ---------- Sesión ----------
function cortar() { Object.values(subs).forEach((f) => f()); subs = {}; }
function limpiar() { cortar(); Object.assign(S, { cuenta: undefined, ficha: undefined, bomberos: null, cuentas: [], invitaciones: [], firma: null, cfg: R.CONFIG_INICIAL, inicial: undefined, invitacion: undefined, noches: {}, mes: '', listo: false, dia: '', tab: 'resumen', despMes: null, vencer: [], bita: null, acce: null, recibidas: [], enviadas: [], borradores: {}, enviados: {} }); }
async function salir(nota = '') { S.nota = nota; cerrarHoja(); await N.salir(); }

function alUsuario(u) {
  if (u && S.modo === 'registro') S.modo = 'admin'; // ya creó su cuenta: al salir vuelve a Ingresar
  limpiar(); S.user = u; S.nota = u ? '' : S.nota; ultima = Date.now(); marcar(true);
  if (!u) { cerrarHoja(); return pintar(); }
  subs.cuenta = N.escuchar('cuentas/' + u.uid, (c) => {
    const tenia = !!S.cuenta; S.cuenta = c;
    if (!c) {
      if (tenia) return salir('Tu acceso cambió. Pide tu clave al Administrador.');
      if (!u.email.includes('@') || u.email.endsWith('@bombero.example.com')) return salir('Esa clave ya no está vigente. Pide la nueva al Administrador.');
      return sinCuenta(u);
    }
    if (esAdmin()) { if (!subs.bomberos && !porPartir()) entrarAdmin(); } else if (!subs.ficha) entrarBombero(c.bomberoId);
    pintar();
  }, falla);
  pintar();
}
const falla = (e) => { avisar(errTexto(e)); };
function tomarConfig() { subs.cfg = N.escuchar('config/general', (c) => { S.cfg = D.conValores(c);
  const m = S.cfg.inactividadMin, u = usoAnterior; usoAnterior = 0;
  if (u && m && Date.now() - u > m * 60000) return salir('La sesión se cerró por inactividad.');
  refrescar(); }, falla); }
function anotarIngreso(rol) { if (recienEntro) { recienEntro = false; D.registrarAcceso(rol).catch(() => {}); } }

function entrarAdmin() {
  D.fijarAutor({ uid: S.user.uid, nombre: S.cuenta.nombre, bomberoId: null, rol: S.cuenta.rol, noche: S.cuenta.noche });
  anotarIngreso(S.cuenta.rol); tomarConfig();
  subs.bomberos = N.escuchar('bomberos', (l) => { S.bomberos = l; pintarLista(); refrescar(); }, falla);
  const hoy = R.ahora().fecha; S.dia = R.guardiaActual(R.ahora()); S.mes = hoy.slice(0, 7); seguirNoches('actual', R.masDias(S.mes + '-01', -1), S.mes + '-31');
  subs.vencer = N.escucharDonde('despachos', [['estado', '==', 'Borrador']], (l) => { S.vencer = l; refrescar(); }, falla);
  if (maestro()) subs.cuentas = N.escuchar('cuentas', (l) => { S.cuentas = l; pintarLista(); pintarAdmins(); }, falla);
  if (maestro()) subs.invitaciones = N.escuchar('invitaciones', (l) => { S.invitaciones = l; pintarAdmins(); }, falla);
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
const barra = (nombre, sub, extra = '') => `<header><div class="barra"><img src="assets/escudo.png" alt=""><div><b>${esc(nombre)}</b><span class="suave">${esc(sub)}</span></div>${extra}<button class="mini" data-a="salir">Salir</button></div>`;

function pintar() {
  $app.innerHTML = cinta() + pantalla();
  if (S.hoja?.reemplazos && $hoja.open) hojaReemplazos(true);
  else if (S.hoja && $hoja.open) (S.hoja.admin ? hojaNoche : hojaDia)(S.hoja.fecha, true);
  if (esAdmin()) { pintarLista(); pintarAdmins(); listaBitacora(); }
  ajustarNombres();
}
// Los nombres van siempre en una línea. Si no caben se achica la letra; si aún no, se abrevian los segundos nombres.
const abreviar = (t) => { const p = t.split(' '); return p.length < 4 ? t : [p[0], ...p.slice(1, -2).map((x) => x[0] + '.'), ...p.slice(-2)].join(' '); };
function ajustarNombres() {
  const l = [...document.querySelectorAll('.cargo b, .cond span:last-child, .dota .persona b, .lista .persona b, .barra b, .larga')];
  const achicar = (e, min) => { const c = getComputedStyle(e), borde = parseFloat(c.paddingLeft) + parseFloat(c.paddingRight), cabe = e.clientWidth - borde, mide = e.scrollWidth - borde, t = parseFloat(c.fontSize); if (cabe && mide > cabe) e.style.fontSize = Math.max(min, Math.floor(t * (cabe - 1) / mide * 10) / 10) + 'px'; };
  for (const e of l) {
    e.dataset.n ??= e.textContent; if (e.textContent !== e.dataset.n) e.textContent = e.dataset.n; e.style.fontSize = '';
    if (e.clientWidth && e.scrollWidth > e.clientWidth) { achicar(e, 12.5); if (e.scrollWidth > e.clientWidth) { e.style.fontSize = ''; if (!e.matches('.larga')) e.textContent = abreviar(e.dataset.n); achicar(e, e.matches('.larga') ? 9 : 10); } }
  }
}
document.fonts?.addEventListener('loadingdone', ajustarNombres); addEventListener('resize', ajustarNombres);
// Repinta por datos nuevos, salvo donde el Administrador puede estar escribiendo.
function refrescar() { if (esAdmin() && ['bomberos', 'config', 'informes'].includes(S.tab)) { if (S.hoja && $hoja.open) hojaNoche(S.hoja.fecha, true); return; } const y = scrollY; pintar(); scrollTo(0, y); }
function pantalla() {
  if (!N.configurado) return `<main class="centro">${portada('Falta conectar Firebase', 'Pega los datos del proyecto en config.js')}</main>`;
  if (S.user === undefined) return '<main class="centro"><p class="suave">Cargando…</p></main>';
  if (!S.user) return ingreso();
  if (S.cuenta === undefined) return '<main class="centro"><p class="suave">Cargando…</p></main>';
  if (!S.cuenta) return cuentaNueva();
  if (porPartir()) return `<main class="centro">${portada('Teniente Tercero', `Tu cuenta está lista, ${esc(S.cuenta.nombre)}. Podrás entrar desde el ${R.fechaLarga(R.diaReal(S.cuenta.noche)).replace(', ', ' ')}.`)}<button data-a="salir">Salir</button></main>`;
  if (esAdmin()) return panel();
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
    <button class="enlace" data-a="modo" data-v="admin">Soy Administrador o Teniente Tercero</button></main>`;
  const nuevo = S.modo === 'registro';
  return `<main class="centro">${portada(nuevo ? 'Crear cuenta' : 'Administración', nuevo ? 'Solo para quien recibió una invitación' : 'Guardia Nocturna · Berta Cheul de Chain')}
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
  if (S.invitacion) return `<main class="centro">${portada('Invitación', `${esc(S.invitacion.nombre)}, te invitaron con el perfil ${PERFIL[S.invitacion.rol || 'admin']}.`)}<button class="p" data-a="aceptar">Aceptar</button>${fin}`;
  return `<main class="centro">${portada('Sin acceso', 'Este correo no está autorizado. Pide a un Administrador que te invite.')}${fin}`;
}
const datosFicha = (b) => `<dl class="datos"><dt>Registro</dt><dd class="mono">${b.registro}</dd><dt>Tipo</dt><dd>${b.tipo}</dd><dt>Calidad</dt><dd>${b.calidad}</dd>
  <dt>Cargo</dt><dd>${esc(b.cargo) || 'Sin cargo'}</dd><dt>Obligación mensual</dt><dd>${b.obligacion ? b.obligacion + ' guardias' : 'Sin obligación mensual'}</dd>
  <dt>Conductor</dt><dd>${b.conductor ? esc(b.unidades.join(' y ')) : 'No'}</dd><dt>Especialidades</dt><dd><span class="ins" style="max-width:none">${ins(b.especialidades) || 'Ninguna'}</span></dd></dl>`;
const TABS = [['resumen', 'Resumen'], ['reservas', 'Calendario'], ['cuartelero', 'Cuartelero'], ['despachos', 'Despachos'], ['bomberos', 'Bomberos'], ['estadisticas', 'Estadísticas'], ['informes', 'Informes'], ['bitacora', 'Bitácora'], ['config', 'Configuración'], ['mensajes', 'Mensajes animados']];
const tabs = () => TABS.filter(([id]) => maestro() || !['config', 'mensajes'].includes(id));
function panel() {
  const P = { resumen: panelResumen, reservas: panelReservas, cuartelero: panelCuartelero, despachos: panelDespachos, bomberos: pantallaBomberos, estadisticas: panelEstadisticas, informes: panelInformes, mensajes: panelMensajes, bitacora: panelBitacora, config: pantallaConfig };
  const listo = ['bomberos', 'config'].includes(S.tab) || (S.bomberos && S.listo);
  return `${barra(R.nombreCorto(S.cuenta.nombre), (maestro() ? '' : 'Tte. Tercero · ') + TABS.find(([id]) => id === S.tab)[1], '<button class="mini" data-a="menu" aria-haspopup="dialog">Menú</button>')}</header><main class="guardia">${listo ? P[S.tab]() : '<p class="suave">Cargando…</p>'}</main>`;
}

// ---------- Bomberos ----------
function pantallaBomberos() {
  const o = (v, n) => `<option value="${v}" ${S.ver === v ? 'selected' : ''}>${n}</option>`;
  return `<div class="fila entre"><h1>Bomberos</h1>${maestro() ? '<div class="fila"><button class="mini" data-a="importar">Importar Excel</button><button class="mini" data-a="claves">Cargar claves</button><button class="mini p" data-a="nuevo">Agregar</button></div>' : ''}</div>
    <div class="fila"><input class="crece" id="buscar" type="search" placeholder="Buscar por nombre o registro" aria-label="Buscar" value="${esc(S.buscar)}">
    <select id="ver" aria-label="Mostrar" style="width:auto">${o('habilitados', 'Habilitados')}${maestro() ? o('sinclave', 'Sin clave') : ''}${o('baja', 'Dados de baja')}${o('todos', 'Todos')}</select></div><div id="lista"></div>`;
}
const tieneClave = (b) => !maestro() || S.cuentas.some((c) => c.bomberoId === b.id);
function pintarLista() {
  const el = $('#lista'); if (!el) return;
  if (!S.bomberos) { el.innerHTML = '<p class="suave">Cargando…</p>'; return; }
  const q = R.normal(S.buscar);
  const l = R.ordenCascada(S.bomberos.filter((b) => (S.ver === 'todos' || (S.ver === 'baja' ? !b.habilitado : b.habilitado && (S.ver !== 'sinclave' || !tieneClave(b))))
    && (!q || R.normal(b.nombre).includes(q) || String(b.registro).startsWith(q))));
  if (!l.length) { el.innerHTML = `<div class="bloque"><p>${S.bomberos.length ? 'Nadie coincide con esa búsqueda.' : 'La nómina está vacía. Agrega un bombero o importa la lista desde Excel.'}</p></div>`; return; }
  el.innerHTML = `<p class="suave" style="margin-bottom:8px">${l.length} ${l.length === 1 ? 'bombero' : 'bomberos'}</p><ul class="lista">` + l.map((b) => `<li><button class="item ${b.habilitado ? '' : 'baja'}" data-a="ficha" data-v="${b.id}">
    ${avatar(b)}<span><b>${esc(b.nombre)}</b><small>${['N° ' + b.registro, b.cargo, b.tipo, b.calidad === 'Operativo' ? '' : b.calidad, b.conductor ? 'Conduce ' + b.unidades.join(' y ') : ''].filter(Boolean).map(esc).join(' · ')}</small>
    ${b.habilitado && !tieneClave(b) ? '<span class="et r">Sin clave</span>' : ''}</span><span class="ins">${ins(b.especialidades)}</span></button></li>`).join('') + '</ul>';
}
function abrirHoja(html, viva = null) { S.hoja = viva; $hoja.innerHTML = `<div>${html}</div>`; if (!$hoja.open) $hoja.showModal(); $hoja.scrollTop = 0; ajustarNombres(); }
function cerrarHoja() { S.hoja = null; if ($hoja.open) $hoja.close(); $hoja.innerHTML = ''; }
const buscarB = (id) => S.bomberos.find((b) => b.id === id);
const cab = (t) => `<div class="fila entre"><h2>${t}</h2><button class="mini" data-a="cerrar">Cerrar</button></div>`;

function hojaFicha(b) {
  if (!maestro()) return abrirHoja(`${cab(esc(b.nombre))}<div class="fila foto-f">${avatar(b, 'xl')}<span class="et ${b.habilitado ? 'v' : 'r'}">${b.habilitado ? 'Habilitado' : 'Dado de baja'}</span></div>${datosFicha(b)}`);
  abrirHoja(`${cab(esc(b.nombre))}<div class="fila foto-f">${avatar(b, 'xl')}<div><label class="sube">${b.foto ? 'Cambiar foto' : 'Subir foto'}<input type="file" accept="image/*" data-fotode="${b.id}"></label>${b.foto ? `<button class="enlace" data-a="sin-foto" data-v="${b.id}">Quitar foto</button>` : ''}</div></div><p class="error" role="alert"></p><div class="fila"><span class="et ${b.habilitado ? 'v' : 'r'}">${b.habilitado ? 'Habilitado' : 'Dado de baja'}</span><span class="et ${tieneClave(b) ? 'v' : 'r'}">${tieneClave(b) ? 'Con clave' : 'Sin clave'}</span></div>${datosFicha(b)}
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
const cargarScript = (src, que) => new Promise((ok, mal) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); mal(new D.Aviso(`No se pudo cargar ${que}. Revisa tu conexión.`)); }; document.head.append(s); });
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
  descargar(await w.xlsx.writeBuffer(), 'Nomina Guardia Nocturna.xlsx');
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

// ---------- Cargar claves ----------
// El archivo se lee en este equipo y las claves solo viajan a Firebase Authentication. Se olvidan al terminar.
let filasClaves = null, porCrear = [], creando = false;
function hojaClaves() {
  if (creando) return avisar('Ya se están creando claves');
  filasClaves = null; porCrear = [];
  abrirHoja(`${cab('<span aria-hidden="true">🔑</span> Cargar claves')}<p>Usa un Excel con las columnas <b>Registro</b> (o Nombre) y <b>Clave</b>. Cada clave debe ser distinta y tener al menos 6 caracteres. Da lo mismo mayúsculas o minúsculas.</p>
    <div><button data-a="plantilla-c">Descargar planilla</button></div><label>Archivo .xlsx<input id="excel-c" type="file" accept=".xlsx"></label><label class="op"><input id="cambiar-c" type="checkbox">Cambiar también a quienes ya tienen clave</label><p class="error" role="alert"></p><div id="previa-c"></div>`);
}
async function plantillaClaves() {
  const X = await cargarExcel(), w = new X.Workbook(), h = w.addWorksheet('CLAVES', { views: [{ state: 'frozen', ySplit: 1 }] });
  h.addRow(['Registro', 'Nombre', 'Clave']); [11, 38, 22].forEach((a, i) => { h.getColumn(i + 1).width = a; }); h.getColumn(3).numFmt = '@';
  h.getRow(1).eachCell((c) => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF002060' } }; });
  S.bomberos.filter((b) => b.habilitado && !tieneClave(b)).sort((a, b) => a.registro - b.registro).forEach((b) => h.addRow([b.registro, b.nombre, '']));
  descargar(await w.xlsx.writeBuffer(), 'Claves Guardia Nocturna.xlsx');
}
async function leerClaves(archivo) {
  const X = await cargarExcel(), w = new X.Workbook();
  try { await w.xlsx.load(await archivo.arrayBuffer()); } catch { throw new D.Aviso('No se pudo leer el archivo. Guárdalo como .xlsx e inténtalo de nuevo.'); }
  const h = w.getWorksheet('CLAVES') || w.worksheets[0]; filasClaves = [];
  h.eachRow((x, n) => { const c = []; for (let i = 1; i <= Math.min(h.columnCount, 30); i++) c.push(x.getCell(i).text); filasClaves.push({ n, c }); });
  previaClaves();
}
function previaClaves() {
  if (!filasClaves) return; const a = R.analizarClaves(filasClaves, S.bomberos, tieneClave, $('#cambiar-c').checked); if (a.falta) throw new D.Aviso(a.falta); porCrear = a.listas;
  $('#previa-c').innerHTML = `<div class="grupo">${a.errores.length ? `<h3>Con errores, no se cargan (${a.errores.length})</h3><ul class="lista" style="max-height:220px;overflow:auto">${a.errores.map((e) => `<li style="padding:10px 14px"><b>Fila ${e.n} · ${esc(e.nombre)}</b><br><span class="suave">${esc(e.error)}</span></li>`).join('')}</ul>` : ''}
    <p><b>${plural(porCrear.length, 'clave')}</b> ${porCrear.length === 1 ? 'lista' : 'listas'} para cargar.${a.omitidas ? ` ${a.omitidas} ya tienen clave y no se tocan.` : ''}</p>${porCrear.length ? `<button class="p" data-a="crear-c">Cargar ${plural(porCrear.length, 'clave')}</button>` : ''}</div>`;
}
async function crearClaves() {
  const l = porCrear, fallas = [], ver = (h) => { const e = $('#previa-c'); if (e) e.innerHTML = h; }; let ok = 0, corte = ''; porCrear = []; filasClaves = null; creando = true;
  try {
    for (const [i, { b, clave }] of l.entries()) {
      ver(`<p role="status"><b>Cargando ${i + 1} de ${l.length}</b><br><span class="suave">No cierres la aplicación.</span></p><progress max="${l.length}" value="${i}"></progress>`); marcar(true);
      try { await D.asignarClave(b, clave, S.cuentas); ok++; } catch (e) {
        if (e instanceof D.Aviso) { fallas.push([b.nombre, e.message]); continue; }
        corte = e?.code === 'auth/too-many-requests' ? 'Firebase pidió una pausa por muchas cuentas seguidas. Espera una hora y vuelve a cargar el mismo archivo: seguirá con las que faltan.' : errTexto(e) + ' Vuelve a cargar el mismo archivo para seguir con las que faltan.'; break;
      }
    }
  } finally { creando = false; const x = $('#excel-c'); if (x) x.value = ''; }
  ver(`<div class="grupo"><p><b>${plural(ok, 'clave')} de ${l.length}</b> ${ok === 1 ? 'cargada' : 'cargadas'}.</p>${corte ? `<p class="ojo">${esc(corte)}</p>` : ''}${fallas.length ? `<ul class="lista">${fallas.map(([n, t]) => `<li style="padding:10px 14px"><b>${esc(n)}</b><br><span class="suave">${esc(t)}</span></li>`).join('')}</ul>` : ''}</div>`);
  avisar(`${plural(ok, 'clave')} de ${l.length}`);
}

// ---------- Configuración ----------
let imagenes = {}, exts = {};
function pantallaConfig() {
  const c = S.cfg, f = S.firma || {}, hoy = R.ahora().fecha; imagenes = { firma: f.firma || '', timbre: f.timbre || '' }; exts = { ...c.extensiones };
  const num = (n, t, a = '') => `<label>${t}<input name="${n}" type="number" inputmode="numeric" min="0" value="${c[n]}" required>${a && `<span class="ayuda">${a}</span>`}</label>`;
  const hora = (n, t, a = '') => `<label>${t}<input name="${n}" type="time" value="${c[n]}" required>${a && `<span class="ayuda">${a}</span>`}</label>`;
  return `<h1>Configuración</h1><form data-f="config"><section class="bloque"><h2>Camas y obligación</h2><div class="dos">${num('camasHombres', 'Camas hombres')}${num('camasMujeres', 'Camas mujeres')}${num('maxIniciales', 'Máx. Iniciales y Postulantes por noche')}
    ${num('grupoAlto', 'Obligación Grupo 1')}${num('grupoBajo', 'Obligación Grupo 2')}${num('umbralGuardian', 'Guardián Permanente desde')}</div></section>
    <section class="bloque"><h2>Unidades y despachos</h2><label>Unidades<input name="unidades" value="${esc(c.unidades.join(', '))}" required><span class="ayuda">Separadas por coma.</span></label>
    <label>Claves de despacho<textarea name="clavesDespacho" required>${esc(c.clavesDespacho.join(', '))}</textarea></label>
    <div class="dos">${hora('ventanaInicio', 'Despachos desde', 'Noche de la guardia.')}${hora('ventanaFin', 'Despachos hasta', 'Día siguiente.')}${hora('limiteReemplazo', 'Reemplazo de alguien ya anotado, hasta')}</div>
    <div class="campo">Extensiones de la ventana de despachos<span class="ayuda">Para una noche puntual que necesita más plazo.</span><div id="exts">${filasExt()}</div>
    <div class="dos"><label>Noche de guardia<input id="ext-f" type="date"></label><label>Nuevo término<input id="ext-h" type="datetime-local"></label></div><div><button type="button" class="mini" data-a="ext-mas">Agregar extensión</button></div></div></section>
    <section class="bloque"><h2>Sesión e informe</h2>${num('inactividadMin', 'Cerrar sesión tras (minutos sin uso)', '0 = no cerrar nunca.')}
    <label>Texto de introducción del informe<textarea name="introInforme" maxlength="5000" placeholder="Cita de la Orden del Día">${esc(c.introInforme)}</textarea></label><p class="error" role="alert"></p><button class="p">Guardar configuración</button></section></form>
    <form data-f="firma" class="bloque"><h2>Firma del informe mensual</h2><p class="suave">Firma el Teniente 3° de la nómina. Escribe de quién es la imagen: si cambia el titular, la app deja de usarla.</p><div class="dos"><label>Nombre del dueño de la firma<input name="nombre" maxlength="100" value="${esc(f.nombre)}"></label><label>Cargo<input name="cargo" maxlength="100" value="${esc(f.cargo)}"></label></div>
    <div class="dos">${['firma', 'timbre'].map((k) => `<div class="campo"><label>${k === 'firma' ? 'Imagen de la firma' : 'Imagen del timbre'}<input type="file" accept="image/*" data-img="${k}"></label><div id="v-${k}">${vista(k)}</div></div>`).join('')}</div>
    <p class="suave">Estas imágenes solo salen en el informe. Los bomberos no las ven.</p><p class="error" role="alert"></p><button class="p">Guardar firma</button></form>
    <section class="bloque"><h2>Accesos</h2><div id="admins"></div><form data-f="invitar"><div class="dos"><label>Nombre<input name="nombre" minlength="3" maxlength="100" required></label><label>Correo<input name="correo" type="email" required></label>
    <label>Perfil<select name="rol"><option value="teniente">Teniente Tercero</option><option value="admin">Administrador</option></select></label><label class="solo-t">Puede entrar desde<input name="desde" type="date" value="${hoy > '2027-01-01' ? hoy : '2027-01-01'}" required></label></div>
    <p class="suave solo-t">Maneja el Calendario, el Cuartelero y los despachos desde esa fecha. No cambia la nómina ni la configuración.</p><p class="suave">Esa persona toca "Soy Administrador o Teniente Tercero", crea su cuenta con ese mismo correo y acepta la invitación.</p><p class="error" role="alert"></p><button>Invitar</button></form></section>`;
}
const fechaCorta = (f) => f.split('-').reverse().join('-');
const filasExt = () => Object.entries(exts).sort().map(([f, h]) => `<div class="fila entre"><span>Noche ${fechaCorta(f)}, hasta ${fechaCorta(h.slice(0, 10))} ${h.slice(11)}</span><button type="button" class="mini" data-a="ext-menos" data-v="${f}">Quitar</button></div>`).join('');
const vista = (k) => (imagenes[k] ? `<div class="fila"><img class="img" src="${esc(imagenes[k])}" alt="${k}"><button type="button" class="mini" data-a="sin-img" data-v="${k}">Quitar</button></div>` : '<span class="ayuda">Sin imagen</span>');
function pintarAdmins() {
  const el = $('#admins'); if (!el) return;
  el.innerHTML = '<ul class="lista">' + S.cuentas.filter((c) => PERFIL[c.rol] && c.rol !== 'bombero').map((c) => `<li class="fila entre" style="padding:10px 14px"><span><b>${esc(c.nombre)}</b><br><span class="suave">${PERFIL[c.rol]}${c.noche ? ' desde el ' + fechaCorta(R.diaReal(c.noche)) : ''}<br>${esc(c.correo)}</span></span>${c.id === S.user.uid ? '<span class="et">Tú</span>' : `<button class="mini peligro" data-a="quitar-admin" data-v="${c.id}">Quitar</button>`}</li>`).join('')
    + S.invitaciones.map((i) => `<li class="fila entre" style="padding:10px 14px"><span><b>${esc(i.nombre)}</b><br><span class="suave">${PERFIL[i.rol || 'admin']}${i.noche ? ' desde el ' + fechaCorta(R.diaReal(i.noche)) : ''} · invitación pendiente<br>${esc(i.id)}</span></span><button class="mini" data-a="anular" data-v="${esc(i.id)}">Anular</button></li>`).join('') + '</ul>';
}
// Recorta la foto en cuadrado (un poco hacia arriba, donde suele estar la cara) y la reduce.
async function retrato(archivo) {
  let bm; try { bm = await createImageBitmap(archivo); } catch { throw new D.Aviso('No se pudo leer la imagen. Usa JPG o PNG.'); }
  const l = Math.min(bm.width, bm.height), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 320;
  x.fillStyle = '#fff'; x.fillRect(0, 0, 320, 320); x.drawImage(bm, (bm.width - l) / 2, (bm.height - l) * 0.3, l, l, 0, 0, 320, 320);
  return c.toDataURL('image/jpeg', 0.82);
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
  seguirNoches('actual', R.masDias(S.mes + '-01', -1), R.masMeses(S.mes, 1) + '-31'); // y el mes siguiente, para el cuadro de reemplazos
  subs.recibidas = N.escucharDonde('solicitudes', [['destinoId', '==', id], ['estado', '==', 'Pendiente']], (l) => { S.recibidas = l; pintar(); }, falla);
  subs.enviadas = N.escucharDonde('solicitudes', [['origenId', '==', id], ['visto', '==', false]], (l) => { S.enviadas = l; pintar(); }, falla);
}
function seguirNoches(nombre, desde, hasta) {
  subs['n-' + nombre]?.();
  subs['n-' + nombre] = N.escucharDonde('noches', [['fecha', '>=', desde], ['fecha', '<=', hasta]], (l) => {
    for (const n of l) { const { id, ...x } = n; S.noches[n.fecha] = x; }
    S.listo = true; refrescar(); if (!esAdmin()) felicitar();
  }, falla);
}
function verMes(d) {
  S.mes = R.masMeses(S.mes, d);
  if (S.mes !== R.ahora().fecha.slice(0, 7)) seguirNoches('otro', R.masDias(S.mes + '-01', -1), S.mes + '-31');
  if (esAdmin()) seguirTab();
  pintar();
}
function verDespachos(fecha) {
  if (subs['d-' + fecha]) return;
  subs['d-' + fecha] = N.escucharDonde('despachos', [['fecha', '==', fecha], ['estado', '==', 'Enviado']], (l) => { S.enviados[fecha] = l.sort(porHora); refrescar(); }, falla);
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
// Festejo al cumplir: una vez por mes, dura 5,5 segundos y no tapa los botones.
const CUOTA_GUARDIAN = '$2.000';
const FESTEJO = {
  cumplio: (o) => [['🧑‍🚒', '¡Misión cumplida!', `Completaste tus ${o} guardias del mes. La cama ya te extraña.`], ['🚒', '¡Guardias al día!', `${o} de ${o}. El Q2 te manda saludos.`], ['💪', '¡Lo lograste!', `Tus ${o} guardias del mes están listas. Hasta los ronquidos fueron de servicio.`], ['🔥', '¡Estás que ardes!', `${o} guardias cumplidas. Tranquilo, no hay que apagarte.`]],
  guardian: () => { const d = S.cfg.umbralGuardian; return [['🏅', '¡Eres Guardián Permanente!', `Cumpliste los ${d} días requeridos. Ya puedes pedir la llave del cuartel.`], ['🦸', '¡Nivel leyenda!', `${d} días de guardia: eres Guardián Permanente. Tu almohada ya tiene número de registro.`]]; }
};
// Muestra el mensaje 5,5 segundos (5,9 el de Guardián, que trae el beneficio). No tapa los botones.
function festejar(k, o, i = Math.random()) {
  $('#festejo')?.remove();
  const l = FESTEJO[k](o), [emo, titulo, texto] = l[Math.floor(i < 1 ? i * l.length : i % l.length)], d = document.createElement('div'), guardian = k === 'guardian', lluvia = guardian ? ['🏅', '💰', '⭐', '🎉', '🏆', '🚒'] : ['🎉', '🚒', '⭐', '🔥', '🎊', '🧯'];
  d.id = 'festejo'; d.className = k; d.setAttribute('role', 'status');
  d.innerHTML = `${Array.from({ length: 18 }, (_, n) => `<i aria-hidden="true" style="left:${(n * 53) % 97}%;animation-delay:${(n % 6) * 0.28}s;font-size:${20 + (n % 4) * 6}px">${lluvia[n % lluvia.length]}</i>`).join('')}<div><span aria-hidden="true">${emo}</span><h2>${titulo}</h2><p>${texto}</p>${guardian ? `<p class="premio"><small>Beneficio: pago de cuota de guardián</small><b>${CUOTA_GUARDIAN}</b></p>` : ''}</div>`;
  document.body.append(d); setTimeout(() => d.remove(), guardian ? 5900 : 5500);
}
function felicitar() {
  if (!S.ficha || !S.listo || $hoja.open || $('#festejo')) return;
  const t = resumenMes(), k = t.guardian ? 'guardian' : t.cumplio ? 'cumplio' : ''; if (!k) return;
  const clave = `g2n-${k}-${S.cuenta.bomberoId}-${t.mes}`;
  try { if (localStorage.getItem(clave)) return; localStorage.setItem(clave, '1'); } catch { return; }
  festejar(k, t.o);
}

function inicioBombero() {
  const nombre = barra(R.nombreCorto(S.ficha.nombre), [S.ficha.cargo, S.ficha.tipo].filter(Boolean).join(' · ')) + '</header>';
  if (!S.bomberos || !S.listo) return `${nombre}<main><p class="suave">Cargando…</p></main>`;
  const a = R.ahora(), g = R.guardiaActual(a), t = resumenMes(), hoy = R.dotacion(nocheDe(g), S.bomberos);
  // De madrugada y hasta que cierra el plazo, la guardia en curso es la de ayer: por eso se revisan las dos noches.
  const turno = [R.masDias(a.fecha, -1), a.fecha].filter((f) => R.ventanaDespachos(f, S.cfg, a) && R.dotacion(nocheDe(f), S.bomberos).jefe?.id === S.cuenta.bomberoId);
  return `${nombre}<main class="guardia">
    ${progreso(t)}
    <div class="mando"><button class="cargo" data-a="dia" data-v="${g}">${hoy.jefe ? avatar(hoy.jefe, 'gr') : `<span class="icono">${ICONO.persona}</span>`}<span><small>Bombero a cargo hoy</small><b>${hoy.jefe ? esc(R.nombreCorto(hoy.jefe.nombre)) : 'Sin asignar'}</b></span><span class="abre">Ver guardia${ICONO.abajo}</span></button>${turno.map((f) => `<button class="sirena" data-a="despachos" data-v="${f}"><span aria-hidden="true">🚨</span>Despachos${f === g ? '' : ' del ' + fechaCorta(f).slice(0, 5)}${ICONO.flecha}</button>`).join('')}${botonReemplazos()}</div>
    ${calendario(g)}</main>`;
}
// ---- Reemplazos: un botón bajo el Bombero a cargo; adentro se pide y se responde ----
// Solo noches que aún no empiezan: a una guardia pasada ya no se le puede pedir reemplazo, y la que ya se pidió está en Tus solicitudes.
function reemplazos() {
  const hoy = R.ahora().fecha;
  return { rec: S.recibidas.filter((s) => s.fecha >= hoy), env: S.enviadas.filter((s) => s.fecha >= hoy),
    mias: Object.values(S.noches).filter((n) => n.fecha >= hoy && n.gente[S.cuenta.bomberoId] && !pendienteMia(n.fecha)).sort((a, b) => a.fecha.localeCompare(b.fecha)) };
}
function botonReemplazos() {
  const { rec, env } = reemplazos(), resp = env.filter((s) => s.estado !== 'Pendiente').length, esp = env.length - resp;
  const nota = rec.length ? `<em class="hay">${rec.length} por responder</em>` : resp ? `<em class="hay">${plural(resp, 'respuesta')}</em>` : esp ? `<em>${esp} en espera</em>` : '';
  return `<button class="cambio" data-a="reemplazos"><span class="ic">${ICONO.cambio}</span><b>Reemplazos</b>${nota}${ICONO.flecha}</button>`;
}
function hojaReemplazos(repintar = false) {
  const { rec, env, mias } = reemplazos(), alto = $hoja.scrollTop, res = { Aceptada: ['v', 'aceptó tu reemplazo'], Rechazada: ['r', 'no puede cubrirte'], Cancelada: ['', 'solicitud cancelada'], Pendiente: ['', 'aún no responde'] };
  const parte = (f, o) => new Date(f + 'T12:00:00Z').toLocaleDateString('es-CL', { ...o, timeZone: 'UTC' }).replace('.', '');
  abrirHoja(`${cab('Reemplazos')}<p class="error" role="alert"></p>
    ${rec.length ? `<div class="grupo"><h3>Te piden reemplazo</h3>${rec.map((s) => `<div class="pide"><p><b>${esc(s.origenNombre)}</b> te pide que cubras su guardia del <b>${R.fechaLarga(s.fecha)}</b>.</p><div class="fila"><button class="mini p" data-a="aceptar-r" data-v="${esc(s.id)}">Aceptar</button><button class="mini" data-a="rechazar-r" data-v="${esc(s.id)}">No puedo</button></div></div>`).join('')}</div>` : ''}
    <div class="grupo"><h3>Pedir reemplazo</h3>${mias.length ? `<p class="suave">Toca el día en que no podrás asistir</p><div class="fechas">${mias.map((n) => `<button data-a="reemplazo" data-v="${n.fecha}" aria-label="${R.fechaLarga(n.fecha)}, buscar reemplazo"><small>${parte(n.fecha, { weekday: 'short' })}</small><b>${Number(n.fecha.slice(8))}</b><small>${parte(n.fecha, { month: 'short' })}</small></button>`).join('')}</div>` : '<p class="suave">No tienes días disponibles para pedir reemplazo.</p>'}</div>
    ${env.length ? `<div class="grupo"><h3>Tus solicitudes</h3>${env.map((s) => `<div class="pide"><p><b>${esc(s.destinoNombre)}</b> ${s.estado === 'Cancelada' ? '' : res[s.estado][1]} <span class="et ${res[s.estado][0]}">${s.estado}</span><br><span class="suave">Guardia del ${R.fechaLarga(s.fecha)}</span></p>${s.estado === 'Pendiente' ? `<button class="mini" data-a="cancelar-r" data-v="${esc(s.id)}">Cancelar solicitud</button>` : `<button class="mini" data-a="visto-r" data-v="${esc(s.id)}">Entendido</button>`}</div>`).join('')}</div>` : ''}`, { reemplazos: true });
  if (repintar) $hoja.scrollTop = alto;
}
// Estado de unidades en una línea: igual en todas las pantallas del bombero.
const estadoUnidades = (n) => `<div class="unidades"><h3>Estado de unidades</h3><div class="carros">${S.cfg.unidades.map((u) => `<span class="carro ${R.enServicio(n, u) ? 'on' : ''}"><b>${esc(u)}</b><em>${sello(n, u)}</em></span>`).join('')}</div></div>`;
// Toda la noche, o hasta qué hora se queda, dentro del horario de esa guardia (R.horario).
const campoTipo = (yo, f) => `<div class="ops dos-op"><label class="op"><input type="radio" name="tipo" value="Completa" checked>${yo ? 'Me quedo' : 'Se queda'} toda la noche</label><label class="op"><input type="radio" name="tipo" value="Parcial">${yo ? 'Me retiro' : 'Se retira'} antes</label></div>
  <fieldset id="retiro" class="retiro" hidden><legend>¿A qué hora ${yo ? 'te retiras' : 'se retira'}?</legend><div class="horas">${Array.from({ length: R.horario(f).hasta - R.horario(f).desde + 1 }, (_, i) => i + R.horario(f).desde).map((h) => `<label><input type="radio" name="rh" value="${String(h).padStart(2, '0')}"><span>${h}</span></label>`).join('')}</div>
  <div class="horas min">${['00', '15', '30', '45'].map((m) => `<label><input type="radio" name="rm" value="${m}" ${m === '00' ? 'checked' : ''}><span>:${m}</span></label>`).join('')}</div><p class="sale" aria-live="polite">Elige la hora</p></fieldset>`;
const horaRetiro = (d) => (d.get('tipo') !== 'Parcial' ? '' : `${d.get('rh') || '--'}:${d.get('rm') || '00'}`);
function verRetiro(f) {
  const p = f.elements.tipo.value === 'Parcial', h = f.elements.rh.value, fin = h === [...f.elements.rh].at(-1).value; $('#retiro', f).hidden = !p;
  if (fin) f.elements.rm.value = '00';
  f.querySelectorAll('[name=rm]').forEach((x) => { x.disabled = fin && x.value !== '00'; });
  const e = $('.error', f); if (e) e.textContent = '';
  $('.sale', f).textContent = h ? `Retiro a las ${h}:${f.elements.rm.value}` : 'Elige la hora';
}
const svg = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONO = { cama: svg('<path d="M3 18V6M3 15h18v3M21 15v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="1.8"/>'), telefono: svg('<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>'),
  cambio: svg('<path d="M4 9h14l-4-4M20 15H6l4 4"/>'), persona: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'), flecha: svg('<path d="M9 5l7 7-7 7"/>'), abajo: svg('<path d="M6 9l6 6 6-6"/>'), carro: svg('<path d="M2 7h12v10H2zM14 10h4l4 4v3h-8M5 7V4M11 7V4M4 4h8"/><circle cx="7" cy="18" r="2"/><circle cx="17.5" cy="18" r="2"/>'), listo: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  calendario: svg('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>'), falta: svg('<circle cx="12" cy="12" r="8.5" stroke-dasharray="3.4 3.3"/><path d="M12 8.5v7M8.5 12h7"/>') };
// Avance del mes: un tramo por guardia de la obligación (hechas, reservadas y las que faltan).
function progreso(t) {
  const res = t.anotadas - t.hechas, mes = new Date(t.mes + '-15T12:00:00Z').toLocaleDateString('es-CL', { month: 'long', timeZone: 'UTC' });
  const tramos = t.o ? Array.from({ length: t.o }, (_, i) => `<i class="${i < t.hechas ? 'h' : i < t.anotadas ? 'r' : ''}"></i>`).join('') : '';
  const caja = (c, ic, n, x) => `<div class="${c}">${ic}<b>${n}</b><span>${x}</span></div>`;
  return `<section class="avance"><div class="meta"><h2>Tus guardias de ${mes}</h2>${t.o ? `<p>${t.cumplio ? '<span class="et v">Cumplida</span> ' : ''}<b>${t.hechas}</b> de ${t.o}</p>` : ''}</div>
    ${t.o ? `<div class="tramos" role="img" aria-label="${t.hechas} hechas, ${res} reservadas y ${t.faltan} por reservar, de ${t.o}">${tramos}</div>` : ''}
    <div class="cajas">${caja('h', ICONO.listo, t.hechas, t.hechas === 1 ? 'Hecha' : 'Hechas')}${caja('r', ICONO.calendario, res, res === 1 ? 'Reservada' : 'Reservadas')}${t.o ? caja('f', ICONO.falta, t.faltan, t.faltan === 1 ? 'Falta' : 'Faltan') : ''}</div></section>`;
}
function calendario(hoy, accion = 'dia') {
  const [y, m] = S.mes.split('-').map(Number), vacios = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, total = R.camas(S.cfg);
  const titulo = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('es-CL', { month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(' de ', ' ');
  let c = '<i></i>'.repeat(vacios);
  for (let d = 1; d <= R.diasDelMes(S.mes); d++) {
    const f = `${S.mes}-${String(d).padStart(2, '0')}`, n = nocheDe(f), o = R.ocupadas(n), mia = accion === 'dia' ? !!n.gente[S.cuenta.bomberoId] : accion === 'cuart' && n.cuartelero;
    const nueve = S.cfg.unidades.filter((u) => R.enServicio(n, u)), ocho = S.cfg.unidades.filter((u) => !R.enServicio(n, u));
    const pill = (l, c9) => (l.length ? `<em class="${c9 ? 's9' : 's8'}">${c9 ? '0-9' : '0-8'} ${l.map((u, i) => (i ? '<br>y ' : '') + esc(u)).join('')}</em>` : '');
    c += `<button class="d ${f < hoy ? 'pas' : ''} ${f === hoy ? 'hoy' : ''} ${mia ? 'mia' : ''}" data-a="${accion}" data-v="${f}" aria-label="${R.fechaLarga(f)}${accion === 'dia' ? '' : `, ${o} de ${total} camas ocupadas`}${mia ? (accion === 'dia' ? ', estás anotado' : ', con Cuartelero') : ''}, ${S.cfg.unidades.map((u) => `${u} ${sello(n, u)}`).join(', ')}">
      <b>${d}</b>${accion === 'cuart' ? `<em class="${n.cuartelero ? 's9' : 'no'}">${n.cuartelero ? '38-2' : 'Sin'}</em>` : pill(nueve, true) + pill(ocho, false)}${accion === 'dia' ? '' : `<span class="${o >= total ? 'lleno' : ''}">${o}/${total}</span>`}</button>`;
  }
  return `<section class="cal ${accion === 'dia' ? 'corto' : ''}"><div class="nav-mes"><button data-a="mes" data-v="-1" aria-label="Mes anterior">${svg('<path d="M15 5l-7 7 7 7"/>')}</button><h2 class="mes">${titulo}</h2><button data-a="mes" data-v="1" aria-label="Mes siguiente">${ICONO.flecha}</button></div>
    <div class="sem" aria-hidden="true">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((x) => `<span>${x}</span>`).join('')}</div><div class="dias">${c}</div>
    ${accion === 'cuart' ? '' : `<p class="ley">${accion === 'dia' ? '<span><span class="punto"></span>Anotado</span>' : ''}<span><em class="s9">0-9</em>En servicio</span><span><em class="s8">0-8</em>Sin conductor</span>${accion === 'dia' ? '' : `<span>5/${total} Camas ocupadas</span>`}</p>`}</section>`;
}

const pendienteMia = (f) => S.enviadas.find((s) => s.fecha === f && s.estado === 'Pendiente');
function hojaDia(f, repintar = false) {
  const n = nocheDe(f), yo = yoB(), hoy = R.ahora(), { jefe, lista } = R.dotacion(n, S.bomberos), c = S.cfg; verDespachos(f);
  const mal = R.noPuedeReservar(n, yo, c, hoy.fecha), mio = n.gente[yo.id], nom = (id) => esc(R.nombreCorto(S.bomberos.find((b) => b.id === id)?.nombre || 'otro bombero'));
  const ficha = (cl, ic, t, x = '') => `<p class="estado ${cl}">${ic}<span><b>${t}</b>${x ? ` ${x}` : ''}</span></p>`;
  const g = R.guardiaActual(hoy), curso = g < hoy.fecha ? g : '', real = R.diaReal(f); // la guardia en curso, solo de madrugada
  let arriba;
  if (mio) arriba = ficha('h', ICONO.listo, f === curso ? 'Estás de guardia' : f < hoy.fecha ? 'Estuviste de guardia' : 'Ya estás anotado', [mio.tipo === 'Parcial' ? `Te retiras a las ${mio.hora}` : '', mio.por ? `Esta noche le cuenta a ${nom(mio.por)}` : ''].filter(Boolean).join('. '));
  else if (f < hoy.fecha) arriba = ficha('f', ICONO.calendario, f === curso ? 'Esta guardia ya comenzó' : 'Esta noche ya pasó');
  else arriba = mal ? ficha('f', ICONO.calendario, mal) : `<button class="p" data-a="reservar" data-v="${f}">Reservar cama</button>`;
  if (real.slice(0, 7) !== f.slice(0, 7) && (mio || !mal)) arriba += `<p class="suave">Esta guardia cuenta para ${new Date(real + 'T12:00:00Z').toLocaleDateString('es-CL', { month: 'long', timeZone: 'UTC' })}.</p>`;
  const puedo = mio && yo.conductor && f >= g && !n.cuartelero ? yo.unidades.filter((u) => c.unidades.includes(u) && !n.unidades[u]) : [];
  // Al lado del nombre, A Cargo o la calidad; debajo, las especialidades y lo particular de esa noche.
  const fila = (b) => {
    const mas = `${b.cargo ? `<span class="suave">${esc(b.cargo)}</span>` : ''}${R.tieneUnidad(n, b.id) ? '<span class="et v">Conductor</span>' : ''}${b.r.ext ? `<span class="et">Externo · ${esc(b.compania)}, ${esc(b.cuerpo)}</span>` : ''}${b.r.tipo === 'Parcial' ? `<span class="et">Se retira a las ${b.r.hora}</span>` : ''}${b.r.de ? `<span class="et">Reemplaza a ${nom(b.r.de)}</span>` : ''}`, letras = ins(b.especialidades);
    return `<li class="persona dot">${avatar(b)}<div><div class="fila nom"><b>${esc(R.nombreCorto(b.nombre))}</b>${b === jefe ? '<span class="et a">A Cargo</span>' : b.calidad ? `<span class="et">${esc(b.calidad)}</span>` : ''}</div>${letras || mas ? `<div class="fila chicos">${letras ? `<span class="ins">${letras}</span>` : ''}${mas}</div>` : ''}</div></li>`;
  };
  const des = S.enviados[f] || [], alto = $hoja.scrollTop;
  const dia = R.fechaLarga(f).replace(', ', ' ');
  abrirHoja(`<div class="fila entre dia-cab"><div><h2 class="mes">${dia}</h2></div><button class="mini" data-a="cerrar">Cerrar</button></div>
    ${arriba}
    ${puedo.length ? `<div class="fila poner"><span>Poner en servicio:</span>${puedo.map((u) => `<button class="mini" data-a="unidad" data-v="${f}|${esc(u)}" aria-label="Poner ${esc(u)} en servicio">${esc(u)}</button>`).join('')}</div>` : ''}
    <div class="grupo"><h3>Dotación</h3>${lista.length ? `<ul class="lista">${lista.map(fila).join('')}</ul>` : '<p class="suave">Nadie se ha anotado.</p>'}</div>
    ${des.length ? `<h3>Llamados (${des.length})</h3><ul class="dota">${des.map((d) => `<li><div><b class="mono">${d.hora}</b> ${esc(d.clave)} · ${esc(d.unidad)}<br><span class="suave">${esc(d.direccion)}</span></div></li>`).join('')}</ul>` : ''}`, { fecha: f });
  if (repintar) $hoja.scrollTop = alto;
}
function hojaReservar(f) {
  abrirHoja(`<div class="fila entre dia-cab"><h2 class="mes">${R.fechaLarga(f).replace(', ', ' ')}</h2><button class="mini" data-a="cerrar">Cerrar</button></div>${estadoUnidades(nocheDe(f))}<form data-f="reservar" data-v="${f}">${campoTipo(true, f)}
    <p class="suave">Después de reservar no podrás borrarte. Si no puedes asistir, tendrás que conseguir reemplazo.</p><p class="error" role="alert"></p><button class="p">Reservar cama</button></form>`);
}
function hojaBuscar(f) {
  const l = R.candidatos(nocheDe(f), S.cuenta.bomberoId, S.bomberos, S.cfg, R.ahora());
  abrirHoja(`${cab('Buscar reemplazo')}<ul class="pasos"><li><span>${ICONO.calendario}</span>Guardia del ${R.fechaLarga(f).replace(', ', ' ')}</li><li><span>${ICONO.cama}</span>Tu reserva sigue activa hasta que alguien acepte</li></ul><input id="filtro-r" type="search" placeholder="Buscar por nombre" aria-label="Buscar">
    <p class="error" role="alert"></p>${l.length ? `<ul class="lista" id="cand">${l.map((b) => `<li data-n="${esc(R.normal(b.nombre))}"><button class="item" data-a="pedir" data-v="${f}|${b.id}">${avatar(b)}<span><b>${esc(R.nombreCorto(b.nombre))}</b><small>N° <span class="mono">${b.registro}</span>${[b.cargo, nocheDe(f).gente[b.id] ? 'Ya anotado esa noche' : ''].filter(Boolean).map((x) => ' · ' + esc(x)).join('')}</small></span><span class="ins">${ins(b.especialidades)}</span></button></li>`).join('')}</ul>` : '<p>No hay nadie que quepa esa noche. Avisa al Administrador.</p>'}`);
}
function hojaDespachos(f) {
  verBorradores(f); verDespachos(f);
  // Un llamado sin enviar solo existe si se cortó la conexión justo al guardarlo.
  const fila = (d, env) => `<li><div><b class="mono">${d.hora}</b> ${esc(d.clave)} · ${esc(d.unidad)}${env ? '' : ' <span class="et r">Sin enviar</span>'}<br><span class="suave">${esc(d.direccion)}<br>OBAC ${esc(R.nombreCorto(d.obacNombre))} · dotación ${d.cantidad}</span>${env ? '' : `<div class="fila chicos"><button class="mini p" data-a="d-enviar" data-v="${f}|${d.id}">Enviar</button><button class="mini peligro" data-a="d-borrar" data-v="${f}|${d.id}">Eliminar</button></div>`}</div></li>`;
  const b = S.borradores[f] || [], e = S.enviados[f] || [];
  abrirHoja(`<div id="despachos" hidden></div>${cab('<span aria-hidden="true">🚨</span> Despachos')}<p class="suave">Guardia del ${R.fechaLarga(f).replace(', ', ' ')}</p><button class="p" data-a="d-nuevo" data-v="${f}">Agregar llamado</button>
    ${b.length + e.length ? `<ul class="dota">${[...b.map((d) => fila(d, false)), ...e.map((d) => fila(d, true))].join('')}</ul>` : '<p class="suave">Aún no hay llamados registrados.</p>'}`);
}
function hojaDespacho(f) {
  const c = S.cfg, l = R.dotacion(nocheDe(f), S.bomberos).lista, v = { hora: R.ahora().hora, unidad: c.unidades[0], clave: '', direccion: '', obacId: S.cuenta.bomberoId, cantidad: '' };
  const op = (x, t, s) => `<option value="${esc(x)}" ${x === s ? 'selected' : ''}>${esc(t)}</option>`;
  abrirHoja(`${cab('Agregar llamado')}<form data-f="despacho" data-v="${f}|${D.idNuevo()}"><div class="dos"><label>Hora<input name="hora" type="time" value="${v.hora}" required></label><label>Unidad<select name="unidad">${c.unidades.map((u) => op(u, u, v.unidad)).join('')}</select></label>
    <label>Clave<select name="clave" required><option value="">Elegir</option>${c.clavesDespacho.map((k) => op(k, k, v.clave)).join('')}</select></label><label>Cantidad de dotación (sin OBAC)<input name="cantidad" type="number" inputmode="numeric" min="1" max="50" value="${v.cantidad}" required></label></div>
    <label>Dirección<input name="direccion" maxlength="200" value="${esc(v.direccion)}" required></label><label>OBAC<select name="obacId">${l.map((b) => op(b.id, b.nombre, v.obacId)).join('')}</select></label>
    <p class="suave">Se envía al guardar. Si algo quedó mal, lo corrige el Administrador.</p><p class="error" role="alert"></p><button class="p">Enviar llamado</button></form>`);
}
const solDe = (l, id) => { const s = l.find((x) => x.id === id); if (!s) throw new D.Aviso('Esa solicitud ya cambió. Vuelve a revisar.'); return s; };
const desp = (v) => { const [f, id] = v.split('|'); return [f, S.borradores[f]?.find((d) => d.id === id)]; };
const FORM_G = {
  async reservar(d, f) { await D.reservar(yoB(), f, d.get('tipo'), horaRetiro(d), S.cfg); hojaDia(f); avisar('Cama reservada.'); },
  async despacho(d, v) {
    const [f, previo] = desp(v), id = v.split('|')[1], b = S.bomberos.find((x) => x.id === d.get('obacId'));
    const n = { fecha: f, hora: d.get('hora'), unidad: d.get('unidad'), clave: d.get('clave'), direccion: d.get('direccion').trim(), obacId: d.get('obacId'), obacNombre: b?.nombre || '', cantidad: Number(d.get('cantidad')) };
    const mal = R.validarDespacho(n, S.cfg) || (R.ventanaDespachos(f, S.cfg, R.ahora()) ? '' : 'El plazo para registrar despachos de esa guardia terminó.'); if (mal) throw new D.Aviso(mal);
    await D.registrarDespacho(id, n, yoB(), previo); hojaDespachos(f); avisar('Llamado enviado');
  }
};
const ACC_G = {
  mes: (v) => verMes(Number(v)), dia: (f) => hojaDia(f), reservar: (f) => hojaReservar(f), 'buscar-r': (f) => hojaBuscar(f),
  unidad(v) { const [f, u] = v.split('|'); hojaConfirmar(`Poner ${esc(u)} en servicio`, `Quedarás como conductor de ${esc(u)} la noche del ${R.fechaLarga(f)}. No podrás deshacerlo y no quedarás como Bombero a Cargo.`, 'unidad-si', esc(v), 'Confirmar'); },
  async 'unidad-si'(v) { const [f, u] = v.split('|'); await D.confirmarUnidad(yoB(), f, u); hojaDia(f); avisar(`${u} en servicio.`); },
  pedir(v) { const [f, id] = v.split('|'); const b = buscarB(id); abrirHoja(`${cab('Pedir reemplazo')}<div class="quien">${avatar(b, 'gr')}<b>${esc(b.nombre)}</b></div><ul class="pasos"><li><span>${ICONO.persona}</span>Le pedirás que cubra tu guardia del ${R.fechaLarga(f).replace(', ', ' ')}</li><li><span>${ICONO.telefono}</span>La solicitud le aparecerá al entrar a la aplicación</li></ul><p class="error" role="alert"></p><div class="fila"><button class="p" data-a="pedir-si" data-v="${esc(v)}">Enviar solicitud</button><button data-a="buscar-r" data-v="${f}">Volver</button></div>`); },
  async 'pedir-si'(v) { const [f, id] = v.split('|'); if (pendienteMia(f)) throw new D.Aviso('Ya tienes una solicitud pendiente para esa noche.'); await D.pedirReemplazo(yoB(), buscarB(id), f); hojaReemplazos(); avisar('Solicitud enviada.'); },
  reemplazos: () => hojaReemplazos(),
  reemplazo(f) {
    const s = pendienteMia(f); if (!s) return hojaBuscar(f);
    abrirHoja(`${cab('Solicitud enviada')}<div class="quien">${avatar(buscarB(s.destinoId) || { nombre: s.destinoNombre }, 'gr')}<b>${esc(s.destinoNombre)}</b></div><p>Aún no responde por la guardia del ${R.fechaLarga(f).replace(', ', ' ')}.</p><p class="error" role="alert"></p><div class="fila"><button data-a="cancelar-r" data-v="${esc(s.id)}">Cancelar solicitud</button></div>`);
  },
  async 'cancelar-r'(v) { await D.cancelarSolicitud(solDe(S.enviadas, v)); hojaReemplazos(); avisar('Solicitud cancelada.'); },
  async 'rechazar-r'(v) { await D.rechazarSolicitud(solDe(S.recibidas, v)); avisar('Respuesta enviada.'); },
  async 'visto-r'(v) { await D.marcarVista(solDe(S.enviadas, v)); },
  async 'aceptar-r'(v) { const s = solDe(S.recibidas, v), si = await D.aceptarSolicitud(s, yoB(), S.cfg); avisar(si ? 'Aceptaste el reemplazo. Quedaste anotado.' : `${s.origenNombre} ya no está anotado esa noche.`); },
  despachos: (f) => hojaDespachos(f), 'd-nuevo': (f) => hojaDespacho(f),
  async 'd-enviar'(v) { const [f, d] = desp(v); await D.enviarDespacho(d); hojaDespachos(f); avisar('Llamado enviado.'); },
  'd-borrar': (v) => hojaConfirmar('Eliminar llamado', 'Este llamado no se alcanzó a enviar y se borrará.', 'd-borrar-si', v, 'Eliminar'),
  async 'd-borrar-si'(v) { const [f, d] = desp(v); await D.eliminarDespacho(d); hojaDespachos(f); avisar('Llamado eliminado'); }
};

// ==================== Panel Administrador ====================
function descargar(datos, nombre, tipo = '') {
  if (N.DEMO && window.self !== window.top) throw new D.Aviso('La descarga funciona en la app en línea, no en esta demostración.');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([datos], { type: tipo })); a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const aFecha = (t) => (t?.toDate ? t.toDate() : t ? new Date(t) : null);
const cuando = (t) => { const d = aFecha(t); if (!d) return ''; const a = R.ahora(d); return `${fechaCorta(a.fecha).slice(0, 5)} ${a.hora}`; };
const nombreDe = (id, n) => S.bomberos.find((b) => b.id === id)?.nombre || n?.gente[id]?.ext?.nombre || n?.salio[id]?.nombre || 'Bombero eliminado';

// Escucha solo lo que necesita la pestaña abierta.
function seguirTab() {
  for (const k of ['t-desp', 't-bita', 't-acce']) { subs[k]?.(); delete subs[k]; }
  if (S.tab === 'despachos') { S.despMes = null; subs['t-desp'] = N.escucharDonde('despachos', [['fecha', '>=', R.masDias(S.mes + '-01', -1)], ['fecha', '<=', S.mes + '-31']], (l) => { S.despMes = l.filter((d) => R.fechaDespacho(d, S.cfg).startsWith(S.mes)); refrescar(); }, falla); }
  if (S.tab === 'bitacora') {
    // Se pide con un día de margen por la zona horaria y se filtra por el mes de Chile.
    S.bita = S.acce = null; const de = new Date(R.masDias(S.mes + '-01', -1) + 'T12:00:00Z'), a = new Date(R.masDias(R.masMeses(S.mes, 1) + '-01', 1) + 'T12:00:00Z');
    const mes = (l) => l.filter((x) => x.en && R.ahora(aFecha(x.en)).fecha.startsWith(S.mes)).sort((x, y) => aFecha(y.en) - aFecha(x.en));
    subs['t-bita'] = N.escucharDonde('bitacora', [['en', '>=', de], ['en', '<=', a]], (l) => { S.bita = mes(l); listaBitacora(); }, falla);
    subs['t-acce'] = N.escucharDonde('accesos', [['en', '>=', de], ['en', '<=', a]], (l) => { S.acce = mes(l); listaBitacora(); }, falla);
  }
}
const navMes = () => `<div class="nav-mes"><button data-a="mes" data-v="-1" aria-label="Mes anterior">${svg('<path d="M15 5l-7 7 7 7"/>')}</button><h2 class="mes">${new Date(S.mes + '-15T12:00:00Z').toLocaleDateString('es-CL', { month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(' de ', ' ')}</h2><button data-a="mes" data-v="1" aria-label="Mes siguiente">${ICONO.flecha}</button></div>`;

// ---- Resumen ----
function irDia(f) {
  S.dia = f; const actual = R.ahora().fecha.slice(0, 7);
  if (f < R.masDias(actual + '-01', -1) || !(f <= actual + '-31')) seguirNoches('dia', f, f);
  pintar();
}
const vencidos = () => S.vencer.filter((d) => d.creadoEn && Date.now() - aFecha(d.creadoEn) > S.cfg.plazoBorradorH * 36e5).sort((a, b) => a.fecha.localeCompare(b.fecha));
function filasDotacion(f, n) {
  const { jefe, lista } = R.dotacion(n, S.bomberos);
  const et = (t, c = '') => `<span class="et ${c}">${t}</span>`, nom = (id) => esc(abreviar(R.nombreCorto(nombreDe(id, n))));
  // Izquierda: nombre, cargo, retiro, reemplazo. Derecha: Conductor, A Cargo o calidad, especialidades. Lo que falta no deja hueco.
  const fila = (b) => {
    const letras = ins(b.especialidades);
    const izq = [`<b>${esc(R.nombreCorto(b.nombre))}</b>`, b.cargo ? `<span class="suave">${esc(b.cargo)}</span>` : '', b.r.ext ? et(`${esc(b.compania)}, ${esc(b.cuerpo)}`, 'larga') : '', b.r.tipo === 'Parcial' ? et(`Se retira a las ${b.r.hora}`) : '', b.r.de ? et(`Reemplaza a ${nom(b.r.de)}`, 'larga') : '', b.r.por ? et(`Le cuenta a ${nom(b.r.por)}`, 'larga') : ''].filter(Boolean);
    const der = [R.tieneUnidad(n, b.id) ? et('Conductor', 'v') : '', b === jefe ? et('A Cargo', 'a') : b.calidad && b.calidad !== 'Operativo' ? et(esc(b.calidad)) : '', letras ? `<span class="ins">${letras}</span>` : ''].filter(Boolean);
    const lineas = Array.from({ length: Math.max(izq.length, der.length) }, (_, i) => `<span class="lin"><span class="iz">${izq[i] || ''}</span>${der[i] || ''}</span>`).join('');
    return `<li><button class="persona res" data-a="puesto" data-v="${f}|${b.id}">${avatar(b)}<span class="lineas">${lineas}</span></button></li>`;
  };
  return lista.length ? `<ul class="lista">${lista.map(fila).join('')}</ul>` : '<p class="suave">Nadie se ha anotado.</p>';
}
function panelResumen() {
  const f = S.dia, n = nocheDe(f), a = R.ahora(), hoy = R.guardiaActual(a), c = S.cfg, { lista } = R.dotacion(n, S.bomberos), v = vencidos();
  const uni = c.unidades.map((u) => { const id = n.unidades[u]; return `<div class="uni ${R.enServicio(n, u) ? 'on' : ''}"><b>${esc(u)}</b><span class="clave">${sello(n, u)}</span>${n.cuartelero ? '<p>En servicio por 38-2</p>' : id ? `<p class="cond"><span>${esc(R.nombreCorto(nombreDe(id, n)))}</span></p>` : '<p>Sin conductor</p>'}</div>`; }).join('');
  const esp = {}; lista.filter((b) => !R.tieneUnidad(n, b.id)).forEach((b) => R.insignias(b.especialidades).forEach((i) => { (esp[i.sigla] ??= { ...i, k: 0 }).k++; }));
  const orden = ['T', ...Object.keys(R.ESPECIALIDADES)], le = Object.values(esp).sort((a, b) => orden.indexOf(a.sigla) - orden.indexOf(b.sigla));
  return `<div class="alto"><div class="fila entre dia-cab"><h1 class="mes">${f !== hoy ? '' : f < a.fecha ? 'En curso, ' : 'Hoy, '}${R.fechaLarga(f).replace(', ', ' ')}</h1><label class="elige" title="Elegir otra fecha">${ICONO.calendario}<input id="dia-r" type="date" value="${f}" aria-label="Elegir fecha"></label></div>
    ${v.length ? `<button class="alerta" data-a="tab" data-v="despachos">${plural(v.length, 'llamado')} sin enviar. Revisar</button>` : ''}
    <div class="unis">${uni}</div></div>
    <section class="bloque junto"><h2>Dotación de guardia</h2>${filasDotacion(f, n)}${le.length ? `<h3>Especialidades</h3><ul class="esp">${le.map((i) => `<li><span class="in" style="background:${i.color}">${i.sigla}</span><span>${i.nombre}</span><b>${i.k}</b></li>`).join('')}</ul>` : ''}</section>`;
}
const panelMensajes = () => `<h1>Mensajes animados</h1><section class="bloque"><p class="suave">Vista previa de lo que ve el bombero. Toca de nuevo para ver otra versión.</p><div class="ops"><button class="op" data-a="ver-fiesta" data-v="cumplio">Obligación cumplida</button><button class="op" data-a="ver-fiesta" data-v="guardian">Guardián Permanente</button></div></section>`;
const panelReservas = () => `<p class="suave">Toca una noche para anotar o quitar bomberos, agregar externos y manejar las unidades. Puedes cambiar cualquier fecha.</p>${calendario(R.guardiaActual(R.ahora()), 'noche')}`;
const panelCuartelero = () => `<p class="suave">Toca una noche para marcar o quitar al Cuartelero (38-2). Con Cuartelero, todas las unidades quedan 0-9.</p>${calendario(R.guardiaActual(R.ahora()), 'cuart')}`;

// ---- Ficha de la noche ----
// La noche como un tablero de camas: cama libre = anotar; persona = cambiar o quitar.
function hojaNoche(f, repintar = false) {
  const n = nocheDe(f), c = S.cfg, { jefe, lista } = R.dotacion(n, S.bomberos), alto = $hoja.scrollTop, sal = Object.entries(n.salio), abierto = !!$('.cambios[open]', $hoja);
  const pieza = (titulo, sexo, ids, tope) => { const l = lista.filter((b) => ids.includes(b.id)), libres = Math.max(0, tope - l.length);
    return `<section class="pieza"><h3>${titulo}</h3><div class="camas">${l.map((b) => `<button class="cama ${b === jefe ? 'jefe' : ''}" data-a="puesto" data-v="${f}|${b.id}">${avatar(b, 'gr')}<b>${esc(R.nombreCorto(b.nombre))}</b>${b === jefe ? '<span class="et a">A Cargo</span>' : R.tieneUnidad(n, b.id) ? '<span class="et v">Conductor</span>' : b.r.ext ? '<span class="et">Externo</span>' : b.calidad !== 'Operativo' ? `<span class="et">${esc(b.calidad)}</span>` : ''}${b.r.tipo === 'Parcial' ? `<small>hasta las ${b.r.hora}</small>` : ''}</button>`).join('')}${`<button class="cama libre" data-a="anotar" data-v="${f}|${sexo}" aria-label="Anotar en ${titulo.toLowerCase()}"><span>+</span>Libre</button>`.repeat(libres)}</div>${libres ? '' : `<button class="enlace" data-a="anotar" data-v="${f}|${sexo}">Sin camas libres. Anotar igual</button>`}</section>`; };
  abrirHoja(`<div class="fila entre dia-cab"><h2 class="mes">${R.fechaLarga(f).replace(', ', ' ')}</h2><button class="mini" data-a="cerrar">Cerrar</button></div><p class="suave">Toca una cama libre para anotar a alguien, o a una persona para cambiarla.</p>
    ${pieza('Dormitorio de hombres', 'M', n.hombres, c.camasHombres)}${pieza('Dormitorio de mujeres', 'F', n.mujeres, c.camasMujeres)}
    ${sal.length ? `<details class="cambios" ${abierto ? 'open' : ''}><summary>Reemplazados y quitados</summary><ul class="dota">${sal.map(([id, x]) => `<li class="con">${avatar(S.bomberos.find((b) => b.id === id) || { nombre: nombreDe(id, n) })}<div><b>${esc(R.nombreCorto(nombreDe(id, n)))}</b> <span class="et">${x.estado === 'Cancelada' ? 'Quitado' : 'Reemplazado'}</span><br><span class="suave">${x.estado === 'Reemplazada' ? 'Lo cubre ' + esc(R.nombreCorto(nombreDe(x.por, n))) : esc(x.motivo || '')}</span></div></li>`).join('')}</ul></details>` : ''}`, { fecha: f, admin: true });
  if (repintar) $hoja.scrollTop = alto;
}
const enNoche = (v) => { const [f, id] = v.split('|'); return { f, id, n: nocheDe(f), b: R.dotacion(nocheDe(f), S.bomberos).lista.find((x) => x.id === id) }; };
function hojaPuesto(v) {
  const { f, id, n, b } = enNoche(v); if (!b) return hojaNoche(f);
  const puede = b.conductor ? S.cfg.unidades.filter((u) => b.unidades.includes(u) || n.unidades[u] === id) : [];
  const marcas = !puede.length ? '' : n.cuartelero ? '<p class="suave">Hay Cuartelero: las unidades ya están en servicio por 38-2.</p>' : `<div class="grupo"><h3>Conductor de</h3><div class="ops">${puede.map((u) => { const de = n.unidades[u], mia = de === id;
    return `<button class="op marca" role="switch" aria-checked="${mia}" data-a="unidad-t" data-v="${f}|${id}|${esc(u)}" ${de && !mia ? 'disabled' : ''}><i>${mia ? ICONO.listo : ''}</i>${esc(u)}${de && !mia ? ` <small>la lleva ${esc(R.nombreCorto(nombreDe(de, n)))}</small>` : ''}</button>`; }).join('')}</div></div>`;
  abrirHoja(`<div class="fila entre"><div class="quien">${avatar(b, 'gr')}<b>${esc(b.nombre)}</b></div><button class="mini" data-a="cerrar">Cerrar</button></div><p class="suave">${R.fechaLarga(f).replace(', ', ' ')}</p>${marcas}
    <form data-f="quitar" data-v="${esc(v)}"><label>Motivo para quitarlo de esta noche<input name="motivo" maxlength="200" minlength="3" required></label><p class="error" role="alert"></p><div class="fila"><button class="peligro">Quitar de la noche</button><button type="button" data-a="noche" data-v="${f}">Volver</button></div></form>`);
}
function hojaAnotar(v) {
  const [f, sexo] = v.split('|'), n = nocheDe(f), l = S.bomberos.filter((b) => b.habilitado && b.sexo === sexo && !n.gente[b.id]).sort((a, b) => a.registro - b.registro);
  abrirHoja(`${cab(sexo === 'M' ? 'Anotar bombero' : 'Anotar bombera')}<input id="filtro-r" type="search" placeholder="Buscar por nombre" aria-label="Buscar">${l.length ? '' : '<p class="suave">Ya están todos anotados esa noche.</p>'}<ul class="lista" id="cand" ${l.length ? '' : 'hidden'}>${l.map((b) => `<li data-n="${esc(R.normal(b.nombre))}"><button class="item" data-a="anotar-a" data-v="${f}|${b.id}">${avatar(b)}<span><b>${esc(R.nombreCorto(b.nombre))}</b><small>${['N° ' + b.registro, b.cargo, b.calidad === 'Operativo' ? '' : b.calidad].filter(Boolean).map(esc).join(' · ')}</small></span><span class="ins">${ins(b.especialidades)}</span></button></li>`).join('')}</ul>
    <div class="fila"><button data-a="noche" data-v="${f}">Volver</button><button class="enlace" data-a="externo" data-v="${esc(v)}">Viene de otra compañía o cuerpo</button></div>`);
}
function hojaAnotarA(v) {
  const [f, id] = v.split('|'), b = buscarB(id), n = nocheDe(f), r = R.sinReemplazo(n, id), x = r.sale || r.queda, q = x && esc(R.nombreCorto(nombreDe(x, n))), cupo = R.sinCupo(r.n, b, S.cfg);
  const av = [x ? `Esa noche lo reemplaza <b>${q}</b>${q.endsWith('.') ? '' : '.'} Si lo anotas, el reemplazo se anula y ${r.sale ? `${q} sale de la dotación` : `${q} sigue en la dotación por su propia guardia`}.` : '', cupo ? `${cupo} Puedes anotarlo igual.` : ''].filter(Boolean);
  abrirHoja(`<div class="fila entre"><div class="quien">${avatar(b, 'gr')}<b>${esc(b.nombre)}</b></div><button class="mini" data-a="cerrar">Cerrar</button></div><p class="suave">${R.fechaLarga(f).replace(', ', ' ')}</p>${av.map((t) => `<p class="ojo">${t}</p>`).join('')}<form data-f="anotar" data-v="${esc(v)}">${campoTipo(false, f)}<p class="error" role="alert"></p><div class="fila"><button class="p">Anotar</button><button type="button" data-a="anotar" data-v="${f}|${b.sexo}">Volver</button></div></form>`);
}
function hojaExterno(v) {
  const [f, sexo] = v.split('|');
  const chk = (n, x, t) => `<label class="op"><input type="checkbox" name="${n}" value="${esc(x)}">${esc(t)}</label>`;
  abrirHoja(`${cab('Bombero de otra compañía')}<p class="suave">Es alguien que no está en tu nómina y duerme aquí solo la noche del ${R.fechaLarga(f).replace(', ', ' ')}. Ocupa una cama y puede conducir, pero no queda a cargo ni cuenta en la asistencia.</p><form data-f="externo" data-v="${f}"><label>Nombre<input name="nombre" maxlength="100" required></label>
    <div class="dos"><label>Compañía<input name="compania" maxlength="60" required></label><label>Cuerpo<input name="cuerpo" maxlength="60" required></label><label>Sexo<select name="sexo" required><option value="M" ${sexo === 'M' ? 'selected' : ''}>Hombre</option><option value="F" ${sexo === 'F' ? 'selected' : ''}>Mujer</option></select></label><label>Calidad<select name="calidad">${R.CALIDADES.map((x) => `<option>${x}</option>`).join('')}</select></label></div>
    <div class="campo" role="group" aria-label="Unidades que conduce">Conductor de<div class="ops">${S.cfg.unidades.map((u) => chk('unidades', u, u)).join('')}</div></div><div class="campo" role="group" aria-label="Especialidades">Especialidades<div class="ops">${Object.entries(R.ESPECIALIDADES).map(([k, e]) => chk('especialidades', k, e.nombre)).join('')}</div></div>${campoTipo(false, f)}
    <p class="error" role="alert"></p><button class="p">Agregar</button></form>`);
}

// ---- Despachos ----
const filaDesp = (d, venc) => `<li class="con">${avatar(S.bomberos.find((b) => b.id === d.obacId) || { nombre: d.obacNombre })}<div><b>${fechaCorta(R.fechaDespacho(d, S.cfg)).slice(0, 5)}</b> <span class="mono">${d.hora}</span> ${esc(d.clave)} · ${esc(d.unidad)} ${d.estado === 'Enviado' ? '' : '<span class="et r">Sin enviar</span>'}<br><span class="suave">${esc(d.direccion)}<br>OBAC ${esc(R.nombreCorto(d.obacNombre))} · dotación ${d.cantidad}</span><div class="fila chicos">${d.estado === 'Borrador' ? `<button class="mini p" data-a="da-enviar" data-v="${d.id}">Marcar enviado</button>` : ''}<button class="mini" data-a="da-editar" data-v="${d.id}">Editar</button>${maestro() ? `<button class="mini peligro" data-a="da-borrar" data-v="${d.id}">Eliminar</button>` : ''}</div></div></li>`;
function panelDespachos() {
  const v = vencidos(), ids = new Set(v.map((d) => d.id)), l = S.despMes && S.despMes.filter((d) => !ids.has(d.id)).sort((a, b) => b.fecha.localeCompare(a.fecha) || porHora(b, a));
  return `<div class="fila entre"><h1>Despachos</h1><button class="mini p" data-a="da-nuevo">Agregar</button></div>${v.length ? `<section class="bloque"><h2>Sin enviar (${v.length})</h2><p class="suave">Quedaron a medias, por ejemplo por falta de señal.</p><ul class="dota">${v.map((d) => filaDesp(d, true)).join('')}</ul></section>` : ''}
    ${navMes()}<section class="bloque">${!l ? '<p class="suave">Cargando…</p>' : l.length ? `<p class="suave">${plural(l.length, 'llamado')}</p><ul class="dota">${l.map((d) => filaDesp(d, false)).join('')}</ul>` : '<p class="suave">No hay llamados registrados este mes.</p>'}</section>`;
}
const despA = (id) => { const d = [...(S.despMes || []), ...S.vencer].find((x) => x.id === id); if (!d) throw new D.Aviso('Ese llamado ya no existe.'); return d; };
function hojaDespA(d) {
  const c = S.cfg, op = (x, t, s) => `<option value="${esc(x)}" ${x === s ? 'selected' : ''}>${esc(t)}</option>`, v = d || { fecha: R.guardiaActual(R.ahora()), hora: '', unidad: c.unidades[0], clave: '', direccion: '', obacId: '', obacNombre: '', cantidad: '', estado: 'Enviado' };
  const l = S.bomberos.filter((b) => b.calidad === 'Operativo').sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((b) => [b.id, b.nombre]); if (v.obacId && !l.some(([i]) => i === v.obacId)) l.unshift([v.obacId, v.obacNombre]);
  abrirHoja(`${cab(d ? 'Editar llamado' : 'Agregar llamado')}<form data-f="desp-a" data-v="${d?.id || ''}"><div class="dos"><label>Noche de guardia<input name="fecha" type="date" value="${v.fecha}" required></label><label>Hora<input name="hora" type="time" value="${v.hora}" required></label>
    <label>Unidad<select name="unidad">${[...new Set([...c.unidades, v.unidad])].map((u) => op(u, u, v.unidad)).join('')}</select></label><label>Clave<select name="clave" required><option value="">Elegir</option>${[...new Set([...c.clavesDespacho, v.clave].filter(Boolean))].map((k) => op(k, k, v.clave)).join('')}</select></label></div>
    <label>Dirección<input name="direccion" maxlength="200" value="${esc(v.direccion)}" required></label><div class="dos"><label>OBAC<select name="obacId" required><option value="">Elegir</option>${l.map(([i, t]) => op(i, t, v.obacId)).join('')}</select></label><label>Cantidad de dotación (sin OBAC)<input name="cantidad" type="number" inputmode="numeric" min="1" max="50" value="${v.cantidad}" required></label></div>
    <p class="ayuda">Una llamada de madrugada pertenece a la noche en que empezó la guardia.</p><p class="error" role="alert"></p><button class="p">Guardar</button></form>`);
}

// ---- Estadísticas ----
function panelEstadisticas() {
  const hoy = R.ahora().fecha, e = R.estadisticas(S.noches, S.bomberos, S.mes, hoy), tot = R.camas(S.cfg), form = S.bomberos.filter((b) => b.habilitado && b.calidad !== 'Operativo').sort((a, b) => a.registro - b.registro);
  const listos = e.cumplimiento.filter((x) => x.hechas >= x.b.obligacion).length;
  return `<div class="fila entre"><h1>Estadísticas</h1><button class="mini" data-a="csv">Descargar CSV</button></div>${navMes()}
    <div class="cajas claras"><div><b>${e.promedio.toLocaleString('es-CL', { maximumFractionDigits: 1 })}</b><span>bomberos por noche, en ${e.pasadas} hechas</span></div><div><b>${e.con}</b><span>noches con Cuartelero</span></div><div><b>${e.dias.length - e.con}</b><span>noches sin Cuartelero</span></div></div>
    <section class="bloque"><h2>Camas ocupadas por noche</h2><div class="graf" style="--n:${e.dias.length}"><span class="tope">${tot} camas</span>${e.dias.map((d) => { const t = `${fechaCorta(d.real).slice(0, 5)}: ${d.ocupadas} de ${tot}${d.cuartelero ? ', con Cuartelero' : ''}`; return `<button class="col ${d.f >= hoy ? 'fut' : ''}" data-a="noche" data-v="${d.f}" data-t="${t}" title="${t}" aria-label="${t}"><i style="height:${Math.min(100, d.ocupadas / tot * 100)}%"></i></button>`; }).join('')}</div>
      <div class="eje" style="--n:${e.dias.length}" aria-hidden="true">${e.dias.map((d, i) => `<span>${i === 0 || (i + 1) % 5 === 0 ? i + 1 : ''}</span>`).join('')}</div><p class="ley"><span><i class="mu"></i>Hecha</span><span><i class="mu fut"></i>Por venir</span><span>Toca una barra para abrir la noche</span></p><p class="suave">Igual que en el informe, cada guardia lleva la fecha del día siguiente al que se anotó.</p></section>
    <section class="bloque"><h2>Cumplimiento de la obligación</h2>${e.cumplimiento.length ? `<p class="suave">${listos} de ${e.cumplimiento.length} ya cumplieron. Solo Activos con obligación.</p><ul class="dota">${e.cumplimiento.map((x) => `<li class="cump con">${avatar(x.b)}<div><b>${esc(R.nombreCorto(x.b.nombre))}</b><div class="tramos">${Array.from({ length: x.b.obligacion }, (_, i) => `<i class="${i < x.hechas ? 'h' : i < x.anotadas ? 'r' : ''}"></i>`).join('')}</div></div><span>${x.hechas >= x.b.obligacion ? '<span class="et v">Cumplido</span>' : ''}<b class="mono">${x.hechas}/${x.b.obligacion}</b></span></li>`).join('')}</ul><p class="ley"><span><i class="mu h"></i>Hecha</span><span><i class="mu r"></i>Reservada</span><span><i class="mu v"></i>Falta</span></p>` : '<p class="suave">No hay Activos con obligación.</p>'}</section>
    <section class="bloque"><h2>Iniciales y Postulantes (${form.length})</h2>${form.length ? `<ul class="dota">${form.map((b) => `<li class="con medio">${avatar(b)}<div><b>${esc(R.nombreCorto(b.nombre))}</b></div><span class="et">${b.calidad}</span></li>`).join('')}</ul>` : '<p class="suave">No hay.</p>'}</section>`;
}
function csv() {
  const e = R.estadisticas(S.noches, S.bomberos, S.mes, R.ahora().fecha), q = (v) => `"${String(v).replace(/"/g, '""').replace(/^[=+@-]/, "'$&")}"`, F = [];
  F.push(['Ocupación por noche'], ['Fecha', 'Camas ocupadas', 'Cuartelero']); e.dias.forEach((d) => F.push([fechaCorta(d.real), d.ocupadas, d.cuartelero ? 'Sí' : 'No']));
  F.push([], ['Cumplimiento'], ['Registro', 'Nombre', 'Obligación', 'Hechas', 'Reservadas', 'Faltan por reservar']); e.cumplimiento.forEach((x) => F.push([x.b.registro, x.b.nombre, x.b.obligacion, x.hechas, x.anotadas - x.hechas, Math.max(0, x.b.obligacion - x.anotadas)]));
  descargar('\ufeff' + F.map((f) => f.map(q).join(';')).join('\r\n'), `Estadisticas guardia ${S.mes}.csv`, 'text/csv');
}

// ---- Informes ----
const CARGO_FIRMA = 'Teniente Tercero';
// Nombre de quien firma y sus imágenes. Si la firma guardada es de otra persona, no se usa.
function quienFirma() {
  const t = I.firmante(S.bomberos), g = S.firma || {}, igual = (a, b) => R.normal(a).split(/\s+/).slice(0, 2).join(' ') === R.normal(b).split(/\s+/).slice(0, 2).join(' '), nombre = t?.nombre || g.nombre || '', ajena = !!(t && g.nombre && (g.firma || g.timbre) && !igual(t.nombre, g.nombre));
  return { nombre, cargo: t ? CARGO_FIRMA : g.cargo || CARGO_FIRMA, firma: ajena ? '' : g.firma || '', timbre: g.timbre || '', titular: t, ajena: ajena ? g.nombre : '' };
}
function panelInformes() {
  const hoy = R.ahora().fecha, fin = I.rangoMes(S.mes).hasta, f = quienFirma(), ojo = [];
  if (hoy < R.masDias(fin, 0)) ojo.push(hoy.slice(0, 7) < S.mes ? 'Este mes aún no empieza.' : 'El mes no ha terminado: el informe incluye solo las noches ya hechas.');
  if (!f.titular) ojo.push(f.nombre ? `Nadie tiene el cargo Teniente 3° en la nómina. Firmará ${esc(f.nombre)}, según Configuración.` : 'Nadie tiene el cargo Teniente 3° en la nómina: el informe saldrá sin nombre de quien firma.');
  if (f.ajena) ojo.push(`La firma guardada es de ${esc(f.ajena)}, no del Teniente 3° actual. No se incluirá hasta que la cambies en Configuración.`);
  else if (!f.firma) ojo.push('No hay imagen de firma: quedará la línea para firmar a mano.');
  if (!S.cfg.introInforme) ojo.push(`Falta el texto de introducción con la cita de la Orden del Día. ${maestro() ? 'Se escribe' : 'El Administrador lo escribe'} en Configuración.`);
  const r = I.rangoMes(S.mes);
  return `<h1>Informes</h1>${navMes()}<section class="bloque"><h2>Informe mensual</h2><p class="suave">Asistencia por grupo, conductores, beneficio de cuota de guardián y despachos, con firma y timbre.</p>${ojo.map((x) => `<p class="ojo">${x}</p>`).join('')}<div><button class="p" data-a="pdf-mes">Descargar PDF</button></div></section>
    <form class="bloque" data-f="rango"><h2>Asistencia por fechas</h2><div class="dos"><label>Desde<input name="desde" type="date" value="${r.desde}" required></label><label>Hasta<input name="hasta" type="date" value="${r.hasta}" required></label></div><p class="error" role="alert"></p><div class="fila"><button class="p" name="t" value="pdf">Descargar PDF</button><button name="t" value="excel">Descargar Excel</button></div></form>
    <p class="suave">Una guardia aparece con la fecha del día siguiente: el día 1 corresponde a la última noche del mes anterior. Los llamados van con la fecha en que ocurrieron.</p>`;
}
async function cargarPdf() {
  if (!window.jspdf) await cargarScript('https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js', 'el generador de PDF');
  if (!window.jspdf.jsPDF.API.autoTable) await cargarScript('https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js', 'el generador de PDF');
  return window.jspdf;
}
async function escudoPdf() {
  const i = new Image(); i.src = $('.barra img').src; await i.decode(); const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 420; x.fillStyle = '#fff'; x.fillRect(0, 0, 420, 420); x.drawImage(i, 0, 0, 420, 420); return c.toDataURL('image/jpeg', 0.92);
}
async function datosInforme(r) {
  const n = I.nochesDe(r), cond = [['fecha', '>=', n.desde], ['fecha', '<=', n.hasta]], condD = [cond[0], ['fecha', '<=', r.hasta]], [l, despachos] = await Promise.all([N.leerDonde('noches', cond), N.leerDonde('despachos', condD)]);
  return { noches: Object.fromEntries(l.map((x) => [x.fecha, x])), despachos, bomberos: S.bomberos, cfg: S.cfg, hoy: R.ahora().fecha };
}
async function pdfMes() {
  avisar('Preparando el informe'); const mes = S.mes, [X, escudo, d] = await Promise.all([cargarPdf(), escudoPdf(), datosInforme(I.rangoMes(mes))]);
  descargar(I.pdfMensual(X, { ...d, mes, escudo, firma: quienFirma() }).output('arraybuffer'), `Informe Guardia Nocturna ${mes}.pdf`, 'application/pdf'); avisar('Informe descargado');
}

// ---- Bitácora ----
const EVENTO = { reserva_creada: 'Reservó cama', reserva_creada_admin: 'Anotó a', cancelacion: 'Quitó a', alta_externo: 'Agregó externo', cuartelero: 'Cuartelero', liberar_unidad: 'Liberó unidad', unidad_confirmada: 'Puso en servicio', unidad_confirmada_admin: 'Puso en servicio', a_cargo_manual: 'Bombero a cargo',
  reemplazo_solicitado: 'Pidió reemplazo', reemplazo_cancelado: 'Canceló solicitud', reemplazo_rechazado: 'Rechazó reemplazo', reemplazo_aceptado: 'Aceptó reemplazo', despacho_creado: 'Creó despacho', despacho_editado: 'Editó despacho', despacho_enviado: 'Envió despacho', despacho_eliminado: 'Eliminó despacho',
  despacho_creado_admin: 'Creó despacho', despacho_editado_admin: 'Editó despacho', despacho_enviado_admin: 'Marcó enviado', despacho_eliminado_admin: 'Eliminó despacho', bombero_creado: 'Agregó a la nómina', bombero_editado: 'Editó ficha', bombero_baja: 'Dio de baja', bombero_reactivado: 'Reactivó', bombero_eliminado: 'Eliminó de la nómina',
  foto_cambiada: 'Cambió foto de', foto_quitada: 'Quitó foto de', nomina_importada: 'Importó nómina', clave_asignada: 'Asignó clave', config_editada: 'Cambió configuración', admin_invitado: 'Invitó Administrador', admin_invitacion_anulada: 'Anuló invitación', admin_quitado: 'Quitó Administrador' };
function panelBitacora() {
  const o = (v, t) => `<button class="mini" data-a="vista" data-v="${v}" aria-pressed="${S.vista === v}">${t}</button>`;
  return `<h1>Bitácora</h1><p class="suave">Registra lo que hacen los bomberos y el Teniente Tercero. Los cambios del Administrador no se registran.</p>${navMes()}<div class="fila seg">${o('acciones', 'Acciones')}${o('accesos', 'Ingresos por persona')}</div><input id="filtro-b" type="search" placeholder="Buscar persona o acción" aria-label="Buscar" value="${esc(S.filtroB)}"><div id="bita"></div>`;
}
function listaBitacora() {
  const el = $('#bita'); if (!el) return; if (!S.bita || !S.acce) { el.innerHTML = '<p class="suave">Cargando…</p>'; return; }
  const q = R.normal(S.filtroB), va = (...t) => !q || R.normal(t.join(' ')).includes(q); let h;
  if (S.vista === 'accesos') {
    const m = new Map(); S.acce.forEach((a) => { const x = m.get(a.uid) || { nombre: a.nombre, rol: a.rol, k: 0, en: a.en }; x.k++; m.set(a.uid, x); });
    h = [...m.values()].filter((x) => va(x.nombre)).sort((a, b) => b.k - a.k).map((x) => `<li><div><b>${esc(x.nombre)}</b><br><span class="suave">${PERFIL[x.rol]} · último ${cuando(x.en)}</span></div><span>${plural(x.k, 'ingreso')}</span></li>`);
  } else h = [...S.bita.map((b) => ({ en: b.en, q: b.autorNombre, t: EVENTO[b.tipo] || b.tipo, d: b.detalle, f: b.fecha })), ...S.acce.map((a) => ({ en: a.en, q: a.nombre, t: 'Ingresó a la app', d: '' }))].sort((a, b) => aFecha(b.en) - aFecha(a.en)).filter((x) => va(x.q, x.t, x.d))
    .map((x) => `<li><div><b>${esc(x.t)}</b> ${esc(x.d)}${x.f ? ` <span class="et">Noche ${fechaCorta(x.f).slice(0, 5)}</span>` : ''}<br><span class="suave">${esc(x.q)}</span></div><span class="mono suave">${cuando(x.en)}</span></li>`);
  const max = 300; el.innerHTML = `<section class="bloque">${h.length ? `<p class="suave">${plural(h.length, 'registro')}${h.length > max ? `, se muestran los ${max} más recientes. Usa el buscador para ver otros` : ''}</p><ul class="dota">${h.slice(0, max).join('')}</ul>` : '<p class="suave">No hay registros.</p>'}</section>`;
}

const FORM_A = {
  async rango(d) {
    const r = { desde: d.get('desde'), hasta: d.get('hasta') }; if (r.hasta < r.desde) throw new D.Aviso('La fecha final debe ser posterior a la inicial.'); if (I.diasEntre(r.desde, r.hasta).length > 366) throw new D.Aviso('Elige un período de hasta un año.');
    avisar('Preparando el archivo'); const x = { ...r, ...await datosInforme(r) }, n = `Asistencia ${r.desde} a ${r.hasta}`;
    if (d.get('t') === 'excel') descargar(await I.excelRango(await cargarExcel(), x), n + '.xlsx');
    else descargar(I.pdfRango(await cargarPdf(), { ...x, escudo: await escudoPdf() }).output('arraybuffer'), n + '.pdf', 'application/pdf');
    avisar('Archivo descargado');
  },
  async quitar(d, v) { const { f, id, n, b } = enNoche(v), m = d.get('motivo').trim(); if (m.length < 3) throw new D.Aviso('Escribe el motivo.'); await D.cambiarNoche(f, 'cancelacion', `${b.nombre}. Motivo: ${m}`, (x) => { if (!x.gente[id]) throw new D.Aviso('Ya no está anotado esa noche.'); return R.sinPersona(x, id, m, b.nombre); }); hojaNoche(f); avisar('Quitado de la noche.'); },
  async anotar(d, v) { const [f, id] = v.split('|'), b = buscarB(id), tipo = d.get('tipo'), h = horaRetiro(d); if (tipo === 'Parcial' && !R.retiroValido(h, f)) throw new D.Aviso('Elige a qué hora se retira.');
const r = await D.anotarAdmin(b, f, tipo, h, nombreDe); hojaNoche(f); avisar(r.sale || r.queda ? 'Bombero anotado. Reemplazo anulado.' : 'Bombero anotado.'); },
  async externo(d, f) {
    const unidades = d.getAll('unidades'), e = { nombre: d.get('nombre').trim(), compania: d.get('compania').trim(), cuerpo: d.get('cuerpo').trim(), sexo: d.get('sexo'), calidad: d.get('calidad'), conductor: unidades.length > 0, unidades, especialidades: d.getAll('especialidades') }, tipo = d.get('tipo'), h = horaRetiro(d);
    const mal = R.validarExterno(e, S.cfg) || (tipo === 'Parcial' && !R.retiroValido(h, f) ? 'Elige a qué hora se retira.' : ''); if (mal) throw new D.Aviso(mal); const id = D.idExterno();
    await D.cambiarNoche(f, 'alta_externo', `${e.nombre}, ${e.compania}, ${e.cuerpo}`, (n) => { if (R.sinCama(n, e.sexo, S.cfg)) throw new D.Aviso(`No quedan camas de ${e.sexo === 'M' ? 'hombres' : 'mujeres'} esa noche.`); return R.conExterno(n, id, e, tipo, h); }); hojaNoche(f); avisar('Externo agregado.');
  },
  async 'desp-a'(d, id) {
    const previo = id ? despA(id) : null, b = buscarB(d.get('obacId')), n = { fecha: d.get('fecha'), hora: d.get('hora'), unidad: d.get('unidad'), clave: d.get('clave'), direccion: d.get('direccion').trim(), obacId: d.get('obacId'), obacNombre: b?.nombre || previo?.obacNombre || '', cantidad: Number(d.get('cantidad')) };
    const c = previo ? { ...S.cfg, unidades: [...S.cfg.unidades, previo.unidad], clavesDespacho: [...S.cfg.clavesDespacho, previo.clave] } : S.cfg, mal = R.validarDespacho(n, c); if (mal) throw new D.Aviso(mal);
    await D.guardarDespachoAdmin(n, previo, true); cerrarHoja(); avisar('Llamado guardado.');
  }
};
const ACC_A = {
  'pdf-mes': pdfMes,
  async 'sin-foto'(id) { await D.quitarFoto(buscarB(id)); hojaFicha(buscarB(id)); avisar('Foto quitada.'); },
  noche: (f) => hojaNoche(f),
  menu: () => abrirHoja(`${cab('Menú')}<nav class="secc" aria-label="Secciones">${tabs().map(([id, n]) => `<button data-a="tab" data-v="${id}" ${S.tab === id ? 'aria-current="page"' : ''}>${n}</button>`).join('')}</nav>`), puesto: hojaPuesto, anotar: hojaAnotar, 'anotar-a': hojaAnotarA, externo: hojaExterno, csv,
  'ver-fiesta'(k) { S.fiesta = (S.fiesta || 0) + 1; festejar(k, S.fiesta % 2 ? S.cfg.grupoAlto : S.cfg.grupoBajo, S.fiesta); },
  async cuart(f) { const pon = !nocheDe(f).cuartelero; await D.cambiarNoche(f, 'cuartelero', pon ? 'Presente' : 'Ausente', (n) => ({ ...n, cuartelero: pon })); avisar(`${fechaCorta(f).slice(0, 5)}: ${pon ? 'con' : 'sin'} Cuartelero.`); },
  async 'unidad-t'(v) {
    const [f, id, u] = v.split('|'), quita = nocheDe(f).unidades[u] === id;
    await D.cambiarNoche(f, quita ? 'liberar_unidad' : 'unidad_confirmada_admin', `${u}, ${nombreDe(id, nocheDe(f))}`, (n) => {
      if (!n.gente[id]) throw new D.Aviso('Ya no está anotado esa noche.'); if (!quita && n.unidades[u]) throw new D.Aviso('Esa unidad ya tiene conductor.');
      const { [u]: _, ...otras } = n.unidades; return { ...n, unidades: quita ? otras : { ...otras, [u]: id } };
    });
    S.noches[f] = { ...nocheDe(f), unidades: Object.fromEntries([...Object.entries(nocheDe(f).unidades).filter(([x]) => x !== u), ...(quita ? [] : [[u, id]])]) };
    hojaPuesto(`${f}|${id}`); avisar(quita ? `${u} quedó sin conductor` : `${u} en servicio`);
  },
  'da-nuevo': () => hojaDespA(), 'da-editar': (id) => hojaDespA(despA(id)), async 'da-enviar'(id) { await D.enviarDespachoAdmin(despA(id)); avisar('Marcado como enviado.'); },
  'da-borrar': (id) => { const d = despA(id); hojaConfirmar('Eliminar llamado', `${fechaCorta(d.fecha)} ${d.hora}, ${esc(d.clave)}, ${esc(d.direccion)}. No se puede deshacer.`, 'da-borrar-si', id, 'Eliminar'); }, async 'da-borrar-si'(id) { await D.eliminarDespachoAdmin(despA(id)); cerrarHoja(); avisar('Llamado eliminado.'); },
  vista: (v) => { S.vista = v; pintar(); }
};

// ---------- Acciones ----------
const partir = (t) => [...new Set(t.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean))];
const FORM = {
  ...FORM_G, ...FORM_A,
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
    const c = { ...Object.fromEntries(['camasHombres', 'camasMujeres', 'maxIniciales', 'umbralGuardian', 'grupoAlto', 'grupoBajo', 'inactividadMin'].map((k) => [k, n(k)])), plazoBorradorH: S.cfg.plazoBorradorH,
      ...Object.fromEntries(['ventanaInicio', 'ventanaFin', 'limiteReemplazo'].map((k) => [k, d.get(k)])), introInforme: d.get('introInforme').trim(), unidades: partir(d.get('unidades').toUpperCase()), clavesDespacho: partir(d.get('clavesDespacho')), extensiones: exts };
    const mal = R.validarConfig(c); if (mal) throw new D.Aviso(mal);
    const fuera = S.bomberos.filter((b) => b.unidades.some((u) => !c.unidades.includes(u)));
    if (fuera.length) throw new D.Aviso(`${fuera.length} fichas usan una unidad que estás quitando (por ejemplo, ${fuera[0].nombre}). Corrígelas primero.`);
    await D.guardarConfig(c); avisar('Configuración guardada.');
  },
  async firma(d) { await D.guardarFirma({ nombre: d.get('nombre').trim(), cargo: d.get('cargo').trim(), ...imagenes }); avisar('Firma guardada.'); },
  async invitar(d, _, f) {
    const c = d.get('correo').trim().toLowerCase(); if (S.cuentas.some((x) => x.correo === c)) throw new D.Aviso('Ese correo ya tiene acceso. Para cambiar su perfil, quítalo primero.');
    await D.invitar(c, d.get('nombre').trim(), d.get('rol'), R.masDias(d.get('desde'), -1)); f.reset(); avisar('Invitación creada. Avísale a esa persona.');
  }
};
const ACC = {
  ...ACC_G, ...ACC_A,
  salir: () => salir(), cerrar: cerrarHoja, modo: (v) => { S.modo = v; S.nota = ''; pintar(); }, tab: (v) => { cerrarHoja(); S.tab = v; if (v === 'resumen') S.dia = R.guardiaActual(R.ahora()); seguirTab(); pintar(); scrollTo(0, 0); },
  async recuperar() { const c = $('[name=correo]').value.trim(); if (!c) throw new D.Aviso('Escribe tu correo primero.'); await N.recuperar(c); avisar('Si el correo tiene cuenta, recibirás un enlace.'); },
  async verificado() { const u = await N.revisarVerificacion(); if (!u.verificado) throw new D.Aviso('Aún no aparece confirmado. Abre el enlace del correo.'); alUsuario(u); },
  async reenviar() { await N.reenviarVerificacion(); avisar('Correo enviado. Revisa también Spam.'); },
  aceptar: () => D.aceptarInvitacion(S.user, S.invitacion),
  nuevo: () => S.bomberos && hojaEditar(), importar: () => S.bomberos && hojaImportar(), claves: () => S.bomberos && hojaClaves(), 'plantilla-c': plantillaClaves, 'crear-c': crearClaves, plantilla, ficha: (v) => hojaFicha(buscarB(v)), editar: (v) => hojaEditar(buscarB(v)), clave: (v) => hojaClave(buscarB(v)),
  otra: () => { $('[name=clave]', $hoja).value = R.generarClave(); },
  async copiar(v) { try { await navigator.clipboard.writeText(v); avisar('Clave copiada.'); } catch { throw new D.Aviso('No se pudo copiar. Mantén presionada la clave para seleccionarla.'); } },
  async estado(v) { const b = buscarB(v); if (b.habilitado) return hojaConfirmar('Dar de baja', `${esc(b.nombre)} no podrá ingresar ni ser elegido como reemplazo. Su historial se conserva y puedes reactivarlo.`, 'baja', v, 'Dar de baja'); await D.cambiarEstado(b, true); cerrarHoja(); avisar('Bombero reactivado.'); },
  async baja(v) { await D.cambiarEstado(buscarB(v), false); cerrarHoja(); avisar('Bombero dado de baja.'); },
  eliminar: (v) => hojaConfirmar('Eliminar bombero', `Se borrará la ficha y la clave de ${esc(buscarB(v).nombre)}. No se puede deshacer. Si solo dejó de asistir, conviene darlo de baja.`, 'borrar', v, 'Eliminar definitivamente'),
  async borrar(v) { const hoy = R.guardiaActual(R.ahora()), con = Object.values(S.noches).find((n) => n.fecha >= hoy && n.gente[v]); if (con) throw new D.Aviso(`Está anotado la noche del ${fechaCorta(con.fecha)}. Quítalo de ahí primero.`); await D.eliminarBombero(buscarB(v), S.cuentas); cerrarHoja(); avisar('Bombero eliminado.'); },
  async aplicar() { const a = analisis; await D.importarNomina(a, S.bomberos); cerrarHoja(); avisar(`${a.nuevos.length} nuevos y ${a.cambios.length} actualizados.`); },
  'ext-mas'() { const e = { fecha: $('#ext-f').value, hasta: $('#ext-h').value }; if (!e.fecha || !e.hasta || e.hasta.slice(0, 10) <= e.fecha) throw new D.Aviso('Elige la noche y un término posterior a esa noche.'); exts[e.fecha] = e.hasta; $('#exts').innerHTML = filasExt(); avisar('Agregada. Falta guardar la configuración.'); },
  'ext-menos'(v) { delete exts[v]; $('#exts').innerHTML = filasExt(); },
  'sin-img'(v) { imagenes[v] = ''; $('#v-' + v).innerHTML = vista(v); },
  'quitar-admin': (v) => hojaConfirmar('Quitar acceso', `${esc(S.cuentas.find((c) => c.id === v).nombre)} perderá el acceso de inmediato.`, 'quitar-si', v, 'Quitar'),
  async 'quitar-si'(v) { await D.quitarAdmin(S.cuentas.find((c) => c.id === v)); cerrarHoja(); avisar('Acceso quitado.'); },
  async anular(v) { await D.anularInvitacion(S.invitaciones.find((i) => i.id === v)); avisar('Invitación anulada.'); }
};
function mostrarError(e, zona) { if (!(e instanceof D.Aviso) && !ERRORES[e?.code]) console.error(e); const p = zona && $('.error[role=alert]:last-of-type', zona); if (p) p.textContent = errTexto(e); else avisar(errTexto(e)); }
addEventListener('click', async (ev) => {
  if (ev.target === $hoja) return cerrarHoja();
  if (['excel', 'excel-c'].includes(ev.target.id)) ev.target.value = ''; // permite volver a elegir el mismo archivo
  if (ev.target.id === 'dia-r') { try { ev.target.showPicker(); } catch { /* el navegador lo abre solo */ } }
  const b = ev.target.closest('[data-a]'); if (!b || b.disabled) return;
  b.disabled = true;
  try { await ACC[b.dataset.a](b.dataset.v); } catch (e) { mostrarError(e, $hoja.contains(b) ? $hoja : null); } finally { b.disabled = false; }
});
addEventListener('submit', async (ev) => {
  ev.preventDefault(); const f = ev.target, bt = $('button:not([type=button])', f); if (bt.disabled) return;
  const p = $('.error:last-of-type', f); if (p) p.textContent = ''; bt.disabled = true;
  try { await FORM[f.dataset.f](new FormData(f, ev.submitter), f.dataset.v, f); } catch (e) { mostrarError(e, f); } finally { bt.disabled = false; }
});
addEventListener('input', (ev) => { if (ev.target.id === 'buscar') { S.buscar = ev.target.value; pintarLista(); }
  if (ev.target.id === 'filtro-b') { S.filtroB = ev.target.value; listaBitacora(); }
  if (ev.target.id === 'filtro-r') { const q = R.normal(ev.target.value); document.querySelectorAll('#cand li').forEach((l) => { l.hidden = !l.dataset.n.includes(q); }); } });
addEventListener('change', async (ev) => {
  const t = ev.target;
  if (['tipo', 'rh', 'rm'].includes(t.name) && t.type === 'radio') verRetiro(t.form);
  if (t.id === 'dia-r' && t.value) irDia(t.value);
  if (t.id === 'ver') { S.ver = t.value; pintarLista(); }
  if (t.id === 'excel' && t.files[0]) { $('#previa').innerHTML = ''; $('.error', $hoja).textContent = ''; try { await leerExcel(t.files[0]); } catch (e) { mostrarError(e, $hoja); } }
  if ((t.id === 'excel-c' && t.files[0]) || t.id === 'cambiar-c') { $('#previa-c').innerHTML = ''; $('.error', $hoja).textContent = ''; try { if (t.id === 'excel-c') await leerClaves(t.files[0]); else previaClaves(); } catch (e) { mostrarError(e, $hoja); } }
  if (t.dataset.fotode && t.files[0]) { const id = t.dataset.fotode; t.disabled = true; try { await D.guardarFoto(buscarB(id), await retrato(t.files[0])); hojaFicha(buscarB(id)); avisar('Foto guardada.'); } catch (e) { t.disabled = false; mostrarError(e, $hoja); } }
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
