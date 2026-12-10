# Mealio

**Ton menu de la semaine, sous ton budget, et la liste de courses qui va avec.**
Un outil personnel pour la Belgique : il part des recettes HelloFresh de la semaine, estime ce qu'elles coûtent chez Colruyt ou Aldi, et t'aide à composer une semaine qui tient dans ton budget en gaspillant le moins possible.

*A personal weekly meal planner for Belgium: pick this week's HelloFresh recipes within a budget, get a shopping list priced for Colruyt or Aldi, with less food waste. French interface.*

![Liste de courses](docs/captures/liste-de-courses.png)

## Ce que fait Mealio

1. **Recettes** : les recettes de la semaine en photos : le menu HelloFresh. Si tu as Claude Code, les recettes aux ingrédients trop précis (mélanges d'épices de la box, viandes marinées) sont **revisitées** chaque dimanche avec des ingrédients courants. Tu en ajoutes une, et les autres sont reclassées : celles qui **réutilisent tes ingrédients déjà entamés** passent en tête, celles qui **dépassent ton budget restant** sont mises de côté. Les semaines précédentes restent consultables.
2. **Ma sélection** : tu revois tes plats et tu valides.
3. **Courses** : la liste est calculée en **paquets entiers** (ce que tu paies vraiment en caisse), rangée par rayon, à cocher. Un clic sur un produit permet d'en choisir un autre ; un ingrédient introuvable reçoit un **remplaçant** (guanciale → lardons, parmigiano → grana padano…).
4. **Envoyer la liste** : dans l'app Notes du Mac (et donc sur ton téléphone via iCloud), à copier pour une IA, ou directement à l'agent du navigateur [Aside](https://aside.com), qui remplit ton panier en ligne **sans valider la commande ni payer**.

Autres détails : fiche recette complète (ingrédients, étapes en photos, nutrition, allergènes), placard (ce que tu as toujours chez toi n'est ni acheté ni compté), prix corrigeables à la main, mise à jour automatique chaque dimanche soir.

## Installer

Mealio n'est pas un site en ligne : il s'installe **sur ton ordinateur** et tourne en local. Tes menus, ton budget et ton placard restent chez toi.

### Sur Mac

**Le plus simple :** télécharge `Mealio-Mac.pkg` depuis la page [Releases](https://github.com/KylianLvr/mealio/releases) et double-clique dessus. L'app **Mealio** arrive dans Applications (Mac Apple Silicon et Intel, macOS 13 ou plus récent). Tout est inclus, rien d'autre à installer.

> Le paquet n'est pas signé par Apple : si macOS refuse de l'ouvrir, fais un clic droit dessus › **Ouvrir**, ou va dans *Réglages Système › Confidentialité et sécurité* › **Ouvrir quand même**.

**Ou en une commande** dans le Terminal :

```bash
curl -fsSL https://raw.githubusercontent.com/KylianLvr/mealio/master/scripts/installer.sh | bash
```

Dans les deux cas : un clic sur l'app ouvre Mealio dans ton navigateur, et les recettes se mettent à jour seules chaque dimanche à 19 h. Tes données sont rangées dans `~/Library/Application Support/Mealio` (version .pkg) ou `~/Mealio/data` (version commande).

### Sur Windows

Télécharge `Mealio-Windows-Setup.exe` depuis la page [Releases](https://github.com/KylianLvr/mealio/releases) et lance-le. Il s'installe sans droits administrateur, avec une icône sur le bureau, une entrée dans le menu Démarrer et la mise à jour du dimanche soir. Tes données vont dans `%LOCALAPPDATA%\Mealio`.

> L'installateur n'est pas signé : si Windows affiche « Windows a protégé votre ordinateur », clique sur *Informations complémentaires* › **Exécuter quand même**.

Une version zip (`Mealio-Windows.zip`, qui télécharge Bun pendant l'installation) est aussi disponible.

### Pour développer

```bash
git clone https://github.com/KylianLvr/mealio.git
cd mealio
bun install
bun run dev      # http://localhost:3000
bun test         # tests de la logique
```

`./scripts/faire-installateurs.sh` fabrique le .pkg et le .exe (moteur Bun embarqué ; demande NSIS : `brew install makensis`). `./scripts/faire-zip-windows.sh` fabrique le zip Windows.

Au premier lancement, Mealio lit le menu HelloFresh et les prix Aldi : compte quelques minutes.

## Comment c'est fait

Nuxt 4, Bun, SQLite (`node:sqlite`, rien à installer). Le détail des décisions, des essais et des limites est dans [PLAN.md](PLAN.md).

| Dossier | Rôle |
|---|---|
| `server/utils/` | Toute la logique : lecture des pages, prix, rapprochement ingrédient → produit, coûts, liste d'achats, classement des recettes |
| `server/api/` | Les routes du site |
| `app/` | Les écrans |
| `tests/` | Les tests de la logique |
| `scripts/` | Mise à jour hebdomadaire, installateurs Mac et Windows |

## Avertissement

- **Projet personnel, non affilié** à HelloFresh, Jow, Marmiton, Colruyt, Aldi, Delhaize ni Aside. Les noms de marques appartiennent à leurs propriétaires.
- **Contenus** : Mealio lit des pages publiques pour un **usage personnel**. Les recettes, photos et prix restent la propriété de leurs auteurs ; ils ne sont pas inclus dans ce dépôt et ne doivent pas être republiés. Respecte les conditions d'utilisation des sites concernés.
- **Lecture des sites** : Mealio lit lentement (une page toutes les 1,5 seconde, une fois par semaine) et **ne contourne aucune protection**. Colruyt et Delhaize refusent la lecture automatique : Mealio ne lit donc pas leurs prix (Colruyt est estimé d'après Aldi, Delhaize n'est pas proposé).
- **Prix** : ce sont des estimations, sans garantie. Seul le ticket de caisse fait foi.
- **Agent d'achat** : l'agent IA n'a pas le droit de valider la commande ni de payer ; vérifie toujours ton panier.

## Licence

[MIT](LICENSE) © 2026 KylianLvr
