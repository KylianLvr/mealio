// Lecture des pages Aldi. Comme pour HelloFresh, ce fichier ne fait aucun
// appel réseau : il reçoit le texte d'une page et en sort des données propres.

export const ADRESSE_RAYONS = 'https://www.aldi.be/fr/produits.html'

/** Rayons sans intérêt pour cuisiner, ou qui répètent les produits des autres rayons. */
const RAYONS_ECARTES = new Set([
  'aliments-pour-animaux',
  'menage',
  'produits-bebe-et-soins-du-corps',
  'marques-aldi',
  'assortiment-special',
])

export interface Rayon {
  /** Par exemple « viande/volaille ». */
  cle: string
  url: string
}

export type UniteDeBase = 'kg' | 'l' | 'pièce'

export interface ProduitMagasin {
  id: string
  nom: string
  marque: string | null
  /** Ce qui est écrit sur le paquet : « 500 g », « 2 x 250 g », « le kg ». */
  conditionnement: string | null
  /** null quand Aldi ne publie pas le prix (souvent les fruits et légumes frais). */
  prix: number | null
  /** Prix au kilo, au litre ou à la pièce, quand Aldi le donne. */
  prixDeBase: number | null
  uniteDeBase: UniteDeBase | null
}

/** Lit la page « tous les produits » et rend les sous-rayons à parcourir. */
export function extraireRayons(html: string): Rayon[] {
  const vus = new Set<string>()
  const rayons: Rayon[] = []
  for (const lien of html.matchAll(/\/fr\/produits\/([a-z0-9-]+)\/([a-z0-9-]+)\.html/g)) {
    const cle = `${lien[1]}/${lien[2]}`
    if (RAYONS_ECARTES.has(lien[1]!) || vus.has(cle)) continue
    vus.add(cle)
    rayons.push({ cle, url: `https://www.aldi.be/fr/produits/${cle}.html` })
  }
  return rayons.sort((a, b) => a.cle.localeCompare(b.cle))
}

const UNITES_DE_BASE: Record<string, UniteDeBase> = { 'par kg': 'kg', 'par l': 'l', 'par pce': 'pièce' }

/** Lit la page d'un sous-rayon et rend ses produits. Une page sans produit rend une liste vide. */
export function extraireProduits(html: string): ProduitMagasin[] {
  const bloc = /<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s.exec(html)
  if (!bloc) throw new Error('Page Aldi non reconnue : bloc de données introuvable.')

  const resultats = JSON.parse(bloc[1]!)?.props?.pageProps?.algoliaState?.initialResults
  if (!resultats || typeof resultats !== 'object') return []

  const vus = new Set<string>()
  const produits: ProduitMagasin[] = []
  for (const index of Object.values<any>(resultats)) {
    for (const resultat of index?.results ?? []) {
      for (const fiche of resultat?.hits ?? []) {
        const id = fiche?.objectID
        if (!id || !fiche?.name || vus.has(String(id))) continue
        vus.add(String(id))
        const prix = fiche.currentPrice?.priceValue
        const base = fiche.currentPrice?.basePrice?.[0]
        const uniteDeBase = UNITES_DE_BASE[base?.basePriceScale] ?? null
        produits.push({
          id: String(id),
          nom: String(fiche.name).trim(),
          marque: fiche.brandName ? String(fiche.brandName).replace(/®/g, '').trim() : null,
          conditionnement: fiche.salesUnit ? String(fiche.salesUnit).trim() : null,
          prix: typeof prix === 'number' && prix > 0 ? prix : null,
          prixDeBase: uniteDeBase && typeof base?.basePriceValue === 'number' ? base.basePriceValue : null,
          uniteDeBase: uniteDeBase && typeof base?.basePriceValue === 'number' ? uniteDeBase : null,
        })
      }
    }
  }
  return produits
}
