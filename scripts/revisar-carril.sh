#!/usr/bin/env bash
# Uso: bash scripts/revisar-carril.sh <rama> <T-0xx>
# Falla si la rama tocó documentos de decisión o salió del carril de su tarea en features.json.
set -uo pipefail
cd "$(dirname "$0")/.."
rama=$1; tarea=$2
base=$(git merge-base origin/main "$rama")
archivos=$(git diff --name-only "$base" "$rama")
carril=$(node -e "const t=JSON.parse(require('fs').readFileSync('features.json','utf8')).tasks.find(t=>t.id==='$tarea');if(!t)process.exit(2);console.log(t.lane.join('\n'))") || { echo "✗ no existe $tarea en features.json"; exit 1; }
fallo=0
while IFS= read -r f; do
  [ -z "$f" ] && continue
  case "$f" in
    specs/*|adr/*|PRODUCT.md|DESIGN.md|AGENTS.md|CLAUDE.md|features.json) echo "✗ tocó un documento de decisión: $f"; fallo=1; continue;;
    progress/*|package-lock.json) continue;;
  esac
  dentro=0
  while IFS= read -r c; do case "$f" in "$c"*) dentro=1;; esac; done <<< "$carril"
  [ $dentro -eq 1 ] || { echo "✗ fuera de su carril: $f"; fallo=1; }
done <<< "$archivos"
[ $fallo -eq 0 ] && echo "✓ $rama respeta su carril ($tarea)" || exit 1
