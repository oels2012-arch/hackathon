#!/bin/zsh
# Modo hackathon: endurece la Mac para una red compartida y lo revierte al terminar.
#   modo-hackathon.sh on | off | estado | red
# `on` y `off` piden la contraseña de admin una vez (firewall). `estado` y `red` no cambian nada.
# `on` guarda cómo estaba todo en previo.env; `off` regresa exactamente a eso. Repetir `on` no pisa lo guardado.
#   HACKATHON_BLOQUEO_TOTAL=0 modo-hackathon.sh on   → no bloquea TODAS las conexiones entrantes
#   (solo si necesitas que otro equipo entre a tu servidor local; lo normal es dejarlo bloqueado).
# Base: KB 01.2 (superficie de ataque), 01.4 (mínimo privilegio, defensa en profundidad), 07 LLM06 (agencia excesiva).
set -u
DIR="$HOME/.claude/hackathon"; PREV="$DIR/previo.env"; PREV_DENY="$DIR/previo-deny.json"
SET="$HOME/.claude/settings.json"
FW=/usr/libexec/ApplicationFirewall/socketfilterfw
mkdir -p "$DIR"

# Reglas que se agregan a TU Claude (nivel usuario) mientras dura el modo: valen en cualquier carpeta,
# también en un repo ajeno recién clonado, que es donde no llega el settings.json del kit.
DENY_HACKATHON='[
  "Read(~/.ssh/**)", "Read(~/.aws/**)", "Read(~/.config/gh/**)", "Read(~/.config/gcloud/**)",
  "Read(~/.npmrc)", "Read(~/.netrc)", "Read(~/.gnupg/**)", "Read(~/.docker/config.json)",
  "Read(~/Library/Keychains/**)", "Read(~/.zsh_history)",
  "Edit(~/.ssh/**)", "Edit(~/.zshrc)", "Edit(~/.zprofile)", "Edit(~/.zshenv)", "Edit(~/.gitconfig)", "Edit(~/.npmrc)",
  "Bash(security find-generic-password*)", "Bash(security find-internet-password*)", "Bash(security dump-keychain*)",
  "Bash(gh auth token*)", "Bash(gh repo delete*)", "Bash(gh repo edit * --visibility*)", "Bash(npm publish*)"
]'

fw()  { $FW "$1" 2>/dev/null; }
st_global()  { fw --getglobalstate | grep -q 'State = 0' && echo off || echo on; }
st_stealth() { fw --getstealthmode | grep -q 'is on' && echo on || echo off; }
st_block()   { fw --getblockall | grep -qi 'disabled' && echo off || echo on; }
leer() { sed -n "s/^$1=//p" "$PREV" 2>/dev/null | head -1; }           # previo.env se lee como datos, nunca se ejecuta
ajustar_claude() {                                                       # ajustar_claude <args de jq...>; no toca el archivo si jq falla
  [ -f "$SET" ] || echo '{}' > "$SET"
  if jq "$@" "$SET" > "$SET.tmp" && [ -s "$SET.tmp" ]; then mv "$SET.tmp" "$SET"
  else rm -f "$SET.tmp"; echo "⚠ No pude editar $SET (quedó intacto)"; return 1; fi
}
expuestos() {                                                            # servidores tuyos alcanzables desde el Wi-Fi
  /usr/sbin/lsof -nP -iTCP -sTCP:LISTEN 2>/dev/null | awk '
    NR>1 && $1 !~ /^(ControlCe|rapportd|Spotify|sharingd|identitys)$/ && $9 !~ /^(127\.|\[::1\]|localhost)/ {
      n=split($9,a,":"); x=$1":"a[n]; if(!(x in v)){v[x]=1; printf "%s%s", s, x; s=", "} }'
}
compartidos() {                                                          # servicios de compartir del sistema, por puerto
  local out="" par
  for par in "22:Sesión remota (SSH)" "445:Compartir archivos" "5900:Compartir pantalla" "3283:Gestión remota" "3031:Eventos remotos"; do
    nc -z -G1 127.0.0.1 "${par%%:*}" >/dev/null 2>&1 && out="$out${out:+, }${par#*:}"
  done
  echo "$out"
}
bloqueo_pantalla() {
  local s=$(sysadminctl -screenLock status 2>&1) idle=$(defaults -currentHost read com.apple.screensaver idleTime 2>/dev/null || echo 0)
  local disp=$(pmset -g 2>/dev/null | awk '$1=="displaysleep"{print $2}') delay espera
  case "$s" in
    *immediate*) delay=0 ;;
    *"delay is "*) delay=$(echo "$s" | sed 's/.*delay is \([0-9]*\).*/\1/') ;;
    *) echo "⚠ NO pide contraseña al despertar → Ajustes › Pantalla de bloqueo › «Requerir contraseña» = Inmediatamente"; return ;;
  esac
  espera=$(( ${disp:-0} * 60 )); [ "${idle:-0}" -gt 0 ] && { [ "$espera" -eq 0 ] || [ "$idle" -lt "$espera" ]; } && espera=$idle
  if [ "$espera" -eq 0 ]; then echo "⚠ la pantalla nunca se apaga sola → bloquea a mano con Ctrl+Cmd+Q"
  elif [ $(( espera + delay )) -gt 180 ]; then
    echo "⚠ queda abierta ~$(( (espera + delay) / 60 )) min sin ti (pantalla ${espera}s + gracia ${delay}s) → pon «Requerir contraseña» en Inmediatamente y usa Ctrl+Cmd+Q al levantarte"
  else echo "se bloquea sola en ~$(( (espera + delay) / 60 )) min · al levantarte: Ctrl+Cmd+Q"; fi
}

estado() {
  local g=$(st_global) c e ap n
  echo "Firewall:  $([ $g = on ] && echo activo || echo '⚠ APAGADO')  ·  invisible: $(st_stealth)  ·  bloquea todo lo entrante: $(st_block)"
  e=$(expuestos)
  if [ -z "$e" ]; then echo "Servidores abiertos a la red: ninguno"
  elif [ "$(st_block)" = on ]; then echo "Servidores abiertos a la red: $e (el firewall los tapa; aun así arráncalos en 127.0.0.1)"
  else echo "⚠ Servidores abiertos a la red: $e → arráncalos sin --host / en 127.0.0.1"; fi
  c=$(compartidos); echo "Compartir: $([ -z "$c" ] && echo 'nada encendido' || echo "⚠ $c → apágalo en Ajustes › General › Compartir")"
  echo "AirDrop:   $(defaults read com.apple.sharingd DiscoverableMode 2>/dev/null || echo 'sin definir (míralo en Centro de control)')"
  ap=$(defaults -currentHost read com.apple.controlcenter AirplayRecieverEnabled 2>/dev/null)
  echo "AirPlay:   $([ "$ap" = 0 ] && echo 'receptor apagado' || echo '⚠ receptor ENCENDIDO')"
  echo "Pantalla:  $(bloqueo_pantalla)"
  echo "Disco:     $(fdesetup status 2>/dev/null | grep -q 'is On' && echo 'cifrado (FileVault)' || echo '⚠ SIN cifrar → si te roban la laptop, leen todo')"
  if [ -f "$SET" ]; then
    n=$(jq --argjson k "$DENY_HACKATHON" '[(.permissions.deny // [])[] | select(. as $r | $k | index($r))] | length' "$SET" 2>/dev/null)
    echo "Claude:    modo $(jq -r '.permissions.defaultMode // "default"' "$SET")  ·  bypass $(jq -r '.permissions.disableBypassPermissionsMode // "⚠ PERMITIDO"' "$SET" | sed 's/^disable$/bloqueado/')  ·  candados de credenciales: ${n:-?}/$(echo "$DENY_HACKATHON" | jq length)"
  fi
  if [ -d '/Applications/Cloudflare WARP.app' ]; then
    echo "WARP:      $(warp-cli status 2>/dev/null | grep -m1 . || echo 'instalado; ábrelo y conéctalo')"
  else echo "WARP:      no instalado → brew install --cask cloudflare-warp (o usa el hotspot del celular)"; fi
  echo "Modo:      $([ -f "$PREV" ] && echo 'ACTIVO (hay estado previo guardado)' || echo 'apagado')"
}

red() {
  local p=$(ping -c 5 -q 1.1.1.1 2>/dev/null | awk -F/ '/round-trip/{printf "%.0f ms", $5}')
  local d=$(curl -s -o /dev/null -m 20 -w '%{speed_download}' 'https://speed.cloudflare.com/__down?bytes=25000000' | awk '{printf "%.0f Mbps", $1*8/1e6}')
  echo "Latencia: ${p:-sin respuesta}  ·  Bajada aprox: ${d:-?}"
  [ -z "$p" ] && echo "⚠ Sin internet: usa el hotspot del celular."
  # Si alguien intercepta el tráfico (portal cautivo, punto de acceso falso), el certificado deja de validar.
  if curl -sS -o /dev/null -m 10 https://github.com 2>/dev/null; then echo "HTTPS a github.com: certificado válido"
  else echo "⚠ HTTPS a github.com falló → portal cautivo sin aceptar o alguien intercepta. NUNCA aceptes un aviso de certificado: cambia al hotspot."; fi
}

case "${1:-estado}" in
  on)
    command -v jq >/dev/null || { echo "✘ Falta jq"; exit 1; }
    if [ -f "$PREV" ]; then echo "Ya estaba activo: reaplico sin tocar el estado guardado."
    else
      { echo "GLOBAL=$(st_global)"; echo "STEALTH=$(st_stealth)"; echo "BLOCKALL=$(st_block)"
        echo "AIRDROP=$(defaults read com.apple.sharingd DiscoverableMode 2>/dev/null || echo __sin_definir__)"
        echo "AIRPLAY=$(defaults -currentHost read com.apple.controlcenter AirplayRecieverEnabled 2>/dev/null || echo __sin_definir__)"
        echo "BYPASS=$(jq -r '.permissions.disableBypassPermissionsMode // ""' "$SET" 2>/dev/null)"; } > "$PREV"
      jq '.permissions.deny // null' "$SET" > "$PREV_DENY" 2>/dev/null || echo null > "$PREV_DENY"
      [ -f "$SET" ] && cp "$SET" "$SET.bak-hackathon"
    fi
    ok=1
    sudo $FW --setglobalstate on >/dev/null && sudo $FW --setstealthmode on >/dev/null || ok=0
    if [ "${HACKATHON_BLOQUEO_TOTAL:-1}" != 0 ]; then sudo $FW --setblockall on >/dev/null || ok=0; fi
    defaults write com.apple.sharingd DiscoverableMode -string "Contacts Only"; killall sharingd 2>/dev/null
    defaults -currentHost write com.apple.controlcenter AirplayRecieverEnabled -bool false; killall ControlCenter 2>/dev/null
    ajustar_claude --argjson k "$DENY_HACKATHON" \
      '.permissions.disableBypassPermissionsMode = "disable" | .permissions.deny = ((.permissions.deny // []) + $k | unique)' || ok=0
    [ $ok = 1 ] && echo "✓ Modo hackathon ACTIVO" || echo "⚠ Modo hackathon A MEDIAS: algo no se aplicó (¿contraseña?). Revisa abajo y repite «on»."
    estado; echo; red
    echo; echo "Falta lo que este script no puede hacer: revisa SEGURIDAD-HACKATHON.md (VPN, llaves con tope, 2FA)." ;;
  off)
    [ -f "$PREV" ] || { echo "No hay estado guardado: el modo no está activo, no cambio nada."; estado; exit 0; }
    ok=1
    sudo $FW --setblockall "$(leer BLOCKALL | grep -x on || echo off)" >/dev/null || ok=0
    sudo $FW --setstealthmode "$(leer STEALTH | grep -x on || echo off)" >/dev/null || ok=0
    [ "$(leer GLOBAL)" = off ] && { sudo $FW --setglobalstate off >/dev/null || ok=0; }
    a=$(leer AIRDROP)
    if [ "$a" = __sin_definir__ ] || [ -z "$a" ]; then defaults delete com.apple.sharingd DiscoverableMode 2>/dev/null
    else defaults write com.apple.sharingd DiscoverableMode -string "$a"; fi; killall sharingd 2>/dev/null
    case "$(leer AIRPLAY)" in
      0) defaults -currentHost write com.apple.controlcenter AirplayRecieverEnabled -bool false ;;
      1) defaults -currentHost write com.apple.controlcenter AirplayRecieverEnabled -bool true ;;
      *) defaults -currentHost delete com.apple.controlcenter AirplayRecieverEnabled 2>/dev/null ;;
    esac; killall ControlCenter 2>/dev/null
    # Claude: quita solo las reglas que puso este modo (las que ya tenías se quedan) y regresa el bypass a como estaba.
    antes=$(cat "$PREV_DENY" 2>/dev/null); echo "$antes" | jq -e . >/dev/null 2>&1 || antes=null
    ajustar_claude --argjson k "$DENY_HACKATHON" --argjson antes "$antes" --arg b "$(leer BYPASS)" '
      (($antes // []) ) as $a
      | .permissions.deny = [(.permissions.deny // [])[] | select(. as $r | (($k | index($r)) and (($a | index($r)) | not)) | not)]
      | if ($antes == null and (.permissions.deny | length) == 0) then del(.permissions.deny) else . end
      | if $b == "" then del(.permissions.disableBypassPermissionsMode) else .permissions.disableBypassPermissionsMode = $b end' || ok=0
    if [ $ok = 1 ]; then rm -f "$PREV" "$PREV_DENY"; echo "✓ Modo hackathon APAGADO (todo como estaba)"
    else echo "⚠ No se pudo revertir todo; conservo el estado guardado. Repite «off»."; fi
    estado
    echo; echo "Ahora rota las llaves que usaste en el evento (SEGURIDAD-HACKATHON.md › Al terminar)." ;;
  red) red ;;
  estado) estado ;;
  *) echo "Uso: modo-hackathon.sh on | off | estado | red"; exit 2 ;;
esac
