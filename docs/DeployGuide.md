# Guía de Despliegue en la Nube (Aiven + Render + Vercel)

Esta guía documenta paso a paso cómo desplegar y levantar la arquitectura completa del sistema **Gestión de Socios** en servicios gratuitos en la nube, útil ante vencimientos de planes, cambios de cuenta o nuevas entregas.

---

## Arquitectura del Despliegue

El sistema se divide en tres servicios independientes conectados entre sí mediante variables de entorno:

| Componente | Tecnología | Servicio Cloud | Función |
| :--- | :--- | :--- | :--- |
| **Base de Datos** | MySQL 8 | **Aiven** (Plan Free) | Almacenamiento relacional persistente con SSL obligatorio. |
| **Backend (API)** | Node.js + Express + MikroORM | **Render** (Plan Free) | API REST, lógica de negocio y webhooks de Mercado Pago. |
| **Frontend (Web)** | React + Vite + Axios | **Vercel** (Plan Hobby) | Interfaz de usuario SPA (Single Page Application). |

> **Orden obligatorio de despliegue:** Siempre se despliega de adentro hacia afuera: **1. Base de Datos (Aiven) $\rightarrow$ 2. Backend (Render) $\rightarrow$ 3. Frontend (Vercel) $\rightarrow$ 4. Conexión final de URLs**.

---

## Paso 0: Requisitos Previos en los Repositorios

Antes de configurar los servicios en la nube, ambos repositorios deben contar con las siguientes configuraciones commiteadas:

### 1. En el Backend (`Backend-TP-DSW`)
* **`package.json`:** Debe incluir los scripts de compilación/arranque para producción y la autorización de compilación nativa para `bcrypt` en `pnpm`:
  ```json
  {
    "scripts": {
      "build": "tsc -p tsconfig.json",
      "start": "node ./dist/app.js"
    },
    "pnpm": {
      "onlyBuiltDependencies": ["bcrypt"]
    }
  }
  ```
* **`src/app.ts`:** La sincronización automática del esquema debe estar condicionada a la variable de entorno `SYNC_SCHEMA` para poder activarla únicamente en el primer despliegue sobre una base vacía:
  ```ts
  if (process.env.NODE_ENV !== 'test') {
    if (process.env.SYNC_SCHEMA === 'true') {
      console.log('Sincronizando schema...')
      await syncSchema()
      console.log('Schema sincronizado')
    }

    const PORT = Number(process.env.PORT) || 3000
    app.listen(PORT, () => {
      console.log(`Server is runing on http://localhost:${PORT}/`)
    })
  }
  ```

### 2. En el Frontend (`Frontend-TP-DSW`)
* **`vercel.json` en la raíz del proyecto** (al mismo nivel que `package.json`): Necesario para que Vercel redirija todas las rutas internas de React Router (y las redirecciones de retorno desde Mercado Pago) hacia `index.html` sin devolver error `404 NOT_FOUND`:
  ```json
  {
    "rewrites": [
      { "source": "/(.*)", "destination": "/index.html" }
    ]
  }
  ```
* **`axios.ts`:** Configurado con `baseURL: import.meta.env.VITE_API_URL`.

---

## Paso 1: Crear la Base de Datos MySQL en Aiven

1. Ingresar a [console.aiven.io](https://console.aiven.io/) e iniciar sesión.
2. Hacer clic en **Create service** y seleccionar:
   * **Service type:** `MySQL`
   * **Cloud provider & Region:** `AWS` o `DigitalOcean` (elegir una región habilitada para el plan gratuito, ej. `us-east-1`).
   * **Service plan:** Pestaña **Free** (`$0.00 / month`).
   * **Service name:** `club-gestion-socios-db`.
3. Hacer clic en **Create free service** y esperar 2–3 minutos hasta que el estado cambie a **Running** (verde).
4. En la pestaña **Overview**, copiar y guardar:
   * **Service URI** (formato: `mysql://avnadmin:PASSWORD@HOST:PORT/defaultdb?ssl-mode=REQUIRED`).
   * **Host**, **Port**, **User** (`avnadmin`), **Password** y **Database name** (`defaultdb`).

---

## Paso 2: Desplegar el Backend en Render

1. Ingresar a [dashboard.render.com](https://dashboard.render.com/) e iniciar sesión con GitHub.
2. Hacer clic en **New + $\rightarrow$ Web Service**.
3. Conectar el repositorio **`Backend-TP-DSW`** (si pertenece a otro integrante, pedirle que autorice la app de Render en el repo o usar la opción **Public Git repository** con despliegue manual).
4. Configurar los comandos de despliegue:
   * **Runtime:** `Node`
   * **Branch:** `main`
   * **Build Command:** `pnpm install && pnpm build`
   * **Start Command:** `pnpm start`
   * **Instance Type:** `Free`
5. En la sección **Environment Variables**, cargar las siguientes variables:

| Clave | Valor | Descripción |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | Entorno de ejecución. |
| `DATABASE_URL` | `mysql://avnadmin:...@...:.../defaultdb?ssl-mode=REQUIRED` | Service URI completa copiada de Aiven. |
| `DB_NAME` | `defaultdb` | Nombre de la base creada por defecto en Aiven. |
| `SYNC_SCHEMA` | `true` | Crea las tablas automáticamente en el primer arranque. |
| `JWT_SECRET` | *(clave segura)* | Secreto para firma de tokens JWT. |
| `MP_ACCESS_TOKEN` | `TEST-...` | Token de prueba de Mercado Pago (usar `TEST-`, no producción). |
| `MP_WEBHOOK_SECRET` | *(clave secreta MP)* | Clave de validación de webhooks de Mercado Pago (si aplica). |
| `BACKEND_URL` | `https://tu-backend.onrender.com` | URL pública asignada por Render (sin `/` al final). |
| `FRONTEND_URL` | `https://placeholder.vercel.app` | Se reemplaza en el Paso 4 por la URL real de Vercel. |

6. Hacer clic en **Deploy Web Service**.
7. **Verificación:** Abrir `https://tu-backend.onrender.com/api/sports` en el navegador. Debe responder un JSON (`{"message": "...", "data": []}`). Luego, cambiar `SYNC_SCHEMA` a `false` en Render para proteger los datos cargados.

---

## Paso 3: Desplegar el Frontend en Vercel

1. Ingresar a [vercel.com](https://vercel.com/) e iniciar sesión con GitHub.
2. Hacer clic en **Add New... $\rightarrow$ Project** e importar **`Frontend-TP-DSW`** (si es un repositorio ajeno y Vercel pide clonarlo en tu cuenta, elegir tu usuario en **Git Scope** y crearlo).
3. Verificar la configuración:
   * **Framework Preset:** `Vite`
   * **Root Directory:** `./` (raíz donde está `package.json` y `vercel.json`).
4. Desplegar **Environment Variables** y agregar:
   * **Key:** `VITE_API_URL`
   * **Value:** `https://tu-backend.onrender.com/api` *(debe terminar en `/api`, sin barra final)*.
5. Hacer clic en **Deploy** y esperar ~1 minuto hasta obtener la URL pública de producción (ej. `https://frontend-tp-dsw.vercel.app`).

---

## Paso 4: Conectar CORS y Mercado Pago

1. Volver al servicio de Backend en **Render $\rightarrow$ Environment**.
2. Editar la variable **`FRONTEND_URL`** colocando la URL definitiva de producción entregada por Vercel (ej. `https://frontend-tp-dsw.vercel.app`, sin `/` al final).
3. Verificar que **`BACKEND_URL`** tenga la URL exacta de Render (ej. `https://backend-tp-dsw.onrender.com`, sin `/` al final).
4. Hacer clic en **Save Changes** para que Render reinicie el servidor con las URLs finales.

---

## Paso 5: Conexión e Importación de Datos en Aiven (Opcional)

Al crearse con `SYNC_SCHEMA=true`, la base en Aiven inicia con todas sus tablas vacías.

### Conectarse desde MySQL Workbench
1. Crear una nueva conexión (**Setup New Connection**):
   * **Hostname:** Host de Aiven (`...aivencloud.com`)
   * **Port:** Puerto asignado por Aiven (ej. `18043`)
   * **Username:** `avnadmin`
   * **Password:** Contraseña de Aiven (*Store in Vault*)
   * **Default Schema:** `defaultdb`
2. En la pestaña **SSL**, seleccionar **Use SSL: `Require`**.

### Migrar datos locales sin errores de columnas ni JSON
1. **Exportar desde MySQL local:** En MySQL Workbench ir a **Server $\rightarrow$ Data Export**, seleccionar el esquema local, elegir **Dump Data Only**, abrir **Advanced Options...** y tildar **`complete-insert`** (esto incluye el nombre de cada columna en los `INSERT`, evitando errores de orden con columnas `JSON` como `course.days` y `fee.details`).
2. **Importar en Aiven:** Conectado a `Aiven_Socios`, ir a **Server $\rightarrow$ Data Import**, seleccionar el archivo `.sql` exportado, elegir `defaultdb` como **Default Target Schema** y ejecutar **Start Import**.
3. *(Alternativa manual para promover un usuario a Admin)*:
   ```sql
   UPDATE client SET type_user = 'Admin' WHERE email = 'admin@club.com';
   ```

---

## Mantenimiento y Solución de Problemas Frecuentes

* **Demora de 30–50 segundos en la primera carga:** Es normal en el plan gratuito de Render; el servidor entra en reposo tras 15 minutos sin tráfico y despierta automáticamente ante la primera petición HTTP.
* **Error `404 NOT_FOUND` en Vercel al recargar (`F5`) o volver de Mercado Pago:** Verificar que `vercel.json` esté en la raíz de la rama desplegada en Vercel y que se esté accediendo al dominio fijo de producción (no a una URL temporal de *Preview*).
* **Sincronizar cambios si Vercel está vinculado a un clon del repo original:**
  ```bash
  git remote add vercel https://github.com/TU-USUARIO/Frontend-TP-DSW.git
  git pull origin main
  git push vercel main
  ```
* **Pausa por inactividad prolongada en Aiven:** Si pasan varios días sin uso y Aiven pausa el servicio, ingresar a `console.aiven.io`, abrir el servicio MySQL y presionar **Power on** antes de utilizar la aplicación.