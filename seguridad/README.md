# Modo hackathon (script de Diego)

Protege la Mac mientras estamos en el wifi del evento y la regresa a como estaba al terminar.

| Comando | Qué hace |
|---|---|
| `zsh seguridad/modo-hackathon.sh estado` | Muestra cómo está la Mac. No cambia nada |
| `zsh seguridad/modo-hackathon.sh red` | Mide internet y revisa que nadie intercepte la conexión |
| `zsh seguridad/modo-hackathon.sh on` | Activa todo. Pide la contraseña de la Mac |
| `zsh seguridad/modo-hackathon.sh off` | Regresa todo a como estaba |

## Cuándo
Cerrar las otras sesiones de Claude Code → `on` al llegar → abrir Claude de nuevo → trabajar → `off` al terminar.

## Lo que cambia al trabajar
- Claude pierde el modo bypass en TODAS las carpetas: pide permiso para lo riesgoso.
- Claude no puede leer llaves ni contraseñas guardadas. `git push` en este repo sigue funcionando.
- `localhost` funciona en la propia Mac, pero **el celular no podrá abrirlo por wifi**: para probar en celular, usar la versión publicada en Cloudflare.
- AirDrop solo con contactos; AirPlay hacia la Mac, apagado.

## Pendiente
- El script menciona `SEGURIDAD-HACKATHON.md` (VPN, límites a llaves, verificación en dos pasos). Falta que Diego lo comparta.
- Probado el 2026-12-10 en una copia aislada: `on` y `off` revierten la configuración de Claude. El firewall real se prueba al activarlo.
