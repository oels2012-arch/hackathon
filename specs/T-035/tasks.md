# T-035 · Finanzas del negocio — Tareas

Orden = dependencias. Cada fila dice de quién es el carril (AGENTS.md). Nada arranca sin el sí de Eddy a esta spec.

| # | Tarea | Carril / quién | Requisitos | Evidencia |
|---|---|---|---|---|
| 0 | Esperar a que T-033 (`historial`, `historial_deshacer`) esté en `main` | infra | R6, R7 | `0801` aplicada en rama dev |
| 1 | Migración `0901_finanzas.sql` (número a confirmar): `gasto`, `negocio_fiscal`, RLS forzado, GRANT sin DELETE, índices | infra (`db/`) | R1–R5, R9 | `db/pruebas.mjs` T035: CHECKs, dos negocios no se ven, sin DELETE |
| 2 | Alta: paso `gastos` en CHECK de `alta.paso`, trigger `alta_candado_paso`, columnas `gastos_saltado` y `gastos_respondidos` + GRANT | infra (`db/`) con Diego | R10, R13, R15 | Pruebas `T015` actualizadas en verde |
| 3 | Contrato `apps/shared/src/finanzas.ts` (gasto, fiscal, `PanelFinanzasEsquema`) + `PASOS_ALTA` con `gastos` | `shared/` — **sí de Eddy y Diego** | R1, R3, R22 | `tsc` en verde |
| 4 | Lógica pura `finanzas/calculo.ts`: prorrateo, IVA, ISR RESICO, márgenes, frases | Eddy (API de su producto) | R16–R22 | Pruebas unitarias: mes completo exacto, semana, única fuera/dentro, cambio a mitad de mes, comisión %, IVA negativo → 0, pérdida, ventas = 0, cada tramo de la tabla RESICO |
| 5 | Rutas `/panel/finanzas`, `/panel/gastos`, `/panel/fiscal` con historial en la misma transacción | Eddy (`apps/api-clientes/src/finanzas/`) | R4–R9, R17 | Pruebas con PGlite: crear/cambiar/baja dejan historial; deshacer regresa; RLS |
| 6 | Alta: `TRANSICIONES` en `alta/pasos.ts`, preguntas del paso (una categoría a la vez), `POST /alta/gastos` y `/saltar` | Diego (`alta/`) | R10–R15 | Pruebas de `pasos.ts`; publicar con 0 gastos |
| 7 | Pantalla del paso gastos en el alta (voz/texto, "no pago", "lo lleno después") | Diego (`apps/panel/src/alta/`) | R11–R13 | Screenshots 390 y 1440 |
| 8 | Catálogo de voz: 6 intenciones + entendedor de montos ("8 mil", "ocho mil 500") y periodicidad | Eddy (panel, T-031) | R29–R31 | Prueba de tabla: 20 frases → intención y valores correctos |
| 9 | Grabar frases con huecos (voz IQUORA `5Fn67DOUB7bmJYb8tMaH`) — guion aprobado antes de gastar créditos | Eddy | R32 | Lista de audios |
| 10 | Componente "barra de cascada" y "sello de aviso" en el design system | Eddy (`design-system/`) | R24, R25, R27 | Página del componente |
| 11 | Escena "Ganancia" en Ventas + opciones "Mis gastos" e "Impuestos" en Configuración | Eddy (`apps/panel`) | R23–R28 | Screenshots 390 y 1440: con gastos, sin gastos, con pérdida; Tab y reduced-motion |
| 12 | Semilla demo: gastos de la barbería (renta 8,000, luz 1,200, agua 300, gas 400, sueldos 0, insumos 2,500, comisión 40 %) | infra (`db/`) | — | Panel demo muestra cascada |
| 13 | Registrar en `progress/` y marcar T-035 en `features.json` | sesión principal | — | Commit |

## Verificación final
- [ ] `bash init.sh` verde; build y pruebas de api-clientes en verde.
- [ ] Screenshots móvil (390 px) y escritorio (1440 px) de la escena y del paso del alta.
- [ ] Reportar lo que no se pudo verificar (p. ej. tasas "por confirmar" de design.md §4).
