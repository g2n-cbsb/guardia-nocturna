// Intérprete pequeño de firestore.rules, para probar la seguridad sin el emulador oficial.
// Cubre solo lo que usa este proyecto; no reemplaza a Firebase. Uso: const permitir = compilar(textoReglas)
class Ruta { constructor(p) { this.p = p; } }
class Conj { constructor(l) { this.l = l.filter((x, i) => l.findIndex((y) => igual(x, y)) === i); } }
class Dif { constructor(n, v) { const k = Object.keys(n), w = Object.keys(v); this.add = k.filter((x) => !(x in v)); this.rem = w.filter((x) => !(x in n)); this.chg = k.filter((x) => x in v && !igual(n[x], v[x])); } }
class Dur { constructor(ms) { this.ms = ms; } }
const mapa = (v) => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
function igual(a, b) {
  if (a instanceof Date && b instanceof Date) return +a === +b;
  if (a instanceof Conj && b instanceof Conj) return a.l.length === b.l.length && a.l.every((x) => b.l.some((y) => igual(x, y)));
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => igual(x, b[i]));
  if (mapa(a) && mapa(b)) { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every((x) => x in b && igual(a[x], b[x])); }
  return a === b;
}
const mal = (t) => { throw new Error('regla: ' + t); };
const bool = (v) => (typeof v === 'boolean' ? v : mal('se esperaba bool'));

function fichas(t) {
  const re = /\s+|\/\/[^\n]*|('(?:[^'\\]|\\.)*')|(\d+)|([A-Za-z_]\w*)|(&&|\|\||==|!=|<=|>=|[-+*%<>!?:;,.(){}[\]=/$])/gy, r = []; let m, i = 0;
  while (i < t.length) { re.lastIndex = i; m = re.exec(t); if (!m) throw new Error('símbolo raro en ' + t.slice(i, i + 30)); i = re.lastIndex; const k = m[1] ? 's' : m[2] ? 'n' : m[3] ? 'i' : m[4] ? 'o' : ''; if (k) r.push({ k, v: m[0], i: m.index }); }
  return r;
}
export function compilar(texto) {
  const T = fichas(texto); let p = 0;
  const es = (v) => T[p]?.v === v && T[p].k !== 's', toma = (v) => { if (v && !es(v)) throw new Error(`se esperaba ${v} y hay ${T[p]?.v} en ${texto.slice(T[p]?.i, T[p]?.i + 60)}`); return T[p++].v; }, si = (v) => es(v) && (p++, true);
  const P = { '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 4, '>': 4, '<=': 4, '>=': 4, in: 4, is: 4, '+': 5, '-': 5, '*': 6, '%': 6 };
  function expr() { const c = bin(1); if (!si('?')) return c; const a = expr(); toma(':'); const b = expr(); return ['?', c, a, b]; }
  function bin(n) { let a = una(); while (T[p] && T[p].k !== 's' && P[T[p].v] >= n) { const o = toma(); a = o === 'is' ? ['is', a, toma()] : ['b', o, a, bin(P[o] + 1)]; } return a; }
  function una() { if (si('!')) return ['!', una()]; if (si('-')) return ['b', '-', ['v', 0], una()]; return post(prim()); }
  function args(fin) { const l = []; while (!es(fin)) { l.push(expr()); if (!si(',')) break; } toma(fin); return l; }
  function post(e) { for (;;) { if (si('.')) { const m = toma(); e = si('(') ? ['m', e, m, args(')')] : ['.', e, m]; } else if (si('[')) { const i = expr(); toma(']'); e = ['x', e, i]; } else return e; } }
  function prim() {
    const t = T[p];
    if (t.k === 's') { p++; return ['v', t.v.slice(1, -1).replace(/\\(.)/g, '$1')]; }
    if (t.k === 'n') { p++; return ['v', Number(t.v)]; }
    if (si('(')) { const e = expr(); toma(')'); return e; }
    if (si('[')) return ['l', args(']')];
    if (si('{')) { const l = []; while (!es('}')) { const k = expr(); toma(':'); l.push([k, expr()]); if (!si(',')) break; } toma('}'); return ['o', l]; }
    if (es('/')) { const l = []; while (si('/')) { if (si('$')) { toma('('); l.push(expr()); toma(')'); } else l.push(['v', toma()]); } return ['r', l]; }
    p++; if (t.v === 'true' || t.v === 'false') return ['v', t.v === 'true']; if (t.v === 'null') return ['v', null];
    return si('(') ? ['f', t.v, args(')')] : ['i', t.v];
  }
  const bloque = (padre) => {
    const b = { fn: Object.create(padre?.fn || null), allow: [], hijos: [], ruta: null };
    while (!si('}')) {
      if (si('function')) { const n = toma(); toma('('); const a = []; while (!es(')')) { a.push(toma()); si(','); } toma(')'); toma('{'); const l = []; while (si('let')) { const v = toma(); toma('='); l.push([v, expr()]); toma(';'); } toma('return'); const e = expr(); si(';'); toma('}'); b.fn[n] = { a, l, e, fn: b.fn }; }
      else if (si('match')) { const r = []; while (si('/')) { if (si('{')) { r.push(['*', toma()]); if (si('=')) while (!es('}')) p++; toma('}'); } else r.push(['=', toma()]); } toma('{'); const h = bloque(b); h.ruta = r; b.hijos.push(h); }
      else { toma('allow'); const o = [toma()]; while (si(',')) o.push(toma()); let e = ['v', true]; if (si(':')) { toma('if'); e = expr(); } toma(';'); b.allow.push([o.flatMap((x) => ({ read: ['get', 'list'], write: ['create', 'update', 'delete'] }[x] || [x])), e]); }
    }
    return b;
  };
  toma('rules_version'); toma('='); p++; si(';'); toma('service'); while (!es('{')) p++; toma('{'); const raiz = bloque(null);

  // Evalúa una operación. "antes" y "despues" son Map ruta → datos.
  return function permitir({ op, ruta, antes, despues, usuario, hora, dato }) {
    const doc = (m, r) => (m.has(r) ? { data: m.get(r), id: r.split('/').pop() } : null);
    const request = { auth: usuario ? { uid: usuario.uid, token: { email: usuario.email, email_verified: usuario.verificado } } : null, time: hora, resource: op === 'create' || op === 'update' ? doc(despues, ruta) : null };
    const vio = new Set();
    const base = { request, resource: dato !== undefined ? dato : doc(antes, ruta) };
    const acceso = (m, x, k) => { if (!(x instanceof Ruta)) mal('no es ruta'); const r = x.p.slice(3).join('/'); vio.add(k + r); if (vio.size > 10) mal('más de 10 accesos'); return doc(m, r); };
    const ev = (e, v, fn) => {
      const E = (x) => ev(x, v, fn);
      switch (e[0]) {
        case 'v': return e[1];
        case 'l': return e[1].map(E);
        case 'o': return Object.fromEntries(e[1].map(([k, x]) => [E(k), E(x)]));
        case 'r': return new Ruta(e[1].map((x) => { const s = E(x); return typeof s === 'string' ? s : mal('tramo de ruta no es texto'); }));
        case 'i': return e[1] in v ? v[e[1]] : e[1] in base ? base[e[1]] : ['duration', 'timestamp'].includes(e[1]) ? { [e[1]]: 1 } : mal('no existe ' + e[1]);
        case '!': return !bool(E(e[1]));
        case '?': return bool(E(e[1])) ? E(e[2]) : E(e[3]);
        case '.': case 'x': { const o = E(e[1]), k = e[0] === '.' ? e[2] : E(e[2]); if (Array.isArray(o)) return k in o ? o[k] : mal('índice'); if (!mapa(o)) mal(`"${k}" de algo que no es mapa`); return k in o ? o[k] : mal('falta ' + k); }
        case 'is': { const x = E(e[1]); return { string: typeof x === 'string', int: Number.isInteger(x), bool: typeof x === 'boolean', list: Array.isArray(x), map: mapa(x), timestamp: x instanceof Date }[e[2]]; }
        case 'b': {
          const o = e[1];
          if (o === '&&' || o === '||') { const corta = o === '||'; let a, err; try { a = bool(E(e[2])); } catch (x) { err = x; } if (!err && a === corta) return corta; const b = bool(E(e[3])); if (b === corta) return corta; if (err) throw err; return b; }
          const a = E(e[2]), b = E(e[3]);
          if (o === '==') return igual(a, b); if (o === '!=') return !igual(a, b);
          if (o === 'in') return Array.isArray(b) ? b.some((x) => igual(x, a)) : b instanceof Conj ? b.l.some((x) => igual(x, a)) : mapa(b) ? a in b : mal('in');
          if (a instanceof Date && b instanceof Dur) return new Date(+a - b.ms);
          if (typeof a !== typeof b || !['string', 'number'].includes(typeof a)) mal(`${o} entre tipos distintos`);
          return { '<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b, '+': a + b, '-': a - b, '*': a * b, '%': a % b }[o];
        }
        case 'f': {
          const [, n, a] = e, A = a.map(E);
          if (n === 'get' || n === 'getAfter') return acceso(n === 'get' ? antes : despues, A[0], n) || mal('documento inexistente');
          if (n === 'exists' || n === 'existsAfter') return !!acceso(n === 'exists' ? antes : despues, A[0], n.replace('exists', 'get'));
          if (n === 'string') return String(A[0]);
          const f = fn[n] || mal('no existe la función ' + n); if (f.a.length !== A.length) mal('argumentos de ' + n);
          const w = Object.assign(Object.create(f.vars || null), v.__comodines, Object.fromEntries(f.a.map((x, i) => [x, A[i]]))); w.__comodines = v.__comodines;
          for (const [x, y] of f.l) w[x] = ev(y, w, f.fn); return ev(f.e, w, f.fn);
        }
        case 'm': {
          const o = E(e[1]), m = e[2], A = e[3].map(E);
          if (o?.duration) return new Dur(A[0] * { h: 36e5, m: 6e4 }[A[1]]);
          if (o instanceof Date) return { year: o.getUTCFullYear(), month: o.getUTCMonth() + 1, day: o.getUTCDate(), hours: o.getUTCHours(), minutes: o.getUTCMinutes() }[m] ?? mal(m);
          if (typeof o === 'string') return { size: () => o.length, lower: () => o.toLowerCase(), matches: () => new RegExp('^(?:' + A[0] + ')$').test(o) }[m]?.() ?? mal(m);
          if (o instanceof Dif) return new Conj({ affectedKeys: [...o.add, ...o.rem, ...o.chg], addedKeys: o.add, removedKeys: o.rem, changedKeys: o.chg }[m] || mal(m));
          const L = o instanceof Conj ? o.l : Array.isArray(o) ? o : null, B = A[0] instanceof Conj ? A[0].l : A[0], hay = (l, x) => l.some((y) => igual(x, y));
          if (L) switch (m) {
            case 'size': return L.length; case 'hasOnly': return L.every((x) => hay(B, x)); case 'hasAll': return B.every((x) => hay(L, x)); case 'hasAny': return B.some((x) => hay(L, x));
            case 'toSet': return new Conj(L); case 'concat': return Array.isArray(o) ? [...L, ...B] : mal(m); case 'difference': return o instanceof Conj ? new Conj(L.filter((x) => !hay(B, x))) : mal(m); case 'union': return o instanceof Conj ? new Conj([...L, ...B]) : mal(m); default: mal(m);
          }
          if (mapa(o)) switch (m) { case 'keys': return new Conj(Object.keys(o)); case 'values': return Object.values(o); case 'size': return Object.keys(o).length; case 'get': return A[0] in o ? o[A[0]] : A[1]; case 'diff': return mapa(A[0]) ? new Dif(o, A[0]) : mal('diff'); default: mal(m); }
          return mal(`${m} sobre ${o}`);
        }
      }
    };
    const partes = ['databases', '(default)', 'documents', ...ruta.split('/')]; const errores = [];
    const busca = (b, i, v) => b.hijos.some((h) => {
      const w = { ...v }; if (i + h.ruta.length > partes.length) return false;
      if (!h.ruta.every(([k, n], j) => (k === '=' ? n === partes[i + j] : ((w[n] = partes[i + j]), true)))) return false;
      if (i + h.ruta.length < partes.length) return busca(h, i + h.ruta.length, w);
      return h.allow.some(([o, e]) => { if (!o.includes(op)) return false; try { const x = Object.assign(Object.create(null), w); x.__comodines = w; return ev(e, x, h.fn) === true; } catch (err) { errores.push(err.message); return false; } });
    });
    const si2 = busca(raiz, 0, {}); permitir.errores = errores; return si2;
  };
}
