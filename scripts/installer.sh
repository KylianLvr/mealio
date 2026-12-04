#!/usr/bin/env bash
# Installation de Mealio sur Mac, en une commande :
#   curl -fsSL https://raw.githubusercontent.com/KylianLvr/mealio/master/scripts/installer.sh | bash
#
# Ce que fait ce script :
#   1. installe Bun (bun.sh) s'il n'est pas déjà là ;
#   2. télécharge Mealio dans ~/Mealio (relancer la commande met à jour, tes données sont gardées) ;
#   3. installe l'app « Mealio » (dans Applications) et la mise à jour automatique du dimanche soir ;
#   4. ouvre Mealio.
set -euo pipefail

DOSSIER="${MEALIO_DOSSIER:-$HOME/Mealio}"
ARCHIVE="${MEALIO_ARCHIVE:-https://github.com/KylianLvr/mealio/archive/refs/heads/master.tar.gz}"

if [ "$(uname)" != "Darwin" ]; then
  echo "Ce script est pour Mac. Sur Windows, télécharge le zip depuis la page « Releases » du projet." >&2
  exit 1
fi

echo "== Installation de Mealio =="

# 1. Bun
if command -v bun >/dev/null 2>&1; then
  BUN="$(command -v bun)"
elif [ -x "$HOME/.bun/bin/bun" ]; then
  BUN="$HOME/.bun/bin/bun"
else
  echo "Installation de Bun (bun.sh)…"
  curl -fsSL https://bun.sh/install | bash >/dev/null
  BUN="$HOME/.bun/bin/bun"
fi
export PATH="$(dirname "$BUN"):$PATH"
echo "Bun : $BUN"

# 2. Code de Mealio (le dossier data/, qui contient tes menus, n'est jamais remplacé)
travail="$(mktemp -d)"
echo "Téléchargement de Mealio…"
if [ -f "$ARCHIVE" ]; then cp "$ARCHIVE" "$travail/mealio.tar.gz"; else curl -fsSL "$ARCHIVE" -o "$travail/mealio.tar.gz"; fi
mkdir -p "$travail/code"
tar -xzf "$travail/mealio.tar.gz" -C "$travail/code" --strip-components 1
mkdir -p "$DOSSIER"
rsync -a --delete --exclude data/ --exclude node_modules/ --exclude .output/ "$travail/code/" "$DOSSIER/"
rm -rf "$travail"
echo "Mealio est dans $DOSSIER"

cd "$DOSSIER"
echo "Préparation (quelques secondes)…"
"$BUN" install --frozen-lockfile >/dev/null 2>&1 || "$BUN" install >/dev/null

# 3. App et mise à jour automatique
if [ "${MEALIO_ESSAI:-}" = "1" ]; then
  echo "(essai : app et tâche planifiée non installées)"
  "$BUN" --bun run build >/dev/null
  exit 0
fi
./scripts/installer-mac.sh

# 4. Premier lancement
open -a Mealio 2>/dev/null || open "$HOME/Applications/Mealio.app"
echo "Mealio s'ouvre dans ton navigateur. La première fois, il lit les recettes et les prix : compte quelques minutes."
