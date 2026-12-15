# Guía de Instalación y Ejecución Local

Esta guía detalla los pasos necesarios para clonar, configurar y ejecutar el proyecto completo (**Base de Datos MySQL + Backend + Frontend**) en un entorno de desarrollo local.

## 1. Requisitos Previos

Antes de comenzar, asegurarse de tener instaladas las siguientes herramientas en el sistema:

* **Node.js:** v20.x o superior ([nodejs.org](https://nodejs.org/)).

* **pnpm:** v9.x o superior (gestor de paquetes utilizado en ambos proyectos).

  ```
  npm install -g pnpm
  
  ```

* **MySQL Server:** v8.0 o superior (local o mediante Docker).

* **Git:** Para clonar los repositorios.

* *(Opcional)* **ngrok** o similar: Útil si se desea probar la recepción de webhooks de Mercado Pago en entorno local.

## 2. Configuración de la Base de Datos Local

1. Iniciar el servicio local de **MySQL 8**.

2. Conectarse mediante terminal o cliente visual (MySQL Workbench / DBeaver) y crear la base de datos vacía:

   ```
   CREATE DATABASE IF NOT EXISTS club_gestion_socios
     CHARACTER SET utf8mb4
     COLLATE utf8mb4_unicode_ci;
   
   ```

   *(Las tablas serán generadas automáticamente por MikroORM al iniciar el backend por primera vez con `SYNC_SCHEMA=true`).*

## 3. Instalación y Configuración del Backend

1. **Clonar el repositorio e ingresar al directorio:**

   ```
   git clone https://github.com/LucasUlla/Backend-TP-DSW.git
   cd Backend-TP-DSW
   
   ```

2. **Instalar dependencias:**

   ```
   pnpm install
   
   ```

3. **Configurar variables de entorno:**
   Crear un archivo `.env` en la raíz de `Backend-TP-DSW` (al mismo nivel que `package.json`) con las siguientes variables:

   ```
   NODE_ENV=development
   PORT=3000
   
   # Base de Datos MySQL Local
   DATABASE_URL=mysql://root:TU_PASSWORD@localhost:3306/club_gestion_socios
   DB_NAME=club_gestion_socios
   SYNC_SCHEMA=true

   #Base de datos local para tests (crearla)
   DATABASE_URL_TEST = mysql://root:TU_PASSWORD@localhost:3306/tests_club_gestion_socios
   
   # Seguridad / Autenticación
   JWT_SECRET=clave_secreta_desarrollo_local
   
   # URLs de la aplicación
   BACKEND_URL=http://localhost:3000
   FRONTEND_URL=http://localhost:5173
   
   # Credenciales de prueba Mercado Pago (Test)
   MP_ACCESS_TOKEN=TEST-0000000000000000-000000-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx-000000000
   
   ```

4. **Iniciar el servidor en modo desarrollo:**

   ```
   pnpm start:dev
   
   ```

5. **Verificar funcionamiento:**

   * En la consola debe visualizarse:

     ```
     Sincronizando schema...
     Schema sincronizado
     Server is running on http://localhost:3000/
     
     ```

## 4. Instalación y Configuración del Frontend

1. **Clonar el repositorio en otra terminal e ingresar al directorio:**

   ```
   git clone https://github.com/LucasUlla/Frontend-TP-DSW.git
   cd Frontend-TP-DSW
   ```

2. **Instalar dependencias:**

   ```
   pnpm install
   ```

3. **Configurar variables de entorno:**
   Crear un archivo `.env` en la raíz de `Frontend-TP-DSW` apuntando a la API local:

   ```
   VITE_API_URL=http://localhost:3000/api
   ```

4. **Iniciar la aplicación en modo desarrollo:**

   ```
   pnpm run dev
   ```

5. **Acceder a la aplicación:**
   Abrir el navegador en la URL indicada por Vite (por defecto `http://localhost:5173`).

## 5. Creación del Primer Usuario Administrador (Seed Inicial)

Al iniciar con la base de datos vacía, es necesario crear un usuario con rol `Admin` para poder cargar deportes, precios, cuota base y cursos:

1. Registrar un usuario nuevo desde la interfaz web (`http://localhost:5173`).

2. Ejecutar la siguiente consulta en la base de datos local `club_gestion_socios`:

   ```
   UPDATE client
   SET type_user = 'Admin'
   WHERE email = 'admin@club.com';
   ```

3. Volver a iniciar sesión en el frontend para acceder al panel de administración.

## 6. Ejecución de Tests Automáticos

1. **Backend:**

   ```
   pnpm test
   ```

   [Informe detallado de Tests en Backend](./testing_automatizado_backend.md) 

2. **Frontend:**

   ```
   pnpm test
   pnpm test:e2e
   ```

   [Informe detallado de Tests en Frontend](./testing_automatizado_frontend.md)

## 7. Pruebas de pagos con Mercado Pago (Entorno Local con Cloudflare Tunnel)

Para probar el flujo completo de pago de cuotas y la recepción real de webhooks en entorno local, se utiliza **Cloudflare Tunnel** (`cloudflared`) mediante el script `pnpm tunnel` configurado en el repositorio frontend, junto con credenciales de prueba gratuitas de Mercado Pago.

### 7.1. Obtener credenciales y usuarios de prueba

1. Ingresar a [Mercado Pago Developers](https://www.mercadopago.com.ar/developers) e iniciar sesión con una cuenta de Mercado Pago.

2. Ir a **Tus integraciones** $\rightarrow$ **Crear aplicación** (elegir tipo *Pagos online* $\rightarrow$ *Checkout Pro*).

3. Configurar los siguientes datos:

   * **Credenciales de prueba:** Copiar el **Access Token** (`TEST-...`) en la variable `MP_ACCESS_TOKEN` del archivo `.env` del backend.

   * **Webhooks:** Copiar la **Clave secreta** en `MP_WEBHOOK_SECRET`. (Opcional)

   * **Cuentas de prueba:** Crear dos cuentas ficticias (**Vendedor** y **Comprador**) para realizar el pago sin dinero real.

> **Importante:** Al realizar el pago en el Checkout Pro de prueba, se debe iniciar sesión en Mercado Pago con el email y contraseña de la cuenta de prueba **Comprador** (nunca con la misma cuenta dueña del `MP_ACCESS_TOKEN`).

### 7.2. Levantar el entorno completo en 3 terminales

Para que Mercado Pago pueda redirigir de vuelta al frontend tras el pago y enviar notificaciones webhook al backend local, abrir **tres terminales** en paralelo:

```
# Terminal 1: Servidor Backend
cd Backend-TP-DSW
pnpm start:dev

# Terminal 2: Servidor Frontend
cd Frontend-TP-DSW
pnpm dev

# Terminal 3: Túnel HTTPS con Cloudflare
cd Frontend-TP-DSW
pnpm tunnel

```

**Qué hace cada terminal:**

* **Terminal 1 (`pnpm start:dev`):** Levanta el backend en Node/Express en modo desarrollo escuchando peticiones de la API y notificaciones de pago.

* **Terminal 2 (`pnpm dev`):** Levanta la aplicación React con Vite en entorno local.

* **Terminal 3 (`pnpm tunnel`):** Ejecuta Cloudflare Tunnel (`cloudflared`) para exponer el entorno local a internet mediante una URL pública segura (`https://...trycloudflare.com`), evitando que Mercado Pago rechace las redirecciones o webhooks por usar `localhost`.

### 7.3. Usar la URL generada por Cloudflare Tunnel

1. Copiar la URL HTTPS pública que imprime la **Terminal 3** al iniciar `pnpm tunnel` (por ejemplo, `https://ejemplo-aleatorio.trycloudflare.com`).

2. Probar ingresar con una cuenta de socio con cuotas a pagar y pagarlas con la tarjeta de prueba de mercado Pago

> **Nota:** Cada vez que se reinicia `pnpm tunnel`, Cloudflare asigna un subdominio aleatorio nuevo, por lo que se debe actualizar la URL si se corre de nuevo el tunel.