# Cómo funciona ¡YAKéDO!

## Datos principales
Negocio · Servicio (precio, duración) · Persona del equipo (horario) · Cliente · Cita · Lista de espera · Archivo subido.

## Flujos
1. **Alta:** voz o texto → sube archivos → el lector llena lo que puede → el configurador pregunta lo que falta → página de reservas lista.
2. **Reserva:** el cliente elige servicio, persona y hora → se crea la cita.
3. **Cancelación → llenahuecos:** se libera el lugar → el agente elige candidatos de la lista de espera → el dueño aprueba → se avisa.
4. **Panel:** pregunta (voz o texto) → el agente elige una vista y los datos → la pantalla se transforma.

## Agentes
| Agente | Recibe | Entrega |
|---|---|---|
| Lector | Fotos, PDF, Excel | Servicios, precios, horarios, clientes |
| Configurador | Lo que falta | Preguntas una por una |
| Panel | Una pregunta | Vista + datos |
| Llenahuecos | Una cancelación | Candidatos en orden |

Funciones, conexiones y datos de salud: `funciones-y-conexiones.md`. Reparto y sesiones: `specs/00-plan.md`.

El detalle técnico de cada flujo se escribe aquí conforme se construye.
