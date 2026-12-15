# Documentación de Testing Automatizado — Frontend (`Frontend-TP-DSW`)

Este documento detalla la estrategia, configuración, estructura y cobertura de las pruebas automatizadas implementadas en el frontend del sistema **Club Gestión de Socios**, en cumplimiento con los requisitos de **Aprobación Directa (AD)** de la cátedra Desarrollo de Software (DSW).

---

## 1. Herramientas y Arquitectura de Testing

Para validar tanto el comportamiento aislado de los componentes React como los flujos completos de navegación en un navegador real, se configuraron dos niveles de prueba:

* **Vitest + React Testing Library + `jsdom`:** Ejecución rápida de pruebas unitarias de componentes en memoria, evaluando el renderizado mediante consultas semánticas y la interacción de usuario sin depender del backend ni del enrutador.
* **Playwright (Chromium):** Ejecución de pruebas End-to-End (E2E) en un navegador real contra la aplicación servida por Vite (`http://localhost:5173`), interceptando el tráfico de red (`/api/*`) mediante `page.route` para garantizar escenarios deterministas y aislados.

### Cumplimiento de Requisitos de Aprobación Directa (Frontend)

| Requisito de Cátedra (AD) | Implementación en el Proyecto | Archivo(s) |
| :--- | :--- | :--- |
| **Al menos 1 test unitario de componente** | Suite unitaria de 4 casos sobre la tarjeta de cursos (`CourseCard`), validando renderizado por props (`Input`), eventos (`Output` callbacks) y estados de cupo/inscripción. | `src/modules/socio/components/CourseCard.test.tsx` |
| **Al menos 1 test End-to-End (E2E)** | Suite E2E de 4 escenarios completos sobre el flujo de autenticación, persistencia de sesión en `localStorage`, navegación de socio y protección de rutas por rol. | `e2e/auth-and-navigation.spec.ts` |

---

## 2. Configuración del Entorno de Pruebas

### 2.1 Configuración Unitaria (`vite.config.ts` y `src/test/setup.ts`)
* Se extendió `vite.config.ts` con el bloque `test` configurado con `environment: 'jsdom'`, `globals: true`, archivo de inicialización `./src/test/setup.ts` e inclusión exclusiva de `src/**/*.test.{ts,tsx}` (excluyendo `e2e/**`).
* En `src/test/setup.ts` se registran los matchers de `@testing-library/jest-dom/vitest` y se ejecuta `cleanup()` automáticamente tras cada prueba (`afterEach`) para desmontar el DOM virtual.
* Se excluyeron los archivos de prueba en `tsconfig.app.json` (`"exclude": ["src/**/*.test.ts", "src/**/*.test.tsx", "src/test"]`) para que el build de producción (`pnpm build`) compile únicamente el código productivo.

### 2.2 Configuración End-to-End (`playwright.config.ts`)
* Directorio de pruebas configurado en `./e2e` apuntando a `http://localhost:5173` sobre el proyecto `chromium` (`Desktop Chrome`).
* Configuración de `webServer` (`pnpm dev` con `reuseExistingServer: true`) para levantar automáticamente el servidor de desarrollo de Vite si no se encuentra activo.
* Evidencia automática ante fallos mediante `trace: 'on-first-retry'` y `screenshot: 'only-on-failure'`.

### 2.3 Mejoras de Accesibilidad y Testabilidad (`LoginPage.tsx`)
* Se asociaron explícitamente las etiquetas `<label htmlFor="...">` con los atributos `id` de los campos de **Email** y **Contraseña**, mejorando la accesibilidad del formulario y habilitando el uso de selectores semánticos recomendados por Playwright (`page.getByLabel(...)`).

---

## 3. Detalle de los Casos de Prueba Implementados

### 3.1 Test Unitario de Componente: `CourseCard.test.tsx` (4 tests)
Ubicado en `src/modules/socio/components/CourseCard.test.tsx`. Evalúa el componente presentacional `CourseCard` utilizando un helper `renderCard(overrides)` y eventos reales simulados con `userEvent`:

1. **Renderizado de datos del curso:** Verifica que se muestren correctamente el identificador (`Curso #12`), los días y franja horaria (`Lunes y Miercoles de 18:00 a 19:30`), el docente a cargo (`Ana Pérez`) y la ocupación actual (`3 / 10`).
2. **Emisión de evento al inscribirse (`onSubscribe`):** Simula el clic sobre el botón `Inscribirse` y comprueba que se invoque el callback `onSubscribe` pasando exactamente el objeto `course`.
3. **Bloqueo visual y funcional por cupo completo:** Configura `inscriptionsCount` igual a `quota` (`10 / 10`) y verifica que se renderice el indicador `Sin cupo` y que el botón `Inscribirse` quede deshabilitado (`toBeDisabled()`).
4. **Estado inscripto y baja (`onUnsubscribe`):** Renderiza la tarjeta con `isInscribed: true`, verifica la aparición de la etiqueta `Inscripto` y simula el clic en el botón `Salir`, comprobando que se ejecute `onUnsubscribe(course)`.

### 3.2 Test End-to-End (E2E): `auth-and-navigation.spec.ts` (4 escenarios)
Ubicado en `e2e/auth-and-navigation.spec.ts`. Ejecuta flujos completos de usuario en Chromium interceptando las respuestas de la API con `page.route`:

1. **Protección de rutas privadas sin sesión:** Navega directamente a `/socio/courses` sin sesión activa y verifica que el guard `ProtectedRoute` redirija automáticamente a `/login` mostrando el encabezado `Iniciar sesión`.
2. **Manejo de credenciales inválidas:** Intercepta `POST **/api/clients/login` devolviendo `401 Unauthorized` (`{ message: 'Credenciales inválidas' }`), completa el formulario de acceso y verifica que el mensaje de error sea visible en pantalla sin abandonar `/login`.
3. **Login exitoso como Socio y navegación al catálogo de cursos:** Intercepta el login (`200 OK` con token `'fake-jwt'`) y los endpoints iniciales del módulo de socio (`/api/courses`, `/api/inscriptions*`, `/api/sports`). Verifica la redirección a `/socio`, el saludo personalizado (`Hola, Socio`), el almacenamiento del token en `localStorage`, y la navegación al catálogo mediante el botón `Ver cursos` hasta visualizar `Cursos disponibles` y `Curso #1`.
4. **Control de acceso entre roles (`Socio` vs. `Admin`):** Inicia sesión con un usuario de rol `'Socio'` e intenta acceder manualmente a la ruta administrativa `/admin/prices`, verificando que el sistema bloquee el acceso y redirija fuera del panel de administración hacia `/login`.

---

## 4. Comandos de Ejecución

Desde la raíz del proyecto frontend (`Frontend-TP-DSW`):

| Comando | Descripción |
| :--- | :--- |
| `pnpm test` | Ejecuta la suite unitaria de componentes con Vitest en modo consola (`vitest run`). |
| `pnpm test:watch` | Ejecuta Vitest en modo observación interactivo durante el desarrollo. |
| `pnpm test:e2e` | Ejecuta los tests End-to-End en Chromium headless (`playwright test`). |
| `pnpm test:e2e:ui` | Abre la interfaz visual de Playwright para inspeccionar paso a paso la ejecución E2E. |
| `pnpm build` | Verifica la compilación de TypeScript y Vite (`tsc -b && vite build`) confirmando que los tests están aislados del bundle productivo. |

## 5. Resultados

### Evidencia de ejecucion local
![Bash](./assets/CapturaTestFront.png)