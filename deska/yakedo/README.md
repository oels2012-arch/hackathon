# ¡YAKéDO! Agenda — panel para Deska

La agenda de un negocio con sillas (demo: Barbería El Güero) como **community panel de Deska**:
citas por silla, lista de espera y el **llenahuecos**, que rellena cada cancelación con alguien de la
lista de espera y cuenta el dinero recuperado. Funciona sin internet: todo vive en `deska.storage`.

## Instalarlo en Deska
1. Descarga esta carpeta (`deska/yakedo/`) del repositorio.
2. En Deska (1.26.0 o posterior; para las acciones de agentes, desktop 2.9.0 o posterior): **Marketplace → Yours → My panels → Create a panel** (o **Build a panel**) → **Load a folder** → elige `deska/yakedo`.
3. Ábrelo: aparece la agenda de hoy de El Güero.

## Acciones para otros agentes (MCP del panel)
Cualquier agente de Deska en el mismo equipo puede usarlas (herramientas `yakedo-agenda__<acción>`):

| Acción | Tipo | Qué hace |
|---|---|---|
| `ver_agenda` | lectura | Citas del día con id, hora, barbero, servicio, cliente y estado |
| `horas_libres` | lectura | Horas en que cabe un servicio y qué barbero lo hace |
| `resumen_dia` | lectura | Citas, ventas, dinero recuperado y quién espera |
| `apartar_cita` | escritura | Aparta una cita (regresa el id en `revision`) |
| `cancelar_cita` | escritura | Cancela; el llenahuecos da el hueco al primero de la lista de espera que quepa |
| `marcar_atendida` | escritura | Cuenta la venta |
| `anotar_espera` | escritura | Anota a alguien en la lista de espera |

Para probarlas: en Build a panel usa **Try an action**, o pide a un agente de una tarea supervisada:
*"Cancela la cita de Carlos Ruiz de hoy en la agenda de YAKéDO y dime cuánto se recuperó"*.

## Probar las reglas sin Deska
```
node deska/yakedo/prueba.mjs
```
