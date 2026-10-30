# OpiCar — Fase 2: Directorio de talleres y concesionarias

> Actualización 29-10-2026: este documento conserva la visión y planificación histórica. Para instalación, funcionalidades verificadas y pendientes vigentes, consultar `README.md` y `docs/audits/2026-10-29/VERIFICACION.md`. Las menciones de PowerSync, mapas, convoys y funciones sociales son objetivos futuros, no funciones implementadas.

> **Nota para cualquier agente de código que lea este documento:** misma convención que el documento de Fase 1.
> - `[AGENTE]` → ejecutable de forma autónoma.
> - `[BLOQUEADO: requiere X]` → tuya, pero no puedes avanzar hasta que exista esa variable/credencial.
> - `[HUMANO]` → no es tarea de código.
> - `[x]` → ya está hecho.
>
> Sin plazos fijos — este proyecto no tiene fecha de entrega.

**Prerrequisito de esta fase:** Fase 1 (catálogo, reseñas, auth, IA) debe estar funcionando antes de empezar esto — el directorio reutiliza directamente el catálogo de vehículos y la base de usuarios que ya existen, no se parte de cero.

**Objetivo:** convertir OpiCar en el "Yelp automotriz" — un directorio geolocalizado de talleres y concesionarias, con reseñas de la comunidad y salida directa a Google Maps/Waze para iniciar una ruta.

---

## 1. Alcance funcional — qué SÍ entra

- **Mapa interactivo** con talleres/concesionarias cercanos a la ubicación del usuario.
- **Búsqueda/filtro** por tipo de negocio y distancia.
- **Ficha de detalle** de cada negocio: nombre, dirección, horario, teléfono, reseñas.
- **Reseñas de negocios** (mismo patrón que las reseñas de autos: estrellas 1-5 + texto).
- **Deep linking** a Google Maps y Waze para iniciar ruta con un toque.
- **Directorio semilla vía Google Places API** — no se espera a que los usuarios carguen los negocios desde cero; se puebla inicialmente con datos ya existentes en Google Places, igual que se hizo con el catálogo de vehículos desde el SII.

## 2. Qué queda explícitamente fuera

- Reservas/citas con talleres (booking) — no es parte de esta fase.
- Perfiles de negocio administrados por el dueño (que un taller "reclame" su ficha) — más adelante.
- Convoys / gamificación — Fase 3, sin tocar todavía.

## 3. Stack técnico de esta fase

| Capa | Herramienta | Uso |
|---|---|---|
| Geolocalización en BD | PostGIS (extensión de Postgres, ya disponible en Supabase) | Consultas de "negocios cercanos", ordenar por distancia |
| Ubicación del usuario | Expo Location | Pedir permiso y obtener coordenadas del dispositivo |
| Semilla de datos | Google Places API | Poblar el directorio inicial de talleres/concesionarias |
| Mapa | Google Maps SDK (o `react-native-maps`) | Mostrar el mapa interactivo dentro de la app |
| Rutas | Deep links (`google.navigation:` / esquema de Waze) | Abrir la app externa con la ruta ya cargada |

## 4. Modelo de datos

Dos tablas nuevas, además de las que ya existen de Fase 1 (`vehicles`, `profiles`, `reviews`, `ai_summaries`):

```
businesses
  id (uuid)
  name
  type              -- "taller" | "concesionaria" | otros, por definir
  address
  location          -- geography(Point, 4326) — columna PostGIS
  phone
  hours             -- jsonb, horario por día
  google_place_id   -- referencia externa, para reimportar/actualizar desde Places
  created_at

business_reviews
  id (uuid)
  business_id (FK businesses)
  user_id (FK profiles)
  rating (int 1-5)
  body (text)
  created_at
```

Índice geoespacial sobre `businesses.location` (GiST) para que las consultas de "negocios a X km" sean rápidas incluso con miles de registros.

## 5. Plan de trabajo

1. **Activar PostGIS y crear tablas**
   - [ ] `[BLOQUEADO: requiere SUPABASE_SERVICE_ROLE_KEY]` Activar la extensión PostGIS en Supabase y correr el SQL de las tablas de este documento.

2. **Semilla del directorio**
   - [ ] `[HUMANO]` Obtener una API key de Google Places (Google Cloud Console, mismo proyecto que ya se usa para OAuth) → `GOOGLE_PLACES_API_KEY`.
   - [ ] `[BLOQUEADO: requiere GOOGLE_PLACES_API_KEY]` Script de importación (mismo patrón que `import_sii_vehicles.py`): consulta Google Places por tipo de negocio + ciudad/zona, y carga los resultados a `businesses`.

3. **Ubicación y permisos**
   - [ ] `[AGENTE]` Integrar Expo Location, manejar el flujo de permiso (aceptado/denegado/nunca preguntar) con un estado vacío razonable si el usuario lo niega.

4. **UI del directorio**
   - [ ] `[AGENTE]` Vista de mapa con los negocios cercanos.
   - [ ] `[AGENTE]` Vista de lista, ordenada por distancia, con filtro por tipo.
   - [ ] `[AGENTE]` Ficha de detalle del negocio.

5. **Reseñas de negocios**
   - [ ] `[AGENTE]` Formulario y listado de reseñas, reutilizando el componente ya construido para reseñas de autos en Fase 1.

6. **Deep linking**
   - [ ] `[AGENTE]` Botón "Cómo llegar" que abre Google Maps o Waze (lo que el usuario tenga instalado) con la ruta precargada.

7. **Pulido**
   - [ ] `[AGENTE]` Estados vacíos (sin negocios cercanos, sin permiso de ubicación, sin resultados de búsqueda).

## 6. Checklist de "listo para esta fase"

- [ ] Un usuario puede ver talleres/concesionarias cerca de su ubicación sin haber cargado nada manualmente (gracias a la semilla de Places).
- [ ] Puede dejar una reseña de un negocio con la misma fluidez que ya tiene para reseñar un auto.
- [ ] El botón de "cómo llegar" abre correctamente Maps o Waze en un dispositivo real.
- [ ] Las consultas de "negocios cercanos" responden rápido incluso con el directorio ya poblado (índice PostGIS funcionando).

---

## 7. Identidad visual de la app

*(Esto no es específico de esta fase — aplica a toda la app, Fase 1 incluida. Se documenta acá como referencia central para no repetir hex codes por todo el código.)*

### Paleta — "Branding"

| Token | Uso | Hex |
|---|---|---|
| `background` | Fondo base de toda la app | `#000000` |
| `surface` | Tarjetas, inputs, superficies elevadas | `#333333` |
| `border` | Bordes sutiles, separadores | `#333333` |
| `text-primary` | Texto principal | `#F9F9F9` |
| `text-secondary` | Texto secundario, labels, placeholders | `#A7A7A7` |
| `text-muted` | Texto terciario, menos énfasis | `#646464` |
| `accent-primary` | Naranja — color de marca, íconos activos, CTA principal | `#E85002` |
| `accent-secondary` | Rojo — detalles que resaltan, calificaciones altas, degradados | `#C1121F` |

Filosofía de uso: **fondo y superficies siempre en negro/gris, nunca en color.** El naranja y el rojo se reservan para lo que realmente necesita destacar (acciones principales, calificaciones, ícono activo) — no se usan como color de fondo de pantallas completas.

### Gradientes

Tres tratamientos posibles, cada uno con un uso recomendado distinto — no son intercambiables entre sí:

**Brasas** — glow radial, el más dramático:
```css
background: radial-gradient(circle at 30% 50%, #E85002 0%, #C1121F 45%, #000000 85%);
```
Uso: momentos puntuales muy destacados (pantalla de bienvenida, fondo detrás de un ícono hero). No repetir en tarjetas comunes — pierde impacto si se usa seguido.

**Filo** — diagonal negro a rojo/naranja, el más versátil:
```css
background: linear-gradient(115deg, #000000 0%, #333333 35%, #C1121F 70%, #E85002 100%);
```
Uso recomendado por defecto: bordes de tarjeta destacada, botón de acción principal, separadores entre secciones.

**Acero encendido** — los cinco colores de la paleta en una sola franja:
```css
background: linear-gradient(90deg, #A7A7A7 0%, #F9F9F9 18%, #333333 42%, #C1121F 72%, #E85002 100%);
```
Uso: elementos decorativos puntuales (una barra, un separador visual). No usar detrás de texto ni en superficies grandes — es demasiado ocupado para eso.

**Regla general:** cuando dudes entre los tres, usa **Filo** — es el que mejor equilibra impacto visual con legibilidad, y funciona en más contextos (botones, bordes, divisores) sin agotar al usuario visualmente.
