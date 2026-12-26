// Operaciones de la app: qué se lee y qué se graba. Lo que hacen los bomberos y el Teniente Tercero queda en la bitácora.
import * as N from './nube.js';
import * as R from './reglas.js';
import { CONFIG_INICIAL, normalClave } from './reglas.js';

let yo = { uid: '', nombre: '', bomberoId: null };
export const fijarAutor = (a) => { yo = a; };
const set = (ruta, datos) => ({ op: 'set', ruta, datos });
const del = (ruta) => ({ op: 'del', ruta });
// Lo que hace el Administrador va a un registro aparte, que solo él puede leer.
const anotar = (tipo, detalle, fecha = null) => set((yo.rol === 'admin' ? 'bitacora_admin/' : 'bitacora/') + N.nuevoId(), {
  tipo, fecha, detalle: String(detalle).slice(0, 500), autorUid: yo.uid, autorNombre: yo.nombre, en: N.HORA
});
export class Aviso extends Error {}

// ---- Primer Administrador e invitaciones ----
export const hayAdministrador = async () => !!(await N.leer('config/inicial'));
export const miInvitacion = (u) => N.leer('invitaciones/' + u.email.toLowerCase());
const cuentaDe = (u, i) => (i.rol === 'teniente' ? { ...cuentaAdmin(u, i.nombre), rol: 'teniente' } : cuentaAdmin(u, i.nombre));
const cuentaAdmin = (u, nombre) => ({ rol: 'admin', activo: true, bomberoId: null, nombre, correo: u.email.toLowerCase(), creada: N.HORA });
export const crearPrimerAdmin = (u, nombre) => N.grabar([
  set('config/inicial', { por: u.uid, en: N.HORA }), set('cuentas/' + u.uid, cuentaAdmin(u, nombre))]);
export const aceptarInvitacion = (u, inv) => N.grabar([
  set('cuentas/' + u.uid, cuentaDe(u, inv)), del('invitaciones/' + inv.id)]);
export const invitar = (correo, nombre, rol) => N.grabar([
  set('invitaciones/' + correo, { nombre, en: N.HORA, rol }), anotar('admin_invitado', nombre)]);
export const anularInvitacion = (i) => N.grabar([del('invitaciones/' + i.id), anotar('admin_invitacion_anulada', i.nombre)]);
export const quitarAdmin = (c) => N.grabar([del('cuentas/' + c.id), anotar('admin_quitado', c.nombre)]);

// ---- Correos conocidos ----
// Firebase no dice si un correo existe, así que la app guarda la huella de los que tienen acceso o invitación.
const huella = async (c) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('g2n-correo|' + c.trim().toLowerCase())))].map((b) => b.toString(16).padStart(2, '0')).join('');
// Ante la duda (sin lista, sin reglas o sin conexión) se considera conocido: este aviso nunca impide entrar.
export async function correoConocido(c) {
  try { return !(await N.leer('correos/listo')) || !!(await N.leer('correos/' + await huella(c))); } catch { return true; }
}
let turno = Promise.resolve();
export const ponerAlDiaCorreos = (correos) => (turno = turno.then(async () => {
  const hay = (await N.leerDonde('correos', [])).map((x) => x.id), debe = ['listo', ...await Promise.all(correos.map(huella))];
  const ops = [...new Set(debe)].filter((x) => !hay.includes(x)).map((x) => set('correos/' + x, { en: N.HORA })).concat(hay.filter((x) => !debe.includes(x)).map((x) => del('correos/' + x)));
  if (ops.length) await N.grabar(ops);
}).catch(() => {}));

// ---- Nómina ----
// "foto" es la versión de la imagen guardada en fotos/{id}; solo existe si tiene una.
const ficha = (f, habilitado, foto = f.foto) => ({
  nombre: f.nombre, registro: f.registro, sexo: f.sexo, tipo: f.tipo, calidad: f.calidad, obligacion: f.obligacion,
  cargo: f.cargo, conductor: f.conductor, unidades: f.unidades, especialidades: f.especialidades, habilitado, ...(foto ? { foto } : {})
});
export function guardarBombero(f, previo) {
  const id = previo?.id || N.nuevoId();
  return N.grabar([set('bomberos/' + id, ficha(f, previo ? previo.habilitado : true, previo?.foto)),
    anotar(previo ? 'bombero_editado' : 'bombero_creado', f.nombre)]);
}
export const cambiarEstado = (b, habilitado) => N.grabar([set('bomberos/' + b.id, ficha(b, habilitado)),
  anotar(habilitado ? 'bombero_reactivado' : 'bombero_baja', b.nombre)]);
export const guardarFoto = (b, img) => N.grabar([set('fotos/' + b.id, { img }), set('bomberos/' + b.id, ficha(b, b.habilitado, Date.now())), anotar('foto_cambiada', b.nombre)]);
export const quitarFoto = (b) => N.grabar([del('fotos/' + b.id), set('bomberos/' + b.id, ficha(b, b.habilitado, 0)), anotar('foto_quitada', b.nombre)]);
export const leerFoto = async (id) => (await N.leer('fotos/' + id))?.img || '';
export const eliminarBombero = (b, cuentas) => N.grabar([del('bomberos/' + b.id), ...(b.foto ? [del('fotos/' + b.id)] : []),
  ...cuentas.filter((c) => c.bomberoId === b.id).map((c) => del('cuentas/' + c.id)), anotar('bombero_eliminado', b.nombre)]);
export const importarNomina = (r, lista) => N.grabar([
  ...r.nuevos.map((f) => set('bomberos/' + N.nuevoId(), ficha(f, true))),
  ...r.cambios.map((c) => { const b = lista.find((x) => x.id === c.id); return set('bomberos/' + c.id, ficha(c.f, b.habilitado, b.foto)); }),
  anotar('nomina_importada', `${r.nuevos.length} nuevos, ${r.cambios.length} actualizados`)]);

// ---- Clave de acceso: se crea la cuenta nueva y se borra el vínculo de la anterior ----
export async function asignarClave(b, claveCruda, cuentas) {
  const clave = normalClave(claveCruda);
  if (clave.length < 6) throw new Aviso('La clave debe tener al menos 6 caracteres.');
  if (/\s/.test(clave)) throw new Aviso('La clave no puede llevar espacios.');
  const uid = await N.cuentaParaClave(clave);
  const usada = await N.leer('cuentas/' + uid);
  if (usada) throw new Aviso(usada.bomberoId === b.id ? 'Esa ya es su clave actual.' : 'Esa clave ya la usa otra persona. Elige otra.');
  await N.grabar([set('cuentas/' + uid, { rol: 'bombero', activo: true, bomberoId: b.id, creada: N.HORA }),
    ...cuentas.filter((c) => c.bomberoId === b.id).map((c) => del('cuentas/' + c.id)), anotar('clave_asignada', b.nombre)]);
  return clave;
}

// ---- Configuración ----
export const conValores = (c) => {
  const { id, ...r } = c || {}, t = { ...CONFIG_INICIAL, ...r };
  if (Array.isArray(t.extensiones)) t.extensiones = Object.fromEntries(t.extensiones.map((e) => [e.fecha, e.hasta])); // formato de la fase 1
  return t;
};
export const guardarConfig = (c) => N.grabar([set('config/general', c), anotar('config_editada', 'Parámetros generales')]);
export const guardarFirma = (f) => N.grabar([set('config/firma', f), anotar('config_editada', 'Firma del informe')]);

export const registrarAcceso = async (rol) => rol === 'admin' ? N.grabar([anotar('ingreso_admin', '')]) : N.grabar([set('accesos/' + N.nuevoId(), {
  uid: yo.uid, bomberoId: yo.bomberoId, nombre: yo.nombre, rol, en: N.HORA })]);

// ==================== Noches (vista Bombero) ====================
const sinId = ({ id, ...r }) => r;
const noche = async (leer, fecha) => { const n = await leer('noches/' + fecha); return n ? sinId(n) : R.nocheVacia(fecha); };
const exigir = (mal) => { if (mal) throw new Aviso(mal); };

export function reservar(b, fecha, tipo, hora, cfg) {
  if (tipo === 'Parcial' && !R.retiroValido(hora, fecha)) throw new Aviso('Elige a qué hora te retiras.');
  return N.transaccion(async (leer) => {
    const n = await noche(leer, fecha);
    exigir(R.noPuedeReservar(n, b, cfg, R.ahora().fecha));
    return [set('noches/' + fecha, R.conReserva(n, b, tipo, hora)), anotar('reserva_creada', tipo === 'Parcial' ? `Se retira a las ${hora}` : '', fecha)];
  });
}
export const confirmarUnidad = (b, fecha, u) => N.transaccion(async (leer) => {
  const n = await noche(leer, fecha);
  exigir(fecha < R.guardiaActual(R.ahora()) ? 'Esa guardia ya terminó.' : !n.gente[b.id] ? 'No estás anotado esa noche.' : n.cuartelero ? 'La unidad ya está en servicio por 38-2.' : n.unidades[u] ? 'Otro conductor ya confirmó esa unidad.'
    : b.conductor && b.unidades.includes(u) ? '' : 'No estás habilitado para conducir esa unidad.');
  return [set('noches/' + fecha, { ...n, unidades: { ...n.unidades, [u]: b.id } }), anotar('unidad_confirmada', u, fecha)];
});

const rutaSol = (s) => `solicitudes/${s.fecha}_${s.origenId}_${s.destinoId}`;
export function pedirReemplazo(yoB, destino, fecha) {
  const s = { fecha, origenId: yoB.id, origenNombre: yoB.nombre, destinoId: destino.id, destinoNombre: destino.nombre, estado: 'Pendiente', visto: false, en: N.HORA };
  return N.grabar([set(rutaSol(s), s), anotar('reemplazo_solicitado', 'A ' + destino.nombre, fecha)]);
}
const cambiar = (s, estado, tipo) => [set(rutaSol(s), { ...sinId(s), estado }), anotar(tipo, estado === 'Cancelada' ? 'A ' + s.destinoNombre : 'De ' + s.origenNombre, s.fecha)];
export const cancelarSolicitud = (s) => N.grabar(cambiar(s, 'Cancelada', 'reemplazo_cancelado'));
export const rechazarSolicitud = (s) => N.grabar(cambiar(s, 'Rechazada', 'reemplazo_rechazado'));
export const marcarVista = (s) => N.grabar([set(rutaSol(s), { ...sinId(s), visto: true })]);
// Devuelve false si la reserva original ya no existía: la solicitud queda Cancelada.
export async function aceptarSolicitud(s0, b, cfg) {
  let vale = true;
  await N.transaccion(async (leer) => {
    const s = await leer(rutaSol(s0)), n = await noche(leer, s0.fecha);
    exigir(s?.estado === 'Pendiente' ? '' : 'Esa solicitud ya no está pendiente.');
    vale = !!n.gente[s.origenId];
    if (!vale) return [set(rutaSol(s), { ...sinId(s), estado: 'Cancelada' })];
    exigir(R.noPuedeAceptar(n, s.origenId, b, cfg, R.ahora()));
    return [set('noches/' + s.fecha, R.conReemplazo(n, s.origenId, b)), ...cambiar(s, 'Aceptada', 'reemplazo_aceptado')];
  });
  return vale;
}

// Se crea y se envía en el mismo paso. Son dos escrituras porque las reglas exigen crear como Borrador y luego enviar;
// si se corta entre ambas, queda "Sin enviar" y se puede reintentar (el id es el mismo, así que no se duplica).
export const idNuevo = () => N.nuevoId();
export async function registrarDespacho(id, d, b, previo) {
  await N.grabar([set('despachos/' + id, { ...d, estado: 'Borrador', creadoPor: b.id, creadoEn: previo?.creadoEn || N.HORA, enviadoEn: null })]);
  await enviarDespacho(await N.leer('despachos/' + id));
}
export const enviarDespacho = (d) => N.grabar([set('despachos/' + d.id, { ...sinId(d), estado: 'Enviado', enviadoEn: N.HORA }), anotar('despacho_enviado', `${d.hora} ${d.clave} ${d.unidad}`, d.fecha)]);
export const eliminarDespacho = (d) => N.grabar([del('despachos/' + d.id), anotar('despacho_eliminado', `${d.hora} ${d.clave} ${d.unidad}`, d.fecha)]);

// ==================== Panel Administrador ====================
// Cambia una noche con la función pura "fn" y deja registro. Todo dentro de una transacción.
export const cambiarNoche = (fecha, tipo, detalle, fn) => N.transaccion(async (leer) => [set('noches/' + fecha, fn(await noche(leer, fecha))), anotar(tipo, detalle, fecha)]);
// Anotar a alguien que había conseguido reemplazo deshace ese reemplazo y borra sus solicitudes de esa noche.
export async function anotarAdmin(b, fecha, tipo, hora, nombre) {
  const sol = await N.leerDonde('solicitudes', [['fecha', '==', fecha]]); let r;
  await N.transaccion(async (leer) => {
    const n = await noche(leer, fecha); exigir(n.gente[b.id] ? 'Ya está anotado esa noche.' : '');
    r = R.sinReemplazo(n, b.id); const x = r.sale || r.queda;
    return [set('noches/' + fecha, R.conReserva(r.n, b, tipo, hora)), ...sol.filter((s) => r.origenes.includes(s.origenId)).map((s) => del('solicitudes/' + s.id)),
      anotar('reserva_creada_admin', b.nombre + (tipo === 'Parcial' ? `, se retira a las ${hora}` : '') + (x ? `. Se anuló el reemplazo de ${nombre(x, n)}` : ''), fecha)];
  });
  return r;
}
export const idExterno = () => 'ext_' + N.nuevoId();
const resumenD = (d) => `${d.hora} ${d.clave} ${d.unidad}, ${d.direccion}`;
export async function guardarDespachoAdmin(d, previo, enviado) {
  const id = previo?.id || N.nuevoId(), estado = enviado ? 'Enviado' : 'Borrador';
  return N.grabar([set('despachos/' + id, { ...d, estado, creadoPor: previo?.creadoPor || 'admin', creadoEn: previo?.creadoEn || N.HORA, enviadoEn: enviado ? previo?.enviadoEn || N.HORA : null }),
    anotar(previo ? 'despacho_editado_admin' : 'despacho_creado_admin', resumenD(d), d.fecha)]);
}
export const enviarDespachoAdmin = (d) => N.grabar([set('despachos/' + d.id, { ...sinId(d), estado: 'Enviado', enviadoEn: N.HORA }), anotar('despacho_enviado_admin', resumenD(d), d.fecha)]);
export const eliminarDespachoAdmin = (d) => N.grabar([del('despachos/' + d.id), anotar('despacho_eliminado_admin', resumenD(d), d.fecha)]);
// Respaldo completo, sin claves (no existen en la base) y sin las imágenes de firma y timbre.
export async function respaldo() {
  const cols = ['bomberos', 'noches', 'solicitudes', 'despachos', 'bitacora', 'accesos'], datos = {};
  for (const c of cols) datos[c] = await N.leerTodo(c);
  datos.config = conValores(await N.leer('config/general'));
  const plano = (v) => (v?.toDate ? v.toDate().toISOString() : Array.isArray(v) ? v.map(plano) : v && typeof v === 'object' && !(v instanceof Date) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plano(x)])) : v);
  return JSON.stringify({ generado: new Date().toISOString(), version: 2, datos: plano(datos) }, null, 1);
}
