#!/usr/bin/env bash
# Fabrique les installateurs « tout inclus » de Mealio, moteur Bun embarqué :
#   dist/Mealio-Mac.pkg              (app universelle Apple Silicon + Intel)
#   dist/Mealio-Windows-Setup.exe    (installation sans droits administrateur)
# Besoin : macOS (pkgbuild, lipo, sips, iconutil) et NSIS (brew install makensis).
# Les installateurs ne sont pas signés : macOS et Windows afficheront un avertissement à l'ouverture.
set -euo pipefail
cd "$(dirname "$0")/.."
PROJET="$(pwd)"
VERSION="$(python3 -I -c 'import json; print(json.load(open("package.json")).get("version", "1.0.0"))')"
BUN_VERSION="$(bun --version)"
travail="$(mktemp -d)"
trap 'rm -rf "$travail"' EXIT

echo "1/5 Construction du site et du programme de mise à jour…"
bun --bun run build >/dev/null 2>&1
bun build scripts/actualiser.ts --target=bun --outfile "$travail/actualiser.js" >/dev/null

echo "2/5 Moteur Bun $BUN_VERSION officiel (empreintes vérifiées)…"
telecharger() {
  local nom="$1"
  mkdir -p "$travail/bun/$nom"
  curl -fsSL -o "$travail/bun/$nom/$nom.zip" "https://github.com/oven-sh/bun/releases/download/bun-v$BUN_VERSION/$nom.zip"
  local attendu obtenu
  attendu="$(grep " $nom.zip\$" "$travail/bun/SHASUMS256.txt" | awk '{print $1}')"
  obtenu="$(shasum -a 256 "$travail/bun/$nom/$nom.zip" | awk '{print $1}')"
  [ -n "$attendu" ] && [ "$attendu" = "$obtenu" ] || { echo "Empreinte incorrecte pour $nom" >&2; exit 1; }
  (cd "$travail/bun/$nom" && unzip -q "$nom.zip")
}
mkdir -p "$travail/bun"
curl -fsSL -o "$travail/bun/SHASUMS256.txt" "https://github.com/oven-sh/bun/releases/download/bun-v$BUN_VERSION/SHASUMS256.txt"
telecharger bun-darwin-aarch64
telecharger bun-darwin-x64
telecharger bun-windows-x64

echo "3/5 App Mac…"
racine="$travail/pkg-racine"
app="$racine/Applications/Mealio.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp -R .output "$app/Contents/Resources/site"
find "$app/Contents/Resources/site" -name '*.map' -delete
cp "$travail/actualiser.js" "$app/Contents/Resources/actualiser.js"
lipo -create "$travail/bun/bun-darwin-aarch64/bun-darwin-aarch64/bun" "$travail/bun/bun-darwin-x64/bun-darwin-x64/bun" \
  -output "$app/Contents/Resources/bun"
chmod +x "$app/Contents/Resources/bun"
cp distribution/mac/lanceur.sh "$app/Contents/MacOS/Mealio"
chmod +x "$app/Contents/MacOS/Mealio"
icones="$travail/Mealio.iconset"
mkdir -p "$icones"
for taille in 16 32 128 256 512; do
  sips -z $taille $taille distribution/mac/icone.png --out "$icones/icon_${taille}x${taille}.png" >/dev/null
  sips -z $((taille * 2)) $((taille * 2)) distribution/mac/icone.png --out "$icones/icon_${taille}x${taille}@2x.png" >/dev/null
done
iconutil -c icns "$icones" -o "$app/Contents/Resources/Mealio.icns"
cat >"$app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>Mealio</string>
  <key>CFBundleDisplayName</key><string>Mealio</string>
  <key>CFBundleIdentifier</key><string>local.mealio</string>
  <key>CFBundleExecutable</key><string>Mealio</string>
  <key>CFBundleIconFile</key><string>Mealio</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundleVersion</key><string>$VERSION</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>LSUIElement</key><true/>
</dict></plist>
PLIST
# Signature « ad hoc » (sans identité de développeur) : obligatoire pour lancer le moteur sur Apple Silicon.
codesign --force --sign - "$app/Contents/Resources/bun" >/dev/null 2>&1
codesign --force --sign - "$app" >/dev/null 2>&1 || true

echo "4/5 Paquet Mac (.pkg)…"
mkdir -p dist
pkgbuild --analyze --root "$racine" "$travail/composants.plist" >/dev/null
plutil -replace 0.BundleIsRelocatable -bool NO "$travail/composants.plist"
pkgbuild --root "$racine" --component-plist "$travail/composants.plist" --identifier local.mealio \
  --version "$VERSION" --install-location / "dist/Mealio-Mac.pkg" >/dev/null

echo "5/5 Installateur Windows (.exe)…"
contenu="$travail/windows"
mkdir -p "$contenu"
cp -R .output "$contenu/site"
find "$contenu/site" -name '*.map' -delete
cp "$travail/actualiser.js" "$contenu/actualiser.js"
cp "$travail/bun/bun-windows-x64/bun-windows-x64/bun.exe" "$contenu/bun.exe"
cp distribution/windows/lancer-installe.ps1 "$contenu/lancer.ps1"
cp distribution/windows/arreter.ps1 distribution/windows/mise-a-jour.cmd "$contenu/"
python3 -I scripts/png-vers-ico.py distribution/mac/icone.png "$contenu/icone.ico"
makensis -V2 -INPUTCHARSET UTF8 -DSORTIE="$PROJET/dist/Mealio-Windows-Setup.exe" -DCONTENU="$contenu" \
  -DICONE="$contenu/icone.ico" -DVERSION="$VERSION" distribution/windows/mealio.nsi >/dev/null

echo ""
echo "Prêts :"
ls -lh dist/Mealio-Mac.pkg dist/Mealio-Windows-Setup.exe | awk '{print "  " $5 "  " $9}'
