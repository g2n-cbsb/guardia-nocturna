// Informes en PDF y Excel. Los datos se calculan en funciones puras; los documentos se arman aparte.
// La guardia se anota el día en que empieza, pero en el informe figura con el día siguiente:
// el día 1 del informe es la última noche del mes anterior.
import { masDias, fechaDespacho, diasDelMes, CARGOS, normal, nombreCorto } from './reglas.js';

export const rangoMes = (mes) => ({ desde: `${mes}-01`, hasta: `${mes}-${String(diasDelMes(mes)).padStart(2, '0')}` });
export const nochesDe = ({ desde, hasta }) => ({ desde: masDias(desde, -1), hasta: masDias(hasta, -1) });
export function diasEntre(desde, hasta) { const l = []; for (let d = desde; d <= hasta; d = masDias(d, 1)) l.push(d); return l; }

// '' no estuvo · 'X' hizo la guardia · 'R' la hizo por reemplazo, o alguien la hizo por él.
export function marca(n, id) {
  if (!n) return '';
  const g = n.gente[id];
  if (g && !g.por) return g.de ? 'R' : 'X';
  return Object.values(n.gente).some((x) => x.por === id) ? 'R' : '';
}
// Solo cuentan las noches ya terminadas: una reserva futura no es asistencia.
export function asistencia(noches, bomberos, dias, cfg, hoy) {
  const n = (dia) => { const f = masDias(dia, -1); return f < hoy ? noches[f] : null; };
  const fila = (b) => { const m = dias.map((d) => marca(n(d), b.id)); return { b, marcas: m, total: m.filter(Boolean).length }; };
  const filas = [...bomberos].sort((a, b) => a.registro - b.registro).map(fila).filter((f) => f.b.habilitado || f.total);
  const conduce = (b) => { const m = dias.map((d) => (Object.values(n(d)?.unidades || {}).includes(b.id) ? 'X' : '')); return { b, marcas: m, total: m.filter(Boolean).length }; };
  return {
    // Una reducción por excepción (por ejemplo, 5) sigue en el grupo de mayor obligación.
    grupo1: filas.filter((f) => f.b.obligacion > cfg.grupoBajo), grupo2: filas.filter((f) => f.b.obligacion > 0 && f.b.obligacion <= cfg.grupoBajo),
    grupo3: filas.filter((f) => !f.b.obligacion && f.total), lista: filas.filter((f) => f.b.obligacion || f.total),
    conductores: filas.map((f) => f.b).filter((b) => b.conductor && b.unidades.some((u) => cfg.unidades.includes(u))).map(conduce), guardianes: filas.filter((f) => f.total >= cfg.umbralGuardian)
  };
}
// Los llamados van con la fecha en que ocurrieron, no con la de la guardia.
export function filasDespachos(l, bomberos, cfg, { desde, hasta }) {
  const k = (d) => d.fecha + (d.hora < cfg.ventanaInicio ? '1' : '0') + d.hora;
  return l.filter((d) => d.estado === 'Enviado' && fechaDespacho(d, cfg) >= desde && fechaDespacho(d, cfg) <= hasta).sort((a, b) => k(a).localeCompare(k(b))).map((d) => {
    const b = bomberos.find((x) => x.id === d.obacId), oficial = b && CARGOS.find((c) => normal(c) === normal(b.cargo));
    return [fechaDespacho(d, cfg).split('-').reverse().join('-'), d.hora, d.clave, `${oficial || nombreCorto(d.obacNombre)} + ${d.cantidad}`, d.unidad, d.direccion];
  });
}
// Firma el Teniente Tercero de turno: quien tenga ese cargo en la nómina.
export const firmante = (bomberos) => bomberos.find((b) => b.habilitado && ['teniente 3°', 'teniente 3', 'teniente tercero', 'teniente 3º'].includes(normal(b.cargo))) || null;

const nombreMes = (mes, o = { month: 'long' }) => new Date(mes + '-15T12:00:00Z').toLocaleDateString('es-CL', { ...o, timeZone: 'UTC' });
const AZUL = [0, 32, 96], GRIS = [150, 158, 175];

function nuevo(X, escudo, titulo) {
  const d = new X.jsPDF({ orientation: 'landscape', format: 'a4', compress: true }), w = 297;
  if (escudo) d.addImage(escudo, 'JPEG', w / 2 - 13, 8, 26, 26);
  d.setTextColor(0).setFont('helvetica', 'bold').setFontSize(13).text('Segunda Compañía del Cuerpo de Bomberos de San Bernardo', w / 2, 40, { align: 'center' });
  d.setFont('helvetica', 'italic').setFontSize(11).text('"Domingo Eyzaguirre"', w / 2, 46, { align: 'center' });
  d.setFont('helvetica', 'bold').setFontSize(12).text(titulo, w / 2, 54, { align: 'center' });
  return d;
}
const espacio = (d, y, alto) => { if (y + alto <= 198) return y; d.addPage(); return 14; };
function titulo(d, t, y, alto = 26, tam = 11) { y = espacio(d, y, alto); d.setTextColor(...AZUL).setFont('helvetica', 'bold').setFontSize(tam).text(t, 10, y); d.setTextColor(0); return y + (tam > 10 ? 5 : 3); }
function parrafo(d, t, y) { d.setFont('helvetica', 'normal').setFontSize(9.5); for (const l of d.splitTextToSize(t, 277)) { y = espacio(d, y, 6); d.text(l, 10, y); y += 4.6; } return y + 2; }
function tablaDias(d, filas, dias, y, cfg, { exige = false, reparte = true } = {}) {
  const ancho = Math.min(6.7, 205 / dias.length);
  d.autoTable({
    startY: y, margin: { left: 10, right: 10, top: 12, bottom: 12 }, theme: 'grid', rowPageBreak: 'avoid', tableWidth: 'wrap',
    head: [['NOMBRE', ...dias.map((x) => String(Number(x.slice(8)))), 'TOTAL']], body: filas.map((f) => [f.b.nombre, ...f.marcas, f.total]),
    styles: { fontSize: 7, cellPadding: { top: 0.9, bottom: 0.9, left: 0.4, right: 0.4 }, halign: 'center', valign: 'middle', lineColor: GRIS, lineWidth: 0.15, textColor: 20 },
    headStyles: { fillColor: AZUL, textColor: 255, fontStyle: 'bold', fontSize: 6.5 },
    columnStyles: { 0: { halign: 'left', cellWidth: 58, cellPadding: { top: 0.9, bottom: 0.9, left: 1.5, right: 1 } }, ...Object.fromEntries(dias.map((_, i) => [i + 1, { cellWidth: ancho }])), [dias.length + 1]: { cellWidth: 13, fontStyle: 'bold' } },
    didParseCell: (c) => {
      if (c.section !== 'body') return; const f = filas[c.row.index];
      if (exige && !f.total) c.cell.styles.fillColor = [248, 200, 196];
      if (c.column.index === dias.length + 1 && reparte && f.total >= cfg.umbralGuardian) c.cell.styles.fillColor = [183, 225, 200];
      if (c.cell.raw === 'R') c.cell.styles.fillColor = [189, 226, 243];
    }
  });
  return d.lastAutoTable.finalY + 8;
}
const paginas = (d) => { const n = d.getNumberOfPages(); for (let i = 1; i <= n; i++) { d.setPage(i); d.setFont('helvetica', 'normal').setFontSize(8).setTextColor(110).text(`Página ${i} de ${n}`, 287, 205, { align: 'right' }); } d.setTextColor(0); };

function grupos(d, a, dias, y, cfg) {
  const g = (t, f, o) => { y = titulo(d, t, y, 24, 9.5); y = f.length ? tablaDias(d, f, dias, y, cfg, o) : parrafo(d, 'Sin bomberos en este grupo.', y + 1); };
  g(`Grupo 1: obligación de ${cfg.grupoAlto} guardias mensuales`, a.grupo1, { exige: true });
  g(`Grupo 2: obligación de ${cfg.grupoBajo} guardias mensuales`, a.grupo2, { exige: true });
  g('Grupo 3: sin obligación, con asistencia en el período', a.grupo3);
  d.setFont('helvetica', 'normal').setFontSize(8); y = espacio(d, y - 3, 6); d.text(`X: hizo la guardia.  R: guardia por reemplazo.  Fila roja: sin asistencia.  Total verde: ${cfg.umbralGuardian} o más.`, 10, y); return y + 9;
}

export function pdfMensual(X, { mes, noches, despachos, bomberos, cfg, hoy, escudo, firma }) {
  const { desde, hasta } = rangoMes(mes), dias = diasEntre(desde, hasta), a = asistencia(noches, bomberos, dias, cfg, hoy);
  const d = nuevo(X, escudo, `INFORME ${nombreMes(mes).toUpperCase()} ${mes.slice(0, 4)} GUARDIA NOCTURNA BERTA CHEUL DE CHAIN`); let y = 64;
  y = titulo(d, '1. Asistencia Bomberos', y); if (cfg.introInforme) y = parrafo(d, cfg.introInforme, y + 1) + 2;
  y = grupos(d, a, dias, y + 1, cfg);
  y = titulo(d, '2. Asistencia de conductores', y); y = parrafo(d, 'Se marcan solo las noches en que el conductor puso una unidad en servicio.', y);
  y = a.conductores.length ? tablaDias(d, a.conductores, dias, y, cfg, { reparte: false }) : parrafo(d, 'No hay conductores habilitados.', y);
  y = titulo(d, '3. Beneficio pago de cuota guardián', y, 16);
  y = parrafo(d, a.guardianes.length ? `Cumplieron ${cfg.umbralGuardian} o más guardias en el mes:` : `Ningún bombero llegó a ${cfg.umbralGuardian} guardias este mes.`, y);
  for (const f of a.guardianes) y = parrafo(d, `•  ${f.b.nombre} (${f.total} guardias)`, y) - 2;
  y = titulo(d, '4. Despachos a emergencias', y + 6);
  const f = filasDespachos(despachos, bomberos, cfg, { desde, hasta });
  if (f.length) d.autoTable({ startY: y, margin: { left: 10, right: 10, top: 12, bottom: 12 }, theme: 'grid', rowPageBreak: 'avoid', head: [['FECHA', 'HORA', 'CLAVE', 'DOTACIÓN', 'UNIDAD', 'DIRECCIÓN']], body: f, styles: { fontSize: 8.5, cellPadding: 1.4, lineColor: GRIS, lineWidth: 0.15, textColor: 20 }, headStyles: { fillColor: AZUL, textColor: 255 }, columnStyles: { 0: { cellWidth: 24 }, 1: { cellWidth: 16 }, 2: { cellWidth: 20 }, 3: { cellWidth: 62 }, 4: { cellWidth: 20 } } });
  else parrafo(d, 'No se registraron despachos en el período.', y);
  // Firma y timbre, siempre en página propia.
  d.addPage(); const c = 148.5, img = (i, x, an, al) => { if (!i) return; const p = d.getImageProperties(i), k = Math.min(an / p.width, al / p.height); d.addImage(i, 'PNG', x - p.width * k / 2, 108 - p.height * k, p.width * k, p.height * k); };
  img(firma.firma, c, 70, 36); img(firma.timbre, c + 72, 42, 42);
  d.setDrawColor(60).line(c - 42, 111, c + 42, 111); d.setFont('helvetica', 'bold').setFontSize(11).text(firma.nombre || ' ', c, 117, { align: 'center' });
  d.setFont('helvetica', 'normal').setFontSize(10).text(firma.cargo, c, 122.5, { align: 'center' }).text('Segunda Compañía "Domingo Eyzaguirre"', c, 127.5, { align: 'center' });
  paginas(d); return d;
}
export function pdfRango(X, { desde, hasta, noches, bomberos, cfg, hoy, escudo }) {
  const meses = [...new Set(diasEntre(desde, hasta).map((x) => x.slice(0, 7)))], corta = (f) => f.split('-').reverse().join('-');
  const d = nuevo(X, escudo, `ASISTENCIA GUARDIA NOCTURNA DEL ${corta(desde)} AL ${corta(hasta)}`); let y = 64;
  meses.forEach((m, i) => { if (i) { d.addPage(); y = 14; } const dias = diasEntre(desde, hasta).filter((x) => x.startsWith(m)); y = titulo(d, `${nombreMes(m).toUpperCase()} ${m.slice(0, 4)}`, y); y = grupos(d, asistencia(noches, bomberos, dias, cfg, hoy), dias, y + 1, cfg); });
  paginas(d); return d;
}
export async function excelRango(X, { desde, hasta, noches, bomberos, cfg, hoy }) {
  const w = new X.Workbook(), h = w.addWorksheet('ASISTENCIA', { views: [{ state: 'frozen', xSplit: 1, ySplit: 2 }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToHeight: 0 } }), dias = diasEntre(desde, hasta), a = asistencia(noches, bomberos, dias, cfg, hoy).lista;
  const b = { style: 'thin', color: { argb: 'FF969EAF' } }, borde = { top: b, left: b, bottom: b, right: b }, col = (n) => h.getColumn(n).letter, fin = dias.length + 1;
  h.addRow([]); h.addRow(['NOMBRE', ...dias.map((x) => `${Number(x.slice(8))}/${Number(x.slice(5, 7))}`), 'TOTAL']);
  a.forEach((f, i) => h.addRow([f.b.nombre, ...f.marcas.map((m) => m || null), { formula: `COUNTA(B${i + 3}:${col(fin)}${i + 3})`, result: f.total }]));
  h.getColumn(1).width = 38; for (let i = 2; i <= fin; i++) h.getColumn(i).width = 6; h.getColumn(fin + 1).width = 9;
  h.eachRow({ includeEmpty: true }, (r, n) => { if (n < 2) return; for (let i = 1; i <= fin + 1; i++) { const c = r.getCell(i); c.border = borde; c.font = { name: 'Arial', size: 10, bold: n === 2 || i === fin + 1, color: { argb: n === 2 ? 'FFFFFFFF' : 'FF141414' } }; c.alignment = { horizontal: i === 1 ? 'left' : 'center', vertical: 'middle' }; if (n === 2) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF002060' } }; else if (c.value === 'R') c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBDE2F3' } }; } });
  return w.xlsx.writeBuffer();
}
