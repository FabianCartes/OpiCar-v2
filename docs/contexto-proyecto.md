# OpiCar: El Ecosistema Definitivo para el Mundo Automotriz

> Actualización 29-10-2026: este documento conserva la visión y planificación histórica. Para instalación, funcionalidades verificadas y pendientes vigentes, consultar `README.md` y `docs/audits/2026-10-29/VERIFICACION.md`. Las menciones de PowerSync, mapas, convoys y funciones sociales son objetivos futuros, no funciones implementadas.

## 1. Visión y Descripción del Proyecto

OpiCar nace con la ambición de convertirse en la plataforma integral de referencia para los entusiastas del motor, compradores de vehículos y conductores diarios. Más que un simple catálogo de automóviles, OpiCar es un ecosistema interactivo que fusiona la utilidad de las reseñas colaborativas, la practicidad de un directorio de servicios geolocalizados y la emoción de una red social gamificada.

El proyecto se sostiene sobre tres pilares fundamentales:

*   **Inteligencia y Comunidad (El "Letterboxd" de los autos):** OpiCar empodera a los usuarios en su decisión de compra. La plataforma ofrece un catálogo detallado de vehículos con estadísticas precisas, donde la comunidad puede dejar reseñas, fotografías y calificaciones de 1 a 5 estrellas. Para optimizar la experiencia, el sistema emplea Inteligencia Artificial para generar resúmenes automáticos y neutrales basados en miles de opiniones, permitiendo a los usuarios conocer los pros y contras de un vehículo en segundos.
*   **Servicios y Movilidad (El "Yelp" Automotriz):** La aplicación facilita el mantenimiento y la logística del conductor. Cuenta con un directorio geolocalizado e interactivo de concesionarias, talleres mecánicos y servicios automotrices cercanos, enriquecido con reseñas de la comunidad y enlaces directos (deep linking) para iniciar rutas instantáneas a través de Google Maps o Waze.
*   **Social y Gamificación (El "Strava" del Motor):** La "killer feature" de OpiCar es su enfoque en la experiencia de conducción compartida. Introduce la mecánica de Convoys (Caravanas), que permite a grupos de amigos o clubes automotrices compartir su ubicación en tiempo real en un mapa privado durante sus rutas. Además, fomenta la participación mediante un contador de kilometraje personal, estableciendo leaderboards (tablas de clasificación) semanales, mensuales y anuales, inyectando un espíritu de sana competencia en la comunidad.

Diseñada bajo una filosofía Mobile-First y Local-First, OpiCar garantiza un rendimiento excepcional y conectividad ininterrumpida, permitiendo a los usuarios disfrutar de sus rutas, registrar su kilometraje y consultar datos incluso en lugares remotos sin cobertura de red.

---

## 2. Stack Tecnológico y Requerimientos (Arquitectura 2026)

Para cumplir con el ambicioso roadmap manteniendo una sola base de código escalable para Web, iOS y Android, se ha definido el siguiente conjunto de herramientas y tecnologías modernas:

### Arquitectura Core y Frontend
*   **Framework Principal:** React Native con Expo. Permite el desarrollo multiplataforma (Web, App Store, Play Store) con una base de código unificada en JavaScript/TypeScript.
*   **Sincronización Offline (Local-First):** PowerSync + SQLite. Garantiza que la aplicación funcione sin internet (vital para rutas en zonas sin señal) y sincroniza los datos automáticamente en segundo plano al recuperar la conexión.

### Diseño y Experiencia de Usuario (UI/UX)
*   **Estilos:** NativeWind. Permite utilizar la utilidad y rapidez de las clases de Tailwind CSS directamente en React Native.
*   **Animaciones:** React Native Reanimated. Ejecuta transiciones complejas a 60/120fps directamente en el hilo de la UI, asegurando fluidez nativa.
*   **Efectos Gráficos Avanzados:** React Native Skia. Motor gráfico 2D utilizado para crear efectos premium como cristal esmerilado (glassmorphism), brillos de neón y tacómetros/velocímetros interactivos.
*   **Lineamientos UX:**
    *   Dark Mode por defecto (estilo telemetría / tablero deportivo).
    *   Tipografía monospace para datos técnicos y estadísticas.
    *   Colores de acento eléctricos/vibrantes.
    *   Integración de respuestas hápticas (vibraciones) mediante expo-haptics.

### Backend, Base de Datos y Geolocalización
*   **Backend as a Service (BaaS):** Supabase. Proporciona una base de datos escalable, autenticación de usuarios (GoTrue) y almacenamiento en la nube (Storage) para fotografías, eliminando la necesidad de crear una API desde cero.
*   **Base de Datos Relacional:** PostgreSQL (alojada en Supabase).
*   **Geolocalización:** PostGIS. Extensión de PostgreSQL fundamental para calcular distancias, radios de búsqueda de talleres y manejar coordenadas GPS.
*   **Tiempo Real:** Supabase Realtime (WebSockets). Utilizado exclusivamente cuando hay conexión para la transmisión de ubicación en vivo durante los Convoys.

### Inteligencia Artificial
*   **Motores:** API de Gemini (Google) o GPT-4o (OpenAI).
*   **Implementación:** A través de Edge Functions (Supabase). La IA operará en segundo plano procesando resúmenes de reseñas periódicamente y auto-completando especificaciones técnicas de los vehículos, evitando costos excesivos por llamadas en tiempo real desde el cliente.

---

## 3. Hoja de Ruta de Desarrollo 

Para mitigar riesgos y asegurar lanzamientos constantes, el desarrollo se divide en tres fases estratégicas:

### Fase 1: El MVP Informativo
*   Configuración de Supabase (Auth, DB, Storage).
*   Desarrollo de la UI del catálogo de autos.
*   Sistema de calificación (5 estrellas) y creación de reseñas.
*   Integración de Edge Functions para los resúmenes con IA.
*   *Hito:* Lanzamiento de la versión Web para indexación SEO.

### Fase 2: El Directorio y Mapas 
*   Implementación de PostGIS en la base de datos.
*   Creación del mapa de talleres, automotoras y concesionarias.
*   Lógica de cálculo de distancias y geolocalización del dispositivo.
*   Integración de botones Deep Link hacia Waze y Google Maps.

### Fase 3: El Motor Social y Modo Offline     
*   Implementación de la arquitectura Local-First con PowerSync y SQLite.
*   Sistema de rastreo de kilometraje en segundo plano.
*   Desarrollo de los Convoys usando Supabase Realtime para la visualización en vivo de amigos.
*   Creación de perfiles de usuario avanzados y Leaderboards de kilometraje.
*   *Hito:* Lanzamiento oficial en App Store y Google Play.
