// Remplaçants : quand aucun produit du magasin ne ressemble assez à un
// ingrédient, on cherche plus large. D'abord une table d'équivalences de cuisine
// (le guanciale se remplace par des lardons), puis chaque mot important de
// l'ingrédient séparément (« Grosses crevettes » → « crevettes »).
import { type Proposition, type ProduitIndexe, motsCles, noter } from './rapprochement'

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
  [['tahini', 'tahin'], ['houmous', 'sésame']],
  [['gochujang', 'harissa', 'zhoug', 'sriracha', 'chipotle', 'sambal'], ['harissa', 'sambal', 'piment']],
  [['ketjap'], ['sauce soja']],
  [['sumac', 'zaatar', 'garam', 'masala', 'curcuma', 'cumin', 'gomasio', 'furikake', 'epice', 'hello'], ['épices en sachet', 'épices']],
  [['glace', 'fond', 'bouillon', 'umami'], ['bouillon', 'cubes de bouillon']],
  [['marinade'], ['sauce soja', 'marinade']],
  [['fecule', 'maizena'], ['maïzena', 'fécule', 'farine']],
  [['tomate'], ['dés de tomates', 'tomates concassées', 'passata']],
  [['steak'], ['steak haché', 'steak', 'bœuf']],
  [['citronnelle', 'gingembre'], ['gingembre']],
  [['tortilla', 'wrap'], ['wraps', 'tortillas']],
  [['pita', 'naan', 'libanai', 'plat'], ['pain pita', 'naan', 'wraps']],
  [['bao', 'ciabatta', 'baguette'], ['pain', 'baguette']],
  [['shimeji', 'portobello', 'champignon'], ['champignons']],
  [['mesclun', 'roquette', 'mache', 'radicchio', 'laitue', 'iceberg'], ['roquette', 'mâche', 'laitue', 'mélange de salades']],
  [['chutney', 'confit'], ['chutney', 'confiture']],
  [['piccalilli'], ['moutarde', 'cornichons']],
  [['aigre', 'crème'], ['crème']],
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

function chercher(terme: string, index: ProduitIndexe[]): Proposition[] {
  const mots = motsCles(terme)
  return index
    .filter(({ produit }) => !RAYONS_EXCLUS.test(produit.rayon ?? ''))
    .map(({ produit, mots: motsProduit }) => ({ produit, note: noter(mots, motsProduit) }))
    .filter((p) => p.note >= NOTE_REMPLACANT)
    .sort((a, b) => b.note - a.note || (a.produit.prixDeBase ?? a.produit.prix ?? 1e9) - (b.produit.prixDeBase ?? b.produit.prix ?? 1e9))
}

const VIANDES = new Set(['poulet', 'porc', 'boeuf', 'dinde', 'veau', 'agneau'])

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
  // Viande hachée : Aldi dit « hachis » (« Hachis de poulet », « Hachis porc/bœuf »).
  if (mots.some((mot) => mot.startsWith('hache'))) {
    termes.push(...utiles.filter((mot) => VIANDES.has(mot)).map((viande) => `hachis ${viande}`))
  }
  if (utiles.length > 1) termes.push(utiles.slice(0, 2).join(' '))
  if (utiles[0]) termes.push(...equivalencesDe(utiles[0]))
  termes.push(...utiles.filter((mot) => mot.length > 3))
  for (const mot of utiles.slice(1)) termes.push(...equivalencesDe(mot))
  return [...new Set(termes)]
}

/** Des produits de remplacement pour un ingrédient, sans doublon, les meilleurs d'abord. */
export function proposerRemplacants(ingredient: string, index: ProduitIndexe[], maximum = 4): Proposition[] {
  const vus = new Set<string>()
  const resultat: Proposition[] = []
  for (const terme of termesDeRemplacement(ingredient)) {
    for (const p of chercher(terme, index).slice(0, 2)) {
      const cle = `${p.produit.magasin}|${p.produit.id}`
      if (vus.has(cle)) continue
      vus.add(cle)
      resultat.push(p)
      if (resultat.length >= maximum) return resultat
    }
  }
  return resultat
}
