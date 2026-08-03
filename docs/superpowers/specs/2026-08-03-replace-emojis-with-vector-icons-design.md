# Design Spec: Sustitución de Emojis por Íconos Vectoriales Nativos en OpiCar v2

**Fecha:** 2026-08-03  
**Estado:** Aprobado por el usuario  
**Autor:** Antigravity AI & Conductor OpiCar  

---

## 1. Visión General

Reemplazar de forma integral todos los emojis de texto plano en la aplicación móvil **OpiCar v2** por íconos vectoriales nativos de la librería `@expo/vector-icons` (`Ionicons` y `MaterialCommunityIcons`). Esto le dará a la interfaz una estética más limpia, profesional, moderna y coherente con un tablero de telemetría automotriz en modo oscuro.

---

## 2. Requisitos y Alcance

### 2.1 Requisitos Funcionales
- Eliminar el 100% de los caracteres emoji en todas las pantallas y componentes de `apps/mobile/src/`.
- Renderizar íconos vectoriales escalables con soporte de color temático (Naranja `#E85002`, Dorado `#FFB703`, Rojo `#C1121F`, Gris `#A7A7A7`, Blanco `#F9F9F9`).
- Mantener la accesibilidad, legibilidad y el comportamiento dinámico de los componentes.

### 2.2 Requisitos Técnicos
- Utilizar `@expo/vector-icons` (incluido nativamente en el SDK 54 de Expo).
- Crear un componente reutilizable `Icon` o utilizar `Ionicons` / `MaterialCommunityIcons` directamente en los componentes JSX.

---

## 3. Mapeo Definitivo de Íconos

| Emoji Anterior | Componente / Ubicación | Ícono Vectorial Elegido | Familia | Color Asignado |
| :---: | :--- | :--- | :---: | :---: |
| **📅** | Filtros de año, tarjetas y badges | `calendar-outline` | `Ionicons` | `#E85002` / `#F9F9F9` |
| **🏷️** | Badges de versiones y trims | `pricetag-outline` | `Ionicons` | `#E85002` |
| **⛽** | Tipo de combustible | `gas-station-outline` | `MaterialCommunityIcons` | `#F9F9F9` / `#A7A7A7` |
| **⚡** | Cilindrada / Potencia | `flash-outline` | `Ionicons` | `#A7A7A7` |
| **⚙️** | Transmisión y opciones | `settings-outline` | `Ionicons` | `#A7A7A7` |
| **🚗** | Vehículos, insignias y estados | `car-outline` | `Ionicons` | `#E85002` / `#F9F9F9` |
| **🌟** | Opinión General del Modelo | `sparkles-outline` | `Ionicons` | `#E85002` |
| **⭐** | Calificación en estrellas | `star` / `star-outline` | `Ionicons` | `#FFB703` |
| **👤** | Avatar de usuario / perfil | `person-circle-outline` | `Ionicons` | `#F9F9F9` |
| **✍️** | Botón Escribir Reseña | `create-outline` | `Ionicons` | `#FFFFFF` |
| **✏️** | Botón Editar Reseña/Perfil | `pencil-outline` | `Ionicons` | `#FFFFFF` / `#E85002` |
| **💬** | Sección y estadísticas de reseñas | `chatbubbles-outline` | `Ionicons` | `#E85002` |
| **🗑️** | Botón Eliminar Reseña | `trash-outline` | `Ionicons` | `#C1121F` |
| **📊** | Ficha de especificaciones técnicas | `bar-chart-outline` | `Ionicons` | `#E85002` |
| **🛠️** | Equipamiento incluido | `construct-outline` | `Ionicons` | `#E85002` |
| **🏎️** | Insignia Conductor Verificado | `speedometer-outline` | `Ionicons` | `#E85002` |
| **🏆** | Nivel de conductor | `trophy-outline` | `Ionicons` | `#FFB703` |
| **🚪** | Botón Cerrar Sesión | `log-out-outline` | `Ionicons` | `#C1121F` |
| **⚠️** | Alertas e IA (Contras) | `warning-outline` | `Ionicons` | `#FFB703` / `#C1121F` |
| **🔍** | Barra de búsqueda de modelos | `search-outline` | `Ionicons` | `#A7A7A7` |
| **🌐** | Botón Continuar con Google | `logo-google` | `Ionicons` | `#FFFFFF` |

---

## 4. Archivos Afectados

1. [apps/mobile/src/components/VehicleCard.tsx](file:///c:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/VehicleCard.tsx)
2. [apps/mobile/src/screens/CatalogScreen.tsx](file:///c:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/screens/CatalogScreen.tsx)
3. [apps/mobile/src/screens/VehicleDetailScreen.tsx](file:///c:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/screens/VehicleDetailScreen.tsx)
4. [apps/mobile/src/screens/ProfileScreen.tsx](file:///c:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/screens/ProfileScreen.tsx)
5. [apps/mobile/src/screens/AuthScreen.tsx](file:///c:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/screens/AuthScreen.tsx)
6. [apps/mobile/src/components/ReviewFormModal.tsx](file:///c:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/ReviewFormModal.tsx)
7. [apps/mobile/src/components/AiSummaryCard.tsx](file:///c:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/AiSummaryCard.tsx)

---

## 5. Plan de Verificación

- Ejecutar `npx tsc --noEmit` en `apps/mobile/` para garantizar 0 errores de compilación.
- Verificar que la renderización de todos los íconos sea fluida y sin desalineaciones de texto.
