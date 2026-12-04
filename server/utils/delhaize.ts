// Lecture des prix Delhaize. Le site n'a pas de pages de rayon lisibles comme
// Aldi : on interroge sa recherche de produits (la même que celle de sa page
// « Rechercher »), un ingrédient à la fois. Ce fichier ne fait aucun appel
// réseau : il prépare la question et lit la réponse.
import type { ProduitMagasin, UniteAldi } from './aldi'

export const ADRESSE_DELHAIZE = 'https://www.delhaize.be/api/v1/'
export const NOM_OPERATION = 'MealioRecherche'

const REQUETE = `query ${NOM_OPERATION}($lang: String, $searchQuery: String, $pageSize: Int, $pageNumber: Int, $sort: String) {
  productSearch: productSearchV2(lang: $lang, searchQuery: $searchQuery, pageSize: $pageSize, pageNumber: $pageNumber, sort: $sort) {
    products { code name manufacturerName price { value supplementaryPriceLabel1 supplementaryPriceLabel2 } }
  }
}`

/** Le corps de la question envoyée à Delhaize pour un terme de recherche. */
export function corpsRecherche(terme: string, nombre = 6): string {
  return JSON.stringify({
    operationName: NOM_OPERATION,
    variables: { lang: 'fr', searchQuery: terme, pageSize: nombre, pageNumber: 0, sort: 'relevance' },
    query: REQUETE,
  })
}

/** Ce qu'on cherche chez Delhaize pour un ingrédient : son nom sans précisions entre crochets. */
export function termeDeRecherche(ingredient: string): string {
  return ingredient.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim()
}

const UNITES: Record<string, UniteAldi> = { kg: 'kg', l: 'l', pc: 'pièce', pce: 'pièce', pièce: 'pièce' }

/** « 7,64 €/kg » → 7,64 au kilo ; « 0,85 €/pc » → 0,85 la pièce. */
export function lirePrixDeBase(etiquette: unknown): { prix: number, unite: UniteAldi } | null {
  const morceaux = /([\d.,]+)\s*€\s*\/\s*([a-zà-ü]+)/i.exec(String(etiquette ?? ''))
  if (!morceaux) return null
  const unite = UNITES[morceaux[2]!.toLowerCase()]
  const prix = Number(morceaux[1]!.replace(/\./g, '').replace(',', '.'))
  return unite && Number.isFinite(prix) && prix > 0 ? { prix, unite } : null
}

/** Lit la réponse de Delhaize et rend ses produits. Une réponse d'erreur lève une exception. */
export function extraireProduitsDelhaize(texte: string): ProduitMagasin[] {
  const reponse = JSON.parse(texte)
  if (reponse?.errors?.length) throw new Error(`Delhaize a refusé la recherche : ${reponse.errors[0]?.message ?? 'erreur inconnue'}`)
  const produits = reponse?.data?.productSearch?.products
  if (!Array.isArray(produits)) throw new Error('Réponse Delhaize non reconnue.')

  const vus = new Set<string>()
  const resultat: ProduitMagasin[] = []
  for (const p of produits) {
    if (!p?.code || !p?.name || vus.has(p.code)) continue
    vus.add(p.code)
    const prix = typeof p.price?.value === 'number' && p.price.value > 0 ? p.price.value : null
    const base = lirePrixDeBase(p.price?.supplementaryPriceLabel1)
    resultat.push({
      id: String(p.code),
      nom: String(p.name).replace(/\s*\|\s*/g, ' ').trim(),
      marque: p.manufacturerName ? String(p.manufacturerName).trim() : null,
      // « 250 gr » → « 250 g », pour que la taille du paquet se lise comme chez Aldi.
      conditionnement: p.price?.supplementaryPriceLabel2 ? String(p.price.supplementaryPriceLabel2).replace(/\bgr\b/g, 'g').trim() : null,
      prix,
      prixDeBase: base?.prix ?? null,
      uniteDeBase: base?.unite ?? null,
    })
  }
  return resultat
}
