# Mealio

**Ton menu de la semaine, sous ton budget, et la liste de courses qui va avec.**
Un outil personnel pour la Belgique : il part des recettes HelloFresh de la semaine, estime ce qu'elles coûtent chez Colruyt ou Aldi, et t'aide à composer une semaine qui tient dans ton budget en gaspillant le moins possible.

*A personal weekly meal planner for Belgium: pick this week's HelloFresh recipes within a budget, get a shopping list priced for Colruyt or Aldi, with less food waste. French interface.*

![Liste de courses](docs/captures/liste-de-courses.png)

## Ce que fait Mealio

1. **Recettes** : les recettes HelloFresh de la semaine, en photos. Tu en ajoutes une, et les autres sont reclassées : celles qui **réutilisent tes ingrédients déjà entamés** passent en tête, celles qui **dépassent ton budget restant** sont mises de côté. Les semaines précédentes restent consultables.
2. **Ma sélection** : tu revois tes plats et tu valides.
3. **Courses** : la liste est calculée en **paquets entiers** (ce que tu paies vraiment en caisse), rangée par rayon, à cocher. Un clic sur un produit permet d'en choisir un autre ; un ingrédient introuvable reçoit un **remplaçant** (guanciale → lardons, parmigiano → grana padano…).
4. **Envoyer la liste** : dans l'app Notes du Mac (et donc sur ton téléphone via iCloud), à copier pour une IA, ou directement à l'agent du navigateur [Aside](https://aside.com), qui remplit ton panier en ligne **sans valider la commande ni payer**.

Autres détails : fiche recette complète (ingrédients, étapes en photos, nutrition, allergènes), placard (ce que tu as toujours chez toi n'est ni acheté ni compté), prix corrigeables à la main, mise à jour automatique chaque dimanche soir.

## Installer

Mealio n'est pas un site en ligne : il s'installe **sur ton ordinateur** et tourne en local. Tes menus, ton budget et ton placard restent chez toi.

### Sur Mac, en une commande

Ouvre le Terminal et colle :

```bash
curl -fsSL https://raw.githubusercontent.com/KylianLvr/mealio/master/scripts/installer.sh | bash
```

Le script installe [Bun](https://bun.sh) si besoin, place Mealio dans `~/Mealio`, ajoute l'app **Mealio** dans Applications et une mise à jour automatique des recettes chaque dimanche à 19 h. Ensuite, un clic sur l'app ouvre Mealio dans ton navigateur. Pour mettre à jour, relance la même commande : tes données sont gardées.

### Sur Windows

Télécharge `Mealio-Windows.zip` depuis la page [Releases](https://github.com/KylianLvr/mealio/releases), extrais-le et double-clique sur **Installer Mealio**. Une icône Mealio apparaît sur le bureau. (Si Windows affiche « Windows a protégé votre ordinateur » : *Informations complémentaires* › *Exécuter quand même*.)

### Pour développer

```bash
git clone https://github.com/KylianLvr/mealio.git
cd mealio
bun install
bun run dev      # http://localhost:3000
bun test         # tests de la logique
```

`./scripts/faire-zip-windows.sh` fabrique le zip Windows.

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

- **Projet personnel, non affilié** à HelloFresh, Colruyt, Aldi, Delhaize ni Aside. Les noms de marques appartiennent à leurs propriétaires.
- **Contenus** : Mealio lit des pages publiques pour un **usage personnel**. Les recettes, photos et prix restent la propriété de leurs auteurs ; ils ne sont pas inclus dans ce dépôt et ne doivent pas être republiés. Respecte les conditions d'utilisation des sites concernés.
- **Lecture des sites** : Mealio lit lentement (une page toutes les 1,5 seconde, une fois par semaine) et **ne contourne aucune protection**. Colruyt et Delhaize refusent la lecture automatique : Mealio ne lit donc pas leurs prix (Colruyt est estimé d'après Aldi, Delhaize n'est pas proposé).
- **Prix** : ce sont des estimations, sans garantie. Seul le ticket de caisse fait foi.
- **Agent d'achat** : l'agent IA n'a pas le droit de valider la commande ni de payer ; vérifie toujours ton panier.

## Licence

[MIT](LICENSE) © 2026 KylianLvr
