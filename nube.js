// Conexión con Firebase. Es el único archivo que habla con Authentication y Firestore.
import { initializeApp, deleteApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import {
  getAuth, initializeAuth, inMemoryPersistence, onAuthStateChanged, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signOut
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import {
  getFirestore, doc, collection, getDoc, getDocs, onSnapshot, writeBatch, runTransaction, serverTimestamp, query, where
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { firebaseConfig } from './config.js';

export const configurado = !firebaseConfig.apiKey.startsWith('PEGAR');
export const DEMO = false;
const app = configurado ? initializeApp(firebaseConfig) : null;
const auth = app && getAuth(app);
if (auth) auth.languageCode = 'es';
const db = app && getFirestore(app);

// El bombero escribe solo su clave: el correo técnico se deriva de ella y no se guarda en ninguna parte.
async function correoTecnico(clave) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('g2n|' + clave));
  return [...new Uint8Array(h)].slice(0, 20).map((b) => b.toString(16).padStart(2, '0')).join('') + '@bombero.example.com';
}
const usuario = (u) => u && { uid: u.uid, email: u.email, verificado: u.emailVerified };

export const alCambiarUsuario = (cb) => onAuthStateChanged(auth, (u) => cb(usuario(u)));
export const entrar = (correo, pass) => signInWithEmailAndPassword(auth, correo, pass);
export const entrarConClave = async (clave) => signInWithEmailAndPassword(auth, await correoTecnico(clave), clave);
export async function registrar(correo, pass) {
  const c = await createUserWithEmailAndPassword(auth, correo, pass);
  await sendEmailVerification(c.user);
}
export const reenviarVerificacion = () => sendEmailVerification(auth.currentUser);
export async function revisarVerificacion() {
  await auth.currentUser.reload();
  if (auth.currentUser.emailVerified) await auth.currentUser.getIdToken(true);
  return usuario(auth.currentUser);
}
export const recuperar = (correo) => sendPasswordResetEmail(auth, correo);
export const salir = () => signOut(auth);

// Crea la cuenta del bombero en una segunda instancia, para no cerrar la sesión del Administrador.
// Si la clave ya tuvo cuenta, entrega esa misma cuenta (quien llama revisa si está libre).
export async function cuentaParaClave(clave) {
  const otra = initializeApp(firebaseConfig, 'aux' + Date.now());
  try {
    const a = initializeAuth(otra, { persistence: inMemoryPersistence });
    const correo = await correoTecnico(clave);
    let c;
    try { c = await createUserWithEmailAndPassword(a, correo, clave); }
    catch (e) {
      if (e.code !== 'auth/email-already-in-use') throw e;
      c = await signInWithEmailAndPassword(a, correo, clave);
    }
    return c.user.uid;
  } finally { await deleteApp(otra); }
}

export const HORA = serverTimestamp();
export const nuevoId = () => doc(collection(db, 'bomberos')).id;
export async function leer(ruta) { const s = await getDoc(doc(db, ruta)); return s.exists() ? { id: s.id, ...s.data() } : null; }
export const leerTodo = async (col) => (await getDocs(collection(db, col))).docs.map((d) => ({ id: d.id, ...d.data() }));
export const leerDonde = async (col, cond) => (await getDocs(query(collection(db, col), ...cond.map((c) => where(...c))))).docs.map((d) => ({ id: d.id, ...d.data() }));
export function escuchar(ruta, cb, err) {
  if (ruta.split('/').length % 2 === 0) return onSnapshot(doc(db, ruta), (s) => cb(s.exists() ? { id: s.id, ...s.data() } : null), err);
  return onSnapshot(collection(db, ruta), (q) => cb(q.docs.map((d) => ({ id: d.id, ...d.data() }))), err);
}
// Graba todo o nada. ops: [{ op: 'set' | 'del', ruta, datos }]
export async function grabar(ops) {
  const b = writeBatch(db);
  aplicar(b, ops);
  await b.commit();
}
const aplicar = (b, ops) => { for (const o of ops) o.op === 'del' ? b.delete(doc(db, o.ruta)) : b.set(doc(db, o.ruta), o.datos); };
// Lee y graba sin que otra persona se cruce: si alguien cambió lo leído, Firebase repite la operación.
export const transaccion = (fn) => runTransaction(db, async (t) => {
  aplicar(t, await fn(async (ruta) => { const s = await t.get(doc(db, ruta)); return s.exists() ? { id: s.id, ...s.data() } : null; }));
});
// Escucha los documentos que cumplen todas las condiciones: [[campo, operador, valor]]
export const escucharDonde = (col, cond, cb, err) => onSnapshot(query(collection(db, col), ...cond.map((c) => where(...c))), (q) => cb(q.docs.map((d) => ({ id: d.id, ...d.data() }))), err);
