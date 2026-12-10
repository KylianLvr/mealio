# Mealio — plan du projet

Site personnel qui compose le menu de la semaine à partir de recettes du web, sous un budget maximum, puis produit la liste de courses pour le magasin choisi.

Plan validé le 4 décembre 2026. Toutes les étapes sont faites. Delhaize a été abandonné (voir l'étape 8).

## Ce que fait le site

1. **Réglages de la semaine** : budget maximum, nombre de personnes, nombre de repas, types de recettes (rapide, classique, longue), magasin (Colruyt ou Aldi).
2. **Menu composé seul** : le site pioche dans sa réserve de recettes et propose un menu qui tient dans le budget, en gaspillant le moins possible. Chaque recette peut être verrouillée ou remplacée ; « Recomposer » donne un autre menu.
3. **Produits du magasin** : chaque ingrédient est relié à un produit. Le site propose, tu valides une fois, il retient.
4. **Liste de courses** : paquets entiers à acheter, par rayon, à cocher, total face au budget, sans ce qui est au placard. Un prix se corrige d'un clic.
5. **Export pour une IA** : la liste sort en texte prêt à donner à une IA qui remplit le panier. Elle n'a pas le droit de valider la commande ni de payer.

## Décisions

| Sujet | Décision |
|---|---|
| Usage | Une seule personne, sur le Mac, sans compte |
| Recettes | Le menu HelloFresh de la semaine uniquement (choix du 10 décembre 2026 : plus simple). Jow et Marmiton ne sont plus ajoutés à la liste ; leur lecteur reste dans le code, éteint (`AUTRES_SITES_ACTIFS`). Pas d'import par lien |
| Recettes revisitées | Chaque dimanche, après les prix, Claude (commande `claude` de l'utilisateur, modèle Sonnet, sans aucun outil) relit les recettes dont un ingrédient est introuvable, remplacé faute de mieux ou propre à la box. Il juge lui-même : ce qui se trouve en supermarché reste ; mélanges d'épices de la box, viandes marinées ou rares, sauces rares sont remplacés par des ingrédients courants, et les étapes réécrites. Mealio contrôle la réponse (seuls les ingrédients signalés peuvent changer, unités connues, pas de balise ni de lien) et garde l'originale. La carte porte « ✎ Revisitée » ; la fiche liste les changements et permet de revoir l'originale. Sans `claude`, les recettes restent telles quelles. « Trouvable » = jugement de Claude + catalogue Aldi : le catalogue Collect&Go n'est pas lisible. Décidé le 10 déc. : la revisite s'appuie sur les seules connaissances de Claude, sans recherche dans d'autres bases de recettes |
| Réserve | Actualisée une fois par semaine, à la première ouverture du site de la semaine. Les recettes des semaines précédentes sont gardées |
| Types | Rapide (20 min max), classique (25 à 35 min), longue (40 min et plus), d'après le temps total HelloFresh |
| Filtre | Une recette dont un ingrédient n'a aucun prix n'est proposée que s'il n'y a pas assez d'autres recettes |
| Ingrédient introuvable | Le site propose un produit remplaçant proche, validé une fois, plutôt que d'écarter la recette |
| Magasins | Colruyt (magasin principal, par défaut) et Aldi. Delhaize abandonné le 4 décembre 2026 |
| Prix Colruyt | Estimés à partir des prix Aldi (Colruyt bloque la lecture), remplacés par le vrai prix dès qu'un produit est passé dans un panier Collect&Go (récapitulatif de l'agent). Pour le reste, un écart Colruyt/Aldi est appris produit par produit (prix au kilo réel / prix au kilo Aldi, médiane des 60 derniers, bornée de −20 % à +30 %) et n'est appliqué qu'à partir de 8 produits comparés ; avant, prix Aldi tel quel. Un produit frais jamais acheté (estimé au kilo) compte au moins un achat minimum : un pot de 20 g pour une herbe, 0,75 € pour un fruit ou un légume (médiane d'un vrai panier), car il se vend au paquet et non à la part. L'ancien écart de +27 % tiré d'un total de panier a été abandonné le 10 déc. (il comparait des paquets entiers à des parts). Frais Collect&Go (≈ 12,95 €) affichés à part, hors budget |
| Portions doubles | Réglage ⚙ « Cuisiner chaque recette pour 2 repas » : les quantités sont doublées et il faut deux fois moins de recettes (7 repas = 4 recettes). Sur un vrai panier pour 1 personne, 7 recettes simples coûtaient 50,65 à 68,83 € selon le choix, 4 recettes doubles 32,57 à 52,37 €. Les légumes de garde (oignons, ail, pommes de terre, carottes, pommes) restent 2 semaines au garde-manger |
| Garde-manger | Bouton « J'ai fait mes courses » : ce qui reste des produits qui se gardent (sauces, condiments, épices, riz, pâtes, conserves, surgelés ; pas le frais) va au garde-manger, avec sa quantité (6 semaines pour un condiment entamé, 6 mois pour l'épicerie sèche, 3 mois pour le surgelé). La semaine suivante, Mealio y puise d'abord (« Déjà chez toi »), choisit de préférence ces produits, et le classement met en tête les recettes qui les finissent. Visible et modifiable dans ⚙ |
| Liste pour l'agent (Colruyt) | Décrit le besoin des recettes (quantité totale + ingrédient + recettes) avec des règles (cru s'il est cuisiné, nature, moins cher) ; le produit Aldi n'est qu'un repère de prix |
| Prix Aldi | Lus chaque semaine dans les rayons aldi.be |
| Prix Delhaize | Abandonné : Delhaize refuse les requêtes du serveur de Mealio (filtre volontaire, non contourné). Le code serveur reste, il n'est plus proposé à l'écran |
| Fruits et légumes frais | Aldi ne publie pas leur prix : table de départ au kilo, marquée « estimation », corrigée à la main. |
| Choix des produits | Dans la liste de courses : un clic sur un produit propose d'autres produits, une recherche, « Garder celui-ci » ou « Je l'ai déjà à la maison ». Le choix est retenu pour les semaines suivantes. Un point orange marque les produits choisis par le site, pas encore vérifiés. L'ancienne page « Mes produits » (327 ingrédients) est supprimée |
| Ingrédient introuvable (suite) | Quand aucun produit n'a un nom proche, le site prend d'office un remplaçant : recherche mot par mot, viande hachée → « hachis », et une table d'équivalences de cuisine (`server/utils/remplacements.ts` : guanciale → lardons, parmigiano → grana padano, orzo → petites pâtes, câpres → cornichons…). La ligne porte la mention « remplace ». S'il n'existe vraiment rien : « Je m'en passe » (ni acheté ni compté, réversible) ou « Mettre un prix » (crée un produit à ton prix) |
| Semaines | Chaque recette garde toutes ses semaines. L'écran Recettes montre la semaine en cours ; « Semaines précédentes » ouvre les archives, datées comme chez HelloFresh (du samedi au vendredi). La semaine Mealio commence le dimanche à 18 h |
| Mise à jour automatique | Chaque dimanche à 19 h, tâche planifiée `local.mealio.actualisation` (`scripts/actualiser.ts`), même si Mealio est fermé ; notification à la fin. Journal : `~/Library/Logs/Mealio/actualisation.log` |
| App Mac | `scripts/installer-mac.sh` installe `/Applications/Mealio.app` (site sur http://localhost:3456, reconstruit si le code a changé) et la tâche du dimanche |
| Partage | Sur un PC Windows, `dist/Mealio-Windows.zip`, fabriqué par `scripts/faire-zip-windows.sh`, installe une copie indépendante, avec ses propres données |
| Installateurs | `scripts/faire-installateurs.sh` fabrique `dist/Mealio-Mac.pkg` (app universelle, moteur Bun embarqué, données dans `~/Library/Application Support/Mealio`) et `dist/Mealio-Windows-Setup.exe` (NSIS, sans droits administrateur, données dans `%LOCALAPPDATA%\Mealio`). Non signés : avertissement à l'ouverture |
| Envois de la liste | Sur la liste validée : « Faire mes courses avec Aside » (lance `aside exec` avec le texte, après confirmation ; pas pour Aldi), « Envoyer dans Notes » (note iCloud → téléphone), « Copier pour l'IA » |
| Correction de prix | Depuis la liste de courses ; elle valide aussi le produit pour ses ingrédients. Chez le magasin choisi lui-même, les prix lus priment |
| Budget | Le site compose seul le menu sous le budget réglé avant, en comptant les paquets entiers à acheter |
| Parcours | Une chaîne en 3 étapes. 1) Recettes : toutes les recettes en photos, bouton + ; après chaque choix, les recettes restantes sont reclassées selon ce qu'elles ajoutent au total (paquets entiers) : celles qui réutilisent tes ingrédients passent en tête, celles qui dépassent le budget restant sont mises de côté. 2) Ma sélection (apparaît au premier choix) : revoir, retirer, valider. 3) Courses (apparaît une fois validé) : la liste calculée. Changer la sélection la « dévalide ». La composition automatique d'avant n'est plus proposée à l'écran |
| Coût d'une recette | Part réellement utilisée de chaque produit |
| Fiche recette | Un clic sur une recette ouvre sa fiche complète dans Mealio (sans lien vers HelloFresh) : grande photo, temps, calories, protéines, difficulté, prix ; ingrédients en photos pour ton nombre de personnes avec leur prix ; placard ; ustensiles ; étapes en photos ; valeurs nutritionnelles ; allergènes. Pour Jow et Marmiton : le site d'origine et sa note (★ et nombre d'avis) |
| Variété | Une part de hasard (jusqu'à 5 € par recette) fait qu'un nouveau clic donne un autre menu |
| Placard | Sel, poivre, huiles, eau, sucre et farine y sont rangés au premier lancement ; le reste se range depuis l'écran Ingrédients |
| Écran | Inspiré de HelloFresh et des sites de box repas : grandes cartes photo, peu de texte. Thème clair vert frais (crème, vert feuille, prix en orange) avec un léger verre dépoli. Navigation : Menu, Recettes, Courses ; tous les réglages (semaine, magasin, types, placard) dans la fenêtre ⚙ Paramètres |
| Git | Tout sur la branche principale, un commit par étape vérifiée |
| Technologie | Nuxt 4, Bun, SQLite (`node:sqlite`, rien à installer) |
| Condiments « sans doute chez toi » | Une petite dose (moins d'un quart du paquet) d'un condiment qui se garde (sauce, mayo, épices, huile, vinaigre, sucre, bouillon) n'est ni achetée ni comptée. Elle s'affiche dans « Vérifie ton placard » sur la page Courses, avec « Je n'en ai pas → l'acheter » (retenu d'une semaine à l'autre) |
| Viande et poisson | Le reste d'une barquette est marqué « ❄ congèle le reste » et va au garde-manger pour 12 semaines : les recettes qui le finissent passent en tête |
| Vrais prix Colruyt | Ils viennent de ton propre panier Collect&Go. Chaque ligne de la liste envoyée à l'agent porte un repère (`[ab12]`) ; l'agent termine par un bloc « RÉCAPITULATIF MEALIO » (`MEALIO;repère;produit;contenu;nombre;prix`, ou `INTROUVABLE`, et `MEALIO;TOTAL;…`). Sur la page Courses, « Lire la réponse d'Aside » (ou coller le texte) retient le vrai prix de chaque produit, le relie à ses ingrédients (il remplace l'estimation Aldi, sans écart appliqué), note les introuvables (les recettes concernées sont revisitées au passage suivant) et enregistre le total réel. Seules les lignes `MEALIO;…` sont gardées |
| Tests | Uniquement la logique (quantités, budget, composition), jamais l'interface |

## Résultat des essais de faisabilité (4 décembre 2026)

- **Marmiton, Jow et HelloFresh** : publient leurs recettes dans le format standard (schema.org/Recipe). Lecture réussie. Jow liste ses 3 800 recettes dans son plan de site ; Marmiton ses plats principaux sur environ 30 pages.
- **Recettes Colruyt** : page « AntiBot », non contournée. **Foodbag** (box repas du groupe Colruyt) : sa page menu se lit, mais ne donne ni quantités d'ingrédients ni étapes, et ses prix sont ceux de la box : inutilisable pour une liste de courses.
- **Prix Colruyt officiels** : aucune source publique (pas d'API, Open Prices n'a que 29 prix). Les vrais prix ne peuvent venir que des paniers Collect&Go de l'utilisateur.
- **Colruyt** : refuse toute lecture automatique (page « AntiBot » avec captcha). Blocage volontaire du magasin, non contourné. D'où les prix estimés.
- **Aldi** : 76 sous-rayons lus, environ 2 200 produits dont 2 000 avec prix. Les fruits et légumes vendus au poids n'ont pas de prix.
- **Delhaize** : sa recherche de produits (celle de sa page « Rechercher ») donne nom, marque, prix, prix au kilo ou à la pièce et format, fruits et légumes compris, quand on l'interroge depuis le terminal. Mais son filtre d'accès refuse les requêtes envoyées par Node, le moteur du serveur de Mealio (« Access Denied »), comme il refuse un faux en-tête de navigateur. C'est un filtre volontaire contre certains clients automatiques : Mealio ne cherche pas la variante qui passerait. Delhaize a ensuite été abandonné, Colruyt restant le magasin principal ; son code et ses tests restent en place.

## Étapes de construction

- [x] 1. Essais de faisabilité
- [x] 2. Maquette de l'écran principal
- [x] 3. `.gitignore` et initialisation du projet
- [x] 4. Réserve de recettes : lecture du menu HelloFresh, classement par type, actualisation hebdomadaire
- [x] 5. Prix
  - [x] 5a. Catalogue Aldi : lecture hebdomadaire des rayons, produits et prix en base
  - [x] 5b. Table de prix au kilo pour les fruits et légumes frais (`server/utils/frais.ts`, estimations à corriger)
  - [x] 5c. Lien ingrédient → produit : proposition par comparaison des mots, validation une fois, recherche libre pour un remplaçant
  - [x] 5d. Coût d'une recette pour N personnes : part réellement utilisée de chaque produit
  - [x] 5e. Placard : marquer un ingrédient « toujours à la maison »
  - [x] 5f. Prix et poids d'une pièce corrigeables à la main
- [x] 6. Composition du menu sous budget (paquets entiers partagés entre recettes), placard et anti-gaspillage
- [x] 7. Liste de courses et export pour l'IA acheteuse
- [x] 8. Essai Delhaize fait : lecture possible depuis le terminal, refusée depuis le serveur → Delhaize abandonné. Aldi choisissable comme magasin (prix lus)

## Comment ça marche

- `server/utils/hellofresh.ts` : lit une page HelloFresh (aucun appel réseau).
- `server/utils/recettes-web.ts` : lit une recette Jow ou Marmiton, découpe ses lignes d'ingrédients écrites librement et dit si elle convient (aucun appel réseau).
- `server/utils/aldi.ts` et `server/utils/delhaize.ts` : lisent les réponses d'Aldi et de Delhaize (aucun appel réseau).
- `server/utils/base.ts` : la base SQLite (`data/mealio.db`, hors git), ses versions, produits, liens, placard et corrections.
- `server/utils/revision.ts` et `scripts/revisiter.ts` : quoi revisiter, la demande à Claude, le contrôle de sa réponse ; `bun scripts/revisiter.ts --essai` montre ce qui serait envoyé.
- `server/utils/reserve.ts` : décide quand actualiser et enchaîne menu, fiches de recettes, puis les recettes Jow et Marmiton de la semaine (celles écartées sont retenues pour ne pas relire leur page).
- `server/utils/catalogue.ts` : lit les prix Aldi (par rayon) ou Delhaize (par ingrédient).
- `server/utils/frais.ts` : prix de départ des produits frais et placard de départ.
- `server/utils/rapprochement.ts` : propose les produits dont le nom ressemble à un ingrédient.
- `server/utils/cout.ts` : quantité et coût d'une ligne d'ingrédient (conversions g, ml, cuillères, pièces, paquets).
- `server/utils/chiffrage.ts` : coût de chaque recette.
- `server/utils/achats.ts` : liste d'achats d'un menu, en paquets entiers.
- `server/utils/menu.ts` : composition du menu sous budget.
- `server/utils/semaine.ts` : réglages, menu retenu, liste de courses et texte d'export.
- `server/utils/service.ts` : branche tout ça sur le site.
- `tests/` : tests de la logique, lancés avec `bun test`.

Lancer le site : `bun run dev`, puis ouvrir http://localhost:3000.

## Limites connues

- Les propositions de produits se trompent parfois (« Beurre de cacahuètes » pour « Beurre ») : les coûts ne sont justes qu'une fois les produits validés.
- Les « pièces » de viande ou de poisson sans poids connu comptent 150 g : corrige le poids si un prix paraît trop haut.
- Colruyt reste une estimation : seul le panier Colruyt donne le vrai total.

## Idées pour la suite

- Liste de courses lisible sur le téléphone (page à cocher hors connexion).
- Filtre végétarien et ingrédients à éviter, à partir des étiquettes HelloFresh.
