# apps/shared — el acuerdo (contrato)

- **Dueños:** Eddy y Diego (los dos). Cualquier cambio necesita el sí de ambos.
- **Cuenta:** ninguna (no se publica; lo importan las APIs y las pantallas).
- **Qué va:** tipos y validaciones (zod) de los datos generales, la forma única de los errores,
  el mapa de rutas de la API por producto y las vistas del panel. Sirve a cualquier negocio con citas.
- **Qué NO va:** secretos, conexión a la base de datos, lógica de un producto.
- **Carril:** infraestructura (T-010). Cada producto agrega aquí sus esquemas (cita, alta, oferta…) cuando los defina.

| Archivo | Qué contiene |
|---|---|
| `src/entidades.ts` | Negocio, Vocabulario, Persona, Lugar, Servicio, PersonaServicio, Horario, Cliente |
| `src/errores.ts` | `{ error: { codigo, mensaje, rastreo } }` + catálogo de códigos con mensaje en español |
| `src/rutas.ts` | Rutas por producto: método, ruta, dueño, descripción, entrada/salida |
| `src/vistas.ts` | Vistas del panel: agenda, clientes, lista_espera, ventas, respuesta |

Uso: `import { NegocioEsquema, type Negocio } from '@deskathon/shared'`.
Pruebas: `npm test -w apps/shared`.
