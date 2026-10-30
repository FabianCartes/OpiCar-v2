# Design Spec: Animación 3D de Escala y Desvanecimiento al Deslizar Lista de Autos

**Fecha:** 2026-08-11  
**Estado:** Aprobado por el usuario  
**Autor:** Antigravity AI & Conductor OpiCar  

---

## 1. Visión General

Implementar una animación fluida de escala (`scale`) y opacidad (`opacity`) ejecutada a nivel nativo (60-120 fps) al deslizar la lista vertical de vehículos en `CatalogScreen.tsx`.

### Comportamiento Visual:
- Las tarjetas emergentes por el extremo inferior entran ligeramente encogidas (`scale: 0.85`) y con menor opacidad (`opacity: 0.4`).
- Al acercarse al centro/foco de lectura, se agrandan suavemente hasta el 100% de su tamaño (`scale: 1.0`) y opacidad completa (`opacity: 1.0`).
- Al aproximarse y salir por la parte superior, vuelven a encogerse (`scale: 0.85`) y difuminarse (`opacity: 0.4`), logrando una sensación de profundidad 3D sin saltos visuales.

---

## 2. Detalles Técnicos de Implementación

- Utilizar `Animated.FlatList` de `react-native` vinculado a un valor `scrollY` con `useNativeDriver: true`.
- Encapsular cada `VehicleCard` dentro de un `<Animated.View style={{ transform: [{ scale }], opacity }}>`.
- Interpolar valores dinámicamente según la posición del scroll (`scrollY`) e índice de cada tarjeta (`ITEM_SIZE = 96px`).

---

## 3. Plan de Verificación

- Compilar con `npx tsc --noEmit` en `apps/mobile/`.
- Probar el desplazamiento suave a 60 fps en la app.
