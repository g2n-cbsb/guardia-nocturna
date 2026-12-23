// Reemplaza a nube.js en la versión de demostración: todo vive en la memoria de la página.
// Los nombres son inventados. No se conecta a ninguna parte.
import { CONFIG_INICIAL } from '../reglas.js';
export const configurado = true;
export const DEMO = true;
export const HORA = { hora: true };
const f = (registro, nombre, sexo, tipo, calidad, obligacion, cargo, unidades, especialidades, habilitado = true) =>
  ({ registro, nombre, sexo, tipo, calidad, obligacion, cargo, conductor: unidades.length > 0, unidades, especialidades, habilitado });
const D = new Map(Object.entries({
  'config/inicial': { por: 'adm' }, 'config/general': structuredClone(CONFIG_INICIAL),
  'cuentas/adm': { rol: 'admin', activo: true, bomberoId: null, nombre: 'Administrador Demo', correo: 'admin@demo.cl' },
  'cuentas/u1': { rol: 'bombero', activo: true, bomberoId: 'b1' }, 'cuentas/u6': { rol: 'bombero', activo: true, bomberoId: 'b6' },
  'bomberos/b1': f(101, 'Ana Ficticia Rojas', 'F', 'Activo', 'Operativo', 8, 'Teniente', ['Q2', 'RX2'], ['R', 'U', 'C', 'H']),
  'bomberos/b2': f(87, 'Bruno Ejemplo Soto', 'M', 'Honorario', 'Operativo', 0, '', ['RX2'], ['R', 'RIT']),
  'bomberos/b3': f(134, 'Carla Muestra Díaz', 'F', 'Activo', 'Operativo', 2, '', [], ['C', 'A']),
  'bomberos/b4': f(150, 'Diego Prueba Leiva', 'M', 'Activo', 'Inicial', 8, '', [], []),
  'bomberos/b5': f(122, 'Elisa Modelo Pinto', 'F', 'Activo', 'Operativo', 8, '', [], ['RIT', 'DET', 'F']),
  'bomberos/b6': f(95, 'Fabián Simulado Vera', 'M', 'Activo', 'Operativo', 0, '', [], ['H'], false)
}));
const U = new Map([['admin@demo.cl', { uid: 'adm', pass: 'demo123' }], ['clave:demo01', { uid: 'u1', pass: '' }], ['clave:demo06', { uid: 'u6', pass: '' }]]);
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
  actual = { uid: u.uid, email: k, verificado: true }; avisar();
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
export const leer = async (r) => { await espera(); return ver(r); };
export const escuchar = (r, cb) => { const o = { r, cb }; oyentes.add(o); setTimeout(() => oyentes.has(o) && cb(ver(r)), 0); return () => oyentes.delete(o); };
export const grabar = async (ops) => {
  await espera();
  for (const o of ops) o.op === 'del' ? D.delete(o.ruta)
    : D.set(o.ruta, Object.fromEntries(Object.entries(structuredClone(o.datos)).map(([k, v]) => [k, v?.hora ? new Date().toISOString() : v])));
  for (const o of [...oyentes]) if (ops.some((x) => x.ruta === o.r || x.ruta.startsWith(o.r + '/'))) o.cb(ver(o.r));
};
export const _datos = D;
if (typeof window !== 'undefined') window._demo = D;
