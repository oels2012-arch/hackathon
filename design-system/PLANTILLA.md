# Design system — <marca> (plantilla; se llena mañana en el paso 5)

> Fuente de verdad. Todo valor visual del código sale de aquí (`tokens.css`). Se publica también como Artifact "Design System" en claude.ai para revisarlo visualmente.

## 0. Decisiones previas
- Propósito de la web: conversión / mostrar información
- Papel en el embudo:
- Segmento:
- Emoción principal de la marca (3 palabras):
- Referencias elegidas y qué se calca de cada una:

## 1. Colores
| Rol | Token | Valor (OKLCH + hex) | Uso |
|---|---|---|---|
| Marca principal | `--brand-500` | | CTA, acentos clave |
| Escala marca | `--brand-50…950` | | |
| Secundario(s) | `--accent-*` | | |
| Neutros con tinte | `--neutral-50…950` | | fondos, textos |
| Estados | `--success` `--warning` `--danger` `--info` | | |
| Capítulos de la historia (web) | `--chapter-1…n` | | fondo por sección |
| Secciones del panel | `--section-<nombre>-h` | | sección + subsecciones heredan el tono |
Contraste comprobado: [ ] AA texto  [ ] AA controles  · Modo oscuro: sí/no

## 2. Tipografías
| Papel | Familia | Pesos | Fuente/licencia | Qué comunica |
|---|---|---|---|---|
| Protagonista (display) | | | | |
| Texto | | | | |
| Acento (mono/numérica) | | | | |
Escala: ratio ___ (1.2 panel / 1.333–1.5 web). Tamaños móvil → escritorio con `clamp()`.

## 3. Espaciado
Base 4 px. Escala: 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96 · 128. Secciones de web: mínimo 96 px móvil / 160 px escritorio.

## 4. Radios de esquina
`--radius-sm` __ · `--radius-md` __ · `--radius-lg` __ · `--radius-pill` 999px. Personalidad: recto (serio) / suave (amable) / mixto.

## 5. Sombras / profundidad
`--shadow-1…3` con tinte de marca (no negro puro). O sin sombras + bordes, según estilo.

## 6. Lenguaje de movimiento
- 3–4 reglas que comparten todas las animaciones (propósito, curva, distancia, duración base).
- Entrada: ___ ms, curva ___ · Salida: ___ ms (más rápida) · Escalonado: ___ ms
- Variantes por intención: revelar / enfatizar / confirmar / transicionar.
- Reduced motion: qué se apaga.

## 7. Loader
- Concepto ligado a la temática:
- Construcción (SVG/CSS · Lottie · Rive · canvas):
- Ritmo: lento / medio / rápido · Duración máx:
- Salida hacia el hero:

## 8. Componentes
Botón (primario, secundario, fantasma · estados) · Navegación web · Menú del panel (sección/subsección) · Campo de formulario · Tabla/listado · Gráfica · Modal · Toast · Tarjeta *excepcional* (si aplica).
Cada uno: anatomía, estados (normal, hover, foco, presionado, deshabilitado, cargando), entrada/salida.

## 9. Recursos
Logo (svg, versiones claro/oscuro) · Favicon (svg + png 32/180/512) · Íconos (set y grosor de trazo) · Imágenes/ilustraciones (estilo, fuente) · OG image.
