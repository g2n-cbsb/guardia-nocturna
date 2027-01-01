# Guardia Nocturna — Historial y diseño

Documento de referencia para retomar o modificar la app. **Empieza leyendo este archivo.**

- **App en línea:** https://g2n-cbsb.github.io/guardia-nocturna/ (GitHub Pages, rama `main`)
- **Repositorio:** `g2n-cbsb/guardia-nocturna`; `urac-cbsb` es colaboradora, porque Claude trabaja con esa cuenta
- **Firebase:** proyecto `guardia-nocturna-g2n`, plan Spark (sin costo), Firestore en `southamerica-west1` (ubicación por confirmar)
- **Especificación:** documento "Análisis y prompt maestro v2" (10-11-2026)

## 1. Para qué sirve
Reemplaza a asistenciag2n.netlify.app: reservas de cama, dotación, conductores, reemplazos, despachos, cuartelero, estadísticas e informes. La app anterior sigue funcionando hasta el cambio definitivo.

## 2. Perfiles
| Perfil | Ingreso | Qué hace hoy (fase 3) |
| --- | --- | --- |
| Bombero | Solo clave personal (6 o más caracteres, sin distinguir mayúsculas) | Calendario, reserva de cama, dotación, unidades, reemplazos y despachos |
| Administrador | Correo confirmado y contraseña | Resumen del día, Calendario, Cuartelero, Despachos, Bomberos, Estadísticas, Bitácora y Configuración |

- El primer Administrador se registra una sola vez. Los demás entran por invitación.
- Un Administrador no puede quitarse a sí mismo: siempre queda uno.
- Un bombero dado de baja pierde el acceso de inmediato, también en la base de datos.

## 3. Reglas y decisiones
- El correo técnico del bombero se deriva de su clave (`nube.js`); no se guarda, y la clave tampoco.
- **Cambio de clave:** se crea una cuenta nueva y se borra el vínculo de la anterior. La cuenta vieja queda sin acceso en Authentication; se puede borrar a mano desde la consola.
- Sesión: se cierra tras 4 minutos sin uso (ajustable; 0 = nunca).
- El bombero no cancela su reserva: pide reemplazo. No hay perfil Oficial de solo lectura.
- Un Honorario y un Postulante siempre tienen obligación 0. La obligación puede ser cualquier número de 0 a 31 (hay reducciones autorizadas); en el informe, quien tiene una reducción por excepción sigue en el grupo de 8 (decidido el 23-12-2026; hoy es el caso de una obligación de 5).
- Calidad: Operativo, Inicial o Postulante, en ese orden de jerarquía. Inicial y Postulante comparten el tope por noche (1, ajustable) y nunca quedan a cargo.
- Lista de bomberos: se ordena por la primera especialidad que tenga en R, C, T, RIT, A, H y luego por antigüedad.
- Importar Excel reconoce por número de registro, nunca elimina y muestra los cambios antes de grabar.
- Bitácora: a los eventos de la especificación se sumaron los de nómina, claves, configuración y administradores.

**Noches (fase 2)**
- **Fechas (decidido por el usuario el 24-12-2026). Ante cualquier duda de fechas, preguntarle antes de programar.**
  - El calendario muestra el día en que la persona se anota. Para todo conteo (avance del bombero, mensajes, Guardián Permanente, Estadísticas e informes) vale la fecha real, el día siguiente: la guardia del 24 cuenta como 25, y la del 31 de enero cuenta para febrero.
  - Una guardia queda hecha a las 00:00 del día siguiente al que se anotó.
  - De madrugada la app sigue mostrando la guardia en curso, hasta que termina (09:00 o 10:00).
  - Un despacho lleva en el informe la fecha en que ocurrió: a las 23:50 del 24, fecha 24; a las 02:10, fecha 25.
  - Nadie puede anotarse después de las 00:00 (solo el Administrador lo anota). Un conductor ya anotado sí puede poner su unidad en servicio hasta que termina la guardia (decidido el 25-12-2026).
  - El horario de 01:00 a 10:00 es de las guardias marcadas viernes y sábado en el calendario.
- La fecha es la del día en que empieza la guardia, guardada como texto. La hora es siempre la de Chile, aunque el teléfono tenga otra zona.
- Cada noche es **un solo documento** (`noches/{fecha}`) con todos los anotados. Reemplaza a la colección `reservas` de la especificación: así una reserva y su cupo se graban juntos y dos personas no pueden tomar la última cama. El historial queda en la bitácora.
- Cuenta mensual: "hechas" son las noches ya pasadas; "por anotar" es la obligación menos todas las anotadas del mes.
- El aviso rojo "Riesgo alto" se eliminó a pedido del usuario; el avance del mes muestra hechas, reservadas y por reservar.
- Al cumplir la obligación o llegar a Guardián aparece un festejo con emojis, una vez por mes y por teléfono, de 5,5 segundos. Se quitaron las franjas fijas.
- El listado de la noche muestra primero a quien está a cargo y luego por antigüedad (número de registro). Quién queda a cargo se decide por mando.
- Horario de la guardia (`horario` en `reglas.js`), según la noche en que empieza: domingo a jueves de 00:00 a 09:00; viernes y sábado de 01:00 a 10:00. El retiro anticipado se elige dentro de ese rango; solo lo controla la app.
- Bombero a cargo: un oficial va antes que un bombero más antiguo (confirmado el 23-12-2026). En pantalla dice "Se retira a las…"; en los datos sigue siendo `tipo: Parcial`.
- Guardián Permanente: el mensaje informa el beneficio de cuota de guardián (`CUOTA_GUARDIAN` en `app.js`).
- Fotos: `fotos/{bomberoId}`, 320 px; las sube solo el Administrador desde la ficha y las ve cualquiera con acceso. `bomberos.foto` guarda la versión. No van en el respaldo.
- Diseño: barra azul marino con línea roja, calendario con el formato de la app anterior, y nombre corto ("Bastian GALAZ R.") en la barra y en Bombero a cargo.
- Un conductor puede llevar las dos unidades (desde el 24-12-2026). Al confirmar una no queda a cargo. El Administrador marca o desmarca unidades solo desde la persona, en el tablero o la dotación.
- Si acepta un reemplazo alguien ya anotado, conserva su lugar y la noche le cuenta a quien lo pidió (`por`). Si quien sale conducía, su unidad queda libre.
- Las reglas de la base usan una holgura de hasta 1 hora por el cambio de horario; la app aplica la hora exacta.
- La base exige que quien registra despachos esté anotado esa noche y sin unidad. Que sea justo el Bombero a Cargo lo controla la app, y la bitácora guarda quién lo hizo.

**Panel Administrador (fase 3)**
- Puede editar cualquier fecha. Al anotar, los topes son solo aviso; el duplicado sí se rechaza. Quitar exige motivo.
- Externo: vive solo dentro de su noche (`gente[ext_…].ext`), respeta camas, puede conducir, nunca queda a cargo ni cuenta en asistencia.
- Bombero a cargo: siempre automático (se quitó la opción manual; `aCargoManual` queda en los datos sin uso). Si quien está a cargo toma una unidad, pasa al siguiente.
- Editar noche es un tablero de camas por dormitorio: cama libre anota, persona cambia o quita. El Cuartelero se marca solo en su pestaña.
- Se quitó el cuadro de respaldo de Resumen. La función sigue en `datos.js` (`respaldo`).
- Los llamados se envían al guardarlos; no hay borradores. "Sin enviar" solo aparece si se cortó la conexión entre crear y enviar. La cantidad de dotación no incluye al OBAC.
- No se puede eliminar de la nómina a quien está anotado desde hoy en adelante (en el mes cargado).
- El respaldo JSON incluye todo menos cuentas, firma y timbre.
- La fase 3 no cambió `firestore.rules`.

## 4. Archivos
| Archivo | Contenido |
| --- | --- |
| `index.html`, `styles.css` | Página y estilos |
| `config.js` | Datos públicos de Firebase |
| `app.js` | Arranque, navegación y pantallas |
| `reglas.js` | Reglas de negocio puras |
| `datos.js` | Operaciones sobre la base; toda escritura deja bitácora |
| `informes.js` | Informe mensual (PDF) y asistencia por fechas (PDF y Excel) |
| `nube.js` | Única conexión con Firebase (se agregó a la lista original para poder probar sin internet) |
| `firestore.rules` | Seguridad. Cada cambio se pega en Firebase → Firestore → Reglas → Publicar |
| `demo/simulador-reglas.js` | Intérprete de `firestore.rules` para probar la seguridad sin conexión |
| `demo/nube-demo.js` | Reemplaza a `nube.js` en la demostración; nombres inventados |

## 5. Datos en Firestore
`config/inicial`, `config/general`, `config/firma` (solo Administrador), `cuentas/{uid}`, `invitaciones/{correo}`, `bomberos/{id}`, `fotos/{id}`, `noches/{fecha}`, `solicitudes/{fecha_origen_destino}`, `despachos/{id}`, `bitacora/{id}`, `accesos/{id}`.

## 6. Registro de cambios
| Fecha | Cambio |
| --- | --- |
| 2026-12-23 | Fase 1: ingreso, nómina, claves, importación desde Excel, Configuración, firma y Administradores. Probada con datos simulados. |
| 2026-12-23 | Conexión con el proyecto de Firebase. |
| 2026-12-23 | Fase 2: calendario, reservas, dotación, Bombero a Cargo, unidades, reemplazos y despachos. Hay que publicar las reglas nuevas. |
| 2026-12-23 | Calidad Postulante, obligación libre y solo Operativos a cargo. |
| 2026-12-23 | Rediseño de la vista Bombero. |
| 2026-12-23 | Escudo de la 2ª Compañía; Postulantes sin obligación. |
| 2026-12-23 | Fase 3: panel del Administrador. |
| 2026-12-23 | Fotos, festejo, nueva ficha de la noche y cuadro "¿No podrás asistir?". **Reglas nuevas** (fotos). |
| 2026-12-23 | Vista Bombero más compacta: sin línea roja ni camas en el calendario; despachos dentro de la ficha de la noche; reemplazos solo bajo el calendario; "Conductor" solo a quien puso una unidad en servicio. |
| 2026-12-23 | Selector de hora de retiro, solicitud de reemplazo por fechas, panel compacto con fotos, tablero de camas y vista previa de mensajes. |
| 2026-12-23 | Hora de retiro según el horario de cada noche. |
| 2026-12-23 | Ver guardia solo muestra fecha, estado propio y dotación; Despachos pasa bajo Bombero a cargo; los llamados se envían al guardar, sin borrador. |
| 2026-12-23 | Cargar claves desde Excel (Bomberos → Cargar claves). El archivo no sale del equipo y no se guarda. |
| 2026-12-24 | Un conductor para ambas unidades. **Reglas nuevas.** Resumen: unidades solo para ver y camas en una franja. |
| 2026-12-24 | Fase 4: informes mensual y por fechas. |
| 2026-12-24 | Una sola regla de fechas en toda la app: se cuenta con el día siguiente. |
| 2026-12-25 | El conductor puede poner su unidad en servicio de madrugada. **Reglas nuevas.** |
| 2026-12-25 | Reemplazos: un solo botón bajo Bombero a cargo; adentro se pide, se responde y se ven las respuestas. Íconos de línea en vez de emojis. |
| 2026-12-25 | Ver guardia: A Cargo o la calidad junto al nombre y las especialidades debajo. Reemplazos: solo noches que aún se pueden pedir. |
| 2026-12-25 | Administrador: secciones en un botón Menú junto a Salir; sin Volver a hoy (se vuelve con el calendario o con Menú, Resumen); cabecera del Resumen más compacta. |
| 2026-12-25 | Resumen sin el detalle de camas (sigue en Reservas y en Editar noche). Mensajes animados pasa a ser una opción del Menú. |
| 2026-12-25 | Los nombres caben siempre en una línea: la letra se achica si hace falta. |
| 2026-12-26 | Resumen sin el cuadro Bombero a cargo (se ve en la dotación). La sección Reservas pasa a llamarse Calendario; ahí se edita cada noche. |
| 2026-12-26 | Resumen: unidades sin foto. Dotación: bajo el nombre van cargo, retiro y reemplazo; a la derecha, Conductor, A Cargo o calidad y las especialidades, sin huecos. |
| 2026-12-26 | Si el Administrador vuelve a anotar a quien consiguió reemplazo, el reemplazo se deshace: quien entró a cubrirlo sale, quien ya estaba anotado se queda con su propia guardia, y se borran las solicitudes. |
| 2026-12-26 | **Tercer perfil: Teniente Tercero. Reglas nuevas.** Entra con su correo, por invitación del Administrador, desde que la acepta. Maneja Calendario, Cuartelero y despachos de cualquier fecha; no elimina despachos. Ve Resumen, Bomberos (solo ficha), Estadísticas, Informes y Bitácora. Sin Configuración. |
| 2026-12-26 | Lo que hace el Administrador se registra en `bitacora_admin`, que solo él puede leer. El Teniente Tercero ve el resto. |
| 2026-12-26 | `reglas.html`: página con un botón que copia `firestore.rules` completo, para pegarlo en Firebase sin que se corte. |
| 2026-12-26 | **Reglas nuevas.** Teniente Tercero: agrega y ve despachos, pero solo el Administrador los edita, envía o elimina; ya no ve la Bitácora. Arriba dice solo el perfil. Estadísticas queda solo con Avance de guardias del mes (sin CSV, cuadros, camas por noche ni lista de Iniciales). |
| 2026-12-26 | **Reglas nuevas.** "Correo desconocido" al ingresar, crear cuenta o recuperar con un correo sin acceso ni invitación. Usa `correos/{huella}`, que la app del Administrador mantiene al día. Ver guardia: sin etiqueta para Operativo; Inicial y Postulante con el mismo estilo que A Cargo. |
| 2026-12-26 | Escudo de la Guardia Nocturna (transparente) en portada, encabezado e ícono. El informe conserva el de la Segunda Compañía. |
| 2026-12-26 | La app se actualiza sola: compara `version.txt` al abrir y al volver a ella. **Antes de cada commit hay que correr `./version.sh`** (hay un hook local que lo hace; en un clon nuevo hay que crearlo). |
| 2026-12-26 | Al pegar el enlace en WhatsApp sale el escudo (`assets/vista-enlace.jpg`). |
| 2026-12-26 | Se puede instalar en el teléfono (`manifest.webmanifest`). |
| 2027-01-01 | Nombres de especialidades: Rescatista Vehicular, Rescatista Urbano, Operador Forestal, Rescatista Agreste, Rescatista con Cuerdas y Rescatista Técnico (la T). |

## 7. Pendientes
- Probar la fase 2 en el proyecto real con bomberos inventados.
- Confirmar la ubicación de Firestore.
- Informes: comparar con un informe real anterior y ajustar el formato. Falta el texto de introducción (Orden del Día N°062/2025).
- Informes, reglas: firma quien tenga el cargo Teniente 3° en la nómina; la imagen solo se usa si es de esa persona. "R" marca tanto a quien cubrió un reemplazo como a quien se le cuenta la noche hecha por otro ya anotado. Solo cuentan noches terminadas.
- Puesta en marcha: se parte en limpio el 1 de enero de 2027, sin migrar historial (decidido el 23-12-2026). Diciembre se cierra en la app anterior.
