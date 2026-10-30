# Verificación de reparación — OpiCar

Fecha local: 29 de octubre de 2026. Alcance: copia de trabajo actual, conservando los cambios que ya existían. Se reparó el entorno local y, con autorización del usuario, se actualizó el Supabase remoto tras respaldarlo y ensayar la migración. No se publicó una aplicación en tiendas.

## Resultado

El entorno de desarrollo funciona con Supabase en Docker, sin contratar un plan de pago ni consumir generación de IA. Se importaron **81.611 variantes del SII 2026**, agrupadas en **3.984 identidades de modelo SII**. También se recuperaron las fotos existentes para **43.859 variantes** desde la copia remota. El servidor remoto conserva sus **82.034 variantes y 3.987 modelos SII**. Los nombres técnicos y sus equivalencias requieren revisión editorial; estos conteos no certifican nombres comerciales distintos.

De los 27 hallazgos originales, **24 quedaron corregidos en su alcance de desarrollo y tres siguen parcialmente resueltos**: rotación de la clave de Gemini, dependencias sin parche compatible y atribución de fotografías históricas. Los cambios de seguridad SQL están **aplicados y verificados tanto en local como en el Supabase remoto**. Esto no sustituye una revisión de producción ni una prueba de carga.

## Servicios comprobados

| Servicio | Resultado | Alcance de la prueba |
| --- | --- | --- |
| Supabase local: Auth | Funciona | Registro, acceso con contraseña, perfil y verificación OTP |
| Supabase local: PostgreSQL/PostgREST | Funciona | Catálogo completo, filtros, reseñas, favoritos, paquetes, likes y reportes |
| Supabase local: Storage | Funciona | Subir y eliminar un avatar; otro usuario no puede sobrescribirlo |
| Supabase remoto | Actualizado y probado | Auth 200, REST 206, Storage 200; catálogo, reseñas, favoritos, paquetes, likes, permisos, OTP y avatares verificados |
| Cloudinary | Responde correctamente | Ping administrativo y descarga de una imagen ya existente; no se subieron imágenes |
| Wikimedia Commons | Responde correctamente | Consulta pública de la API |
| Gemini | Credencial aceptada | Listado de modelos; no se llamó a generación |
| Función de resúmenes local y remota | Desactivada correctamente | HTTP 503 al solicitar generación; remoto rechaza JWT inválido con 401. Cero generación |
| Google OAuth | Habilitado en remoto; login real pendiente | Auth informa Google habilitado en remoto. El proveedor está desactivado en local; no se probó el retorno de Google |

El usuario reactivó el proyecto y completó el acceso administrativo. Se respaldaron el esquema público y nueve tablas, y se ensayó la migración sobre una copia local de los datos. La actualización remota se ejecutó como una sentencia atómica con comprobaciones de conservación; quedaron registradas las diez migraciones. Las huellas antes y después de migrar y probar son idénticas para las columnas originales respaldadas. Se conservan dos perfiles, tres cuentas Auth, cinco reseñas, 231 resúmenes, 481 entradas de revisión y el avatar existente. Las cuentas y vehículos desechables de las pruebas se eliminaron. La copia privada está fuera del repositorio y no incluye una copia completa de Auth ni los archivos de Storage.

## Validación ejecutada

- **17 pruebas de regresión**: fallos de guardado, privacidad de paquetes, likes, favoritos, paginación, propagación de errores, caché y contenido de resúmenes.
- **19 casos de integración repetidos en local y remoto**, todos aprobados: cada ejecución TAP informa 20/20 al contar también la prueba contenedora. Cubren Auth, PostgreSQL, RPC, RLS y Storage; incluyen administrador protegido, contadores, reseña única por modelo, presupuesto de IA, OTP y conservación de reseñas al corregir o fusionar modelos.
- TypeScript y lint sin errores. Los 56 archivos Python revisados se analizaron sin errores de sintaxis.
- Expo Doctor: **21/21 comprobaciones aprobadas**. Dependencias alineadas con SDK 57 y retiradas las dos dependencias directas que Expo desaconsejaba.
- Exportación de web y bundle Android completada. No equivale a compilar, firmar o publicar un APK/AAB.
- Navegador a tamaño de teléfono: búsqueda de Yaris, variantes y años, registro, favorito, publicación, edición y eliminación de reseña con confirmación visible; actualización de los contadores del perfil.
- Emulador Android Pixel 8 con Expo Go: arranque, acceso al catálogo, apertura de ficha y retorno mediante el botón de retroceso. Capturas en `evidence/android-home.png`, `android-catalog.png` y `android-detail.png`.
- Paquetes en navegador: creación privada con dos vehículos, persistencia tras recarga y edición confirmada. La base confirmó `is_public=false` y la lista Comunidad no mostró ese paquete. Se limpió la cuenta local desechable de QA.
- Los dos bundles exportados se revisaron contra las claves privadas configuradas: no contienen la clave de Gemini, la clave service_role ni el secreto de Cloudinary.
- El workflow de GitHub Actions está preparado. No se ejecutó en GitHub y no se realizó ninguna publicación.

Tras optimizar las consultas con datos reales, los siete casos de catálogo medidos terminaron entre **67 y 311 ms** en local. En remoto, la primera consulta general tardó **3.052 ms**, y las seis siguientes entre **316 y 733 ms**, incluyendo la red. No son una garantía de capacidad en producción ni una prueba de carga de usuarios concurrentes. La evidencia incluye filtros combinados que antes agotaban el tiempo de consulta.

## Estado de los hallazgos originales

Las referencias de líneas del informe inicial describen la versión anterior. Esta tabla y `hallazgos.json` registran el estado posterior.

| ID | Estado | Corrección y comprobación |
| --- | --- | --- |
| AUD-01 | Corregido | Permisos de columnas protegen is_admin; intentos rechazados en integración local y remota. |
| AUD-02 | Parcial | Clave eliminada de la app y de variables públicas; Edge Function con generación desactivada. Pendiente rotar la clave previamente expuesta. |
| AUD-03 | Corregido | Resúmenes de sólo lectura para clientes; escrituras reservadas a service_role. Verificado en local y remoto. |
| AUD-04 | Corregido | Migraciones completas; entorno local reconstruido y esquema remoto actualizado, respaldado y probado. |
| AUD-05 | Corregido | TypeScript pasa sin errores. |
| AUD-06 | Corregido | Agrupación, conteo y paginación en PostgreSQL sobre 81.611 variantes y 3.984 modelos SII; prueba adicional con 2.105 modelos. |
| AUD-07 | Corregido | Filtro year aplicado y comprobado con resultados positivos y negativos. |
| AUD-08 | Corregido | Consulta de variantes por model_id estable, independiente del nombre visible; búsquedas por nombre son exactas y nunca sustituyen otro modelo. |
| AUD-09 | Corregido | Crear, editar y borrar confirman respuesta y filas afectadas del servidor; rechazos comprobados. |
| AUD-10 | Corregido | Eliminada la caché compartida de paquetes; permisos RLS y filtro de visibilidad comprobados con dos cuentas. |
| AUD-11 | Corregido | Operaciones atómicas de likes con estado real del servidor; contadores protegidos y comprobados. |
| AUD-12 | Corregido | Favoritos confirmados por RPC; fallos propagados y revertidos en UI. |
| AUD-13 | Corregido | Modal recibe propiedades correctas; publicación, edición y confirmación de borrado comprobadas en navegador. |
| AUD-14 | Corregido | Huella del contenido y trigger de invalidación de resúmenes al modificar reseñas. |
| AUD-15 | Corregido | Respaldo identificado como ficha SII, sin cilindrada, transmisión o fiabilidad inventadas; datos de paquetes también corregidos. |
| AUD-16 | Corregido | Paginación de variantes, reseñas, likes, favoritos y créditos; rankings y agregados consultados en servidor. |
| AUD-17 | Corregido | Scripts de raíz corregidos; lint y exportaciones web/Android funcionan, sin Turbo para una sola app. |
| AUD-18 | Corregido | Eliminados logs de correo, OTP y resultados de autenticación. |
| AUD-19 | Corregido | Restricción única usuario/modelo y protección de contadores comprobadas en local y remoto, incluso entre variantes distintas. |
| AUD-20 | Corregido | Servicios propagan fallos; catálogo ofrece error y reintento; confirmaciones compartidas funcionan en web y móvil. |
| AUD-21 | Corregido | Eventos de datos invalidan catálogo y refrescan inicio/perfil/paquetes; contadores de perfil comprobados tras cambios de reseñas y favoritos. |
| AUD-22 | Parcial | Parches compatibles: 19 a 8 avisos, sin críticos ni moderados. Persisten deepmerge y zod en herramientas de Expo; no forzar Expo 51 ni Zod 4 sobre una dependencia 3.x. |
| AUD-23 | Corregido | Roles y nombres accesibles añadidos a botones esenciales, estrellas, navegación, favoritos y controles de iconos; acciones separadas para evitar botones anidados. |
| AUD-24 | Parcial | Publicación conserva autor/fuente/licencia/enlace/cambios y rechaza atribuciones incompletas; UI no inventa licencias. Fotografías históricas aún requieren revisión. |
| AUD-25 | Corregido | Suite mantenida en tests/; integración ejecutada contra Supabase local y remoto. Workflow de GitHub preparado, todavía no ejecutado allí. |
| AUD-26 | Corregido | Documentos de fases identificados como planificación histórica; README e informe de verificación describen el estado actual. |
| AUD-27 | Corregido | README, ejemplos de entorno, manifiesto Python y herramientas locales reproducibles. Configuración de tiendas y firma se difiere hasta preparar publicación. |

## Fallos adicionales detectados al ejecutar la app

Se corrigieron el orden condicional de hooks del carrusel, la configuración de tema oscuro en web, el uso de BackHandler en web, controles anidados al añadir accesibilidad y tiempos excesivos de las consultas del catálogo completo y de filtros combinados. El selector de paquetes usa las marcas reales del catálogo, evitando diferencias como Kia/Kia Motors; la confirmación de un paquete privado ya no anuncia una publicación en Comunidad. Las fichas construidas para paquetes tampoco asignan años, combustible o cilindrada ficticios cuando falta información. Al corregir el modelo de una variante, sus reseñas ahora siguen asociadas al modelo correcto; si una fusión duplicaría una opinión del mismo usuario, la operación se rechaza completa y conserva ambas reseñas. Los dos casos están cubiertos por integración local y remota.

## Pendientes concretos

1. Rotar la clave de Gemini que antes estuvo expuesta en el cliente. El código ya no la distribuye, pero retirar una clave del código no revoca copias anteriores. Hace falta acceso administrativo al proveedor.
2. Revisar las ocho alertas restantes de npm: cinco bajas y tres altas por dependencias de herramientas de Expo. Las causas de fondo son `deepmerge` y `zod`. No hay versión corregida de deepmerge en la línea disponible; Expo CLI sigue requiriendo Zod 3. No se forzó un cambio de API ni la bajada de SDK sugerida por `npm audit fix --force`.
3. Configurar Google OAuth y probar su retorno en una compilación de desarrollo cuando se decida usar ese proveedor. El correo local funciona sin él.
4. Recuperar autor, fuente y licencia de imágenes históricas antes de publicarlas. El caché de 375 entradas no permite reconstruir esos datos con certeza. La nueva herramienta conserva los metadatos y bloquea nuevas publicaciones incompletas.
5. Antes del lanzamiento: validación en dispositivos físicos e iOS, firma, identificadores definitivos y configuración de tiendas. Las pruebas actuales no certifican una aplicación lista para producción.

## Evidencia y reproducción

Los resultados están en `evidence/remote-schema-after.json`, `remote-backup-summary.json`, `local-photos-recovered.json`, `bundle-secrets-after.json`, `evidence/services-before.json`, `services-after.json`, `services-remote-after.json`, `ai-disabled.json`, `catalog-after.json`, `unit.tap`, `integration.tap`, `typecheck-after.txt`, `lint-after.txt`, `expo-check-after.txt`, `expo-doctor-after.txt`, `build-after.txt` y `npm-audit-after.json`.

La suite actual vive en `tests/`. `reproduce.cjs` y los resultados anteriores se conservan como evidencia histórica; sus mocks describen la arquitectura reemplazada.

El procedimiento de instalación, arranque, importación y pruebas está en el `README.md` raíz. Se conservó una copia de los archivos previos a la reparación fuera del repositorio, en el directorio temporal local `opicar-before-repairs-20261029-203721`. No se creó un commit ni se enviaron cambios a un repositorio remoto.

La autorización de la CLI se completó en la terminal y las operaciones remotas se realizaron mediante CLI y API. La evidencia remota final está en `evidence/integration-remote.tap`, `remote-upgrade-rehearsal.json`, `remote-upgrade-verification.json`, `remote-preservation.json`, `catalog-remote-after.json` y `ai-disabled-remote.json`. Los archivos de diagnóstico anteriores conservan el estado previo a la migración.
