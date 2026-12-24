// Reemplaza a nube.js en la versión de demostración: todo vive en la memoria de la página.
// Los nombres son inventados. No se conecta a ninguna parte.
import * as R from '../reglas.js';
import { CONFIG_INICIAL } from '../reglas.js';
export const configurado = true;
export const DEMO = true;
export const HORA = { hora: true };
const f = (registro, nombre, sexo, tipo, calidad, obligacion, cargo, unidades, especialidades, habilitado = true) =>
  ({ registro, nombre, sexo, tipo, calidad, obligacion, cargo, conductor: unidades.length > 0, unidades, especialidades, habilitado });
const D = new Map(Object.entries({
  'config/inicial': { por: 'adm' }, 'config/general': structuredClone(CONFIG_INICIAL),
  'cuentas/adm': { rol: 'admin', activo: true, bomberoId: null, nombre: 'Administrador Demo', correo: 'admin@demo.cl' },
  'cuentas/u1': { rol: 'bombero', activo: true, bomberoId: 'b1' }, 'cuentas/u2': { rol: 'bombero', activo: true, bomberoId: 'b2' }, 'cuentas/u3': { rol: 'bombero', activo: true, bomberoId: 'b3' }, 'cuentas/u6': { rol: 'bombero', activo: true, bomberoId: 'b6' },
  'bomberos/b1': f(101, 'Ana Ficticia Rojas', 'F', 'Activo', 'Operativo', 8, 'Teniente', ['Q2', 'RX2'], ['R', 'U', 'C', 'H']),
  'bomberos/b2': f(87, 'Bruno Ejemplo Soto', 'M', 'Honorario', 'Operativo', 0, '', ['RX2'], ['R', 'RIT']),
  'bomberos/b3': f(134, 'Carla Muestra Díaz', 'F', 'Activo', 'Operativo', 2, '', [], ['C', 'A']),
  'bomberos/b4': f(150, 'Diego Prueba Leiva', 'M', 'Activo', 'Inicial', 8, '', [], []),
  'bomberos/b5': f(122, 'Elisa Modelo Pinto', 'F', 'Activo', 'Operativo', 8, '', [], ['RIT', 'DET', 'F']),
  'bomberos/b6': f(95, 'Fabián Simulado Vera', 'M', 'Activo', 'Operativo', 0, '', [], ['H'], false)
}));
const U = new Map([['admin@demo.cl', { uid: 'adm', pass: 'demo123' }], ['clave:demo01', { uid: 'u1', pass: '' }], ['clave:demo02', { uid: 'u2', pass: '' }], ['clave:demo03', { uid: 'u3', pass: '' }], ['clave:demo06', { uid: 'u6', pass: '' }]]);
// Noches de ejemplo alrededor de hoy.
const hoy = R.ahora().fecha, ficha = (id) => ({ ...D.get('bomberos/' + id), id });
const noche = (dias, ids, cuartelero = false, unidades = {}) => { const f = R.masDias(hoy, dias); D.set('noches/' + f, { ...ids.reduce((n, id) => R.conReserva(n, ficha(id), 'Completa', ''), R.nocheVacia(f)), cuartelero, unidades }); };
noche(-3, ['b1', 'b4'], true); noche(-2, ['b2', 'b5', 'b3'], false, { RX2: 'b2' }); noche(-1, ['b1', 'b3'], false, {}); noche(0, ['b1', 'b2', 'b4']); noche(1, ['b5', 'b3'], true); noche(3, ['b2'], false, { RX2: 'b2' });
let actual = null, avisar = () => {}, n = 100;
const oyentes = new Set();
const fallo = (code) => Object.assign(new Error(code), { code });
const espera = () => new Promise((r) => setTimeout(r, 60));
const ver = (ruta) => {
  if (ruta.split('/').length % 2 === 0) return D.has(ruta) ? { id: ruta.split('/').pop(), ...structuredClone(D.get(ruta)) } : null;
  return [...D].filter(([k]) => k.startsWith(ruta + '/')).map(([k, v]) => ({ id: k.split('/').pop(), ...structuredClone(v) }));
};
export const alCambiarUsuario = (cb) => { avisar = () => cb(actual); setTimeout(avisar, 0); };
const abrir = async (k, pass) => {
  await espera(); const u = U.get(k);
  if (!u || u.pass !== pass) throw fallo('auth/invalid-credential');
  actual = { uid: u.uid, email: k, verificado: !k.startsWith('clave:') }; avisar();
};
export const entrar = (c, p) => abrir(c.toLowerCase(), p);
export const entrarConClave = (c) => abrir('clave:' + c, '');
export const registrar = async (c, p) => {
  await espera(); if (U.has(c)) throw fallo('auth/email-already-in-use');
  U.set(c, { uid: 'n' + ++n, pass: p }); await abrir(c, p);
};
export const reenviarVerificacion = espera, recuperar = espera, revisarVerificacion = async () => actual;
export const salir = async () => { actual = null; avisar(); };
export const cuentaParaClave = async (c) => { await espera(); const k = 'clave:' + c; if (!U.has(k)) U.set(k, { uid: 'n' + ++n, pass: '' }); return U.get(k).uid; };
export const nuevoId = () => 'd' + ++n;
// En las pruebas, window._reglas aplica firestore.rules a cada lectura y escritura.
const vigilar = (...x) => globalThis._reglas?.(D, actual, ...x);
export const leer = async (r) => { await espera(); vigilar('get', r); return ver(r); };
export const leerTodo = async (col) => { await espera(); const v = ver(col); vigilar('list', col, v); return v; };
const suscribir = (toca, foto, cb, err) => {
  const o = { toca, emitir: () => { let v; try { v = foto(); } catch (e) { oyentes.delete(o); return err?.(e); } cb(v); } };
  oyentes.add(o); setTimeout(() => oyentes.has(o) && o.emitir(), 0); return () => oyentes.delete(o);
};
export const escuchar = (r, cb, err) => suscribir((x) => x === r || x.startsWith(r + '/'), () => { const v = ver(r); vigilar(Array.isArray(v) ? 'list' : 'get', r, v); return v; }, cb, err);
const OP = { '==': (a, b) => a === b, '>=': (a, b) => a >= b, '<=': (a, b) => a <= b };
export const escucharDonde = (col, cond, cb, err) => suscribir((x) => x.startsWith(col + '/'), () => { const v = ver(col).filter((d) => cond.every(([k, op, x]) => OP[op](d[k], x))); vigilar('list', col, v); return v; }, cb, err);
export const leerDonde = async (col, cond) => { await espera(); const v = ver(col).filter((d) => cond.every(([k, op, x]) => OP[op](d[k], x))); vigilar('list', col, v); return v; };
export const grabar = async (ops) => {
  await espera(); const ya = new Date();
  const listas = ops.map((o) => (o.op === 'del' ? o : { ...o, datos: Object.fromEntries(Object.entries(o.datos).map(([k, v]) => [k, v === HORA ? ya : structuredClone(v)])) }));
  vigilar('write', listas, ya);
  for (const o of listas) o.op === 'del' ? D.delete(o.ruta) : D.set(o.ruta, o.datos);
  for (const o of [...oyentes]) if (oyentes.has(o) && ops.some((x) => o.toca(x.ruta))) o.emitir();
};
export const transaccion = async (fn) => grabar(await fn(leer));
export const _datos = D;
if (typeof window !== 'undefined') window._demo = D;
