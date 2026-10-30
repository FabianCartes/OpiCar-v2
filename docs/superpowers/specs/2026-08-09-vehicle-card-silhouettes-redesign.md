# Design Spec: Rediseño de Tarjetas de Vehículos con Siluetas Vectoriales Nativas

**Fecha:** 2026-08-09  
**Estado:** Aprobado por el usuario  
**Autor:** Antigravity AI & Conductor OpiCar  

---

## 1. Visión General

Rediseñar las tarjetas de la lista de vehículos (`VehicleCard.tsx`) en la aplicación móvil **OpiCar v2** para coincidir exactamente con la referencia visual solicitada por el usuario.

El nuevo diseño elimina la visualización de tipo de combustible (ej. Bencina) y la cilindrada en CC, mostrando de forma prominente:
- Un contenedor lateral izquierdo con la **silueta vectorial** del vehículo según su tipo de carrocería (Sedán, Hatchback, Pickup, SUV 4x4, Deportivo, Moto, Van, Convertible, etc.).
- Subtítulo con marca y rango de años (ej. `Chevrolet · 1970–1976`).
- Nombre del modelo destacado en negrita.
- Badge naranja de calificación/likes (`★ 5.0` o `♥ Likes`).
- Tipo de carrocería en texto claro (ej. `Sedán`).
- Cantidad total de versiones del modelo (ej. `12 versiones`).
- Flecha/chevron de navegación a la derecha.

---

## 2. Clasificación de Siluetas Vectoriales

Se crea un utilitario para determinar automáticamente el tipo de carrocería y el ícono vectorial correspondiente usando `@expo/vector-icons` (`MaterialCommunityIcons` / `Ionicons`).

### Mapeo de Carrocerías e Íconos:
- **Moto**: `motorbike` (`MaterialCommunityIcons`) - Detectado por palabras clave: *MOTO, SCOOTER, NINJA, CBR, YZF, GSX, VESPA, HARLEY, KTM, DUCATI*.
- **Pickup / Camioneta**: `truck-pickup` (`MaterialCommunityIcons`) - Detectado por: *CAMIONETA, PICKUP, RAM, SILVERADO, F-150, RANGER, HILUX, D-MAX, L200, CABINA, CHASSIS*.
- **SUV / 4x4**: `car-suv` (`MaterialCommunityIcons`) - Detectado por: *SUV, 4X4, AWD, CROSSOVER, JEEP, EXPLORER, CHEROKEE, PRADO, FORTUNER, RAV4, TUCSON, SPORTAGE, SANTA FE, Q5, X5, X3, STATION WAGON*.
- **Hatchback**: `car-hatchback` (`MaterialCommunityIcons`) - Detectado por: *HATCHBACK, HB, SPORTBACK, GTI, YARIS HB, POLO, GOLF, SWIFT, 208, 308, CLIO, SANDERO*.
- **Deportivo**: `car-sports` (`MaterialCommunityIcons`) - Detectado por: *COUPE, MUSTANG, CAMARO, CHALLENGER, 911, FERRARI, LAMBORGHINI, CORVETTE, SUPRA, GT-R, AMG, PORSCHE*.
- **Convertible**: `car-convertible` (`MaterialCommunityIcons`) - Detectado por: *CONVERTIBLE, CABRIO, CABRIOLET, SPIDER, ROADSTER*.
- **Van / Furgón**: `van-utility` (`MaterialCommunityIcons`) - Detectado por: *FURGON, MINIBUS, BUS, VAN, TRANSIT, SPRINTER, DUCATO, BERLINGO, PARTNER, KANGOO, N300, N400*.
- **Sedán / Auto**: `car-sedan` (`MaterialCommunityIcons`) - Tipo predeterminado para automóviles sedán y clásicos.

---

## 3. Componentes Afectados

1. [apps/mobile/src/utils/vehicleHelpers.ts](file:///c:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/utils/vehicleHelpers.ts) [NUEVO]: Utilitario de detección de tipo de carrocería e ícono.
2. [apps/mobile/src/components/VehicleCard.tsx](file:///c:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/components/VehicleCard.tsx) [MODIFICAR]: Rediseño de la tarjeta con silueta en caja contenedora, eliminación de CC/bencina, badge naranja y número de versiones.
3. [apps/mobile/src/screens/CatalogScreen.tsx](file:///c:/Users/fabia/Desktop/OpiCar-v2/apps/mobile/src/screens/CatalogScreen.tsx) [MODIFICAR]: Compatibilidad con el nuevo `VehicleCard`.

---

## 4. Plan de Verificación

- Verificar compilación con `npx tsc --noEmit` en `apps/mobile/`.
- Comprobar la correcta representación visual en la app.
