# Club Deportivo — Aplicación Web (`Frontend-TP-DSW`)

Interfaz web para la gestión de un club deportivo con vistas diferenciadas por rol:
* **Administradores (`Admin`):** Gestión de deportes, historial de aranceles, cuota social base, cursos, socios y generación/control de cuotas mensuales[cite: 10].
* **Socios (`Socio`):** Consulta de perfil, exploración e inscripción a cursos disponibles (con control de cupos y superposición horaria), visualización de cuotas y pago online con **Mercado Pago**[cite: 10, 11, 12].

Trabajo Práctico de la cátedra **Desarrollo de Software (DSW)** — UTN FRRo.

## Integrantes

* **52618** — Cosimo, Ivo[cite: 2]
* **53246** — Ulla, Lucas[cite: 2]

## Stack Tecnológico

* **Core:** React 19 + TypeScript + Vite[cite: 11, 12]
* **Enrutamiento:** React Router DOM (rutas protegidas por rol `Admin` / `Socio`)[cite: 11, 12]
* **Estado Global & HTTP:** Zustand + Axios
* **Estilos:** Tailwind CSS[cite: 11]
* **Testing:** Vitest + React Testing Library + Playwright (E2E)[cite: 12]

## Despliegue en Producción
Actualizado el 14/12/2026

* **Aplicación Web (Vercel):** `https://frontend-tp-dsw.vercel.app`
* **API Backend (Render):** `https://backend-tp-dsw.onrender.com`
* **Repositorio Backend:** [LucasUlla/Backend-TP-DSW](https://github.com/LucasUlla/Backend-TP-DSW)[cite: 2]

## Inicio Rápido (Entorno Local)

```bash
# Instalar dependencias
pnpm install

# Configurar variables de entorno
Ver en Guia de Instalacion Local (Install.md)

# Levantar servidor de desarrollo (Vite)
pnpm run dev

# Exponer entorno local con Cloudflare Tunnel (para pruebas con Mercado Pago)
pnpm tunnel

# Ejecutar tests unitarios y E2E
pnpm test
pnpm test:e2e
```[cite: 11, 12]

## Documentación

Toda la documentación técnica, funcional y de seguimiento del proyecto se encuentra centralizada en el directorio `docs/`:

* **[Índice General de Documentación (`docs/README.md`)](./docs/README.md)**[cite: 1]
* [Propuesta y Modelo de Datos (`docs/Proposal.md`)](./docs/Proposal.md)
* [Instrucciones de Instalación Local (`docs/INSTALL.md`)](./docs/Install.md)
* [Guía de Despliegue (`docs/DEPLOY_GUIDE.md`)](./docs/DeployGuide.md)
* [Implementación de Mercado Pago (`docs/MERCADOPAGO_IMPLEMENTACION.md`)](./docs/MercadoPagoImplementacion.md)[cite: 11]
* [Testing Automatizado — Frontend (`docs/testing_automatizado_frontend.md`)](./docs/testing_automatizado_frontend.md)[cite: 12]