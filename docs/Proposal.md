

# Propuesta TP DSW

## Grupo

### Integrantes

- 52618 - Cosimo, Ivo.
- 53246 - Ulla, Lucas.

### Repositorio

- [frontend app](https://github.com/LucasUlla/Frontend-TP-DSW)
- [backend app](https://github.com/LucasUlla/Backend-TP-DSW)

## Tema

### Descripción 

Sistema web para la gestión integral de socios, deportes, cursos y cuotas de un club deportivo.  
Los administradores pueden gestionar deportes, historial de precios, cuota base, dictados de cursos y usuarios. Los socios pueden gestionar sus datos personales, inscribirse a cursos deportivos disponibles, consultar el detalle de sus cuotas mensuales y abonarlas online mediante la integración con **Mercado Pago**.

*(La gestión de eventos deportivos y compra de entradas queda registrada como mejora futura / issue adicional).*

### Modelo
![Modelo de Datos](./assets/ModeloDatos.png)

## Alcance Funcional

### Alcance Mínimo

Regularidad:
|Req|Detalle|
|:-|:-|
|CRUD simple|1. CRUD Deporte (`Sport`)<br>2. CRUD Usuario (`Client`)|
|CRUD dependiente|1. CRUD Curso (`Course`) {depende de} CRUD Deporte (`Sport`)|
|Listado<br>+<br>detalle| 1. Listado de cursos filtrado por deporte y/o precio. Muestra deporte, profesor, días, horarios, cupo y precio => detalle de `Course`<br>|
|CUU/Epic|1. Inscripción a deporte (`Insription`)|

<br>

Adicionales para Aprobación:
|Req|Detalle|
|:-|:-|
|CRUD |1. CRUD Deporte (`Sport`)<br>2. CRUD Curso (`Course`)<br>3. CRUD Precio de Deporte (`Price`)<br>4. CRUD Usuario (`Client`)<br>5. CRUD Cuota Base (`BaseQuota`)<br>6. Gestión de Cuotas (`Fee`) y módulo de Pagos (`Payment` con Mercado Pago)|
|CUU/Epic|1. Inscripción a curso deportivo con control de cupo<br>2. Generación y pago de cuota mensual de socio (cuota base + cursos inscriptos)|


### Alcance Adicional Voluntario

*Nota*: El Alcance Adicional Voluntario es opcional, pero ayuda a que la funcionalidad del sistema esté completa y será considerado en la nota en función de su complejidad y esfuerzo.

|Req|Detalle|
|:-|:-|
|Listados |1. Listado de eventos disponibles => detalle Evento <br>2. Listado de entradas compradas => detalle Entrada|
|CUU/Epic|1. Adquisión de entradas|



