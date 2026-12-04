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
| Recettes | HelloFresh uniquement (menu de la semaine), pas d'import par lien. Marmiton retiré du plan |
| Réserve | Actualisée une fois par semaine, à la première ouverture du site de la semaine. Les recettes des semaines précédentes sont gardées |
| Types | Rapide (20 min max), classique (25 à 35 min), longue (40 min et plus), d'après le temps total HelloFresh |
| Filtre | Une recette n'est proposée que si ses ingrédients existent dans le magasin choisi |
| Ingrédient introuvable | Le site propose un produit remplaçant proche, validé une fois, plutôt que d'écarter la recette |
| Magasins | Colruyt d'abord, puis Delhaize, puis Aldi |
| Prix Colruyt | Estimés à partir des prix Aldi, corrigés à la main ; le vrai total se lit dans le panier Colruyt |
| Fruits et légumes frais | Aldi ne publie pas leur prix : table de départ au kilo, marquée « estimation », corrigée à la main |
| Git | Tout sur la branche principale, pas de branche par étape |
| Budget | Le site compose seul le menu sous le budget réglé avant |
| En plus | Placard, anti-gaspillage (recettes qui partagent des ingrédients) |
| Écran | Style « glassy dashboard » aux couleurs sombres : panneaux en verre dépoli sur fond noir à lueurs orange, accent orange, prix en ambre, navigation en pastilles. Disposition de la maquette B (`docs/maquettes/`) : tout sur un écran |
| Coût | Chaque recette affiche le coût de la part utilisée ; le budget de la semaine compte les paquets entiers |
| Placard | Un ingrédient se range au placard depuis l'écran Ingrédients ; il ne comptera pas dans le budget ni dans la liste de courses |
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
- [x] 4. Réserve de recettes : lecture du menu HelloFresh, classement par type, actualisation hebdomadaire
- [ ] 5. Prix
  - [x] 5a. Catalogue Aldi : lecture hebdomadaire des rayons, produits et prix en base
  - [x] 5b. Table de prix au kilo pour les fruits et légumes frais (`server/utils/frais.ts`, estimations à corriger)
  - [x] 5c. Lien ingrédient → produit : proposition par comparaison des mots, validation une fois, recherche libre pour un remplaçant
  - [x] 5e. Placard : marquer un ingrédient « toujours à la maison »
  - [x] 5d. Coût d'une recette pour N personnes : part réellement utilisée de chaque produit
  - [ ] 5f. Prix corrigeable à la main (prix Colruyt réel, poids d'une pièce)
- [ ] 6. Composition du menu sous budget, avec placard et anti-gaspillage. Le budget compte les paquets entiers à acheter, partagés entre les recettes
- [ ] 7. Liste de courses et export pour l'IA acheteuse
- [ ] 8. Delhaize (essai de lecture des prix d'abord), puis Aldi

## Comment ça marche

- `server/utils/hellofresh.ts` : lit une page HelloFresh et en sort des données propres (aucun appel réseau).
- `server/utils/base.ts` : la base SQLite (`data/mealio.db`, hors git) et ses tables.
- `server/utils/reserve.ts` : décide quand actualiser et enchaîne menu puis fiches de recettes.
- `server/utils/aldi.ts` : lit une page Aldi (aucun appel réseau).
- `server/utils/catalogue.ts` : parcourt les rayons Aldi et range les produits dans la base.
- `server/utils/frais.ts` : prix de départ estimés des fruits, légumes et herbes frais.
- `server/utils/rapprochement.ts` : propose les produits dont le nom ressemble à un ingrédient.
- `server/utils/cout.ts` : calcule le coût d'une ligne d'ingrédient et d'une recette (conversions g, ml, cuillères, pièces).
- `server/utils/chiffrage.ts` : réunit recettes, choix de produits et calcul de coût.
- `server/utils/service.ts` : branche tout ça sur le site.
- `tests/` : tests de la logique, lancés avec `bun test`.

Lancer le site : `bun run dev`, puis ouvrir http://localhost:3000.

## Questions encore ouvertes

- Aucune pour l'instant.
