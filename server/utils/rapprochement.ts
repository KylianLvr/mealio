// Rapprochement : trouver, pour un ingrédient de recette, les produits du
// magasin dont le nom ressemble le plus. Simple comparaison de mots, sans IA.
// Le site ne fait que PROPOSER : c'est toi qui valides.
import type { Produit } from './base'

/** Petits mots qui n'aident pas à reconnaître un produit. */
const MOTS_VIDES = new Set([
  'de', 'du', 'des', 'la', 'le', 'les', 'au', 'aux', 'à', 'et', 'en', 'ou', 'pour', 'avec', 'sans', 'sur',
  'frais', 'fraîche', 'fraîches', 'bio', 'aop',
])

/** Des précisions qui ne changent pas la nature d'un produit (« Pecorino râpé » reste du pecorino). */
const SIMPLES_PRECISIONS = new Set([
  'rapee', 'rape', 'dop', 'aop', 'igp', 'extra', 'grillee', 'grille', 'sechee', 'seche', 'concasse',
  'concassee', 'effilee', 'moulu', 'moulue', 'entier', 'entiere', 'coupe', 'coupee', 'tranche', 'tranchee', 'conserve',
  'surgele', 'cuit', 'cuite', 'nature', 'classique', 'pack', 'pc', 'pcs', 'xxl', 'mini', 'maxi', 'jeune', 'vieux', 'italien', 'italienne',
])

const sansAccents = (mot: string) => mot.normalize('NFD').replace(/[̀-ͯ]/g, '')

/**
 * Réduit un nom à ses mots utiles : « Crème fraîche épaisse [végétale] » →
 * ["creme", "epaisse"]. Sans accents, sans pluriel, sans ce qui est entre crochets.
 */
export function motsCles(texte: string): string[] {
  return texte
    .replace(/\[[^\]]*\]/g, ' ')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .split(/[^\p{L}\p{N}]+/u)
    // Les petits mots sont écartés AVANT d'enlever les accents : « dés » (de tomate) n'est pas « des ».
    .filter((mot) => mot.length > 1 && !MOTS_VIDES.has(mot))
    // Un « é » final est gardé à part : « pâté » n'est pas « pâte », ni « côté » « côte ».
    .map((mot) => sansAccents(mot.replace(/é$/, 'ee')))
    // « pâtes » (pasta) garde son pluriel pour ne pas devenir « pâte » (pâte de curry, pâte feuilletée).
    .map((mot) => (mot.length > 3 && mot !== 'pates' ? mot.replace(/[sx]$/, '') : mot))
}

/**
 * Note de ressemblance entre 0 et 1. Le premier mot de l'ingrédient compte
 * double (« Oignon rouge » est d'abord un oignon), un produit dont le nom
 * contient beaucoup d'autres mots est un peu pénalisé, et un produit qui ne
 * commence pas par le même mot aussi (« Croissant au beurre » n'est pas du beurre).
 */
export function noter(ingredient: string[], produit: string[]): number {
  if (ingredient.length === 0 || produit.length === 0) return 0
  if (produit.length === 1 && GENERIQUES.has(produit[0]!) && ingredient.length > 1) return 0
  // Une sauce, une huile, un vinaigre : le produit doit en être un (« Filet de poisson en sauce » n'est pas une sauce).
  if (['sauce', 'huile', 'vinaigre'].includes(ingredient[0]!) && produit[0] !== ingredient[0]) return 0
  const dansProduit = new Set(produit)
  let trouve = 0
  let total = 0
  ingredient.forEach((mot, position) => {
    const poids = position === 0 ? 2 : 1
    total += poids
    if (dansProduit.has(mot)) trouve += poids
  })
  if (trouve === 0) return 0
  const dansIngredient = new Set(ingredient)
  const communs = produit.filter((mot) => dansIngredient.has(mot)).length
  // Le nom d'un produit commence par ce qu'il est : « Filet de poisson en sauce » est un filet,
  // pas une sauce. Même premier mot : rien ; premier mot présent ailleurs dans l'ingrédient : un peu
  // moins bien ; premier mot étranger à l'ingrédient : nettement moins bien.
  // Le mot principal de l'ingrédient doit se retrouver dans le produit : « Vin blanc » n'est pas
  // du « vinaigre de vin blanc ».
  const debut = produit[0] === ingredient[0] ? 1
    : !dansProduit.has(ingredient[0]!) ? 0.5
      : dansIngredient.has(produit[0]!) ? 0.8 : 0.6
  // Deux précisions qui se contredisent : « graines de courge » ne sont pas des « graines de grenade »,
  // ni « haricots noirs » des « haricots verts ». Un produit sans précision (« Noisettes » pour
  // « Noisettes grillées ») n'est pas concerné.
  const distinctif = seContredisent(ingredient, produit) ? 0.55 : 1
  return (trouve / total) * (0.6 + 0.4 * (communs / produit.length)) * debut * distinctif
}

export interface ProduitIndexe {
  produit: Produit
  mots: string[]
}

/** Prépare les produits une fois pour toutes avant de comparer beaucoup d'ingrédients. */
export function indexer(produits: Produit[]): ProduitIndexe[] {
  return produits.map((produit) => ({ produit, mots: motsCles(produit.nom) }))
}

export interface Proposition {
  produit: Produit
  /** Ressemblance entre 0 et 1. */
  note: number
}

const NOTE_MINIMALE = 0.34

/** Les meilleurs produits pour cet ingrédient : les plus ressemblants d'abord, puis les moins chers. */
/**
 * Noms de recette qui désignent un produit vendu sous un autre nom : on cherche
 * directement ce produit (« fromage à la grecque » est de la feta).
 */
const SYNONYMES: [RegExp, string][] = [
  [/fromage (à|a) la grecque|fromage grec\b/i, 'Feta'],
  [/\bdemi-glace\b/i, 'Bouillon'],
  [/^sauce pesto\b/i, 'Pesto'],
  // « moulu » est d'ordinaire une simple précision, mais le gingembre moulu n'est pas du gingembre frais.
  [/^gingembre (moulu|en poudre)\b/i, 'Gingembre en poudre'],
  // Erreurs vues sur un vrai panier de 9 recettes : beurre végétal → beurre de cacahuètes, spaghetti de
  // courgette → spaghettis, crème balsamique → crème fraîche, émincés de porc → lard.
  [/^beurre \[?v[ée]g[ée]tal/i, 'Margarine'],
  [/^spaghettis? de courgettes?\b/i, 'Courgette'],
  [/^cr[èe]me (de )?balsamique\b/i, 'Vinaigre balsamique'],
  [/^[ée]minc[ée]s? de porc\b/i, 'Escalope de porc'],
  // Les sauces asiatiques qu'Aldi n'a pas : sa sauce pour wok est la plus proche.
  [/^sauce (teriyaki|bulgogi|vietnamienne|de poisson|hoisin|d'huître|au miel et gingembre|asiatique)\b/i, 'Sauce pour wok'],
  [/^sauce (au )?chili\b|^sauce chili douce/i, 'Sauce aigre-douce'],
  [/^sauce (à la |aux )?cacahu[eè]tes?\b|^sauce satay/i, 'Beurre de cacahuètes'],
]

/** Le nom à chercher pour un ingrédient, une fois ses synonymes appliqués. */
export const nomACHercher = (ingredient: string) => SYNONYMES.find(([motif]) => motif.test(ingredient))?.[1] ?? ingredient

/** Vrai si deux noms ont chacun une précision qui contredit l'autre (« graines de courge » / « graines de grenade »). */
export function seContredisent(ingredient: string[], produit: string[]): boolean {
  const precision = (mots: string[]) => mots.slice(1).find((mot) => !SIMPLES_PRECISIONS.has(mot))
  const p1 = precision(ingredient)
  const p2 = precision(produit)
  return p1 !== undefined && p2 !== undefined && !produit.includes(p1) && !ingredient.includes(p2)
}

/** Viandes rares et chères qu'on ne prend que si la recette les demande : un « steak » n'est pas du cerf. */
const GIBIER = new Set(['cerf', 'faon', 'biche', 'chevreuil', 'sanglier', 'autruche', 'kangourou', 'agneau', 'canard', 'lapin', 'cheval'])

/**
 * Produits à écarter pour cet ingrédient : « Salami sans ail » n'est pas de l'ail,
 * et « Steaks de cerf » ne sont pas des émincés de steak.
 */
export function exclut(nomProduit: string, ingredient: string[]): boolean {
  for (const m of nomProduit.matchAll(/\bsans\s+([^\s,]+)/gi)) {
    if (motsCles(m[1]!).some((mot) => ingredient.includes(mot))) return true
  }
  return motsCles(nomProduit).some((mot) => GIBIER.has(mot) && !ingredient.includes(mot))
}

/** Mots trop larges pour être un produit à eux seuls : un produit « Sauce » n'est pas de la sauce de poisson. */
const GENERIQUES = new Set(['sauce', 'epice', 'melange', 'huile', 'vinaigre', 'fromage', 'assaisonnement', 'condiment'])

export function proposer(ingredient: string, index: ProduitIndexe[], maximum = 3): Proposition[] {
  const mots = motsCles(nomACHercher(ingredient))
  const prixDe = (p: Produit) => p.prixDeBase ?? p.prix ?? Number.POSITIVE_INFINITY
  return index
    .filter(({ produit }) => !exclut(produit.nom, mots))
    .map(({ produit, mots: motsProduit }) => ({ produit, note: Math.round(noter(mots, motsProduit) * 100) / 100 }))
    .filter((proposition) => proposition.note >= NOTE_MINIMALE)
    .sort((a, b) => b.note - a.note || prixDe(a.produit) - prixDe(b.produit) || a.produit.nom.localeCompare(b.produit.nom))
    .slice(0, maximum)
}
