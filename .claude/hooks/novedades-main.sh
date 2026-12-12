#!/usr/bin/env bash
# Avisa si hay cambios nuevos en main (de Eddy o Diego) que esta carpeta aún no tiene.
# Corre al abrir la sesión y en cada mensaje. Busca en GitHub como mucho cada 60 s.
evento=$(jq -r '.hook_event_name // "UserPromptSubmit"' 2>/dev/null || echo UserPromptSubmit)
cd "${CLAUDE_PROJECT_DIR:-$(pwd)}" 2>/dev/null || exit 0
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || exit 0

marca="$(git rev-parse --git-common-dir)/.ultima-revision-main"
ahora=$(date +%s); antes=$(cat "$marca" 2>/dev/null || echo 0)
# La búsqueda en GitHub corre en segundo plano: el mensaje nunca espera a la red
# (antes, con varias sesiones y red lenta, el hook se pasaba de 15 s y trababa el prompt).
if [ "$evento" = "SessionStart" ] || [ $((ahora - antes)) -ge 60 ]; then
  echo "$ahora" > "$marca"
  ( GIT_TERMINAL_PROMPT=0 GIT_HTTP_LOW_SPEED_LIMIT=1000 GIT_HTTP_LOW_SPEED_TIME=10 \
      git fetch -q origin main >/dev/null 2>&1 & ) >/dev/null 2>&1
fi

# Al abrir: avisar si ya hay otra sesión de Claude en esta misma carpeta (AGENTS.md: una sesión por carpeta).
if [ "$evento" = "SessionStart" ]; then
  aqui=$(pwd -P); otras=0
  for p in $( (pgrep -x claude; pgrep -f '^claude( |$)') 2>/dev/null | sort -u); do
    [ "$(lsof -a -p "$p" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')" = "$aqui" ] && otras=$((otras+1))
  done
  otras=$(( otras > 0 ? otras - 1 : 0 ))
  if [ "$otras" -gt 0 ]; then
    jq -n --arg m "⚠ Hay $otras sesión(es) más de Claude en esta carpeta" --arg c "Hay $otras sesión(es) más de Claude abiertas en $aqui. AGENTS.md: una sola sesión por carpeta. Antes de editar, dile al usuario en una línea que trabaje desde su carpeta propia (~/deskathon-wt/<carril>) o cierre la otra; si es la sesión de un carril (web, panel, video), haz cd a su worktree." \
      '{systemMessage: $m, hookSpecificOutput: {hookEventName: "SessionStart", additionalContext: $c}}'
    exit 0
  fi
fi

nuevos=$(git log --format='%h %an: %s' HEAD..origin/main 2>/dev/null | head -10)
[ -z "$nuevos" ] && exit 0
n=$(git rev-list --count HEAD..origin/main)

recados=$(git diff --name-only HEAD...origin/main 2>/dev/null | grep -E '^(progress/current\.md|progress/history\.md|features\.json|AGENTS\.md|DESIGN\.md|apps/shared/)' | tr '\n' ' ')
leer=""
[ -n "$recados" ] && leer="
Cambiaron archivos de coordinación ($recados). Después de traer main, lee en progress/current.md las secciones con 📣 dirigidas a quien usa esta sesión (Eddy o Diego) y lo nuevo al final de progress/history.md; si cambió apps/shared, revisa que tu carril siga compilando. Resume al usuario en 2 líneas lo que le toca."

contexto="Hay $n cambio(s) nuevos en main que esta carpeta no tiene:
$nuevos$leer
Antes de seguir: si no hay cambios sin guardar, trae main (git pull --rebase origin main; en una pestaña con rama: git rebase origin/main). Después de traer, corre npm install si cambió algún package.json. Si hay choque, avisa al usuario en palabras simples. Díselo al usuario en una línea."
jq -n --arg e "$evento" --arg c "$contexto" --arg m "↓ $n cambio(s) nuevos en main" \
  '{systemMessage: $m, hookSpecificOutput: {hookEventName: $e, additionalContext: $c}}'
