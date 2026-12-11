#!/usr/bin/env bash
# Avisa si hay cambios nuevos en main (de Eddy o Diego) que esta carpeta aún no tiene.
# Corre al abrir la sesión y en cada mensaje. Busca en GitHub como mucho cada 60 s.
evento=$(jq -r '.hook_event_name // "UserPromptSubmit"' 2>/dev/null || echo UserPromptSubmit)
cd "${CLAUDE_PROJECT_DIR:-$(pwd)}" 2>/dev/null || exit 0
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || exit 0

marca="$(git rev-parse --git-common-dir)/.ultima-revision-main"
ahora=$(date +%s); antes=$(cat "$marca" 2>/dev/null || echo 0)
if [ "$evento" = "SessionStart" ] || [ $((ahora - antes)) -ge 60 ]; then
  GIT_TERMINAL_PROMPT=0 git fetch -q origin main 2>/dev/null && echo "$ahora" > "$marca"
fi

nuevos=$(git log --format='%h %an: %s' HEAD..origin/main 2>/dev/null | head -10)
[ -z "$nuevos" ] && exit 0
n=$(git rev-list --count HEAD..origin/main)

contexto="Hay $n cambio(s) nuevos en main que esta carpeta no tiene:
$nuevos
Antes de seguir: si no hay cambios sin guardar, trae main (git pull --rebase origin main; en una pestaña con rama: git rebase origin/main). Después de traer, corre npm install si cambió algún package.json. Si hay choque, avisa al usuario en palabras simples. Díselo al usuario en una línea."
jq -n --arg e "$evento" --arg c "$contexto" --arg m "↓ $n cambio(s) nuevos en main" \
  '{systemMessage: $m, hookSpecificOutput: {hookEventName: $e, additionalContext: $c}}'
