// Remplaçants : quand aucun produit du magasin ne ressemble assez à un
// ingrédient, on cherche plus large. D'abord une table d'équivalences de cuisine
// (le guanciale se remplace par des lardons), puis chaque mot important de
// l'ingrédient séparément (« Grosses crevettes » → « crevettes »).
import { type Proposition, type ProduitIndexe, exclut, motsCles, nomACHercher, noter, seContredisent } from './rapprochement'

/**
 * Équivalences de cuisine : si l'ingrédient contient l'un des mots de gauche,
 * on cherche les produits de droite. Les mots sont comparés sans accents ni
 * pluriel. À compléter au fil du temps.
 */
const EQUIVALENCES: [string[], string[]][] = [
  [['guanciale', 'pancetta'], ['lardons', 'bacon']],
  [['parmigiano', 'parmesan', 'grana', 'pecorino'], ['grana padano', 'parmesan', 'fromage râpé']],
  [['orzo', 'risoni'], ['coquillettes', 'macaroni', 'riz']],
  [['mafaldine', 'casarecce', 'orecchiette', 'linguine', 'tagliatelle', 'farfalle', 'penne'], ['spaghetti', 'penne', 'fusilli', 'macaroni', 'coquillettes']],
  [['capre'], ['cornichons', 'olives']],
  [['crevette', 'scampi', 'gamba'], ['crevettes', 'scampis']],
  [['labne', 'spalmabile', 'ricotta', 'mascarpone'], ['fromage frais', 'yaourt grec', 'ricotta']],
  [['burrata'], ['mozzarella']],
  [['feta', 'grecque'], ['feta', 'fromage grec']],
  [['haricot'], ['haricots rouges', 'haricots noirs', 'haricots blancs']],
  [['tahini', 'tahin'], ['houmous', 'sésame']],
  [['gochujang', 'harissa', 'zhoug', 'sriracha', 'chipotle', 'sambal'], ['harissa', 'sambal', 'piment']],
  [['ketjap'], ['sauce soja']],
  [['sumac', 'zaatar', 'garam', 'masala', 'curcuma', 'cumin', 'gomasio', 'furikake', 'epice'], ['épices en sachet', 'épices']],
  [['merlu', 'cabillaud', 'colin', 'tilapia', 'pangasius', 'lieu', 'dorade', 'bar'], ['pangasius', 'cabillaud', 'saumon']],
  [['pintade', 'canard', 'caille'], ['filet de poulet', 'poulet']],
  [['cheddar', 'emmental', 'gouda', 'mozzarella', 'italienne'], ['fromage râpé', 'gouda râpé', 'mozzarella râpée']],
  [['glace', 'fond', 'bouillon', 'umami'], ['bouillon', 'cubes de bouillon']],
  [['marinade'], ['sauce soja', 'marinade']],
  [['fecule', 'maizena'], ['maïzena', 'fécule', 'farine']],
  [['tomate'], ['dés de tomates', 'tomates concassées', 'passata']],
  [['steak'], ['steak haché', 'steak', 'bœuf']],
  [['citronnelle', 'gingembre'], ['gingembre']],
  [['tortilla', 'wrap'], ['wraps', 'tortillas']],
  [['pita', 'naan', 'libanai', 'plat'], ['pain pita', 'naan', 'wraps']],
  [['bao', 'ciabatta', 'baguette'], ['baguette', 'ciabatta', 'pain gris']],
  [['cuisse', 'pilon'], ['filet de cuisse de poulet', 'cuisses de poulet', 'filet de poulet']],
  [['shimeji', 'portobello', 'champignon'], ['champignons']],
  [['mesclun', 'roquette', 'mache', 'radicchio', 'laitue', 'iceberg'], ['laitue', 'roquette', 'mâche', 'mélange de salades']],
  [['chutney', 'confit'], ['chutney', 'confiture']],
  [['piccalilli'], ['moutarde', 'cornichons']],
  [['aigre', 'creme'], ['crème']],
  [['balsamique'], ['vinaigre balsamique']],
  [['courge', 'potiron'], ['graines de courge', 'pépins de courge', 'graines de tournesol']],
  [['boulgour', 'semoule', 'perle'], ['couscous', 'boulgour', 'semoule']],
  [['udon', 'nouille', 'mie', 'ramen'], ['nouilles']],
  [['grenaille'], ['pommes de terre']],
  [['hache', 'hachee'], ['hachis']],
  [['tofu', 'vege'], ['hachis végétalien', 'tofu']],
]

/** Mots trop vagues pour chercher seuls (« épices », « sauce », « frais »…). */
const MOTS_VAGUES = new Set([
  'hello', 'noir', 'brun', 'rouge', 'vert', 'blanc', 'jaune', 'marine', 'marinee', 'cube', 'pate', 'complet', 'complete', 'ble', 'epice', 'epicee', 'melange', 'sauce', 'faible', 'teneur', 'sel', 'fine', 'herbe', 'assaisonne', 'assaisonnee',
  'mediterraneenne', 'orientale', 'italienne', 'italienn', 'mexicaine', 'grosse', 'petite', 'mini', 'demi', 'facon',
  'piece', 'tranche', 'filet', 'cuisson', 'rapide', 'coupe', 'emince', 'eminces', 'emincee',
])

const NOTE_REMPLACANT = 0.3

/** Rayons qui ne servent jamais de remplaçant en cuisine (boissons, friandises…). */
// Comparé au rayon principal seulement : « vin » ne doit pas écarter « sauces-vinaigrettes ».
const RAYONS_EXCLUS = /^(eau-limonades[^/]*|biere[^/]*|vin|cafe-et-the|friandises[^/]*|chips[^/]*)(\/|$)/

/**
 * Familles où un produit en remplace un autre sans changer le plat : un vinaigre pour un autre
 * vinaigre, une huile pour une autre. Ailleurs, la précision compte (graines de courge ≠ de grenade).
 */
const FAMILLES_INTERCHANGEABLES = new Set([
  'vinaigre', 'huile', 'sauce', 'fromage', 'riz', 'nouille', 'pates', 'epice', 'moutarde', 'miel', 'sucre', 'farine',
  'bouillon', 'curry', 'pesto', 'mayonnaise', 'chapelure', 'yaourt', 'creme', 'lait', 'salade', 'laitue',
])

/** Des noms de produits qui disent la forme, pas la nature : « Filet de pangasius » est du pangasius. */
const CONTENANTS = new Set(['filet', 'de', 'des', 'cube', 'tranche', 'emince', 'escalope', 'morceau', 'bloc', 'pave', 'dos'])

function chercher(terme: string, index: ProduitIndexe[]): Proposition[] {
  const mots = motsCles(terme)
  // Un remplaçant est de la même famille que ce qu'on cherche : son nom commence par le même mot
  // (une huile reste une huile, un vinaigre un vinaigre ; pas de « Thon à l'huile » pour de l'huile).
  return index
    .filter(({ produit, mots: motsProduit }) => !RAYONS_EXCLUS.test(produit.rayon ?? '') && !exclut(produit.nom, mots)
      && (motsProduit[0] === mots[0] || (CONTENANTS.has(motsProduit[0]!) && motsProduit.includes(mots[0]!))))
    .map(({ produit, mots: motsProduit }) => ({ produit, note: noter(mots, motsProduit) }))
    .filter((p) => p.note >= NOTE_REMPLACANT)
    .sort((a, b) => b.note - a.note || (a.produit.prixDeBase ?? a.produit.prix ?? 1e9) - (b.produit.prixDeBase ?? b.produit.prix ?? 1e9))
}

const VIANDES = new Set(['poulet', 'porc', 'boeuf', 'dinde', 'veau', 'agneau'])

/**
 * Équivalences sur des paires de mots, cherchées en premier : « cubes de tomates » sont des dés de
 * tomates en boîte, alors que « cube » seul (bouillon) ou « tomate » seule (fraîche) disent autre chose.
 */
const EQUIVALENCES_PAIRES: [string[], string[]][] = [
  [['cube', 'tomate'], ['dés de tomates', 'tomates concassées']],
  [['concasse', 'tomate'], ['tomates concassées', 'dés de tomates']],
  [['pulpe', 'tomate'], ['tomates concassées', 'passata']],
  [['concentre', 'tomate'], ['concentré de tomates']],
  [['seche', 'tomate'], ['tomates séchées']],
]

const correspond = (mot: string, cle: string) => mot === cle || mot.startsWith(cle)
const equivalencesDe = (mot: string) => EQUIVALENCES.filter(([cles]) => cles.some((cle) => correspond(mot, cle))).flatMap(([, r]) => r)

/**
 * Les termes de remplacement à essayer pour un ingrédient, les plus précis
 * d'abord : l'aliment lui-même sans les mots vagues (« Poulet haché aux épices
 * méditerranéennes » → « poulet hache »), puis les équivalences de son premier
 * mot, puis chaque mot important, puis les équivalences des autres mots.
 */
export function termesDeRemplacement(ingredient: string): string[] {
  const mots = motsCles(ingredient)
  const utiles = mots.filter((mot) => mot.length > 2 && !MOTS_VAGUES.has(mot))
  const termes: string[] = []
  for (const [paire, remplacants] of EQUIVALENCES_PAIRES) {
    if (paire.every((cle) => mots.some((mot) => correspond(mot, cle)))) termes.push(...remplacants)
  }
  // Viande hachée : Aldi dit « hachis » (« Hachis de poulet », « Hachis porc/bœuf »).
  if (mots.some((mot) => mot.startsWith('hache'))) {
    termes.push(...utiles.filter((mot) => VIANDES.has(mot)).map((viande) => `hachis ${viande}`))
  }
  if (utiles.length > 1) termes.push(utiles.slice(0, 2).join(' '))
  // Les équivalences valent aussi pour un premier mot vague : « Épices italiennes » → épices en sachet.
  if (mots[0]) termes.push(...equivalencesDe(mots[0]))
  // Puis celles des autres mots importants, avant toute recherche mot par mot
  // (« Demi-glace » → bouillon, pas « Glace vanille »).
  for (const mot of utiles) if (mot !== mots[0]) termes.push(...equivalencesDe(mot))
  // Enfin le mot principal seul (« Grosses crevettes » → crevettes). Pas les autres mots :
  // « courge » seul trouverait une courge butternut pour des graines de courge.
  if (utiles[0] && utiles[0].length > 3) termes.push(utiles[0])

  return [...new Set(termes)]
}

/** Des produits de remplacement pour un ingrédient, sans doublon, les meilleurs d'abord. */
const FAMILLES_CONDIMENTS = new Set(['sauce', 'huile', 'vinaigre'])

export function proposerRemplacants(ingredient: string, index: ProduitIndexe[], maximum = 4): Proposition[] {
  ingredient = nomACHercher(ingredient)
  const motsIngredient = motsCles(ingredient)
  const vus = new Set<string>()
  const resultat: Proposition[] = []
  for (const terme of termesDeRemplacement(ingredient)) {
    const motsTerme = motsCles(terme)
    for (const p of chercher(terme, index).slice(0, 2)) {
      const cle = `${p.produit.magasin}|${p.produit.id}`
      if (vus.has(cle)) continue
      // Un produit qui contredit l'ingrédient (graines de grenade pour des graines de courge) est écarté,
      // sauf si c'est justement le remplaçant demandé (haricots rouges pour des haricots noirs).
      const motsProduit = motsCles(p.produit.nom)
      // Une sauce se remplace par une sauce, une huile par une huile : pas de filet de poisson pour de la sauce de poisson.
      if (FAMILLES_CONDIMENTS.has(motsIngredient[0]!) && motsProduit[0] !== motsIngredient[0]) continue
      if (seContredisent(motsIngredient, motsProduit) && !motsProduit.slice(1).some((mot) => motsTerme.includes(mot))
        && !FAMILLES_INTERCHANGEABLES.has(motsProduit[0]!)) continue
      vus.add(cle)
      resultat.push(p)
      if (resultat.length >= maximum) return resultat
    }
  }
  return resultat
}
