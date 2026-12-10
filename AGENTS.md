# AGENTS.md — Frontend (Club Deportivo)

## Stack

- React 19 + TypeScript + Vite 8
- Tailwind CSS 4 (`@tailwindcss/vite`)
- React Router DOM 7, Zustand (auth), Axios, React Hook Form
- Package manager: pnpm (README y lockfile); npm también funciona

## Comandos

```bash
pnpm install          # instalar dependencias
pnpm dev              # servidor de desarrollo (Vite)
pnpm tunnel           # expone Vite con cloudflared (para probar MercadoPago)
pnpm build            # tsc -b && vite build (verificación principal)
pnpm lint             # ESLint
pnpm preview          # previsualizar build
```

Requiere un `.env` con `VITE_API_URL=/api`. En desarrollo, Vite proxya `/api` a
`http://127.0.0.1:3000`, así que el frontend y la API quedan bajo el mismo origen
(también cuando se accede por el túnel de cloudflared).

> Nota: `pnpm lint` puede fallar por la dependencia faltante `@eslint/eslintrc` en la config actual. Es un problema preexistente; usá `pnpm build` para verificar cambios.

## Estructura

- `src/modules/<dominio>/`: páginas por dominio (`admin`, `socio`, `auth`, `menu`).
- `src/modules/<dominio>/components/`: componentes específicos del dominio.
- `src/modules/<dominio>/*.api.ts`: llamadas Axios del dominio (`admin.api.ts`, `socio.api.ts`, `auth.api.ts`). No llamar a Axios directamente desde componentes.
- `src/shared/components/`: componentes reutilizables (`AdminHeader`, `SocioHeader`, `ConfirmModal`, `SuccessBanner`, `ErrorBanner`, `AdminStatusStates`, `SearchInput`).
- `src/shared/lib/`: `axios.ts` (instancia + interceptores), `api.Error.ts`, `formatters.ts`.
- `src/shared/types/index.ts`: tipos compartidos de la API.
- `src/routes/AppRoutes.tsx`: definición de rutas.
- `src/routes/ProtectedRoute.tsx`: valida sesión y `allowedRoles` (`Admin` / `Socio`).

## Convenciones

- TypeScript estricto (`noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax`). Importar tipos con `import type`.
- Las respuestas del backend tienen formato `{ message, data }` (`ApiResponse<T>`).
- Errores de API: usar `getApiErrorMessage(err, fallback)` de `src/shared/lib/api.Error.ts`.
- Formateadores en `src/shared/lib/formatters.ts`: `capitalize`, `formatCurrency`, `formatDate`, `formatPeriod` (`YYYY-MM` → `MM/YYYY`), `formatSchedule`.
- Formularios con `react-hook-form`; modales con overlay `fixed inset-0 z-50` siguiendo los componentes existentes.
- UI con Tailwind. Mantener el estilo actual: tarjetas blancas con `border-gray-200`, botones azul (`blue-600`) para acciones principales, ámbar para edición, rojo para bajas/errores.
- Textos de interfaz en español rioplatense (voseo: "Agregá", "Elegí", "Tenés").
- No editar `dist/` ni `node_modules/`.

## Autenticación

- `useAuthStore` (Zustand) persiste `client` y `token` en `localStorage`.
- `src/shared/lib/axios.ts` agrega `Authorization: Bearer <token>` y hace logout automático ante un `401`.

## Pago de cuotas (MercadoPago Checkout Pro)

- El botón "Pagar" de `src/modules/socio/FeesSocio.tsx` llama a `createFeeCheckout(feeId)` (`POST /api/payments/checkout/:feeId`) y redirige a `initPoint`.
- Al volver del checkout, la URL trae `?payment=success|failure|pending&fee=<id>`; la página llama a `syncFeePayment` como respaldo del webhook y limpia la query con `setSearchParams({}, { replace: true })`.
- Para probar en desarrollo hace falta una URL pública: `pnpm dev` + `pnpm tunnel` y abrir la URL `https://*.trycloudflare.com`. MercadoPago no acepta `localhost` en las `back_urls`.
- Vite tiene `server.allowedHosts: ['.trycloudflare.com']` y el proxy `/api`. No hardcodear URLs de túnel: el backend toma el `Origin` del request.

## Al agregar una pantalla

1. Crear la página en `src/modules/<dominio>/`.
2. Crear componentes en `src/modules/<dominio>/components/` si son específicos.
3. Agregar las llamadas a la API en el `.api.ts` del dominio y los tipos en `src/shared/types/index.ts`.
4. Registrar la ruta en `AppRoutes.tsx` dentro del bloque del rol correcto.
5. Verificar con `pnpm build`.

## Pruebas

No hay tests automatizados configurados. La verificación es el build de TypeScript + Vite.
