# Documentación del Proyecto — Club Deportivo (TP DSW)

Bienvenido al índice central de documentación del sistema **Gestión de Socios, Deportes, Cursos y Cuotas** desarrollado para la cátedra **Desarrollo de Software (DSW)**.

## Información del Equipo y Repositorios

* **Integrantes:**

  * `52618` — Cosimo, Ivo

  * `53246` — Ulla, Lucas

* **Repositorios del Proyecto:**

  * **Frontend:** [github.com/LucasUlla/Frontend-TP-DSW](https://github.com/LucasUlla/Frontend-TP-DSW)

  * **Backend:** [github.com/LucasUlla/Backend-TP-DSW](https://github.com/LucasUlla/Backend-TP-DSW)

* **Entorno en Producción Actuales (Cloud):** Actualizado el 14/12/2026

  * **Aplicación Web (Vercel):** `https://frontend-tp-dsw.vercel.app`

  * **API REST (Render):** `https://backend-tp-dsw.onrender.com`

  * **Base de Datos (Aiven):** MySQL 8 Cloud (`defaultdb`)

---

## Índice General de Documentación

A continuación se listan todos los documentos requeridos organizados por categoría:

### 1. Diseño, Arquitectura e Instalación

| Documento | Descripción | Nivel |
| :--- | :--- | :---: |
| [**Propuesta del Sistema (`Proposal.md`)**](./Proposal.md) | Descripción del dominio, modelo de datos actualizado (diagrama ER en Mermaid), reglas de negocio y alcance funcional alcanzado. | Regularidad / Aprobación |
| [**Guía de Instalación Local (`INSTALL.md`)**](./Install.md) | Requisitos previos, configuración de MySQL local, variables de entorno (`.env`), ejecución del proyecto y pruebas de pagos locales con **Cloudflare Tunnel**. | Regularidad / Aprobación |
| [**Guía de Despliegue Cloud (`DEPLOY_GUIDE.md`)**](./DeployGuide.md) | Paso a paso para desplegar y mantener la arquitectura completa en **Aiven** (MySQL), **Render** (Backend) y **Vercel** (Frontend), incluyendo migración de datos. | Regularidad / Aprobación |

### 2. Especificación Técnica e Integraciones

| Documento | Descripción | Nivel |
| :--- | :--- | :---: |
| [**Documentación de la API REST (`API.md`)**](./API.md) | Especificación completa de los 8 módulos del backend, esquema de autenticación JWT, matriz de permisos por rol (`Admin` / `Socio`), ejemplos JSON y códigos de respuesta. | Aprobación |
| [**Integración con Mercado Pago (`MERCADOPAGO_IMPLEMENTACION.md`)**](./MercadoPagoImplementacion.md) | Arquitectura del flujo Checkout Pro, creación de preferencias, recepción de webhooks, sincronización de estado y manejo de credenciales. | Aprobación |

### 3. Calidad y Testing Automatizado

| Documento | Descripción | Nivel |
| :--- | :--- | :---: |
| [**Testing Automatizado — Backend (`testing_automatizado_backend.md`)**](./testing_automatizado_backend.md) | Estrategia de aislamiento de base de datos, suites unitarias (Inscripciones y Cuotas), tests de integración con Supertest y evidencia de ejecución (`17 passed`). | Aprobación |
| [**Testing Automatizado — Frontend (`testing_automatizado_frontend.md`)**](./testing_automatizado_frontend.md) | Pruebas unitarias de componentes con Vitest + React Testing Library y flujos End-to-End (E2E) en Chromium con Playwright. | Aprobación |

### 4. Gestión del Proyecto y Seguimiento (FALTA)

| Documento | Descripción | Nivel |
| :--- | :--- | :---: |
| [**Pull Requests y Merge Requests (`PRS.md`)**](./PRS.md) | Listado cronológico y por módulo de los Pull Requests integrados tanto en el repositorio Backend como en el Frontend. | Regularidad / Aprobación |
| [**Minutas de Reunión y Avance (`MINUTAS.md`)**](./MINUTAS.md) | Registro de reuniones del equipo, decisiones de diseño tomadas, reparto de tareas e hitos de avance. | Regularidad / Aprobación |
| [**Tracking de Features, Bugs e Issues (`TRACKING.md`)**](./TRACKING.md) | Seguimiento de funcionalidades implementadas, incidencias resueltas durante el desarrollo/despliegue y mejoras futuras (gestión de eventos y entradas). | Regularidad / Aprobación |

### 5. Demostración Funcional

* **Video Demo de la Aplicación:** `[Enlace al video en YouTube / Google Drive]` *(Recorrido completo por los flujos de Administrador, Socio, inscripciones, generación de cuotas y pago con Mercado Pago).*

---

## Resumen de Arquitectura del Sistema

```text
┌─────────────────────┐        HTTPS / JSON        ┌─────────────────────────────┐
│   Frontend (SPA)    │ ◄────────────────────────► │       Backend (API)         │
│  React + TS + Vite  │       JWT Bearer Auth      │  Node + Express + MikroORM  │
│  (Vercel / Local)   │                            │      (Render / Local)       │
└─────────────────────┘                            └──────────────┬──────────────┘
           │                                                      │
           │ Redirección Checkout Pro                             ├──► MySQL 8 (Aiven / Local)
           ▼                                                      │
┌─────────────────────┐        Webhook / Sync                     │
│    Mercado Pago     │ ──────────────────────────────────────────┘
└─────────────────────┘
```

---

> **Nota para la corrección:** Recordar incluir en el `README.md` de la raíz de cada repositorio un enlace directo hacia esta carpeta mediante `[Documentación del Proyecto](./docs/README.md)`.