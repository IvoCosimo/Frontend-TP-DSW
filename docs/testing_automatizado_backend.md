# Documentación de Testing Automatizado — Backend (`Backend-TP-DSW`)

Este documento detalla la estrategia, configuración, estructura y cobertura de las pruebas automatizadas implementadas en el backend del sistema **Club Gestión de Socios**, en cumplimiento con los requisitos de **Aprobación Directa (AD)** de la cátedra Desarrollo de Software (DSW).

---

## 1. Herramientas y Arquitectura de Testing

Para la implementación de las pruebas se seleccionaron herramientas nativas del ecosistema TypeScript / Node.js:

* **Vitest:** Framework principal de ejecución de tests, seleccionado por su soporte nativo de TypeScript y ESM sin configuraciones complejas de transpilación.
* **Supertest:** Librería para realizar peticiones HTTP simuladas contra la instancia de Express (`app`) en memoria durante los tests de integración.
* **MikroORM + MySQL (Entorno aislado):** Base de datos dedicada (`tests_club_gestion_socios`) para ejecutar las pruebas de integración sin alterar los datos del entorno de desarrollo (`club_gestion_socios`).

### Cumplimiento de Requisitos de Aprobación Directa (Backend)

| Requisito de Cátedra (AD) | Implementación en el Proyecto | Archivo(s) |
| :--- | :--- | :--- |
| **1 test unitario por integrante** (2 integrantes) | **14 tests unitarios** distribuidos en 2 suites independientes de lógica de negocio pura (Inscripciones y Cuotas). | `src/inscription/inscription.services.test.ts`<br>`src/fee/fee.services.test.ts` |
| **1 test de integración** | **3 tests de integración** HTTP + JWT + MikroORM + MySQL sobre el flujo de generación de checkout de pagos. | `src/payment/payment.integration.test.ts` |
| **Definición de ambientes** | Variables de entorno dedicadas para testing (`NODE_ENV=test`, `DATABASE_URL_TEST`, `DB_NAME=tests_club_gestion_socios`). | `src/test/setup.ts`<br>`.env` |

---

## 2. Configuración del Entorno de Pruebas

### 2.1. Aislamiento de Base de Datos y Servidor
Para permitir la ejecución de pruebas automatizadas de forma segura y repetible, se realizaron los siguientes ajustes estructurales:

1. **Base de datos dedicada (`src/shared/db/orm.ts` y `src/test/setup.ts`):**
   * `orm.ts` toma el nombre de la base de datos dinámicamente desde `process.env.DB_NAME ?? 'club_gestion_socios'` y desactiva los logs SQL (`debug: process.env.NODE_ENV !== 'test'`) para mantener limpia la salida de consola.
   * `src/test/setup.ts` se ejecuta antes de importar la aplicación (`setupFiles` en `vitest.config.ts`), forzando `NODE_ENV = 'test'`, redirigiendo `DATABASE_URL` hacia `DATABASE_URL_TEST` y fijando `DB_NAME = 'tests_club_gestion_socios'`.
2. **Desacoplamiento de Express (`src/app.ts`):**
   * Se exporta la instancia `app` sin ejecutar `syncSchema()` ni `app.listen()` cuando `NODE_ENV === 'test'`, permitiendo que Supertest controle el ciclo de vida de las peticiones HTTP sin ocupar el puerto TCP `3000`.
3. **Ejecución secuencial (`vitest.config.ts`):**
   * Se configuró `fileParallelism: false` con `singleFork: true` para garantizar que las operaciones de limpieza de esquema en la base de pruebas no colisionen entre archivos.

### 2.2. Scripts Disponibles (`package.json`)

| Comando | Descripción |
| :--- | :--- |
| `pnpm test` | Ejecuta `pretest` (`tsc -p tsconfig.json` para actualizar las entidades compiladas en `dist/` que utiliza MikroORM en tiempo de ejecución) y corre toda la suite de tests una sola vez (`vitest run`). |
| `pnpm test:watch` | Ejecuta Vitest en modo interactivo observando cambios en los archivos `.ts`. |
| `pnpm typecheck` | Verifica el tipado estricto del código fuente (`tsc --noEmit`). |

---

## 3. Detalle de las Suites de Tests Implementadas

### 3.1. Test Unitario 1: Gestión de Inscripciones (`src/inscription/inscription.services.test.ts`)
Evalúa las reglas de negocio puras de altas y bajas de inscripciones a cursos. Utiliza un mock del `EntityManager` (`getEm`) mediante `vi.hoisted` y `vi.mock`, sin conexión a base de datos.

* **Suite `addInscription` (5 casos):**
  1. **Alta exitosa:** Verifica que cuando el curso posee cupo disponible y el socio no tiene conflictos horarios, se invoque `em.create(Inscription, data)` y `em.flush()` exactamente una vez.
  2. **Prevención de duplicados (`DuplicateInscriptionError`):** Simula una excepción de restricción única (`UniqueConstraintViolationException`) al persistir y valida su traducción a la excepción de dominio correspondiente.
  3. **Control de cupo máximo (`QuotaExceededError`):** Simula un curso con capacidad completa (`inscriptionsCount === quota`) y comprueba que se rechace el alta antes de intentar crear o persistir la entidad.
  4. **Detección de superposición horaria (`ScheduleConflictError`):** Simula un socio ya inscripto en un curso los lunes de `10:30` a `11:30` e intenta inscribirlo en otro curso los lunes de `10:00` a `11:00`, verificando el bloqueo del solapamiento.
  5. **Curso inexistente (`NotFoundError`):** Comprueba la propagación de error cuando `findOneOrFail` no encuentra el curso solicitado.
* **Suite `removeInscription` (2 casos):**
  6. **Baja exitosa:** Verifica que al eliminar una inscripción existente se invoquen `em.remove` y `em.flush`.
  7. **Baja de inscripción inexistente (`NotFoundError`):** Confirma que si la inscripción no existe, el servicio propague el error sin ejecutar operaciones de borrado.

---

### 3.2. Test Unitario 2: Gestión y Cálculo de Cuotas (`src/fee/fee.services.test.ts`)
Evalúa la lógica de generación mensual de cuotas y el registro manual de pagos, aislando tanto el `EntityManager` (`getEm`) como la consulta de cuota social base (`getCurrentBaseQuota`).

* **Suite `updateFee` (3 casos):**
  1. **Marcado manual como pagada (`paid: true`):** Verifica que se asigne la fecha de cobro (`paid_at` como instancia de `Date`), se etiquete el estado como `payment_status = 'manual'` y se persista en el `EntityManager`.
  2. **Reversión de pago manual (`paid: false`):** Comprueba que al desmarcar una cuota manual se limpien `paid_at` y `payment_status` a `null`.
  3. **Cuota inexistente (`NotFoundError`):** Verifica la propagación del error cuando el ID de cuota no existe.
* **Suite `generateFeeForClient` (4 casos):**
  4. **Cálculo de importe total:** Simula un socio activo con cuota base vigente de `$1000` y una inscripción a un curso de Fútbol con arancel de `$500`. Verifica que el total generado sea `$1500` y que el arreglo `details` discrimine ambos conceptos (`Cuota social base` y `Fútbol (curso 7)`).
  5. **Prevención de cuotas duplicadas (`DuplicateFeeError`):** Simula que ya existe una cuota registrada para el mismo socio y período (`2026-01`), asegurando que se aborte antes de llamar a `em.create`.
  6. **Falta de cuota base vigente (`BaseQuotaNotDefinedError`):** Verifica que si no hay cuota social base configurada en el sistema, el proceso se detenga con su excepción de negocio.
  7. **Socio inexistente (`NotFoundError`):** Comprueba que si el socio no existe, se propague el error sin consultar tarifas.

---

### 3.3. Test de Integración: Flujo de Checkout de Pagos (`src/payment/payment.integration.test.ts`)
Valida la integración completa entre **Express Router $\rightarrow$ Middleware JWT (`verifyToken`) $\rightarrow$ Controlador $\rightarrow$ Servicio $\rightarrow$ MikroORM $\rightarrow$ MySQL**, mockeando únicamente la llamada externa al SDK de Mercado Pago (`Preference.prototype.create`) para evitar dependencia de red.

* **Ciclo de vida de datos:**
  * `beforeAll`: Ejecuta `await orm.schema.refresh()` para reconstruir las tablas en `tests_club_gestion_socios`.
  * `beforeEach`: Limpia las tablas (`await orm.schema.clear()`), inserta un socio (`Client`) y una cuota pendiente (`Fee`) reales mediante `orm.em.fork()`, y genera tokens JWT firmados con `JWT_SECRET`.
  * `afterAll`: Limpia los registros de prueba y cierra el pool de conexiones (`await orm.close(true)`).
* **Escenarios evaluados sobre `POST /api/payments/checkout/:feeId` (3 casos):**
  1. **Petición sin autenticación (`401 Unauthorized`):** Verifica que el middleware rechace el acceso sin header `Authorization` devolviendo `{ message: 'Token no provisto' }`.
  2. **Cuota inexistente (`404 Not Found`):** Con un token JWT válido de rol `Socio`, solicita el checkout de una cuota inexistente (`999999`) y verifica la respuesta `{ message: 'Cuota no encontrada' }`.
  3. **Generación de preferencia y persistencia (`201 Created`):** Con un token válido del socio titular de la cuota, verifica que la API responda `201` con `preferenceId` e `initPoint`, invoque al SDK de Mercado Pago una vez y **persista en MySQL** el identificador `payment_preference_id` en el registro de la cuota.

---

## 4. Guía de Ejecución y Evidencia

### Requisitos previos
1. Tener el servicio local de **MySQL** en ejecución.
2. Contar con la base de datos de pruebas creada (`tests_club_gestion_socios`) y la variable `DATABASE_URL_TEST` configurada en `Backend-TP-DSW/.env`.

### Ejecución desde terminal
```bash
cd Backend-TP-DSW
pnpm test
```

### Resultado esperado
La ejecución completa abarca **3 archivos de prueba** y **17 casos automatizados** en estado `PASS`:

```text
 ✓ src/inscription/inscription.services.test.ts (7 tests)
 ✓ src/fee/fee.services.test.ts (7 tests)
 ✓ src/payment/payment.integration.test.ts (3 tests)

 Test Files  3 passed (3)
      Tests  17 passed (17)
```

### Evidencia de ejecucion local
![Bash](./assets/CapturaTestBack.png)