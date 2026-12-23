// Operaciones de la app: qué se lee y qué se graba. Toda escritura deja registro en la bitácora.
import * as N from './nube.js';
import { CONFIG_INICIAL, normalClave } from './reglas.js';

let yo = { uid: '', nombre: '', bomberoId: null };
export const fijarAutor = (a) => { yo = a; };
const set = (ruta, datos) => ({ op: 'set', ruta, datos });
const del = (ruta) => ({ op: 'del', ruta });
const anotar = (tipo, detalle, fecha = null) => set('bitacora/' + N.nuevoId(), {
  tipo, fecha, detalle: String(detalle).slice(0, 500), autorUid: yo.uid, autorNombre: yo.nombre, en: N.HORA
});
export class Aviso extends Error {}

// ---- Primer Administrador e invitaciones ----
export const hayAdministrador = async () => !!(await N.leer('config/inicial'));
export const miInvitacion = (u) => N.leer('invitaciones/' + u.email.toLowerCase());
const cuentaAdmin = (u, nombre) => ({ rol: 'admin', activo: true, bomberoId: null, nombre, correo: u.email.toLowerCase(), creada: N.HORA });
export const crearPrimerAdmin = (u, nombre) => N.grabar([
  set('config/inicial', { por: u.uid, en: N.HORA }), set('cuentas/' + u.uid, cuentaAdmin(u, nombre))]);
export const aceptarInvitacion = (u, inv) => N.grabar([
  set('cuentas/' + u.uid, cuentaAdmin(u, inv.nombre)), del('invitaciones/' + inv.id)]);
export const invitarAdmin = (correo, nombre) => N.grabar([
  set('invitaciones/' + correo, { nombre, en: N.HORA }), anotar('admin_invitado', nombre)]);
export const anularInvitacion = (i) => N.grabar([del('invitaciones/' + i.id), anotar('admin_invitacion_anulada', i.nombre)]);
export const quitarAdmin = (c) => N.grabar([del('cuentas/' + c.id), anotar('admin_quitado', c.nombre)]);

// ---- Nómina ----
const ficha = (f, habilitado) => ({
  nombre: f.nombre, registro: f.registro, sexo: f.sexo, tipo: f.tipo, calidad: f.calidad, obligacion: f.obligacion,
  cargo: f.cargo, conductor: f.conductor, unidades: f.unidades, especialidades: f.especialidades, habilitado
});
export function guardarBombero(f, previo) {
  const id = previo?.id || N.nuevoId();
  return N.grabar([set('bomberos/' + id, ficha(f, previo ? previo.habilitado : true)),
    anotar(previo ? 'bombero_editado' : 'bombero_creado', f.nombre)]);
}
export const cambiarEstado = (b, habilitado) => N.grabar([set('bomberos/' + b.id, ficha(b, habilitado)),
  anotar(habilitado ? 'bombero_reactivado' : 'bombero_baja', b.nombre)]);
export const eliminarBombero = (b, cuentas) => N.grabar([del('bomberos/' + b.id),
  ...cuentas.filter((c) => c.bomberoId === b.id).map((c) => del('cuentas/' + c.id)), anotar('bombero_eliminado', b.nombre)]);
export const importarNomina = (r, lista) => N.grabar([
  ...r.nuevos.map((f) => set('bomberos/' + N.nuevoId(), ficha(f, true))),
  ...r.cambios.map((c) => set('bomberos/' + c.id, ficha(c.f, lista.find((b) => b.id === c.id).habilitado))),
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
export const conValores = (c) => { const { id, ...r } = c || {}; return { ...CONFIG_INICIAL, ...r }; };
export const guardarConfig = (c) => N.grabar([set('config/general', c), anotar('config_editada', 'Parámetros generales')]);
export const guardarFirma = (f) => N.grabar([set('config/firma', f), anotar('config_editada', 'Firma del informe')]);

export const registrarAcceso = (rol) => N.grabar([set('accesos/' + N.nuevoId(), {
  uid: yo.uid, bomberoId: yo.bomberoId, nombre: yo.nombre, rol, en: N.HORA })]);
