#!/usr/bin/env bash
# Fabrique le zip d'installation Windows de Mealio : dist/Mealio-Windows.zip.
# La version finale du site est construite avec le moteur Bun (Node n'est pas nécessaire sur le PC).
# Les données (dossier data/) ne sont PAS incluses : chaque installation part d'une base vide.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "Construction de la version finale…"
bun --bun run build >/dev/null

travail="$(mktemp -d)"
cible="$travail/Mealio"
mkdir -p "$cible"
cp -R .output "$cible/app"
find "$cible/app" -name '*.map' -delete
cp distribution/windows/installer.ps1 distribution/windows/lancer.ps1 \
   "distribution/windows/Installer Mealio.bat" distribution/windows/LISEZ-MOI.txt "$cible/"
[ -f distribution/windows/icone.ico ] && cp distribution/windows/icone.ico "$cible/"

mkdir -p dist
rm -f dist/Mealio-Windows.zip
(cd "$travail" && zip -qr -X "$OLDPWD/dist/Mealio-Windows.zip" Mealio)
rm -rf "$travail"
echo "Zip prêt : $(pwd)/dist/Mealio-Windows.zip ($(du -h dist/Mealio-Windows.zip | cut -f1))"
