// Reglas de negocio puras: sin pantalla y sin base de datos.
// Las usan por igual la vista Bombero y el panel Administrador.

export const ESPECIALIDADES = {
  DET: { nombre: 'DET', sigla: 'DET', color: '#6B7280' },
  R: { nombre: 'Rescate Vehicular', sigla: 'R', color: '#3450D6' },
  H: { nombre: 'Operador Haz-Mat', sigla: 'H', color: '#1E8E5A' },
  U: { nombre: 'Rescate Urbano', sigla: 'U', color: '#0E7EA3' },
  F: { nombre: 'Forestal', sigla: 'F', color: '#8A6A00' },
  C: { nombre: 'Rescate en altura', sigla: 'C', color: '#7A3FB5' },
  A: { nombre: 'Rescate Agreste', sigla: 'A', color: '#5F6B1E' },
  RIT: { nombre: 'RIT', sigla: 'RIT', color: '#C4392E' }
};
const TECNICO = { nombre: 'Técnico', sigla: 'T', color: '#0E7EA3' };
// De mayor a menor jerarquía. Solo un Operativo puede quedar a cargo; Inicial y Postulante comparten el tope por noche.
export const CALIDADES = ['Operativo', 'Inicial', 'Postulante'];
const enFormacion = (b) => b.calidad !== 'Operativo';
export const CARGOS = ['Capitán', 'Teniente', 'Teniente 2°', 'Teniente 3°'];
const CASCADA = ['R', 'C', 'T', 'RIT', 'A', 'H'];

export const CONFIG_INICIAL = {
  camasHombres: 8, camasMujeres: 5, maxIniciales: 1, umbralGuardian: 20,
  grupoAlto: 8, grupoBajo: 2, unidades: ['Q2', 'RX2'],
  clavesDespacho: ['10-0-1', '10-0-2', '10-0-3', '10-0-4', '10-0-5', '10-1-1', '10-1-2', '10-1-3', '10-1-4',
    '10-2-1', '10-2-2', '10-3-1', '10-3-2', '10-3-3', '10-3-4', '10-3-5', '10-3-6', '10-3-7', '10-3-8', '10-3-9', '10-3-10',
    '10-4-1', '10-4-2', '10-4-3', '10-4-4', '10-4-5', '10-5', '10-6-1', '10-6-2', '10-6-3', '10-7-1', '10-7-2', '10-8',
    '10-9-1', '10-9-2', '10-9-3', '10-9-4', '10-9-5', '10-10', '10-11', '10-12', '10-13', '10-15'],
  ventanaInicio: '21:00', ventanaFin: '21:00', plazoBorradorH: 24, limiteReemplazo: '23:00',
  inactividadMin: 4, introInforme: '', extensiones: {}
};

export const normal = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
// "Bastian GALAZ RETAMAL" → "Bastian GALAZ R."
export const nombreCorto = (n) => { const p = String(n || '').trim().split(/\s+/); return p.length < 3 ? p.join(' ') : `${p.slice(0, -1).join(' ')} ${p.at(-1)[0]}.`; };
export const normalClave = (t) => String(t ?? '').trim().toLowerCase();

// Quien tiene R + U + C se muestra con una sola insignia "T".
export function insignias(esp = []) {
  const tec = ['R', 'U', 'C'].every((e) => esp.includes(e));
  const resto = Object.keys(ESPECIALIDADES).filter((e) => esp.includes(e) && !(tec && ['R', 'U', 'C'].includes(e)));
  return [...(tec ? [TECNICO] : []), ...resto.map((e) => ESPECIALIDADES[e])];
}
const porAntiguedad = (a, b) => a.registro - b.registro;
export function ordenCascada(lista) {
  const rango = (b) => {
    const i = insignias(b.especialidades).map((x) => CASCADA.indexOf(x.sigla)).filter((n) => n >= 0);
    return i.length ? Math.min(...i) : CASCADA.length;
  };
  return [...lista].sort((a, b) => rango(a) - rango(b) || porAntiguedad(a, b));
}
export const registroSugerido = (lista) => lista.reduce((m, b) => Math.max(m, b.registro), 0) + 1;

// Devuelve el primer problema de la ficha, o '' si está correcta.
export function validarFicha(f, lista, cfg, idPropio = null) {
  if (!f.nombre || f.nombre.length < 3) return 'Escribe el nombre completo.';
  if (f.nombre.length > 100) return 'El nombre es demasiado largo.';
  if (!Number.isInteger(f.registro) || f.registro < 1) return 'El número de registro debe ser un número entero mayor que 0.';
  const rep = lista.find((b) => b.id !== idPropio && b.registro === f.registro);
  if (rep) return `El registro ${f.registro} ya pertenece a ${rep.nombre}.`;
  if (!['M', 'F'].includes(f.sexo)) return 'Indica el sexo (define el cupo de camas).';
  if (!['Activo', 'Honorario'].includes(f.tipo)) return 'El tipo debe ser Activo u Honorario.';
  if (!CALIDADES.includes(f.calidad)) return 'La calidad debe ser Operativo, Inicial o Postulante.';
  if (!Number.isInteger(f.obligacion) || f.obligacion < 0 || f.obligacion > 31) return 'La obligación mensual debe ser un número entre 0 y 31.';
  if (f.tipo === 'Honorario' && f.obligacion !== 0) return 'Un Honorario no tiene obligación mensual: déjala en 0.';
  if (f.calidad === 'Postulante' && f.obligacion !== 0) return 'Un Postulante no tiene obligación mensual: déjala en 0.';
  if (f.unidades.some((u) => !cfg.unidades.includes(u))) return `Las unidades válidas son ${cfg.unidades.join(' y ')}.`;
  if (f.conductor && !f.unidades.length) return 'Marca al menos una unidad para el conductor.';
  if (f.especialidades.some((e) => !ESPECIALIDADES[e])) return 'Hay una especialidad que no existe.';
  return '';
}

export const COLUMNAS = ['Registro', 'Nombre', 'Sexo', 'Tipo', 'Calidad', 'Obligación', 'Cargo', 'Unidades que conduce', 'Especialidades'];
// Convierte las filas de la planilla en fichas nuevas, cambios y errores. No graba nada.
export function analizarNomina(filas, lista, cfg) {
  const r = { nuevos: [], cambios: [], iguales: 0, errores: [] };
  const vistos = new Map();
  const partir = (t) => String(t ?? '').split(/[,;/+\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean);
  for (const { n, c } of filas) {
    const t = c.map((x) => String(x ?? '').trim());
    if (!t.some(Boolean)) continue;
    const unidades = partir(t[7]).filter((u) => u !== 'NO');
    const f = {
      registro: Number(t[0] || NaN), nombre: t[1].replace(/\s+/g, ' '),
      sexo: { m: 'M', masculino: 'M', hombre: 'M', f: 'F', femenino: 'F', mujer: 'F' }[normal(t[2])] || '',
      tipo: { activo: 'Activo', honorario: 'Honorario' }[normal(t[3])] || '',
      calidad: { operativo: 'Operativo', inicial: 'Inicial', postulante: 'Postulante' }[normal(t[4])] || '',
      obligacion: t[5] === '' ? 0 : Number(t[5]), cargo: t[6].slice(0, 60),
      conductor: unidades.length > 0, unidades, especialidades: partir(t[8])
    };
    const previo = lista.find((b) => b.registro === f.registro);
    let error = validarFicha(f, lista, cfg, previo?.id);
    if (!error && vistos.has(f.registro)) error = `El registro ${f.registro} está repetido (también en la fila ${vistos.get(f.registro)}).`;
    if (error) { r.errores.push({ n, nombre: f.nombre || '(sin nombre)', error }); continue; }
    vistos.set(f.registro, n);
    if (!previo) { r.nuevos.push(f); continue; }
    const dif = Object.keys(f).filter((k) => {
      const a = Array.isArray(f[k]) ? [...f[k]].sort().join() : f[k];
      const b = Array.isArray(previo[k]) ? [...previo[k]].sort().join() : previo[k];
      return a !== b;
    });
    if (dif.length) r.cambios.push({ id: previo.id, antes: previo.nombre, f, dif }); else r.iguales++;
  }
  return r;
}

// Claves desde Excel. Busca las columnas por su título (Registro o Nombre, y Clave), en cualquier orden. No graba nada.
export function analizarClaves(filas, lista, conClave, cambiar) {
  const r = { listas: [], omitidas: 0, errores: [] }, t = (x) => normal(x).replace(/[^a-z]/g, '');
  const ic = filas.findIndex((f) => f.c.some((x) => ['clave', 'claves', 'codigo', 'contrasena', 'clavepersonal'].includes(t(x)))); if (ic < 0) return { ...r, falta: 'No encontré una columna llamada "Clave".' };
  const col = (...n) => filas[ic].c.findIndex((x) => n.includes(t(x))), cC = col('clave', 'claves', 'codigo', 'contrasena', 'clavepersonal'), cR = col('registro', 'numeroderegistro', 'nregistro', 'nderegistro'), cN = col('nombre', 'nombres', 'nombrecompleto', 'bombero');
  if (cR < 0 && cN < 0) return { ...r, falta: 'Falta una columna "Registro" o "Nombre" para saber de quién es cada clave.' };
  const claves = new Map(), personas = new Set(), plano = (x) => normal(x).replace(/\s+/g, ' ');
  for (const { n, c } of filas.slice(ic + 1)) {
    const reg = cR < 0 ? '' : String(c[cR] ?? '').trim(), nom = cN < 0 ? '' : String(c[cN] ?? '').trim(), clave = normalClave(c[cC]);
    if (!reg && !nom) continue; if (!clave) continue;
    const b = reg ? lista.find((x) => String(x.registro) === reg) : lista.find((x) => plano(x.nombre) === plano(nom)), mal = (error) => r.errores.push({ n, nombre: b?.nombre || nom || `Registro ${reg}`, error });
    if (!b) { mal('No está en la nómina.'); continue; }
    if (reg && nom && plano(nom) !== plano(b.nombre)) { mal(`El registro ${reg} es de ${b.nombre}, pero la fila dice ${nom}.`); continue; }
    if (!b.habilitado) { mal('Está dado de baja.'); continue; }
    if (personas.has(b.id)) { mal('Aparece más de una vez.'); continue; }
    personas.add(b.id);
    if (conClave(b) && !cambiar) { r.omitidas++; continue; }
    if (clave.length < 6 || clave.length > 40) { mal('La clave debe tener entre 6 y 40 caracteres.'); continue; }
    if (/\s/.test(clave)) { mal('La clave no puede llevar espacios.'); continue; }
    if (claves.has(clave)) { mal(`Tiene la misma clave que la fila ${claves.get(clave)}.`); continue; }
    claves.set(clave, n); r.listas.push({ b, clave });
  }
  return r;
}

export function validarConfig(c) {
  const ent = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
  const hora = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!ent(c.camasHombres, 0, 50) || !ent(c.camasMujeres, 0, 50)) return 'Las camas deben ser un número entre 0 y 50.';
  if (!ent(c.maxIniciales, 0, 20)) return 'El máximo de Iniciales y Postulantes debe estar entre 0 y 20.';
  if (!ent(c.umbralGuardian, 1, 31)) return 'El umbral de Guardián Permanente debe estar entre 1 y 31.';
  if (!ent(c.grupoAlto, 1, 31) || !ent(c.grupoBajo, 1, 31) || c.grupoAlto <= c.grupoBajo) return 'La obligación del Grupo 1 debe ser mayor que la del Grupo 2.';
  if (!c.unidades.length || c.unidades.length > 6) return 'Escribe entre 1 y 6 unidades.';
  if (!c.clavesDespacho.length) return 'Escribe al menos una clave de despacho.';
  if (![c.ventanaInicio, c.ventanaFin, c.limiteReemplazo].every((h) => hora.test(h))) return 'Revisa las horas.';
  if (!ent(c.plazoBorradorH, 1, 240)) return 'El plazo del borrador debe estar entre 1 y 240 horas.';
  if (!ent(c.inactividadMin, 0, 1440)) return 'El cierre por inactividad debe estar entre 0 y 1.440 minutos.';
  if (Object.entries(c.extensiones).some(([f, h]) => !/^\d{4}-\d\d-\d\d$/.test(f) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(h) || h.slice(0, 10) <= f)) return 'Cada extensión necesita la noche de guardia y un término posterior a esa noche.';
  return '';
}

// Clave fácil de dictar: sin letras ni números que se confundan (0/o, 1/l/i).
export function generarClave() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  while (s.length < 8) { const n = crypto.getRandomValues(new Uint8Array(1))[0]; if (n < 248) s += abc[n % 31]; }
  return s;
}

// ==================== Noches de guardia ====================
// Las fechas son texto AAAA-MM-DD y la guardia se anota el día en que empieza: así nunca se corren por la zona horaria.
export function ahora(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}`, dt: `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}` };
}
export const masDias = (f, n) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const masMeses = (mes, n) => { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7); };
export const diasDelMes = (mes) => { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m, 0)).getUTCDate(); };
export const fechaLarga = (f) => new Date(f + 'T12:00:00Z').toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

export const nocheVacia = (fecha) => ({ fecha, cuartelero: false, aCargoManual: null, hombres: [], mujeres: [], iniciales: [], gente: {}, salio: {}, unidades: {} });
const lista = (b) => (b.sexo === 'M' ? 'hombres' : 'mujeres');
export const ocupadas = (n) => n.hombres.length + n.mujeres.length;
export const camas = (c) => c.camasHombres + c.camasMujeres;
export const tieneUnidad = (n, id) => Object.values(n.unidades).includes(id);
export const enServicio = (n, u) => n.cuartelero || !!n.unidades[u];

// Motivo por el que no cabe, o '' si cabe. "sale" es quien deja su cupo en un reemplazo.
export function sinCupo(n, b, c, sale = null) {
  const cuenta = (l) => l.filter((x) => x !== sale && x !== b.id).length;
  if (cuenta(n[lista(b)]) >= (b.sexo === 'M' ? c.camasHombres : c.camasMujeres)) return `No quedan camas de ${b.sexo === 'M' ? 'hombres' : 'mujeres'} esa noche.`;
  if (enFormacion(b) && cuenta(n.iniciales) >= c.maxIniciales) return 'Ya se completó el cupo de Iniciales y Postulantes esa noche.';
  return '';
}
// Horario de la guardia según la noche en que empieza: domingo a jueves de 00:00 a 09:00; viernes y sábado de 01:00 a 10:00.
// Quien no se queda toda la noche se retira dentro de ese rango.
export const horario = (fecha) => ([5, 6].includes(new Date(fecha + 'T12:00:00Z').getUTCDay()) ? { desde: 1, hasta: 10 } : { desde: 0, hasta: 9 });
export function retiroValido(h, fecha) {
  const { desde, hasta } = horario(fecha), p = (n) => String(n).padStart(2, '0') + ':00';
  return /^[01]\d:[0-5]\d$/.test(h) && h >= p(desde) && h <= p(hasta);
}
export function noPuedeReservar(n, b, c, hoy) {
  if (n.fecha < hoy) return 'Ese día ya pasó.';
  if (n.gente[b.id]) return 'Ya estás anotado esa noche.';
  if (n.salio[b.id]?.estado === 'Reemplazada') return 'Ya conseguiste un reemplazo, no puedes volver a anotarte.';
  return sinCupo(n, b, c);
}
export function conReserva(n, b, tipo, hora) {
  const l = lista(b), { [b.id]: _, ...salio } = n.salio;
  return { ...n, [l]: [...n[l], b.id], iniciales: enFormacion(b) ? [...n.iniciales, b.id] : n.iniciales, salio,
    gente: { ...n.gente, [b.id]: { tipo, hora: tipo === 'Parcial' ? hora : '', de: null, por: null } } };
}

// Bombero a Cargo: el fijado a mano; si no, el oficial de mayor cargo; si no, el más antiguo. Quien conduce, un Inicial o un Postulante no quedan a cargo.
const rangoCargo = (b) => { const i = CARGOS.findIndex((c) => normal(c) === normal(b.cargo)); return i < 0 ? CARGOS.length : i; };
const rangoCalidad = (b) => Math.max(0, CALIDADES.indexOf(b.calidad));
const porMando = (a, b) => rangoCalidad(a) - rangoCalidad(b) || rangoCargo(a) - rangoCargo(b) || a.registro - b.registro;
export function dotacion(n, bomberos) {
  const l = Object.keys(n.gente).map((id) => (n.gente[id].ext ? { ...n.gente[id].ext, id, registro: 1e8, cargo: '', r: n.gente[id] } : { ...(bomberos.find((b) => b.id === id) || { id, nombre: 'Bombero eliminado', registro: 1e9, cargo: '', calidad: '', unidades: [], especialidades: [] }), r: n.gente[id] })).sort((a, b) => !!a.r.ext - !!b.r.ext || porMando(a, b)); // orden de mando: decide quién queda a cargo
  const libres = l.filter((b) => b.registro < 1e8 && b.calidad === 'Operativo' && !tieneUnidad(n, b.id));
  const jefe = libres[0] || null;
  return { jefe, lista: [...l].sort((a, b) => (b === jefe) - (a === jefe) || porAntiguedad(a, b)) }; // primero quien está a cargo; después, por antigüedad
}

// ---- Cambios del Administrador ----
const fuera = (l, id) => l.filter((x) => x !== id);
export function sinPersona(n, id, motivo, nombre) {
  const { [id]: _, ...gente } = n.gente;
  return { ...n, hombres: fuera(n.hombres, id), mujeres: fuera(n.mujeres, id), iniciales: fuera(n.iniciales, id), gente, salio: { ...n.salio, [id]: { estado: 'Cancelada', por: null, motivo, nombre } },
    unidades: Object.fromEntries(Object.entries(n.unidades).filter(([, x]) => x !== id)), aCargoManual: n.aCargoManual === id ? null : n.aCargoManual };
}
export function conExterno(n, id, ext, tipo, hora) {
  const m = conReserva(n, { ...ext, id }, tipo, hora);
  m.gente[id].ext = ext; return m;
}
export const sinCama = (n, sexo, c) => (sexo === 'M' ? n.hombres.length >= c.camasHombres : n.mujeres.length >= c.camasMujeres);
export function validarExterno(e, c) {
  if (e.nombre.length < 3) return 'Escribe el nombre.';
  if (e.compania.length < 1 || e.cuerpo.length < 2) return 'Escribe la compañía y el cuerpo de origen.';
  if (!['M', 'F'].includes(e.sexo)) return 'Indica el sexo (define la cama).';
  if (e.unidades.some((u) => !c.unidades.includes(u))) return 'Esa unidad no existe.';
  return '';
}

// ---- Estadísticas ----
export function estadisticas(noches, bomberos, mes, hoy) {
  const dias = Array.from({ length: diasDelMes(mes) }, (_, i) => { const real = `${mes}-${String(i + 1).padStart(2, '0')}`, f = masDias(real, -1), n = noches[f] || nocheVacia(f); return { f, real, ocupadas: ocupadas(n), cuartelero: n.cuartelero }; });
  const pasadas = dias.filter((d) => d.f < hoy), todas = Object.values(noches);
  const cumplimiento = bomberos.filter((b) => b.habilitado && b.tipo === 'Activo' && b.obligacion > 0).sort(porAntiguedad).map((b) => ({ b, ...cuentaMes(todas, b.id, mes, hoy) }));
  return { dias, pasadas: pasadas.length, promedio: pasadas.length ? pasadas.reduce((s, d) => s + d.ocupadas, 0) / pasadas.length : 0, con: dias.filter((d) => d.cuartelero).length, cumplimiento };
}

// ---- Reemplazos ----
export function candidatos(n, yo, bomberos, c, a) {
  return bomberos.filter((b) => b.habilitado && b.id !== yo && !sinCupo(n, b, c, yo) && n.salio[b.id]?.estado !== 'Reemplazada'
    && (!n.gente[b.id] || (!n.gente[b.id].por && a.dt <= `${n.fecha}T${c.limiteReemplazo}`))).sort(porAntiguedad);
}
export function noPuedeAceptar(n, origen, b, c, a) {
  if (n.fecha < a.fecha) return 'Ese día ya pasó.';
  if (n.salio[b.id]?.estado === 'Reemplazada') return 'Ya conseguiste un reemplazo esa noche, no puedes volver a anotarte.';
  if (n.gente[b.id]?.por) return 'Esa noche ya cubres a otra persona.';
  if (n.gente[b.id] && a.dt > `${n.fecha}T${c.limiteReemplazo}`) return `Como ya estabas anotado, solo podías aceptar hasta las ${c.limiteReemplazo}.`;
  return sinCupo(n, b, c, origen);
}
// Quien ya estaba anotado conserva su lugar, pero la noche le cuenta a quien pidió el reemplazo.
export function conReemplazo(n, origen, b) {
  const { [origen]: sale, ...gente } = n.gente, estaba = gente[b.id], l = lista(b);
  const { [b.id]: _, ...salio } = n.salio;
  const q = (x) => x.filter((id) => id !== origen), mas = (x, si) => (si && !x.includes(b.id) ? [...x, b.id] : x);
  return { ...n, hombres: mas(q(n.hombres), l === 'hombres'), mujeres: mas(q(n.mujeres), l === 'mujeres'), iniciales: mas(q(n.iniciales), enFormacion(b)),
    gente: { ...gente, [b.id]: estaba ? { ...estaba, por: origen } : { tipo: sale.tipo, hora: sale.hora, de: origen, por: null } },
    salio: { ...salio, [origen]: { estado: 'Reemplazada', por: b.id } },
    unidades: Object.fromEntries(Object.entries(n.unidades).filter(([, id]) => id !== origen)),
    aCargoManual: n.aCargoManual === origen ? null : n.aCargoManual };
}

// Deshace el reemplazo de "id", como si nunca lo hubiera pedido. Quien entró solo a cubrirlo sale; quien ya estaba
// anotado se queda y la noche vuelve a contarle a él. Si quien lo cubría pidió a su vez reemplazo, sigue la cadena.
export function sinReemplazo(n, id) {
  const m = { ...n, gente: { ...n.gente }, salio: { ...n.salio } }, origenes = [id]; let o = id, sale = null, queda = null;
  for (;;) {
    const x = Object.keys(m.gente).find((k) => m.gente[k].de === o || m.gente[k].por === o);
    if (x) {
      const g = m.gente[x];
      if (g.por === o) { m.gente[x] = { ...g, por: null }; queda = x; }
      else if (g.por) { m.gente[x] = { ...g, de: g.por, por: null }; queda = x; }
      else {
        sale = x; delete m.gente[x]; for (const l of ['hombres', 'mujeres', 'iniciales']) m[l] = m[l].filter((k) => k !== x);
        m.unidades = Object.fromEntries(Object.entries(m.unidades).filter(([, k]) => k !== x)); if (m.aCargoManual === x) m.aCargoManual = null;
      }
      break;
    }
    const s = m.salio[o]; if (s?.estado !== 'Reemplazada' || m.salio[s.por]?.estado !== 'Reemplazada' || origenes.includes(s.por)) break;
    o = s.por; origenes.push(o);
  }
  origenes.forEach((k) => { if (m.salio[k]?.estado === 'Reemplazada') delete m.salio[k]; });
  return { n: m, sale, queda, origenes };
}

// ---- Fecha de la guardia y fecha real ----
// En el calendario la guardia lleva el día en que la persona se anota. Para contar se usa la fecha real, el día
// siguiente, porque se hace pasadas las 00:00: la noche del 31 de enero cuenta para febrero.
export const diaReal = (fecha) => masDias(fecha, 1);
// De madrugada la guardia en curso es la de ayer, hasta que termina (09:00, o 10:00 si es la de viernes o sábado).
export function guardiaActual(a) { const ayer = masDias(a.fecha, -1); return a.hora < String(horario(ayer).hasta).padStart(2, '0') + ':00' ? ayer : a.fecha; }
// Un llamado sí lleva la fecha en que ocurrió: el de las 23:50 es del día de la guardia, el de las 02:10 del siguiente.
export const fechaDespacho = (d, c) => (d.hora >= c.ventanaInicio ? d.fecha : masDias(d.fecha, 1));

// ---- Cuenta mensual ----
// Una guardia queda hecha a las 00:00 del día siguiente al que se anotó.
export function cuentaMes(noches, id, mes, hoy) {
  const mias = noches.filter((n) => diaReal(n.fecha).startsWith(mes)).map((n) => ({ f: n.fecha, k: (n.gente[id] && !n.gente[id].por ? 1 : 0) + Object.values(n.gente).filter((g) => g.por === id).length })).filter((x) => x.k);
  return { hechas: mias.filter((x) => x.f < hoy).length, anotadas: mias.length };
}

// ---- Despachos ----
export function ventanaDespachos(fecha, c, a) {
  const fin = [`${masDias(fecha, 1)}T${c.ventanaFin}`, c.extensiones[fecha] || ''].sort().pop();
  return a.dt >= `${fecha}T${c.ventanaInicio}` && a.dt <= fin;
}
export function validarDespacho(d, c) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.hora)) return 'Indica la hora del llamado.';
  if (!c.unidades.includes(d.unidad)) return 'Elige la unidad.';
  if (!c.clavesDespacho.includes(d.clave)) return 'Elige la clave.';
  if (d.direccion.length < 3) return 'Escribe la dirección.';
  if (!d.obacId) return 'Elige el OBAC.';
  if (!Number.isInteger(d.cantidad) || d.cantidad < 1 || d.cantidad > 50) return 'La cantidad de bomberos debe estar entre 1 y 50.';
  return '';
}
