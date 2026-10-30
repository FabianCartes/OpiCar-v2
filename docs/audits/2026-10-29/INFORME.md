# Auditoría técnica de OpiCar

> Este documento conserva la auditoría inicial. Los estados posteriores a la reparación y los pendientes vigentes están en [VERIFICACION.md](VERIFICACION.md) y `hallazgos.json`.

Fecha: **29 de octubre de 2026**, zona horaria America/Santiago.  
Base: commit `e32ce45` **más el árbol de trabajo actual**, incluidos los archivos nuevos y cambios sin confirmar.  
Tipo de revisión: arquitectura, producto, código, seguridad, contratos de datos, herramientas de entrega y pruebas aisladas.

## Dictamen

**OpiCar es un prototipo avanzado de su MVP informativo, con una base tecnológica adecuada y funcionalidad considerable implementada, pero con bloqueos de seguridad, integridad y validación que impiden recomendar una publicación en producción en su estado actual.**

El principal problema no es la elección del stack. La implementación tiene contratos que no coinciden entre componentes, persistencia que puede confirmar cambios rechazados y una definición incompleta de los permisos y del esquema del backend.

Se registraron **27 hallazgos abiertos: 1 crítico, 11 altos, 14 medios y 1 bajo**. Incluyen defectos reproducidos, problemas confirmados en código y brechas de entrega; no representan 27 incidentes independientes de producción. Algunos diagnósticos de TypeScript y fallos funcionales comparten causa.

- [Registro detallado con ubicación, reproducción, recomendación y criterio de cierre](<C:/Users/fabia/Desktop/OpiCar-v2/docs/audits/2026-10-29/REGISTRO.md>)
- [Registro estructurado JSON](<C:/Users/fabia/Desktop/OpiCar-v2/docs/audits/2026-10-29/hallazgos.json>)
- [Pruebas de reproducción aisladas](<C:/Users/fabia/Desktop/OpiCar-v2/docs/audits/2026-10-29/reproduce.cjs>)

Los hallazgos de permisos describen el SQL del repositorio. **No se comprobó una explotación ni la configuración efectiva de la instancia desplegada**: las lecturas del hostname Supabase configurado fallaron con `ENOTFOUND`.

## Qué es y para quién existe

La aplicación ayuda a conductores y compradores de Chile a consultar vehículos, revisar especificaciones y tasaciones fiscales, compartir opiniones y organizar selecciones de modelos.

El producto implementado gira alrededor de:

1. Un catálogo derivado de las nóminas de tasación fiscal del SII, agrupado por marca/modelo.
2. Fichas con años, versiones, características, fotografías y reseñas.
3. Registro e inicio de sesión, perfil, favoritos y paquetes comparativos.
4. Calificaciones, likes, reportes y moderación de reseñas.
5. Resúmenes automáticos que intentan usar Gemini y recurren a una plantilla si no pueden generarlos.

La visión de los documentos es más amplia: directorio de talleres, mapas, caravanas en tiempo real, kilometraje y gamificación. Esas funciones pertenecen al roadmap y **no aparecen implementadas** en el proyecto actual.

Los documentos mencionan entre **81.611 y 82.034 variantes**, dependiendo de la fecha y sección, y uno menciona 261 marcas y 357 modelos con fotografía. Son cifras documentadas, **no conteos actuales verificados** de la base. También hay marcas añadidas de forma fija en código, por lo que la lista de marcas visible no prueba cobertura real de datos.

## Stack y arquitectura real

| Capa | Tecnología observada | Uso y estado |
|---|---|---|
| Organización | npm workspaces, Turborepo 2.10.7 instalado | Monorepo con una app en `apps/mobile`; configuración de Turbo incompatible con sus comandos |
| App | Expo 57.0.20, React Native 0.86.3, React/React DOM 19.2.3 | Base compartida para Android, iOS y web; Android es la prioridad documental |
| Lenguaje | TypeScript 6.0.3, `strict: true` | Tipado de vehículos, reseñas, perfiles y filtros; typecheck actual falla |
| Web | react-native-web 0.21.x | Adaptación de componentes RN; no se encontró una aplicación Next.js separada |
| UI | NativeWind 4, Tailwind CSS 3, Poppins, Expo Vector Icons, LinearGradient | Tema oscuro y componentes con identidad visual propia |
| Animación | React Native Animated; Reanimated 4.5.1 y Worklets declarados | Gran parte de la UI revisada usa Animated/PanResponder |
| Navegación | Estado React manual en `App.tsx`, BackHandler y modales | Cuatro pestañas persistentes; no se utiliza un router de pantallas como capa central |
| Backend | Supabase JS 2.111.0, PostgreSQL, Auth y Storage | El cliente consulta directamente el BaaS; no hay API propia versionada |
| Sesión/local | AsyncStorage y localStorage en web | Persistencia de sesión y respaldos parciales; no sincronización offline de catálogo/reseñas |
| IA | REST de Google Gemini, caché en `ai_summaries` | Peticiones desde el cliente; no se encontraron Edge Functions ni jobs de generación |
| Datos | Scripts Python, pandas/openpyxl y Supabase | Importación de Excel del SII y ampliación histórica |
| Imágenes | Wikimedia Commons, HTML de revisión, Cloudinary, Pillow/requests | Flujo de búsqueda/revisión y sincronización, principalmente en utilidades locales |
| Entrega | Expo/Metro; scripts npm | Sin flujo EAS/CI de distribución versionado y validado en esta revisión |

**No se encontraron PowerSync, SQLite, Skia, PostGIS, mapas ni implementación de Convoys en el código/dependencias revisados.** Su mención en documentos expresa intención de producto. No se verificó la versión de PostgreSQL ni la configuración de servicios de la instancia remota.

### Cómo circulan los datos

```mermaid
flowchart LR
    SII["Excel SII"] --> PY["Importadores Python"]
    PY --> DB["Supabase / PostgreSQL"]
    W["Wikimedia Commons"] --> Q["Cola y revisión de imágenes"]
    Q --> C["Cloudinary"]
    Q --> DB
    APP["App Expo / React Native"] --> AUTH["Supabase Auth"]
    APP --> SERVICES["Servicios TypeScript"]
    SERVICES --> DB
    APP --> AV["Supabase Storage: avatares"]
    APP --> LOCAL["AsyncStorage / localStorage"]
    SERVICES --> G["Gemini desde el cliente"]
    G --> CACHE["ai_summaries"]
    CACHE --> DB
    C --> APP
```

Los scripts administrativos utilizan credenciales de servidor desde el entorno. El cliente usa la configuración pública de Supabase, lo que hace que **RLS y los permisos de columnas sean la frontera efectiva de autorización**. No se encontró una clave administrativa hardcodeada en los archivos de aplicación revisados; sí una variable pública de Gemini configurada en el entorno móvil.

La restricción única `(sii_code, year)` de vehículos permite actualizar tasaciones sin duplicar esa combinación. En cambio, la entidad comercial “modelo” se construye en memoria con texto y mapeos, y no tiene una identidad estable equivalente en el esquema. Esto explica varios problemas de agrupación, apertura de fichas, reseñas y límites por usuario.

### Flujo de uso

- `AuthProvider` restaura sesión, carga perfil y escucha deep links/cambios de autenticación.
- `App.tsx` maneja Inicio, Catálogo, Paquetes y Perfil, además de detalle y autenticación.
- Inicio solicita un ranking; Catálogo consulta variantes y las agrupa en el cliente.
- Detalle busca variantes por marca/modelo textual, carga reseñas y después solicita el resumen.
- Reseñas y moderación escriben directamente en Supabase; las políticas SQL deciden el acceso.
- Favoritos y paquetes hacen cambios locales y luego intentan persistir remotamente. Esa capa no tiene una cola durable de sincronización.
- Los importadores y utilidades de imágenes son herramientas administrativas externas al flujo normal de la app.

## Estado por funcionalidad

| Área | Implementación observada | Evaluación |
|---|---|---|
| Catálogo y búsqueda | Pantalla, filtros, debounce, caché y paginación visual | Avanzado, pero recorta resultados antes de agrupar |
| Ficha por modelo | Años, versiones, datos fiscales, equipamiento y foto | Implementada; los nombres mapeados pueden romper la carga de variantes |
| Auth email/contraseña/OTP | Registro, verificación, reenvío y sesión | Código presente; flujo remoto no validado y OTP expuesto en logs |
| Google OAuth | Navegador, callback, PKCE/flujo implícito y deep links | Implementación presente; no se verificaron credenciales ni redirects desplegados |
| Perfil y avatar | Edición de nombre, carga/compresión de imagen y Storage | Código presente; bucket y políticas no reproducibles desde los SQL actuales |
| Reseñas | Crear/editar/borrar, puntuación y asociación a variante | Borrado bloqueado por contrato de alerta; falta unicidad de usuario/modelo en DB |
| Likes y reportes de reseña | Servicio, tablas, triggers y panel administrativo | Base implementada; permisos de administrador inseguros en el esquema |
| Favoritos | Selección, listado y respaldo local por usuario | Confirmación optimista sin reconciliación confiable |
| Paquetes | Crear/editar/borrar, público/privado, likes y límite de dos | Implementado con inconsistencias de persistencia y caché |
| IA | Consulta/generación, caché y plantilla de respaldo | Frágil: secreto público, permisos amplios, invalidación incompleta y datos inventados |
| Offline de catálogo/reseñas | No se encontró una implementación | Pendiente; el almacenamiento parcial de favoritos/paquetes no cumple esa capacidad |
| Directorio y mapas | Solo planificación | Pendiente |
| Convoys, kilometraje y gamificación | Solo visión de producto | Pendiente |
| Distribución y operación | Configuración Expo de desarrollo | Sin evidencia suficiente de un proceso reproducible de release, monitoreo o pruebas reales |

Esta clasificación se basa en la implementación y los comandos locales, **no certifica que esos flujos funcionen de extremo a extremo en un entorno desplegado**.

## Calidad de implementación

| Dimensión | Evaluación | Evidencia |
|---|---|---|
| Adecuación del stack | Buena para el MVP | Expo y Supabase permiten una base móvil/web común y un backend manejable |
| Separación de responsabilidades | Parcial | Hay `services`, `contexts`, `types` y `utils`; mucho estado y lógica permanecen dentro de pantallas |
| Mantenibilidad | Necesita consolidación | 38 archivos TS/TSX de aplicación, unas 12.878 líneas; detalle y perfil superan 1.000 líneas cada uno |
| Tipado | Intención sólida, ejecución incompleta | Modo estricto, pero 12 diagnósticos y contratos incompatibles |
| Seguridad | Bloqueada para entrega | Elevación de rol en SQL, resúmenes editables y clave/OTP expuestos |
| Integridad y persistencia | Frágil | Datos truncados, éxitos falsos y cambios locales que no se reconcilian |
| Manejo de errores | Inconsistente | Reseñas comprueban varios errores; otros servicios los convierten en vacíos o los descartan |
| Rendimiento | Riesgos estructurales identificados | Descargas/agregaciones de filas en cliente, peticiones de pantallas ocultas y cachés sin invalidación central |
| Accesibilidad | Incompleta | Controles por iconos sin nombres/estados accesibles explícitos |
| Pruebas y entrega | Insuficientes | Sin suite de app/CI previa y comandos raíz rotos |
| Documentación | Útil para visión, desactualizada para operar | Mezcla capacidades futuras y actuales; sin guía de arranque reproducible |

Se conservaron decisiones que conviene mantener: separación inicial en servicios, tipos de dominio, claves/FK y validación de puntuación en SQL, triggers para likes de reseñas, comprobación de errores en buena parte de `reviewService`, debounce de búsqueda, protección frente a respuestas antiguas en Catálogo y deduplicación de peticiones IA en vuelo.

No se midieron FPS, consumo de batería, tiempos de red de producción ni carga concurrente. La evaluación de rendimiento identifica patrones de riesgo y errores de completitud, sin inventar resultados de un benchmark. No hay evidencia de un SDK de monitorización de errores ni de una estrategia operativa de alertas/backups comprobada; eso debe definirse para la entrega.

## Comprobaciones realizadas

| Comprobación | Resultado | Alcance |
|---|---|---|
| `npm run typecheck --workspace mobile` | **Falla: 12 errores, exit 2** | Comprobación real del árbol local |
| `npm run lint` | **Falla** | Turbo no resuelve workspace por falta de packageManager |
| `npm run build` | **Falla** | Mismo primer bloqueo |
| Turbo omitiendo solo la comprobación de gestor | **Falla** | Confirma `pipeline` incompatible; requiere `tasks` |
| `expo install --check` | Pasa con mapa local | El propio comando advierte validación limitada en modo offline; no equivale a expo-doctor completo |
| `npm audit --json --ignore-scripts` | **19 registros afectados** | Consulta online: 1 crítico, 9 altos, 4 moderados, 5 bajos |
| Pruebas aisladas de auditoría | **3 controles pasan y 11 aserciones fallan** | Reproducen nueve hallazgos usando servicios reales y sustitutos en memoria |
| Sintaxis Python | **55 archivos pasan** | AST con runtime disponible; sin importar/ejecutar scripts administrativos |
| Lecturas públicas de Supabase | No verificables | Todas fallaron por DNS `ENOTFOUND`; no se utilizaron claves administrativas |
| Arranque Expo web | Metro anunció puerto 8087 | No confirma renderizado de la app |
| Navegador automatizado / HTTP local | Sin validación E2E | Apertura de navegador agotó el tiempo; HTTP no accedió al servidor desde el entorno de herramientas |
| Export de JS Android/web | **Pasa: exit 0** | Web: 599 módulos, JS 1,7 MB; Android: 1.199 módulos, HBC 4,1 MB; se usó una clave Gemini ficticia |

### Qué demuestran las pruebas aisladas

Se ejecuta el TypeScript de los servicios mediante el compilador instalado, sustituyendo únicamente Supabase y AsyncStorage por datos en memoria. Se bloquea `fetch` y no se leen credenciales. Las aserciones expresan el comportamiento correcto esperado; sus fallos son **reproducciones de defectos existentes**, no una suite de aplicación exitosa.

Los nueve hallazgos cubiertos son:

- AUD-06: se pierden modelos después de las primeras 2.000 filas.
- AUD-07: se ignora el parámetro de año.
- AUD-08: una etiqueta comercial de Porsche no recupera la variante original.
- AUD-09: crear, editar y borrar paquetes reportan éxito ante rechazo remoto, en tres pruebas.
- AUD-10: la caché compartida devuelve paquetes privados de otra sesión desde el servicio.
- AUD-11: quitar un like desde un dispositivo nuevo produce la operación incorrecta.
- AUD-12: un favorito aceptado localmente desaparece al refrescar tras un rechazo.
- AUD-14: editar una reseña reutiliza un resumen antiguo.
- AUD-15: el fallback inventa 1600 cc para un eléctrico sin cilindrada.

Los tres controles que pasan verifican paginación de un catálogo pequeño, lectura de favoritos remotos y rechazo de una puntuación fuera de rango. La simulación no implementa todas las reglas de PostgREST ni RLS; no sustituye pruebas de integración.

Para repetir, desde la raíz del repositorio:

```powershell
npm run typecheck --workspace mobile
node --test docs/audits/2026-10-29/reproduce.cjs
npm audit --json --ignore-scripts
```

La comprobación remota opcional `remote-readonly.cjs` usa exclusivamente configuración pública y solicitudes GET. Guarda estados y conteos, no el contenido de usuarios ni valores de claves. No debe confundirse su salida sin errores de proceso con una conexión correcta: el JSON conserva los errores de cada petición.

### Evidencia guardada

- [Diagnósticos completos de TypeScript](<C:/Users/fabia/Desktop/OpiCar-v2/docs/audits/2026-10-29/evidence/typecheck.txt>)
- [Resultados TAP de las reproducciones](<C:/Users/fabia/Desktop/OpiCar-v2/docs/audits/2026-10-29/evidence/reproduce.tap>)
- [Respuesta completa de npm audit](<C:/Users/fabia/Desktop/OpiCar-v2/docs/audits/2026-10-29/evidence/npm-audit.json>)
- [Resumen de comandos y resultados](<C:/Users/fabia/Desktop/OpiCar-v2/docs/audits/2026-10-29/evidence/tooling.txt>)
- [Comprobaciones remotas sin datos privados](<C:/Users/fabia/Desktop/OpiCar-v2/docs/audits/2026-10-29/evidence/remote-readonly.jsonl>)
- [Comprobaciones locales](<C:/Users/fabia/Desktop/OpiCar-v2/docs/audits/2026-10-29/evidence/local-checks.jsonl>)
- [Export Android/web y revisión de artefactos](<C:/Users/fabia/Desktop/OpiCar-v2/docs/audits/2026-10-29/evidence/export.txt>)
- [Comprobación del marcador público en ambos bundles](<C:/Users/fabia/Desktop/OpiCar-v2/docs/audits/2026-10-29/evidence/bundle-check.json>): confirma la incorporación de la variable al export sin utilizar la clave real.

## Orden recomendado de corrección

1. **Cerrar la frontera de seguridad:** proteger roles y escritura de resúmenes, sacar Gemini del cliente y eliminar secretos de logs. Prioridad a AUD-01, 02, 03 y 18.
2. **Recuperar una base verificable:** corregir contratos de TypeScript, Turbo y scripts; versionar el esquema y la configuración de entornos. AUD-04, 05, 17, 25 y 27.
3. **Corregir el modelo y las consultas:** identidad estable de modelos, agrupación/paginación en servidor y agregados completos. AUD-06, 07, 08, 16 y 19.
4. **Hacer confiable la persistencia:** validar respuestas remotas, definir estados pendientes y reconciliación; aislar cachés y usar operaciones atómicas para likes. AUD-09, 10, 11 y 12.
5. **Completar los flujos existentes:** arreglar el borrado de reseñas, errores visibles, invalidación de pantallas y fuente/actualización de resúmenes. AUD-13, 14, 15, 20 y 21.
6. **Preparar una entrega evaluable:** resolver dependencias según su alcance, accesibilidad, metadatos de imágenes, documentación y prueba en Android real. AUD-22, 23, 24 y 26.

Conviene estabilizar este MVP antes de añadir mapas, caravanas o gamificación. La cantidad de interfaz construida ya justifica invertir en los contratos y garantías de los flujos existentes.

### Criterios mínimos para reconsiderar una publicación

- Typecheck, lint y generación de bundles pasan con comandos versionados.
- Una instancia nueva puede construirse mediante migraciones, con pruebas RLS por rol.
- Ningún cliente puede concederse administración ni modificar contenido derivado reservado al servidor.
- No hay credenciales privadas ni OTP en bundles/logs.
- Catálogo, agregados y reseñas siguen completos por encima de los límites de respuesta.
- Fallos de red/permisos no se presentan como publicación confirmada ni borran cambios aceptados.
- Registro, OTP, Google OAuth, sesión, reseñas, paquetes, favoritos y avatar se prueban contra staging y Android real.
- Se define distribución, observabilidad, recuperación de datos y documentación de operación.

## Límites y alcance de esta auditoría

Se revisaron estructura, manifiestos/lockfile, entrada de la app, flujos de autenticación, pantallas principales, servicios, tipos/utilidades, componentes relevantes, ambos SQL y los importadores. También se inspeccionó el flujo de imágenes y utilidades locales; los 55 Python se comprobaron sintácticamente. No se inspeccionó manualmente cada foto o fila del catálogo.

No se hicieron escrituras remotas, pruebas de explotación, llamadas pagadas de generación, importaciones, migraciones de producción, instalación/actualización de dependencias, commits, pushes ni despliegues. Se añadieron únicamente informe, registro y herramientas/evidencias de auditoría. Los cambios previos del usuario se conservaron.

No se validaron configuración de Auth/OAuth/SMTP, grants efectivos, buckets, cron, backups, cuotas, disponibilidad o datos del backend. Tampoco instalación APK/AAB, cámara, permisos, deep links y comportamiento en un teléfono real. El fallo DNS no demuestra por sí solo que el proyecto Supabase haya sido eliminado o esté caído para todos los usuarios.

El export directo con Expo **sí finalizó correctamente para Android y web**, con una credencial Gemini ficticia. Esto confirma que Metro transforma y empaqueta ese estado del código. No ejecuta la validación de tipos, no produce por sí solo un APK/AAB firmado y no demuestra que los flujos funcionen en un teléfono. Por eso coexiste un export exitoso con los 12 errores de TypeScript y los comandos de build/lint de raíz rotos.

## Fuentes técnicas contrastadas

El diagnóstico se apoya principalmente en archivos del proyecto y salidas guardadas. Se contrastaron además estos contratos con fuentes oficiales:

- Expo explica que las variables `EXPO_PUBLIC_` se incorporan al código distribuido y no deben contener secretos. [Variables de entorno en Expo](https://docs.expo.dev/guides/environment-variables/).
- El SDK instalado se contrastó con su referencia versionada. [Expo SDK 57](https://docs.expo.dev/versions/v57.0.0/).
- Supabase distingue políticas por rol y permisos por columna; una política de fila no protege por sí sola una columna administrativa. [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [seguridad por columna](https://supabase.com/docs/guides/database/postgres/column-level-security).
- Supabase documenta el máximo configurable de filas y la necesidad de paginar. [Referencia de select](https://supabase.com/docs/reference/javascript/select).
- La configuración actual de Turbo se expresa mediante `tasks`; el fallo se verificó también con el ejecutable instalado. [Configuración de Turborepo](https://turborepo.dev/docs/reference/configuration).
- El registro crítico de shell-quote se contrastó con su aviso. [GHSA-pqg4-j6r4-53mv](https://github.com/advisories/GHSA-pqg4-j6r4-53mv). La presencia de esa versión no demuestra alcanzabilidad de la explotación en OpiCar.

