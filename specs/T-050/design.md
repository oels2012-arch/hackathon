# Diseño técnico — T-050 Web
- Backend: ninguno (página estática). El botón apunta a la URL del panel (variable `PUBLIC_APP_URL`).
- Stack: **Astro** (contenido, rápido) + **GSAP ScrollTrigger** (animación al bajar) + **Lenis** (scroll suave), la misma receta de Genie. Despliegue: Cloudflare Worker con Static Assets, `name: deskathon-web`, `account_id` Deskathon Clientes (b6eb66af…). Antes de desplegar: listar Workers y confirmar que el nombre no existe.
- Archivos: `apps/web/` (src/pages/index.astro, src/components/<parte>.astro, src/styles/marca.css, src/lib/movimiento.ts, public/logo).
- Marca (sin design system cerrado): `marca.css` con las variables del logo (colores medidos, Archivo Black + letra de texto). El panel puede copiarlas.
- Íconos: SVG de línea con el mismo grosor que los del logo (estilo Lucide, licencia MIT), coloreados con los 5 colores de íconos.
- Lenguaje de movimiento (4 reglas): 1) la mano "señala" y lo señalado aparece; 2) los íconos son la estela: vuelan, se acomodan, se van; 3) los títulos entran armándose por palabra (Savor) y salen hacia arriba; 4) el fondo cambia de color suave por momento (Genie).
- Datos: ninguno. Contenido en un archivo `src/contenido.ts` (giros, textos, preguntas, plan).
- Riesgos: peso en celular (sin video pesado; todo SVG/CSS), tiempo (hackathon: primero la historia completa sencilla, luego pulir animaciones), precio del plan aún no definido (usar `investigacion/08-benchmark-precios-citas.md`, confirmar con Eddy).
