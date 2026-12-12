# T-016 · Mismo origen: panel → /api/* → api-clientes (service binding)

Corrida: 2026-12-12T02:21:05.562Z · Panel: https://localhost:8797

| Navegador · tamaño | HTML / | POST /api/sesion/demo | GET /api/yo | Cookie 1ª parte | HttpOnly | Resultado |
|---|---|---|---|---|---|---|
| chromium-1440 | sí | 200 | 200 | sí (localhost) | sí | PASA |
| chromium-390 | sí | 200 | 200 | sí (localhost) | sí | PASA |
| webkit-1440 | sí | 200 | 200 | sí (localhost) | sí | PASA |
| webkit-390 | sí | 200 | 200 | sí (localhost) | sí | PASA |

## Detalle de fallas

