#!/bin/bash
# Lanceur de l'app Mealio installée par le .pkg : tout est dans l'app (moteur Bun,
# site, mise à jour hebdomadaire) ; les données vont dans le dossier standard du Mac.
RES="$(cd "$(dirname "$0")/../Resources" && pwd)"
BUN="$RES/bun"
DONNEES="${MEALIO_DONNEES:-$HOME/Library/Application Support/Mealio}"
PORT="${MEALIO_PORT:-3456}"
ADRESSE="http://localhost:$PORT"
LOGS="$HOME/Library/Logs/Mealio"
mkdir -p "$DONNEES" "$LOGS"

# Mise à jour automatique chaque dimanche à 19 h (installée au premier lancement, pour cet utilisateur).
if [ -z "${MEALIO_ESSAI:-}" ]; then
  TACHE="local.mealio.actualisation"
  PLIST="$HOME/Library/LaunchAgents/$TACHE.plist"
  mkdir -p "$HOME/Library/LaunchAgents"
  NOUVEAU="$(cat <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$TACHE</string>
  <key>ProgramArguments</key><array><string>$BUN</string><string>$RES/actualiser.js</string></array>
  <key>EnvironmentVariables</key><dict><key>MEALIO_DONNEES</key><string>$DONNEES</string></dict>
  <key>WorkingDirectory</key><string>$DONNEES</string>
  <key>StartCalendarInterval</key><dict><key>Weekday</key><integer>0</integer><key>Hour</key><integer>19</integer><key>Minute</key><integer>0</integer></dict>
  <key>StandardOutPath</key><string>$LOGS/actualisation.log</string>
  <key>StandardErrorPath</key><string>$LOGS/actualisation.log</string>
</dict></plist>
PLIST
)"
  if [ "$(cat "$PLIST" 2>/dev/null)" != "$NOUVEAU" ]; then
    printf '%s\n' "$NOUVEAU" >"$PLIST"
    launchctl bootout "gui/$(id -u)/$TACHE" 2>/dev/null || true
    launchctl bootstrap "gui/$(id -u)" "$PLIST" 2>/dev/null || true
  fi
fi

if ! curl -s -o /dev/null --max-time 1 "$ADRESSE"; then
  cd "$DONNEES" || exit 1
  MEALIO_DONNEES="$DONNEES" PORT="$PORT" HOST=127.0.0.1 nohup "$BUN" "$RES/site/server/index.mjs" >>"$LOGS/serveur.log" 2>&1 &
  for i in $(seq 1 60); do curl -s -o /dev/null --max-time 1 "$ADRESSE" && break; sleep 0.25; done
fi
[ -n "${MEALIO_ESSAI:-}" ] || open "$ADRESSE"
