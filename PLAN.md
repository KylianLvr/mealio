# Mealio — plan du projet

Site personnel qui compose le menu de la semaine à partir de recettes du web, sous un budget maximum, puis produit la liste de courses pour le magasin choisi.

Plan validé le 4 décembre 2026.

## Ce que fait le site

1. **Réglages de la semaine** : budget maximum, nombre de personnes, nombre de repas, types de recettes (rapide, classique, mijoté), magasin.
2. **Menu composé seul** : le site pioche dans sa réserve de recettes et propose un menu qui tient dans le budget. Chaque recette peut être remplacée.
3. **Produits du magasin** : chaque ingrédient est relié à un produit. Le site propose, tu valides une fois, il retient.
4. **Liste de courses** : quantités adaptées au nombre de personnes, total face au budget, sans ce qui est déjà dans le placard.
5. **Export pour une IA** : la liste sort en texte prêt à donner à une IA qui remplit le panier Colruyt. La validation de la commande et le paiement restent manuels.

## Décisions

| Sujet | Décision |
|---|---|
| Usage | Une seule personne, sur le Mac, sans compte |
| Recettes | Recherche automatique sur Marmiton et HelloFresh, pas d'import par lien |
| Réserve | Actualisée chaque semaine à partir de HelloFresh |
| Filtre | Une recette n'est proposée que si ses ingrédients existent dans le magasin choisi |
| Magasins | Colruyt d'abord, puis Delhaize, puis Aldi |
| Prix Colruyt | Estimés, corrigés à la main ; le vrai total se lit dans le panier Colruyt |
| Budget | Le site compose seul le menu sous le budget réglé avant |
| En plus | Placard, anti-gaspillage (recettes qui partagent des ingrédients) |
| Écran | Maquette B : tableau de bord sombre, tout sur un écran (`docs/maquettes/`) |
| Technologie | Nuxt 4, Bun, SQLite |
| Tests | Uniquement la logique (quantités, budget, composition), jamais l'interface |

## Résultat des essais de faisabilité (4 décembre 2026)

- **Marmiton et HelloFresh** : les deux publient leurs recettes dans le format standard (nom, portions, temps, ingrédients avec quantités, étapes). Lecture réussie.
- **Colruyt** : refuse toute lecture automatique (page « AntiBot » avec captcha). Blocage volontaire du magasin, non contourné. D'où les prix estimés.
- **Aldi** : les pages de rayon affichent bien les prix alimentaires. Vérifié sur un seul rayon.
- **Delhaize** : pages accessibles, mais lecture des prix pas encore prouvée.

## Étapes de construction

- [x] 1. Essais de faisabilité
- [x] 2. Maquette de l'écran principal
- [x] 3. `.gitignore` et initialisation du projet
- [ ] 4. Réserve de recettes : lecture de Marmiton et HelloFresh, classement par type
- [ ] 5. Ingrédients : nettoyage des lignes (« 250 g de lardons »), lien vers un produit, prix estimé corrigeable
- [ ] 6. Composition du menu sous budget, avec placard et anti-gaspillage
- [ ] 7. Liste de courses et export pour l'IA acheteuse
- [ ] 8. Delhaize (essai de lecture des prix d'abord), puis Aldi

## Questions encore ouvertes

- D'où viennent les prix estimés de départ pour Colruyt (saisie au fil de l'eau, prix Aldi comme base, estimation par IA) ?
- Marmiton reste-t-il en complément de HelloFresh, ou HelloFresh devient-il la seule source ?
- Comment l'actualisation hebdomadaire se déclenche-t-elle (à l'ouverture du site ou par une tâche planifiée) ?
