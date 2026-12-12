# T-013 · Sesión con cookie: panel publicado → api-clientes

Corrida: 2026-12-12T01:07:01.120Z

| Navegador · tamaño | POST /sesion/demo | GET /yo | Cookie guardada | Resultado |
|---|---|---|---|---|
| chromium-1440 | 200 | 200 | sí | PASA |
| chromium-390 | 200 | 200 | sí | PASA |
| webkit-1440 | 200 | 200 | sí | PASA |
| webkit-390 | 200 | 200 | sí | PASA |

> Ojo: el WebKit de Playwright NO trae la regla de Safari "Evitar rastreo entre sitios" (bloquea cookies de
> terceros, encendida por defecto en iPhone y Mac). Que WebKit pase aquí no garantiza que pase en Safari real.

## Detalle de fallas

