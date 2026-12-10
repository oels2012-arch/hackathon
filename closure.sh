#!/usr/bin/env bash
# Ritual de cierre: verifica, guarda en git e imprime el prompt de handoff para /clear.
set -euo pipefail
cd "$(dirname "$0")"
echo "=== [RITUAL DE CIERRE Y HANDOFF] ==="

if [ -d .git ] && git remote get-url origin >/dev/null 2>&1; then
  echo "--> Sincronizando con el remoto..."
  git pull --rebase origin "$(git branch --show-current)" || { echo "ERROR: resuelve conflictos antes de cerrar."; exit 1; }
fi

bash init.sh

[ -s progress/current.md ] || { echo "ERROR: progress/current.md vacío. Escribe el estado antes de cerrar."; exit 1; }

if [ -d .git ]; then
  git add -A
  git commit -m "chore(harness): cierre de sesión $(date '+%Y-%m-%d %H:%M')" || echo "Sin cambios por guardar."
  git remote get-url origin >/dev/null 2>&1 && git push origin HEAD || echo "(sin remoto: solo commit local)"
fi

cat <<'EOF'

=== PROMPT DE HANDOFF (pégalo después de /clear) ===
Lee AGENTS.md y corre `bash init.sh`.
Abre progress/current.md y retoma exactamente desde ahí.
No cargues conversaciones previas: todo está en el repositorio.
EOF
