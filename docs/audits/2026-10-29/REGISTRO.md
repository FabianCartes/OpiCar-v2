# Registro de hallazgos — OpiCar

> Este documento conserva la auditoría inicial. Los estados posteriores a la reparación y los pendientes vigentes están en [VERIFICACION.md](VERIFICACION.md) y `hallazgos.json`.

Fecha: 29 de octubre de 2026 (America/Santiago). Estado revisado: árbol de trabajo local sobre `e32ce45`, incluidos cambios sin commit.

**27 hallazgos abiertos: 1 crítico, 11 altos, 14 medios y 1 bajo.**

Son hallazgos de código, riesgos y brechas de entrega, no 27 incidentes de producción. Los permisos desplegados no pudieron verificarse porque el hostname de Supabase respondió ENOTFOUND. No se explotaron vulnerabilidades ni se escribieron datos reales.

P0: atender primero, antes de exponer el servicio. P1: bloqueo importante de seguridad, integridad o entrega. P2: defecto o deuda relevante. P3: mejora de mantenimiento. La prioridad es una valoración del proyecto, no un puntaje CVSS.

| ID | Prioridad | Área | Hallazgo |
|---|---|---|---|
| [AUD-01](#aud-01) | P0 · Crítica | Seguridad | El propietario de un perfil puede asignarse permisos de administrador |
| [AUD-02](#aud-02) | P1 · Alta | Seguridad | La clave de Gemini se configura como pública y se usa desde el cliente |
| [AUD-03](#aud-03) | P1 · Alta | Seguridad | La política de resúmenes IA permite escrituras sin limitar el rol |
| [AUD-04](#aud-04) | P1 · Alta | Base de datos | El esquema versionado no permite reconstruir el backend que usa la app |
| [AUD-05](#aud-05) | P1 · Alta | Compilación y tipos | Typecheck falla con 12 errores |
| [AUD-06](#aud-06) | P1 · Alta | Catálogo | El catálogo agrupa y pagina una fracción truncada de las variantes |
| [AUD-07](#aud-07) | P2 · Media | Catálogo | El parámetro year es aceptado pero no se aplica |
| [AUD-08](#aud-08) | P2 · Media | Identidad de modelos | Un nombre comercial transformado puede dejar la ficha sin variantes |
| [AUD-09](#aud-09) | P1 · Alta | Persistencia de paquetes | Las operaciones de paquetes anuncian éxito cuando Supabase las rechaza |
| [AUD-10](#aud-10) | P2 · Media | Aislamiento local | La caché local de paquetes privados se comparte entre usuarios |
| [AUD-11](#aud-11) | P2 · Media | Likes de paquetes | El toggle de likes usa el estado local en lugar del estado leído del servidor |
| [AUD-12](#aud-12) | P1 · Alta | Favoritos | Un favorito aceptado localmente se pierde al refrescar |
| [AUD-13](#aud-13) | P1 · Alta | Reseñas | La confirmación de borrado y las validaciones de reseña no se muestran |
| [AUD-14](#aud-14) | P2 · Media | Caché IA | Editar reseñas no invalida el resumen de IA |
| [AUD-15](#aud-15) | P2 · Media | Calidad de información | El respaldo de IA inventa datos y se presenta como resumen inteligente |
| [AUD-16](#aud-16) | P2 · Media | Escalabilidad e integridad | Rankings, reseñas, variantes y créditos usan consultas sin paginar |
| [AUD-17](#aud-17) | P1 · Alta | Herramientas de calidad | Los comandos de lint y build de la raíz están rotos |
| [AUD-18](#aud-18) | P1 · Alta | Seguridad y privacidad | Los logs de autenticación incluyen el código OTP y el correo |
| [AUD-19](#aud-19) | P2 · Media | Integridad y abuso | La regla de una reseña por usuario y modelo no está impuesta en la base |
| [AUD-20](#aud-20) | P2 · Media | Manejo de errores | Los fallos se confunden con listas vacías y algunas alertas son inoperantes en web |
| [AUD-21](#aud-21) | P2 · Media | Consistencia de interfaz | Inicio, catálogo y perfil conservan datos obsoletos tras editar reseñas |
| [AUD-22](#aud-22) | P1 · Alta | Dependencias | npm reporta 19 paquetes afectados, incluido shell-quote crítico |
| [AUD-23](#aud-23) | P2 · Media | Accesibilidad | Controles esenciales basados en iconos carecen de nombre accesible |
| [AUD-24](#aud-24) | P2 · Media | Trazabilidad de imágenes | Se pierde la fuente y licencia específica al publicar imágenes |
| [AUD-25](#aud-25) | P2 · Media | Control de calidad | No existe una suite de aplicación ni una integración continua de validación |
| [AUD-26](#aud-26) | P3 · Baja | Documentación | La documentación de estado mezcla planes pendientes con funciones implementadas |
| [AUD-27](#aud-27) | P2 · Media | Reproducibilidad | Faltan instrucciones y manifiestos para reproducir el entorno completo |

<a id="aud-01"></a>
## AUD-01 — El propietario de un perfil puede asignarse permisos de administrador

**P0 · Crítica · Abierto · Seguridad.**

**Validación:** Confirmado en el SQL; explotación remota no realizada.

**Ubicación:** [supabase/schema.sql:62](<C:/Users/fabia/Desktop/OpiCar-v2/supabase/schema.sql:62>), [supabase/schema.sql:74](<C:/Users/fabia/Desktop/OpiCar-v2/supabase/schema.sql:74>), [supabase/schema.sql:129](<C:/Users/fabia/Desktop/OpiCar-v2/supabase/schema.sql:129>).

**Problema:** is_admin está en profiles y las políticas de INSERT/UPDATE solo verifican el id del propietario. No se versiona ninguna restricción de columnas ni trigger que impida cambiar is_admin.

**Consecuencia:** Con los grants habituales de Supabase, un usuario puede promover su propio perfil y acceder a las operaciones de moderación que confían en esa columna.

**Reproducción / evidencia:** En una base de staging creada con este SQL, autenticar un usuario normal e intentar actualizar únicamente su propio is_admin a true. No se ejecutó esta escritura en el backend real.

**Corrección propuesta:** Proteger los roles en una tabla administrada por el servidor o restringir las columnas editables y validar el rol en una operación privilegiada.

**Criterio de cierre:** Un usuario normal no puede insertar ni actualizar is_admin; las pruebas RLS cubren anónimo, propietario, otro usuario y administrador.

<a id="aud-02"></a>
## AUD-02 — La clave de Gemini se configura como pública y se usa desde el cliente

**P1 · Alta · Abierto · Seguridad.**

**Validación:** Confirmado en código, configuración y export Android/web con marcador ficticio; sin revelar valores reales.

**Ubicación:** [apps/mobile/src/services/geminiService.ts:4](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/geminiService.ts:4>), [apps/mobile/src/services/geminiService.ts:87](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/geminiService.ts:87>).

**Problema:** La app referencia EXPO_PUBLIC_GEMINI_API_KEY y llama directamente a generateContent. Se verificó que la variable está configurada con un valor no vacío, sin imprimirlo.

**Consecuencia:** La credencial queda incorporada al bundle distribuido. Terceros podrían extraerla y consumir su cuota si las restricciones externas de la clave no lo impiden.

**Reproducción / evidencia:** Inspeccionar la referencia estática EXPO_PUBLIC y el fetch. Expo documenta que estas variables son visibles en texto en la aplicación compilada. El export con AUDIT_PUBLIC_KEY_MARKER confirmó su presencia tanto en el JavaScript web como en el HBC Android; véase evidence/bundle-check.json.

**Corrección propuesta:** Mover las llamadas a una Edge Function con secreto de servidor, validación de acceso y límites de uso; revisar y rotar la clave expuesta.

**Criterio de cierre:** Los bundles no contienen una clave de Gemini utilizable y la generación solo funciona mediante el servidor protegido.

<a id="aud-03"></a>
## AUD-03 — La política de resúmenes IA permite escrituras sin limitar el rol

**P1 · Alta · Abierto · Seguridad.**

**Validación:** Confirmado en SQL; grants desplegados no verificados.

**Ubicación:** [supabase/schema.sql:249](<C:/Users/fabia/Desktop/OpiCar-v2/supabase/schema.sql:249>), [supabase/schema.sql:254](<C:/Users/fabia/Desktop/OpiCar-v2/supabase/schema.sql:254>).

**Problema:** La política llamada 'Usuarios autenticados pueden guardar resúmenes IA' usa FOR ALL USING (true), sin TO authenticated ni comprobación de identidad. El nombre de una política no restringe su alcance.

**Consecuencia:** Todo rol con grants de escritura sobre la tabla pasa esa política; con los grants habituales, incluso un visitante podría insertar, alterar o eliminar resúmenes públicos.

**Reproducción / evidencia:** En staging, comprobar INSERT/UPDATE/DELETE con los roles anon y authenticated. En esta auditoría solo se inspeccionó la definición.

**Corrección propuesta:** Conservar lectura pública y reservar las escrituras al backend que genera el resumen; validar también el esquema de pros, cons y verdict.

**Criterio de cierre:** La matriz RLS rechaza escrituras de anónimos y usuarios normales y permite únicamente el flujo de servidor.

<a id="aud-04"></a>
## AUD-04 — El esquema versionado no permite reconstruir el backend que usa la app

**P1 · Alta · Abierto · Base de datos.**

**Validación:** Ausencias verificadas en los archivos SQL del repositorio.

**Ubicación:** [supabase/schema.sql:4](<C:/Users/fabia/Desktop/OpiCar-v2/supabase/schema.sql:4>), [apps/mobile/src/services/favoriteService.ts:26](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/favoriteService.ts:26>), [apps/mobile/src/services/packageService.ts:48](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/packageService.ts:48>), [apps/mobile/src/screens/ProfileScreen.tsx:173](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/screens/ProfileScreen.tsx:173>), [vehicle_images_commons.py:10](<C:/Users/fabia/Desktop/OpiCar-v2/vehicle_images_commons.py:10>).

**Problema:** Faltan las definiciones de user_favorites, vehicle_packages, package_likes, increment_package_likes, image_review_queue, las columnas image_url/image_credit y la creación/políticas del bucket avatars. El script de imágenes referencia además un SQL inexistente.

**Consecuencia:** Un entorno nuevo creado con los SQL disponibles no reproduce catálogo con imágenes, favoritos, paquetes ni avatar. Tampoco se pueden auditar sus permisos reales desde Git.

**Reproducción / evidencia:** Comparar las tablas, columnas, RPC y buckets referenciados en código con los dos archivos de supabase/. No se afirma que falten en la instancia remota.

**Corrección propuesta:** Exportar y revisar el esquema real; crear migraciones completas, ordenadas y comprobables, incluyendo Storage y RLS.

**Criterio de cierre:** Una instancia vacía aplica las migraciones y soporta los contratos usados por la aplicación sin pasos SQL manuales no documentados.

<a id="aud-05"></a>
## AUD-05 — Typecheck falla con 12 errores

**P1 · Alta · Abierto · Compilación y tipos.**

**Validación:** Reproducido con TypeScript.

**Ubicación:** [apps/mobile/src/components/CreatePackageModal.tsx:17](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/CreatePackageModal.tsx:17>), [apps/mobile/src/components/CreatePackageModal.tsx:186](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/CreatePackageModal.tsx:186>), [apps/mobile/src/components/PackagesExplorerModal.tsx:97](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/PackagesExplorerModal.tsx:97>), [apps/mobile/src/components/PackagesExplorerModal.tsx:559](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/PackagesExplorerModal.tsx:559>), [apps/mobile/src/components/ReviewFormModal.tsx:256](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/ReviewFormModal.tsx:256>).

**Problema:** Hay un tipo importado desde un módulo que no lo exporta, incompatibilidad con null, llamadas a getPackages inexistente, estados community/public inconsistentes, un handler inexistente y props de alerta incompatibles.

**Consecuencia:** El estado actual no supera la comprobación estricta. Parte de los errores también implica fallos funcionales si se ejecutan esas rutas.

**Reproducción / evidencia:** npm run typecheck --workspace mobile. Salida íntegra en evidence/typecheck.txt. PackagesExplorerModal es principalmente un fallback del perfil: no se presenta su fallo como si fuera el flujo principal de PackagesScreen.

**Corrección propuesta:** Unificar contratos y corregir las referencias; retirar o mantener correctamente el componente de exploración duplicado.

**Criterio de cierre:** Typecheck termina con código 0 sin ocultar los errores con any, ts-ignore o exclusiones de archivos.

<a id="aud-06"></a>
## AUD-06 — El catálogo agrupa y pagina una fracción truncada de las variantes

**P1 · Alta · Abierto · Catálogo.**

**Validación:** Reproducido con el servicio real y datos aislados.

**Ubicación:** [apps/mobile/src/services/vehicleService.ts:221](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/vehicleService.ts:221>), [apps/mobile/src/services/vehicleService.ts:304](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/vehicleService.ts:304>), [apps/mobile/src/services/vehicleService.ts:424](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/vehicleService.ts:424>).

**Problema:** Se descargan como máximo 2.000 filas para la primera página habitual o una búsqueda, y hasta 6.000 en otros casos. Después se agrupan, se cachean y se sirven las páginas de modelos únicamente sobre ese subconjunto.

**Consecuencia:** Desaparecen modelos, años y variantes; hasMore y totalModels pueden indicar que no hay más resultados cuando todavía existen. Los filtros en memoria de transmisión/tracción agravan el recorte.

**Reproducción / evidencia:** Prueba AUD-06: un catálogo sintético con 2.001 modelos devuelve totalModels=2.000. El registro en caché conserva el subconjunto.

**Corrección propuesta:** Agrupar, filtrar y paginar modelos en PostgreSQL/RPC o una tabla de modelos normalizada; calcular un total real y usar un orden estable.

**Criterio de cierre:** Los modelos posteriores a la fila 2.000/6.000 son accesibles y los totales/rangos coinciden con una consulta completa.

<a id="aud-07"></a>
## AUD-07 — El parámetro year es aceptado pero no se aplica

**P2 · Media · Abierto · Catálogo.**

**Validación:** Reproducido en el contrato del servicio.

**Ubicación:** [apps/mobile/src/types/vehicle.ts:105](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/types/vehicle.ts:105>), [apps/mobile/src/services/vehicleService.ts:172](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/vehicleService.ts:172>).

**Problema:** VehicleFilterParams declara year pero getGroupedVehicles no lo extrae, no lo añade al SQL y tampoco lo incluye en la clave de caché.

**Consecuencia:** Un consumidor del servicio obtiene años distintos al solicitado. La interfaz actual de filtros no expone este parámetro, por lo que el defecto es del contrato, no de un selector de año ya visible.

**Reproducción / evidencia:** Prueba AUD-07: solicitar 2025 con una fila 2020 y otra 2025 devuelve los dos modelos.

**Corrección propuesta:** Aplicar el año antes de paginar y añadirlo a la clave de caché, o retirar el parámetro si no forma parte del contrato soportado.

**Criterio de cierre:** La llamada con year solo retorna variantes del año solicitado y no reutiliza una caché de otro año.

<a id="aud-08"></a>
## AUD-08 — Un nombre comercial transformado puede dejar la ficha sin variantes

**P2 · Media · Abierto · Identidad de modelos.**

**Validación:** Reproducido con el servicio y el mapeo reales.

**Ubicación:** [apps/mobile/src/services/vehicleService.ts:374](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/vehicleService.ts:374>), [apps/mobile/src/services/vehicleService.ts:630](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/vehicleService.ts:630>), [apps/mobile/src/utils/vehicleHelpers.ts:212](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/utils/vehicleHelpers.ts:212>).

**Problema:** El catálogo transforma GT3 de Porsche en '911 GT3', pero getModelVariants consulta model ILIKE '%911 GT3%' contra el modelo original 'GT3'. El nombre de presentación se usa como identidad de búsqueda.

**Consecuencia:** La ficha puede perder sus selectores de años/versiones y las reseñas de otras variantes. Otros mapeos tienen el mismo riesgo.

**Reproducción / evidencia:** Prueba AUD-08: agrupar una variante PORSCHE/GT3 y abrir su nombre comercial devuelve cero variantes.

**Corrección propuesta:** Conservar un id de modelo estable y los nombres originales de origen, separados de la etiqueta comercial.

**Criterio de cierre:** Todos los nombres transformados abren el conjunto correcto de variantes y reseñas sin depender de coincidencias por substring.

<a id="aud-09"></a>
## AUD-09 — Las operaciones de paquetes anuncian éxito cuando Supabase las rechaza

**P1 · Alta · Abierto · Persistencia de paquetes.**

**Validación:** Reproducido en crear, editar y eliminar.

**Ubicación:** [apps/mobile/src/services/packageService.ts:224](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/packageService.ts:224>), [apps/mobile/src/services/packageService.ts:253](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/packageService.ts:253>), [apps/mobile/src/services/packageService.ts:329](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/packageService.ts:329>), [apps/mobile/src/services/packageService.ts:362](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/packageService.ts:362>), [apps/mobile/src/components/CreatePackageModal.tsx:294](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/CreatePackageModal.tsx:294>).

**Problema:** createPackage ignora error del insert; updatePackage y deletePackage no comprueban la respuesta. try/catch no captura los errores que Supabase devuelve como {data,error}. Se guarda una copia local y se informa éxito sin una cola durable de sincronización.

**Consecuencia:** El usuario cree que publicó, editó o borró un paquete que sigue distinto en el servidor. El siguiente listado remoto puede hacer desaparecer el cambio.

**Reproducción / evidencia:** Tres pruebas AUD-09 inyectan rechazos de permisos. Crear devuelve error=null; editar y eliminar devuelven éxito.

**Corrección propuesta:** Validar error y filas afectadas; distinguir guardado pendiente de publicado y, si se admite trabajo offline, implementar una cola durable con reintentos y reconciliación.

**Criterio de cierre:** Un rechazo remoto nunca se presenta como publicación confirmada y una operación pendiente se sincroniza o informa su fallo explícitamente.

<a id="aud-10"></a>
## AUD-10 — La caché local de paquetes privados se comparte entre usuarios

**P2 · Media · Abierto · Aislamiento local.**

**Validación:** Reproducido en el servicio; sin fuga remota demostrada.

**Ubicación:** [apps/mobile/src/services/packageService.ts:37](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/packageService.ts:37>), [apps/mobile/src/services/packageService.ts:83](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/packageService.ts:83>), [apps/mobile/src/services/packageService.ts:244](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/packageService.ts:244>), [apps/mobile/src/screens/PackagesScreen.tsx:324](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/screens/PackagesScreen.tsx:324>).

**Problema:** Todos los paquetes se guardan bajo @opicar_custom_packages_v1, sin namespace por usuario. Cuando no llegan filas remotas, getPublicPackages devuelve esa lista sin filtrar paquetes privados de otra sesión.

**Consecuencia:** El servicio entrega a una sesión los datos privados cacheados por otra en el mismo dispositivo. PackagesScreen sí filtra sus vistas por visibilidad/propietario; no se confirmó que su UI actual muestre el paquete ajeno.

**Reproducción / evidencia:** Prueba AUD-10: una caché privada de Alice y una consulta de Bob sin filas remotas devuelven el paquete de Alice.

**Corrección propuesta:** Separar caché pública y cachés privadas por usuario y limpiar/reconciliar al cerrar sesión.

**Criterio de cierre:** El servicio para Bob o un invitado nunca devuelve paquetes privados locales de Alice.

<a id="aud-11"></a>
## AUD-11 — El toggle de likes usa el estado local en lugar del estado leído del servidor

**P2 · Media · Abierto · Likes de paquetes.**

**Validación:** Reproducido con una sesión en un dispositivo nuevo.

**Ubicación:** [apps/mobile/src/services/packageService.ts:150](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/packageService.ts:150>), [apps/mobile/src/services/packageService.ts:272](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/packageService.ts:272>), [apps/mobile/src/services/packageService.ts:303](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/packageService.ts:303>).

**Problema:** El listado obtiene user_has_liked del servidor, pero toggleLikePackage decide agregar/quitar únicamente desde AsyncStorage. Tampoco se comprueban los errores de insert/delete/RPC.

**Consecuencia:** En un dispositivo sin caché, intentar quitar un like existente intenta añadirlo. La UI y el servidor pueden divergir; la semántica del contador también depende de objetos SQL no versionados.

**Reproducción / evidencia:** Prueba AUD-11: el servidor dice liked=true y el dispositivo no tiene likes locales; toggle devuelve liked=true cuando debería quitarlo.

**Corrección propuesta:** Usar una operación atómica e idempotente en servidor, devolver estado y contador autoritativos y reconciliar la caché.

**Criterio de cierre:** Añadir/quitar likes produce el mismo resultado en varios dispositivos, incluso con caché vacía y peticiones repetidas.

<a id="aud-12"></a>
## AUD-12 — Un favorito aceptado localmente se pierde al refrescar

**P1 · Alta · Abierto · Favoritos.**

**Validación:** Reproducido con un rechazo remoto.

**Ubicación:** [apps/mobile/src/services/favoriteService.ts:30](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/favoriteService.ts:30>), [apps/mobile/src/services/favoriteService.ts:85](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/favoriteService.ts:85>), [apps/mobile/src/services/favoriteService.ts:96](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/favoriteService.ts:96>).

**Problema:** toggleFavorite confirma al instante y descarta los errores de sincronización. getFavoriteKeys sobrescribe después la caché con la respuesta remota, aunque esté vacía; no hay operaciones pendientes para preservar el cambio.

**Consecuencia:** Los favoritos desaparecen o reaparecen sin aviso y no se garantiza su recuperación al volver la conexión.

**Reproducción / evidencia:** Prueba AUD-12: agregar devuelve isFavorite=true; el insert es rechazado; la siguiente lectura vacía borra el favorito.

**Corrección propuesta:** Propagar el error o conservar una operación pendiente durable y reconciliarla antes de reemplazar la caché.

**Criterio de cierre:** Una aceptación local nunca se pierde silenciosamente; la UI muestra el estado pendiente o el fallo y la recuperación es comprobable.

<a id="aud-13"></a>
## AUD-13 — La confirmación de borrado y las validaciones de reseña no se muestran

**P1 · Alta · Abierto · Reseñas.**

**Validación:** Confirmado por contratos de componentes y TypeScript.

**Ubicación:** [apps/mobile/src/components/ReviewFormModal.tsx:64](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/ReviewFormModal.tsx:64>), [apps/mobile/src/components/ReviewFormModal.tsx:88](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/ReviewFormModal.tsx:88>), [apps/mobile/src/components/ReviewFormModal.tsx:255](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/ReviewFormModal.tsx:255>), [apps/mobile/src/components/OpiCarAlertModal.tsx:24](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/OpiCarAlertModal.tsx:24>).

**Problema:** ReviewFormModal pasa config={alertConfig}, pero OpiCarAlertModal espera las propiedades visible/title/message directamente. visible queda undefined y el componente devuelve null.

**Consecuencia:** La alerta de comentario vacío y la confirmación para eliminar la reseña quedan invisibles. El callback de borrado solo se ejecuta dentro de esa confirmación, de modo que la acción no se completa.

**Reproducción / evidencia:** Abrir la edición de una reseña y pulsar eliminar, o enviar un comentario vacío. Trazado estático confirmado por TS2322; el flujo autenticado no pudo probarse en un backend activo.

**Corrección propuesta:** Alinear las props de la alerta con los demás consumidores y verificar el flujo completo de validación y borrado.

**Criterio de cierre:** Se ven ambas alertas; cancelar conserva la reseña y confirmar ejecuta y valida el borrado.

<a id="aud-14"></a>
## AUD-14 — Editar reseñas no invalida el resumen de IA

**P2 · Media · Abierto · Caché IA.**

**Validación:** Reproducido con el servicio real.

**Ubicación:** [apps/mobile/src/services/geminiService.ts:35](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/geminiService.ts:35>), [apps/mobile/src/screens/VehicleDetailScreen.tsx:308](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/screens/VehicleDetailScreen.tsx:308>).

**Problema:** La validez de un resumen se decide únicamente por reviews.length. Editar texto o puntuación conserva el mismo número de reseñas y reutiliza el resumen anterior.

**Consecuencia:** La síntesis puede seguir reflejando opiniones que ya cambiaron; también falla una sustitución de reseñas con igual cantidad total.

**Reproducción / evidencia:** Prueba AUD-14: una reseña editada sigue devolviendo OLD_REVIEW_VERDICT de la caché con count=1.

**Corrección propuesta:** Invalidar por una revisión/hash del contenido o por la última modificación del conjunto, preferentemente en un job de servidor.

**Criterio de cierre:** Cambiar texto o calificación termina actualizando el resumen y su referencia de origen sin depender de aumentar el contador.

<a id="aud-15"></a>
## AUD-15 — El respaldo de IA inventa datos y se presenta como resumen inteligente

**P2 · Media · Abierto · Calidad de información.**

**Validación:** Reproducido con un vehículo eléctrico sin cilindrada.

**Ubicación:** [apps/mobile/src/services/geminiService.ts:169](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/geminiService.ts:169>), [apps/mobile/src/components/AiSummaryCard.tsx:27](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/AiSummaryCard.tsx:27>).

**Problema:** El fallback introduce 1600 cc y transmisión Manual cuando los campos faltan, y califica como confiable o destacado sin analizar reseñas. El tipo de resumen no registra si provino de Gemini, de una plantilla o de especificaciones.

**Consecuencia:** Se muestran afirmaciones técnicas falsas o sin sustento bajo la etiqueta IA OPICAR, incluso para un eléctrico sin cilindrada.

**Reproducción / evidencia:** Prueba AUD-15: crear el fallback de un eléctrico con engine_cc=null produce un pro de 1600 cc.

**Corrección propuesta:** No rellenar especificaciones desconocidas con valores plausibles; identificar la fuente y mostrar indisponibilidad o datos verificables cuando no hay síntesis.

**Criterio de cierre:** Nunca aparecen especificaciones inventadas y la UI distingue síntesis de opiniones, información técnica y estado sin datos.

<a id="aud-16"></a>
## AUD-16 — Rankings, reseñas, variantes y créditos usan consultas sin paginar

**P2 · Media · Abierto · Escalabilidad e integridad.**

**Validación:** Confirmado en consultas; umbral desplegado no verificado.

**Ubicación:** [apps/mobile/src/services/vehicleService.ts:351](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/vehicleService.ts:351>), [apps/mobile/src/services/vehicleService.ts:449](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/vehicleService.ts:449>), [apps/mobile/src/services/vehicleService.ts:626](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/vehicleService.ts:626>), [apps/mobile/src/services/reviewService.ts:31](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/reviewService.ts:31>), [apps/mobile/src/components/PhotoCreditsModal.tsx:46](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/PhotoCreditsModal.tsx:46>).

**Problema:** Varias consultas asumen que select devuelve todo. Supabase aplica un máximo configurable de filas, normalmente 1.000. Dividir IDs en lotes en reviewService no pagina las filas de reseñas de cada lote.

**Consecuencia:** Al crecer los datos, medias, votos, rankings, reseñas, años/versiones y atribuciones pueden quedar incompletos. Traer reseñas globales al cliente también encarece cada búsqueda.

**Reproducción / evidencia:** Configurar un máximo de respuesta N y más de N filas válidas. Comparar el resultado de estas consultas con el total real. No se pudo medir el máximo ni el total de la instancia real.

**Corrección propuesta:** Hacer agregaciones en servidor y paginación explícita para listados; solicitar exclusivamente las columnas y el alcance necesarios.

**Criterio de cierre:** Los totales y listados siguen siendo correctos con volúmenes superiores al máximo de respuesta configurado.

<a id="aud-17"></a>
## AUD-17 — Los comandos de lint y build de la raíz están rotos

**P1 · Alta · Abierto · Herramientas de calidad.**

**Validación:** Reproducido con los comandos declarados.

**Ubicación:** [package.json:9](<C:/Users/fabia/Desktop/OpiCar-v2/package.json:9>), [turbo.json:3](<C:/Users/fabia/Desktop/OpiCar-v2/turbo.json:3>), [apps/mobile/package.json:46](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/package.json:46>).

**Problema:** Turborepo falla por falta de packageManager/devEngines.packageManager. Al omitir esa comprobación, falla porque turbo.json usa pipeline en vez de tasks. El workspace móvil tampoco declara scripts lint ni build.

**Consecuencia:** No hay una entrada funcional para validar estilo o producir un build mediante los comandos oficiales del repositorio.

**Reproducción / evidencia:** npm run lint y npm run build fallan. npx --no-install turbo run build --dangerously-disable-package-manager-check confirma el segundo bloqueo sin editar configuración.

**Corrección propuesta:** Actualizar la configuración de Turbo y definir scripts reales de lint, typecheck y export/build adecuados a Expo.

**Criterio de cierre:** Los comandos documentados ejecutan comprobaciones y generación reales, fallan ante defectos y no terminan con un no-op.

<a id="aud-18"></a>
## AUD-18 — Los logs de autenticación incluyen el código OTP y el correo

**P1 · Alta · Abierto · Seguridad y privacidad.**

**Validación:** Confirmado en código.

**Ubicación:** [apps/mobile/src/contexts/AuthContext.tsx:244](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/contexts/AuthContext.tsx:244>), [apps/mobile/src/contexts/AuthContext.tsx:294](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/contexts/AuthContext.tsx:294>), [apps/mobile/src/contexts/AuthContext.tsx:340](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/contexts/AuthContext.tsx:340>).

**Problema:** verifyOtp imprime cleanEmail y cleanToken. También hay logs de registro/login con identificadores personales, sin guardia de desarrollo ni política de redacción.

**Consecuencia:** Durante la validez del código, acceso a los logs puede exponer un secreto de autenticación. Cualquier recolección futura de consola ampliaría esa exposición.

**Reproducción / evidencia:** Inspeccionar el log de verifyOtp. No se generó ni se registró un OTP real durante la auditoría.

**Corrección propuesta:** Eliminar tokens de los logs y redactar los identificadores; limitar diagnósticos de autenticación al entorno de desarrollo.

**Criterio de cierre:** Ningún código, token o correo íntegro aparece en logs de producción, incluidos los caminos de error.

<a id="aud-19"></a>
## AUD-19 — La regla de una reseña por usuario y modelo no está impuesta en la base

**P2 · Media · Abierto · Integridad y abuso.**

**Validación:** Confirmado en el modelo SQL.

**Ubicación:** [apps/mobile/src/screens/VehicleDetailScreen.tsx:257](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/screens/VehicleDetailScreen.tsx:257>), [supabase/schema.sql:103](<C:/Users/fabia/Desktop/OpiCar-v2/supabase/schema.sql:103>), [apps/mobile/src/services/reviewService.ts:300](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/reviewService.ts:300>).

**Problema:** La UI detecta una reseña existente entre los datos cargados, pero reviews no tiene una identidad de modelo ni una restricción equivalente de unicidad. El escritor de una reseña también conserva UPDATE sobre likes_count.

**Consecuencia:** Peticiones concurrentes o directas pueden duplicar reseñas y manipular el contador de una reseña propia, afectando rankings y moderación.

**Reproducción / evidencia:** En staging, enviar dos inserciones simultáneas del mismo usuario/modelo y un update de likes_count propio. No se realizaron estas escrituras en producción.

**Corrección propuesta:** Definir una entidad estable de modelo y una restricción transaccional de unicidad; proteger contadores calculados con permisos de columnas y operaciones de servidor.

**Criterio de cierre:** La concurrencia no crea duplicados y el usuario no puede editar un contador que debe derivarse de review_likes.

<a id="aud-20"></a>
## AUD-20 — Los fallos se confunden con listas vacías y algunas alertas son inoperantes en web

**P2 · Media · Abierto · Manejo de errores.**

**Validación:** Confirmado en servicios y en la implementación web instalada.

**Ubicación:** [apps/mobile/src/services/vehicleService.ts:305](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/vehicleService.ts:305>), [apps/mobile/src/services/vehicleService.ts:435](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/vehicleService.ts:435>), [apps/mobile/src/services/reviewService.ts:58](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/reviewService.ts:58>), [apps/mobile/src/components/AdminReportsModal.tsx:69](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/AdminReportsModal.tsx:69>), [apps/mobile/src/screens/VehicleDetailScreen.tsx:337](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/screens/VehicleDetailScreen.tsx:337>).

**Problema:** Se devuelven []/0/hasMore=false ante errores sin un estado de error para la UI. Se usa además Alert.alert para errores y confirmaciones; en react-native-web instalado, Alert.alert es una función vacía.

**Consecuencia:** Una caída del backend se presenta como ausencia de vehículos/reseñas. En web, la confirmación de moderación no ejecuta sus callbacks y varios errores no se ven.

**Reproducción / evidencia:** Rechazar una consulta y seguir el valor hasta el estado vacío. Para web, comprobar node_modules/react-native-web/dist/exports/Alert/index.js y la confirmación del modal administrativo.

**Corrección propuesta:** Devolver resultados tipados con error y estado recuperable; usar un diálogo compatible con todas las plataformas y ofrecer reintento.

**Criterio de cierre:** Se distinguen sin resultados y fallo de red, y las acciones de confirmación/error funcionan en web y Android.

<a id="aud-21"></a>
## AUD-21 — Inicio, catálogo y perfil conservan datos obsoletos tras editar reseñas

**P2 · Media · Abierto · Consistencia de interfaz.**

**Validación:** Confirmado por ciclo de vida y ausencia de invalidación.

**Ubicación:** [apps/mobile/App.tsx:149](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/App.tsx:149>), [apps/mobile/src/screens/HomeScreen.tsx:105](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/screens/HomeScreen.tsx:105>), [apps/mobile/src/screens/ProfileScreen.tsx:126](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/screens/ProfileScreen.tsx:126>), [apps/mobile/src/services/vehicleService.ts:424](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/services/vehicleService.ts:424>).

**Problema:** Las pestañas permanecen montadas. Home carga el ranking al montar y no utiliza isActive; las reseñas del perfil se cargan al cambiar user. Publicar/editar/borrar una reseña no invalida esas vistas ni las cachés de catálogo.

**Consecuencia:** Volver del detalle puede mostrar un ranking, conteo o historial anterior hasta recargar la app o ejecutar una actualización específica.

**Reproducción / evidencia:** Con backend de staging, publicar o borrar una reseña, volver a Inicio y Perfil sin cambiar de usuario y comparar con el detalle actualizado.

**Corrección propuesta:** Centralizar invalidación y suscripción de datos por mutación y refrescar al activar las vistas cuando sea necesario.

**Criterio de cierre:** Una mutación de reseña se refleja en todas las vistas relacionadas sin reiniciar sesión ni la app.

<a id="aud-22"></a>
## AUD-22 — npm reporta 19 paquetes afectados, incluido shell-quote crítico

**P1 · Alta · Abierto · Dependencias.**

**Validación:** Verificado con npm audit online; explotación no demostrada.

**Ubicación:** [package-lock.json:1](<C:/Users/fabia/Desktop/OpiCar-v2/package-lock.json:1>).

**Problema:** El registro devolvió 1 crítico, 9 altos, 4 moderados y 5 bajos. shell-quote 1.10.0 está en el lockfile y aparece por react-native → react-devtools-core, además de la cadena de herramientas Expo.

**Consecuencia:** Existe deuda de actualización en dependencias y herramientas. La clasificación del registro no demuestra que el vector sea alcanzable desde la app publicada; varias alertas afectan compilación/desarrollo.

**Reproducción / evidencia:** npm audit --json --ignore-scripts. Resultado íntegro en evidence/npm-audit.json. Referencia GHSA-pqg4-j6r4-53mv.

**Corrección propuesta:** Revisar alcance y cadenas, actualizar versiones compatibles y verificar con Expo. Algunas sugerencias automáticas proponen bajar Expo a 51: no aplicarlas ciegamente.

**Criterio de cierre:** Un nuevo audit y una revisión de alcanzabilidad documentan la resolución o aceptación explícita de cada alerta relevante, con los builds y pruebas compatibles.

<a id="aud-23"></a>
## AUD-23 — Controles esenciales basados en iconos carecen de nombre accesible

**P2 · Media · Abierto · Accesibilidad.**

**Validación:** Confirmado en controles de la app; sin sesión de lector de pantalla.

**Ubicación:** [apps/mobile/src/components/BottomNavBar.tsx:67](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/BottomNavBar.tsx:67>), [apps/mobile/src/components/ReviewFormModal.tsx:125](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/ReviewFormModal.tsx:125>), [apps/mobile/src/components/ReviewFormModal.tsx:140](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/ReviewFormModal.tsx:140>).

**Problema:** No se encontraron accessibilityLabel/accessibilityRole en la app. Botones de cerrar, borrar, favoritos y estrellas dependen de iconos; la barra oculta visualmente las etiquetas inactivas.

**Consecuencia:** Un lector de pantalla puede anunciar controles sin un nombre útil y sin estado seleccionado o calificación.

**Reproducción / evidencia:** Inspeccionar las props de esos controles y probar la selección de estrellas/cierre con TalkBack o un lector web. Esa prueba de dispositivo queda pendiente.

**Corrección propuesta:** Añadir nombres, roles y estados accesibles a los controles y probar foco, teclado, contraste y tamaño de texto.

**Criterio de cierre:** Los flujos de navegación, reseña y cierre se completan con lector de pantalla y teclado con anuncios comprensibles.

<a id="aud-24"></a>
## AUD-24 — Se pierde la fuente y licencia específica al publicar imágenes

**P2 · Media · Abierto · Trazabilidad de imágenes.**

**Validación:** Confirmado en el flujo de metadatos; sin dictamen legal.

**Ubicación:** [vehicle_images_commons.py:65](<C:/Users/fabia/Desktop/OpiCar-v2/vehicle_images_commons.py:65>), [vehicle_images_commons.py:450](<C:/Users/fabia/Desktop/OpiCar-v2/vehicle_images_commons.py:450>), [apps/mobile/src/components/PhotoCreditsModal.tsx:122](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/PhotoCreditsModal.tsx:122>), [apps/mobile/src/components/PhotoCreditsModal.tsx:167](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/PhotoCreditsModal.tsx:167>).

**Problema:** La búsqueda recopila source_page y license, pero el paso de publicación conserva en vehicles solo URL y crédito de texto. La pantalla afirma una licencia genérica sin mostrar el enlace a la fuente ni la licencia por imagen.

**Consecuencia:** No se puede verificar desde la app la procedencia, licencia ni transformaciones de cada foto. Rehospedar en Cloudinary hace más importante conservar esa relación.

**Reproducción / evidencia:** Seguir un candidato desde search_commons_images hasta apply_approved_images y PhotoCreditsModal. La ausencia de paginación de créditos se registra también en AUD-16.

**Corrección propuesta:** Persistir autor, fuente original, identificador/licencia y enlace correspondientes, junto a la transformación; validar los requisitos de cada recurso por separado.

**Criterio de cierre:** Cada imagen publicada dispone de metadatos verificables y accesibles. Esta auditoría no determina incumplimiento de licencias concretas.

<a id="aud-25"></a>
## AUD-25 — No existe una suite de aplicación ni una integración continua de validación

**P2 · Media · Abierto · Control de calidad.**

**Validación:** Brecha verificada en archivos y scripts versionados.

**Ubicación:** [package.json:9](<C:/Users/fabia/Desktop/OpiCar-v2/package.json:9>), [apps/mobile/package.json:46](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/package.json:46>).

**Problema:** No se encontraron tests automatizados de la app, configuración de runner, pruebas RLS ni workflows de CI. Los archivos test_*.py de scratch son utilidades manuales de imágenes/red, no una suite de regresión de la aplicación.

**Consecuencia:** Los defectos de contratos, persistencia y permisos no bloquean una entrega. Tener strict:true no protege si typecheck no se ejecuta como requisito.

**Reproducción / evidencia:** Inspeccionar scripts, archivos de test y .github/workflows del estado auditado. Las pruebas reproduce.cjs se añadieron únicamente como evidencia de esta auditoría.

**Corrección propuesta:** Incorporar typecheck/lint/export, pruebas de servicios de persistencia, una matriz RLS y flujos críticos de autenticación/reseñas a CI.

**Criterio de cierre:** Una entrega exige comprobaciones reales y las regresiones relevantes hacen fallar la validación antes de publicar.

<a id="aud-26"></a>
## AUD-26 — La documentación de estado mezcla planes pendientes con funciones implementadas

**P3 · Baja · Abierto · Documentación.**

**Validación:** Contradicciones verificadas en documentos y código.

**Ubicación:** [docs/MVP-Fase1.md:20](<C:/Users/fabia/Desktop/OpiCar-v2/docs/MVP-Fase1.md:20>), [docs/contexto-proyecto.md:29](<C:/Users/fabia/Desktop/OpiCar-v2/docs/contexto-proyecto.md:29>), [docs/marcas-y-modelos.md:13](<C:/Users/fabia/Desktop/OpiCar-v2/docs/marcas-y-modelos.md:13>).

**Problema:** MVP-Fase1 presenta setup/auth/catálogo como próximos pasos en unas secciones aunque ya existen en código. Las cifras varían entre 81.611, 81.623 y 82.034; se presenta Local-First/Edge Functions como arquitectura sin su implementación actual.

**Consecuencia:** Un nuevo colaborador puede planificar trabajo duplicado o dar por disponibles garantías de offline y backend que no existen en el repositorio.

**Reproducción / evidencia:** Comparar Estado actual y Plan de trabajo con App.tsx, los servicios y las dependencias instaladas.

**Corrección propuesta:** Separar visión, roadmap y estado comprobado; anotar fecha, entorno y consulta que produce cada cifra de catálogo.

**Criterio de cierre:** Un README y un estado fechado describen cómo arrancar y qué está implementado, probado, pendiente y desplegado.

<a id="aud-27"></a>
## AUD-27 — Faltan instrucciones y manifiestos para reproducir el entorno completo

**P2 · Media · Abierto · Reproducibilidad.**

**Validación:** Brecha verificada; ejecutable Python por defecto no configurado.

**Ubicación:** [.gitignore:16](<C:/Users/fabia/Desktop/OpiCar-v2/.gitignore:16>), [scripts/import_sii_vehicles.py:4](<C:/Users/fabia/Desktop/OpiCar-v2/scripts/import_sii_vehicles.py:4>), [vehicle_images_commons.py:7](<C:/Users/fabia/Desktop/OpiCar-v2/vehicle_images_commons.py:7>), [apps/mobile/app.json:1](<C:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/app.json:1>).

**Problema:** No hay README de arranque ni .env.example; .env* ignora también esa posible plantilla. Los scripts Python no tienen requirements/pyproject ni versión fijada. Tampoco se versiona un flujo de distribución EAS; app.json mantiene identificadores de plantilla.

**Consecuencia:** Un clon limpio depende de conocimiento local para configurar credenciales públicas/privadas, Python, Storage y distribución. En este equipo, el comando python apunta a un pyenv sin versión configurada.

**Reproducción / evidencia:** Inventariar manifiestos e instrucciones. La revisión de sintaxis se puede hacer con el Python incluido en el runtime de Codex, pero eso no constituye un entorno del proyecto.

**Corrección propuesta:** Documentar instalación y configuración, añadir plantillas sin secretos y manifiestos/versiones de Python, y definir el procedimiento Android de build y distribución.

**Criterio de cierre:** Otra máquina configura un entorno de desarrollo y una compilación de prueba siguiendo solamente archivos versionados.

