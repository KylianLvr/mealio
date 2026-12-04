#!/usr/bin/env bash
# Installe Mealio sur ce Mac :
#   1. l'app « Mealio » dans /Applications (un clic lance le site et ouvre le navigateur) ;
#   2. la tâche planifiée qui met à jour recettes et prix chaque dimanche à 19 h.
# Relancer ce script met simplement l'app et la tâche à jour. Tes données (data/) ne sont pas touchées.
set -euo pipefail
PROJET="$(cd "$(dirname "$0")/.." && pwd)"
BUN="$(command -v bun || echo "$HOME/.bun/bin/bun")"
# Dans /Applications si possible, sinon dans le dossier Applications personnel.
if [ -w /Applications ]; then APP="/Applications/Mealio.app"; else mkdir -p "$HOME/Applications"; APP="$HOME/Applications/Mealio.app"; fi
LOGS="$HOME/Library/Logs/Mealio"
TACHE="local.mealio.actualisation"
PLIST="$HOME/Library/LaunchAgents/$TACHE.plist"
mkdir -p "$LOGS"

echo "Construction de la version finale…"
(cd "$PROJET" && "$BUN" --bun run build >"$LOGS/construction.log" 2>&1)

echo "Icône…"
icones="$(mktemp -d)/Mealio.iconset"
mkdir -p "$icones"
for taille in 16 32 128 256 512; do
  sips -z $taille $taille "$PROJET/distribution/mac/icone.png" --out "$icones/icon_${taille}x${taille}.png" >/dev/null
  double=$((taille * 2))
  sips -z $double $double "$PROJET/distribution/mac/icone.png" --out "$icones/icon_${taille}x${taille}@2x.png" >/dev/null
done

echo "App dans ${APP}…"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
iconutil -c icns "$icones" -o "$APP/Contents/Resources/Mealio.icns"
cat >"$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>Mealio</string>
  <key>CFBundleDisplayName</key><string>Mealio</string>
  <key>CFBundleIdentifier</key><string>local.mealio</string>
  <key>CFBundleExecutable</key><string>Mealio</string>
  <key>CFBundleIconFile</key><string>Mealio</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>LSUIElement</key><true/>
</dict></plist>
PLIST
cat >"$APP/Contents/MacOS/Mealio" <<SCRIPT
#!/bin/bash
# Lance Mealio (s'il ne tourne pas déjà) et ouvre le navigateur.
PROJET="$PROJET"
BUN="$BUN"
ADRESSE="http://localhost:3456"
LOGS="$LOGS"
mkdir -p "\$LOGS"
if ! curl -s -o /dev/null --max-time 1 "\$ADRESSE"; then
  cd "\$PROJET" || exit 1
  # Le code a changé depuis la dernière construction : on reconstruit (quelques secondes).
  if [ ! -f .output/server/index.mjs ] || [ -n "\$(find app server nuxt.config.ts -newer .output/server/index.mjs -print -quit)" ]; then
    "\$BUN" --bun run build >>"\$LOGS/construction.log" 2>&1
  fi
  PORT=3456 HOST=127.0.0.1 nohup "\$BUN" .output/server/index.mjs >>"\$LOGS/serveur.log" 2>&1 &
  for i in \$(seq 1 60); do curl -s -o /dev/null --max-time 1 "\$ADRESSE" && break; sleep 0.25; done
fi
open "\$ADRESSE"
SCRIPT
chmod +x "$APP/Contents/MacOS/Mealio"
touch "$APP"

echo "Tâche du dimanche soir…"
cat >"$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$TACHE</string>
  <key>ProgramArguments</key><array><string>$BUN</string><string>$PROJET/scripts/actualiser.ts</string></array>
  <key>WorkingDirectory</key><string>$PROJET</string>
  <key>StartCalendarInterval</key><dict><key>Weekday</key><integer>0</integer><key>Hour</key><integer>19</integer><key>Minute</key><integer>0</integer></dict>
  <key>StandardOutPath</key><string>$LOGS/actualisation.log</string>
  <key>StandardErrorPath</key><string>$LOGS/actualisation.log</string>
</dict></plist>
PLIST
launchctl bootout "gui/$(id -u)/$TACHE" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"

echo "C'est prêt : Mealio est dans ${APP%/*}, et la mise à jour tourne chaque dimanche à 19 h."
