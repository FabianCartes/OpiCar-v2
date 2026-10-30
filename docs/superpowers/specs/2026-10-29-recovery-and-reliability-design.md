# Recuperación y fiabilidad de OpiCar

Estado: alcance autorizado en esta conversación el 29 de octubre de 2026.

## Objetivo y restricciones

Comprobar los servicios del proyecto, corregir los 27 hallazgos registrados y verificar los flujos existentes. Mantener Expo/React Native y Supabase, sin servicios de pago ni llamadas facturables de IA durante el desarrollo. Conservar el trabajo local previo. Las pruebas de escritura se ejecutarán en entornos aislados; los servicios remotos existentes se inspeccionarán primero en modo de lectura.

## Diseño acordado

- Aplicación móvil existente, conservando su interfaz y funcionalidades.
- Entorno Supabase local reproducible: esquema, migraciones, datos semilla y configuración explícita.
- Entidad estable de modelo para consultas de catálogo, variantes, agregados y unicidad de reseñas; paginación y cálculos completos en servidor.
- Mutaciones confirmadas por servidor, con errores visibles. No anunciar guardados locales como publicaciones remotas. Cachés privadas separadas por usuario e invalidación después de mutaciones.
- Roles y contadores protegidos, RLS con pruebas por identidad. Generación de resúmenes reservada al servidor; modo de desarrollo sin generación facturable y sin inventar datos.
- Tipado, lint, tests de servicios, pruebas SQL e integración de flujos. Configuración y documentación suficientes para retomar el proyecto.

## Secuencia de implementación

1. Guardar copia del árbol de trabajo y comprobar servicios/configuración sin mostrar secretos.
2. Reproducir fallos y recuperar typecheck/scripts.
3. Completar esquema, permisos, RPC y entorno de pruebas local.
4. Corregir servicios y conectar errores/invalidation con las pantallas.
5. Completar accesibilidad y metadatos de imágenes; consolidar dependencias, documentación y CI.
6. Ejecutar pruebas de regresión, SQL, integración y bundles Expo; actualizar cada hallazgo con evidencia y limitaciones externas reales.

## Validación y límites

Cada defecto tendrá una reproducción previa y una comprobación posterior. Los estados de servicios distinguirán operativo, no configurado y no accesible; un fallo de DNS no se presentará como error de permisos ni como ausencia de datos. No se cambiará de proveedor ni se publicará una app. No se harán migraciones destructivas ni se eliminarán datos del usuario para que una prueba pase.
