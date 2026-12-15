# Implementación de pagos con MercadoPago (Checkout Pro)

Documentación de todo lo aplicado para permitir que un socio pague una cuota con
MercadoPago Checkout Pro (redirección) en el proyecto **Club Deportivo**
(`Backend-TP-DSW` + `Frontend-TP-DSW`).

> Estado: implementado y verificado contra MercadoPago (se creó una preferencia
> de sandbox correctamente). No hay tests automatizados; la verificación es
> typecheck del backend + build del frontend + pruebas manuales.

---

## 1. Objetivo y decisiones de diseño

- Pagar **una cuota por vez**.
- Mantener el marcado manual de cuota pagada desde el panel admin.
- Al marcar `paid: true` se setea `paid_at = new Date()`; al desmarcar se limpia.
- Usar **Checkout Pro por redirección** (no bricks / no SDK de frontend).
- Nunca marcar una cuota como pagada por el simple redirect: siempre se consulta
  el pago a MercadoPago y se valida:
  - `external_reference` = id de la cuota,
  - monto = `fee.total`,
  - moneda = `ARS`.
- El webhook es la vía principal; el `sync` al volver del checkout es el fallback.
- En desarrollo se usa un **túnel de cloudflared** porque MercadoPago no acepta
  `localhost`/`127.0.0.1` en las `back_urls`.
- El backend deriva la URL pública del header `Origin`, así no hay que actualizar
  el `.env` cada vez que cambia la URL del quick tunnel.

---

## 2. Arquitectura del flujo

```
Socio (navegador)
   │  click "Pagar"
   ▼
Frontend (React)  ──POST /api/payments/checkout/:feeId──►  Backend (Express)
                                                             │
                                                             │ Preference.create()
                                                             ▼
                                                        MercadoPago API
                                                             │
                                                             │ init_point
                                                             ▼
Frontend  ◄──────────── { preferenceId, initPoint } ────────┘
   │
   │ window.location.href = initPoint
   ▼
Checkout Pro (MercadoPago)
   │
   ├── pago aprobado/rechazado/pendiente
   │
   ├── webhook ──POST /api/payments/webhook──► Backend ──► Payment.get(id) ──► actualiza Fee
   │
   └── redirect a back_urls ──► Frontend /socio/fees?payment=...&fee=<id>
                                   │
                                   └──POST /api/payments/sync/:feeId──► Backend ──► Payment.search()
                                                                          actualiza Fee
```

### URLs usadas

Con un solo túnel apuntando a Vite:

```
cloudflared tunnel --url http://localhost:5173
```

- `back_urls` → `https://xxx.trycloudflare.com/socio/fees?payment=...&fee=<id>`
- `notification_url` → `https://xxx.trycloudflare.com/api/payments/webhook`
- Vite proxya `/api` → `http://127.0.0.1:3000`, así el webhook llega al backend
  por el mismo túnel.
- El backend toma `Origin: https://xxx.trycloudflare.com` para construir las URLs.

---

## 3. Infraestructura de desarrollo

### cloudflared

Instalado con:

```powershell
winget install --id Cloudflare.cloudflared -e --accept-source-agreements --accept-package-agreements
```

Ruta del ejecutable:

```
C:\Program Files (x86)\cloudflared\cloudflared.exe
```

El instalador agrega `C:\Program Files (x86)\cloudflared\` al PATH de la máquina.
Si `cloudflared` no se reconoce, abrir una terminal nueva (o usar la ruta completa).

Script agregado en `Frontend-TP-DSW/package.json`:

```json
"tunnel": "cloudflared tunnel --url http://localhost:5173"
```

### Orden de arranque

```bash
# terminal 1
cd Backend-TP-DSW
pnpm start:dev

# terminal 2
cd Frontend-TP-DSW
pnpm dev

# terminal 3 (nueva, para tomar el PATH de cloudflared)
cd Frontend-TP-DSW
pnpm tunnel
```

Abrir la URL `https://xxx.trycloudflare.com` (NO `localhost`) para pagar.

---

## 4. Variables de entorno

### Backend — `Backend-TP-DSW/.env`

```env
DATABASE_URL = mysql://root:1234@localhost:3306/club_gestion_socios
JWT_SECRET = clave_muy_secreta
ACCESS_TOKEN_MP_DEV = APP_USR-...        # token existente del usuario (no versionar)
PORT=3000
MP_ACCESS_TOKEN=                          # opcional; si está vacío se usa ACCESS_TOKEN_MP_DEV
FRONTEND_URL=                             # opcional; si está vacía se usa el Origin
BACKEND_URL=                              # opcional; si está vacía y FRONTEND_URL es https, se usa la misma
MP_WEBHOOK_SECRET=                        # opcional en desarrollo
```

> El token **no** se escribe en este documento. Está en el `.env` local.
> `getMpConfig()` usa `process.env.MP_ACCESS_TOKEN || process.env.ACCESS_TOKEN_MP_DEV`.

También se creó `Backend-TP-DSW/.env.example` con todas las variables documentadas.

### Frontend — `Frontend-TP-DSW/.env`

```env
VITE_API_URL = /api
PUBLIC_KEY_MP = ...
```

`PUBLIC_KEY_MP` **no se usa** para Checkout Pro por redirección (solo serviría
para Bricks). Se mantiene por compatibilidad.

También se creó `Frontend-TP-DSW/.env.example`.

---

## 5. Backend

### 5.1 Dependencia

```bash
cd Backend-TP-DSW
pnpm add mercadopago
```

Versión instalada: `mercadopago@3.6.2`.

### 5.2 Entidad `Fee`

Archivo: `Backend-TP-DSW/src/fee/fee.entity.ts`

Se agregaron campos nullable:

```ts
@Property({ nullable: true })
payment_id: string | null = null

@Property({ nullable: true })
payment_status: string | null = null

@Property({ nullable: true })
paid_at: Date | null = null

@Property({ nullable: true })
payment_preference_id: string | null = null
```

`syncSchema()` (solo desarrollo, al arrancar) agrega automáticamente las columnas:

```
column fee.payment_id of type varchar(255) added
column fee.payment_status of type varchar(255) added
column fee.paid_at of type datetime added
column fee.payment_preference_id of type varchar(255) added
```

### 5.3 Marcado manual de pagada

Archivo: `Backend-TP-DSW/src/fee/fee.services.ts`

`updateFee` ahora setea/limpia `paid_at` y marca `payment_status = 'manual'`:

```ts
export async function updateFee(id: number, data: EntityData<Fee>) {
    const em = getEm()
    const fee = await em.findOneOrFail(Fee, { id }, { populate: ['client'] })

    if (data.paid === true) {
        fee.paid_at = new Date()
        if (!fee.payment_status) fee.payment_status = 'manual'
    } else if (data.paid === false) {
        fee.paid_at = null
        if (fee.payment_status === 'manual') fee.payment_status = null
    }

    em.assign(fee, data)
    await em.flush()
    return fee
}
```

### 5.4 Módulo de pagos

Se creó `Backend-TP-DSW/src/payment/` con tres archivos:

#### `payment.routes.ts`

```ts
export const paymentRouter: Router = Router()

// El webhook lo llama MercadoPago server-to-server: no lleva JWT de usuario.
paymentRouter.post('/webhook', webhook)

// Acciones del socio (o admin) sobre una cuota puntual.
paymentRouter.post('/checkout/:feeId', verifyToken, createCheckout)
paymentRouter.post('/sync/:feeId', verifyToken, syncPayment)
```

#### `payment.controler.ts`

- `createCheckout`: valida `feeId`, obtiene `Origin` (o `Referer`), llama al
  servicio y responde `201 { message, data: { preferenceId, initPoint } }`.
- `syncPayment`: valida `feeId`, acepta `paymentId` opcional en el body, llama al
  servicio y responde `200 { message, data: fee }`.
- `webhook`: valida firma si `MP_WEBHOOK_SECRET` está configurado, procesa el
  pago y responde `200` rápido (para evitar reintentos).
- Mapeo de errores:
  - `NotFoundError` → `404 Cuota no encontrada`
  - `FeeAlreadyPaidError` → `409`
  - `PaymentOwnershipError` → `403`
  - `PublicUrlRequiredError` / `FeeNotPayableError` → `400`
  - `PaymentValidationError` → `422`

#### `payment.services.ts`

Puntos clave:

```ts
function getMpConfig(): MercadoPagoConfig {
    const accessToken = process.env.MP_ACCESS_TOKEN
    if (!accessToken) {
        throw new Error('Falta configurar MP_ACCESS_TOKEN en el backend')
    }
    return new MercadoPagoConfig({ accessToken })
}
```

Resolución de URL pública:

```ts
function resolveFrontendUrl(origin?: string): string {
    const configured = process.env.FRONTEND_URL?.trim()
    const candidate = configured || origin || ''

    if (!candidate) throw new PublicUrlRequiredError('...')
    if (isLocalUrl(candidate)) throw new PublicUrlRequiredError(
        'MercadoPago no acepta localhost en las back_urls. Abrí la app desde la URL del túnel de cloudflared o configurá FRONTEND_URL con una URL pública.'
    )
    return candidate.replace(/\/$/, '')
}

function resolveBackendUrl(frontendUrl: string): string | undefined {
    const configured = process.env.BACKEND_URL?.trim()
    if (configured) return configured.replace(/\/$/, '')
    if (frontendUrl.startsWith('https://')) return frontendUrl
    return undefined
}
```

Preferencia de Checkout Pro:

```ts
const preference = await preferenceClient.create({
    body: {
        items: [{
            id: String(fee.id),
            title: `Cuota ${fee.period} - Club Deportivo`,
            description: `Cuota social del período ${fee.period}`,
            quantity: 1,
            currency_id: 'ARS',
            unit_price: fee.total,
        }],
        external_reference: String(fee.id),
        back_urls: {
            success: `${frontendUrl}/socio/fees?payment=success&fee=${fee.id}`,
            failure: `${frontendUrl}/socio/fees?payment=failure&fee=${fee.id}`,
            pending: `${frontendUrl}/socio/fees?payment=pending&fee=${fee.id}`,
        },
        auto_return: 'approved',
        ...(backendUrl ? { notification_url: `${backendUrl}/api/payments/webhook` } : {}),
        metadata: { fee_id: fee.id, client_id: fee.client.id },
        statement_descriptor: 'CLUB DEPORTIVO',
    },
})

fee.payment_preference_id = preference.id ?? null
await em.flush()

const initPoint = preference.init_point
if (!initPoint) {
    throw new Error('MercadoPago no devolvió init_point para la preferencia creada')
}
```

Validación del pago (común a sync y webhook):

```ts
function applyPaymentToFee(fee: Fee, payment: PaymentLike) {
    if (payment.external_reference && String(payment.external_reference) !== String(fee.id)) {
        throw new PaymentValidationError('El pago no corresponde a esta cuota')
    }
    if (typeof payment.transaction_amount === 'number' && Math.abs(payment.transaction_amount - fee.total) > 0.01) {
        throw new PaymentValidationError('El monto del pago no coincide con el total de la cuota')
    }
    if (payment.currency_id && payment.currency_id !== 'ARS') {
        throw new PaymentValidationError('La moneda del pago no es ARS')
    }

    if (payment.id !== undefined) fee.payment_id = String(payment.id)
    if (payment.status) fee.payment_status = payment.status

    if (payment.status === 'approved' && !fee.paid) {
        fee.paid = true
        fee.paid_at = payment.date_approved ? new Date(payment.date_approved) : new Date()
    }
}
```

Sincronización:

```ts
export async function syncFeePayment(feeId: number, user: AuthUser, paymentId?: string) {
    const em = getEm()
    const fee = await em.findOneOrFail(Fee, { id: feeId }, { populate: ['client'] })
    assertCanPay(fee, user)
    if (fee.paid) return fee

    const paymentData = await fetchPaymentData(fee.id, paymentId)
    if (!paymentData) return fee

    applyPaymentToFee(fee, paymentData)
    await em.flush()
    return fee
}
```

- `fetchPaymentData` usa `Payment.get({ id })` si viene `paymentId`; si no,
  `Payment.search({ external_reference, sort: 'date_created', criteria: 'desc', limit: 10 })`
  y prioriza el pago `approved`.

Webhook:

```ts
export async function processWebhook(payload: any, query: Record<string, any>) {
    const type = (typeof query.type === 'string' ? query.type : undefined) ?? payload?.type
    if (type !== 'payment') return

    const paymentId = (typeof query['data.id'] === 'string' ? query['data.id'] : undefined) ?? payload?.data?.id
    if (!paymentId) return

    const paymentData = await new Payment(getMpConfig()).get({ id: String(paymentId) })
    const feeId = Number(paymentData.external_reference)
    if (!Number.isInteger(feeId)) return

    const fee = await getEm().findOne(Fee, { id: feeId })
    if (!fee) return

    applyPaymentToFee(fee, paymentData)
    await getEm().flush()
}
```

Firma de webhook (opcional en desarrollo):

```ts
export function validateWebhookSignature(headers, dataId): boolean {
    const secret = process.env.MP_WEBHOOK_SECRET
    if (!secret) return true
    try {
        WebhookSignatureValidator.validate({
            xSignature: headers['x-signature'],
            xRequestId: headers['x-request-id'],
            dataId,
            secret,
            toleranceSeconds: 300,
        })
        return true
    } catch {
        return false
    }
}
```

Propiedad de la cuota: el socio solo puede operar sobre sus cuotas; el admin
sobre cualquiera (`assertCanPay`).

### 5.5 Montaje en `app.ts`

Archivo: `Backend-TP-DSW/src/app.ts`

```ts
import { paymentRouter } from './payment/payment.routes.js'
// ...
app.use('/api/payments', paymentRouter)

const PORT = Number(process.env.PORT) || 3000
app.listen(PORT, () => { console.log(`Server is runing on http://localhost:${PORT}/`) })
```

> `express.json()` y `cors()` ya estaban configurados globalmente.
> El `RequestContext` de MikroORM ya envuelve cada request.

---

## 6. Frontend

### 6.1 Tipos

Archivo: `Frontend-TP-DSW/src/shared/types/index.ts`

```ts
export interface Fee {
  // ...
  paid_at?: string | null
  payment_id?: string | null
  payment_status?: string | null
  payment_preference_id?: string | null
}

export interface CheckoutPreference {
  preferenceId: string | null
  initPoint: string
}
```

### 6.2 API del socio

Archivo: `Frontend-TP-DSW/src/modules/socio/socio.api.ts`

```ts
export const createFeeCheckout = (feeId: number) =>
  api.post<ApiResponse<CheckoutPreference>>(`/payments/checkout/${feeId}`)

export const syncFeePayment = (feeId: number, paymentId?: string) =>
  api.post<ApiResponse<Fee>>(`/payments/sync/${feeId}`, { paymentId })
```

### 6.3 Página de cuotas del socio

Archivo: `Frontend-TP-DSW/src/modules/socio/FeesSocio.tsx`

- Se importa `useSearchParams` de `react-router-dom`.
- Botón **Pagar** habilitado solo para cuotas impagas:

```tsx
const handlePay = async (fee: Fee) => {
  setPayingFeeId(fee.id)
  setPaymentError(null)
  setSuccessMessage(null)
  try {
    const res = await createFeeCheckout(fee.id)
    const initPoint = res.data.data?.initPoint
    if (!initPoint) throw new Error('MercadoPago no devolvió una URL de pago.')
    window.location.href = initPoint
  } catch (err) {
    setPaymentError(getApiErrorMessage(err, 'No se pudo iniciar el pago. Intentá de nuevo.'))
    setPayingFeeId(null)
  }
}
```

- Al volver de MP se lee `?payment=...&fee=<id>`, se llama a `syncFeePayment`,
  se actualiza el estado, se refresca el listado y se limpia la query:

```tsx
useEffect(() => {
  const paymentStatus = searchParams.get('payment')
  const feeParam = searchParams.get('fee')
  if (!paymentStatus || !feeParam) return undefined

  const feeId = Number(feeParam)
  // ...
  syncFeePayment(feeId)
    .then((res) => {
      const updated = res.data.data
      if (updated) setFees((prev) => prev.map((f) => (f.id === updated.id ? updated : f)))
      setReloadKey((prev) => prev + 1)

      if (updated?.paid) setSuccessMessage('¡Pago acreditado! La cuota quedó marcada como pagada.')
      else if (paymentStatus === 'pending') setSuccessMessage('El pago quedó pendiente de acreditación...')
      else if (paymentStatus === 'failure') setPaymentError('El pago no se completó. Podés intentarlo de nuevo.')
      else setSuccessMessage('Estamos verificando el pago...')
    })
    .catch((err) => setPaymentError(getApiErrorMessage(err, 'No pudimos verificar el estado del pago.')))
    .finally(() => {
      setSyncingPayment(false)
      setSearchParams({}, { replace: true })
    })
}, [searchParams, setSearchParams])
```

- Se muestran `SuccessBanner` / `ErrorBanner`.
- Se muestra "Pagada el DD/MM/AAAA" usando `fee.paid_at`.
- "Ver factura" sigue deshabilitado.
- Se deshabilita el botón mientras redirige o sincroniza.

### 6.4 Formateador

Archivo: `Frontend-TP-DSW/src/shared/lib/formatters.ts`

`formatDate` ahora acepta `string | null`:

```ts
export function formatDate(dateString?: string | null, fallback = '—'): string
```

### 6.5 Vite

Archivo: `Frontend-TP-DSW/vite.config.ts`

```ts
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    allowedHosts: ['.trycloudflare.com'],
    proxy: {
      '/api': { target: 'http://127.0.0.1:3000' },
    },
  },
})
```

Esto permite:
- abrir la app por la URL del túnel,
- que `/api` llegue al backend,
- que el webhook de MP entre por el túnel y sea proxeado al backend.

---

## 7. Secuencia completa de un pago

1. El socio toca **Pagar** en `/socio/fees`.
2. `POST /api/payments/checkout/:feeId` con JWT.
3. El backend valida propiedad, que la cuota no esté pagada y que el monto sea > 0.
4. Resuelve `frontendUrl` (de `FRONTEND_URL` o del `Origin`) y `backendUrl`.
5. Crea la preferencia en MP con `external_reference = fee.id` y `notification_url`.
6. Guarda `payment_preference_id` y devuelve `initPoint`.
7. El frontend redirige a `initPoint`.
8. El socio paga en Checkout Pro.
9. MercadoPago:
   - notifica el pago al webhook, y
   - redirige a `back_urls` según el resultado.
10. El backend (webhook y/o sync) consulta el pago a MP, valida
    `external_reference`/monto/moneda y, si está `approved`, marca:
    - `paid = true`
    - `paid_at = date_approved`
    - `payment_id`
    - `payment_status`
11. El frontend muestra el banner y la cuota como pagada.

---

## 8. Cómo probarlo

### Requisitos

- MySQL corriendo.
- `.env` del backend con token (`MP_ACCESS_TOKEN` o `ACCESS_TOKEN_MP_DEV`).
- `cloudflared` instalado.

### Arranque

```bash
# terminal 1
cd Backend-TP-DSW
pnpm start:dev

# terminal 2
cd Frontend-TP-DSW
pnpm dev

# terminal 3 (nueva)
cd Frontend-TP-DSW
pnpm tunnel
```

Esperar en el backend:

```
Schema sincronizado
Server is runing on http://localhost:3000/
```

### Pago

1. Abrir la URL `https://xxx.trycloudflare.com`.
2. Iniciar sesión como **socio**.
3. Ir a **Mis cuotas** → **Pagar** en una cuota pendiente.
4. Pagar con tarjeta de prueba:

| Dato | Valor |
|---|---|
| Tarjeta | `5031 7557 3453 0604` (Mastercard) |
| Vencimiento | `11/30` |
| CVV | `123` |
| Titular | `APRO` (aprobado) / `OTHE` (rechazado) |
| DNI | `12345678` |

> Si MP pide login, usar un **usuario de prueba** creado en el panel de
> desarrolladores de MercadoPago (Developers → Test users).

### Resultado esperado

- Banner verde "¡Pago acreditado!".
- Cuota en estado **Pagada** con "Pagada el ...".
- En el admin, la cuota aparece pagada.

### Verificación manual del admin

- **Marcar pagada** → `paid_at` se setea y `payment_status = 'manual'`.
- **Desmarcar** → `paid_at = null` y `payment_status = null` (si era manual).

---

## 9. Verificación técnica realizada

- `npx tsc --noEmit -p tsconfig.json` en backend → OK.
- `pnpm build` en frontend → OK.
- `POST /api/payments/checkout/:feeId` contra MP → `201` con `preferenceId` e
  `initPoint` de sandbox.
- `POST /api/payments/webhook` con body vacío → `200`.
- `POST /api/payments/checkout/:feeId` sin JWT → `401`.
- `POST /api/payments/checkout/999999` → `404 Cuota no encontrada`.
- `PATCH /api/fees/:id { paid: true }` → setea `paid_at` y `payment_status = 'manual'`.
- `PATCH /api/fees/:id { paid: false }` → limpia `paid_at` y `payment_status`.
- `POST /api/payments/sync/:feeId` → `200` con la cuota actualizada.
- `syncSchema()` agregó las 4 columnas nuevas sin errores.

---

## 10. Archivos creados / modificados

### Backend

| Archivo | Cambio |
|---|---|
| `Backend-TP-DSW/package.json` | dependencia `mercadopago@^3.6.2` |
| `Backend-TP-DSW/src/fee/fee.entity.ts` | campos de pago + `paid_at` |
| `Backend-TP-DSW/src/fee/fee.services.ts` | `updateFee` setea/limpia `paid_at` |
| `Backend-TP-DSW/src/payment/payment.services.ts` | **nuevo**: preferencia, sync, webhook, validaciones |
| `Backend-TP-DSW/src/payment/payment.controler.ts` | **nuevo**: handlers y mapeo de errores |
| `Backend-TP-DSW/src/payment/payment.routes.ts` | **nuevo**: rutas `/api/payments` |
| `Backend-TP-DSW/src/app.ts` | monta `paymentRouter` y `PORT` configurable |
| `Backend-TP-DSW/.env` | variables de MP y URLs |
| `Backend-TP-DSW/.env.example` | **nuevo**: variables documentadas |
| `Backend-TP-DSW/AGENTS.md` | documentación de pagos y entorno |

### Frontend

| Archivo | Cambio |
|---|---|
| `Frontend-TP-DSW/vite.config.ts` | `host`, `allowedHosts`, proxy `/api` |
| `Frontend-TP-DSW/.env` | `VITE_API_URL=/api` |
| `Frontend-TP-DSW/.env.example` | **nuevo** |
| `Frontend-TP-DSW/package.json` | script `tunnel` |
| `Frontend-TP-DSW/src/shared/types/index.ts` | campos de pago en `Fee` + `CheckoutPreference` |
| `Frontend-TP-DSW/src/shared/lib/formatters.ts` | `formatDate` acepta `null` |
| `Frontend-TP-DSW/src/modules/socio/socio.api.ts` | `createFeeCheckout`, `syncFeePayment` |
| `Frontend-TP-DSW/src/modules/socio/FeesSocio.tsx` | botón Pagar, redirect, sync al volver, banners, `paid_at` |
| `Frontend-TP-DSW/AGENTS.md` | documentación de pagos y túnel |

### Raíz

| Archivo | Cambio |
|---|---|
| `opencode.json` | MCP remoto de MercadoPago (opcional, para herramientas de MP) |

---

## 11. Troubleshooting

| Síntoma | Causa / solución |
|---|---|
| "Abrí la app desde el túnel de cloudflared" | Se está pagando desde `localhost`. Usar la URL `trycloudflare.com`. |
| "Falta configurar MP_ACCESS_TOKEN" | El `.env` no tiene token o el backend no se reinició. |
| El pago se aprueba pero la cuota sigue pendiente | Refrescar la página (dispara `sync`). Revisar logs y token. |
| `pnpm tunnel` no reconoce el comando | Abrir terminal nueva o usar `C:\Program Files (x86)\cloudflared\cloudflared.exe tunnel --url http://localhost:5173`. |
| Cambia la URL del túnel | No hay que tocar el `.env`: el backend usa el `Origin`. |
| Error de conexión a MySQL | Arrancar MySQL y reiniciar el backend. |
| Puerto 3000 ocupado | Cerrar el proceso anterior o cambiar `PORT`. |
| Webhook no llega | Igual funciona el `sync` al volver. Revisar que el túnel esté vivo y el proxy `/api`. |

---

## 12. Notas y posibles mejoras

- **Seguridad del webhook**: en desarrollo `MP_WEBHOOK_SECRET` vacío hace que la
  firma no se valide. En producción conviene configurarlo.
- **Desmarcar una cuota pagada por MP**: si el admin la desmarca pero existe un
  pago `approved`, un `sync`/webhook posterior puede volver a marcarla. Si se
  quiere evitar, al desmarcar habría que limpiar `payment_id`/`payment_status` o
  agregar un estado `manual_override`.
- **Credenciales de prueba y `init_point`**: Se utiliza directamente `preference.init_point` (sin `sandbox_init_point`), ya que con el `Access Token` de prueba (`TEST-...`) Checkout Pro opera en modo sandbox automáticamente.
- **Artefacto de prueba**: en la base de desarrollo puede quedar una cuota con
  `payment_preference_id` de una preferencia de prueba; no afecta el flujo
  (se sobrescribe al iniciar un nuevo checkout).
- **Tests**: no hay tests automatizados. Verificación = typecheck backend +
  build frontend + prueba manual.
- **Un solo túnel**: se eligió tunelar Vite (no el backend) para que `back_urls`
  y webhook compartan origen y no haya que mantener dos URLs.

---

## 13. Referencias

- Checkout Pro (Preferences API): https://www.mercadopago.com.ar/developers/es/docs/checkout-pro/landing
- Crear preferencia: https://www.mercadopago.com.ar/developers/es/docs/checkout-pro/preferences/create-preference
- Back URLs (no usar localhost): https://www.mercadopago.com.ar/developers/es/docs/checkout-pro/preferences/configure-back-urls
- Webhooks: https://www.mercadopago.com.ar/developers/es/docs/your-integrations/notifications/webhooks
- SDK Node.js: https://github.com/mercadopago/sdk-nodejs
- cloudflared: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/
