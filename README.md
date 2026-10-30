# OpiCar

Aplicación móvil personal para explorar vehículos del catálogo SII de Chile, consultar años y versiones, publicar reseñas, guardar favoritos y crear paquetes de vehículos.

Stack actual: Expo SDK 57, React Native 0.86, React 19, TypeScript 6, NativeWind 4 y Supabase (PostgreSQL, Auth, Storage y Edge Functions). Web se usa también para probar los flujos. No hay PowerSync, mapas, convoys ni sincronización offline implementados.

## Ramas de trabajo

`dev` concentra el desarrollo y las correcciones. Guarda ahí los cambios en commits revisables. `main` recibe las versiones pulidas después de comprobar tipos, lint, pruebas y los flujos móviles afectados. Las migraciones incluidas deben probarse antes de promover una versión.

Los archivos `.env`, la carpeta `scratch/` y `review.html` permanecen fuera de Git: contienen configuración privada, herramientas locales o resultados temporales. Los ejemplos `.env.example` sí se versionan, sin credenciales reales.

## Desarrollo local sin servicios de pago

Requisitos: Node.js 22.14 o superior, npm y Docker Desktop en ejecución. Python 3.11 o superior sólo para importar los Excel. No se necesita una cuenta de Supabase, Cloudflare, Google AI o Cloudinary para trabajar con el catálogo y las funciones de usuario.

Desde la raíz:

```sh
npm ci
npm run db:start
npm run db:configure
npm run dev:mobile
```

Para navegador: `npm run web --workspace mobile -- --port 8081`. Studio local: http://127.0.0.1:54323. Correo de pruebas: http://127.0.0.1:54324.

`db:configure` genera `apps/mobile/.env.local` con la URL y clave pública del entorno local. Conserva las otras configuraciones. Reinicia Expo después de cambiar variables. Si Docker fue detenido, basta volver a ejecutar `db:start`; conserva sus volúmenes. `npm run db:stop` detiene los servicios sin eliminar los datos.

Las migraciones versionadas están en `supabase/migrations/`. Para aplicar nuevas: `npm run db:migrate`. No ejecutes `db reset` sobre una base que quieras conservar.

## Catálogo SII

Los Excel se guardan en `scripts/data/` y se excluyen de Git. La importación segura para desarrollo sólo admite 127.0.0.1 y usa las credenciales locales automáticamente.

```sh
python -m venv .venv
# Windows: .venv\Scripts\python -m pip install -r scripts/requirements.txt
# macOS/Linux: .venv/bin/python -m pip install -r scripts/requirements.txt
npm run db:import
```

Configura `OPICAR_PYTHON` con la ruta del Python del entorno virtual si el comando `python` no apunta a él. Puedes pasar uno o varios archivos:

```sh
node scripts/import-local.mjs scripts/data/liv2022.xlsx scripts/data/liv2023.xlsx scripts/data/liv2024.xlsx scripts/data/liv2025.xlsx scripts/data/liv2026.xlsx
```

Se deduplica por código SII y año del vehículo. Importa las publicaciones antiguas primero para conservar la tasación más reciente. Las fotografías y reseñas existentes se conservan. El SII usa nombres técnicos; los nombres comerciales son orientativos y deben revisarse editorialmente.

## Teléfono y emulador

En un Android conectado por USB, ejecuta `adb reverse tcp:54321 tcp:54321` para que la URL local de Supabase sea accesible desde el dispositivo. En el emulador puedes usar ese mismo reenvío o configurar `node scripts/local-config.mjs 10.0.2.2`. Para Expo Go en un teléfono por Wi-Fi, ejecuta `node scripts/local-config.mjs DIRECCION_PRIVADA_DEL_PC` y reinicia Expo; PC y teléfono deben compartir red. El firewall debe permitir los puertos de desarrollo en esa red.

El correo local no requiere confirmación por defecto. El flujo OTP puede probarse con Mailpit al habilitar confirmación en `supabase/config.toml`. Google OAuth necesita sus propias credenciales y URLs de retorno; no está configurado en el entorno local.

## Validación

```sh
npm run typecheck
npm run lint
npm test
npm run test:integration
npm run services:check
npm run build
```

Las pruebas de integración usan Supabase local por defecto, crean datos desechables y los eliminan. Existe una excepción explícita para este proyecto remoto: `OPICAR_INTEGRATION_REMOTE_PROJECT=cvrlikwsihsvleqfddrd`; requiere las credenciales privadas de la raíz, crea cuentas y datos de prueba y comprueba su eliminación. No actives esa variable para el trabajo habitual ni en CI. `node scripts/verify-local-catalog.mjs` prueba los filtros con el catálogo importado; `--remote` permite la consulta remota de sólo lectura. `build` exporta web y el bundle Android; no genera un APK ni publica en tiendas. Los archivos históricos de `docs/audits/2026-10-29/reproduce.cjs` reproducen la arquitectura anterior y no sustituyen la suite actual de `tests/`.

## IA y fotografías

La app funciona sin Gemini ni Cloudinary. La generación de IA está desactivada por defecto. Cuando no existe un resumen válido, se muestran datos reales de la ficha, identificados como datos SII.

La función `generate-summary` se ejecuta con `npx supabase functions serve`. Activarla requiere dos pasos explícitos: `EXPO_PUBLIC_AI_GENERATION_ENABLED=true` en la app y `AI_GENERATION_ENABLED=true` en el servidor, además de `GEMINI_API_KEY`, `GEMINI_MODEL` y los orígenes web permitidos. La clave de Gemini nunca pertenece a una variable `EXPO_PUBLIC_`. El servidor valida la sesión y limita a cinco generaciones diarias por usuario y cincuenta en total; son límites de peticiones, no una garantía de importe monetario. El desarrollo predeterminado no genera peticiones a la IA.

Las credenciales administrativas de importación y Cloudinary permanecen en el `.env` raíz o en secretos del servidor. `vehicle_images_commons.py` exige autor, fuente y licencia antes de publicar una imagen. Las fotografías anteriores que carecen de esos datos requieren revisión manual; no se inventan licencias.

## Estado y próximos pasos

Consulta [la verificación de reparación](docs/audits/2026-10-29/VERIFICACION.md) para ver qué quedó probado y qué depende de servicios externos. La documentación de fases describe objetivos futuros, no funciones ya disponibles.

El Supabase remoto se reactivó y se actualizaron sus diez migraciones después de respaldar y ensayar el cambio. Conserva 82.034 vehículos, dos perfiles, cinco reseñas y 231 resúmenes; ahora dispone de 3.987 modelos SII, favoritos y las RPC corregidas. Se verificaron permisos, persistencia y limpieza con pruebas de integración remotas, además de comparar las huellas de todos los valores originales de las tablas respaldadas. La función de IA está desplegada con generación desactivada. La app sigue configurada para desarrollo local, independiente de futuras pausas del remoto.

`supabase/remote/upgrade-legacy*.sql` conserva el procedimiento usado para el esquema antiguo y se protege contra una segunda aplicación. Las migraciones futuras se agregan a `supabase/migrations/`; no vuelvas a ejecutar la actualización del esquema antiguo. El respaldo privado incluye el esquema público y las tablas de la aplicación, pero no sustituye una copia completa de Auth y los archivos de Storage.

Antes de publicar faltan pruebas en dispositivos reales, configuración de firma e identificadores definitivos, cuentas de tienda, privacidad y eliminación de cuenta, correo de producción y revisión editorial de las fotografías. No se configuró facturación ni se publicó nada.
