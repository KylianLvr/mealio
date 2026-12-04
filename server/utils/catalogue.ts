// Le catalogue de prix : va lire les rayons Aldi et range les produits dans la base.
// Ces prix servent de base d'estimation pour Colruyt, qui ne se laisse pas lire.
import { ADRESSE_RAYONS, extraireProduits, extraireRayons } from './aldi'
import {
  type Base, compterProduits, ecrireReglage, enregistrerProduits, listerIngredientsDistincts, lireReglage,
  retirerProduitsDisparus,
} from './base'
import { corpsRecherche, extraireProduitsDelhaize, termeDeRecherche } from './delhaize'
import type { Outils } from './reserve'

export const MAGASIN_PRIX = 'aldi'
const CLE_DERNIERE = 'catalogue.aldi.derniere_actualisation'

export interface BilanCatalogue {
  rayonsLus: number
  rayonsEnEchec: number
  produits: number
  avecPrix: number
  retires: number
}

/**
 * Lit la liste des rayons, puis une page par rayon. Les produits disparus ne
 * sont retirés que si tous les rayons ont été lus : un rayon en panne ne doit
 * pas faire croire que ses produits n'existent plus.
 */
export async function actualiserCatalogue(base: Base, outils: Outils, delaiMs = 1500): Promise<BilanCatalogue> {
  const debut = outils.maintenant()
  const rayons = extraireRayons(await outils.telecharger(ADRESSE_RAYONS))
  if (rayons.length === 0) throw new Error('Page Aldi non reconnue : aucun rayon trouvé.')

  let rayonsLus = 0
  let rayonsEnEchec = 0
  for (const [position, rayon] of rayons.entries()) {
    await outils.pause(delaiMs)
    try {
      const produits = extraireProduits(await outils.telecharger(rayon.url))
      enregistrerProduits(base, MAGASIN_PRIX, rayon.cle, produits, outils.maintenant())
      rayonsLus++
    } catch {
      rayonsEnEchec++
    }
    outils.suivi?.(position + 1, rayons.length)
  }

  const retires = rayonsEnEchec === 0 ? retirerProduitsDisparus(base, MAGASIN_PRIX, debut) : 0
  ecrireReglage(base, CLE_DERNIERE, outils.maintenant().toISOString())
  const { total, avecPrix } = compterProduits(base, MAGASIN_PRIX)
  return { rayonsLus, rayonsEnEchec, produits: total, avecPrix, retires }
}

export function lireEtatCatalogue(base: Base) {
  return { derniereActualisation: lireReglage(base, CLE_DERNIERE), ...compterProduits(base, MAGASIN_PRIX) }
}

const CLE_DELHAIZE = 'catalogue.delhaize.derniere_actualisation'

export interface OutilsDelhaize extends Omit<Outils, 'telecharger'> {
  /** Pose une question de recherche à Delhaize et rend sa réponse brute. Remplacé par un faux dans les tests. */
  chercher: (corps: string) => Promise<string>
}

/**
 * Lit les prix Delhaize : une recherche par ingrédient des recettes (sauf ceux
 * du placard), quelques produits gardés par recherche. Une recherche qui échoue
 * est simplement sautée ; si toutes échouent, l'actualisation est en échec.
 */
export async function actualiserCatalogueDelhaize(base: Base, outils: OutilsDelhaize, delaiMs = 1500): Promise<BilanCatalogue> {
  const termes = [...new Set(listerIngredientsDistincts(base)
    .filter((i) => !i.auPlacard)
    .map((i) => termeDeRecherche(i.nom))
    .filter((terme) => terme.length > 1))]

  let rayonsLus = 0
  let rayonsEnEchec = 0
  for (const [position, terme] of termes.entries()) {
    if (position > 0) await outils.pause(delaiMs)
    try {
      const produits = extraireProduitsDelhaize(await outils.chercher(corpsRecherche(terme)))
      enregistrerProduits(base, 'delhaize', 'delhaize', produits, outils.maintenant())
      rayonsLus++
    } catch {
      rayonsEnEchec++
    }
    outils.suivi?.(position + 1, termes.length)
  }
  if (termes.length > 0 && rayonsLus === 0) throw new Error('Delhaize n\'a répondu à aucune recherche.')

  ecrireReglage(base, CLE_DELHAIZE, outils.maintenant().toISOString())
  const { total, avecPrix } = compterProduits(base, 'delhaize')
  return { rayonsLus, rayonsEnEchec, produits: total, avecPrix, retires: 0 }
}

export function lireEtatCatalogueDelhaize(base: Base) {
  return { derniereActualisation: lireReglage(base, CLE_DELHAIZE), ...compterProduits(base, 'delhaize') }
}
