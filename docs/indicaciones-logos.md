# OpiCar — Guía de uso del logo

Cuatro variantes del logo, cada una pensada para un contexto distinto dentro de la app. No son intercambiables — usar la incorrecta en el lugar equivocado puede afectar la legibilidad o el reconocimiento de marca.

---

## 1. Ícono solo

![Ícono OpiCar](../logos-opicar/logo1.png)

El velocímetro con el propio anillo abriéndose para formar la C, en vez de una insignia separada — una sola forma continua.

**Usar en:** ícono del launcher del teléfono, favicon, avatar de redes sociales — cualquier contenedor cuadrado sin espacio para texto.

**Pendiente antes de darlo por definitivo:** el anillo tiene dos aberturas (la de la C y la del hueco del velocímetro). A tamaño real de ícono (48px) esto puede leerse como un círculo roto en vez de una forma intencional. Probar reducido a ese tamaño en un teléfono real antes de confirmarlo; si se pierde, engrosar el trazo del anillo.

---

## 2. Wordmark solo (sin ícono)

![Wordmark OpiCar](../logos-opicar/logo2.png)

Solo el texto "OpiCar", sin el símbolo del velocímetro.

**Detalle a conservar:** el punto de la "i" separado y más grande de lo normal — le da personalidad sin ser forzado. Es un buen elemento de marca por sí solo, mantenerlo en cualquier variante futura del wordmark.

**Usar en:** barras de navegación angostas donde el ícono ya aparece en otro lado del sistema, pie de página, firma de correo.

---

## 3. Ícono reemplazando la O ("piCar")

![Ícono como O](../logos-opicar/logo3.png)

El velocímetro ocupa el lugar de la letra O en el texto, en vez de ir al lado.

**Riesgo real, no solo estético:** reemplazar una letra por un ícono cuesta un instante de reconocimiento para alguien que ve la marca por primera vez — el cerebro tiene que completar que ese círculo "es" la O. Se mitiga porque el velocímetro ya tiene forma circular de por sí (no es un salto tan grande como sería con un ícono sin relación a la letra), pero el riesgo existe.

**Usar en:** pantalla de splash/carga y contextos "hero" grandes, donde el usuario tiene un momento para mirar y no necesita reconocer la marca en una fracción de segundo.

**No usar en:** ningún lugar donde la velocidad de reconocimiento importe (ícono de sistema, notificaciones).

---

## 4. Ícono + wordmark completo — logo principal

![Logo completo OpiCar](../logos-opicar/logo4.png)

El ícono al lado del texto completo "OpiCar", sin ambigüedad de lectura.

**Esta es la versión por defecto de la marca.** Es la más segura de las cuatro: tiene el ícono como gancho visual, pero el texto queda completo — nadie tiene que descifrar nada para leerlo.

**Usar en:** header de la app, pantalla de onboarding, ficha de la tienda (Play Store), material de marketing — cualquier lugar donde alguien vea la marca por primera vez.

---

## Tabla resumen

| Versión | Contexto de uso |
|---|---|
| Ícono solo | Launcher del teléfono, favicon, avatar de redes sociales |
| Wordmark solo | Barras de navegación angostas, pie de página, firma de correo |
| Ícono = O | Splash/carga, contextos hero grandes — nunca en ícono de sistema |
| Ícono + wordmark completo | **Logo principal.** Header, onboarding, tienda, marketing |

---

## Pendiente técnico antes de llevarlo al código

Confirmar que el rojo de la aguja en estas cuatro coincide exactamente con `#C1121F` (paleta "Branding" ya documentada en `opicar-fase2-directorio.md`). A simple vista se ve un poco más rosado/claro que ese tono — vale la pena que quede exacto para no tener dos rojos ligeramente distintos flotando entre el logo y el resto de la interfaz.