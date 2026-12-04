// Rapprochement : trouver, pour un ingrédient de recette, les produits du
// magasin dont le nom ressemble le plus. Simple comparaison de mots, sans IA.
// Le site ne fait que PROPOSER : c'est toi qui valides.
import type { Produit } from './base'

/** Petits mots qui n'aident pas à reconnaître un produit. */
const MOTS_VIDES = new Set([
  'de', 'du', 'des', 'la', 'le', 'les', 'au', 'aux', 'à', 'et', 'en', 'ou', 'pour', 'avec', 'sans', 'sur',
  'frais', 'fraîche', 'fraîches', 'bio', 'aop',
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
    .map((mot) => (mot.length > 3 ? mot.replace(/[sx]$/, '') : mot))
}

/**
 * Note de ressemblance entre 0 et 1. Le premier mot de l'ingrédient compte
 * double (« Oignon rouge » est d'abord un oignon), un produit dont le nom
 * contient beaucoup d'autres mots est un peu pénalisé, et un produit qui ne
 * commence pas par le même mot aussi (« Croissant au beurre » n'est pas du beurre).
 */
export function noter(ingredient: string[], produit: string[]): number {
  if (ingredient.length === 0 || produit.length === 0) return 0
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
  const debut = produit[0] === ingredient[0] ? 1 : dansIngredient.has(produit[0]!) ? 0.8 : 0.6
  return (trouve / total) * (0.6 + 0.4 * (communs / produit.length)) * debut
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
export function proposer(ingredient: string, index: ProduitIndexe[], maximum = 3): Proposition[] {
  const mots = motsCles(ingredient)
  const prixDe = (p: Produit) => p.prixDeBase ?? p.prix ?? Number.POSITIVE_INFINITY
  return index
    .map(({ produit, mots: motsProduit }) => ({ produit, note: Math.round(noter(mots, motsProduit) * 100) / 100 }))
    .filter((proposition) => proposition.note >= NOTE_MINIMALE)
    .sort((a, b) => b.note - a.note || prixDe(a.produit) - prixDe(b.produit) || a.produit.nom.localeCompare(b.produit.nom))
    .slice(0, maximum)
}
