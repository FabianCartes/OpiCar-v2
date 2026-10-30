# Design Spec: Mejoras de UI - Perfil de Usuario, Desvanecimientos y Selector de Marcas Completo

**Fecha:** 2026-08-09  
**Estado:** Aprobado por el usuario  
**Autor:** Antigravity AI & Conductor OpiCar  

---

## 1. Visión General

Este documento detalla tres mejoras clave de UI/UX en la aplicación móvil **OpiCar v2**:

1. **Efectos de Desvanecimiento (Gradient Fade Overlays)**: Eliminación del corte abrupto en las listas al deslizar, agregando capas de degradas suave con `LinearGradient`.
2. **Selector Completo de Marcas (`AllBrandsModal.tsx`)**: Inclusión de un botón "Ver todas (261)" y un modal interactivo con buscador para seleccionar cualquiera de las 261 marcas de la base de datos.
3. **Rediseño Centrado del Perfil de Usuario (`ProfileScreen.tsx`)**: Credencial de conductor con avatar centrado, badge de verificado, grilla de 3 métricas (Reseñas, Favoritos, Paquetes) y accesos directos.

---

## 2. Componentes Afectados

1. [apps/mobile/src/components/AllBrandsModal.tsx](file:///c:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/AllBrandsModal.tsx) [NUEVO]: Modal de búsqueda y selección de 261 marcas.
2. [apps/mobile/src/screens/CatalogScreen.tsx](file:///c:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/screens/CatalogScreen.tsx) [MODIFICAR]: Integración de desvanecimientos superiores/laterales y botón/modal de marcas.
3. [apps/mobile/src/screens/ProfileScreen.tsx](file:///c:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/screens/ProfileScreen.tsx) [MODIFICAR]: Rediseño con avatar centrado, badge verificado, métricas y acciones.

---

## 3. Plan de Verificación

- Compilar con `npx tsc --noEmit` en `apps/mobile/`.
- Validar que no haya desalineaciones en dispositivos.
