#!/usr/bin/env bash
# Verificación del arnés. Si algo falla, no se trabaja hasta corregirlo.
set -uo pipefail
cd "$(dirname "$0")"
fail=0
ok()   { echo "  ✓ $1"; }
bad()  { echo "  ✗ $1"; fail=1; }
warn() { echo "  · $1"; }

echo "=== [HACKATHON HARNESS CHECK] ==="

echo "-- Archivos de control"
for f in AGENTS.md features.json; do [ -f "$f" ] && ok "$f" || bad "falta $f"; done
mkdir -p progress specs
[ -f progress/current.md ] || echo "# Estado actual" > progress/current.md
node -e "JSON.parse(require('fs').readFileSync('features.json','utf8'))" 2>/dev/null && ok "features.json válido" || bad "features.json no es JSON válido"
lines=$(wc -l < AGENTS.md); [ "$lines" -lt 200 ] && ok "AGENTS.md $lines líneas (<200)" || bad "AGENTS.md tiene $lines líneas (máx 200)"

echo "-- Al día con main"
if git fetch -q origin main 2>/dev/null; then
  atras=$(git rev-list --count HEAD..origin/main 2>/dev/null || echo 0)
  [ "$atras" = "0" ] && ok "al día con main" || warn "faltan $atras cambio(s) de main: git pull --rebase origin main"
else warn "sin conexión a GitHub, no se revisó main"; fi

echo "-- Herramientas"
for t in node npm npx git; do command -v $t >/dev/null && ok "$t" || bad "falta $t"; done
command -v neonctl >/dev/null && ok "neonctl" || warn "neonctl no instalado (npm i -g neonctl)"

echo "-- Secretos fuera de git"
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  if git ls-files | grep -E '(^|/)\.dev\.vars$|(^|/)\.env($|\.)' | grep -v '\.example$' >/dev/null; then
    bad "hay .env/.dev.vars versionados"; else ok "sin secretos versionados"; fi
fi

echo "-- Apps (tipos y tests si existen)"
# Con muchas sesiones abiertas, correr todas las pruebas a la vez satura la Mac (carga 48 el 11 dic).
# 1) Recuerdo: si este mismo código (incluye cambios sin guardar) ya salió verde, no se repite.
# 2) Turno: solo un init.sh corre pruebas a la vez en esta Mac; los demás esperan su turno.
comun=$(git rev-parse --git-common-dir 2>/dev/null || echo .git)
memoria="$comun/.init-verde"; turno="$comun/.init-turno"
idx=$(mktemp); cp "$(git rev-parse --git-path index)" "$idx" 2>/dev/null
huella=$(GIT_INDEX_FILE="$idx" git add -A >/dev/null 2>&1; GIT_INDEX_FILE="$idx" git write-tree 2>/dev/null); rm -f "$idx"
if [ -n "$huella" ] && grep -qx "$huella" "$memoria" 2>/dev/null; then
  ok "este mismo código ya pasó tipos y tests (no se repite)"
  saltar=1
else
  saltar=0; espera=0
  until mkdir "$turno" 2>/dev/null; do
    # Turno abandonado (más de 15 min): se libera.
    if [ -n "$(find "$turno" -maxdepth 0 -mmin +15 2>/dev/null)" ]; then rmdir "$turno" 2>/dev/null; continue; fi
    [ $espera -eq 0 ] && warn "otra sesión está corriendo pruebas; espero mi turno…"
    espera=$((espera+1)); sleep 3
  done
  trap 'rmdir "$turno" 2>/dev/null' EXIT
fi
for app in apps/*/; do
  [ "$saltar" = 1 ] && break
  [ -f "$app/package.json" ] || continue
  name=$(basename "$app")
  ( cd "$app" && npm run --silent typecheck --if-present >/dev/null 2>&1 ) && ok "$name typecheck" || bad "$name typecheck falló (cd $app && npm run typecheck)"
  ( cd "$app" && npm test --if-present --silent >/dev/null 2>&1 ) && ok "$name tests" || bad "$name tests fallaron (cd $app && npm test)"
done

[ "$saltar" = 0 ] && rmdir "$turno" 2>/dev/null
[ $fail -eq 0 ] && [ -n "$huella" ] && [ "$saltar" = 0 ] && { echo "$huella" >> "$memoria"; tail -n 50 "$memoria" > "$memoria.tmp" && mv "$memoria.tmp" "$memoria"; }

if [ $fail -ne 0 ]; then echo "=== [ROJO] Corrige lo marcado con ✗ antes de continuar ==="; exit 1; fi
echo "=== [VERDE] Puedes trabajar. Lee progress/current.md ==="
