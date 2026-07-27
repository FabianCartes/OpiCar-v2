# OpiCar — Fase 1: MVP de lanzamiento

**Objetivo de esta fase:** lanzar la versión más pequeña de OpiCar que ya entregue valor por sí sola — el catálogo de vehículos con reseñas de la comunidad y resúmenes generados por IA — para empezar a recibir usuarios reales, feedback y datos de uso mientras el directorio geolocalizado (Fase 2) y los convoys/gamificación (Fase 3) siguen en desarrollo.

Esta fase no depende de que existan otros usuarios para ser útil: alguien puede abrir la app, buscar un auto, leer el resumen de pros/contras y dejar su propia reseña sin necesitar una comunidad previa. Eso es justo lo que la hace viable como primer lanzamiento.

---

## 1. Alcance funcional — qué SÍ entra

- **Catálogo de vehículos**: listado y búsqueda por marca/modelo/año, ficha de detalle con specs básicas (motor, tracción, transmisión, consumo, segmento).
- **Reseñas de usuarios**: calificación de 1 a 5 estrellas + texto. Sin fotos en esta fase (se agregan en una iteración posterior si el tiempo lo permite).
- **Resumen automático con IA**: pros y contras generados a partir de las reseñas acumuladas de cada vehículo, regenerado periódicamente (no en tiempo real por request).
- **Cuentas de usuario**: registro/login (email + Google/Apple), perfil básico (nombre, foto, autos que posee o ha manejado).
- **Identidad visual completa**: dark mode, tipografía monospace para datos técnicos, acentos eléctricos, animaciones (Reanimated) y al menos un componente destacado con Skia (por ejemplo, un velocímetro o gráfico de calificación en la ficha del vehículo). Es barato incluirla desde ya porque es transversal a toda la app, no específica de una fase futura.
- **Modo offline básico**: catálogo y reseñas ya cargadas se pueden ver sin conexión (PowerSync); una reseña escrita sin señal se sincroniza al recuperar conexión.

## 2. Qué queda explícitamente fuera (para evitar scope creep)

- PostGIS / geolocalización — no se necesita hasta el directorio de talleres (Fase 2).
- Supabase Realtime / WebSockets — no se necesita hasta los convoys (Fase 3).
- Gamificación, kilometraje, leaderboards — Fase 3.
- Fotos en reseñas — evaluar como v1.1 post-lanzamiento, no bloquea el lanzamiento inicial.
- Moderación avanzada de contenido (solo lo mínimo: reporte de reseña + borrado manual desde el panel de Supabase).

Si durante el desarrollo aparece la tentación de adelantar algo de Fase 2 o 3 "porque ya que estamos", ese es exactamente el momento de volver a esta lista.

## 3. Stack técnico de esta fase

Del stack general, esto es lo que realmente se activa en Fase 1:

| Capa | Herramienta | Uso en esta fase |
|---|---|---|
| App | React Native + Expo | Toda la UI, target iOS/Android/Web |
| Estilos | NativeWind | Sistema de diseño (dark mode, tema) |
| Animación | Reanimated | Transiciones de navegación, micro-interacciones |
| Gráficos | React Native Skia | 1-2 componentes visuales destacados (no sobre-invertir aún) |
| Offline | PowerSync + SQLite | Catálogo y reseñas disponibles sin conexión |
| Backend | Supabase | Postgres, Auth (GoTrue), Storage (para futuras fotos) |
| IA | Edge Function + Gemini/GPT-4o | Job periódico que genera el resumen pros/contras |

No se toca PostGIS, Redis/Upstash ni Supabase Realtime todavía — eso reduce superficie de cosas que pueden fallar en el primer lanzamiento.

## 4. Modelo de datos inicial

Lo mínimo para que Fase 1 funcione (se amplía en fases posteriores, no hace falta diseñarlo todo hoy):

```
profiles
  id (uuid, FK a auth.users)
  display_name
  avatar_url
  created_at

vehicles
  id (uuid)
  brand
  model
  year
  segment
  specs (jsonb: motor, transmisión, tracción, consumo, etc.)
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

`ai_summaries` se regenera cuando `based_on_review_count` queda muy por debajo del conteo real de reseñas (por ejemplo, cada 10 reseñas nuevas o una vez al día, lo que ocurra primero).

## 5. Plan de trabajo — por dónde empezar

Pensado como una secuencia, no como sprints con fecha fija — cada punto depende del anterior:

1. **Setup del proyecto**
   - [ ] Monorepo (Turborepo o Nx) con `apps/mobile`.
   - [ ] Proyecto Supabase creado, variables de entorno configuradas.
   - [ ] Expo inicializado con NativeWind + Reanimated instalados y funcionando (una pantalla de prueba con animación básica es suficiente para validar el setup).

2. **Base de datos y catálogo**
   - [ ] Crear las tablas del punto 4 en Supabase (SQL o dashboard).
   - [ ] Definir el mercado/alcance inicial del catálogo (ej. los modelos más comunes en tu país o región) para no intentar cargar todo el mercado automotriz mundial de entrada.
   - [ ] Poblar una primera tanda de vehículos (curada manualmente o asistida por IA para estructurar specs, revisando que la información sea correcta).

3. **Autenticación**
   - [ ] Supabase Auth con email y al menos un login social (Google; Apple es obligatorio si publicas en iOS).
   - [ ] Pantalla de perfil básica.

4. **UI del catálogo**
   - [ ] Pantalla de listado con búsqueda/filtro simple.
   - [ ] Ficha de detalle del vehículo (specs + reseñas + resumen IA).
   - [ ] Aplicar el sistema de diseño (dark mode, tipografía, acentos) desde esta pantalla en adelante, no como paso final.

5. **Reseñas**
   - [ ] Formulario de reseña (estrellas + texto).
   - [ ] Listado de reseñas en la ficha del vehículo.
   - [ ] Reporte básico de reseña (para moderación mínima).

6. **Offline (PowerSync)**
   - [ ] Integrar PowerSync para que catálogo y reseñas queden disponibles sin conexión.
   - [ ] Probar explícitamente el flujo "escribir reseña sin señal → recuperar conexión → se sincroniza".

7. **Resumen con IA**
   - [ ] Edge Function que toma las reseñas de un vehículo y devuelve pros/contras en un JSON estructurado.
   - [ ] Job periódico (cron de Supabase o llamada manual por ahora) que recorre vehículos con reseñas nuevas y regenera su resumen.
   - [ ] Mostrar el resumen en la ficha del vehículo, con un texto claro de que es generado por IA.

8. **Pulido y estados vacíos**
   - [ ] Onboarding corto (2-3 pantallas máximo).
   - [ ] Estados vacíos (vehículo sin reseñas todavía, catálogo sin resultados de búsqueda).
   - [ ] Manejo de errores de red visible para el usuario (no solo consola).

9. **Preparación para tiendas**
   - [ ] Ícono, splash screen, screenshots.
   - [ ] Política de privacidad (obligatoria para ambas tiendas, y ya estás manejando datos de usuario).
   - [ ] Build de prueba interna (TestFlight / Internal testing de Play Store) con un grupo pequeño antes del lanzamiento público.

## 6. Checklist de "listo para lanzar"

- [ ] Un usuario nuevo puede registrarse, buscar un auto, leer su resumen IA y dejar una reseña sin fricción ni errores.
- [ ] El catálogo tiene una cantidad mínima de vehículos y reseñas semilla para que la app no se sienta vacía el día 1 (define tu propio número mínimo, pero que no sea cero).
- [ ] El modo offline fue probado en un dispositivo real, no solo en el emulador.
- [ ] Hay al menos un canal para recibir feedback de los primeros usuarios (puede ser tan simple como un botón "enviar feedback" que mande un email o un formulario).
- [ ] Política de privacidad publicada y enlazada desde la app.
- [ ] Build de prueba interna validada por al menos unas pocas personas fuera del equipo de desarrollo.

## 7. Métricas a observar después del lanzamiento

No hace falta un dashboard sofisticado desde el día 1, pero sí trackear:
- Retención (¿vuelve la gente al día siguiente / a la semana?).
- Tasa de conversión de "vio un vehículo" a "dejó una reseña".
- Vehículos más buscados sin resultados (te dice qué falta en el catálogo).
- Errores/crashes (Sentry u otra herramienta de monitoreo, aunque sea básica).

Estas métricas son las que van a justificar (o replantear) las prioridades de la Fase 2.

## 8. Hacia la Fase 2

Cuando Fase 1 esté estable y con usuarios reales, el salto natural es el directorio de talleres/concesionarias: ahí sí se activan PostGIS y la integración con Google Places/Maps. La base de usuarios y el catálogo de vehículos que ya existen en Fase 1 se reutilizan directamente (por ejemplo, vinculando "qué auto tienes" con "qué taller te recomendamos").