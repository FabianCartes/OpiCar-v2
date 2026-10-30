# Design Spec: Refactorización de Jerarquía de Color en OpiCar

**Fecha:** 2026-08-11  
**Estado:** Aprobado por el usuario  
**Propósito:** Reorganizar la jerarquía visual de colores reduciendo la saturación del rojo (#C1121F) y estableciendo el naranja (#E85002) como acento primario frecuente y los tonos neutros para elementos secundarios.

---

## 1. Paleta de Colores de Jerarquía

| Rol | Color Hex | Uso Destinado |
|---|---|---|
| **Acento Primario** | `#E85002` (Naranja OpiCar) | Elementos que se repiten con frecuencia (chips activos, estrellas/badges con reseñas, vehículos activos, favoritos). |
| **Texto sobre Acento** | `#2B1200` (Café Oscuro) | Texto con alto contraste sobre fondo `#E85002`. |
| **Acento Secundario (Destacado/Especial)** | `#C1121F` (Rojo OpiCar) | Identidad de marca (Logo "Car"), borde de resumen inteligente, acciones destructivas (Cerrar sesión, Eliminar). |
| **Neutro Primario** | `#F9F9F9` / `#FFFFFF` | Títulos principales, nombres de modelos y texto primario. |
| **Neutro Secundario** | `#A7A7A7` / `#8A8A8A` / `#B0B0B0` | Subtítulos, chevrons de navegación, "Limpiar filtros", botones inactivos. |
| **Neutro Muted / Sin Reseñas** | `#5A5A5A` / `#333333` | Badges sin reseñas (0.0), silueta sin reseñas, corazón no favorito. |
| **Fondos Oscuros** | `#000000` / `#141414` / `#121212` | Fondos de pantalla, tarjetas y contendores. |

---

## 2. Cambios Especificados por Componente

### A. Componente `VehicleCard.tsx`
1. **Rating Badge**:
   - `rating > 0`: Fondo `#E85002`, estrella e ícono/texto `#2B1200` en negrita.
   - `rating == 0`: Fondo `#141414` con borde `#333333`, estrella y texto `#5A5A5A`.
2. **Silueta de Auto**:
   - `rating > 0` o `reviewCount > 0`: Ícono `#E85002`.
   - `rating == 0` y `reviewCount == 0`: Ícono `#5A5A5A`.
3. **Flecha/Chevron de Navegación**:
   - Cambiar de `#C1121F` a `#8A8A8A`.
4. **Ícono de Corazón/Favorito**:
   - No favorito: `#5A5A5A` (outline `heart-outline`).
   - Favorito: `#E85002` (relleno `heart`).

### B. Componente `CatalogScreen.tsx`
1. **Chip de Filtro de Marca Activo**:
   - Seleccionado: Fondo `#E85002`, borde `#E85002`, texto `#2B1200` font-bold.
   - Inactivo: Fondo `#141414`, borde `#262626`, texto `#A7A7A7`.
2. **Capitalización de Marcas**:
   - Aplicar `toTitleCase(brand)` a todas las marcas (ej. "Toyota", "Chevrolet", "Hyundai" en lugar de "TOYOTA").
3. **Botón "Paquetes" Header**:
   - Borde neutro `#333333`, texto e ícono `#B0B0B0`.
4. **Avatar de Usuario (Inicial)**:
   - Fondo `#141414` con borde `#262626`, texto blanco `#F9F9F9`.
5. **Botón Grilla/Grid (Junto al Buscador)**:
   - Fondo `#141414`, borde `#262626`, ícono `#B0B0B0`.
6. **Texto "Limpiar filtros"**:
   - Color `#8A8A8A` subrayado.
7. **Botón "Ver más marcas"**:
   - Borde `#333333`, texto e ícono `#B0B0B0`.

---

## 3. Plan de Verificación

- Compilación TypeScript con `npx tsc --noEmit` en `apps/mobile/`.
- Revisar que el logo "Car" mantenga `#C1121F`.
- Confirmar contraste del texto `#2B1200` sobre chips/badges `#E85002`.
