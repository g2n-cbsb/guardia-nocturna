# Guardia Nocturna — Historial y diseño

Documento de referencia para retomar o modificar la app. **Empieza leyendo este archivo.**

- **App en línea:** https://g2n-cbsb.github.io/guardia-nocturna/ (GitHub Pages, rama `main`)
- **Repositorio:** `g2n-cbsb/guardia-nocturna`; `urac-cbsb` es colaboradora, porque Claude trabaja con esa cuenta
- **Firebase:** proyecto `guardia-nocturna-g2n`, plan Spark (sin costo), Firestore en `southamerica-west1` (ubicación por confirmar)
- **Especificación:** documento "Análisis y prompt maestro v2" (10-11-2026)

## 1. Para qué sirve
Reemplaza a asistenciag2n.netlify.app: reservas de cama, dotación, conductores, reemplazos, despachos, cuartelero, estadísticas e informes. La app anterior sigue funcionando hasta el cambio definitivo.

## 2. Perfiles
| Perfil | Ingreso | Qué hace hoy (fase 1) |
| --- | --- | --- |
| Bombero | Solo clave personal (6 o más caracteres, sin distinguir mayúsculas) | Ve su ficha |
| Administrador | Correo confirmado y contraseña | Nómina, claves, Configuración, otros Administradores |

- El primer Administrador se registra una sola vez. Los demás entran por invitación.
- Un Administrador no puede quitarse a sí mismo: siempre queda uno.
- Un bombero dado de baja pierde el acceso de inmediato, también en la base de datos.

## 3. Reglas y decisiones
- El correo técnico del bombero se deriva de su clave (`nube.js`); no se guarda, y la clave tampoco.
- **Cambio de clave:** se crea una cuenta nueva y se borra el vínculo de la anterior. La cuenta vieja queda sin acceso en Authentication; se puede borrar a mano desde la consola.
- Sesión: se cierra tras 4 minutos sin uso (ajustable; 0 = nunca).
- El bombero no cancela su reserva: pide reemplazo. No hay perfil Oficial de solo lectura.
- Un Honorario siempre tiene obligación 0.
- Lista de bomberos: se ordena por la primera especialidad que tenga en R, C, T, RIT, A, H y luego por antigüedad.
- Importar Excel reconoce por número de registro, nunca elimina y muestra los cambios antes de grabar.
- Bitácora: a los eventos de la especificación se sumaron los de nómina, claves, configuración y administradores.

## 4. Archivos
| Archivo | Contenido |
| --- | --- |
| `index.html`, `styles.css` | Página y estilos |
| `config.js` | Datos públicos de Firebase |
| `app.js` | Arranque, navegación y pantallas |
| `reglas.js` | Reglas de negocio puras |
| `datos.js` | Operaciones sobre la base; toda escritura deja bitácora |
| `nube.js` | Única conexión con Firebase (se agregó a la lista original para poder probar sin internet) |
| `firestore.rules` | Seguridad. Cada cambio se pega en Firebase → Firestore → Reglas → Publicar |
| `demo/nube-demo.js` | Reemplaza a `nube.js` en la demostración; nombres inventados |

## 5. Datos en Firestore
`config/inicial`, `config/general`, `config/firma` (solo Administrador), `cuentas/{uid}`, `invitaciones/{correo}`, `bomberos/{id}`, `bitacora/{id}`, `accesos/{id}`.

## 6. Registro de cambios
| Fecha | Cambio |
| --- | --- |
| 2026-12-23 | Fase 1: ingreso, nómina, claves, importación desde Excel, Configuración, firma y Administradores. Probada con datos simulados. |
| 2026-12-23 | Conexión con el proyecto de Firebase. |

## 7. Pendientes
- Probar `firestore.rules` contra el proyecto real antes de cargar la nómina.
- Escudo de la 2ª Compañía (`assets/escudo.png` tiene por ahora el del Cuerpo de Bomberos).
- Fases 2 (vista Bombero), 3 (panel), 4 (informes) y 5 (migración).
