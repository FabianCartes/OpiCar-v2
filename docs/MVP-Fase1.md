# OpiCar — Fase 1: MVP de lanzamiento

> Actualización 29-10-2026: este documento conserva la visión y planificación histórica. Para instalación, funcionalidades verificadas y pendientes vigentes, consultar `README.md` y `docs/audits/2026-10-29/VERIFICACION.md`. Las menciones de PowerSync, mapas, convoys y funciones sociales son objetivos futuros, no funciones implementadas.

> **Nota para cualquier agente de código que lea este documento:** las tareas están etiquetadas para saber quién las ejecuta.
> - `[AGENTE]` → puedes ejecutarla de forma autónoma, sin pedirle nada al usuario.
> - `[BLOQUEADO: requiere X]` → es tuya, pero no puedes avanzar hasta que exista la variable de entorno o credencial `X`. Si no existe, detente ahí y avísale al usuario exactamente qué falta — no la simules ni la omitas en silencio.
> - `[HUMANO]` → no es una tarea de código. No intentes resolverla; es del usuario (cuentas, pagos, decisiones de negocio, redacción legal).
> - `[x]` → ya está hecho. No lo repitas.
>
> Antes de tocar código, revisa la sección "Variables de entorno esperadas" y confirma cuáles ya existen en `.env`. Trabaja en el orden del Plan de trabajo (sección 5); cada bloque numerado depende del anterior. Esta fase no tiene plazo fijo — prioriza que cada paso quede bien hecho antes de avanzar al siguiente.

**Objetivo de esta fase:** lanzar la versión más pequeña de OpiCar que ya entregue valor por sí sola — el catálogo de vehículos con reseñas de la comunidad y resúmenes generados por IA — para empezar a recibir usuarios reales y feedback mientras el resto del roadmap sigue en desarrollo.

**Plataforma inicial: Android / Google Play únicamente.** Apple Developer Program queda pausado por costo; la arquitectura (React Native + Expo) no cambia en nada cuando se retome iOS más adelante.

---

## Estado actual

**Hecho:**
- [x] Mercado inicial confirmado: Chile.
- [x] Proyecto Supabase creado (`SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` obtenidos, con las nuevas keys `sb_publishable_...` / `sb_secret_...`).
- [x] Tabla `vehicles` creada en Supabase — ver `supabase/schema.sql`.
- [x] Catálogo completo importado: **81.623 vehículos** cargados desde la nómina oficial de Tasación Fiscal del SII, vía `scripts/import_sii_vehicles.py`.

**Cambio de plan respecto a la versión anterior de este documento:** finalmente NO se usó apigateway.cl para poblar el catálogo. Esa conexión requería levantar un proxy propio (Squid en un servidor) por nuevas restricciones del SII, así que se optó por el camino más simple: descargar directo la nómina oficial desde el sitio del SII (`Servicios online → Tasación fiscal de vehículos → Tasación de vehículos (bajada de datos)`) y procesarla con un script en Python. La cuenta de apigateway.cl queda creada pero sin usar por ahora — no bloquea nada.

**Siguiente paso recomendado:** el punto 1 del plan de trabajo (sección 5) — el setup del proyecto de la app en sí (monorepo + Expo). Es lo único de la secuencia que todavía no se ha tocado.

---

## 0. Prerrequisitos humanos — qué te queda por hacer a ti

- [x] Cuenta en apigateway.cl creada *(no se usó finalmente para el catálogo; se puede dejar inactiva o reutilizar más adelante si se necesita otro dato del SII)*.
- [x] Proyecto en Supabase creado.
- [x] Mercado inicial del catálogo confirmado: Chile.
- [ ] **Crear cuenta en PowerSync** (powersync.com) — sigue sin ser necesario todavía; recién cuando el catálogo/reseñas ya funcionen online (ver plan de trabajo, punto 6).
- [ ] **Decidir Gemini u OpenAI** para los resúmenes con IA, y crear la cuenta correspondiente → `GEMINI_API_KEY` u `OPENAI_API_KEY`.
- [ ] **Proyecto en Google Cloud Console** con la pantalla de consentimiento OAuth ("Google Auth Platform") configurada, para el login con Google → `GOOGLE_OAUTH_CLIENT_ID` y `GOOGLE_OAUTH_CLIENT_SECRET`.
- [ ] **Google Play Console** ($25 USD pago único, cuenta Personal, identidad verificada) — no urgente, resuélvelo cuando tengas un build medianamente estable, recordando las 2 semanas de prueba cerrada obligatoria antes de producción.
- [ ] **Cuenta de GitHub** y repositorio creado.
- [ ] **Cuenta de Expo/EAS** para los builds.
- [ ] **Comprar un dominio** para alojar la política de privacidad.
- [ ] **Redactar o aprobar el texto de la política de privacidad.**
- [ ] *(Opcional)* Cuenta en Sentry para monitoreo de errores.

### Variables de entorno esperadas

```env
# Supabase — YA OBTENIDAS
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=       # la nueva "Secret key" (sb_secret_...), reemplaza al viejo service_role

# IA (define cuál de las dos vas a usar)
GEMINI_API_KEY=
OPENAI_API_KEY=

# Local-first (todavía no se necesita, ver sección 5 punto 6)
POWERSYNC_URL=
POWERSYNC_TOKEN=

# Login social
GOOGLE_OAUTH_CLIENT_ID=
GOOGLE_OAUTH_CLIENT_SECRET=

# Monitoreo (opcional)
SENTRY_DSN=
```

---

## 1. Alcance funcional — qué SÍ entra

- **Catálogo de vehículos**: listado y búsqueda por marca/modelo/año, ficha de detalle con specs (motor, tracción, transmisión, equipamiento). *(Datos ya cargados en Supabase.)*
- **Reseñas de usuarios**: calificación de 1 a 5 estrellas + texto. Sin fotos en esta fase.
- **Resumen automático con IA**: pros y contras generados a partir de las reseñas acumuladas de cada vehículo, regenerado periódicamente.
- **Cuentas de usuario**: registro/login (email + Google), perfil básico.
- **Identidad visual completa**: dark mode, tipografía monospace, acentos eléctricos, Reanimated, y al menos un componente destacado con Skia.
- **Modo offline básico**: catálogo y reseñas disponibles sin conexión (PowerSync, más adelante en la secuencia).

## 2. Qué queda explícitamente fuera

- PostGIS / geolocalización — Fase 2.
- Supabase Realtime / WebSockets — Fase 3.
- Gamificación, kilometraje, leaderboards — muy a futuro, sin planificar en detalle todavía.
- iOS / Apple Developer Program — pausado por costo.
- Fotos en reseñas — evaluar como v1.1.
- Moderación avanzada (solo reporte de reseña + borrado manual desde Supabase).

## 3. Stack técnico de esta fase

| Capa | Herramienta | Uso en esta fase |
|---|---|---|
| App | React Native + Expo | Toda la UI, target Android (Play Store) primero |
| Estilos | NativeWind | Sistema de diseño (dark mode, tema) |
| Animación | Reanimated | Transiciones, micro-interacciones |
| Gráficos | React Native Skia | 1-2 componentes visuales destacados |
| Offline | PowerSync + SQLite | Catálogo y reseñas sin conexión *(pendiente)* |
| Backend | Supabase | Postgres, Auth (GoTrue), Storage *(proyecto creado)* |
| Catálogo | Nómina oficial del SII (descarga directa) + script Python | **Ya importado — 81.623 vehículos** |
| IA | Edge Function + Gemini/GPT-4o | Resumen pros/contras *(pendiente)* |

## 4. Modelo de datos

La tabla `vehicles` ya está creada y poblada según `supabase/schema.sql` (fuente de verdad del esquema). Campos principales: `sii_code` + `year` (llave única — un mismo `sii_code` se repite por cada año-modelo), `brand`, `model`, `version`, `vehicle_type`, `doors`, `engine_cc`, `horsepower`, `fuel_type`, `transmission`, `gears`, `drivetrain`, `equipment` (jsonb, ya decodificado desde las siglas), `fiscal_valuation`, `circulation_permit`, `ev_benefit_law_21505`, `valuation_year`.

Reimportar cada año cuando salga la nómina nueva del SII: cambiar `VALUATION_YEAR` en `scripts/import_sii_vehicles.py` y volver a correrlo — el `upsert` sobre `(sii_code, year)` actualiza las tasaciones existentes y agrega los modelos-año nuevos, sin duplicar filas.

Tablas que todavía faltan (definir cuando se llegue a esa parte del plan de trabajo):

```
profiles
  id (uuid, FK a auth.users)
  display_name
  avatar_url
  created_at

reviews
  id (uuid)
  vehicle_id (FK vehicles)
  user_id (FK profiles)
  rating (int 1-5)
  body (text)
  created_at

ai_summaries
  id (uuid)
  vehicle_id (FK vehicles, unique)
  pros (text[])
  cons (text[])
  based_on_review_count (int)
  generated_at
```

**Importante:** `fiscal_valuation` y `circulation_permit` no representan el precio de mercado del vehículo — son para el permiso de circulación. No mostrarlos en la app como si fueran el precio del auto.

## 5. Plan de trabajo

1. **Setup del proyecto** — ✅ **completo**
   - [x] Monorepo (Turborepo) con `apps/mobile`.
   - [x] Conectar el proyecto Expo a Supabase.
   - [x] Expo inicializado con NativeWind + Reanimated (verificado).

2. **Base de datos y catálogo** — ✅ **completo**
   - [x] Tablas creadas en Supabase (`supabase/schema.sql`).
   - [x] Mercado confirmado: Chile.
   - [x] Catálogo importado: 81.611 filas desde la nómina del SII.

3. **Autenticación** ← *siguiente paso*
   - [ ] `[AGENTE]` Tabla `profiles` en Supabase conectada a `auth.users` via trigger.
   - [ ] `[AGENTE]` Supabase Auth (Registro e Inicio de sesión con Email/Contraseña).
   - [ ] `[BLOQUEADO: requiere GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET]` Login con Google (UI lista, se activa cuando se pasen las credenciales).
   - [ ] `[AGENTE]` Pantalla de Perfil de usuario básica (editar nombre, foto de perfil, cerrar sesión).

4. **UI del catálogo**
   - [ ] `[AGENTE]` Pantalla de listado con búsqueda/filtro (ya hay datos reales para probar contra los 81.623 registros).
   - [ ] `[AGENTE]` Ficha de detalle del vehículo (specs + equipamiento + reseñas + resumen IA).
   - [ ] `[AGENTE]` Aplicar el sistema de diseño desde esta pantalla en adelante.

5. **Reseñas**
   - [ ] `[AGENTE]` Formulario de reseña (estrellas + texto).
   - [ ] `[AGENTE]` Listado de reseñas en la ficha del vehículo.
   - [ ] `[AGENTE]` Reporte básico de reseña.

6. **Offline (PowerSync)**
   - [ ] `[BLOQUEADO: requiere POWERSYNC_URL, POWERSYNC_TOKEN]` Integrar PowerSync — recién cuando los pasos 1-5 ya funcionen online.
   - [ ] `[AGENTE]` Probar el flujo "escribir reseña sin señal → recuperar conexión → se sincroniza".

7. **Resumen con IA**
   - [ ] `[BLOQUEADO: requiere GEMINI_API_KEY o OPENAI_API_KEY]` Edge Function que genera pros/contras en JSON estructurado.
   - [ ] `[AGENTE]` Job periódico que regenera resúmenes de vehículos con reseñas nuevas.
   - [ ] `[AGENTE]` Mostrar el resumen en la ficha del vehículo, indicando que es generado por IA.

8. **Pulido y estados vacíos**
   - [ ] `[AGENTE]` Onboarding corto.
   - [ ] `[AGENTE]` Estados vacíos.
   - [ ] `[AGENTE]` Manejo de errores de red visible.

9. **Preparación para Play Store**
   - [ ] `[AGENTE]` Ícono y splash screen base.
   - [ ] `[HUMANO]` Redactar y aprobar la política de privacidad; `[AGENTE]` la maqueta.
   - [ ] `[HUMANO]` Prueba cerrada en Play Console (12 testers, 14 días).

## 6. Checklist de "listo para lanzar"

- [ ] Un usuario nuevo puede registrarse, buscar un auto, leer su resumen IA y dejar una reseña sin fricción.
- [x] El catálogo tiene una cantidad más que suficiente de vehículos para que la app no se sienta vacía (81.623).
- [ ] El modo offline probado en un dispositivo real.
- [ ] Canal para recibir feedback de los primeros usuarios.
- [ ] Política de privacidad publicada. `[HUMANO]`
- [ ] Prueba cerrada en Play Console completada. `[HUMANO]`

## 7. Métricas a observar después del lanzamiento

- Retención (¿vuelve la gente al día siguiente / a la semana?).
- Conversión de "vio un vehículo" a "dejó una reseña".
- Vehículos más buscados sin resultados.
- Errores/crashes (Sentry u otra herramienta).

## 8. Más adelante (sin planificar en detalle todavía)

Directorio de talleres/concesionarias (geolocalización) y, mucho más adelante, la parte social/gamificación. El catálogo y la base de usuarios de Fase 1 se reutilizan directamente cuando llegue el momento.
