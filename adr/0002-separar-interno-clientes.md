# 0002 · Separar lo interno de lo de clientes
**Estado:** aceptada (Eddy, 11 dic 2026)

**Contexto:** una fuga del lado clientes no debe poder tocar nuestra operación.

**Decisión:**
- Neon (org Typegreen): proyectos `deskathon-clientes` y `deskathon-interno`.
- Cloudflare: cuenta Deskathon Clientes (web, panel, api-clientes) y cuenta Deskathon Interno (api-interna, panel interno). Los permisos de Cloudflare son por cuenta.
- `api-clientes` nunca tiene la conexión interna. Si hace falta un dato, endpoint mínimo con token firmado.

**Consecuencias:** dos despliegues y dos juegos de secretos. Falta crear usuarios por SQL y probar el aislamiento. Detalle: `docs/stack.md`.
