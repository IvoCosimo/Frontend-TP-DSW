# API REST — Club Deportivo

Documentación de la API del backend de gestión de socios, cuotas, cursos y pagos.

| | |
|---|---|
| **Stack** | Node.js + Express 5 + TypeScript (ESM) |
| **Base de datos** | MySQL vía MikroORM 7 |
| **Autenticación** | JWT (`jsonwebtoken`) + bcrypt |
| **Pagos** | MercadoPago — Checkout Pro |
| **Versión del documento** | 1.0 |

---

## Índice

1. [URL base y convenciones](#1-url-base-y-convenciones)
2. [Autenticación y autorización](#2-autenticación-y-autorización)
3. [Resumen de endpoints](#3-resumen-de-endpoints)
4. [Códigos de error](#4-códigos-de-error)
5. [Modelo de datos](#5-modelo-de-datos)
6. [Módulos en detalle](#6-módulos-en-detalle)
   - [6.1 Clients](#61-clients---apiclients)
   - [6.2 Sports](#62-sports---apisports)
   - [6.3 Prices](#63-prices---apiprices)
   - [6.4 Base Quotas](#64-base-quotas---apibase-quota)
   - [6.5 Courses](#65-courses---apicourses)
   - [6.6 Inscriptions](#66-inscriptions---apiinscriptions)
   - [6.7 Fees](#67-fees---apifees)
   - [6.8 Payments](#68-payments---apipayments)
7. [Flujos de negocio](#7-flujos-de-negocio)
8. [Anexo A — Comportamientos observados](#anexo-a--comportamientos-observados-y-limitaciones)
9. [Anexo B — Matriz de permisos](#anexo-b--matriz-de-permisos-endpoint--rol)

---

## 1. URL base y convenciones

```
http://localhost:3000
```

El puerto se toma de la variable de entorno `PORT` (default `3000`). Todos los recursos viven bajo el prefijo `/api`:

| Prefijo | Módulo |
|---|---|
| `/api/clients` | Socios y administradores (incluye login) |
| `/api/sports` | Deportes |
| `/api/prices` | Precios por deporte (histórico) |
| `/api/base-quota` | Cuota social base (histórico) |
| `/api/courses` | Cursos / clases |
| `/api/inscriptions` | Inscripciones a cursos |
| `/api/fees` | Cuotas mensuales |
| `/api/payments` | Checkout y webhook de MercadoPago |

### Convenciones generales

- Todas las peticiones y respuestas usan `Content-Type: application/json`.
- Formato de respuesta exitosa: `{ "message": "<texto>", "data": <objeto|array> }`. Los endpoints de borrado devuelven solo `message`.
- Los errores usan `{ "message": "<descripción>" }` y, en errores de validación, `{ "message": "Errores de validación", "data": ["detalle 1", "detalle 2"] }`.
- Montos y cupos son numéricos. Los períodos usan el formato `YYYY-MM`.
- Los horarios de curso se envían como `HH:MM` (se persisten como `time`).
- CORS está habilitado sin restricción de origen.
- Cualquier ruta no registrada responde `404 { "message": "Resource not found" }`.

---

## 2. Autenticación y autorización

### 2.1 Obtención del token

El token se obtiene con `POST /api/clients/login` enviando email y contraseña:

```json
{
  "email": "ivo@example.com",
  "password": "Secreta123"
}
```

Respuesta `200`:

```json
{
  "message": "Login exitoso",
  "data": {
    "client": {
      "id": 1,
      "name": "Ivo",
      "surname": "Pérez",
      "email": "ivo@example.com",
      "doc": "12345678",
      "birth_date": "2000-05-14T00:00:00.000Z",
      "type_user": "Socio"
    },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6MSwiZW1haWwiOiJpdm9AZXhhbXBsZS5jb20iLCJ0eXBlX3VzZXIiOiJTb2NpbyIsImlhdCI6MTc2MzAwMDAwMCwiZXhwIjoxNzYzMDA3MjAwfQ.firma"
  }
}
```

### 2.2 Envío del token

En todas las rutas protegidas se envía la cabecera:

```http
Authorization: Bearer <token>
```

### 2.3 Contenido del token

El JWT se firma con `JWT_SECRET` (variable de entorno obligatoria) y expira a las **2 horas**. Su payload es:

```json
{
  "id": 1,
  "email": "ivo@example.com",
  "type_user": "Socio",
  "iat": 1763000000,
  "exp": 1763007200
}
```

El backend solo usa `id` y `type_user` para autorizar.

### 2.4 Roles

| Rol | Descripción |
|---|---|
| `Admin` | Acceso administrativo. Gestiona deportes, precios, cuota base, cursos, generación de cuotas y consulta global de datos. |
| `Socio` | Socio del club. Accede a sus propios datos, cuotas, inscripciones y pagos. |

El campo `type_user` de `Client` solo admite `Admin` o `Socio` (se valida en el alta y la actualización).

### 2.5 Niveles de permiso

| Nivel | Significado | Middleware aplicado |
|---|---|---|
| **Público** | No requiere token | — |
| **Autenticado** | Cualquier usuario con token válido (`Admin` o `Socio`) | `verifyToken` |
| **Admin** | Solo `type_user === "Admin"` | `verifyToken` + `requireAdmin` |
| **Dueño o Admin** | El socio dueño del recurso o un `Admin`. El `clientId` se obtiene de un `param`, un `query` o el `body` según el endpoint | `verifyToken` + `requireOwnerOrAdmin(...)` |

Los middlewares están en `src/shared/middlewares/auth.middleware.ts`:

- `verifyToken`: exige `Authorization: Bearer <token>`, verifica la firma y deja los datos en `req.user`.
- `requireAdmin`: exige `req.user.type_user === 'Admin'`.
- `requireOwnerOrAdmin(getResourceClientId)`: compara `req.user.id` con el `clientId` extraído del request, o permite el paso si es `Admin`.

### 2.6 Errores de autenticación y autorización

| Código | `message` | Causa |
|---|---|---|
| `401` | `Token no provisto` | Falta la cabecera o no empieza con `Bearer `. |
| `401` | `Token inválido o expirado` | Firma incorrecta o token vencido (más de 2 h). |
| `403` | `Requiere permisos de administrador` | El usuario autenticado no es `Admin`. |
| `403` | `No tenés permiso para acceder a este recurso` | El socio intenta operar sobre un recurso ajeno. |

---

## 3. Resumen de endpoints

### Clients — `/api/clients`

| Método | Ruta | Permisos | Descripción | Éxito |
|---|---|---|---|---|
| `GET` | `/api/clients` | Admin | Lista todos los socios | `200` |
| `GET` | `/api/clients/:id` | Dueño o Admin | Obtiene un socio con sus inscripciones | `200` |
| `POST` | `/api/clients` | Público | Registro de usuario | `201` |
| `POST` | `/api/clients/login` | Público | Login y emisión del JWT | `200` |
| `PUT` | `/api/clients/:id` | Dueño o Admin | Actualización completa/parcial | `200` |
| `PATCH` | `/api/clients/:id` | Dueño o Admin | Actualización parcial | `200` |
| `DELETE` | `/api/clients/:id` | Dueño o Admin | Elimina un socio | `201` |

### Sports — `/api/sports`

| Método | Ruta | Permisos | Descripción | Éxito |
|---|---|---|---|---|
| `GET` | `/api/sports` | Autenticado | Lista deportes con su precio vigente | `200` |
| `GET` | `/api/sports/:id` | Autenticado | Obtiene un deporte | `200` |
| `POST` | `/api/sports` | Admin | Crea un deporte | `201` |
| `PUT` | `/api/sports/:id` | Admin | Actualiza un deporte | `200` |
| `DELETE` | `/api/sports/:id` | Admin | Elimina un deporte | `200` |

### Prices — `/api/prices`

| Método | Ruta | Permisos | Descripción | Éxito |
|---|---|---|---|---|
| `GET` | `/api/prices` | Autenticado | Lista precios, filtrable por deporte | `200` |
| `GET` | `/api/prices/:id` | Autenticado | Obtiene un precio | `200` |
| `POST` | `/api/prices` | Admin | Registra un nuevo precio | `201` |

### Base Quotas — `/api/base-quota`

| Método | Ruta | Permisos | Descripción | Éxito |
|---|---|---|---|---|
| `GET` | `/api/base-quota` | Admin | Historial completo, más reciente primero | `200` |
| `GET` | `/api/base-quota/current` | Autenticado | Cuota base vigente | `200` |
| `GET` | `/api/base-quota/:id` | Admin | Obtiene una cuota base puntual | `200` |
| `POST` | `/api/base-quota` | Admin | Registra una nueva cuota base | `201` |

### Courses — `/api/courses`

| Método | Ruta | Permisos | Descripción | Éxito |
|---|---|---|---|---|
| `GET` | `/api/courses` | Autenticado | Lista cursos, filtrable por deporte | `200` |
| `GET` | `/api/courses/:id` | Autenticado | Obtiene un curso | `200` |
| `POST` | `/api/courses` | Admin | Crea un curso | `201` |
| `PUT` | `/api/courses/:id` | Admin | Actualiza un curso | `200` |
| `DELETE` | `/api/courses/:id` | Admin | Elimina un curso | `200` |

### Inscriptions — `/api/inscriptions`

| Método | Ruta | Permisos | Descripción | Éxito |
|---|---|---|---|---|
| `GET` | `/api/inscriptions` | Dueño o Admin (`?clientId`) | Lista inscripciones | `200` |
| `GET` | `/api/inscriptions/:courseId/:clientId` | Dueño o Admin | Obtiene una inscripción | `200` |
| `POST` | `/api/inscriptions` | Dueño o Admin (`body.client`) | Inscribe a un socio en un curso | `201` |
| `DELETE` | `/api/inscriptions/:courseId/:clientId` | Dueño o Admin | Elimina una inscripción | `200` |

### Fees — `/api/fees`

| Método | Ruta | Permisos | Descripción | Éxito |
|---|---|---|---|---|
| `GET` | `/api/fees` | Dueño o Admin (`?clientId`) | Lista cuotas, filtrable por período | `200` |
| `GET` | `/api/fees/:id` | Admin | Obtiene una cuota | `200` |
| `POST` | `/api/fees/generate` | Admin | Genera cuotas de todos los socios | `201` |
| `POST` | `/api/fees/generate/:clientId` | Admin | Genera la cuota de un socio | `201` |
| `PATCH` | `/api/fees/:id` | Admin | Marca/desmarca una cuota como pagada | `200` |

### Payments — `/api/payments`

| Método | Ruta | Permisos | Descripción | Éxito |
|---|---|---|---|---|
| `POST` | `/api/payments/checkout/:feeId` | Dueño o Admin | Crea la preferencia de Checkout Pro | `201` |
| `POST` | `/api/payments/sync/:feeId` | Dueño o Admin | Sincroniza el estado del pago | `200` |
| `POST` | `/api/payments/webhook` | Público (MercadoPago) | Notificación server-to-server | `200` |

---

## 4. Códigos de error

| Código | Cuándo se usa | Formato del body |
|---|---|---|
| `400` | Validación de entrada fallida, `feeId` inválido, período inválido, configuración de URLs de pago faltante | `{ "message": "Errores de validación", "data": [...] }` o `{ "message": "<detalle>" }` |
| `401` | Token ausente, inválido o expirado; firma de webhook inválida | `{ "message": "..." }` |
| `403` | Rol insuficiente o recurso de otro socio | `{ "message": "..." }` |
| `404` | Recurso inexistente (cuota base, cuota, usuario en login) o ruta inexistente | `{ "message": "..." }` |
| `409` | Conflicto de negocio: inscripción duplicada, choque de horario, cupo lleno, cuota duplicada, falta de precio o de cuota base, cuota ya pagada | `{ "message": "..." }` |
| `422` | El pago no coincide con la cuota (referencia, monto o moneda) | `{ "message": "..." }` |
| `500` | Error no controlado (entidad no encontrada en `findOneOrFail`, unicidad de DB, error de MercadoPago) | `{ "message": "<error>" }` |

> Los `500` devuelven el mensaje crudo de la excepción. Ver [Anexo A](#anexo-a--comportamientos-observados-y-limitaciones) para los casos en que se esperaría `404`.

---

## 5. Modelo de datos

### Client

| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| `id` | number | no (autogenerado) | PK |
| `name` | string | sí | |
| `surname` | string | sí | |
| `email` | string | sí | único; formato email |
| `doc` | string | sí | único; 7 u 8 dígitos |
| `password` | string | sí | se hashea con bcrypt (10 rondas) al crear |
| `birth_date` | date | sí | ISO 8601 o `YYYY-MM-DD` |
| `type_user` | `"Admin"` \| `"Socio"` | sí | |
| `inscriptions` | `Inscription[]` | — | relación 1:N |
| `fees` | `Fee[]` | — | relación 1:N |

### Sport

| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| `id` | number | no | PK |
| `name` | string | sí | único |
| `prices` | `Price[]` | — | relación 1:N |
| `courses` | `Course[]` | — | relación 1:N |

> Las respuestas de `GET /api/sports` no exponen las colecciones: devuelven `{ id, name, currentPrice }`.

### Price

| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| `id` | number | no | PK |
| `value` | number | sí | mayor a 0 |
| `modification_date` | date | no | se asigna al crear (histórico) |
| `sport` | number \| object | sí | FK a `Sport` (se envía el id) |

### BaseQuota

| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| `id` | number | no | PK |
| `value` | number | sí | mayor a 0 |
| `creation_date` | date | no | se asigna al crear; el registro vigente es el más reciente |

### Course

| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| `id` | number | no | PK |
| `course_no` | number | sí | único |
| `days` | string[] | sí | valores permitidos: `Lunes`, `Martes`, `Miercoles`, `Jueves`, `Viernes`, `Sabado`, `Domingo` (sin tildes) |
| `start_date` | date | sí | |
| `finish_date` | date | sí | no puede ser anterior a `start_date` |
| `start_time` | string `HH:MM` | sí | anterior a `end_time` |
| `end_time` | string `HH:MM` | sí | |
| `professor` | string | sí | |
| `quota` | number | sí | cupo máximo de inscriptos |
| `sport` | number | sí | FK a `Sport` (se envía el id) |

### Inscription

| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| `course` | number | sí | PK compuesta |
| `client` | number | sí | PK compuesta |
| `insc_date` | date | no | se asigna al crear |

### Fee

| Campo | Tipo | Notas |
|---|---|---|
| `id` | number | PK |
| `client` | number \| object | FK a `Client` |
| `period` | string `YYYY-MM` | único junto con `client` |
| `base_amount` | number | importe de la cuota base vigente |
| `courses_amount` | number | suma de precios vigentes de los deportes inscriptos |
| `total` | number | `base_amount + courses_amount` |
| `paid` | boolean | default `false` |
| `generated_at` | date | se asigna al crear |
| `payment_id` | string \| null | id del pago en MercadoPago |
| `payment_status` | string \| null | estado informado por MercadoPago (`approved`, `pending`, …) o `manual` |
| `paid_at` | date \| null | fecha de pago |
| `payment_preference_id` | string \| null | id de la preferencia de Checkout Pro |
| `details` | `FeeDetail[]` | desglose por concepto (puede ser `[]` en cuotas viejas) |

**FeeDetail**

| Campo | Tipo | Notas |
|---|---|---|
| `concept` | string | ej. `"Cuota social base"` o `"Fútbol (curso 101)"` |
| `amount` | number | importe del concepto |

---

## 6. Módulos en detalle

### 6.1 Clients — `/api/clients`

#### `GET /api/clients`

Lista todos los clientes registrados.

- **Permisos:** Admin
- **Query params:** `name` (string), `doc` (string) — *actualmente ignorados, ver [Anexo A](#anexo-a--comportamientos-observados-y-limitaciones)*
- **Body:** ninguno

**Respuesta `200`**

```json
{
  "message": "Found Clients",
  "data": [
    {
      "id": 1,
      "name": "Ivo",
      "surname": "Pérez",
      "email": "ivo@example.com",
      "doc": "12345678",
      "password": "$2b$10$Q9o0hV1dJx3hF0aZ6pYb8uJm2r0lJzG5Qm8f3n8Xy0oQ0kO0m9n6K",
      "birth_date": "2000-05-14T00:00:00.000Z",
      "type_user": "Socio"
    }
  ]
}
```

> La respuesta incluye el hash de la contraseña. Ver Anexo A.

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` | `Token no provisto` / `Token inválido o expirado` | Token ausente o inválido |
| `403` | `Requiere permisos de administrador` | El usuario no es Admin |
| `500` | mensaje de la excepción | Error de base de datos |

---

#### `GET /api/clients/:id`

Obtiene un cliente con sus inscripciones.

- **Permisos:** Dueño o Admin (`id` del path)
- **Path params:** `id` (number)

**Respuesta `200`**

```json
{
  "message": "Found Client",
  "data": {
    "id": 1,
    "name": "Ivo",
    "surname": "Pérez",
    "email": "ivo@example.com",
    "doc": "12345678",
    "password": "$2b$10$Q9o0hV1dJx3hF0aZ6pYb8uJm2r0lJzG5Qm8f3n8Xy0oQ0kO0m9n6K",
    "birth_date": "2000-05-14T00:00:00.000Z",
    "type_user": "Socio",
    "inscriptions": [
      {
        "course": { "id": 3, "course_no": 101 },
        "client": { "id": 1 },
        "insc_date": "2026-02-20T15:30:00.000Z"
      }
    ]
  }
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` | `Token no provisto` / `Token inválido o expirado` | Token ausente o inválido |
| `403` | `No tenés permiso para acceder a este recurso` | El `id` no es el del usuario y no es Admin |
| `500` | mensaje de la excepción | Cliente inexistente (`findOneOrFail`) o error de DB |

---

#### `POST /api/clients`

Registro de usuario. No requiere token.

- **Permisos:** Público
- **Middleware:** `sanitizeClientInput`

**Body**

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `name` | string | sí (a nivel DB) | texto no vacío si se envía |
| `surname` | string | sí (a nivel DB) | texto no vacío si se envía |
| `email` | string | sí (a nivel DB) | formato `usuario@dominio.ext` |
| `doc` | string | sí (a nivel DB) | 7 u 8 dígitos |
| `password` | string | sí (a nivel DB) | texto no vacío; se hashea |
| `birth_date` | string | sí (a nivel DB) | fecha parseable (`YYYY-MM-DD`) |
| `type_user` | string | sí (a nivel DB) | `Admin` o `Socio` |
| `id` | number | no | se ignora a nivel práctico (autogenerado) |

```json
{
  "name": "Ivo",
  "surname": "Pérez",
  "email": "ivo@example.com",
  "doc": "12345678",
  "password": "Secreta123",
  "birth_date": "2000-05-14",
  "type_user": "Socio"
}
```

**Respuesta `201`**

```json
{
  "message": "Client Created",
  "data": {
    "id": 1,
    "name": "Ivo",
    "surname": "Pérez",
    "email": "ivo@example.com",
    "doc": "12345678",
    "password": "$2b$10$Q9o0hV1dJx3hF0aZ6pYb8uJm2r0lJzG5Qm8f3n8Xy0oQ0kO0m9n6K",
    "birth_date": "2000-05-14T00:00:00.000Z",
    "type_user": "Socio"
  }
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `400` | `Errores de validación` | Email inválido, `doc` fuera de 7-8 dígitos, `type_user` inválido, fecha inválida o texto vacío |
| `500` | mensaje de la excepción | Campo obligatorio faltante, `email`/`doc` duplicado |

Ejemplo de `400`:

```json
{
  "message": "Errores de validación",
  "data": [
    "El formato del email es inválido.",
    "doc debe contener solo números, entre 7 y 8 dígitos."
  ]
}
```

---

#### `POST /api/clients/login`

Autentica y emite el JWT.

- **Permisos:** Público
- **Body:** `{ "email": string, "password": string }`

```json
{
  "email": "ivo@example.com",
  "password": "Secreta123"
}
```

**Respuesta `200`**

```json
{
  "message": "Login exitoso",
  "data": {
    "client": {
      "id": 1,
      "name": "Ivo",
      "surname": "Pérez",
      "email": "ivo@example.com",
      "doc": "12345678",
      "birth_date": "2000-05-14T00:00:00.000Z",
      "type_user": "Socio"
    },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `404` | `El usuario no existe` | No hay cliente con ese email |
| `401` | `Los datos ingresados son incorrectos` | Contraseña incorrecta |
| `500` | mensaje de la excepción | Error de DB |

---

#### `PUT /api/clients/:id` · `PATCH /api/clients/:id`

Actualizan un cliente. Ambos usan el mismo controlador y aceptan body parcial.

- **Permisos:** Dueño o Admin (`id` del path)
- **Path params:** `id` (number)
- **Middleware:** `sanitizeClientInput`

**Body** — mismos campos y validaciones que el alta; todos opcionales.

```json
{
  "name": "Iván",
  "surname": "Pérez",
  "email": "ivan@example.com",
  "doc": "12345678",
  "password": "NuevaClave123",
  "birth_date": "2000-05-14",
  "type_user": "Socio"
}
```

**Respuesta `200`**

```json
{
  "message": "Client Updated",
  "data": {
    "id": 1,
    "name": "Iván",
    "surname": "Pérez",
    "email": "ivan@example.com",
    "doc": "12345678",
    "password": "NuevaClave123",
    "birth_date": "2000-05-14T00:00:00.000Z",
    "type_user": "Socio"
  }
}
```

> En la actualización la contraseña **no se hashea**. Ver Anexo A.

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `400` | `Errores de validación` | Mismo detalle que el alta |
| `401` | `Token no provisto` / `Token inválido o expirado` | Token ausente o inválido |
| `403` | `No tenés permiso para acceder a este recurso` | Recurso ajeno |
| `500` | mensaje de la excepción | Cliente inexistente o error de DB |

---

#### `DELETE /api/clients/:id`

Elimina un cliente (en cascada sus inscripciones y cuotas).

- **Permisos:** Dueño o Admin (`id` del path)
- **Path params:** `id` (number)

**Respuesta `201`**

```json
{
  "message": "Client Deleted"
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` | `Token no provisto` / `Token inválido o expirado` | Token ausente o inválido |
| `403` | `No tenés permiso para acceder a este recurso` | Recurso ajeno |
| `500` | mensaje de la excepción | Error de DB |

---

### 6.2 Sports — `/api/sports`

#### `GET /api/sports`

Lista deportes con su precio vigente (el registro de precio más reciente).

- **Permisos:** Autenticado
- **Body:** ninguno

**Respuesta `200`**

```json
{
  "message": "Find all Sports",
  "data": [
    {
      "id": 2,
      "name": "Fútbol",
      "currentPrice": {
        "id": 7,
        "value": 8500,
        "modification_date": "2026-01-10T12:00:00.000Z"
      }
    },
    {
      "id": 5,
      "name": "Básquet",
      "currentPrice": null
    }
  ]
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` | `Token no provisto` / `Token inválido o expirado` | Token ausente o inválido |
| `500` | mensaje de la excepción | Error de DB |

---

#### `GET /api/sports/:id`

- **Permisos:** Autenticado
- **Path params:** `id` (number)

**Respuesta `200`**

```json
{
  "message": "Found Sport",
  "data": {
    "id": 2,
    "name": "Fútbol",
    "currentPrice": {
      "id": 7,
      "value": 8500,
      "modification_date": "2026-01-10T12:00:00.000Z"
    }
  }
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` | token ausente/inválido | |
| `500` | mensaje de la excepción | Deporte inexistente (`findOneOrFail`) |

---

#### `POST /api/sports`

- **Permisos:** Admin
- **Middleware:** `sanitizeSportInput`

**Body**

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `name` | string | sí (a nivel DB) | texto no vacío, único |

```json
{
  "name": "Hockey"
}
```

**Respuesta `201`**

```json
{
  "message": "Sport Created",
  "data": {
    "id": 6,
    "name": "Hockey"
  }
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `400` | `Errores de validación` | `name` vacío o no string |
| `401` | token ausente/inválido | |
| `403` | `Requiere permisos de administrador` | |
| `500` | mensaje de la excepción | `name` faltante o duplicado |

---

#### `PUT /api/sports/:id`

- **Permisos:** Admin
- **Path params:** `id` (number)
- **Middleware:** `sanitizeSportInput`
- **Body:** `{ "name": string }`

```json
{
  "name": "Fútbol 11"
}
```

**Respuesta `200`**

```json
{
  "message": "Sport Updated",
  "data": {
    "id": 2,
    "name": "Fútbol 11"
  }
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `400` | `Errores de validación` | `name` inválido |
| `401` / `403` | ver errores de autenticación | |
| `500` | mensaje de la excepción | Id inexistente o nombre duplicado |

---

#### `DELETE /api/sports/:id`

Elimina el deporte y, por cascada, sus precios y cursos.

- **Permisos:** Admin
- **Path params:** `id` (number)

**Respuesta `200`**

```json
{
  "message": "Sport Deleted"
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` / `403` | ver errores de autenticación | |
| `500` | mensaje de la excepción | Error de DB |

---

### 6.3 Prices — `/api/prices`

#### `GET /api/prices`

- **Permisos:** Autenticado
- **Query params:** `sportId` (number, opcional) — filtra por deporte

**Respuesta `200`**

```json
{
  "message": "find all prices",
  "data": [
    {
      "id": 7,
      "value": 8500,
      "modification_date": "2026-01-10T12:00:00.000Z",
      "sport": {
        "id": 2,
        "name": "Fútbol"
      }
    }
  ]
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` | token ausente/inválido | |
| `500` | mensaje de la excepción | `sportId` no numérico o error de DB |

---

#### `GET /api/prices/:id`

- **Permisos:** Autenticado
- **Path params:** `id` (number)

**Respuesta `200`**

```json
{
  "message": "found price",
  "data": {
    "id": 7,
    "value": 8500,
    "modification_date": "2026-01-10T12:00:00.000Z",
    "sport": {
      "id": 2,
      "name": "Fútbol"
    }
  }
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` | token ausente/inválido | |
| `500` | mensaje de la excepción | Precio inexistente (`findOneOrFail`) |

---

#### `POST /api/prices`

Registra un nuevo precio. Es un histórico: cada registro nuevo pasa a ser el precio vigente del deporte.

- **Permisos:** Admin
- **Middleware:** `sanitizePriceInput`

**Body**

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `value` | number | sí (a nivel DB) | número mayor a 0 |
| `sport` | number | **sí** | id de un deporte existente |

```json
{
  "value": 9200,
  "sport": 2
}
```

**Respuesta `201`**

```json
{
  "message": "price created",
  "data": {
    "id": 8,
    "value": 9200,
    "modification_date": "2026-12-13T10:15:00.000Z",
    "sport": {
      "id": 2
    }
  }
}
```

**Errores**

| Código | `message` / `data` | Causa |
|---|---|---|
| `400` | `sport es obligatorio.` | Falta `sport` |
| `400` | `value debe ser un número mayor a 0.` | `value` inválido |
| `401` / `403` | ver errores de autenticación | |
| `500` | mensaje de la excepción | Deporte inexistente o `value` faltante |

---

### 6.4 Base Quotas — `/api/base-quota`

> Ruta en singular. `BaseQuota` es un histórico: cada `POST` crea un registro y la **cuota vigente es la más reciente**.

#### `GET /api/base-quota`

- **Permisos:** Admin
- **Body:** ninguno

**Respuesta `200`** (ordenado por `creation_date` DESC)

```json
{
  "message": "found all base quotas",
  "data": [
    {
      "id": 4,
      "value": 5500,
      "creation_date": "2026-12-01T09:00:00.000Z"
    },
    {
      "id": 3,
      "value": 5000,
      "creation_date": "2026-08-01T09:00:00.000Z"
    }
  ]
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` | token ausente/inválido | |
| `403` | `Requiere permisos de administrador` | |
| `500` | mensaje de la excepción | Error de DB |

---

#### `GET /api/base-quota/current`

Devuelve la cuota base vigente. Disponible para cualquier usuario autenticado.

- **Permisos:** Autenticado

**Respuesta `200`**

```json
{
  "message": "found current base quota",
  "data": {
    "id": 4,
    "value": 5500,
    "creation_date": "2026-12-01T09:00:00.000Z"
  }
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` | token ausente/inválido | |
| `404` | `No hay una cuota base definida` | Todavía no se registró ninguna |
| `500` | mensaje de la excepción | Error de DB |

---

#### `GET /api/base-quota/:id`

- **Permisos:** Admin
- **Path params:** `id` (number)

**Respuesta `200`**

```json
{
  "message": "found base quota",
  "data": {
    "id": 3,
    "value": 5000,
    "creation_date": "2026-08-01T09:00:00.000Z"
  }
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` / `403` | ver errores de autenticación | |
| `404` | `Cuota base no encontrada` | Id inexistente |
| `500` | mensaje de la excepción | Error de DB |

---

#### `POST /api/base-quota`

- **Permisos:** Admin
- **Middleware:** `sanitizeBaseQuotaInput`

**Body**

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `value` | number | **sí** | número mayor a 0 (acepta string numérico) |

```json
{
  "value": 5500
}
```

**Respuesta `201`**

```json
{
  "message": "base quota created",
  "data": {
    "id": 4,
    "value": 5500,
    "creation_date": "2026-12-13T10:20:00.000Z"
  }
}
```

**Errores**

| Código | `message` / `data` | Causa |
|---|---|---|
| `400` | `El campo value es obligatorio.` | Falta `value` |
| `400` | `value debe ser un número mayor a 0.` | Valor inválido |
| `401` / `403` | ver errores de autenticación | |
| `500` | mensaje de la excepción | Error de DB |

---

### 6.5 Courses — `/api/courses`

#### `GET /api/courses`

- **Permisos:** Autenticado
- **Query params:** `sportId` (number, opcional)

**Respuesta `200`**

```json
{
  "message": "find all courses",
  "data": [
    {
      "id": 3,
      "course_no": 101,
      "days": ["Lunes", "Miercoles"],
      "start_date": "2026-03-02T00:00:00.000Z",
      "finish_date": "2026-06-30T00:00:00.000Z",
      "start_time": "18:00:00",
      "end_time": "20:00:00",
      "professor": "Laura Gómez",
      "quota": 20,
      "sport": {
        "id": 2,
        "name": "Fútbol"
      },
      "inscriptionsCount": 12
    }
  ]
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` | token ausente/inválido | |
| `500` | mensaje de la excepción | Error de DB |

---

#### `GET /api/courses/:id`

- **Permisos:** Autenticado
- **Path params:** `id` (number)

**Respuesta `200`**

```json
{
  "message": "find course",
  "data": {
    "id": 3,
    "course_no": 101,
    "days": ["Lunes", "Miercoles"],
    "start_date": "2026-03-02T00:00:00.000Z",
    "finish_date": "2026-06-30T00:00:00.000Z",
    "start_time": "18:00:00",
    "end_time": "20:00:00",
    "professor": "Laura Gómez",
    "quota": 20,
    "sport": {
      "id": 2,
      "name": "Fútbol"
    },
    "inscriptionCount": 12
  }
}
```

> El listado usa `inscriptionsCount` (plural) y el detalle `inscriptionCount` (singular). Ver Anexo A.

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` | token ausente/inválido | |
| `500` | mensaje de la excepción | Curso inexistente (`findOneOrFail`) |

---

#### `POST /api/courses`

- **Permisos:** Admin
- **Middleware:** `sanitizeCourseInput`

**Body**

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `course_no` | number | sí (a nivel DB) | único |
| `days` | string[] | sí (a nivel DB) | al menos un día válido |
| `start_date` | string | sí (a nivel DB) | fecha válida |
| `finish_date` | string | sí (a nivel DB) | fecha válida, no anterior a `start_date` |
| `start_time` | string `HH:MM` | sí (a nivel DB) | menor que `end_time` |
| `end_time` | string `HH:MM` | sí (a nivel DB) | mayor que `start_time` |
| `professor` | string | sí (a nivel DB) | texto no vacío |
| `quota` | number | sí (a nivel DB) | número (ver Anexo A) |
| `sport` | number | sí (a nivel DB) | id de deporte existente |

```json
{
  "course_no": 101,
  "days": ["Lunes", "Miercoles"],
  "start_date": "2026-03-02",
  "finish_date": "2026-06-30",
  "start_time": "18:00",
  "end_time": "20:00",
  "professor": "Laura Gómez",
  "quota": 20,
  "sport": 2
}
```

**Respuesta `201`**

```json
{
  "message": "course created",
  "data": {
    "id": 3,
    "course_no": 101,
    "days": ["Lunes", "Miercoles"],
    "start_date": "2026-03-02T00:00:00.000Z",
    "finish_date": "2026-06-30T00:00:00.000Z",
    "start_time": "18:00:00",
    "end_time": "20:00:00",
    "professor": "Laura Gómez",
    "quota": 20,
    "sport": {
      "id": 2
    }
  }
}
```

**Errores**

| Código | `message` / `data` | Causa |
|---|---|---|
| `400` | `days debe ser un array con al menos un día.` | `days` vacío o inválido |
| `400` | `days solo puede contener: Lunes, Martes, ...` | Día no permitido |
| `400` | `start_time debe tener formato HH:MM.` / `end_time debe tener formato HH:MM.` | Formato inválido |
| `400` | `start_time debe ser anterior a end_time.` | Rango horario invertido |
| `400` | `fecha_ini no puede ser posterior a fecha_fin.` | Fechas inconsistentes |
| `400` | `El campo professor no puede estar vacío y debe ser texto.` | |
| `400` | `cupo debe ser un número mayor a 0.` | `quota` no numérico |
| `401` / `403` | ver errores de autenticación | |
| `500` | mensaje de la excepción | Campo obligatorio faltante, `course_no` duplicado, deporte inexistente |

---

#### `PUT /api/courses/:id`

- **Permisos:** Admin
- **Path params:** `id` (number)
- **Middleware:** `sanitizeCourseInput`
- **Body:** mismos campos que el alta, todos opcionales (body parcial).

```json
{
  "quota": 25,
  "professor": "Laura Gómez"
}
```

**Respuesta `200`**

```json
{
  "message": "Course Updated",
  "data": {
    "id": 3,
    "course_no": 101,
    "days": ["Lunes", "Miercoles"],
    "start_date": "2026-03-02T00:00:00.000Z",
    "finish_date": "2026-06-30T00:00:00.000Z",
    "start_time": "18:00:00",
    "end_time": "20:00:00",
    "professor": "Laura Gómez",
    "quota": 25,
    "sport": {
      "id": 2
    }
  }
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `400` | `Errores de validación` | Mismas validaciones que el alta |
| `401` / `403` | ver errores de autenticación | |
| `500` | mensaje de la excepción | Curso inexistente, `course_no` duplicado |

---

#### `DELETE /api/courses/:id`

Elimina el curso y, por cascada, sus inscripciones.

- **Permisos:** Admin
- **Path params:** `id` (number)

**Respuesta `200`**

```json
{
  "message": "Course Deleted"
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` / `403` | ver errores de autenticación | |
| `500` | mensaje de la excepción | Error de DB |

---

### 6.6 Inscriptions — `/api/inscriptions`

> La clave es compuesta: `courseId + clientId`. El socio solo puede operar sobre su propio `clientId`; el Admin sobre cualquiera.

#### `GET /api/inscriptions`

- **Permisos:** Dueño o Admin (`?clientId`)
- **Query params:**
  - `clientId` (number, opcional) — **necesario para un socio**: debe ser su propio id
  - `courseId` (number, opcional) — filtra por curso

**Respuesta `200`**

```json
{
  "message": "find all inscriptions",
  "data": [
    {
      "course": {
        "id": 3,
        "course_no": 101,
        "days": ["Lunes", "Miercoles"],
        "start_date": "2026-03-02T00:00:00.000Z",
        "finish_date": "2026-06-30T00:00:00.000Z",
        "start_time": "18:00:00",
        "end_time": "20:00:00",
        "professor": "Laura Gómez",
        "quota": 20,
        "sport": { "id": 2, "name": "Fútbol" }
      },
      "client": {
        "id": 1,
        "name": "Ivo",
        "surname": "Pérez",
        "email": "ivo@example.com",
        "doc": "12345678",
        "birth_date": "2000-05-14T00:00:00.000Z",
        "type_user": "Socio"
      },
      "insc_date": "2026-02-20T15:30:00.000Z"
    }
  ]
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` | token ausente/inválido | |
| `403` | `No tenés permiso para acceder a este recurso` | `clientId` ausente o distinto del propio (socio) |
| `500` | mensaje de la excepción | Error de DB |

---

#### `GET /api/inscriptions/:courseId/:clientId`

- **Permisos:** Dueño o Admin (`clientId` del path)
- **Path params:** `courseId` (number), `clientId` (number)

**Respuesta `200`**

```json
{
  "message": "Found Inscription",
  "data": {
    "course": {
      "id": 3,
      "course_no": 101,
      "days": ["Lunes", "Miercoles"],
      "start_date": "2026-03-02T00:00:00.000Z",
      "finish_date": "2026-06-30T00:00:00.000Z",
      "start_time": "18:00:00",
      "end_time": "20:00:00",
      "professor": "Laura Gómez",
      "quota": 20,
      "sport": { "id": 2, "name": "Fútbol" }
    },
    "client": {
      "id": 1,
      "name": "Ivo",
      "surname": "Pérez",
      "email": "ivo@example.com",
      "doc": "12345678",
      "birth_date": "2000-05-14T00:00:00.000Z",
      "type_user": "Socio"
    },
    "insc_date": "2026-02-20T15:30:00.000Z"
  }
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` | token ausente/inválido | |
| `403` | `No tenés permiso para acceder a este recurso` | `clientId` ajeno |
| `500` | mensaje de la excepción | Inscripción inexistente (`findOneOrFail`) |

---

#### `POST /api/inscriptions`

Inscribe a un socio en un curso. Valida cupo disponible y choque de horarios.

- **Permisos:** Dueño o Admin (`body.client`)
- **Middleware:** `sanitizeInscriptionInput`

**Body**

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `course` | number | sí | id de curso existente |
| `client` | number | sí | id de cliente existente |

```json
{
  "course": 3,
  "client": 1
}
```

**Respuesta `201`**

```json
{
  "message": "Inscription created",
  "data": {
    "course": {
      "id": 3
    },
    "client": {
      "id": 1
    },
    "insc_date": "2026-12-13T10:30:00.000Z"
  }
}
```

**Errores**

| Código | `message` / `data` | Causa |
|---|---|---|
| `400` | `course es obligatorio.` / `client es obligatorio.` | Falta un campo |
| `401` | token ausente/inválido | |
| `403` | `No tenés permiso para acceder a este recurso` | `client` ajeno o ausente (socio) |
| `409` | `El cliente ya está inscripto a este curso` | Inscripción duplicada |
| `409` | `Choca de horario con el curso "101" (Lunes, Miercoles 18:00-20:00)` | Superposición de días y horario |
| `409` | `El curso "101" no tiene cupo disponible` | Cupo lleno |
| `500` | mensaje de la excepción | Curso o cliente inexistente |

---

#### `DELETE /api/inscriptions/:courseId/:clientId`

- **Permisos:** Dueño o Admin (`clientId` del path)
- **Path params:** `courseId` (number), `clientId` (number)

**Respuesta `200`**

```json
{
  "message": "Inscription Deleted"
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` | token ausente/inválido | |
| `403` | `No tenés permiso para acceder a este recurso` | `clientId` ajeno |
| `500` | mensaje de la excepción | Inscripción inexistente |

---

### 6.7 Fees — `/api/fees`

#### `GET /api/fees`

- **Permisos:** Dueño o Admin (`?clientId`). Un socio debe enviar su propio `clientId`; el Admin puede listar todo.
- **Query params:**
  - `clientId` (number, opcional) — filtra por socio
  - `period` (string `YYYY-MM`, opcional) — filtra por período

**Respuesta `200`**

```json
{
  "message": "find all fees",
  "data": [
    {
      "id": 15,
      "client": {
        "id": 1,
        "name": "Ivo",
        "surname": "Pérez",
        "email": "ivo@example.com",
        "doc": "12345678",
        "birth_date": "2000-05-14T00:00:00.000Z",
        "type_user": "Socio"
      },
      "period": "2026-08",
      "base_amount": 5500,
      "courses_amount": 8500,
      "total": 14000,
      "paid": false,
      "generated_at": "2026-08-01T10:00:00.000Z",
      "payment_id": null,
      "payment_status": null,
      "paid_at": null,
      "payment_preference_id": null,
      "details": [
        { "concept": "Cuota social base", "amount": 5500 },
        { "concept": "Fútbol (curso 101)", "amount": 8500 }
      ]
    }
  ]
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` | token ausente/inválido | |
| `403` | `No tenés permiso para acceder a este recurso` | `clientId` ajeno o ausente (socio) |
| `500` | mensaje de la excepción | Error de DB |

---

#### `GET /api/fees/:id`

- **Permisos:** Admin
- **Path params:** `id` (number)

**Respuesta `200`**

```json
{
  "message": "Found Fee",
  "data": {
    "id": 15,
    "client": {
      "id": 1,
      "name": "Ivo",
      "surname": "Pérez",
      "email": "ivo@example.com",
      "doc": "12345678",
      "birth_date": "2000-05-14T00:00:00.000Z",
      "type_user": "Socio"
    },
    "period": "2026-08",
    "base_amount": 5500,
    "courses_amount": 8500,
    "total": 14000,
    "paid": false,
    "generated_at": "2026-08-01T10:00:00.000Z",
    "payment_id": null,
    "payment_status": null,
    "paid_at": null,
    "payment_preference_id": null,
    "details": [
      { "concept": "Cuota social base", "amount": 5500 },
      { "concept": "Fútbol (curso 101)", "amount": 8500 }
    ]
  }
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` / `403` | ver errores de autenticación | |
| `404` | `Fee not found` | Id inexistente |
| `500` | mensaje de la excepción | Error de DB |

---

#### `POST /api/fees/generate`

Genera la cuota de **todos los socios** (`type_user = "Socio"`) para un período.

Cálculo por socio:

1. `base_amount` = valor de la cuota base vigente.
2. `courses_amount` = suma del precio vigente de cada deporte en el que el socio tenga una inscripción activa en el período (curso con `start_date` antes del inicio del mes siguiente y `finish_date` no anterior al inicio del período).
3. `total = base_amount + courses_amount`.
4. `details` guarda el desglose por concepto.

Se omiten los socios que ya tienen cuota para ese período (`skipped`) y los que tienen algún deporte sin precio definido (`skipped`).

- **Permisos:** Admin
- **Middleware:** `validatePeriodQuery`
- **Query params:** `period` (string `YYYY-MM`) — **obligatorio**

**Ejemplo**

```http
POST /api/fees/generate?period=2026-08
```

**Respuesta `201`**

```json
{
  "message": "Fees generation finished",
  "data": [
    { "clientId": 1, "status": "created" },
    {
      "clientId": 2,
      "status": "skipped",
      "reason": "El deporte \"Básquet\" no tiene un precio definido"
    },
    {
      "clientId": 3,
      "status": "skipped",
      "reason": "El cliente 3 ya tiene una cuota para el período 2026-08"
    }
  ]
}
```

**Errores**

| Código | `message` / `data` | Causa |
|---|---|---|
| `400` | `period es obligatorio y debe tener el formato YYYY-MM (ej: 2026-08).` | Falta `period` o formato inválido |
| `401` / `403` | ver errores de autenticación | |
| `409` | `No hay una cuota base definida` | No existe cuota base vigente |
| `500` | mensaje de la excepción | Error inesperado de DB |

---

#### `POST /api/fees/generate/:clientId`

Genera la cuota de **un socio** para un período.

- **Permisos:** Admin
- **Path params:** `clientId` (number)
- **Query params:** `period` (string `YYYY-MM`) — **obligatorio** (mismo middleware de validación)

```http
POST /api/fees/generate/1?period=2026-08
```

**Respuesta `201`**

```json
{
  "message": "Fee generated",
  "data": {
    "id": 15,
    "client": { "id": 1 },
    "period": "2026-08",
    "base_amount": 5500,
    "courses_amount": 8500,
    "total": 14000,
    "paid": false,
    "generated_at": "2026-08-13T10:40:00.000Z",
    "payment_id": null,
    "payment_status": null,
    "paid_at": null,
    "payment_preference_id": null,
    "details": [
      { "concept": "Cuota social base", "amount": 5500 },
      { "concept": "Fútbol (curso 101)", "amount": 8500 }
    ]
  }
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `400` | `Errores de validación` | `period` faltante o inválido |
| `401` / `403` | ver errores de autenticación | |
| `409` | `El cliente 1 ya tiene una cuota para el período 2026-08` | Cuota duplicada |
| `409` | `No hay una cuota base definida` | Falta cuota base |
| `409` | `El deporte "Básquet" no tiene un precio definido` | Deporte sin precio |
| `500` | mensaje de la excepción | Cliente inexistente o error de DB |

---

#### `PATCH /api/fees/:id`

Marca o desmarca una cuota como pagada. Al marcar `paid: true` se setea `paid_at` y, si no había estado de pago, `payment_status = "manual"`. Al desmarcar, se limpia `paid_at`.

- **Permisos:** Admin
- **Path params:** `id` (number)
- **Middleware:** `sanitizeFeeUpdateInput`

**Body**

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `paid` | boolean | no | `true` o `false` |

```json
{
  "paid": true
}
```

**Respuesta `200`**

```json
{
  "message": "Fee Updated",
  "data": {
    "id": 15,
    "client": {
      "id": 1,
      "name": "Ivo",
      "surname": "Pérez",
      "email": "ivo@example.com",
      "doc": "12345678",
      "birth_date": "2000-05-14T00:00:00.000Z",
      "type_user": "Socio"
    },
    "period": "2026-08",
    "base_amount": 5500,
    "courses_amount": 8500,
    "total": 14000,
    "paid": true,
    "generated_at": "2026-08-01T10:00:00.000Z",
    "payment_id": null,
    "payment_status": "manual",
    "paid_at": "2026-12-13T10:45:00.000Z",
    "payment_preference_id": null,
    "details": [
      { "concept": "Cuota social base", "amount": 5500 },
      { "concept": "Fútbol (curso 101)", "amount": 8500 }
    ]
  }
}
```

**Errores**

| Código | `message` / `data` | Causa |
|---|---|---|
| `400` | `paid debe ser true o false.` | Tipo inválido |
| `401` / `403` | ver errores de autenticación | |
| `500` | mensaje de la excepción | Cuota inexistente o error de DB |

---

### 6.8 Payments — `/api/payments`

Integración con MercadoPago Checkout Pro. Variables de entorno:

| Variable | Uso |
|---|---|
| `MP_ACCESS_TOKEN` | Access token de MercadoPago (obligatorio) |
| `MP_USE_SANDBOX` | `true` para usar `sandbox_init_point` |
| `FRONTEND_URL` | URL pública para `back_urls`; si falta se usa el `Origin` del request |
| `BACKEND_URL` | URL pública para `notification_url`; si falta y el frontend es `https`, se usa la misma |
| `MP_WEBHOOK_SECRET` | Si está definido, se valida la firma del webhook |

#### `POST /api/payments/checkout/:feeId`

Crea una preferencia de pago y devuelve la URL de checkout.

- **Permisos:** Dueño o Admin de la cuota
- **Path params:** `feeId` (number, entero positivo)
- **Body:** ninguno

```http
POST /api/payments/checkout/15
Authorization: Bearer <token>
```

**Respuesta `201`**

```json
{
  "message": "Preferencia de pago creada",
  "data": {
    "preferenceId": "1234567890-abc123-def456",
    "initPoint": "https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=1234567890-abc123-def456"
  }
}
```

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `400` | `feeId inválido` | El path no es un entero positivo |
| `400` | `No se pudo determinar la URL pública del frontend. Configurá FRONTEND_URL o abrí la app desde el túnel de cloudflared.` | Sin `FRONTEND_URL` ni `Origin` |
| `400` | `MercadoPago no acepta localhost en las back_urls. ...` | Origen local |
| `400` | `La cuota no tiene un monto válido para cobrar` | `total <= 0` |
| `401` | token ausente/inválido | |
| `403` | `No tenés permiso para operar sobre esta cuota` | Cuota de otro socio |
| `404` | `Cuota no encontrada` | `feeId` inexistente |
| `409` | `La cuota ya está pagada` | `paid = true` |
| `422` | `El pago no corresponde a esta cuota` / `El monto del pago no coincide con el total de la cuota` / `La moneda del pago no es ARS` | Se propaga de la validación de pagos |
| `500` | `No se pudo procesar el pago` | Error de MercadoPago o de configuración |

---

#### `POST /api/payments/sync/:feeId`

Consulta el pago en MercadoPago y actualiza la cuota. Es el fallback del webhook (por ejemplo, al volver del checkout).

- **Permisos:** Dueño o Admin de la cuota
- **Path params:** `feeId` (number)
- **Body (opcional):** `{ "paymentId": string }`. Si no se envía, se busca el pago por `external_reference = feeId`.

```json
{
  "paymentId": "987654321"
}
```

**Respuesta `200`**

```json
{
  "message": "Estado de pago actualizado",
  "data": {
    "id": 15,
    "client": { "id": 1 },
    "period": "2026-08",
    "base_amount": 5500,
    "courses_amount": 8500,
    "total": 14000,
    "paid": true,
    "generated_at": "2026-08-01T10:00:00.000Z",
    "payment_id": "987654321",
    "payment_status": "approved",
    "paid_at": "2026-12-13T10:50:00.000Z",
    "payment_preference_id": "1234567890-abc123-def456",
    "details": [
      { "concept": "Cuota social base", "amount": 5500 },
      { "concept": "Fútbol (curso 101)", "amount": 8500 }
    ]
  }
}
```

> Si no se encuentra ningún pago, o la cuota ya estaba pagada, devuelve `200` con la cuota sin cambios.

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `400` | `feeId inválido` | Path inválido |
| `401` | token ausente/inválido | |
| `403` | `No tenés permiso para operar sobre esta cuota` | Cuota ajena |
| `404` | `Cuota no encontrada` | Cuota inexistente |
| `422` | `El pago no corresponde a esta cuota` / `El monto del pago no coincide con el total de la cuota` / `La moneda del pago no es ARS` | El pago no coincide con la cuota |
| `500` | `No se pudo procesar el pago` | Error de MercadoPago |

---

#### `POST /api/payments/webhook`

Notificación server-to-server de MercadoPago. **No usa JWT.**

- **Permisos:** Público (valida firma si `MP_WEBHOOK_SECRET` está configurado)
- **Query params (enviados por MercadoPago):** `type`, `data.id`
- **Headers (si hay secreto):** `x-signature`, `x-request-id`
- **Body:** payload de MercadoPago (solo se procesa si `type === "payment"`)

**Respuesta `200`** — body vacío. Si el pago no corresponde a una cuota conocida, también responde `200` sin cambios.

**Errores**

| Código | `message` | Causa |
|---|---|---|
| `401` | `Firma de webhook inválida` | Firma inválida o fuera de la tolerancia (300 s) |
| `500` | body vacío | Error al consultar/procesar el pago |

---

## 7. Flujos de negocio

### 7.1 Generación de cuotas

```
Admin define cuota base   →  POST /api/base-quota            (histórico; vigente = más reciente)
Admin define precios      →  POST /api/prices   por deporte  (histórico; vigente = más reciente)
Socio se inscribe         →  POST /api/inscriptions
Admin genera cuotas       →  POST /api/fees/generate?period=YYYY-MM
                             POST /api/fees/generate/:clientId?period=YYYY-MM
```

Reglas:

- Una cuota por cliente y período (restricción única `client + period`).
- Se incluye un deporte si el socio tiene una inscripción en un curso activo dentro del período.
- Se omite al socio (en la generación masiva) si ya tiene cuota o si algún deporte no tiene precio.
- `details` guarda el desglose: `Cuota social base` + un ítem `"<Deporte> (curso <course_no>)"` por inscripción.

### 7.2 Pago con MercadoPago

```
Socio → POST /api/payments/checkout/:feeId
      ← { preferenceId, initPoint }
Socio redirige al initPoint y paga
MercadoPago → POST /api/payments/webhook        (server-to-server, firma opcional)
Socio vuelve al frontend → POST /api/payments/sync/:feeId   (fallback)
```

Validaciones al aplicar un pago a una cuota:

- `external_reference` debe coincidir con el `id` de la cuota.
- El monto debe coincidir con `total` (tolerancia de 0.01).
- La moneda debe ser `ARS`.
- Con `status = "approved"`: `paid = true`, `paid_at` con la fecha de aprobación y `payment_status = "approved"`.

> Nunca se marca una cuota como pagada por el redirect del frontend: siempre se consulta el pago a MercadoPago.

---

## Anexo A — Comportamientos observados y limitaciones

Documentado sobre el código actual (`src/`). No son cambios realizados, sino el comportamiento real de la API.

| # | Comportamiento | Impacto |
|---|---|---|
| 1 | `GET /api/clients` lee `?name` y `?doc` pero no los pasa al servicio: **los filtros se ignoran**. | El listado siempre devuelve todos los clientes. |
| 2 | Varios `findOne` usan `findOneOrFail` y el controlador responde `500` con el mensaje de la excepción: `GET /api/clients/:id`, `/api/sports/:id`, `/api/prices/:id`, `/api/courses/:id`, `POST /api/fees/generate/:clientId`, `GET /api/inscriptions/:courseId/:clientId`, `DELETE` de inscripciones. | Un recurso inexistente devuelve `500` en lugar de `404`. Solo `base-quota` y `fees/:id`/`payments` devuelven `404`. |
| 3 | Las respuestas de `Client` incluyen el campo `password` (hash bcrypt). | Exposición del hash en `GET /api/clients`, `GET /api/clients/:id`, `POST` y `PUT/PATCH`. El login sí lo excluye. |
| 4 | En `PUT`/`PATCH /api/clients/:id` una `password` nueva se guarda **sin hashear** (`em.assign` directo). | El usuario no podrá loguearse con esa contraseña. Solo el alta hashea. |
| 5 | En `POST`/`PUT /api/courses` la validación de `quota` compara `input.cupo` (typo, siempre `undefined`). | Solo rechaza `quota` no numérico; un `0` o negativo pasa la validación y se persiste. |
| 6 | El listado de cursos usa `inscriptionsCount` y el detalle `inscriptionCount`. | Nombres de campo inconsistentes para el mismo dato. |
| 7 | `POST /api/clients` es público y acepta `type_user: "Admin"`. | Cualquiera puede registrarse como administrador. |
| 8 | En `GET /api/inscriptions` y `GET /api/fees`, si no se envía `clientId` el middleware calcula `Number(undefined) = NaN`. | Un socio sin `clientId` recibe `403`; solo el Admin puede listar sin filtro. |
| 9 | `POST /api/prices` no exige `value` en la validación (solo lo valida si viene). | Sin `value`, el error es `500` de la base, no `400`. |
| 10 | `POST /api/sports` y `POST /api/courses` no verifican campos obligatorios ausentes. | Faltantes → `500` de la base de datos. |

---

## Anexo B — Matriz de permisos (endpoint × rol)

| Endpoint | Público | Socio | Admin |
|---|---|---|---|
| `POST /api/clients` | ✅ | ✅ | ✅ |
| `POST /api/clients/login` | ✅ | ✅ | ✅ |
| `GET /api/clients` | ❌ | ❌ | ✅ |
| `GET /api/clients/:id` | ❌ | solo propio | ✅ |
| `PUT/PATCH /api/clients/:id` | ❌ | solo propio | ✅ |
| `DELETE /api/clients/:id` | ❌ | solo propio | ✅ |
| `GET /api/sports` · `/:id` | ❌ | ✅ | ✅ |
| `POST/PUT/DELETE /api/sports` | ❌ | ❌ | ✅ |
| `GET /api/prices` · `/:id` | ❌ | ✅ | ✅ |
| `POST /api/prices` | ❌ | ❌ | ✅ |
| `GET /api/base-quota/current` | ❌ | ✅ | ✅ |
| `GET /api/base-quota` · `/:id` | ❌ | ❌ | ✅ |
| `POST /api/base-quota` | ❌ | ❌ | ✅ |
| `GET /api/courses` · `/:id` | ❌ | ✅ | ✅ |
| `POST/PUT/DELETE /api/courses` | ❌ | ❌ | ✅ |
| `GET /api/inscriptions` | ❌ | solo propias | ✅ |
| `GET/DELETE /api/inscriptions/:courseId/:clientId` | ❌ | solo propias | ✅ |
| `POST /api/inscriptions` | ❌ | solo para sí | ✅ |
| `GET /api/fees` | ❌ | solo propias | ✅ |
| `GET /api/fees/:id` | ❌ | ❌ | ✅ |
| `POST /api/fees/generate` · `/generate/:clientId` | ❌ | ❌ | ✅ |
| `PATCH /api/fees/:id` | ❌ | ❌ | ✅ |
| `POST /api/payments/checkout/:feeId` | ❌ | solo propias | ✅ |
| `POST /api/payments/sync/:feeId` | ❌ | solo propias | ✅ |
| `POST /api/payments/webhook` | ✅ | ✅ | ✅ |
